import { Redirect } from 'expo-router';

// صار اختيار الصورة والأفاتار داخل «تعديل الملف الشخصي»؛ يُبقي هذا المسار الروابط القديمة تعمل.
export default function AvatarRoute() {
  return <Redirect href="/edit-profile" />;
}
