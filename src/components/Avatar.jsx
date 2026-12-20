import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Image } from 'expo-image';
import Svg, { Defs, LinearGradient, Stop, Circle } from 'react-native-svg';
import Icon from './Icon';
import { AVATARS, STORY_GRADIENT } from '../constants/config';
import { useColors } from '../store/themeStore';
import { useAvatarStore } from '../store/avatarStore';

// <Avatar profile={{ id, avatar_id, avatar_url }} />  (الأفضل: يعرض الصورة المرفوعة إن وُجدت)
// <Avatar id="avatar_03" />                           (أفاتار جاهز فقط، للاختيار والمعاينة)
// ring: حلقة تدرّج على طريقة ستوري إنستغرام
export default function Avatar({ profile, id, previewUri, size = 40, ring = false }) {
  const C = useColors();
  const userId = profile?.id || profile?.user_id || null;
  const path = profile?.avatar_url || null;
  const presetId = profile ? profile.avatar_id : id;
  const preset = AVATARS.find((x) => x.id === presetId) || AVATARS[0];

  const entry = useAvatarStore((s) => (userId && path ? s.entries[userId] : null));
  const ensure = useAvatarStore((s) => s.ensure);
  const [failedUri, setFailedUri] = useState(null);

  useEffect(() => {
    if (userId && path && !previewUri) ensure(userId, path);
  }, [userId, path, previewUri]);

  const uri = previewUri || (entry && entry.path === path ? entry.uri : null);
  const showPhoto = !!uri && failedUri !== uri;

  const face = (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: preset.bg,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      {showPhoto ? (
        <Image
          source={{ uri }}
          style={{ width: size, height: size }}
          contentFit="cover"
          transition={150}
          onError={() => setFailedUri(uri)}
        />
      ) : (
        <Icon name={preset.icon} size={size * 0.5} color={C.black} strokeWidth={2} />
      )}
    </View>
  );
  if (!ring) return face;

  const outer = size + 10;
  return (
    <View style={{ width: outer, height: outer, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={outer} height={outer} style={{ position: 'absolute' }}>
        <Defs>
          <LinearGradient id="avatarRing" x1="0" y1="1" x2="1" y2="0">
            <Stop offset="0" stopColor={STORY_GRADIENT[0]} />
            <Stop offset="0.35" stopColor={STORY_GRADIENT[1]} />
            <Stop offset="0.7" stopColor={STORY_GRADIENT[2]} />
            <Stop offset="1" stopColor={STORY_GRADIENT[3]} />
          </LinearGradient>
        </Defs>
        <Circle cx={outer / 2} cy={outer / 2} r={outer / 2 - 1.5} stroke="url(#avatarRing)" strokeWidth={2.5} fill="none" />
      </Svg>
      <View style={{ padding: 2, borderRadius: size, backgroundColor: C.bg }}>{face}</View>
    </View>
  );
}
