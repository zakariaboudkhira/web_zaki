/* ============================================================
   RENZER · LOUP-GAROU
   ------------------------------------------------------------
   واجهة اللعب الكاملة + غرف + مزامنة مع Supabase RPC.
   كل منطق اللعبة (الأدوار، المراحل، التصويت، الاستبعاد) على السيرفر
   داخل supabase/migration_v7.sql، والعميل لا يستلم إلا حالته الآمنة.
   الصوت: WebRTC mesh عبر Supabase Broadcast مع عزل حسب مرحلة السيرفر.
   ============================================================ */
(function () {
  "use strict";

  var PROFILE_KEY = "renzer_loup_profile_v1";
  var SESSION_KEY = "renzer_loup_session_v1";
  var MUSIC_KEY = "renzer_loup_music_v1";
  var DEFAULT_AVATAR = "loupgarou/avatars/01.png";
  var AVATAR_RE = /^loupgarou\/avatars\/(0[1-9]|1[0-8])\.png$/;

  /* ---------- أدوات ---------- */

  function $(id) { return document.getElementById(id); }

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function t(key, vars) {
    try {
      if (window.ZakiI18n && typeof window.ZakiI18n.t === "function") {
        var value = window.ZakiI18n.t(key, vars);
        if (typeof value === "string" && value) return value;
      }
    } catch (err) {}
    return key;
  }

  function arrHas(list, id) {
    if (!Array.isArray(list)) return false;
    var target = String(id || "");
    for (var i = 0; i < list.length; i++) {
      if (String(list[i]) === target) return true;
    }
    return false;
  }

  function maxId(list) {
    var max = 0;
    (list || []).forEach(function (item) {
      var n = Number(item && item.id);
      if (n > max) max = n;
    });
    return max;
  }

  function secondsLeft(iso) {
    if (!iso) return null;
    var end = Date.parse(iso);
    if (!isFinite(end)) return null;
    var now = Date.now() + S.clockOffset;
    return Math.max(0, Math.ceil((end - now) / 1000));
  }

  function fmtClock(seconds) {
    if (seconds == null) return "--";
    var total = Math.max(0, Math.floor(seconds));
    var mins = Math.floor(total / 60);
    var secs = total % 60;
    return mins + ":" + (secs < 10 ? "0" : "") + secs;
  }

  function delay(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  function copyText(value) {
    var text = String(value == null ? "" : value);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () {
        return fallbackCopy(text);
      });
    }
    return Promise.resolve(fallbackCopy(text));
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

  /* ---------- أيقونات ---------- */

  var ICON = {
    gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 8.9 19.3a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.7 15a1.7 1.7 0 0 0-1.56-1.03H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.7 8.9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.7a1.7 1.7 0 0 0 1.03-1.56V3a2 2 0 1 1 4 0v.09A1.7 1.7 0 0 0 15 4.7a1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.3 9v.09A1.7 1.7 0 0 0 20.86 10H21a2 2 0 1 1 0 4h-.09A1.7 1.7 0 0 0 19.4 15Z"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>',
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="#ffd24a" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.4" fill="#ffd24a" stroke="none"/><path d="M12 2.2v2.1M12 19.7v2.1M2.2 12h2.1M19.7 12h2.1M5.1 5.1l1.5 1.5M17.4 17.4l1.5 1.5M18.9 5.1l-1.5 1.5M6.6 17.4l-1.5 1.5"/></svg>',
    moon: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20.4 14.6A8.7 8.7 0 0 1 9.4 3.6a8.8 8.8 0 1 0 11 11Z" fill="#f8fafc"/></svg>',
    chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
    mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0"/><path d="M12 17v4"/><path d="M8 21h8"/></svg>',
    micOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0"/><path d="M12 17v4"/><path d="M8 21h8"/><path d="m3 3 18 18"/></svg>',
    crown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 7 4.5 4L12 4l4.5 7L21 7l-2 11H5Z"/><path d="M5 21h14"/></svg>',
    offline: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18"/><path d="M8.5 16.4a5 5 0 0 1 7 0"/><path d="M5 12.9a10 10 0 0 1 3.2-2.2"/><path d="M15.8 10.7A10 10 0 0 1 19 12.9"/><path d="M2 9.3A15 15 0 0 1 7.1 6.2"/><path d="M16.9 6.2A15 15 0 0 1 22 9.3"/><circle cx="12" cy="20" r="1" fill="currentColor" stroke="none"/></svg>',
    wolf: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4l3.5 3.5L12 6l4.5 1.5L20 4l-1.5 7.5A7 7 0 0 1 12 20a7 7 0 0 1-6.5-8.5Z"/><path d="M9.5 11.5h.01M14.5 11.5h.01"/><path d="M10 16l2-1 2 1"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M15 5.5A2.5 2.5 0 0 0 12.5 3H6.5A2.5 2.5 0 0 0 4 5.5v6A2.5 2.5 0 0 0 6.5 14"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    minimize: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 14h6v6"/><path d="M20 10h-6V4"/><path d="m14 10 7-7"/><path d="m3 21 7-7"/></svg>',
    music: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>',
    leave: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/></svg>',
    send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>',
    trophy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 21h8"/><path d="M12 17v4"/><path d="M7 4h10v6a5 5 0 0 1-10 0Z"/><path d="M7 6H4v2a4 4 0 0 0 4 4"/><path d="M17 6h3v2a4 4 0 0 1-4 4"/></svg>',
    users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>'
  };

  var ROLE_EXT = [".jpg", ".jpeg", ".png", ".webp"];

  var ERR_MAP = {
    not_authenticated: "loup.errAuth",
    invalid_name: "loup.errName",
    invalid_password: "loup.errPassword",
    invalid_players: "loup.errGeneric",
    invalid_wolves: "loup.errGeneric",
    code_generation_failed: "loup.errGeneric",
    room_not_found: "loup.errNotFound",
    bad_password: "loup.errBadPassword",
    room_full: "loup.errFull",
    room_in_progress: "loup.errInProgress",
    invalid_phase: "loup.errPhase",
    invalid_target: "loup.errTarget",
    dead_cannot_vote: "loup.errDeadVote",
    dead_cannot_act: "loup.errDeadAct",
    potion_used: "loup.errPotion",
    invalid_action: "loup.errAction",
    not_in_room: "loup.errNotInRoom",
    not_host: "loup.notHost",
    not_enough_players: "loup.notEnoughPlayers",
    empty_message: "loup.errEmptyMsg",
    game_ended: "loup.errEnded",
    muted_by_phase: "loup.mutedByPhase",
    already_acted: "loup.errAlreadyActed",
    silenced: "loup.silenced",
    not_wolf_leader: "loup.errNotLeader",
    no_role: "loup.errAction",
    "could not find the function": "loup.errNotReady",
    "schema cache": "loup.errNotReady",
    "does not exist": "loup.errNotReady"
  };

  /* ---------- الحالة ---------- */

  var S = {
    inited: false,
    root: null,
    screen: null,
    modalHost: null,
    pill: null,
    toastLayer: null,
    audioSink: null,
    open: false,
    view: null,
    minimized: false,
    roomId: null,
    state: null,
    clockOffset: 0,
    lastEventId: 0,
    lastPhaseKey: "",
    lastSig: "",
    lastMicSync: 0,
    micSyncing: false,
    pollTimer: null,
    polling: false,
    busy: false,
    settingsOpen: false,
    confirmLeave: false,
    confirmCloseRoom: false,
    chatOpen: false,
    chatDraft: "",
    roleAbilityOpen: false,
    witcherMode: null,
    seerShown: "",
    seerResult: null,
    confirmBusy: false,
    leaving: false,
    silenceMode: false,
    infectMode: false,
    sandbox: false,
    sandboxModel: null,
    sandboxSaved: null,
    draft: {
      createName: "",
      createPass: "",
      createPlayers: 6,
      createWolves: 1,
      joinCode: "",
      joinPass: ""
    },
    roleSrcCache: {},
    lastTransmit: null,
    micWanted: false,
    micStream: null,
    micTrack: null,
    micRequesting: false,
    audioCtx: null,
    analysers: {},
    speaking: {},
    speakingTimer: null,
    voiceChannel: null,
    voiceReady: false,
    peers: {},
    desired: {},
    remoteStreams: {},
    audioEls: {},
    earlyIce: {},
    musicOn: true,
    musicCtx: null,
    musicTimer: null,
    musicNodes: [],
    gridScroll: 0,
    chatFocus: false,
    lastOfflineToast: 0,
    toastCount: 0
  };

  try {
    var musicPref = localStorage.getItem(MUSIC_KEY);
    if (musicPref === "0") S.musicOn = false;
  } catch (err) {}

  /* ---------- الملف الشخصي ---------- */

  function readProfile() {
    var raw = null;
    try { raw = localStorage.getItem(PROFILE_KEY); } catch (err) {}
    var obj = null;
    try { obj = raw ? JSON.parse(raw) : null; } catch (err) {}
    var name = obj && typeof obj.name === "string" ? obj.name.replace(/\s+/g, " ").trim().slice(0, 20) : "";
    var gender = obj && obj.gender === "female" ? "female" : "male";
    var image = obj && typeof obj.image === "string" && AVATAR_RE.test(obj.image) ? obj.image : DEFAULT_AVATAR;
    return {
      name: name || t("loup.defaultName"),
      gender: gender,
      avatar: image
    };
  }

  function myId() {
    return S.state && S.state.me ? String(S.state.me.user_id) : "";
  }

  function playerById(uid) {
    if (!S.state) return null;
    var target = String(uid || "");
    var list = S.state.players || [];
    for (var i = 0; i < list.length; i++) {
      if (String(list[i].user_id) === target) return list[i];
    }
    return null;
  }

  function playerName(uid) {
    var player = playerById(uid);
    return player ? player.name : "";
  }

  /* ---------- أدوار وصور ---------- */

  function isWolfRole(role) {
    return role === "wolf" || role === "whitewolf" || role === "blackwolf";
  }

  function roleCandidates(role, gender) {
    var g = gender === "female" ? "female" : "male";
    var other = g === "female" ? "male" : "female";
    var list = [];
    function add(path) {
      if (list.indexOf(path) === -1) list.push(path);
    }
    if (role === "wolf" || role === "whitewolf" || role === "blackwolf") {
      ROLE_EXT.forEach(function (ext) { add("loupgarou/" + role + ext); });
      if (role === "wolf") {
        ROLE_EXT.forEach(function (ext) { add("loupgarou/wolf" + g + ext); });
        ROLE_EXT.forEach(function (ext) { add("loupgarou/wolf" + other + ext); });
        add("loupgarou/wolf-fallback.svg");
      } else {
        add("loupgarou/" + role + g + ".jpg");
        add("loupgarou/" + role + other + ".jpg");
        add("loupgarou/loupgarou.jpg");
      }
      return list;
    }
    ROLE_EXT.forEach(function (ext) { add("loupgarou/" + role + g + ext); });
    ROLE_EXT.forEach(function (ext) { add("loupgarou/" + role + ext); });
    ROLE_EXT.forEach(function (ext) { add("loupgarou/" + role + other + ext); });
    add("loupgarou/loupgarou.jpg");
    return list;
  }

  function roleImgHtml(role, gender, cls) {
    if (!role) return "";
    var key = role + "|" + gender;
    var list = roleCandidates(role, gender);
    var index = 0;
    if (S.roleSrcCache[key]) {
      var cached = list.indexOf(S.roleSrcCache[key]);
      if (cached >= 0) index = cached;
    }
    return '<img class="' + esc(cls || "") + '" src="' + esc(list[index]) + '" data-loup-role-img="1" data-role="' + esc(role) + '" data-gender="' + esc(gender) + '" data-cand-idx="' + index + '" alt="" draggable="false" />';
  }

  function onRoleImageError(img) {
    if (!img || img.tagName !== "IMG" || !img.hasAttribute("data-loup-role-img")) return;
    var role = img.getAttribute("data-role");
    var gender = img.getAttribute("data-gender");
    var list = roleCandidates(role, gender);
    var index = Number(img.getAttribute("data-cand-idx") || 0);
    if (!isFinite(index)) index = 0;
    if (index + 1 < list.length) {
      img.setAttribute("data-cand-idx", String(index + 1));
      img.src = list[index + 1];
    } else {
      img.style.visibility = "hidden";
    }
  }

  function onRoleImageLoad(img) {
    if (!img || img.tagName !== "IMG" || !img.hasAttribute("data-loup-role-img")) return;
    var role = img.getAttribute("data-role");
    var gender = img.getAttribute("data-gender");
    if (role && img.src) S.roleSrcCache[role + "|" + gender] = img.getAttribute("src") || "";
  }

  /* ---------- DOM ---------- */

  function ensureDom() {
    if (S.root) return;
    var root = document.createElement("section");
    root.id = "zmaLoupRoom";
    root.className = "loup-room";
    root.setAttribute("aria-hidden", "true");
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-modal", "true");
    root.setAttribute("aria-label", t("loup.title"));
    root.innerHTML =
      '<div class="loup-screen" id="loupScreen"></div>' +
      '<div class="loup-modal-host" id="loupModalHost"></div>';
    document.body.appendChild(root);

    var pill = $("zmaLoupReturn");
    if (!pill) {
      pill = document.createElement("button");
      pill.type = "button";
      pill.id = "zmaLoupReturn";
      var actions = document.querySelector(".zma-head-actions");
      var bell = $("zmaBellBtn");
      if (actions && bell) actions.insertBefore(pill, bell);
      else if (actions) actions.appendChild(pill);
      else document.body.appendChild(pill);
    }
    pill.className = "zma-loup-return-btn";
    pill.hidden = true;
    pill.textContent = t("loup.returnToRoom");

    var toasts = document.createElement("div");
    toasts.id = "loupToasts";
    toasts.className = "loup-toasts";
    toasts.setAttribute("aria-live", "polite");
    document.body.appendChild(toasts);

    var sink = document.createElement("div");
    sink.id = "loupAudioSink";
    sink.className = "loup-audio-sink";
    sink.setAttribute("aria-hidden", "true");
    document.body.appendChild(sink);

    S.root = root;
    S.screen = $("loupScreen");
    S.modalHost = $("loupModalHost");
    S.pill = pill;
    S.toastLayer = toasts;
    S.audioSink = sink;

    root.addEventListener("pointerdown", function () {
      if (S.audioCtx && S.audioCtx.state === "suspended") S.audioCtx.resume().catch(function () {});
      if (S.musicCtx && S.musicCtx.state === "suspended" && S.musicOn) S.musicCtx.resume().catch(function () {});
      if (S.roomId) playAllRemoteAudio();
    });
    root.addEventListener("click", onRootClick);
    root.addEventListener("submit", onRootSubmit);
    root.addEventListener("input", onRootInput);
    root.addEventListener("error", function (event) {
      onRoleImageError(event.target);
    }, true);
    root.addEventListener("load", function (event) {
      onRoleImageLoad(event.target);
    }, true);
    root.addEventListener("keydown", function (event) {
      if (event.key === "Escape") onEscape();
    });

    pill.addEventListener("click", function () {
      showRoom();
    });
  }

  function showRoot() {
    if (!S.root) return;
    S.open = true;
    S.root.classList.add("is-open");
    S.root.setAttribute("aria-hidden", "false");
    document.body.classList.add("is-loup-game-open");
    if (S.pill) S.pill.hidden = true;
  }

  function hideRoot() {
    if (!S.root) return;
    S.open = false;
    S.root.classList.remove("is-open");
    S.root.setAttribute("aria-hidden", "true");
    document.body.classList.remove("is-loup-game-open");
  }

  function closeProfileOverlay() {
    var root = $("zmaLoup");
    if (!root) return;
    root.classList.remove("is-open");
    root.setAttribute("aria-hidden", "true");
    document.body.classList.remove("is-loup-open");
  }

  function showPill() {
    if (!S.pill) return;
    S.pill.textContent = t("loup.returnToRoom");
    S.pill.hidden = false;
    updateReturnPill();
  }

  function hidePill() {
    if (S.pill) S.pill.hidden = true;
  }

  function updateReturnPill() {
    if (!S.pill) return;
    var text = t("loup.returnToRoom");
    if (S.pill.textContent !== text) S.pill.textContent = text;
  }

  function onEscape() {
    if (!S.root || !S.root.classList.contains("is-open")) return;
    if (S.confirmCloseRoom) { S.confirmCloseRoom = false; render(); return; }
    if (S.confirmLeave) { S.confirmLeave = false; render(); return; }
    if (S.settingsOpen) { S.settingsOpen = false; render(); return; }
    if (S.chatOpen) { S.chatOpen = false; render(); return; }
    if (S.view === "create" || S.view === "join") {
      S.view = null;
      hideRoot();
    }
  }

  function onRootClick(event) {
    var actEl = event.target && event.target.closest ? event.target.closest("[data-loup-act]") : null;
    if (!actEl) return;
    if (actEl.hasAttribute("disabled")) return;
    var act = actEl.getAttribute("data-loup-act");
    if (act === "noop") return;
    if (act === "close-settings" && actEl.classList.contains("loup-sheet-backdrop") && event.target.closest(".loup-sheet")) return;
    if (act === "cancel-leave" && actEl.classList.contains("loup-confirm-backdrop") && event.target.closest(".loup-confirm")) return;
    if (act === "cancel-close-room" && actEl.classList.contains("loup-confirm-backdrop") && event.target.closest(".loup-confirm")) return;
    event.preventDefault();
    if (S.audioCtx && S.audioCtx.state === "suspended") {
      S.audioCtx.resume().catch(function () {});
    }
    if (S.musicCtx && S.musicCtx.state === "suspended" && S.musicOn) {
      S.musicCtx.resume().catch(function () {});
    }
    handleAction(act, actEl, event);
  }

  function onRootInput(event) {
    var field = event.target && event.target.getAttribute ? event.target.getAttribute("data-loup-field") : "";
    if (!field) return;
    var value = event.target.value;
    if (field === "create-name") S.draft.createName = value;
    else if (field === "create-pass") S.draft.createPass = value;
    else if (field === "join-code") {
      var code = String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
      event.target.value = code;
      S.draft.joinCode = code;
    } else if (field === "join-pass") S.draft.joinPass = value;
    else if (field === "chat") S.chatDraft = value;
  }

  function onRootSubmit(event) {
    var form = event.target && event.target.closest ? event.target.closest("[data-loup-form]") : null;
    if (!form) return;
    event.preventDefault();
    var kind = form.getAttribute("data-loup-form");
    if (kind === "create") submitCreate();
    else if (kind === "join") submitJoin();
    else if (kind === "chat") submitChat();
  }

  /* ---------- توست عائم ---------- */

  function floatToast(message, kind) {
    if (!message || !S.toastLayer) return;
    var node = document.createElement("div");
    node.className = "loup-float-toast" + (kind ? " is-" + kind : "");
    node.textContent = String(message);
    S.toastLayer.appendChild(node);
    S.toastCount++;
    while (S.toastLayer.children.length > 3) {
      S.toastLayer.removeChild(S.toastLayer.firstChild);
    }
    setTimeout(function () {
      if (node.parentNode) node.parentNode.removeChild(node);
    }, 4300);
  }

  /* ---------- RPC والأخطاء ---------- */

  function rawRpc(fn, params) {
    var db = window.ZakiDB;
    if (!db || !db.client) return Promise.reject(new Error("offline"));
    return db.client.rpc(fn, params).then(function (res) {
      if (res && res.error) throw new Error(res.error.message || "rpc_error");
      return res ? res.data : null;
    });
  }

  function errorKey(err) {
    var msg = String(err && (err.message || err) || "").toLowerCase();
    var keys = Object.keys(ERR_MAP);
    for (var i = 0; i < keys.length; i++) {
      if (msg.indexOf(keys[i]) !== -1) return ERR_MAP[keys[i]];
    }
    if (msg.indexOf("failed to fetch") !== -1 || msg.indexOf("network") !== -1 ||
        msg.indexOf("timeout") !== -1 || msg.indexOf("load failed") !== -1 || msg === "offline") {
      return "loup.errOffline";
    }
    return "";
  }

  function errText(err, fallback) {
    var key = errorKey(err);
    return t(key || fallback || "loup.errGeneric");
  }

  function isNotInRoom(err) {
    var msg = String(err && (err.message || err) || "").toLowerCase();
    return msg.indexOf("not_in_room") !== -1 || msg.indexOf("room_not_found") !== -1;
  }

  function isAuthError(err) {
    var msg = String(err && (err.message || err) || "").toLowerCase();
    return msg.indexOf("not_authenticated") !== -1;
  }

  /* ---------- الجلسة ---------- */

  function saveSession() {
    if (!S.roomId) return;
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify({
        roomId: S.roomId,
        code: S.state && S.state.room ? S.state.room.code : ""
      }));
    } catch (err) {}
  }

  function clearSession() {
    try { localStorage.removeItem(SESSION_KEY); } catch (err) {}
  }

  function readSession() {
    try {
      var raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      var obj = JSON.parse(raw);
      if (!obj || !obj.roomId) return null;
      return obj;
    } catch (err) {
      return null;
    }
  }

  /* ---------- التنقل ---------- */

  function openCreate() {
    ensureInit();
    if (S.roomId && S.state) { showRoom(); return; }
    S.view = "create";
    S.settingsOpen = false;
    S.confirmLeave = false;
    S.confirmCloseRoom = false;
    S.chatOpen = false;
    S.silenceMode = false;
    S.infectMode = false;
    showRoot();
    render();
    setTimeout(function () {
      var input = document.querySelector('[data-loup-field="create-name"]');
      if (input) { try { input.focus(); } catch (err) {} }
    }, 120);
  }

  function openJoin() {
    ensureInit();
    if (S.roomId && S.state) { showRoom(); return; }
    S.view = "join";
    S.settingsOpen = false;
    S.confirmLeave = false;
    S.confirmCloseRoom = false;
    S.chatOpen = false;
    S.silenceMode = false;
    S.infectMode = false;
    showRoot();
    render();
    setTimeout(function () {
      var input = document.querySelector('[data-loup-field="join-code"]');
      if (input) { try { input.focus(); } catch (err) {} }
    }, 120);
  }

  function showRoom() {
    ensureInit();
    if (S.sandbox) {
      if (!S.state) return false;
      S.minimized = false;
      S.open = true;
      S.view = "room";
      hidePill();
      closeProfileOverlay();
      showRoot();
      render();
      return true;
    }
    if (!S.roomId || !S.state) return false;
    S.minimized = false;
    S.open = true;
    S.view = "room";
    hidePill();
    closeProfileOverlay();
    showRoot();
    ensureVoiceEngine();
    startMusicIfNeeded();
    render();
    return true;
  }

  function minimizeRoom() {
    if (!S.roomId && !S.sandbox) return;
    S.minimized = true;
    S.settingsOpen = false;
    S.confirmLeave = false;
    S.confirmCloseRoom = false;
    S.chatOpen = false;
    hideRoot();
    closeProfileOverlay();
    showPill();
    updateReturnPill();
  }

  /* ---------- الدخول للغرفة ---------- */

  function enterRoom(state) {
    if (!state || !state.room) return;
    S.sandbox = false;
    S.sandboxModel = null;
    S.sandboxSaved = null;
    S.roomId = state.room.id;
    S.state = state;
    S.clockOffset = Date.parse(state.server_now) - Date.now();
    if (!isFinite(S.clockOffset)) S.clockOffset = 0;
    S.lastEventId = maxId(state.events);
    S.lastPhaseKey = state.room.phase + ":" + state.room.round;
    S.lastSig = stateSignature(state);
    S.view = "room";
    S.minimized = false;
    S.settingsOpen = false;
    S.confirmLeave = false;
    S.confirmCloseRoom = false;
    S.chatOpen = false;
    S.chatDraft = "";
    S.roleAbilityOpen = false;
    S.witcherMode = null;
    S.silenceMode = false;
    S.infectMode = false;
    S.seerShown = "";
    S.seerResult = null;
    S.micWanted = false;
    S.lastTransmit = null;
    S.busy = false;
    saveSession();
    closeProfileOverlay();
    hidePill();
    showRoot();
    ensureVoiceEngine();
    startMusicIfNeeded();
    startPolling();
    render();
    applyLocalTransmitState();
    reconcileVoice();
    applyRemoteGating();
    updateTick();
  }

  function restoreSession() {
    if (S.sandbox || S.roomId || S.view) return;
    var saved = readSession();
    if (!saved || !saved.roomId) return;
    rawRpc("loup_get_state", { p_room_id: saved.roomId }).then(function (state) {
      if (!state || !state.room) {
        clearSession();
        return;
      }
      S.roomId = state.room.id;
      S.state = state;
      S.clockOffset = Date.parse(state.server_now) - Date.now();
      if (!isFinite(S.clockOffset)) S.clockOffset = 0;
      S.lastEventId = maxId(state.events);
      S.lastPhaseKey = state.room.phase + ":" + state.room.round;
      S.lastSig = stateSignature(state);
      S.view = "room";
      S.minimized = true;
      S.open = false;
      saveSession();
      startPolling();
      showPill();
      updateReturnPill();
    }).catch(function (err) {
      if (isNotInRoom(err)) clearSession();
      else if (isAuthError(err)) {
        // الجلسة لم تُستعد بعد؛ لا نحذف شيئًا.
      }
    });
  }

  /* ---------- الاستطلاع ---------- */

  function startPolling() {
    stopPolling();
    if (!S.roomId) return;
    S.pollTimer = setInterval(poll, 1000);
    poll();
  }

  function stopPolling() {
    if (S.pollTimer) {
      clearInterval(S.pollTimer);
      S.pollTimer = null;
    }
    S.polling = false;
  }

  function poll() {
    if (!S.roomId || S.polling) return;
    S.polling = true;
    var roomId = S.roomId;
    rawRpc("loup_get_state", { p_room_id: roomId }).then(function (state) {
      S.polling = false;
      if (S.roomId !== roomId) return;
      if (!state || !state.room) {
        handleLostRoom("loup.roomClosed");
        return;
      }
      applyState(state);
    }).catch(function (err) {
      S.polling = false;
      if (S.roomId !== roomId) return;
      if (isNotInRoom(err)) {
        handleLostRoom("loup.roomClosed");
        return;
      }
      if (isAuthError(err)) {
        handleLostRoom("loup.errAuth");
        return;
      }
      var now = Date.now();
      if (now - S.lastOfflineToast > 14000) {
        S.lastOfflineToast = now;
        floatToast(errText(err, "loup.errOffline"), "error");
      }
    });
  }

  function handleLostRoom(messageKey) {
    stopPolling();
    cleanupVoiceEngine();
    stopMusic();
    clearSession();
    S.roomId = null;
    S.state = null;
    S.lastEventId = 0;
    S.lastPhaseKey = "";
    S.lastSig = "";
    S.minimized = false;
    S.view = null;
    S.chatOpen = false;
    S.settingsOpen = false;
    S.confirmLeave = false;
    S.confirmCloseRoom = false;
    S.micWanted = false;
    S.witcherMode = null;
    S.seerShown = "";
    S.seerResult = null;
    S.open = false;
    hideRoot();
    hidePill();
    closeProfileOverlay();
    if (messageKey) floatToast(t(messageKey), "error");
  }

  /* ---------- تطبيق الحالة ---------- */

  function stateSignature(state) {
    if (!state || !state.room || !state.me) return "";
    var me = state.me;
    return JSON.stringify({
      p: state.room.phase,
      r: state.room.round,
      w: state.room.winner,
      pe: state.room.phase_ends_at,
      ce: state.room.countdown_ends_at,
      t: state.room.total_count,
      a: state.room.alive_count,
      h: state.room.hunter_id,
      me: [me.user_id, me.name, me.role, me.confirmed, me.is_mayor, me.alive, me.mic, me.can_speak,
        me.audio, me.actions, me.potions, me.seer, me.wolf_teammates, me.silenced,
        me.silence_used, me.infect_used, me.is_wolf_leader, me.wolf_leader_id],
      pl: (state.players || []).map(function (p) {
        return [p.user_id, p.name, p.gender, p.avatar, p.alive, p.is_mayor, p.is_host,
          p.confirmed, p.disconnected, p.silenced, p.voice, p.mic];
      }),
      ev: (state.events || []).length,
      evl: (state.events && state.events.length) ? state.events[state.events.length - 1].id : 0,
      ms: (state.messages || []).length,
      ml: (state.messages && state.messages.length) ? state.messages[state.messages.length - 1].id : 0
    });
  }

  function applyState(state) {
    if (!state || !state.room) return;
    var previousPhase = S.state ? S.state.room.phase : "";
    S.state = state;
    S.clockOffset = Date.parse(state.server_now) - Date.now();
    if (!isFinite(S.clockOffset)) S.clockOffset = 0;

    var events = (state.events || []).slice().sort(function (a, b) { return Number(a.id) - Number(b.id); });
    var latest = maxId(events);
    if (latest > S.lastEventId) {
      var fresh = events.filter(function (ev) { return Number(ev.id) > S.lastEventId; });
      S.lastEventId = latest;
      fresh.forEach(function (ev) {
        var msg = t(ev.key, ev.params || {});
        if (msg && msg !== ev.key) floatToast(msg, "event");
      });
    } else if (S.lastEventId === 0) {
      S.lastEventId = latest;
    }

    var phaseKey = state.room.phase + ":" + state.room.round;
    if (phaseKey !== S.lastPhaseKey) {
      S.lastPhaseKey = phaseKey;
      if (state.room.phase !== "waiting" && state.room.phase !== "starting") {
        S.confirmCloseRoom = false;
      }
      S.witcherMode = null;
      S.silenceMode = false;
      S.infectMode = false;
      S.lastTransmit = null;
      if (state.room.phase === "reveal") S.roleAbilityOpen = false;
      if (state.me && state.me.audio && !state.me.audio.can_speak) {
        S.micWanted = false;
      }
      if (state.room.phase === "night") {
        S.seerResult = null;
      }
      if (state.room.phase === "ended" && previousPhase !== "ended") {
        S.micWanted = false;
        S.seerResult = null;
      }
    }

    if (state.me && state.me.role === "araf" && state.me.seer && state.me.seer.target_id) {
      var seerKey = state.room.round + ":" + state.me.seer.target_id + ":" + state.me.seer.role;
      if (seerKey !== S.seerShown) {
        S.seerShown = seerKey;
        S.seerResult = { name: state.me.seer.name, role: state.me.seer.role };
      }
    }

    if (state.me && state.me.audio && !state.me.audio.can_speak && S.micWanted) {
      S.micWanted = false;
      S.lastTransmit = null;
    }

    var sig = stateSignature(state);
    var changed = sig !== S.lastSig;
    S.lastSig = sig;

    if (S.open && changed) render();
    else updateTick();

    if (!S.sandbox) {
      applyLocalTransmitState();
      reconcileVoice();
      applyRemoteGating();
      syncServerMic();
    }
    updateReturnPill();
    updateSpeakingClasses();
  }

  /* ---------- الرسم ---------- */

  function render() {
    if (!S.root || !S.screen) return;

    var grid = $("loupGridScroll");
    if (grid) S.gridScroll = grid.scrollTop;
    var active = document.activeElement;
    S.chatFocus = !!(active && active.id === "loupChatInput");

    var html = "";
    if (S.view === "create") html = createViewHtml();
    else if (S.view === "join") html = joinViewHtml();
    else if (S.view === "room") {
      if (!S.state) html = loadingViewHtml();
      else {
        var phase = S.state.room.phase;
        if (phase === "waiting" || phase === "starting") html = lobbyViewHtml();
        else if (phase === "reveal" && !S.state.me.confirmed) html = revealViewHtml();
        else html = gameViewHtml();
      }
    }
    S.screen.innerHTML = html;
    S.modalHost.innerHTML = modalHtml();

    var nextGrid = $("loupGridScroll");
    if (nextGrid) nextGrid.scrollTop = S.gridScroll;

    var chatList = $("loupChatList");
    if (chatList) chatList.scrollTop = chatList.scrollHeight;
    if (S.chatOpen) {
      var chatInput = $("loupChatInput");
      if (chatInput) {
        chatInput.value = S.chatDraft || "";
        if (S.chatFocus) {
          try {
            chatInput.focus();
            chatInput.setSelectionRange(chatInput.value.length, chatInput.value.length);
          } catch (err) {}
        }
      }
    }

    updateTick();
    updateSpeakingClasses();
  }

  function topHeader(titleKey, subKey, backAction) {
    return '<header class="loup-form-head" dir="ltr">' +
      '<button type="button" class="loup-icon-btn" data-loup-act="' + esc(backAction || "back-home") + '" aria-label="' + esc(t("common.back")) + '">' + ICON.back + '</button>' +
      '<div class="loup-form-heading"><span class="loup-kicker">' + esc(t("loup.title")) + '</span><h1>' + esc(t(titleKey)) + '</h1>' + (subKey ? '<p>' + esc(t(subKey)) + '</p>' : '') + '</div>' +
      '<span class="loup-head-spacer" aria-hidden="true"></span>' +
    '</header>';
  }

  function createViewHtml() {
    var max = S.draft.createPlayers;
    var wolves = allowedWolves(max).indexOf(S.draft.createWolves) !== -1 ? S.draft.createWolves : allowedWolves(max)[0];
    S.draft.createWolves = wolves;
    var playerBtns = [6, 8, 10].map(function (n) {
      return '<button type="button" class="loup-chip' + (max === n ? ' is-active' : '') + '" data-loup-act="set-players" data-count="' + n + '" aria-pressed="' + (max === n ? 'true' : 'false') + '">' + n + '</button>';
    }).join("");
    var wolfBtns = allowedWolves(max).map(function (n) {
      return '<button type="button" class="loup-chip' + (wolves === n ? ' is-active' : '') + '" data-loup-act="set-wolves" data-wolves="' + n + '" aria-pressed="' + (wolves === n ? 'true' : 'false') + '">' + n + '</button>';
    }).join("");

    return '<div class="loup-form-view">' +
      topHeader("loup.createTitle", "loup.createSub") +
      '<div class="loup-form-scroll">' +
        '<form class="loup-form" data-loup-form="create" novalidate>' +
          '<label class="loup-field"><span>' + esc(t("loup.roomName")) + '</span>' +
            '<input type="text" maxlength="40" autocomplete="off" data-loup-field="create-name" placeholder="' + esc(t("loup.roomNamePh")) + '" value="' + esc(S.draft.createName) + '" />' +
          '</label>' +
          '<label class="loup-field"><span>' + esc(t("loup.roomPassword")) + '</span>' +
            '<div class="loup-pass-row">' +
              '<input type="text" maxlength="32" autocomplete="off" spellcheck="false" data-loup-field="create-pass" placeholder="' + esc(t("loup.passwordPh")) + '" value="' + esc(S.draft.createPass) + '" />' +
              '<button type="button" class="loup-mini-btn" data-loup-act="gen-pass">' + esc(t("loup.generatePass")) + '</button>' +
            '</div>' +
          '</label>' +
          '<div class="loup-field"><span>' + esc(t("loup.playerCount")) + '</span>' +
            '<div class="loup-chips" role="group" aria-label="' + esc(t("loup.playerCount")) + '">' + playerBtns + '</div>' +
          '</div>' +
          '<div class="loup-field"><span>' + esc(t("loup.wolves")) + '</span>' +
            '<div class="loup-chips" role="group" aria-label="' + esc(t("loup.wolves")) + '">' + wolfBtns +
              (max === 6 ? '<span class="loup-fixed-tag">' + esc(t("loup.wolvesFixed")) + '</span>' : '') +
            '</div>' +
          '</div>' +
          '<button type="submit" class="loup-submit"' + (S.busy ? ' disabled' : '') + '>' + esc(S.busy ? t("loup.working") : t("loup.createSubmit")) + '</button>' +
        '</form>' +
      '</div>' +
    '</div>';
  }

  function joinViewHtml() {
    return '<div class="loup-form-view">' +
      topHeader("loup.joinTitle", "loup.joinSub") +
      '<div class="loup-form-scroll">' +
        '<form class="loup-form" data-loup-form="join" novalidate>' +
          '<label class="loup-field"><span>' + esc(t("loup.roomCode")) + '</span>' +
            '<input class="loup-code-input" type="text" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" dir="ltr" data-loup-field="join-code" placeholder="' + esc(t("loup.roomCodePh")) + '" value="' + esc(S.draft.joinCode) + '" />' +
          '</label>' +
          '<label class="loup-field"><span>' + esc(t("loup.roomPassword")) + '</span>' +
            '<input type="text" maxlength="32" autocomplete="off" spellcheck="false" data-loup-field="join-pass" placeholder="' + esc(t("loup.passwordPh")) + '" value="' + esc(S.draft.joinPass) + '" />' +
          '</label>' +
          '<button type="submit" class="loup-submit"' + (S.busy ? ' disabled' : '') + '>' + esc(S.busy ? t("loup.working") : t("loup.joinSubmit")) + '</button>' +
        '</form>' +
      '</div>' +
    '</div>';
  }

  function loadingViewHtml() {
    return '<div class="loup-loading-view"><div class="loup-spinner" aria-hidden="true"></div><p>' + esc(t("loup.loading")) + '</p></div>';
  }

  function lobbyViewHtml() {
    var state = S.state;
    var room = state.room;
    var players = state.players || [];
    var me = state.me || {};
    var isHost = !!me.is_host;
    var max = room.max_players;
    var slots = "";
    for (var i = 0; i < max; i++) {
      if (players[i]) slots += lobbyCardHtml(players[i]);
      else slots += '<div class="loup-slot-empty"><span class="loup-slot-plus">' + ICON.plus + '</span><span>' + esc(t("loup.slotsEmpty")) + '</span></div>';
    }
    var countdown = "";
    if (room.phase === "starting") {
      var left = secondsLeft(room.countdown_ends_at);
      countdown = '<div class="loup-start-countdown">' +
        '<span>' + esc(t("loup.countdownStart")) + '</span>' +
        '<b id="loupStartCount" class="loup-start-number">' + esc(left == null ? 0 : left) + '</b>' +
        '<span>' + esc(t("loup.seconds")) + '</span>' +
      '</div>';
    }

    return '<div class="loup-lobby">' +
      '<header class="loup-lobby-head" dir="ltr">' +
        (isHost
          ? '<button type="button" class="loup-head-text-btn is-danger" data-loup-act="ask-close-room">' + esc(t("loup.closeRoom")) + '</button>'
          : '<button type="button" class="loup-head-text-btn" data-loup-act="ask-leave">' + esc(t("loup.leaveRoom")) + '</button>') +
        '<div class="loup-lobby-heading"><span class="loup-kicker">Loup-Garou</span><h1>' + esc(t("loup.waitingTitle")) + '</h1></div>' +
        '<button type="button" class="loup-icon-btn" data-loup-act="open-settings" aria-label="' + esc(t("loup.settings")) + '">' + ICON.gear + '</button>' +
      '</header>' +
      '<div class="loup-lobby-scroll">' +
        '<div class="loup-room-card">' +
          '<h2 class="loup-room-name">' + esc(room.name) + '</h2>' +
          '<div class="loup-room-facts">' +
            '<div class="loup-fact"><span>' + esc(t("loup.code")) + '</span><b dir="ltr">' + esc(room.code) + '</b>' +
              '<button type="button" class="loup-copy-btn" data-loup-act="copy-code" aria-label="' + esc(t("loup.copy")) + '">' + ICON.copy + '</button>' +
            '</div>' +
          '</div>' +
          '<div class="loup-room-pills">' +
            '<span>' + esc(t("loup.playersJoined", { n: players.length, max: max })) + '</span>' +
            '<span>' + esc(t("loup.wolvesCount", { n: room.wolves })) + '</span>' +
          '</div>' +
        '</div>' +
        countdown +
        '<p class="loup-waiting-note">' + esc(t(room.phase === "starting" ? "loup.countdownStart" : "loup.waitingMore")) + '</p>' +
        '<p class="loup-share-note">' + esc(t("loup.lobbyShare")) + '</p>' +
        '<div class="loup-lobby-grid">' + slots + '</div>' +
      '</div>' +
      '<div class="loup-lobby-actions">' +
        '<button type="button" class="loup-ghost-btn" data-loup-act="minimize">' + ICON.minimize + '<span>' + esc(t("loup.minimize")) + '</span></button>' +
        (isHost
          ? '<button type="button" class="loup-start-btn" data-loup-act="start-game"' + (S.busy ? ' disabled' : '') + '>' + esc(S.busy ? t("loup.working") : t("loup.startGame")) + '</button>'
          : '<button type="button" class="loup-start-btn" disabled>' + esc(t("loup.waitingHost")) + '</button>') +
      '</div>' +
    '</div>';
  }

  function lobbyCardHtml(p) {
    var me = S.state.me;
    var mine = String(p.user_id) === String(me.user_id);
    return '<div class="loup-card loup-lobby-card' + (mine ? ' is-me' : '') + '">' +
      '<span class="loup-card-avatar"><img src="' + esc(p.avatar || DEFAULT_AVATAR) + '" alt="" draggable="false" /></span>' +
      '<span class="loup-card-name">' + esc(p.name) + (mine ? ' <small class="loup-you">' + esc(t("loup.you")) + '</small>' : '') + '</span>' +
      (p.is_host ? '<span class="loup-card-badge is-host" title="' + esc(t("loup.host")) + '" aria-label="' + esc(t("loup.host")) + '">' + ICON.crown + '</span>' : '') +
      (p.disconnected ? '<span class="loup-card-badge is-offline" title="' + esc(t("loup.disconnected")) + '" aria-label="' + esc(t("loup.disconnected")) + '">' + ICON.offline + '</span>' : '') +
    '</div>';
  }

  function sandboxSwitchBtnHtml() {
    if (!S.sandbox || !S.sandboxModel) return "";
    var total = (S.sandboxModel.players || []).length;
    var idx = S.sandboxModel.selectedIndex || 0;
    var me = S.state && S.state.me;
    var tip = me ? (me.name + " · " + t("loup.role." + me.role)) : t("loup.sandbox.switch");
    return '<button type="button" class="loup-sandbox-switch" data-loup-act="sandbox-switch" title="' + esc(tip) + '" aria-label="' + esc(t("loup.sandbox.switch")) + '">' +
      ICON.users + '<span>' + esc(t("loup.sandbox.switchBtn", { n: idx + 1, total: total })) + '</span>' +
    '</button>';
  }

  function revealViewHtml() {
    var me = S.state.me;
    var role = me.role || "villager";
    var ability = S.roleAbilityOpen;
    return '<div class="loup-reveal">' +
      '<header class="loup-reveal-head" dir="ltr">' +
        '<div class="loup-head-left">' +
          '<button type="button" class="loup-icon-btn" data-loup-act="open-settings" aria-label="' + esc(t("loup.settings")) + '">' + ICON.gear + '</button>' +
          sandboxSwitchBtnHtml() +
        '</div>' +
        '<span class="loup-reveal-tag">' + esc(t("loup.roleYou")) + '</span>' +
      '</header>' +
      '<div class="loup-reveal-scroll">' +
        '<h1 class="loup-reveal-title">' + esc(t("loup.roleReveal")) + '</h1>' +
        '<p class="loup-reveal-sub">' + esc(t("loup.roleRevealSub")) + '</p>' +
        '<div class="loup-role-card">' +
          roleImgHtml(role, me.gender, "loup-role-art") +
          '<span class="loup-role-vignette" aria-hidden="true"></span>' +
          '<span class="loup-role-caption"><small>' + esc(t("loup.roleYou")) + '</small><b>' + esc(t("loup.role." + role)) + '</b></span>' +
        '</div>' +
        '<button type="button" class="loup-ability-btn" data-loup-act="toggle-ability" aria-expanded="' + (ability ? "true" : "false") + '">' +
          '<span>' + esc(ability ? t("loup.roleHideAbility") : t("loup.roleAbility")) + '</span>' +
          '<span class="loup-ability-caret' + (ability ? ' is-open' : '') + '">' + ICON.back + '</span>' +
        '</button>' +
        '<div class="loup-ability-text"' + (ability ? '' : ' hidden') + '>' + esc(t("loup.role." + role + "Desc")) + '</div>' +
        '<button type="button" class="loup-submit loup-confirm-role"' + (S.confirmBusy ? ' disabled' : '') + ' data-loup-act="confirm-role">' +
          esc(S.confirmBusy ? t("loup.working") : t("loup.roleConfirm")) +
        '</button>' +
      '</div>' +
    '</div>';
  }

  function isNightPhase(phase) {
    return phase === "night" || phase === "hunter" || phase === "reveal";
  }

  function phaseSubText() {
    var state = S.state;
    if (!state) return "";
    var phase = state.room.phase;
    var me = state.me;
    if (phase === "mayor") return t("loup.phase.mayorSub");
    if (phase === "night") return (isWolfRole(me.role) && me.alive) ? t("loup.phase.nightWolfSub") : "";
    if (phase === "voting") return t("loup.phase.votingSub");
    if (phase === "day") return t("loup.phase.daySub");
    if (phase === "hunter") return t("loup.phase.hunterSub");
    return "";
  }

  function gameViewHtml() {
    var state = S.state;
    var room = state.room;
    var me = state.me;
    var players = state.players || [];
    var phase = room.phase;
    var night = isNightPhase(phase);
    var hasTimer = phase === "mayor" || phase === "night" || phase === "day" || phase === "voting" || phase === "hunter";
    var secs = hasTimer ? secondsLeft(room.phase_ends_at) : null;
    var danger = hasTimer && secs != null && secs <= 10;
    var phaseLabel = phase === "reveal" ? t("loup.hint.revealWait") : t("loup.phase." + phase);
    var sub = phaseSubText();

    var cards = players.map(function (p) { return gameCardHtml(p); }).join("");

    var ended = "";
    if (phase === "ended") {
      ended = '<div class="loup-ended-banner">' +
        '<span class="loup-ended-icon">' + ICON.trophy + '</span>' +
        '<b>' + esc(t(room.winner === "wolves" ? "loup.hint.endedWolves" : "loup.hint.endedVillagers")) + '</b>' +
        '<button type="button" class="loup-mini-btn is-danger" data-loup-act="ask-leave">' + esc(t("loup.leaveRoom")) + '</button>' +
      '</div>';
    }

    var micOn = !!(S.micWanted && me.audio && me.audio.can_speak);
    var micBlocked = !(me.audio && me.audio.can_speak);

    return '<div class="loup-game" data-phase="' + esc(phase) + '" data-night="' + (night ? "1" : "0") + '">' +
      '<header class="loup-game-head" dir="ltr">' +
        '<div class="loup-head-left">' +
          '<button type="button" class="loup-icon-btn loup-head-settings" data-loup-act="open-settings" aria-label="' + esc(t("loup.settings")) + '">' + ICON.gear + '</button>' +
          sandboxSwitchBtnHtml() +
        '</div>' +
        '<div class="loup-phase">' +
          '<div class="loup-phase-row">' +
            '<span class="loup-phase-icon' + (night ? ' is-night' : ' is-day') + '">' + (night ? ICON.moon : ICON.sun) + '</span>' +
            '<span class="loup-phase-name">' + esc(phaseLabel) + '</span>' +
          '</div>' +
          '<div class="loup-phase-timer' + (danger ? ' is-danger' : '') + (hasTimer ? '' : ' is-idle') + '" id="loupTimer" dir="ltr">' + esc(hasTimer ? fmtClock(secs) : "--") + '</div>' +
          (sub ? '<div class="loup-phase-sub">' + esc(sub) + '</div>' : '') +
          (phase === "voting" ? '<div class="loup-vote-note">' + esc(t("loup.votingClarify")) + '</div>' : '') +
        '</div>' +
        '<div class="loup-count" aria-label="' + esc(t("loup.playersJoined", { n: players.length, max: room.max_players })) + '">' + esc(String(room.total_count || players.length) + "/" + room.max_players) + '</div>' +
      '</header>' +
      ended +
      '<div class="loup-hint-wrap" id="loupHintWrap">' + hintHtml() + '</div>' +
      '<div class="loup-grid-scroll" id="loupGridScroll"><div class="loup-grid" id="loupGrid">' + cards + '</div></div>' +
      '<footer class="loup-bar" dir="ltr">' +
        '<button type="button" class="loup-bar-btn" data-loup-act="toggle-chat" aria-label="' + esc(t("loup.chat")) + '">' + ICON.chat + '</button>' +
        '<div class="loup-bar-center">' +
          '<div class="loup-bar-role">' + roleImgHtml(me.role, me.gender, "loup-bar-role-art") + '<span>' + esc(t("loup.role." + (me.role || "villager"))) + '</span></div>' +
          barAbilityHtml() +
        '</div>' +
        '<button type="button" class="loup-bar-btn loup-mic' + (micOn ? ' is-on' : '') + (micBlocked ? ' is-blocked' : '') + '" data-loup-act="toggle-mic" aria-label="' + esc(t(micOn ? "loup.micOff" : "loup.micOn")) + '">' + (micOn ? ICON.mic : ICON.micOff) + '</button>' +
      '</footer>' +
      chatHtml() +
    '</div>';
  }

  function gameCardHtml(p) {
    var me = S.state.me;
    var phase = S.state.room.phase;
    var uid = String(p.user_id);
    var mine = uid === String(me.user_id);
    var selected = selectedTarget() === uid;
    var selectable = canSelect(uid);
    var viewerWolfNight = phase === "night" && isWolfRole(me.role) && me.alive;
    var wolfCard = viewerWolfNight && (uid === String(me.user_id) || arrHas(me.wolf_teammates, uid));
    var silenced = !!p.silenced;
    var classes = ["loup-card", "loup-game-card"];
    if (mine) classes.push("is-me");
    if (!p.alive) classes.push("is-out");
    if (selected) classes.push("is-target");
    if (selectable) classes.push("is-selectable");
    if (wolfCard) classes.push("is-wolfmate");
    if (silenced) classes.push("is-silenced");

    return '<button type="button" class="' + classes.join(" ") + '" data-uid="' + esc(uid) + '" data-loup-act="target" data-target="' + esc(uid) + '"' + (selectable ? '' : ' disabled') + ' aria-label="' + esc(p.name) + '">' +
      '<span class="loup-card-avatar"><img src="' + esc(p.avatar || DEFAULT_AVATAR) + '" alt="" draggable="false" /></span>' +
      '<span class="loup-card-name">' + esc(p.name) + '</span>' +
      '<span class="loup-card-slot" aria-hidden="true"><span class="loup-eq"><i></i><i></i><i></i></span></span>' +
      (!p.alive ? '<span class="loup-card-out">' + esc(t("loup.eliminated")) + '</span>' : '') +
      (p.is_mayor ? '<span class="loup-card-badge is-mayor" title="' + esc(t("loup.mayor")) + '" aria-label="' + esc(t("loup.mayor")) + '">' + ICON.crown + '</span>' : '') +
      (p.disconnected ? '<span class="loup-card-badge is-offline" title="' + esc(t("loup.disconnected")) + '" aria-label="' + esc(t("loup.disconnected")) + '">' + ICON.offline + '</span>' : '') +
      (silenced ? '<span class="loup-card-silenced" title="' + esc(t("loup.silenced")) + '" aria-label="' + esc(t("loup.silenced")) + '">' + ICON.micOff + '</span>' : '') +
      (selected ? '<span class="loup-card-picked" aria-hidden="true">' + ICON.check + '</span>' : '') +
    '</button>';
  }

  function selectedNightAction() {
    if (!S.state) return null;
    var actions = S.state.me.actions || [];
    for (var i = 0; i < actions.length; i++) {
      if (["wolf_vote", "protect", "seer", "heal", "poison", "skip"].indexOf(actions[i].type) !== -1) return actions[i];
    }
    return null;
  }

  function findAction(type) {
    if (!S.state) return null;
    var actions = S.state.me.actions || [];
    for (var i = 0; i < actions.length; i++) {
      if (actions[i].type === type) return actions[i];
    }
    return null;
  }

  function selectedTarget() {
    if (!S.state) return "";
    var me = S.state.me;
    var phase = S.state.room.phase;
    var action = null;
    if (phase === "mayor") action = findAction("mayor_vote");
    else if (phase === "voting") action = findAction("day_vote");
    else if (phase === "hunter") action = findAction("hunter_shoot");
    else if (phase === "night") action = selectedNightAction();
    return action && action.target_id ? String(action.target_id) : "";
  }

  function effectiveWitcherMode() {
    if (!S.state) return null;
    var me = S.state.me;
    if (me.role !== "witcher") return null;
    if (S.witcherMode === "heal" || S.witcherMode === "poison") return S.witcherMode;
    var action = selectedNightAction();
    if (action && (action.type === "heal" || action.type === "poison")) return action.type;
    var potions = me.potions || {};
    if (potions.heal && !potions.poison) return "heal";
    if (potions.poison && !potions.heal) return "poison";
    return null;
  }

  function canSelect(uid) {
    if (!S.state) return false;
    var me = S.state.me;
    var room = S.state.room;
    var phase = room.phase;
    var target = playerById(uid);
    if (!target || !target.alive) return false;
    uid = String(uid);

    if (phase === "mayor") return !!me.alive;
    if (phase === "voting") return !!me.alive && uid !== String(me.user_id);
    if (phase === "hunter") {
      return String(room.hunter_id || "") === String(me.user_id) && uid !== String(me.user_id);
    }
    if (phase === "day") {
      if (me.role === "whitewolf" && me.alive && S.silenceMode && !me.silence_used) {
        return uid !== String(me.user_id);
      }
      return false;
    }
    if (phase !== "night" || !me.alive) return false;

    if (me.role === "whitewolf" && S.silenceMode && !me.silence_used) {
      return uid !== String(me.user_id);
    }
    if (me.role === "blackwolf" && S.infectMode && !me.infect_used) {
      return uid !== String(me.user_id) && !arrHas(me.wolf_teammates, uid);
    }
    if (isWolfRole(me.role)) {
      if (me.is_wolf_leader === false) return false;
      return uid !== String(me.user_id) && !arrHas(me.wolf_teammates, uid);
    }
    if (me.role === "salva") return true;
    if (me.role === "araf") {
      if (me.seer && me.seer.target_id) return false;
      return uid !== String(me.user_id);
    }
    if (me.role === "witcher") {
      var mode = effectiveWitcherMode();
      var potions = me.potions || {};
      if (mode === "heal") return !!potions.heal;
      if (mode === "poison") return !!potions.poison && uid !== String(me.user_id);
      return false;
    }
    return false;
  }

  function targetPayload(uid) {
    var phase = S.state.room.phase;
    var me = S.state.me;
    if (phase === "mayor") return { type: "mayor_vote", target_id: uid };
    if (phase === "voting") return { type: "day_vote", target_id: uid };
    if (phase === "hunter") return { type: "hunter_shoot", target_id: uid };
    if (phase === "day") {
      if (me.role === "whitewolf" && S.silenceMode) return { type: "silence", target_id: uid };
      return null;
    }
    if (phase !== "night") return null;
    if (me.role === "whitewolf" && S.silenceMode) return { type: "silence", target_id: uid };
    if (me.role === "blackwolf" && S.infectMode) return { type: "night_action", action: "infect", target_id: uid };
    if (isWolfRole(me.role)) return { type: "night_action", action: "wolf_vote", target_id: uid };
    if (me.role === "salva") return { type: "night_action", action: "protect", target_id: uid };
    if (me.role === "araf") return { type: "night_action", action: "seer", target_id: uid };
    if (me.role === "witcher") {
      var mode = effectiveWitcherMode();
      if (mode !== "heal" && mode !== "poison") return null;
      return { type: "night_action", action: mode, target_id: uid };
    }
    return null;
  }

  function hintHtml() {
    var state = S.state;
    var room = state.room;
    var me = state.me;
    var phase = room.phase;
    var main = "";
    var sub = "";
    var extra = "";
    var nightAction = phase === "night" ? selectedNightAction() : null;
    var pickedName = nightAction && nightAction.target_id ? playerName(nightAction.target_id) : "";

    if (phase === "reveal") {
      main = t("loup.hint.revealWait");
      var confirmed = (state.players || []).filter(function (p) { return p.confirmed; }).length;
      sub = t("loup.confirmedCount", { done: confirmed, total: (state.players || []).length });
    } else if (phase === "mayor") {
      var mayorVote = findAction("mayor_vote");
      main = mayorVote ? t("loup.hint.mayorVoted", { name: playerName(mayorVote.target_id) }) : t("loup.hint.mayor");
    } else if (phase === "night") {
      if (!me.alive) {
        main = t("loup.hint.nightVillager");
      } else if (isWolfRole(me.role)) {
        var leaderName = me.wolf_leader_name || "";
        var hasLeader = typeof me.is_wolf_leader === "boolean";
        if (S.silenceMode) main = t("loup.hint.whiteChoose");
        else if (S.infectMode) main = t("loup.hint.blackChoose");
        else if (!hasLeader) main = nightAction && nightAction.type === "wolf_vote" && pickedName
          ? t("loup.hint.nightWolfVoted", { name: pickedName })
          : t("loup.hint.nightWolf");
        else if (me.is_wolf_leader) main = nightAction && nightAction.type === "wolf_vote" && pickedName
          ? t("loup.hint.nightWolfVoted", { name: pickedName })
          : t("loup.hint.wolfLeaderChoose");
        else main = t("loup.hint.wolfLeaderWait", { name: leaderName || "?" });
        var mates = (me.wolf_teammates || []).map(function (id) { return playerName(id); }).filter(Boolean);
        var subParts = [];
        if (leaderName) subParts.push(t("loup.hint.wolfLeader", { name: leaderName }));
        subParts.push(mates.length ? t("loup.hint.wolfmates", { names: mates.join("، ") }) : t("loup.hint.noWolfmates"));
        sub = subParts.join(" · ");
      } else if (me.role === "salva") {
        main = nightAction && nightAction.type === "protect" && pickedName
          ? t("loup.hint.picked", { name: pickedName })
          : t("loup.hint.nightSalva");
        extra = skipRowHtml(nightAction && nightAction.type === "skip");
      } else if (me.role === "araf") {
        if (me.seer && me.seer.target_id) {
          main = t("loup.hint.seerResult", {
            name: me.seer.name,
            role: t("loup.role." + me.seer.role)
          });
        } else {
          main = t("loup.hint.nightAraf");
          extra = skipRowHtml(nightAction && nightAction.type === "skip");
        }
      } else if (me.role === "witcher") {
        main = nightAction && (nightAction.type === "heal" || nightAction.type === "poison") && pickedName
          ? t("loup.hint.picked", { name: pickedName })
          : t("loup.hint.nightWitcher");
        extra = witcherRowHtml(nightAction);
      } else if (me.role === "hunter") {
        main = t("loup.hint.nightHunter");
      } else {
        main = t("loup.hint.nightVillager");
      }
    } else if (phase === "day") {
      if (!me.alive) main = t("loup.hint.dayDead");
      else if (me.role === "whitewolf" && S.silenceMode) main = t("loup.hint.whiteChoose");
      else if (me.silenced) main = t("loup.hint.silenced");
      else main = t("loup.hint.day");
    } else if (phase === "voting") {
      if (!me.alive) main = t("loup.hint.voteDead");
      else {
        var dayVote = findAction("day_vote");
        main = dayVote ? t("loup.hint.voteSelected", { name: playerName(dayVote.target_id) }) : t("loup.hint.vote");
      }
    } else if (phase === "hunter") {
      main = String(room.hunter_id || "") === String(me.user_id) ? t("loup.hint.hunter") : t("loup.hint.hunterWait");
    } else if (phase === "ended") {
      main = t(room.winner === "wolves" ? "loup.hint.endedWolves" : "loup.hint.endedVillagers");
    }

    return '<div class="loup-hint">' +
      '<p class="loup-hint-main">' + esc(main) + '</p>' +
      (sub ? '<p class="loup-hint-sub">' + esc(sub) + '</p>' : '') +
      (extra || '') +
    '</div>';
  }

  function skipRowHtml(active) {
    return '<div class="loup-skill-row">' +
      '<button type="button" class="loup-skill-btn' + (active ? ' is-active' : '') + '" data-loup-act="skip">' + esc(t("loup.btn.skip")) + '</button>' +
    '</div>';
  }

  function witcherRowHtml(nightAction) {
    var potions = S.state.me.potions || {};
    var mode = effectiveWitcherMode();
    var activeType = nightAction ? nightAction.type : "";
    return '<div class="loup-skill-row">' +
      '<button type="button" class="loup-skill-btn' + (mode === "heal" ? ' is-active' : '') + '" data-loup-act="potion" data-potion="heal"' + (!potions.heal ? ' disabled' : '') + '>' +
        esc(potions.heal ? t("loup.btn.heal") : t("loup.btn.healUsed")) +
      '</button>' +
      '<button type="button" class="loup-skill-btn' + (mode === "poison" ? ' is-active' : '') + '" data-loup-act="potion" data-potion="poison"' + (!potions.poison ? ' disabled' : '') + '>' +
        esc(potions.poison ? t("loup.btn.poison") : t("loup.btn.poisonUsed")) +
      '</button>' +
      '<button type="button" class="loup-skill-btn' + (activeType === "skip" ? ' is-active' : '') + '" data-loup-act="skip">' + esc(t("loup.btn.skip")) + '</button>' +
    '</div>';
  }

  function barAbilityHtml() {
    if (!S.state || !S.state.me) return "";
    var me = S.state.me;
    var phase = S.state.room.phase;
    if (!me.alive) return "";
    if (me.role === "whitewolf" && (phase === "night" || phase === "day")) {
      var silenceUsed = !!me.silence_used;
      return '<button type="button" class="loup-bar-ability' + (S.silenceMode ? ' is-active' : '') + '" data-loup-act="silence-mode"' + (silenceUsed && !S.silenceMode ? ' disabled' : '') + '>' +
        esc(silenceUsed ? t("loup.btn.silenceUsed") : t("loup.btn.silence")) +
      '</button>';
    }
    if (me.role === "blackwolf" && phase === "night") {
      var infectUsed = !!me.infect_used;
      return '<button type="button" class="loup-bar-ability' + (S.infectMode ? ' is-active' : '') + '" data-loup-act="infect-mode"' + (infectUsed && !S.infectMode ? ' disabled' : '') + '>' +
        esc(infectUsed ? t("loup.btn.infectUsed") : t("loup.btn.infect")) +
      '</button>';
    }
    return "";
  }

  function canChatNow() {
    if (!S.state || !S.state.me) return false;
    var me = S.state.me;
    var room = S.state.room;
    var phase = room.phase;
    if (phase === "waiting" || phase === "starting" || phase === "reveal" || phase === "mayor") return true;
    if (phase === "night") return isWolfRole(me.role) && !!me.alive;
    if (phase === "day" || phase === "voting") return !!me.alive && !me.silenced;
    if (phase === "hunter") return !!me.alive || String(room.hunter_id || "") === String(me.user_id);
    return false;
  }

  function chatHtml() {
    if (!S.chatOpen || !S.state) return "";
    var me = S.state.me;
    var messages = S.state.messages || [];
    var canChat = canChatNow();
    var list = messages.map(function (m) {
      var own = String(m.user_id) === String(me.user_id);
      return '<div class="loup-msg' + (own ? ' is-own' : '') + '">' +
        '<span class="loup-msg-name">' + esc(own ? t("loup.you") : m.name) + '</span>' +
        '<span class="loup-msg-body">' + esc(m.body) + '</span>' +
      '</div>';
    }).join("");
    if (!list) list = '<p class="loup-chat-empty">' + esc(t("loup.chatEmpty")) + '</p>';
    return '<div class="loup-chat-backdrop" data-loup-act="close-chat"></div>' +
      '<div class="loup-chat" role="dialog" aria-label="' + esc(t("loup.chat")) + '">' +
        '<div class="loup-chat-head"><b>' + esc(t("loup.chat")) + '</b>' +
          '<button type="button" class="loup-icon-btn is-sm" data-loup-act="close-chat" aria-label="' + esc(t("common.close")) + '">' + ICON.close + '</button>' +
        '</div>' +
        '<div class="loup-chat-list" id="loupChatList">' + list + '</div>' +
        '<form class="loup-chat-form" data-loup-form="chat">' +
          '<input id="loupChatInput" type="text" maxlength="300" autocomplete="off" data-loup-field="chat" placeholder="' + esc(t(canChat ? "loup.chatPh" : "loup.chatBlocked")) + '" value="' + esc(S.chatDraft || "") + '"' + (canChat ? '' : ' disabled') + ' />' +
          '<button type="submit" aria-label="' + esc(t("loup.chatSend")) + '"' + (canChat ? '' : ' disabled') + '>' + ICON.send + '</button>' +
        '</form>' +
      '</div>';
  }

  function sandboxPhasePanelHtml() {
    var phases = ["reveal", "mayor", "night", "day", "voting", "hunter", "ended"];
    var current = S.sandboxModel ? S.sandboxModel.phase : "";
    var chips = phases.map(function (p) {
      return '<button type="button" class="loup-skill-btn' + (current === p ? ' is-active' : '') + '" data-loup-act="sandbox-phase" data-phase="' + p + '">' +
        esc(t("loup.phase." + p)) + '</button>';
    }).join("");
    var me = S.state && S.state.me;
    return '<div class="loup-sandbox-panel">' +
      '<p class="loup-sandbox-note">' + esc(t("loup.sandbox.sub")) + '</p>' +
      (me ? '<p class="loup-sandbox-now">' + esc(me.name + " · " + t("loup.role." + me.role)) + '</p>' : '') +
      '<span class="loup-sandbox-label">' + esc(t("loup.sandbox.phase")) + '</span>' +
      '<div class="loup-sandbox-phases">' + chips + '</div>' +
    '</div>';
  }

  function modalHtml() {
    var html = "";
    if (S.settingsOpen && S.state) {
      var lobby = S.state.room.phase === "waiting" || S.state.room.phase === "starting";
      html += '<div class="loup-sheet-backdrop" data-loup-act="close-settings">' +
        '<div class="loup-sheet" data-loup-act="noop" role="dialog" aria-modal="true" aria-label="' + esc(t("loup.settings")) + '">' +
          '<div class="loup-sheet-head"><h3>' + esc(t("loup.settings")) + '</h3>' +
            '<button type="button" class="loup-icon-btn is-sm" data-loup-act="close-settings" aria-label="' + esc(t("common.close")) + '">' + ICON.close + '</button>' +
          '</div>' +
          (S.sandbox ? sandboxPhasePanelHtml() : (
            '<button type="button" class="loup-set-row" data-loup-act="sandbox-enter">' +
              '<span class="loup-set-label">' + ICON.users + '<span>' + esc(t("loup.sandbox.enter")) + '</span></span>' + ICON.back +
            '</button>'
          )) +
          '<button type="button" class="loup-set-row" data-loup-act="toggle-music">' +
            '<span class="loup-set-label">' + ICON.music + '<span>' + esc(t("loup.music")) + '</span></span>' +
            '<span class="loup-set-value"><span class="loup-switch' + (S.musicOn ? ' is-on' : '') + '"><i></i></span>' + esc(t(S.musicOn ? "loup.musicOn" : "loup.musicOff")) + '</span>' +
          '</button>' +
          '<button type="button" class="loup-set-row" data-loup-act="minimize">' +
            '<span class="loup-set-label">' + ICON.minimize + '<span>' + esc(t("loup.minimizeGame")) + '</span></span>' + ICON.back +
          '</button>' +
          (S.sandbox ? (
            '<button type="button" class="loup-set-row" data-loup-act="sandbox-switch">' +
              '<span class="loup-set-label">' + ICON.users + '<span>' + esc(t("loup.sandbox.switch")) + '</span></span>' + ICON.back +
            '</button>' +
            '<button type="button" class="loup-set-row is-danger" data-loup-act="sandbox-exit">' +
              '<span class="loup-set-label">' + ICON.leave + '<span>' + esc(t("loup.sandbox.exit")) + '</span></span>' + ICON.back +
            '</button>'
          ) : (
            '<button type="button" class="loup-set-row is-danger" data-loup-act="ask-leave">' +
              '<span class="loup-set-label">' + ICON.leave + '<span>' + esc(t(lobby ? "loup.leaveRoom" : "loup.leaveMatch")) + '</span></span>' + ICON.back +
            '</button>'
          )) +
        '</div>' +
      '</div>';
    }
    if (S.confirmCloseRoom && S.state) {
      html += '<div class="loup-confirm-backdrop" data-loup-act="cancel-close-room">' +
        '<div class="loup-confirm" data-loup-act="noop" role="dialog" aria-modal="true" aria-label="' + esc(t("loup.closeRoomTitle")) + '">' +
          '<span class="loup-confirm-ic">' + ICON.close + '</span>' +
          '<h3>' + esc(t("loup.closeRoomTitle")) + '</h3>' +
          '<p>' + esc(t("loup.closeRoomDesc")) + '</p>' +
          '<div class="loup-confirm-actions">' +
            '<button type="button" data-loup-act="cancel-close-room">' + esc(t("loup.closeRoomNo")) + '</button>' +
            '<button type="button" class="is-danger" data-loup-act="confirm-close-room"' + (S.leaving ? ' disabled' : '') + '>' + esc(S.leaving ? t("loup.working") : t("loup.closeRoomYes")) + '</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    }
    if (S.confirmLeave && S.state) {
      var inLobby = S.state.room.phase === "waiting" || S.state.room.phase === "starting";
      html += '<div class="loup-confirm-backdrop" data-loup-act="cancel-leave">' +
        '<div class="loup-confirm" data-loup-act="noop" role="dialog" aria-modal="true" aria-label="' + esc(t("loup.leaveConfirmTitle")) + '">' +
          '<span class="loup-confirm-ic">' + ICON.leave + '</span>' +
          '<h3>' + esc(t("loup.leaveConfirmTitle")) + '</h3>' +
          '<p>' + esc(t(inLobby ? "loup.leaveConfirmLobby" : "loup.leaveConfirmMatch")) + '</p>' +
          '<div class="loup-confirm-actions">' +
            '<button type="button" data-loup-act="cancel-leave">' + esc(t("loup.confirmLeaveNo")) + '</button>' +
            '<button type="button" class="is-danger" data-loup-act="confirm-leave"' + (S.leaving ? ' disabled' : '') + '>' + esc(S.leaving ? t("loup.working") : t("loup.confirmLeaveYes")) + '</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    }
    if (S.seerResult && S.state) {
      html += '<div class="loup-confirm-backdrop" data-loup-act="noop">' +
        '<div class="loup-confirm loup-seer-modal" role="dialog" aria-modal="true" aria-label="' + esc(t("loup.seerTitle")) + '">' +
          '<span class="loup-seer-eye" aria-hidden="true">' + ICON.moon + '</span>' +
          '<h3>' + esc(t("loup.seerTitle")) + '</h3>' +
          '<p class="loup-seer-line">' + esc(t("loup.hint.seerResult", { name: S.seerResult.name, role: t("loup.role." + S.seerResult.role) })) + '</p>' +
          '<div class="loup-confirm-actions">' +
            '<button type="button" data-loup-act="close-seer">' + esc(t("loup.seerOk")) + '</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    }
    return html;
  }

  /* ---------- الأحداث ---------- */

  function allowedWolves(max) {
    if (max === 6) return [1];
    if (max === 8) return [1, 2];
    return [1, 2, 3];
  }

  function handleAction(act, el, event) {
    if (act === "back-home") {
      S.view = null;
      hideRoot();
      return;
    }
    if (act === "set-players") {
      var count = Number(el.getAttribute("data-count"));
      if ([6, 8, 10].indexOf(count) === -1) return;
      S.draft.createPlayers = count;
      var list = allowedWolves(count);
      if (list.indexOf(S.draft.createWolves) === -1) S.draft.createWolves = list[0];
      render();
      return;
    }
    if (act === "set-wolves") {
      var wolves = Number(el.getAttribute("data-wolves"));
      if (allowedWolves(S.draft.createPlayers).indexOf(wolves) === -1) return;
      S.draft.createWolves = wolves;
      render();
      return;
    }
    if (act === "gen-pass") {
      S.draft.createPass = randomPassword();
      var input = document.querySelector('[data-loup-field="create-pass"]');
      if (input) input.value = S.draft.createPass;
      return;
    }
    if (act === "copy-code" || act === "copy-pass") {
      if (!S.state) return;
      var value = act === "copy-code" ? S.state.room.code : (S.state.room.password || "");
      if (!value) { floatToast(t("loup.noPassword"), "error"); return; }
      copyText(value).then(function (ok) {
        floatToast(t(ok ? "loup.copied" : "loup.copy"), ok ? "ok" : "error");
      });
      return;
    }
    if (act === "minimize") { minimizeRoom(); return; }
    if (act === "sandbox-enter") { enterSandbox(); return; }
    if (act === "sandbox-exit") { exitSandbox(); return; }
    if (act === "sandbox-switch") { cycleSandboxPlayer(1); return; }
    if (act === "sandbox-phase") { setSandboxPhase(el.getAttribute("data-phase")); return; }
    if (act === "silence-mode") {
      if (!S.state || !S.state.me || S.state.me.role !== "whitewolf" || !S.state.me.alive) return;
      if (S.state.me.silence_used && !S.silenceMode) return;
      S.silenceMode = !S.silenceMode;
      S.infectMode = false;
      render();
      return;
    }
    if (act === "infect-mode") {
      if (!S.state || !S.state.me || S.state.me.role !== "blackwolf" || !S.state.me.alive) return;
      if (S.state.me.infect_used && !S.infectMode) return;
      S.infectMode = !S.infectMode;
      S.silenceMode = false;
      render();
      return;
    }
    if (act === "open-settings") { S.settingsOpen = true; S.confirmLeave = false; S.confirmCloseRoom = false; render(); return; }
    if (act === "close-settings") { S.settingsOpen = false; render(); return; }
    if (act === "toggle-music") { toggleMusic(); return; }
    if (act === "close-seer") { S.seerResult = null; render(); return; }
    if (act === "ask-close-room") { S.confirmCloseRoom = true; S.confirmLeave = false; S.settingsOpen = false; render(); return; }
    if (act === "cancel-close-room") { S.confirmCloseRoom = false; render(); return; }
    if (act === "confirm-close-room") { closeRoomFlow(); return; }
    if (act === "start-game") { startGameFlow(); return; }
    if (act === "ask-leave") { S.confirmLeave = true; S.confirmCloseRoom = false; S.settingsOpen = false; render(); return; }
    if (act === "cancel-leave") { S.confirmLeave = false; render(); return; }
    if (act === "confirm-leave") { leaveRoomFlow(); return; }
    if (act === "toggle-ability") { S.roleAbilityOpen = !S.roleAbilityOpen; render(); return; }
    if (act === "confirm-role") { confirmRole(); return; }
    if (act === "target") {
      var uid = el.getAttribute("data-target");
      if (!uid || !canSelect(uid)) return;
      var payload = targetPayload(uid);
      if (!payload) return;
      if (selectedTarget() === String(uid) && payload.type !== "night_action" && payload.type !== "silence") return;
      if (payload.type === "silence" || (payload.type === "night_action" && payload.action === "infect")) {
        S.silenceMode = false;
        S.infectMode = false;
      }
      sendAction(payload);
      return;
    }
    if (act === "potion") {
      var potion = el.getAttribute("data-potion");
      if (potion !== "heal" && potion !== "poison") return;
      var potions = S.state && S.state.me.potions ? S.state.me.potions : {};
      if (!potions[potion]) return;
      S.witcherMode = potion;
      render();
      return;
    }
    if (act === "skip") {
      sendAction({ type: "night_action", action: "skip" });
      return;
    }
    if (act === "toggle-chat") {
      S.chatOpen = !S.chatOpen;
      render();
      if (S.chatOpen) {
        setTimeout(function () {
          var list = $("loupChatList");
          if (list) list.scrollTop = list.scrollHeight;
          var input = $("loupChatInput");
          if (input) { try { input.focus(); } catch (err) {} }
        }, 60);
      }
      return;
    }
    if (act === "close-chat") { S.chatOpen = false; render(); return; }
    if (act === "toggle-mic") { toggleMic(); return; }
  }

  function randomPassword() {
    var alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    var out = "";
    try {
      var buf = new Uint8Array(6);
      (window.crypto || window.msCrypto).getRandomValues(buf);
      for (var i = 0; i < buf.length; i++) out += alphabet[buf[i] % alphabet.length];
    } catch (err) {
      for (var j = 0; j < 6; j++) out += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    return out;
  }

  async function submitCreate() {
    if (S.busy) return;
    var name = String(S.draft.createName || "").replace(/\s+/g, " ").trim();
    var password = String(S.draft.createPass || "");
    var max = Number(S.draft.createPlayers);
    var wolves = Number(S.draft.createWolves);
    if (!name) { floatToast(t("loup.errName"), "error"); return; }
    if (password.length > 32) { floatToast(t("loup.errPassword"), "error"); return; }
    if ([6, 8, 10].indexOf(max) === -1) max = 6;
    if (allowedWolves(max).indexOf(wolves) === -1) wolves = allowedWolves(max)[0];

    var profile = readProfile();
    S.busy = true;
    render();
    try {
      var state = await rawRpc("loup_create_room", {
        p_name: name,
        p_password: password,
        p_max_players: max,
        p_wolves: wolves,
        p_nick: profile.name,
        p_gender: profile.gender,
        p_avatar: profile.avatar
      });
      S.busy = false;
      if (!state || !state.room) throw new Error("empty_state");
      enterRoom(state);
    } catch (err) {
      S.busy = false;
      render();
      floatToast(errText(err, "loup.errGeneric"), "error");
    }
  }

  async function submitJoin() {
    if (S.busy) return;
    var code = String(S.draft.joinCode || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
    var password = String(S.draft.joinPass || "");
    if (!code) { floatToast(t("loup.errCode"), "error"); return; }
    if (password.length > 32) { floatToast(t("loup.errPassword"), "error"); return; }
    var profile = readProfile();
    S.busy = true;
    render();
    try {
      var state = await rawRpc("loup_join_room", {
        p_code: code,
        p_password: password,
        p_nick: profile.name,
        p_gender: profile.gender,
        p_avatar: profile.avatar
      });
      S.busy = false;
      if (!state || !state.room) throw new Error("empty_state");
      enterRoom(state);
    } catch (err) {
      S.busy = false;
      render();
      floatToast(errText(err, "loup.errGeneric"), "error");
    }
  }

  async function confirmRole() {
    if (S.confirmBusy) return;
    S.confirmBusy = true;
    render();
    await sendAction({ type: "confirm_role" }, { silent: true });
    S.confirmBusy = false;
    render();
  }

  async function submitChat() {
    if (!canChatNow()) { floatToast(t("loup.chatBlocked"), "error"); return; }
    var body = String(S.chatDraft || "").trim();
    if (!body) { floatToast(t("loup.errEmptyMsg"), "error"); return; }
    if (body.length > 300) body = body.slice(0, 300);
    var input = $("loupChatInput");
    if (input) input.disabled = true;
    var result = await sendAction({ type: "chat", body: body });
    if (input) input.disabled = false;
    if (result) {
      S.chatDraft = "";
      var field = $("loupChatInput");
      if (field) field.value = "";
      render();
      var list = $("loupChatList");
      if (list) list.scrollTop = list.scrollHeight;
      var again = $("loupChatInput");
      if (again) { try { again.focus(); } catch (err) {} }
    }
  }

  async function sendAction(payload, options) {
    options = options || {};
    if (S.sandbox) return sandboxSendAction(payload, options);
    if (!S.roomId) return null;
    try {
      var result = await rawRpc("loup_action", { p_room_id: S.roomId, p_action: payload });
      if (result && result.closed) {
        handleLocalLeft("loup.roomClosed");
        return result;
      }
      if (result && result.left) {
        handleLocalLeft();
        return result;
      }
      if (result && result.room) {
        applyState(result);
        return result;
      }
      return result || null;
    } catch (err) {
      if (isNotInRoom(err)) {
        handleLostRoom("loup.roomClosed");
        return null;
      }
      if (payload && payload.type === "set_mic" && payload.on && String(err.message || "").indexOf("muted_by_phase") !== -1) {
        S.micWanted = false;
        S.lastTransmit = null;
        applyLocalTransmitState();
        render();
      }
      if (!options.silent) {
        if (errorKey(err) === "loup.errAction" && payload && payload.type === "start") {
          floatToast(t("loup.errSchemaOld"), "error");
        } else {
          floatToast(errText(err, "loup.errGeneric"), "error");
        }
      }
      return null;
    }
  }

  async function startGameFlow() {
    if (S.busy || !S.state) return;
    var me = S.state.me || {};
    var room = S.state.room;
    var players = S.state.players || [];
    if (!me.is_host) { floatToast(t("loup.notHost"), "error"); return; }
    if (players.length < 2 || players.length <= Number(room.wolves || 0)) {
      floatToast(t("loup.notEnoughPlayers"), "error");
      return;
    }
    S.busy = true;
    render();
    await sendAction({ type: "start" });
    S.busy = false;
    if (S.open && S.state) render();
  }

  async function closeRoomFlow() {
    if (S.sandbox) { exitSandbox(); return; }
    if (S.leaving) return;
    var me = S.state && S.state.me ? S.state.me : {};
    if (!me.is_host) {
      S.confirmCloseRoom = false;
      floatToast(t("loup.notHost"), "error");
      render();
      return;
    }
    var roomId = S.roomId;
    if (!roomId) {
      handleLocalLeft("loup.roomClosed");
      return;
    }
    S.leaving = true;
    S.confirmCloseRoom = true;
    render();
    try {
      await Promise.race([
        rawRpc("loup_action", { p_room_id: roomId, p_action: { type: "close_room" } }),
        delay(8000).then(function () { throw new Error("timeout"); })
      ]);
    } catch (err) {
      if (isNotInRoom(err)) {
        S.leaving = false;
        handleLocalLeft("loup.roomClosed");
        return;
      }
      // توافق مؤقت مع قاعدة بيانات قديمة لا تدعم إجراء close_room:
      // إذا كان المضيف وحده في الغرفة فمغادرته تحذف الغرفة نهائيًا.
      if (errorKey(err) === "loup.errAction") {
        var count = S.state && S.state.players ? S.state.players.length : 0;
        if (count <= 1) {
          try {
            await rawRpc("loup_leave_room", { p_room_id: roomId });
            S.leaving = false;
            handleLocalLeft("loup.roomClosed");
            return;
          } catch (err2) {}
        }
        S.leaving = false;
        render();
        floatToast(t("loup.errSchemaOld"), "error");
        return;
      }
      S.leaving = false;
      render();
      floatToast(errText(err, "loup.errGeneric"), "error");
      return;
    }
    S.leaving = false;
    handleLocalLeft("loup.roomClosed");
  }

  async function leaveRoomFlow() {
    if (S.sandbox) { exitSandbox(); return; }
    if (S.leaving) return;
    S.leaving = true;
    S.confirmLeave = true;
    render();
    var roomId = S.roomId;
    if (roomId) {
      try {
        await Promise.race([
          rawRpc("loup_leave_room", { p_room_id: roomId }),
          delay(2600)
        ]);
      } catch (err) {}
    }
    S.leaving = false;
    handleLocalLeft();
  }

  function handleLocalLeft(messageKey) {
    stopPolling();
    cleanupVoiceEngine();
    stopMusic();
    clearSession();
    S.roomId = null;
    S.state = null;
    S.lastEventId = 0;
    S.lastPhaseKey = "";
    S.lastSig = "";
    S.minimized = false;
    S.view = null;
    S.open = false;
    S.chatOpen = false;
    S.settingsOpen = false;
    S.confirmLeave = false;
    S.confirmCloseRoom = false;
    S.micWanted = false;
    S.witcherMode = null;
    S.silenceMode = false;
    S.infectMode = false;
    S.sandbox = false;
    S.sandboxModel = null;
    S.sandboxSaved = null;
    S.seerShown = "";
    S.seerResult = null;
    S.leaving = false;
    S.busy = false;
    hideRoot();
    hidePill();
    closeProfileOverlay();
    floatToast(t(messageKey || "loup.left"), "ok");
  }

  /* ---------- وضع التجريب (محلي بالكامل) ---------- */

  function sandboxPhaseDuration(phase) {
    if (phase === "mayor") return 45000;
    if (phase === "night") return 40000;
    if (phase === "day") return 25000;
    if (phase === "voting") return 30000;
    if (phase === "hunter") return 25000;
    return 0;
  }

  function createSandboxModel() {
    var roles = ["wolf", "whitewolf", "blackwolf", "hunter", "witcher", "salva", "araf", "villager", "villager", "villager"];
    var players = roles.map(function (role, i) {
      var n = i + 1;
      return {
        user_id: "sandbox-" + n,
        name: t("loup.sandbox.player", { n: n }),
        gender: i % 2 === 0 ? "male" : "female",
        avatar: "loupgarou/avatars/" + (n < 10 ? "0" + n : String(n)) + ".png",
        role: role,
        alive: true,
        is_mayor: false,
        is_host: i === 0,
        confirmed: false
      };
    });
    var model = {
      selectedIndex: 0,
      phase: "night",
      round: 1,
      winner: null,
      hunter_id: null,
      wolfLeaderId: null,
      phase_ends_at: new Date(Date.now() + sandboxPhaseDuration("night")).toISOString(),
      players: players,
      actions: [],
      messages: [],
      nextMsgId: 1,
      micOn: {},
      infected: {},
      infectUsed: {},
      usedHeal: {},
      usedPoison: {},
      silencedRound: {},
      confirmations: {}
    };
    model.wolfLeaderId = pickSandboxWolfLeader(model);
    return model;
  }

  function pickSandboxWolfLeader(m) {
    if (!m || !m.players) return null;
    var wolves = m.players.filter(function (p) { return p.alive && isWolfRole(p.role); });
    if (!wolves.length) return null;
    return String(wolves[Math.floor(Math.random() * wolves.length)].user_id);
  }

  function sandboxIdList(ids) {
    return ids.map(function (id) { return String(id); });
  }

  function rebuildSandboxState() {
    var m = S.sandboxModel;
    if (!m) return null;
    var phase = m.phase;
    var round = m.round || 0;
    var selected = m.players[m.selectedIndex] || m.players[0];
    var selectedId = String(selected.user_id);
    var viewerWolf = isWolfRole(selected.role) && selected.alive;
    var allIds = sandboxIdList(m.players.map(function (p) { return p.user_id; }));
    var aliveIds = sandboxIdList(m.players.filter(function (p) { return p.alive; }).map(function (p) { return p.user_id; }));
    var deadIds = sandboxIdList(m.players.filter(function (p) { return !p.alive; }).map(function (p) { return p.user_id; }));
    var wolfIds = sandboxIdList(m.players.filter(function (p) { return p.alive && isWolfRole(p.role); }).map(function (p) { return p.user_id; }));
    var meSilenced = (phase === "day" || phase === "voting") && m.silencedRound[selectedId] === round;

    var canSpeak = false;
    var canHear = [];
    var heardBy = [];
    if (phase === "waiting" || phase === "starting" || phase === "reveal" || phase === "mayor") {
      canSpeak = true;
      canHear = allIds;
      heardBy = allIds;
    } else if (phase === "night") {
      if (viewerWolf) {
        canSpeak = true;
        canHear = wolfIds;
        heardBy = wolfIds;
      }
    } else if (phase === "day" || phase === "voting") {
      var voiceIds = sandboxIdList(m.players.filter(function (p) {
        return p.alive && m.silencedRound[String(p.user_id)] !== round;
      }).map(function (p) { return p.user_id; }));
      if (selected.alive) {
        canSpeak = !meSilenced;
        canHear = voiceIds;
        heardBy = meSilenced ? [] : aliveIds.concat(deadIds);
      } else {
        canHear = voiceIds;
      }
    } else if (phase === "hunter") {
      if (selected.alive || m.hunter_id === selectedId) {
        var activeIds = m.players.filter(function (p) { return p.alive || p.user_id === m.hunter_id; })
          .map(function (p) { return String(p.user_id); });
        canSpeak = true;
        canHear = activeIds;
        heardBy = activeIds;
      }
    }

    var players = m.players.map(function (p) {
      var uid = String(p.user_id);
      var silenced = (phase === "day" || phase === "voting") && m.silencedRound[uid] === round;
      var voice = false;
      if (phase === "waiting" || phase === "starting" || phase === "reveal" || phase === "mayor") voice = true;
      else if (phase === "night") voice = viewerWolf && isWolfRole(p.role) && p.alive;
      else if (phase === "day" || phase === "voting") voice = p.alive && !silenced;
      else if (phase === "hunter") voice = p.alive || uid === m.hunter_id;
      return {
        user_id: uid,
        name: p.name,
        gender: p.gender,
        avatar: p.avatar,
        alive: p.alive,
        is_mayor: p.is_mayor,
        is_host: p.is_host,
        confirmed: phase === "reveal" ? !!m.confirmations[uid] : true,
        mic: !!(m.micOn[uid] && voice),
        disconnected: false,
        silenced: silenced,
        voice: voice
      };
    });

    var actions = (m.actions || []).filter(function (a) {
      return a.round === round && a.phase === phase && a.actor_id === selectedId;
    }).map(function (a) {
      return { type: a.type, target_id: a.target_id || null };
    });

    var potions = null;
    if (selected.role === "witcher") {
      potions = { heal: !m.usedHeal[selectedId], poison: !m.usedPoison[selectedId] };
    }

    var seer = null;
    if (selected.role === "araf") {
      var seerAction = null;
      (m.actions || []).some(function (a) {
        if (a.round === round && a.phase === "night" && a.actor_id === selectedId && a.type === "seer" && a.target_id) {
          seerAction = a;
          return true;
        }
        return false;
      });
      if (seerAction) {
        var targetP = m.players.filter(function (p) { return String(p.user_id) === String(seerAction.target_id); })[0];
        if (targetP) seer = { target_id: targetP.user_id, name: targetP.name, role: targetP.role };
      }
    }

    var wolfmates = [];
    var leaderId = (phase === "night" && m.wolfLeaderId) ? String(m.wolfLeaderId) : null;
    var leaderP = leaderId ? m.players.filter(function (p) {
      return p.alive && isWolfRole(p.role) && String(p.user_id) === leaderId;
    })[0] : null;
    if (!leaderP) leaderId = null;
    var viewerWolfNight = phase === "night" && isWolfRole(selected.role) && selected.alive;
    if (viewerWolfNight) {
      wolfmates = sandboxIdList(m.players.filter(function (p) {
        return p.alive && isWolfRole(p.role) && String(p.user_id) !== selectedId;
      }).map(function (p) { return p.user_id; }));
    }
    var isLeader = !!(viewerWolfNight && leaderId && leaderId === selectedId);

    var silenceUsed = (m.actions || []).some(function (a) {
      return a.round === round && a.actor_id === selectedId && a.type === "silence";
    });

    var visibleMessages = (m.messages || []).filter(function (msg) {
      return msg.phase !== "night" || (phase === "night" && viewerWolf && msg.round === round);
    });

    var hunterId = m.hunter_id || null;
    if (phase === "hunter" && !hunterId) {
      var hp = m.players.filter(function (p) { return p.role === "hunter"; })[0];
      if (hp) hunterId = String(hp.user_id);
    }

    return {
      server_now: new Date().toISOString(),
      room: {
        id: "sandbox-room",
        code: "DEMO",
        name: t("loup.sandbox.roomName"),
        password: "",
        max_players: 10,
        wolves: 3,
        phase: phase,
        round: round,
        phase_ends_at: m.phase_ends_at,
        countdown_ends_at: null,
        winner: m.winner,
        hunter_id: hunterId,
        host_id: String(m.players[0].user_id),
        total_count: m.players.length,
        alive_count: m.players.filter(function (p) { return p.alive; }).length
      },
      me: {
        user_id: selectedId,
        name: selected.name,
        gender: selected.gender,
        avatar: selected.avatar,
        is_host: !!selected.is_host,
        is_mayor: !!selected.is_mayor,
        alive: !!selected.alive,
        role: selected.role,
        confirmed: phase === "reveal" ? !!m.confirmations[selectedId] : true,
        mic: !!(m.micOn[selectedId] && canSpeak),
        can_speak: canSpeak,
        audio: {
          can_speak: canSpeak,
          can_hear: canHear,
          heard_by: heardBy
        },
        actions: actions,
        potions: potions,
        seer: seer,
        silenced: meSilenced,
        silence_used: silenceUsed,
        infect_used: !!m.infectUsed[selectedId],
        infected: !!m.infected[selectedId],
        wolf_teammates: wolfmates,
        is_wolf_leader: isLeader,
        wolf_leader_id: viewerWolfNight ? leaderId : null,
        wolf_leader_name: (viewerWolfNight && leaderP) ? leaderP.name : null
      },
      players: players,
      events: [],
      messages: visibleMessages
    };
  }

  function enterSandbox() {
    if (S.sandbox) return;
    S.sandboxSaved = { roomId: S.roomId, state: S.state };
    stopPolling();
    cleanupVoiceEngine();
    S.roomId = null;
    S.sandbox = true;
    S.sandboxModel = createSandboxModel();
    S.view = "room";
    S.open = true;
    S.minimized = false;
    S.settingsOpen = false;
    S.confirmLeave = false;
    S.confirmCloseRoom = false;
    S.chatOpen = false;
    S.chatDraft = "";
    S.roleAbilityOpen = false;
    S.witcherMode = null;
    S.silenceMode = false;
    S.infectMode = false;
    S.seerShown = "";
    S.seerResult = null;
    S.micWanted = false;
    S.lastTransmit = null;
    S.lastEventId = 0;
    S.lastPhaseKey = "";
    S.lastSig = "";
    hidePill();
    closeProfileOverlay();
    showRoot();
    applyState(rebuildSandboxState());
  }

  function exitSandbox() {
    if (!S.sandbox) return;
    var saved = S.sandboxSaved;
    S.sandbox = false;
    S.sandboxModel = null;
    S.sandboxSaved = null;
    S.settingsOpen = false;
    S.confirmLeave = false;
    S.confirmCloseRoom = false;
    S.chatOpen = false;
    S.chatDraft = "";
    S.silenceMode = false;
    S.infectMode = false;
    S.witcherMode = null;
    S.seerShown = "";
    S.seerResult = null;
    S.micWanted = false;
    S.lastTransmit = null;
    S.leaving = false;
    S.busy = false;
    if (saved && saved.roomId && saved.state) {
      S.roomId = saved.roomId;
      S.state = saved.state;
      S.clockOffset = Date.parse(saved.state.server_now) - Date.now();
      if (!isFinite(S.clockOffset)) S.clockOffset = 0;
      S.lastEventId = maxId(saved.state.events);
      S.lastPhaseKey = saved.state.room.phase + ":" + saved.state.room.round;
      S.lastSig = stateSignature(saved.state);
      S.view = "room";
      S.minimized = false;
      S.open = true;
      hidePill();
      closeProfileOverlay();
      showRoot();
      ensureVoiceEngine();
      startMusicIfNeeded();
      startPolling();
      render();
      applyLocalTransmitState();
      reconcileVoice();
      applyRemoteGating();
      updateTick();
    } else {
      hideRoot();
      hidePill();
    }
  }

  function cycleSandboxPlayer(delta) {
    if (!S.sandbox || !S.sandboxModel) return;
    var m = S.sandboxModel;
    var total = m.players.length || 1;
    m.selectedIndex = ((m.selectedIndex + (delta || 1)) % total + total) % total;
    var uid = String(m.players[m.selectedIndex].user_id);
    S.micWanted = !!m.micOn[uid];
    S.silenceMode = false;
    S.infectMode = false;
    S.witcherMode = null;
    S.seerShown = "";
    S.seerResult = null;
    S.chatDraft = "";
    applyState(rebuildSandboxState());
  }

  function setSandboxPhase(phase) {
    if (!S.sandbox || !S.sandboxModel) return;
    if (["reveal", "mayor", "night", "day", "voting", "hunter", "ended"].indexOf(phase) === -1) return;
    var m = S.sandboxModel;
    m.phase = phase;
    m.actions = [];
    if (phase === "reveal" || phase === "mayor") m.round = 0;
    else if (!m.round) m.round = 1;
    m.wolfLeaderId = phase === "night" ? pickSandboxWolfLeader(m) : null;
    m.winner = phase === "ended" ? "wolves" : null;
    if (phase === "reveal") m.confirmations = {};
    if (phase === "hunter") {
      var hp = m.players.filter(function (p) { return p.role === "hunter"; })[0];
      m.hunter_id = hp ? String(hp.user_id) : null;
    } else {
      m.hunter_id = null;
    }
    m.phase_ends_at = new Date(Date.now() + sandboxPhaseDuration(phase)).toISOString();
    S.micWanted = false;
    S.silenceMode = false;
    S.infectMode = false;
    S.witcherMode = null;
    S.seerShown = "";
    S.seerResult = null;
    S.chatDraft = "";
    applyState(rebuildSandboxState());
  }

  function sandboxSendAction(payload, options) {
    if (!S.sandbox || !S.sandboxModel || !payload) return null;
    var m = S.sandboxModel;
    var me = m.players[m.selectedIndex] || m.players[0];
    var meId = String(me.user_id);
    var phase = m.phase;
    var round = m.round || 0;
    var type = payload.type || "";
    var targetId = payload.target_id ? String(payload.target_id) : null;
    var targetPlayer = targetId ? m.players.filter(function (p) { return String(p.user_id) === targetId; })[0] : null;

    function fail(key) {
      if (!options || !options.silent) floatToast(t(key || "loup.errGeneric"), "error");
      return null;
    }
    function finish() {
      var st = rebuildSandboxState();
      applyState(st);
      return st;
    }
    function addAction(atype, tid, actPhase) {
      var ap = actPhase || phase;
      m.actions = (m.actions || []).filter(function (a) {
        return !(a.round === round && a.phase === ap && a.actor_id === meId && a.type === atype);
      });
      m.actions.push({ round: round, phase: ap, type: atype, actor_id: meId, target_id: tid || null });
    }
    function hasAction(atype, actRound) {
      var r = actRound === undefined ? round : actRound;
      return (m.actions || []).some(function (a) {
        return a.round === r && a.actor_id === meId && a.type === atype;
      });
    }
    function removeOtherActions(keep) {
      var keepTypes = ["protect", "seer", "heal", "poison"];
      m.actions = (m.actions || []).filter(function (a) {
        return !(a.round === round && a.phase === phase && a.actor_id === meId && keepTypes.indexOf(a.type) !== -1 && a.type !== keep);
      });
    }
    function aliveTarget() {
      return targetPlayer && targetPlayer.alive;
    }

    if (type === "ping") return finish();

    if (type === "set_mic") {
      m.micOn[meId] = !!payload.on;
      return finish();
    }

    if (type === "chat") {
      if (phase === "ended") return fail("loup.errEnded");
      if ((phase === "day" || phase === "voting") && me.alive && m.silencedRound[meId] === round) return fail("loup.silenced");
      var canChat = phase === "waiting" || phase === "starting" || phase === "reveal" || phase === "mayor" ||
        (phase === "night" && isWolfRole(me.role) && me.alive) ||
        ((phase === "day" || phase === "voting") && me.alive) ||
        (phase === "hunter" && (me.alive || String(m.hunter_id || "") === meId));
      if (!canChat) return fail("loup.mutedByPhase");
      var body = String(payload.body || "").trim().slice(0, 300);
      if (!body) return fail("loup.errEmptyMsg");
      m.messages.push({
        id: m.nextMsgId++,
        user_id: meId,
        name: me.name,
        body: body,
        phase: phase,
        round: round,
        created_at: new Date().toISOString()
      });
      return finish();
    }

    if (type === "confirm_role") {
      if (phase !== "reveal") return fail("loup.errPhase");
      if (!me.role) return fail("loup.errAction");
      m.confirmations[meId] = true;
      me.confirmed = true;
      return finish();
    }

    if (type === "mayor_vote") {
      if (phase !== "mayor") return fail("loup.errPhase");
      if (!me.alive) return fail("loup.errDeadVote");
      if (!aliveTarget()) return fail("loup.errTarget");
      addAction("mayor_vote", targetId);
      return finish();
    }

    if (type === "day_vote") {
      if (phase !== "voting") return fail("loup.errPhase");
      if (!me.alive) return fail("loup.errDeadVote");
      if (!aliveTarget() || targetId === meId) return fail("loup.errTarget");
      addAction("day_vote", targetId);
      return finish();
    }

    if (type === "hunter_shoot") {
      if (phase !== "hunter" || String(m.hunter_id || "") !== meId) return fail("loup.errPhase");
      if (!aliveTarget() || targetId === meId) return fail("loup.errTarget");
      addAction("hunter_shoot", targetId);
      return finish();
    }

    if (type === "night_action") {
      if (phase !== "night") return fail("loup.errPhase");
      if (!me.alive) return fail("loup.errDeadAct");
      var atype = payload.action || "";
      if (atype === "skip") {
        if (["salva", "araf", "witcher"].indexOf(me.role) === -1) return fail("loup.errAction");
        if (me.role === "araf" && hasAction("seer")) return fail("loup.errAlreadyActed");
        removeOtherActions("skip");
        addAction("skip", null);
        return finish();
      }
      if (atype === "wolf_vote") {
        if (!isWolfRole(me.role)) return fail("loup.errAction");
        if (String(m.wolfLeaderId || "") !== meId) return fail("loup.errNotLeader");
        if (!aliveTarget() || targetId === meId || isWolfRole(targetPlayer.role)) return fail("loup.errTarget");
        addAction("wolf_vote", targetId);
        return finish();
      }
      if (atype === "infect") {
        if (me.role !== "blackwolf") return fail("loup.errAction");
        if (m.infectUsed[meId]) return fail("loup.errAlreadyActed");
        if (!aliveTarget() || targetId === meId || targetPlayer.role !== "villager") return fail("loup.sandbox.notVillager");
        targetPlayer.role = "wolf";
        m.infected[targetId] = true;
        m.infectUsed[meId] = true;
        addAction("infect", targetId);
        var infectedState = finish();
        floatToast(t("loup.infectDone", { name: targetPlayer.name }), "event");
        return infectedState;
      }
      if (atype === "protect") {
        if (me.role !== "salva") return fail("loup.errAction");
        if (!aliveTarget()) return fail("loup.errTarget");
        removeOtherActions("protect");
        addAction("protect", targetId);
        return finish();
      }
      if (atype === "seer") {
        if (me.role !== "araf") return fail("loup.errAction");
        if (hasAction("seer")) return fail("loup.errAlreadyActed");
        if (!aliveTarget() || targetId === meId) return fail("loup.errTarget");
        removeOtherActions("seer");
        addAction("seer", targetId);
        return finish();
      }
      if (atype === "heal") {
        if (me.role !== "witcher") return fail("loup.errAction");
        if (m.usedHeal[meId]) return fail("loup.errPotion");
        if (!aliveTarget()) return fail("loup.errTarget");
        m.usedHeal[meId] = true;
        removeOtherActions("heal");
        addAction("heal", targetId);
        return finish();
      }
      if (atype === "poison") {
        if (me.role !== "witcher") return fail("loup.errAction");
        if (m.usedPoison[meId]) return fail("loup.errPotion");
        if (!aliveTarget() || targetId === meId) return fail("loup.errTarget");
        m.usedPoison[meId] = true;
        removeOtherActions("poison");
        addAction("poison", targetId);
        return finish();
      }
      return fail("loup.errAction");
    }

    if (type === "silence") {
      if (phase !== "night" && phase !== "day") return fail("loup.errPhase");
      if (me.role !== "whitewolf" || !me.alive) return fail("loup.errAction");
      if (hasAction("silence")) return fail("loup.errAlreadyActed");
      if (!aliveTarget() || targetId === meId) return fail("loup.errTarget");
      m.silencedRound[targetId] = round;
      addAction("silence", targetId);
      var silencedState = finish();
      floatToast(t("loup.silenceDone", { name: targetPlayer.name }), "event");
      return silencedState;
    }

    return fail("loup.errAction");
  }

  /* ---------- المؤقت ---------- */

  function updateTick() {
    if (!S.state) return;
    var room = S.state.room;
    var phase = room.phase;
    var timer = $("loupTimer");
    if (timer) {
      var hasTimer = phase === "mayor" || phase === "night" || phase === "day" || phase === "voting" || phase === "hunter";
      var secs = hasTimer ? secondsLeft(room.phase_ends_at) : null;
      timer.textContent = hasTimer ? fmtClock(secs) : "--";
      timer.classList.toggle("is-idle", !hasTimer);
      timer.classList.toggle("is-danger", hasTimer && secs != null && secs <= 10);
    }
    var start = $("loupStartCount");
    if (start) {
      var left = secondsLeft(room.countdown_ends_at);
      var next = String(left == null ? 0 : left);
      if (start.textContent !== next) {
        start.textContent = next;
        start.style.animation = "none";
        void start.offsetWidth;
        start.style.animation = "";
      }
    }
    updateReturnPill();
  }

  /* ---------- المايك والصوت ---------- */

  function rtcConfig() {
    var cfg = window.ZAKI_RTC || {};
    return {
      iceServers: Array.isArray(cfg.iceServers) && cfg.iceServers.length
        ? cfg.iceServers
        : [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }],
      iceCandidatePoolSize: 4
    };
  }

  function shouldTransmit() {
    return !!(S.micTrack && S.micWanted && S.state && S.state.me &&
      S.state.me.audio && S.state.me.audio.can_speak);
  }

  function applyLocalTransmitState() {
    if (S.sandbox) return;
    var transmit = shouldTransmit();
    if (S.micTrack) {
      try { S.micTrack.enabled = transmit; } catch (err) {}
    }
    if (S.lastTransmit === transmit) return;
    S.lastTransmit = transmit;
    Object.keys(S.peers).forEach(function (peerId) {
      var entry = S.peers[peerId];
      if (!entry || !entry.tx || !entry.tx.sender) return;
      try {
        var p = entry.tx.sender.replaceTrack(transmit ? S.micTrack : null);
        if (p && p.catch) p.catch(function () {});
      } catch (err) {}
    });
  }

  function ensureAudioCtx() {
    if (S.audioCtx && S.audioCtx.state !== "closed") {
      if (S.audioCtx.state === "suspended") S.audioCtx.resume().catch(function () {});
      return S.audioCtx;
    }
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    try {
      S.audioCtx = new Ctx();
      if (S.audioCtx.state === "suspended") S.audioCtx.resume().catch(function () {});
    } catch (err) {
      S.audioCtx = null;
      return null;
    }
    if (S.micStream) attachAnalyser(myId(), S.micStream);
    Object.keys(S.remoteStreams).forEach(function (peerId) {
      attachAnalyser(peerId, S.remoteStreams[peerId]);
    });
    startSpeakingLoop();
    return S.audioCtx;
  }

  function attachAnalyser(id, stream) {
    if (!id || !stream) return;
    if (!S.audioCtx) return;
    try {
      if (S.analysers[id]) {
        try { S.analysers[id].source.disconnect(); } catch (err) {}
      }
      var source = S.audioCtx.createMediaStreamSource(stream);
      var analyser = S.audioCtx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.55;
      source.connect(analyser);
      S.analysers[id] = {
        source: source,
        analyser: analyser,
        buf: new Uint8Array(analyser.fftSize),
        lastLoud: 0
      };
    } catch (err) {}
  }

  function startSpeakingLoop() {
    if (S.speakingTimer) return;
    S.speakingTimer = setInterval(speakingTick, 120);
  }

  function stopSpeakingLoop() {
    if (S.speakingTimer) {
      clearInterval(S.speakingTimer);
      S.speakingTimer = null;
    }
  }

  function speakingTick() {
    if (!S.state) return;
    var now = Date.now();
    var ids = Object.keys(S.analysers);
    var fallback = !(window.AudioContext || window.webkitAudioContext);
    if (fallback) {
      (S.state.players || []).forEach(function (p) {
        var uid = String(p.user_id);
        var on = uid === myId() ? !!(S.micWanted && shouldTransmit()) : !!(p.mic && p.voice);
        S.speaking[uid] = !!(on && (uid === myId() ? S.state.me.audio.can_speak : p.voice));
      });
      updateSpeakingClasses();
      return;
    }
    ids.forEach(function (id) {
      var rec = S.analysers[id];
      if (!rec) return;
      try {
        rec.analyser.getByteTimeDomainData(rec.buf);
        var sum = 0;
        for (var i = 0; i < rec.buf.length; i++) {
          var v = (rec.buf[i] - 128) / 128;
          sum += v * v;
        }
        var rms = Math.sqrt(sum / rec.buf.length);
        if (rms > 0.028) rec.lastLoud = now;
      } catch (err) {}
      var speaking = (now - rec.lastLoud) < 380;
      if (id === myId()) speaking = speaking && shouldTransmit();
      else speaking = speaking && canHearPeer(id);
      if (speaking && !voiceAllowedForPlayer(id)) speaking = false;
      S.speaking[id] = speaking;
    });
    updateSpeakingClasses();
  }

  function voiceAllowedForPlayer(uid) {
    if (!S.state || !S.state.me) return false;
    var id = String(uid);
    if (id === String(S.state.me.user_id)) return !!(S.state.me.audio && S.state.me.audio.can_speak);
    var p = playerById(id);
    return !!(p && p.voice);
  }

  function canHearPeer(uid) {
    if (!S.state || !S.state.me || !S.state.me.audio) return false;
    if (!arrHas(S.state.me.audio.can_hear, uid)) return false;
    var p = playerById(uid);
    return !!(p && p.voice);
  }

  function updateSpeakingClasses() {
    if (!S.root) return;
    var cards = S.root.querySelectorAll(".loup-card[data-uid]");
    for (var i = 0; i < cards.length; i++) {
      var uid = cards[i].getAttribute("data-uid");
      var on = !!S.speaking[uid] && voiceAllowedForPlayer(uid);
      cards[i].classList.toggle("is-speaking", on);
    }
  }

  async function toggleMic() {
    if (!S.state) return;
    if (S.sandbox) {
      var me = S.state.me;
      if (!me || !me.audio || !me.audio.can_speak) {
        floatToast(t(me && me.silenced ? "loup.silenced" : "loup.mutedByPhase"), "error");
        return;
      }
      S.micWanted = !S.micWanted;
      if (S.sandboxModel) S.sandboxModel.micOn[me.user_id] = S.micWanted;
      applyState(rebuildSandboxState());
      return;
    }
    ensureAudioCtx();
    if (S.micWanted) {
      S.micWanted = false;
      S.lastTransmit = null;
      applyLocalTransmitState();
      render();
      if (S.state.me && S.state.me.mic) sendAction({ type: "set_mic", on: false }, { silent: true });
      return;
    }
    if (!S.state.me.audio || !S.state.me.audio.can_speak) {
      floatToast(t(S.state.me.silenced ? "loup.silenced" : "loup.mutedByPhase"), "error");
      return;
    }
    if (S.micRequesting) return;
    S.micRequesting = true;
    try {
      if (!S.micStream) {
        var stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          video: false
        });
        S.micStream = stream;
        S.micTrack = stream.getAudioTracks()[0] || null;
        if (S.micTrack) {
          S.micTrack.enabled = false;
          S.micTrack.onended = function () {
            S.micWanted = false;
            S.lastTransmit = null;
            applyLocalTransmitState();
          };
        }
        attachAnalyser(myId(), stream);
      }
      if (!S.micTrack) throw new Error("no_mic");
      S.micWanted = true;
      S.lastTransmit = null;
      applyLocalTransmitState();
      render();
      var ok = await sendAction({ type: "set_mic", on: true }, { silent: true });
      if (!ok) {
        S.micWanted = false;
        S.lastTransmit = null;
        applyLocalTransmitState();
        render();
      }
    } catch (err) {
      S.micWanted = false;
      floatToast(t("loup.micDenied"), "error");
      render();
    } finally {
      S.micRequesting = false;
    }
  }

  function syncServerMic() {
    if (S.sandbox || S.micSyncing || !S.state || !S.roomId) return;
    var me = S.state.me;
    if (!me || !me.audio || !me.audio.can_speak) return;
    var desired = !!(S.micWanted && S.micTrack);
    if (desired === !!me.mic) return;
    var now = Date.now();
    if (now - S.lastMicSync < 1400) return;
    S.lastMicSync = now;
    S.micSyncing = true;
    sendAction({ type: "set_mic", on: desired }, { silent: true }).then(function () {
      S.micSyncing = false;
    }, function () {
      S.micSyncing = false;
    });
  }

  /* ---------- WebRTC mesh ---------- */

  function ensureVoiceEngine() {
    if (S.sandbox) return;
    ensureAudioCtx();
    subscribeVoice();
    startMusicIfNeeded();
    playAllRemoteAudio();
  }

  function subscribeVoice() {
    if (!S.roomId || S.voiceChannel) return;
    var db = window.ZakiDB;
    if (!db || !db.client) return;
    var channel = db.client.channel("loup-room-" + S.roomId, {
      config: { broadcast: { self: false } }
    });
    channel.on("broadcast", { event: "rtc-signal" }, function (message) {
      if (message && message.payload) handleSignal(message.payload);
    });
    channel.subscribe(function (status) {
      if (status === "SUBSCRIBED") {
        S.voiceReady = true;
        reconcileVoice();
        playAllRemoteAudio();
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        S.voiceReady = false;
      }
    });
    S.voiceChannel = channel;
  }

  function unsubscribeVoice() {
    S.voiceReady = false;
    if (S.voiceChannel) {
      var channel = S.voiceChannel;
      S.voiceChannel = null;
      try {
        var db = window.ZakiDB;
        if (db && db.client) db.client.removeChannel(channel);
      } catch (err) {}
    }
  }

  function desiredPeers() {
    var set = {};
    if (!S.voiceReady || !S.state || !S.state.me || !S.state.me.audio) return set;
    var me = S.state.me;
    var mine = String(me.user_id);
    var ids = [];
    (me.audio.can_hear || []).forEach(function (id) { ids.push(String(id)); });
    (me.audio.heard_by || []).forEach(function (id) { ids.push(String(id)); });
    ids.forEach(function (id) {
      if (!id || id === mine) return;
      var p = playerById(id);
      if (!p || p.disconnected) return;
      set[id] = true;
    });
    return set;
  }

  function reconcileVoice() {
    if (S.sandbox || !S.voiceReady || !S.state) return;
    var wanted = desiredPeers();
    var peerIds = Object.keys(S.peers);
    peerIds.forEach(function (id) {
      if (!wanted[id]) closePeer(id, true);
    });
    Object.keys(wanted).forEach(function (id) {
      var entry = S.peers[id];
      if (!entry) {
        createPeer(id, myId() < id);
        return;
      }
      var now = Date.now();
      if (entry.initiator && !entry.remoteSet && now - entry.lastOfferAt > 7500 &&
          entry.pc && entry.pc.signalingState === "have-local-offer") {
        closePeer(id, false);
        createPeer(id, true);
      } else if (entry.pc && (entry.pc.connectionState === "failed" || entry.pc.connectionState === "closed")) {
        closePeer(id, false);
        createPeer(id, true);
      }
    });
    S.desired = wanted;
    applyLocalTransmitState();
  }

  function createPeer(peerId, initiator) {
    if (!peerId || S.peers[peerId]) return S.peers[peerId] || null;
    if (typeof window.RTCPeerConnection !== "function") return null;
    var pc;
    try { pc = new RTCPeerConnection(rtcConfig()); }
    catch (err) { return null; }

    var entry = {
      pc: pc,
      tx: null,
      initiator: !!initiator,
      remoteSet: false,
      pendingIce: [],
      lastOfferAt: 0,
      closed: false
    };
    try {
      entry.tx = pc.addTransceiver("audio", { direction: "sendrecv" });
    } catch (err) {
      try { entry.tx = pc.addTransceiver("audio"); } catch (err2) {}
    }
    S.peers[peerId] = entry;
    if (S.earlyIce[peerId] && S.earlyIce[peerId].length) {
      entry.pendingIce = S.earlyIce[peerId].slice();
      delete S.earlyIce[peerId];
    }

    pc.onicecandidate = function (event) {
      if (!event.candidate) return;
      var candidate = event.candidate;
      try { candidate = candidate.toJSON ? candidate.toJSON() : candidate; } catch (err) {}
      sendSignal(peerId, "candidate", candidate);
    };

    pc.ontrack = function (event) {
      var stream = event.streams && event.streams[0] ? event.streams[0] : null;
      if (!stream) {
        stream = S.remoteStreams[peerId] || new MediaStream();
        if (event.track) {
          try {
            if (stream.getTracks().indexOf(event.track) === -1) stream.addTrack(event.track);
          } catch (err) {}
        }
      }
      S.remoteStreams[peerId] = stream;
      attachRemoteAudio(peerId, stream);
    };

    pc.onconnectionstatechange = function () {
      if (entry.closed) return;
      if (pc.connectionState === "failed" || pc.connectionState === "closed") {
        setTimeout(function () {
          if (S.peers[peerId] === entry) closePeer(peerId, false);
        }, 700);
      }
    };

    S.lastTransmit = null;
    applyLocalTransmitState();
    if (initiator) makeOffer(peerId, entry);
    return entry;
  }

  async function makeOffer(peerId, entry) {
    if (!entry || entry.closed) return;
    try {
      var offer = await entry.pc.createOffer();
      if (entry.closed || S.peers[peerId] !== entry) return;
      await entry.pc.setLocalDescription(offer);
      entry.lastOfferAt = Date.now();
      var local = entry.pc.localDescription;
      sendSignal(peerId, "offer", { type: local.type, sdp: local.sdp });
    } catch (err) {
      if (S.peers[peerId] === entry) closePeer(peerId, false);
    }
  }

  function sendSignal(peerId, kind, data) {
    if (!S.voiceChannel || !S.voiceReady || !peerId) return;
    try {
      var promise = S.voiceChannel.send({
        type: "broadcast",
        event: "rtc-signal",
        payload: {
          to: String(peerId),
          from: myId(),
          kind: kind,
          data: data
        }
      });
      if (promise && promise.catch) promise.catch(function () {});
    } catch (err) {}
  }

  function handleSignal(payload) {
    if (!payload || !payload.to || !payload.from || !payload.kind) return;
    if (String(payload.to) !== myId()) return;
    var from = String(payload.from);
    if (!from || from === myId()) return;
    var known = playerById(from);
    if (!known) return;

    if (payload.kind === "candidate") {
      var candidate = payload.data;
      if (!candidate) return;
      var existing = S.peers[from];
      if (!existing) {
        S.earlyIce[from] = S.earlyIce[from] || [];
        if (S.earlyIce[from].length < 40) S.earlyIce[from].push(candidate);
        return;
      }
      if (existing.pc.remoteDescription) {
        try {
          var add = existing.pc.addIceCandidate(candidate);
          if (add && add.catch) add.catch(function () {});
        } catch (err) {}
      } else {
        existing.pendingIce.push(candidate);
      }
      return;
    }

    if (payload.kind === "bye") {
      closePeer(from, false);
      return;
    }

    if (payload.kind === "offer") {
      var entry = S.peers[from];
      if (entry && !entry.closed && entry.pc.signalingState !== "stable") {
        closePeer(from, false);
        entry = null;
      }
      if (!entry) entry = createPeer(from, false);
      if (!entry) return;
      handleOffer(from, entry, payload.data);
      return;
    }

    if (payload.kind === "answer") {
      var current = S.peers[from];
      if (!current || current.closed) return;
      handleAnswer(from, current, payload.data);
    }
  }

  async function handleOffer(from, entry, data) {
    if (!data || !data.sdp) return;
    try {
      await entry.pc.setRemoteDescription({ type: "offer", sdp: data.sdp });
      entry.remoteSet = true;
      flushIce(entry);
      var answer = await entry.pc.createAnswer();
      if (entry.closed) return;
      await entry.pc.setLocalDescription(answer);
      var local = entry.pc.localDescription;
      sendSignal(from, "answer", { type: local.type, sdp: local.sdp });
    } catch (err) {
      closePeer(from, false);
    }
  }

  async function handleAnswer(from, entry, data) {
    if (!data || !data.sdp) return;
    try {
      if (entry.pc.signalingState !== "have-local-offer") return;
      await entry.pc.setRemoteDescription({ type: "answer", sdp: data.sdp });
      entry.remoteSet = true;
      flushIce(entry);
    } catch (err) {
      closePeer(from, false);
    }
  }

  function flushIce(entry) {
    if (!entry || !entry.pc || !entry.pc.remoteDescription) return;
    var pending = entry.pendingIce || [];
    entry.pendingIce = [];
    pending.forEach(function (candidate) {
      try {
        var p = entry.pc.addIceCandidate(candidate);
        if (p && p.catch) p.catch(function () {});
      } catch (err) {}
    });
  }

  function attachRemoteAudio(peerId, stream) {
    if (!peerId || !stream || !S.audioSink) return;
    var audio = S.audioEls[peerId];
    if (!audio) {
      audio = document.createElement("audio");
      audio.autoplay = true;
      audio.setAttribute("playsinline", "");
      audio.setAttribute("webkit-playsinline", "");
      audio.className = "loup-remote-audio";
      S.audioSink.appendChild(audio);
      S.audioEls[peerId] = audio;
    }
    try { audio.srcObject = stream; } catch (err) {}
    audio.muted = !canHearPeer(peerId);
    playAudioEl(audio);
    attachAnalyser(peerId, stream);
  }

  function playAudioEl(audio) {
    if (!audio || audio.muted) return;
    try {
      var p = audio.play();
      if (p && p.catch) p.catch(function () {});
    } catch (err) {}
  }

  function playAllRemoteAudio() {
    Object.keys(S.audioEls).forEach(function (peerId) {
      var audio = S.audioEls[peerId];
      if (audio) {
        audio.muted = !canHearPeer(peerId);
        playAudioEl(audio);
      }
    });
  }

  function applyRemoteGating() {
    if (S.sandbox) return;
    Object.keys(S.audioEls).forEach(function (peerId) {
      var audio = S.audioEls[peerId];
      if (!audio) return;
      var audible = canHearPeer(peerId);
      audio.muted = !audible;
      if (audible) playAudioEl(audio);
    });
  }

  function closePeer(peerId, sendBye) {
    var entry = S.peers[peerId];
    if (!entry) return;
    entry.closed = true;
    if (sendBye) sendSignal(peerId, "bye", {});
    try {
      entry.pc.onicecandidate = null;
      entry.pc.ontrack = null;
      entry.pc.onconnectionstatechange = null;
      entry.pc.close();
    } catch (err) {}
    delete S.peers[peerId];
    var audio = S.audioEls[peerId];
    if (audio) {
      try { audio.pause(); audio.srcObject = null; } catch (err) {}
      if (audio.parentNode) audio.parentNode.removeChild(audio);
      delete S.audioEls[peerId];
    }
    if (S.analysers[peerId]) {
      try { S.analysers[peerId].source.disconnect(); } catch (err) {}
      delete S.analysers[peerId];
    }
    delete S.remoteStreams[peerId];
    delete S.speaking[peerId];
    S.lastTransmit = null;
    updateSpeakingClasses();
  }

  function closeAllPeers(sendBye) {
    Object.keys(S.peers).forEach(function (peerId) {
      closePeer(peerId, sendBye);
    });
    S.desired = {};
  }

  function cleanupVoiceEngine() {
    closeAllPeers(true);
    unsubscribeVoice();
    stopSpeakingLoop();
    S.speaking = {};
    if (S.micStream) {
      try { S.micStream.getTracks().forEach(function (track) { track.stop(); }); } catch (err) {}
    }
    S.micStream = null;
    S.micTrack = null;
    S.micWanted = false;
    S.lastTransmit = null;
    if (S.analysers[myId()]) delete S.analysers[myId()];
    if (S.audioCtx) {
      try { S.audioCtx.close(); } catch (err) {}
      S.audioCtx = null;
    }
    S.analysers = {};
    Object.keys(S.audioEls).forEach(function (peerId) {
      var audio = S.audioEls[peerId];
      if (audio && audio.parentNode) audio.parentNode.removeChild(audio);
    });
    S.audioEls = {};
    S.remoteStreams = {};
    S.earlyIce = {};
  }

  /* ---------- الموسيقى ---------- */

  function startMusicIfNeeded() {
    if (!S.musicOn || !S.roomId) return;
    startMusic();
  }

  function startMusic() {
    if (!S.musicOn || S.musicCtx) return;
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    try {
      var ctx = new Ctx();
      var master = ctx.createGain();
      master.gain.value = 0.0001;
      master.connect(ctx.destination);
      var filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 420;
      filter.Q.value = 0.7;
      var swell = ctx.createGain();
      swell.gain.value = 0.55;
      filter.connect(swell);
      swell.connect(master);

      var o1 = ctx.createOscillator();
      o1.type = "sine";
      o1.frequency.value = 110;
      var g1 = ctx.createGain();
      g1.gain.value = 0.34;
      o1.connect(g1);
      g1.connect(filter);
      o1.start();

      var o2 = ctx.createOscillator();
      o2.type = "triangle";
      o2.frequency.value = 164.81;
      var g2 = ctx.createGain();
      g2.gain.value = 0.13;
      o2.connect(g2);
      g2.connect(filter);
      o2.start();

      var lfo = ctx.createOscillator();
      lfo.type = "sine";
      lfo.frequency.value = 0.07;
      var lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.3;
      lfo.connect(lfoGain);
      lfoGain.connect(swell.gain);
      lfo.start();

      master.gain.exponentialRampToValueAtTime(0.06, ctx.currentTime + 2.6);
      S.musicCtx = ctx;
      S.musicNodes = [o1, o2, lfo];

      var notes = [220, 261.63, 196, 174.61, 246.94, 220];
      var index = 0;
      S.musicTimer = setInterval(function () {
        if (!S.musicCtx || !S.musicOn) return;
        try {
          if (S.musicCtx.state === "suspended") S.musicCtx.resume();
          var at = S.musicCtx.currentTime;
          var osc = S.musicCtx.createOscillator();
          osc.type = "sine";
          osc.frequency.value = notes[index++ % notes.length] / 2;
          var gain = S.musicCtx.createGain();
          gain.gain.setValueAtTime(0.0001, at);
          gain.gain.exponentialRampToValueAtTime(0.028, at + 0.9);
          gain.gain.exponentialRampToValueAtTime(0.0001, at + 3.4);
          osc.connect(gain);
          gain.connect(S.musicCtx.destination);
          osc.start(at);
          osc.stop(at + 3.6);
        } catch (err) {}
      }, 3400);

      if (ctx.state === "suspended") ctx.resume().catch(function () {});
    } catch (err) {
      S.musicCtx = null;
    }
  }

  function stopMusic() {
    if (S.musicTimer) {
      clearInterval(S.musicTimer);
      S.musicTimer = null;
    }
    (S.musicNodes || []).forEach(function (node) {
      try { node.stop(); } catch (err) {}
      try { node.disconnect(); } catch (err) {}
    });
    S.musicNodes = [];
    if (S.musicCtx) {
      try { S.musicCtx.close(); } catch (err) {}
      S.musicCtx = null;
    }
  }

  function toggleMusic() {
    S.musicOn = !S.musicOn;
    try { localStorage.setItem(MUSIC_KEY, S.musicOn ? "1" : "0"); } catch (err) {}
    if (S.musicOn) startMusicIfNeeded();
    else stopMusic();
    render();
  }

  /* ---------- التهيئة والتنظيف ---------- */

  function ensureInit() {
    if (S.inited) return;
    ensureDom();
    S.inited = true;
    setTimeout(restoreSession, 900);
  }

  function refresh() {
    if (!S.inited) return;
    if (S.open) render();
    updateReturnPill();
  }

  function dispose() {
    stopPolling();
    cleanupVoiceEngine();
    stopMusic();
    clearSession();
    S.roomId = null;
    S.state = null;
    S.lastEventId = 0;
    S.lastPhaseKey = "";
    S.lastSig = "";
    S.minimized = false;
    S.view = null;
    S.open = false;
    S.chatOpen = false;
    S.settingsOpen = false;
    S.confirmLeave = false;
    S.confirmCloseRoom = false;
    S.micWanted = false;
    S.silenceMode = false;
    S.infectMode = false;
    S.sandbox = false;
    S.sandboxModel = null;
    S.sandboxSaved = null;
    S.seerShown = "";
    S.seerResult = null;
    S.leaving = false;
    S.busy = false;
    hideRoot();
    hidePill();
    closeProfileOverlay();
  }

  window.ZakiLoup = {
    openCreate: openCreate,
    openJoin: openJoin,
    showRoom: showRoom,
    minimize: minimizeRoom,
    hasRoom: function () { return !!((S.roomId || S.sandbox) && S.state); },
    refresh: refresh,
    dispose: dispose,
    leave: function () {
      if (S.roomId) {
        S.confirmLeave = true;
        S.settingsOpen = false;
        if (S.open) render();
      }
    },
    getState: function () { return S.state; }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", ensureInit);
  } else {
    ensureInit();
  }
})();
