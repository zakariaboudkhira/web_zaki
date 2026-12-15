/* ============================================================
   ZAKI CHESS · المزامنة عبر Supabase Realtime
   - دعوات مباشرة إلى صديق (قناة لكل رمز مستخدم)
   - قناة مباراة: حالة كاملة + حركات + شات + استسلام + إعادة
   - لا يحتاج جداول SQL (Broadcast + Presence)
   ============================================================ */
(function (root) {
  "use strict";

  var ZC = (root.ZakiChess = root.ZakiChess || {});
  var inviteChannel = null;
  var inviteHandlers = null;
  var myCode = null;

  function db() { return root.ZakiDB || null; }
  function client() {
    var d = db();
    return d && d.client ? d.client : null;
  }
  function available() { return !!client(); }

  function inviteName(code) { return "zaki-chess-invite-" + String(code || "").toLowerCase(); }
  function gameName(id) { return "zaki-chess-game-" + id; }

  function initInvites(me, handlers) {
    var c = client();
    if (!c || !me || !me.code) return null;
    myCode = String(me.code).toLowerCase();
    inviteHandlers = handlers || {};

    if (inviteChannel) {
      try { c.removeChannel(inviteChannel); } catch (e) {}
      inviteChannel = null;
    }

    inviteChannel = c
      .channel(inviteName(myCode), { config: { broadcast: { self: false } } })
      .on("broadcast", { event: "invite" }, function (msg) {
        if (inviteHandlers.onInvite) inviteHandlers.onInvite(msg.payload || {});
      })
      .on("broadcast", { event: "invite-response" }, function (msg) {
        if (inviteHandlers.onResponse) inviteHandlers.onResponse(msg.payload || {});
      })
      .subscribe();

    return inviteChannel;
  }

  function stopInvites() {
    var c = client();
    if (inviteChannel && c) {
      try { c.removeChannel(inviteChannel); } catch (e) {}
    }
    inviteChannel = null;
    inviteHandlers = null;
  }

  function sendTo(code, event, payload) {
    var c = client();
    if (!c || !code) return Promise.resolve(false);
    return new Promise(function (resolve) {
      var ch = c.channel(inviteName(code), { config: { broadcast: { self: false } } });
      var done = false;
      var finish = function (ok) {
        if (done) return;
        done = true;
        resolve(ok);
        setTimeout(function () {
          try { c.removeChannel(ch); } catch (e) {}
        }, 1200);
      };
      ch.subscribe(function (status) {
        if (status === "SUBSCRIBED") {
          ch.send({ type: "broadcast", event: event, payload: payload })
            .then(function () { finish(true); })
            .catch(function () { finish(false); });
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          finish(false);
        }
      });
      setTimeout(function () { finish(false); }, 6000);
    });
  }

  function joinGame(gameId, me, handlers) {
    var c = client();
    if (!c || !gameId) return null;
    handlers = handlers || {};

    var channel = c.channel(gameName(gameId), {
      config: {
        presence: { key: String(me.code || "") },
        broadcast: { self: false }
      }
    });

    channel
      .on("broadcast", { event: "state" }, function (m) {
        if (handlers.onState) handlers.onState(m.payload || {});
      })
      .on("broadcast", { event: "move" }, function (m) {
        if (handlers.onMove) handlers.onMove(m.payload || {});
      })
      .on("broadcast", { event: "chat" }, function (m) {
        if (handlers.onChat) handlers.onChat(m.payload || {});
      })
      .on("broadcast", { event: "resign" }, function (m) {
        if (handlers.onResign) handlers.onResign(m.payload || {});
      })
      .on("broadcast", { event: "rematch" }, function (m) {
        if (handlers.onRematch) handlers.onRematch(m.payload || {});
      })
      .on("broadcast", { event: "hello" }, function (m) {
        if (handlers.onHello) handlers.onHello(m.payload || {});
      })
      .on("broadcast", { event: "sync-request" }, function (m) {
        if (handlers.onSyncRequest) handlers.onSyncRequest(m.payload || {});
      })
      .on("broadcast", { event: "bye" }, function (m) {
        if (handlers.onBye) handlers.onBye(m.payload || {});
      })
      .on("presence", { event: "sync" }, function () {
        if (!handlers.onPresence) return;
        var state = channel.presenceState() || {};
        var codes = [];
        Object.keys(state).forEach(function (key) {
          (state[key] || []).forEach(function (item) {
            if (item && item.code) codes.push(String(item.code).toLowerCase());
          });
        });
        handlers.onPresence(codes);
      })
      .subscribe(function (status) {
        if (status === "SUBSCRIBED") {
          try {
            channel.track({ code: String(me.code || ""), name: me.name || "", at: Date.now() });
          } catch (e) {}
          if (handlers.onStatus) handlers.onStatus("joined");
        } else if (handlers.onStatus) {
          handlers.onStatus(status);
        }
      });

    function send(event, payload) {
      try {
        return channel.send({ type: "broadcast", event: event, payload: payload });
      } catch (e) {
        return Promise.resolve();
      }
    }

    return {
      send: send,
      state: function (payload) { return send("state", payload); },
      move: function (payload) { return send("move", payload); },
      chat: function (payload) { return send("chat", payload); },
      resign: function (payload) { return send("resign", payload); },
      rematch: function (payload) { return send("rematch", payload); },
      hello: function (payload) { return send("hello", payload); },
      syncRequest: function (payload) { return send("sync-request", payload); },
      bye: function (payload) { return send("bye", payload); },
      presence: function () {
        var state = channel.presenceState() || {};
        var codes = [];
        Object.keys(state).forEach(function (key) {
          (state[key] || []).forEach(function (item) {
            if (item && item.code) codes.push(String(item.code).toLowerCase());
          });
        });
        return codes;
      },
      status: function () { return channel.state; },
      close: function () {
        try { channel.untrack(); } catch (e) {}
        try { c.removeChannel(channel); } catch (e) {}
      }
    };
  }

  ZC.Online = {
    available: available,
    initInvites: initInvites,
    stopInvites: stopInvites,
    sendInvite: function (code, payload) { return sendTo(code, "invite", payload); },
    respond: function (code, payload) { return sendTo(code, "invite-response", payload); },
    joinGame: joinGame
  };
})(typeof window !== "undefined" ? window : globalThis);
