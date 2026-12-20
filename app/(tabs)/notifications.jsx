import React, { useCallback, useState } from 'react';
import { FlatList, Pressable, View, RefreshControl } from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import Screen from '../../src/components/Screen';
import Text from '../../src/components/Text';
import Icon from '../../src/components/Icon';
import EmptyState, { Loading, ErrorState } from '../../src/components/EmptyState';
import { useColors } from '../../src/store/themeStore';
import { useDataStore } from '../../src/store/dataStore';
import { useAuthStore } from '../../src/store/authStore';
import { listNotifications, markAllRead, markRead, subscribeNotifications } from '../../src/lib/api';
import { timeAgo } from '../../src/lib/format';
import { loadWithCache } from '../../src/lib/cache';

const ICONS = {
  room_join_request: 'rooms',
  room_join_approved: 'check',
  room_join_rejected: 'close',
  room_member_removed: 'logout',
  memory_comment: 'comment',
  memory_like: 'heart',
  room_new_memory: 'camera',
  room_chat_digest: 'comment',
};

export default function Notifications() {
  const C = useColors();
  const router = useRouter();
  const setUnread = useDataStore((s) => s.setUnread);
  const me = useAuthStore((s) => s.user);
  const syncTick = useDataStore((s) => s.syncTick);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError('');
    const res = await loadWithCache('notifications', listNotifications, (r) => {
      setData(r.items);
      setUnread(r.unread);
    });
    if (!res.ok && !res.hadCache) setError(res.error?.message || 'تعذّر التحميل');
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
      if (!me?.id) return undefined;
      const unsubscribe = subscribeNotifications(me.id, () => load());
      return unsubscribe;
    }, [load, me?.id, syncTick]),
  );

  const readAll = async () => {
    try {
      await markAllRead();
      setUnread(0);
      setData((d) => d.map((n) => ({ ...n, read_at: n.read_at || new Date().toISOString() })));
    } catch (e) {
      setError(e.message);
    }
  };

  const open = async (n) => {
    if (!n.read_at) {
      markRead(n.id).catch(() => {});
      setData((d) => d.map((x) => (x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x)));
      setUnread(Math.max(0, (useDataStore.getState().unread || 0) - 1));
    }
    if (n.type === 'room_chat_digest' && n.room_id) {
      const messageId = n.payload?.message_id;
      router.push(`/room/${n.room_id}?tab=chat${messageId ? `&messageId=${messageId}` : ''}`);
    } else if (n.payload?.memory_id) {
      router.push(`/viewer?id=${n.payload.memory_id}`);
    } else if (n.room_id && n.type !== 'room_member_removed' && n.type !== 'room_join_rejected') {
      router.push(`/room/${n.room_id}`);
    }
  };

  const hasUnread = data?.some((n) => !n.read_at);
  const right = hasUnread ? (
    <Pressable onPress={readAll} hitSlop={8} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }}>
      <Text bold color={C.primary}>
        قراءة الكل
      </Text>
    </Pressable>
  ) : null;

  const sections = data
    ? [
        { key: 'new', title: 'جديد', rows: data.filter((n) => !n.read_at) },
        { key: 'old', title: 'سابقاً', rows: data.filter((n) => n.read_at) },
      ].filter((x) => x.rows.length)
    : [];
  const flat = sections.flatMap((x) => [{ header: x.title, id: `h-${x.key}` }, ...x.rows]);

  let body;
  if (data === null && !error) body = <Loading />;
  else if (error && data === null) body = <ErrorState message={error} onRetry={load} />;
  else if (data.length === 0) {
    body = <EmptyState icon="heart" title="لا توجد إشعارات" hint="ستظهر هنا إشعارات الذكريات والغرف والمحادثات." />;
  } else {
    body = (
      <FlatList
        data={flat}
        keyExtractor={(n) => n.id}
        contentContainerStyle={{ paddingBottom: 24 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
            tintColor={C.textMuted}
            colors={[C.primary]}
          />
        }
        renderItem={({ item: n }) =>
          n.header ? (
            <Text bold variant="heading" style={{ paddingHorizontal: 14, paddingTop: 16, paddingBottom: 6 }}>
              {n.header}
            </Text>
          ) : (
            <Pressable
              onPress={() => open(n)}
              style={({ pressed }) => ({
                paddingHorizontal: 14,
                paddingVertical: 10,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                backgroundColor: pressed ? C.surfaceAlt : 'transparent',
              })}
            >
              <View
                style={{
                  width: 46,
                  height: 46,
                  borderRadius: 23,
                  backgroundColor: C.surfaceAlt,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon
                  name={ICONS[n.type] || 'bell'}
                  size={22}
                  color={n.type === 'memory_like' ? C.heart : C.text}
                  filled={n.type === 'memory_like'}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text bold={!n.read_at} numberOfLines={3}>
                  {n.payload?.text || 'إشعار جديد'}
                </Text>
                <Text variant="small" muted>
                  {timeAgo(n.created_at)}
                </Text>
              </View>
              {!n.read_at ? <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: C.primary }} /> : null}
            </Pressable>
          )
        }
      />
    );
  }

  return (
    <Screen title="الإشعارات" right={right} tabs padded={false} large>
      {body}
    </Screen>
  );
}
