/* ============================================================
   RENZER · واجهة الإقلاع: مؤشر التحميل + مقدمة التطبيق
   المقدمة أنيميشن WebP محلي (بدون مشغّل فيديو ولا أيقونة تشغيل).
   يعمل بدون إنترنت: أي فشل يُغلق العنصر فورًا.
   ============================================================ */
(function () {
  "use strict";

  var LOADING_SRC = "loading.webp?v=68";
  var INTRO_SRC = "intro.webp?v=68";
  var INTRO_MS = 3350; // ~83 إطارًا بمعدل 25fps

  var overlay = null;
  var overlayCount = 0;

  var introEl = null;
  var introTimer = null;
  var introResolve = null;
  var introPlayed = false;

  function brandName() {
    return (window.RENZER && window.RENZER.name) || "Renzer";
  }

  function t(key, fallback) {
    try {
      if (window.ZakiI18n && typeof window.ZakiI18n.t === "function") {
        var value = window.ZakiI18n.t(key);
        if (value && value !== key) return value;
      }
    } catch (e) {}
    return fallback || "";
  }

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* HTML لمؤشر تحميل مصغّر (WebP متحرك شفاف) */
  function loadHtml(cls) {
    return '<span class="rzz-load' + (cls ? " " + cls : "") + '" role="status" aria-live="polite" aria-label="' + esc(t("common.loading", "Loading…")) + '">' +
      '<img class="rzz-load-media" src="' + LOADING_SRC + '" alt="" draggable="false" decoding="async" />' +
      '</span>';
  }

  function ensureOverlay() {
    if (overlay) return;
    overlay = document.createElement("div");
    overlay.className = "rzz-overlay";
    overlay.id = "renzerLoader";
    overlay.setAttribute("aria-hidden", "true");
    overlay.innerHTML =
      '<div class="rzz-overlay-card">' +
        '<img class="rzz-overlay-media" src="' + LOADING_SRC + '" alt="" draggable="false" decoding="async" />' +
      '</div>';
    document.body.appendChild(overlay);
  }

  function show() {
    ensureOverlay();
    overlayCount += 1;
    overlay.classList.add("is-open");
    overlay.setAttribute("aria-hidden", "false");
  }

  function hide() {
    if (!overlay) return;
    overlayCount = Math.max(0, overlayCount - 1);
    if (overlayCount > 0) return;
    overlay.classList.remove("is-open");
    overlay.setAttribute("aria-hidden", "true");
  }

  function reset() {
    overlayCount = 0;
    if (overlay) {
      overlay.classList.remove("is-open");
      overlay.setAttribute("aria-hidden", "true");
    }
  }

  /* ---------- مقدمة التطبيق (تظهر فورًا عند فتح التطبيق) ---------- */

  function markBootIntro(node) {
    node.classList.add("rzz-intro-boot");
  }

  function finishIntroWait() {
    var resolve = introResolve;
    introResolve = null;
    if (resolve) {
      try { resolve(); } catch (e) {}
    }
  }

  function closeIntro() {
    if (!introEl) return;
    clearTimeout(introTimer);
    var node = introEl;
    introEl = null;
    node.classList.remove("is-open");
    node.setAttribute("aria-hidden", "true");
    setTimeout(function () {
      if (node.parentNode) node.parentNode.removeChild(node);
    }, 420);
    finishIntroWait();
  }

  function showIntro() {
    if (introEl) return Promise.resolve();
    if (introPlayed) return Promise.resolve();
    introPlayed = true;

    var existing = document.getElementById("renzerIntro");
    if (existing && existing.querySelector(".rzz-intro-media")) {
      introEl = existing;
    } else {
      if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
      introEl = document.createElement("div");
      introEl.className = "rzz-intro";
      introEl.id = "renzerIntro";
      introEl.setAttribute("aria-hidden", "true");
      introEl.innerHTML =
        '<div class="rzz-intro-card" role="dialog" aria-modal="true" aria-label="' + esc(brandName()) + '">' +
          '<img class="rzz-intro-media" src="' + INTRO_SRC + '" alt="" draggable="false" />' +
        '</div>';
      document.body.appendChild(introEl);
    }

    // في حال أُخفيت المقدمة احتياطيًا (فشل مبكر) نُعيد إظهارها عند التشغيل الفعلي.
    introEl.style.display = "";

    // في نسخة التطبيق الأصلية تكون المقدمة ظاهرة من أول رسمة (بدون انتظار إطار).
    var isNativeBoot = document.documentElement.classList.contains("is-native-app");
    if (isNativeBoot && introEl.classList.contains("rzz-intro-boot")) {
      introEl.classList.add("is-open");
      introEl.setAttribute("aria-hidden", "false");
    } else {
      requestAnimationFrame(function () {
        if (introEl) {
          introEl.classList.add("is-open");
          introEl.setAttribute("aria-hidden", "false");
        }
      });
    }

    var img = introEl.querySelector(".rzz-intro-media");
    if (img) {
      img.addEventListener("error", closeIntro);
      if (img.complete && img.naturalWidth === 0) {
        closeIntro();
        return Promise.resolve();
      }
    }

    clearTimeout(introTimer);
    introTimer = setTimeout(closeIntro, INTRO_MS);

    return new Promise(function (resolve) {
      introResolve = resolve;
    });
  }

  function resetIntro() {
    clearTimeout(introTimer);
    if (introEl && introEl.parentNode) introEl.parentNode.removeChild(introEl);
    introEl = null;
    introPlayed = false;
    finishIntroWait();
  }

  // أخطاء الصورة داخل عناصر التحميل لا تعطّل شيئًا
  document.addEventListener("error", function (ev) {
    var t = ev.target;
    if (t && t.tagName === "IMG" && (t.classList.contains("rzz-load-media") || t.classList.contains("loader-media"))) {
      t.style.display = "none";
    }
  }, true);

  window.RenzerLoad = {
    html: loadHtml,
    show: show,
    hide: hide,
    reset: reset
  };

  window.RenzerIntro = {
    show: showIntro,
    close: closeIntro,
    reset: resetIntro
  };
})();
