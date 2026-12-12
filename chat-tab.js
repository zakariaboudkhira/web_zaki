(function () {
  var API_BASE = window.ZAKI_API_BASE || "http://localhost:4000";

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
    return null;
  }

  function getFriendsList(user) {
    if (!user) return [];
    if (window.ZAKI_V01 && typeof window.ZAKI_V01.getFriendsForUser === "function") {
      return window.ZAKI_V01.getFriendsForUser(user.id);
    }
    return Array.isArray(user.friends) ? user.friends : [];
  }

  function buildFriendRow(friend, isAr) {
    var row = document.createElement("div");
    row.className = "zma-v01-chat-item";

    var letter = ((friend.name || friend.username || "F").trim().slice(0, 1) || "F").toUpperCase();
    var avatar = document.createElement("div");
    avatar.className = "zma-v01-chat-avatar";
    avatar.textContent = letter;

    var meta = document.createElement("div");
    meta.className = "zma-v01-chat-meta";

    var nameEl = document.createElement("div");
    nameEl.className = "zma-v01-chat-name";
    nameEl.textContent = friend.name || friend.username || (isAr ? "صديق" : "Friend");

    var subEl = document.createElement("div");
    subEl.className = "zma-v01-chat-sub";
    var handlePart = friend.username ? "@" + String(friend.username).replace(/^@+/, "") : "";
    var idPart = friend.id ? "ID: " + String(friend.id) : "";
    subEl.textContent = [handlePart, idPart].filter(Boolean).join(" • ");

    meta.appendChild(nameEl);
    meta.appendChild(subEl);

    row.appendChild(avatar);
    row.appendChild(meta);
    return row;
  }

  function renderChatTab() {
    var container = document.getElementById("zmaV01ChatView");
    if (!container) return;

    var isAr = getLang() === "ar";
    var user = getCurrentUser();
    var friends = getFriendsList(user).slice();

    // ترتيب من الأعلى نزولاً
    friends.sort(function (a, b) {
      var ta = Number(a.addedAt || 0);
      var tb = Number(b.addedAt || 0);
      if (tb !== ta) return tb - ta;
      return String(a.name || "").localeCompare(String(b.name || ""));
    });

    container.innerHTML = "";

    var header = document.createElement("div");
    header.className = "zma-v01-section-head";
    header.textContent = isAr ? "المحادثات" : "Chats";
    container.appendChild(header);

    var listBox = document.createElement("div");
    listBox.className = "zma-v01-chat-list";

    if (!friends.length) {
      var empty = document.createElement("div");
      empty.className = "zma-v01-empty-note";
      empty.textContent = isAr
        ? "لا يوجد أصدقاء في القائمة بعد. ابحث بالـ ID من تبويب الأصدقاء."
        : "No friends yet. Search by ID from the Friends tab.";
      listBox.appendChild(empty);
    } else {
      friends.forEach(function (f) {
        listBox.appendChild(buildFriendRow(f, isAr));
      });
    }

    container.appendChild(listBox);
  }

  window.ZAKI_CHAT_TAB = {
    apiBase: API_BASE,
    render: renderChatTab
  };
})();
