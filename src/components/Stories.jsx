import React from 'react';
import { ScrollView, Pressable, View } from 'react-native';
import Svg, { Defs, LinearGradient, Stop, Circle } from 'react-native-svg';
import Text from './Text';
import Icon from './Icon';
import { useColors } from '../store/themeStore';
import { STORY_GRADIENT, FONTS } from '../constants/config';

const SIZE = 66;
const OUTER = SIZE + 10;

function Ring({ id, dashed }) {
  return (
    <Svg width={OUTER} height={OUTER} style={{ position: 'absolute' }}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="1" x2="1" y2="0">
          <Stop offset="0" stopColor={STORY_GRADIENT[0]} />
          <Stop offset="0.35" stopColor={STORY_GRADIENT[1]} />
          <Stop offset="0.7" stopColor={STORY_GRADIENT[2]} />
          <Stop offset="1" stopColor={STORY_GRADIENT[3]} />
        </LinearGradient>
      </Defs>
      <Circle
        cx={OUTER / 2}
        cy={OUTER / 2}
        r={OUTER / 2 - 1.5}
        stroke={dashed ? '#8E8E8E' : `url(#${id})`}
        strokeWidth={2.5}
        strokeDasharray={dashed ? '4 4' : undefined}
        fill="none"
      />
    </Svg>
  );
}

// صف الغرف على شكل «ستوري»: أول عنصر لإنشاء غرفة جديدة ثم غرفك بحلقات متدرجة
export default function Stories({ rooms, onOpen, onCreate }) {
  const C = useColors();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 10, gap: 12 }}
      style={{ flexGrow: 0, borderBottomWidth: 0.5, borderBottomColor: C.border }}
    >
      <Pressable onPress={onCreate} style={{ width: OUTER + 6, alignItems: 'center', gap: 4 }}>
        <View style={{ width: OUTER, height: OUTER, alignItems: 'center', justifyContent: 'center' }}>
          <Ring id="ringNew" dashed />
          <View
            style={{
              width: SIZE,
              height: SIZE,
              borderRadius: SIZE / 2,
              backgroundColor: C.surfaceAlt,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="plus" size={28} color={C.text} strokeWidth={2} />
          </View>
        </View>
        <Text variant="small" muted numberOfLines={1} style={{ textAlign: 'center' }}>
          غرفة جديدة
        </Text>
      </Pressable>

      {rooms.map((r, i) => (
        <Pressable key={r.id} onPress={() => onOpen(r)} style={{ width: OUTER + 6, alignItems: 'center', gap: 4 }}>
          <View style={{ width: OUTER, height: OUTER, alignItems: 'center', justifyContent: 'center' }}>
            <Ring id={`ring${i}`} />
            <View
              style={{
                width: SIZE,
                height: SIZE,
                borderRadius: SIZE / 2,
                backgroundColor: C.surfaceAlt,
                borderWidth: 3,
                borderColor: C.bg,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ fontFamily: FONTS.black, fontSize: 24, lineHeight: 34, textAlign: 'center' }}>
                {Array.from(r.name || '؟')[0]}
              </Text>
            </View>
          </View>
          <Text variant="small" numberOfLines={1} style={{ textAlign: 'center' }}>
            {r.name}
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}
