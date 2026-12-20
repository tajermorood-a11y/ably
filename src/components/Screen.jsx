import React from 'react';
import { View, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Text from './Text';
import Icon from './Icon';
import { useColors } from '../store/themeStore';
import { SPACING } from '../constants/config';

// غلاف موحّد: شريط علوي بخط فاصل رفيع على طريقة إنستغرام (رجوع + عنوان + إجراء)
export default function Screen({ title, back, right, children, padded = true, tabs = false, large = false }) {
  const C = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
      {title || back || right ? (
        <View
          style={{
            height: 50,
            paddingHorizontal: 12,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            borderBottomWidth: large ? 0 : 0.5,
            borderBottomColor: C.border,
          }}
        >
          {back ? (
            <Pressable
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
              hitSlop={10}
              style={{ width: 40, height: 44, alignItems: 'flex-start', justifyContent: 'center' }}
            >
              <Icon name="back" color={C.text} size={26} strokeWidth={2} />
            </Pressable>
          ) : null}
          <Text variant={large ? 'title' : 'heading'} style={{ flex: 1, textAlign: large || !back ? 'right' : 'center' }} numberOfLines={1}>
            {title}
          </Text>
          {back && !right ? <View style={{ width: 40 }} /> : null}
          {right}
        </View>
      ) : null}
      <View style={{ flex: 1, paddingHorizontal: padded ? SPACING : 0, paddingBottom: tabs ? 0 : insets.bottom }}>
        {children}
      </View>
    </View>
  );
}
