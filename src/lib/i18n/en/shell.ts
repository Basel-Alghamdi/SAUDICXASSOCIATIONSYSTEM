/**
 * English for the app shell (menu, profile menu, login, «المزيد») and shared labels.
 * Key = the exact Arabic string passed to t().
 *
 * Glossary (keep these the same everywhere):
 *   مدار → Madar · جمعية تجربة العميل → Customer Experience Association
 *   عضو / الأعضاء → member / Members · طلب عضوية / طلبات العضوية → membership application / Membership applications
 *   الفعاليات → Events · الحملات والإشعارات → Campaigns & notifications · مراقبة الأعضاء → Member monitoring
 *   لوحة البيانات → Dashboard · طلبات التطوير → Change requests · طلباتي → My requests · طلب جديد → New request
 *   العضويات والخطط → Memberships & plans · قالب الشهادة → Certificate template · سجل الإجراءات → Activity log
 *   مسؤول → Admin · مراجع فني → Technical reviewer · المالية → Finance · متطوع → Volunteer · مجلس الإدارة → Board
 *   ريال → SAR · وضع تجريبي → Demo mode
 */
export const shell: Record<string, string> = {
  // Menu
  "مدار": "Madar",
  "جمعية تجربة العميل": "Customer Experience Association",
  "القائمة الرئيسية": "Main menu",
  "لوحة البيانات": "Dashboard",
  "الأعضاء": "Members",
  "مراقبة الأعضاء": "Member monitoring",
  "طلبات العضوية": "Membership applications",
  "الفعاليات": "Events",
  "الفعاليات والتواصل": "Events & outreach",
  "الحملات والإشعارات": "Campaigns & notifications",
  "طلبات التطوير": "Change requests",
  "طلب تطوير جديد": "New change request",
  "تطوير المنصة": "Platform development",
  "طلباتي": "My requests",
  "طلب جديد": "New request",
  "الإعدادات": "Settings",
  "العضويات والخطط": "Memberships & plans",
  "قالب الشهادة": "Certificate template",
  "سجل الإجراءات": "Activity log",
  "المزيد": "More",
  "صفحة العضوية العامة": "Public membership page",
  "صفحة الفعاليات العامة": "Public events page",

  // Roles
  "مسؤول": "Admin",
  "مراجع فني": "Technical reviewer",
  "المالية": "Finance",
  "متطوع": "Volunteer",
  "مجلس الإدارة": "Board",

  // Profile menu
  "الحساب والإعدادات": "Account & settings",
  "الوضع الداكن": "Dark mode",
  "الوضع الفاتح": "Light mode",
  "تسجيل الخروج": "Sign out",
  "جارٍ تسجيل الخروج…": "Signing out…",
  "وضع تجريبي": "Demo mode",
  "بعض الخدمات تعمل بدون مفاتيح حقيقية": "Some services are running without real keys",
  "إخفاء الإعلان": "Hide announcement",

  // Login
  "تسجيل الدخول": "Sign in",
  "البريد الإلكتروني": "Email",
  "كلمة المرور": "Password",
  "دخول": "Sign in",
  "جاري الدخول…": "Signing in…",
  "حسابك غير مفعّل في المنصة. تواصل مع مسؤول الجمعية.": "Your account isn't active on the platform. Contact the association's admin.",
  "تبغى تنضم للجمعية؟": "Want to join the association?",
  "قدّم طلب عضوية": "Apply for membership",
  "المنصة غير مهيّأة بعد (إعدادات قاعدة البيانات ناقصة).": "The platform isn't set up yet (database settings are missing).",
  "اكتب البريد الإلكتروني وكلمة المرور.": "Enter your email and password.",
  "البريد الإلكتروني أو كلمة المرور غير صحيحة.": "Incorrect email or password.",
  "المنصة غير مهيّأة بعد. أضف إعدادات Supabase في ملف": "The platform isn't set up yet. Add the Supabase settings to the",
  "ثم أعد التشغيل.": "file, then restart.",
};
