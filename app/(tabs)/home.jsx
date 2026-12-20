import React, { useCallback, useRef, useState } from 'react';
import { FlatList, RefreshControl, View, Pressable, Alert, ActivityIndicator } from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Text from '../../src/components/Text';
import Icon from '../../src/components/Icon';
import MemoryCard from '../../src/components/MemoryCard';
import Stories from '../../src/components/Stories';
import EmptyState, { Loading, ErrorState } from '../../src/components/EmptyState';
import { showToast } from '../../src/components/Toast';
import { useColors } from '../../src/store/themeStore';
import { useMediaStore } from '../../src/store/mediaStore';
import { useAuthStore } from '../../src/store/authStore';
import { listMemories, listMyRooms, toggleLike, deleteMemory } from '../../src/lib/api';
import { loadWithCache } from '../../src/lib/cache';
import { useDataStore } from '../../src/store/dataStore';
import { FONTS } from '../../src/constants/config';

const PAGE = 20;

export default function Home() {
  const C = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const me = useAuthStore((s) => s.user);
  const ensure = useMediaStore((s) => s.ensure);
  const [items, setItems] = useState(null);
  const [rooms, setRooms] = useState([]);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [more, setMore] = useState(false);
  const [done, setDone] = useState(false);
  const likeBusy = useRef(new Set());
  const syncTick = useDataStore((s) => s.syncTick);

  const prefetch = (list) => ensure(list.flatMap((m) => m.media.slice(0, 1).map((x) => x.id)), 'full').catch(() => {});

  const load = useCallback(async () => {
    setError('');
    // المحفوظ يظهر فوراً، ثم يُستبدل بالأحدث عند نجاح الاتصال؛ ولا يُمسح عند الفشل
    const res = await loadWithCache(
      'feed',
      async () => {
        const [mem, myRooms] = await Promise.all([listMemories({ limit: PAGE }), listMyRooms()]);
        return { mem, rooms: myRooms };
      },
      (data) => {
        const withMedia = data.mem.filter((m) => m.media?.length);
        setItems(withMedia);
        setRooms(data.rooms);
        setDone(data.mem.length < PAGE);
        prefetch(withMedia);
      },
    );
    if (!res.ok && !res.hadCache) setError(res.error?.message || 'تعذّر التحميل');
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load, syncTick]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const loadMore = async () => {
    if (more || done || !items?.length) return;
    setMore(true);
    try {
      const before = items[items.length - 1].created_at;
      const next = await listMemories({ limit: PAGE, before });
      const withMedia = next.filter((m) => m.media?.length);
      setItems((cur) => [...cur, ...withMedia.filter((n) => !cur.some((c) => c.id === n.id))]);
      setDone(next.length < PAGE);
      prefetch(withMedia);
    } catch (e) {
      showToast(e.message, 'error');
    }
    setMore(false);
  };

  const like = async (m) => {
    if (likeBusy.current.has(m.id)) return;
    likeBusy.current.add(m.id);
    const patch = (fn) => setItems((cur) => cur.map((x) => (x.id === m.id ? fn(x) : x)));
    patch((x) => ({ ...x, liked: !x.liked, like_count: x.like_count + (x.liked ? -1 : 1) }));
    try {
      const r = await toggleLike(m.id);
      patch((x) => ({ ...x, liked: r.liked, like_count: r.count }));
    } catch (e) {
      patch((x) => ({ ...x, liked: m.liked, like_count: m.like_count }));
      showToast(e.message, 'error');
    }
    likeBusy.current.delete(m.id);
  };

  const openMore = (m) =>
    Alert.alert('خيارات المنشور', undefined, [
      {
        text: 'حذف الذكرى',
        style: 'destructive',
        onPress: () =>
          Alert.alert('حذف الذكرى', 'سيتم حذف الذكرى وصورها وتعليقاتها.', [
            { text: 'إلغاء', style: 'cancel' },
            {
              text: 'حذف',
              style: 'destructive',
              onPress: async () => {
                try {
                  await deleteMemory(m.id);
                  setItems((cur) => cur.filter((x) => x.id !== m.id));
                  showToast('تم حذف الذكرى', 'success');
                } catch (e) {
                  showToast(e.message, 'error');
                }
              },
            },
          ]),
      },
      { text: 'إلغاء', style: 'cancel' },
    ]);

  const topBar = (
    <View
      style={{
        height: 52,
        paddingHorizontal: 14,
        flexDirection: 'row',
        alignItems: 'center',
        borderBottomWidth: 0.5,
        borderBottomColor: C.border,
      }}
    >
      <Text style={{ flex: 1, fontFamily: FONTS.black, fontSize: 28, lineHeight: 40 }}>ذِكرى</Text>
      <Pressable onPress={() => router.push('/memory/new')} hitSlop={10} style={{ padding: 6 }}>
        <Icon name="plus-square" size={27} color={C.text} />
      </Pressable>
    </View>
  );

  const header = (
    <Stories
      rooms={rooms}
      onOpen={(r) => router.push(`/room/${r.id}`)}
      onCreate={() => router.push('/room/new')}
    />
  );

  let body;
  if (items === null && !error) body = <Loading />;
  else if (error && items === null) body = <ErrorState message={error} onRetry={load} />;
  else {
    body = (
      <FlatList
        data={items}
        keyExtractor={(m) => m.id}
        ListHeaderComponent={header}
        renderItem={({ item }) => (
          <MemoryCard
            memory={item}
            onOpen={(m) => router.push(`/viewer?id=${m.id}`)}
            onLike={like}
            canMore={item.author_id === me?.id}
            onMore={openMore}
          />
        )}
        ListEmptyComponent={
          rooms.length > 0 ? (
            <EmptyState
              icon="camera"
              title="لا توجد ذكريات بعد"
              hint="شارك أول ذكرى بصور من لحظة تحبها، وستظهر لأعضاء الغرفة."
              actionTitle="مشاركة ذكرى"
              onAction={() => router.push('/memory/new')}
            />
          ) : (
            <EmptyState
              icon="rooms"
              title="ابدأ بغرفة"
              hint="الذكريات تعيش داخل غرف خاصة. أنشئ غرفتك أو انضم برمز دعوة من صديق."
              actionTitle="الذهاب إلى الغرف"
              onAction={() => router.push('/(tabs)/rooms')}
            />
          )
        }
        ListFooterComponent={more ? <ActivityIndicator color={C.textMuted} style={{ padding: 20 }} /> : <View style={{ height: 12 }} />}
        onEndReached={loadMore}
        onEndReachedThreshold={0.6}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={C.textMuted} colors={[C.primary]} />}
        contentContainerStyle={{ flexGrow: 1 }}
        removeClippedSubviews
        windowSize={7}
      />
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
      {topBar}
      {body}
    </View>
  );
}
