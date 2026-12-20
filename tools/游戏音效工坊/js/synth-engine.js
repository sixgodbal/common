/*!
 * 声匠 · 合成器引擎
 * 39 种游戏音效常用音色 / 单发音效，全部由纯 JS 实时合成，可在浏览器与 Node.js 运行。
 * 每个音色都是一个确定性的纯函数：相同输入永远得到相同波形，方便导出与撤销重做。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SFXSynth = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const SR = 44100;
  const TAU = Math.PI * 2;

  const CATEGORIES = [
    { id: 'combat', name: '攻击打击', short: '攻击', color: '#f97316' },
    { id: 'magic', name: '技能魔法', short: '魔法', color: '#8b5cf6' },
    { id: 'reward', name: '拾取奖励', short: '奖励', color: '#eab308' },
    { id: 'ui', name: '界面交互', short: '界面', color: '#0ea5e9' },
    { id: 'move', name: '动作移动', short: '动作', color: '#22c55e' },
    { id: 'sci', name: '科幻机械', short: '科幻', color: '#06b6d4' },
    { id: 'nature', name: '自然环境', short: '自然', color: '#84cc16' },
    { id: 'texture', name: '氛围铺底', short: '氛围', color: '#64748b' },
    { id: 'perc', name: '打击节奏', short: '节奏', color: '#ec4899' },
    { id: 'synth', name: '电子旋律', short: '旋律', color: '#14b8a6' },
    { id: 'bass', name: '贝斯低音', short: '低音', color: '#2563eb' },
    { id: 'chip', name: '8-bit 芯片', short: '8-bit', color: '#d946ef' }
  ];

  const INSTRUMENTS = [
    // ── 电子旋律 ────────────────────────────────────────────────
    { id: 'square_lead', name: '方波主音', en: 'Square Lead', cat: 'synth', midi: 72, dur: 0.35, oneShot: false, desc: '明亮饱满的经典方波主音，带轻微颤音' },
    { id: 'saw_lead', name: '锯齿主音', en: 'Saw Lead', cat: 'synth', midi: 69, dur: 0.4, oneShot: false, desc: '双锯齿失谐与动态滤波，复古合成器感' },
    { id: 'pulse_pluck', name: '脉冲拨弦', en: 'Pulse Pluck', cat: 'synth', midi: 72, dur: 0.3, oneShot: false, desc: '短促有弹性的脉冲波拨弦，适合旋律点缀' },
    { id: 'fm_bell', name: 'FM 铃音', en: 'FM Bell', cat: 'synth', midi: 72, dur: 0.8, oneShot: false, desc: '玻璃质感的 FM 钟铃，适合奖励与魔法音' },
    { id: 'synth_brass', name: '合成铜管', en: 'Synth Brass', cat: 'synth', midi: 60, dur: 0.5, oneShot: false, desc: '带滤波包络的齐奏铜管，适合号角与铺底' },

    // ── 贝斯低音 ────────────────────────────────────────────────
    { id: 'sub_bass', name: '低音 Sub', en: 'Sub Bass', cat: 'bass', midi: 36, dur: 0.45, oneShot: false, desc: '干净厚实的超低频正弦贝斯' },
    { id: 'acid_bass', name: '酸性贝斯', en: 'Acid Bass', cat: 'bass', midi: 36, dur: 0.3, oneShot: false, desc: '高共振滤波扫频，经典 Acid 律动' },
    { id: 'chip_triangle', name: '芯片三角贝斯', en: 'Chip Triangle', cat: 'bass', midi: 48, dur: 0.3, oneShot: false, desc: '4-bit 量化三角波，红白机风味低音' },
    { id: 'reese_bass', name: '暗黑贝斯', en: 'Reese Bass', cat: 'bass', midi: 33, dur: 0.6, oneShot: false, desc: '多锯齿失谐的厚重暗黑贝斯，适合科幻氛围' },

    // ── 芯片 8-bit ──────────────────────────────────────────────
    { id: 'chip_square', name: '芯片方波', en: 'Chip Square', cat: 'chip', midi: 72, dur: 0.25, oneShot: false, desc: '原始 8-bit 方波，无抗混叠的街机味' },
    { id: 'chip_pulse25', name: '25% 脉冲', en: 'Chip Pulse 25%', cat: 'chip', midi: 76, dur: 0.25, oneShot: false, desc: '更鼻音、更有辨识度的窄脉冲波' },
    { id: 'chip_arp', name: '芯片琶音', en: 'Chip Arpeggio', cat: 'chip', midi: 60, dur: 0.55, oneShot: true, desc: '快速上行琶音，一键升级 / 加速音效' },
    { id: 'chip_noise', name: '芯片噪声', en: 'Chip Noise', cat: 'chip', midi: 60, dur: 0.26, oneShot: true, desc: '采样保持式噪点爆发，可用作复古打击' },

    // ── 游戏音效（单发，音高可调） ───────────────────────────────
    { id: 'laser', name: '激光射击', en: 'Laser Shot', cat: 'sfx', midi: 72, dur: 0.32, oneShot: true, desc: '经典街机射线：下滑音 + 噪声起音' },
    { id: 'zap', name: '电击故障', en: 'Electric Zap', cat: 'sfx', midi: 64, dur: 0.28, oneShot: true, desc: '阶梯式跳频与环形调制的电流脉冲' },
    { id: 'jump', name: '跳跃', en: 'Jump', cat: 'sfx', midi: 60, dur: 0.2, oneShot: true, desc: '轻快的上滑方波，平台跳跃游戏必备' },
    { id: 'coin', name: '金币', en: 'Coin', cat: 'sfx', midi: 72, dur: 0.42, oneShot: true, desc: '两段式上行动机，清脆的得分 / 金币提示' },
    { id: 'powerup', name: '升级 / 充能', en: 'Power Up', cat: 'sfx', midi: 60, dur: 0.66, oneShot: true, desc: '连续上行音阶，拾取强化道具的奖励感' },
    { id: 'pickup', name: '拾取', en: 'Pickup', cat: 'sfx', midi: 72, dur: 0.28, oneShot: true, desc: '短促的上扬小圆点，适合道具 / 经验值拾取' },
    { id: 'blip', name: 'UI 点击', en: 'UI Blip', cat: 'sfx', midi: 72, dur: 0.1, oneShot: true, desc: '极短促的界面点击，干净不刺耳' },
    { id: 'confirm', name: 'UI 确认', en: 'UI Confirm', cat: 'sfx', midi: 72, dur: 0.42, oneShot: true, desc: '两音上行钟铃，确认 / 成功提示' },
    { id: 'error', name: 'UI 错误', en: 'UI Error', cat: 'sfx', midi: 55, dur: 0.38, oneShot: true, desc: '两段下行低鸣，操作失败 / 禁止提示' },
    { id: 'teleport', name: '传送 / 变身', en: 'Teleport', cat: 'sfx', midi: 60, dur: 1.2, oneShot: true, desc: '蓄力上升 + 噪声冲击 + 闪烁琶音，一键变形音效' },
    { id: 'magic', name: '魔法闪烁', en: 'Magic Sparkle', cat: 'sfx', midi: 72, dur: 0.86, oneShot: true, desc: '随机散布的高频 FM 星光，适合法术与祝福' },
    { id: 'shield', name: '护盾展开', en: 'Shield Up', cat: 'sfx', midi: 60, dur: 0.8, oneShot: true, desc: '低频共鸣 + 带通噪声扫频，能量护盾展开' },

    // ── 噪声氛围 ────────────────────────────────────────────────
    { id: 'whoosh', name: '挥砍 / 风声', en: 'Whoosh', cat: 'texture', midi: 60, dur: 0.42, oneShot: true, desc: '带通噪声的快速扫过，适合挥剑、闪避、转场' },
    { id: 'explosion', name: '爆炸', en: 'Explosion', cat: 'texture', midi: 48, dur: 0.95, oneShot: true, desc: '低频下潜 + 噪声衰减 + 碎裂细节，厚重有冲击' },
    { id: 'impact', name: '重击', en: 'Impact', cat: 'texture', midi: 48, dur: 0.4, oneShot: true, desc: '短促有力的低频撞击，适合受击与落地' },
    { id: 'riser', name: '上升张力', en: 'Riser', cat: 'texture', midi: 48, dur: 1.2, oneShot: false, desc: '时长可调的噪声 + 音调上升，做转场铺垫' },
    { id: 'drone', name: '太空氛围', en: 'Space Drone', cat: 'texture', midi: 48, dur: 1.5, oneShot: false, desc: '缓慢起伏的失谐锯齿铺底，科幻 / 悬疑氛围' },
    { id: 'wind', name: '环境风声', en: 'Ambient Wind', cat: 'texture', midi: 48, dur: 1.5, oneShot: false, desc: '带宽随机游走的噪声风声，可拉长做环境底噪' },
    { id: 'glitch', name: '数字故障', en: 'Glitch', cat: 'texture', midi: 60, dur: 0.4, oneShot: true, desc: '比特压碎 + 跳频 + 卡顿，故障 / 数据损坏音' },
    { id: 'bubble', name: '水泡', en: 'Bubbles', cat: 'texture', midi: 72, dur: 0.34, oneShot: true, desc: '连续上浮的圆润气泡，适合水下与治疗' },

    // ── 打击乐 ──────────────────────────────────────────────────
    { id: 'kick', name: '电子底鼓', en: 'Kick', cat: 'perc', midi: 36, dur: 0.4, oneShot: true, desc: '下潜有力的 808 风格底鼓' },
    { id: 'snare', name: '电子军鼓', en: 'Snare', cat: 'perc', midi: 48, dur: 0.24, oneShot: true, desc: '噪声与鼓腔结合，紧凑的电子军鼓' },
    { id: 'hat', name: '踩镲', en: 'Hi-Hat', cat: 'perc', midi: 60, dur: 0.09, oneShot: true, desc: '高频噪声踩镲，关闭式短音' },
    { id: 'clap', name: '拍手', en: 'Clap', cat: 'perc', midi: 60, dur: 0.3, oneShot: true, desc: '多次噪声拍击叠加的电子拍手' },
    { id: 'tom', name: '电子嗵鼓', en: 'Tom', cat: 'perc', midi: 45, dur: 0.35, oneShot: true, desc: '圆润下潜的合成嗵鼓，可调音高' },
    { id: 'metal_impact', name: '金属撞击', en: 'Metal Hit', cat: 'perc', midi: 60, dur: 0.75, oneShot: true, desc: '非谐波泛音群，铁器 / 机械撞击声' }
  ];

  // 原有音色迁移到新分类（音色 id 保持不变，旧工程文件仍可正常打开）
  const RECAT = {
    whoosh: 'combat', explosion: 'combat', impact: 'combat', metal_impact: 'combat',
    teleport: 'magic', magic: 'magic', shield: 'magic',
    coin: 'reward', powerup: 'reward', pickup: 'reward',
    blip: 'ui', confirm: 'ui', error: 'ui',
    jump: 'move',
    laser: 'sci', zap: 'sci', glitch: 'sci',
    wind: 'nature', bubble: 'nature',
    riser: 'texture', drone: 'texture'
  };
  INSTRUMENTS.forEach(function (m) { if (RECAT[m.id]) m.cat = RECAT[m.id]; });

  const MAP = {};
  INSTRUMENTS.forEach(function (m) { MAP[m.id] = m; });
  function registerPresets(list) {
    list.forEach(function (m) {
      if (MAP[m.id]) return;
      INSTRUMENTS.push(m);
      MAP[m.id] = m;
    });
  }

  /* ------------------------------------------------------------------ *
   * 基础 DSP
   * ------------------------------------------------------------------ */
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function midiToFreq(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function framesFor(seconds, sr) { return Math.max(1, Math.ceil(seconds * sr)); }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  // PolyBLEP 抗混叠锯齿 / 方波 / 脉冲波
  function blep(t, dt) {
    if (t < dt) { t = t / dt; return t + t - t * t - 1; }
    if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
    return 0;
  }
  function sawOsc(ph, inc) { return 2 * ph - 1 - blep(ph, inc); }
  function sqOsc(ph, inc) {
    let v = ph < 0.5 ? 1 : -1;
    v += blep(ph, inc);
    let t = ph + 0.5; if (t >= 1) t -= 1;
    v -= blep(t, inc);
    return v;
  }
  function pulseOsc(ph, inc, w) {
    let v = ph < w ? 1 : -1;
    v += blep(ph, inc);
    let t = ph - w; if (t < 0) t += 1;
    v -= blep(t, inc);
    return v;
  }
  function triOsc(ph) { return 1 - 4 * Math.abs(ph - 0.5); }
  function wrap01(ph) { return ph - Math.floor(ph); }

  // TPT State Variable Filter
  function makeSVF(sr) { return { sr: sr, ic1: 0, ic2: 0 }; }
  const LP = 0, BP = 1, HP = 2;
  function svf(s, x, fc, q, mode) {
    fc = clamp(fc, 18, s.sr * 0.45);
    const g = Math.tan(Math.PI * fc / s.sr);
    const k = 1 / Math.max(0.3, q);
    const a1 = 1 / (1 + g * (g + k));
    const a2 = g * a1;
    const a3 = g * a2;
    const v3 = x - s.ic2;
    const v1 = a1 * s.ic1 + a2 * v3;
    const v2 = s.ic2 + a2 * s.ic1 + a3 * v3;
    s.ic1 = 2 * v1 - s.ic1;
    s.ic2 = 2 * v2 - s.ic2;
    if (mode === LP) return v2;
    if (mode === BP) return v1;
    return x - k * v1 - v2;
  }

  // ADSR 近似：指数衰减到持续电平，gate 结束后指数释放
  function envAd(t, a, d, s, gate, r) {
    let e;
    if (t < a) e = t / Math.max(a, 1e-5);
    else e = s + (1 - s) * Math.exp(-(t - a) / Math.max(d, 1e-4));
    if (t > gate) e *= Math.exp(-(t - gate) / Math.max(r, 1e-4));
    return e;
  }

  function quantize(x, steps) { return Math.round(x * steps) / steps; }

  /* ------------------------------------------------------------------ *
   * 各音色合成函数：参数为 (基频, 门限时长, 采样率, MIDI 音高, 随机源)
   * ------------------------------------------------------------------ */
  const SYNTHS = {};

  SYNTHS.square_lead = function (f, gate, sr) {
    const total = gate + 0.14, n = framesFor(total, sr), out = new Float32Array(n);
    const flt = makeSVF(sr);
    let ph = 0, ph2 = 0.31;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const vib = t > 0.09 ? Math.sin(TAU * 5.6 * t) * 0.0045 * Math.min(1, (t - 0.09) * 10) : 0;
      const inc = f * (1 + vib) / sr;
      ph = wrap01(ph + inc);
      const inc2 = inc * 1.004; ph2 = wrap01(ph2 + inc2);
      const v = pulseOsc(ph, inc, 0.5) * 0.65 + pulseOsc(ph2, inc2, 0.32) * 0.22;
      const y = svf(flt, v, 1300 + 4200 * Math.exp(-t * 4.2), 1.4, LP);
      out[i] = y * envAd(t, 0.004, 0.16, 0.72, gate, 0.085) * 0.82;
    }
    return out;
  };

  SYNTHS.saw_lead = function (f, gate, sr) {
    const total = gate + 0.15, n = framesFor(total, sr), out = new Float32Array(n);
    const flt = makeSVF(sr);
    let p1 = 0, p2 = 0.37;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const vib = t > 0.12 ? Math.sin(TAU * 5.2 * t) * 0.003 * Math.min(1, (t - 0.12) * 8) : 0;
      const inc1 = f * (1 + vib) * 0.996 / sr, inc2 = f * (1 + vib) * 1.006 / sr;
      p1 = wrap01(p1 + inc1); p2 = wrap01(p2 + inc2);
      const v = sawOsc(p1, inc1) * 0.55 + sawOsc(p2, inc2) * 0.45 + Math.sin(TAU * f * 0.5 * t) * 0.14;
      const cut = 480 + 4200 * Math.exp(-t * 5.5) + 180;
      const y = svf(flt, v, cut, 2.2, LP);
      out[i] = Math.tanh(y * 1.15) * envAd(t, 0.006, 0.18, 0.68, gate, 0.11) * 0.62;
    }
    return out;
  };

  SYNTHS.pulse_pluck = function (f, gate, sr) {
    const total = gate + 0.14, n = framesFor(total, sr), out = new Float32Array(n);
    const flt = makeSVF(sr);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const inc = f / sr; ph = wrap01(ph + inc);
      const w = 0.22 + 0.16 * Math.exp(-t * 16);
      const v = pulseOsc(ph, inc, w) * 0.82 + Math.sin(TAU * f * 0.5 * t) * 0.18;
      const y = svf(flt, v, 520 + 5200 * Math.exp(-t * 16), 3.2, LP);
      let e = Math.min(1, t / 0.002) * (0.14 + 0.86 * Math.exp(-t * 10.5));
      if (t > gate) e *= Math.exp(-(t - gate) / 0.055);
      out[i] = y * e * 0.78;
    }
    return out;
  };

  SYNTHS.fm_bell = function (f, gate, sr) {
    const total = gate + 0.32, n = framesFor(total, sr), out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const idx = 3.2 * Math.exp(-t * 3.0) + 0.35 * Math.exp(-t * 0.8);
      const mod = Math.sin(TAU * f * 3.5 * t);
      const c1 = Math.sin(TAU * f * t + idx * mod);
      const c2 = Math.sin(TAU * f * 2.01 * t + 1.4 * Math.exp(-t * 5) * Math.sin(TAU * f * 3.5 * 1.3 * t)) * 0.28 * Math.exp(-t * 3.2);
      const c3 = Math.sin(TAU * f * 4.08 * t) * 0.11 * Math.exp(-t * 7);
      let amp = Math.min(1, t / 0.003) * Math.exp(-t * 2.4);
      if (t > gate) amp *= Math.exp(-(t - gate) / 0.16);
      out[i] = (c1 * 0.68 + c2 + c3) * amp * 0.64;
    }
    return out;
  };

  SYNTHS.synth_brass = function (f, gate, sr) {
    const total = gate + 0.17, n = framesFor(total, sr), out = new Float32Array(n);
    const flt = makeSVF(sr);
    let p1 = 0, p2 = 0.4, p3 = 0.15;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const vib = t > 0.16 ? Math.sin(TAU * 5 * t) * 0.003 * Math.min(1, (t - 0.16) * 8) : 0;
      const i1 = f * (1 + vib) * 0.996 / sr, i2 = f * (1 + vib) * 1.005 / sr, i3 = f * (1 + vib) / sr;
      p1 = wrap01(p1 + i1); p2 = wrap01(p2 + i2); p3 = wrap01(p3 + i3);
      const raw = sawOsc(p1, i1) * 0.42 + sawOsc(p2, i2) * 0.42 + pulseOsc(p3, i3, 0.42) * 0.25;
      const cut = 160 + 3000 * (1 - Math.exp(-t * 11)) * Math.exp(-t * 1.2) + 160 * Math.exp(-t * 0.8);
      const y = svf(flt, raw, cut, 1.6, LP);
      out[i] = y * envAd(t, 0.045, 0.22, 0.78, gate, 0.1) * 0.72;
    }
    return out;
  };

  SYNTHS.sub_bass = function (f, gate, sr) {
    const total = gate + 0.13, n = framesFor(total, sr), out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const e = envAd(t, 0.005, 0.28, 0.78, gate, 0.1);
      const base = Math.sin(TAU * f * t) * 0.82 + Math.sin(TAU * f * 0.5 * t) * 0.25 + Math.sin(TAU * f * 2 * t) * 0.1 * Math.exp(-t * 3);
      out[i] = Math.tanh(base * e * 1.2) * 0.8;
    }
    return out;
  };

  SYNTHS.acid_bass = function (f, gate, sr) {
    const total = gate + 0.1, n = framesFor(total, sr), out = new Float32Array(n);
    const flt = makeSVF(sr);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const inc = f / sr; ph = wrap01(ph + inc);
      const raw = sawOsc(ph, inc) * 0.8 + pulseOsc(ph, inc, 0.5) * 0.22;
      const cut = 140 + 2800 * Math.exp(-t * 11) + 180 * Math.exp(-t * 2);
      const y = svf(flt, raw, cut, 7.2, LP);
      out[i] = Math.tanh(y * 2.4) * envAd(t, 0.002, 0.16, 0.35, gate, 0.055) * 0.48;
    }
    return out;
  };

  SYNTHS.chip_triangle = function (f, gate, sr) {
    const total = gate + 0.055, n = framesFor(total, sr), out = new Float32Array(n);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const inc = f / sr; ph = wrap01(ph + inc);
      const tri = quantize(triOsc(ph), 7);
      const sub = Math.sin(TAU * f * 0.5 * t) * 0.26;
      let e = Math.min(1, t / 0.002);
      if (t > gate) e *= Math.exp(-(t - gate) / 0.03);
      out[i] = (tri * 0.7 + sub) * e * 0.72;
    }
    return out;
  };

  SYNTHS.reese_bass = function (f, gate, sr) {
    const total = gate + 0.17, n = framesFor(total, sr), out = new Float32Array(n);
    const flt = makeSVF(sr);
    let p1 = 0, p2 = 0.33, p3 = 0.61, p4 = 0.2;
    const r = f / sr;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const i1 = r * 0.991, i2 = r * 1.0, i3 = r * 1.008, i4 = r * 1.5 * 0.998;
      p1 = wrap01(p1 + i1); p2 = wrap01(p2 + i2); p3 = wrap01(p3 + i3); p4 = wrap01(p4 + i4);
      const raw = (sawOsc(p1, i1) + sawOsc(p2, i2) + sawOsc(p3, i3)) * 0.3 + sawOsc(p4, i4) * 0.12 + Math.sin(TAU * f * 0.5 * t) * 0.28;
      const cut = 200 + 650 * Math.exp(-t * 2.2) + 140 * (1 - Math.exp(-t * 8));
      const y = svf(flt, raw, cut, 1.3, LP);
      out[i] = Math.tanh((y + Math.sin(TAU * f * 0.5 * t) * 0.25) * envAd(t, 0.025, 0.35, 0.82, gate, 0.12) * 1.6) * 0.5;
    }
    return out;
  };

  SYNTHS.chip_square = function (f, gate, sr) {
    const total = gate + 0.045, n = framesFor(total, sr), out = new Float32Array(n);
    let ph = 0, ph2 = 0.25;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const vib = t > 0.12 ? Math.sin(TAU * 6 * t) * 0.0035 * Math.min(1, (t - 0.12) * 8) : 0;
      const inc = f * (1 + vib) / sr;
      ph = wrap01(ph + inc); ph2 = wrap01(ph2 + inc * 0.5);
      let v = (ph < 0.5 ? 0.75 : -0.75) + (ph2 < 0.5 ? 0.18 : -0.18);
      v = quantize(v, 7.5);
      out[i] = v * envAd(t, 0.0015, 0.06, 0.86, gate, 0.022) * 0.62;
    }
    return out;
  };

  SYNTHS.chip_pulse25 = function (f, gate, sr) {
    const total = gate + 0.045, n = framesFor(total, sr), out = new Float32Array(n);
    let ph = 0, ph2 = 0.1;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const inc = f / sr;
      ph = wrap01(ph + inc); ph2 = wrap01(ph2 + inc * 0.5);
      let v = (ph < 0.25 ? 0.72 : -0.72) + (ph2 < 0.5 ? 0.2 : -0.2);
      v = quantize(v, 7.5);
      out[i] = v * envAd(t, 0.0015, 0.05, 0.88, gate, 0.022) * 0.62;
    }
    return out;
  };

  SYNTHS.chip_arp = function (f, gate, sr, midi) {
    const seq = [0, 4, 7, 12, 16, 19, 24];
    const step = 0.065, count = seq.length;
    const total = count * step + 0.18, n = framesFor(total, sr), out = new Float32Array(n);
    let ph = 0, ph2 = 0.2, prev = -1;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const idx = Math.min(count - 1, Math.floor(t / step));
      const lt = t - idx * step;
      if (idx !== prev) { prev = idx; ph = 0; ph2 = 0.2; }
      const inc = clamp(midiToFreq(midi + seq[idx]) / sr, 0, 0.45);
      ph = wrap01(ph + inc); ph2 = wrap01(ph2 + inc);
      let v = (ph < 0.25 ? 0.7 : -0.7) * 0.8 + (ph2 < 0.5 ? 0.3 : -0.3) * 0.25;
      v = quantize(v, 7.5);
      const e = Math.min(1, lt / 0.002) * Math.exp(-lt * (idx === count - 1 ? 5.5 : 9));
      out[i] = v * e * 0.62;
    }
    return out;
  };

  SYNTHS.chip_noise = function (f, gate, sr) {
    const total = gate + 0.035, n = framesFor(total, sr), out = new Float32Array(n);
    const rate = clamp(f * 12, 900, 14000);
    let ph = 0, hold = 1;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      ph += rate / sr;
      if (ph >= 1) { ph -= Math.floor(ph); hold = rngStep(i) < 0.5 ? -1 : 1; }
      const tone = (Math.sin(TAU * f * 0.5 * t) > 0 ? 1 : -1) * 0.24;
      let e = Math.min(1, t / 0.002) * Math.exp(-t * 15);
      if (t > gate) e *= Math.exp(-(t - gate) / 0.02);
      out[i] = quantize((hold * 0.76 + tone) * e, 7.5) * 0.62;
    }
    return out;
  };
  // 芯片噪声的确定性伪随机（不依赖 rng 调用次数）
  function rngStep(i) {
    let x = (i * 2654435761) >>> 0;
    x ^= x >>> 15; x = Math.imul(x, 2246822519); x ^= x >>> 13;
    return (x >>> 0) / 4294967296;
  }

  SYNTHS.laser = function (f, gate, sr, midi, rng) {
    const total = gate + 0.11, n = framesFor(total, sr), out = new Float32Array(n);
    const flt = makeSVF(sr);
    let ph = 0, ph2 = 0.25;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const fv = f * (0.42 + 2.2 * Math.exp(-t * 12));
      const inc = clamp(fv / sr, 0, 0.45);
      ph = wrap01(ph + inc);
      const inc2 = clamp(inc * 1.498, 0, 0.46); ph2 = wrap01(ph2 + inc2);
      const v = pulseOsc(ph, inc, 0.32) * 0.62 + sawOsc(ph2, inc2) * 0.36;
      const y = svf(flt, v, 500 + 5200 * Math.exp(-t * 7), 3.0, LP);
      let e = Math.min(1, t / 0.002) * Math.exp(-t * 6.8);
      if (t > gate) e *= Math.exp(-(t - gate) / 0.025);
      const nz = (rng() * 2 - 1) * Math.exp(-t * 45) * 0.065;
      out[i] = Math.tanh(y * 1.7) * e * 0.62 + nz;
    }
    return out;
  };

  SYNTHS.zap = function (f, gate, sr, midi, rng) {
    const total = gate + 0.08, n = framesFor(total, sr), out = new Float32Array(n);
    const flt = makeSVF(sr);
    const mults = [2.4, 1.7, 1.15, 0.8, 1.35, 0.65, 0.95, 0.5, 0.75, 0.4];
    const stepDur = 0.015;
    let curStep = -1, ph = 0, inc = 0.1, on = true, ring = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const st = Math.floor(t / stepDur);
      if (st !== curStep) {
        curStep = st;
        inc = clamp(f * mults[st % mults.length] * (0.94 + rng() * 0.12) / sr, 0, 0.45);
        on = rng() > 0.16;
        ph = 0; ring = Math.floor(rng() * 4) + 1;
      }
      ph = wrap01(ph + inc);
      let v = on ? Math.sin(TAU * ph + 1.8 * Math.sin(TAU * t * 173 * (1 + ring * 0.1))) * 0.9 : Math.sin(TAU * ph) * 0.12;
      v += (rng() * 2 - 1) * 0.08;
      v = quantize(v, 3);
      let e = Math.min(1, t / 0.0015) * Math.exp(-t * 6.2);
      if (t > gate) e *= Math.exp(-(t - gate) / 0.015);
      out[i] = svf(flt, v, 3600, 1.0, LP) * e * 0.66;
    }
    return out;
  };

  SYNTHS.jump = function (f, gate, sr) {
    const total = gate + 0.065, n = framesFor(total, sr), out = new Float32Array(n);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const fv = f * (1 + 1.35 * (1 - Math.exp(-t * 22)));
      ph = wrap01(ph + clamp(fv / sr, 0, 0.45));
      let v = quantize(ph < 0.5 ? 0.75 : -0.75, 7.5);
      v += quantize(ph * 2 < 0.5 ? 0.15 : -0.15, 7.5) * 0.2;
      let e = Math.min(1, t / 0.003);
      if (t < gate) e *= 0.35 + 0.65 * Math.exp(-t * 4.5);
      else e *= Math.exp(-(t - gate) / 0.035);
      out[i] = v * e * 0.58;
    }
    return out;
  };

  SYNTHS.coin = function (f, gate, sr) {
    const total = gate + 0.04, n = framesFor(total, sr), out = new Float32Array(n);
    const f0 = f * 2, switchAt = 0.075;
    let ph = 0, prevStage = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const stage = t < switchAt ? 0 : 1;
      if (stage !== prevStage) { prevStage = stage; ph = 0; }
      const fv = stage === 0 ? f0 : f0 * 1.335;
      ph = wrap01(ph + clamp(fv / sr, 0, 0.45));
      let v = quantize(ph < 0.25 ? 0.72 : -0.72, 7.5);
      v += Math.sin(TAU * ph * 2) * 0.14;
      let e;
      if (stage === 0) e = Math.min(1, t / 0.0015) * 0.82;
      else e = Math.min(1, (t - switchAt) / 0.0015) * Math.exp(-(t - switchAt) * 5.6);
      out[i] = (v * e + Math.sin(TAU * fv * t) * e * 0.12) * 0.55;
    }
    return out;
  };

  SYNTHS.powerup = function (f, gate, sr, midi) {
    const seq = [0, 3, 7, 10, 12, 15, 19, 24];
    const step = 0.062, count = seq.length, total = count * step + 0.18;
    const n = framesFor(total, sr), out = new Float32Array(n);
    let ph = 0, ph2 = 0.2, prev = -1;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const idx = Math.min(count - 1, Math.floor(t / step));
      const lt = t - idx * step;
      if (idx !== prev) { prev = idx; ph = 0; ph2 = 0.2; }
      const inc = clamp(midiToFreq(midi + seq[idx]) / sr, 0, 0.45);
      ph = wrap01(ph + inc); ph2 = wrap01(ph2 + inc * 1.5);
      let v = quantize(ph < 0.5 ? 0.72 : -0.72, 7.5) * 0.72 + quantize(ph2 < 0.25 ? 0.3 : -0.3, 7.5) * 0.26;
      let e = Math.min(1, lt / 0.0025) * Math.exp(-lt * (idx === count - 1 ? 3.8 : 8));
      v += Math.sin(TAU * midiToFreq(midi + seq[idx] + 12) * lt) * 0.12 * e;
      out[i] = v * e * 0.62;
    }
    return out;
  };

  SYNTHS.pickup = function (f, gate, sr, midi, rng) {
    const total = gate + 0.07, n = framesFor(total, sr), out = new Float32Array(n);
    let p1 = 0, p2 = 0.1;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const glide = 1 + 0.55 * (1 - Math.exp(-t * 28));
      p1 = wrap01(p1 + clamp(f * glide / sr, 0, 0.45));
      p2 = wrap01(p2 + clamp(f * 2.1 / sr, 0, 0.45));
      const v1 = (Math.sin(TAU * p1) * 0.72 + triOsc(p1) * 0.23) * Math.min(1, t / 0.002) * Math.exp(-t * 14);
      let v2 = 0;
      if (t > 0.065) {
        const lt = t - 0.065;
        v2 = Math.sin(TAU * p2) * 0.26 * Math.min(1, lt / 0.002) * Math.exp(-lt * 16);
      }
      const click = (rng() * 2 - 1) * Math.exp(-t * 180) * 0.12;
      out[i] = (v1 + v2 + click) * 0.64;
    }
    return out;
  };

  SYNTHS.blip = function (f, gate, sr, midi, rng) {
    const total = gate + 0.035, n = framesFor(total, sr), out = new Float32Array(n);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const fv = f * (1.04 - 0.24 * Math.min(1, t / 0.035));
      ph = wrap01(ph + clamp(fv / sr, 0, 0.45));
      const v = Math.sin(TAU * ph) * 0.84 + triOsc(ph) * 0.13;
      const e = Math.min(1, t / 0.0015) * Math.exp(-t * 48);
      const click = (rng() * 2 - 1) * Math.exp(-t * 420) * 0.16;
      out[i] = (v * e + click) * 0.64;
    }
    return out;
  };

  SYNTHS.confirm = function (f, gate, sr) {
    const total = gate + 0.05, n = framesFor(total, sr), out = new Float32Array(n);
    const offsets = [0, 0.11];
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      let sum = 0;
      for (let k = 0; k < 2; k++) {
        const lt = t - offsets[k];
        if (lt < 0 || lt > 0.36) continue;
        const fk = k === 0 ? f : f * 1.5;
        const e = Math.min(1, lt / 0.002) * Math.exp(-lt * 7.5) * (k === 0 ? 0.8 : 0.92);
        sum += (Math.sin(TAU * fk * lt) + 0.28 * Math.sin(TAU * fk * 2.005 * lt) + 0.1 * Math.sin(TAU * fk * 3.0 * lt)) * e;
      }
      out[i] = Math.tanh(sum) * 0.52;
    }
    return out;
  };

  SYNTHS.error = function (f, gate, sr) {
    const total = gate + 0.05, n = framesFor(total, sr), out = new Float32Array(n);
    const flt = makeSVF(sr);
    let ph = 0, ph2 = 0.1;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const second = t >= 0.17;
      const fv = second ? f * 0.84 : f;
      const lt = second ? t - 0.17 : t;
      const inc = clamp(fv / sr, 0, 0.45);
      ph = wrap01(ph + inc); ph2 = wrap01(ph2 + inc * 0.5);
      let v = quantize(ph < 0.5 ? 0.7 : -0.7, 7.5) * 0.7 + quantize(ph2 < 0.25 ? 0.3 : -0.3, 7.5) * 0.3;
      const e = Math.min(1, lt / 0.004) * Math.exp(-lt * 9);
      const y = svf(flt, v, 1100 + 700 * e, 1.1, LP);
      out[i] = y * e * 0.7;
    }
    return out;
  };

  SYNTHS.teleport = function (f, gate, sr, midi, rng) {
    const total = gate + 0.06, n = framesFor(total, sr), out = new Float32Array(n);
    const flt = makeSVF(sr), fltN = makeSVF(sr);
    const seq = [0, 7, 12, 16, 19, 24, 28];
    const starts = [0.52, 0.575, 0.63, 0.685, 0.74, 0.80, 0.86];
    const sparkDur = 0.34;
    let ph = 0, ph2 = 0.2;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      let v = 0;
      if (t < 0.64) {
        const u = Math.min(1, t / 0.58);
        const fv = f * (0.5 + 3.6 * u * u);
        const inc = clamp(fv / sr, 0, 0.45);
        ph = wrap01(ph + inc);
        const inc2 = clamp(inc * 1.5, 0, 0.46); ph2 = wrap01(ph2 + inc2);
        const raw = sawOsc(ph, inc) * 0.5 + pulseOsc(ph2, inc2, 0.35) * 0.35;
        const y = svf(flt, raw, 300 + 4800 * u * u, 2.4, LP);
        const trem = 0.78 + 0.22 * Math.sin(TAU * 34 * t);
        const ae = Math.min(1, t / 0.25) * Math.pow(u, 1.6) * (t < 0.58 ? 1 : Math.max(0, 1 - (t - 0.58) / 0.05));
        v += y * trem * ae * 0.58;
      }
      if (t < 0.74) {
        const u = Math.min(1, t / 0.58);
        const fc = 450 + 5200 * u * u;
        const y = svf(fltN, rng() * 2 - 1, fc, 2.2, BP);
        const ne = Math.min(1, t / 0.2) * Math.pow(u, 1.8) * (t < 0.58 ? 1 : Math.max(0, 1 - (t - 0.58) / 0.14));
        v += y * ne * 0.5;
      }
      const subT = t - 0.54;
      if (subT > 0 && subT < 0.4) {
        v += Math.sin(TAU * f * 0.5 * subT + 0.8 * Math.exp(-subT * 12)) * Math.exp(-subT * 9) * Math.min(1, subT / 0.003) * 0.45;
      }
      for (let k = 0; k < seq.length; k++) {
        const lt = t - starts[k];
        if (lt > 0 && lt < sparkDur) {
          const fk = midiToFreq(midi + seq[k]);
          const idx = 1.6 * Math.exp(-lt * 8) + 0.3;
          const s = Math.sin(TAU * fk * lt + idx * Math.sin(TAU * fk * 2.0 * lt));
          v += s * Math.min(1, lt / 0.004) * Math.exp(-lt * 7.5) * 0.22;
        }
      }
      out[i] = Math.tanh(v * 1.1) * 0.8;
    }
    return out;
  };

  SYNTHS.magic = function (f, gate, sr, midi, rng) {
    const total = gate + 0.06, n = framesFor(total, sr), out = new Float32Array(n);
    const ratios = [2, 2.5, 3, 4, 5, 6, 8];
    const events = [];
    for (let k = 0; k < 12; k++) {
      events.push({
        start: rng() * 0.42,
        freq: f * ratios[Math.floor(rng() * ratios.length)] * (0.97 + rng() * 0.06),
        decay: 6 + rng() * 5,
        amp: 0.16 + rng() * 0.12
      });
    }
    const flt = makeSVF(sr);
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      let v = Math.sin(TAU * f * t + 1.2 * Math.exp(-t * 2.2) * Math.sin(TAU * f * 2.01 * t)) * 0.25 * Math.exp(-t * 2.8) * Math.min(1, t / 0.03);
      for (let k = 0; k < events.length; k++) {
        const ev = events[k];
        const lt = t - ev.start;
        if (lt > 0 && lt < 0.45) {
          const idx = 1.4 * Math.exp(-lt * 9);
          const s = Math.sin(TAU * ev.freq * lt + idx * Math.sin(TAU * ev.freq * 2.01 * lt));
          v += s * Math.min(1, lt / 0.003) * Math.exp(-lt * ev.decay) * ev.amp;
        }
      }
      const air = svf(flt, rng() * 2 - 1, 6800, 0.8, HP) * 0.07 * Math.exp(-t * 4) * Math.min(1, t / 0.02);
      out[i] = Math.tanh((v + air) * 1.0) * 0.8;
    }
    return out;
  };

  SYNTHS.shield = function (f, gate, sr, midi, rng) {
    const total = gate + 0.22, n = framesFor(total, sr), out = new Float32Array(n);
    const bp = makeSVF(sr), lp = makeSVF(sr);
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const u = Math.min(1, t / gate);
      let att;
      if (u < 0.28) att = Math.sin(u / 0.28 * Math.PI * 0.5);
      else att = Math.exp(-(u - 0.28) * 2.6);
      if (t > gate) att *= Math.exp(-(t - gate) / 0.07);
      const hum = (Math.sin(TAU * f * 0.5 * t) * 0.35 + Math.sin(TAU * f * t) * 0.26 + Math.sin(TAU * f * 1.5 * t) * 0.2) * att * (0.8 + 0.2 * Math.sin(TAU * 8 * t));
      const fc = 320 + 2600 * Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.05)), 1.4) + 180 * Math.sin(TAU * 11 * t);
      const nEnv = Math.pow(att, 1.3) * (0.74 + 0.26 * Math.sin(TAU * 13 * t));
      const air = svf(bp, rng() * 2 - 1, Math.max(150, fc), 2.4, BP) * nEnv * 0.78;
      const y = svf(lp, hum + air, 2400 + 2000 * u, 1.1, LP);
      out[i] = Math.tanh(y * 1.15) * 0.64;
    }
    return out;
  };

  SYNTHS.whoosh = function (f, gate, sr, midi, rng) {
    const total = gate + 0.05, n = framesFor(total, sr), out = new Float32Array(n);
    const bp1 = makeSVF(sr), bp2 = makeSVF(sr), lp = makeSVF(sr);
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const u = clamp(t / gate, 0, 1);
      const bell = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.85)), 2);
      const fc = 280 + 2900 * bell;
      const nz = rng() * 2 - 1;
      const a = svf(bp1, nz, Math.max(100, fc), 1.7, BP);
      const b = svf(bp2, nz, Math.max(140, fc * 2.1), 2.8, BP);
      const c = svf(lp, nz, Math.max(80, fc * 0.35), 0.8, LP);
      const amp = Math.pow(bell, 0.75) * Math.sin(Math.PI * Math.min(1, u * 1.02));
      out[i] = (a * 0.78 + b * 0.3 + c * 0.36) * amp * 0.95;
    }
    return out;
  };

  SYNTHS.explosion = function (f, gate, sr, midi, rng) {
    const total = gate + 0.28, n = framesFor(total, sr), out = new Float32Array(n);
    const fltLp = makeSVF(sr), fltHp = makeSVF(sr);
    const pf = f / midiToFreq(48);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const subF = pf * (36 + 125 * Math.exp(-t * 15));
      ph = wrap01(ph + subF / sr);
      const sub = Math.sin(TAU * ph) * (0.65 * Math.exp(-t * 3.2) + 0.2 * Math.exp(-t * 18));
      const cutoff = 110 + 3200 * Math.exp(-t * 6.5) + pf * 55;
      const nz = rng() * 2 - 1;
      const body = svf(fltLp, nz, cutoff, 0.75, LP);
      let nEnv = Math.min(1, t / 0.004) * (0.72 * Math.exp(-t * 3.0) + 0.35 * Math.exp(-t * 15));
      if (t > gate) nEnv *= Math.exp(-(t - gate) / 0.08);
      const crack = svf(fltHp, rng() * 2 - 1, 1900, 0.8, HP) * Math.exp(-t * 28) * 0.3;
      const v = body * nEnv * 1.25 + sub * 0.9 + crack;
      out[i] = Math.tanh(v * 1.45) * 0.74;
    }
    return out;
  };

  SYNTHS.impact = function (f, gate, sr, midi, rng) {
    const total = gate + 0.12, n = framesFor(total, sr), out = new Float32Array(n);
    const flt = makeSVF(sr), bp = makeSVF(sr);
    const pf = f / midiToFreq(48);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const subF = pf * (52 + 120 * Math.exp(-t * 26));
      ph = wrap01(ph + clamp(subF / sr, 0, 0.45));
      const body = Math.sin(TAU * ph) * Math.exp(-t * 8.5) + 0.25 * Math.sin(TAU * ph * 2) * Math.exp(-t * 16);
      const click = svf(flt, rng() * 2 - 1, 800, 0.8, LP) * Math.exp(-t * 70) * 0.45;
      const air = svf(bp, rng() * 2 - 1, 1800, 2.0, BP) * Math.exp(-t * 20) * 0.25;
      const v = (body * 1.15 + click + air) * Math.min(1, t / 0.001);
      out[i] = Math.tanh(v * 1.35) * 0.72;
    }
    return out;
  };

  SYNTHS.riser = function (f, gate, sr, midi, rng) {
    const total = gate + 0.22, n = framesFor(total, sr), out = new Float32Array(n);
    const bp = makeSVF(sr), hp = makeSVF(sr), lp = makeSVF(sr);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const u = clamp(t / gate, 0, 1);
      let rel = 1;
      if (t > gate) rel = Math.exp(-(t - gate) / 0.045);
      const fc = 220 * Math.pow(2, 4.6 * u);
      const nz = rng() * 2 - 1;
      const noise = svf(bp, nz, fc, 2.0, BP) * 0.8 + svf(hp, nz, 5000, 0.7, HP) * 0.2 * u;
      const fv = f * Math.pow(2, 2 * u);
      const inc = clamp(fv / sr, 0, 0.45);
      ph = wrap01(ph + inc);
      const tone = svf(lp, sawOsc(ph, inc), 600 + 2800 * u * u, 2.0, LP);
      const amp = Math.pow(u, 1.7) * 0.8 + 0.05;
      const trem = 0.82 + 0.18 * Math.sin(TAU * (4 + 10 * u) * t);
      out[i] = Math.tanh((noise * 0.8 + tone * 0.5) * amp * trem * 1.2) * 0.58 * rel;
    }
    return out;
  };

  SYNTHS.drone = function (f, gate, sr) {
    const total = gate + 0.5, n = framesFor(total, sr), out = new Float32Array(n);
    const flt = makeSVF(sr);
    let p1 = 0, p2 = 0.3, p3 = 0.6, p4 = 0.15;
    const r = f / sr;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const i1 = r * 0.992, i2 = r, i3 = r * 1.007, i4 = r * 1.496 * 0.997;
      p1 = wrap01(p1 + i1); p2 = wrap01(p2 + i2); p3 = wrap01(p3 + i3); p4 = wrap01(p4 + i4);
      const raw = sawOsc(p1, i1) * 0.34 + sawOsc(p2, i2) * 0.34 + sawOsc(p3, i3) * 0.34 + triOsc(p4) * 0.32;
      const cut = 550 + 420 * Math.sin(TAU * 0.13 * t + 0.4) + 180 * Math.sin(TAU * 0.31 * t);
      const y = svf(flt, raw * 0.62 + Math.sin(TAU * f * 0.5 * t) * 0.22, Math.max(120, cut), 0.9, LP);
      let env = Math.min(1, t / 0.18);
      if (t > gate) env *= Math.exp(-(t - gate) / 0.24);
      const lfo = 0.78 + 0.22 * Math.sin(TAU * 0.27 * t);
      out[i] = y * env * lfo * 0.72;
    }
    return out;
  };

  SYNTHS.wind = function (f, gate, sr, midi, rng) {
    const total = gate + 0.38, n = framesFor(total, sr), out = new Float32Array(n);
    const bp1 = makeSVF(sr), bp2 = makeSVF(sr), lp = makeSVF(sr);
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const nz = rng() * 2 - 1;
      const center = 520 + 260 * Math.sin(TAU * 0.19 * t) + 140 * Math.sin(TAU * 0.53 * t + 1.2);
      const a = svf(bp1, nz, center, 1.3, BP);
      const b = svf(bp2, nz, center * 1.9 + 80, 3.2, BP);
      const c = svf(lp, nz, center * 0.6, 0.7, LP);
      const lfo = 0.62 + 0.2 * Math.sin(TAU * 0.31 * t) + 0.12 * Math.sin(TAU * 0.77 * t + 1.7);
      let env = Math.min(1, t / 0.15);
      if (t > gate) env *= Math.exp(-(t - gate) / 0.24);
      out[i] = (a * 0.78 + b * 0.3 + c * 0.32) * lfo * env * 1.15;
    }
    return out;
  };

  SYNTHS.glitch = function (f, gate, sr, midi, rng) {
    const total = gate + 0.06, n = framesFor(total, sr), out = new Float32Array(n);
    const flt = makeSVF(sr);
    const stepDur = 0.016;
    const mults = [0.5, 1, 1.5, 2, 2.5, 3, 4];
    let cur = -1, ph = 0, inc = 0.1, mode = 0, hold = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const st = Math.floor(t / stepDur);
      const stepT = t - st * stepDur;
      if (st !== cur) {
        cur = st;
        inc = clamp(f * mults[Math.floor(rng() * mults.length)] * (0.98 + rng() * 0.04) / sr, 0.001, 0.45);
        mode = Math.floor(rng() * 4);
        hold = Math.floor(rng() * 7) - 3;
      }
      const open = (Math.floor(st / 3) % 2 === 0) || stepT < stepDur * 0.5;
      let v;
      if (mode === 0) { ph = wrap01(ph + inc); v = (ph < 0.5 ? 1 : -1) * 0.7; }
      else if (mode === 1) { ph = wrap01(ph + inc); v = sawOsc(ph, inc) * 0.65; }
      else if (mode === 2) { v = (hold / 4) * (Math.sin(TAU * t * 3500) >= 0 ? 1 : -1) * 0.65; }
      else { ph = wrap01(ph + inc); v = Math.sin(TAU * ph + 2.2 * Math.sin(TAU * t * 1200)) * 0.72; }
      v = open ? Math.round(v * 4) / 4 : 0;
      let e = Math.min(1, t / 0.001) * Math.exp(-t * 2.8);
      if (t > gate) e *= Math.exp(-(t - gate) / 0.02);
      out[i] = svf(flt, v, 5200, 1.2, LP) * e * 0.64;
    }
    return out;
  };

  SYNTHS.bubble = function (f, gate, sr) {
    const total = gate + 0.08, n = framesFor(total, sr), out = new Float32Array(n);
    const events = [{ t: 0, f: f }, { t: 0.075, f: f * 1.35 }, { t: 0.15, f: f * 1.75 }, { t: 0.225, f: f * 2.1 }];
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      let sum = 0;
      for (let k = 0; k < events.length; k++) {
        const lt = t - events[k].t;
        if (lt <= 0 || lt > 0.16) continue;
        const fv = events[k].f * (1 + 0.6 * Math.min(1, lt / 0.05));
        const s = Math.sin(TAU * fv * lt + 0.4 * Math.sin(TAU * fv * 2 * lt));
        sum += s * Math.min(1, lt / 0.002) * Math.exp(-lt * 26) * (k === 0 ? 1 : 0.72);
      }
      out[i] = sum * 0.6;
    }
    return out;
  };

  SYNTHS.kick = function (f, gate, sr, midi, rng) {
    const total = gate + 0.09, n = framesFor(total, sr), out = new Float32Array(n);
    const pf = f / midiToFreq(36);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const fv = pf * (45 + 125 * Math.exp(-t * 30));
      ph = wrap01(ph + clamp(fv / sr, 0, 0.45));
      const body = Math.sin(TAU * ph) * Math.exp(-t * 9.5);
      const click = (rng() * 2 - 1) * Math.exp(-t * 420) * 0.26 + Math.sin(TAU * 1700 * t) * Math.exp(-t * 260) * 0.2;
      const v = (body * 0.95 + click) * Math.min(1, t / 0.0008);
      out[i] = Math.tanh(v * 1.75) * 0.72;
    }
    return out;
  };

  SYNTHS.snare = function (f, gate, sr, midi, rng) {
    const total = gate + 0.06, n = framesFor(total, sr), out = new Float32Array(n);
    const fhp = makeSVF(sr), fbp = makeSVF(sr);
    const pf = f / midiToFreq(48);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const fv = pf * (150 + 95 * Math.exp(-t * 34));
      ph = wrap01(ph + clamp(fv / sr, 0, 0.45));
      const body = Math.sin(TAU * ph) * Math.exp(-t * 22) * 0.5;
      const nz = rng() * 2 - 1;
      const hp = svf(fhp, nz, 1100, 0.8, HP);
      const bp = svf(fbp, nz, 2400, 1.0, BP);
      const noise = (hp * 0.62 + bp * 0.5) * (Math.exp(-t * 17) * 0.78 + Math.exp(-t * 55) * 0.45);
      out[i] = Math.tanh((body + noise) * 1.25) * 0.62;
    }
    return out;
  };

  SYNTHS.hat = function (f, gate, sr, midi, rng) {
    const total = gate + 0.04, n = framesFor(total, sr), out = new Float32Array(n);
    const hp = makeSVF(sr);
    const cut = clamp(7000 * Math.pow(f / 440, 0.5), 4500, 11000);
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const nz = rng() * 2 - 1;
      const y = svf(hp, nz, cut, 0.9, HP);
      const metal = Math.sin(TAU * cut * 1.3 * t) * 0.22 * Math.exp(-t * 90);
      const e = Math.min(1, t / 0.0006) * Math.exp(-t * 58);
      out[i] = (y * 0.9 + metal) * e * 0.5;
    }
    return out;
  };

  SYNTHS.clap = function (f, gate, sr, midi, rng) {
    const total = gate + 0.07, n = framesFor(total, sr), out = new Float32Array(n);
    const bp = makeSVF(sr), hp = makeSVF(sr);
    const bursts = [0, 0.012, 0.024, 0.039];
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const nz = rng() * 2 - 1;
      let amp = 0;
      for (let k = 0; k < bursts.length; k++) {
        const lt = t - bursts[k];
        if (lt >= 0 && lt < 0.035) amp += Math.exp(-lt * 110);
      }
      if (t >= 0.039) amp += 0.78 * Math.exp(-(t - 0.039) * 17) * Math.min(1, (t - 0.039) / 0.006);
      amp = Math.min(amp, 1.0);
      const y = svf(bp, nz, 1250, 1.2, BP) * 0.85 + svf(hp, nz, 800, 0.7, HP) * 0.25;
      out[i] = Math.tanh(y * amp * 1.4) * 0.56;
    }
    return out;
  };

  SYNTHS.tom = function (f, gate, sr, midi, rng) {
    const total = gate + 0.07, n = framesFor(total, sr), out = new Float32Array(n);
    const flt = makeSVF(sr);
    const pf = f / midiToFreq(45);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const fv = pf * (92 + 95 * Math.exp(-t * 17));
      ph = wrap01(ph + clamp(fv / sr, 0, 0.45));
      const body = Math.sin(TAU * ph) * Math.exp(-t * 9) * Math.min(1, t / 0.0012);
      const nz = svf(flt, rng() * 2 - 1, 500, 0.8, LP) * Math.exp(-t * 70) * 0.35;
      out[i] = Math.tanh((body + nz) * 1.35) * 0.64;
    }
    return out;
  };

  SYNTHS.metal_impact = function (f, gate, sr, midi, rng) {
    const total = gate + 0.25, n = framesFor(total, sr), out = new Float32Array(n);
    const hp = makeSVF(sr);
    const ratios = [1, 2.76, 5.4, 8.93, 11.34, 14.2];
    const amps = [0.5, 0.32, 0.23, 0.15, 0.1, 0.06];
    const decs = [3.2, 4.2, 5.2, 6.5, 8, 10];
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      let sum = 0;
      for (let k = 0; k < ratios.length; k++) {
        const fk = f * ratios[k];
        if (fk > sr * 0.45) continue;
        sum += Math.sin(TAU * fk * t + 0.4 * Math.sin(TAU * fk * 0.5 * t)) * amps[k] * Math.exp(-t * decs[k]);
      }
      const noise = svf(hp, rng() * 2 - 1, 2600, 0.8, HP) * Math.exp(-t * 38) * 0.5;
      out[i] = (sum * 0.55 * Math.min(1, t / 0.0008) + noise * 0.35) * 0.8;
    }
    return out;
  };

  /* ------------------------------------------------------------------ *
   * 统一入口
   * ------------------------------------------------------------------ */
  /* ------------------------------------------------------------------ *
   * 分层音效渲染：sfx-presets.js 里的音效由若干「层」叠加而成
   *   tone  振荡器（w: s/saw/sq/tri/pl；f: 相对基频的倍率[起,止]；pt: 变调时间；c: 滤波截止[起,止]）
   *   nz    噪声（m: lp/bp/hp；c: 截止；rise: 渐强）
   *   fm    调频（r: 调制比；i: 调制指数[起,止]；id: 指数衰减时间）
   *   imp   脉冲串（fr: 点击频率Hz；n: 次数；g: 间隔s；j: 间隔抖动；nz: 噪声比例）
   *   arp   琶音（s: 半音序列；st: 步长s；nl: 每音长度s）
   *   ch    和弦（s: 半音序列）
   * 通用：off 起始秒 · len 时长秒 · v 层音量 · a 起音秒 · d 衰减时间常数
   * ------------------------------------------------------------------ */
  function layerEnv(L, t) {
    if (L.rise) { const u = Math.min(1, t / L.len); return u * u * u; }
    const a = L.a == null ? 0.002 : L.a;
    const d = L.d == null ? L.len / 3 : L.d;
    return Math.min(1, t / Math.max(a, 1e-4)) * Math.exp(-t / Math.max(d, 1e-4));
  }
  function layerTone(L, f, sr) {
    const n = Math.max(1, Math.round(L.len * sr)), out = new Float32Array(n);
    const r0 = L.f ? L.f[0] : 1, r1 = L.f && L.f.length > 1 ? L.f[1] : r0;
    const pt = L.pt || 0, vib = L.vib || null, q = L.q == null ? 0.9 : L.q;
    const flt = L.c ? makeSVF(sr) : null;
    const c0 = L.c ? L.c[0] : 1000, c1 = L.c && L.c.length > 1 ? L.c[1] : c0;
    const pw = L.pw == null ? 0.5 : L.pw;
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr, u = pt > 0 ? Math.min(1, t / pt) : 0;
      const rr = pt > 0 ? (L.lin ? r0 + (r1 - r0) * u : r0 * Math.pow(r1 / r0, u)) : r0;
      const fv = f * rr * (vib ? 1 + vib[0] * Math.sin(TAU * vib[1] * t) : 1);
      const inc = clamp(fv / sr, 0, 0.45);
      ph = wrap01(ph + inc);
      let x;
      if (L.w === 'saw') x = sawOsc(ph, inc);
      else if (L.w === 'sq') x = sqOsc(ph, inc);
      else if (L.w === 'tri') x = triOsc(ph);
      else if (L.w === 'pl') x = pulseOsc(ph, inc, pw);
      else x = Math.sin(TAU * ph);
      if (flt) x = svf(flt, x, c0 * Math.pow(c1 / c0, Math.min(1, t / L.len)), q, LP);
      out[i] = x * layerEnv(L, t);
    }
    return out;
  }
  function layerNoise(L, sr, rng) {
    const n = Math.max(1, Math.round(L.len * sr)), out = new Float32Array(n);
    const mode = { lp: LP, bp: BP, hp: HP }[L.m];
    const flt = mode === undefined ? null : makeSVF(sr);
    const c0 = L.c ? L.c[0] : 2000, c1 = L.c && L.c.length > 1 ? L.c[1] : c0;
    const q = L.q == null ? 1 : L.q;
    for (let i = 0; i < n; i++) {
      const x = rng() * 2 - 1;
      const y = flt ? svf(flt, x, c0 * Math.pow(c1 / c0, i / n), q, mode) : x;
      out[i] = y * layerEnv(L, i / sr);
    }
    return out;
  }
  function layerFM(L, f, sr) {
    const n = Math.max(1, Math.round(L.len * sr)), out = new Float32Array(n);
    const r = L.r || 2;
    const r0 = L.f ? L.f[0] : 1, r1 = L.f && L.f.length > 1 ? L.f[1] : r0;
    const pt = L.pt || 0;
    const i0 = L.i ? L.i[0] : 2, i1 = L.i && L.i.length > 1 ? L.i[1] : 0;
    const idt = Math.max(L.id == null ? L.len / 3 : L.id, 1e-4);
    let pc = 0, pm = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr, u = pt > 0 ? Math.min(1, t / pt) : 0;
      const rr = pt > 0 ? r0 + (r1 - r0) * u : r0;
      const fv = f * rr;
      pc = wrap01(pc + fv / sr);
      pm = wrap01(pm + fv * r / sr);
      const idx = i1 + (i0 - i1) * Math.exp(-t / idt);
      out[i] = Math.sin(TAU * pc + idx * Math.sin(TAU * pm)) * layerEnv(L, t);
    }
    return out;
  }
  function layerImp(L, sr, rng) {
    const n = Math.max(1, Math.round(L.len * sr)), out = new Float32Array(n);
    const cnt = L.n || 4, gap = L.g || 0.05, jit = L.j || 0, d = L.d || 0.01, nz = L.nz || 0;
    const fr = L.fr || 1000, span = Math.max(1, Math.round(d * 8 * sr));
    for (let k = 0; k < cnt; k++) {
      const st = k * gap * (1 + jit * (rng() * 2 - 1));
      const s0 = Math.max(0, Math.round(st * sr)), amp = 0.6 + 0.4 * rng();
      for (let m = 0; m < span && s0 + m < n; m++) {
        const tt = m / sr;
        out[s0 + m] += amp * Math.exp(-tt / d) * ((1 - nz) * Math.sin(TAU * fr * tt) + nz * (rng() * 2 - 1));
      }
    }
    return out;
  }
  function layerArp(L, f, sr, rng) {
    const steps = L.s || [0], st = L.st || 0.08, nl = L.nl || st * 2.2;
    const total = L.len || (steps.length - 1) * st + nl;
    const n = Math.max(1, Math.round(total * sr)), out = new Float32Array(n);
    const base = L.f ? L.f[0] : 1;
    steps.forEach(function (semi, k) {
      const note = layerTone({ w: L.w, f: [base * Math.pow(2, semi / 12)], a: L.a, d: L.d == null ? st * 1.2 : L.d, len: nl, c: L.c, q: L.q, vib: L.vib }, f, sr);
      const s0 = Math.round(k * st * sr);
      for (let i = 0; i < note.length && s0 + i < n; i++) out[s0 + i] += note[i];
    });
    return out;
  }
  function layerChord(L, f, sr) {
    const steps = L.s || [0], n = Math.max(1, Math.round(L.len * sr)), out = new Float32Array(n);
    const gain = 1.2 / steps.length;
    steps.forEach(function (semi) {
      const voice = layerTone({ w: L.w, f: [Math.pow(2, semi / 12)], a: L.a, d: L.d, len: L.len, c: L.c, q: L.q, vib: L.vib }, f, sr);
      for (let i = 0; i < n; i++) out[i] += voice[i] * gain;
    });
    return out;
  }
  function renderLayer(L, f, sr, rng) {
    if (L.t === 'tone') return layerTone(L, f, sr);
    if (L.t === 'nz') return layerNoise(L, sr, rng);
    if (L.t === 'fm') return layerFM(L, f, sr);
    if (L.t === 'imp') return layerImp(L, sr, rng);
    if (L.t === 'arp') return layerArp(L, f, sr, rng);
    if (L.t === 'ch') return layerChord(L, f, sr);
    return new Float32Array(0);
  }
  function renderLayers(layers, f, sr, rng) {
    const parts = layers.map(function (L) {
      return { seg: renderLayer(L, f, sr, rng), start: Math.round((L.off || 0) * sr), v: L.v == null ? 1 : L.v };
    });
    let n = 1;
    parts.forEach(function (p) { n = Math.max(n, p.start + p.seg.length); });
    const out = new Float32Array(n);
    parts.forEach(function (p) { for (let i = 0; i < p.seg.length; i++) out[p.start + i] += p.seg[i] * p.v; });
    let peak = 0;
    for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]));
    if (peak > 1e-6) { const g = 0.8 / peak; for (let i = 0; i < n; i++) out[i] *= g; }
    return out;
  }
  function layeredRenderer(layers) {
    return function (f, gate, sr, midi, rng) { return renderLayers(layers, f, sr, rng); };
  }

  function renderNote(id, midi, dur, vel, sr) {
    const meta = MAP[id];
    if (!meta) throw new Error('未知乐器：' + id + '（可用：' + Object.keys(SYNTHS).join(', ') + '）');
    const fn = SYNTHS[id] || (meta.layers ? layeredRenderer(meta.layers) : null);
    const rate = sr || SR;
    const gate = meta.oneShot ? meta.dur : clamp(Number(dur) || meta.dur, 0.03, 12);
    const m = clamp(midi == null || !Number.isFinite(Number(midi)) ? meta.midi : Number(midi), 0, 127);
    const v = clamp(vel == null ? 0.85 : Number(vel), 0, 1.5);
    const rng = mulberry32((hashStr(id) ^ Math.imul(Math.round(m * 131) + 17, 2654435761)) >>> 0);
    let out = fn(midiToFreq(m), gate, rate, m, rng);
    if (!(out instanceof Float32Array)) out = new Float32Array(out);
    // 清理异常值、峰值保护、尾部 4ms 收口
    let peak = 0;
    for (let i = 0; i < out.length; i++) {
      if (!Number.isFinite(out[i])) out[i] = 0;
      const a = Math.abs(out[i]);
      if (a > peak) peak = a;
    }
    if (peak > 0.97) {
      const g = 0.97 / peak;
      for (let i = 0; i < out.length; i++) out[i] *= g;
    }
    if (v !== 1) {
      for (let i = 0; i < out.length; i++) out[i] *= v;
    }
    const fade = Math.min(out.length, Math.max(1, Math.round(rate * 0.004)));
    for (let i = 0; i < fade; i++) out[out.length - 1 - i] *= i / fade;
    return out;
  }

  function noteDuration(id, dur) {
    const meta = MAP[id];
    if (!meta) return 0.3;
    return meta.oneShot ? meta.dur : clamp(Number(dur) || meta.dur, 0.03, 12);
  }

  return {
    INSTRUMENTS, CATEGORIES, MAP,
    renderNote, noteDuration, midiToFreq, clamp, registerPresets,
    _internals: { SYNTHS, mulberry32, envAd, svf, makeSVF }
  };
});
