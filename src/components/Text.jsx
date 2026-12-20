import React from 'react';
import { Text as RNText } from 'react-native';
import { FONTS } from '../constants/config';
import { useColors } from '../store/themeStore';

// variant: title | heading | body | caption | small
const SIZES = { title: 24, heading: 16, body: 14, caption: 12, small: 11 };

export default function Text({ variant = 'body', bold, muted, color, style, ...rest }) {
  const C = useColors();
  const size = SIZES[variant] || SIZES.body;
  const isBold = bold || variant === 'title' || variant === 'heading';
  const fontFamily = isBold ? FONTS.black : variant === 'caption' || variant === 'small' ? FONTS.light : FONTS.medium;
  return (
    <RNText
      {...rest}
      style={[
        {
          fontFamily,
          fontSize: size,
          lineHeight: Math.round(size * 1.5),
          color: color || (muted ? C.textMuted : C.text),
          textAlign: 'right',
          writingDirection: 'rtl',
        },
        style,
      ]}
    />
  );
}
