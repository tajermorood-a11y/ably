import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Pressable, FlatList, KeyboardAvoidingView, Platform, Alert, TextInput } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Screen from '../src/components/Screen';
import Text from '../src/components/Text';
import Icon from '../src/components/Icon';
import Avatar from '../src/components/Avatar';
import MemoryCard from '../src/components/MemoryCard';
import { Loading, ErrorState } from '../src/components/EmptyState';
import { showToast } from '../src/components/Toast';
import { useColors } from '../src/store/themeStore';
import { useAuthStore } from '../src/store/authStore';
import { useMediaStore } from '../src/store/mediaStore';
import * as api from '../src/lib/api';
import { loadWithCache } from '../src/lib/cache';
import { useDataStore } from '../src/store/dataStore';
import { timeAgo } from '../src/lib/format';
import { FONTS, LIMITS } from '../src/constants/config';

// صفحة المنشور: البطاقة الكاملة ثم التعليقات، وشريط كتابة التعليق مثبّت في الأسفل
export default function Viewer() {
  const C = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { id } = useLocalSearchParams();
  const me = useAuthStore((s) => s.user);
  const ensure = useMediaStore((s) => s.ensure);

  const [mem, setMem] = useState(null);
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [anon, setAnon] = useState(false);
  const [sending, setSending] = useState(false);
  const likeBusy = useRef(false);
  const inputRef = useRef(null);
  const syncTick = useDataStore((s) => s.syncTick);

  const load = useCallback(async () => {
    setError('');
    const res = await loadWithCache(
      `memory:${id}`,
      () => api.getMemory(id),
      (m) => {
        setMem(m);
        ensure(m.media.slice(0, 3).map((x) => x.id), 'full').catch(() => {});
      },
    );
    if (!res.ok) {
      if (!res.network) {
        setMem(null);
        setError(res.error?.message || 'تعذّر فتح الذكرى.');
      } else if (!res.hadCache) {
        setError(res.error?.message || 'تعذّر التحميل');
      }
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load, syncTick]);

  const like = async () => {
    if (likeBusy.current || !mem) return;
    likeBusy.current = true;
    const prev = mem;
    setMem({ ...mem, liked: !mem.liked, like_count: mem.like_count + (mem.liked ? -1 : 1) });
    try {
      const r = await api.toggleLike(mem.id);
      setMem((m) => ({ ...m, liked: r.liked, like_count: r.count }));
    } catch (e) {
      setMem(prev);
      showToast(e.message, 'error');
    }
    likeBusy.current = false;
  };

  const send = async () => {
    if (sending || !text.trim()) return;
    setSending(true);
    try {
      await api.addComment(mem.id, text, anon && mem.allow_anonymous);
      setText('');
      await load();
    } catch (e) {
      showToast(e.message, 'error');
    }
    setSending(false);
  };

  const removeComment = (c) =>
    Alert.alert('حذف التعليق', 'هل تريد حذف هذا التعليق؟', [
      { text: 'إلغاء', style: 'cancel' },
      {
        text: 'حذف',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.deleteComment(c.id);
            await load();
          } catch (e) {
            showToast(e.message, 'error');
          }
        },
      },
    ]);

  const removeMemory = () =>
    Alert.alert('حذف الذكرى', 'سيتم حذف الذكرى وصورها وتعليقاتها.', [
      { text: 'إلغاء', style: 'cancel' },
      {
        text: 'حذف',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.deleteMemory(mem.id);
            router.back();
          } catch (e) {
            showToast(e.message, 'error');
          }
        },
      },
    ]);

  if (!mem && !error) return <Screen title="المنشور" back><Loading label="جارٍ فتح الذكرى…" /></Screen>;
  if (!mem) return <Screen title="المنشور" back><ErrorState message={error} onRetry={load} /></Screen>;

  const canDeleteMemory = mem.my_role === 'owner' || mem.my_role === 'moderator' || mem.author_is_me;
  const canModerate = mem.my_role === 'owner' || mem.my_role === 'moderator';

  const header = (
    <View>
      <MemoryCard
        memory={mem}
        detail
        onLike={like}
        onOpen={() => inputRef.current?.focus()}
        canMore={canDeleteMemory}
        onMore={() =>
          Alert.alert('خيارات المنشور', undefined, [
            { text: 'حذف الذكرى', style: 'destructive', onPress: removeMemory },
            { text: 'إلغاء', style: 'cancel' },
          ])
        }
      />
      <View style={{ height: 0.5, backgroundColor: C.border, marginTop: 8 }} />
      {mem.comments.length === 0 ? (
        <Text muted style={{ textAlign: 'center', paddingVertical: 28 }}>
          لا توجد تعليقات بعد. كن أول من يعلّق.
        </Text>
      ) : null}
    </View>
  );

  return (
    <Screen title="المنشور" back padded={false}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <FlatList
          data={mem.comments}
          keyExtractor={(c) => c.id}
          ListHeaderComponent={header}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: 12 }}
          renderItem={({ item: c }) => (
            <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 12, paddingVertical: 8 }}>
              {c.author ? (
                <Avatar profile={c.author} size={34} />
              ) : (
                <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: C.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="eye" size={17} color={C.textMuted} />
                </View>
              )}
              <View style={{ flex: 1 }}>
                <Text>
                  <Text bold>
                    {c.author ? c.author.display_name : 'مجهول'}
                    {c.is_mine && c.is_anonymous ? ' (أنت)' : ''}{' '}
                  </Text>
                  {c.body}
                </Text>
                <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
                  <Text variant="small" muted>{timeAgo(c.created_at)}</Text>
                  {c.is_mine || canModerate ? (
                    <Pressable onPress={() => removeComment(c)} hitSlop={8}>
                      <Text variant="small" bold muted>حذف</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            </View>
          )}
        />

        <View style={{ borderTopWidth: 0.5, borderTopColor: C.border, paddingBottom: insets.bottom + 6, backgroundColor: C.bg }}>
          {mem.allow_anonymous ? (
            <Pressable onPress={() => setAnon(!anon)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingTop: 8 }}>
              <View
                style={{
                  width: 20,
                  height: 20,
                  borderRadius: 10,
                  borderWidth: 1.5,
                  borderColor: anon ? C.primary : C.border,
                  backgroundColor: anon ? C.primary : 'transparent',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {anon ? <Icon name="check" size={12} color={C.onPrimary} strokeWidth={3} /> : null}
              </View>
              <Text variant="caption">تعليق مجهول</Text>
            </Pressable>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingTop: 8 }}>
            <Avatar profile={me} size={32} />
            <TextInput
              ref={inputRef}
              value={text}
              onChangeText={setText}
              placeholder="أضف تعليقاً…"
              placeholderTextColor={C.textMuted}
              maxLength={LIMITS.maxComment}
              multiline
              style={{
                flex: 1,
                minHeight: 40,
                maxHeight: 100,
                borderRadius: 20,
                borderWidth: 1,
                borderColor: C.border,
                color: C.text,
                fontFamily: FONTS.regular,
                fontSize: 14,
                paddingHorizontal: 14,
                paddingVertical: 8,
                textAlign: 'right',
                writingDirection: 'rtl',
              }}
            />
            <Pressable onPress={send} disabled={sending || !text.trim()} hitSlop={8} style={{ opacity: sending || !text.trim() ? 0.4 : 1 }}>
              <Text bold color={C.primary}>نشر</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}
