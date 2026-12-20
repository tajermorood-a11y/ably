import React from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Text from './Text';
import { useDataStore } from '../store/dataStore';
import { useColors } from '../store/themeStore';

// شريط صغير يظهر عند انقطاع الاتصال: يُعرض المحتوى المحفوظ، والعمليات (إعجاب/تعليق/رسالة/رفع) لا تعمل دون إنترنت
export default function OfflineBanner() {
  const C = useColors();
  const insets = useSafeAreaInsets();
  const online = useDataStore((s) => s.online);
  if (online) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: insets.top + 4, left: 0, right: 0, alignItems: 'center' }}>
      <View style={{ backgroundColor: C.text, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 4 }}>
        <Text variant="caption" bold color={C.bg} style={{ textAlign: 'center' }}>
          لا يوجد اتصال — يظهر المحتوى المحفوظ
        </Text>
      </View>
    </View>
  );
}
