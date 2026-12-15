/* ============================================================
   ZAKI CHESS · المؤثرات الصوتية (مولّدة بالكامل بـWebAudio)
   - لا ملفات صوتية، خفيفة وسريعة
   ============================================================ */
(function (root) {
  "use strict";

  var ZC = (root.ZakiChess = root.ZakiChess || {});
  var KEY = "zaki_chess_sound";
  var ctx = null;
  var noiseBuf = null;

  function enabled() {
    try { return localStorage.getItem(KEY) !== "0"; } catch (e) { return true; }
  }

  function setEnabled(on) {
    try { localStorage.setItem(KEY, on ? "1" : "0"); } catch (e) {}
  }

  function ac() {
    if (!ctx) {
      var C = root.AudioContext || root.webkitAudioContext;
      if (!C) return null;
      ctx = new C();
    }
    if (ctx.state === "suspended") { try { ctx.resume(); } catch (e) {} }
    return ctx;
  }

  function noise() {
    if (noiseBuf) return noiseBuf;
    var a = ac();
    if (!a) return null;
    var len = Math.floor(a.sampleRate * 0.5);
    noiseBuf = a.createBuffer(1, len, a.sampleRate);
    var data = noiseBuf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return noiseBuf;
  }

  function tone(freq, dur, opts) {
    var a = ac();
    if (!a || !enabled()) return;
    opts = opts || {};
    var t0 = a.currentTime + (opts.delay || 0);
    var osc = a.createOscillator();
    var g = a.createGain();
    osc.type = opts.type || "sine";
    osc.frequency.setValueAtTime(freq, t0);
    if (opts.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.to), t0 + dur);
    var peak = opts.gain == null ? 0.12 : opts.gain;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + Math.min(0.02, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(a.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function burst(dur, freq, q, gain, delay, type) {
    var a = ac();
    if (!a || !enabled()) return;
    var buf = noise();
    if (!buf) return;
    var t0 = a.currentTime + (delay || 0);
    var src = a.createBufferSource();
    src.buffer = buf;
    var filt = a.createBiquadFilter();
    filt.type = type || "bandpass";
    filt.frequency.setValueAtTime(freq, t0);
    filt.Q.value = q || 1;
    var g = a.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain || 0.2, t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filt); filt.connect(g); g.connect(a.destination);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  function move() {
    burst(0.055, 1500, 1.1, 0.16);
    tone(190, 0.09, { type: "triangle", gain: 0.09, to: 120 });
  }

  function capture() {
    burst(0.09, 850, 0.9, 0.22);
    tone(140, 0.16, { type: "sine", gain: 0.16, to: 80 });
    tone(320, 0.06, { type: "triangle", gain: 0.05, delay: 0.01 });
  }

  function select() {
    // نقرة ناعمة عند تحديد قطعة
    burst(0.025, 2600, 1.6, 0.06);
    tone(660, 0.07, { type: "sine", gain: 0.055, to: 560 });
  }

  function castle() {
    burst(0.06, 1300, 1.2, 0.13);
    burst(0.06, 1200, 1.2, 0.11, 0.09);
  }

  function check() {
    tone(920, 0.1, { type: "sine", gain: 0.09 });
    tone(1240, 0.16, { type: "sine", gain: 0.07, delay: 0.07 });
  }

  function start() {
    tone(78, 0.34, { type: "sine", gain: 0.26, to: 42 });
    burst(0.16, 300, 0.6, 0.14);
    tone(72, 0.4, { type: "sine", gain: 0.22, to: 40, delay: 0.19 });
    burst(0.14, 260, 0.6, 0.11, 0.19);
  }

  function tick() {
    tone(1750, 0.035, { type: "square", gain: 0.018 });
  }

  function win() {
    [523, 659, 784, 1046].forEach(function (f, i) {
      tone(f, 0.22, { type: "triangle", gain: 0.09, delay: i * 0.09 });
    });
  }

  function lose() {
    burst(0.32, 1800, 0.5, 0.16, 0, "highpass");
    tone(260, 0.42, { type: "sine", gain: 0.14, to: 70 });
    burst(0.18, 700, 0.7, 0.1, 0.08);
  }

  function draw() {
    tone(440, 0.22, { type: "sine", gain: 0.07 });
    tone(392, 0.3, { type: "sine", gain: 0.06, delay: 0.16 });
  }

  function error() {
    tone(210, 0.12, { type: "square", gain: 0.05, to: 150 });
  }

  ZC.Sound = {
    enabled: enabled,
    setEnabled: setEnabled,
    toggle: function () { var on = !enabled(); setEnabled(on); return on; },
    unlock: ac,
    move: move,
    select: select,
    capture: capture,
    castle: castle,
    check: check,
    start: start,
    tick: tick,
    win: win,
    lose: lose,
    draw: draw,
    error: error
  };
})(typeof window !== "undefined" ? window : globalThis);
