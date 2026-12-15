/* ============================================================
   ZAKI · إشعارات الجهاز
   - تطبيق Capacitor: Local Notifications
   - المتصفح/PWA: Web Notifications عبر Service Worker
   ============================================================ */
(function () {
  "use strict";

  var CHANNEL_ID = "zaki_messages";

  function appName() {
    return (window.RENZER && window.RENZER.name) || "Renzer";
  }
  var webRegistration = null;
  var nativeRequestResolve = null;

  function isNative() {
    var C = window.Capacitor;
    if (!C) return false;
    try {
      return typeof C.isNativePlatform === "function" ? C.isNativePlatform() : !!C.isNative;
    } catch (err) {
      return false;
    }
  }

  // جسر أصلي صغير داخل MainActivity يطلب الإذن من نظام أندرويد مباشرة
  function nativeShell() {
    var shell = window.ZakiNative;
    if (!shell) return null;
    var ok = typeof shell.requestNotificationPermission === "function" ||
      typeof shell.getNotificationPermission === "function";
    return ok ? shell : null;
  }

  function isAndroidWebView() {
    var ua = (navigator && navigator.userAgent) || "";
    return /Android/i.test(ua) && /;\s*wv\)/i.test(ua);
  }

  function nativeRuntime() {
    return !!(nativeShell() || nativePlugin() || isNative() || isAndroidWebView());
  }

  function nativePlugin() {
    if (!isNative()) return null;
    var C = window.Capacitor;
    return (C && C.Plugins && C.Plugins.LocalNotifications) || null;
  }

  function supported() {
    if (nativeShell() || nativePlugin()) return true;
    // داخل WebView لا تعمل إشعارات الويب؛ عدم دعمها أفضل من إظهار «ممنوعة» زائفة
    if (nativeRuntime()) return false;
    return typeof window.Notification !== "undefined";
  }

  function requestViaShell(shell) {
    return new Promise(function (resolve) {
      var finished = false;
      var timer = null;

      function finish(state) {
        if (finished) return;
        finished = true;
        if (timer) clearTimeout(timer);
        if (nativeRequestResolve === finish) nativeRequestResolve = null;
        resolve(String(state || "denied"));
      }

      nativeRequestResolve = finish;
      timer = setTimeout(function () { finish("denied"); }, 120000);

      try {
        shell.requestNotificationPermission();
      } catch (err) {
        finish("denied");
      }
    });
  }

  window.__zakiNativePermission = function (state) {
    var resolve = nativeRequestResolve;
    nativeRequestResolve = null;
    if (resolve) resolve(String(state || "denied"));
  };

  async function ensureChannel(plugin) {
    if (!plugin) return;
    try {
      await plugin.createChannel({
        id: CHANNEL_ID,
        name: appName(),
        description: "رسائل " + appName(),
        importance: 4,
        visibility: 1,
        lights: true,
        lightColor: "#FFFFFF",
        vibration: true
      });
    } catch (err) {}
  }

  async function init() {
    var plugin = nativePlugin();
    if (plugin) {
      await ensureChannel(plugin);
      return true;
    }
    if ("serviceWorker" in navigator) {
      try { webRegistration = await navigator.serviceWorker.ready; }
      catch (err) { webRegistration = null; }
    }
    return supported();
  }

  async function permission() {
    var plugin = nativePlugin();
    if (plugin) {
      try {
        var status = await plugin.checkPermissions();
        if (status && status.display) return status.display;
      } catch (err) {}
    }

    var shell = nativeShell();
    if (shell) {
      try {
        var state = String(shell.getNotificationPermission() || "prompt");
        return state === "granted" ? "granted" : state === "denied" ? "denied" : "prompt";
      } catch (err) {}
    }

    if (nativeRuntime()) return "unsupported";
    if (typeof window.Notification === "undefined") return "unsupported";
    return window.Notification.permission;
  }

  async function request() {
    var plugin = nativePlugin();
    if (plugin) {
      try {
        var status = await plugin.requestPermissions();
        if (status && status.display) {
          if (status.display === "granted") await ensureChannel(plugin);
          return status.display;
        }
      } catch (err) {}

      // فشل الإضافة الأصلية: نطلب الإذن من الجسر الأصلي مباشرة
      var shellAfterPlugin = nativeShell();
      if (shellAfterPlugin) return await requestViaShell(shellAfterPlugin);
      return "denied";
    }

    var shell = nativeShell();
    if (shell) return await requestViaShell(shell);

    if (nativeRuntime()) return "unsupported";
    if (typeof window.Notification === "undefined") return "unsupported";
    try { return await window.Notification.requestPermission(); }
    catch (err) { return "denied"; }
  }

  async function openSettings() {
    var shell = nativeShell();
    if (shell && typeof shell.openNotificationSettings === "function") {
      try {
        shell.openNotificationSettings();
        return true;
      } catch (err) {}
    }
    return false;
  }

  async function ensurePermission() {
    var state = await permission();
    if (state === "granted" || state === "unsupported") return state;
    return await request();
  }

  async function show(title, body, tag) {
    var plugin = nativePlugin();

    if (plugin) {
      try {
        await ensureChannel(plugin);
        await plugin.schedule({
          notifications: [{
            id: Math.floor(Math.random() * 2000000000),
            title: String(title || appName()),
            body: String(body || ""),
            channelId: CHANNEL_ID,
            group: "renzer",
            autoCancel: true,
            isExactNotification: false,
            extra: { tag: tag || "" }
          }]
        });
        return true;
      } catch (err) {
        console.warn("[ZAKI] local notification", err);
        return false;
      }
    }

    if (nativeRuntime()) return false;
    if (typeof window.Notification === "undefined" || window.Notification.permission !== "granted") return false;

    var options = {
      body: String(body || ""),
      tag: tag || "renzer",
      icon: "icon-192.png",
      badge: "favicon-32.png",
      dir: "auto",
      data: { url: "./" }
    };

    try {
      var registration = webRegistration;
      if (!registration && "serviceWorker" in navigator) registration = await navigator.serviceWorker.ready;
      if (registration && registration.showNotification) {
        await registration.showNotification(String(title || appName()), options);
        return true;
      }
      new window.Notification(String(title || appName()), options);
      return true;
    } catch (err) {
      console.warn("[ZAKI] web notification", err);
      return false;
    }
  }

  async function cancelAll() {
    var plugin = nativePlugin();
    if (plugin) {
      try {
        await plugin.removeAllDeliveredNotifications();
        return true;
      } catch (err) {
        return false;
      }
    }

    try {
      if ("serviceWorker" in navigator) {
        var registration = await navigator.serviceWorker.ready;
        var list = await registration.getNotifications();
        list.forEach(function (item) { item.close(); });
      }
      return true;
    } catch (err) {
      return false;
    }
  }

  window.ZakiNotify = {
    supported: supported,
    init: init,
    permission: permission,
    request: request,
    ensurePermission: ensurePermission,
    openSettings: openSettings,
    show: show,
    cancelAll: cancelAll
  };
})();
