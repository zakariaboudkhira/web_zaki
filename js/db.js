/* ============================================================
   ZAKI · طبقة الوصول إلى Supabase
   تعتمد على: js/config.js + مكتبة supabase-js (window.supabase)
   ============================================================ */
(function () {
  "use strict";

  var cfg = window.ZAKI_SUPABASE || {};
  if (!cfg.url || !cfg.anonKey) {
    console.error("[ZAKI] إعدادات Supabase ناقصة في js/config.js");
    return;
  }
  if (!window.supabase || typeof window.supabase.createClient !== "function") {
    console.error("[ZAKI] مكتبة supabase-js لم تُحمَّل");
    return;
  }

  var client = window.supabase.createClient(cfg.url, cfg.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  });

  /* ---------- الجلسة والملف الشخصي ---------- */

  async function getSession() {
    var res = await client.auth.getSession();
    if (res.error) throw res.error;
    return res.data.session || null;
  }

  async function getMyProfile() {
    var session = await getSession();
    if (!session) return null;

    var res = await client
      .from("profiles")
      .select("*")
      .eq("id", session.user.id)
      .maybeSingle();

    if (res.error) throw res.error;
    return res.data || null;
  }

  async function updateMyProfile(patch) {
    var session = await getSession();
    if (!session) throw new Error("not_authenticated");

    var res = await client
      .from("profiles")
      .update(patch)
      .eq("id", session.user.id)
      .select("id, user_code, username, display_name, onboarding_done")
      .single();

    if (res.error) throw res.error;
    return res.data;
  }

  /* ---------- التسجيل والدخول ---------- */

  async function isUsernameAvailable(username) {
    var res = await client.rpc("username_available", { p_username: username });
    if (res.error) throw res.error;
    return res.data === true;
  }

  async function signUp(params) {
    var res = await client.auth.signUp({
      email: params.email,
      password: params.password,
      options: {
        data: {
          username: params.username,
          display_name: params.displayName
        }
      }
    });
    if (res.error) throw res.error;
    return res.data; // { user, session } — session = null إذا كان تأكيد البريد مفعّلًا
  }

  async function signIn(email, password) {
    var res = await client.auth.signInWithPassword({ email: email, password: password });
    if (res.error) throw res.error;
    return res.data;
  }

  async function signOut() {
    var res = await client.auth.signOut();
    if (res.error) throw res.error;
  }

  function onAuthChange(callback) {
    var subscription = client.auth.onAuthStateChange(function (event, session) {
      callback(event, session);
    });
    return subscription.data.subscription;
  }

  /* ---------- الأصدقاء ---------- */

  async function findUser(query) {
    var res = await client.rpc("find_user", { p_query: String(query || "") });
    if (res.error) throw res.error;
    return res.data || [];
  }

  async function addFriendByCode(code) {
    var res = await client.rpc("add_friend_by_code", { p_code: String(code || "") });
    if (res.error) throw res.error;
    return (res.data && res.data[0]) || null;
  }

  async function myFriends() {
    var res = await client.rpc("my_friends");
    if (res.error) throw res.error;
    return res.data || [];
  }

  /* ---------- طلبات الصداقة ---------- */

  async function sendFriendRequest(code) {
    var res = await client.rpc("send_friend_request", { p_code: String(code || "") });
    if (res.error) throw res.error;
    return (res.data && res.data[0]) || null;
  }

  async function incomingRequests() {
    var res = await client.rpc("incoming_requests");
    if (res.error) throw res.error;
    return res.data || [];
  }

  async function respondFriendRequest(requestId, accept) {
    var res = await client.rpc("respond_friend_request", {
      p_request: requestId,
      p_accept: !!accept
    });
    if (res.error) throw res.error;
    return !!res.data;
  }

  async function removeFriend(code) {
    var res = await client.rpc("remove_friend", { p_code: String(code || "") });
    if (res.error) throw res.error;
    return !!res.data;
  }

  /* ---------- اللايكات ---------- */

  async function userProfileFallback(code) {
    var res = await client
      .from("profiles")
      .select("id, user_code, username, display_name")
      .eq("user_code", String(code || ""))
      .maybeSingle();
    if (res.error) throw res.error;
    if (!res.data) return null;

    var row = res.data;
    var info = {
      user_code: row.user_code,
      username: row.username,
      display_name: row.display_name,
      likes_count: 0,
      liked_by_me: false,
      is_friend: false,
      request_pending: false,
      request_incoming: false
    };

    try {
      var session = await getSession();
      if (session && session.user) {
        var friendRes = await client
          .from("friends")
          .select("friend_id")
          .eq("user_id", session.user.id)
          .eq("friend_id", row.id)
          .maybeSingle();
        info.is_friend = !friendRes.error && !!friendRes.data;
      }
    } catch (err) {}

    return info;
  }

  async function userProfile(code) {
    var res = await client.rpc("user_profile", { p_code: String(code || "") });
    if (!res.error) return (res.data && res.data[0]) || null;
    // إن لم يكن ترحيل v2 منفّذًا بعد، نقرأ البيانات الأساسية مباشرة
    return await userProfileFallback(code);
  }

  async function toggleProfileLike(code) {
    var res = await client.rpc("toggle_profile_like", { p_code: String(code || "") });
    if (res.error) throw res.error;
    return (res.data && res.data[0]) || null;
  }

  async function messageLikes(ids) {
    var list = (ids || []).map(function (id) { return Number(id); }).filter(function (id) { return !!id; });
    if (!list.length) return [];
    var res = await client
      .from("message_likes")
      .select("message_id, liker")
      .in("message_id", list);
    if (res.error) throw res.error;
    return res.data || [];
  }

  async function toggleMessageLike(messageId) {
    var res = await client.rpc("toggle_message_like", { p_message: Number(messageId) });
    if (res.error) throw res.error;
    return (res.data && res.data[0]) || null;
  }

  /* ---------- الإعلانات العامة (المطور فقط ينشر) ---------- */

  async function listAnnouncements(limit) {
    var res = await client
      .from("announcements")
      .select("id, body, created_at, updated_at")
      .order("created_at", { ascending: false })
      .limit(Number(limit) || 3);
    if (res.error) throw res.error;
    return res.data || [];
  }

  async function createAnnouncement(body) {
    var session = await getSession();
    if (!session) throw new Error("not_authenticated");

    var res = await client
      .from("announcements")
      .insert({ body: String(body || "").trim() })
      .select("id, body, created_at, updated_at")
      .single();
    if (res.error) throw res.error;
    return res.data;
  }

  async function updateAnnouncement(id, body) {
    var session = await getSession();
    if (!session) throw new Error("not_authenticated");

    var res = await client
      .from("announcements")
      .update({ body: String(body || "").trim() })
      .eq("id", Number(id))
      .select("id, body, created_at, updated_at")
      .single();
    if (res.error) throw res.error;
    return res.data;
  }

  async function deleteAnnouncement(id) {
    var session = await getSession();
    if (!session) throw new Error("not_authenticated");

    var res = await client
      .from("announcements")
      .delete()
      .eq("id", Number(id));
    if (res.error) throw res.error;
    return true;
  }

  /* ---------- الإشعارات ---------- */

  async function notifications() {
    var res = await client.rpc("my_notifications");
    if (res.error) throw res.error;
    return res.data || [];
  }

  async function notificationsCount() {
    var res = await client.rpc("notifications_count");
    if (res.error) throw res.error;
    return Number(res.data || 0);
  }

  async function markNotificationsSeen() {
    var res = await client.rpc("mark_notifications_seen");
    if (res.error) throw res.error;
    return true;
  }

  async function dismissNotification(kind, refId) {
    var res = await client.rpc("dismiss_notification", {
      p_kind: String(kind || ""),
      p_ref_id: String(refId || "")
    });
    if (res.error) throw res.error;
    return true;
  }

  async function dismissAllNotifications() {
    var res = await client.rpc("dismiss_all_notifications");
    if (res.error) throw res.error;
    return true;
  }

  /* ---------- الغرف والرسائل ---------- */

  async function createRoom(name, color) {
    var res = await client.rpc("create_room", { p_name: name, p_color: color || "#7c3aed" });
    if (res.error) throw res.error;
    return res.data;
  }

  async function joinRoomByCode(code) {
    var res = await client.rpc("join_room_by_code", { p_code: String(code || "") });
    if (res.error) throw res.error;
    return res.data;
  }

  async function profileBrief(userId) {
    if (!userId) return null;
    var res = await client
      .from("profiles")
      .select("display_name, username")
      .eq("id", userId)
      .maybeSingle();
    if (res.error) throw res.error;
    return res.data || null;
  }

  async function myRooms() {
    var res = await client.rpc("my_rooms");
    if (res.error) throw res.error;
    return res.data || [];
  }

  async function openDirectRoom(friendCode) {
    var res = await client.rpc("open_direct_room", { p_friend_code: String(friendCode || "") });
    if (res.error) throw res.error;
    return res.data;
  }

  async function roomMessages(roomId, limit) {
    var res = await client
      .from("messages")
      .select("id, room_id, sender_id, body, created_at, reply_to, seen_at, profiles:profiles!messages_sender_id_fkey(username, display_name)")
      .eq("room_id", roomId)
      .order("created_at", { ascending: false })
      .limit(limit || 50);
    if (res.error) throw res.error;
    return (res.data || []).reverse();
  }

  async function sendMessage(roomId, body, replyTo) {
    var session = await getSession();
    if (!session) throw new Error("not_authenticated");

    var payload = { room_id: roomId, sender_id: session.user.id, body: body };
    if (replyTo) payload.reply_to = Number(replyTo);

    var res = await client
      .from("messages")
      .insert(payload)
      .select("id, room_id, sender_id, body, created_at, reply_to, seen_at")
      .single();

    if (res.error) throw res.error;
    return res.data;
  }

  async function markMessagesSeen(roomId) {
    var res = await client.rpc("mark_messages_seen", { p_room_id: roomId });
    if (res.error) throw res.error;
    return res.data || new Date().toISOString();
  }

  async function editMessage(messageId, body) {
    var res = await client
      .from("messages")
      .update({ body: body, edited_at: new Date().toISOString() })
      .eq("id", Number(messageId))
      .select("id, room_id, sender_id, body, created_at, reply_to, seen_at")
      .single();
    if (res.error) throw res.error;
    return res.data;
  }

  async function deleteMessage(messageId) {
    var res = await client
      .from("messages")
      .delete()
      .eq("id", Number(messageId));
    if (res.error) throw res.error;
    return true;
  }

  async function messageReactions(ids) {
    var list = (ids || []).map(function (id) { return Number(id); }).filter(function (id) { return !!id; });
    if (!list.length) return [];
    var res = await client
      .from("message_reactions")
      .select("message_id, user_id, emoji")
      .in("message_id", list);
    if (res.error) throw res.error;
    return res.data || [];
  }

  async function toggleMessageReaction(messageId, emoji) {
    var session = await getSession();
    if (!session) throw new Error("not_authenticated");
    var uid = session.user.id;
    var mid = Number(messageId);

    var current = await client
      .from("message_reactions")
      .select("emoji")
      .eq("message_id", mid)
      .eq("user_id", uid);

    if (current.error) throw current.error;

    var same = (current.data || []).some(function (row) { return row.emoji === emoji; });

    // تفاعل واحد فقط لكل مستخدم: نحذف القديم ثم نثبّت الجديد (أو نلغي عند نفس الإيموجي)
    var removed = await client
      .from("message_reactions")
      .delete()
      .eq("message_id", mid)
      .eq("user_id", uid);

    if (removed.error) throw removed.error;
    if (same) return { emoji: emoji, active: false };

    var added = await client
      .from("message_reactions")
      .insert({ message_id: mid, user_id: uid, emoji: emoji })
      .select("id");

    if (added.error) throw added.error;
    return { emoji: emoji, active: true };
  }

  function subscribeToIncomingMessages(roomIds, onMessage) {
    var list = (roomIds || []).filter(function (id) { return !!id; });
    var channel = client.channel("incoming:" + Date.now() + ":" + list.length);

    list.forEach(function (roomId) {
      channel.on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: "room_id=eq." + roomId },
        function (payload) {
          if (payload.new && onMessage) onMessage(payload.new);
        }
      );
    });

    return channel.subscribe();
  }

  function subscribeToRoom(roomId, handlers) {
    if (typeof handlers === "function") handlers = { onMessage: handlers };
    handlers = handlers || {};

    return client
      .channel("room:" + roomId)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages" },
        function (payload) {
          if (payload.new && payload.new.room_id === roomId && handlers.onMessage) handlers.onMessage(payload.new);
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "messages" },
        function (payload) {
          if (payload.new && payload.new.room_id === roomId && handlers.onUpdate) handlers.onUpdate(payload.new);
        }
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "messages" },
        function (payload) {
          if (payload.old && payload.old.room_id === roomId && handlers.onDelete) handlers.onDelete(payload.old);
        }
      )
      .on("broadcast", { event: "typing" }, function (payload) {
        if (handlers.onTyping) handlers.onTyping(payload.payload || {});
      })
      .on("broadcast", { event: "reaction" }, function (payload) {
        if (handlers.onReaction) handlers.onReaction(payload.payload || {});
      })
      .on("broadcast", { event: "edit" }, function (payload) {
        if (handlers.onEditBroadcast) handlers.onEditBroadcast(payload.payload || {});
      })
      .subscribe();
  }

  window.ZakiDB = {
    client: client,
    getSession: getSession,
    getMyProfile: getMyProfile,
    updateMyProfile: updateMyProfile,
    isUsernameAvailable: isUsernameAvailable,
    signUp: signUp,
    signIn: signIn,
    signOut: signOut,
    onAuthChange: onAuthChange,
    findUser: findUser,
    addFriendByCode: addFriendByCode,
    myFriends: myFriends,
    sendFriendRequest: sendFriendRequest,
    incomingRequests: incomingRequests,
    respondFriendRequest: respondFriendRequest,
    removeFriend: removeFriend,
    userProfile: userProfile,
    toggleProfileLike: toggleProfileLike,
    messageLikes: messageLikes,
    toggleMessageLike: toggleMessageLike,
    listAnnouncements: listAnnouncements,
    createAnnouncement: createAnnouncement,
    updateAnnouncement: updateAnnouncement,
    deleteAnnouncement: deleteAnnouncement,
    notifications: notifications,
    notificationsCount: notificationsCount,
    markNotificationsSeen: markNotificationsSeen,
    dismissNotification: dismissNotification,
    dismissAllNotifications: dismissAllNotifications,
    createRoom: createRoom,
    joinRoomByCode: joinRoomByCode,
    profileBrief: profileBrief,
    myRooms: myRooms,
    openDirectRoom: openDirectRoom,
    roomMessages: roomMessages,
    sendMessage: sendMessage,
    markMessagesSeen: markMessagesSeen,
    editMessage: editMessage,
    deleteMessage: deleteMessage,
    messageReactions: messageReactions,
    toggleMessageReaction: toggleMessageReaction,
    subscribeToRoom: subscribeToRoom,
    subscribeToIncomingMessages: subscribeToIncomingMessages
  };
})();
