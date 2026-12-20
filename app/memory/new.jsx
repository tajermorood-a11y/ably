import React, { useEffect, useState } from 'react';
import { ScrollView, View, Pressable, KeyboardAvoidingView, Platform } from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Screen from '../../src/components/Screen';
import Text from '../../src/components/Text';
import Input from '../../src/components/Input';
import Icon from '../../src/components/Icon';
import EmptyState, { Loading } from '../../src/components/EmptyState';
import { showToast } from '../../src/components/Toast';
import { useColors } from '../../src/store/themeStore';
import { listMyRooms, createMemory, deleteMemory } from '../../src/lib/api';
import { pickImages, uploadMemoryImages } from '../../src/lib/images';
import { LIMITS } from '../../src/constants/config';

// منشور جديد: معاينة الصور في الأعلى ثم الوصف، و«مشاركة» زرقاء في الشريط العلوي
export default function NewMemory() {
  const C = useColors();
  const router = useRouter();
  const params = useLocalSearchParams();
  const [rooms, setRooms] = useState(null);
  const [roomId, setRoomId] = useState(params.roomId || null);
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [assets, setAssets] = useState([]);
  const [error, setError] = useState('');
  const [progress, setProgress] = useState(null);

  useEffect(() => {
    listMyRooms()
      .then((r) => {
        setRooms(r);
        if (!roomId && r.length === 1) setRoomId(r[0].id);
      })
      .catch((e) => {
        setRooms([]);
        setError(e.message);
      });
  }, []);

  const choose = async () => {
    const res = await pickImages(LIMITS.maxImages - assets.length);
    if (res.denied) return showToast('اسمح للتطبيق بالوصول إلى الصور من إعدادات الجهاز.', 'error');
    if (res.assets.length) setAssets((a) => [...a, ...res.assets].slice(0, LIMITS.maxImages));
  };

  const submit = async () => {
    if (progress !== null) return;
    setError('');
    if (!roomId) return setError('اختر الغرفة أولاً.');
    if (title.trim().length < 1) return setError('اكتب عنواناً للذكرى.');
    if (assets.length === 0) return setError('أضف صورة واحدة على الأقل.');
    let memoryId = null;
    try {
      setProgress(0);
      const m = await createMemory(roomId, title, desc);
      memoryId = m.id;
      await uploadMemoryImages(memoryId, assets, (d, t) => setProgress(d / t));
      showToast('تمت مشاركة الذكرى', 'success');
      router.replace(`/room/${roomId}`);
    } catch (e) {
      // لا نترك ذكرى ناقصة: نحذفها ليعيد المستخدم المحاولة بنفس الصور
      if (memoryId) deleteMemory(memoryId).catch(() => {});
      setError(e.message);
      setProgress(null);
    }
  };

  const uploading = progress !== null;
  const share = (
    <Pressable onPress={submit} disabled={uploading} hitSlop={8} style={{ paddingHorizontal: 6, height: 44, justifyContent: 'center', opacity: uploading ? 0.4 : 1 }}>
      <Text bold color={C.primary}>مشاركة</Text>
    </Pressable>
  );

  if (rooms === null) return <Screen title="ذكرى جديدة" back><Loading /></Screen>;
  if (rooms.length === 0) {
    return (
      <Screen title="ذكرى جديدة" back>
        <EmptyState
          icon="rooms"
          title="تحتاج غرفة أولاً"
          hint="الذكريات تُحفظ داخل الغرف. أنشئ غرفة أو انضم إلى واحدة."
          actionTitle="الذهاب إلى الغرف"
          onAction={() => router.replace('/(tabs)/rooms')}
        />
      </Screen>
    );
  }

  return (
    <Screen title="ذكرى جديدة" back right={share} padded={false}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ paddingBottom: 28 }} keyboardShouldPersistTaps="handled">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ padding: 12, gap: 8 }} style={{ flexGrow: 0 }}>
            {assets.map((a, i) => (
              <View key={a.uri + i} style={{ width: 110, height: 138 }}>
                <Image source={{ uri: a.uri }} style={{ width: 110, height: 138, borderRadius: 6 }} contentFit="cover" />
                {!uploading ? (
                  <Pressable
                    onPress={() => setAssets((x) => x.filter((_, j) => j !== i))}
                    hitSlop={6}
                    style={{ position: 'absolute', top: 5, left: 5, width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Icon name="close" size={13} color="#FFFFFF" strokeWidth={2.6} />
                  </Pressable>
                ) : null}
              </View>
            ))}
            {assets.length < LIMITS.maxImages ? (
              <Pressable
                onPress={choose}
                disabled={uploading}
                style={{ width: 110, height: 138, borderRadius: 6, backgroundColor: C.surfaceAlt, alignItems: 'center', justifyContent: 'center', gap: 6 }}
              >
                <Icon name="plus" size={30} color={C.text} />
                <Text variant="small" muted style={{ textAlign: 'center' }}>
                  {assets.length ? 'المزيد' : 'اختر الصور'} · {assets.length}/{LIMITS.maxImages}
                </Text>
              </Pressable>
            ) : null}
          </ScrollView>

          <View style={{ paddingHorizontal: 14, gap: 14 }}>
            <Input value={title} onChangeText={setTitle} maxLength={LIMITS.maxTitle} placeholder="عنوان الذكرى، مثال: غروب الشاطئ" />
            <Input
              value={desc}
              onChangeText={setDesc}
              maxLength={LIMITS.maxDescription}
              multiline
              placeholder="احكِ القصة وراء هذه اللحظة… (اختياري)"
              error={error}
            />
          </View>

          {rooms.length > 1 ? (
            <View style={{ paddingTop: 14, gap: 6 }}>
              <Text variant="caption" muted bold style={{ paddingHorizontal: 14 }}>
                الغرفة
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 14 }}>
                {rooms.map((r) => (
                  <Pressable
                    key={r.id}
                    onPress={() => setRoomId(r.id)}
                    style={{
                      minHeight: 36,
                      paddingHorizontal: 16,
                      borderRadius: 18,
                      justifyContent: 'center',
                      backgroundColor: roomId === r.id ? C.primary : C.surfaceAlt,
                    }}
                  >
                    <Text bold variant="caption" color={roomId === r.id ? C.onPrimary : C.text}>
                      {r.name}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          ) : null}

          {uploading ? (
            <View style={{ gap: 8, padding: 14 }}>
              <View style={{ height: 4, borderRadius: 2, backgroundColor: C.surfaceAlt, overflow: 'hidden' }}>
                <View style={{ height: 4, width: `${Math.round(progress * 100)}%`, backgroundColor: C.primary }} />
              </View>
              <Text variant="caption" muted style={{ textAlign: 'center' }}>
                جارٍ رفع الصور… لا تغلق التطبيق
              </Text>
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
