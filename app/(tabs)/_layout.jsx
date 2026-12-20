import React, { useEffect } from 'react';
import { View } from 'react-native';
import { Tabs, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from '../../src/components/Icon';
import Text from '../../src/components/Text';
import { useColors } from '../../src/store/themeStore';
import { useDataStore } from '../../src/store/dataStore';

function TabIcon({ name, color, focused, badge, filledWhenFocused }) {
  const C = useColors();
  return (
    <View>
      <Icon
        name={name}
        color={color}
        size={26}
        filled={focused && filledWhenFocused}
        strokeWidth={focused ? 2.5 : 1.8}
      />
      {badge > 0 ? (
        <View
          style={{
            position: 'absolute',
            top: -4,
            right: -7,
            minWidth: 16,
            height: 16,
            borderRadius: 8,
            backgroundColor: C.heart,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: 3,
          }}
        >
          <Text variant="small" color={C.white} bold style={{ lineHeight: 15, fontSize: 10, textAlign: 'center' }}>
            {badge > 9 ? '9+' : badge}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

// شريط تبويب بخمس أيقونات بلا نصوص، كما في TabbarView: الرئيسية، الغرف، إضافة، الإشعارات، الحساب
export default function TabsLayout() {
  const C = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const unread = useDataStore((s) => s.unread);
  const refreshUnread = useDataStore((s) => s.refreshUnread);

  useEffect(() => {
    refreshUnread();
    const id = setInterval(refreshUnread, 30000);
    return () => clearInterval(id);
  }, []);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: false,
        tabBarActiveTintColor: C.text,
        tabBarInactiveTintColor: C.text,
        tabBarStyle: {
          backgroundColor: C.bg,
          borderTopColor: C.border,
          borderTopWidth: 0.5,
          height: 50 + insets.bottom,
          paddingBottom: insets.bottom,
          paddingTop: 0,
        },
        tabBarItemStyle: { justifyContent: 'center' },
      }}
    >
      <Tabs.Screen
        name="home"
        options={{ tabBarIcon: ({ color, focused }) => <TabIcon name="home" color={color} focused={focused} /> }}
      />
      <Tabs.Screen
        name="rooms"
        options={{ tabBarIcon: ({ color, focused }) => <TabIcon name="search" color={color} focused={focused} /> }}
      />
      <Tabs.Screen
        name="add"
        options={{ tabBarIcon: ({ color }) => <TabIcon name="plus-square" color={color} focused={false} /> }}
        listeners={{
          tabPress: (e) => {
            e.preventDefault();
            router.push('/memory/new');
          },
        }}
      />
      <Tabs.Screen
        name="notifications"
        options={{
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name="heart" color={color} focused={focused} badge={unread} filledWhenFocused />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{ tabBarIcon: ({ color, focused }) => <TabIcon name="user" color={color} focused={focused} /> }}
      />
    </Tabs>
  );
}
