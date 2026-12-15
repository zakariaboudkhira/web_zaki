/* ============================================================
   ZAKI CHESS · شاشة اللعب + إدارة المباراة
   ============================================================ */
(function (root) {
  "use strict";

  var ZC = (root.ZakiChess = root.ZakiChess || {});
  var E = ZC.Engine;

  var ICONS = {
    exit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>',
    chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
    flag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4"/><path d="M5 5h12l-2 3 2 3H5"/></svg>',
    send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m22 2-7 20-4-9-9-4z"/></svg>',
    reset: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/></svg>',
    trophy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21h8"/><path d="M12 17v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4a3 3 0 0 0 3 3"/><path d="M17 6h3a3 3 0 0 1-3 3"/></svg>',
    logo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>'
  };

  function T(key, vars) {
    return root.ZakiI18n ? root.ZakiI18n.t(key, vars) : key;
  }
  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function initialOf(name) {
    return (String(name || "?").trim().charAt(0) || "?").toUpperCase();
  }
  function pad2(n) { return n < 10 ? "0" + n : String(n); }

  var ctx = { getMe: null, isPreview: null, toast: null, notify: null };
  var G = null;
  var screen = null;
  var screenLang = null;
  var board = null;
  var tickTimer = null;
  var tickLastSec = -1;
  var inviteEl = null;
  var pendingInvite = null;
  var hostInvite = null; // { friend, resolve } waiting for response
  var invHandlers = { onInvite: null, onResponse: null };

  /* ============================================================
     أدوات عامة
     ============================================================ */

  function meInfo() {
    var me = (ctx.getMe && ctx.getMe()) || {};
    var name = me.name || me.display_name || me.username || "Player";
    return {
      id: me.id || null,
      code: String(me.code || me.user_code || "").toLowerCase(),
      name: name,
      initials: initialOf(name)
    };
  }

  function timeOptions() {
    return [
      { v: 600, key: "chess.time10" },
      { v: 900, key: "chess.time15" },
      { v: 1200, key: "chess.time20" },
      { v: 1800, key: "chess.time30" },
      { v: 3600, key: "chess.time60" },
      { v: 0, key: "chess.noTime" }
    ];
  }

  function formatClock(ms) {
    var sec = Math.max(0, Math.ceil(ms / 1000));
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return pad2(m) + ":" + pad2(s);
  }

  /* العرض المسطّح 2D فقط */
  function savedView() { return "2d"; }

  function saveView() {
    try { localStorage.setItem("zaki_chess_view", "2d"); } catch (e) {}
  }

  /* ============================================================
     بناء شاشة اللعب
     ============================================================ */

  function ensureScreen() {
    var lang = (root.ZakiI18n && root.ZakiI18n.getLang) ? root.ZakiI18n.getLang() : "ar";
    if (screen && screenLang === lang) return screen;
    // إعادة البناء عند تغيير اللغة (خارج مباراة مفتوحة) لتتبع النافذة لغة التطبيق.
    if (screen && !screen.classList.contains("is-open")) {
      if (screen.parentNode) screen.parentNode.removeChild(screen);
      screen = null;
      board = null;
    }
    if (screen) return screen;
    screen = document.createElement("div");
    screen.className = "zc-screen";
    screen.id = "zakiChessScreen";
    screen.setAttribute("role", "dialog");
    screen.setAttribute("aria-modal", "true");
    screen.innerHTML =
      '<div class="zc-head">' +
        '<button type="button" class="zc-icon-btn" data-act="exit" aria-label="' + esc(T("common.close")) + '">' + ICONS.exit + '</button>' +
        '<div class="zc-title">' + esc(T("chess.title")) + '<span class="zc-title-sep" data-ref="modeSep"> · </span><b data-ref="modeLabel"></b></div>' +
        '<span class="zc-head-spacer" aria-hidden="true"></span>' +
      '</div>' +
      '<div class="zc-players"><div class="zc-player" data-ref="topPlayer"></div></div>' +
      '<div class="zc-stage">' +
        '<div class="zcb-host"></div>' +
        '<div class="zc-waiting" data-ref="waiting" hidden>' +
          '<div class="zc-wait-media">' + ((root.RenzerLoad && root.RenzerLoad.html("is-sm")) || '<div class="zc-spinner"></div>') + '</div>' +
          '<h3 data-ref="waitingTitle"></h3>' +
          '<p data-ref="waitingSub"></p>' +
          '<button type="button" class="zc-action is-danger" data-act="cancelWait">' + esc(T("common.cancel")) + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="zc-players"><div class="zc-player" data-ref="bottomPlayer"></div></div>' +
      '<div class="zc-bar">' +
        '<button type="button" class="zc-action zc-action-icon zc-chat-btn" data-act="chat" aria-label="' + esc(T("chess.chat")) + '" title="' + esc(T("chess.chat")) + '">' +
          ICONS.chat + '<span class="zc-badge" data-ref="unread" hidden>0</span>' +
        '</button>' +
        '<button type="button" class="zc-action is-danger zc-action-icon" data-act="resign" aria-label="' + esc(T("chess.resign")) + '" title="' + esc(T("chess.resign")) + '">' + ICONS.flag + '</button>' +
      '</div>' +
      '<div class="zc-chat" data-ref="chatPanel">' +
        '<div class="zc-chat-top">' +
          '<span class="zc-chat-title">' + esc(T("chess.chatTitle")) + '</span>' +
          '<button type="button" class="zc-icon-btn zc-chat-close" data-act="closeChat" aria-label="' + esc(T("common.close")) + '">' + ICONS.exit + '</button>' +
        '</div>' +
        '<div class="zc-chat-list" data-ref="chatList"></div>' +
        '<form class="zc-chat-form" data-ref="chatForm">' +
          '<input type="text" class="zc-chat-input" data-ref="chatInput" maxlength="500" autocomplete="off" placeholder="' + esc(T("chess.chatPh")) + '" />' +
          '<button type="submit" class="zc-chat-send" aria-label="' + esc(T("chess.send")) + '">' + ICONS.send + '</button>' +
        '</form>' +
      '</div>' +
      '<div class="zc-overlay" data-overlay="result"><div class="zc-dialog" data-ref="resultDialog"></div></div>' +
      '<div class="zc-overlay" data-overlay="confirm"><div class="zc-dialog" data-ref="confirmDialog"></div></div>' +
      '<div class="zc-overlay" data-overlay="promo"><div class="zc-dialog" data-ref="promoDialog"></div></div>';

    document.body.appendChild(screen);

    screen.addEventListener("click", onScreenClick);
    screen.querySelector('[data-ref="chatForm"]').addEventListener("submit", function (ev) {
      ev.preventDefault();
      sendChat();
    });

    ZC.Pieces.ensureDefs();
    screenLang = lang;
    return screen;
  }

  function ref(name) {
    return screen ? screen.querySelector('[data-ref="' + name + '"]') : null;
  }

  function ensureBoard() {
    if (board) return board;
    var host = screen.querySelector(".zcb-host");
    board = ZC.Board.create(host, {
      mode: savedView(),
      orientation: "w",
      onSquare: onSquare
    });
    applyBoardLook();
    return board;
  }

  // يطبّق الرقعة والقطع المختارين على لوحة موجودة (يتغير بين المباريات)
  function applyBoardLook() {
    if (!board || !board.root) return;
    var rootEl = board.root;
    var g = G || null;
    var style = (g && g.pieceStyle) === "wood" ? "wood" : "normal";
    if (ZC.Pieces && ZC.Pieces.setStyle) ZC.Pieces.setStyle(style);
    if (g && g.board) {
      rootEl.classList.add("has-board");
      rootEl.style.backgroundImage = 'url("chess-pieces/boards/' + g.board + '.png")';
    } else {
      rootEl.classList.remove("has-board");
      rootEl.style.backgroundImage = "";
    }
  }

  /* ============================================================
     بدء المباريات
     ============================================================ */

  function newBaseGame(opts) {
    return {
      id: opts.id || null,
      mode: opts.mode || "practice",
      host: !!opts.host,
      state: E.initial(),
      history: [E.positionKey(E.initial())],
      sans: [],
      lastMove: null,
      selected: null,
      legal: [],
      clocks: { w: 0, b: 0 },
      timeControl: opts.timeControl || 0,
      turnStartedAt: Date.now(),
      status: opts.status || "waiting",
      result: null,
      myColor: opts.myColor || "both",
      orientation: opts.orientation || "w",
      players: opts.players || {
        w: { name: T("chess.white"), initials: "W", code: null, isMe: false },
        b: { name: T("chess.black"), initials: "B", code: null, isMe: false }
      },
      view: "2d",
      board: opts.board || null,
      pieceStyle: opts.pieceStyle || "normal",
      chat: [],
      unread: 0,
      chatOpen: false,
      online: null,
      hostColor: opts.hostColor || null,
      onlineSeen: { w: false, b: false },
      ticked: {},
      pendingPromo: null
    };
  }

  function openScreen() {
    ensureScreen();
    ensureBoard();
    applyBoardLook();
    screen.classList.add("is-open");
    screen.style.display = "flex";
    closeOverlays();
  }

  function closeScreen() {
    if (!screen) return;
    screen.classList.remove("is-open");
    screen.style.display = "none";
  }

  function closeOverlays() {
    if (!screen) return;
    Array.prototype.forEach.call(screen.querySelectorAll(".zc-overlay"), function (o) {
      o.classList.remove("is-open");
    });
  }

  function openOverlay(name) {
    var o = screen.querySelector('.zc-overlay[data-overlay="' + name + '"]');
    if (o) o.classList.add("is-open");
  }

  function closeOverlay(name) {
    var o = screen.querySelector('.zc-overlay[data-overlay="' + name + '"]');
    if (o) o.classList.remove("is-open");
  }

  function startPractice(view, config) {
    cleanupGame(false);
    var me = meInfo();
    G = newBaseGame({
      mode: "practice",
      timeControl: 0,
      status: "playing",
      myColor: "both",
      orientation: "w",
      view: "2d",
      board: (config && config.board) || null,
      pieceStyle: (config && config.pieceStyle) || "normal",
      players: {
        w: { name: T("chess.white"), initials: "W", code: null, isMe: false },
        b: { name: T("chess.black"), initials: "B", code: null, isMe: false }
      }
    });
    openScreen();
    hideWaiting();
    board.setView(G.view);
    board.setOrientation("w");
    syncViewButtons();
    board.render(G.state);
    board.setMarks({});
    updateAll();
    closeOverlays();
    startTick();
    ZC.Sound.unlock();
    ZC.Sound.start();
  }

  function setupOnlineBase(id, host, config) {
    var me = meInfo();
    var other = config.opponent || { name: "…", initials: "?", code: null, isMe: false };
    var myColor = config.myColor || "w";
    var players = {};
    players[myColor] = { name: me.name, initials: me.initials, code: me.code, isMe: true };
    players[E.other(myColor)] = { name: other.name, initials: initialOf(other.name), code: other.code || null, isMe: false };

    G = newBaseGame({
      id: id,
      mode: "online",
      host: host,
      timeControl: config.timeControl,
      status: "waiting",
      myColor: myColor,
      orientation: myColor,
      view: "2d",
      players: players,
      hostColor: config.hostColor || null,
      board: config.board || null,
      pieceStyle: config.pieceStyle || "normal"
    });
    var ms0 = G.timeControl ? G.timeControl * 1000 : 0;
    G.clocks = { w: ms0, b: ms0 };
    openScreen();
    board.setView(G.view);
    board.setOrientation(G.orientation);
    syncViewButtons();
    board.render(G.state);
    board.setMarks({});
    updateAll();
    startTick();
  }

  function startHost(config) {
    // config: { friend, timeControl, hostColor, view }
    if (!ZC.Online.available()) {
      toast(T("chess.offlineError"));
      return;
    }
    cleanupGame(false);
    var id = "g" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    var me = meInfo();
    setupOnlineBase(id, true, {
      myColor: "w",
      opponent: { name: config.friend.display_name || config.friend.username, code: config.friend.user_code },
      timeControl: config.timeControl,
      hostColor: config.hostColor,
      view: "2d",
      board: config.board || null,
      pieceStyle: config.pieceStyle || "normal"
    });
    attachGameChannel(id);
    showWaiting(T("chess.waitingTitle", { name: config.friend.display_name || config.friend.username }), T("chess.waitingSub"));
    hostInvite = { id: id, friend: config.friend };

    ZC.Online.sendInvite(config.friend.user_code, {
      gameId: id,
      from: { code: me.code, name: me.name },
      timeControl: config.timeControl,
      hostColor: config.hostColor,
      view: "2d",
      board: config.board || null,
      pieceStyle: config.pieceStyle || "normal"
    });
  }

  function startGuest(invite) {
    if (!ZC.Online.available()) return;
    cleanupGame(false);
    var me = meInfo();
    var friend = invite.from || {};
    // لون المضيف قد يكون محددًا أو عشوائيًا؛ الضيف يأخذ اللون الآخر
    var hostColor = invite.hostColor === "b" ? "b" : "w";
    var guestColor = E.other(hostColor);
    setupOnlineBase(invite.gameId, false, {
      myColor: guestColor,
      opponent: { name: friend.name, code: friend.code },
      timeControl: invite.timeControl,
      view: "2d",
      board: invite.board || null,
      pieceStyle: invite.pieceStyle || "normal"
    });
    G.hostColor = hostColor;
    attachGameChannel(invite.gameId);
    showWaiting(T("chess.connecting"), T("chess.connectingSub"));
    if (G.online) G.online.hello({ from: { code: me.code, name: me.name } });
  }

  function attachGameChannel(gameId) {
    var me = meInfo();
    if (!G.online) {
      G.online = ZC.Online.joinGame(gameId, me, {
        onState: onRemoteState,
        onMove: onRemoteMove,
        onChat: onRemoteChat,
        onResign: onRemoteResign,
        onRematch: onRemoteRematch,
        onHello: onRemoteHello,
        onSyncRequest: onRemoteSyncRequest,
        onBye: onRemoteBye,
        onPresence: onRemotePresence,
        onStatus: function (status) {
          if (status === "joined" && G && G.mode === "online") {
            if (G.host && G.status === "playing") sendSnapshot();
            if (!G.host && G.status === "playing") G.online.syncRequest({ from: me.code });
          }
        }
      });
    }
    updatePresenceDots([me.code]);
  }

  function cleanupGame(keepScreen) {
    stopTick();
    if (G) {
      if (G.online) {
        try { G.online.close(); } catch (e) {}
      }
    }
    G = null;
    hostInvite = null;
    if (screen) {
      ref("chatPanel").classList.remove("is-open");
      closeOverlays();
      if (!keepScreen) closeScreen();
    }
    if (inviteEl) inviteEl.classList.remove("is-open");
    pendingInvite = null;
  }

  /* ============================================================
     الدعوات + الاستجابة
     ============================================================ */

  function ensureInviteEl() {
    if (inviteEl) return inviteEl;
    inviteEl = document.createElement("div");
    inviteEl.className = "zci";
    inviteEl.id = "zakiChessInvite";
    inviteEl.innerHTML =
      '<div class="zci-card">' +
        '<div class="zci-av" data-ref="av"></div>' +
        '<div class="zci-name" data-ref="name"></div>' +
        '<div class="zci-sub">' + esc(T("chess.inviteSub")) + '</div>' +
        '<div class="zci-meta" data-ref="meta"></div>' +
        '<div class="zci-actions">' +
          '<button type="button" data-zci="decline">' + esc(T("chess.decline")) + '</button>' +
          '<button type="button" class="is-accept" data-zci="accept">' + esc(T("chess.accept")) + '</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(inviteEl);
    inviteEl.addEventListener("click", function (ev) {
      var btn = ev.target.closest("[data-zci]");
      if (!btn) return;
      var action = btn.getAttribute("data-zci");
      var inv = pendingInvite;
      inviteEl.classList.remove("is-open");
      pendingInvite = null;
      if (!inv) return;
      if (action === "accept") {
        var me = meInfo();
        ZC.Online.respond(inv.from.code, {
          type: "accept",
          gameId: inv.gameId,
          from: { code: me.code, name: me.name }
        });
        startGuest(inv);
      } else {
        ZC.Online.respond(inv.from.code, { type: "decline", gameId: inv.gameId });
      }
    });
    return inviteEl;
  }

  function timeLabel(tc) {
    var found = null;
    timeOptions().forEach(function (o) { if (o.v === tc) found = o; });
    return found ? T(found.key) : formatClock(tc * 1000);
  }

  function handleInvite(payload) {
    if (!payload || !payload.gameId || !payload.from || !payload.from.code) return;
    if (G && G.status !== "finished") {
      // مشغول بمباراة أخرى
      ZC.Online.respond(payload.from.code, { type: "decline", gameId: payload.gameId, busy: true });
      return;
    }
    pendingInvite = payload;
    ensureInviteEl();
    inviteEl.querySelector('[data-ref="av"]').textContent = initialOf(payload.from.name);
    inviteEl.querySelector('[data-ref="name"]').textContent = T("chess.inviteTitle", { name: payload.from.name || payload.from.code });
    inviteEl.querySelector('[data-ref="meta"]').innerHTML =
      (payload.timeControl ? '<span class="zci-pill">' + esc(timeLabel(payload.timeControl)) + '</span>' : '') +
      '<span class="zci-pill">' + esc("2D") + '</span>';
    inviteEl.classList.add("is-open");

    if (ctx.notify) {
      try {
        ctx.notify(T("chess.inviteNotifTitle", { name: payload.from.name || "" }), T("chess.inviteNotifBody"));
      } catch (e) {}
    }
  }

  function handleInviteResponse(payload) {
    if (!payload || !hostInvite || payload.gameId !== hostInvite.id) return;
    if (payload.type === "decline") {
      toast(payload.busy ? T("chess.busyDecline") : T("chess.declined"));
      cleanupGame(false);
      return;
    }
    if (payload.type !== "accept" || !G || G.status !== "waiting" || !G.host) return;

    // تحديد الألوان
    var hostColor = G.hostColor || "w";
    if (hostColor !== "w" && hostColor !== "b") {
      hostColor = Math.random() < 0.5 ? "w" : "b";
    }
    var guestColor = E.other(hostColor);
    var me = meInfo();
    var guest = payload.from || hostInvite.friend || {};
    var guestName = guest.name || hostInvite.friend.display_name || hostInvite.friend.username;

    G.myColor = hostColor;
    G.orientation = hostColor;
    G.hostColor = hostColor;
    G.players = {};
    G.players[hostColor] = { name: me.name, initials: me.initials, code: me.code, isMe: true };
    G.players[guestColor] = { name: guestName, initials: initialOf(guestName), code: guest.code || String(hostInvite.friend.user_code).toLowerCase(), isMe: false };

    beginOnlinePlay();
    if (G.online) G.online.state(snapshot());
    if (hostInvite && hostInvite.id === G.id) hostInvite.responded = true;
  }

  function beginOnlinePlay() {
    if (!G) return;
    var ms = G.timeControl ? G.timeControl * 1000 : 0;
    G.clocks = { w: ms, b: ms };
    G.turnStartedAt = Date.now();
    G.status = "playing";
    hideWaiting();
    board.setOrientation(G.orientation);
    board.setInteractive(true);
    board.render(G.state);
    board.setMarks({});
    updateAll();
    closeOverlays();
    ZC.Sound.unlock();
    ZC.Sound.start();
  }

  /* ============================================================
     المزامنة
     ============================================================ */

  function publicPlayer(p) {
    if (!p) return p;
    return { name: p.name, initials: p.initials, code: p.code };
  }

  function snapshot() {
    return {
      fen: E.toFen(G.state),
      clocks: { w: G.clocks.w, b: G.clocks.b },
      turnStartedAt: G.turnStartedAt,
      sentAt: Date.now(),
      status: G.status,
      result: G.result,
      timeControl: G.timeControl,
      hostColor: G.hostColor || null,
      white: publicPlayer(G.players.w),
      black: publicPlayer(G.players.b),
      sans: G.sans.slice(),
      lastMove: G.lastMove
    };
  }

  function sendSnapshot() {
    if (G && G.mode === "online" && G.online && G.status !== "waiting") {
      G.online.state(snapshot());
    }
  }

  function markMe(player) {
    if (!player) return player;
    var me = meInfo();
    var out = { name: player.name, initials: player.initials, code: player.code };
    out.isMe = !!(player.code && me.code && String(player.code).toLowerCase() === String(me.code).toLowerCase());
    return out;
  }

  function onRemoteState(p) {
    if (!G || G.mode !== "online" || !p || !p.fen) return;
    var wasFinished = G.status === "finished";
    G.timeControl = p.timeControl || 0;

    // للضيف: تحديد لون المضيف الحقيقي (بعد حسم العشوائي) وقلب الرقعة حسب لونه
    if (!G.host && (p.hostColor === "w" || p.hostColor === "b")) {
      G.myColor = E.other(p.hostColor);
      G.orientation = G.myColor;
      G.hostColor = p.hostColor;
    }

    if (p.white) G.players.w = markMe(p.white);
    if (p.black) G.players.b = markMe(p.black);
    G.sans = Array.isArray(p.sans) ? p.sans : [];
    G.lastMove = p.lastMove || null;
    if (p.clocks) G.clocks = { w: p.clocks.w, b: p.clocks.b };
    var lag = Math.max(0, Math.min(4000, (p.sentAt || Date.now()) - (Date.now())));
    var elapsed = Math.max(0, (p.sentAt || Date.now()) - (p.turnStartedAt || Date.now()));
    G.turnStartedAt = Date.now() - elapsed - lag;
    G.state = E.parse(p.fen);
    G.history = [E.positionKey(G.state)];
    G.selected = null;
    G.legal = [];

    if (p.status === "finished" && p.result) {
      G.status = "playing"; // للسماح لـfinishGame بالتنفيذ
      hideWaiting();
      board.render(G.state);
      finishGame(p.result.result, p.result.reason, { remote: true });
      return;
    }

    if (G.status === "waiting") {
      beginOnlinePlay();
      // إعادة تطبيق الحالة بعد البدء
      G.state = E.parse(p.fen);
      board.render(G.state);
      if (p.lastMove) board.setMarks({ last: p.lastMove, check: checkSquare() });
      updateAll();
      return;
    }

    hideWaiting();
    board.setOrientation(G.orientation);
    board.render(G.state);
    updateMarks();
    updateAll();
    if (!wasFinished && G.status === "playing") {
      var st = E.status(G.state, G.history);
      if (st.over) finishGame(st.result, st.reason, { remote: true });
    }
  }

  function onRemoteMove(p) {
    if (!G || G.mode !== "online" || !p || G.status !== "playing") return;
    // إن كانت الحركة تخصّني (أُعيدت إليّ) تجاهل
    if (p.by && p.by === G.myColor) return;

    var move = { from: p.from, to: p.to, promo: p.promo || null };
    var legal = E.legalMoves(G.state, move.from.r, move.from.f);
    var valid = null;
    for (var i = 0; i < legal.length; i++) {
      if (legal[i].to.r === move.to.r && legal[i].to.f === move.to.f) { valid = legal[i]; break; }
    }
    if (!valid) {
      if (G.online) G.online.syncRequest({ from: meInfo().code });
      return;
    }
    if (valid.promo && !move.promo) move.promo = "q";
    applyMoveLocal(move, { remote: true });
    if (p.fen && p.fen !== E.toFen(G.state)) {
      // تصحيح عدم التزامن
      if (G.online) G.online.syncRequest({ from: meInfo().code });
    }
  }

  function onRemoteChat(p) {
    if (!G || !p || !p.body) return;
    addChatMessage(p);
  }

  function onRemoteResign(p) {
    if (!G || G.status !== "playing") return;
    var loser = p.by || E.other(G.myColor);
    finishGame(E.other(loser), "resign", { remote: true });
  }

  function onRemoteRematch(p) {
    if (!G || G.mode !== "online") return;
    if (G.status !== "finished") return;
    startRematch();
  }

  function onRemoteHello(p) {
    if (!G || !G.host) return;
    if (G.status === "playing") sendSnapshot();
  }

  function onRemoteSyncRequest(p) {
    if (!G) return;
    if (G.host && G.status !== "waiting") sendSnapshot();
  }

  function onRemoteBye() {
    if (!G || G.mode !== "online") return;
    var oc = E.other(G.myColor);
    G.onlineSeen[oc] = false;
    updatePresenceDots([meInfo().code]);
  }

  function onRemotePresence(codes) {
    if (!G || G.mode !== "online") return;
    updatePresenceDots(codes || []);
    if (G.host && G.status === "playing") {
      // عند عودة الخصم أعد إرسال الحالة
      var oc = E.other(G.myColor);
      var p = G.players[oc];
      if (p && p.code && codes.indexOf(String(p.code).toLowerCase()) !== -1) {
        if (!G._wasPresent) { G._wasPresent = true; sendSnapshot(); }
      } else {
        G._wasPresent = false;
      }
    }
  }

  /* ============================================================
     الحركة والاختيار
     ============================================================ */

  function canControlTurn() {
    if (!G) return false;
    if (G.mode === "practice") return true;
    return G.myColor === G.state.turn;
  }

  function checkSquare() {
    if (!G) return null;
    if (!E.isCheck(G.state, G.state.turn)) return null;
    return E.findKing(G.state, G.state.turn);
  }

  function onSquare(sq) {
    if (!G || G.status !== "playing") return;
    if (G.pendingPromo) return;
    if (!canControlTurn()) {
      // نقر على قطعة الخصم قد يكون لتحديدها؟ لا، تجاهل
      if (G.selected) { G.selected = null; G.legal = []; updateMarks(); }
      return;
    }
    if (G.selected) {
      for (var i = 0; i < G.legal.length; i++) {
        var m = G.legal[i];
        if (m.to.r === sq.r && m.to.f === sq.f) {
          chooseMove(G.selected, m);
          return;
        }
      }
    }
    var piece = G.state.board[sq.r][sq.f];
    if (piece && piece.c === G.state.turn) {
      if (G.selected && G.selected.r === sq.r && G.selected.f === sq.f) {
        G.selected = null;
        G.legal = [];
      } else {
        G.selected = { r: sq.r, f: sq.f };
        G.legal = E.legalMoves(G.state, sq.r, sq.f);
        ZC.Sound.unlock();
        ZC.Sound.select();
      }
      updateMarks();
    } else if (G.selected) {
      G.selected = null;
      G.legal = [];
      updateMarks();
    }
  }

  function chooseMove(from, move) {
    if (move.promo) {
      G.pendingPromo = { from: from, move: move };
      showPromoPicker(G.state.board[from.r][from.f].c);
      return;
    }
    G.selected = null;
    G.legal = [];
    applyMoveLocal({ from: move.from, to: move.to, promo: null, castle: move.castle, ep: move.ep }, {});
  }

  function showPromoPicker(color) {
    var dlg = ref("promoDialog");
    var pieces = ["q", "r", "b", "n"];
    dlg.innerHTML = '<h3>' + esc(T("chess.promote")) + '</h3>' +
      '<div class="zc-promo-row">' +
      pieces.map(function (t) {
        return '<button type="button" class="zc-promo-btn" data-promo="' + t + '" aria-label="' + t + '">' +
          ZC.Pieces.flat(t, color) + '</button>';
      }).join("") + '</div>';
    openOverlay("promo");
  }

  function confirmPromo(type) {
    if (!G || !G.pendingPromo) return;
    var pending = G.pendingPromo;
    G.pendingPromo = null;
    closeOverlay("promo");
    G.selected = null;
    G.legal = [];
    applyMoveLocal({ from: pending.from, to: pending.move.to, promo: type, castle: pending.move.castle, ep: pending.move.ep }, {});
  }

  function applyMoveLocal(move, opts) {
    opts = opts || {};
    if (!G || G.status !== "playing") return;
    var st = G.state;
    var piece = st.board[move.from.r] && st.board[move.from.f];
    if (!piece) return;

    // التحقق من القانونية
    var legal = E.legalMoves(st, move.from.r, move.from.f);
    var found = null;
    for (var i = 0; i < legal.length; i++) {
      if (legal[i].to.r === move.to.r && legal[i].to.f === move.to.f) { found = legal[i]; break; }
    }
    if (!found) return;
    if (found.castle) move.castle = found.castle;
    if (found.promo && !move.promo) move.promo = "q";
    if (found.ep) move.ep = true;

    var mover = st.turn;
    var nowTs = Date.now();
    if (G.timeControl) {
      var spent = Math.max(0, nowTs - G.turnStartedAt);
      G.clocks[mover] = Math.max(0, G.clocks[mover] - spent);
    }

    var san = E.toSan(st, move);
    var res = E.apply(st, move);
    if (!res) return;

    G.state = res.state;
    G.history.push(E.positionKey(G.state));
    G.sans.push(san);
    G.lastMove = { from: move.from, to: move.to };
    G.turnStartedAt = nowTs;
    G.selected = null;
    G.legal = [];
    G.pendingPromo = null;

    board.render(G.state, { from: move.from, to: move.to });

    // الأصوات
    if (res.captured) ZC.Sound.capture();
    else if (res.castle) ZC.Sound.castle();
    else if (G.mode === "practice" || mover === G.myColor) ZC.Sound.move();
    else ZC.Sound.move();

    var stt = E.status(G.state, G.history);
    if (stt.over) {
      finishGame(stt.result, stt.reason, opts);
    } else {
      if (stt.check) ZC.Sound.check();
      updateMarks();
      updateAll();
    }

    if (G && G.mode === "online" && !opts.remote && G.online) {
      G.online.move({
        from: move.from,
        to: move.to,
        promo: move.promo || null,
        fen: E.toFen(G.state),
        by: mover,
        clocks: { w: G.clocks.w, b: G.clocks.b },
        turnStartedAt: G.turnStartedAt,
        san: san
      });
    }
  }

  function updateMarks() {
    if (!board || !G) return;
    if (G.status !== "playing") {
      board.setMarks({ last: G.lastMove });
      return;
    }
    board.setMarks({
      selected: G.selected,
      moves: G.legal,
      last: G.lastMove,
      check: checkSquare()
    });
  }

  /* ============================================================
     الإنهاء والنتيجة
     ============================================================ */

  function finishGame(result, reason, opts) {
    opts = opts || {};
    if (!G || G.status === "finished") return;
    G.status = "finished";
    G.result = { result: result, reason: reason };
    G.selected = null;
    G.legal = [];
    stopTick();
    G.chatOpen = false;
    if (ref("chatPanel")) ref("chatPanel").classList.remove("is-open");
    updateMarks();
    updateAll();

    if (reason === "resign" || reason === "timeout") {
      // صوت التحطم لمن خسر
      if (G.mode === "practice" || result !== G.myColor) ZC.Sound.lose();
      else ZC.Sound.win();
    } else if (result === "draw") {
      ZC.Sound.draw();
    } else if (G.mode === "practice" || result === G.myColor) {
      ZC.Sound.win();
    } else {
      ZC.Sound.lose();
    }

    showResult();

    if (G.mode === "online" && !opts.remote && G.online) {
      G.online.state(snapshot());
    }
  }

  function reasonText(reason) {
    var map = {
      checkmate: "chess.reasonCheckmate",
      stalemate: "chess.reasonStalemate",
      fifty: "chess.reasonFifty",
      material: "chess.reasonMaterial",
      repetition: "chess.reasonRepetition",
      resign: "chess.reasonResign",
      timeout: "chess.reasonTimeout"
    };
    return T(map[reason] || "chess.reasonOver");
  }

  function showResult() {
    if (!G || !G.result) return;
    var res = G.result.result;
    var isDraw = res === "draw";
    var iWon = !isDraw && (G.mode === "practice" || res === G.myColor);
    var title = isDraw ? T("chess.draw") : (iWon ? T("chess.youWin") : T("chess.youLose"));
    var sub = reasonText(G.result.reason);

    var dlg = ref("resultDialog");
    dlg.innerHTML =
      '<div class="zc-dialog-icon">' + (isDraw ? ICONS.logo : ICONS.trophy) + '</div>' +
      '<h3>' + esc(title) + '</h3>' +
      '<p>' + esc(sub) + '</p>' +
      '<div class="zc-dialog-actions">' +
        '<button type="button" class="zc-action" data-act="exitFromResult">' + esc(T("chess.exit")) + '</button>' +
        '<button type="button" class="zc-action is-primary" data-act="rematch">' + esc(T("chess.rematch")) + '</button>' +
      '</div>';
    openOverlay("result");
  }

  function startRematch() {
    if (!G) return;
    closeOverlays();
    G.state = E.initial();
    G.history = [E.positionKey(G.state)];
    G.sans = [];
    G.lastMove = null;
    G.selected = null;
    G.legal = [];
    G.result = null;
    G.status = "playing";

    if (G.mode === "practice") {
      G.turnStartedAt = Date.now();
      board.render(G.state);
      board.setMarks({});
      updateAll();
      startTick();
      ZC.Sound.start();
      return;
    }

    // أونلاين: تبديل الألوان
    var newColor = E.other(G.myColor);
    G.myColor = newColor;
    G.orientation = newColor;
    if (G.host) G.hostColor = newColor;
    // بعد تبديل الألوان: كل لاعب يجلس في المقعد الجديد
    var oldWhite = G.players.w;
    G.players.w = G.players.b;
    G.players.b = oldWhite;
    board.setOrientation(G.orientation);
    var ms = G.timeControl ? G.timeControl * 1000 : 0;
    G.clocks = { w: ms, b: ms };
    G.turnStartedAt = Date.now();
    board.render(G.state);
    board.setMarks({});
    updateAll();
    startTick();
    ZC.Sound.start();
    if (G.host && G.online) G.online.state(snapshot());
    if (!G.host && G.online) G.online.rematch({ from: meInfo().code, accepted: true });
  }

  /* ============================================================
     الساعات
     ============================================================ */

  function startTick() {
    stopTick();
    tickTimer = setInterval(tick, 200);
    tick();
  }

  function stopTick() {
    if (tickTimer) clearInterval(tickTimer);
    tickTimer = null;
    tickLastSec = -1;
  }

  function tick() {
    if (!G) return;
    updateClocks();
    updateTurnHighlight();
    if (G.status === "playing" && G.timeControl) {
      var cur = G.state.turn;
      var rem = clockRemaining(cur);
      if (rem <= 0) {
        finishGame(E.other(cur), "timeout", {});
        return;
      }
      // تكتكة آخر 10 ثوانٍ
      if (rem <= 10000 && rem > 0) {
        var sec = Math.ceil(rem / 1000);
        if (sec !== G.ticked[cur]) {
          G.ticked[cur] = sec;
          if (cur === G.myColor || G.mode === "practice") ZC.Sound.tick();
        }
      }
    }
  }

  function clockRemaining(color) {
    if (!G) return 0;
    var rem = G.clocks[color] || 0;
    if (G.status === "playing" && G.state.turn === color) {
      rem -= Math.max(0, Date.now() - G.turnStartedAt);
    }
    return Math.max(0, rem);
  }

  function updateClocks() {
    if (!screen) return;
    var bottomColor = G.orientation;
    var topColor = E.other(bottomColor);
    [["top", topColor], ["bottom", bottomColor]].forEach(function (pair) {
      var el = ref(pair[0] + "Clock");
      if (!el) return;
      if (!G.timeControl) {
        // مباراة بلا وقت: لا نكتب "بدون وقت" ونخفي الساعة
        el.textContent = "";
        el.classList.add("is-untimed");
        el.classList.remove("is-low");
        return;
      }
      el.classList.remove("is-untimed");
      var rem = clockRemaining(pair[1]);
      el.textContent = formatClock(rem);
      el.classList.toggle("is-low", rem <= 20000 && G.status === "playing");
    });
  }

  function updateTurnHighlight() {
    if (!screen || !G) return;
    var bottomColor = G.orientation;
    var topColor = E.other(bottomColor);
    var top = ref("topPlayer");
    var bottom = ref("bottomPlayer");
    if (top) top.classList.toggle("is-turn", G.status === "playing" && G.state.turn === topColor);
    if (bottom) bottom.classList.toggle("is-turn", G.status === "playing" && G.state.turn === bottomColor);
  }

  /* ============================================================
     اللاعبون
     ============================================================ */

  function playerHtml(color, p, present) {
    var live = "";
    if (G.mode === "online") {
      var on = present == null ? G.onlineSeen[color] : present;
      live = '<span class="zc-dot-live' + (on ? "" : " is-off") + '"></span>';
    }
    return '<span class="zc-av">' + esc(p.initials || initialOf(p.name)) + '</span>' +
      '<span class="zc-meta">' +
        '<span class="zc-name">' + esc(p.name || "?") + '</span>' +
        '<span class="zc-sub">' + live +
          esc(G.mode === "online"
            ? (p.isMe ? T("chess.you") : T("chess.opponent"))
            : (color === "w" ? T("chess.white") : T("chess.black"))) +
          (G.mode === "practice" && color === G.state.turn ? ' · ' + T("chess.toMove") : '') +
        '</span>' +
      '</span>' +
      '<span class="zc-clock" data-ref="' + (color === G.orientation ? "bottom" : "top") + 'Clock">--:--</span>';
  }

  function updatePlayers() {
    if (!screen || !G) return;
    var bottomColor = G.orientation;
    var topColor = E.other(bottomColor);
    var bottomP = G.players[bottomColor] || {};
    var topP = G.players[topColor] || {};

    var top = ref("topPlayer");
    var bottom = ref("bottomPlayer");
    top.innerHTML = playerHtml(topColor, topP);
    bottom.innerHTML = playerHtml(bottomColor, bottomP);
    top.dataset.color = topColor;
    bottom.dataset.color = bottomColor;
    top.dataset.side = "top";
    bottom.dataset.side = "bottom";

    var modeLabel = ref("modeLabel");
    var modeSep = ref("modeSep");
    var modeText = G.mode === "practice"
      ? T("chess.practiceMode")
      : (G.timeControl ? timeLabel(G.timeControl) : "");
    if (modeLabel) modeLabel.textContent = modeText;
    if (modeSep) modeSep.hidden = !modeText;

    // شريط الأسفل: الشات أونلاين أثناء اللعب فقط، والعلم يزول بانتهاء المباراة
    var finished = G.status === "finished";
    var chatBtn = screen.querySelector('[data-act="chat"]');
    if (chatBtn) {
      var showChat = G.mode === "online" && G.status === "playing";
      chatBtn.style.display = showChat ? "" : "none";
      chatBtn.setAttribute("aria-hidden", showChat ? "false" : "true");
    }
    var resignBtn = screen.querySelector('[data-act="resign"]');
    if (resignBtn) {
      resignBtn.style.display = finished ? "none" : "";
      resignBtn.setAttribute("aria-hidden", finished ? "true" : "false");
    }
    var bar = screen.querySelector(".zc-bar");
    if (bar) bar.classList.toggle("is-hidden", finished);
  }

  function updatePresenceDots(codes) {
    if (!G || G.mode !== "online") return;
    var list = (codes || []).map(function (c) { return String(c).toLowerCase(); });
    ["w", "b"].forEach(function (c) {
      var p = G.players[c];
      if (!p || !p.code) return;
      G.onlineSeen[c] = list.indexOf(String(p.code).toLowerCase()) !== -1 || p.isMe;
    });
    updatePlayers();
    updateClocks();
    updateTurnHighlight();
  }

  function updateAll() {
    updatePlayers();
    updateClocks();
    updateTurnHighlight();
    updateUnread();
  }

  function syncViewButtons() {
    if (!screen || !G) return;
    Array.prototype.forEach.call(screen.querySelectorAll("[data-view]"), function (b) {
      b.classList.toggle("is-active", b.getAttribute("data-view") === G.view);
    });
    screen.dataset.view = G.view;
  }

  /* ============================================================
     الشات
     ============================================================ */

  function addChatMessage(msg) {
    if (!G) return;
    if (G.chat.some(function (m) { return m.id === msg.id; })) return;
    G.chat.push(msg);
    renderChat();
    if (!G.chatOpen && msg.from !== meInfo().code) {
      G.unread += 1;
      updateUnread();
    }
  }

  function updateUnread() {
    var badge = ref("unread");
    if (!badge) return;
    badge.hidden = !G || G.unread <= 0;
    badge.textContent = G && G.unread ? String(G.unread) : "0";
  }

  function renderChat() {
    var list = ref("chatList");
    if (!list || !G) return;
    if (!G.chat.length) {
      list.innerHTML = '<div class="zc-chat-empty">' + esc(T("chess.chatEmpty")) + '</div>';
      return;
    }
    var myCode = meInfo().code;
    list.innerHTML = G.chat.map(function (m) {
      var mine = m.from === myCode;
      return '<div class="zc-msg' + (mine ? " is-me" : "") + '">' +
        (mine ? "" : '<span class="zc-msg-who">' + esc(m.name || "") + '</span>') +
        esc(m.body) + '</div>';
    }).join("");
    list.scrollTop = list.scrollHeight;
  }

  function sendChat() {
    if (!G || G.mode !== "online") return;
    var input = ref("chatInput");
    var body = input ? input.value.trim() : "";
    if (!body) return;
    input.value = "";
    var me = meInfo();
    var msg = {
      id: "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      from: me.code,
      name: me.name,
      body: body.slice(0, 500),
      at: Date.now()
    };
    addChatMessage(msg);
    if (G.online) G.online.chat(msg);
  }

  function toggleChat(open) {
    if (!G || G.mode !== "online") return;
    G.chatOpen = open;
    var panel = ref("chatPanel");
    if (panel) panel.classList.toggle("is-open", open);
    if (open) {
      G.unread = 0;
      updateUnread();
      renderChat();
      setTimeout(function () {
        var input = ref("chatInput");
        if (input) input.focus();
      }, 260);
    }
  }

  /* ============================================================
     الأزرار
     ============================================================ */

  function onScreenClick(ev) {
    var promo = ev.target.closest("[data-promo]");
    if (promo) {
      confirmPromo(promo.getAttribute("data-promo"));
      return;
    }
    var btn = ev.target.closest("[data-act]");
    if (!btn) return;
    var act = btn.getAttribute("data-act");

    if (act === "exit") {
      attemptExit();
    } else if (act === "exitFromResult") {
      exitNow(false);
    } else if (act === "chat") {
      toggleChat(!(G && G.chatOpen));
    } else if (act === "closeChat") {
      toggleChat(false);
    } else if (act === "resign") {
      askResign();
    } else if (act === "rematch") {
      if (!G) return;
      if (G.mode === "practice") startRematch();
      else {
        if (G.online) G.online.rematch({ from: meInfo().code });
        toast(T("chess.rematchSent"));
      }
    } else if (act === "confirmResign") {
      closeOverlay("confirm");
      doResign();
    } else if (act === "confirmExit") {
      closeOverlay("confirm");
      const leaveAsResign = screen._exitResign;
      exitNow(!!leaveAsResign);
    } else if (act === "cancelConfirm") {
      closeOverlay("confirm");
    } else if (act === "cancelWait") {
      cancelWaiting();
    }
  }

  function confirmDialog(title, text, okLabel, okAct, danger) {
    var dlg = ref("confirmDialog");
    dlg.innerHTML =
      '<div class="zc-dialog-icon">' + (danger ? ICONS.flag : ICONS.logo) + '</div>' +
      '<h3>' + esc(title) + '</h3>' +
      '<p>' + esc(text) + '</p>' +
      '<div class="zc-dialog-actions">' +
        '<button type="button" class="zc-action" data-act="cancelConfirm">' + esc(T("common.cancel")) + '</button>' +
        '<button type="button" class="zc-action ' + (danger ? "is-danger" : "is-primary") + '" data-act="' + okAct + '">' + esc(okLabel) + '</button>' +
      '</div>';
    openOverlay("confirm");
  }

  function askResign() {
    if (!G || G.status !== "playing") return;
    confirmDialog(T("chess.resignTitle"), T("chess.resignText"), T("chess.resign"), "confirmResign", true);
  }

  function doResign() {
    if (!G || G.status === "finished") return;
    var loser = G.mode === "practice" ? G.state.turn : G.myColor;
    if (G.online && G.online) G.online.resign({ by: loser });
    finishGame(E.other(loser), "resign", {});
  }

  function attemptExit() {
    if (!G) { exitNow(false); return; }
    if (G.status === "finished") { exitNow(false); return; }
    if (G.status === "waiting") { cancelWaiting(); return; }
    if (G.mode === "online") {
      screen._exitResign = true;
      confirmDialog(T("chess.exitTitle"), T("chess.exitOnlineText"), T("chess.exit"), "confirmExit", true);
    } else {
      screen._exitResign = false;
      exitNow(false);
    }
  }

  function exitNow(asResign) {
    if (!G) { cleanupGame(false); return; }
    if (asResign && G.status === "playing") {
      var loser = G.mode === "practice" ? G.state.turn : G.myColor;
      if (G.online && G.online) G.online.resign({ by: loser });
      finishGame(E.other(loser), "resign", {});
    }
    if (G.mode === "online" && G.online) {
      try { G.online.bye({ from: meInfo().code }); } catch (e) {}
    }
    cleanupGame(false);
  }

  function cancelWaiting() {
    if (!G) return;
    if (G.id && hostInvite && hostInvite.friend && G.online) {
      ZC.Online.respond(hostInvite.friend.user_code, { type: "decline", gameId: G.id });
    }
    cleanupGame(false);
  }

  function showWaiting(title, sub) {
    var w = ref("waiting");
    if (!w) return;
    ref("waitingTitle").textContent = title || "";
    ref("waitingSub").textContent = sub || "";
    w.hidden = false;
    w.style.display = "flex";
  }

  function hideWaiting() {
    var w = ref("waiting");
    if (!w) return;
    w.hidden = true;
    w.style.display = "none";
  }

  function toast(msg) {
    if (ctx.toast) ctx.toast(msg);
  }

  /* ============================================================
     التهيئة العامة
     ============================================================ */

  function init(options) {
    ctx = Object.assign(ctx, options || {});
    var me = meInfo();
    if (me.code && ZC.Online.available()) {
      ZC.Online.initInvites(me, {
        onInvite: handleInvite,
        onResponse: handleInviteResponse
      });
    }
  }

  function refreshInvites() {
    var me = meInfo();
    if (me.code && ZC.Online.available()) {
      ZC.Online.initInvites(me, {
        onInvite: handleInvite,
        onResponse: handleInviteResponse
      });
    }
  }

  ZC.Game = {
    init: init,
    refreshInvites: refreshInvites,
    startPractice: startPractice,
    startHost: startHost,
    handleInvite: handleInvite,
    handleInviteResponse: handleInviteResponse,
    isActive: function () { return !!(screen && screen.classList.contains("is-open")); },
    close: function () { attemptExit(); },
    timeOptions: timeOptions,
    timeLabel: timeLabel,
    formatClock: formatClock,
    savedView: savedView,
    saveView: saveView
  };

  // اختصارات للاستخدام الخارجي
  ZC.openSetup = function () {
    if (ZC.Setup && ZC.Setup.open) ZC.Setup.open();
  };
})(typeof window !== "undefined" ? window : globalThis);
