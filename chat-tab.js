(function () {
  var STORAGE_ACTIVE_USER = "zaki_v01_active_user";
  var STORAGE_LOCAL_USERS = "zaki_v01_local_users_cache";

  function readJson(k, fb) {
    try {
      var r = localStorage.getItem(k);
      return r ? JSON.parse(r) : fb;
    } catch (e) {
      return fb;
    }
  }

  function getLang() {
    var l = (window.ZAKI_V01 && typeof window.ZAKI_V01.getLang === "function")
      ? window.ZAKI_V01.getLang()
      : (document.documentElement.lang || "ar");
    return l === "en" ? "en" : "ar";
  }

  function getCurrentUser() {
    if (window.ZAKI_V01 && typeof window.ZAKI_V01.getCurrentUser === "function") {
      return window.ZAKI_V01.getCurrentUser();
    }
    return readJson(STORAGE_ACTIVE_USER, null);
  }

  function getFriends(user) {
    if (!user) return [];
    if (window.ZAKI_V01 && typeof window.ZAKI_V01.getFriendsForUser === "function") {
      return window.ZAKI_V01.getFriendsForUser(user.id);
    }
    var users = readJson(STORAGE_LOCAL_USERS, []);
    var found = users.find(function (u) { return String(u.id) === String(user.id); });
    return (found && Array.isArray(found.friends)) ? found.friends : (Array.isArray(user.friends) ? user.friends : []);
  }

  function renderChatTab() {
    var container = document.getElementById("zmaV01ChatView");
    if (!container) return;

    var isAr = getLang() === "ar";
    var user = getCurrentUser();
    var friends = getFriends(user).slice();

    // ترتيب من الأعلى نزولاً
    friends.sort(function (a, b) {
      var ta = Number(a.addedAt || 0);
      var tb = Number(b.addedAt || 0);
      if (tb !== ta) return tb - ta;
      return String(a.name || a.username || "").localeCompare(String(b.name || b.username || ""));
    });

    container.innerHTML = "";

    var head = document.createElement("div");
    head.className = "zma-v01-section-head";
    head.textContent = isAr ? "الشات" : "Chats";
    container.appendChild(head);

    var list = document.createElement("div");
    list.className = "zma-v01-chat-list";

    if (!friends.length) {
      var empty = document.createElement("div");
      empty.className = "zma-v01-empty-note";
      empty.textContent = isAr
        ? "لا يوجد أصدقاء بعد. ابحث بالـ ID من تبويب الأصدقاء."
        : "No friends yet. Search by ID in Friends.";
      list.appendChild(empty);
    } else {
      friends.forEach(function (f) {
        var row = document.createElement("div");
        row.className = "zma-v01-chat-item";

        var av = document.createElement("div");
        av.className = "zma-v01-chat-avatar";
        av.textContent = ((f.name || f.username || "F").trim().slice(0, 1) || "F").toUpperCase();

        var meta = document.createElement("div");
        meta.className = "zma-v01-chat-meta";

        var nameEl = document.createElement("div");
        nameEl.className = "zma-v01-chat-name";
        nameEl.textContent = f.name || f.username || (isAr ? "صديق" : "Friend");

        var subEl = document.createElement("div");
        subEl.className = "zma-v01-chat-sub";
        subEl.textContent = "ID: " + String(f.id || "");

        meta.appendChild(nameEl);
        meta.appendChild(subEl);
        row.appendChild(av);
        row.appendChild(meta);
        list.appendChild(row);
      });
    }

    container.appendChild(list);
  }

  window.ZAKI_CHAT_TAB = {
    render: renderChatTab
  };
})();
