import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

function envKey(legacyName: string, collectionName: string): string {
  const direct = Deno.env.get(legacyName);
  if (direct) return direct;
  const raw = Deno.env.get(collectionName);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed.default) return Deno.env.get(parsed.default) ?? parsed.default;
    } catch { /* ignore */ }
  }
  throw new Error("Missing server configuration");
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SUPPORT_ROOM_ID = "0c8e778f-568b-4cfe-842f-49ff8239ac8f";

async function publish(ablyKey: string, channel: string, message: Record<string, unknown>) {
  const response = await fetch(
    `https://rest.ably.io/channels/${encodeURIComponent(channel)}/messages?clientType=server`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Basic ${btoa(ablyKey)}`,
      },
      body: JSON.stringify(message),
    },
  );
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Ably publish failed (${response.status}): ${detail.slice(0, 300)}`);
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const ablyKey = Deno.env.get("ABLY_API_KEY");
    if (!supabaseUrl || !ablyKey) return json({ error: "الخدمة غير مهيأة حالياً." }, 503);

    const authorization = req.headers.get("Authorization") ?? "";
    const bearer = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!bearer) return json({ error: "Unauthorized" }, 401);

    const publishableKey = envKey("SUPABASE_ANON_KEY", "SUPABASE_PUBLISHABLE_KEYS");
    const serviceRoleKey = envKey("SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEYS");

    const userClient = createClient(supabaseUrl, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${bearer}` } },
    });
    const { data: authData, error: authError } = await userClient.auth.getUser(bearer);
    if (authError || !authData?.user) return json({ error: "انتهت جلسة الدخول. سجّل الدخول مجدداً." }, 401);
    const user = authData.user;
    if (user.banned_until && new Date(user.banned_until).getTime() > Date.now()) {
      return json({ error: "الحساب موقوف حالياً." }, 403);
    }

    let body: any;
    try { body = await req.json(); } catch { return json({ error: "بيانات الطلب غير صالحة." }, 400); }
    const roomId = String(body?.room_id ?? "").trim();
    const text = String(body?.body ?? "").trim();
    let recipientId = body?.recipient_id ? String(body.recipient_id).trim() : null;

    if (!UUID.test(roomId)) return json({ error: "معرّف الغرفة غير صالح." }, 400);
    if (!text || text.length > 4000) return json({ error: "نص الرسالة غير صالح." }, 400);
    if (recipientId && !UUID.test(recipientId)) return json({ error: "معرّف المستلم غير صالح." }, 400);

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // In the dedicated support room, messages sent by members default to a private
    // message for the support-room owner. The owner can still post room-wide replies.
    if (roomId === SUPPORT_ROOM_ID && !recipientId) {
      const [{ data: supportRoom }, { data: senderMembership }] = await Promise.all([
        admin.from("rooms").select("owner_id").eq("id", roomId).maybeSingle(),
        admin.from("room_members").select("role").eq("room_id", roomId)
          .eq("user_id", user.id).eq("status", "active").maybeSingle(),
      ]);
      const isSupportManager = ["owner", "moderator"].includes(senderMembership?.role ?? "");
      if (supportRoom?.owner_id && supportRoom.owner_id !== user.id && !isSupportManager) {
        recipientId = supportRoom.owner_id;
      }
    }

    // The insert is deliberately performed with the caller's JWT, never the service role.
    // Existing INSERT/SELECT RLS policies remain the authorization boundary.
    const { data: created, error: insertError } = await userClient
      .from("room_chat_messages")
      .insert({
        room_id: roomId,
        sender_id: user.id,
        recipient_id: recipientId,
        body: text,
      })
      .select("id,seq,room_id,sender_id,recipient_id,body,created_at,profiles!room_chat_messages_sender_id_fkey(id,display_name,avatar_id)")
      .single();

    if (insertError || !created) {
      console.error("zikra-chat-send insert rejected", insertError?.code ?? "unknown");
      return json({ error: insertError?.message || "تعذر حفظ الرسالة." }, 403);
    }

    const [keyName, keySecret, ...extra] = ablyKey.split(":");
    if (!keyName || !keySecret || extra.length) {
      console.error("zikra-chat-send: ABLY_API_KEY format invalid");
      return json({ ...created, realtime_published: false }, 200);
    }

    const event = { id: created.id, room_id: roomId, recipient_id: recipientId };
    const channels = new Set<string>();

    if (!recipientId) {
      channels.add(`room:${roomId}`);
    } else {
      // Direct support messages are visible only to the sender, recipient and room managers.
      channels.add(`user:${user.id}`);
      channels.add(`user:${recipientId}`);

      const { data: room } = await admin.from("rooms").select("owner_id").eq("id", roomId).maybeSingle();
      if (room?.owner_id) channels.add(`user:${room.owner_id}`);
      const { data: managers } = await admin.from("room_members")
        .select("user_id")
        .eq("room_id", roomId)
        .eq("status", "active")
        .in("role", ["owner", "moderator"]);
      (managers ?? []).forEach((member: { user_id: string }) => channels.add(`user:${member.user_id}`));
    }

    let published = true;
    const results = await Promise.allSettled(
      [...channels].map((channel) =>
        publish(ablyKey, channel, {
          id: created.id,
          name: "room-chat-message",
          data: event,
        })
      ),
    );
    results.forEach((result) => {
      if (result.status === "rejected") {
        published = false;
        console.error("zikra-chat-send publish failed", result.reason);
      }
    });

    return json({ ...created, realtime_published: published }, 200);
  } catch (error) {
    console.error("zikra-chat-send unexpected error", error);
    return json({ error: "حدث خطأ أثناء إرسال الرسالة." }, 500);
  }
});
