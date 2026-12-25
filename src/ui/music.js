// 背景音乐：Web Audio 现场合成的八音盒版《Jingle Bells》（公共领域旋律，无版权文件）
// 说明：浏览器要求先有一次点击/触摸才能出声，所以第一次交互后自动响起

const NOTE = {
  C2: 36, D2: 38, E2: 40, F2: 41, G2: 43, A2: 45, B2: 47,
  C3: 48, D3: 50, E3: 52, F3: 53, G3: 55, A3: 57, B3: 59,
  C4: 60, D4: 62, E4: 64, F4: 65, G4: 67, A4: 69, B4: 71,
  C5: 72, D5: 74, E5: 76, F5: 77, G5: 79, A5: 81,
};

const freq = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

// 旋律（8 小节 × 4 拍，循环两遍）
const MELODY = [
  // 第一遍
  ['E4', 0, 1], ['E4', 1, 1], ['E4', 2, 2],
  ['E4', 4, 1], ['E4', 5, 1], ['E4', 6, 2],
  ['E4', 8, 1], ['G4', 9, 1], ['C4', 10, 1.5], ['D4', 11.5, 0.5],
  ['E4', 12, 4],
  ['F4', 16, 1], ['F4', 17, 1], ['F4', 18, 1.5], ['F4', 19.5, 0.5],
  ['F4', 20, 1], ['E4', 21, 1], ['E4', 22, 1], ['E4', 23, 0.5], ['E4', 23.5, 0.5],
  ['E4', 24, 1], ['D4', 25, 1], ['D4', 26, 1], ['E4', 27, 1],
  ['D4', 28, 2], ['G4', 30, 2],
  // 第二遍（结尾稍作变化）
  ['E4', 32, 1], ['E4', 33, 1], ['E4', 34, 2],
  ['E4', 36, 1], ['E4', 37, 1], ['E4', 38, 2],
  ['E4', 40, 1], ['G4', 41, 1], ['C4', 42, 1.5], ['D4', 43.5, 0.5],
  ['E4', 44, 4],
  ['F4', 48, 1], ['F4', 49, 1], ['F4', 50, 1.5], ['F4', 51.5, 0.5],
  ['F4', 52, 1], ['E4', 53, 1], ['E4', 54, 1], ['E4', 55, 0.5], ['E4', 55.5, 0.5],
  ['E4', 56, 1], ['D4', 57, 1], ['D4', 58, 1], ['E4', 59, 1],
  ['D4', 60, 2], ['G4', 62, 1.5], ['C4', 63.5, 0.5],
];

// 每小节的和弦（用于八音盒低音分解和弦）
const CHORDS = [
  [48, 55, 60, 64], [48, 55, 60, 64],
  [48, 55, 60, 64], [48, 55, 60, 64],
  [53, 60, 65, 69], [48, 55, 60, 64],
  [43, 50, 55, 59], [43, 50, 55, 59],
  [48, 55, 60, 64], [48, 55, 60, 64],
  [48, 55, 60, 64], [48, 55, 60, 64],
  [53, 60, 65, 69], [48, 55, 60, 64],
  [43, 50, 55, 59], [48, 55, 60, 64],
];

const ARP = [0, 1, 2, 3, 2, 1, 2, 1];

function buildScore() {
  const events = [];
  for (const [name, t, dur] of MELODY) {
    events.push({ t, voice: 'bell', midi: NOTE[name], dur, gain: 0.2 });
  }
  CHORDS.forEach((chord, bar) => {
    for (let i = 0; i < 8; i++) {
      const note = chord[ARP[i] % chord.length];
      events.push({
        t: bar * 4 + i * 0.5,
        voice: 'arp',
        midi: note,
        dur: 0.5,
        gain: i === 0 || i === 4 ? 0.075 : 0.055,
      });
    }
    // 每小节开头一点低音铺底
    events.push({ t: bar * 4, voice: 'bass', midi: chord[0] - 12, dur: 4, gain: 0.07 });
  });
  // 零星高音小铃铛点缀
  const sparkles = [3.5, 7.5, 15.5, 19.0, 23.0, 31.5, 35.5, 47.5, 51.0, 55.5, 63.0];
  sparkles.forEach((t, i) => {
    const notes = [72, 76, 79, 84, 88];
    events.push({ t, voice: 'sparkle', midi: notes[i % notes.length], dur: 0.5, gain: 0.045 });
  });
  events.sort((a, b) => a.t - b.t);
  return { events, loopBeats: 64 };
}

class MusicBox {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.dry = null;
    this.wet = null;
    this.playing = false;
    this._score = buildScore();
    this._timer = null;
    this._loopStart = 0;
    this._evt = 0;
    this._beat = 0.452;
    this._armed = false;
    this._wantPlay = false;
  }

  _build() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    const ctx = new AC();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = 0.0001;
    master.connect(ctx.destination);
    this.master = master;

    // 简易混响：衰减噪声做脉冲响应
    const conv = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 2.4);
    const imp = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = imp.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 3.2) * (1 - Math.exp(-i / 400));
      }
    }
    conv.buffer = imp;
    const wet = ctx.createGain();
    wet.gain.value = 0.34;
    wet.connect(conv);
    conv.connect(master);
    this.wet = wet;

    const dry = ctx.createGain();
    dry.gain.value = 0.85;
    dry.connect(master);
    this.dry = dry;
    return true;
  }

  _voice(kind, midi, when, durSec, gainValue) {
    const ctx = this.ctx;
    const f = freq(midi);
    const out = ctx.createGain();
    out.gain.value = 0.0001;
    out.connect(this.dry);
    out.connect(this.wet);

    const parts = [];
    if (kind === 'bell' || kind === 'sparkle') {
      parts.push(['sine', f, 1]);
      parts.push(['sine', f * 2, 0.3]);
      parts.push(['triangle', f * 3.01, 0.07]);
    } else if (kind === 'arp') {
      parts.push(['sine', f, 1]);
      parts.push(['triangle', f * 2, 0.22]);
    } else {
      parts.push(['sine', f, 0.9]);
      parts.push(['sine', f * 2, 0.14]);
    }

    const peak = gainValue;
    const attack = kind === 'bass' ? 0.03 : 0.006;
    const decay = kind === 'sparkle' ? 1.6 : kind === 'bass' ? Math.min(3.6, durSec * 1.6 + 0.8) : Math.max(0.9, Math.min(3.2, durSec * 1.7 + 0.7));

    out.gain.setValueAtTime(0.0001, when);
    out.gain.linearRampToValueAtTime(peak, when + attack);
    out.gain.exponentialRampToValueAtTime(0.0001, when + decay);

    for (const [type, frequency, g] of parts) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = frequency;
      const og = ctx.createGain();
      og.gain.value = g;
      osc.connect(og);
      og.connect(out);
      osc.start(when);
      osc.stop(when + decay + 0.1);
    }
  }

  _schedule(ev, when) {
    this._voice(ev.voice, ev.midi, when, ev.dur * this._beat, ev.gain);
  }

  _tick() {
    const ctx = this.ctx;
    if (!ctx || !this.playing) return;
    const { events, loopBeats } = this._score;
    const horizon = ctx.currentTime + 0.5;
    let guard = 0;
    while (guard++ < 64) {
      if (this._evt >= events.length) {
        // 准备进入下一轮
        if (this._loopStart + loopBeats * this._beat < horizon) {
          this._loopStart += loopBeats * this._beat;
          this._evt = 0;
        } else break;
      }
      const ev = events[this._evt];
      const when = this._loopStart + ev.t * this._beat;
      if (when > horizon) break;
      this._schedule(ev, Math.max(when, ctx.currentTime + 0.02));
      this._evt++;
    }
  }

  async start() {
    if (this.playing) return true;
    if (!this.ctx && !this._build()) return false;
    const ctx = this.ctx;
    try {
      if (ctx.state === 'suspended') await ctx.resume();
    } catch {
      /* ignore */
    }
    this.playing = true;
    this._loopStart = ctx.currentTime + 0.15;
    this._evt = 0;
    const now = ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(Math.max(0.0001, this.master.gain.value), now);
    this.master.gain.linearRampToValueAtTime(0.9, now + 0.8);
    clearInterval(this._timer);
    this._timer = setInterval(() => this._tick(), 70);
    this._tick();
    return true;
  }

  stop() {
    if (!this.playing) return;
    this.playing = false;
    clearInterval(this._timer);
    this._timer = null;
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(Math.max(0.0001, this.master.gain.value), now);
    this.master.gain.linearRampToValueAtTime(0.0001, now + 0.4);
    setTimeout(() => {
      if (!this.playing && this.ctx && this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      }
    }, 520);
  }

  get supported() {
    return typeof window !== 'undefined' && !!(window.AudioContext || window.webkitAudioContext);
  }
}

export const music = new MusicBox();
