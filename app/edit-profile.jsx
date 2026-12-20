import React, { useEffect, useState } from 'react';
import { ScrollView, View, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import Screen from '../src/components/Screen';
import Text from '../src/components/Text';
import Input from '../src/components/Input';
import Avatar from '../src/components/Avatar';
import { showToast } from '../src/components/Toast';
import { useAuthStore } from '../src/store/authStore';
import { useDataStore } from '../src/store/dataStore';
import { useColors } from '../src/store/themeStore';
import { updateProfile, listAvatars, setPresetAvatar } from '../src/lib/api';
import { pickAvatarPhoto, uploadAvatarPhoto } from '../src/lib/images';
import { AVATARS } from '../src/constants/config';

// تعديل الملف الشخصي: الاسم + صورة من المعرض أو أفاتار جاهز، مع معاينة قبل الاعتماد.
// لا يُحفظ شيء إلا بالضغط على «تم».
export default function EditProfile() {
  const C = useColors();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const photoSupported = useDataStore((s) => s.avatarPhoto);
  const [name, setName] = useState(user?.display_name || '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [showPresets, setShowPresets] = useState(false);
  const [presets, setPresets] = useState(AVATARS.map((a) => ({ id: a.id })));
  // pending: { type: 'photo', uri } | { type: 'preset', id } | null
  const [pending, setPending] = useState(null);

  useEffect(() => {
    // الأفاتارات الجاهزة من الجدول الفعلي public.avatars؛ وإن تعذّر الاتصال نستعمل القائمة المحلية المطابقة
    listAvatars()
      .then((rows) => {
        const known = rows.filter((r) => AVATARS.some((a) => a.id === r.id));
        if (known.length) setPresets(known.map((r) => ({ id: r.id })));
      })
      .catch(() => {});
  }, []);

  const hasPhoto = !!user?.avatar_url;

  const choosePhoto = async () => {
    try {
      const res = await pickAvatarPhoto();
      if (res.denied) return showToast('اسمح للتطبيق بالوصول إلى الصور من إعدادات الجهاز.', 'error');
      if (res.asset) {
        setPending({ type: 'photo', uri: res.asset.uri });
        setShowPresets(false);
      }
    } catch (e) {
      showToast(e.message || 'تعذّر اختيار الصورة.', 'error');
    }
  };

  const save = async () => {
    if (saving) return;
    setError('');
    const trimmed = name.trim();
    if (trimmed.length < 2) return setError('اكتب اسماً ظاهراً من حرفين على الأقل.');
    setSaving(true);
    try {
      let next = user;
      if (trimmed !== user.display_name) {
        next = { ...next, ...(await updateProfile({ displayName: trimmed })) };
        setUser(next);
      }
      if (pending?.type === 'photo') {
        next = { ...next, ...(await uploadAvatarPhoto(pending.uri)) };
        setUser(next);
      } else if (pending?.type === 'preset') {
        next = { ...next, ...(await setPresetAvatar(pending.id, hasPhoto)) };
        setUser(next);
      }
      showToast('تم حفظ التعديلات', 'success');
      router.back();
    } catch (e) {
      setError(e.message || 'تعذّر الحفظ. حاول مرة أخرى.');
    }
    setSaving(false);
  };

  const previewProps = pending?.type === 'photo'
    ? { previewUri: pending.uri, profile: { avatar_id: null } }
    : pending?.type === 'preset'
      ? { profile: { avatar_id: pending.id } }
      : { profile: user };

  const changed = pending || name.trim() !== user?.display_name;

  return (
    <Screen
      title="تعديل الملف الشخصي"
      back
      right={
        <Pressable onPress={save} hitSlop={8} disabled={saving || !changed} style={{ paddingHorizontal: 6, height: 44, justifyContent: 'center', opacity: saving || !changed ? 0.4 : 1 }}>
          <Text bold color={C.primary}>{saving ? 'جارٍ الحفظ…' : 'تم'}</Text>
        </Pressable>
      }
    >
      <ScrollView contentContainerStyle={{ gap: 16, paddingVertical: 20 }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: 'center', gap: 10 }}>
          <Avatar size={100} {...previewProps} />
          {pending ? (
            <Text variant="caption" muted style={{ textAlign: 'center' }}>
              معاينة فقط — اضغط «تم» لاعتماد الصورة
            </Text>
          ) : null}
          {photoSupported ? (
            <Pressable onPress={choosePhoto} hitSlop={8}>
              <Text bold color={C.primary}>رفع صورة من المعرض</Text>
            </Pressable>
          ) : null}
          <Pressable onPress={() => setShowPresets((v) => !v)} hitSlop={8}>
            <Text bold color={C.primary}>{showPresets ? 'إخفاء الأفاتارات' : hasPhoto || pending?.type === 'photo' ? 'العودة إلى الأفاتارات الجاهزة' : 'اختيار أفاتار جاهز'}</Text>
          </Pressable>
          {pending ? (
            <Pressable onPress={() => { setPending(null); setShowPresets(false); }} hitSlop={8}>
              <Text muted>إلغاء التغيير</Text>
            </Pressable>
          ) : null}
        </View>

        {showPresets ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 14 }}>
            {presets.map((a) => {
              const active = pending?.type === 'preset' ? pending.id === a.id : !pending && !hasPhoto && user?.avatar_id === a.id;
              return (
                <Pressable
                  key={a.id}
                  onPress={() => setPending({ type: 'preset', id: a.id })}
                  style={{ padding: 4, borderRadius: 40, borderWidth: 2.5, borderColor: active ? C.primary : 'transparent' }}
                >
                  <Avatar profile={{ avatar_id: a.id }} size={60} />
                </Pressable>
              );
            })}
          </View>
        ) : null}

        <Input label="الاسم الظاهر" value={name} onChangeText={setName} maxLength={32} error={error} />
        <View style={{ gap: 6 }}>
          <Text variant="caption" muted bold>اسم المستخدم</Text>
          <Text style={{ writingDirection: 'ltr', textAlign: 'right' }} muted>@{user?.username}</Text>
        </View>
      </ScrollView>
    </Screen>
  );
}
