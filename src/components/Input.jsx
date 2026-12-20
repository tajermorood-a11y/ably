import React, { useState } from 'react';
import { TextInput, View } from 'react-native';
import Text from './Text';
import { useColors } from '../store/themeStore';
import { FONTS, RADIUS } from '../constants/config';

// حقل إنستغرام: خلفية رمادية خفيفة وحدّ رفيع يظهر عند التركيز
export default function Input({ label, error, multiline, style, inputStyle, ltr, ...rest }) {
  const C = useColors();
  const [focus, setFocus] = useState(false);
  return (
    <View style={[{ gap: 6 }, style]}>
      {label ? (
        <Text variant="caption" muted bold>
          {label}
        </Text>
      ) : null}
      <TextInput
        {...rest}
        multiline={multiline}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        placeholderTextColor={C.textMuted}
        style={[
          {
            minHeight: multiline ? 96 : 46,
            borderRadius: RADIUS.button,
            borderWidth: 1,
            borderColor: error ? C.danger : focus ? C.textMuted : C.border,
            backgroundColor: C.surfaceAlt,
            color: C.text,
            fontFamily: FONTS.regular,
            fontSize: 14,
            paddingHorizontal: 14,
            paddingVertical: multiline ? 12 : 8,
            textAlign: ltr ? 'left' : 'right',
            writingDirection: ltr ? 'ltr' : 'rtl',
            textAlignVertical: multiline ? 'top' : 'center',
          },
          inputStyle,
        ]}
      />
      {error ? (
        <Text variant="caption" color={C.danger}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}
