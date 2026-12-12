(function () {
  var API_BASE = (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")
    ? "http://127.0.0.1:4000"
    : "";

  var K_USER = "zaki_v01_current_user";
  var K_USERS = "zaki_v01_all_users";
  var K_LIST = "zaki_v01_saved_list";
  var K_LANG = "zaki_v01_lang";
  var currentTab = 1;

  function getLang() {
    try { return localStorage.getItem(K_LANG) === "en" ? "en" : "ar"; }
    catch (e) { return "ar"; }
  }

  function setLang(l) {
    try { localStorage.setItem(K_LANG, l === "en" ? "en" : "ar"); } catch (e) {}
    applyAll();
  }

  function readJ(k, fb) {
    try { var r = localStorage.getItem(k); return r ? JSON.parse(r) : fb; }
    catch (e) { return fb; }
  }

  function writeJ(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {}
  }

  function make001Id() {
    var users = readJ(K_USERS, []);
    var used = new Set(users.map(function (u) { return String(u.id); }));
    for (var attempt = 0; attempt < 200; attempt++) {
      var tail = "";
      for (var i = 0; i < 7; i++) tail += String(Math.floor(Math.random() * 10));
      var id = "001" + tail;
      if (id !== "0010000000" && !used.has(id)) return id;
    }
    return "001" + String(Date.now()).slice(-7);
  }

  function extractUserFromOtherStorage() {
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var key = localStorage.key(i);
        if (!key || key.indexOf("zaki_v01_") === 0) continue;
        var raw = localStorage.getItem(key);
        if (!raw || (raw[0] !== "{" && raw[0] !== "[")) continue;
        var obj = JSON.parse(raw);
        if (obj && typeof obj === "object" && !Array.isArray(obj)) {
          var nm = obj.displayName || obj.name || obj.fullName || "";
          var un = obj.username || obj.user || obj.handle || "";
          if (nm || un) {
            return {
              id: (obj.id && String(obj.id) !== "0010000000") ? String(obj.id) : make001Id(),
              name: String(nm || un).trim(),
              username: String(un || nm).trim().replace(/^@+/, "").toLowerCase(),
              friends: Array.isArray(obj.friends) ? obj.friends : []
            };
          }
        }
      }
    } catch (e) {}
    return null;
  }

  function getCurrentUser() {
    var u = readJ(K_USER, null);
    if (u && (u.name || u.username)) {
      if (!u.id || String(u.id) === "0010000000") {
        u.id = make001Id();
        setCurrentUser(u);
      }
      return u;
    }
    var fallback = extractUserFromOtherStorage();
    if (fallback) {
      setCurrentUser(fallback);
      return fallback;
    }
    return null;
  }

  function setCurrentUser(u) {
    if (!u || (!u.name && !u.username)) {
      try { localStorage.removeItem(K_USER); } catch (e) {}
      return;
    }
    if (!u.id || String(u.id) === "0010000000") {
      u.id = make001Id();
    }
    u.name = String(u.name || u.username).trim();
    u.username = String(u.username || u.name).trim().replace(/^@+/, "").toLowerCase();
    u.friends = Array.isArray(u.friends) ? u.friends : [];

    writeJ(K_USER, u);

    var all = readJ(K_USERS, []);
    var idx = all.findIndex(function (x) {
      return String(x.id) === String(u.id) || String(x.username || "").toLowerCase() === u.username;
    });
    if (idx >= 0) {
      u.id = all[idx].id || u.id;
      all[idx] = Object.assign({}, all[idx], u);
    } else {
      all.push(u);
    }
    writeJ(K_USERS, all);

    var vis = readJ(K_LIST, []).filter(function (x) {
      return String(x.id) !== String(u.id) && String(x.username || "").toLowerCase() !== u.username;
    });
    vis.unshift({ id: String(u.id), name: u.name, username: u.username });
    writeJ(K_LIST, vis.slice(0, 8));
  }

  function removeSavedAccountFromList(accId) {
    var next = readJ(K_LIST, []).filter(function (x) { return String(x.id) !== String(accId); });
    writeJ(K_LIST, next);
    syncForm();
  }

  function findForm() {
    var forms = Array.from(document.querySelectorAll("form"));
    for (var i = 0; i < forms.length; i++) {
      if (forms[i].querySelector('input[type="password"]')) return forms[i];
    }
    return null;
  }

  function captureFormInputs(form) {
    if (!form) return null;
    var txts = Array.from(form.querySelectorAll('input:not([type="password"]):not([type="hidden"])')).filter(function (el) {
      return el.id !== "zmaV01SearchInput";
    });
    var nRaw = "";
    var uRaw = "";
    txts.forEach(function (inp) {
      var val = String(inp.value || "").trim();
      if (!val) return;
      var hint = ((inp.id || "") + " " + (inp.name || "") + " " + (inp.placeholder || "")).toLowerCase();
      if (!uRaw && (hint.indexOf("user") !== -1 || hint.indexOf("مستخدم") !== -1 || hint.indexOf("@") !== -1)) {
        uRaw = val.replace(/^@+/, "");
      } else if (!nRaw) {
        nRaw = val;
      } else if (!uRaw) {
        uRaw = val.replace(/^@+/, "");
      }
    });
    if (!nRaw && !uRaw) return null;
    var uname = (uRaw || nRaw).toLowerCase();
    var dname = nRaw || uRaw;
    var all = readJ(K_USERS, []);
    var existing = all.find(function (x) {
      return String(x.username || "").toLowerCase() === uname || String(x.name || "").toLowerCase() === dname.toLowerCase();
    });
    return {
      id: (existing && existing.id && String(existing.id) !== "0010000000") ? String(existing.id) : make001Id(),
      name: dname,
      username: uname,
      friends: (existing && Array.isArray(existing.friends)) ? existing.friends : []
    };
  }

  function stylePlayTab() {
    var dock = document.querySelector(".zma-dock");
    if (!dock) return;
    var tabs = Array.from(dock.children).filter(function (el) { return el.id !== "zmaDockCurveSvg"; });
    var third = tabs[2];
    if (!third) return;
    Array.from(third.children).forEach(function (ch) {
      if (!ch.classList.contains("zma-v01-gamepad-icon")) ch.classList.add("zma-v01-orig-child");
    });
    if (!third.querySelector(".zma-v01-gamepad-icon")) {
      var sp = document.createElement("span");
      sp.className = "zma-v01-gamepad-icon";
      sp.innerHTML = '<svg viewBox="0 0 24 24"><rect x="2" y="6" width="20" height="12" rx="4"/><path d="M8 10v4M6 12h4"/><circle cx="15.5" cy="11" r="1"/><circle cx="17.5" cy="13" r="1"/></svg>';
      third.appendChild(sp);
    }
  }

  function syncForm() {
    var form = findForm();
    if (!form) return;
    var isAr = getLang() === "ar";
    var passes = Array.from(form.querySelectorAll('input[type="password"]'));
    var pInput = passes[0];

    if (pInput && !document.getElementById("zmaV01ConfirmPass")) {
      var cInput = document.createElement("input");
      cInput.type = "password";
      cInput.id = "zmaV01ConfirmPass";
      cInput.className = pInput.className + " zma-v01-confirm-field";
      cInput.placeholder = isAr ? "إعادة كتابة كلمة السر للتأكيد" : "Confirm password";
      pInput.insertAdjacentElement("afterend", cInput);
    } else if (document.getElementById("zmaV01ConfirmPass")) {
      document.getElementById("zmaV01ConfirmPass").placeholder = isAr ? "إعادة كتابة كلمة السر للتأكيد" : "Confirm password";
    }

    var accBox = document.getElementById("zmaV01AccountsBox");
    if (!accBox) {
      accBox = document.createElement("div");
      accBox.id = "zmaV01AccountsBox";
      accBox.className = "zma-v01-accounts-box";
      form.insertBefore(accBox, form.firstChild);
    }
    var list = readJ(K_LIST, []);
    accBox.innerHTML = "";
    if (!list.length) {
      accBox.style.display = "none";
    } else {
      accBox.style.display = "block";
      list.forEach(function (acc) {
        var row = document.createElement("div");
        row.className = "zma-v01-acc-row zma-v01-anim-item";

        var left = document.createElement("div");
        left.className = "zma-v01-acc-pick";
        left.innerHTML = '<span class="zma-v01-acc-name">' + (acc.name || acc.username) + '</span><span class="zma-v01-acc-id">ID: ' + acc.id + '</span>';
        left.addEventListener("click", function () {
          var txts = Array.from(form.querySelectorAll('input:not([type="password"]):not([type="hidden"])'));
          if (txts[0]) txts[0].value = acc.name || acc.username;
          if (txts[1]) txts[1].value = acc.username || acc.name;
          if (pInput) { pInput.value = ""; pInput.focus(); }
        });

        var dotsWrap = document.createElement("div");
        dotsWrap.className = "zma-v01-acc-menu-wrap";

        var dotsBtn = document.createElement("button");
        dotsBtn.type = "button";
        dotsBtn.className = "zma-v01-dots-btn";
        dotsBtn.textContent = "⋮";

        var pop = document.createElement("div");
        pop.className = "zma-v01-acc-pop";

        var remBtn = document.createElement("button");
        remBtn.type = "button";
        remBtn.className = "zma-v01-rem-btn";
        remBtn.textContent = isAr ? "إزالة من القائمة" : "Remove";
        remBtn.addEventListener("click", function (ev) {
          ev.stopPropagation();
          removeSavedAccountFromList(acc.id);
        });

        dotsBtn.addEventListener("click", function (ev) {
          ev.stopPropagation();
          document.querySelectorAll(".zma-v01-acc-pop.is-open").forEach(function (m) {
            if (m !== pop) m.classList.remove("is-open");
          });
          pop.classList.toggle("is-open");
        });

        pop.appendChild(remBtn);
        dotsWrap.appendChild(dotsBtn);
        dotsWrap.appendChild(pop);
        row.appendChild(left);
        row.appendChild(dotsWrap);
        accBox.appendChild(row);
      });
    }

    if (form.dataset.zmaV01Bound === "1") return;
    form.dataset.zmaV01Bound = "1";

    form.addEventListener("submit", function (e) {
      var ps = Array.from(form.querySelectorAll('input[type="password"]'));
      var p1 = (ps[0] ? ps[0].value : "").trim();
      var cEl = document.getElementById("zmaV01ConfirmPass");
      var p2 = cEl ? cEl.value.trim() : p1;
      if (cEl && p2 && p1 !== p2) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }

      var captured = captureFormInputs(form);
      if (captured) {
        captured.password = p1;
        setCurrentUser(captured);
        if (API_BASE) {
          fetch(API_BASE + "/api/auth/register", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: captured.name, username: captured.username, password: p1 || "123456" })
          }).catch(function () {});
        }
      }

      setTimeout(applyAll, 60);
      setTimeout(applyAll, 240);
    }, true);
  }

  function syncSearch() {
    var isAr = getLang() === "ar";
    var inp = document.getElementById("zmaV01SearchInput");
    var res = document.getElementById("zmaV01SearchResults");
    var st = document.getElementById("zmaV01SearchStatus");
    if (!inp || !res || !st) return;

    var q = inp.value.replace(/\D/g, "").trim();
    res.innerHTML = "";
    st.textContent = "";
    if (!q) return;

    var cur = getCurrentUser();
    var users = readJ(K_USERS, []);
    var matches = users.filter(function (u) {
      if (!u || !u.id) return false;
      if (cur && String(u.id) === String(cur.id)) return false;
      return String(u.id).includes(q);
    });

    if (!matches.length) {
      st.textContent = isAr ? "لا توجد نتائج لهذا الـ ID." : "No results for this ID.";
      return;
    }

    var myF = (cur && Array.isArray(cur.friends)) ? cur.friends : [];
    matches.forEach(function (m) {
      var row = document.createElement("div");
      row.className = "zma-v01-result-row zma-v01-anim-item";

      var info = document.createElement("div");
      info.innerHTML = '<div class="zma-v01-name">' + (m.name || m.username) + '</div><div class="zma-v01-sub">ID: ' + m.id + '</div>';

      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "zma-v01-add-btn";
      var added = myF.some(function (f) { return String(f.id) === String(m.id); });
      btn.textContent = added ? (isAr ? "مضاف" : "Added") : (isAr ? "إضافة" : "Add");
      btn.disabled = added;

      btn.addEventListener("click", function () {
        if (!cur) return;
        var next = myF.slice();
        if (!next.some(function (f) { return String(f.id) === String(m.id); })) {
          next.unshift({ id: String(m.id), name: String(m.name || m.username), username: String(m.username || ""), addedAt: Date.now() });
        }
        cur.friends = next;
        setCurrentUser(cur);
        applyAll();
      });

      row.appendChild(info);
      row.appendChild(btn);
      res.appendChild(row);
    });
  }

  function syncProfile() {
    var isAr = getLang() === "ar";
    var u = getCurrentUser();
    var nm = (u && u.name) ? u.name : "User";
    var un = (u && u.username) ? "@" + u.username : "@user";
    var idv = (u && u.id && String(u.id) !== "0010000000") ? String(u.id) : make001Id();

    if (u && (!u.id || String(u.id) === "0010000000")) {
      u.id = idv;
      setCurrentUser(u);
    }

    var tEl = document.getElementById("zmaV01ProfileTitle");
    var bEl = document.getElementById("zmaV01ProfileBack");
    var aEl = document.getElementById("zmaV01ProfileAv");
    var nEl = document.getElementById("zmaV01ProfileName");
    var uEl = document.getElementById("zmaV01ProfileUser");
    var iEl = document.getElementById("zmaV01ProfileId");
    var cEl = document.getElementById("zmaV01CopyIdBtn");
    var lEl = document.getElementById("zmaV01LangBtn");
    var oEl = document.getElementById("zmaV01LogoutBtn");

    if (tEl) tEl.textContent = isAr ? "الملف الشخصي" : "Profile";
    if (bEl) bEl.textContent = isAr ? "رجوع" : "Back";
    if (aEl) aEl.textContent = (nm.trim().slice(0, 1) || "U").toUpperCase();
    if (nEl) nEl.textContent = nm;
    if (uEl) uEl.textContent = un;
    if (iEl) iEl.textContent = "ID: " + idv;
    if (cEl) {
      cEl.textContent = isAr ? "نسخ" : "Copy";
      cEl.setAttribute("data-id", idv);
    }
    if (lEl) lEl.textContent = isAr ? "اللغة: العربية" : "Language: English";
    if (oEl) oEl.textContent = isAr ? "تسجيل الخروج" : "Log out";
  }

  function applyAll() {
    var isAr = getLang() === "ar";
    stylePlayTab();
    syncForm();
    syncProfile();

    var user = getCurrentUser();
    var chatV = document.getElementById("zmaV01ChatView");
    var friV = document.getElementById("zmaV01FriendsView");
    var playV = document.getElementById("zmaV01PlayView");
    var note = document.getElementById("zmaV01FriendsNote");
    var sInp = document.getElementById("zmaV01SearchInput");

    if (note) note.textContent = isAr ? "ابحث عن الأصدقاء بواسطة الـ ID" : "Search for friends by ID";
    if (sInp) sInp.placeholder = isAr ? "اكتب الـ ID هنا..." : "Enter ID...";

    if (chatV) {
      var showChat = Boolean(user && currentTab === 1);
      chatV.classList.toggle("is-open", showChat);
      if (showChat && window.ZAKI_CHAT_TAB && typeof window.ZAKI_CHAT_TAB.render === "function") {
        window.ZAKI_CHAT_TAB.render();
      }
    }
    if (friV) friV.classList.toggle("is-open", Boolean(user && currentTab === 3));
    if (playV) playV.classList.toggle("is-open", Boolean(user && currentTab === 2));

    syncSearch();
  }

  window.ZAKI_V01 = {
    getLang: getLang,
    getCurrentUser: getCurrentUser,
    getFriendsForUser: function (id) {
      var u = readJ(K_USERS, []).find(function (x) { return String(x.id) === String(id); });
      if (u && Array.isArray(u.friends)) return u.friends;
      var cur = getCurrentUser();
      return (cur && Array.isArray(cur.friends)) ? cur.friends : [];
    }
  };

  document.addEventListener("click", function (e) {
    if (!e.target.closest(".zma-v01-acc-menu-wrap")) {
      document.querySelectorAll(".zma-v01-acc-pop.is-open").forEach(function (m) {
        m.classList.remove("is-open");
      });
    }

    var dock = document.querySelector(".zma-dock");
    if (dock && dock.contains(e.target)) {
      var tabs = Array.from(dock.children).filter(function (el) { return el.id !== "zmaDockCurveSvg"; });
      var hit = tabs.find(function (el) { return el === e.target || el.contains(e.target); });
      if (hit) {
        currentTab = tabs.indexOf(hit);
        setTimeout(applyAll, 25);
      }
    }

    var profBtn = e.target.closest("#zmaAvatar, [data-profile-open], .zma-profile-btn");
    if (profBtn) {
      e.preventDefault();
      e.stopPropagation();
      syncProfile();
      var pm = document.getElementById("zmaV01ProfileModal");
      if (pm) pm.classList.add("is-open");
      return;
    }

    if (e.target.closest("#zmaV01ProfileBack")) {
      e.preventDefault();
      var pm2 = document.getElementById("zmaV01ProfileModal");
      if (pm2) pm2.classList.remove("is-open");
      return;
    }

    var copyBtn = e.target.closest("#zmaV01CopyIdBtn");
    if (copyBtn) {
      e.preventDefault();
      var val = copyBtn.getAttribute("data-id") || "";
      if (val && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(val).catch(function () {});
      }
      var old = copyBtn.textContent;
      copyBtn.textContent = getLang() === "ar" ? "تم النسخ" : "Copied";
      setTimeout(function () { copyBtn.textContent = old; }, 1300);
      return;
    }

    if (e.target.closest("#zmaV01LangBtn")) {
      e.preventDefault();
      setLang(getLang() === "ar" ? "en" : "ar");
      return;
    }

    if (e.target.closest("#zmaV01LogoutBtn")) {
      e.preventDefault();
      setCurrentUser(null);
      var pm3 = document.getElementById("zmaV01ProfileModal");
      if (pm3) pm3.classList.remove("is-open");
      applyAll();
      return;
    }
  }, true);

  document.addEventListener("input", function (e) {
    if (e.target && e.target.id === "zmaV01SearchInput") {
      syncSearch();
    }
  }, true);

  if (document.body && typeof MutationObserver !== "undefined") {
    new MutationObserver(function () {
      stylePlayTab();
      syncForm();
    }).observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", applyAll);
  } else {
    applyAll();
  }
})();
