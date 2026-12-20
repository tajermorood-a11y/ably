import React from 'react';
import { View, ActivityIndicator } from 'react-native';
import Text from './Text';
import Icon from './Icon';
import { useColors } from '../store/themeStore';

export function Loading({ label = 'جارٍ التحميل…' }) {
  const C = useColors();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 }}>
      <ActivityIndicator color={C.textMuted} />
      <Text muted variant="caption">{label}</Text>
    </View>
  );
}

// حالة فارغة بأسلوب إنستغرام: دائرة بحدّ رفيع وأيقونة
export default function EmptyState({ icon = 'image', title, hint, actionTitle, onAction }) {
  const C = useColors();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 28 }}>
      <View
        style={{
          width: 78,
          height: 78,
          borderRadius: 39,
          borderWidth: 2,
          borderColor: C.text,
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 6,
        }}
      >
        <Icon name={icon} size={34} color={C.text} />
      </View>
      <Text variant="heading" style={{ textAlign: 'center' }}>
        {title}
      </Text>
      {hint ? (
        <Text muted style={{ textAlign: 'center' }}>
          {hint}
        </Text>
      ) : null}
      {actionTitle ? (
        <Text bold color={C.primary} onPress={onAction} style={{ marginTop: 6, padding: 8, textAlign: 'center' }}>
          {actionTitle}
        </Text>
      ) : null}
    </View>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <EmptyState icon="info" title="تعذّر التحميل" hint={message} actionTitle="إعادة المحاولة" onAction={onRetry} />
  );
}
