/* ============================================================
   إعدادات Supabase
   ------------------------------------------------------------
   ضع هنا Project URL (من Project Settings → API).
   المفتاح sb_publishable_... مفتاح عام آمن للاستخدام في المتصفح.
   لا تضع أبدًا service_role / secret key في هذا الملف.
   ============================================================ */
window.ZAKI_SUPABASE = {
  url: "https://bdknzqjgcnvhlhlmtvsc.supabase.co",
  anonKey: "sb_publishable_ofxk3ZdTED8KRLH20whBlA_6CK360PV"
};

/* رابط تحميل تطبيق الأندرويد (يُستخدم في نسخة المتصفح فقط) */
window.ZAKI_APK_URL = "https://github.com/zakariaboudkhira/web_zaki/releases/latest/download/renzer.v1.1.apk";

/* ============================================================
   حساب المطور الوحيد (Zaki)
   ------------------------------------------------------------
   - لا تُخزَّن أي كلمة مرور هنا. تسجيل الدخول يتم عبر Supabase
     الذي يخزّن كلمة المرور مشفّرة (bcrypt) على الخادم.
   - البريد أدناه ليس سرًّا؛ يُستخدم فقط للتحقق من هوية المطور
     في الواجهة. الصلاحيات الفعلية (الإعلانات) محمية في قاعدة
     البيانات عبر JWT الموقّع (migration_v5.sql).
   ============================================================ */
window.ZAKI_DEVELOPER = {
  email: "zaki@zaki.local",
  username: "zaki",
  displayName: "Zaki",
  likes: 999999
};
