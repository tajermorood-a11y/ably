import { create } from 'zustand';
import { deliverAvatars } from '../lib/api';
import { getCachedFile, cacheRemoteFile } from '../lib/fileCache';

// روابط الصور الشخصية الموقّعة تنتهي بعد 5 دقائق، فنجدّدها قبل ذلك،
// وننسخ الملف إلى القرص (مفتاح ثابت = مسار الصورة) لتظهر دون اتصال.
const TTL = 4 * 60 * 1000;
const COLLECT_MS = 40;

let pending = new Map(); // userId -> path
let timer = null;

export const useAvatarStore = create((set, get) => ({
  entries: {}, // userId -> { path, uri, at, local }
  ensure: (userId, path) => {
    if (!userId || !path) return;
    const cur = get().entries[userId];
    if (cur && cur.path === path && (cur.local || Date.now() - cur.at < TTL)) return;
    pending.set(userId, path);
    if (timer) return;
    timer = setTimeout(async () => {
      const batch = [...pending.entries()];
      pending = new Map();
      timer = null;

      // 1) من القرص أولاً (يعمل دون إنترنت)
      const remaining = [];
      for (const [id, p] of batch) {
        const local = await getCachedFile(`avatar_${p}`);
        if (local) {
          set((s) => ({ entries: { ...s.entries, [id]: { path: p, uri: local, at: Date.now(), local: true } } }));
        } else {
          remaining.push([id, p]);
        }
      }
      if (!remaining.length) return;

      // 2) من الخادم عبر روابط مؤقتة، ثم نسخ بالخلفية للقرص
      try {
        for (let i = 0; i < remaining.length; i += 50) {
          const chunk = remaining.slice(i, i + 50);
          const urls = await deliverAvatars(chunk.map(([id]) => id));
          set((s) => {
            const next = { ...s.entries };
            chunk.forEach(([id, p]) => {
              const hit = urls[id];
              if (hit && hit.path === p) next[id] = { path: p, uri: hit.url, at: Date.now(), local: false };
            });
            return { entries: next };
          });
          chunk.forEach(([id, p]) => {
            const hit = urls[id];
            if (hit && hit.path === p) cacheRemoteFile(`avatar_${p}`, hit.url).catch(() => {});
          });
        }
      } catch (e) {
        // دون اتصال أو فشل: يبقى الأفاتار الجاهز ظاهراً
      }
    }, COLLECT_MS);
  },
  clear: () => {
    pending = new Map();
    set({ entries: {} });
  },
}));
