-- ===== مقترح: لا يُنفَّذ تلقائياً — راجعه ثم طبّقه يدوياً على zmssushpynpsrlkswltf =====
-- الغرض: السماح بصورة شخصية مرفوعة إلى جانب الأفاتار الجاهز.
-- فُحص الجدول الحي قبل كتابة هذا الملف: public.profiles لا يحتوي أي عمود لرابط/مسار صورة
-- (الأعمدة: id, username, display_name, avatar_id, created_at, updated_at, verification_badge_id).
-- لا يحذف ولا يعدّل أي بيانات؛ كل الصفوف الحالية ستبقى avatar_url = NULL.

begin;

alter table public.profiles
  add column if not exists avatar_url text;

comment on column public.profiles.avatar_url is
  'Cloudinary public_id (authenticated) for the uploaded profile photo: zikra/avatars/<user id>/<uuid>. NULL when a preset avatar_id is used.';

-- 1) المسار يجب أن يخص صاحب الصف نفسه: يمنع أي مستخدم من الإشارة إلى صورة مستخدم آخر.
alter table public.profiles
  add constraint profiles_avatar_url_own_path check (
    avatar_url is null
    or avatar_url ~ ('^zikra/avatars/' || id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
  );

-- 2) خياران متنافيان: صورة مرفوعة أو أفاتار جاهز (يجوز أن يكون الاثنان فارغين).
alter table public.profiles
  add constraint profiles_avatar_exclusive check (avatar_id is null or avatar_url is null);

commit;

-- التراجع (إن لزم):
--   alter table public.profiles drop constraint profiles_avatar_exclusive;
--   alter table public.profiles drop constraint profiles_avatar_url_own_path;
--   alter table public.profiles drop column avatar_url;
--
-- ملاحظة: سياسة profiles_update_self الحالية تكفي (المستخدم يحدّث صفه فقط) ولا تحتاج تعديلاً.
-- التبديل بين الخيارين يتم بعبارة UPDATE واحدة تضبط العمودين معاً، فهو ذرّي ويحترم القيدين أعلاه.
