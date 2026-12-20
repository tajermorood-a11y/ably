# ZIKRA — ملاحظات التسليم (الإصدار بعد المهام الخمس)

## 1) الملفات المعدّلة والمضافة
**معدّلة:** `app/(tabs)/{home,notifications,profile,rooms}.jsx` · `app/_layout.jsx` · `app/avatar.jsx` (صارت تحويلاً إلى edit-profile) · `app/edit-profile.jsx` · `app/room/[id].jsx` · `app/viewer.jsx` · `package.json` · `src/components/{Avatar,Icon,MemoryCard,RemoteImage,RoomChat}.jsx` · `src/constants/config.js` · `src/lib/{api,images}.js` · `src/store/{authStore,dataStore,mediaStore}.js`

**مضافة:** `src/lib/cache.js` · `src/lib/fileCache.js` · `src/store/avatarStore.js` · `src/components/OfflineBanner.jsx` · `supabase/functions/zikra-avatar/index.ts` · `supabase/migrations/20261212_profiles_avatar_url.sql`

## 2) المكتبات
أُضيفت (متوافقة مع SDK 51، وتم تثبيتها وتجميع المشروع بها): `expo-file-system ~17.0.1` · `@react-native-community/netinfo 11.3.1`. لم يُحدَّث شيء آخر.

## 3) قاعدة البيانات — تغيير مقترح (لم يُطبَّق)
فُحصت قاعدة `zmssushpynpsrlkswltf` مباشرة: `public.profiles` لا يحتوي أي عمود لمسار/رابط الصورة، و`avatar_id` مفتاح أجنبي إلى `avatars(id)` (ON DELETE SET NULL). لذلك يلزم:
`supabase/migrations/20261212_profiles_avatar_url.sql`
- يضيف `profiles.avatar_url text` (nullable، لا يمسّ أي صف).
- قيد `profiles_avatar_url_own_path`: المسار يجب أن يكون `zikra/avatars/<id صاحب الصف>/<uuid>`، فلا يستطيع مستخدم الإشارة إلى صورة غيره.
- قيد `profiles_avatar_exclusive`: لا يجتمع `avatar_id` و`avatar_url`.
- سياسة `profiles_update_self` الحالية تكفي. فيه تعليمات تراجع في آخر الملف.
- التطبيق يكتشف وجود العمود تلقائياً عند التشغيل؛ **قبل تطبيق الـ migration يعمل كل شيء كما كان** وتختفي فقط خيار «رفع صورة من المعرض».

## 4) Edge Function جديدة: `zikra-avatar`
المصدر: `supabase/functions/zikra-avatar/index.ts` (verify_jwt = true). تستعمل أسرار Cloudinary الموجودة أصلاً لدوال الذكريات. أفعالها:
- `sign`: توقيع رفع إلى `zikra/avatars/<user id>/<uuid>` (نفس preset `zikra_private_images`، نوع authenticated).
- `set_photo`: يتحقق عبر Cloudinary Admin API من أن الملف JPEG ≤ 2MB وأبعاده ≤ 2048، ثم يحدّث `profiles` بعبارة UPDATE واحدة بصلاحيات المستخدم نفسه (RLS)، ثم يحذف الصورة القديمة. الملف المرفوض يُحذف.
- `set_preset`: يتحقق من وجود الأفاتار في `avatars` ويحدّث `avatar_id` ويفرّغ `avatar_url` ويحذف الصورة القديمة.
- `deliver`: روابط عرض مؤقتة (5 دقائق) لصور المستخدمين التي تسمح RLS (`profiles_read_self_or_shared_room`) بقراءة ملفاتها.

## 5) خطوات النشر (بالترتيب)
1. راجع ثم نفّذ SQL الـ migration على مشروع Supabase الحالي (SQL Editor) — لا تنفّذ `supabase/schema.sql`.
2. انشر الدالة: `supabase functions deploy zikra-avatar --project-ref zmssushpynpsrlkswltf` (أو من لوحة Edge Functions).
3. تأكد أن preset Cloudinary `zikra_private_images` يسمح بمجلد `zikra/avatars/...` وصيغة jpg (لم أستطع فحص Cloudinary من هنا).
4. شغّل التطبيق: `npm install --legacy-peer-deps` ثم `npx expo start`.
5. APK: `npm install -g eas-cli && eas login && eas build -p android --profile preview`.

## 6) ما تغيّر سلوكياً
- **تقليب الصور:** الضغط صار داخل عنصر الصورة نفسه (لا `Pressable` حول القائمة)، والتقليب صورة واحدة بـ `snapToInterval` + `disableIntervalMomentum`، والمؤشر من `onViewableItemsChanged` (مستقل عن اتجاه RTL)، وضغطتان خلال 280ms = إعجاب فقط، وضغطة = فتح. موضع المعرض يُحفظ لكل منشور في الخلاصة فلا يقفز عند العودة، وصفحة المنشور تبدأ من الصورة الأولى.
- **الصور الشخصية والأفاتارات:** `Avatar` يقبل `profile` ويعرض الصورة المرفوعة إن وُجدت ويرجع للأفاتار عند غيابها أو فشل تحميلها. عُمِّم على الخلاصة والتعليقات والأعضاء والطلبات والملف الشخصي. معرّفات الأفاتار الجاهز وأسماء رسومها صارت مطابقة لصفوف `public.avatars` الفعلية (كان التطبيق يعرض رسوماً لا تطابق الجدول).
- **الكاش:** نصوص في AsyncStorage مفصولة بمعرّف المستخدم، وصور على القرص بمفتاح ثابت (سقف 200MB، تنظيف الأقدم)، وبدء التطبيق دون إنترنت يبقي المستخدم مسجّلاً ويعرض المحفوظ (كان يُخرجه). المحفوظ يظهر فوراً ثم يُستبدل بالأحدث ولا يُمسح عند فشل الاتصال، وعند عودة الشبكة تُعاد تهيئة الجلسة والتحديث. تسجيل الخروج يمسح نصوص وصور المستخدم؛ تغيّر الحساب يمسح بيانات السابق. الإعجاب/التعليق/الإرسال/الرفع لا تُنفَّذ دون اتصال ولا تُعرض كناجحة (لا طابور عمليات مؤجلة).
- **المحادثة:** القائمة مقلوبة (`inverted`) فتفتح على أحدث رسالة دون تمرير برمجي ولا وميض؛ تحميل الأقدم عند الصعود؛ زر «رسائل جديدة / إلى أحدث الرسائل» بدل القفز إن كان المستخدم يتصفح القديم؛ فتح رسالة محددة من إشعار مع معالجة `onScrollToIndexFailed`.
- **Realtime:** اشتراك واحد لكل غرفة باسم فريد وفلتر `room_id`، يُزال عند مغادرة الشاشة، مراقبة الحالة وإعادة إنشاء القناة إن لم تعد خلال 20 ثانية، وسدّ الفجوة (`seq > آخر معروف`) بعد كل إعادة اشتراك وعند عودة الاتصال، ودمج بالمعرّف + ترتيب `seq`. فُحص أن `room_chat_messages` ضمن نشر `supabase_realtime` وأن سياسة القراءة تقصر الرسائل على الأعضاء النشطين.

## 7) تقرير الاختبارات — بصدق
**تم فعلاً:**
- فحص صياغة كل ملفات JS/JSX (Babel) والاستيرادات والمعرّفات غير المعرّفة: بلا أخطاء.
- `npm install` ناجح، وتجميع Metro (`expo export`) لـ Android (1018 وحدة) و iOS (1021 وحدة) ناجح.
- فحص قاعدة Supabase الحية بقراءة فقط: أعمدة profiles/avatars، السياسات، القيود، صفوف avatars الاثنا عشر، نشر Realtime، ودوال Edge الموجودة.

**لم يتم (لم أستطع هنا، ولا أدّعي نجاحها):**
- `expo-doctor`: اكتمل 15 فحصاً من 17 والفحصان الباقيان يحتاجان الوصول إلى exp.host/api.expo.dev المحجوبين في هذه البيئة.
- تشغيل التطبيق على هاتف/محاكي: لا اختبار فعلي لتقليب الصور ولا للمس على Android/iOS ولا للتمرير المقلوب في المحادثة (خاصة سلوك RTL) ولا لـ `maintainVisibleContentPosition`.
- تسجيل الدخول والخروج والتبديل بين حسابين، تعديل الملف، رفع الصورة وعرضها، اختيار الأفاتار.
- نشر/تشغيل `zikra-avatar` وتطبيق الـ migration: لم يُنفَّذا. لذلك رفع الصورة الشخصية **غير مجرَّب من الطرف إلى الطرف**، ولم أتحقق من قبول Cloudinary للمسار والـ preset.
- Realtime بحسابين وقطع/إعادة الإنترنت، والعمل دون اتصال، وتحديث الكاش بعد العودة.

## 8) مشكلات/قيود معروفة
- قائمة طلبات الانضمام تأتي من دالة `zikra-room-api` ولا تحمل `avatar_url`؛ يظهر فيها الأفاتار الجاهز أو الافتراضي حتى تُعدَّل تلك الدالة.
- لا فيديو في التطبيق الحالي، فلا تخزين فيديو.
- كاش الصور FIFO حسب وقت التنزيل (لا يوجد وقت وصول في expo-file-system).
- انتهاء جلسة من الخادم يفرّغ الذاكرة لكن يُبقي ملفات الكاش على القرص باسم صاحبها (الخروج الصريح وحده يمسحها).
- نظام الإشعارات (triggers/Telegram) لم يُمسّ.
