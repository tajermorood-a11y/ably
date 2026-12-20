import React, { useCallback, useState } from 'react';
import { ScrollView, View, Pressable, RefreshControl, useWindowDimensions } from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Text from '../../src/components/Text';
import Icon from '../../src/components/Icon';
import Avatar from '../../src/components/Avatar';
import PhotoGrid from '../../src/components/PhotoGrid';
import EmptyState from '../../src/components/EmptyState';
import { showToast } from '../../src/components/Toast';
import { useAuthStore } from '../../src/store/authStore';
import { useColors } from '../../src/store/themeStore';
import { useMediaStore } from '../../src/store/mediaStore';
import { listMemories, listMyRooms } from '../../src/lib/api';
import { loadWithCache } from '../../src/lib/cache';
import { useDataStore } from '../../src/store/dataStore';
import { FONTS } from '../../src/constants/config';

function Stat({ value, label }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text bold style={{ fontSize: 17, lineHeight: 24, textAlign: 'center' }}>{value}</Text>
      <Text variant="caption" muted style={{ textAlign: 'center' }}>{label}</Text>
    </View>
  );
}

// ملف شخصي بأسلوب ProfileView: صورة + إحصائيات + أزرار + «هايلايت» الغرف + شبكة الذكريات
export default function Profile() {
  const C = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const user = useAuthStore((s) => s.user);
  const ensure = useMediaStore((s) => s.ensure);
  const [mine, setMine] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const syncTick = useDataStore((s) => s.syncTick);

  const load = useCallback(async () => {
    const res = await loadWithCache(
      'profile',
      async () => {
        const [mem, r] = await Promise.all([listMemories({ limit: 100 }), listMyRooms()]);
        return { mine: mem.filter((m) => m.author_id === user?.id && m.media?.length), rooms: r };
      },
      (data) => {
        setMine(data.mine);
        setRooms(data.rooms);
        ensure(data.mine.map((m) => m.media[0].id), 'full').catch(() => {});
      },
    );
    if (!res.ok && !res.hadCache && res.error) showToast(res.error.message, 'error');
  }, [user?.id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load, syncTick]),
  );

  if (!user) return <View style={{ flex: 1, backgroundColor: C.bg }} />;

  const likes = mine.reduce((sum, m) => sum + (m.like_count || 0), 0);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
      <View
        style={{
          height: 50,
          paddingHorizontal: 14,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
        }}
      >
        <Text bold style={{ flex: 1, fontSize: 18, lineHeight: 26, writingDirection: 'ltr', textAlign: 'right' }} numberOfLines={1}>
          {user.username}
        </Text>
        <Pressable onPress={() => router.push('/settings')} hitSlop={10} style={{ padding: 6 }}>
          <Icon name="menu" size={26} color={C.text} />
        </Pressable>
      </View>

      <ScrollView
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
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, gap: 8 }}>
          <Pressable onPress={() => router.push('/avatar')}>
            <Avatar profile={user} size={84} ring />
          </Pressable>
          <View style={{ flex: 1, flexDirection: 'row' }}>
            <Stat value={mine.length} label="ذكريات" />
            <Stat value={rooms.length} label="غرف" />
            <Stat value={likes} label="إعجابات" />
          </View>
        </View>

        <View style={{ paddingHorizontal: 14, paddingTop: 10 }}>
          <Text bold>{user.display_name}</Text>
        </View>

        <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingVertical: 12 }}>
          <Pressable
            onPress={() => router.push('/edit-profile')}
            style={{ flex: 1, height: 36, borderRadius: 8, backgroundColor: C.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text bold variant="caption" style={{ textAlign: 'center' }}>تعديل الملف الشخصي</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push('/settings')}
            style={{ flex: 1, height: 36, borderRadius: 8, backgroundColor: C.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text bold variant="caption" style={{ textAlign: 'center' }}>الإعدادات</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push('/memory/new')}
            style={{ width: 36, height: 36, borderRadius: 8, backgroundColor: C.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="plus" size={20} color={C.text} strokeWidth={2.2} />
          </Pressable>
        </View>

        {rooms.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 14, gap: 16, paddingBottom: 12 }}>
            {rooms.map((r) => (
              <Pressable key={r.id} onPress={() => router.push(`/room/${r.id}`)} style={{ alignItems: 'center', gap: 4, width: 66 }}>
                <View
                  style={{
                    width: 62,
                    height: 62,
                    borderRadius: 31,
                    borderWidth: 1.5,
                    borderColor: C.border,
                    backgroundColor: C.surfaceAlt,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ fontFamily: FONTS.black, fontSize: 22, lineHeight: 32, textAlign: 'center' }}>{Array.from(r.name || '؟')[0]}</Text>
                </View>
                <Text variant="small" muted numberOfLines={1} style={{ textAlign: 'center' }}>{r.name}</Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}

        <View style={{ height: 44, borderTopWidth: 0.5, borderTopColor: C.border, alignItems: 'center', justifyContent: 'center', flexDirection: 'row' }}>
          <View style={{ flex: 1, height: '100%', alignItems: 'center', justifyContent: 'center', borderBottomWidth: 1.5, borderBottomColor: C.text }}>
            <Icon name="grid" size={24} color={C.text} />
          </View>
        </View>

        {mine.length === 0 ? (
          <View style={{ height: 300 }}>
            <EmptyState
              icon="camera"
              title="لا ذكريات بعد"
              hint="الذكريات التي تشاركها ستظهر هنا."
              actionTitle="مشاركة ذكرى"
              onAction={() => router.push('/memory/new')}
            />
          </View>
        ) : (
          <PhotoGrid memories={mine} width={width} onPress={(m) => router.push(`/viewer?id=${m.id}`)} />
        )}
      </ScrollView>
    </View>
  );
}
