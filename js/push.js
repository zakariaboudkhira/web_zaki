/* ============================================================
   ZAKI · إشعارات الجهاز
   - تطبيق Capacitor: Local Notifications
   - المتصفح/PWA: Web Notifications عبر Service Worker
   ============================================================ */
(function () {
  "use strict";

  var CHANNEL_ID = "zaki_messages";
  var webRegistration = null;

  function isNative() {
    var C = window.Capacitor;
    if (!C) return false;
    try {
      return typeof C.isNativePlatform === "function" ? C.isNativePlatform() : !!C.isNative;
    } catch (err) {
      return false;
    }
  }

  function nativePlugin() {
    if (!isNative()) return null;
    var C = window.Capacitor;
    return (C && C.Plugins && C.Plugins.LocalNotifications) || null;
  }

  function supported() {
    if (nativePlugin()) return true;
    return typeof window.Notification !== "undefined";
  }

  async function ensureChannel(plugin) {
    if (!plugin) return;
    try {
      await plugin.createChannel({
        id: CHANNEL_ID,
        name: "ZAKI",
        description: "رسائل ZAKI",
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
        return status.display || "default";
      } catch (err) {
        return "default";
      }
    }
    if (typeof window.Notification === "undefined") return "unsupported";
    return window.Notification.permission;
  }

  async function request() {
    var plugin = nativePlugin();
    if (plugin) {
      try {
        var status = await plugin.requestPermissions();
        if (status.display === "granted") await ensureChannel(plugin);
        return status.display || "denied";
      } catch (err) {
        return "denied";
      }
    }
    if (typeof window.Notification === "undefined") return "unsupported";
    try { return await window.Notification.requestPermission(); }
    catch (err) { return "denied"; }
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
            title: String(title || "ZAKI"),
            body: String(body || ""),
            channelId: CHANNEL_ID,
            group: "zaki",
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

    if (typeof window.Notification === "undefined" || window.Notification.permission !== "granted") return false;

    var options = {
      body: String(body || ""),
      tag: tag || "zaki",
      icon: "icon-192.png",
      badge: "icon-192.png",
      dir: "auto",
      data: { url: "./" }
    };

    try {
      var registration = webRegistration;
      if (!registration && "serviceWorker" in navigator) registration = await navigator.serviceWorker.ready;
      if (registration && registration.showNotification) {
        await registration.showNotification(String(title || "ZAKI"), options);
        return true;
      }
      new window.Notification(String(title || "ZAKI"), options);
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
    show: show,
    cancelAll: cancelAll
  };
})();
