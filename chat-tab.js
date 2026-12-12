(function () {
  function renderChatTab() {
    var container = document.getElementById("zmaV01ChatView");
    if (!container) return;

    var isAr = (window.ZAKI_V01 && typeof window.ZAKI_V01.getLang === "function")
      ? (window.ZAKI_V01.getLang() === "ar")
      : true;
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
    head.className = "zma-v01-heading";
    head.textContent = isAr ? "الشات" : "Chats";
    container.appendChild(head);

    var list = document.createElement("div");
    list.className = "zma-v01-list";

    if (!friends.length) {
      var empty = document.createElement("div");
      empty.className = "zma-v01-empty";
      empty.textContent = isAr
        ? "لا يوجد أصدقاء بعد. ابحث عن صديق بالـ ID من قسم الأصدقاء."
        : "No friends yet. Search by ID in the Friends tab.";
      list.appendChild(empty);
    } else {
      friends.forEach(function (f) {
        var row = document.createElement("div");
        row.className = "zma-v01-card zma-v01-anim-item";

        var av = document.createElement("div");
        av.className = "zma-v01-av";
        av.textContent = ((f.name || f.username || "F").trim().slice(0, 1) || "F").toUpperCase();

        var info = document.createElement("div");
        info.className = "zma-v01-info";

        var nm = document.createElement("div");
        nm.className = "zma-v01-name";
        nm.textContent = f.name || f.username || (isAr ? "صديق" : "Friend");

        var sub = document.createElement("div");
        sub.className = "zma-v01-sub";
        sub.textContent = "ID: " + String(f.id || "");

        info.appendChild(nm);
        info.appendChild(sub);
        row.appendChild(av);
        row.appendChild(info);
        list.appendChild(row);
      });
    }

    container.appendChild(list);
  }

  window.ZAKI_CHAT_TAB = {
    render: renderChatTab
  };
})();
