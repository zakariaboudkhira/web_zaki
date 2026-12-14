/* ============================================================
   ZAKI · نصوص الواجهة (عربي / إنجليزي)
   ============================================================ */
(function () {
  "use strict";

  var LANG_KEY = "zaki_lang_v3";

  var TEXTS = {
    ar: {
      "common.back": "رجوع",
      "common.next": "متابعة",
      "common.done": "تم",
      "common.cancel": "إلغاء",
      "common.close": "إغلاق",
      "common.copy": "نسخ",
      "common.copied": "تم النسخ",
      "common.copyError": "تعذر النسخ.",
      "common.loading": "جارٍ التحميل…",
      "common.retry": "إعادة المحاولة",
      "common.saving": "جارٍ الحفظ…",
      "common.delete": "حذف",
      "common.confirm": "تأكيد",
      "common.yes": "نعم",
      "common.no": "لا",

      "auth.title": "بيانات الحساب",
      "auth.descRegister": "أنشئ حسابك للبدء في ZAKI.",
      "auth.descLogin": "سجّل الدخول للمتابعة.",
      "auth.tabRegister": "إنشاء حساب",
      "auth.tabLogin": "تسجيل الدخول",
      "auth.namePh": "الاسم الظاهر",
      "auth.usernamePh": "اسم المستخدم (حروف إنجليزية وأرقام و _)",
      "auth.emailPh": "البريد الإلكتروني",
      "auth.passPh": "كلمة السر (8 أحرف على الأقل)",
      "auth.confirmPh": "تأكيد كلمة السر",
      "auth.showPass": "إظهار كلمة السر",
      "auth.hidePass": "إخفاء كلمة السر",
      "dev.open": "كود المعاينة",
      "dev.title": "وضع المعاينة",
      "dev.active": "وضع المعاينة مفعّل داخل المتصفح.",
      "dev.desc": "أدخل الكود لفتح الواجهة داخل المتصفح دون تثبيت التطبيق.",
      "dev.ph": "الكود",
      "dev.wrong": "الكود غير صحيح.",
      "dev.activate": "تفعيل",
      "dev.cancel": "إلغاء",
      "dev.exit": "إيقاف وضع المعاينة",
      "auth.installApp": "تحميل التطبيق",
      "web.download": "تحميل تطبيق ZAKI للأندرويد",
      "auth.errPassMismatch": "كلمتا السر غير متطابقتين.",
      "auth.btnRegister": "إنشاء الحساب",
      "auth.btnLogin": "دخول",
      "auth.confirmEmail": "لم يكتمل تفعيل الحساب تلقائيًا. (للمشرف: أوقف خيار Confirm email في Supabase)",
      "auth.errEmpty": "يرجى تعبئة كل الحقول.",
      "auth.errName": "اكتب اسمًا ظاهرًا بين حرف و40 حرفًا.",
      "auth.errUsername": "اسم المستخدم يجب أن يكون 3-20 حرفًا إنجليزيًا أو رقمًا أو _.",
      "auth.errEmail": "اكتب بريدًا إلكترونيًا صحيحًا.",
      "auth.errPassLen": "كلمة السر يجب أن تكون 8 أحرف على الأقل.",
      "auth.errUsernameTaken": "اسم المستخدم محجوز، اختر غيره.",
      "auth.errEmailTaken": "هذا البريد مسجّل مسبقًا، جرّب تسجيل الدخول.",
      "auth.errInvalidLogin": "البريد أو كلمة السر غير صحيحة.",
      "auth.errEmailNotConfirmed": "لم يتم تأكيد بريدك بعد. تحقق من صندوق الوارد.",
      "auth.errRateLimit": "محاولات كثيرة، انتظر قليلًا ثم أعد المحاولة.",

      "onboarding.chooseLang": "اختر لغتك",
      "onboarding.slides": [
        { "title": "مرحباً بك في ZAKI", "desc": "مساحة بسيطة وسريعة للتواصل ومشاركة اللحظات." },
        { "title": "ملفك الشخصي", "desc": "رقمك الخاص (ID) جاهز لمشاركته مع أصدقائك." },
        { "title": "الشات والأصدقاء", "desc": "ابحث عن أصدقائك بالـ ID وابدأ المحادثة فورًا." }
      ],

      "nav.home": "الرئيسية",
      "nav.chat": "الشات",
      "nav.play": "اللعب",
      "nav.people": "الأصدقاء",
      "nav.notifications": "الإشعارات",

      "home.welcome": "أهلاً {name}",
      "home.yourId": "رقمك في ZAKI",
      "home.friendsCount": "عدد أصدقائك",
      "home.hint": "شارك رقمك مع أصدقائك ليجدوك بسهولة.",

      "chat.title": "المحادثات",
      "chat.empty": "لا توجد محادثات بعد. أضف صديقًا من قسم الأصدقاء.",
      "chat.emptyFriends": "أضف صديقًا أولًا لتبدأ المحادثة.",
      "chat.start": "محادثة",
      "chat.edit": "تعديل",
      "chat.delete": "حذف",
      "chat.reply": "رد",
      "chat.save": "حفظ",
      "chat.cancel": "إلغاء",
      "chat.editTitle": "تعديل الرسالة",
      "chat.replyingTo": "رداً على",
      "chat.replyGone": "رسالة",
      "chat.typing": "يكتب الآن",
      "chat.editError": "تعذر تعديل الرسالة.",
      "chat.deleteError": "تعذر حذف الرسالة.",
      "chat.reactionError": "تعذر تحديث التفاعل.",
      "chat.reaction": "تفاعل",
      "chat.placeholder": "اكتب رسالة…",
      "chat.send": "إرسال",
      "chat.noMessages": "ابدأ المحادثة بأول رسالة.",
      "chat.loadError": "تعذر تحميل الرسائل.",

      "play.title": "اللعب",
      "play.soon": "قسم الشطرنج قيد التطوير.",
      "play.soonSub": "قريبًا ستستطيع اللعب مع أصدقائك مباشرة.",

      "people.title": "الأصدقاء",
      "people.note": "ابحث عن صديق برقم الـ ID أو باسم المستخدم.",
      "people.searchPh": "مثال: 0011000001",
      "people.search": "بحث",
      "people.noResults": "لا توجد نتائج.",
      "people.searchError": "تعذر البحث، حاول مجددًا.",
      "people.add": "إضافة",
      "people.added": "صديق",
      "people.adding": "…",
      "people.listTitle": "قائمة أصدقائي",
      "people.empty": "لا يوجد أصدقاء بعد.",
      "people.addError": "تعذر إضافة الصديق.",
      "people.self": "هذا رقمك أنت.",
      "people.requestSent": "تم إرسال الطلب",
      "people.pending": "طلب معلّق",
      "people.friendAdded": "تمت الإضافة",
      "people.sendError": "تعذر إرسال الطلب، حاول مجددًا.",

      "profile.title": "الملف الشخصي",
      "profile.language": "اللغة",
      "profile.logout": "تسجيل الخروج",
      "profile.logoutConfirm": "هل تريد تسجيل الخروج من حسابك؟",
      "profile.logoutYes": "تسجيل الخروج",
      "profile.likes": "الإعجابات",
      "profile.like": "إعجاب",
      "profile.liked": "أعجبني",
      "profile.noLikes": "لا إعجابات بعد",

      "user.title": "الملف الشخصي",
      "user.message": "إرسال رسالة",
      "user.addFriend": "إضافة صديق",
      "user.requestPending": "تم إرسال الطلب",
      "user.removeFriend": "إزالة الصديق",
      "user.removeConfirm": "هل تريد إزالة {name} من أصدقائك؟",
      "user.removed": "تمت إزالة الصديق",
      "user.removeError": "تعذر إزالة الصديق.",
      "user.loadError": "تعذر تحميل الملف الشخصي.",
      "user.notFriends": "أضفه كصديق لبدء المحادثة.",

      "notif.title": "الإشعارات",
      "notif.empty": "لا توجد إشعارات جديدة.",
      "notif.friendRequest": "أرسل لك طلب صداقة",
      "notif.profileLike": "أعجبه بروفايلك",
      "notif.messageLike": "أعجبه برسالتك",
      "notif.accept": "قبول",
      "notif.reject": "رفض",
      "notif.accepted": "تمت إضافة الصديق",
      "notif.rejected": "تم رفض الطلب",
      "notif.actionError": "تعذر تنفيذ الطلب، حاول مجددًا.",
      "notif.loadError": "تعذر تحميل الإشعارات.",
      "notif.newToast": "لديك إشعار جديد",
      "notif.phone": "إشعارات الهاتف",
      "notif.phoneOn": "مفعّلة",
      "notif.phoneOff": "متوقفة",
      "notif.phoneBlocked": "ممنوعة",
      "notif.phonePending": "بانتظار الإذن",
      "notif.phoneUnsupported": "الإشعارات غير متاحة في هذه النسخة. ثبّت أحدث نسخة من التطبيق ثم حاول مرة أخرى.",
      "notif.phoneUnavailable": "غير متاحة",
      "notif.phoneOpenSettings": "الإشعارات محظورة من إعدادات الهاتف. فتحنا لك إعدادات الإشعارات لتفعيلها.",
      "notif.phoneDenied": "الإشعارات غير مسموح بها. فعّلها من إعدادات الجهاز ثم حاول مرة أخرى.",
      "notif.phoneOnToast": "تم تفعيل إشعارات الهاتف.",
      "notif.phoneOffToast": "تم إيقاف إشعارات الهاتف.",
      "notif.phoneError": "تعذر حفظ تفضيل الإشعارات.",
      "notif.clearAll": "حذف الكل",
      "notif.clearConfirm": "هل تريد حذف كل الإشعارات؟ لن يؤثر ذلك على طلبات الصداقة.",
      "notif.delete": "حذف الإشعار",
      "notif.deleted": "تم حذف الإشعار.",
      "notif.cleared": "تم حذف كل الإشعارات.",
      "notif.deleteError": "تعذر حذف الإشعار.",
      "notif.messageTitle": "رسالة جديدة",

      "toast.requestSent": "تم إرسال طلب الصداقة",
      "toast.friendAdded": "تمت إضافة الصديق",
      "toast.likeError": "تعذر تنفيذ الإعجاب.",

      "error.generic": "حدث خطأ غير متوقع، حاول مجددًا.",
      "error.offline": "تحقق من اتصالك بالإنترنت."
    },

    en: {
      "common.back": "Back",
      "common.next": "Next",
      "common.done": "Done",
      "common.cancel": "Cancel",
      "common.close": "Close",
      "common.copy": "Copy",
      "common.copied": "Copied",
      "common.copyError": "Could not copy.",
      "common.loading": "Loading…",
      "common.retry": "Retry",
      "common.saving": "Saving…",
      "common.delete": "Delete",
      "common.confirm": "Confirm",
      "common.yes": "Yes",
      "common.no": "No",

      "auth.title": "Account Details",
      "auth.descRegister": "Create your account to get started on ZAKI.",
      "auth.descLogin": "Sign in to continue.",
      "auth.tabRegister": "Sign Up",
      "auth.tabLogin": "Sign In",
      "auth.namePh": "Display name",
      "auth.usernamePh": "Username (letters, numbers, _)",
      "auth.emailPh": "Email address",
      "auth.passPh": "Password (at least 8 characters)",
      "auth.confirmPh": "Confirm password",
      "auth.showPass": "Show password",
      "auth.hidePass": "Hide password",
      "dev.open": "Preview code",
      "dev.title": "Preview mode",
      "dev.active": "Preview mode is active in the browser.",
      "dev.desc": "Enter the code to open the app inside the browser without installing it.",
      "dev.ph": "Code",
      "dev.wrong": "Wrong code.",
      "dev.activate": "Activate",
      "dev.cancel": "Cancel",
      "dev.exit": "Exit preview mode",
      "auth.installApp": "Install app",
      "web.download": "Download ZAKI for Android",
      "auth.errPassMismatch": "Passwords do not match.",
      "auth.btnRegister": "Create account",
      "auth.btnLogin": "Sign in",
      "auth.confirmEmail": "We sent a confirmation link to your email. Confirm it, then sign in.",
      "auth.errEmpty": "Please fill in all fields.",
      "auth.errName": "Display name must be 1-40 characters.",
      "auth.errUsername": "Username must be 3-20 letters, numbers or _.",
      "auth.errEmail": "Please enter a valid email address.",
      "auth.errPassLen": "Password must be at least 8 characters.",
      "auth.errUsernameTaken": "This username is taken. Choose another one.",
      "auth.errEmailTaken": "This email is already registered. Try signing in.",
      "auth.errInvalidLogin": "Wrong email or password.",
      "auth.errEmailNotConfirmed": "Your email is not confirmed yet. Check your inbox.",
      "auth.errRateLimit": "Too many attempts. Wait a moment and try again.",

      "onboarding.chooseLang": "Choose your language",
      "onboarding.slides": [
        { "title": "Welcome to ZAKI", "desc": "A simple, fast space to connect and share moments." },
        { "title": "Your profile", "desc": "Your personal ID is ready to share with friends." },
        { "title": "Chat & friends", "desc": "Find friends by ID and start chatting right away." }
      ],

      "nav.home": "Home",
      "nav.chat": "Chat",
      "nav.play": "Play",
      "nav.people": "Friends",
      "nav.notifications": "Notifications",

      "home.welcome": "Welcome, {name}",
      "home.yourId": "Your ZAKI ID",
      "home.friendsCount": "Friends",
      "home.hint": "Share your ID so friends can find you.",

      "chat.title": "Chats",
      "chat.empty": "No conversations yet. Add a friend from the Friends tab.",
      "chat.emptyFriends": "Add a friend first to start chatting.",
      "chat.start": "Chat",
      "chat.edit": "Edit",
      "chat.delete": "Delete",
      "chat.reply": "Reply",
      "chat.save": "Save",
      "chat.cancel": "Cancel",
      "chat.editTitle": "Edit message",
      "chat.replyingTo": "Replying to",
      "chat.replyGone": "Message",
      "chat.typing": "typing",
      "chat.editError": "Could not edit the message.",
      "chat.deleteError": "Could not delete the message.",
      "chat.reactionError": "Could not update the reaction.",
      "chat.reaction": "Reaction",
      "chat.placeholder": "Type a message…",
      "chat.send": "Send",
      "chat.noMessages": "Say hello to start the conversation.",
      "chat.loadError": "Could not load messages.",

      "play.title": "Play",
      "play.soon": "Chess is under development.",
      "play.soonSub": "Soon you will be able to play with your friends.",

      "people.title": "Friends",
      "people.note": "Search for a friend by ID or username.",
      "people.searchPh": "e.g. 0011000001",
      "people.search": "Search",
      "people.noResults": "No results.",
      "people.searchError": "Search failed, please try again.",
      "people.add": "Add",
      "people.added": "Friend",
      "people.adding": "…",
      "people.listTitle": "My friends",
      "people.empty": "No friends yet.",
      "people.addError": "Could not add friend.",
      "people.self": "This is your own ID.",
      "people.requestSent": "Request sent",
      "people.pending": "Request pending",
      "people.friendAdded": "Added",
      "people.sendError": "Could not send the request. Try again.",

      "profile.title": "Profile",
      "profile.language": "Language",
      "profile.logout": "Log out",
      "profile.logoutConfirm": "Do you want to log out of your account?",
      "profile.logoutYes": "Log out",
      "profile.likes": "Likes",
      "profile.like": "Like",
      "profile.liked": "Liked",
      "profile.noLikes": "No likes yet",

      "user.title": "Profile",
      "user.message": "Send message",
      "user.addFriend": "Add friend",
      "user.requestPending": "Request sent",
      "user.removeFriend": "Remove friend",
      "user.removeConfirm": "Remove {name} from your friends?",
      "user.removed": "Friend removed",
      "user.removeError": "Could not remove friend.",
      "user.loadError": "Could not load this profile.",
      "user.notFriends": "Add them as a friend to start chatting.",

      "notif.title": "Notifications",
      "notif.empty": "No new notifications.",
      "notif.friendRequest": "sent you a friend request",
      "notif.profileLike": "liked your profile",
      "notif.messageLike": "liked your message",
      "notif.accept": "Accept",
      "notif.reject": "Reject",
      "notif.accepted": "Friend added",
      "notif.rejected": "Request rejected",
      "notif.actionError": "Could not complete the request. Try again.",
      "notif.loadError": "Could not load notifications.",
      "notif.newToast": "You have a new notification",
      "notif.phone": "Phone notifications",
      "notif.phoneOn": "On",
      "notif.phoneOff": "Off",
      "notif.phoneBlocked": "Blocked",
      "notif.phonePending": "Awaiting permission",
      "notif.phoneUnsupported": "Notifications are not available in this build. Install the latest version of the app and try again.",
      "notif.phoneUnavailable": "Unavailable",
      "notif.phoneOpenSettings": "Notifications are blocked in device settings. We opened the notification settings so you can enable them.",
      "notif.phoneDenied": "Notifications are not allowed. Enable them in your device settings and try again.",
      "notif.phoneOnToast": "Phone notifications enabled.",
      "notif.phoneOffToast": "Phone notifications disabled.",
      "notif.phoneError": "Could not save the notification preference.",
      "notif.clearAll": "Clear all",
      "notif.clearConfirm": "Delete all notifications? Friend requests will not be affected.",
      "notif.deleted": "Notification deleted.",
      "notif.cleared": "All notifications cleared.",
      "notif.delete": "Delete notification",
      "notif.deleteError": "Could not delete the notification.",
      "notif.messageTitle": "New message",

      "toast.requestSent": "Friend request sent",
      "toast.friendAdded": "Friend added",
      "toast.likeError": "Could not update like.",

      "error.generic": "Something went wrong. Please try again.",
      "error.offline": "Check your internet connection."
    }
  };

  function getLang() {
    try {
      var saved = localStorage.getItem(LANG_KEY);
      if (saved === "ar" || saved === "en") return saved;
    } catch (e) {}
    var htmlLang = (document.documentElement.lang || "").toLowerCase();
    return htmlLang.indexOf("en") === 0 ? "en" : "ar";
  }

  function setLang(lang) {
    var next = lang === "en" ? "en" : "ar";
    try { localStorage.setItem(LANG_KEY, next); } catch (e) {}
    document.documentElement.lang = next;
    document.documentElement.dir = next === "ar" ? "rtl" : "ltr";
    return next;
  }

  function t(key, vars) {
    var lang = getLang();
    var value = TEXTS[lang][key];
    if (value === undefined) value = TEXTS.ar[key] !== undefined ? TEXTS.ar[key] : key;

    if (typeof value === "string" && vars) {
      Object.keys(vars).forEach(function (name) {
        value = value.replace(new RegExp("\\{" + name + "\\}", "g"), vars[name]);
      });
    }
    return value;
  }

  setLang(getLang());

  window.ZakiI18n = {
    getLang: getLang,
    setLang: setLang,
    toggleLang: function () { return setLang(getLang() === "ar" ? "en" : "ar"); },
    t: t
  };
})();
