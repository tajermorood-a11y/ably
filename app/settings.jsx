import React, { useCallback, useState } from 'react';
import { ScrollView, View, Pressable, Switch, Alert, Linking } from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import Screen from '../src/components/Screen';
import Text from '../src/components/Text';
import Input from '../src/components/Input';
import Button from '../src/components/Button';
import Icon from '../src/components/Icon';
import { showToast } from '../src/components/Toast';
import { useAuthStore } from '../src/store/authStore';
import { useThemeStore, useColors } from '../src/store/themeStore';
import {
  changePassword,
  listMyRequests,
  cancelRequest,
  getTelegramLinkStatus,
  createTelegramLink,
  unlinkTelegram,
} from '../src/lib/api';

function Row({ icon, title, onPress, right, danger, last }) {
  const C = useColors();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 52,
        paddingHorizontal: 14,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        backgroundColor: pressed ? C.surfaceAlt : 'transparent',
      })}
    >
      <Icon name={icon} size={24} color={danger ? C.danger : C.text} />
      <Text style={{ flex: 1 }} color={danger ? C.danger : undefined}>
        {title}
      </Text>
      {right === undefined ? <Icon name="chevron-left" size={18} color={C.textMuted} /> : right}
    </Pressable>
  );
}

function Group({ title, children }) {
  const C = useColors();
  return (
    <View style={{ borderBottomWidth: 0.5, borderBottomColor: C.border, paddingVertical: 8 }}>
      {title ? (
        <Text variant="caption" muted bold style={{ paddingHorizontal: 14, paddingVertical: 6 }}>
          {title}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

// الإعدادات والنشاط: صفوف بأيقونات بدل بطاقات
export default function Settings() {
  const C = useColors();
  const router = useRouter();
  const signOut = useAuthStore((s) => s.signOut);
  const mode = useThemeStore((s) => s.mode);
  const toggle = useThemeStore((s) => s.toggle);

  const [pwOpen, setPwOpen] = useState(false);
  const [oldPw, setOldPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [pwError, setPwError] = useState('');
  const [joinRequests, setJoinRequests] = useState([]);
  const [telegramLinked, setTelegramLinked] = useState(false);
  const [telegramLoading, setTelegramLoading] = useState(false);

  const loadRequests = useCallback(async () => {
    try {
      const rows = await listMyRequests();
      setJoinRequests(rows.filter((item) => item.status === 'pending'));
    } catch (e) {
      showToast(e.message, 'error');
    }
  }, []);

  const refreshTelegramStatus = useCallback(async () => {
    try {
      const linked = await getTelegramLinkStatus();
      setTelegramLinked(linked === true);
    } catch (e) {
      showToast(e.message, 'error');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadRequests();
      refreshTelegramStatus();
    }, [loadRequests, refreshTelegramStatus]),
  );

  const cancelJoinRequest = async (requestId) => {
    try {
      await cancelRequest(requestId);
      setJoinRequests((items) => items.filter((item) => item.id !== requestId));
      showToast('تم إلغاء طلب الانضمام', 'success');
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  const savePw = async () => {
    setPwError('');
    if (newPw.length < 8) return setPwError('كلمة المرور الجديدة قصيرة، الحد الأدنى ٨ أحرف.');
    try {
      await changePassword(oldPw, newPw);
      setOldPw('');
      setNewPw('');
      setPwOpen(false);
      showToast('تم تغيير كلمة المرور', 'success');
    } catch (e) {
      setPwError(e.message);
    }
  };

  const confirmLogout = () =>
    Alert.alert('تسجيل الخروج', 'هل تريد تسجيل الخروج من هذا الجهاز؟', [
      { text: 'إلغاء', style: 'cancel' },
      { text: 'خروج', style: 'destructive', onPress: () => signOut() },
    ]);

  const linkTelegram = async () => {
    setTelegramLoading(true);
    try {
      const result = await createTelegramLink();
      await Linking.openURL(result.link);
      showToast('اضغط Start داخل البوت لإكمال الربط، ثم ارجع إلى ذِكرى.', 'success');
    } catch (e) {
      showToast(e.message, 'error');
    } finally {
      setTelegramLoading(false);
    }
  };

  const unlink = async () => {
    setTelegramLoading(true);
    try {
      await unlinkTelegram();
      setTelegramLinked(false);
      showToast('تم فصل Telegram عن حسابك.', 'success');
    } catch (e) {
      showToast(e.message, 'error');
    } finally {
      setTelegramLoading(false);
    }
  };

  return (
    <Screen title="الإعدادات" back padded={false}>
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
        <Group title="حسابك">
          <Row icon="user" title="تعديل الملف الشخصي" onPress={() => router.push('/edit-profile')} />
          <Row icon="lock" title="تغيير كلمة المرور" onPress={() => setPwOpen(!pwOpen)} />
          {pwOpen ? (
            <View style={{ gap: 10, paddingHorizontal: 14, paddingVertical: 8 }}>
              <Input label="كلمة المرور الحالية" value={oldPw} onChangeText={setOldPw} secureTextEntry autoCapitalize="none" ltr />
              <Input label="كلمة المرور الجديدة" value={newPw} onChangeText={setNewPw} secureTextEntry autoCapitalize="none" ltr error={pwError} />
              <Button title="تغيير كلمة المرور" onPress={savePw} />
            </View>
          ) : null}
        </Group>

        <Group title="المظهر">
          <Row
            icon={mode === 'dark' ? 'moon' : 'sun'}
            title="الوضع الداكن"
            onPress={toggle}
            right={<Switch value={mode === 'dark'} onValueChange={toggle} trackColor={{ true: C.primary, false: C.border }} thumbColor={C.white} />}
          />
        </Group>

        <Group title="طلبات الانضمام">
          {joinRequests.length === 0 ? (
            <Text muted style={{ paddingHorizontal: 14, paddingVertical: 8 }}>ماعندك طلبات انضمام معلّقة حالياً.</Text>
          ) : (
            joinRequests.map((request) => (
              <View key={request.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 8 }}>
                <View style={{ flex: 1 }}>
                  <Text bold numberOfLines={1}>{request.room_name || 'غرفة'}</Text>
                  <Text variant="caption" muted>بانتظار موافقة مشرف الغرفة</Text>
                </View>
                <Pressable
                  onPress={() => cancelJoinRequest(request.id)}
                  style={{ paddingHorizontal: 14, height: 32, borderRadius: 8, backgroundColor: C.surfaceAlt, justifyContent: 'center' }}
                >
                  <Text bold variant="caption">إلغاء الطلب</Text>
                </Pressable>
              </View>
            ))
          )}
        </Group>

        <Group title="إشعارات Telegram">
          <Text muted variant="caption" style={{ paddingHorizontal: 14, paddingBottom: 8 }}>
            استقبل تنبيهات ذِكرى الجديدة عبر Telegram. تبقى إشعاراتك داخل التطبيق مستقلة ولا تتكرر بسبب Telegram.
          </Text>
          <Row
            icon="send"
            title={telegramLinked ? 'فصل Telegram' : 'ربط حساب Telegram'}
            onPress={telegramLoading ? undefined : telegramLinked ? unlink : linkTelegram}
            right={
              <Text variant="caption" color={telegramLinked ? C.primary : C.textMuted}>
                {telegramLinked ? 'مرتبط' : 'غير مرتبط'}
              </Text>
            }
          />
          {!telegramLinked ? <Row icon="refresh" title="تحقق من حالة الربط" onPress={refreshTelegramStatus} /> : null}
        </Group>

        <Group title="حول">
          <Row icon="info" title="الشروط والأحكام" onPress={() => router.push('/legal?type=terms')} />
          <Row icon="lock" title="سياسة الخصوصية" onPress={() => router.push('/legal?type=privacy')} />
        </Group>

        <Group>
          <Row icon="logout" title="تسجيل الخروج" onPress={confirmLogout} danger right={null} />
        </Group>
      </ScrollView>
    </Screen>
  );
}
