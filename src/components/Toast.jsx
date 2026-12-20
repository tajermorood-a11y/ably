import React, { useEffect, useRef } from 'react';
import { Animated, View } from 'react-native';
import { create } from 'zustand';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Text from './Text';
import { useColors } from '../store/themeStore';

const useToastStore = create(() => ({ msg: null, kind: 'info', n: 0 }));

export function showToast(msg, kind = 'info') {
  useToastStore.setState((s) => ({ msg, kind, n: s.n + 1 }));
}

// بانر علوي ينزلق من الأعلى مثل Banner في InstagramUI
export function ToastHost() {
  const C = useColors();
  const insets = useSafeAreaInsets();
  const { msg, kind, n } = useToastStore();
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!msg) return undefined;
    progress.setValue(0);
    const anim = Animated.sequence([
      Animated.timing(progress, { toValue: 1, duration: 220, useNativeDriver: true }),
      Animated.delay(2600),
      Animated.timing(progress, { toValue: 0, duration: 220, useNativeDriver: true }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [n]);

  if (!msg) return null;
  const accent = kind === 'error' ? C.danger : kind === 'success' ? '#2ECC71' : C.primary;
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [-90, 0] });
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: 16,
        right: 16,
        top: insets.top + 8,
        opacity: progress,
        transform: [{ translateY }],
      }}
    >
      <View
        style={{
          backgroundColor: C.surface,
          borderRadius: 12,
          borderWidth: 0.5,
          borderColor: C.border,
          paddingVertical: 12,
          paddingHorizontal: 14,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          shadowColor: '#000',
          shadowOpacity: 0.18,
          shadowRadius: 10,
          shadowOffset: { width: 0, height: 4 },
          elevation: 6,
        }}
      >
        <View style={{ width: 4, alignSelf: 'stretch', borderRadius: 2, backgroundColor: accent }} />
        <Text bold style={{ flex: 1 }}>
          {msg}
        </Text>
      </View>
    </Animated.View>
  );
}
