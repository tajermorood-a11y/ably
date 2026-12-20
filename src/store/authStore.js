import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SESSION_KEY } from '../constants/config';
import * as api from '../lib/api';
import { supabase } from '../lib/supabase';
import { setCacheUser, readCache, writeCache, wipeUserCache, getLastActiveUser } from '../lib/cache';
import { useMediaStore } from './mediaStore';
import { useAvatarStore } from './avatarStore';
import { useDataStore } from './dataStore';

function resetMemoryStores() {
  useMediaStore.getState().clear();
  useAvatarStore.getState().clear();
  useDataStore.setState({ unread: 0, avatarPhoto: false });
}

function parseSession(saved) {
  try {
    const s = JSON.parse(saved);
    return s?.access_token && s?.refresh_token ? s : null;
  } catch {
    return null;
  }
}

export const useAuthStore = create((set, get) => ({
  user: null,
  token: null,
  ready: false,
  // true عندما نعرض حساباً محفوظاً دون أن نتمكن من التحقق منه من الخادم (لا اتصال)
  offlineSession: false,

  init: async () => {
    const saved = await AsyncStorage.getItem(SESSION_KEY).catch(() => null);
    const session = saved ? parseSession(saved) : null;
    if (!session) {
      if (saved) await AsyncStorage.removeItem(SESSION_KEY).catch(() => {});
      set({ user: null, token: null, ready: true });
      return;
    }

    // المحتوى المحفوظ أولاً: المستخدم الأخير وبياناته من الكاش المحلي (قبل أي اتصال)
    const lastId = await getLastActiveUser();
    let cachedUser = null;
    if (lastId) {
      setCacheUser(lastId);
      cachedUser = (await readCache('me'))?.data || null;
      if (cachedUser?.id !== lastId) cachedUser = null;
    }

    try {
      await api.activateSession(session);
      const user = await api.getMe();
      const active = await supabase.auth.getSession();
      const current = active.data?.session || session;
      await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(current));
      if (lastId && lastId !== user.id) resetMemoryStores();
      setCacheUser(user.id);
      writeCache('me', user);
      useDataStore.getState().probeAvatarPhoto().catch(() => {});
      set({ user, token: current.access_token, ready: true, offlineSession: false });
      return;
    } catch (error) {
      if (api.isNetworkError(error) && cachedUser) {
        // لا اتصال: نبقى مسجّلين ونعرض الحساب المحفوظ، ونُبقي الجلسة لإعادة المحاولة عند عودة الشبكة
        set({ user: cachedUser, token: session.access_token, ready: true, offlineSession: true });
        return;
      }
      if (api.isNetworkError(error)) {
        set({ user: null, token: session.access_token, ready: true, offlineSession: true });
        return;
      }
      // رفض فعلي للجلسة (منتهية/ملغاة): نخرج
      await AsyncStorage.removeItem(SESSION_KEY).catch(() => {});
    }
    set({ user: null, token: null, ready: true, offlineSession: false });
  },

  // عند عودة الإنترنت: أعد تفعيل الجلسة المحفوظة وحدّث الحساب
  restore: async () => {
    const { offlineSession } = get();
    if (!offlineSession) return true;
    try {
      const saved = await AsyncStorage.getItem(SESSION_KEY);
      const session = saved ? parseSession(saved) : null;
      if (!session) return false;
      await api.activateSession(session);
      const user = await api.getMe();
      const active = await supabase.auth.getSession();
      const current = active.data?.session || session;
      await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(current));
      setCacheUser(user.id);
      writeCache('me', user);
      useDataStore.getState().probeAvatarPhoto().catch(() => {});
      set({ user, token: current.access_token, offlineSession: false });
      return true;
    } catch (error) {
      if (!api.isNetworkError(error)) {
        await AsyncStorage.removeItem(SESSION_KEY).catch(() => {});
        set({ user: null, token: null, offlineSession: false });
      }
      return false;
    }
  },

  setSession: async ({ session, token, user }) => {
    const activeSession = session || null;
    if (activeSession) {
      await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(activeSession));
      const me = user || (await api.getMe());
      // حساب مختلف عن السابق: لا يرى شيئاً من بيانات الحساب السابق
      const prev = await getLastActiveUser();
      if (prev && prev !== me.id) {
        await wipeUserCache(prev);
        resetMemoryStores();
      }
      setCacheUser(me.id);
      writeCache('me', me);
      useDataStore.getState().probeAvatarPhoto().catch(() => {});
      set({ token: activeSession.access_token, user: me, offlineSession: false });
      return;
    }
    if (token) throw new Error('جلسة الدخول غير مكتملة. أعد تسجيل الدخول.');
  },

  setUser: (user) => {
    set({ user });
    writeCache('me', user);
  },

  signIn: async (username, password) => {
    const result = await api.login(username, password);
    await get().setSession(result);
  },

  signUp: async (username, password, displayName) => {
    const result = await api.register(username, password, displayName);
    await get().setSession(result);
  },

  // انتهاء جلسة من الخادم: نفرّغ الذاكرة ونُبقي ملفات الكاش المشفّرة باسم صاحبها على القرص
  clear: async () => {
    await AsyncStorage.removeItem(SESSION_KEY);
    resetMemoryStores();
    set({ user: null, token: null, offlineSession: false });
  },

  // تسجيل الخروج الصريح: حذف كامل لبيانات هذا الحساب (نصوص + صور) من الجهاز
  signOut: async () => {
    const id = get().user?.id;
    try { await api.logout(); } catch (error) { /* clear local session regardless */ }
    await AsyncStorage.removeItem(SESSION_KEY).catch(() => {});
    await wipeUserCache(id);
    resetMemoryStores();
    set({ user: null, token: null, offlineSession: false });
  },
}));

api.setOnSessionExpired(() => {
  useAuthStore.getState().clear();
});

supabase.auth.onAuthStateChange((event, session) => {
  if (session) AsyncStorage.setItem(SESSION_KEY, JSON.stringify(session)).catch(() => {});
  else if (event === 'SIGNED_OUT') AsyncStorage.removeItem(SESSION_KEY).catch(() => {});
});
