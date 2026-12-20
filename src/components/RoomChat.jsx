import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  TextInput,
  View,
} from 'react-native';
import Text from './Text';
import Icon from './Icon';
import { useColors } from '../store/themeStore';
import { useAuthStore } from '../store/authStore';
import { useDataStore } from '../store/dataStore';
import { FONTS } from '../constants/config';
import { timeAgo } from '../lib/format';
import { readCache, writeCache } from '../lib/cache';
import * as api from '../lib/api';

const PAGE = 60;
const NEAR_NEWEST = 120; // بالبكسل من أحدث رسالة: ضمن هذه المسافة نعتبر المستخدم «في الأسفل»

const bySeq = (a, b) => Number(a.seq) - Number(b.seq);

// دمج بالمعرّف (لا تكرار) مع الحفاظ على ترتيب seq
function mergeById(current, incoming) {
  if (!incoming.length) return current;
  const map = new Map(current.map((m) => [m.id, m]));
  incoming.forEach((m) => map.set(m.id, { ...map.get(m.id), ...m }));
  return [...map.values()].sort(bySeq);
}

// عند تحميل «الأحدث»: إن كانت بين المحفوظ والحديث فجوة (رسائل كثيرة وصلت) نستبدل بالحديث كي لا نُظهر فجوة كأنها متصلة
function mergeLatest(current, fresh) {
  if (!current.length || !fresh.length) return fresh.length ? fresh : current;
  const lastKnown = Number(current[current.length - 1].seq);
  const firstFresh = Number(fresh[0].seq);
  if (firstFresh > lastKnown + 1) return fresh;
  return mergeById(current, fresh);
}

// المحادثة: FlatList مقلوبة (inverted) فتبدأ دائماً عند أحدث رسالة دون أي تمرير برمجي أو وميض،
// والرسائل القديمة تُحمَّل عند الصعود. Realtime يدمج بالمعرّف، ولا نقفز للأسفل إن كان المستخدم يتصفح رسائل أقدم.
export default function RoomChat({ roomId, targetMessageId = null }) {
  const C = useColors();
  const me = useAuthStore((s) => s.user);
  const syncTick = useDataStore((s) => s.syncTick);
  const online = useDataStore((s) => s.online);
  const listRef = useRef(null);
  const nearNewest = useRef(true);
  const didTarget = useRef(!targetMessageId);
  const subscribed = useRef(false);
  const latestMode = useRef(!targetMessageId); // هل القائمة تنتهي بأحدث رسائل الغرفة فعلاً؟
  const messagesRef = useRef([]);
  const noMoreOlder = useRef(false);

  const [messages, setMessages] = useState([]);
  const [value, setValue] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState('');
  const [newBelow, setNewBelow] = useState(0);
  const [showList, setShowList] = useState(!targetMessageId);
  const [notLatest, setNotLatest] = useState(!!targetMessageId);

  const setMsgs = useCallback((updater) => {
    setMessages((cur) => {
      const next = typeof updater === 'function' ? updater(cur) : updater;
      messagesRef.current = next;
      return next;
    });
  }, []);

  // ---- التحميل الأولي: المحفوظ فوراً ثم الأحدث من الخادم ----
  const loadLatest = useCallback(async () => {
    setError('');
    latestMode.current = true;
    setNotLatest(false);
    const cached = await readCache(`chat:${roomId}`);
    if (cached?.data?.length) {
      setMsgs((cur) => (cur.length ? cur : cached.data));
      setLoading(false);
    }
    try {
      const rows = await api.listRoomChatMessages(roomId, null);
      noMoreOlder.current = rows.length < PAGE;
      setMsgs((cur) => mergeLatest(cur, rows));
      setLoading(false);
    } catch (e) {
      setLoading(false);
      if (!api.isNetworkError(e)) {
        // رفض (لم تعد عضواً مثلاً): لا نُبقي الرسائل المحفوظة ظاهرة
        setMsgs([]);
        setError(e.message || 'تعذر تحميل المحادثة.');
      } else if (!cached?.data?.length) {
        setError(e.message || 'تعذر تحميل المحادثة.');
      }
    }
  }, [roomId, setMsgs]);

  const loadAround = useCallback(async () => {
    setError('');
    latestMode.current = false;
    try {
      const rows = await api.listRoomChatMessages(roomId, targetMessageId);
      noMoreOlder.current = false;
      setMsgs(rows);
      setNotLatest(true);
      setLoading(false);
    } catch (e) {
      setLoading(false);
      setShowList(true);
      setError(e.message || 'تعذر تحميل المحادثة.');
    }
  }, [roomId, targetMessageId, setMsgs]);

  useEffect(() => {
    didTarget.current = !targetMessageId;
    setShowList(!targetMessageId);
    setMsgs([]);
    setLoading(true);
    noMoreOlder.current = false;
    if (targetMessageId) loadAround();
    else loadLatest();
  }, [roomId, targetMessageId]);

  // ---- حفظ آخر الرسائل محلياً (فقط حين تكون القائمة منتهية بأحدث الرسائل) ----
  useEffect(() => {
    if (!latestMode.current || !messages.length) return undefined;
    const t = setTimeout(() => writeCache(`chat:${roomId}`, messages.slice(-PAGE)), 800);
    return () => clearTimeout(t);
  }, [messages, roomId]);

  // ---- سدّ الفجوة: كل ما بعد آخر seq معروف (بعد انقطاع/إعادة اشتراك/عودة الإنترنت) ----
  const catchUp = useCallback(async () => {
    if (!latestMode.current) return;
    const list = messagesRef.current;
    const lastSeq = list.length ? Number(list[list.length - 1].seq) : 0;
    try {
      const rows = lastSeq ? await api.listNewerRoomChatMessages(roomId, lastSeq) : await api.listRoomChatMessages(roomId, null);
      if (rows.length) setMsgs((cur) => mergeById(cur, rows));
    } catch (e) {
      // سيُعاد عند الاتصال التالي
    }
  }, [roomId, setMsgs]);

  useEffect(() => {
    if (syncTick > 0) catchUp();
  }, [syncTick]);

  // ---- Realtime ----
  useEffect(() => {
    let active = true;
    subscribed.current = false;
    const unsubscribe = api.subscribeRoomChatMessages(
      roomId,
      async (row) => {
        if (!active || !row?.id) return;
        if (messagesRef.current.some((m) => m.id === row.id)) return; // وصلت من نتيجة الإرسال أو سابقاً
        let full = null;
        try {
          full = await api.getRoomChatMessage(row.id); // مع اسم المرسل وصورته
        } catch (e) {
          full = null;
        }
        if (!active) return;
        const incoming = full || row;
        setMsgs((cur) => (cur.some((m) => m.id === incoming.id) ? cur : mergeById(cur, [incoming])));
        if (incoming.sender_id !== me?.id && !nearNewest.current) setNewBelow((n) => n + 1);
        else if (nearNewest.current && latestMode.current) requestAnimationFrame(() => listRef.current?.scrollToOffset({ offset: 0, animated: true }));
      },
      (status) => {
        if (!active) return;
        if (status === 'SUBSCRIBED') {
          // أول اشتراك: التحميل الأولي يكفي؛ ما بعده (إعادة اتصال) نسدّ الفجوة
          if (subscribed.current) catchUp();
          subscribed.current = true;
        }
      },
    );
    return () => {
      active = false;
      unsubscribe();
    };
  }, [roomId, me?.id]);

  // ---- التمرير ----
  const data = useMemo(() => [...messages].reverse(), [messages]); // الأحدث أولاً (القائمة مقلوبة)

  const scrollToTarget = useCallback(() => {
    if (didTarget.current || !targetMessageId) return;
    const index = data.findIndex((item) => item.id === targetMessageId);
    if (index < 0) return;
    didTarget.current = true;
    listRef.current?.scrollToIndex({ index, animated: false, viewPosition: 0.5 });
    setTimeout(() => setShowList(true), 80);
  }, [data, targetMessageId]);

  useEffect(() => {
    // أمان: لا تبقى القائمة مخفية إن تعذّر الوصول للرسالة المستهدفة
    if (!targetMessageId) return undefined;
    const t = setTimeout(() => setShowList(true), 1500);
    return () => clearTimeout(t);
  }, [targetMessageId]);

  const onScrollToIndexFailed = (info) => {
    listRef.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: false });
    setTimeout(() => {
      listRef.current?.scrollToIndex({ index: info.index, animated: false, viewPosition: 0.5 });
      setTimeout(() => setShowList(true), 80);
    }, 150);
  };

  const onScroll = (e) => {
    const near = e.nativeEvent.contentOffset.y < NEAR_NEWEST;
    nearNewest.current = near;
    if (near && newBelow) setNewBelow(0);
  };

  const goNewest = async () => {
    setNewBelow(0);
    if (!latestMode.current) {
      didTarget.current = true;
      setMsgs([]);
      setLoading(true);
      await loadLatest();
    }
    requestAnimationFrame(() => listRef.current?.scrollToOffset({ offset: 0, animated: true }));
  };

  const loadOlder = async () => {
    if (loadingOlder || noMoreOlder.current || !messagesRef.current.length || loading) return;
    setLoadingOlder(true);
    try {
      const firstSeq = Number(messagesRef.current[0].seq);
      const rows = await api.listOlderRoomChatMessages(roomId, firstSeq);
      if (rows.length < 40) noMoreOlder.current = true;
      setMsgs((cur) => mergeById(cur, rows));
    } catch (e) {
      // يُعاد عند الصعود التالي
    }
    setLoadingOlder(false);
  };

  // ---- الإرسال: لا نعتبره ناجحاً إلا بعد وصوله للخادم ----
  const send = async () => {
    const body = value.trim();
    if (!body || sending) return;
    setSending(true);
    setError('');
    try {
      const created = await api.sendRoomChatMessage(roomId, body);
      setMsgs((cur) => (cur.some((m) => m.id === created.id) ? cur : mergeById(cur, [created])));
      setValue('');
      setNewBelow(0);
      if (!latestMode.current) {
        await goNewest();
      } else {
        requestAnimationFrame(() => listRef.current?.scrollToOffset({ offset: 0, animated: true }));
      }
    } catch (e) {
      setError(e.message || 'تعذر إرسال الرسالة.');
    } finally {
      setSending(false);
    }
  };

  const renderMessage = ({ item }) => {
    const mine = item.sender_id === me?.id;
    const highlighted = item.id === targetMessageId;
    return (
      <View style={{ width: '100%', alignItems: mine ? 'flex-start' : 'flex-end', paddingVertical: 4 }}>
        <View
          style={{
            maxWidth: '88%',
            minWidth: 72,
            paddingHorizontal: 13,
            paddingVertical: 9,
            borderRadius: 20,
            backgroundColor: mine ? C.primary : C.surfaceAlt,
            borderWidth: highlighted ? 2 : 0,
            borderColor: highlighted ? C.heart : 'transparent',
          }}
        >
          {!mine ? (
            <Text variant="caption" bold color={C.textMuted} style={{ marginBottom: 3 }}>
              {item.profiles?.display_name || 'عضو'}
            </Text>
          ) : null}
          <Text color={mine ? C.onPrimary : C.text} style={{ lineHeight: 23 }}>
            {item.body}
          </Text>
          <Text
            variant="caption"
            color={mine ? C.onPrimary : C.textMuted}
            style={{ opacity: 0.72, marginTop: 4, textAlign: 'left' }}
          >
            {timeAgo(item.created_at)}
          </Text>
        </View>
      </View>
    );
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, minHeight: 0 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
    >
      <View style={{ flex: 1, minHeight: 0, gap: 10 }}>
        {loading ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator color={C.primary} />
          </View>
        ) : error && messages.length === 0 ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 }}>
            <Text color={C.danger} style={{ textAlign: 'center' }}>{error}</Text>
            <Pressable onPress={() => { setLoading(true); (targetMessageId ? loadAround : loadLatest)(); }} style={{ padding: 10 }}>
              <Text bold color={C.primary}>إعادة المحاولة</Text>
            </Pressable>
          </View>
        ) : (
          <View style={{ flex: 1, opacity: showList ? 1 : 0 }}>
            <FlatList
              ref={listRef}
              data={data}
              inverted
              keyExtractor={(item) => item.id}
              renderItem={renderMessage}
              contentContainerStyle={{ flexGrow: 1, paddingVertical: 10 }}
              keyboardShouldPersistTaps="handled"
              onScroll={onScroll}
              scrollEventThrottle={64}
              onContentSizeChange={scrollToTarget}
              onScrollToIndexFailed={onScrollToIndexFailed}
              onEndReached={loadOlder}
              onEndReachedThreshold={0.4}
              maintainVisibleContentPosition={{ minIndexForVisible: 0, autoscrollToTopThreshold: 80 }}
              ListFooterComponent={loadingOlder ? <ActivityIndicator color={C.textMuted} style={{ padding: 12 }} /> : null}
              ListEmptyComponent={(
                <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 48, transform: [{ scaleY: -1 }] }}>
                  <Icon name="comment" size={30} color={C.textMuted} />
                  <Text bold style={{ marginTop: 10 }}>ابدأ المحادثة</Text>
                  <Text variant="caption" muted>أرسل أول رسالة لأعضاء الغرفة.</Text>
                </View>
              )}
            />
            {newBelow > 0 || notLatest ? (
              <Pressable
                onPress={goNewest}
                style={{
                  position: 'absolute',
                  bottom: 10,
                  alignSelf: 'center',
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  backgroundColor: C.primary,
                  borderRadius: 18,
                  paddingHorizontal: 14,
                  paddingVertical: 7,
                }}
              >
                <Text variant="caption" bold color={C.onPrimary}>
                  {newBelow > 0 ? `${newBelow} رسالة جديدة` : 'إلى أحدث الرسائل'}
                </Text>
              </Pressable>
            ) : null}
          </View>
        )}

        {error && messages.length > 0 ? (
          <Text variant="caption" color={C.danger}>{error}</Text>
        ) : null}
        {!online ? <Text variant="caption" muted style={{ textAlign: 'center' }}>لا يوجد اتصال: يمكنك قراءة الرسائل المحفوظة، ولن يُرسل شيء حتى يعود الاتصال.</Text> : null}

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'flex-end',
            gap: 8,
            paddingTop: 8,
            paddingBottom: 8,
            borderTopWidth: 0.5,
            borderTopColor: C.border,
          }}
        >
          <TextInput
            value={value}
            onChangeText={setValue}
            placeholder="اكتب رسالة..."
            placeholderTextColor={C.textMuted}
            multiline
            maxLength={4000}
            editable={!sending}
            textAlign="right"
            textAlignVertical="center"
            style={{
              flex: 1,
              minHeight: 46,
              maxHeight: 120,
              paddingHorizontal: 14,
              paddingVertical: 11,
              borderRadius: 22,
              borderWidth: 1,
              borderColor: C.border,
              backgroundColor: C.bg,
              color: C.text,
              fontFamily: FONTS.medium,
              fontSize: 14,
              writingDirection: 'rtl',
            }}
          />
          <Pressable
            onPress={send}
            disabled={!value.trim() || sending}
            accessibilityRole="button"
            accessibilityLabel="إرسال الرسالة"
            style={{
              width: 46,
              height: 46,
              borderRadius: 23,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: !value.trim() || sending ? C.surfaceAlt : C.primary,
              opacity: sending ? 0.6 : 1,
            }}
          >
            {sending ? <ActivityIndicator size="small" color={C.textMuted} /> : <Icon name="send" size={19} color={!value.trim() ? C.textMuted : C.onPrimary} />}
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
