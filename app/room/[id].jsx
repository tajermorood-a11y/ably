import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, View, Pressable, Alert, useWindowDimensions, RefreshControl } from 'react-native';
import { useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import Screen from '../../src/components/Screen';
import Text from '../../src/components/Text';
import Icon from '../../src/components/Icon';
import Avatar from '../../src/components/Avatar';
import PhotoGrid from '../../src/components/PhotoGrid';
import RoomChat from '../../src/components/RoomChat';
import EmptyState, { Loading, ErrorState } from '../../src/components/EmptyState';
import { showToast } from '../../src/components/Toast';
import { useColors } from '../../src/store/themeStore';
import { useMediaStore } from '../../src/store/mediaStore';
import { useAuthStore } from '../../src/store/authStore';
import * as api from '../../src/lib/api';
import { loadWithCache } from '../../src/lib/cache';
import { useDataStore } from '../../src/store/dataStore';
import { FONTS, STORY_GRADIENT } from '../../src/constants/config';

const ROLE = { owner: 'مالك', moderator: 'مشرف', member: 'عضو' };

function Stat({ value, label }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text bold style={{ fontSize: 17, lineHeight: 24, textAlign: 'center' }}>{value}</Text>
      <Text variant="caption" muted style={{ textAlign: 'center' }}>{label}</Text>
    </View>
  );
}

function SmallButton({ title, onPress, primary }) {
  const C = useColors();
  return (
    <Pressable
      onPress={onPress}
      style={{
        flex: 1,
        height: 36,
        borderRadius: 8,
        backgroundColor: primary ? C.primary : C.surfaceAlt,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text bold variant="caption" color={primary ? C.onPrimary : C.text} style={{ textAlign: 'center' }}>
        {title}
      </Text>
    </Pressable>
  );
}

export default function RoomScreen() {
  const C = useColors();
  const router = useRouter();
  const { id, tab: routeTab, messageId } = useLocalSearchParams();
  const roomId = Array.isArray(id) ? id[0] : id;
  const requestedTab = Array.isArray(routeTab) ? routeTab[0] : routeTab;
  const targetMessageId = Array.isArray(messageId) ? messageId[0] : messageId;
  const { width } = useWindowDimensions();
  const me = useAuthStore((s) => s.user);
  const ensure = useMediaStore((s) => s.ensure);
  const [info, setInfo] = useState(null);
  const [memories, setMemories] = useState([]);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('photos');
  const [refreshing, setRefreshing] = useState(false);
  const syncTick = useDataStore((s) => s.syncTick);

  useEffect(() => {
    if (requestedTab === 'chat') setTab('chat');
  }, [requestedTab, targetMessageId]);

  const load = useCallback(async () => {
    setError('');
    const res = await loadWithCache(
      `room:${roomId}`,
      async () => {
        const [r, m] = await Promise.all([api.getRoom(roomId), api.listMemories({ roomId, limit: 60 })]);
        return { info: r, memories: m };
      },
      (data) => {
        setInfo(data.info);
        setMemories(data.memories);
        ensure(data.memories.flatMap((x) => (x.media || []).slice(0, 1).map((media) => media.id)), 'full').catch(() => {});
      },
    );
    if (!res.ok) {
      if (!res.network) {
        // رفض من الخادم (لم تعد عضواً مثلاً): لا نعرض المحفوظ، ونُظهر الخطأ
        setInfo(null);
        setMemories([]);
        setError(res.error?.message || 'تعذّر فتح الغرفة.');
      } else if (!res.hadCache) {
        setError(res.error?.message || 'تعذّر التحميل');
      }
    }
  }, [roomId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load, syncTick]),
  );

  const act = async (fn, okMsg) => {
    try {
      await fn();
      if (okMsg) showToast(okMsg, 'success');
      await load();
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  const confirm = (title, msg, onYes) =>
    Alert.alert(title, msg, [
      { text: 'إلغاء', style: 'cancel' },
      { text: 'تأكيد', style: 'destructive', onPress: onYes },
    ]);

  if (!info && !error) return <Screen title="الغرفة" back><Loading /></Screen>;
  if (!info) return <Screen title="الغرفة" back><ErrorState message={error} onRetry={load} /></Screen>;

  const room = info.room;
  const isManager = room.my_role === 'owner' || room.my_role === 'moderator';
  const isOwner = room.my_role === 'owner';
  const withMedia = memories.filter((m) => m.media?.length);

  const tabs = [
    { key: 'photos', icon: 'grid' },
    { key: 'chat', icon: 'comment' },
    { key: 'members', icon: 'rooms' },
    ...(isManager ? [{ key: 'manage', icon: 'settings', badge: info.requests.length }] : []),
  ];

  const tabStrip = (
    <View style={{ flexDirection: 'row', borderTopWidth: 0.5, borderBottomWidth: 0.5, borderColor: C.border }}>
      {tabs.map((t) => (
        <Pressable
          key={t.key}
          onPress={() => setTab(t.key)}
          style={{
            flex: 1,
            height: 44,
            alignItems: 'center',
            justifyContent: 'center',
            borderBottomWidth: tab === t.key ? 1.5 : 0,
            borderBottomColor: C.text,
          }}
        >
          <View>
            <Icon name={t.icon} size={24} color={tab === t.key ? C.text : C.textMuted} strokeWidth={tab === t.key ? 2.3 : 1.8} />
            {t.badge > 0 ? (
              <View style={{ position: 'absolute', top: -4, right: -8, minWidth: 16, height: 16, borderRadius: 8, backgroundColor: C.heart, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 }}>
                <Text variant="small" bold color={C.white} style={{ fontSize: 10, lineHeight: 15, textAlign: 'center' }}>{t.badge}</Text>
              </View>
            ) : null}
          </View>
        </Pressable>
      ))}
    </View>
  );

  const infoBlock = (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingTop: 12, gap: 8 }}>
        <View
          style={{
            width: 84,
            height: 84,
            borderRadius: 42,
            borderWidth: 3,
            borderColor: STORY_GRADIENT[1],
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: C.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontFamily: FONTS.black, fontSize: 30, lineHeight: 42, textAlign: 'center' }}>
              {Array.from(room.name || '؟')[0]}
            </Text>
          </View>
        </View>
        <View style={{ flex: 1, flexDirection: 'row' }}>
          <Stat value={withMedia.length} label="ذكريات" />
          <Stat value={info.members.length} label="أعضاء" />
        </View>
      </View>
      <View style={{ paddingHorizontal: 14, paddingTop: 8, gap: 2 }}>
        <Text bold>{room.name}</Text>
        {room.description ? <Text>{room.description}</Text> : null}
        <Text variant="caption" muted>{ROLE[room.my_role]}</Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingVertical: 12 }}>
        <SmallButton primary title="إضافة ذكرى" onPress={() => router.push(`/memory/new?roomId=${room.id}`)} />
        <SmallButton title="المحادثة" onPress={() => setTab('chat')} />
      </View>
    </View>
  );

  const refresh = (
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
  );

  return (
    <Screen title={room.name} back padded={false}>
      {tab === 'chat' ? (
        <View style={{ flex: 1 }}>
          {tabStrip}
          <View style={{ flex: 1, paddingHorizontal: 12 }}>
            <RoomChat key={`${room.id}-${targetMessageId || 'latest'}`} roomId={room.id} targetMessageId={targetMessageId || null} />
          </View>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: 28 }} refreshControl={refresh}>
          {infoBlock}
          {tabStrip}

          {tab === 'photos' ? (
            withMedia.length === 0 ? (
              <View style={{ height: 320 }}>
                <EmptyState
                  icon="camera"
                  title="الغرفة فارغة"
                  hint="أضف أول ذكرى لهذه الغرفة."
                  actionTitle="مشاركة ذكرى"
                  onAction={() => router.push(`/memory/new?roomId=${room.id}`)}
                />
              </View>
            ) : (
              <PhotoGrid memories={withMedia} width={width} onPress={(m) => router.push(`/viewer?id=${m.id}`)} />
            )
          ) : null}

          {tab === 'members'
            ? info.members.map((m) => (
                <View key={m.user_id} style={{ paddingHorizontal: 14, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <Avatar profile={m} size={46} />
                  <View style={{ flex: 1 }}>
                    <Text bold numberOfLines={1}>{m.display_name}</Text>
                    <Text variant="caption" muted>{ROLE[m.role]}</Text>
                  </View>
                  {isManager && m.role !== 'owner' && m.user_id !== me?.id && (isOwner || m.role === 'member') ? (
                    <Pressable
                      onPress={() =>
                        confirm('إزالة عضو', `إزالة ${m.display_name} من الغرفة؟`, () =>
                          act(() => api.removeMember(room.id, m.user_id), 'تمت الإزالة'),
                        )
                      }
                      style={{ paddingHorizontal: 16, height: 32, borderRadius: 8, backgroundColor: C.surfaceAlt, justifyContent: 'center' }}
                    >
                      <Text bold variant="caption">إزالة</Text>
                    </Pressable>
                  ) : null}
                </View>
              ))
            : null}

          {tab === 'manage' && isManager ? (
            <View style={{ paddingTop: 8 }}>
              <Text bold style={{ paddingHorizontal: 14, paddingVertical: 6 }}>طلبات الانضمام</Text>
              {info.requests.length === 0 ? (
                <Text muted style={{ paddingHorizontal: 14 }}>لا توجد طلبات معلّقة.</Text>
              ) : (
                info.requests.map((q) => (
                  <View key={q.id} style={{ paddingHorizontal: 14, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <Avatar profile={{ id: q.profile?.id, avatar_id: q.avatar_id, avatar_url: q.avatar_url }} size={46} />
                    <View style={{ flex: 1 }}>
                      <Text bold numberOfLines={1}>{q.display_name}</Text>
                      <Text variant="caption" muted style={{ writingDirection: 'ltr' }}>@{q.username}</Text>
                    </View>
                    <Pressable
                      onPress={() => act(() => api.reviewRequest(q.id, 'approved'), 'تم قبول العضو')}
                      style={{ paddingHorizontal: 14, height: 32, borderRadius: 8, backgroundColor: C.primary, justifyContent: 'center' }}
                    >
                      <Text bold variant="caption" color={C.onPrimary}>قبول</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => act(() => api.reviewRequest(q.id, 'rejected'), 'تم الرفض')}
                      style={{ paddingHorizontal: 14, height: 32, borderRadius: 8, backgroundColor: C.surfaceAlt, justifyContent: 'center' }}
                    >
                      <Text bold variant="caption">رفض</Text>
                    </Pressable>
                  </View>
                ))
              )}
              <Text variant="caption" muted style={{ paddingHorizontal: 14, paddingTop: 16 }}>
                يُعرض رمز الدعوة مرة واحدة عند إنشاء الغرفة. احتفظ به في مكان آمن لمشاركته مع الآخرين.
              </Text>
            </View>
          ) : null}
        </ScrollView>
      )}
    </Screen>
  );
}
