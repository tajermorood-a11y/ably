import 'react-native-url-polyfill/auto';
import React, { useEffect, useState } from 'react';
import { I18nManager, View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useAuthStore } from '../src/store/authStore';
import { useThemeStore, useColors } from '../src/store/themeStore';
import NetInfo from '@react-native-community/netinfo';
import { ToastHost } from '../src/components/Toast';
import OfflineBanner from '../src/components/OfflineBanner';
import { useDataStore } from '../src/store/dataStore';
import { pruneCache } from '../src/lib/fileCache';

// الواجهة عربية من اليمين لليسار. يبدأ التفعيل الكامل من ثاني تشغيل بعد التثبيت.
I18nManager.allowRTL(true);
I18nManager.forceRTL(true);

SplashScreen.preventAutoHideAsync().catch(() => {});

const PUBLIC_ROUTES = ['login', 'register', 'legal'];

function AuthGuard({ children }) {
  const router = useRouter();
  const segments = useSegments();
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const ready = useAuthStore((s) => s.ready);

  useEffect(() => {
    if (!ready) return;
    const first = segments[0];
    const isPublic = PUBLIC_ROUTES.includes(first);
    const signedIn = !!(user || token);
    if (!signedIn && !isPublic) router.replace('/login');
    else if (signedIn && (first === 'login' || first === 'register')) router.replace('/');
  }, [ready, user, token, segments]);

  return children;
}

export default function RootLayout() {
  const C = useColors();
  const mode = useThemeStore((s) => s.mode);
  const init = useAuthStore((s) => s.init);
  const ready = useAuthStore((s) => s.ready);
  const loadTheme = useThemeStore((s) => s.load);
  const [fontsLoaded] = useFonts({
    'thmanyahsans-Black': require('../assets/fonts/thmanyahsans-Black.otf'),
    'thmanyahsans-Medium': require('../assets/fonts/thmanyahsans-Medium.otf'),
    'thmanyahsans-Light': require('../assets/fonts/thmanyahsans-Light.otf'),
  });
  const [themeLoaded, setThemeLoaded] = useState(false);

  useEffect(() => {
    loadTheme().finally(() => setThemeLoaded(true));
    init();
  }, []);

  const appReady = fontsLoaded && ready && themeLoaded;
  const userId = useAuthStore((s) => s.user?.id);

  // مراقبة الاتصال: عند العودة من انقطاع نعيد تفعيل الجلسة المحفوظة ثم نطلب من الشاشات التحديث
  useEffect(() => {
    let previous = null;
    const unsubscribe = NetInfo.addEventListener((state) => {
      const online = !!state.isConnected && state.isInternetReachable !== false;
      useDataStore.getState().setOnline(online);
      if (online && previous === false) {
        useAuthStore.getState().restore().finally(() => useDataStore.getState().bumpSync());
      }
      previous = online;
    });
    return unsubscribe;
  }, []);

  // تنظيف كاش الصور إن تجاوز الحد، بعد ظهور الواجهة
  useEffect(() => {
    if (appReady && userId) pruneCache();
  }, [appReady, userId]);

  useEffect(() => {
    if (appReady) SplashScreen.hideAsync().catch(() => {});
  }, [appReady]);

  if (!appReady) return null;

  return (
    <SafeAreaProvider>
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
        <AuthGuard>
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: C.bg },
            }}
          >
            <Stack.Screen name="viewer" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="memory/new" options={{ animation: 'slide_from_bottom' }} />
          </Stack>
        </AuthGuard>
        <OfflineBanner />
        <ToastHost />
      </View>
    </SafeAreaProvider>
  );
}
