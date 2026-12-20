import AsyncStorage from '@react-native-async-storage/async-storage';
import { CACHE_PREFIX } from '../constants/config';
import { setCacheUser as setFileCacheUser, clearUserFiles, clearAllFiles } from './fileCache';
import { isNetworkError } from './api';

// كاش البيانات النصية الدائم (AsyncStorage). كل مفتاح يحمل معرّف المستخدم:
//   zikra.cache.v1:<userId>:<key>
// الكاش مجرد نسخة للقراءة دون اتصال؛ الصلاحيات الفعلية تبقى بيد RLS في Supabase، وتُستبدل النسخة
// بالكامل (لا دمج) عند كل نجاح تحديث، فتختفي الغرف والمحتوى الذي لم يعد المستخدم عضواً فيه.
let userId = null;
const ACTIVE_KEY = `${CACHE_PREFIX}:active-user`;

export function setCacheUser(id) {
  userId = id || null;
  setFileCacheUser(userId);
  if (userId) AsyncStorage.setItem(ACTIVE_KEY, userId).catch(() => {});
}

export const getCacheUser = () => userId;
export const getLastActiveUser = () => AsyncStorage.getItem(ACTIVE_KEY).catch(() => null);

const k = (key) => `${CACHE_PREFIX}:${userId}:${key}`;

export async function readCache(key) {
  if (!userId) return null;
  try {
    const raw = await AsyncStorage.getItem(k(key));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && 'data' in parsed ? parsed : null;
  } catch (e) {
    return null;
  }
}

export async function writeCache(key, data) {
  if (!userId) return;
  try {
    await AsyncStorage.setItem(k(key), JSON.stringify({ data, savedAt: Date.now() }));
  } catch (e) {
    // امتلاء التخزين: لا نكسر الشاشة، ويبقى المحتوى الحي
  }
}

export async function removeCache(key) {
  if (!userId) return;
  await AsyncStorage.removeItem(k(key)).catch(() => {});
}

async function removeByPrefix(prefix) {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const mine = keys.filter((x) => x.startsWith(prefix));
    if (mine.length) await AsyncStorage.multiRemove(mine);
  } catch (e) {
    // لا شيء
  }
}

// تسجيل الخروج: نحذف نصوص وملفات هذا المستخدم ولا نترك أثراً له
export async function wipeUserCache(id) {
  const target = id || userId;
  if (target) {
    await removeByPrefix(`${CACHE_PREFIX}:${target}:`);
    await clearUserFiles(target);
  } else {
    await removeByPrefix(`${CACHE_PREFIX}:`);
    await clearAllFiles();
  }
  await AsyncStorage.removeItem(ACTIVE_KEY).catch(() => {});
  userId = null;
  setFileCacheUser(null);
}

// نمط التحميل الموحّد: اعرض المحفوظ فوراً ← حدّث من الخادم ← خزّن ← لا تمسح المحفوظ إن فشل الاتصال.
// onData(data, { stale }) تُستدعى بالمحفوظ (stale=true) ثم بالحديث (stale=false).
// تُعيد { ok, network, error, hadCache }. إن فشل الطلب لسبب غير الشبكة (صلاحية/غير موجود)
// تُحذف النسخة المحلية لهذا المفتاح، ويقرر المستدعي إظهار الخطأ.
export async function loadWithCache(key, fetcher, onData) {
  const cached = await readCache(key);
  if (cached) onData(cached.data, { stale: true, savedAt: cached.savedAt });
  try {
    const fresh = await fetcher();
    onData(fresh, { stale: false });
    writeCache(key, fresh);
    return { ok: true, network: true, hadCache: !!cached };
  } catch (error) {
    const network = isNetworkError(error);
    if (!network) await removeCache(key);
    return { ok: false, network, error, hadCache: !!cached && network };
  }
}
