/* ============================================================
   ZAKI CHESS · الرقعة
   - عرضان مستقلان: 2D (عمودي مسطّح) و3D (منظور مائل + تدوير حر)
   - الاختيار محلي بالكامل لكل لاعب
   ============================================================ */
(function (root) {
  "use strict";

  var ZC = (root.ZakiChess = root.ZakiChess || {});
  var E = null; // يُهيّأ عند الاستخدام
  var FILE_LABELS = "abcdefgh";

  function eng() {
    if (!E) E = ZC.Engine;
    return E;
  }

  function el(tag, cls, html) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (html != null) node.innerHTML = html;
    return node;
  }

  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

  function create(container, options) {
    options = options || {};
    var opts = {
      mode: options.mode === "3d" ? "3d" : "2d",
      orientation: options.orientation === "b" ? "b" : "w",
      onSquare: options.onSquare || null
    };

    var rootEl = el("div", "zcb");
    rootEl.dataset.mode = opts.mode;
    rootEl.innerHTML =
      '<div class="zcb-glow" aria-hidden="true"></div>' +
      '<div class="zcb-scene">' +
        '<div class="zcb-orbit">' +
          '<div class="zcb-board">' +
            '<div class="zcb-tiles" role="grid" aria-label="chess board"></div>' +
            '<div class="zcb-light" aria-hidden="true"></div>' +
            '<div class="zcb-marks" aria-hidden="true"></div>' +
            '<div class="zcb-shadows" aria-hidden="true"></div>' +
            '<div class="zcb-pieces" aria-hidden="true"></div>' +
            '<div class="zcb-frame" aria-hidden="true"></div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="zcb-coords" aria-hidden="true"></div>';

    container.appendChild(rootEl);

    var tilesEl = rootEl.querySelector(".zcb-tiles");
    var marksEl = rootEl.querySelector(".zcb-marks");
    var shadowsEl = rootEl.querySelector(".zcb-shadows");
    var piecesEl = rootEl.querySelector(".zcb-pieces");
    var coordsEl = rootEl.querySelector(".zcb-coords");
    var orbitEl = rootEl.querySelector(".zcb-orbit");
    var sceneEl = rootEl.querySelector(".zcb-scene");

    var tileMap = {};
    var state = null;
    var view = { tilt: 54, spin: 0, zoom: 1 };
    var drag = null;
    var suppressed = false;

    /* ---------- ضبط الرقعة مربعة تمامًا داخل المساحة المتاحة ---------- */
    var MAX_SIDE = 640;
    var resizeObs = null;

    function fitBoard() {
      var w = container.clientWidth;
      var h = container.clientHeight;
      var side = Math.min(w || 0, h || 0, MAX_SIDE);
      if (side > 40) {
        rootEl.style.width = side + "px";
        rootEl.style.height = side + "px";
      } else {
        rootEl.style.width = "";
        rootEl.style.height = "";
      }
    }

    if (typeof ResizeObserver !== "undefined") {
      resizeObs = new ResizeObserver(fitBoard);
      resizeObs.observe(container);
    } else {
      rootEl.__zcbFit = fitBoard;
    }
    window.addEventListener("resize", fitBoard);
    fitBoard();

    /* ---------- بناء المربعات ---------- */

    function buildTiles() {
      tilesEl.innerHTML = "";
      tileMap = {};
      for (var vr = 0; vr < 8; vr++) {
        for (var vf = 0; vf < 8; vf++) {
          var r = opts.orientation === "w" ? vr : 7 - vr;
          var f = opts.orientation === "w" ? vf : 7 - vf;
          var tile = el("div", "zcb-tile " + ((r + f) % 2 ? "is-dark" : "is-light"));
          tile.dataset.sq = eng().squareName(r, f);
          tile.dataset.r = r;
          tile.dataset.f = f;
          tile.style.left = (vf * 12.5) + "%";
          tile.style.top = (vr * 12.5) + "%";
          tileMap[r + ":" + f] = tile;
          tilesEl.appendChild(tile);
        }
      }
      buildCoords();
    }

    function buildCoords() {
      var files = "";
      for (var i = 0; i < 8; i++) {
        var f = opts.orientation === "w" ? i : 7 - i;
        files += '<span style="left:' + (i * 12.5) + '%">' + FILE_LABELS.charAt(f) + "</span>";
      }
      // أرقام الصفوف أُزيلت — تُترك أسماء الأعمدة فقط
      coordsEl.innerHTML = '<div class="zcb-coords-files">' + files + "</div>";
    }

    /* ---------- القطع ---------- */

    function pieceEl(piece, r, f) {
      var node = el("div", "zcb-piece");
      node.dataset.r = r;
      node.dataset.f = f;
      var p = eng().parse ? null : null;
      var markup = opts.mode === "3d"
        ? ZC.Pieces.standing(piece.t, piece.c)
        : ZC.Pieces.flat(piece.t, piece.c);
      node.innerHTML = markup;
      positionPiece(node, r, f);
      return node;
    }

    function positionPiece(node, r, f) {
      var vr = opts.orientation === "w" ? r : 7 - r;
      var vf = opts.orientation === "w" ? f : 7 - f;
      node.style.left = ((vf + 0.5) * 12.5) + "%";
      node.style.top = ((vr + 0.5) * 12.5) + "%";
    }

    function render(nextState, anim) {
      state = nextState;
      ZC.Pieces.ensureDefs();
      piecesEl.innerHTML = "";
      shadowsEl.innerHTML = "";

      for (var r = 0; r < 8; r++) {
        for (var f = 0; f < 8; f++) {
          var piece = state.board[r][f];
          if (!piece) continue;
          piecesEl.appendChild(pieceEl(piece, r, f));
          if (opts.mode === "3d") {
            var sh = el("div", "zcb-shadow");
            var vr = opts.orientation === "w" ? r : 7 - r;
            var vf = opts.orientation === "w" ? f : 7 - f;
            sh.style.left = ((vf + 0.5) * 12.5) + "%";
            sh.style.top = ((vr + 0.5) * 12.5) + "%";
            shadowsEl.appendChild(sh);
          }
        }
      }

      if (anim && anim.from && anim.to) {
        animatePiece(anim.from, anim.to);
      }
    }

    function animatePiece(from, to) {
      var node = piecesEl.querySelector('[data-r="' + to.r + '"][data-f="' + to.f + '"]');
      if (!node) return;
      var fromVr = opts.orientation === "w" ? from.r : 7 - from.r;
      var fromVf = opts.orientation === "w" ? from.f : 7 - from.f;
      node.style.transition = "none";
      node.style.left = ((fromVf + 0.5) * 12.5) + "%";
      node.style.top = ((fromVr + 0.5) * 12.5) + "%";
      node.classList.add("is-gliding");
      void node.offsetWidth;
      node.style.transition = "";
      positionPiece(node, to.r, to.f);
      node.classList.remove("is-gliding");
    }

    /* ---------- العلامات ---------- */

    function clearMarks() {
      marksEl.innerHTML = "";
      for (var key in tileMap) {
        if (tileMap[key]) tileMap[key].classList.remove("is-selected", "is-check", "is-last");
      }
      Array.prototype.forEach.call(piecesEl.querySelectorAll(".zcb-piece.is-picked"), function (p) {
        p.classList.remove("is-picked");
      });
    }

    function setMarks(marks) {
      marks = marks || {};
      clearMarks();

      if (marks.last) {
        markTile(marks.last.from, "is-last");
        markTile(marks.last.to, "is-last");
      }
      if (marks.selected) {
        markTile(marks.selected, "is-selected");
        markPickedPiece(marks.selected);
      }
      if (marks.check) markTile(marks.check, "is-check");

      (marks.moves || []).forEach(function (m) {
        var dot = el("div", "zcb-dot" + (m.capture ? " is-capture" : ""));
        var vr = opts.orientation === "w" ? m.to.r : 7 - m.to.r;
        var vf = opts.orientation === "w" ? m.to.f : 7 - m.to.f;
        dot.style.left = ((vf + 0.5) * 12.5) + "%";
        dot.style.top = ((vr + 0.5) * 12.5) + "%";
        marksEl.appendChild(dot);
      });
    }

    function markTile(sq, cls) {
      var tile = tileMap[sq.r + ":" + sq.f];
      if (tile) tile.classList.add(cls);
    }

    function markPickedPiece(sq) {
      var node = piecesEl.querySelector('[data-r="' + sq.r + '"][data-f="' + sq.f + '"]');
      if (node) node.classList.add("is-picked");
    }

    /* ---------- التفاعل ---------- */

    function squareFromEvent(event) {
      var target = event.target.closest ? event.target.closest(".zcb-tile") : null;
      if (!target || !rootEl.contains(target)) return null;
      return { r: Number(target.dataset.r), f: Number(target.dataset.f) };
    }

    function applyView() {
      rootEl.style.setProperty("--zcb-tilt", view.tilt + "deg");
      rootEl.style.setProperty("--zcb-spin", view.spin + "deg");
      rootEl.style.setProperty("--zcb-zoom", view.zoom);
      rootEl.style.setProperty("--zcb-tilt-neg", (-view.tilt) + "deg");
      rootEl.style.setProperty("--zcb-spin-neg", (-view.spin) + "deg");
    }

    function onPointerDown(event) {
      if (opts.mode !== "3d") {
        // نقرة مباشرة في الوضع المسطّح
        return;
      }
      if (event.button != null && event.button !== 0) return;
      drag = {
        x: event.clientX,
        y: event.clientY,
        startX: event.clientX,
        startY: event.clientY,
        tilt: view.tilt,
        spin: view.spin,
        moved: false,
        id: event.pointerId
      };
      rootEl.classList.add("is-grabbing");
      try { sceneEl.setPointerCapture(event.pointerId); } catch (e) {}
    }

    function onPointerMove(event) {
      if (!drag) return;
      var dx = event.clientX - drag.x;
      var dy = event.clientY - drag.y;
      if (!drag.moved && Math.abs(dx) + Math.abs(dy) > 6) drag.moved = true;
      if (!drag.moved) return;
      view.spin = drag.spin + dx * 0.32;
      view.tilt = clamp(drag.tilt - dy * 0.26, 26, 80);
      applyView();
    }

    function onPointerUp(event) {
      if (!drag) return;
      var wasDrag = drag.moved;
      rootEl.classList.remove("is-grabbing");
      drag = null;
      if (!wasDrag) {
        var sq = squareFromEvent(event);
        if (sq && opts.onSquare) opts.onSquare(sq);
      }
    }

    function onClick(event) {
      if (opts.mode === "3d") return; // يعالجه pointerup
      var sq = squareFromEvent(event);
      if (sq && opts.onSquare) opts.onSquare(sq);
    }

    function onWheel(event) {
      if (opts.mode !== "3d") return;
      event.preventDefault();
      view.zoom = clamp(view.zoom - event.deltaY * 0.0009, 0.78, 1.42);
      applyView();
    }

    var pinch = null;
    function onTouchStart(event) {
      if (opts.mode !== "3d" || event.touches.length !== 2) return;
      var a = event.touches[0], b = event.touches[1];
      pinch = { dist: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), zoom: view.zoom };
    }
    function onTouchMove(event) {
      if (!pinch || event.touches.length !== 2) return;
      event.preventDefault();
      var a = event.touches[0], b = event.touches[1];
      var d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      view.zoom = clamp(pinch.zoom * (d / pinch.dist), 0.78, 1.42);
      applyView();
    }
    function onTouchEnd() { pinch = null; }

    rootEl.addEventListener("click", onClick);
    sceneEl.addEventListener("pointerdown", onPointerDown);
    sceneEl.addEventListener("pointermove", onPointerMove);
    sceneEl.addEventListener("pointerup", onPointerUp);
    sceneEl.addEventListener("pointercancel", onPointerUp);
    sceneEl.addEventListener("wheel", onWheel, { passive: false });
    sceneEl.addEventListener("touchstart", onTouchStart, { passive: true });
    sceneEl.addEventListener("touchmove", onTouchMove, { passive: false });
    sceneEl.addEventListener("touchend", onTouchEnd);

    /* ---------- واجهة ---------- */

    buildTiles();
    applyView();

    return {
      root: rootEl,
      render: render,
      setMarks: setMarks,
      setView: function (mode) {
        opts.mode = mode === "3d" ? "3d" : "2d";
        rootEl.dataset.mode = opts.mode;
        applyView();
        if (state) render(state);
      },
      getView: function () { return opts.mode; },
      setOrientation: function (color) {
        opts.orientation = color === "b" ? "b" : "w";
        buildTiles();
        if (state) render(state);
      },
      resetCamera: function () {
        view = { tilt: 54, spin: 0, zoom: 1 };
        applyView();
      },
      camera: function () { return { tilt: view.tilt, spin: view.spin, zoom: view.zoom }; },
      destroy: function () {
        rootEl.removeEventListener("click", onClick);
        window.removeEventListener("resize", fitBoard);
        if (resizeObs) { try { resizeObs.disconnect(); } catch (e) {} }
        if (rootEl.parentNode) rootEl.parentNode.removeChild(rootEl);
      },
      setInteractive: function (on) {
        rootEl.classList.toggle("is-locked", !on);
      }
    };
  }

  ZC.Board = { create: create };
})(typeof window !== "undefined" ? window : globalThis);
