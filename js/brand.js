/* ============================================================
   RENZER · الهوية المركزية (اسم التطبيق، الشعار، الأيقونة)
   عدّل هذا الملف فقط لتغيير اسم العلامة في كل الواجهة النصية.
   ملاحظة: manifest.json و index.html <title> يُحدَّثان تلقائيًا عند
   الإقلاع من هنا، ويُفضَّل تحديثهما يدويًا عند تغيير الاسم جذريًا.
   ============================================================ */
(function () {
  "use strict";

  var BRAND = {
    name: "Renzer",
    short: "R",
    logo: "logo-renzer.png",
    icon: "icon-192.png",
    themeColor: "#000000"
  };

  window.RENZER = BRAND;

  window.RenzerBrand = {
    get: function () { return BRAND; },
    name: function () { return BRAND.name; },
    // استبدال رمز {app} باسم العلامة
    text: function (value) {
      return String(value == null ? "" : value).replace(/\{app\}/g, BRAND.name);
    }
  };

  function apply() {
    try { document.title = BRAND.name; } catch (e) {}
    var nodes = document.querySelectorAll("[data-brand]");
    for (var i = 0; i < nodes.length; i++) nodes[i].textContent = BRAND.name;
    var metas = document.querySelectorAll('meta[data-brand-content]');
    for (var j = 0; j < metas.length; j++) metas[j].setAttribute("content", BRAND.name);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", apply);
  } else {
    apply();
  }
})();
