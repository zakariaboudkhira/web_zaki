/* ============================================================
   ZAKI · تطبيق الواجهة
   يعتمد على: js/i18n.js و js/db.js
   ============================================================ */
(function () {
  "use strict";

  var DB = window.ZakiDB;
  var I = window.ZakiI18n;
  var T = function (key, vars) { return I.t(key, vars); };

  var $ = function (id) { return document.getElementById(id); };
  var delay = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

  /* ---------- أدوات عدم التعليق في وضع عدم الاتصال ---------- */

  var PROFILE_CACHE_KEY = "renzer_profile_v1";

  // لا ننتظر أي وعد أكثر من المهلة المحددة، ونرجع القيمة الاحتياطية بدل التعليق.
  function withTimeout(promise, ms, fallback) {
    return new Promise(function (resolve) {
      var done = false;
      var timer = setTimeout(function () {
        if (done) return;
        done = true;
        resolve(fallback);
      }, ms);
      Promise.resolve(promise).then(function (value) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(value);
      }).catch(function () {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(fallback);
      });
    });
  }

  function cacheProfile(profile) {
    try {
      if (profile) localStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify(profile));
    } catch (err) {}
  }

  function readCachedProfile() {
    try {
      var raw = localStorage.getItem(PROFILE_CACHE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (err) { return null; }
  }

  function clearCachedProfile() {
    try { localStorage.removeItem(PROFILE_CACHE_KEY); } catch (err) {}
  }

  var ICON_COPY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M15 5.5A2.5 2.5 0 0 0 12.5 3H6.5A2.5 2.5 0 0 0 4 5.5v6A2.5 2.5 0 0 0 6.5 14"/></svg>';
  var ICON_CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
  var ICON_SEARCH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/></svg>';
  var ICON_PLUS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14"/><path d="M5 12h14"/></svg>';
  var ICON_HEART = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1L12 21l7.7-7.6 1.1-1a5.5 5.5 0 0 0 0-7.8z"/></svg>';
  var ICON_CLOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
  var ICON_USER_PLUS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><path d="M19 8v6"/><path d="M22 11h-6"/></svg>';
  var ICON_EDIT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
  var ICON_REPLY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 17 4 12l5-5"/><path d="M4 12h11a5 5 0 0 1 5 5v2"/></svg>';
  var ICON_TRASH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>';
  var ICON_SEEN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m2 12.5 4.5 4.5L16 7.5"/><path d="m11.5 14 2.5 3 8-10"/></svg>';
  var ICON_CHAT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
  var ICON_PHONE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.6 10.8a15.7 15.7 0 0 0 6.6 6.6l2.2-2.2a1.4 1.4 0 0 1 1.4-.34 11 11 0 0 0 3.4.55A1.4 1.4 0 0 1 21.6 16.8V20a2 2 0 0 1-2.2 2A17.6 17.6 0 0 1 2 4.6 2 2 0 0 1 4 2.4h3.2a1.4 1.4 0 0 1 1.4 1.4c0 1.2.2 2.3.55 3.4a1.4 1.4 0 0 1-.34 1.4Z"/></svg>';
  var ICON_VIDEO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="6" width="13" height="12" rx="3"/><path d="m15.5 10 6-3.5v11l-6-3.5"/></svg>';

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function fallbackCopy(text) {
    try {
      var area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.top = "-1000px";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      var ok = document.execCommand("copy");
      document.body.removeChild(area);
      return ok;
    } catch (err) {
      return false;
    }
  }

  function copyText(value) {
    var text = String(value == null ? "" : value);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () { return fallbackCopy(text); });
    }
    return Promise.resolve(fallbackCopy(text));
  }

  /* هل نحن داخل تطبيق الأندرويد (Capacitor) أم في المتصفح؟ */
  var IS_NATIVE = !!(
    window.Capacitor &&
    (typeof window.Capacitor.isNativePlatform === "function"
      ? window.Capacitor.isNativePlatform()
      : window.Capacitor.isNative)
  );

  if (!IS_NATIVE) {
    try {
      var _ua = navigator.userAgent || "";
      IS_NATIVE = /Capacitor/i.test(_ua) || (location.hostname === "localhost" && !location.port);
    } catch (err) {}
  }

  if (IS_NATIVE) document.documentElement.classList.add("is-native-app");

  var state = {
    session: null,
    profile: null,
    tab: "home",
    authMode: "register",
    step: "boot",
    slide: 0,
    friends: null,
    room: null,
    roomFriend: null,
    channel: null,
    busy: false,
    authDraft: null,
    notifCount: 0,
    notifTimer: null,
    userProfileCode: null,
    userProfileIsDev: false,
    broadcasts: [],
    broadcastEditId: null,
    messages: [],
    reactions: {},
    replyTo: null,
    editing: null,
    partnerTyping: false,
    typingHideTimer: null,
    seenTimer: null,
    typingSentAt: 0,
    preview: false,
    globalBound: false,
    authBound: false,
    incomingChannel: null,
    incomingTimer: null,
    incomingSignature: "",
    reactPulse: ""
  };

  var el = {};

  /* ---------- أدوات ---------- */

  function brandName() {
    return (window.RENZER && window.RENZER.name) || "Renzer";
  }

  function displayName() {
    if (!state.profile) return "R";
    return state.profile.display_name || state.profile.username || "R";
  }

  function initials() {
    return (displayName().trim().charAt(0) || "R").toUpperCase();
  }

  function initialOf(name) {
    return (String(name || "?").trim().charAt(0) || "?").toUpperCase();
  }

  /* ---------- حساب المطور الوحيد (Zaki) ---------- */

  var DEV = window.ZAKI_DEVELOPER || {};

  function devBadgeHtml() {
    return '<span class="zma-dev-badge" role="img" aria-label="' + esc(T("dev.badge")) + '">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>' +
      '<span class="zma-dev-badge-shine" aria-hidden="true"></span></span>';
  }

  function isDeveloperEmail(email) {
    var target = String(DEV.email || "").toLowerCase();
    return !!target && String(email || "").toLowerCase() === target;
  }

  function isDeveloperSession() {
    var session = state.session;
    return !!(session && session.user && isDeveloperEmail(session.user.email));
  }

  function isDeveloperProfile(info) {
    if (!info) return false;
    return !!DEV.username &&
      String(info.username || "").toLowerCase() === String(DEV.username).toLowerCase();
  }

  function developerLikes() {
    return Number(DEV.likes) || 999999;
  }

  function nameWithBadge(name, isDev) {
    return esc(name) + (isDev ? devBadgeHtml() : "");
  }

  function playToastSound() {
    if (!audioCtx) return;
    try {
      if (audioCtx.state === "suspended") audioCtx.resume().catch(function () {});
      var now = audioCtx.currentTime;
      var osc = audioCtx.createOscillator();
      var gain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(720, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.09);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.022, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.26);
    } catch (err) {}
  }

  function toast(msg) {
    var box = $("zmaToast");
    if (!box || !msg) return;
    var text = String(msg);

    clearTimeout(toast._timer);
    clearTimeout(toast._cleanup);
    box.classList.remove("is-leaving");
    box.textContent = text;
    void box.offsetWidth;
    box.classList.add("is-on");
    playToastSound();

    var duration = Math.min(6000, 2200 + text.length * 45);
    toast._timer = setTimeout(function () {
      box.classList.remove("is-on");
      box.classList.add("is-leaving");
      toast._cleanup = setTimeout(function () {
        box.classList.remove("is-leaving");
        if (!box.classList.contains("is-on")) box.textContent = "";
      }, 320);
    }, duration);
  }

  /* ---------- تثبيت التطبيق (PWA) ---------- */

  var installPromptEvent = null;

  function isStandaloneApp() {
    try {
      return window.matchMedia("(display-mode: standalone)").matches ||
        window.matchMedia("(display-mode: fullscreen)").matches ||
        window.navigator.standalone === true;
    } catch (e) {
      return false;
    }
  }

  function syncInstallBtn() {
    var btn = $("zfInstallBtn");
    if (!btn) return;
    btn.hidden = IS_NATIVE || isStandaloneApp();
  }

  async function requestInstall() {
    if (!installPromptEvent) return;
    try {
      installPromptEvent.prompt();
      await installPromptEvent.userChoice;
    } catch (err) {}
    installPromptEvent = null;
  }

  function watchInstallPrompt() {
    window.addEventListener("beforeinstallprompt", function (event) {
      event.preventDefault();
      installPromptEvent = event;
      syncInstallBtn();
    });
    window.addEventListener("appinstalled", function () {
      installPromptEvent = null;
      syncInstallBtn();
    });
    try {
      var mq = window.matchMedia("(display-mode: standalone)");
      if (mq.addEventListener) mq.addEventListener("change", syncInstallBtn);
    } catch (err) {}
  }

  function timeAgo(value) {
    var date = new Date(value);
    if (isNaN(date.getTime())) return "";
    var diff = Math.max(0, Date.now() - date.getTime());
    var mins = Math.floor(diff / 60000);
    if (mins < 1) return T("time.now");
    if (mins < 60) return T("time.minutesAgo", { count: mins });
    var hours = Math.floor(mins / 60);
    if (hours < 24) return T("time.hoursAgo", { count: hours });
    var days = Math.floor(hours / 24);
    if (days < 7) return T("time.daysAgo", { count: days });
    try {
      return date.toLocaleDateString(I.getLang() === "ar" ? "ar" : "en", { day: "2-digit", month: "short" });
    } catch (err) {
      return "";
    }
  }

  function setBell(count) {
    var next = Math.max(0, Number(count) || 0);
    var grew = next > state.notifCount;
    state.notifCount = next;

    var badge = $("zmaBellCount");
    var bell = $("zmaBellBtn");

    if (badge) {
      badge.textContent = next > 9 ? "9+" : String(next);
      badge.hidden = next <= 0;
      badge.classList.remove("is-bumping");
      if (next > 0 && grew) {
        void badge.offsetWidth;
        badge.classList.add("is-bumping");
      }
    }

    if (bell) {
      bell.classList.toggle("has-notif", next > 0);
      bell.setAttribute("aria-label", next > 0 ? T("notif.title") + " · " + next : T("notif.title"));
    }
  }

  function ringBell() {
    var bell = $("zmaBellBtn");
    if (!bell) return;
    bell.classList.remove("is-ringing");
    void bell.offsetWidth;
    bell.classList.add("is-ringing");
    setTimeout(function () { bell.classList.remove("is-ringing"); }, 1000);
  }

  function isEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  }

  function mapError(err) {
    var msg = String((err && (err.message || err.error_description || err.msg)) || "").toLowerCase();
    if (msg.indexOf("username_taken") !== -1) return T("auth.errUsernameTaken");
    if (msg.indexOf("already registered") !== -1 || msg.indexOf("already been registered") !== -1) return T("auth.errEmailTaken");
    if (msg.indexOf("invalid login") !== -1) return T("auth.errInvalidLogin");
    if (msg.indexOf("email not confirmed") !== -1) return T("auth.errEmailNotConfirmed");
    if (msg.indexOf("rate limit") !== -1 || msg.indexOf("too many") !== -1) return T("auth.errRateLimit");
    if (msg.indexOf("password") !== -1) return T("auth.errPassLen");
    if (msg.indexOf("failed to fetch") !== -1) return T("error.offline");
    if (msg && msg !== "{}") return msg;
    return T("error.generic");
  }

  function setMsg(text, isError) {
    var box = $("zfMsg");
    if (!box) return;
    box.textContent = text || "";
    box.classList.toggle("is-error", Boolean(isError));
    box.classList.toggle("is-ok", Boolean(text) && !isError);
  }

  function setBusy(busy, label) {
    state.busy = busy;
    if (window.RenzerLoad) {
      if (busy) window.RenzerLoad.show();
      else window.RenzerLoad.hide();
    }
    var btn = $("zfSubmitBtn");
    if (!btn) return;
    btn.disabled = busy;
    if (busy) {
      btn.dataset.label = btn.textContent;
    } else if (btn.dataset.label) {
      btn.textContent = btn.dataset.label;
    }
  }

  /* ---------- الشاشات ---------- */

  function showFlow() {
    el.flowRoot.style.display = "flex";
    el.flowRoot.scrollTop = 0;
    el.appShell.classList.remove("is-open");
  }

  function renderLangBtn() {
    if (!el.langBtn) return;
    var lang = I.getLang();
    el.langBtn.setAttribute("aria-label", T("lang.toggle"));
    el.langBtn.innerHTML =
      '<span class="zf-lang-seg' + (lang === "ar" ? " is-active" : "") + '">ع</span>' +
      '<span class="zf-lang-seg' + (lang === "en" ? " is-active" : "") + '">EN</span>';
  }

  function logoHtml() {
    var logo = (window.RENZER && window.RENZER.logo) || "logo-renzer.png";
    return '<div class="zf-logo-box">' +
      '<img src="' + logo + '?v=65" alt="' + esc(brandName()) + '" class="zf-logo-img" id="zfLogoImg" />' +
      '<span class="zf-logo-fallback" id="zfLogoFallback">' + esc(brandName()) + '</span>' +
      '</div>';
  }

  function bindLogo() {
    var img = $("zfLogoImg");
    var fb = $("zfLogoFallback");
    if (img) {
      img.addEventListener("error", function () {
        img.style.display = "none";
        if (fb) fb.style.display = "inline-flex";
      });
    }
    [img, fb].forEach(function (node) {
      if (!node) return;
      node.addEventListener("click", function () {
        node.classList.remove("is-glow");
        void node.offsetWidth;
        node.classList.add("is-glow");
        setTimeout(function () { node.classList.remove("is-glow"); }, 420);
      });
    });
  }

  /* ---------- تسجيل الدخول / إنشاء حساب ---------- */

  var EYE_OPEN = '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  var EYE_OFF = '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18"/><path d="M10.6 5.2A10.9 10.9 0 0 1 12 5c6.4 0 10 7 10 7a17.4 17.4 0 0 1-3.3 4.1"/><path d="M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7a10.6 10.6 0 0 0 4.3-.9"/></svg>';

  function passwordFieldHtml(id, placeholder, autocomplete) {
    return '<div class="zf-pass-wrap">' +
      '<input class="zf-input zf-pass-input" id="' + id + '" type="password" autocomplete="' + autocomplete + '" placeholder="' + esc(placeholder) + '" />' +
      '<button type="button" class="zf-eye" data-eye="' + id + '" aria-label="' + esc(T("auth.showPass")) + '" aria-pressed="false">' + EYE_OPEN + '</button>' +
      '</div>';
  }

  function bindPasswordEyes(root) {
    root.querySelectorAll("[data-eye]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var input = $(btn.getAttribute("data-eye"));
        if (!input) return;
        var show = input.type === "password";
        input.type = show ? "text" : "password";
        btn.innerHTML = show ? EYE_OFF : EYE_OPEN;
        btn.classList.toggle("is-on", show);
        btn.setAttribute("aria-pressed", show ? "true" : "false");
        btn.setAttribute("aria-label", T(show ? "auth.hidePass" : "auth.showPass"));
      });
    });
  }

  function renderAuth(message, isError) {
    state.step = "auth";

    // نحفظ ما كتبه المستخدم قبل إعادة البناء (مثلاً عند تبديل اللغة)
    var draft = state.authDraft || { name: "", username: "" };
    if ($("zfNameInput")) draft.name = $("zfNameInput").value;
    if ($("zfUsernameInput")) draft.username = $("zfUsernameInput").value;
    state.authDraft = draft;

    showFlow();
    el.topbar.style.display = "flex";
    if (el.bottom) el.bottom.style.display = "none";
    renderLangBtn();
    if (isPreview()) ensurePreviewExit();
    else hidePreviewExit();

    var isReg = state.authMode === "register";

    el.center.innerHTML = logoHtml() +
      '<div class="zf-card">' +
        '<h2 class="zf-title">' + esc(T("auth.title")) + '</h2>' +
        '<p class="zf-desc">' + esc(T(isReg ? "auth.descRegister" : "auth.descLogin")) + '</p>' +
        '<div class="zf-tabs">' +
          '<button type="button" class="zf-tab ' + (isReg ? "is-active" : "") + '" data-auth-tab="register">' + esc(T("auth.tabRegister")) + '</button>' +
          '<button type="button" class="zf-tab ' + (!isReg ? "is-active" : "") + '" data-auth-tab="login">' + esc(T("auth.tabLogin")) + '</button>' +
        '</div>' +
        '<form class="zf-form" id="zfAuthForm" novalidate>' +
          (isReg ? '<input class="zf-input" id="zfNameInput" type="text" maxlength="40" autocomplete="name" placeholder="' + esc(T("auth.namePh")) + '" />' : "") +
          '<input class="zf-input" id="zfUsernameInput" type="text" maxlength="20" autocomplete="username" dir="ltr" placeholder="' + esc(T("auth.usernamePh")) + '" />' +
          passwordFieldHtml("zfPassInput", T("auth.passPh"), isReg ? "new-password" : "current-password") +
          (isReg ? passwordFieldHtml("zfConfirmInput", T("auth.confirmPh"), "new-password") : "") +
          '<button type="submit" class="zf-primary-btn" id="zfSubmitBtn">' +
            esc(T(isReg ? "auth.btnRegister" : "auth.btnLogin")) +
          '</button>' +
        '</form>' +
        '<div class="zf-msg" id="zfMsg">' + esc(message || "") + '</div>' +
      '</div>';

    bindLogo();
    bindPasswordEyes(el.center);

    if (draft.name && $("zfNameInput")) $("zfNameInput").value = draft.name;
    if (draft.username && $("zfUsernameInput")) $("zfUsernameInput").value = draft.username;

    el.center.querySelectorAll("[data-auth-tab]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.authMode = btn.getAttribute("data-auth-tab");
        renderAuth();
      });
    });

    $("zfAuthForm").addEventListener("submit", function (event) {
      event.preventDefault();
      submitAuth();
    });


    if (message) setMsg(message, isError);
  }

  async function submitAuth() {
    if (state.busy) return;

    var isReg = state.authMode === "register";
    var name = ($("zfNameInput") ? $("zfNameInput").value : "").trim();
    var username = $("zfUsernameInput").value.trim().toLowerCase();
    var pass = $("zfPassInput").value;
    var confirm = $("zfConfirmInput") ? $("zfConfirmInput").value : "";

    // البريد الحقيقي غير مطلوب: نولّد بريدًا داخليًا مخفيًا من اسم المستخدم
    var email = username + "@zaki.local";

    if (isReg) {
      if (!name || !username || !pass || !confirm) return setMsg(T("auth.errEmpty"), true);
      if (name.length > 40) return setMsg(T("auth.errName"), true);
      if (!/^[a-z0-9_]{3,20}$/.test(username)) return setMsg(T("auth.errUsername"), true);
      if (pass.length < 8) return setMsg(T("auth.errPassLen"), true);
      if (pass !== confirm) return setMsg(T("auth.errPassMismatch"), true);
    } else {
      if (!username || !pass) return setMsg(T("auth.errEmpty"), true);
      if (!/^[a-z0-9_]{3,20}$/.test(username)) return setMsg(T("auth.errUsername"), true);
    }

    setBusy(true);

    try {
      if (isReg) {
        var available = await DB.isUsernameAvailable(username);
        if (!available) {
          setBusy(false);
          return setMsg(T("auth.errUsernameTaken"), true);
        }

        var signUpResult = await DB.signUp({
          email: email,
          password: pass,
          username: username,
          displayName: name
        });

        if (!signUpResult.session) {
          setBusy(false);
          return setMsg(T("auth.confirmEmail"), false);
        }
        state.session = signUpResult.session;
      } else {
        var signInResult = await DB.signIn(email, pass);
        state.session = signInResult.session;
      }

      var profile = await loadProfileWithRetry();
      if (!profile) profile = readCachedProfile();
      if (!profile) {
        profile = {
          display_name: name || username,
          username: username,
          user_code: ""
        };
      }

      state.profile = profile;
      setBusy(false);
      showApp();
    } catch (err) {
      console.error("[ZAKI auth]", err);
      setBusy(false);
      setMsg(mapError(err), true);
    }
  }

  async function loadProfileWithRetry() {
    // محاولات قصيرة فقط: لا نُعلّق التطبيق عند انقطاع الشبكة.
    for (var i = 0; i < 2; i++) {
      var profile = await withTimeout(DB.getMyProfile(), 1400, null);
      if (profile) {
        cacheProfile(profile);
        return profile;
      }
      if (i < 1) await delay(200);
    }
    return readCachedProfile();
  }

  /* ---------- التطبيق الرئيسي ---------- */

  function showApp() {
    state.step = "app";
    hidePreviewExit();
    if (state.profile) cacheProfile(state.profile);
    el.flowRoot.style.display = "none";
    el.appShell.classList.add("is-open");
    renderHeader();
    renderTab();
    startNotifWatch();
    maybeShowAnnouncement();
    if (window.ZakiCall) {
      try { ZakiCall.init({ notify: toast }).catch(function () {}); } catch (err) {}
    }
    scheduleDockNotch();
    setTimeout(updateDockNotch, 160);
    setTimeout(updateDockNotch, 600);
  }

  /* ---------- إعلان ميزة الإشعارات (لكل الحسابات، مرة واحدة) ---------- */

  var ANNOUNCE_KEY = "zaki_announce_notif_v1";

  function announcementSeen() {
    try { return localStorage.getItem(ANNOUNCE_KEY) === "1"; }
    catch (err) { return false; }
  }

  function markAnnouncementSeen() {
    try { localStorage.setItem(ANNOUNCE_KEY, "1"); } catch (err) {}
  }

  function hideAnnouncement(mark) {
    var box = $("zmaAnnounce");
    if (box) box.hidden = true;
    if (mark) markAnnouncementSeen();
  }

  function maybeShowAnnouncement() {
    var box = $("zmaAnnounce");
    if (!box || announcementSeen()) return;

    var title = $("zmaAnnounceTitle");
    var sub = $("zmaAnnounceSub");
    var test = $("zmaAnnounceTest");
    var close = $("zmaAnnounceClose");

    if (title) title.textContent = T("announce.notifTitle");
    if (sub) sub.textContent = T("announce.notifBody");
    if (test) test.textContent = T("announce.test");
    if (close) close.setAttribute("aria-label", T("announce.close"));

    box.hidden = false;
  }

  async function testAnnouncementNotification() {
    var button = $("zmaAnnounceTest");
    if (button) button.disabled = true;

    try {
      if (!window.ZakiNotify || !ZakiNotify.supported()) {
        toast(T("notif.phoneUnsupported"));
        return;
      }

      var perm = await ZakiNotify.permission();

      if (perm === "denied") {
        var opened = await ZakiNotify.openSettings();
        toast(T(opened ? "notif.phoneOpenSettings" : "notif.phoneDenied"));
        return;
      }

      if (perm !== "granted") perm = await ZakiNotify.ensurePermission();

      if (perm !== "granted") {
        toast(T(perm === "denied" ? "notif.phoneDenied" : "notif.phoneUnsupported"));
        return;
      }

      await ZakiNotify.init();
      var saved = await saveNotifPref(true);
      await renderNotifSetting();
      await ZakiNotify.show(T("notif.messageTitle"), T("announce.testBody"), "zaki-announce-test");
      hideAnnouncement(true);
      toast(T(saved ? "announce.testSent" : "notif.phoneError"));
    } catch (err) {
      console.warn("[ZAKI] announcement test", err);
      toast(T("notif.phoneError"));
    } finally {
      if (button) button.disabled = false;
    }
  }

  function dockButtons() {
    return Array.prototype.slice.call(document.querySelectorAll(".zma-dock-btn"));
  }

  /* يضع الانحناء فوق مركز الأيقونة النشطة */
  function updateDockNotch() {
    var dock = $("zmaDock");
    if (!dock || !dock.offsetWidth) return;
    var active = dock.querySelector(".zma-dock-btn.is-active");
    if (!active) return;
    var x = active.offsetLeft + active.offsetWidth / 2;
    dock.style.setProperty("--zma-notch-x", x + "px");
  }

  function scheduleDockNotch() {
    requestAnimationFrame(updateDockNotch);
  }

  /* نبضة مطاطية (جيلي) للشريط والأيقونة عند الضغط */
  function pulseDock(btn) {
    var dock = $("zmaDock");
    if (!dock) return;
    dock.classList.remove("is-jelly");
    if (btn) btn.classList.remove("is-jelly");
    void dock.offsetWidth;
    dock.classList.add("is-jelly");
    if (btn) btn.classList.add("is-jelly");
    clearTimeout(pulseDock._timer);
    pulseDock._timer = setTimeout(function () {
      dock.classList.remove("is-jelly");
      if (btn) btn.classList.remove("is-jelly");
    }, 660);
  }

  function renderHeader() {
    var dev = isDeveloperSession();
    el.avatar.textContent = initials();
    el.avatar.classList.toggle("is-developer", dev);
    el.avatar.setAttribute("aria-label", dev ? T("dev.badge") : displayName());
    dockButtons().forEach(function (btn) {
      btn.classList.toggle("is-active", btn.dataset.tab === state.tab);
    });
    document.documentElement.dir = I.getLang() === "ar" ? "rtl" : "ltr";
    scheduleDockNotch();
  }

  function leaveRoom() {
    if (el.appShell) el.appShell.classList.remove("is-chat-room");
    if (state.channel) {
      try { DB.client.removeChannel(state.channel); } catch (err) {}
      state.channel = null;
    }
    state.room = null;
    state.roomFriend = null;
    state.messages = [];
    state.reactions = {};
    state.replyTo = null;
    state.editing = null;
    clearTimeout(state.typingHideTimer);
    state.typingHideTimer = null;
    clearInterval(state.seenTimer);
    state.seenTimer = null;
    state.partnerTyping = false;
    closeMessageMenu();
  }

  function renderTab() {
    dockButtons().forEach(function (btn) {
      btn.classList.toggle("is-active", btn.dataset.tab === state.tab);
    });
    leaveRoom();
    scheduleDockNotch();

    if (state.tab === "chat") return renderChatList();
    if (state.tab === "people") return renderPeople();
    if (state.tab === "play") return renderPlay();
    return renderHome();
  }

  function loadingInline() {
    var inner = (window.RenzerLoad && window.RenzerLoad.html("is-sm")) || "";
    return '<div class="zma-loading">' + inner + '</div>';
  }

  function loadingHtml() {
    return '<div class="zma-view">' + loadingInline() + '</div>';
  }

  /* ---------- الرئيسية ---------- */

  function renderHome() {
    var dev = isDeveloperSession();
    el.body.innerHTML = '<div class="zma-view zma-home-only">' +
      '<h2 class="zma-home-welcome">' + esc(T("home.welcome", { name: displayName() })) + (dev ? devBadgeHtml() : "") + '</h2>' +
      '<div class="zma-home-broadcasts" id="zmaHomeBroadcasts"></div>' +
      '</div>';
    loadHomeBroadcasts();
  }

  /* ---------- الإعلانات العامة (المطور فقط) ---------- */

  function broadcastDate(value) {
    try {
      return new Date(value).toLocaleString(I.getLang() === "ar" ? "ar" : "en", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit"
      });
    } catch (err) {
      return "";
    }
  }

  function broadcastCardHtml(row, dev) {
    var edited = false;
    try {
      edited = !!(row.updated_at && row.created_at &&
        new Date(row.updated_at).getTime() - new Date(row.created_at).getTime() > 2000);
    } catch (err) {}

    var actions = dev
      ? '<div class="zma-broadcast-actions">' +
          '<button type="button" class="zma-broadcast-icon" data-broadcast-edit="' + esc(row.id) + '" aria-label="' + esc(T("broadcast.edit")) + '">' + ICON_EDIT + '</button>' +
          '<button type="button" class="zma-broadcast-icon is-danger" data-broadcast-delete="' + esc(row.id) + '" aria-label="' + esc(T("broadcast.delete")) + '">' + ICON_TRASH + '</button>' +
        '</div>'
      : '';

    return '<article class="zma-broadcast-card" data-broadcast-card="' + esc(row.id) + '">' +
      '<div class="zma-broadcast-top">' +
        '<span class="zma-broadcast-author">' + esc(T("broadcast.by")) + '</span>' +
        '<time class="zma-broadcast-time">' + esc(broadcastDate(row.created_at)) + '</time>' +
        actions +
      '</div>' +
      '<div class="zma-broadcast-text">' + esc(row.body) + '</div>' +
      (edited ? '<div class="zma-broadcast-edited">' + esc(T("broadcast.edited")) + '</div>' : '') +
      '</article>';
  }

  function renderBroadcasts(rows) {
    var box = $("zmaHomeBroadcasts");
    if (!box) return;
    var dev = isDeveloperSession();
    var list = Array.isArray(rows) ? rows : [];

    if (!list.length && !dev) {
      box.innerHTML = "";
      return;
    }

    var html = '<div class="zma-broadcast-head">' +
      '<div class="zma-broadcast-head-title">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10v4"/><path d="M8 8v8"/><path d="M12 5v14"/><path d="M16 8v8"/><path d="M20 10v4"/></svg>' +
        '<span>' + esc(T("broadcast.title")) + '</span>' +
      '</div>' +
      (dev ? '<button type="button" class="zma-broadcast-new" data-broadcast-new>' + ICON_PLUS + '<span>' + esc(T("broadcast.new")) + '</span></button>' : '') +
      '</div>';

    if (!list.length) {
      html += '<div class="zma-broadcast-empty">' + esc(T("broadcast.empty")) + '</div>';
    } else {
      html += '<div class="zma-broadcast-list">' + list.map(function (row) {
        return broadcastCardHtml(row, dev);
      }).join("") + '</div>';
    }

    box.innerHTML = html;
  }

  async function loadHomeBroadcasts() {
    var box = $("zmaHomeBroadcasts");
    if (!box) return;
    if (!DB || typeof DB.listAnnouncements !== "function") {
      state.broadcasts = [];
      renderBroadcasts([]);
      return;
    }
    try {
      var rows = await DB.listAnnouncements(3);
      if (!$("zmaHomeBroadcasts")) return;
      state.broadcasts = rows || [];
      renderBroadcasts(state.broadcasts);
    } catch (err) {
      console.warn("[ZAKI] announcements", err);
      state.broadcasts = [];
      renderBroadcasts([]);
    }
  }

  function updateBroadcastCount() {
    var input = $("zmaBroadcastInput");
    var counter = $("zmaBroadcastCount");
    if (input && counter) counter.textContent = String(input.value.length) + "/1000";
  }

  function openBroadcastComposer(id) {
    if (!isDeveloperSession()) return;
    var modal = $("zmaBroadcastModal");
    var input = $("zmaBroadcastInput");
    if (!modal || !input) return;

    var editId = id ? String(id) : "";
    var row = null;
    (state.broadcasts || []).forEach(function (item) {
      if (String(item.id) === editId) row = item;
    });

    state.broadcastEditId = editId || null;
    $("zmaBroadcastTitleEl").textContent = editId ? T("broadcast.editTitle") : T("broadcast.newTitle");
    $("zmaBroadcastSave").textContent = editId ? T("broadcast.save") : T("broadcast.publish");
    $("zmaBroadcastSave").disabled = false;
    input.value = row ? row.body : "";
    input.setAttribute("placeholder", T("broadcast.placeholder"));
    updateBroadcastCount();

    modal.classList.add("is-open");
    modal.setAttribute("aria-hidden", "false");
    setTimeout(function () { input.focus(); }, 160);
  }

  function closeBroadcastComposer() {
    var modal = $("zmaBroadcastModal");
    if (!modal) return;
    modal.classList.remove("is-open");
    modal.setAttribute("aria-hidden", "true");
    state.broadcastEditId = null;
  }

  async function saveBroadcast() {
    if (!isDeveloperSession()) return;
    var input = $("zmaBroadcastInput");
    var button = $("zmaBroadcastSave");
    if (!input || !button) return;

    var body = String(input.value || "").trim();
    if (!body) {
      input.focus();
      return;
    }

    var editId = state.broadcastEditId;
    button.disabled = true;
    try {
      if (editId) await DB.updateAnnouncement(editId, body);
      else await DB.createAnnouncement(body);
      closeBroadcastComposer();
      toast(T(editId ? "broadcast.updated" : "broadcast.published"));
      if (state.tab === "home") loadHomeBroadcasts();
    } catch (err) {
      console.error("[ZAKI] broadcast save", err);
      button.disabled = false;
      toast(T("broadcast.error"));
    }
  }

  function confirmDeleteBroadcast(id) {
    if (!isDeveloperSession()) return;
    openConfirm(T("broadcast.deleteConfirm"), T("common.delete"), function () {
      deleteBroadcastNow(id);
    });
  }

  async function deleteBroadcastNow(id) {
    try {
      await DB.deleteAnnouncement(id);
      toast(T("broadcast.deleted"));
      if (state.tab === "home") loadHomeBroadcasts();
    } catch (err) {
      console.error("[ZAKI] broadcast delete", err);
      toast(T("broadcast.deleteError"));
    }
  }

  function copyCode(code, btn) {
    if (!code || !btn) return;
    var isIcon = btn.hasAttribute("data-copy-icon");
    var original = null;

    if (!isIcon) {
      original = btn.dataset.label || btn.textContent;
      btn.dataset.label = original;
    }

    var done = function () {
      if (isIcon) {
        btn.innerHTML = ICON_CHECK;
        btn.classList.add("is-done");
        btn.setAttribute("aria-label", T("common.copied"));
        setTimeout(function () {
          btn.innerHTML = ICON_COPY;
          btn.classList.remove("is-done");
          btn.setAttribute("aria-label", T("common.copy"));
        }, 1300);
      } else {
        btn.textContent = T("common.copied");
        setTimeout(function () { btn.textContent = original; }, 1300);
      }
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).then(done).catch(done);
    } else {
      done();
    }
  }

  /* ---------- الشات ---------- */

  var FIVE_MINUTES = 5 * 60 * 1000;
  var REACTION_EMOJIS = ["❤️", "😂", "👍", "😮", "😢", "🔥"];

  function formatClock(value) {
    try {
      return new Date(value).toLocaleTimeString(I.getLang() === "ar" ? "ar" : "en", { hour: "2-digit", minute: "2-digit" });
    } catch (err) {
      return "";
    }
  }

  function separatorLabel(value) {
    var date = new Date(value);
    var now = new Date();
    var time = formatClock(value);
    if (date.toDateString() === now.toDateString()) return time;
    var day = "";
    try {
      day = date.toLocaleDateString(I.getLang() === "ar" ? "ar" : "en", { day: "2-digit", month: "short" });
    } catch (err) {}
    return day ? day + " · " + time : time;
  }

  function findMessage(id) {
    var key = String(id);
    for (var i = 0; i < state.messages.length; i += 1) {
      if (String(state.messages[i].id) === key) return state.messages[i];
    }
    return null;
  }

  function messageName(message) {
    if (!message) return "";
    if (state.session && message.sender_id === state.session.user.id) return displayName();
    var profile = message.profiles;
    if (Array.isArray(profile)) profile = profile[0];
    if (profile) return profile.display_name || profile.username || "";
    return (state.roomFriend && state.roomFriend.display_name) || "";
  }

  function reactionSummary(id) {
    var map = {};
    var myId = state.session ? state.session.user.id : null;
    var rows = state.reactions[String(id)] || [];
    rows.forEach(function (row) {
      if (!map[row.emoji]) map[row.emoji] = { emoji: row.emoji, count: 0, mine: false };
      map[row.emoji].count += 1;
      if (myId && row.user_id === myId) map[row.emoji].mine = true;
    });
    return Object.keys(map).map(function (key) { return map[key]; });
  }

  async function loadReactionsFor(messages) {
    var list = messages || [];
    if (!list.length) {
      state.reactions = {};
      return;
    }
    try {
      var rows = await DB.messageReactions(list.map(function (message) { return message.id; }));
      var next = {};
      rows.forEach(function (row) {
        var key = String(row.message_id);
        if (!next[key]) next[key] = [];
        next[key].push({ emoji: row.emoji, user_id: row.user_id });
      });
      state.reactions = next;
    } catch (err) {
      console.warn("[ZAKI] reactions", err);
    }
  }

  async function refreshReactions() {
    await loadReactionsFor(state.messages);
    renderMessages(true);
  }

  var reactionRefreshTimer = null;
  function scheduleReactionsRefresh() {
    clearTimeout(reactionRefreshTimer);
    reactionRefreshTimer = setTimeout(function () {
      reactionRefreshTimer = null;
      refreshReactions();
    }, 120);
  }

  function messageHtml(message) {
    var mine = !!(state.session && message.sender_id === state.session.user.id);
    var reply = message.reply_to ? findMessage(message.reply_to) : null;
    var replyHtml = "";

    if (message.reply_to) {
      var replyName = reply ? messageName(reply) : "";
      var replyText = reply ? String(reply.body || "") : T("chat.replyGone");
      replyHtml = '<button type="button" class="zma-bubble-reply" data-jump-msg="' + esc(message.reply_to) + '">' +
        (replyName ? '<span class="zma-reply-name">' + esc(replyName) + '</span>' : "") +
        '<span class="zma-reply-text">' + esc(replyText.length > 90 ? replyText.slice(0, 90) + "…" : replyText) + '</span>' +
        '</button>';
    }

    return '<div class="zma-bubble ' + (mine ? "is-mine" : "") + '" data-message-id="' + esc(message.id) + '" data-bubble-id="' + esc(message.id) + '">' +
      replyHtml +
      '<div class="zma-bubble-text">' + esc(message.body) + '</div>' +
      seenHtml(message, mine) +
      reactionOrbHtml(message) +
      '</div>';
  }

  function seenHtml(message, mine) {
    if (!mine || !message.seen_at) return "";
    var stamp = esc(message.seen_at);
    var label = T("chat.seen") + " " + timeAgo(message.seen_at);
    return '<div class="zma-bubble-seen" aria-label="' + esc(label) + '">' +
      ICON_SEEN +
      '<span>' + esc(T("chat.seen")) + '</span>' +
      '<span class="zma-seen-dot" aria-hidden="true">·</span>' +
      '<span class="zma-seen-age" data-seen-age="1" data-seen-at="' + stamp + '">' + esc(timeAgo(message.seen_at)) + '</span>' +
      '</div>';
  }

  function refreshSeenTimes() {
    var nodes = document.querySelectorAll("[data-seen-age]");
    for (var i = 0; i < nodes.length; i += 1) {
      var node = nodes[i];
      var stamp = node.getAttribute("data-seen-at");
      if (stamp) node.textContent = timeAgo(stamp);
    }
  }

  var seenMarkBusy = false;

  async function markRoomSeen() {
    if (seenMarkBusy) return;
    if (!state.room || !state.session || !state.session.user) return;
    if (!document.getElementById("zmaMessages")) return;
    if (document.visibilityState === "hidden") return;

    var uid = state.session.user.id;
    var pending = [];
    (state.messages || []).forEach(function (message) {
      if (message && message.sender_id !== uid && !message.seen_at) pending.push(String(message.id));
    });
    if (!pending.length) return;

    var roomId = state.room.id;
    seenMarkBusy = true;
    var ok = false;
    try {
      var stamp = await DB.markMessagesSeen(roomId);
      ok = true;
      if (!state.room || state.room.id !== roomId) return;
      stamp = stamp || new Date().toISOString();
      (state.messages || []).forEach(function (message) {
        if (!message || message.sender_id === uid || message.seen_at) return;
        if (pending.indexOf(String(message.id)) !== -1) message.seen_at = stamp;
      });
    } catch (err) {
      console.warn("[ZAKI] mark messages seen", err);
    } finally {
      seenMarkBusy = false;
    }

    // قد تصل رسالة جديدة أثناء انتظار الطلب؛ نعيد المحاولة لها.
    if (ok && state.room && state.room.id === roomId) markRoomSeen();
  }

  function reactionOrbHtml(message) {
    var myId = state.session ? state.session.user.id : null;
    var rows = state.reactions[String(message.id)] || [];
    var mineRow = null;
    var otherRow = null;

    rows.forEach(function (row) {
      if (myId && row.user_id === myId) mineRow = row;
      else otherRow = row;
    });

    var shown = mineRow || otherRow;
    if (!shown) return "";

    var key = String(message.id);
    var pulse = state.reactPulse === key ? " is-swapping" : "";
    var label = T("chat.reaction") + " " + shown.emoji;

    return '<button type="button" class="zma-react-orb' + pulse + '" data-react-msg="' + esc(message.id) + '" data-react-emoji="' + esc(shown.emoji) + '" aria-label="' + esc(label) + '" title="' + esc(label) + '">' +
      '<span class="zma-react-orb-emoji">' + esc(shown.emoji) + '</span>' +
      '</button>';
  }

  function typingHtml() {
    return '<div class="zma-typing-bubble" aria-label="' + esc(T("chat.typing")) + '">' +
      '<span class="zma-typing-dot"></span><span class="zma-typing-dot"></span><span class="zma-typing-dot"></span>' +
      '</div>';
  }

  function messagesHtml() {
    var html = "";
    var previous = null;

    state.messages.forEach(function (message) {
      var stamp = new Date(message.created_at).getTime();
      var previousStamp = previous ? new Date(previous.created_at).getTime() : 0;
      if (!previous || !stamp || !previousStamp || stamp - previousStamp > FIVE_MINUTES) {
        html += '<div class="zma-time-sep"><span>' + esc(separatorLabel(message.created_at)) + '</span></div>';
      }
      html += messageHtml(message);
      previous = message;
    });

    if (state.partnerTyping) html += typingHtml();
    return html;
  }

  function renderMessages(keepScroll) {
    var box = $("zmaMessages");
    if (!box) return;

    if (!state.messages.length && !state.partnerTyping) {
      box.innerHTML = '<div class="zma-empty">' + esc(T("chat.noMessages")) + '</div>';
      return;
    }

    var atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 90;
    var oldTop = box.scrollTop;

    box.innerHTML = messagesHtml();

    if (!keepScroll || atBottom) box.scrollTop = box.scrollHeight;
    else box.scrollTop = oldTop;
  }

  function appendMessage(message) {
    if (!message || message.id == null) return;
    if (findMessage(message.id)) return;
    state.messages.push(message);
    renderMessages(true);
  }

  function updateMessage(message) {
    if (!message || message.id == null) return;
    var index = -1;
    for (var i = 0; i < state.messages.length; i += 1) {
      if (String(state.messages[i].id) === String(message.id)) { index = i; break; }
    }
    if (index < 0) {
      appendMessage(message);
      return;
    }
    var merged = {};
    Object.keys(state.messages[index]).forEach(function (key) { merged[key] = state.messages[index][key]; });
    Object.keys(message).forEach(function (key) { merged[key] = message[key]; });
    state.messages[index] = merged;
    renderMessages(true);
  }

  function removeMessage(id) {
    var key = String(id);
    state.messages = state.messages.filter(function (message) { return String(message.id) !== key; });
    delete state.reactions[key];
    if (state.editing && String(state.editing.id) === key) {
      state.editing = null;
      updateComposerContext();
    }
    renderMessages(true);
  }

  function stopTypingIndicator() {
    clearTimeout(state.typingHideTimer);
    state.typingHideTimer = null;
    state.partnerTyping = false;
  }

  function showTypingIndicator() {
    state.partnerTyping = true;
    clearTimeout(state.typingHideTimer);
    state.typingHideTimer = setTimeout(function () {
      state.partnerTyping = false;
      state.typingHideTimer = null;
      renderMessages(true);
    }, 3200);
    renderMessages(true);
  }

  /* ---------- صوت الإشعار ---------- */

  var audioCtx = null;

  function unlockAudio() {
    try {
      if (!audioCtx) {
        var Ctx = window.AudioContext || window.webkitAudioContext;
        if (Ctx) audioCtx = new Ctx();
      }
      if (audioCtx && audioCtx.state === "suspended") audioCtx.resume().catch(function () {});
    } catch (err) {}
  }

  function playPing() {
    if (!audioCtx) return;
    try {
      if (audioCtx.state === "suspended") audioCtx.resume().catch(function () {});
      var now = audioCtx.currentTime;
      var osc = audioCtx.createOscillator();
      var gain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(900, now);
      osc.frequency.exponentialRampToValueAtTime(650, now + 0.16);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.055, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.36);
    } catch (err) {}
  }

  /* ---------- قائمة الرسالة (نقر مطوّل) ---------- */

  function closeMessageMenu() {
    var menu = $("zmaMsgMenu");
    if (menu) menu.remove();
  }

  function openMessageMenu(message) {
    if (!message) return;
    closeMessageMenu();

    var mine = !!(state.session && message.sender_id === state.session.user.id);
    var overlay = document.createElement("div");
    overlay.id = "zmaMsgMenu";
    overlay.className = "zma-msg-menu-backdrop";

    var emojis = mine ? "" : '<div class="zma-msg-menu-emojis">' +
      REACTION_EMOJIS.map(function (emoji) {
        var active = reactionSummary(message.id).some(function (item) { return item.emoji === emoji && item.mine; });
        return '<button type="button" class="zma-msg-emoji-btn ' + (active ? "is-mine" : "") + '" data-menu-emoji="' + esc(emoji) + '" aria-label="' + esc(emoji) + '">' + esc(emoji) + '</button>';
      }).join("") +
      '</div>';

    var copyAction = '<button type="button" class="zma-msg-action" data-menu-action="copy">' + ICON_COPY + '<span>' + esc(T("common.copy")) + '</span></button>';

    var actions = copyAction + (mine
      ? '<button type="button" class="zma-msg-action" data-menu-action="edit">' + ICON_EDIT + '<span>' + esc(T("chat.edit")) + '</span></button>' +
        '<button type="button" class="zma-msg-action is-danger" data-menu-action="delete">' + ICON_TRASH + '<span>' + esc(T("chat.delete")) + '</span></button>'
      : '<button type="button" class="zma-msg-action" data-menu-action="reply">' + ICON_REPLY + '<span>' + esc(T("chat.reply")) + '</span></button>');

    overlay.innerHTML = '<div class="zma-msg-menu" role="dialog" aria-modal="true">' +
      emojis +
      '<div class="zma-msg-menu-actions">' + actions + '</div>' +
      '<button type="button" class="zma-msg-menu-cancel" data-menu-cancel="1">' + esc(T("chat.cancel")) + '</button>' +
      '</div>';

    document.body.appendChild(overlay);
    unlockAudio();

    overlay.addEventListener("click", async function (event) {
      if (event.target === overlay || event.target.closest("[data-menu-cancel]")) {
        closeMessageMenu();
        return;
      }

      var emojiBtn = event.target.closest("[data-menu-emoji]");
      if (emojiBtn) {
        closeMessageMenu();
        await toggleReaction(message, emojiBtn.getAttribute("data-menu-emoji"));
        return;
      }

      var action = event.target.closest("[data-menu-action]");
      if (!action) return;
      var kind = action.getAttribute("data-menu-action");
      closeMessageMenu();

      if (kind === "copy") {
        var copied = await copyText(message.body);
        toast(T(copied ? "common.copied" : "common.copyError"));
      } else if (kind === "edit") {
        state.replyTo = null;
        state.editing = message;
        updateComposerContext();
      } else if (kind === "delete") {
        await deleteMessage(message);
      } else if (kind === "reply") {
        state.editing = null;
        state.replyTo = message;
        updateComposerContext();
      }
    });
  }

  async function toggleReaction(message, emoji) {
    if (!message || !emoji) return;
    try {
      await DB.toggleMessageReaction(message.id, emoji);
      var pulseKey = String(message.id);
      state.reactPulse = pulseKey;
      await refreshReactions();
      setTimeout(function () {
        if (state.reactPulse === pulseKey) state.reactPulse = "";
      }, 560);
      if (state.channel && state.channel.send) {
        state.channel.send({ type: "broadcast", event: "reaction", payload: { message_id: message.id } }).catch(function () {});
      }
    } catch (err) {
      console.warn("[ZAKI] reaction", err);
      toast(T("chat.reactionError"));
    }
  }

  async function deleteMessage(message) {
    if (!message) return;
    try {
      await DB.deleteMessage(message.id);
      removeMessage(message.id);
      if (state.channel && state.channel.send) {
        state.channel.send({ type: "broadcast", event: "reaction", payload: { message_id: message.id } }).catch(function () {});
      }
    } catch (err) {
      console.warn("[ZAKI] delete message", err);
      toast(T("chat.deleteError"));
    }
  }

  function updateComposerContext() {
    var bar = $("zmaComposerContext");
    var input = $("zmaMessageInput");
    var send = $("zmaSendBtn");
    if (!bar || !input || !send) return;

    if (state.editing) {
      bar.hidden = false;
      bar.innerHTML = '<span class="zma-ctx-info">' +
          '<span class="zma-ctx-label">' + esc(T("chat.editTitle")) + '</span>' +
          '<span class="zma-ctx-text">' + esc(String(state.editing.body || "")) + '</span>' +
        '</span>' +
        '<button type="button" class="zma-ctx-close" data-ctx-cancel="1" aria-label="' + esc(T("chat.cancel")) + '">×</button>';
      input.value = state.editing.body || "";
      send.textContent = T("chat.save");
      input.focus();
      return;
    }

    if (state.replyTo) {
      bar.hidden = false;
      bar.innerHTML = '<span class="zma-ctx-info">' +
          '<span class="zma-ctx-label">' + esc(T("chat.replyingTo")) + " " + esc(messageName(state.replyTo)) + '</span>' +
          '<span class="zma-ctx-text">' + esc(String(state.replyTo.body || "")) + '</span>' +
        '</span>' +
        '<button type="button" class="zma-ctx-close" data-ctx-cancel="1" aria-label="' + esc(T("chat.cancel")) + '">×</button>';
      send.textContent = T("chat.send");
      return;
    }

    bar.hidden = true;
    bar.innerHTML = "";
    send.textContent = T("chat.send");
  }

  function clearComposerContext(clearText) {
    state.editing = null;
    state.replyTo = null;
    if (clearText && $("zmaMessageInput")) $("zmaMessageInput").value = "";
    updateComposerContext();
  }

  function scrollToMessage(id) {
    var box = $("zmaMessages");
    if (!box) return;
    var target = box.querySelector('[data-message-id="' + String(id) + '"]');
    if (!target) return;
    target.scrollIntoView({ block: "center", behavior: "smooth" });
    target.classList.remove("is-flash");
    void target.offsetWidth;
    target.classList.add("is-flash");
    setTimeout(function () { target.classList.remove("is-flash"); }, 1200);
  }

  /* ---------- فتح غرفة الشات ---------- */

  async function renderChatList() {
    if (el.appShell) el.appShell.classList.remove("is-chat-room");
    el.body.innerHTML = loadingHtml();

    var friends;
    try {
      friends = await DB.myFriends();
      state.friends = friends;
    } catch (err) {
      console.error("[ZAKI] friends", err);
      el.body.innerHTML = '<div class="zma-view"><div class="zma-empty">' + esc(T("error.generic")) + '</div></div>';
      return;
    }

    if (!friends.length) {
      // يبقى تبويب الشات فارغًا تمامًا حتى يوجد صديق
      el.body.innerHTML = '<div class="zma-view"></div>';
      return;
    }

    el.body.innerHTML = '<div class="zma-view">' +
      '<div class="zma-list" id="zmaChatList">' +
        friends.map(function (friend) {
          var friendDev = isDeveloperProfile(friend);
          return '<button type="button" class="zma-row" data-friend-code="' + esc(friend.user_code) + '">' +
            '<span class="zma-row-av' + (friendDev ? " is-developer" : "") + '" data-user-avatar="' + esc(friend.user_code) + '" title="' + esc(T("user.title")) + '">' + esc(initialOf(friend.display_name || friend.username)) + '</span>' +
            '<span class="zma-row-info">' +
              '<span class="zma-row-name">' + nameWithBadge(friend.display_name, friendDev) + '</span>' +
              '<span class="zma-row-sub">@' + esc(friend.username) + ' · ' + esc(friend.user_code) + '</span>' +
            '</span>' +
            '<span class="zma-row-action">' + esc(T("chat.start")) + '</span>' +
          '</button>';
        }).join("") +
      '</div>' +
      '</div>';

    $("zmaChatList").addEventListener("click", function (event) {
      var avatar = event.target.closest("[data-user-avatar]");
      if (avatar) {
        event.preventDefault();
        event.stopPropagation();
        openUserProfile(avatar.getAttribute("data-user-avatar"));
        return;
      }
      var row = event.target.closest("[data-friend-code]");
      if (!row) return;
      openChat(row.getAttribute("data-friend-code"));
    });
  }

  async function openChat(friendCode) {
    var friend = (state.friends || []).filter(function (f) { return f.user_code === friendCode; })[0] || null;
    state.roomFriend = friend || { user_code: friendCode, display_name: friendCode, username: "" };

    el.body.innerHTML = loadingHtml();
    unlockAudio();

    if (state.channel) {
      try { DB.client.removeChannel(state.channel); } catch (err) {}
      state.channel = null;
    }

    state.messages = [];
    state.reactions = {};
    state.replyTo = null;
    state.editing = null;
    stopTypingIndicator();

    try {
      state.room = await DB.openDirectRoom(friendCode);
    } catch (err) {
      console.error("[ZAKI] open room", err);
      el.body.innerHTML = '<div class="zma-view"><div class="zma-empty">' + esc(T("error.generic")) +
        '</div><button type="button" class="zma-btn-ghost" id="zmaChatBack">' + esc(T("common.back")) + '</button></div>';
      $("zmaChatBack").addEventListener("click", function () { renderChatList(); });
      return;
    }

    renderChatRoom();
    refreshIncomingWatch(false);
  }

  async function renderChatRoom() {
    var friend = state.roomFriend;

    if (el.appShell) el.appShell.classList.add("is-chat-room");

    el.body.innerHTML = '<div class="zma-view zma-chat-view">' +
      '<div class="zma-chat-top">' +
        '<button type="button" class="zma-icon-btn" id="zmaChatBack" aria-label="' + esc(T("common.back")) + '">‹</button>' +
        '<div class="zma-chat-who">' +
          '<span class="zma-row-av" data-user-avatar="' + esc(friend.user_code || "") + '" title="' + esc(T("user.title")) + '">' + esc(initialOf(friend.display_name)) + '</span>' +
          '<span class="zma-row-info"><span class="zma-row-name">' + esc(friend.display_name) + '</span>' +
          '<span class="zma-row-sub">@' + esc(friend.username) + '</span></span>' +
        '</div>' +
        '<div class="zma-chat-actions">' +
          '<button type="button" class="zma-chat-call" id="zmaCallVoiceBtn" aria-label="' + esc(T("call.voice")) + '" title="' + esc(T("call.voice")) + '">' + ICON_PHONE + '</button>' +
          '<button type="button" class="zma-chat-call" id="zmaCallVideoBtn" aria-label="' + esc(T("call.video")) + '" title="' + esc(T("call.video")) + '">' + ICON_VIDEO + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="zma-messages" id="zmaMessages">' + loadingInline() + '</div>' +
      '<form class="zma-composer" id="zmaComposer" novalidate>' +
        '<div class="zma-composer-context" id="zmaComposerContext" hidden></div>' +
        '<div class="zma-composer-row">' +
          '<input type="text" id="zmaMessageInput" class="zma-composer-input" maxlength="2000" autocomplete="off" placeholder="' + esc(T("chat.placeholder")) + '" />' +
          '<button type="submit" class="zma-send-btn" id="zmaSendBtn">' + esc(T("chat.send")) + '</button>' +
        '</div>' +
      '</form>' +
      '</div>';

    $("zmaChatBack").addEventListener("click", function () {
      closeMessageMenu();
      renderChatList();
    });

    var chatWho = el.body.querySelector("[data-user-avatar]");
    if (chatWho) {
      chatWho.addEventListener("click", function () {
        if (friend.user_code) openUserProfile(friend.user_code);
      });
    }

    function startFriendCall(video) {
      if (!window.ZakiCall) {
        toast(T("call.unsupported"));
        return;
      }
      ZakiCall.start(friend, video);
    }

    var callVoiceBtn = $("zmaCallVoiceBtn");
    if (callVoiceBtn) callVoiceBtn.addEventListener("click", function () { startFriendCall(false); });

    var callVideoBtn = $("zmaCallVideoBtn");
    if (callVideoBtn) callVideoBtn.addEventListener("click", function () { startFriendCall(true); });

    var box = $("zmaMessages");
    var pressTimer = null;
    var pressStart = null;
    var pressedMessage = null;
    var suppressClick = false;

    if (state.seenTimer) clearInterval(state.seenTimer);
    state.seenTimer = setInterval(refreshSeenTimes, 30000);

    function cancelPress() {
      clearTimeout(pressTimer);
      pressTimer = null;
      pressStart = null;
      pressedMessage = null;
    }

    box.addEventListener("pointerdown", function (event) {
      if (event.button != null && event.button !== 0) return;
      var bubble = event.target.closest("[data-bubble-id]");
      if (!bubble) return;
      var message = findMessage(bubble.getAttribute("data-bubble-id"));
      if (!message) return;

      pressedMessage = message;
      pressStart = { x: event.clientX, y: event.clientY };
      clearTimeout(pressTimer);
      pressTimer = setTimeout(function () {
        pressTimer = null;
        pressStart = null;
        suppressClick = true;
        setTimeout(function () { suppressClick = false; }, 1000);
        if (navigator.vibrate) {
          try { navigator.vibrate(12); } catch (err) {}
        }
        openMessageMenu(pressedMessage);
      }, 430);
    });

    box.addEventListener("pointermove", function (event) {
      if (!pressTimer || !pressStart) return;
      if (Math.abs(event.clientX - pressStart.x) > 10 || Math.abs(event.clientY - pressStart.y) > 10) {
        cancelPress();
      }
    });

    ["pointerup", "pointercancel", "pointerleave"].forEach(function (name) {
      box.addEventListener(name, cancelPress);
    });

    box.addEventListener("contextmenu", function (event) {
      var bubble = event.target.closest("[data-bubble-id]");
      if (!bubble) return;
      event.preventDefault();
      cancelPress();
      openMessageMenu(findMessage(bubble.getAttribute("data-bubble-id")));
    });

    box.addEventListener("click", async function (event) {
      if (suppressClick) {
        suppressClick = false;
        event.preventDefault();
        event.stopPropagation();
        return;
      }

      var jump = event.target.closest("[data-jump-msg]");
      if (jump) {
        event.preventDefault();
        scrollToMessage(jump.getAttribute("data-jump-msg"));
        return;
      }

      var chip = event.target.closest("[data-react-msg]");
      if (chip) {
        event.preventDefault();
        var message = findMessage(chip.getAttribute("data-react-msg"));
        await toggleReaction(message, chip.getAttribute("data-react-emoji"));
      }
    });

    box.addEventListener("scroll", cancelPress);

    $("zmaComposer").addEventListener("click", function (event) {
      if (event.target.closest("[data-ctx-cancel]")) {
        event.preventDefault();
        clearComposerContext(true);
        var input = $("zmaMessageInput");
        if (input) input.focus();
      }
    });

    $("zmaMessageInput").addEventListener("input", function () {
      if (state.editing || !state.channel || !state.channel.send || !state.session) return;
      var now = Date.now();
      if (now - state.typingSentAt < 1500) return;
      state.typingSentAt = now;
      try {
        state.channel.send({
          type: "broadcast",
          event: "typing",
          payload: { user_id: state.session.user.id }
        }).catch(function () {});
      } catch (err) {}
    });

    try {
      var messages = await DB.roomMessages(state.room.id, 80);
      state.messages = messages || [];
      await loadReactionsFor(state.messages);
      renderMessages(false);
      markRoomSeen();
    } catch (err) {
      console.error("[ZAKI] messages", err);
      if (box) box.innerHTML = '<div class="zma-empty">' + esc(T("chat.loadError")) + '</div>';
    }

    $("zmaComposer").addEventListener("submit", async function (event) {
      event.preventDefault();
      unlockAudio();
      var input = $("zmaMessageInput");
      var text = input.value.trim();
      if (!text) return;

      var editing = state.editing;
      var replyTo = state.replyTo;

      if (editing) {
        state.editing = null;
        state.replyTo = null;
        input.value = "";
        updateComposerContext();
        try {
          var updated = await DB.editMessage(editing.id, text);
          updateMessage(updated);
        } catch (err) {
          console.error("[ZAKI] edit", err);
          state.editing = editing;
          updateComposerContext();
          input.value = text;
          toast(T("chat.editError"));
        }
        return;
      }

      state.replyTo = null;
      input.value = "";
      updateComposerContext();

      try {
        var sent = await DB.sendMessage(state.room.id, text, replyTo ? replyTo.id : null);
        appendMessage(sent);
        playPing();
      } catch (err) {
        console.error("[ZAKI] send", err);
        input.value = text;
        state.replyTo = replyTo;
        updateComposerContext();
      }
    });

    if (state.channel) {
      try { DB.client.removeChannel(state.channel); } catch (err) {}
      state.channel = null;
    }

    state.channel = DB.subscribeToRoom(state.room.id, {
      onMessage: function (message) {
        if (!message) return;
        stopTypingIndicator();
        appendMessage(message);
        var mine = !!(state.session && message.sender_id === state.session.user.id);
        if (!mine) {
          playPing();
          if (document.visibilityState === "hidden") notifySystem(message);
          else markRoomSeen();
        }
      },
      onUpdate: function (message) {
        updateMessage(message);
      },
      onDelete: function (old) {
        if (old && old.id != null) removeMessage(old.id);
      },
      onTyping: function (payload) {
        if (!payload || !payload.user_id) return;
        if (state.session && payload.user_id === state.session.user.id) return;
        showTypingIndicator();
      },
      onReaction: function () {
        scheduleReactionsRefresh();
      }
    });
  }
  /* ---------- الأصدقاء ---------- */

  function renderPeople() {
    el.body.innerHTML = '<div class="zma-view zma-friends-page">' +
      '<h2 class="zma-view-title">' + esc(T("people.title")) + '</h2>' +
      '<form class="zma-search-card" id="zmaSearchForm" novalidate>' +
        '<div class="zma-search-bar">' +
          '<input type="text" id="zmaUserSearch" class="zma-search-input" maxlength="24" autocomplete="off" placeholder="' + esc(T("people.searchPh")) + '" />' +
          '<button type="submit" class="zma-search-btn" id="zmaSearchBtn" aria-label="' + esc(T("people.search")) + '">' + ICON_SEARCH + '</button>' +
        '</div>' +
        '<p class="zma-search-hint">' + esc(T("people.note")) + '</p>' +
      '</form>' +
      '<div class="zma-search-status" id="zmaSearchStatus"></div>' +
      '<div class="zma-search-results" id="zmaSearchResults"></div>' +
      '<h3 class="zma-list-title zma-friends-list-title">' + esc(T("people.listTitle")) + '</h3>' +
      '<div class="zma-list" id="zmaFriendsList">' + loadingInline() + '</div>' +
      '</div>';

    $("zmaSearchForm").addEventListener("submit", function (event) {
      event.preventDefault();
      var input = $("zmaUserSearch");
      var query = input.value.trim();
      if (!query) {
        $("zmaSearchResults").innerHTML = "";
        $("zmaSearchStatus").textContent = "";
        input.focus();
        return;
      }
      runSearch(query);
    });

    var searchInput = $("zmaUserSearch");
    searchInput.addEventListener("input", function () {
      searchInput.classList.toggle("is-typing", searchInput.value.trim().length > 0);
    });

    loadFriendsInto("zmaFriendsList");
  }

  function friendRowHtml(friend) {
    var friendDev = isDeveloperProfile(friend);
    return '<button type="button" class="zma-row" data-open-friend="' + esc(friend.user_code) + '">' +
      '<span class="zma-row-av' + (friendDev ? " is-developer" : "") + '" data-user-avatar="' + esc(friend.user_code) + '" title="' + esc(T("user.title")) + '">' + esc(initialOf(friend.display_name || friend.username)) + '</span>' +
      '<span class="zma-row-info"><span class="zma-row-name">' + nameWithBadge(friend.display_name, friendDev) + '</span>' +
      '<span class="zma-row-sub">@' + esc(friend.username) + ' · ' + esc(friend.user_code) + '</span></span>' +
      '</button>';
  }

  async function loadFriendsInto(elementId) {
    var box = $(elementId);
    if (!box) return;
    try {
      var friends = await DB.myFriends();
      state.friends = friends;
      if (!friends.length) {
        box.innerHTML = '<div class="zma-empty">' + esc(T("people.empty")) + '</div>';
        return;
      }
      box.innerHTML = friends.map(friendRowHtml).join("");
      box.onclick = function (event) {
        var avatar = event.target.closest("[data-user-avatar]");
        if (avatar) {
          event.preventDefault();
          event.stopPropagation();
          openUserProfile(avatar.getAttribute("data-user-avatar"));
          return;
        }
        var row = event.target.closest("[data-open-friend]");
        if (!row) return;
        state.tab = "chat";
        renderHeader();
        openChat(row.getAttribute("data-open-friend"));
      };
    } catch (err) {
      console.error("[ZAKI] friends list", err);
      box.innerHTML = '<div class="zma-empty">' + esc(T("error.generic")) + '</div>';
    }
  }

  async function runSearch(query) {
    var resultsBox = $("zmaSearchResults");
    var status = $("zmaSearchStatus");
    if (!resultsBox || !status) return;

    status.innerHTML = (window.RenzerLoad && window.RenzerLoad.html("is-sm")) || "";
    resultsBox.innerHTML = "";

    try {
      var users = await DB.findUser(query);
      var friends = state.friends || (state.friends = await DB.myFriends());
      var friendIds = friends.map(function (f) { return f.user_code; });
      var myCode = state.profile ? state.profile.user_code : "";

      if (!users.length) {
        status.textContent = T("people.noResults");
        return;
      }
      status.textContent = "";

      resultsBox.innerHTML = users.map(function (user, index) {
        var isMe = user.user_code === myCode;
        var isFriend = friendIds.indexOf(user.user_code) !== -1;
        var action = isMe
          ? T("people.self")
          : isFriend
            ? T("people.added")
            : T("people.add");
        var userDev = isDeveloperProfile(user);
        return '<div class="zma-search-row" data-user-code="' + esc(user.user_code) + '">' +
          '<span class="zma-row-av' + (userDev ? " is-developer" : "") + '" data-user-avatar="' + esc(user.user_code) + '" title="' + esc(T("user.title")) + '">' + esc(initialOf(user.display_name || user.username)) + '</span>' +
          '<span class="zma-row-info"><span class="zma-row-name">' + nameWithBadge(user.display_name, userDev) + '</span>' +
          '<span class="zma-row-sub">@' + esc(user.username) + ' · ' + esc(user.user_code) + '</span></span>' +
          (isMe || isFriend
            ? '<span class="zma-chip">' + esc(action) + '</span>'
            : '<button type="button" class="zma-add-btn" data-add-index="' + index + '" aria-label="' + esc(T("people.add")) + '">' + ICON_PLUS + '</button>') +
          '</div>';
      }).join("");

      resultsBox.onclick = async function (event) {
        var avatar = event.target.closest("[data-user-avatar]");
        if (avatar) {
          openUserProfile(avatar.getAttribute("data-user-avatar"));
          return;
        }

        var btn = event.target.closest("[data-add-index]");
        if (!btn) return;
        var user = users[Number(btn.getAttribute("data-add-index"))];
        if (!user) return;
        btn.disabled = true;
        btn.innerHTML = '<span class="zma-spin"></span>';
        try {
          var result = await DB.sendFriendRequest(user.user_code);
          var accepted = result && result.request_status === "accepted";
          btn.classList.add("is-done");
          btn.innerHTML = accepted ? ICON_CHECK : ICON_CLOCK;
          btn.setAttribute("aria-label", T(accepted ? "people.friendAdded" : "people.requestSent"));
          toast(T(accepted ? "toast.friendAdded" : "toast.requestSent"));
          if (accepted) await loadFriendsInto("zmaFriendsList");
          refreshNotifCount(false);
        } catch (err) {
          console.error("[ZAKI] friend request", err);
          btn.disabled = false;
          btn.innerHTML = ICON_PLUS;
          status.textContent = err && String(err.message || "").indexOf("already_friends") !== -1
            ? T("people.friendAdded")
            : T("people.sendError");
        }
      };
    } catch (err) {
      console.error("[ZAKI] search", err);
      status.textContent = T("people.searchError");
    }
  }

  /* ---------- اللعب ---------- */

  function renderPlay() {
    el.body.innerHTML =
      '<div class="zma-view zma-play-view">' +
        '<div class="zma-play-head">' +
          '<span class="zma-play-kicker">RENZER</span>' +
          '<h2 class="zma-play-heading">' + esc(T("play.gamesTitle")) + '</h2>' +
          '<p class="zma-play-sub">' + esc(T("play.gamesSub")) + '</p>' +
        '</div>' +
        '<div class="zma-games-grid">' +
          '<button type="button" class="zma-chess-card" data-chess-open aria-label="' + esc(T("play.cardAlt")) + '">' +
            '<img class="zma-chess-img" src="chess-card.png?v=64" alt="' + esc(T("play.cardAlt")) + '" draggable="false" />' +
            '<span class="zma-chess-glass" aria-hidden="true"></span>' +
            '<span class="zma-chess-sheen" aria-hidden="true"></span>' +
          '</button>' +
          '<button type="button" class="zma-chess-card zma-loup-card" data-loup-open aria-label="' + esc(T("play.loupAlt")) + '">' +
            '<img class="zma-chess-img" data-img-base="loupgarou/loupgarou" src="loupgarou/loupgarou.jpg" alt="' + esc(T("play.loupAlt")) + '" draggable="false" />' +
            '<span class="zma-loup-card-glass" aria-hidden="true"></span>' +
            '<span class="zma-loup-card-sheen" aria-hidden="true"></span>' +
            '<span class="zma-loup-card-shade" aria-hidden="true"></span>' +
            '<span class="zma-loup-card-title">' + esc(T("play.loupTitle")) + '</span>' +
            '<span class="zma-chess-badge zma-loup-card-badge">' + esc(T("play.loupBadge")) + '</span>' +
          '</button>' +
        '</div>' +
      '</div>';

    // حمّل وحدة الشطرنج في الخلفية لتستقبل دعوات الأصدقاء
    setTimeout(function () { loadChess().catch(function () {}); }, 60);
  }

  /* ---------- تحميل الشطرنج عند الطلب ---------- */

  var chessLoader = null;

  function chessReady() {
    return !!(window.ZakiChess && window.ZakiChess.Game && window.ZakiChess.Setup);
  }

  function initChess() {
    var ZC = window.ZakiChess;
    if (!ZC || !ZC.Game) return;
    ZC.bridge = {
      isPreview: isPreview,
      isOfflineMode: false,
      toast: toast
    };
    ZC.Game.init({
      getMe: function () {
        if (!state.profile) return null;
        return {
          id: state.profile.id,
          code: state.profile.user_code,
          name: displayName()
        };
      },
      isPreview: isPreview,
      toast: toast,
      notify: function (title, body) {
        try {
          if (window.ZakiNotify && window.ZakiNotify.show) {
            window.ZakiNotify.show(title, body, "zaki-chess");
          }
        } catch (err) {}
      }
    });
  }

  function loadChess() {
    if (chessReady()) return Promise.resolve(window.ZakiChess);
    if (chessLoader) return chessLoader;

    chessLoader = new Promise(function (resolve, reject) {
      if (!document.getElementById("zakiChessCss")) {
        var link = document.createElement("link");
        link.id = "zakiChessCss";
        link.rel = "stylesheet";
        link.href = "css/chess.css?v=66";
        document.head.appendChild(link);
      }

      var files = ["engine", "sound", "pieces", "board", "online", "game", "setup"];
      var index = 0;

      function next() {
        if (index >= files.length) {
          initChess();
          resolve(window.ZakiChess);
          return;
        }
        var name = files[index++];
        var existing = document.querySelector('script[data-chess="' + name + '"]');
        if (existing) { next(); return; }

        var script = document.createElement("script");
        script.src = "js/chess/" + name + ".js?v=66";
        script.async = false;
        script.dataset.chess = name;
        script.onload = next;
        script.onerror = function () {
          chessLoader = null;
          reject(new Error("chess asset failed: " + name));
        };
        document.body.appendChild(script);
      }

      next();
    });

    return chessLoader;
  }

  function openChess() {
    var card = el.body ? el.body.querySelector("[data-chess-open]") : null;
    if (card) card.classList.add("is-loading");

    loadChess().then(function () {
      if (card) card.classList.remove("is-loading");
      if (window.ZakiChess && window.ZakiChess.Setup) {
        window.ZakiChess.Setup.open();
      } else {
        toast(T("chess.loadError"));
      }
    }).catch(function (err) {
      console.error("[ZAKI] chess", err);
      if (card) card.classList.remove("is-loading");
      toast(T("chess.loadError"));
    });
  }

  /* ---------- لوب غارو ---------- */

  var LOUP_KEY = "renzer_loup_profile_v1";
  var LOUP_DEFAULT_IMAGE = "loupgarou/avatars/01.png";
  var LOUP_IMAGES = [
    "loupgarou/avatars/01.png",
    "loupgarou/avatars/02.png",
    "loupgarou/avatars/03.png",
    "loupgarou/avatars/04.png",
    "loupgarou/avatars/05.png",
    "loupgarou/avatars/06.png",
    "loupgarou/avatars/07.png",
    "loupgarou/avatars/08.png",
    "loupgarou/avatars/09.png",
    "loupgarou/avatars/10.png",
    "loupgarou/avatars/11.png",
    "loupgarou/avatars/12.png",
    "loupgarou/avatars/13.png",
    "loupgarou/avatars/14.png",
    "loupgarou/avatars/15.png",
    "loupgarou/avatars/16.png",
    "loupgarou/avatars/17.png",
    "loupgarou/avatars/18.png"
  ];
  var LOUP_IMG_EXTS = [".jpg", ".png", ".webp", ".jpeg"];

  var loupState = null;
  var loupDraft = null;

  function defaultLoupName() {
    var name = state.profile ? String(displayName() || "").trim() : "";
    if (!name || name === "R") return T("loup.defaultName");
    return name;
  }

  function normalizeLoupProfile(raw) {
    var name = raw && typeof raw.name === "string" ? raw.name.trim().slice(0, 20) : "";
    var gender = raw && raw.gender === "female" ? "female" : "male";
    var image = raw && LOUP_IMAGES.indexOf(raw.image) !== -1 ? raw.image : LOUP_DEFAULT_IMAGE;
    return {
      name: name || defaultLoupName(),
      gender: gender,
      image: image
    };
  }

  function readLoupProfile() {
    try {
      var raw = localStorage.getItem(LOUP_KEY);
      if (raw) return normalizeLoupProfile(JSON.parse(raw));
    } catch (err) {}
    return normalizeLoupProfile(null);
  }

  function writeLoupProfile(profile) {
    try { localStorage.setItem(LOUP_KEY, JSON.stringify(profile)); } catch (err) {}
  }

  function loupIsOpen() {
    var root = $("zmaLoup");
    return !!(root && root.classList.contains("is-open"));
  }

  function renderLoupImageOptions() {
    var wrap = $("zmaLoupImages");
    if (!wrap || wrap.children.length) return;

    var html = "";
    LOUP_IMAGES.forEach(function (src, i) {
      html += '<button type="button" class="zma-loup-image" data-loup-image="' + esc(src) + '" aria-pressed="false">' +
        '<img src="' + esc(src) + '" alt="" draggable="false" />' +
        '</button>';
    });
    wrap.innerHTML = html;
  }

  function renderLoupTexts() {
    var root = $("zmaLoup");
    if (!root) return;

    renderLoupImageOptions();

    var title = $("zmaLoupTitle");
    if (title) title.textContent = T("loup.title");

    var back = root.querySelector("[data-loup-back]");
    if (back) back.setAttribute("aria-label", T("common.back"));

    var eyebrow = $("zmaLoupEyebrow");
    if (eyebrow) eyebrow.textContent = T("loup.eyebrow");

    var editBtn = $("zmaLoupEditBtn");
    if (editBtn) editBtn.setAttribute("aria-label", T("loup.edit"));

    var hint = $("zmaLoupHint");
    if (hint) hint.textContent = T("loup.hint");

    var createLabel = $("zmaLoupCreateLabel");
    if (createLabel) createLabel.textContent = T("loup.create");

    var joinLabel = $("zmaLoupJoinLabel");
    if (joinLabel) joinLabel.textContent = T("loup.join");

    var editTitle = $("zmaLoupEditTitle");
    if (editTitle) editTitle.textContent = T("loup.editTitle");

    var nameLabel = $("zmaLoupNameLabel");
    if (nameLabel) nameLabel.textContent = T("loup.name");

    var nameInput = $("zmaLoupNameInput");
    if (nameInput) {
      nameInput.maxLength = 20;
      nameInput.placeholder = T("loup.namePh");
    }

    var genderLabel = $("zmaLoupGenderLabel");
    if (genderLabel) genderLabel.textContent = T("loup.gender");

    var maleBtn = root.querySelector('[data-loup-gender="male"]');
    if (maleBtn) maleBtn.textContent = T("loup.male");

    var femaleBtn = root.querySelector('[data-loup-gender="female"]');
    if (femaleBtn) femaleBtn.textContent = T("loup.female");

    var imageLabel = $("zmaLoupImageLabel");
    if (imageLabel) imageLabel.textContent = T("loup.image");

    root.querySelectorAll("[data-loup-image]").forEach(function (btn) {
      var index = LOUP_IMAGES.indexOf(btn.getAttribute("data-loup-image")) + 1;
      btn.setAttribute("aria-label", T("loup.imageOption", { n: index }));
    });

    var cancelBtn = root.querySelector("[data-loup-edit-cancel]");
    if (cancelBtn) cancelBtn.textContent = T("common.cancel");

    var saveBtn = root.querySelector("[data-loup-edit-save]");
    if (saveBtn) saveBtn.textContent = T("loup.save");

    var closeBtn = root.querySelector("[data-loup-edit-close]");
    if (closeBtn) closeBtn.setAttribute("aria-label", T("common.close"));
  }

  function renderLoup() {
    var root = $("zmaLoup");
    if (!root) return;
    if (!loupState) loupState = readLoupProfile();

    renderLoupTexts();

    var nameEl = $("zmaLoupName");
    if (nameEl) nameEl.textContent = loupState.name;

    var female = loupState.gender === "female";
    var genderLabel = T(female ? "loup.female" : "loup.male");
    var genderIcon = $("zmaLoupGenderIcon");
    if (genderIcon) genderIcon.textContent = female ? "♀" : "♂";
    var genderEl = $("zmaLoupGender");
    if (genderEl) {
      genderEl.setAttribute("data-gender", loupState.gender);
      genderEl.setAttribute("aria-label", genderLabel);
      genderEl.setAttribute("title", genderLabel);
    }

    var portrait = $("zmaLoupPortrait");
    if (portrait) {
      portrait.src = loupState.image;
      portrait.alt = loupState.name;
    }
  }

  function syncLoupEditUI() {
    var root = $("zmaLoup");
    if (!root || !loupDraft) return;

    root.querySelectorAll("[data-loup-gender]").forEach(function (btn) {
      var on = btn.getAttribute("data-loup-gender") === loupDraft.gender;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });

    root.querySelectorAll("[data-loup-image]").forEach(function (btn) {
      var on = btn.getAttribute("data-loup-image") === loupDraft.image;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }

  function openLoupEdit() {
    var panel = $("zmaLoupEdit");
    if (!panel || !loupState) return;

    loupDraft = {
      name: loupState.name,
      gender: loupState.gender,
      image: loupState.image
    };

    var input = $("zmaLoupNameInput");
    if (input) input.value = loupDraft.name;

    renderLoupTexts();
    syncLoupEditUI();

    panel.classList.add("is-open");
    panel.setAttribute("aria-hidden", "false");

    setTimeout(function () {
      if (input && document.activeElement !== input) {
        try { input.focus(); input.select(); } catch (err) {}
      }
      var body = panel.querySelector(".zma-loup-edit-body");
      var activeImage = panel.querySelector("[data-loup-image].is-active");
      if (!body || !activeImage) return;
      try {
        var bodyRect = body.getBoundingClientRect();
        var imgRect = activeImage.getBoundingClientRect();
        if (imgRect.top < bodyRect.top) {
          body.scrollTop -= (bodyRect.top - imgRect.top) + 8;
        } else if (imgRect.bottom > bodyRect.bottom) {
          body.scrollTop += (imgRect.bottom - bodyRect.bottom) + 8;
        }
      } catch (err) {}
    }, 180);
  }

  function closeLoupEdit() {
    var panel = $("zmaLoupEdit");
    if (!panel) return;
    panel.classList.remove("is-open");
    panel.setAttribute("aria-hidden", "true");
  }

  function saveLoupEdit() {
    if (!loupDraft) return;

    var input = $("zmaLoupNameInput");
    var name = input ? String(input.value || "").replace(/\s+/g, " ").trim() : "";

    if (!name) {
      toast(T("loup.nameError"));
      if (input) { try { input.focus(); } catch (err) {} }
      return;
    }

    loupState = {
      name: name.slice(0, 20),
      gender: loupDraft.gender,
      image: loupDraft.image
    };
    writeLoupProfile(loupState);
    renderLoup();
    closeLoupEdit();
    toast(T("loup.saved"));
  }

  function openLoup() {
    var root = $("zmaLoup");
    if (!root) return;

    loupState = readLoupProfile();
    renderLoup();

    root.classList.add("is-open");
    root.setAttribute("aria-hidden", "false");
    document.body.classList.add("is-loup-open");
  }

  function closeLoup() {
    var root = $("zmaLoup");
    if (!root) return;

    closeLoupEdit();
    root.classList.remove("is-open");
    root.setAttribute("aria-hidden", "true");
    document.body.classList.remove("is-loup-open");
  }

  function bindLoup() {
    var root = $("zmaLoup");
    if (!root) return;

    root.addEventListener("click", function (event) {
      var target = event.target;
      if (!target || !target.closest) return;

      if (target.closest("[data-loup-back]")) {
        event.preventDefault();
        closeLoup();
        return;
      }

      var genderBtn = target.closest("[data-loup-gender]");
      if (genderBtn && loupDraft) {
        event.preventDefault();
        loupDraft.gender = genderBtn.getAttribute("data-loup-gender") === "female" ? "female" : "male";
        syncLoupEditUI();
        return;
      }

      var imageBtn = target.closest("[data-loup-image]");
      if (imageBtn && loupDraft) {
        event.preventDefault();
        var image = imageBtn.getAttribute("data-loup-image");
        if (LOUP_IMAGES.indexOf(image) !== -1) {
          loupDraft.image = image;
          syncLoupEditUI();
        }
        return;
      }

      if (target.closest("[data-loup-edit-close]") || target.closest("[data-loup-edit-cancel]")) {
        event.preventDefault();
        closeLoupEdit();
        return;
      }

      if (target.closest("[data-loup-edit-save]")) {
        event.preventDefault();
        saveLoupEdit();
        return;
      }

      if (target.closest("[data-loup-edit-open]")) {
        event.preventDefault();
        openLoupEdit();
        return;
      }

      if (target.closest("[data-loup-create]")) {
        event.preventDefault();
        if (window.ZakiLoup) window.ZakiLoup.openCreate();
        return;
      }

      if (target.closest("[data-loup-join]")) {
        event.preventDefault();
        if (window.ZakiLoup) window.ZakiLoup.openJoin();
        return;
      }

      if (target === $("zmaLoupEdit")) closeLoupEdit();
    });

    // احتياط: الصور المحلية قد تكون بأي امتداد من png/jpg/webp.
    document.addEventListener("error", function (event) {
      var img = event.target;
      if (!img || img.tagName !== "IMG") return;

      var base = img.getAttribute("data-img-base");
      if (!base) return;

      var next = Number(img.getAttribute("data-img-next") || 1);
      if (!next || next >= LOUP_IMG_EXTS.length) return;

      img.setAttribute("data-img-next", String(next + 1));
      img.src = base + LOUP_IMG_EXTS[next];
    }, true);
  }

  /* ---------- الملف الشخصي ---------- */

  function openProfile() {
    if (!state.profile) return;
    var modal = $("zmaV01ProfileModal");
    if (!modal) return;

    var dev = isDeveloperSession();
    var card = modal.querySelector(".zma-v01-pm-card");
    if (card) card.classList.toggle("is-developer", dev);

    $("zmaV01ProfileTitle").textContent = T("profile.title");
    $("zmaV01ProfileBack").setAttribute("aria-label", T("common.back"));
    $("zmaV01ProfileAv").textContent = initials();
    $("zmaV01ProfileName").innerHTML = nameWithBadge(displayName(), dev);
    $("zmaV01ProfileUser").textContent = "@" + (state.profile.username || "");
    $("zmaV01ProfileId").textContent = "ID " + (state.profile.user_code || "");

    var copyBtn = $("zmaV01CopyIdBtn");
    if (copyBtn) {
      copyBtn.innerHTML = ICON_COPY;
      copyBtn.classList.remove("is-done");
      copyBtn.setAttribute("aria-label", T("common.copy"));
    }

    $("zmaV01ProfileLikesCount").textContent = dev ? String(developerLikes()) : "0";
    var likeBar = $("zmaV01ProfileLikeBar");
    if (likeBar) {
      likeBar.classList.toggle("is-locked", dev);
      if (dev) likeBar.setAttribute("title", T("profile.likesLocked"));
      else likeBar.removeAttribute("title");
    }
    refreshOwnLikes();

    $("zmaV01LangLabel").textContent = T("profile.language");
    $("zmaV01LangValue").textContent = I.getLang() === "ar" ? "العربية" : "English";
    $("zmaV01LogoutLabel").textContent = T("profile.logout");
    renderNotifSetting();

    modal.classList.add("is-open");
    modal.setAttribute("aria-hidden", "false");
  }

  async function refreshOwnLikes() {
    if (!state.profile) return;
    if (isDeveloperSession()) {
      var locked = $("zmaV01ProfileLikesCount");
      if (locked) locked.textContent = String(developerLikes());
      return;
    }
    try {
      var info = await DB.userProfile(state.profile.user_code);
      var count = $("zmaV01ProfileLikesCount");
      if (count && info) count.textContent = String(Number(info.likes_count) || 0);
    } catch (err) {
      console.warn("[ZAKI] own likes", err);
    }
  }

  function closeProfile() {
    var modal = $("zmaV01ProfileModal");
    if (!modal) return;
    modal.classList.remove("is-open");
    modal.setAttribute("aria-hidden", "true");
  }

  async function doLogout() {
    if (window.ZakiCall) {
      try { ZakiCall.dispose(); } catch (err) {}
    }
    if (window.ZakiLoup) {
      try { ZakiLoup.dispose(); } catch (err) {}
    }
    closeProfile();
    closeUserProfile();
    closeNotifications();
    closeBroadcastComposer();
    closeConfirm();
    state.session = null;
    state.profile = null;
    state.friends = null;
    state.messages = [];
    state.reactions = {};
    state.replyTo = null;
    state.editing = null;
    state.notifCount = 0;
    if (state.notifTimer) {
      clearInterval(state.notifTimer);
      state.notifTimer = null;
    }
    setBell(0);
    stopIncomingWatch();
    try {
      await DB.signOut();
    } catch (err) {
      console.warn("[ZAKI] signout", err);
    }
    leaveRoom();
    state.tab = "home";
    state.authMode = "login";
    clearCachedProfile();
    el.appShell.classList.remove("is-open");
    renderAuth();
  }

  /* ---------- تأكيد عام ---------- */

  var confirmCallback = null;

  function openConfirm(text, yesLabel, onYes) {
    var box = $("zmaLogoutConfirm");
    if (!box) return;
    confirmCallback = typeof onYes === "function" ? onYes : null;
    $("zmaLogoutText").textContent = text;
    $("zmaLogoutYes").textContent = yesLabel;
    $("zmaLogoutNo").textContent = T("common.cancel");
    box.classList.add("is-open");
    box.setAttribute("aria-hidden", "false");
  }

  function closeConfirm() {
    var box = $("zmaLogoutConfirm");
    if (!box) return;
    box.classList.remove("is-open");
    box.setAttribute("aria-hidden", "true");
    confirmCallback = null;
  }

  /* ---------- إشعارات الجهاز ---------- */

  function notifLocalKey() {
    return "zaki_notif_" + (state.session ? state.session.user.id : "guest");
  }

  function notifPrefLocal() {
    try { return localStorage.getItem(notifLocalKey()) === "1"; }
    catch (err) { return false; }
  }

  function notifPrefEnabled() {
    if (state.profile && typeof state.profile.notifications_enabled === "boolean") {
      return state.profile.notifications_enabled;
    }
    return notifPrefLocal();
  }

  async function saveNotifPref(enabled) {
    if (state.profile) state.profile.notifications_enabled = !!enabled;
    try { localStorage.setItem(notifLocalKey(), enabled ? "1" : "0"); }
    catch (err) {}
    try {
      await DB.updateMyProfile({ notifications_enabled: !!enabled });
      return true;
    } catch (err) {
      console.warn("[ZAKI] save notification preference", err);
      return false;
    }
  }

  async function renderNotifSetting() {
    var label = $("zmaV01NotifLabel");
    var value = $("zmaV01NotifValue");
    var button = $("zmaV01NotifBtn");
    if (label) label.textContent = T("notif.phone");
    if (!value) return;

    if (!window.ZakiNotify || !ZakiNotify.supported()) {
      value.textContent = T("notif.phoneUnavailable");
      if (button) button.classList.remove("is-on");
      return;
    }

    var perm = await ZakiNotify.permission();
    var enabled = notifPrefEnabled();

    if (perm === "denied") value.textContent = T("notif.phoneBlocked");
    else if (perm === "unsupported") value.textContent = T("notif.phoneUnavailable");
    else if (enabled && perm === "granted") value.textContent = T("notif.phoneOn");
    else if (enabled) value.textContent = T("notif.phonePending");
    else value.textContent = T("notif.phoneOff");

    if (button) button.classList.toggle("is-on", enabled && perm === "granted");
  }

  async function toggleNotifPref() {
    var button = $("zmaV01NotifBtn");
    if (button) button.disabled = true;

    try {
      if (!window.ZakiNotify || !ZakiNotify.supported()) {
        toast(T("notif.phoneUnsupported"));
        return;
      }

      var perm = await ZakiNotify.permission();

      // إن كان الإذن ممنوحًا والتفضيل مفعّلًا: الضغط يوقف الإشعارات
      if (perm === "granted" && notifPrefEnabled()) {
        var offSaved = await saveNotifPref(false);
        await ZakiNotify.cancelAll();
        await renderNotifSetting();
        toast(T(offSaved ? "notif.phoneOffToast" : "notif.phoneError"));
        return;
      }

      // الإذن محظور نهائيًا: نفتح إعدادات إشعارات التطبيق مباشرة
      if (perm === "denied") {
        var opened = await ZakiNotify.openSettings();
        await renderNotifSetting();
        toast(T(opened ? "notif.phoneOpenSettings" : "notif.phoneDenied"));
        return;
      }

      if (perm === "unsupported") {
        await renderNotifSetting();
        toast(T("notif.phoneUnsupported"));
        return;
      }

      // غير مفعّل أو غير مسموح: نطلب الإذن من النظام أولًا
      if (perm !== "granted") {
        perm = await ZakiNotify.ensurePermission();
      }

      if (perm !== "granted") {
        await saveNotifPref(false);
        await renderNotifSetting();
        toast(T(perm === "denied" ? "notif.phoneDenied" : "notif.phoneUnsupported"));
        return;
      }

      await ZakiNotify.init();
      var onSaved = await saveNotifPref(true);
      await renderNotifSetting();
      toast(T(onSaved ? "notif.phoneOnToast" : "notif.phoneError"));
    } catch (err) {
      console.warn("[ZAKI] notification toggle", err);
      toast(T("notif.phoneError"));
    } finally {
      if (button) button.disabled = false;
    }
  }

  function notifySystem(message, senderName) {
    if (!message || !notifPrefEnabled() || !window.ZakiNotify) return Promise.resolve(false);
    if (!ZakiNotify.supported()) return Promise.resolve(false);

    return ZakiNotify.permission().then(function (perm) {
      if (perm !== "granted") return false;
      var body = String(message.body || "").replace(/\s+/g, " ").trim();
      if (body.length > 120) body = body.slice(0, 120).trim() + "…";
      var title = senderName ? String(senderName) : T("notif.messageTitle");
      return ZakiNotify.show(title, body, "zaki-msg-" + message.id);
    }).catch(function () { return false; });
  }

  /* ---------- تتبّع الرسائل المُشعَر بها (منع التكرار) ---------- */

  function notifiedStoreKey() {
    return "zaki_notified_" + (state.session ? state.session.user.id : "guest");
  }

  function wasNotified(id) {
    if (!id) return false;
    var key = String(id);
    if (state.notifiedIds && state.notifiedIds[key]) return true;
    try {
      var list = JSON.parse(localStorage.getItem(notifiedStoreKey()) || "[]");
      return Array.isArray(list) && list.indexOf(key) !== -1;
    } catch (err) {
      return false;
    }
  }

  function markNotified(id) {
    if (!id) return;
    var key = String(id);
    if (!state.notifiedIds) state.notifiedIds = {};
    state.notifiedIds[key] = true;
    try {
      var list = JSON.parse(localStorage.getItem(notifiedStoreKey()) || "[]");
      if (!Array.isArray(list)) list = [];
      if (list.indexOf(key) !== -1) return;
      list.push(key);
      if (list.length > 200) list = list.slice(list.length - 200);
      localStorage.setItem(notifiedStoreKey(), JSON.stringify(list));
    } catch (err) {}
  }

  /* ---------- اسم المرسل (مع كاش) ---------- */

  var senderNames = {};

  function senderDisplayName(senderId) {
    if (!senderId) return Promise.resolve("");
    if (senderNames[senderId]) return Promise.resolve(senderNames[senderId]);
    if (!DB || !DB.profileBrief) return Promise.resolve("");

    return DB.profileBrief(senderId).then(function (profile) {
      var name = profile ? String(profile.display_name || profile.username || "").trim() : "";
      if (name) senderNames[senderId] = name;
      return name;
    }).catch(function () { return ""; });
  }

  async function refreshIncomingWatch(force) {
    if (!DB || !DB.subscribeToIncomingMessages) return;

    var rooms;
    try { rooms = await DB.myRooms(); }
    catch (err) { return; }

    var ids = (rooms || []).map(function (room) { return room.id; }).filter(function (id) { return !!id; });
    var signature = ids.slice().sort().join("|");

    // نفس الغرف والقناة ما زالت متصلة: لا حاجة لإعادة الربط
    if (!force && signature === state.incomingSignature && state.incomingChannel) {
      var chanState = state.incomingChannel.state;
      if (chanState === "joined" || chanState === "joining") return;
    }

    if (state.incomingChannel) {
      try { DB.client.removeChannel(state.incomingChannel); } catch (err) {}
      state.incomingChannel = null;
    }

    state.incomingSignature = signature;
    if (!ids.length) return;

    state.incomingChannel = DB.subscribeToIncomingMessages(ids, handleIncomingNotification);
  }

  function startIncomingWatch() {
    if (!DB || !DB.subscribeToIncomingMessages) return;
    refreshIncomingWatch(true);
    if (!state.incomingTimer) {
      state.incomingTimer = setInterval(function () { refreshIncomingWatch(false); }, 60000);
    }
  }

  function stopIncomingWatch() {
    if (state.incomingTimer) {
      clearInterval(state.incomingTimer);
      state.incomingTimer = null;
    }
    state.incomingSignature = "";
    if (!state.incomingChannel) return;
    try { DB.client.removeChannel(state.incomingChannel); } catch (err) {}
    state.incomingChannel = null;
  }

  async function handleIncomingNotification(message) {
    if (!message || !state.session) return;
    if (message.sender_id === state.session.user.id) return;
    if (state.room && message.room_id === state.room.id) return;
    if (document.visibilityState !== "hidden") return;

    var id = message.id == null ? "" : String(message.id);
    if (id && wasNotified(id)) return;
    if (!notifPrefEnabled()) return;
    if (!window.ZakiNotify || !ZakiNotify.supported()) return;

    var name = await senderDisplayName(message.sender_id);

    // قد تتغيّر الحالة أثناء جلب الاسم (مثلًا فتح المستخدم نفس الغرفة)
    if (!state.session || state.room && message.room_id === state.room.id) return;
    if (id && wasNotified(id)) return;

    var shown = await notifySystem(message, name);
    if (shown && id) markNotified(id);
  }

  /* ---------- الإشعارات ---------- */

  async function refreshNotifCount(animate) {
    try {
      var before = state.notifCount;
      var count = await DB.notificationsCount();
      var grew = count > before;
      setBell(count);
      if (grew && animate !== false) {
        ringBell();
        toast(T("notif.newToast"));
      }
      return count;
    } catch (err) {
      console.warn("[ZAKI] notif count", err);
      return state.notifCount;
    }
  }

  function startNotifWatch() {
    if (state.notifTimer) clearInterval(state.notifTimer);
    if (window.ZakiNotify) ZakiNotify.init();
    startIncomingWatch();
    refreshNotifCount(false);
    state.notifTimer = setInterval(function () {
      if (state.step === "app" && !state.room) refreshNotifCount(true);
    }, 30000);

    if (!startNotifWatch._bound) {
      startNotifWatch._bound = true;
      document.addEventListener("visibilitychange", function () {
        if (document.visibilityState !== "visible") return;
        if (state.step === "app") refreshNotifCount(true);
        refreshIncomingWatch(false);
        if (state.room) {
          markRoomSeen();
          refreshSeenTimes();
        }
      });
      window.addEventListener("online", function () {
        if (state.step === "app") refreshIncomingWatch(true);
      });
    }
  }

  function openNotifications() {
    var modal = $("zmaNotifModal");
    if (!modal) return;
    $("zmaNotifTitle").textContent = T("notif.title");
    modal.classList.add("is-open");
    modal.setAttribute("aria-hidden", "false");
    renderNotifications();
    DB.markNotificationsSeen().then(function () { setBell(0); }).catch(function (err) {
      console.warn("[ZAKI] mark seen", err);
    });
  }

  function closeNotifications() {
    var modal = $("zmaNotifModal");
    if (!modal) return;
    modal.classList.remove("is-open");
    modal.setAttribute("aria-hidden", "true");
  }

  function notifRowHtml(item) {
    var isRequest = item.kind === "friend_request";
    var line = '<span class="zma-notif-name">' + esc(item.actor_name) + '</span> ' +
      '<span class="zma-notif-muted">' + esc(T(isRequest ? "notif.friendRequest" : item.kind === "message_like" ? "notif.messageLike" : "notif.profileLike")) + '</span>';

    var preview = item.kind === "message_like" && item.preview
      ? '<div class="zma-notif-preview">' + esc(item.preview) + '</div>'
      : "";

    var actions = isRequest
      ? '<div class="zma-notif-actions">' +
          '<button type="button" class="zma-notif-action is-accept" data-req-accept="' + esc(item.ref_id) + '">' + esc(T("notif.accept")) + '</button>' +
          '<button type="button" class="zma-notif-action" data-req-reject="' + esc(item.ref_id) + '">' + esc(T("notif.reject")) + '</button>' +
        '</div>'
      : "";

    return '<div class="zma-notif-row" data-notif-key="' + esc(item.kind + ":" + item.ref_id) + '">' +
      '<span class="zma-notif-av" data-user-avatar="' + esc(item.actor_code) + '" title="' + esc(T("user.title")) + '">' + esc(initialOf(item.actor_name)) + '</span>' +
      '<div class="zma-notif-body">' +
        '<p class="zma-notif-line">' + line + '</p>' +
        preview +
        '<div class="zma-notif-time">' + esc(timeAgo(item.created_at)) + '</div>' +
        actions +
      '</div>' +
      '<button type="button" class="zma-notif-del" data-notif-delete="' + esc(item.kind + ":" + item.ref_id) + '" aria-label="' + esc(T("notif.delete")) + '">' + ICON_TRASH + '</button>' +
    '</div>';
  }

  function syncNotifClear(hasItems) {
    var btn = $("zmaNotifClearAll");
    if (!btn) return;
    btn.textContent = T("notif.clearAll");
    btn.hidden = !hasItems;
  }

  function splitNotifKey(key) {
    var value = String(key || "");
    var index = value.indexOf(":");
    if (index < 0) return null;
    return { kind: value.slice(0, index), refId: value.slice(index + 1) };
  }

  async function deleteNotification(key, btn) {
    var parts = splitNotifKey(key);
    if (!parts) return;
    if (btn) btn.disabled = true;

    try {
      await DB.dismissNotification(parts.kind, parts.refId);
      var row = btn ? btn.closest(".zma-notif-row") : null;
      if (row) row.remove();
      var list = $("zmaNotifList");
      if (list && !list.querySelector(".zma-notif-row")) {
        list.innerHTML = '<div class="zma-empty">' + esc(T("notif.empty")) + '</div>';
        syncNotifClear(false);
      }
      toast(T("notif.deleted"));
      refreshNotifCount(false);
    } catch (err) {
      console.error("[ZAKI] delete notification", err);
      if (btn) btn.disabled = false;
      toast(T("notif.deleteError"));
    }
  }

  function clearAllNotifications() {
    openConfirm(T("notif.clearConfirm"), T("notif.clearAll"), async function () {
      try {
        await DB.dismissAllNotifications();
        await renderNotifications();
        refreshNotifCount(false);
        toast(T("notif.cleared"));
      } catch (err) {
        console.error("[ZAKI] clear notifications", err);
        toast(T("notif.deleteError"));
      }
    });
  }

  async function renderNotifications() {
    var list = $("zmaNotifList");
    if (!list) return;
    syncNotifClear(false);
    list.innerHTML = loadingInline();
    try {
      var items = await DB.notifications();
      if (!$("zmaNotifModal").classList.contains("is-open")) return;
      if (!items.length) {
        list.innerHTML = '<div class="zma-empty">' + esc(T("notif.empty")) + '</div>';
        syncNotifClear(false);
        return;
      }
      list.innerHTML = items.map(notifRowHtml).join("");
      syncNotifClear(true);
    } catch (err) {
      console.error("[ZAKI] notifications", err);
      list.innerHTML = '<div class="zma-empty">' + esc(T("notif.loadError")) + '</div>';
      syncNotifClear(false);
    }
  }

  async function respondRequest(requestId, accept, btn) {
    if (btn) btn.disabled = true;
    try {
      await DB.respondFriendRequest(requestId, accept);
      toast(T(accept ? "notif.accepted" : "notif.rejected"));
      state.friends = null;
      renderNotifications();
      refreshNotifCount(false);
      if (accept && state.tab === "people") loadFriendsInto("zmaFriendsList");
    } catch (err) {
      console.error("[ZAKI] respond request", err);
      if (btn) btn.disabled = false;
      toast(T("notif.actionError"));
    }
  }

  /* ---------- بروفايل مستخدم آخر ---------- */

  async function openUserProfile(code) {
    if (!code) return;
    if (state.profile && code === state.profile.user_code) {
      openProfile();
      return;
    }

    var modal = $("zmaUserModal");
    if (!modal) return;

    state.userProfileCode = code;
    state.userProfileIsDev = false;
    var userCard = modal.querySelector(".zma-v01-pm-card");
    if (userCard) userCard.classList.remove("is-developer");
    $("zmaUserTitle").textContent = T("user.title");
    $("zmaUserAv").textContent = "…";
    $("zmaUserName").textContent = "…";
    $("zmaUserHandle").textContent = "";
    $("zmaUserId").textContent = "ID " + code;
    var userCopyBtn = $("zmaUserCopyIdBtn");
    if (userCopyBtn) {
      userCopyBtn.innerHTML = ICON_COPY;
      userCopyBtn.classList.remove("is-done");
      userCopyBtn.setAttribute("aria-label", T("common.copy"));
    }
    $("zmaUserLikeCount").textContent = "0";
    $("zmaUserLikeBtn").classList.remove("is-liked", "is-pop");
    $("zmaUserLikeBtn").disabled = true;
    $("zmaUserActions").innerHTML = loadingInline();

    modal.classList.add("is-open");
    modal.setAttribute("aria-hidden", "false");

    try {
      var info = await DB.userProfile(code);
      if (!info) throw new Error("user_not_found");
      if (state.userProfileCode !== code) return;
      renderUserProfile(info);
    } catch (err) {
      console.error("[ZAKI] user profile", err);
      $("zmaUserAv").textContent = "?";
      $("zmaUserName").textContent = "—";
      var actions = $("zmaUserActions");
      if (actions) actions.innerHTML = '<div class="zma-user-empty">' + esc(T("user.loadError")) + '</div>';
    }
  }

  function userActionButton(icon, label, action, danger) {
    return '<button type="button" class="zma-v01-pm-btn' + (danger ? " is-danger" : "") + '" data-user-action="' + esc(action) + '">' +
      '<span class="zma-v01-pm-btn-ic" aria-hidden="true">' + icon + '</span>' +
      '<span class="zma-v01-pm-btn-label">' + esc(label) + '</span>' +
      '</button>';
  }

  function renderUserProfile(info) {
    var isDev = isDeveloperProfile(info);
    state.userProfileIsDev = isDev;
    var card = $("zmaUserModal") ? $("zmaUserModal").querySelector(".zma-v01-pm-card") : null;
    if (card) card.classList.toggle("is-developer", isDev);

    $("zmaUserAv").textContent = initialOf(info.display_name || info.username);
    $("zmaUserName").innerHTML = nameWithBadge(info.display_name || info.username, isDev);
    $("zmaUserHandle").textContent = "@" + (info.username || "");
    $("zmaUserId").textContent = "ID " + (info.user_code || "");

    var likeBtn = $("zmaUserLikeBtn");
    $("zmaUserLikeCount").textContent = String(isDev ? developerLikes() : (Number(info.likes_count) || 0));
    likeBtn.classList.toggle("is-liked", !isDev && !!info.liked_by_me);
    likeBtn.classList.toggle("is-locked", isDev);
    likeBtn.setAttribute("aria-pressed", isDev ? "true" : (info.liked_by_me ? "true" : "false"));
    if (isDev) likeBtn.setAttribute("aria-label", T("profile.likesLocked"));
    else likeBtn.removeAttribute("aria-label");
    likeBtn.disabled = isDev;

    var actions = "";
    if (info.is_friend) {
      actions += userActionButton(ICON_CHAT, T("user.message"), "message");
      actions += userActionButton(ICON_TRASH, T("user.removeFriend"), "remove", true);
    } else if (info.request_pending) {
      actions += '<button type="button" class="zma-v01-pm-btn" disabled>' +
        '<span class="zma-v01-pm-btn-ic" aria-hidden="true">' + ICON_CLOCK + '</span>' +
        '<span class="zma-v01-pm-btn-label">' + esc(T("user.requestPending")) + '</span>' +
        '</button>';
    } else {
      var label = info.request_incoming ? T("notif.accept") : T("user.addFriend");
      actions += userActionButton(ICON_USER_PLUS, label, "add");
    }

    $("zmaUserActions").innerHTML = actions;
  }

  function closeUserProfile() {
    var modal = $("zmaUserModal");
    if (!modal) return;
    modal.classList.remove("is-open");
    modal.setAttribute("aria-hidden", "true");
    state.userProfileCode = null;
    state.userProfileIsDev = false;
  }

  async function toggleUserLike(btn) {
    if (!state.userProfileCode || !btn || state.userProfileIsDev) return;
    btn.disabled = true;
    try {
      var result = await DB.toggleProfileLike(state.userProfileCode);
      $("zmaUserLikeCount").textContent = String(Number(result && result.likes_count) || 0);
      btn.classList.toggle("is-liked", !!(result && result.liked));
      btn.setAttribute("aria-pressed", result && result.liked ? "true" : "false");
      btn.classList.remove("is-pop");
      void btn.offsetWidth;
      btn.classList.add("is-pop");
      setTimeout(function () { btn.classList.remove("is-pop"); }, 650);
    } catch (err) {
      console.error("[ZAKI] profile like", err);
      toast(T("toast.likeError"));
    }
    btn.disabled = false;
  }

  async function openChatWithUser(code) {
    closeUserProfile();
    state.tab = "chat";
    renderHeader();
    if (!state.friends) {
      try { state.friends = await DB.myFriends(); } catch (err) { console.warn("[ZAKI] friends", err); }
    }
    openChat(code);
  }

  async function removeFriendNow(code) {
    try {
      await DB.removeFriend(code);
      toast(T("user.removed"));
      state.friends = null;
      closeUserProfile();
      if (state.tab === "people") loadFriendsInto("zmaFriendsList");
      else if (state.tab === "chat") renderTab();
    } catch (err) {
      console.error("[ZAKI] remove friend", err);
      toast(T("user.removeError"));
    }
  }

  /* ---------- الأحداث العامة ---------- */

  function bindGlobal() {
    document.addEventListener("pointerdown", unlockAudio, { once: true, passive: true });
    document.addEventListener("keydown", unlockAudio, { once: true });

    window.addEventListener("resize", scheduleDockNotch);
    window.addEventListener("orientationchange", function () {
      setTimeout(updateDockNotch, 120);
    });

    bindLoup();

    document.addEventListener("keydown", function (event) {
      if (event.key !== "Escape" || !loupIsOpen()) return;
      var panel = $("zmaLoupEdit");
      if (panel && panel.classList.contains("is-open")) {
        closeLoupEdit();
        return;
      }
      closeLoup();
    });

    el.body.addEventListener("click", function (event) {
      var target = event.target;
      if (!target || !target.closest) return;

      var newBroadcast = target.closest("[data-broadcast-new]");
      if (newBroadcast) {
        event.preventDefault();
        openBroadcastComposer();
        return;
      }

      var editBroadcast = target.closest("[data-broadcast-edit]");
      if (editBroadcast) {
        event.preventDefault();
        openBroadcastComposer(editBroadcast.getAttribute("data-broadcast-edit"));
        return;
      }

      var deleteBroadcast = target.closest("[data-broadcast-delete]");
      if (deleteBroadcast) {
        event.preventDefault();
        confirmDeleteBroadcast(deleteBroadcast.getAttribute("data-broadcast-delete"));
        return;
      }

      var loupCard = target.closest("[data-loup-open]");
      if (loupCard) {
        event.preventDefault();
        openLoup();
        return;
      }

      var card = target.closest("[data-chess-open]");
      if (!card) return;
      event.preventDefault();
      openChess();
    });

    var broadcastBack = $("zmaBroadcastBack");
    if (broadcastBack) broadcastBack.addEventListener("click", closeBroadcastComposer);

    var broadcastSave = $("zmaBroadcastSave");
    if (broadcastSave) broadcastSave.addEventListener("click", saveBroadcast);

    var broadcastInput = $("zmaBroadcastInput");
    if (broadcastInput) broadcastInput.addEventListener("input", updateBroadcastCount);

    var annClose = $("zmaAnnounceClose");
    if (annClose) annClose.addEventListener("click", function () { hideAnnouncement(true); });

    var annTest = $("zmaAnnounceTest");
    if (annTest) annTest.addEventListener("click", testAnnouncementNotification);

    el.avatar.addEventListener("click", openProfile);

    var installBtn = $("zfInstallBtn");
    if (installBtn) installBtn.addEventListener("click", requestInstall);

    var bell = $("zmaBellBtn");
    if (bell) bell.addEventListener("click", openNotifications);

    var notifBtn = $("zmaV01NotifBtn");
    if (notifBtn) notifBtn.addEventListener("click", toggleNotifPref);

    $("zmaNotifBack").addEventListener("click", closeNotifications);

    $("zmaNotifClearAll").addEventListener("click", clearAllNotifications);

    $("zmaNotifList").addEventListener("click", function (event) {
      var deleteBtn = event.target.closest("[data-notif-delete]");
      if (deleteBtn) {
        deleteNotification(deleteBtn.getAttribute("data-notif-delete"), deleteBtn);
        return;
      }
      var avatar = event.target.closest("[data-user-avatar]");
      if (avatar) {
        openUserProfile(avatar.getAttribute("data-user-avatar"));
        return;
      }
      var acceptBtn = event.target.closest("[data-req-accept]");
      if (acceptBtn) {
        respondRequest(acceptBtn.getAttribute("data-req-accept"), true, acceptBtn);
        return;
      }
      var rejectBtn = event.target.closest("[data-req-reject]");
      if (rejectBtn) {
        respondRequest(rejectBtn.getAttribute("data-req-reject"), false, rejectBtn);
      }
    });

    $("zmaUserBack").addEventListener("click", closeUserProfile);

    $("zmaUserCopyIdBtn").addEventListener("click", function () {
      copyCode(state.userProfileCode || "", $("zmaUserCopyIdBtn"));
    });

    $("zmaUserLikeBtn").addEventListener("click", function () {
      toggleUserLike($("zmaUserLikeBtn"));
    });

    $("zmaUserActions").addEventListener("click", function (event) {
      var btn = event.target.closest("[data-user-action]");
      if (!btn) return;
      var action = btn.getAttribute("data-user-action");
      var code = state.userProfileCode;
      if (!code) return;

      if (action === "message") {
        openChatWithUser(code);
        return;
      }
      if (action === "add") {
        btn.disabled = true;
        DB.sendFriendRequest(code).then(function (result) {
          var accepted = result && result.request_status === "accepted";
          toast(T(accepted ? "toast.friendAdded" : "toast.requestSent"));
          state.friends = null;
          refreshNotifCount(false);
          return DB.userProfile(code).then(renderUserProfile);
        }).catch(function (err) {
          console.error("[ZAKI] user add", err);
          btn.disabled = false;
          toast(T(err && String(err.message || "").indexOf("already_friends") !== -1 ? "people.friendAdded" : "people.sendError"));
        });
        return;
      }
      if (action === "remove") {
        openConfirm(T("user.removeConfirm", { name: $("zmaUserName").textContent }), T("common.delete"), function () {
          removeFriendNow(code);
        });
      }
    });

    var smallLogo = $("zmaSmallLogo");
    if (smallLogo) {
      smallLogo.addEventListener("click", function () {
        smallLogo.classList.remove("is-glow");
        void smallLogo.offsetWidth;
        smallLogo.classList.add("is-glow");
        setTimeout(function () { smallLogo.classList.remove("is-glow"); }, 420);
      });
    }

    dockButtons().forEach(function (btn) {
      btn.addEventListener("click", function () {
        pulseDock(btn);
        state.tab = btn.dataset.tab || "home";
        renderTab();
      });
    });

    if (el.langBtn) {
      el.langBtn.addEventListener("click", function () {
        el.langBtn.classList.remove("is-jelly");
        void el.langBtn.offsetWidth;
        el.langBtn.classList.add("is-jelly");
        setTimeout(function () { if (el.langBtn) el.langBtn.classList.remove("is-jelly"); }, 580);
        I.toggleLang();
        if (window.ZakiLoup) {
          try { ZakiLoup.refresh(); } catch (err) {}
        }
        if (state.step === "auth") renderAuth();
      });
    }

    $("zmaV01ProfileBack").addEventListener("click", closeProfile);

    $("zmaV01CopyIdBtn").addEventListener("click", function () {
      var btn = $("zmaV01CopyIdBtn");
      copyCode(state.profile ? state.profile.user_code : "", btn);
    });

    $("zmaV01LangBtn").addEventListener("click", function () {
      I.toggleLang();
      if (window.ZakiLoup) {
        try { ZakiLoup.refresh(); } catch (err) {}
      }
      openProfile();
      renderHeader();
      if (state.step === "app" && !state.room) renderTab();
    });

    $("zmaV01LogoutBtn").addEventListener("click", function () {
      openConfirm(T("profile.logoutConfirm"), T("profile.logoutYes"), doLogout);
    });

    $("zmaLogoutYes").addEventListener("click", function () {
      var cb = confirmCallback;
      closeConfirm();
      if (cb) cb();
    });

    $("zmaLogoutNo").addEventListener("click", closeConfirm);

    $("zmaLogoutConfirm").addEventListener("click", function (event) {
      if (event.target === $("zmaLogoutConfirm")) closeConfirm();
    });


  }

  /* ---------- وضع المعاينة السري (نسخة المتصفح فقط) ---------- */

  var PREVIEW_KEY = "zaki_preview";
  var DEV_CODE = "aaa888";
  var KEY_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="15" r="4"/><path d="m11 12 9-9"/><path d="m17 6 3 3"/><path d="m14 9 3 3"/></svg>';

  function isPreview() {
    try { return localStorage.getItem(PREVIEW_KEY) === "1"; }
    catch (err) { return !!state.preview; }
  }

  function setPreview(on) {
    state.preview = !!on;
    try {
      if (on) localStorage.setItem(PREVIEW_KEY, "1");
      else localStorage.removeItem(PREVIEW_KEY);
    } catch (err) {}
  }

  function removeDevGate() {
    var gate = $("zfDevBtn");
    if (gate) gate.remove();
  }

  function bindDevGate() {
    if (IS_NATIVE || isPreview() || $("zfDevBtn")) return;
    var btn = document.createElement("button");
    btn.type = "button";
    btn.id = "zfDevBtn";
    btn.className = "zf-dev-btn";
    btn.setAttribute("aria-label", T("dev.open"));
    btn.innerHTML = KEY_ICON;
    btn.addEventListener("click", openDevModal);
    document.body.appendChild(btn);
  }

  /* ---------- واجهة التحميل الرئيسية للموقع + وضع المعاينة ---------- */

  var siteBooted = false;

  function hideBootLoader() {
    var loader = $("loader");
    if (!loader) return;
    loader.classList.remove("is-landing");
    loader.classList.add("hidden");
    loader.setAttribute("aria-hidden", "true");
  }

  function ensurePreviewExit() {
    if (IS_NATIVE) return;
    var btn = $("zfPreviewExit");
    if (!btn) {
      btn = document.createElement("button");
      btn.type = "button";
      btn.id = "zfPreviewExit";
      btn.className = "zf-preview-exit";
      btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg><span></span>';
      btn.addEventListener("click", exitPreviewToLanding);
      document.body.appendChild(btn);
    }
    var label = T("preview.back");
    btn.querySelector("span").textContent = label;
    btn.setAttribute("aria-label", label);
    btn.hidden = false;
  }

  function hidePreviewExit() {
    var btn = $("zfPreviewExit");
    if (btn) btn.hidden = true;
  }

  /* واجهة الموقع الرئيسية: شعار Renzer + زر تحميل التطبيق (APK) */
  function renderWebDownload() {
    state.step = "download";
    hideBootLoader();
    hidePreviewExit();
    showFlow();
    el.topbar.style.display = "none";
    if (el.bottom) el.bottom.style.display = "none";

    var url = String(window.ZAKI_APK_URL || "").trim();
    var label = T("web.download", { app: brandName() });
    var dlIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></svg>';

    el.center.innerHTML =
      '<div class="zf-web-dl">' +
        logoHtml() +
        '<a class="zf-dl-btn" id="zfDlBtn" href="' + esc(url) + '" download="renzer.v1.1.apk" target="_blank" rel="noopener noreferrer" aria-label="' + esc(label) + '">' +
          dlIcon +
          '<span class="zf-dl-btn-label">' + esc(label) + '</span>' +
        '</a>' +
      '</div>';

    bindLogo();
    if (!IS_NATIVE && !isPreview()) bindDevGate();
    else removeDevGate();
  }

  function exitPreviewToLanding() {
    setPreview(false);
    closeDevModal();
    closeBroadcastComposer();
    if (window.ZakiCall) {
      try { ZakiCall.dispose(); } catch (err) {}
    }
    leaveRoom();
    if (window.RenzerIntro) {
      try { window.RenzerIntro.reset(); } catch (err) {}
    }
    document.querySelectorAll(".zc-screen.is-open, .zcs.is-open, .zma-sheet.is-open").forEach(function (node) {
      node.classList.remove("is-open");
    });
    if (el.appShell) el.appShell.classList.remove("is-open");
    renderWebDownload();
  }

  /* تسلسل الدخول: Intro ← Loading ← واجهة التطبيق/تسجيل الدخول */
  async function runEntrySequence(work) {
    if (window.RenzerIntro) {
      try { await window.RenzerIntro.show(); } catch (err) {}
    }
    if (window.RenzerLoad) window.RenzerLoad.show();
    var started = Date.now();
    try {
      if (work) await work();
    } catch (err) {
      console.error("[ZAKI] entry", err);
    }
    var remaining = 900 - (Date.now() - started);
    if (remaining > 0) await delay(remaining);
    if (window.RenzerLoad) window.RenzerLoad.hide();
  }

  async function enterSite() {
    hideBootLoader();
    removeDevGate();
    await runEntrySequence(async function () {
      if (!siteBooted) {
        siteBooted = true;
        await bootApp();
      } else if (state.session && (state.profile || readCachedProfile())) {
        if (!state.profile) state.profile = readCachedProfile();
        showApp();
      } else {
        renderAuth();
      }
    });
  }

  function closeDevModal() {
    var modal = $("zfDevModal");
    if (!modal) return;
    modal.classList.remove("is-open");
    modal.setAttribute("aria-hidden", "true");
  }

  function openDevModal() {
    unlockAudio();
    var modal = $("zfDevModal");

    if (!modal) {
      modal = document.createElement("div");
      modal.id = "zfDevModal";
      modal.className = "zma-confirm-backdrop zf-dev-modal";
      modal.setAttribute("aria-hidden", "true");
      modal.innerHTML = '<div class="zf-dev-box">' +
          '<div class="zf-dev-ic">' + KEY_ICON + '</div>' +
          '<h3 class="zf-dev-title" id="zfDevTitle"></h3>' +
          '<p class="zf-dev-desc" id="zfDevDesc"></p>' +
          '<form class="zf-dev-form" id="zfDevForm" novalidate>' +
            '<input id="zfDevInput" class="zf-dev-input" type="text" autocomplete="off" spellcheck="false" dir="ltr" maxlength="24" />' +
            '<div class="zf-dev-msg" id="zfDevMsg" role="status"></div>' +
            '<div class="zf-dev-actions">' +
              '<button type="button" class="zf-dev-cancel" id="zfDevCancel"></button>' +
              '<button type="submit" class="zf-dev-go" id="zfDevGo"></button>' +
            '</div>' +
          '</form>' +
          '<button type="button" class="zf-dev-exit" id="zfDevExit" hidden></button>' +
        '</div>';

      document.body.appendChild(modal);

      modal.addEventListener("click", function (event) {
        if (event.target === modal) closeDevModal();
      });

      $("zfDevCancel").addEventListener("click", closeDevModal);

      $("zfDevExit").addEventListener("click", function () {
        exitPreviewToLanding();
      });

      $("zfDevForm").addEventListener("submit", function (event) {
        event.preventDefault();
        var value = $("zfDevInput").value.trim().toLowerCase();
        if (value !== DEV_CODE) {
          $("zfDevMsg").textContent = T("dev.wrong");
          $("zfDevInput").classList.remove("is-shake");
          void $("zfDevInput").offsetWidth;
          $("zfDevInput").classList.add("is-shake");
          return;
        }
        setPreview(true);
        closeDevModal();
        removeDevGate();
        enterSite();
      });
    }

    var active = isPreview();
    $("zfDevTitle").textContent = T("dev.title");
    $("zfDevDesc").textContent = active ? T("dev.active") : T("dev.desc");
    $("zfDevInput").placeholder = T("dev.ph");
    $("zfDevCancel").textContent = T("dev.cancel");
    $("zfDevGo").textContent = T("dev.activate");
    $("zfDevExit").textContent = T("dev.exit");
    $("zfDevForm").hidden = active;
    $("zfDevExit").hidden = !active;
    $("zfDevMsg").textContent = "";
    $("zfDevInput").value = "";
    modal.classList.add("is-open");
    modal.setAttribute("aria-hidden", "false");
    if (!active) setTimeout(function () { $("zfDevInput").focus(); }, 140);
  }

  async function start() {
    el.flowRoot = $("zakiFlowRoot");
    el.appShell = $("zakiMainAppShell");
    if (!el.flowRoot || !el.appShell) return;

    watchInstallPrompt();

    el.topbar = $("zfTopbar");
    el.langBtn = $("zfLangBtn");
    el.center = $("zfCenter");
    el.avatar = $("zmaAvatar");
    el.body = $("zmaBody");

    if (!IS_NATIVE) bindDevGate();

    state.preview = isPreview();

    if (IS_NATIVE) {
      hideBootLoader();
      siteBooted = true;
      await runEntrySequence(function () { return bootApp(); });
    } else if (state.preview) {
      removeDevGate();
      hideBootLoader();
      siteBooted = true;
      await runEntrySequence(function () { return bootApp(); });
    } else {
      // واجهة الموقع الرئيسية: واجهة تحميل التطبيق مع مفتاح المعاينة في الأعلى.
      renderWebDownload();
    }
  }

  async function bootApp() {
    dockButtons().forEach(function (btn) {
      var label = T("nav." + (btn.dataset.tab || "home"));
      btn.setAttribute("aria-label", label);
      btn.title = label;
    });

    if (!DB) {
      el.topbar.style.display = "none";
      el.center.innerHTML = '<div class="zf-card"><h2 class="zf-title">' + esc(brandName()) + '</h2>' +
        '<p class="zf-desc">تعذر الاتصال بقاعدة البيانات. راجع js/config.js</p></div>';
      return;
    }

    if (!state.globalBound) {
      bindGlobal();
      state.globalBound = true;
    }

    try {
      // قراءة الجلسة محليًا أولًا: لا تعتمد على الشبكة ولا تُعلّق الإقلاع.
      var session = await withTimeout(DB.getSession(), 3000, null);

      if (session) {
        state.session = session;
        var cached = readCachedProfile();

        if (cached) {
          // دخول فوري من النسخة المحلية، ثم تحديث الملف الشخصي في الخلفية.
          state.profile = cached;
          showApp();
          loadProfileWithRetry().then(function (fresh) {
            if (!fresh) return;
            state.profile = fresh;
            cacheProfile(fresh);
            if (state.step === "app") renderHeader();
          });
        } else {
          var profile = await loadProfileWithRetry();
          if (!profile) {
            // لا نسجّل الخروج عند فشل الشبكة: نُكمل بملف شخصي مؤقت.
            profile = { display_name: "", username: "", user_code: "" };
          }
          state.profile = profile;
          showApp();
        }
      } else {
        renderAuth();
      }
    } catch (err) {
      console.error("[ZAKI] boot", err);
      var fallback = readCachedProfile();
      if (fallback) {
        state.profile = fallback;
        showApp();
      } else {
        renderAuth();
      }
    }

    if (state.authBound) return;
    state.authBound = true;

    DB.onAuthChange(function (event, session) {
      if (event === "SIGNED_OUT") {
        if (window.ZakiCall) {
          try { ZakiCall.dispose(); } catch (err) {}
        }
        state.session = null;
        state.profile = null;
        state.friends = null;
        clearCachedProfile();
        leaveRoom();
        stopIncomingWatch();
        el.appShell.classList.remove("is-open");
        if (state.step === "app") renderAuth();
      } else if (event === "TOKEN_REFRESHED" && session) {
        state.session = session;
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
