import { create } from 'zustand';
import * as api from '../lib/api';

export const useDataStore = create((set) => ({
  unread: 0,
  // هل عمود profiles.avatar_url موجود فعلاً؟ (يُحدَّد عند بدء التطبيق بعد الدخول)
  avatarPhoto: false,
  online: true,
  // يزيد عند عودة الاتصال؛ الشاشات تعيد التحميل عند تغيّره
  syncTick: 0,
  refreshUnread: async () => {
    try {
      const n = await api.unreadCount();
      set({ unread: n });
    } catch (e) {
      // صامت: الشارة فقط
    }
  },
  setUnread: (n) => set({ unread: n }),
  setOnline: (online) => set({ online }),
  bumpSync: () => set((s) => ({ syncTick: s.syncTick + 1 })),
  probeAvatarPhoto: async () => {
    const ok = await api.probeAvatarPhoto();
    set({ avatarPhoto: ok });
    return ok;
  },
}));
