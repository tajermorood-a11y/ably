import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, View, Pressable, RefreshControl, TextInput } from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import Screen from '../../src/components/Screen';
import Text from '../../src/components/Text';
import Icon from '../../src/components/Icon';
import EmptyState, { Loading, ErrorState } from '../../src/components/EmptyState';
import { showToast } from '../../src/components/Toast';
import { useColors } from '../../src/store/themeStore';
import { listMyRooms, listMyRequests, cancelRequest } from '../../src/lib/api';
import { loadWithCache } from '../../src/lib/cache';
import { useDataStore } from '../../src/store/dataStore';
import { FONTS } from '../../src/constants/config';

const ROLE = { owner: 'مالك', moderator: 'مشرف', member: 'عضو' };
const STATUS = { pending: 'قيد المراجعة', approved: 'تم القبول', rejected: 'مرفوض', cancelled: 'ملغي' };

// شاشة الغرف على طريقة SearchView: حقل بحث رمادي ثم قائمة صفوف
export default function Rooms() {
  const C = useColors();
  const router = useRouter();
  const [rooms, setRooms] = useState(null);
  const [requests, setRequests] = useState([]);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [q, setQ] = useState('');
  const syncTick = useDataStore((s) => s.syncTick);

  const load = useCallback(async () => {
    setError('');
    const res = await loadWithCache(
      'rooms-tab',
      async () => {
        const [r, req] = await Promise.all([listMyRooms(), listMyRequests()]);
        return { rooms: r, requests: req.filter((x) => x.status === 'pending' || x.status === 'rejected').slice(0, 8) };
      },
      (data) => {
        setRooms(data.rooms);
        setRequests(data.requests);
      },
    );
    if (!res.ok && !res.hadCache) setError(res.error?.message || 'تعذّر التحميل');
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load, syncTick]),
  );

  const cancel = async (id) => {
    try {
      await cancelRequest(id);
      showToast('تم إلغاء الطلب', 'success');
      load();
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!rooms) return [];
    return term ? rooms.filter((r) => `${r.name} ${r.description || ''}`.toLowerCase().includes(term)) : rooms;
  }, [rooms, q]);

  const right = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Pressable onPress={() => router.push('/join')} hitSlop={8} style={{ padding: 6 }}>
        <Icon name="key" size={24} color={C.text} />
      </Pressable>
      <Pressable onPress={() => router.push('/room/new')} hitSlop={8} style={{ padding: 6 }}>
        <Icon name="plus-square" size={26} color={C.text} />
      </Pressable>
    </View>
  );

  const searchBox = (
    <View
      style={{
        marginHorizontal: 12,
        marginVertical: 10,
        height: 38,
        borderRadius: 10,
        backgroundColor: C.surfaceAlt,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 10,
        gap: 8,
      }}
    >
      <Icon name="search" size={18} color={C.textMuted} />
      <TextInput
        value={q}
        onChangeText={setQ}
        placeholder="ابحث في غرفك"
        placeholderTextColor={C.textMuted}
        style={{ flex: 1, color: C.text, fontFamily: FONTS.medium, fontSize: 14, textAlign: 'right', writingDirection: 'rtl', paddingVertical: 0 }}
      />
      {q ? (
        <Pressable onPress={() => setQ('')} hitSlop={8}>
          <Icon name="close" size={16} color={C.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );

  const requestsBlock = requests.length ? (
    <View style={{ paddingHorizontal: 12, paddingBottom: 6 }}>
      <Text bold style={{ marginVertical: 6 }}>طلبات الانضمام</Text>
      {requests.map((r) => (
        <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
          <View style={{ flex: 1 }}>
            <Text bold numberOfLines={1}>{r.room_name}</Text>
            <Text variant="caption" color={r.status === 'rejected' ? C.danger : C.textMuted}>{STATUS[r.status]}</Text>
          </View>
          {r.status === 'pending' ? (
            <Pressable
              onPress={() => cancel(r.id)}
              style={{ paddingHorizontal: 16, height: 32, borderRadius: 8, backgroundColor: C.surfaceAlt, justifyContent: 'center' }}
            >
              <Text bold variant="caption">إلغاء</Text>
            </Pressable>
          ) : null}
        </View>
      ))}
    </View>
  ) : null;

  let body;
  if (rooms === null && !error) body = <Loading />;
  else if (error && rooms === null) body = <ErrorState message={error} onRetry={load} />;
  else
    body = (
      <FlatList
        data={filtered}
        keyExtractor={(r) => r.id}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View>
            {searchBox}
            {!q ? requestsBlock : null}
          </View>
        }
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
        ListEmptyComponent={
          q ? (
            <EmptyState icon="search" title="لا نتائج" hint="جرّب اسماً آخر للغرفة." />
          ) : (
            <EmptyState
              icon="rooms"
              title="لا توجد غرف بعد"
              hint="أنشئ غرفة جديدة وشارك رمز الدعوة، أو انضم إلى غرفة برمز من صديق."
              actionTitle="إنشاء غرفة"
              onAction={() => router.push('/room/new')}
            />
          )
        }
        contentContainerStyle={{ flexGrow: 1, paddingBottom: 20 }}
        renderItem={({ item: r }) => (
          <Pressable
            onPress={() => router.push(`/room/${r.id}`)}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              paddingHorizontal: 12,
              paddingVertical: 8,
              backgroundColor: pressed ? C.surfaceAlt : 'transparent',
            })}
          >
            <View
              style={{
                width: 54,
                height: 54,
                borderRadius: 27,
                backgroundColor: C.surfaceAlt,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ fontFamily: FONTS.black, fontSize: 22, lineHeight: 32, textAlign: 'center' }}>
                {Array.from(r.name || '؟')[0]}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text bold numberOfLines={1}>{r.name}</Text>
              <Text variant="caption" muted numberOfLines={1}>
                {r.description || `${ROLE[r.my_role]} · ${r.member_count} عضو`}
              </Text>
              {r.description ? (
                <Text variant="small" muted>{ROLE[r.my_role]} · {r.member_count} عضو</Text>
              ) : null}
            </View>
            {r.pending_count > 0 ? (
              <View style={{ backgroundColor: C.primary, borderRadius: 10, minWidth: 20, height: 20, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' }}>
                <Text variant="small" bold color={C.white} style={{ lineHeight: 18 }}>{r.pending_count}</Text>
              </View>
            ) : null}
          </Pressable>
        )}
      />
    );

  return (
    <Screen title="الغرف" right={right} tabs padded={false} large>
      {body}
    </Screen>
  );
}
