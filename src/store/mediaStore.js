import { create } from 'zustand';
import { signMedia } from '../lib/api';
import { getCachedFile, cacheRemoteFile } from '../lib/fileCache';

// روابط التسليم من Cloudinary صالحة لخمس دقائق، فلا نعتمد عليها وحدها:
// كل صورة تُحفظ على القرص بمفتاح ثابت (media_<id>) وتُعرض منه دون اتصال.
const TTL = 4 * 60 * 1000;

export const useMediaStore = create((set, get) => ({
  thumb: {},
  full: {},
  ensure: async (ids, variant = 'thumb') => {
    const cache = get()[variant] || {};
    const now = Date.now();
    const need = [...new Set(ids || [])].filter((id) => !cache[id] || (!cache[id].local && now - cache[id].at > TTL));
    if (!need.length) return;

    const put = (entries) =>
      set((state) => {
        const next = { ...state[variant] };
        Object.entries(entries).forEach(([id, entry]) => { next[id] = entry; });
        return { [variant]: next };
      });

    // 1) ما هو محفوظ على القرص يظهر فوراً (يعمل دون إنترنت)
    const missing = [];
    for (const id of need) {
      const local = await getCachedFile(`media_${id}`);
      if (local) put({ [id]: { url: local, at: Date.now(), local: true } });
      else missing.push(id);
    }
    if (!missing.length) return;

    // 2) الباقي من الخادم: ننزّله إلى القرص ثم نعرضه من الملف المحلي، وإن فشل النسخ نعرض الرابط المؤقت
    for (let i = 0; i < missing.length; i += 8) {
      const chunk = missing.slice(i, i + 8);
      const { urls } = await signMedia(chunk);
      await Promise.all(
        Object.entries(urls || {}).map(async ([id, url]) => {
          const local = await cacheRemoteFile(`media_${id}`, url);
          put({ [id]: local ? { url: local, at: Date.now(), local: true } : { url, at: Date.now(), local: false } });
        }),
      );
    }
  },
  clear: () => set({ thumb: {}, full: {} }),
}));
