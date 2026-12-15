/* ============================================================
   ZAKI CHESS · محرك القواعد
   - لوحة 8×8: r=0 هو الصف الثامن (الأعلى)، f=0 هو العمود a
   - قطعة: { t: "p|n|b|r|q|k", c: "w|b" }
   - لا يعتمد على DOM إطلاقًا (قابل للاختبار في Node)
   ============================================================ */
(function (root) {
  "use strict";

  var ZC = (root.ZakiChess = root.ZakiChess || {});

  var START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  var FILES = "abcdefgh";

  var KNIGHT = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
  var DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  var ORTHO = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  var ALL8 = DIAG.concat(ORTHO);

  function inside(r, f) { return r >= 0 && r < 8 && f >= 0 && f < 8; }
  function other(c) { return c === "w" ? "b" : "w"; }
  function cloneBoard(board) {
    return board.map(function (row) { return row.slice(); });
  }
  function cloneCastling(c) { return { K: !!c.K, Q: !!c.Q, k: !!c.k, q: !!c.q }; }
  function squareName(r, f) { return FILES.charAt(f) + (8 - r); }

  /* ---------- FEN ---------- */

  function parseFen(fen) {
    var parts = String(fen || START_FEN).trim().split(/\s+/);
    var rows = String(parts[0] || "").split("/");
    var board = [];
    for (var r = 0; r < 8; r++) {
      var row = [];
      var chars = rows[r] || "8";
      for (var i = 0; i < chars.length; i++) {
        var ch = chars.charAt(i);
        if (/[1-8]/.test(ch)) {
          for (var k = 0; k < Number(ch); k++) row.push(null);
        } else if (/[pnbrqk]/i.test(ch)) {
          row.push({ t: ch.toLowerCase(), c: ch === ch.toUpperCase() ? "w" : "b" });
        }
      }
      while (row.length < 8) row.push(null);
      board.push(row.slice(0, 8));
    }

    var castling = { K: false, Q: false, k: false, q: false };
    String(parts[2] || "-").split("").forEach(function (ch) {
      if (castling.hasOwnProperty(ch)) castling[ch] = true;
    });

    var ep = null;
    if (parts[3] && parts[3] !== "-" && /^[a-h][1-8]$/.test(parts[3])) {
      ep = { r: 8 - Number(parts[3].charAt(1)), f: FILES.indexOf(parts[3].charAt(0)) };
    }

    return {
      board: board,
      turn: parts[1] === "b" ? "b" : "w",
      castling: castling,
      ep: ep,
      halfmove: Number(parts[4]) || 0,
      fullmove: Number(parts[5]) || 1
    };
  }

  function toFen(state) {
    var rows = [];
    for (var r = 0; r < 8; r++) {
      var row = "";
      var empty = 0;
      for (var f = 0; f < 8; f++) {
        var p = state.board[r][f];
        if (!p) { empty++; continue; }
        if (empty) { row += empty; empty = 0; }
        row += p.c === "w" ? p.t.toUpperCase() : p.t;
      }
      if (empty) row += empty;
      rows.push(row);
    }
    var rights = "";
    if (state.castling.K) rights += "K";
    if (state.castling.Q) rights += "Q";
    if (state.castling.k) rights += "k";
    if (state.castling.q) rights += "q";
    var ep = state.ep ? squareName(state.ep.r, state.ep.f) : "-";
    return rows.join("/") + " " + state.turn + " " + (rights || "-") + " " + ep + " " +
      (state.halfmove || 0) + " " + (state.fullmove || 1);
  }

  /* ---------- الهجوم ---------- */

  function isSquareAttacked(state, r, f, byColor) {
    var b = state.board;
    // بيادق
    var pawnRow = byColor === "w" ? r + 1 : r - 1;
    if (inside(pawnRow, f - 1)) {
      var p1 = b[pawnRow][f - 1];
      if (p1 && p1.c === byColor && p1.t === "p") return true;
    }
    if (inside(pawnRow, f + 1)) {
      var p2 = b[pawnRow][f + 1];
      if (p2 && p2.c === byColor && p2.t === "p") return true;
    }
    // أحصنة
    for (var i = 0; i < KNIGHT.length; i++) {
      var nr = r + KNIGHT[i][0], nf = f + KNIGHT[i][1];
      if (!inside(nr, nf)) continue;
      var np = b[nr][nf];
      if (np && np.c === byColor && np.t === "n") return true;
    }
    // ملك
    for (var j = 0; j < ALL8.length; j++) {
      var kr = r + ALL8[j][0], kf = f + ALL8[j][1];
      if (!inside(kr, kf)) continue;
      var kp = b[kr][kf];
      if (kp && kp.c === byColor && kp.t === "k") return true;
    }
    // قلعة / وزير
    for (var d = 0; d < ORTHO.length; d++) {
      var rr = r + ORTHO[d][0], ff = f + ORTHO[d][1];
      while (inside(rr, ff)) {
        var sp = b[rr][ff];
        if (sp) {
          if (sp.c === byColor && (sp.t === "r" || sp.t === "q")) return true;
          break;
        }
        rr += ORTHO[d][0]; ff += ORTHO[d][1];
      }
    }
    // فيل / وزير
    for (var e = 0; e < DIAG.length; e++) {
      var br = r + DIAG[e][0], bf = f + DIAG[e][1];
      while (inside(br, bf)) {
        var bp = b[br][bf];
        if (bp) {
          if (bp.c === byColor && (bp.t === "b" || bp.t === "q")) return true;
          break;
        }
        br += DIAG[e][0]; bf += DIAG[e][1];
      }
    }
    return false;
  }

  function findKing(state, color) {
    for (var r = 0; r < 8; r++) {
      for (var f = 0; f < 8; f++) {
        var p = state.board[r][f];
        if (p && p.c === color && p.t === "k") return { r: r, f: f };
      }
    }
    return null;
  }

  function isCheck(state, color) {
    var k = findKing(state, color || state.turn);
    if (!k) return false;
    return isSquareAttacked(state, k.r, k.f, other(color || state.turn));
  }

  /* ---------- توليد الحركات ---------- */

  function mv(fromR, fromF, toR, toF, extra) {
    var m = { from: { r: fromR, f: fromF }, to: { r: toR, f: toF } };
    if (extra) {
      if (extra.promo) m.promo = extra.promo;
      if (extra.castle) m.castle = extra.castle;
      if (extra.double) m.double = true;
      if (extra.ep) m.ep = true;
    }
    return m;
  }

  function pseudoMovesFor(state, r, f) {
    var b = state.board;
    var p = b[r][f];
    if (!p || p.c !== state.turn) return [];
    var out = [];
    var i, nr, nf, tp;

    if (p.t === "p") {
      var dir = p.c === "w" ? -1 : 1;
      var startRow = p.c === "w" ? 6 : 1;
      var lastRow = p.c === "w" ? 0 : 7;

      var one = r + dir;
      if (inside(one, f) && !b[one][f]) {
        if (one === lastRow) {
          out.push(mv(r, f, one, f, { promo: "q" }));
        } else {
          out.push(mv(r, f, one, f));
          var two = r + dir * 2;
          if (r === startRow && inside(two, f) && !b[two][f]) {
            out.push(mv(r, f, two, f, { double: true }));
          }
        }
      }
      for (var s = -1; s <= 1; s += 2) {
        nf = f + s;
        if (!inside(one, nf)) continue;
        tp = b[one][nf];
        if (tp && tp.c !== p.c) {
          if (one === lastRow) out.push(mv(r, f, one, nf, { promo: "q" }));
          else out.push(mv(r, f, one, nf));
        } else if (!tp && state.ep && state.ep.r === one && state.ep.f === nf) {
          out.push(mv(r, f, one, nf, { ep: true }));
        }
      }
      return out;
    }

    if (p.t === "n" || p.t === "k") {
      var steps = p.t === "n" ? KNIGHT : ALL8;
      for (i = 0; i < steps.length; i++) {
        nr = r + steps[i][0]; nf = f + steps[i][1];
        if (!inside(nr, nf)) continue;
        tp = b[nr][nf];
        if (!tp || tp.c !== p.c) out.push(mv(r, f, nr, nf));
      }
      if (p.t === "k") {
        var home = p.c === "w" ? 7 : 0;
        if (r === home && f === 4) {
          var rights = p.c === "w" ? { k: state.castling.K, q: state.castling.Q }
            : { k: state.castling.k, q: state.castling.q };
          if (rights.k &&
            !b[home][5] && !b[home][6] &&
            b[home][7] && b[home][7].t === "r" && b[home][7].c === p.c &&
            !isSquareAttacked(state, home, 4, other(p.c)) &&
            !isSquareAttacked(state, home, 5, other(p.c)) &&
            !isSquareAttacked(state, home, 6, other(p.c))) {
            out.push(mv(r, f, home, 6, { castle: "K" }));
          }
          if (rights.q &&
            !b[home][1] && !b[home][2] && !b[home][3] &&
            b[home][0] && b[home][0].t === "r" && b[home][0].c === p.c &&
            !isSquareAttacked(state, home, 4, other(p.c)) &&
            !isSquareAttacked(state, home, 3, other(p.c)) &&
            !isSquareAttacked(state, home, 2, other(p.c))) {
            out.push(mv(r, f, home, 2, { castle: "Q" }));
          }
        }
      }
      return out;
    }

    var dirs = p.t === "b" ? DIAG : p.t === "r" ? ORTHO : ALL8;
    for (i = 0; i < dirs.length; i++) {
      nr = r + dirs[i][0]; nf = f + dirs[i][1];
      while (inside(nr, nf)) {
        tp = b[nr][nf];
        if (!tp) {
          out.push(mv(r, f, nr, nf));
        } else {
          if (tp.c !== p.c) out.push(mv(r, f, nr, nf));
          break;
        }
        nr += dirs[i][0]; nf += dirs[i][1];
      }
    }
    return out;
  }

  function applyMove(state, move) {
    var b = cloneBoard(state.board);
    var castling = cloneCastling(state.castling);
    var from = move.from, to = move.to;
    var p = b[from.r][from.f];
    if (!p) return null;

    var captured = b[to.r][to.f] || null;
    var capturedAt = { r: to.r, f: to.f };
    var wasCastle = null;
    var wasEp = false;

    if (p.t === "p" && state.ep && state.ep.r === to.r && state.ep.f === to.f && !captured) {
      var capRow = p.c === "w" ? to.r + 1 : to.r - 1;
      captured = b[capRow][to.f] || null;
      b[capRow][to.f] = null;
      capturedAt = { r: capRow, f: to.f };
      wasEp = true;
    }

    b[to.r][to.f] = p;
    b[from.r][from.f] = null;

    // التبييت: تحريك القلعة
    if (p.t === "k" && Math.abs(to.f - from.f) === 2) {
      wasCastle = to.f > from.f ? "K" : "Q";
      var rookFromF = to.f > from.f ? 7 : 0;
      var rookToF = to.f > from.f ? 5 : 3;
      b[to.r][rookToF] = b[to.r][rookFromF];
      b[to.r][rookFromF] = null;
    }

    // الترقية
    var promo = null;
    if (p.t === "p" && (to.r === 0 || to.r === 7)) {
      promo = move.promo || "q";
      b[to.r][to.f] = { t: promo, c: p.c };
    }

    // تحديث حقوق التبييت
    if (p.t === "k") {
      if (p.c === "w") { castling.K = false; castling.Q = false; }
      else { castling.k = false; castling.q = false; }
    }
    if (p.t === "r") {
      if (from.r === 7 && from.f === 0) castling.Q = false;
      if (from.r === 7 && from.f === 7) castling.K = false;
      if (from.r === 0 && from.f === 0) castling.q = false;
      if (from.r === 0 && from.f === 7) castling.k = false;
    }
    if (captured && captured.t === "r") {
      if (to.r === 7 && to.f === 0) castling.Q = false;
      if (to.r === 7 && to.f === 7) castling.K = false;
      if (to.r === 0 && to.f === 0) castling.q = false;
      if (to.r === 0 && to.f === 7) castling.k = false;
    }

    var ep = null;
    if (p.t === "p" && Math.abs(to.r - from.r) === 2) {
      ep = { r: (to.r + from.r) / 2, f: to.f };
    }

    var next = {
      board: b,
      turn: other(state.turn),
      castling: castling,
      ep: ep,
      halfmove: (p.t === "p" || captured) ? 0 : (state.halfmove || 0) + 1,
      fullmove: (state.fullmove || 1) + (state.turn === "b" ? 1 : 0)
    };

    return {
      state: next,
      piece: p,
      captured: captured,
      capturedAt: capturedAt,
      castle: wasCastle,
      enPassant: wasEp,
      promotion: promo,
      from: from,
      to: to
    };
  }

  function legalMovesFrom(state, r, f) {
    var p = state.board[r] && state.board[r][f];
    if (!p || p.c !== state.turn) return [];
    var raw = pseudoMovesFor(state, r, f);
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      var res = applyMove(state, raw[i]);
      if (!res) continue;
      if (isCheck(res.state, state.turn)) continue;
      out.push(raw[i]);
    }
    return out;
  }

  function allLegalMoves(state) {
    var out = [];
    for (var r = 0; r < 8; r++) {
      for (var f = 0; f < 8; f++) {
        var p = state.board[r][f];
        if (!p || p.c !== state.turn) continue;
        out = out.concat(legalMovesFrom(state, r, f));
      }
    }
    return out;
  }

  /* ---------- الحالة والنتيجة ---------- */

  function material(state) {
    var counts = { w: {}, b: {} };
    var total = { w: 0, b: 0 };
    for (var r = 0; r < 8; r++) {
      for (var f = 0; f < 8; f++) {
        var p = state.board[r][f];
        if (!p || p.t === "k") continue;
        counts[p.c][p.t] = (counts[p.c][p.t] || 0) + 1;
        total[p.c] += 1;
      }
    }
    return { counts: counts, total: total };
  }

  function insufficientMaterial(state) {
    var m = material(state);
    var w = m.counts.w, b = m.counts.b;
    var wMinor = (w.n || 0) + (w.b || 0);
    var bMinor = (b.n || 0) + (b.b || 0);
    var wMaj = (w.q || 0) + (w.r || 0) + (w.p || 0);
    var bMaj = (b.q || 0) + (b.r || 0) + (b.p || 0);
    if (wMaj || bMaj) return false;
    if (wMinor === 0 && bMinor === 0) return true;          // ملك ضد ملك
    if (wMinor === 1 && bMinor === 0) return true;          // ملك وفيل/حصان
    if (bMinor === 1 && wMinor === 0) return true;
    if (wMinor === 1 && bMinor === 1) {
      // فيل ضد فيل بنفس اللون غالبًا تعادل — نتحقق من لون المربعات
      var wb = (w.b || 0) > 0 ? "b" : "n";
      var bb = (b.b || 0) > 0 ? "b" : "n";
      if (wb === "b" && bb === "b") return true;
    }
    return false;
  }

  function positionKey(state) {
    return toFen(state).split(" ").slice(0, 4).join(" ");
  }

  function repetitionCount(history, state) {
    var key = positionKey(state);
    var n = 0;
    for (var i = 0; i < (history || []).length; i++) {
      if (history[i] === key) n++;
    }
    return n + 1;
  }

  function status(state, history) {
    var moves = allLegalMoves(state);
    var check = isCheck(state, state.turn);
    if (!moves.length) {
      if (check) {
        return { over: true, result: other(state.turn), reason: "checkmate", check: true };
      }
      return { over: true, result: "draw", reason: "stalemate", check: false };
    }
    if ((state.halfmove || 0) >= 100) {
      return { over: true, result: "draw", reason: "fifty", check: check };
    }
    if (insufficientMaterial(state)) {
      return { over: true, result: "draw", reason: "material", check: check };
    }
    if (history && repetitionCount(history, state) >= 3) {
      return { over: true, result: "draw", reason: "repetition", check: check };
    }
    return { over: false, result: null, reason: null, check: check };
  }

  /* ---------- SAN ---------- */

  var PIECE_SAN = { k: "K", q: "Q", r: "R", b: "B", n: "N", p: "" };

  function toSan(state, move) {
    var p = state.board[move.from.r][move.from.f];
    if (!p) return "";
    var dest = squareName(move.to.r, move.to.f);
    var san;

    if (move.castle) {
      san = move.castle === "K" ? "O-O" : "O-O-O";
    } else if (p.t === "p") {
      var capture = !!state.board[move.to.r][move.to.f] || move.ep;
      san = capture ? FILES.charAt(move.from.f) + "x" + dest : dest;
      if (move.promo) san += "=" + move.promo.toUpperCase();
    } else {
      var sameFile = false, sameRank = false, ambiguous = false;
      for (var r = 0; r < 8; r++) {
        for (var f = 0; f < 8; f++) {
          if (r === move.from.r && f === move.from.f) continue;
          var q = state.board[r][f];
          if (!q || q.c !== p.c || q.t !== p.t) continue;
          var opts = legalMovesFrom(state, r, f);
          for (var i = 0; i < opts.length; i++) {
            if (opts[i].to.r === move.to.r && opts[i].to.f === move.to.f) {
              ambiguous = true;
              if (f === move.from.f) sameFile = true;
              if (r === move.from.r) sameRank = true;
            }
          }
        }
      }
      var disamb = "";
      if (ambiguous) {
        if (!sameFile) disamb = FILES.charAt(move.from.f);
        else if (!sameRank) disamb = String(8 - move.from.r);
        else disamb = squareName(move.from.r, move.from.f);
      }
      var isCapture = !!state.board[move.to.r][move.to.f];
      san = PIECE_SAN[p.t] + disamb + (isCapture ? "x" : "") + dest;
    }

    var res = applyMove(state, move);
    if (res) {
      var st = status(res.state, null);
      if (st.over && st.reason === "checkmate") san += "#";
      else if (st.check) san += "+";
    }
    return san;
  }

  function initial() { return parseFen(START_FEN); }

  ZC.Engine = {
    START_FEN: START_FEN,
    FILES: FILES,
    initial: initial,
    parse: parseFen,
    toFen: toFen,
    clone: function (state) {
      return {
        board: cloneBoard(state.board),
        turn: state.turn,
        castling: cloneCastling(state.castling),
        ep: state.ep ? { r: state.ep.r, f: state.ep.f } : null,
        halfmove: state.halfmove || 0,
        fullmove: state.fullmove || 1
      };
    },
    legalMoves: legalMovesFrom,
    allLegalMoves: allLegalMoves,
    apply: applyMove,
    isCheck: isCheck,
    isSquareAttacked: isSquareAttacked,
    findKing: findKing,
    status: status,
    material: material,
    insufficientMaterial: insufficientMaterial,
    positionKey: positionKey,
    repetitionCount: repetitionCount,
    toSan: toSan,
    squareName: squareName,
    other: other,
    inside: inside
  };

  if (typeof module !== "undefined" && module.exports) module.exports = ZC.Engine;
})(typeof window !== "undefined" ? window : globalThis);
