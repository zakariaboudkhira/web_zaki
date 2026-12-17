/* ============================================================
   Renzer · مكالمات صوتية وفيديو (WebRTC + Supabase Broadcast)
   ------------------------------------------------------------
   - الإشارات تُتبادَل لحظيًا عبر قنوات Broadcast فقط، ولا تُخزَّن
     في قاعدة البيانات.
   - قناة كل مستخدم: renzer-call-<user_code>
     · صاحب الحساب يشترك في قناته دائمًا لاستقبال المكالمات.
     · المتصل ينضم إلى قناة الطرف الآخر طوال المكالمة ثم يغادرها.
   - الأحداث: call-invite / call-accept / call-reject / call-hangup
              webrtc-offer / webrtc-answer / webrtc-ice / call-video
   ============================================================ */
(function () {
  "use strict";

  var RING_TIMEOUT = 45000;
  var SETUP_TIMEOUT = 30000;
  var DISCONNECT_GRACE = 8000;

  var AUDIO_CONSTRAINTS = {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true
  };

  var VIDEO_CONSTRAINTS = {
    facingMode: "user",
    width: { ideal: 1280 },
    height: { ideal: 720 },
    frameRate: { ideal: 30 }
  };

  var ICON_MIC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0"/><path d="M12 17v4"/><path d="M8 21h8"/></svg>';
  var ICON_MIC_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0"/><path d="M12 17v4"/><path d="M8 21h8"/><path d="m3 3 18 18"/></svg>';
  var ICON_CAM = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="6" width="13" height="12" rx="3"/><path d="m15.5 10 6-3.5v11l-6-3.5"/></svg>';
  var ICON_CAM_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="6" width="13" height="12" rx="3"/><path d="m15.5 10 6-3.5v11l-6-3.5"/><path d="m3 3 18 18"/></svg>';
  var ICON_PHONE_DOWN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.7 13.3a15.7 15.7 0 0 0 3.4 2.5l1.6-1.6a1.4 1.4 0 0 1 1.4-.33 11 11 0 0 0 3.4.55 1.4 1.4 0 0 1 1.4 1.4V19a2 2 0 0 1-2.2 2A17.6 17.6 0 0 1 3 4.2 2 2 0 0 1 5 2h3.2a1.4 1.4 0 0 1 1.4 1.4c0 1.2.2 2.3.55 3.4a1.4 1.4 0 0 1-.34 1.4Z"/></svg>';
  var ICON_PHONE_UP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.6 10.8a15.7 15.7 0 0 0 6.6 6.6l2.2-2.2a1.4 1.4 0 0 1 1.4-.34 11 11 0 0 0 3.4.55A1.4 1.4 0 0 1 21.6 16.8V20a2 2 0 0 1-2.2 2A17.6 17.6 0 0 1 2 4.6 2 2 0 0 1 4 2.4h3.2a1.4 1.4 0 0 1 1.4 1.4c0 1.2.2 2.3.55 3.4a1.4 1.4 0 0 1-.34 1.4Z"/></svg>';

  var state = {
    inited: false,
    initPromise: null,
    session: null,
    profile: null,
    personalChannel: null,
    channel: null,
    callId: null,
    role: null,
    friend: null,
    video: false,
    accepted: false,
    inviteSent: false,
    ended: false,
    incoming: null,
    lastInviteId: "",
    incomingTimer: null,
    ringTimer: null,
    setupTimer: null,
    disconnectTimer: null,
    ticker: null,
    startedAt: 0,
    peer: null,
    localStream: null,
    remoteStream: null,
    audioTrack: null,
    videoTrack: null,
    videoTransceiver: null,
    muted: false,
    cameraOn: false,
    remoteDescSet: false,
    pendingIce: [],
    remoteVideoHidden: false,
    wakeLock: null,
    notify: null,
    ui: null
  };

  /* ---------- أدوات ---------- */

  function t(key, vars) {
    if (window.ZakiI18n && typeof ZakiI18n.t === "function") return ZakiI18n.t(key, vars);
    return key;
  }

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function initialOf(name) {
    return (String(name || "?").trim().charAt(0) || "?").toUpperCase();
  }

  function notify(message) {
    if (!message) return;
    if (typeof state.notify === "function") {
      try { state.notify(message); return; } catch (err) {}
    }
    console.warn("[ZAKI call]", message);
  }

  function myId() {
    return state.session && state.session.user ? state.session.user.id : "";
  }

  function myCode() {
    return state.profile ? String(state.profile.user_code || "") : "";
  }

  function newId() {
    try {
      if (window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
    } catch (err) {}
    return "c-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
  }

  function topicFor(code) {
    return "renzer-call-" + String(code || "").replace(/[^a-zA-Z0-9_-]/g, "");
  }

  function removeChannelLater(channel) {
    if (!channel) return;
    setTimeout(function () {
      try { ZakiDB.client.removeChannel(channel); } catch (err) {}
    }, 800);
  }

  function supports() {
    return !!(
      window.RTCPeerConnection &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === "function"
    );
  }

  function rtcConfig() {
    var cfg = window.ZAKI_RTC || {};
    return {
      iceServers: Array.isArray(cfg.iceServers) && cfg.iceServers.length
        ? cfg.iceServers
        : [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }],
      iceCandidatePoolSize: 4
    };
  }

  function $(id) {
    return document.getElementById(id);
  }

  /* ---------- واجهة المكالمة ---------- */

  function buildUi() {
    if (state.ui) return;

    var root = document.createElement("div");
    root.className = "zma-call-root";
    root.innerHTML =
      '<div class="zma-call-incoming" id="zmaCallIncoming" aria-hidden="true" role="dialog" aria-modal="true">' +
        '<div class="zma-call-incoming-card">' +
          '<div class="zma-call-incoming-glow" aria-hidden="true"></div>' +
          '<div class="zma-call-avatar" id="zmaCallInAvatar">?</div>' +
          '<div class="zma-call-in-name" id="zmaCallInName"></div>' +
          '<div class="zma-call-in-sub" id="zmaCallInSub"></div>' +
          '<div class="zma-call-in-actions">' +
            '<button type="button" class="zma-call-in-btn is-reject" id="zmaCallReject">' + ICON_PHONE_DOWN + '<span>' + esc(t("call.reject")) + '</span></button>' +
            '<button type="button" class="zma-call-in-btn is-accept" id="zmaCallAccept">' + ICON_PHONE_UP + '<span>' + esc(t("call.accept")) + '</span></button>' +
          '</div>' +
        '</div>' +
      '</div>' +

      '<section class="zma-call-screen" id="zmaCallScreen" aria-hidden="true" role="dialog" aria-modal="true">' +
        '<video class="zma-call-remote" id="zmaCallRemote" autoplay playsinline webkit-playsinline></video>' +
        '<div class="zma-call-shade" aria-hidden="true"></div>' +
        '<div class="zma-call-fallback" id="zmaCallFallback">' +
          '<div class="zma-call-avatar is-big" id="zmaCallAvatar">?</div>' +
          '<div class="zma-call-name" id="zmaCallName"></div>' +
          '<div class="zma-call-status" id="zmaCallStatus"></div>' +
        '</div>' +
        '<div class="zma-call-top">' +
          '<div class="zma-call-pip" id="zmaCallPip"><video id="zmaCallLocal" autoplay playsinline webkit-playsinline muted></video></div>' +
          '<div class="zma-call-timer" id="zmaCallTimer" hidden>00:00</div>' +
        '</div>' +
        '<div class="zma-call-controls">' +
          '<button type="button" class="zma-call-btn" id="zmaCallMic" aria-label="' + esc(t("call.mute")) + '">' + ICON_MIC + '</button>' +
          '<button type="button" class="zma-call-btn" id="zmaCallCam" aria-label="' + esc(t("call.cameraOn")) + '">' + ICON_CAM + '</button>' +
          '<button type="button" class="zma-call-btn is-end" id="zmaCallEnd" aria-label="' + esc(t("call.hangup")) + '">' + ICON_PHONE_DOWN + '</button>' +
        '</div>' +
      '</section>';

    document.body.appendChild(root);

    state.ui = {
      root: root,
      incoming: $("zmaCallIncoming"),
      inAvatar: $("zmaCallInAvatar"),
      inName: $("zmaCallInName"),
      inSub: $("zmaCallInSub"),
      reject: $("zmaCallReject"),
      accept: $("zmaCallAccept"),
      screen: $("zmaCallScreen"),
      remote: $("zmaCallRemote"),
      fallback: $("zmaCallFallback"),
      avatar: $("zmaCallAvatar"),
      name: $("zmaCallName"),
      status: $("zmaCallStatus"),
      pip: $("zmaCallPip"),
      local: $("zmaCallLocal"),
      timer: $("zmaCallTimer"),
      mic: $("zmaCallMic"),
      cam: $("zmaCallCam"),
      end: $("zmaCallEnd")
    };

    state.ui.reject.addEventListener("click", reject);
    state.ui.accept.addEventListener("click", accept);
    state.ui.mic.addEventListener("click", toggleMic);
    state.ui.cam.addEventListener("click", toggleCamera);
    state.ui.end.addEventListener("click", function () { endCall("hangup", false); });
    state.ui.remote.addEventListener("playing", refreshRemoteVideo);
    state.ui.remote.addEventListener("loadedmetadata", refreshRemoteVideo);
    state.ui.screen.addEventListener("click", function () {
      if (state.ui.remote.paused) state.ui.remote.play().catch(function () {});
    });
  }

  function showIncoming(info, video) {
    if (!state.ui) return;
    var name = info.display_name || info.username || info.user_code || "";
    state.ui.inAvatar.textContent = initialOf(name);
    state.ui.inName.textContent = name;
    state.ui.inSub.textContent = t(video ? "call.incomingVideo" : "call.incomingVoice");
    state.ui.incoming.classList.add("is-open");
    state.ui.incoming.setAttribute("aria-hidden", "false");
    if (navigator.vibrate) {
      try { navigator.vibrate([220, 140, 220]); } catch (err) {}
    }
  }

  function hideIncoming() {
    if (!state.ui) return;
    state.ui.incoming.classList.remove("is-open");
    state.ui.incoming.setAttribute("aria-hidden", "true");
  }

  function showCallScreen() {
    if (!state.ui) return;
    state.ui.screen.classList.add("is-open");
    state.ui.screen.setAttribute("aria-hidden", "false");
    state.ui.screen.classList.remove("has-remote-video");
    state.ui.timer.hidden = true;
    state.ui.timer.textContent = "00:00";
    state.ui.pip.classList.remove("is-on");
    state.ui.local.srcObject = null;
    state.ui.remote.srcObject = null;
    state.ui.name.textContent = state.friend ? (state.friend.display_name || state.friend.username || "") : "";
    state.ui.avatar.textContent = initialOf(state.friend ? state.friend.display_name || state.friend.username : "?");
  }

  function hideCallScreen() {
    if (!state.ui) return;
    state.ui.screen.classList.remove("is-open", "has-remote-video");
    state.ui.screen.setAttribute("aria-hidden", "true");
    try { state.ui.local.srcObject = null; } catch (err) {}
    try { state.ui.remote.srcObject = null; } catch (err) {}
    state.ui.pip.classList.remove("is-on");
    state.ui.timer.hidden = true;
    state.ui.timer.textContent = "00:00";
  }

  function setStatus(key) {
    if (!state.ui) return;
    state.ui.status.textContent = t(key);
    state.ui.status.setAttribute("data-key", key);
  }

  function updateControls() {
    if (!state.ui) return;
    state.ui.mic.innerHTML = state.muted ? ICON_MIC_OFF : ICON_MIC;
    state.ui.mic.classList.toggle("is-off", state.muted);
    state.ui.mic.setAttribute("aria-label", t(state.muted ? "call.unmute" : "call.mute"));

    state.ui.cam.innerHTML = state.cameraOn ? ICON_CAM : ICON_CAM_OFF;
    state.ui.cam.classList.toggle("is-off", !state.cameraOn);
    state.ui.cam.setAttribute("aria-label", t(state.cameraOn ? "call.cameraOff" : "call.cameraOn"));
  }

  function attachLocal() {
    if (!state.ui) return;
    if (state.localStream) {
      state.ui.local.srcObject = state.localStream;
      state.ui.local.muted = true;
      state.ui.local.play().catch(function () {});
    }
    state.ui.pip.classList.toggle("is-on", !!state.videoTrack && state.cameraOn);
  }

  function attachRemote() {
    if (!state.ui) return;
    if (state.remoteStream && state.ui.remote.srcObject !== state.remoteStream) {
      state.ui.remote.srcObject = state.remoteStream;
    }
    state.ui.remote.play().catch(function () {});
    refreshRemoteVideo();
  }

  function refreshRemoteVideo() {
    if (!state.ui) return;
    var has = false;
    if (!state.remoteVideoHidden && state.remoteStream && typeof state.remoteStream.getVideoTracks === "function") {
      has = state.remoteStream.getVideoTracks().some(function (track) {
        return track.readyState === "live" && !track.muted;
      });
    }
    state.ui.screen.classList.toggle("has-remote-video", has);
  }

  function formatDuration(ms) {
    var total = Math.max(0, Math.floor(ms / 1000));
    var hours = Math.floor(total / 3600);
    var minutes = Math.floor((total % 3600) / 60);
    var seconds = total % 60;
    var pad = function (n) { return (n < 10 ? "0" : "") + n; };
    if (hours > 0) return hours + ":" + pad(minutes) + ":" + pad(seconds);
    return pad(minutes) + ":" + pad(seconds);
  }

  function startTicker() {
    if (!state.ui) return;
    stopTicker();
    state.startedAt = Date.now();
    state.ui.timer.hidden = false;
    state.ui.timer.textContent = "00:00";
    state.ticker = setInterval(function () {
      if (!state.ui || !state.startedAt) return;
      state.ui.timer.textContent = formatDuration(Date.now() - state.startedAt);
    }, 1000);
  }

  function stopTicker() {
    if (state.ticker) {
      clearInterval(state.ticker);
      state.ticker = null;
    }
    state.startedAt = 0;
  }

  async function requestWakeLock() {
    try {
      if (navigator.wakeLock && !state.wakeLock) {
        state.wakeLock = await navigator.wakeLock.request("screen");
        state.wakeLock.addEventListener("release", function () { state.wakeLock = null; });
      }
    } catch (err) {}
  }

  function releaseWakeLock() {
    if (state.wakeLock) {
      try { state.wakeLock.release(); } catch (err) {}
      state.wakeLock = null;
    }
  }

  /* ---------- الوسائط ---------- */

  async function acquireMedia(wantVideo) {
    var stream = null;

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: AUDIO_CONSTRAINTS,
        video: wantVideo ? VIDEO_CONSTRAINTS : false
      });
    } catch (err) {
      if (!wantVideo) throw err;
      // تعذّر الفيديو: نكمل بالصوت بدل إفشال المكالمة بالكامل.
      stream = await navigator.mediaDevices.getUserMedia({
        audio: AUDIO_CONSTRAINTS,
        video: false
      });
      notify(t("call.camDenied"));
    }

    state.localStream = stream;
    state.audioTrack = stream.getAudioTracks()[0] || null;
    state.videoTrack = stream.getVideoTracks()[0] || null;
    state.cameraOn = !!state.videoTrack;
    if (state.audioTrack) state.audioTrack.enabled = !state.muted;
    attachLocal();
    updateControls();
    return stream;
  }

  function stopLocalMedia() {
    if (state.localStream) {
      try {
        state.localStream.getTracks().forEach(function (track) { track.stop(); });
      } catch (err) {}
    }
    state.localStream = null;
    state.audioTrack = null;
    state.videoTrack = null;
  }

  function stopVideoTrack() {
    if (state.videoTrack) {
      try { state.videoTrack.stop(); } catch (err) {}
      if (state.localStream) {
        try { state.localStream.removeTrack(state.videoTrack); } catch (err) {}
      }
      state.videoTrack = null;
    }
  }

  /* ---------- الاتصال ---------- */

  function bindSignals(channel) {
    channel.on("broadcast", { event: "call-invite" }, function (message) {
      handleInvite(message && message.payload ? message.payload : {});
    });
    channel.on("broadcast", { event: "call-accept" }, function (message) {
      handleAccept(message && message.payload ? message.payload : {});
    });
    channel.on("broadcast", { event: "call-reject" }, function (message) {
      handleReject(message && message.payload ? message.payload : {});
    });
    channel.on("broadcast", { event: "call-hangup" }, function (message) {
      handleRemoteHangup(message && message.payload ? message.payload : {});
    });
    channel.on("broadcast", { event: "webrtc-offer" }, function (message) {
      handleOffer(message && message.payload ? message.payload : {});
    });
    channel.on("broadcast", { event: "webrtc-answer" }, function (message) {
      handleAnswer(message && message.payload ? message.payload : {});
    });
    channel.on("broadcast", { event: "webrtc-ice" }, function (message) {
      handleIce(message && message.payload ? message.payload : {});
    });
    channel.on("broadcast", { event: "call-video" }, function (message) {
      handleRemoteVideo(message && message.payload ? message.payload : {});
    });
    return channel;
  }

  function sendOn(channel, event, callId, extra) {
    if (!channel) return;
    var payload = {
      callId: callId,
      fromCode: myCode(),
      fromId: myId(),
      at: Date.now()
    };
    Object.keys(extra || {}).forEach(function (key) { payload[key] = extra[key]; });
    try {
      var result = channel.send({ type: "broadcast", event: event, payload: payload });
      if (result && typeof result.catch === "function") result.catch(function () {});
    } catch (err) {}
  }

  function sendSignal(event, extra) {
    if (!state.channel || !state.callId) return;
    sendOn(state.channel, event, state.callId, extra);
  }

  function rejectInvite(invite, reason) {
    if (!invite || !state.personalChannel) return;
    sendOn(state.personalChannel, "call-reject", invite.callId, { reason: reason || "declined" });
  }

  async function init(options) {
    if (options && typeof options.notify === "function") state.notify = options.notify;
    if (state.inited) return true;
    if (state.initPromise) return state.initPromise;

    state.initPromise = (async function () {
      if (!window.ZakiDB || !ZakiDB.client) return false;

      var session = null;
      var profile = null;
      try { session = await ZakiDB.getSession(); } catch (err) {}
      if (!session || !session.user) return false;
      try { profile = await ZakiDB.getMyProfile(); } catch (err) {}
      if (!profile || !profile.user_code) return false;
      if (state.inited) return true;

      state.session = session;
      state.profile = profile;
      state.inited = true;
      buildUi();

      var channel = ZakiDB.client.channel(topicFor(profile.user_code), {
        config: { broadcast: { self: false } }
      });
      bindSignals(channel);
      channel.subscribe();
      state.personalChannel = channel;
      return true;
    })();

    try {
      return await state.initPromise;
    } finally {
      state.initPromise = null;
    }
  }

  function dispose() {
    if (state.callId && state.channel) sendSignal("call-hangup", { reason: "logout" });
    cleanup(true);

    if (state.personalChannel) {
      removeChannelLater(state.personalChannel);
      state.personalChannel = null;
    }

    if (state.ui && state.ui.root) {
      try { state.ui.root.remove(); } catch (err) {}
    }

    state.ui = null;
    state.inited = false;
    state.session = null;
    state.profile = null;
    state.notify = null;
    state.lastInviteId = "";
  }

  async function createPeer() {
    var pc = new RTCPeerConnection(rtcConfig());
    state.peer = pc;
    state.remoteStream = new MediaStream();
    state.remoteDescSet = false;
    state.pendingIce = [];
    state.remoteVideoHidden = false;

    pc.ontrack = function (event) {
      // نجمع كل المسارات في MediaStream واحد خاص بنا، حتى لا يعتمد
      // عرض الفيديو على ترتيب وصول الأحداث.
      if (event.track) {
        try {
          if (event.track.kind === "video") {
            // نستبدل أي مسار فيديو سابق بدل تكديس مسارات مكرّرة.
            state.remoteStream.getVideoTracks().forEach(function (old) {
              try { state.remoteStream.removeTrack(old); } catch (err) {}
            });
          }
          state.remoteStream.addTrack(event.track);
        } catch (err) {}
        event.track.onunmute = refreshRemoteVideo;
        event.track.onmute = refreshRemoteVideo;
        event.track.onended = refreshRemoteVideo;
      }
      attachRemote();
    };

    pc.onicecandidate = function (event) {
      if (!event.candidate) return;
      var candidate = event.candidate;
      try { candidate = candidate.toJSON ? candidate.toJSON() : candidate; } catch (err) {}
      sendSignal("webrtc-ice", { candidate: candidate });
    };

    pc.onconnectionstatechange = function () {
      if (state.peer !== pc) return;
      var status = pc.connectionState;
      if (status === "connected") {
        markConnected();
      } else if (status === "failed") {
        notify(t("call.failed"));
        endCall("failed", true);
      } else if (status === "disconnected") {
        if (state.disconnectTimer) clearTimeout(state.disconnectTimer);
        state.disconnectTimer = setTimeout(function () {
          if (state.peer === pc && pc.connectionState !== "connected") {
            notify(t("call.failed"));
            endCall("failed", true);
          }
        }, DISCONNECT_GRACE);
      }
    };

    if (state.localStream) {
      state.localStream.getAudioTracks().forEach(function (track) {
        state.audioTrack = track;
        pc.addTrack(track, state.localStream);
      });
    }

    // نضيف مسار فيديو دائمًا (بدون كاميرا في البداية) حتى يمكن
    // تشغيل الكاميرا لاحقًا دون إعادة تفاوض كاملة.
    // المتصل فقط يضيف الـ transceiver مسبقًا؛ أما المتلقي فيستخدم
    // الـ transceiver الذي ينشئه setRemoteDescription من عرض المتصل.
    if (state.role === "caller") {
      await prepareVideoTransceiver();
    }

    attachRemote();
  }

  async function prepareVideoTransceiver() {
    if (!state.peer) return null;

    var transceiver = state.videoTransceiver;
    if (!transceiver && typeof state.peer.getTransceivers === "function") {
      var list = state.peer.getTransceivers();
      for (var i = 0; i < list.length; i++) {
        var item = list[i];
        if (item && item.receiver && item.receiver.track &&
            item.receiver.track.kind === "video") {
          transceiver = item;
          break;
        }
      }
    }

    if (!transceiver) {
      try {
        transceiver = state.peer.addTransceiver("video", { direction: "sendrecv" });
      } catch (err) {
        transceiver = null;
      }
    }

    if (!transceiver) return null;
    state.videoTransceiver = transceiver;

    try { transceiver.direction = "sendrecv"; } catch (err) {}

    if (state.videoTrack) {
      try { await transceiver.sender.replaceTrack(state.videoTrack); } catch (err) {}
    }

    return transceiver;
  }

  function markConnected() {
    if (state.ended) return;
    state.accepted = true;
    if (state.ringTimer) { clearTimeout(state.ringTimer); state.ringTimer = null; }
    if (state.setupTimer) { clearTimeout(state.setupTimer); state.setupTimer = null; }
    if (state.disconnectTimer) { clearTimeout(state.disconnectTimer); state.disconnectTimer = null; }
    setStatus("call.connected");
    startTicker();
    requestWakeLock();
  }

  function armSetupTimeout() {
    if (state.setupTimer) clearTimeout(state.setupTimer);
    state.setupTimer = setTimeout(function () {
      if (!state.callId || state.startedAt) return;
      notify(t("call.failed"));
      endCall("failed", true);
    }, SETUP_TIMEOUT);
  }

  function handleInvite(payload) {
    if (!state.inited || !payload || !payload.callId) return;
    if (payload.fromCode === myCode()) return;
    if (payload.callId === state.lastInviteId) return;

    if (state.callId || state.incoming) {
      rejectInvite(payload, "busy");
      return;
    }

    state.lastInviteId = payload.callId;

    ZakiDB.userProfile(payload.fromCode).then(function (info) {
      if (!info || !info.is_friend) return;
      if (state.callId || state.incoming) {
        rejectInvite(payload, "busy");
        return;
      }

      state.incoming = { payload: payload, info: info };
      showIncoming(info, !!payload.video);

      if (state.incomingTimer) clearTimeout(state.incomingTimer);
      state.incomingTimer = setTimeout(function () {
        if (state.incoming && state.incoming.payload.callId === payload.callId) {
          rejectInvite(payload, "timeout");
          state.incoming = null;
          hideIncoming();
        }
      }, RING_TIMEOUT);
    }).catch(function () {});
  }

  async function accept() {
    var incoming = state.incoming;
    if (!incoming || state.callId || !state.inited) return;

    var payload = incoming.payload;
    var info = incoming.info || {};

    if (state.incomingTimer) { clearTimeout(state.incomingTimer); state.incomingTimer = null; }
    state.incoming = null;
    hideIncoming();

    state.callId = payload.callId;
    state.role = "callee";
    state.accepted = true;
    state.inviteSent = true;
    state.ended = false;
    state.video = !!payload.video;
    state.friend = {
      user_code: payload.fromCode,
      username: info.username || "",
      display_name: info.display_name || info.username || payload.fromCode
    };
    state.channel = state.personalChannel;

    showCallScreen();
    setStatus("call.connecting");
    updateControls();
    armSetupTimeout();

    try {
      await acquireMedia(!!payload.video);
    } catch (err) {
      console.warn("[ZAKI call] media", err);
      rejectInvite(payload, "media");
      cleanup(true);
      notify(t("call.micDenied"));
      return;
    }

    if (!state.callId) return;
    if (state.callId !== payload.callId) {
      stopLocalMedia();
      return;
    }
    try {
      // ننتظر اكتمال إنشاء الاتصال وربط مسار الفيديو قبل إرسال القبول،
      // حتى لا يُنشئ الطرف المتصل عرضًا (offer) قبل تجهيز جهاز الاستقبال.
      await createPeer();
    } catch (err) {
      console.warn("[ZAKI call] peer", err);
      notify(t("call.failed"));
      endCall("failed", true);
      return;
    }
    sendSignal("call-accept", {});
  }

  function reject() {
    var incoming = state.incoming;
    if (!incoming) return;
    if (state.incomingTimer) { clearTimeout(state.incomingTimer); state.incomingTimer = null; }
    rejectInvite(incoming.payload, "declined");
    state.incoming = null;
    hideIncoming();
  }

  async function start(friend, video) {
    if (!state.inited) {
      var ready = await init({ notify: state.notify });
      if (!ready) {
        notify(t("call.unsupported"));
        return false;
      }
    }
    if (state.callId || state.incoming) {
      notify(t("call.busy"));
      return false;
    }
    if (!friend || !friend.user_code) return false;
    if (!supports()) {
      notify(t("call.unsupported"));
      return false;
    }

    var callId = newId();
    state.callId = callId;
    state.role = "caller";
    state.accepted = false;
    state.inviteSent = false;
    state.ended = false;
    state.video = !!video;
    state.muted = false;
    state.cameraOn = false;
    state.friend = {
      user_code: friend.user_code,
      username: friend.username || "",
      display_name: friend.display_name || friend.username || friend.user_code
    };

    showCallScreen();
    setStatus("call.calling");
    updateControls();

    try {
      await acquireMedia(!!video);
    } catch (err) {
      console.warn("[ZAKI call] media", err);
      notify(t("call.micDenied"));
      cleanup(true);
      return false;
    }

    if (!state.callId) return false;
    if (state.callId !== callId) {
      stopLocalMedia();
      return false;
    }

    // إن فشلت الكاميرا نُعلم الطرف الآخر أنها مكالمة صوتية.
    state.video = state.cameraOn;

    try {
      await createPeer();
    } catch (err) {
      console.warn("[ZAKI call] peer", err);
      notify(t("call.failed"));
      cleanup(true);
      return false;
    }

    var channel = ZakiDB.client.channel(topicFor(friend.user_code), {
      config: { broadcast: { self: false } }
    });
    bindSignals(channel);
    state.channel = channel;

    channel.subscribe(function (status) {
      if (status === "SUBSCRIBED") {
        if (state.callId !== callId || state.role !== "caller" || state.inviteSent) return;
        state.inviteSent = true;
        sendSignal("call-invite", { video: state.video });
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        if (state.callId === callId) {
          notify(t("call.failed"));
          cleanup(true);
        }
      }
    });

    state.ringTimer = setTimeout(function () {
      if (state.callId === callId && !state.startedAt) {
        notify(t("call.noAnswer"));
        endCall("timeout", true);
      }
    }, RING_TIMEOUT);

    return true;
  }

  async function handleAccept(payload) {
    if (state.role !== "caller" || payload.callId !== state.callId) return;
    if (state.accepted || !state.peer) return;
    state.accepted = true;
    if (state.ringTimer) { clearTimeout(state.ringTimer); state.ringTimer = null; }
    setStatus("call.connecting");
    armSetupTimeout();

    try {
      var offer = await state.peer.createOffer();
      await state.peer.setLocalDescription(offer);
      var localOffer = state.peer.localDescription;
      sendSignal("webrtc-offer", { sdp: localOffer && localOffer.toJSON ? localOffer.toJSON() : localOffer });
    } catch (err) {
      console.warn("[ZAKI call] offer", err);
      notify(t("call.failed"));
      endCall("failed", true);
    }
  }

  async function handleOffer(payload) {
    if (state.role !== "callee" || payload.callId !== state.callId) return;
    if (!state.peer || state.remoteDescSet) return;

    try {
      await state.peer.setRemoteDescription(payload.sdp);
      state.remoteDescSet = true;
      flushIce();
      // نربط كاميرا المتلقي (إن وُجدت) بـ transceiver الفيديو القادم في العرض
      // ونجعله sendrecv قبل إنشاء الجواب حتى يستقبل الطرفان الفيديو.
      await prepareVideoTransceiver();
      var answer = await state.peer.createAnswer();
      await state.peer.setLocalDescription(answer);
      var localAnswer = state.peer.localDescription;
      sendSignal("webrtc-answer", { sdp: localAnswer && localAnswer.toJSON ? localAnswer.toJSON() : localAnswer });
    } catch (err) {
      console.warn("[ZAKI call] answer", err);
      notify(t("call.failed"));
      endCall("failed", true);
    }
  }

  async function handleAnswer(payload) {
    if (state.role !== "caller" || payload.callId !== state.callId) return;
    if (!state.peer || state.remoteDescSet) return;

    try {
      await state.peer.setRemoteDescription(payload.sdp);
      state.remoteDescSet = true;
      flushIce();
    } catch (err) {
      console.warn("[ZAKI call] remote answer", err);
      notify(t("call.failed"));
      endCall("failed", true);
    }
  }

  function handleIce(payload) {
    if (payload.callId !== state.callId || !payload.candidate || !state.peer) return;
    if (!state.remoteDescSet) {
      state.pendingIce.push(payload.candidate);
      return;
    }
    state.peer.addIceCandidate(payload.candidate).catch(function () {});
  }

  function flushIce() {
    if (!state.peer) return;
    var queue = state.pendingIce;
    state.pendingIce = [];
    queue.forEach(function (candidate) {
      state.peer.addIceCandidate(candidate).catch(function () {});
    });
  }

  function handleRemoteVideo(payload) {
    if (!state.callId || payload.callId !== state.callId) return;
    state.remoteVideoHidden = !payload.video;
    refreshRemoteVideo();
  }

  function handleReject(payload) {    if (payload.callId !== state.callId) {
      if (state.incoming && state.incoming.payload.callId === payload.callId) {
        if (state.incomingTimer) { clearTimeout(state.incomingTimer); state.incomingTimer = null; }
        state.incoming = null;
        hideIncoming();
      }
      return;
    }

    var reason = payload.reason || "declined";
    cleanup(true);

    if (reason === "busy") notify(t("call.busy"));
    else if (reason === "timeout") notify(t("call.noAnswer"));
    else if (reason === "media") notify(t("call.failed"));
    else notify(t("call.rejected"));
  }

  function handleRemoteHangup(payload) {
    if (state.incoming && state.incoming.payload.callId === payload.callId) {
      if (state.incomingTimer) { clearTimeout(state.incomingTimer); state.incomingTimer = null; }
      state.incoming = null;
      hideIncoming();
      return;
    }
    if (payload.callId !== state.callId) return;
    var wasConnected = !!state.startedAt;
    cleanup(true);
    if (wasConnected) notify(t("call.ended"));
  }

  function toggleMic() {
    if (!state.callId) return;
    state.muted = !state.muted;
    if (state.audioTrack) state.audioTrack.enabled = !state.muted;
    updateControls();
  }

  async function toggleCamera() {
    if (!state.callId || !state.peer || !state.videoTransceiver) return;

    if (state.cameraOn) {
      state.cameraOn = false;
      try { await state.videoTransceiver.sender.replaceTrack(null); } catch (err) {}
      stopVideoTrack();
      attachLocal();
      updateControls();
      sendSignal("call-video", { video: false });
      return;
    }

    try {
      var stream = await navigator.mediaDevices.getUserMedia({ video: VIDEO_CONSTRAINTS });
      var track = stream.getVideoTracks()[0];
      if (!track) throw new Error("no_video_track");

      await state.videoTransceiver.sender.replaceTrack(track);
      if (state.localStream) state.localStream.addTrack(track);
      else state.localStream = new MediaStream([track]);

      state.videoTrack = track;
      state.cameraOn = true;
      state.video = true;
      attachLocal();
      updateControls();
      sendSignal("call-video", { video: true });
    } catch (err) {
      notify(t("call.camDenied"));
    }
  }

  function endCall(reason, silent) {
    if (!state.callId && !state.incoming) {
      cleanup(silent);
      return;
    }
    var hadCall = !!state.callId;
    if (state.callId && state.channel) {
      sendSignal("call-hangup", { reason: reason || "hangup" });
    }
    cleanup(true);
    if (hadCall && !silent) notify(t("call.ended"));
  }

  function cleanup(silent) {
    if (state.ringTimer) { clearTimeout(state.ringTimer); state.ringTimer = null; }
    if (state.setupTimer) { clearTimeout(state.setupTimer); state.setupTimer = null; }
    if (state.disconnectTimer) { clearTimeout(state.disconnectTimer); state.disconnectTimer = null; }
    if (state.incomingTimer) { clearTimeout(state.incomingTimer); state.incomingTimer = null; }

    stopTicker();
    releaseWakeLock();

    if (state.peer) {
      try {
        state.peer.ontrack = null;
        state.peer.onicecandidate = null;
        state.peer.onconnectionstatechange = null;
        state.peer.close();
      } catch (err) {}
      state.peer = null;
    }

    stopLocalMedia();

    if (state.channel && state.channel !== state.personalChannel) {
      removeChannelLater(state.channel);
    }
    state.channel = null;

    state.remoteStream = null;
    state.videoTransceiver = null;
    state.callId = null;
    state.role = null;
    state.friend = null;
    state.video = false;
    state.accepted = false;
    state.inviteSent = false;
    state.ended = false;
    state.incoming = null;
    state.muted = false;
    state.cameraOn = false;
    state.remoteDescSet = false;
    state.pendingIce = [];
    state.remoteVideoHidden = false;

    hideCallScreen();
    hideIncoming();
  }

  function isBusy() {
    return !!(state.callId || state.incoming);
  }

  window.ZakiCall = {
    init: init,
    dispose: dispose,
    start: start,
    accept: accept,
    reject: reject,
    hangup: function () { endCall("hangup", false); },
    isBusy: isBusy
  };
})();
