import { createClient } from '@ably/pubsub-device';
import { supabase } from './supabase';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../constants/config';

const TOKEN_FUNCTION = `${SUPABASE_URL}/functions/v1/zikra-ably-token`;

export function subscribeAblyRoomChatMessages(roomId, onMessage, onStatus) {
  let closed = false;
  let client = null;
  const channels = [];
  let connectionListener = null;

  const status = (value) => {
    if (!closed) onStatus?.(value);
  };

  const receive = (message) => {
    if (closed) return;
    const payload = message?.data;
    if (payload?.id) onMessage?.(payload);
  };

  const start = async () => {
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData?.user?.id) throw new Error('انتهت جلسة الدخول. سجّل الدخول مجدداً.');
      const userId = authData.user.id;

      client = createClient({
        clientId: userId,
        authCallback: async (_tokenParams, callback) => {
          try {
            const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
            const accessToken = sessionData?.session?.access_token;
            if (sessionError || !accessToken) throw new Error('انتهت جلسة الدخول. سجّل الدخول مجدداً.');

            const response = await fetch(TOKEN_FUNCTION, {
              method: 'POST',
              headers: {
                apikey: SUPABASE_ANON_KEY,
                Authorization: `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ room_id: roomId }),
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok || !result?.token) {
              throw new Error(result?.error || 'تعذر إنشاء اتصال Ably.');
            }
            callback(null, result.token);
          } catch (error) {
            callback(error instanceof Error ? error : new Error(String(error)), null);
          }
        },
      });

      if (closed) {
        client.close();
        return;
      }

      const names = [`room:${roomId}`, `user:${userId}`];
      for (const name of names) {
        const channel = client.channels.get(name);
        channels.push(channel);
        await channel.subscribe(receive);
        if (closed) return;
      }

      connectionListener = (change) => {
        if (change?.current === 'connected') status('SUBSCRIBED');
      };
      client.connection.on('connected', connectionListener);
      status('SUBSCRIBED');
    } catch (error) {
      status('CHANNEL_ERROR');
    }
  };

  start();

  return () => {
    closed = true;
    channels.forEach((channel) => {
      try { channel.unsubscribe(receive); } catch (_) { /* channel may already be closed */ }
    });
    if (client) {
      try {
        if (connectionListener) client.connection.off('connected', connectionListener);
      } catch (_) { /* ignore cleanup errors */ }
      client.close();
    }
  };
}
