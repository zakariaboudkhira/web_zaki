/* ============================================================
   ZAKI CHESS · نافذة تخصيص النزال
   ============================================================ */
(function (root) {
  "use strict";

  var ZC = (root.ZakiChess = root.ZakiChess || {});

  var ICONS = {
    exit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>',
    swords: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 17.5 3 6V3h3l11.5 11.5"/><path d="m13 19 6-6"/><path d="m16 16 4 4"/><path d="M19 21l2-2"/><path d="M9.5 6.5 21 18v3h-3L6.5 9.5"/></svg>',
    practice: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18"/><path d="M5 7h14"/><path d="M5 7 3 13h4z"/><path d="M19 7l-2 6h4z"/></svg>'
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

  var sheet = null;
  var sheetLang = null;
  var sheetEscBound = false;
  var state = {
    friends: null,
    friend: null,
    time: 600,
    color: "random",
    view: "2d",
    board: "green",
    pieceStyle: "normal",
    loading: false
  };

  function bridge() { return ZC.bridge || {}; }

  function ensureSheet() {
    var lang = (root.ZakiI18n && root.ZakiI18n.getLang) ? root.ZakiI18n.getLang() : "ar";
    // إعادة بناء النافذة عند تغيير لغة التطبيق حتى تتبع كل النصوص اللغة الحالية.
    if (sheet && sheetLang === lang) return sheet;
    if (sheet && sheet.parentNode) sheet.parentNode.removeChild(sheet);
    sheet = document.createElement("div");
    sheet.className = "zcs";
    sheet.id = "zakiChessSetup";
    sheet.setAttribute("role", "dialog");
    sheet.setAttribute("aria-modal", "true");
    sheet.innerHTML =
      '<div class="zcs-top">' +
        '<div>' +
          '<span class="zcs-kicker">' + esc(T("chess.title")) + '</span>' +
          '<div class="zcs-title">' + esc(T("chess.setupTitle")) + '</div>' +
        '</div>' +
        '<button type="button" class="zc-icon-btn" data-zcs="close" aria-label="' + esc(T("common.close")) + '">' + ICONS.exit + '</button>' +
      '</div>' +
      '<div class="zcs-body">' +
        '<div class="zcs-section">' +
          '<div class="zcs-label"><span>' + esc(T("chess.pickFriend")) + '</span><span data-ref="pickName"></span></div>' +
          '<div class="zcs-friends" data-ref="friends"><div class="zcs-empty">' + ((root.RenzerLoad && root.RenzerLoad.html("is-sm")) || "") + '</div></div>' +
        '</div>' +
        '<div class="zcs-section">' +
          '<div class="zcs-label"><span>' + esc(T("chess.timeControl")) + '</span></div>' +
          '<div class="zcs-chips" data-ref="times"></div>' +
        '</div>' +
        '<div class="zcs-section">' +
          '<div class="zcs-label"><span>' + esc(T("chess.pickColor")) + '</span></div>' +
          '<div class="zcs-seg zcs-seg-icons" data-ref="colors">' +
            '<button type="button" data-color="w" aria-label="' + esc(T("chess.white")) + '" title="' + esc(T("chess.white")) + '"><span class="zcs-swatch w"></span></button>' +
            '<button type="button" data-color="b" aria-label="' + esc(T("chess.black")) + '" title="' + esc(T("chess.black")) + '"><span class="zcs-swatch b"></span></button>' +
            '<button type="button" data-color="random" aria-label="' + esc(T("chess.random")) + '" title="' + esc(T("chess.random")) + '"><span class="zcs-swatch r"></span></button>' +
          '</div>' +
        '</div>' +
        '<div class="zcs-section">' +
          '<div class="zcs-label"><span>' + esc(T("chess.pickBoard")) + '</span></div>' +
          '<div class="zcs-seg zcs-seg-thumbs" data-ref="boards">' +
            '<button type="button" data-board="green" aria-label="' + esc(T("chess.boardGreen")) + '" title="' + esc(T("chess.boardGreen")) + '"><img src="chess-pieces/boards/green.png" alt="" draggable="false" /></button>' +
            '<button type="button" data-board="blue" aria-label="' + esc(T("chess.boardBlue")) + '" title="' + esc(T("chess.boardBlue")) + '"><img src="chess-pieces/boards/blue.png" alt="" draggable="false" /></button>' +
            '<button type="button" data-board="brown" aria-label="' + esc(T("chess.boardBrown")) + '" title="' + esc(T("chess.boardBrown")) + '"><img src="chess-pieces/boards/brown.png" alt="" draggable="false" /></button>' +
          '</div>' +
          '<div class="zcs-preview" data-ref="boardPreview"></div>' +
        '</div>' +
        '<div class="zcs-section">' +
          '<div class="zcs-label"><span>' + esc(T("chess.pieceStyle")) + '</span></div>' +
          '<div class="zcs-seg zcs-seg-pieces" data-ref="pieceStyle">' +
            '<button type="button" data-piece="normal" aria-label="' + esc(T("chess.styleNormal")) + '" title="' + esc(T("chess.styleNormal")) + '"><img src="chess-pieces/pieces/normal/wk.png" alt="" draggable="false" /></button>' +
            '<button type="button" data-piece="wood" aria-label="' + esc(T("chess.styleWood")) + '" title="' + esc(T("chess.styleWood")) + '"><img src="chess-pieces/pieces/wood/wk.png" alt="" draggable="false" /></button>' +
          '</div>' +
        '</div>' +
        '<div class="zcs-summary" data-ref="summary"></div>' +
        '<button type="button" class="zcs-cta" data-zcs="start">' + ICONS.swords + '<span>' + esc(T("chess.sendChallenge")) + '</span></button>' +
        '<button type="button" class="zcs-practice" data-zcs="practice" hidden>' +
          '<span class="zcs-practice-ic">' + ICONS.practice + '</span>' +
          '<span><b>' + esc(T("chess.practiceTitle")) + '</b><span>' + esc(T("chess.practiceSub")) + '</span></span>' +
        '</button>' +
      '</div>';

    document.body.appendChild(sheet);
    sheetLang = lang;
    sheet.addEventListener("click", onClick);
    if (!sheetEscBound) {
      sheetEscBound = true;
      document.addEventListener("keydown", function (ev) {
        if (ev.key === "Escape" && sheet && sheet.classList.contains("is-open")) close();
      });
    }
    return sheet;
  }

  function ref(name) { return sheet.querySelector('[data-ref="' + name + '"]'); }

  function renderTimes() {
    var box = ref("times");
    box.innerHTML = (ZC.Game.timeOptions() || []).map(function (o) {
      return '<button type="button" class="zcs-chip' + (o.v === state.time ? " is-active" : "") +
        '" data-time="' + o.v + '">' + esc(T(o.key)) + '</button>';
    }).join("");
  }

  function renderColors() {
    Array.prototype.forEach.call(ref("colors").querySelectorAll("[data-color]"), function (b) {
      b.classList.toggle("is-active", b.getAttribute("data-color") === state.color);
    });
  }

  var BOARDS = ["green", "blue", "brown"];

  function renderBoards() {
    Array.prototype.forEach.call(ref("boards").querySelectorAll("[data-board]"), function (b) {
      b.classList.toggle("is-active", b.getAttribute("data-board") === state.board);
    });
    renderBoardPreview();
  }

  function renderBoardPreview() {
    var box = ref("boardPreview");
    if (!box) return;
    // معاينة مربعين فقط من الرقعة المختارة (فاتح وداكن)
    var url = "chess-pieces/boards/" + state.board + ".png";
    box.innerHTML =
      '<span class="zcs-mini" style="background-image:url(' + url + ');background-position:0% 0%"></span>' +
      '<span class="zcs-mini" style="background-image:url(' + url + ');background-position:100% 0%"></span>';
  }

  function renderPieceStyle() {
    Array.prototype.forEach.call(ref("pieceStyle").querySelectorAll("[data-piece]"), function (b) {
      b.classList.toggle("is-active", b.getAttribute("data-piece") === state.pieceStyle);
    });
  }

  function renderFriends() {
    var box = ref("friends");
    if (state.loading) {
      box.innerHTML = '<div class="zcs-empty">' + ((root.RenzerLoad && root.RenzerLoad.html("is-sm")) || "") + '</div>';
      return;
    }
    var list = state.friends || [];
    if (!list.length) {
      box.innerHTML = '<div class="zcs-empty">' + esc(T("chess.noFriends")) + '</div>';
      return;
    }
    box.innerHTML = list.map(function (f) {
      var active = state.friend && state.friend.user_code === f.user_code;
      return '<button type="button" class="zcs-friend' + (active ? " is-active" : '') + '" data-friend="' + esc(f.user_code) + '">' +
        '<span class="zcs-friend-av">' + esc(initialOf(f.display_name || f.username)) + '</span>' +
        '<span class="zcs-friend-name">' + esc(f.display_name || f.username) + '</span>' +
        '<span class="zcs-friend-code">' + esc(f.user_code) + '</span>' +
        '</button>';
    }).join("");

    var pick = ref("pickName");
    if (pick) pick.textContent = state.friend ? (state.friend.display_name || state.friend.username) : "";
  }

  function renderSummary() {
    var s = ref("summary");
    if (!s) return;
    var friend = state.friend ? (state.friend.display_name || state.friend.username) : T("chess.noFriendPicked");
    s.innerHTML =
      '<span class="zci-pill">' + esc(friend) + '</span>' +
      '<span class="zci-pill">' + esc(ZC.Game.timeLabel(state.time)) + '</span>' +
      '<span class="zci-pill">' + esc(state.color === "w" ? T("chess.white") : state.color === "b" ? T("chess.black") : T("chess.random")) + '</span>';
    var btn = sheet.querySelector('[data-zcs="start"]');
    if (btn) btn.disabled = !state.friend && !bridge().isOfflineMode;
  }

  async function loadFriends() {
    if (state.loading) return;
    if (state.friends) { renderFriends(); return; }
    state.loading = true;
    renderFriends();
    try {
      var DB = root.ZakiDB;
      var list = DB ? await DB.myFriends() : [];
      state.friends = list || [];
      if (state.friends.length) state.friend = state.friends[0];
    } catch (err) {
      state.friends = [];
    }
    state.loading = false;
    renderFriends();
    renderSummary();
  }

  function open() {
    ensureSheet();
    state.view = ZC.Game.savedView();
    renderTimes();
    renderColors();
    renderBoards();
    renderPieceStyle();
    renderSummary();
    renderFriends();
    loadFriends();

    var practiceBtn = sheet.querySelector('[data-zcs="practice"]');
    var preview = bridge().isPreview ? !!bridge().isPreview() : false;
    practiceBtn.hidden = !preview;

    sheet.classList.add("is-open");
    document.body.style.overflow = "hidden";
  }

  function close() {
    if (!sheet) return;
    sheet.classList.remove("is-open");
    document.body.style.overflow = "";
  }

  function onClick(ev) {
    var board = ev.target.closest("[data-board]");
    if (board) {
      state.board = board.getAttribute("data-board");
      renderBoards();
      return;
    }
    var piece = ev.target.closest("[data-piece]");
    if (piece) {
      state.pieceStyle = piece.getAttribute("data-piece");
      renderPieceStyle();
      return;
    }
    var friend = ev.target.closest("[data-friend]");
    if (friend) {
      var code = friend.getAttribute("data-friend");
      state.friend = (state.friends || []).filter(function (f) { return f.user_code === code; })[0] || null;
      renderFriends();
      renderSummary();
      return;
    }
    var time = ev.target.closest("[data-time]");
    if (time) {
      state.time = Number(time.getAttribute("data-time")) || 0;
      renderTimes();
      renderSummary();
      return;
    }
    var color = ev.target.closest("[data-color]");
    if (color) {
      state.color = color.getAttribute("data-color");
      renderColors();
      renderSummary();
      return;
    }
    var act = ev.target.closest("[data-zcs]");
    if (!act) return;
    var a = act.getAttribute("data-zcs");
    if (a === "close") {
      close();
    } else if (a === "start") {
      if (!state.friend) {
        if (bridge().toast) bridge().toast(T("chess.noFriendPicked"));
        return;
      }
      close();
      ZC.Game.startHost({
        friend: state.friend,
        timeControl: state.time,
        hostColor: state.color,
        board: state.board,
        pieceStyle: state.pieceStyle
      });
    } else if (a === "practice") {
      close();
      ZC.Game.startPractice("2d", { board: state.board, pieceStyle: state.pieceStyle });
    }
  }

  ZC.Setup = { open: open, close: close };
})(typeof window !== "undefined" ? window : globalThis);
