// Supabase Edge Function: zikra-avatar  (verify_jwt = true — النشر الافتراضي)
// إدارة الصورة الشخصية عبر Cloudinary الخاص نفسه المستخدم للذكريات، دون أي سر داخل التطبيق.
//
// الأفعال (POST JSON { action, ... }):
//   sign       -> يعيد توقيع رفع إلى zikra/avatars/<user id>/<uuid>
//   set_photo  -> { public_id } يتحقق من الملف في Cloudinary ثم يحدّث profiles (avatar_url=…, avatar_id=null) ويحذف القديمة
//   set_preset -> { avatar_id } يحدّث profiles (avatar_id=…, avatar_url=null) ويحذف الصورة المرفوعة القديمة
//   deliver    -> { user_ids: [uuid] } روابط عرض مؤقتة (5 دقائق) للصور التي يحق للمستخدم قراءة ملفاتها (RLS)
//
// الأسرار المطلوبة (موجودة أصلاً لدوال الذكريات): CLOUDINARY_CLOUD_NAME / CLOUDINARY_API_KEY / CLOUDINARY_API_SECRET.

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-supabase-api-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const UPLOAD_PRESET = "zikra_private_images";
const MAX_BYTES = 2 * 1024 * 1024; // 2MB
const MAX_SIDE = 2048;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ANY_UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

function toHex(buffer: ArrayBuffer) {
  return Array.from(new Uint8Array(buffer)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function sign(params: Record<string, string>, secret: string) {
  const canonical = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
  return toHex(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(canonical + secret)));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const token = (req.headers.get("Authorization") || "").match(/^Bearer\s+(.+)$/i)?.[1];
    if (!token) return json({ error: "Unauthorized" }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    let publishableKey = Deno.env.get("SUPABASE_ANON_KEY");
    const rawKeys = Deno.env.get("SUPABASE_PUBLISHABLE_KEYS");
    if (rawKeys) {
      try { publishableKey = JSON.parse(rawKeys).default || publishableKey; } catch { /* keep legacy key */ }
    }
    const cloudName = Deno.env.get("CLOUDINARY_CLOUD_NAME");
    const apiKey = Deno.env.get("CLOUDINARY_API_KEY");
    const apiSecret = Deno.env.get("CLOUDINARY_API_SECRET");
    if (!supabaseUrl || !publishableKey || !cloudName || !apiKey || !apiSecret) {
      return json({ error: "Server configuration incomplete" }, 500);
    }

    const userHeaders = { apikey: publishableKey, Authorization: `Bearer ${token}` };
    const authRes = await fetch(`${supabaseUrl}/auth/v1/user`, { headers: userHeaders });
    if (!authRes.ok) return json({ error: "Unauthorized" }, 401);
    const user = await authRes.json();
    const ownPath = new RegExp(`^zikra/avatars/${user.id}/${ANY_UUID}$`, "i");

    const body = await req.json().catch(() => ({}));
    const action = body?.action;

    // --- استعلامات PostgREST بصلاحيات المستخدم نفسه (تحترم RLS) ---
    const rest = (path: string, init: RequestInit = {}) =>
      fetch(`${supabaseUrl}/rest/v1/${path}`, {
        ...init,
        headers: { ...userHeaders, Accept: "application/json", "Content-Type": "application/json", ...(init.headers || {}) },
      });

    const currentProfile = async () => {
      const r = await rest(`profiles?id=eq.${user.id}&select=id,avatar_id,avatar_url`);
      if (!r.ok) return null;
      const rows = await r.json();
      return Array.isArray(rows) ? rows[0] : null;
    };

    const destroy = async (publicId: string) => {
      const timestamp = String(Math.floor(Date.now() / 1000));
      const params = { invalidate: "true", public_id: publicId, timestamp, type: "authenticated" };
      const signature = await sign(params, apiSecret);
      const form = new URLSearchParams({ ...params, api_key: apiKey, signature });
      await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/destroy`, {
        method: "POST",
        body: form,
      }).catch(() => {});
    };

    if (action === "sign") {
      const timestamp = String(Math.floor(Date.now() / 1000));
      const publicId = `zikra/avatars/${user.id}/${crypto.randomUUID()}`;
      const params = {
        asset_folder: `zikra/avatars/${user.id}`,
        overwrite: "false",
        public_id: publicId,
        timestamp,
        type: "authenticated",
        upload_preset: UPLOAD_PRESET,
      };
      const signature = await sign(params, apiSecret);
      return json({
        cloud_name: cloudName,
        api_key: apiKey,
        signature,
        timestamp: Number(timestamp),
        public_id: publicId,
        asset_folder: params.asset_folder,
        overwrite: false,
        type: "authenticated",
        upload_preset: UPLOAD_PRESET,
        resource_type: "image",
        upload_url: `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
      });
    }

    if (action === "set_photo") {
      const publicId = String(body?.public_id || "");
      if (!ownPath.test(publicId)) return json({ error: "Invalid public_id" }, 400);

      // تحقق من الملف المرفوع فعلياً (الحجم والصيغة والأبعاد) عبر Admin API
      const auth = "Basic " + btoa(`${apiKey}:${apiSecret}`);
      const info = await fetch(
        `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/resources/image/authenticated/${publicId.split("/").map(encodeURIComponent).join("/")}`,
        { headers: { Authorization: auth } },
      );
      if (!info.ok) return json({ error: "Uploaded image not found" }, 404);
      const meta = await info.json();
      const format = String(meta.format || "").toLowerCase();
      if (format !== "jpg" || Number(meta.bytes) > MAX_BYTES || Number(meta.width) > MAX_SIDE || Number(meta.height) > MAX_SIDE) {
        await destroy(publicId);
        return json({ error: "الصورة غير مقبولة: يجب أن تكون JPEG وبحجم أقل من 2MB." }, 400);
      }

      const before = await currentProfile();
      // UPDATE واحد = تبديل ذرّي: avatar_url يُضبط وavatar_id يُفرَّغ معاً
      const upd = await rest(`profiles?id=eq.${user.id}`, {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({ avatar_url: publicId, avatar_id: null }),
      });
      if (!upd.ok) {
        await destroy(publicId);
        return json({ error: "Unable to update profile" }, 400);
      }
      const rows = await upd.json();
      if (before?.avatar_url && before.avatar_url !== publicId && ownPath.test(before.avatar_url)) {
        await destroy(before.avatar_url);
      }
      return json({ profile: rows?.[0] ?? null });
    }

    if (action === "set_preset") {
      const avatarId = String(body?.avatar_id || "");
      if (!avatarId) return json({ error: "Invalid avatar_id" }, 400);
      const check = await rest(`avatars?id=eq.${encodeURIComponent(avatarId)}&is_active=eq.true&select=id`);
      const found = check.ok ? await check.json() : [];
      if (!Array.isArray(found) || found.length === 0) return json({ error: "Avatar not found" }, 404);

      const before = await currentProfile();
      const upd = await rest(`profiles?id=eq.${user.id}`, {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({ avatar_id: avatarId, avatar_url: null }),
      });
      if (!upd.ok) return json({ error: "Unable to update profile" }, 400);
      const rows = await upd.json();
      if (before?.avatar_url && ownPath.test(before.avatar_url)) await destroy(before.avatar_url);
      return json({ profile: rows?.[0] ?? null });
    }

    if (action === "deliver") {
      const ids = Array.isArray(body?.user_ids) ? body.user_ids.filter((v: unknown) => typeof v === "string" && UUID_RE.test(v)).slice(0, 50) : [];
      if (!ids.length) return json({ urls: {} });
      // RLS (profiles_read_self_or_shared_room) تحدد من يحق لك رؤية ملفه
      const r = await rest(`profiles?id=in.(${ids.join(",")})&avatar_url=not.is.null&select=id,avatar_url`);
      if (!r.ok) return json({ error: "Unable to read profiles" }, 403);
      const rows = await r.json();
      const timestamp = Math.floor(Date.now() / 1000);
      const expiresAt = timestamp + 300;
      const urls: Record<string, { url: string; path: string }> = {};
      for (const row of rows || []) {
        if (!new RegExp(`^zikra/avatars/${row.id}/${ANY_UUID}$`, "i").test(row.avatar_url)) continue;
        const params = { expires_at: String(expiresAt), format: "jpg", public_id: row.avatar_url, timestamp: String(timestamp), type: "authenticated" };
        const signature = await sign(params, apiSecret);
        const u = new URL(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/download`);
        for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
        u.searchParams.set("api_key", apiKey);
        u.searchParams.set("signature", signature);
        urls[row.id] = { url: u.toString(), path: row.avatar_url };
      }
      return json({ urls, expires_at: expiresAt });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (_error) {
    return json({ error: "Unable to process avatar request" }, 500);
  }
});
