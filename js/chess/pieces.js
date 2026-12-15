/* ============================================================
   ZAKI CHESS · قطع PNG من مجلد new pieces
   - القطع المعتادة (normal) أو الخشبية (wood)
   - مسارات ثابتة: chess-pieces/pieces/{normal|wood}/<t><c>.png
   ============================================================ */
(function (root) {
  "use strict";

  var ZC = (root.ZakiChess = root.ZakiChess || {});

  var BASE = "chess-pieces/";
  var TYPE_ORDER = ["p", "n", "b", "r", "q", "k"];

  var style = "normal";

  function normalizeType(t) {
    var s = String(t || "").toLowerCase();
    if (TYPE_ORDER.indexOf(s) !== -1) return s;
    if (s === "pawn") return "p";
    if (s === "knight") return "n";
    if (s === "bishop") return "b";
    if (s === "rook") return "r";
    if (s === "queen") return "q";
    if (s === "king") return "k";
    return "p";
  }

  function pieceUrl(type, color) {
    var c = color === "b" ? "b" : "w";
    var t = normalizeType(type);
    return BASE + "pieces/" + style + "/" + c + t + ".png";
  }

  function img(type, color, cls) {
    var c = color === "b" ? "b" : "w";
    var t = normalizeType(type);
    return '<img class="zpc zpc-raster ' + (cls || "") + '"' +
      ' src="' + pieceUrl(t, c) + '"' +
      ' alt="" aria-hidden="true" draggable="false" decoding="async"' +
      ' data-piece="' + t + '" data-color="' + c + '" />';
  }

  function ensureDefs() {}
  function defs() { return ""; }

  function standing(type, color, cls) {
    return img(type, color, (cls ? "zpc-standing " + cls : "zpc-standing"));
  }

  function flat(type, color, cls) {
    return img(type, color, (cls ? "zpc-flat " + cls : "zpc-flat"));
  }

  ZC.Pieces = {
    ensureDefs: ensureDefs,
    defs: defs,
    standing: standing,
    flat: flat,
    url: pieceUrl,
    setStyle: function (s) {
      if (s === "wood" || s === "normal") style = s;
      return style;
    },
    getStyle: function () { return style; },
    shape: function () { return ""; },
    types: TYPE_ORDER
  };
})(typeof window !== "undefined" ? window : globalThis);
