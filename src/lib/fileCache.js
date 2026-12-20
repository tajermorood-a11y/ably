import * as FileSystem from 'expo-file-system';

// كاش ملفات الصور على القرص، مفصول حسب معرّف المستخدم:
//   <documentDirectory>/zikra-cache/<userId>/images/<key>.jpg
// المفتاح ثابت (معرّف الوسيط أو مسار الصورة الشخصية) فلا يتأثر بانتهاء صلاحية الروابط الموقعة.
const ROOT = `${FileSystem.documentDirectory}zikra-cache/`;
export const MAX_CACHE_BYTES = 200 * 1024 * 1024; // 200MB
const TARGET_AFTER_PRUNE = 150 * 1024 * 1024;

let userId = null;
const inflight = new Map();

export function setCacheUser(id) {
  userId = id || null;
}

function dirFor(id) {
  return `${ROOT}${id}/images/`;
}

function pathFor(key) {
  const safe = String(key).replace(/[^a-zA-Z0-9_.-]/g, '_');
  return `${dirFor(userId)}${safe}.jpg`;
}

async function ensureDir() {
  const dir = dirFor(userId);
  const info = await FileSystem.getInfoAsync(dir);
  if (!info.exists) await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
}

// يعيد file:// إن كان الملف محفوظاً وسليماً، وإلا null
export async function getCachedFile(key) {
  if (!userId || !key) return null;
  try {
    const path = pathFor(key);
    const info = await FileSystem.getInfoAsync(path);
    return info.exists && info.size > 0 ? path : null;
  } catch (e) {
    return null;
  }
}

// ينزّل الملف إلى مسار مؤقت ثم ينقله، فلا يبقى ملف نصف مكتمل بالمفتاح النهائي
export async function cacheRemoteFile(key, url) {
  if (!userId || !key || !url) return null;
  const owner = userId;
  const dedupe = `${owner}:${key}`;
  if (inflight.has(dedupe)) return inflight.get(dedupe);
  const job = (async () => {
    try {
      await ensureDir();
      const finalPath = pathFor(key);
      const tmp = `${finalPath}.part`;
      const res = await FileSystem.downloadAsync(url, tmp);
      if (res.status !== 200) {
        await FileSystem.deleteAsync(tmp, { idempotent: true });
        return null;
      }
      if (owner !== userId) {
        // تغيّر الحساب أثناء التنزيل: لا نحفظ ملفاً تحت مستخدم آخر
        await FileSystem.deleteAsync(tmp, { idempotent: true });
        return null;
      }
      await FileSystem.moveAsync({ from: tmp, to: finalPath });
      return finalPath;
    } catch (e) {
      return null;
    } finally {
      inflight.delete(dedupe);
    }
  })();
  inflight.set(dedupe, job);
  return job;
}

// تنظيف: إن تجاوز الحجم الحد الأعلى تُحذف الأقدم تنزيلاً أولاً حتى الوصول إلى الحد المستهدف
export async function pruneCache() {
  if (!userId) return;
  try {
    const dir = dirFor(userId);
    const info = await FileSystem.getInfoAsync(dir);
    if (!info.exists) return;
    const names = await FileSystem.readDirectoryAsync(dir);
    const files = [];
    let total = 0;
    for (const name of names) {
      const fi = await FileSystem.getInfoAsync(dir + name);
      if (!fi.exists) continue;
      if (name.endsWith('.part')) {
        await FileSystem.deleteAsync(dir + name, { idempotent: true });
        continue;
      }
      files.push({ path: dir + name, size: fi.size || 0, at: fi.modificationTime || 0 });
      total += fi.size || 0;
    }
    if (total <= MAX_CACHE_BYTES) return;
    files.sort((a, b) => a.at - b.at);
    for (const f of files) {
      if (total <= TARGET_AFTER_PRUNE) break;
      await FileSystem.deleteAsync(f.path, { idempotent: true });
      total -= f.size;
    }
  } catch (e) {
    // التنظيف أفضلية فقط
  }
}

// عند تسجيل الخروج: حذف كل ملفات هذا المستخدم
export async function clearUserFiles(id) {
  const target = id || userId;
  if (!target) return;
  try {
    await FileSystem.deleteAsync(`${ROOT}${target}/`, { idempotent: true });
  } catch (e) {
    // لا شيء
  }
}

// حذف كل ما في الكاش (مثلاً إن تعذّر معرفة المستخدم السابق)
export async function clearAllFiles() {
  try {
    await FileSystem.deleteAsync(ROOT, { idempotent: true });
  } catch (e) {
    // لا شيء
  }
}
