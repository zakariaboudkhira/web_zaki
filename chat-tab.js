(function () {
  function renderChatTab() {
    var container = document.getElementById("zmaV01ChatView");
    if (!container) return;

    var lang = (window.ZAKI_V01 && typeof window.ZAKI_V01.getLang === "function")
      ? window.ZAKI_V01.getLang()
      : "ar";
    var isAr = lang === "ar";
    var user = (window.ZAKI_V01 && typeof window.ZAKI_V01.getCurrentUser === "function")
      ? window.ZAKI_V01.getCurrentUser()
      : null;

    var friends = (window.ZAKI_V01 && typeof window.ZAKI_V01.getFriendsForUser === "function" && user)
      ? window.ZAKI_V01.getFriendsForUser(user.id).slice()
      : [];

    friends.sort(function (a, b) {
      return Number(b.addedAt || 0) - Number(a.addedAt || 0);
    });

    container.innerHTML = "";

    var head = document.createElement("div");
    head.className = "zma-v01-title";
    head.textContent = isAr ? "الشات" : "Chats";
    container.appendChild(head);

    var list = document.createElement("div");
    list.className = "zma-v01-list";

    if (!friends.length) {
      var empty = document.createElement("div");
      empty.className = "zma-v01-empty";
      empty.textContent = isAr
        ? "لا يوجد أصدقاء بعد. ابحث عن صديق بالـ ID من قسم الأصدقاء."
        : "No friends yet. Search by ID in Friends.";
      list.appendChild(empty);
    } else {
      friends.forEach(function (f) {
        var item = document.createElement("div");
        item.className = "zma-v01-item";

        var av = document.createElement("div");
        av.className = "zma-v01-av";
        av.textContent = ((f.name || f.username || "F").trim().slice(0, 1) || "F").toUpperCase();

        var body = document.createElement("div");
        body.className = "zma-v01-body";

        var nm = document.createElement("div");
        nm.className = "zma-v01-name";
        nm.textContent = f.name || f.username || (isAr ? "صديق" : "Friend");

        var sub = document.createElement("div");
        sub.className = "zma-v01-sub";
        sub.textContent = "ID: " + String(f.id || "");

        body.appendChild(nm);
        body.appendChild(sub);
        item.appendChild(av);
        item.appendChild(body);
        list.appendChild(item);
      });
    }

    container.appendChild(list);
  }

  window.ZAKI_CHAT_TAB = {
    render: renderChatTab
  };
})();
