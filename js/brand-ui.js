/* ============================================================
   RENZER · واجهة الإقلاع: فيديو التحميل + فيديو المقدمة
   يعمل بدون إنترنت: أي فشل في الفيديو يُغلق العنصر فورًا.
   ============================================================ */
(function () {
  "use strict";

  var LOADING_SRC = "loading.mp4";
  var INTRO_SRC = "intro.mp4";
  var INTRO_KEY = "renzer_intro_seen";

  var overlay = null;
  var overlayVideo = null;
  var overlayCount = 0;

  var introEl = null;
  var introTimer = null;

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

  function videoAttrs() {
    return ' autoplay muted loop playsinline webkit-playsinline preload="auto"';
  }

  /* HTML لفيديو تحميل مصغّر (يُستخدم داخل قوائم الانتظار) */
  function loadHtml(cls) {
    return '<span class="rzz-load' + (cls ? " " + cls : "") + '" role="status" aria-live="polite" aria-label="' + esc(t("common.loading", "Loading…")) + '">' +
      '<video class="rzz-load-video" src="' + LOADING_SRC + '"' + videoAttrs() + '></video>' +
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
        '<video class="rzz-overlay-video" src="' + LOADING_SRC + '"' + videoAttrs() + '></video>' +
      '</div>';
    document.body.appendChild(overlay);
    overlayVideo = overlay.querySelector(".rzz-overlay-video");
    // فيديو مفقود؟ لا تعطّل الواجهة
    overlayVideo.addEventListener("error", function () {
      overlay.classList.add("no-video");
    });
  }

  function show() {
    ensureOverlay();
    overlayCount += 1;
    overlay.classList.add("is-open");
    overlay.setAttribute("aria-hidden", "false");
    try { overlayVideo.play().catch(function () {}); } catch (e) {}
  }

  function hide() {
    if (!overlay) return;
    overlayCount = Math.max(0, overlayCount - 1);
    if (overlayCount > 0) return;
    overlay.classList.remove("is-open");
    overlay.setAttribute("aria-hidden", "true");
    try { overlayVideo.pause(); } catch (e) {}
  }

  function reset() {
    overlayCount = 0;
    if (overlay) {
      overlay.classList.remove("is-open");
      overlay.setAttribute("aria-hidden", "true");
      try { overlayVideo.pause(); } catch (e) {}
    }
  }

  /* ---------- فيديو المقدمة ---------- */

  function introSeen() {
    try { return sessionStorage.getItem(INTRO_KEY) === "1"; } catch (e) { return true; }
  }

  function markIntroSeen() {
    try { sessionStorage.setItem(INTRO_KEY, "1"); } catch (e) {}
  }

  function closeIntro() {
    if (!introEl) return;
    markIntroSeen();
    clearTimeout(introTimer);
    var node = introEl;
    introEl = null;
    node.classList.remove("is-open");
    node.setAttribute("aria-hidden", "true");
    var v = node.querySelector("video");
    if (v) { try { v.pause(); } catch (e) {} }
    setTimeout(function () {
      if (node.parentNode) node.parentNode.removeChild(node);
    }, 420);
  }

  function showIntro() {
    if (introSeen() || introEl) return;
    introEl = document.createElement("div");
    introEl.className = "rzz-intro";
    introEl.id = "renzerIntro";
    introEl.setAttribute("aria-hidden", "true");
    introEl.innerHTML =
      '<div class="rzz-intro-card" role="dialog" aria-modal="true" aria-label="' + brandName() + '">' +
        '<video class="rzz-intro-video" src="' + INTRO_SRC + '" autoplay muted playsinline webkit-playsinline preload="auto"></video>' +
      '</div>';
    document.body.appendChild(introEl);

    var video = introEl.querySelector("video");
    function fail() { closeIntro(); }
    video.addEventListener("error", fail);
    video.addEventListener("ended", function () {
      // الفيديو غير مكرر: أغلقه عند الانتهاء
      closeIntro();
    });
    try { video.play().catch(function () {}); } catch (e) {}
    // احتياط: لا يبقى أكثر من 16 ثانية
    clearTimeout(introTimer);
    introTimer = setTimeout(closeIntro, 16000);

    // فتح بحركة دخول بعد إطار
    requestAnimationFrame(function () {
      if (introEl) {
        introEl.classList.add("is-open");
        introEl.setAttribute("aria-hidden", "false");
      }
    });
  }

  // أخطاء الفيديو داخل عناصر التحميل لا تعطّل شيئًا
  document.addEventListener("error", function (ev) {
    var t = ev.target;
    if (t && t.tagName === "VIDEO" && t.classList.contains("rzz-load-video")) {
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
    close: closeIntro
  };
})();
