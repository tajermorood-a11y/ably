import React from 'react';
import { View, Pressable } from 'react-native';
import RemoteImage from './RemoteImage';
import Icon from './Icon';

const GAP = 1.5;
const COLS = 3;

// شبكة الملف الشخصي: ثلاثة أعمدة مربعة بفواصل رفيعة، مع أيقونة الطبقات للذكريات متعددة الصور
export default function PhotoGrid({ memories, width, onPress }) {
  const size = (width - GAP * (COLS - 1)) / COLS;
  const items = (memories || []).filter((m) => m?.media?.length);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GAP }}>
      {items.map((memory) => (
        <Pressable key={memory.id} onPress={() => onPress(memory)} style={{ width: size, height: size * 1.25 }}>
          <RemoteImage id={memory.media[0].id} variant="full" style={{ width: '100%', height: '100%' }} />
          {memory.media.length > 1 ? (
            <View style={{ position: 'absolute', top: 6, left: 6 }}>
              <Icon name="layers" size={18} color="#FFFFFF" strokeWidth={2.2} />
            </View>
          ) : null}
        </Pressable>
      ))}
    </View>
  );
}
