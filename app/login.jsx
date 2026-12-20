import React, { useState } from 'react';
import { ScrollView, View, KeyboardAvoidingView, Platform, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Text from '../src/components/Text';
import Input from '../src/components/Input';
import Button from '../src/components/Button';
import { useAuthStore } from '../src/store/authStore';
import { useColors } from '../src/store/themeStore';
import { FONTS } from '../src/constants/config';

// شاشة الدخول بأسلوب إنستغرام: شعار نصي كبير، حقول رمادية، زر أزرق، وشريط تسجيل في الأسفل
export default function Login() {
  const C = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const signIn = useAuthStore((s) => s.signIn);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const submit = async () => {
    setError('');
    if (!username.trim() || !password) {
      setError('أدخل اسم المستخدم وكلمة المرور.');
      return;
    }
    try {
      await signIn(username, password);
      router.replace('/');
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', gap: 12, paddingHorizontal: 32, paddingVertical: 24 }}
          keyboardShouldPersistTaps="handled"
        >
          <View style={{ alignItems: 'center', marginBottom: 24, gap: 4 }}>
            <Text style={{ fontFamily: FONTS.black, fontSize: 52, lineHeight: 76, textAlign: 'center' }}>ذِكرى</Text>
            <Text muted style={{ textAlign: 'center' }}>ذكرياتك مع من تحب، في مكان خاص بكم.</Text>
          </View>

          <Input
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
            autoCorrect={false}
            ltr
            placeholder="اسم المستخدم"
          />
          <Input
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            ltr
            placeholder="كلمة المرور"
            error={error}
          />
          <Button title="تسجيل الدخول" onPress={submit} style={{ marginTop: 6 }} />
        </ScrollView>
      </KeyboardAvoidingView>

      <Pressable
        onPress={() => router.push('/register')}
        style={{
          borderTopWidth: 0.5,
          borderTopColor: C.border,
          paddingTop: 16,
          paddingBottom: insets.bottom + 16,
          alignItems: 'center',
        }}
      >
        <Text style={{ textAlign: 'center' }} muted>
          ماعندك حساب؟ <Text bold color={C.primary}>سجّل الآن</Text>
        </Text>
      </Pressable>
    </View>
  );
}
