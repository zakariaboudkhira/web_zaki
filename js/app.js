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

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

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
    authDraft: null
  };

  var el = {};

  /* ---------- أدوات ---------- */

  function displayName() {
    if (!state.profile) return "Z";
    return state.profile.display_name || state.profile.username || "Z";
  }

  function initials() {
    return (displayName().trim().charAt(0) || "Z").toUpperCase();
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
    var btn = $("zfSubmitBtn");
    if (!btn) return;
    btn.disabled = busy;
    if (busy) {
      btn.dataset.label = btn.textContent;
      btn.textContent = label || T("common.loading");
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
    el.langBtn.innerHTML = '<img src="' + (I.getLang() === "ar" ? "ar.png" : "en.png") + '" alt="language" />';
  }

  function logoHtml() {
    return '<div class="zf-logo-box">' +
      '<img src="logo.png" alt="ZAKI" class="zf-logo-img" id="zfLogoImg" />' +
      '<span class="zf-logo-fallback" id="zfLogoFallback">ZAKI</span>' +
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
    el.bottom.style.display = "none";
    renderLangBtn();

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
      if (!profile) {
        await DB.signOut();
        state.session = null;
        setBusy(false);
        return setMsg(T("error.generic"), true);
      }

      state.profile = profile;
      setBusy(false);

      if (profile.onboarding_done) showApp();
      else showLangStep();
    } catch (err) {
      console.error("[ZAKI auth]", err);
      setBusy(false);
      setMsg(mapError(err), true);
    }
  }

  async function loadProfileWithRetry() {
    for (var i = 0; i < 6; i++) {
      try {
        var profile = await DB.getMyProfile();
        if (profile) return profile;
      } catch (err) {
        console.warn("[ZAKI] profile retry", err);
      }
      await delay(400);
    }
    return null;
  }

  /* ---------- اختيار اللغة والرسائل التعريفية ---------- */

  function showLangStep() {
    state.step = "lang";
    showFlow();
    el.topbar.style.display = "none";
    el.bottom.style.display = "flex";
    el.dots.style.display = "none";

    el.center.innerHTML = '<div class="zf-lang-step">' +
      logoHtml() +
      '<p class="zf-lang-step-msg">' + esc(T("onboarding.chooseLang")) + '</p>' +
      '<button type="button" class="zf-lang-hero-btn" id="zfHeroLangBtn" aria-label="Language">' +
        '<img src="' + (I.getLang() === "ar" ? "ar.png" : "en.png") + '" alt="language" />' +
      '</button>' +
      '</div>';

    bindLogo();

    $("zfHeroLangBtn").addEventListener("click", function () {
      I.toggleLang();
      renderLangBtn();
      showLangStep();
    });

    el.backBtn.textContent = T("common.back");
    el.backBtn.disabled = true;
    el.backBtn.onclick = null;
    el.nextBtn.textContent = T("common.next");
    el.nextBtn.onclick = function () {
      state.step = "slides";
      state.slide = 0;
      renderSlide();
    };
  }

  function renderSlide() {
    state.step = "slides";
    showFlow();
    el.topbar.style.display = "flex";
    el.bottom.style.display = "flex";
    el.dots.style.display = "flex";
    renderLangBtn();

    var slides = T("onboarding.slides");
    if (!Array.isArray(slides)) slides = [];
    var slide = slides[state.slide] || slides[0] || { title: "", desc: "" };

    el.center.innerHTML = logoHtml() +
      '<div class="zf-card zf-anim-next">' +
        '<h2 class="zf-title">' + esc(slide.title) + '</h2>' +
        '<p class="zf-desc">' + esc(slide.desc) + '</p>' +
      '</div>';

    bindLogo();

    el.backBtn.textContent = T("common.back");
    el.backBtn.disabled = state.slide === 0;
    el.backBtn.onclick = function () {
      if (state.slide > 0) {
        state.slide -= 1;
        renderSlide();
      }
    };

    var last = state.slide === slides.length - 1;
    el.nextBtn.textContent = last ? T("common.done") : T("common.next");
    el.nextBtn.onclick = function () {
      if (last) finishOnboarding();
      else {
        state.slide += 1;
        renderSlide();
      }
    };

    Array.prototype.forEach.call(el.dots.children, function (dot, index) {
      dot.classList.toggle("is-active", index === state.slide);
    });
  }

  async function finishOnboarding() {
    try {
      state.profile = await DB.updateMyProfile({ onboarding_done: true });
    } catch (err) {
      console.warn("[ZAKI] onboarding save failed", err);
      state.profile = state.profile || {};
      state.profile.onboarding_done = true;
    }
    showApp();
  }

  /* ---------- التطبيق الرئيسي ---------- */

  function showApp() {
    state.step = "app";
    el.flowRoot.style.display = "none";
    el.appShell.classList.add("is-open");
    renderHeader();
    renderTab();
  }

  function dockButtons() {
    return Array.prototype.slice.call(document.querySelectorAll(".zma-dock-btn"));
  }

  function renderHeader() {
    el.avatar.textContent = initials();
    dockButtons().forEach(function (btn) {
      btn.classList.toggle("is-active", btn.dataset.tab === state.tab);
    });
    document.documentElement.dir = I.getLang() === "ar" ? "rtl" : "ltr";
  }

  function leaveRoom() {
    if (state.channel) {
      try { DB.client.removeChannel(state.channel); } catch (err) {}
      state.channel = null;
    }
    state.room = null;
    state.roomFriend = null;
  }

  function renderTab() {
    dockButtons().forEach(function (btn) {
      btn.classList.toggle("is-active", btn.dataset.tab === state.tab);
    });
    leaveRoom();

    if (state.tab === "chat") return renderChatList();
    if (state.tab === "people") return renderPeople();
    if (state.tab === "play") return renderPlay();
    return renderHome();
  }

  function loadingHtml() {
    return '<div class="zma-view"><div class="zma-loading">' + esc(T("common.loading")) + '</div></div>';
  }

  /* ---------- الرئيسية ---------- */

  function renderHome() {
    var name = displayName();
    var code = state.profile ? state.profile.user_code : "";

    el.body.innerHTML = '<div class="zma-view">' +
      '<div class="zma-hello">' +
        '<div class="zma-hello-av">' + esc(initials()) + '</div>' +
        '<h2 class="zma-hello-title">' + esc(T("home.welcome", { name: name })) + '</h2>' +
        '<p class="zma-hello-sub">@' + esc(state.profile ? state.profile.username : "") + '</p>' +
      '</div>' +
      '<div class="zma-id-card">' +
        '<div class="zma-id-label">' + esc(T("home.yourId")) + '</div>' +
        '<div class="zma-id-value" id="zmaHomeId" dir="ltr">' + esc(code) + '</div>' +
        '<button type="button" class="zma-id-copy" id="zmaHomeCopyBtn">' + esc(T("common.copy")) + '</button>' +
      '</div>' +
      '<div class="zma-stats" id="zmaHomeStats">' +
        '<div class="zma-stat"><span class="zma-stat-num">…</span><span class="zma-stat-label">' + esc(T("home.friendsCount")) + '</span></div>' +
      '</div>' +
      '<p class="zma-home-hint">' + esc(T("home.hint")) + '</p>' +
      '</div>';

    var copyBtn = $("zmaHomeCopyBtn");
    if (copyBtn) copyBtn.addEventListener("click", function () { copyCode(code, copyBtn); });
    refreshHomeStats();
  }

  async function refreshHomeStats() {
    try {
      var friends = await DB.myFriends();
      state.friends = friends;
      var stats = $("zmaHomeStats");
      if (stats) {
        stats.innerHTML = '<div class="zma-stat"><span class="zma-stat-num">' + friends.length + '</span>' +
          '<span class="zma-stat-label">' + esc(T("home.friendsCount")) + '</span></div>';
      }
    } catch (err) {
      console.warn("[ZAKI] stats", err);
    }
  }

  function copyCode(code, btn) {
    if (!code) return;
    var original = btn.textContent;
    var done = function () {
      btn.textContent = T("common.copied");
      setTimeout(function () { btn.textContent = original; }, 1300);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).then(done).catch(done);
    } else {
      done();
    }
  }

  /* ---------- الشات ---------- */

  async function renderChatList() {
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
          return '<button type="button" class="zma-row" data-friend-code="' + esc(friend.user_code) + '">' +
            '<span class="zma-row-av">' + esc((friend.display_name || friend.username || "?").trim().charAt(0).toUpperCase()) + '</span>' +
            '<span class="zma-row-info">' +
              '<span class="zma-row-name">' + esc(friend.display_name) + '</span>' +
              '<span class="zma-row-sub">@' + esc(friend.username) + ' · ' + esc(friend.user_code) + '</span>' +
            '</span>' +
            '<span class="zma-row-action">' + esc(T("chat.start")) + '</span>' +
          '</button>';
        }).join("") +
      '</div>' +
      '</div>';

    $("zmaChatList").addEventListener("click", function (event) {
      var row = event.target.closest("[data-friend-code]");
      if (!row) return;
      openChat(row.getAttribute("data-friend-code"));
    });
  }

  async function openChat(friendCode) {
    var friend = (state.friends || []).filter(function (f) { return f.user_code === friendCode; })[0] || null;
    state.roomFriend = friend || { user_code: friendCode, display_name: friendCode, username: "" };

    el.body.innerHTML = loadingHtml();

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
  }

  async function renderChatRoom() {
    var friend = state.roomFriend;

    el.body.innerHTML = '<div class="zma-view zma-chat-view">' +
      '<div class="zma-chat-top">' +
        '<button type="button" class="zma-icon-btn" id="zmaChatBack" aria-label="' + esc(T("common.back")) + '">‹</button>' +
        '<div class="zma-chat-who">' +
          '<span class="zma-row-av">' + esc((friend.display_name || "?").trim().charAt(0).toUpperCase()) + '</span>' +
          '<span class="zma-row-info"><span class="zma-row-name">' + esc(friend.display_name) + '</span>' +
          '<span class="zma-row-sub">@' + esc(friend.username) + '</span></span>' +
        '</div>' +
      '</div>' +
      '<div class="zma-messages" id="zmaMessages"><div class="zma-loading">' + esc(T("common.loading")) + '</div></div>' +
      '<form class="zma-composer" id="zmaComposer">' +
        '<input type="text" id="zmaMessageInput" class="zma-composer-input" maxlength="2000" autocomplete="off" placeholder="' + esc(T("chat.placeholder")) + '" />' +
        '<button type="submit" class="zma-send-btn">' + esc(T("chat.send")) + '</button>' +
      '</form>' +
      '</div>';

    $("zmaChatBack").addEventListener("click", function () { renderChatList(); });

    try {
      var messages = await DB.roomMessages(state.room.id, 60);
      paintMessages(messages);
    } catch (err) {
      console.error("[ZAKI] messages", err);
      var box = $("zmaMessages");
      if (box) box.innerHTML = '<div class="zma-empty">' + esc(T("chat.loadError")) + '</div>';
    }

    $("zmaComposer").addEventListener("submit", async function (event) {
      event.preventDefault();
      var input = $("zmaMessageInput");
      var text = input.value.trim();
      if (!text) return;
      input.value = "";
      try {
        var sent = await DB.sendMessage(state.room.id, text);
        appendMessage(sent, true);
      } catch (err) {
        console.error("[ZAKI] send", err);
        input.value = text;
      }
    });

    if (state.channel) {
      try { DB.client.removeChannel(state.channel); } catch (err) {}
      state.channel = null;
    }
    state.channel = DB.subscribeToRoom(state.room.id, function (message) {
      appendMessage(message, false);
    });
  }

  function messageHtml(message) {
    var mine = state.session && message.sender_id === state.session.user.id;
    var time = "";
    try {
      time = new Date(message.created_at).toLocaleTimeString(I.getLang() === "ar" ? "ar" : "en", { hour: "2-digit", minute: "2-digit" });
    } catch (err) {}
    return '<div class="zma-bubble ' + (mine ? "is-mine" : "") + '" data-message-id="' + esc(message.id) + '">' +
      '<div class="zma-bubble-text">' + esc(message.body) + '</div>' +
      '<div class="zma-bubble-time">' + esc(time) + '</div>' +
      '</div>';
  }

  function paintMessages(messages) {
    var box = $("zmaMessages");
    if (!box) return;
    if (!messages.length) {
      box.innerHTML = '<div class="zma-empty">' + esc(T("chat.noMessages")) + '</div>';
      return;
    }
    box.innerHTML = messages.map(messageHtml).join("");
    box.scrollTop = box.scrollHeight;
  }

  function appendMessage(message, fromMe) {
    var box = $("zmaMessages");
    if (!box) return;
    if (box.querySelector('[data-message-id="' + message.id + '"]')) return;

    var empty = box.querySelector(".zma-empty");
    if (empty) empty.remove();

    box.insertAdjacentHTML("beforeend", messageHtml(message));
    box.scrollTop = box.scrollHeight;
  }

  /* ---------- الأصدقاء ---------- */

  function renderPeople() {
    el.body.innerHTML = '<div class="zma-view">' +
      '<h2 class="zma-view-title">' + esc(T("people.title")) + '</h2>' +
      '<p class="zma-view-sub">' + esc(T("people.note")) + '</p>' +
      '<div class="zma-search-card">' +
        '<input type="text" id="zmaUserSearch" class="zma-search-input" maxlength="24" autocomplete="off" placeholder="' + esc(T("people.searchPh")) + '" />' +
        '<div class="zma-search-status" id="zmaSearchStatus"></div>' +
        '<div class="zma-search-results" id="zmaSearchResults"></div>' +
      '</div>' +
      '<h3 class="zma-list-title">' + esc(T("people.listTitle")) + '</h3>' +
      '<div class="zma-list" id="zmaFriendsList"><div class="zma-loading">' + esc(T("common.loading")) + '</div></div>' +
      '</div>';

    var input = $("zmaUserSearch");
    var timer = null;
    input.addEventListener("input", function () {
      clearTimeout(timer);
      var query = input.value.trim();
      if (!query) {
        $("zmaSearchResults").innerHTML = "";
        $("zmaSearchStatus").textContent = "";
        return;
      }
      timer = setTimeout(function () { runSearch(query); }, 350);
    });

    loadFriendsInto("zmaFriendsList");
  }

  function friendRowHtml(friend) {
    return '<button type="button" class="zma-row" data-open-friend="' + esc(friend.user_code) + '">' +
      '<span class="zma-row-av">' + esc((friend.display_name || friend.username || "?").trim().charAt(0).toUpperCase()) + '</span>' +
      '<span class="zma-row-info"><span class="zma-row-name">' + esc(friend.display_name) + '</span>' +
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

    status.textContent = T("common.loading");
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
        return '<div class="zma-search-row">' +
          '<span class="zma-row-av">' + esc((user.display_name || user.username || "?").trim().charAt(0).toUpperCase()) + '</span>' +
          '<span class="zma-row-info"><span class="zma-row-name">' + esc(user.display_name) + '</span>' +
          '<span class="zma-row-sub">@' + esc(user.username) + ' · ' + esc(user.user_code) + '</span></span>' +
          (isMe || isFriend
            ? '<span class="zma-chip">' + esc(action) + '</span>'
            : '<button type="button" class="zma-add-btn" data-add-index="' + index + '">' + esc(action) + '</button>') +
          '</div>';
      }).join("");

      resultsBox.onclick = async function (event) {
        var btn = event.target.closest("[data-add-index]");
        if (!btn) return;
        var user = users[Number(btn.getAttribute("data-add-index"))];
        if (!user) return;
        btn.disabled = true;
        btn.textContent = T("people.adding");
        try {
          await DB.addFriendByCode(user.user_code);
          btn.textContent = T("people.added");
          btn.classList.add("is-done");
          await loadFriendsInto("zmaFriendsList");
        } catch (err) {
          console.error("[ZAKI] add friend", err);
          btn.disabled = false;
          btn.textContent = T("people.add");
          status.textContent = T("people.addError");
        }
      };
    } catch (err) {
      console.error("[ZAKI] search", err);
      status.textContent = T("people.searchError");
    }
  }

  /* ---------- اللعب ---------- */

  function renderPlay() {
    // يبقى التبويب الثالث فارغًا تمامًا
    el.body.innerHTML = '<div class="zma-view"></div>';
  }

  /* ---------- الملف الشخصي ---------- */

  function openProfile() {
    if (!state.profile) return;
    var modal = $("zmaV01ProfileModal");
    if (!modal) return;

    $("zmaV01ProfileTitle").textContent = T("profile.title");
    $("zmaV01ProfileBack").textContent = T("common.back");
    $("zmaV01ProfileAv").textContent = initials();
    $("zmaV01ProfileName").textContent = displayName();
    $("zmaV01ProfileUser").textContent = "@" + (state.profile.username || "");
    $("zmaV01ProfileId").textContent = "ID: " + (state.profile.user_code || "");
    $("zmaV01CopyIdBtn").textContent = T("common.copy");
    $("zmaV01LangBtn").textContent = T("profile.language") + ": " + (I.getLang() === "ar" ? "العربية" : "English");
    $("zmaV01LogoutBtn").textContent = T("profile.logout");

    modal.classList.add("is-open");
    modal.setAttribute("aria-hidden", "false");
  }

  function closeProfile() {
    var modal = $("zmaV01ProfileModal");
    if (!modal) return;
    modal.classList.remove("is-open");
    modal.setAttribute("aria-hidden", "true");
  }

  function openLogout() {
    var modal = $("zmaLogoutModal");
    if (!modal) return;
    $("zmaFloatText").textContent = T("profile.logoutConfirm");
    $("zmaConfirmYes").textContent = T("profile.logoutYes");
    $("zmaConfirmNo").textContent = T("profile.logoutNo");
    modal.style.display = "flex";
  }

  function closeLogout() {
    var modal = $("zmaLogoutModal");
    if (modal) modal.style.display = "none";
  }

  async function doLogout() {
    closeLogout();
    closeProfile();
    try {
      await DB.signOut();
    } catch (err) {
      console.warn("[ZAKI] signout", err);
    }
    state.session = null;
    state.profile = null;
    state.friends = null;
    leaveRoom();
    state.tab = "home";
    state.authMode = "login";
    el.appShell.classList.remove("is-open");
    renderAuth();
  }

  /* ---------- الأحداث العامة ---------- */

  function bindGlobal() {
    el.avatar.addEventListener("click", openProfile);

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
        state.tab = btn.dataset.tab || "home";
        renderTab();
      });
    });

    if (el.langBtn) {
      el.langBtn.addEventListener("click", function () {
        I.toggleLang();
        if (state.step === "auth") renderAuth();
        else if (state.step === "lang") showLangStep();
        else if (state.step === "slides") renderSlide();
      });
    }

    $("zmaV01ProfileBack").addEventListener("click", closeProfile);

    $("zmaV01CopyIdBtn").addEventListener("click", function () {
      var btn = $("zmaV01CopyIdBtn");
      copyCode(state.profile ? state.profile.user_code : "", btn);
    });

    $("zmaV01LangBtn").addEventListener("click", function () {
      I.toggleLang();
      openProfile();
      renderHeader();
      if (state.step === "app") renderTab();
    });

    $("zmaV01LogoutBtn").addEventListener("click", openLogout);

    $("zmaConfirmNo").addEventListener("click", closeLogout);
    $("zmaConfirmYes").addEventListener("click", doLogout);

    el.logoutModal.addEventListener("click", function (event) {
      if (event.target === el.logoutModal) closeLogout();
    });

    var profileModal = $("zmaV01ProfileModal");
    if (profileModal) {
      profileModal.addEventListener("click", function (event) {
        if (event.target === profileModal) closeProfile();
      });
    }
  }

  async function start() {
    el.flowRoot = $("zakiFlowRoot");
    el.appShell = $("zakiMainAppShell");
    if (!el.flowRoot || !el.appShell) return;

    el.topbar = $("zfTopbar");
    el.langBtn = $("zfLangBtn");
    el.center = $("zfCenter");
    el.bottom = $("zfBottom");
    el.backBtn = $("zfBackBtn");
    el.nextBtn = $("zfNextBtn");
    el.dots = $("zfDots");
    el.avatar = $("zmaAvatar");
    el.body = $("zmaBody");
    el.logoutModal = $("zmaLogoutModal");

    dockButtons().forEach(function (btn) {
      var label = T("nav." + (btn.dataset.tab || "home"));
      btn.setAttribute("aria-label", label);
      btn.title = label;
    });

    if (!DB) {
      el.topbar.style.display = "none";
      el.bottom.style.display = "none";
      el.center.innerHTML = '<div class="zf-card"><h2 class="zf-title">ZAKI</h2>' +
        '<p class="zf-desc">تعذر الاتصال بقاعدة البيانات. راجع js/config.js</p></div>';
      return;
    }

    bindGlobal();

    try {
      var session = await DB.getSession();
      if (session) {
        state.session = session;
        var profile = await loadProfileWithRetry();
        if (profile) {
          state.profile = profile;
          if (profile.onboarding_done) showApp();
          else showLangStep();
        } else {
          await DB.signOut();
          renderAuth();
        }
      } else {
        renderAuth();
      }
    } catch (err) {
      console.error("[ZAKI] boot", err);
      renderAuth();
    }

    DB.onAuthChange(function (event, session) {
      if (event === "SIGNED_OUT") {
        state.session = null;
        state.profile = null;
        state.friends = null;
        leaveRoom();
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
