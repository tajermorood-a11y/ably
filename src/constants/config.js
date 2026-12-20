// ===== املأ هاتين القيمتين من مشروع Supabase الجديد: Project Settings → API =====
export const SUPABASE_URL = 'https://zmssushpynpsrlkswltf.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_oZWjUnNbz4aCURnHiGperw_aqNzm3wB';
// ================================================================================

export const SESSION_KEY = 'zikra.session.token';
export const THEME_KEY = 'zikra.theme.mode.v2';
export const CACHE_PREFIX = 'zikra.cache.v1';

// لوحة ألوان بتصميم InstagramUI: أبيض نظيف في الفاتح، وكحلي داكن (theme1) في الداكن.
export const COLORS_DARK = {
  bg: '#111727',
  surface: '#111727',
  surfaceAlt: '#1D2538',
  border: '#2A3347',
  text: '#FFFFFF',
  textMuted: '#8E95A5',
  primary: '#0095F6',
  onPrimary: '#FFFFFF',
  heart: '#FF4D5E',
  danger: '#FF4D5E',
  success: '#0095F6',
  overlay: 'rgba(0,0,0,0.62)',
  scrim: 'rgba(17,23,39,0.82)',
  white: '#FFFFFF',
  black: '#000000',
};

export const COLORS_LIGHT = {
  bg: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceAlt: '#EFEFEF',
  border: '#DBDBDB',
  text: '#000000',
  textMuted: '#8E8E8E',
  primary: '#0095F6',
  onPrimary: '#FFFFFF',
  heart: '#ED4956',
  danger: '#ED4956',
  success: '#0095F6',
  overlay: 'rgba(0,0,0,0.50)',
  scrim: 'rgba(255,255,255,0.86)',
  white: '#FFFFFF',
  black: '#000000',
};

export const COLORS = COLORS_LIGHT;

// حلقة القصص (Stories) بتدرّج إنستغرام
export const STORY_GRADIENT = ['#F58529', '#DD2A7B', '#8134AF', '#515BD4'];

// ضع ملفات الخطوط الثلاثة داخل assets/fonts بالأسماء والامتدادات الموضحة في README.
export const FONTS = {
  black: 'thmanyahsans-Black',
  medium: 'thmanyahsans-Medium',
  light: 'thmanyahsans-Light',
  regular: 'thmanyahsans-Medium',
  bold: 'thmanyahsans-Black',
};
export const RADIUS = { card: 12, button: 8, pill: 999 };
export const SPACING = 16;

// الأفاتارات الجاهزة: المعرّفات مطابقة لصفوف public.avatars الحية (asset_key = local:<name>).
// القائمة هنا احتياطية للعرض دون اتصال؛ التطبيق يقرأ الجدول الفعلي ويستعمل هذه الرسوم عبر asset_key.
export const AVATARS = [
  { id: 'avatar_01', key: 'leaf', bg: '#D8D8DC', icon: 'leaf' },
  { id: 'avatar_02', key: 'flower', bg: '#BFC0C5', icon: 'flower' },
  { id: 'avatar_03', key: 'moon', bg: '#A8A9AF', icon: 'moon' },
  { id: 'avatar_04', key: 'star', bg: '#D0D0D4', icon: 'star' },
  { id: 'avatar_05', key: 'butterfly', bg: '#B7B8BE', icon: 'butterfly' },
  { id: 'avatar_06', key: 'shell', bg: '#E2E2E5', icon: 'shell' },
  { id: 'avatar_07', key: 'sunflower', bg: '#9C9DA4', icon: 'sunflower' },
  { id: 'avatar_08', key: 'plant', bg: '#C5C6CB', icon: 'plant' },
  { id: 'avatar_09', key: 'cloud', bg: '#B0B1B7', icon: 'cloud' },
  { id: 'avatar_10', key: 'dove', bg: '#D5D5D9', icon: 'dove' },
  { id: 'avatar_11', key: 'camera', bg: '#A5A6AC', icon: 'camera' },
  { id: 'avatar_12', key: 'heart', bg: '#C0C1C6', icon: 'heart' },
];

export const AVATAR_PHOTO = { size: 512, quality: 0.85, maxBytes: 2 * 1024 * 1024 };

export const LIMITS = { maxImages: 10, maxTitle: 100, maxDescription: 2900, maxComment: 1000 };
