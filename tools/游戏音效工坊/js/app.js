/*!
 * 声匠 · 游戏音效工坊 —— 界面与交互
 * 纯原生 JS，无第三方依赖；直接双击 index.html 即可运行（file:// 兼容）。
 */
(function () {
  'use strict';

  const A = window.SFXAudio;
  const Synth = window.SFXSynth;
  const SR = A.SR;
  const TRACK_H = 64;
  const MAX_HISTORY = 40;
  const LS_KEY = 'sfxforge.autosave.v1';
  const FONT_UI = '"Microsoft YaHei UI","PingFang SC","Noto Sans SC","Segoe UI",sans-serif';
  const FONT_MONO = '"Cascadia Mono","Consolas","SFMono-Regular",monospace';
  const CAT_ICON = { combat: 'i-sword', magic: 'i-spark', reward: 'i-gem', ui: 'i-cursor', move: 'i-run', sci: 'i-bolt', nature: 'i-leaf', texture: 'i-wind', perc: 'i-drum', synth: 'i-wave', bass: 'i-bass', chip: 'i-chip' };
  const USER_COLOR = '#78716c';
  const USER_PREFIX = 'user:';

  const THEME_LS_KEY = 'sfxforge.theme.v1';
  // 背景颜色主题：默认 white（纯白）；每个主题的 surface / text 等基础色由 applyTheme 写入 CSS 变量，
  // 同时 buildCanvasPalette 据此生成 Canvas 画布用色板，保证界面与画布一起换肤。
  const THEMES = [
    {
      id: 'white', name: '纯白', tag: '默认', mode: 'light',
      colors: { bg: '#edf1f6', surface: '#ffffff', canvas: '#fbfcfe', line: '#dde4ee', line2: '#c5d0df', text: '#172033', text2: '#435168', muted: '#627187', faint: '#8b98ab' }
    },
    {
      id: 'cream', name: '暖米白', tag: '', mode: 'light',
      colors: { bg: '#f3ecdf', surface: '#fffdf8', canvas: '#fffdf9', line: '#e6dccb', line2: '#d3c5ae', text: '#2f2a21', text2: '#5a4f40', muted: '#7c6f5d', faint: '#a29581' }
    },
    {
      id: 'sky', name: '雾霾蓝', tag: '', mode: 'light',
      colors: { bg: '#e6effa', surface: '#ffffff', canvas: '#fafdff', line: '#d3e0f0', line2: '#b6c9e2', text: '#16253a', text2: '#405772', muted: '#5e7692', faint: '#8ea2ba' }
    },
    {
      id: 'mint', name: '薄荷绿', tag: '', mode: 'light',
      colors: { bg: '#e6f2ec', surface: '#ffffff', canvas: '#fafffc', line: '#cfe4d9', line2: '#b0d1c0', text: '#162a22', text2: '#3e5b50', muted: '#5d7b70', faint: '#8ca89d' }
    },
    {
      id: 'rose', name: '樱花粉', tag: '', mode: 'light',
      colors: { bg: '#f8e9ef', surface: '#ffffff', canvas: '#fffbfc', line: '#efd5dd', line2: '#e0bac7', text: '#341f2a', text2: '#624756', muted: '#826472', faint: '#ae939f' }
    },
    {
      id: 'dark', name: '深空黑', tag: '原版深色', mode: 'dark',
      colors: { bg: '#090b10', surface: '#11151d', canvas: '#0b0e14', line: '#222a39', line2: '#344055', text: '#eef1f6', text2: '#a7b0c2', muted: '#7f8ba0', faint: '#5b667b' }
    }
  ];

  let project = null;
  let audioCtx = null;
  let previewGain = null;
  let saveTimer = 0;
  let resizeRaf = 0;
  let dragDepth = 0;
  let currentThemeId = 'white';
  let PAL = null; // Canvas 2D 画布专用色板（随主题重建）

  const state = {
    selectedTrackId: null,
    selectedClipId: null,
    selectedNoteId: null,
    selectedInstrument: 'teleport',
    instrumentQuery: '',
    instrumentCat: 'all',
    audioSel: { start: 0, end: 0 },
    audioView: { start: 0, end: 0 },
    waveZoom: 1,
    audioSelOwner: null,
    piano: { lowMidi: 48, highMidi: 84, gridDiv: 0.25 },
    snap: true,
    timelineZoom: 160,
    time: 0,
    loop: false,
    isPlaying: false,
    dirty: false,
    exportName: '',
    modalOpen: false,
    settingsOpen: false,
    drag: null,
    waveDrag: null,
    pianoDrag: null,
    audioClipboard: null,
    gestureSnapshot: null,
    gestureChanged: false,
    undoStack: [],
    redoStack: [],
    preview: { source: null, token: 0, key: null },
    play: { source: null, ctxStart: 0, offset: 0, mixDur: 0, loop: false, rangeEnd: null, token: 0, raf: 0 },
    timelineMeta: null,
    pianoLayout: null,
    lastAutosaveAt: 0,
    autosaveError: false
  };

  const els = {};

  /* ====================================================================== *
   * 基础工具
   * ====================================================================== */
  function $(id) { return document.getElementById(String(id).replace(/^#/, '')); }
  function iconHTML(name, cls) { return '<svg class="ico' + (cls ? ' ' + cls : '') + '"><use href="#' + name + '"></use></svg>'; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch];
    });
  }
  function clampNum(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function round3(v) { return Math.round(v * 1000) / 1000; }
  function round4(v) { return Math.round(v * 10000) / 10000; }
  function round5(v) { return Math.round(v * 100000) / 100000; }
  function num(v, fallback) { const n = Number(v); return Number.isFinite(n) ? n : fallback; }
  let idCounter = 0;
  function uid(prefix) { idCounter++; return prefix + '_' + Date.now().toString(36) + idCounter.toString(36) + Math.floor(Math.random() * 1296).toString(36); }
  function cleanId(x, prefix) { const s = String(x || ''); return /^[A-Za-z0-9_-]{1,64}$/.test(s) ? s : uid(prefix); }
  function fmtTime(sec) {
    sec = Math.max(0, sec || 0);
    const m = Math.floor(sec / 60);
    const s = sec - m * 60;
    return m + ':' + (s < 10 ? '0' : '') + s.toFixed(3);
  }
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function sanitizeFilename(name) {
    return String(name || 'sound_effect').replace(/[\\/:*?"<>|]+/g, '_').replace(/[\u0000-\u001f]+/g, '').trim().slice(0, 64) || 'sound_effect';
  }
  function formatBytes(n) {
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' KB';
    return (n / 1024 / 1024).toFixed(2) + ' MB';
  }
  function hexToRgba(hex, alpha) {
    let h = String(hex || '#ffb347').replace('#', '');
    if (h.length === 3) h = h.split('').map(function (c) { return c + c; }).join('');
    const n = parseInt(h, 16);
    if (Number.isNaN(n) || h.length !== 6) return 'rgba(255,179,71,' + alpha + ')';
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + alpha + ')';
  }
  function shadeColor(hex, percent) {
    let h = String(hex || '#ffb347').replace('#', '');
    if (h.length === 3) h = h.split('').map(function (c) { return c + c; }).join('');
    let n = parseInt(h, 16);
    if (Number.isNaN(n)) return '#ffb347';
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    const t = percent < 0 ? 0 : 255;
    const p = Math.abs(percent);
    r = Math.round((t - r) * p + r); g = Math.round((t - g) * p + g); b = Math.round((t - b) * p + b);
    return '#' + [r, g, b].map(function (v) { return clampNum(v, 0, 255).toString(16).padStart(2, '0'); }).join('');
  }
  /* ---------------------------- 背景颜色主题 ---------------------------- */
  function parseHexColor(hex) {
    let h = String(hex || '#000000').replace('#', '');
    if (h.length === 3) h = h.split('').map(function (ch) { return ch + ch; }).join('');
    const n = parseInt(h, 16);
    if (Number.isNaN(n) || h.length !== 6) return [0, 0, 0];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function mixHex(a, b, t) {
    const A = parseHexColor(a), B = parseHexColor(b);
    const f = function (v) { return clampNum(Math.round(v), 0, 255).toString(16).padStart(2, '0'); };
    return '#' + [0, 1, 2].map(function (i) { return f(A[i] + (B[i] - A[i]) * t); }).join('');
  }
  function themeById(id) { return THEMES.find(function (t) { return t.id === id; }) || THEMES[0]; }

  // 生成 Canvas 画布色板：浅色主题用深色文字 / 白色遮罩，深色主题沿用最初的专业深色调
  function buildCanvasPalette(theme) {
    const c = theme.colors;
    if (theme.mode === 'dark') {
      return {
        mode: 'dark',
        rulerBg: '#0b0e14', lanesBg: '#0d1016', laneEven: '#0f131b', laneOdd: '#0d1118',
        laneSelected: 'rgba(255,255,255,.035)', rowLine: 'rgba(255,255,255,.055)',
        gridBar: 'rgba(255,255,255,.085)', gridBeat: 'rgba(255,255,255,.032)',
        dimOverlay: 'rgba(11,14,20,.58)', emptyTitle: 'rgba(255,255,255,.22)', emptySub: 'rgba(255,255,255,.17)',
        rulerTickMinor: 'rgba(255,255,255,.10)', rulerTickMajor: 'rgba(255,255,255,.22)',
        rulerLabel: '#7d899d', rulerBaseline: 'rgba(255,255,255,.06)',
        clipTitle: '#e2e8f2', clipTitleSel: '#ffffff', clipStrokeSel: 'rgba(255,255,255,.88)',
        clipShadowAlpha: 0.6, clipSelGlowAlpha: 0.6, clipInnerAlpha: 0.7,
        clipNoteText: 'rgba(7,10,15,.82)', clipNoteTextSel: '#2b1b05', clipNoteEmpty: 'rgba(255,255,255,.35)',
        clipHandle: 'rgba(255,255,255,.78)', clipInlineHint: 'rgba(255,255,255,.35)',
        waveUnselDelta: 0.28, waveUnselAlpha: 0.92, waveSelDelta: 0.38, waveSelAlpha: 1,
        clipAudioFillSel: 0.2, clipAudioFillUnsel: 0.15, clipInstFillSel: 0.2, clipInstFillUnsel: 0.13,
        borderUnselAlpha: 0.55,
        waveBgTop: '#0d1118', waveBgBottom: '#0a0d13',
        waveGridMajor: 'rgba(255,255,255,.075)', waveGridMinor: 'rgba(255,255,255,.028)',
        waveRulerLine: 'rgba(255,255,255,.07)', waveZeroLine: 'rgba(255,255,255,.08)', waveLabel: '#707c91',
        waveGradTop: '#ffd07a', waveGradMid: '#ffb347', waveGradBottom: '#f29a3f',
        markerLine: 'rgba(94,234,212,.8)', markerLabelBg: 'rgba(20,45,48,.92)', markerLabelBorder: 'rgba(94,234,212,.35)', markerLabelText: '#8df3e2',
        selFill: 'rgba(94,234,212,.085)', selTopBand: 'rgba(94,234,212,.16)', selLine: '#5eead4', selGrip: '#5eead4', caret: 'rgba(94,234,212,.85)',
        topEdge: 'rgba(255,255,255,.05)',
        pianoBg: '#0d1016', pianoRowBlack: '#0b0e14', pianoRowWhite: '#11151d', pianoOctaveLine: 'rgba(255,255,255,.08)',
        pianoGridBar: 'rgba(255,255,255,.10)', pianoGridBeat: 'rgba(255,255,255,.06)', pianoGridMinor: 'rgba(255,255,255,.028)',
        pianoRulerBg: '#0b0e14', pianoRulerLine: 'rgba(255,255,255,.07)', pianoRulerTick: 'rgba(255,255,255,.22)', pianoRulerLabel: '#7d899d',
        keyWhite: '#cfd5df', keyWhiteC: '#e7ebf2', keyBlack: '#1a202b', keyLabelWhite: '#3a4252', keyLabelBlack: '#8e99ad',
        keyBorder: 'rgba(0,0,0,.25)', keyCStrip: '#b6bfce', keyDivider: 'rgba(255,255,255,.14)',
        noteText: 'rgba(7,10,15,.82)', noteTextSel: '#2b1b05', noteSelFill: '#ffd27a', noteSelBorder: 'rgba(255,255,255,.95)',
        noteShadow: 'rgba(255,196,94,.55)', noteBorder: 'rgba(0,0,0,.38)', noteGrip: 'rgba(8,11,16,.72)', noteGripSel: 'rgba(42,27,5,.65)',
        noteEmptyText: 'rgba(255,255,255,.24)', noteEmptySub: 'rgba(255,255,255,.16)'
      };
    }
    const bg = c.bg, surface = c.surface, canvas = c.canvas, text = c.text, text2 = c.text2, muted = c.muted;
    const teal = '#0d9488';
    return {
      mode: 'light',
      rulerBg: mixHex(bg, surface, 0.55),
      lanesBg: canvas, laneEven: surface, laneOdd: mixHex(surface, bg, 0.42),
      laneSelected: hexToRgba(text, 0.035), rowLine: hexToRgba(text, 0.075),
      gridBar: hexToRgba(text, 0.13), gridBeat: hexToRgba(text, 0.055),
      dimOverlay: hexToRgba(mixHex(surface, bg, 0.6), 0.42), emptyTitle: hexToRgba(text, 0.34), emptySub: hexToRgba(text, 0.25),
      rulerTickMinor: hexToRgba(text, 0.15), rulerTickMajor: hexToRgba(text, 0.30),
      rulerLabel: muted, rulerBaseline: hexToRgba(text, 0.08),
      clipTitle: text2, clipTitleSel: text, clipStrokeSel: hexToRgba(text, 0.82),
      clipShadowAlpha: 0.35, clipSelGlowAlpha: 0.38, clipInnerAlpha: 0.5,
      clipNoteText: 'rgba(15,23,42,.82)', clipNoteTextSel: '#2b1b05', clipNoteEmpty: hexToRgba(text, 0.42),
      clipHandle: hexToRgba(text, 0.68), clipInlineHint: hexToRgba(text, 0.40),
      waveUnselDelta: -0.08, waveUnselAlpha: 0.92, waveSelDelta: -0.30, waveSelAlpha: 0.98,
      clipAudioFillSel: 0.24, clipAudioFillUnsel: 0.13, clipInstFillSel: 0.21, clipInstFillUnsel: 0.11,
      borderUnselAlpha: 0.62,
      waveBgTop: mixHex(canvas, surface, 0.7), waveBgBottom: mixHex(canvas, bg, 0.55),
      waveGridMajor: hexToRgba(text, 0.11), waveGridMinor: hexToRgba(text, 0.045),
      waveRulerLine: hexToRgba(text, 0.09), waveZeroLine: hexToRgba(text, 0.11), waveLabel: muted,
      waveGradTop: '#fbbf24', waveGradMid: '#f59e0b', waveGradBottom: '#d97706',
      markerLine: hexToRgba(teal, 0.8), markerLabelBg: '#f0fdfa', markerLabelBorder: hexToRgba(teal, 0.36), markerLabelText: '#0f766e',
      selFill: hexToRgba(teal, 0.09), selTopBand: hexToRgba(teal, 0.13), selLine: teal, selGrip: teal, caret: hexToRgba(teal, 0.85),
      topEdge: hexToRgba(text, 0.08),
      pianoBg: canvas, pianoRowBlack: mixHex(surface, bg, 0.55), pianoRowWhite: surface, pianoOctaveLine: hexToRgba(text, 0.11),
      pianoGridBar: hexToRgba(text, 0.17), pianoGridBeat: hexToRgba(text, 0.095), pianoGridMinor: hexToRgba(text, 0.048),
      pianoRulerBg: mixHex(bg, surface, 0.55), pianoRulerLine: hexToRgba(text, 0.09), pianoRulerTick: hexToRgba(text, 0.30), pianoRulerLabel: muted,
      keyWhite: '#ffffff', keyWhiteC: mixHex(surface, bg, 0.5), keyBlack: '#334155',
      keyLabelWhite: '#475569', keyLabelBlack: '#e2e8f0',
      keyBorder: hexToRgba(text, 0.13), keyCStrip: '#94a3b8', keyDivider: hexToRgba(text, 0.18),
      noteText: 'rgba(15,23,42,.82)', noteTextSel: '#2b1b05', noteSelFill: '#fbbf24', noteSelBorder: '#92400e',
      noteShadow: 'rgba(180,83,9,.38)', noteBorder: 'rgba(15,23,42,.32)', noteGrip: 'rgba(255,255,255,.62)', noteGripSel: 'rgba(43,27,5,.58)',
      noteEmptyText: hexToRgba(text, 0.36), noteEmptySub: hexToRgba(text, 0.27)
    };
  }

  function applyTheme(id, opts) {
    opts = opts || {};
    const theme = themeById(id);
    currentThemeId = theme.id;
    const root = document.documentElement;
    root.setAttribute('data-theme', theme.id);
    root.setAttribute('data-mode', theme.mode);
    const varMap = {
      '--theme-bg': theme.colors.bg, '--theme-surface': theme.colors.surface, '--theme-canvas': theme.colors.canvas,
      '--theme-line': theme.colors.line, '--theme-line-2': theme.colors.line2, '--theme-text': theme.colors.text,
      '--theme-text-2': theme.colors.text2, '--theme-muted': theme.colors.muted, '--theme-faint': theme.colors.faint
    };
    Object.keys(varMap).forEach(function (k) { root.style.setProperty(k, varMap[k]); });
    PAL = buildCanvasPalette(theme);
    if (opts.persist !== false) {
      try { localStorage.setItem(THEME_LS_KEY, theme.id); } catch (err) { /* ignore */ }
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme.colors.surface);
    renderThemeGrid();
    if (project && opts.rerender !== false) {
      if (state.isPlaying) stopPlayback(false);
      renderAll();
    }
  }

  function initTheme() {
    let saved = null;
    try { saved = localStorage.getItem(THEME_LS_KEY); } catch (err) { saved = null; }
    applyTheme(themeById(saved || 'white').id, { persist: false, rerender: false });
  }

  function renderThemeGrid() {
    if (!els.themeGrid) return;
    els.themeGrid.innerHTML = THEMES.map(function (t) {
      const active = t.id === currentThemeId;
      const accent = t.mode === 'dark' ? '#ffb347' : '#f59e0b';
      const teal = t.mode === 'dark' ? '#5eead4' : '#0d9488';
      return '<button class="theme-card' + (active ? ' active' : '') + '" type="button" role="radio" aria-checked="' + (active ? 'true' : 'false') + '" data-theme-id="' + t.id + '"'
        + ' style="--sw-bg:' + t.colors.bg + ';--sw-surface:' + t.colors.surface + ';--sw-line:' + t.colors.line + ';--sw-text:' + t.colors.text + ';--sw-accent:' + accent + ';--sw-teal:' + teal + '">'
        + '<span class="theme-preview"><span class="tp-side"><i></i><i></i><i></i></span><span class="tp-main"><b></b><i></i><i class="short"></i></span><span class="tp-dot"></span></span>'
        + '<span class="theme-name">' + esc(t.name) + (t.tag ? '<em>' + esc(t.tag) + '</em>' : '') + '</span>'
        + '<span class="theme-check">' + iconHTML('i-check') + '</span></button>';
    }).join('');
    if (els.settingsThemeName) {
      const cur = themeById(currentThemeId);
      els.settingsThemeName.textContent = cur.name + (cur.tag ? ' · ' + cur.tag : '');
    }
  }

  function openSettingsModal() {
    if (state.settingsOpen) return;
    hideToast();
    state.settingsOpen = true;
    renderThemeGrid();
    els.settingsModal.classList.add('open');
    els.settingsModal.setAttribute('aria-hidden', 'false');
  }
  function closeSettingsModal() {
    if (!state.settingsOpen) return;
    state.settingsOpen = false;
    els.settingsModal.classList.remove('open');
    els.settingsModal.setAttribute('aria-hidden', 'true');
  }

  function fitText(ctx, text, maxWidth) {
    if (maxWidth <= 6) return '';
    if (ctx.measureText(text).width <= maxWidth) return text;
    let s = text;
    while (s.length > 1 && ctx.measureText(s + '…').width > maxWidth) s = s.slice(0, -1);
    return s + '…';
  }
  function roundRectPath(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.style.display = 'none';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }
  function catOf(id) { return Synth.CATEGORIES.find(function (c) { return c.id === id; }) || Synth.CATEGORIES[0]; }
  function midiName(m) {
    const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    return names[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
  }

  /* ====================================================================== *
   * 工程 / 选择状态
   * ====================================================================== */
  function cloneProject(p) {
    return {
      version: 1, name: p.name, bpm: p.bpm, master: Object.assign({}, p.master),
      tracks: p.tracks.map(function (t) {
        const nt = Object.assign({}, t);
        nt.clips = t.clips.map(function (c) {
          if (c.type === 'audio') {
            return Object.assign({}, c, { buffer: A.cloneBuffer(c.buffer) });
          }
          return Object.assign({}, c, { notes: (c.notes || []).map(function (n) { return Object.assign({}, n); }) });
        });
        return nt;
      })
    };
  }
  function trackById(id) { return project && project.tracks ? project.tracks.find(function (t) { return t.id === id; }) || null : null; }
  function clipById(track, id) { return track && id ? track.clips.find(function (c) { return c.id === id; }) || null : null; }
  function selectedTrack() { return trackById(state.selectedTrackId); }
  function selectedClip() { const t = selectedTrack(); return clipById(t, state.selectedClipId); }
  function selectedNote() {
    const c = selectedClip();
    if (!c || c.type !== 'instrument' || !state.selectedNoteId) return null;
    return (c.notes || []).find(function (n) { return n.id === state.selectedNoteId; }) || null;
  }
  function clipDuration(c) { return c.type === 'audio' ? A.bufferDuration(c.buffer) : Math.max(0, c.duration || 0); }
  function projectEnd() {
    let end = 0;
    project.tracks.forEach(function (t) {
      t.clips.forEach(function (c) { end = Math.max(end, (c.start || 0) + clipDuration(c)); });
    });
    return end;
  }
  function timelineDuration() { return Math.max(4, Math.ceil(Math.max(projectEnd() + 0.8, 4) * 2) / 2); }
  function beatSec() { return 60 / (project.bpm || 120); }
  function timelineSnapSec() { return beatSec() * 0.25; }
  function pianoSnapSec() { return beatSec() * state.piano.gridDiv; }
  function snapTimelineTime(t, mode) {
    if (!state.snap) return Math.max(0, t);
    const g = timelineSnapSec();
    const v = mode === 'floor' ? Math.floor(t / g + 1e-9) : Math.round(t / g);
    return Math.max(0, v * g);
  }
  function anySolo() { return project.tracks.some(function (t) { return t.solo; }); }
  function trackIsAudible(t) { return !t.muted && (!anySolo() || t.solo); }

  function selectClip(trackId, clipId, opts) {
    opts = opts || {};
    if (!opts.force && state.selectedTrackId === trackId && state.selectedClipId === clipId) return;
    state.selectedTrackId = trackId;
    state.selectedClipId = clipId;
    if (!opts.keepNote) state.selectedNoteId = null;
    const t = selectedTrack(), c = selectedClip();
    if (c && c.type === 'audio') {
      if (state.audioSelOwner !== c.id) {
        state.audioSelOwner = c.id;
        state.audioSel = { start: 0, end: 0 };
        state.waveZoom = 1;
        state.audioView = { start: 0, end: A.bufferDuration(c.buffer) };
      } else {
        clampAudioSelection(); clampAudioView(c);
      }
    } else if (c && c.type === 'instrument') {
      if (opts.keepNote && state.selectedNoteId) {
        if (!(c.notes || []).some(function (n) { return n.id === state.selectedNoteId; })) state.selectedNoteId = null;
      } else if (!opts.keepNote) state.selectedNoteId = null;
      ensurePianoRange(c, t);
    } else {
      state.selectedNoteId = null;
    }
    if (!opts.silent) { stopPlayback(false); renderAll(); }
  }

  function validateSelection() {
    let t = trackById(state.selectedTrackId);
    if (!t) {
      // 选中的音轨已不存在（撤销/重做/重新载入后）：回退到第一条音轨及其第一个片段
      t = project.tracks[0] || null;
      state.selectedTrackId = t ? t.id : null;
      state.selectedClipId = t && t.clips.length ? t.clips[0].id : null;
      state.selectedNoteId = null;
    } else if (state.selectedClipId == null) {
      // 明确没有选中片段（例如点击了轨道空白处）：保持空编辑器状态，不强行选回第一个片段
      state.selectedNoteId = null;
      return;
    } else if (!clipById(t, state.selectedClipId)) {
      // 选中的片段 ID 失效：回退到该轨的第一个片段
      const c = t.clips.length ? t.clips[0] : null;
      state.selectedClipId = c ? c.id : null;
      state.selectedNoteId = null;
      if (!c) return;
    }
    if (state.selectedClipId == null) { state.selectedNoteId = null; return; }
    selectClip(t.id, state.selectedClipId, { force: true, keepNote: true, silent: true });
  }

  function preferExistingClipAfterHistory() {
    // 撤销/重做后，如果当前轨道又有片段而此前处于“未选中片段”状态，则自动选中第一个片段，避免编辑器停在空状态
    const t = trackById(state.selectedTrackId);
    if (t && !clipById(t, state.selectedClipId) && t.clips.length) {
      state.selectedClipId = t.clips[0].id;
      state.selectedNoteId = null;
    }
  }

  /* ====================================================================== *
   * 历史记录 / 自动保存
   * ====================================================================== */
  function updateUndoButtons() {
    els.btnUndo.disabled = state.undoStack.length === 0;
    els.btnRedo.disabled = state.redoStack.length === 0;
    els.btnUndo.title = state.undoStack.length ? '撤销 (Ctrl+Z) · 可撤销 ' + state.undoStack.length + ' 步' : '撤销 (Ctrl+Z)';
    els.btnRedo.title = state.redoStack.length ? '重做 (Ctrl+Y) · 可重做 ' + state.redoStack.length + ' 步' : '重做 (Ctrl+Y)';
  }
  function commitSnapshot(snap) {
    if (!snap) return;
    state.undoStack.push(snap);
    if (state.undoStack.length > MAX_HISTORY) state.undoStack.shift();
    state.redoStack = [];
    updateUndoButtons();
    markDirty();
  }
  function pushUndo() { commitSnapshot(cloneProject(project)); }
  function beginGesture() { state.gestureSnapshot = cloneProject(project); state.gestureChanged = false; }
  function markGesture() { state.gestureChanged = true; }
  function endGesture(commit) {
    const snap = state.gestureSnapshot;
    const changed = state.gestureChanged;
    state.gestureSnapshot = null; state.gestureChanged = false;
    if (commit !== false && changed && snap) commitSnapshot(snap);
  }
  function undo() {
    if (!state.undoStack.length) { toast('没有可撤销的操作', 'warn'); return; }
    stopPlayback(false); stopPreview(); state.pianoDrag = null; state.drag = null; state.waveDrag = null;
    state.redoStack.push(cloneProject(project));
    project = state.undoStack.pop();
    preferExistingClipAfterHistory();
    validateSelection(); renderAll(); markDirty(); toast('已撤销', '');
  }
  function redo() {
    if (!state.redoStack.length) { toast('没有可重做的操作', 'warn'); return; }
    stopPlayback(false); stopPreview(); state.pianoDrag = null; state.drag = null; state.waveDrag = null;
    state.undoStack.push(cloneProject(project));
    project = state.redoStack.pop();
    preferExistingClipAfterHistory();
    validateSelection(); renderAll(); markDirty(); toast('已重做', '');
  }
  function markDirty() {
    state.dirty = true;
    updateStatus();
    scheduleAutosave();
  }
  function markDirtySoon() { state.dirty = true; scheduleAutosave(); }
  function scheduleAutosave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(autosaveNow, 900);
  }
  function serializeBufferForSave(buffer) {
    return {
      sampleRate: buffer.sampleRate || SR,
      channelCount: buffer.channels.length,
      frames: A.bufferLength(buffer),
      pcm16: A.channelsToPcm16Base64(buffer.channels)
    };
  }
  function serializeProjectForSave(p) {
    return {
      format: 'sfxforge-project', version: 1, name: p.name, bpm: p.bpm, master: Object.assign({}, p.master),
      tracks: p.tracks.map(function (t) {
        const nt = Object.assign({}, t);
        nt.clips = t.clips.map(function (c) {
          if (c.type === 'audio') {
            const nc = Object.assign({}, c);
            nc.buffer = serializeBufferForSave(c.buffer);
            return nc;
          }
          return Object.assign({}, c, { notes: (c.notes || []).map(function (n) { return Object.assign({}, n); }) });
        });
        return nt;
      })
    };
  }
  function autosaveNow() {
    clearTimeout(saveTimer); saveTimer = 0;
    if (!project) return;
    try {
      const payload = {
        app: 'sfxforge', version: 1, savedAt: Date.now(),
        project: serializeProjectForSave(project),
        ui: currentUIState()
      };
      localStorage.setItem(LS_KEY, JSON.stringify(payload));
      state.lastAutosaveAt = payload.savedAt;
      state.autosaveError = false;
    } catch (err) {
      state.autosaveError = true;
    }
    updateStatus();
  }
  function currentUIState() {
    return {
      selectedTrackId: state.selectedTrackId, selectedClipId: state.selectedClipId, selectedNoteId: state.selectedNoteId,
      selectedInstrument: state.selectedInstrument, loop: state.loop, gridDiv: state.piano.gridDiv,
      audioSelClipId: state.audioSelOwner, audioSel: { start: round4(state.audioSel.start), end: round4(state.audioSel.end) },
      waveZoom: state.waveZoom, audioViewStart: round4(state.audioView.start)
    };
  }
  function loadAutosaveRaw() {
    try { const raw = localStorage.getItem(LS_KEY); return raw ? JSON.parse(raw) : null; } catch (err) { return null; }
  }

  /* ====================================================================== *
   * 工程序列化 / 载入
   * ====================================================================== */
  function deserializeProject(obj) {
    if (!obj || typeof obj !== 'object' || !Array.isArray(obj.tracks)) throw new Error('工程数据格式不正确');
    const master = obj.master || {};
    const p = {
      version: 1,
      name: String(obj.name || '未命名音效').slice(0, 60),
      bpm: clampNum(Math.round(num(obj.bpm, 120)), 40, 240),
      master: {
        gain: clampNum(num(master.gain, 1), 0, 1.5),
        reverb: clampNum(num(master.reverb, 0), 0, 100),
        delayMix: clampNum(num(master.delayMix, 0), 0, 100),
        delayFeedback: clampNum(num(master.delayFeedback, 35), 0, 80),
        delayDiv: [0.25, 0.5, 0.75, 1, 1.5, 2].includes(num(master.delayDiv, 1)) ? num(master.delayDiv, 1) : 1
      },
      tracks: []
    };
    obj.tracks.forEach(function (t) {
      if (!t || (t.type !== 'audio' && t.type !== 'instrument')) return;
      const track = {
        id: cleanId(t.id, 'trk'), type: t.type, name: String(t.name || (t.type === 'audio' ? '音频轨' : '乐器轨')).slice(0, 40),
        color: /^#[0-9a-fA-F]{6}$/.test(String(t.color || '')) ? t.color : (t.type === 'audio' ? '#ffb24a' : '#5eead4'),
        volume: clampNum(num(t.volume, 1), 0, 2), pan: clampNum(num(t.pan, 0), -1, 1),
        muted: !!t.muted, solo: !!t.solo, clips: []
      };
      if (t.type === 'instrument') {
        if (!Synth.MAP[t.instrument]) track.instrument = 'laser';
        else { track.instrument = t.instrument; if (!/^#[0-9a-fA-F]{6}$/.test(String(t.color || ''))) track.color = catOf(Synth.MAP[t.instrument].cat).color; }
      }
      (Array.isArray(t.clips) ? t.clips : []).forEach(function (c) {
        if (!c) return;
        if (track.type === 'audio') {
          if (!c.buffer || typeof c.buffer.pcm16 !== 'string') return;
          if (![1, 2].includes(c.buffer.channelCount)) return;
          const frames = clampNum(Math.round(num(c.buffer.frames, 0)), 1, SR * 120);
          let channels;
          try { channels = A.pcm16Base64ToChannels(c.buffer.pcm16, frames, c.buffer.channelCount); } catch (err) { return; }
          track.clips.push({
            id: cleanId(c.id, 'clip'), type: 'audio', name: String(c.name || '音频片段').slice(0, 60),
            start: Math.max(0, round4(num(c.start, 0))), gain: clampNum(num(c.gain, 1), 0, 2),
            fadeIn: Math.max(0, num(c.fadeIn, 0)), fadeOut: Math.max(0, num(c.fadeOut, 0)),
            markerSec: typeof c.markerSec === 'number' && Number.isFinite(c.markerSec) ? c.markerSec : null,
            buffer: { sampleRate: SR, channels: channels }
          });
        } else {
          const notes = (Array.isArray(c.notes) ? c.notes : []).map(function (n) {
            return {
              id: cleanId(n.id, 'note'), start: Math.max(0, round5(num(n.start, 0))),
              dur: clampNum(round5(num(n.dur, 0.25)), 0.03, 12), midi: clampNum(Math.round(num(n.midi, 60)), 0, 127),
              vel: clampNum(num(n.vel, 0.85), 0, 1)
            };
          });
          track.clips.push({
            id: cleanId(c.id, 'clip'), type: 'instrument', name: String(c.name || '乐器片段').slice(0, 60),
            start: Math.max(0, round4(num(c.start, 0))), duration: clampNum(round3(num(c.duration, 2)), 0.25, 16),
            gain: clampNum(num(c.gain, 1), 0, 2), notes: notes
          });
        }
      });
      p.tracks.push(track);
    });
    // 处理可能重复的 ID（外部编辑过的工程文件）
    const seen = new Set();
    p.tracks.forEach(function (t) {
      if (seen.has(t.id)) t.id = uid('trk'); seen.add(t.id);
      const cseen = new Set();
      t.clips.forEach(function (c) { if (cseen.has(c.id)) c.id = uid('clip'); cseen.add(c.id); });
    });
    return p;
  }

  function newInitialProject() {
    const trackId = uid('trk'), clipId = uid('clip');
    let buf;
    try {
      if (!window.SFX_ORIGINAL_AUDIO || !window.SFX_ORIGINAL_AUDIO.base64) throw new Error('缺少内嵌示例音频');
      buf = A.decodeWav(A.base64ToArrayBuffer(window.SFX_ORIGINAL_AUDIO.base64));
      if (buf.sampleRate !== SR) { buf.channels = A.resampleChannels(buf.channels, buf.sampleRate, SR); buf.sampleRate = SR; }
    } catch (err) {
      buf = A.createBuffer(1, Math.round(SR * 0.5), SR);
      console.warn('示例音频载入失败：', err);
    }
    const dur = A.bufferDuration(buf);
    const clip = {
      id: clipId, type: 'audio', name: (window.SFX_ORIGINAL_AUDIO && window.SFX_ORIGINAL_AUDIO.name) || 'audio_bianhua.wav',
      start: 0, gain: 1, fadeIn: 0, fadeOut: 0, markerSec: dur >= 0.45 ? 0.2 : null, buffer: buf
    };
    const track = {
      id: trackId, type: 'audio', name: '原始音频 · audio_bianhua', color: '#ffb24a',
      volume: 1, pan: 0, muted: false, solo: false, clips: [clip]
    };
    return {
      project: {
        version: 1, name: 'audio_bianhua', bpm: 120,
        master: { gain: 1, reverb: 0, delayMix: 0, delayFeedback: 35, delayDiv: 1 },
        tracks: [track]
      },
      trackId: trackId, clipId: clipId, duration: dur
    };
  }

  function clearTransientState() {
    state.drag = null; state.waveDrag = null; state.pianoDrag = null;
    state.gestureSnapshot = null; state.gestureChanged = false;
    state.audioSelOwner = null; state.selectedNoteId = null; state.pianoLayout = null;
    state.audioSel = { start: 0, end: 0 }; state.audioView = { start: 0, end: 0 }; state.waveZoom = 1;
    state.time = 0; state.isPlaying = false; state.loop = false;
    state.undoStack = []; state.redoStack = [];
  }

  function initInitialProject(silent) {
    stopPlayback(false, true); stopPreview();
    const init = newInitialProject();
    project = init.project;
    clearTransientState();
    state.selectedTrackId = init.trackId; state.selectedClipId = init.clipId;
    state.selectedInstrument = 'teleport';
    state.piano.gridDiv = 0.25; state.waveZoom = 1;
    state.audioSelOwner = init.clipId;
    state.audioSel = { start: 0, end: init.duration >= 0.3 ? 0.2 : init.duration };
    state.audioView = { start: 0, end: init.duration };
    state.dirty = false; state.autosaveError = false; state.lastAutosaveAt = 0; state.exportName = '';
    renderAll();
    if (!silent) toast('已载入示例音频：前 0.20 秒已预选，按 Delete 或点「删除选区 / 剪掉开头」即可去掉开头', 'good', 5200);
  }

  function applyLoadedProject(p, ui, opts) {
    opts = opts || {};
    stopPlayback(false, true); stopPreview();
    project = p;
    clearTransientState();
    state.selectedInstrument = ui && Synth.MAP[ui.selectedInstrument] ? ui.selectedInstrument : 'teleport';
    state.piano.gridDiv = ui && [0.125, 0.25, 0.5, 1].includes(ui.gridDiv) ? ui.gridDiv : 0.25;
    state.loop = !!(ui && ui.loop);
    if (ui && ui.selectedTrackId) {
      const t = trackById(ui.selectedTrackId);
      if (t) {
        state.selectedTrackId = t.id;
        const c = clipById(t, ui.selectedClipId);
        state.selectedClipId = c ? c.id : null;
        if (c && ui.selectedNoteId && c.type === 'instrument') state.selectedNoteId = ui.selectedNoteId;
      }
    }
    state.dirty = false; state.autosaveError = false; state.exportName = '';
    // 还原草稿时一并恢复音频选区与波形缩放（手动打开的工程文件没有这些 UI 字段则保持默认）
    if (ui && ui.audioSelClipId && ui.audioSel) {
      state.audioSelOwner = String(ui.audioSelClipId);
      const av0 = clampNum(num(ui.audioSel.start, 0), 0, 1e7);
      const av1 = clampNum(num(ui.audioSel.end, 0), 0, 1e7);
      state.audioSel = { start: Math.min(av0, av1), end: Math.max(av0, av1) };
      state.waveZoom = clampNum(num(ui.waveZoom, 1), 1, 16);
      state.audioView = { start: Math.max(0, num(ui.audioViewStart, 0)), end: 0 };
    }
    validateSelection(); renderAll();
    if (!opts.silentRestore) toast('已打开工程「' + project.name + '」', 'good');
  }

  function resetDemo() {
    if (!window.confirm('将丢弃当前编辑并重新载入原始的 audio_bianhua.wav，确定继续吗？')) return;
    try { localStorage.removeItem(LS_KEY); } catch (err) { /* ignore */ }
    initInitialProject(true);
    toast('已重新载入示例音频（编辑历史已清空）', 'good');
  }

  /* ====================================================================== *
   * 音频上下文 / 试听 / 走带
   * ====================================================================== */
  function ensureCtx() {
    if (!audioCtx) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      audioCtx = new Ctor();
      previewGain = audioCtx.createGain();
      previewGain.gain.value = 1;
      previewGain.connect(audioCtx.destination);
    }
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(function () {});
    return audioCtx;
  }
  function bufferToAudioBuffer(buf) {
    const ctx = ensureCtx();
    const frames = buf.channels[0].length;
    const ab = ctx.createBuffer(buf.channels.length, Math.max(1, frames), buf.sampleRate || SR);
    for (let c = 0; c < buf.channels.length; c++) {
      if (ab.copyToChannel) ab.copyToChannel(buf.channels[c], c); else ab.getChannelData(c).set(buf.channels[c]);
    }
    return ab;
  }
  function stopPreview(key) {
    const p = state.preview;
    if (key && p.key !== key) return;
    if (p.source) { p.token++; const s = p.source; p.source = null; s.onended = null; try { s.stop(); } catch (err) { /* ignore */ } }
    p.key = null;
    updateExportPreviewBtn();
  }
  function playPreviewBuffer(buf, opts) {
    opts = opts || {};
    ensureCtx();
    stopPreview();
    const ab = bufferToAudioBuffer(buf);
    const src = audioCtx.createBufferSource();
    src.buffer = ab; src.connect(previewGain);
    const token = ++state.preview.token;
    state.preview.source = src; state.preview.key = opts.key || '';
    src.onended = function () {
      if (state.preview.token !== token) return;
      state.preview.source = null; state.preview.key = null;
      updateExportPreviewBtn();
      if (opts.onended) opts.onended();
    };
    src.start(0);
    updateExportPreviewBtn();
  }
  function previewInstrument(id, midi, dur, vel) {
    if (String(id).indexOf(USER_PREFIX) === 0) { previewUserItem(String(id).slice(USER_PREFIX.length)); return; }
    const meta = Synth.MAP[id];
    if (!meta) return;
    const m = midi == null ? meta.midi : midi;
    const gate = meta.oneShot ? meta.dur : clampNum(dur == null ? meta.dur : dur, 0.03, 3);
    let data;
    try { data = Synth.renderNote(id, m, gate, vel == null ? 0.85 : vel, SR); }
    catch (err) { toast('音色试听失败：' + err.message, 'error'); return; }
    playPreviewBuffer({ sampleRate: SR, channels: [data] }, { key: 'instrument' });
  }

  function updateTransportUI() {
    els.btnPlay.classList.toggle('is-playing', state.isPlaying);
    els.btnPlay.setAttribute('aria-label', state.isPlaying ? '停止' : '播放');
    els.btnPlay.title = state.isPlaying ? '停止 (Space)' : '播放 (Space)';
    els.btnLoop.classList.toggle('active', state.loop);
    els.btnLoop.setAttribute('aria-pressed', state.loop ? 'true' : 'false');
  }
  function updateTimeUI() {
    const end = projectEnd();
    // 停止状态下，若删减片段后播放头超过了新的工程末尾，就把播放头收回到末尾
    if (!state.isPlaying && state.time > end + 1e-6) state.time = Math.max(0, end);
    els.timeNow.textContent = fmtTime(state.time);
    els.timeTotal.textContent = fmtTime(end);
  }
  function updatePlayhead() {
    const meta = state.timelineMeta;
    const x = meta ? clampNum(state.time * meta.zoom, 0, Math.max(0, meta.contentW)) : 0;
    els.lanesPlayhead.style.left = x + 'px';
    els.rulerPlayhead.style.left = x + 'px';
  }
  function updateStatus() {
    if (!project) return;
    let audible = 0;
    project.tracks.forEach(function (t) { if (trackIsAudible(t)) audible++; });
    let info = project.tracks.length + ' 条音轨 · ' + projectEnd().toFixed(2) + ' s';
    const c = selectedClip();
    if (c) {
      info += c.type === 'audio'
        ? ' · 音频「' + c.name + '」' + A.bufferDuration(c.buffer).toFixed(2) + ' s'
        : ' · 乐器「' + c.name + '」' + (c.notes ? c.notes.length : 0) + ' 个音符';
    }
    if (audible === 0 && project.tracks.length > 0) info += ' · 当前全部静音';
    els.statusInfo.textContent = info;
    els.statusMode.textContent = state.isPlaying ? '播放中' : '就绪';
    els.statusDot.classList.toggle('playing', state.isPlaying);
    els.statusSave.classList.remove('saved', 'warn');
    if (state.autosaveError) {
      els.statusSave.textContent = '草稿过大，未能自动保存，请点「保存」存为工程文件';
      els.statusSave.classList.add('warn');
    } else if (state.lastAutosaveAt) {
      const d = new Date(state.lastAutosaveAt);
      els.statusSave.textContent = '草稿已自动保存 ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
      els.statusSave.classList.add('saved');
    } else {
      els.statusSave.textContent = '自动保存草稿';
    }
  }

  function haltPlaybackSource() {
    const p = state.play;
    if (p.source) { p.token++; const s = p.source; p.source = null; s.onended = null; try { s.stop(); } catch (err) { /* ignore */ } }
    cancelAnimationFrame(p.raf); p.raf = 0;
    state.isPlaying = false;
  }
  function stopPlayback(reset, silent) {
    const p = state.play;
    const was = state.isPlaying;
    if (was && audioCtx) {
      let t = p.offset + (audioCtx.currentTime - p.ctxStart);
      if (p.loop && p.rangeEnd == null) t = p.mixDur > 0 ? t % p.mixDur : 0;
      if (p.rangeEnd != null) t = Math.min(t, p.rangeEnd);
      state.time = clampNum(t, 0, p.mixDur || 0);
    }
    haltPlaybackSource();
    p.rangeEnd = null;
    if (reset) state.time = 0;
    if (!silent) { updateTransportUI(); updateTimeUI(); updatePlayhead(); updateStatus(); }
  }
  function finishPlayback(natural) {
    const p = state.play;
    haltPlaybackSource();
    if (p.rangeEnd != null) state.time = p.rangeEnd;
    else if (natural) state.time = p.mixDur || 0;
    p.rangeEnd = null;
    updateTransportUI(); updateTimeUI(); updatePlayhead(); updateStatus();
  }
  function tickPlayback() {
    const p = state.play;
    if (!state.isPlaying || !audioCtx || !p.source) return;
    const elapsed = audioCtx.currentTime - p.ctxStart;
    let t = p.offset + elapsed;
    if (p.rangeEnd != null) {
      if (t >= p.rangeEnd - 0.004) { finishPlayback(false); return; }
    } else if (p.loop) {
      if (p.mixDur > 0) t = t % p.mixDur;
    } else if (t >= p.mixDur) {
      finishPlayback(true); return;
    }
    state.time = t;
    elementsSafeUpdatePlayback();
    p.raf = requestAnimationFrame(tickPlayback);
  }
  function elementsSafeUpdatePlayback() {
    els.timeNow.textContent = fmtTime(state.time);
    updatePlayhead();
    const meta = state.timelineMeta;
    if (!meta) return;
    const x = state.time * meta.zoom;
    const sc = els.lanesScroll;
    if (x > sc.scrollLeft + sc.clientWidth - 28) {
      sc.scrollLeft = Math.min(x - 48, Math.max(0, meta.contentW - sc.clientWidth));
    }
  }
  function startPlayback(opts) {
    opts = opts || {};
    ensureCtx();
    stopPreview();
    stopPlayback(false, true);
    let result;
    try { result = A.renderMix(project, { trimTail: false, softClip: true }); }
    catch (err) { console.error(err); toast('混音失败：' + err.message, 'error'); return; }
    if (result.contentEnd <= 0.0005) { toast('时间线上还没有可播放的声音：先添加音符、导入音频或取消静音', 'warn'); return; }
    const mixDur = result.duration;
    let offset, rangeEnd = null;
    if (opts.rangeStart != null) {
      offset = clampNum(opts.rangeStart, 0, Math.max(0, mixDur - 0.01));
      rangeEnd = clampNum(opts.rangeEnd == null ? mixDur : opts.rangeEnd, offset + 0.01, mixDur);
    } else {
      offset = state.time;
      if (offset >= mixDur - 0.03 || offset < 0) offset = 0;
      if (state.loop && mixDur > 0) offset = offset % mixDur;
    }
    const mixBuffer = bufferToAudioBuffer(result.buffer);
    const src = audioCtx.createBufferSource();
    src.buffer = mixBuffer; src.connect(audioCtx.destination);
    const useLoop = state.loop && rangeEnd == null;
    if (useLoop) { src.loop = true; src.loopStart = 0; src.loopEnd = mixDur; }
    const p = state.play;
    const token = ++p.token;
    p.source = src; p.ctxStart = audioCtx.currentTime; p.offset = offset; p.mixDur = mixDur;
    p.loop = useLoop; p.rangeEnd = rangeEnd;
    state.time = offset; state.isPlaying = true;
    src.onended = function () {
      if (p.token !== token || !state.isPlaying) return;
      finishPlayback(true);
    };
    src.start(0, offset);
    if (rangeEnd != null) {
      try { src.stop(audioCtx.currentTime + (rangeEnd - offset)); } catch (err) { /* ignore */ }
    }
    cancelAnimationFrame(p.raf);
    p.raf = requestAnimationFrame(tickPlayback);
    updateTransportUI(); updateTimeUI(); updatePlayhead(); updateStatus();
  }
  function togglePlay() { if (state.isPlaying) stopPlayback(false); else startPlayback(); }
  function toggleLoop() {
    state.loop = !state.loop;
    updateTransportUI();
    toast(state.loop ? '循环播放：开' : '循环播放：关', '');
  }
  function seekToTime(t) {
    stopPlayback(false);
    state.time = clampNum(t, 0, Math.max(timelineDuration(), 1));
    updateTimeUI(); updatePlayhead(); updateStatus();
  }

  /* ====================================================================== *
   * 时间线绘制
   * ====================================================================== */
  function fitCanvasAbs(canvas, w, h) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = Math.max(1, Math.round(w)), H = Math.max(1, Math.round(h));
    canvas.width = Math.max(1, Math.round(W * dpr));
    canvas.height = Math.max(1, Math.round(H * dpr));
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }
  function fitCanvasFill(canvas) {
    const parent = canvas.parentElement;
    const rect = parent.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width)), h = Math.max(1, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.max(1, Math.round(w * dpr)), ph = Math.max(1, Math.round(h * dpr));
    if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, w: w, h: h };
  }
  function syncTimelineScroll() {
    els.trackHeadersInner.style.transform = 'translateY(' + (-els.lanesScroll.scrollTop) + 'px)';
    els.rulerContent.style.transform = 'translateX(' + (-els.lanesScroll.scrollLeft) + 'px)';
  }
  function pickTimeStep(zoom, targetPx) {
    const cands = [0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120];
    for (let i = 0; i < cands.length; i++) if (cands[i] * zoom >= targetPx) return cands[i];
    return 240;
  }
  function fmtRuler(t, step) {
    if (step >= 1) return Math.round(t) + 's';
    return t.toFixed(2).replace(/0$/, '') + 's';
  }

  function renderTimeline() {
    if (!project) return;
    const zoom = state.timelineZoom;
    const dur = timelineDuration();
    const viewW = Math.max(200, els.lanesScroll.clientWidth || 600);
    const contentW = Math.max(Math.round(dur * zoom), viewW);
    const viewDur = contentW / zoom;
    const canvasH = Math.max(project.tracks.length * TRACK_H, 140);
    state.timelineMeta = { zoom: zoom, contentW: contentW, viewDur: viewDur, canvasH: canvasH, viewW: viewW };
    els.lanesSizer.style.width = contentW + 'px';
    els.lanesSizer.style.height = canvasH + 'px';
    els.rulerContent.style.width = contentW + 'px';
    drawRuler();
    drawLanesContent();
    renderHeaders();
    updatePlayhead();
    syncTimelineScroll();
  }

  function drawRuler() {
    const meta = state.timelineMeta;
    if (!meta) return;
    const ctx = fitCanvasAbs(els.rulerCanvas, meta.contentW, 28);
    const zoom = meta.zoom, w = meta.contentW, viewDur = meta.viewDur;
    ctx.clearRect(0, 0, w, 28);
    ctx.fillStyle = PAL.rulerBg;
    ctx.fillRect(0, 0, w, 28);
    const step = pickTimeStep(zoom, 66);
    const minor = step / 5;
    // 次刻度
    ctx.strokeStyle = PAL.rulerTickMinor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let t = 0; t <= viewDur + 1e-6; t += minor) {
      const x = Math.round(t * zoom) + 0.5;
      ctx.moveTo(x, 22); ctx.lineTo(x, 28);
    }
    ctx.stroke();
    // 主刻度与标签
    ctx.font = '600 9.5px ' + FONT_MONO;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    for (let t = 0; t <= viewDur + 1e-6; t += step) {
      const x = Math.round(t * zoom) + 0.5;
      ctx.strokeStyle = PAL.rulerTickMajor;
      ctx.beginPath(); ctx.moveTo(x, 16); ctx.lineTo(x, 28); ctx.stroke();
      if (x > w - 30) break;
      ctx.fillStyle = PAL.rulerLabel;
      ctx.fillText(fmtRuler(t, step), x + 5, 9.5);
    }
    // 底部基准线
    ctx.fillStyle = PAL.rulerBaseline;
    ctx.fillRect(0, 27, w, 1);
  }

  function renderHeaders() {
    let html = '';
    project.tracks.forEach(function (t) {
      const selected = t.id === state.selectedTrackId;
      const icon = t.type === 'audio' ? 'i-wave' : 'i-music';
      let sub;
      if (t.type === 'audio') sub = (t.clips.length ? t.clips.length + ' 个片段 · ' : '空音轨 · ') + (t.clips[0] ? clipDuration(t.clips[0]).toFixed(2) + ' s' : '导入音频');
      else sub = ((Synth.MAP[t.instrument] && Synth.MAP[t.instrument].name) || '音色') + ' · ' + t.clips.length + ' 片段';
      html += '<div class="track-head' + (selected ? ' selected' : '') + '" data-track-id="' + esc(t.id) + '" style="--track-color:' + esc(t.color) + '" title="点击选中音轨；在右侧属性面板重命名">'
        + '<div class="track-info"><div class="track-name">' + iconHTML(icon) + '<span>' + esc(t.name) + '</span></div><div class="track-sub">' + esc(sub) + '</div></div>'
        + '<div class="track-btns"><button class="ms-btn' + (t.muted ? ' active-mute' : '') + '" data-act="mute" type="button" title="静音（Mute）">M</button>'
        + '<button class="ms-btn' + (t.solo ? ' active-solo' : '') + '" data-act="solo" type="button" title="独奏（Solo）">S</button></div></div>';
    });
    els.trackHeadersInner.innerHTML = html;
    syncTimelineScroll();
  }

  function drawAudioClipOnCanvas(ctx, clip, track, x, y, w, h, selected) {
    const color = track.color || '#ffb24a';
    const buf = clip.buffer;
    const len = A.bufferLength(buf);
    const ch0 = buf.channels[0], ch1 = buf.channels.length > 1 ? buf.channels[1] : null;
    const r = 6;
    if (selected) {
      ctx.save();
      ctx.shadowColor = hexToRgba(color, PAL.clipSelGlowAlpha); ctx.shadowBlur = PAL.mode === 'dark' ? 13 : 10;
      roundRectPath(ctx, x, y, w, h, r);
      ctx.fillStyle = hexToRgba(color, PAL.clipAudioFillSel); ctx.fill();
      ctx.restore();
    }
    roundRectPath(ctx, x, y, w, h, r);
    ctx.fillStyle = hexToRgba(color, PAL.clipAudioFillUnsel); ctx.fill();

    ctx.save();
    roundRectPath(ctx, x, y, w, h, r);
    ctx.clip();
    // 波形
    const wx = x + 4, ww = Math.max(1, w - 8);
    const top = y + 19, bot = y + h - 6;
    const mid = (top + bot) / 2, amp = Math.max(1, (bot - top) / 2);
    const cols = Math.max(1, Math.floor(ww));
    const colW = ww / cols;
    ctx.fillStyle = hexToRgba(shadeColor(color, selected ? PAL.waveSelDelta : PAL.waveUnselDelta), selected ? PAL.waveSelAlpha : PAL.waveUnselAlpha);
    for (let col = 0; col < cols; col++) {
      const s0 = Math.floor(col / cols * len);
      const s1 = Math.min(len, Math.max(s0 + 1, Math.floor((col + 1) / cols * len)));
      let mn = 0, mx = 0;
      for (let i = s0; i < s1; i++) {
        const v = (ch0[i] + (ch1 ? ch1[i] : ch0[i])) * 0.5;
        if (v < mn) mn = v; if (v > mx) mx = v;
      }
      if (mx - mn < 0.012) { mn = -0.006; mx = 0.006; }
      ctx.fillRect(wx + col * colW, mid - mx * amp, Math.max(1, colW), Math.max(1, (mx - mn) * amp));
    }
    // 参考标记（仅示例音频原始位置有）
    if (clip.markerSec != null && clip.markerSec > 0) {
      const mx = x + 4 + clip.markerSec * state.timelineZoom;
      if (mx > x + 3 && mx < x + w - 3) {
        ctx.strokeStyle = PAL.markerLine; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.moveTo(mx + 0.5, y + 16); ctx.lineTo(mx + 0.5, y + h); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = PAL.markerLine;
        ctx.beginPath(); ctx.moveTo(mx - 3.5, y + 14); ctx.lineTo(mx + 3.5, y + 14); ctx.lineTo(mx, y + 19); ctx.closePath(); ctx.fill();
      }
    }
    ctx.restore();

    roundRectPath(ctx, x + 0.5, y + 0.5, Math.max(1, w - 1), h - 1, r);
    ctx.lineWidth = selected ? 1.5 : 1;
    ctx.strokeStyle = selected ? PAL.clipStrokeSel : hexToRgba(color, PAL.borderUnselAlpha);
    ctx.stroke();
    if (selected) {
      roundRectPath(ctx, x + 3.5, y + 3.5, Math.max(1, w - 7), h - 7, 4);
      ctx.lineWidth = 1; ctx.strokeStyle = hexToRgba(color, PAL.clipInnerAlpha); ctx.stroke();
    }
    // 标题
    ctx.save();
    roundRectPath(ctx, x, y, w, h, r); ctx.clip();
    ctx.font = '600 10.5px ' + FONT_UI;
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = selected ? PAL.clipTitleSel : PAL.clipTitle;
    if (w > 14) ctx.fillText(fitText(ctx, clip.name || '音频片段', Math.max(0, w - 16)), x + 8, y + 10.5);
    ctx.restore();
  }

  function drawInstClipOnCanvas(ctx, clip, track, x, y, w, h, selected) {
    const color = track.color || '#5eead4';
    const preset = Synth.MAP[track.instrument] || { midi: 60 };
    const r = 6;
    if (selected) {
      ctx.save();
      ctx.shadowColor = hexToRgba(color, PAL.clipSelGlowAlpha); ctx.shadowBlur = PAL.mode === 'dark' ? 13 : 10;
      roundRectPath(ctx, x, y, w, h, r);
      ctx.fillStyle = hexToRgba(color, PAL.clipInstFillSel); ctx.fill();
      ctx.restore();
    }
    roundRectPath(ctx, x, y, w, h, r);
    ctx.fillStyle = hexToRgba(color, PAL.clipInstFillUnsel); ctx.fill();

    ctx.save();
    roundRectPath(ctx, x, y, w, h, r); ctx.clip();
    const notes = clip.notes || [];
    const wx = x + 4, ww = Math.max(1, w - 8);
    if (notes.length) {
      let minP = Infinity, maxP = -Infinity;
      notes.forEach(function (n) { if (n.midi < minP) minP = n.midi; if (n.midi > maxP) maxP = n.midi; });
      if (maxP - minP < 7) { const c = preset.midi || ((minP + maxP) / 2); minP = Math.min(minP, c - 4); maxP = Math.max(maxP, c + 4); }
      const top = y + 20, bot = y + h - 6, ah = Math.max(4, bot - top);
      notes.forEach(function (n) {
        const nx = wx + (n.start || 0) * state.timelineZoom;
        const nd = Math.min(n.dur || 0.2, Math.max(0.01, (clip.duration || 0.25) - (n.start || 0)));
        const nw = Math.max(2.5, nd * state.timelineZoom - 1);
        if (nx > x + w + 2) return;
        const ny = top + (maxP - n.midi) / Math.max(1, maxP - minP) * Math.max(1, ah - 4);
        roundRectPath(ctx, nx, ny, nw, 3.4, 1.7);
        if (PAL.mode === 'dark') ctx.fillStyle = selected ? '#ffd28a' : hexToRgba(shadeColor(color, 0.35), 0.95);
        else ctx.fillStyle = hexToRgba(shadeColor(color, selected ? -0.32 : -0.12), 0.95);
        ctx.fill();
      });
    }
    ctx.font = '600 10.5px ' + FONT_UI;
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    if (!notes.length) {
      ctx.fillStyle = selected ? PAL.clipTitleSel : PAL.clipTitle;
      if (w > 14) ctx.fillText(fitText(ctx, clip.name || '空白片段', Math.max(0, w - 16)), x + 8, y + 10.5);
      if (w > 130) { ctx.font = '500 9.5px ' + FONT_UI; ctx.fillStyle = PAL.clipInlineHint; ctx.textAlign = 'center'; ctx.fillText('空白片段 · 双击或点击下方添加音符', x + w / 2, y + h / 2 + 5); }
    } else {
      ctx.fillStyle = selected ? PAL.clipTitleSel : PAL.clipTitle;
      if (w > 14) ctx.fillText(fitText(ctx, clip.name || '乐器片段', Math.max(0, w - 16)), x + 8, y + 10.5);
    }
    ctx.restore();

    roundRectPath(ctx, x + 0.5, y + 0.5, Math.max(1, w - 1), h - 1, r);
    ctx.lineWidth = selected ? 1.5 : 1;
    ctx.strokeStyle = selected ? PAL.clipStrokeSel : hexToRgba(color, PAL.borderUnselAlpha);
    ctx.stroke();
    if (selected) {
      roundRectPath(ctx, x + 3.5, y + 3.5, Math.max(1, w - 7), h - 7, 4);
      ctx.lineWidth = 1; ctx.strokeStyle = hexToRgba(color, PAL.clipInnerAlpha); ctx.stroke();
      // 右缘缩放手柄
      roundRectPath(ctx, x + w - 8, y + h / 2 - 10, 3, 20, 1.5);
      ctx.fillStyle = PAL.clipHandle; ctx.fill();
    }
  }

  function drawLanesContent() {
    const meta = state.timelineMeta;
    if (!meta) return;
    const ctx = fitCanvasAbs(els.timelineCanvas, meta.contentW, meta.canvasH);
    const zoom = meta.zoom, contentW = meta.contentW, viewDur = meta.viewDur, canvasH = meta.canvasH;
    const tracks = project.tracks;
    ctx.clearRect(0, 0, contentW, canvasH);
    ctx.fillStyle = PAL.lanesBg;
    ctx.fillRect(0, 0, contentW, canvasH);

    if (!tracks.length) {
      ctx.fillStyle = PAL.emptyTitle;
      ctx.font = '600 14px ' + FONT_UI; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('时间线是空的', contentW / 2, canvasH / 2 - 12);
      ctx.font = '500 11.5px ' + FONT_UI; ctx.fillStyle = PAL.emptySub;
      ctx.fillText('从左侧乐器库添加一件乐器，或导入一段音频素材开始制作', contentW / 2, canvasH / 2 + 14);
      return;
    }
    const tracksH = tracks.length * TRACK_H;
    tracks.forEach(function (t, i) {
      const y = i * TRACK_H;
      ctx.fillStyle = i % 2 === 0 ? PAL.laneEven : PAL.laneOdd;
      ctx.fillRect(0, y, contentW, TRACK_H);
      if (t.id === state.selectedTrackId) { ctx.fillStyle = PAL.laneSelected; ctx.fillRect(0, y, contentW, TRACK_H); }
      ctx.fillStyle = PAL.rowLine;
      ctx.fillRect(0, y + TRACK_H - 1, contentW, 1);
    });
    // 节拍网格
    const beat = beatSec();
    ctx.lineWidth = 1;
    for (let k = 0; k * beat <= viewDur + 1e-6; k++) {
      const x = Math.round(k * beat * zoom) + 0.5;
      ctx.strokeStyle = k % 4 === 0 ? PAL.gridBar : PAL.gridBeat;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, tracksH); ctx.stroke();
    }
    const solo = anySolo();
    tracks.forEach(function (t, i) {
      const y = i * TRACK_H;
      t.clips.forEach(function (c) {
        const w = Math.max(6, clipDuration(c) * zoom);
        const x = Math.round((c.start || 0) * zoom * 100) / 100;
        const selected = t.id === state.selectedTrackId && c.id === state.selectedClipId;
        if (c.type === 'audio') drawAudioClipOnCanvas(ctx, c, t, x, y + 8, w, 48, selected);
        else drawInstClipOnCanvas(ctx, c, t, x, y + 8, w, 48, selected);
      });
      if (t.muted || (solo && !t.solo)) {
        ctx.fillStyle = PAL.dimOverlay;
        ctx.fillRect(0, y, contentW, TRACK_H - 1);
      }
    });
  }

  function timelineHitAt(x, y) {
    const meta = state.timelineMeta;
    if (!meta) return null;
    const tracks = project.tracks;
    const row = Math.floor(y / TRACK_H);
    const time = Math.max(0, x / meta.zoom);
    if (row < 0 || row >= tracks.length) return { track: null, clip: null, row: row, localY: 0, time: time };
    const track = tracks[row];
    let clip = null;
    for (let i = track.clips.length - 1; i >= 0; i--) {
      const c = track.clips[i];
      const dur = clipDuration(c);
      const cx = c.start * meta.zoom;
      const cw = Math.max(6, dur * meta.zoom);
      if (x >= cx - 2 && x <= cx + cw + 2) { clip = c; break; }
    }
    return { track: track, clip: clip, row: row, localY: y - row * TRACK_H, time: time };
  }
  function timelinePointerX(e) { return e.clientX - els.timelineCanvas.getBoundingClientRect().left; }
  function timelinePointerY(e) { return e.clientY - els.timelineCanvas.getBoundingClientRect().top; }

  function seekFromPointerEvent(e) {
    const meta = state.timelineMeta;
    if (!meta) return;
    const x = clampNum(e.clientX - els.rulerCanvas.getBoundingClientRect().left, 0, meta.contentW);
    let t = x / meta.zoom;
    t = state.snap ? Math.round(t / timelineSnapSec()) * timelineSnapSec() : t;
    state.time = clampNum(t, 0, Math.max(meta.viewDur, 0));
    updateTimeUI(); updatePlayhead(); updateStatus();
  }
  function onRulerDown(e) {
    if (e.button !== 0) return;
    e.preventDefault();
    stopPlayback(false);
    state.drag = { type: 'seek' };
    seekFromPointerEvent(e);
  }

  function timelinePointerDown(e) {
    if (e.button !== 0) return;
    const meta = state.timelineMeta;
    if (!meta) return;
    const x = timelinePointerX(e), y = timelinePointerY(e);
    const hit = timelineHitAt(x, y);
    if (!hit) return;
    e.preventDefault();
    if (!hit.track) {
      // 点击音轨下方的空白：只定位播放头，不改变当前选中的片段
      stopPlayback(false);
      let t = hit.time;
      if (state.snap) t = Math.round(t / timelineSnapSec()) * timelineSnapSec();
      state.time = clampNum(t, 0, meta.viewDur);
      updateTimeUI(); updatePlayhead(); updateStatus();
      return;
    }
    if (!hit.clip) {
      stopPlayback(false);
      selectClip(hit.track.id, null);
      let t = hit.time;
      if (state.snap) t = Math.round(t / timelineSnapSec()) * timelineSnapSec();
      state.time = clampNum(t, 0, meta.viewDur);
      updateTimeUI(); updatePlayhead(); updateStatus();
      return;
    }
    if (hit.localY < 6 || hit.localY > 58) {
      stopPlayback(false);
      selectClip(hit.track.id, hit.clip.id);
      let t = hit.time;
      if (state.snap) t = Math.round(t / timelineSnapSec()) * timelineSnapSec();
      state.time = clampNum(t, 0, meta.viewDur);
      updateTimeUI(); updatePlayhead(); updateStatus();
      return;
    }
    stopPlayback(false);
    selectClip(hit.track.id, hit.clip.id);
    const clip = hit.clip;
    // 选中后画布会重绘一次，用最新布局重新计算右缘位置
    const right = (clip.start + clipDuration(clip)) * state.timelineMeta.zoom;
    const xr = e.clientX - els.timelineCanvas.getBoundingClientRect().left;
    beginGesture();
    if (hit.track.type === 'instrument' && xr >= right - 6 && xr <= right + 6) {
      state.drag = {
        type: 'clip-resize', trackId: hit.track.id, clipId: clip.id, startX: x, origStart: clip.start,
        origDur: clip.duration, moved: false
      };
    } else {
      state.drag = {
        type: 'clip-move', trackId: hit.track.id, clipId: clip.id, startX: x,
        origStart: clip.start, origDur: clipDuration(clip), moved: false
      };
    }
  }

  function updateTimelineDrag(e) {
    const d = state.drag;
    if (!d || (d.type !== 'clip-move' && d.type !== 'clip-resize')) return;
    const meta = state.timelineMeta;
    const track = trackById(d.trackId);
    const clip = clipById(track, d.clipId);
    if (!track || !clip || !meta) return;
    const x = e.clientX - els.timelineCanvas.getBoundingClientRect().left;
    const dx = (x - d.startX) / meta.zoom;
    if (d.type === 'clip-move') {
      let ns = d.origStart + dx;
      if (state.snap) { const g = timelineSnapSec(); ns = Math.round(ns / g) * g; }
      ns = Math.max(0, round4(ns));
      if (ns !== clip.start) {
        clip.start = ns; d.moved = true; markGesture();
        renderTimeline();
        if (document.activeElement !== els.inpClipStart) els.inpClipStart.value = ns.toFixed(2);
        updateTimeUI();
      }
    } else if (d.type === 'clip-resize') {
      let nd = d.origDur + dx;
      if (state.snap) { const g = timelineSnapSec(); nd = Math.round(nd / g) * g; }
      nd = round3(clampNum(nd, 0.25, 16));
      if (nd !== clip.duration) {
        clip.duration = nd; d.moved = true; markGesture();
        renderTimeline();
        if (selectedClip() === clip) drawPiano();
        if (document.activeElement !== els.inpClipDur) els.inpClipDur.value = nd.toFixed(2);
      }
    }
  }
  function finishTimelineDrag() {
    const d = state.drag;
    state.drag = null;
    if (!d) return;
    if (d.type === 'seek') return;
    endGesture(true);
    if (d.moved) {
      if (d.type === 'clip-resize' && selectedClip() && selectedClip().type === 'instrument') renderEditor();
      else refreshInspector();
      updateTimeUI(); updateStatus();
    }
  }

  function timelineDblClick(e) {
    if (e.button !== 0) return;
    const x = timelinePointerX(e), y = timelinePointerY(e);
    const hit = timelineHitAt(x, y);
    if (!hit || !hit.track || hit.clip) return;
    if (hit.localY < 6 || hit.localY > 58) return;
    if (hit.track.type !== 'instrument') return;
    stopPlayback(false);
    pushUndo();
    let start = hit.time;
    if (state.snap) start = Math.floor(start / timelineSnapSec() + 1e-9) * timelineSnapSec();
    const clip = { id: uid('clip'), type: 'instrument', name: '空白片段', start: round4(start), duration: 2, gain: 1, notes: [] };
    hit.track.clips.push(clip);
    selectClip(hit.track.id, clip.id);
    markDirty();
    toast('已创建空白片段：在下方钢琴卷帘点击网格即可添加音符', 'good');
  }

  function timelineHover(e) {
    if (state.drag) return;
    const x = timelinePointerX(e), y = timelinePointerY(e);
    const hit = timelineHitAt(x, y);
    let cursor = 'default';
    if (hit && hit.track && hit.clip && hit.localY >= 6 && hit.localY <= 58) {
      const c = hit.clip;
      const right = (c.start + clipDuration(c)) * state.timelineMeta.zoom;
      if (hit.track.type === 'instrument' && Math.abs(x - right) <= 6) cursor = 'ew-resize'; else cursor = 'grab';
    } else if (hit && hit.track) cursor = 'pointer';
    els.timelineCanvas.style.cursor = cursor;
  }

  function onTrackHeaderClick(e) {
    const btn = e.target.closest('button[data-act]');
    const head = e.target.closest('.track-head');
    if (!head) return;
    const trackId = head.getAttribute('data-track-id');
    if (btn) {
      e.stopPropagation();
      if (btn.getAttribute('data-act') === 'mute') toggleMute(trackId);
      else if (btn.getAttribute('data-act') === 'solo') toggleSolo(trackId);
      return;
    }
    const t = trackById(trackId);
    if (!t) return;
    stopPlayback(false);
    selectClip(t.id, t.clips.length ? t.clips[0].id : null);
  }
  function toggleMute(trackId) {
    const t = trackById(trackId);
    if (!t) return;
    stopPlayback(false); pushUndo();
    t.muted = !t.muted;
    renderAll(); markDirty();
    toast(t.muted ? '已静音「' + t.name + '」' : '已取消静音「' + t.name + '」', '');
  }
  function toggleSolo(trackId) {
    const t = trackById(trackId);
    if (!t) return;
    stopPlayback(false); pushUndo();
    t.solo = !t.solo;
    renderAll(); markDirty();
    toast(t.solo ? '已独奏「' + t.name + '」' : '已取消独奏「' + t.name + '」', '');
  }

  /* ====================================================================== *
   * 乐器库
   * ====================================================================== */
  function renderLibrary() {
    const cat = state.instrumentCat;
    const q = state.instrumentQuery.trim().toLowerCase();
    const allCount = Synth.INSTRUMENTS.length + userLib.items.length;
    const tabs = [{ id: 'all', name: '全部音效', short: '全部', color: '#ffb347', count: allCount }]
      .concat(Synth.CATEGORIES.map(function (c) {
        return { id: c.id, name: c.name, short: c.short || c.name, color: c.color, count: Synth.INSTRUMENTS.filter(function (m) { return m.cat === c.id; }).length };
      }))
      .concat([{ id: 'user', name: '用户音效（文件夹）', short: '用户', color: USER_COLOR, count: userLib.items.length }]);
    els.catRow.innerHTML = tabs.map(function (t) {
      return '<button class="lib-tab' + (cat === t.id ? ' active' : '') + '" data-cat="' + t.id + '" type="button" role="tab" aria-selected="' + (cat === t.id ? 'true' : 'false') + '"'
        + ' title="' + esc(t.name) + '：' + t.count + ' 个" style="--tab-color:' + t.color + '">'
        + '<span class="lt-name">' + esc(t.short) + '</span><span class="lt-count">' + t.count + '</span></button>';
    }).join('');

    const builtin = cat === 'user' ? [] : Synth.INSTRUMENTS.filter(function (m) {
      if (cat !== 'all' && m.cat !== cat) return false;
      if (!q) return true;
      return (m.name + ' ' + m.en + ' ' + m.desc + ' ' + catOf(m.cat).name + ' ' + m.id).toLowerCase().indexOf(q) >= 0;
    });
    const userShown = cat === 'all' || cat === 'user' ? userLib.items.filter(function (it) {
      if (q && (it.name + ' ' + it.folder).toLowerCase().indexOf(q) < 0) return false;
      if (cat !== 'user' || userLib.sub === 'all') return true;
      if (userLib.sub === '__root') return !it.cat;
      return it.cat === userLib.sub;
    }) : [];

    const shownTotal = builtin.length + userShown.length;
    els.libCount.textContent = cat === 'user' ? String(shownTotal) : (q || cat !== 'all' ? shownTotal + '/' + allCount : String(allCount));
    renderUserPanel();

    const builtinHTML = builtin.map(function (m) {
      const mc = catOf(m.cat);
      const selected = m.id === state.selectedInstrument;
      return '<div class="inst-card' + (selected ? ' selected' : '') + '" data-id="' + m.id + '" role="button" tabindex="0" title="' + esc(m.desc) + '&#10;单击选中 · 双击新建音轨">'
        + '<span class="inst-ico" style="color:' + mc.color + ';background:' + hexToRgba(mc.color, 0.12) + '">' + iconHTML(CAT_ICON[m.cat] || 'i-wave') + '</span>'
        + '<div class="inst-txt"><div class="inst-name"><span>' + esc(m.name) + '</span>' + (m.oneShot ? '<span class="tag-one">单发</span>' : '') + '</div>'
        + '<div class="inst-desc">' + esc(m.desc) + '</div></div>'
        + '<div class="inst-acts"><button class="inst-act" data-act="preview" type="button" title="试听音色" tabindex="-1">' + iconHTML('i-play') + '</button>'
        + '<button class="inst-act add" data-act="add" type="button" title="用这个音色新建音轨" tabindex="-1">' + iconHTML('i-plus') + '</button></div></div>';
    }).join('');
    const userHTML = userShown.map(function (it) {
      const label = it.name.replace(/\.[^.]+$/, '');
      return '<div class="inst-card user-card" data-id="' + esc(USER_PREFIX + it.key) + '" role="button" tabindex="0" title="' + esc(it.key) + '&#10;双击加到时间线">'
        + '<span class="inst-ico" style="color:' + USER_COLOR + ';background:' + hexToRgba(USER_COLOR, 0.14) + '">' + iconHTML('i-user') + '</span>'
        + '<div class="inst-txt"><div class="inst-name"><span>' + esc(label) + '</span><span class="tag-user">' + esc(it.cat || '未分类') + '</span></div>'
        + '<div class="inst-desc">' + it.dur.toFixed(2) + ' s · ' + esc(it.folder || '用户音效根目录') + '</div></div>'
        + '<div class="inst-acts"><button class="inst-act" data-act="preview" type="button" title="试听" tabindex="-1">' + iconHTML('i-play') + '</button>'
        + '<button class="inst-act add" data-act="add" type="button" title="加到时间线（新音轨）" tabindex="-1">' + iconHTML('i-plus') + '</button></div></div>';
    }).join('');
    if (!shownTotal) {
      let msg = '没有找到匹配的音效<br>换个关键词，或选择「全部」页签';
      if (cat === 'user') msg = userLib.status === 'ready' ? '这个分类里没有音效<br>换个页签或关键词看看' : '选择你的音效文件夹后，里面的音效会显示在这里';
      els.instList.innerHTML = '<div class="inst-empty">' + msg + '</div>';
      return;
    }
    els.instList.innerHTML = builtinHTML + userHTML;
  }
  function updateLibrarySelection() {
    Array.prototype.forEach.call(els.instList.querySelectorAll('.inst-card'), function (card) {
      card.classList.toggle('selected', card.getAttribute('data-id') === state.selectedInstrument);
    });
    const meta = Synth.MAP[state.selectedInstrument];
    els.btnAddInstrument.title = '用当前选中的「' + (meta ? meta.name : '乐器') + '」新建一条音轨';
  }
  function selectInstrument(id) {
    if (!Synth.MAP[id]) return;
    state.selectedInstrument = id;
    updateLibrarySelection();
  }
  function addInstrumentTrack(id) {
    if (String(id).indexOf(USER_PREFIX) === 0) { addUserItem(String(id).slice(USER_PREFIX.length)); return; }
    const meta = Synth.MAP[id];
    if (!meta) return;
    const cat = catOf(meta.cat);
    stopPlayback(false); stopPreview();
    pushUndo();
    const clipDur = Math.max(2, Math.ceil((meta.dur + 0.4) * 2) / 2);
    const baseName = meta.name;
    let name = baseName, n = 2;
    while (project.tracks.some(function (t) { return t.name === name; })) { name = baseName + ' ' + n; n++; }
    const note = { id: uid('note'), start: 0, dur: round3(meta.oneShot ? meta.dur : Math.min(meta.dur, clipDur)), midi: meta.midi, vel: 0.85 };
    const clip = { id: uid('clip'), type: 'instrument', name: meta.name, start: 0, duration: clipDur, gain: 1, notes: [note] };
    const track = {
      id: uid('trk'), type: 'instrument', name: name, color: cat.color, instrument: id,
      volume: 0.9, pan: 0, muted: false, solo: false, clips: [clip]
    };
    project.tracks.push(track);
    state.selectedInstrument = id;
    state.selectedTrackId = track.id; state.selectedClipId = clip.id; state.selectedNoteId = note.id;
    ensurePianoRange(clip, track);
    clearActiveDrags();
    renderAll(); markDirty();
    previewInstrument(id, meta.midi, meta.dur, 0.85);
    toast('已添加「' + meta.name + '」音轨：点击下方钢琴卷帘的网格可增删音符，拖动片段可调整时间', 'good');
  }
  /* ====================================================================== *
   * 用户音效文件夹
   *   Chrome / Edge：showDirectoryPicker 选择文件夹，句柄存入 IndexedDB，下次启动可直接授权读取
   *   其它情况：webkitdirectory 文件选择器（每次打开需重新选择）
   * ====================================================================== */
  const USER_AUDIO_RE = /\.(wav|mp3|ogg|oga|flac|m4a|aac|webm)$/i;
  const hasDirPicker = typeof window.showDirectoryPicker === 'function';
  const HANDLE_DB = 'sfxforge-fs', HANDLE_STORE = 'kv', HANDLE_KEY = 'userSfxDir';
  const userLib = { status: 'none', name: '', handle: null, source: null, items: [], sub: 'all', total: 0, done: 0, failed: 0, error: '', scanId: 0 };
  const userBufferCache = new Map();

  function idbRun(mode, makeRequest) {
    return new Promise(function (resolve, reject) {
      const open = indexedDB.open(HANDLE_DB, 1);
      open.onupgradeneeded = function () { open.result.createObjectStore(HANDLE_STORE); };
      open.onerror = function () { reject(open.error); };
      open.onsuccess = function () {
        const db = open.result;
        let req = null;
        try {
          const tx = db.transaction(HANDLE_STORE, mode);
          req = makeRequest(tx.objectStore(HANDLE_STORE));
          tx.oncomplete = function () { db.close(); resolve(req ? req.result : undefined); };
          tx.onerror = function () { db.close(); reject(tx.error); };
          tx.onabort = function () { db.close(); reject(tx.error); };
        } catch (err) {
          db.close();
          reject(err);
        }
      };
    });
  }
  function saveDirHandle(handle) { return idbRun('readwrite', function (s) { return s.put(handle, HANDLE_KEY); }).catch(function () {}); }
  function loadDirHandle() { return idbRun('readonly', function (s) { return s.get(HANDLE_KEY); }).catch(function () { return null; }); }
  function clearDirHandle() { return idbRun('readwrite', function (s) { return s.delete(HANDLE_KEY); }).catch(function () {}); }

  async function collectDirEntries(dir, prefix, out) {
    for await (const entry of dir.values()) {
      if (entry.kind === 'directory') {
        await collectDirEntries(entry, prefix ? prefix + '/' + entry.name : entry.name, out);
      } else if (USER_AUDIO_RE.test(entry.name)) {
        out.push({ name: entry.name, folder: prefix, getFile: function () { return entry.getFile(); } });
      }
    }
    return out;
  }
  function collectFileEntries(files) {
    const out = [];
    Array.prototype.forEach.call(files, function (f) {
      if (!USER_AUDIO_RE.test(f.name)) return;
      const parts = String(f.webkitRelativePath || f.name).split('/');
      parts.shift();
      parts.pop();
      out.push({ name: f.name, folder: parts.join('/'), getFile: function () { return Promise.resolve(f); } });
    });
    return out;
  }

  async function decodeUserEntries(entries) {
    const scanId = ++userLib.scanId;
    userBufferCache.clear();
    userLib.status = 'scanning'; userLib.items = []; userLib.failed = 0; userLib.total = entries.length; userLib.done = 0; userLib.error = '';
    renderLibrary();
    const items = [];
    for (let i = 0; i < entries.length; i++) {
      if (scanId !== userLib.scanId) return;
      const en = entries[i];
      const key = (en.folder ? en.folder + '/' : '') + en.name;
      try {
        const buf = await decodeAudioFile(await en.getFile());
        if (!buf.channels.length || A.bufferLength(buf) < 2) throw new Error('空音频');
        userBufferCache.set(key, buf);
        items.push({ key: key, name: en.name, folder: en.folder, cat: en.folder ? en.folder.split('/')[0] : '', dur: A.bufferDuration(buf), getFile: en.getFile });
      } catch (err) {
        userLib.failed++;
      }
      userLib.done = i + 1;
      if (i % 3 === 2 || i === entries.length - 1) renderLibrary();
    }
    if (scanId !== userLib.scanId) return;
    items.sort(function (a, b) {
      return (a.folder || '').localeCompare(b.folder || '', 'zh') || a.name.localeCompare(b.name, 'zh', { numeric: true });
    });
    userLib.items = items;
    userLib.status = 'ready';
    renderLibrary();
  }
  async function scanUserHandle(handle) {
    userLib.handle = handle; userLib.source = 'handle'; userLib.name = handle.name || '用户音效';
    userLib.status = 'scanning'; renderLibrary();
    try {
      await decodeUserEntries(await collectDirEntries(handle, '', []));
    } catch (err) {
      userLib.status = 'error'; userLib.error = err && err.message ? err.message : String(err);
      renderLibrary();
    }
  }
  async function chooseUserFolder() {
    if (!hasDirPicker) { els.dirInput.click(); return; }
    let handle;
    try { handle = await window.showDirectoryPicker({ id: 'sfxforge-user-sfx', mode: 'read' }); }
    catch (err) { return; }
    saveDirHandle(handle);
    await scanUserHandle(handle);
  }
  async function restoreUserFolder() {
    if (!hasDirPicker) return;
    const handle = await loadDirHandle();
    if (!handle) return;
    userLib.handle = handle; userLib.source = 'handle'; userLib.name = handle.name || '用户音效';
    let perm = 'prompt';
    try { perm = await handle.queryPermission({ mode: 'read' }); } catch (err) { perm = 'prompt'; }
    if (perm === 'granted') await scanUserHandle(handle);
    else { userLib.status = 'need-permission'; renderLibrary(); }
  }
  async function authorizeUserFolder() {
    const handle = userLib.handle;
    if (!handle) { chooseUserFolder(); return; }
    let perm = 'denied';
    try { perm = await handle.requestPermission({ mode: 'read' }); } catch (err) { perm = 'denied'; }
    if (perm === 'granted') await scanUserHandle(handle);
    else toast('没有读取权限：请重新授权，或选择文件夹', 'warn');
  }
  async function refreshUserFolder() {
    if (userLib.source === 'handle' && userLib.handle) {
      let perm = 'prompt';
      try { perm = await userLib.handle.queryPermission({ mode: 'read' }); } catch (err) { perm = 'prompt'; }
      if (perm === 'granted') await scanUserHandle(userLib.handle);
      else await authorizeUserFolder();
      return;
    }
    if (hasDirPicker) chooseUserFolder(); else els.dirInput.click();
  }
  function forgetUserFolder() {
    userLib.scanId++;
    userLib.handle = null; userLib.source = null; userLib.items = []; userLib.status = 'none';
    userLib.name = ''; userLib.sub = 'all'; userLib.failed = 0; userLib.error = '';
    userBufferCache.clear();
    clearDirHandle();
    renderLibrary();
    toast('已忘记这个文件夹（文件本身没有被删除）', 'good');
  }
  function onDirInputChange() {
    const files = Array.from(els.dirInput.files || []);
    els.dirInput.value = '';
    if (!files.length) return;
    const first = String(files[0].webkitRelativePath || '').split('/')[0];
    userLib.handle = null; userLib.source = 'files'; userLib.name = first || '用户音效'; userLib.sub = 'all';
    decodeUserEntries(collectFileEntries(files));
  }
  function onUserPanelClick(e) {
    const sub = e.target.closest('[data-sub]');
    if (sub) { userLib.sub = sub.getAttribute('data-sub'); renderLibrary(); return; }
    const btn = e.target.closest('[data-up]');
    if (!btn) return;
    const act = btn.getAttribute('data-up');
    if (act === 'choose') chooseUserFolder();
    else if (act === 'authorize') authorizeUserFolder();
    else if (act === 'refresh') refreshUserFolder();
    else if (act === 'forget' && window.confirm('忘记这个文件夹？（只是取消记住，不会删除任何音效文件）')) forgetUserFolder();
  }
  function renderUserPanel() {
    if (!els.userPanel) return;
    const show = state.instrumentCat === 'user';
    els.userPanel.hidden = !show;
    if (!show) return;
    const L = userLib, name = esc(L.name || '用户音效');
    const btn = function (act, label, cls, icon) {
      return '<button class="mini-btn' + (cls ? ' ' + cls : '') + '" type="button" data-up="' + act + '">' + iconHTML(icon || 'i-folder') + label + '</button>';
    };
    let title = '', desc = '', actions = '';
    if (L.status === 'none') {
      title = '选择用户音效文件夹';
      desc = '把你在别处找到的音效放进「游戏音效工坊\\用户音效」文件夹，然后在这里选中它。子文件夹名会成为分类。';
      actions = btn('choose', '选择文件夹', 'accent', 'i-folder');
    } else if (L.status === 'need-permission') {
      title = '已记住文件夹：' + name;
      desc = '浏览器需要你确认一次读取权限（每次启动工具后点一次即可）。';
      actions = btn('authorize', '授权读取', 'accent', 'i-check') + btn('forget', '忘记', '', 'i-x');
    } else if (L.status === 'scanning') {
      title = '正在读取「' + name + '」';
      desc = '已处理 ' + L.done + ' / ' + L.total + ' 个文件…';
    } else if (L.status === 'error') {
      title = '读取失败';
      desc = esc(L.error) + '。请检查文件夹是否存在，或重新选择。';
      actions = btn('choose', '重新选择', 'accent', 'i-folder');
    } else {
      title = '「' + name + '」';
      desc = '共 ' + L.items.length + ' 个音效' + (L.failed ? '，' + L.failed + ' 个无法解码已跳过' : '') + '。放入新文件后点「刷新」。';
      actions = btn('refresh', '刷新', 'accent', 'i-reset') + btn('choose', '更换', '', 'i-folder') + btn('forget', '忘记', '', 'i-x');
    }
    if (!hasDirPicker && L.status !== 'none') desc += ' 当前浏览器无法记住文件夹，每次打开需要重新选择。';
    const cats = [];
    L.items.forEach(function (it) { if (it.cat && cats.indexOf(it.cat) < 0) cats.push(it.cat); });
    const hasRoot = L.items.some(function (it) { return !it.cat; });
    let subs = '';
    if (L.status === 'ready' && L.items.length) {
      const chip = function (id, label, count) {
        return '<button class="sub-chip' + (L.sub === id ? ' active' : '') + '" type="button" data-sub="' + esc(id) + '">' + esc(label) + ' <i>' + count + '</i></button>';
      };
      subs = '<div class="up-subs">' + chip('all', '全部', L.items.length)
        + (hasRoot ? chip('__root', '未分类', L.items.filter(function (it) { return !it.cat; }).length) : '')
        + cats.map(function (c) { return chip(c, c, L.items.filter(function (it) { return it.cat === c; }).length); }).join('') + '</div>';
    }
    els.userPanelBody.innerHTML = '<div class="up-title">' + title + '</div>'
      + '<div class="up-desc">' + desc + '</div>'
      + (actions ? '<div class="up-actions">' + actions + '</div>' : '')
      + subs;
  }

  async function getUserBuffer(key) {
    if (userBufferCache.has(key)) return userBufferCache.get(key);
    const it = userLib.items.find(function (x) { return x.key === key; });
    if (!it) return null;
    const buf = await decodeAudioFile(await it.getFile());
    userBufferCache.set(key, buf);
    return buf;
  }
  async function previewUserItem(key) {
    const buf = await getUserBuffer(key).catch(function () { return null; });
    if (!buf) { toast('这个音效无法读取，可能已被移动或删除', 'error'); return; }
    stopPlayback(false);
    playPreviewBuffer(buf, { key: 'asset' });
  }
  async function addUserItem(key) {
    const it = userLib.items.find(function (x) { return x.key === key; });
    const buf = await getUserBuffer(key).catch(function () { return null; });
    if (!it || !buf) { toast('这个音效无法读取，可能已被移动或删除', 'error'); return; }
    addAudioAssetTrack(it.name.replace(/\.[^.]+$/, ''), buf, state.time);
  }
  function addAudioAssetTrack(name, buf, at) {
    stopPlayback(false); stopPreview();
    pushUndo();
    const label = String(name || '音效');
    const track = {
      id: uid('trk'), type: 'audio', name: label.slice(0, 28), color: USER_COLOR,
      volume: 1, pan: 0, muted: false, solo: false, clips: []
    };
    const clip = {
      id: uid('clip'), type: 'audio', name: label.slice(0, 48), start: round4(snapTimelineTime(Math.max(0, at || 0))),
      gain: 1, fadeIn: 0, fadeOut: 0, markerSec: null, buffer: A.cloneBuffer(buf)
    };
    track.clips.push(clip);
    project.tracks.push(track);
    state.selectedTrackId = track.id; state.selectedClipId = clip.id; state.selectedNoteId = null;
    state.audioSelOwner = clip.id; state.waveZoom = 1;
    state.audioSel = { start: 0, end: 0 };
    state.audioView = { start: 0, end: A.bufferDuration(clip.buffer) };
    clearActiveDrags();
    renderAll(); markDirty();
    toast('已加入「' + clip.name + '」（' + A.bufferDuration(clip.buffer).toFixed(2) + ' s）：可在下方波形裁剪后再导出', 'good', 3600);
  }

  function clearActiveDrags() { state.drag = null; state.waveDrag = null; state.pianoDrag = null; }

  /* ====================================================================== *
   * 波形编辑器
   * ====================================================================== */
  function clampAudioSelection() {
    const c = selectedClip();
    if (!c || c.type !== 'audio') return;
    const dur = A.bufferDuration(c.buffer);
    let s = clampNum(num(state.audioSel.start, 0), 0, dur);
    let e = clampNum(num(state.audioSel.end, 0), 0, dur);
    if (e < s) { const tmp = s; s = e; e = tmp; }
    state.audioSel = { start: s, end: e };
  }
  function hasAudioSelection() { return state.audioSel.end - state.audioSel.start > 0.0004; }
  function audioSelSamples(c) {
    const sr = c.buffer.sampleRate || SR, len = A.bufferLength(c.buffer);
    return [clampNum(Math.round(state.audioSel.start * sr), 0, len), clampNum(Math.round(state.audioSel.end * sr), 0, len)];
  }
  function clampAudioView(c) {
    if (!c || c.type !== 'audio') return;
    const dur = A.bufferDuration(c.buffer);
    let z = clampNum(num(state.waveZoom, 1), 1, 16);
    if (!(dur > 0.001)) { z = 1; state.waveZoom = 1; state.audioView = { start: 0, end: dur }; return; }
    let vLen = Math.min(dur, Math.max(0.005, dur / z));
    if (vLen >= dur - 1e-7) { z = 1; vLen = dur; state.waveZoom = 1; }
    let s = clampNum(num(state.audioView.start, 0), 0, Math.max(0, dur - vLen));
    state.audioView = { start: s, end: s + vLen };
  }
  function setWaveZoom(z, anchorSec) {
    const c = selectedClip();
    if (!c || c.type !== 'audio') return;
    const dur = A.bufferDuration(c.buffer);
    if (!(dur > 0.01)) return;
    z = clampNum(z, 1, 16);
    const oldLen = state.audioView.end - state.audioView.start;
    const anchor = anchorSec != null ? anchorSec : (hasAudioSelection() ? (state.audioSel.start + state.audioSel.end) / 2 : state.audioView.start + oldLen / 2);
    let vLen = dur / z;
    if (z <= 1.0001) { z = 1; vLen = dur; }
    vLen = Math.min(dur, Math.max(0.005, vLen));
    let start = clampNum(anchor - (anchor - state.audioView.start) * (vLen / Math.max(0.0001, oldLen)), 0, Math.max(0, dur - vLen));
    // 以锚点为中心缩放更直观
    if (z > 1.0001) start = clampNum(anchor - vLen / 2, 0, Math.max(0, dur - vLen));
    else start = 0;
    state.waveZoom = z;
    state.audioView = { start: start, end: start + vLen };
    updateWaveViewUI();
    drawWaveform();
  }
  function updateWaveViewUI() {
    const c = selectedClip();
    if (!c || c.type !== 'audio' || !$('#waveZoomBtns')) return;
    const dur = A.bufferDuration(c.buffer);
    const vLen = state.audioView.end - state.audioView.start;
    Array.prototype.forEach.call(els.editorBody.querySelectorAll('[data-zoom]'), function (btn) {
      const val = parseFloat(btn.getAttribute('data-zoom'));
      btn.classList.toggle('active', Math.abs(state.waveZoom - val) / val < 0.06);
    });
    const pan = $('#wavePan');
    if (pan) {
      const max = Math.max(0, dur - vLen);
      pan.max = String(max);
      pan.step = String(Math.max(0.0005, max / 1000));
      pan.value = String(clampNum(state.audioView.start, 0, max));
      pan.disabled = max <= 0.0001;
    }
  }

  function drawWaveform() {
    const canvas = $('#waveCanvas');
    const c = selectedClip();
    if (!canvas || !c || c.type !== 'audio') return;
    const fit = fitCanvasFill(canvas);
    const ctx = fit.ctx, w = fit.w, h = fit.h;
    const buf = c.buffer, sr = buf.sampleRate || SR, len = A.bufferLength(buf);
    const dur = len / sr;
    const v0 = state.audioView.start, v1 = Math.max(v0 + 0.0001, state.audioView.end);
    const viewLen = v1 - v0;
    const rulerH = 22, plotTop = 28, plotBot = h - 8, plotH = Math.max(10, plotBot - plotTop), mid = (plotTop + plotBot) / 2, amp = plotH / 2 - 3;

    ctx.clearRect(0, 0, w, h);
    // 背景
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, PAL.waveBgTop); bg.addColorStop(1, PAL.waveBgBottom);
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    // 时间网格与标尺
    const step = pickTimeStep(w / viewLen, 72);
    ctx.font = '600 9.5px ' + FONT_MONO; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    for (let k = 0; ; k++) {
      const t = Math.ceil((v0 - 1e-9) / (step / 4)) * (step / 4) + k * (step / 4);
      if (t > v1 + 1e-9) break;
      const x = Math.round((t - v0) / viewLen * w) + 0.5;
      const isMajor = Math.abs(t / step - Math.round(t / step)) < 1e-4;
      ctx.strokeStyle = isMajor ? PAL.waveGridMajor : PAL.waveGridMinor;
      ctx.beginPath(); ctx.moveTo(x, isMajor ? 20 : 23); ctx.lineTo(x, h); ctx.stroke();
      if (isMajor) {
        const label = fmtRuler(t, step);
        if (x + 42 < w) { ctx.fillStyle = PAL.waveLabel; ctx.fillText(label, x + 5, 10.5); }
      }
    }
    // 标尺底线 / 零线
    ctx.fillStyle = PAL.waveRulerLine; ctx.fillRect(0, rulerH, w, 1);
    ctx.fillStyle = PAL.waveZeroLine; ctx.fillRect(0, Math.round(mid) + 0.5, w, 1);

    // 波形（峰值列）
    const ch0 = buf.channels[0], ch1 = buf.channels.length > 1 ? buf.channels[1] : null;
    const cols = Math.max(1, Math.floor(w));
    const xToSample = function (px) { return (v0 + (px / w) * viewLen) * sr; };
    const grad = ctx.createLinearGradient(0, plotTop, 0, plotBot);
    grad.addColorStop(0, PAL.waveGradTop); grad.addColorStop(0.5, PAL.waveGradMid); grad.addColorStop(1, PAL.waveGradBottom);
    ctx.fillStyle = grad;
    for (let col = 0; col < cols; col++) {
      const s0 = clampNum(Math.floor(xToSample(col)), 0, Math.max(0, len - 1));
      const s1 = clampNum(Math.ceil(xToSample(col + 1)), s0 + 1, len);
      let mn = 0, mx = 0;
      for (let i = s0; i < s1; i++) {
        const v = (ch0[i] + (ch1 ? ch1[i] : ch0[i])) * 0.5;
        if (v < mn) mn = v; if (v > mx) mx = v;
      }
      if (mx - mn < 0.004) { mn = -0.002; mx = 0.002; }
      ctx.fillRect(col, mid - mx * amp, 1, Math.max(1, (mx - mn) * amp));
    }

    // 原始音频转折标记
    if (c.markerSec != null && c.markerSec > 0 && c.markerSec >= v0 && c.markerSec <= v1) {
      const mx = (c.markerSec - v0) / viewLen * w;
      ctx.save();
      ctx.strokeStyle = PAL.markerLine; ctx.lineWidth = 1; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(Math.round(mx) + 0.5, rulerH); ctx.lineTo(Math.round(mx) + 0.5, plotBot); ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = '600 9.5px ' + FONT_UI; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      const label = '原曲转折 ' + c.markerSec.toFixed(2) + 's';
      const tw = ctx.measureText(label).width + 12;
      let lx = mx + 6; if (lx + tw > w - 6) lx = mx - 6 - tw;
      roundRectPath(ctx, lx, plotTop + 4, tw, 18, 5); ctx.fillStyle = PAL.markerLabelBg; ctx.fill();
      ctx.strokeStyle = PAL.markerLabelBorder; ctx.stroke();
      ctx.fillStyle = PAL.markerLabelText; ctx.fillText(label, lx + 6, plotTop + 13.5);
      ctx.restore();
    }

    // 选区
    const sel = state.audioSel;
    const s = clampNum(sel.start, v0, v1), e = clampNum(sel.end, v0, v1);
    const hasRange = state.audioSel.end - state.audioSel.start > 0.0004 && e > s;
    if (hasRange) {
      const xs = (s - v0) / viewLen * w, xe = (e - v0) / viewLen * w;
      ctx.fillStyle = PAL.dimOverlay;
      ctx.fillRect(0, rulerH + 1, xs, h - rulerH - 1);
      ctx.fillRect(xe, rulerH + 1, Math.max(0, w - xe), h - rulerH - 1);
      ctx.fillStyle = PAL.selFill;
      ctx.fillRect(xs, rulerH + 1, xe - xs, h - rulerH - 1);
      ctx.fillStyle = PAL.selTopBand;
      ctx.fillRect(xs, 0, xe - xs, rulerH + 1);
      ctx.fillStyle = PAL.selLine;
      ctx.fillRect(Math.round(xs), 0, 1.5, h);
      ctx.fillRect(Math.round(xe) - 1, 0, 1.5, h);
      //  grips
      roundRectPath(ctx, Math.round(xs) - 3, rulerH + 7, 6, 22, 3); ctx.fill();
      roundRectPath(ctx, Math.round(xe) - 3, rulerH + 7, 6, 22, 3); ctx.fill();
    } else {
      const x = Math.round((state.audioSel.start - v0) / viewLen * w) + 0.5;
      if (x >= 0 && x <= w) {
        ctx.fillStyle = PAL.caret;
        ctx.fillRect(x, rulerH, 1, h - rulerH);
        ctx.beginPath(); ctx.moveTo(x - 4, 0); ctx.lineTo(x + 4, 0); ctx.lineTo(x, 7); ctx.closePath(); ctx.fill();
      }
    }
    // 顶部边缘修饰
    ctx.fillStyle = PAL.topEdge; ctx.fillRect(0, 0, w, 1);
  }

  function updateAudioReadout() {
    const el = $('#selReadout');
    if (!el) return;
    const c = selectedClip();
    if (!c || c.type !== 'audio') return;
    const dur = A.bufferDuration(c.buffer);
    if (hasAudioSelection()) {
      el.innerHTML = '选区 <b>' + state.audioSel.start.toFixed(3) + '</b> – <b>' + state.audioSel.end.toFixed(3) + '</b> s'
        + ' <span class="dim">· 时长</span> <b>' + (state.audioSel.end - state.audioSel.start).toFixed(3) + '</b> s'
        + ' <span class="dim">· 片段共 ' + dur.toFixed(3) + ' s</span>';
    } else {
      el.innerHTML = '<span class="dim">未选择区域 · 在波形上拖拽选择要处理的片段（当前片段 ' + dur.toFixed(3) + ' s）</span>';
    }
  }
  function updateEditorButtons() {
    if (!els.editorPanel) return;
    const c = selectedClip();
    const audio = !!(c && c.type === 'audio');
    const inst = !!(c && c.type === 'instrument');
    const noRange = !hasAudioSelection();
    Array.prototype.forEach.call(els.editorPanel.querySelectorAll('[data-act]'), function (btn) {
      const act = btn.getAttribute('data-act');
      let dis = false;
      if (audio) {
        if (['delete', 'crop', 'copy', 'cut', 'play-sel'].includes(act)) dis = noRange;
        if (act === 'paste') dis = !state.audioClipboard;
      } else if (inst) {
        if (act === 'delete-note') dis = !selectedNote();
        if (act === 'quantize') dis = !(c.notes && c.notes.length);
      }
      btn.disabled = dis;
    });
  }

  function waveCoords(e) {
    const r = els.editorBody.querySelector('#waveCanvas').getBoundingClientRect();
    // 允许指针略微拖出画布，这样在左右边缘可以精确选到 0 和结尾
    return { x: clampNum(e.clientX - r.left, -60, r.width + 60), y: e.clientY - r.top, w: r.width, h: r.height };
  }
  function waveTimeFromX(x, w) {
    const c = selectedClip(); if (!c || c.type !== 'audio') return 0;
    const dur = A.bufferDuration(c.buffer);
    const v0 = state.audioView.start, vLen = state.audioView.end - state.audioView.start;
    return clampNum(v0 + (x / Math.max(1, w)) * vLen, 0, dur);
  }
  function waveHandleAt(x, w) {
    if (!hasAudioSelection()) return null;
    const v0 = state.audioView.start, vLen = state.audioView.end - state.audioView.start;
    const xs = (state.audioSel.start - v0) / vLen * w;
    const xe = (state.audioSel.end - v0) / vLen * w;
    const inView = function (px) { return px >= -8 && px <= w + 8; };
    if (inView(xs) && Math.abs(x - xs) <= 6) return 'start';
    if (inView(xe) && Math.abs(x - xe) <= 6) return 'end';
    return null;
  }
  function wavePointerDown(e) {
    if (e.button !== 0) return;
    const c = selectedClip(); if (!c || c.type !== 'audio') return;
    const canvas = els.editorBody.querySelector('#waveCanvas'); if (!canvas) return;
    const pos = waveCoords(e);
    e.preventDefault();
    stopPlayback(false);
    const t = waveTimeFromX(pos.x, pos.w);
    const handle = waveHandleAt(pos.x, pos.w);
    if (handle) {
      state.waveDrag = { type: 'handle', which: handle, startX: pos.x, w: pos.w, changed: false };
    } else {
      state.audioSel = { start: t, end: t };
      state.waveDrag = { type: 'select', anchor: t, startX: pos.x, w: pos.w, changed: false };
      drawWaveform(); updateAudioReadout(); updateEditorButtons();
    }
  }
  function updateWaveDrag(e) {
    const d = state.waveDrag; if (!d) return;
    const c = selectedClip(); if (!c || c.type !== 'audio') return;
    const pos = waveCoords(e);
    const t = waveTimeFromX(pos.x, pos.w);
    const dur = A.bufferDuration(c.buffer);
    if (d.type === 'select') {
      if (Math.abs(pos.x - d.startX) < 2 && !d.changed) return;
      d.changed = true;
      state.audioSel = { start: Math.min(d.anchor, t), end: Math.max(d.anchor, t) };
    } else {
      if (d.which === 'start') state.audioSel.start = clampNum(t, 0, Math.max(0, state.audioSel.end - 0.002));
      else state.audioSel.end = clampNum(t, Math.min(dur, state.audioSel.start + 0.002), dur);
      d.changed = true;
    }
    drawWaveform(); updateAudioReadout(); updateEditorButtons();
  }
  function finishWaveDrag() {
    if (!state.waveDrag) return;
    state.waveDrag = null;
    updateAudioReadout(); updateEditorButtons();
  }
  function waveHover(e) {
    if (state.waveDrag) return;
    const canvas = els.editorBody.querySelector('#waveCanvas'); if (!canvas) return;
    const pos = waveCoords(e);
    canvas.style.cursor = waveHandleAt(pos.x, pos.w) ? 'ew-resize' : 'text';
  }
  function waveWheel(e) {
    const c = selectedClip(); if (!c || c.type !== 'audio') return;
    const dur = A.bufferDuration(c.buffer); if (!(dur > 0.01)) return;
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const pos = waveCoords(e);
      const anchor = waveTimeFromX(pos.x, pos.w);
      const factor = e.deltaY < 0 ? 1.25 : 0.8;
      const nz = clampNum(state.waveZoom * factor, 1, 16);
      const oldLen = state.audioView.end - state.audioView.start;
      const newLen = Math.min(dur, dur / nz);
      let start = anchor - (anchor - state.audioView.start) * (newLen / oldLen);
      start = clampNum(start, 0, Math.max(0, dur - newLen));
      state.waveZoom = nz <= 1.0001 ? 1 : nz;
      state.audioView = { start: state.waveZoom === 1 ? 0 : start, end: (state.waveZoom === 1 ? 0 : start) + (state.waveZoom === 1 ? dur : newLen) };
      updateWaveViewUI(); drawWaveform();
    } else if (Math.abs(e.deltaY) > 0.1 && state.waveZoom > 1.0001) {
      e.preventDefault();
      const vLen = state.audioView.end - state.audioView.start;
      let start = clampNum(state.audioView.start + e.deltaY * vLen * 0.0012, 0, Math.max(0, dur - vLen));
      state.audioView = { start: start, end: start + vLen };
      updateWaveViewUI(); drawWaveform();
    }
  }

  function afterAudioLengthChange(fit) {
    const c = selectedClip(); if (!c || c.type !== 'audio') return;
    if (fit) { state.waveZoom = 1; state.audioView = { start: 0, end: A.bufferDuration(c.buffer) }; }
    clampAudioSelection(); clampAudioView(c);
    if (A.bufferLength(c.buffer) <= 0) { removeEmptyAudioClip(); return; }
    stopPlayback(false);
    renderTimeline();
    renderEditor();
    refreshInspector();
    updateTimeUI();
    markDirty();
  }
  function removeEmptyAudioClip() {
    const t = selectedTrack(), c = selectedClip();
    if (!t || !c) return;
    const idx = t.clips.indexOf(c);
    t.clips.splice(idx, 1);
    state.audioSelOwner = null;
    const next = t.clips[Math.min(idx, t.clips.length - 1)] || null;
    state.selectedClipId = next ? next.id : null;
    state.selectedNoteId = null;
    stopPlayback(false);
    selectClip(t.id, state.selectedClipId, { force: true, silent: true });
    renderAll(); updateTimeUI(); markDirty();
  }
  function mapMarkerAfterDelete(clip, sSec, eSec) {
    if (clip.markerSec == null) return;
    if (clip.markerSec > eSec + 1e-6) clip.markerSec = round4(clip.markerSec - (eSec - sSec));
    else if (clip.markerSec >= sSec - 1e-6) clip.markerSec = null;
  }
  function spliceChannels(channels, s, e, insert) {
    return channels.map(function (ch, ci) {
      const middle = insert ? (insert[Math.min(ci, insert.length - 1)]) : null;
      if (!middle) {
        const out = new Float32Array(ch.length - (e - s));
        out.set(ch.subarray(0, s), 0); out.set(ch.subarray(e), s);
        return out;
      }
      const out = new Float32Array(ch.length - (e - s) + middle.length);
      out.set(ch.subarray(0, s), 0); out.set(middle, s); out.set(ch.subarray(e), s + middle.length);
      return out;
    });
  }
  function adaptChannels(src, targetCount) {
    if (src.length === targetCount) return src.map(function (ch) { return new Float32Array(ch); });
    if (targetCount === 1) {
      const n = src[0].length, out = new Float32Array(n);
      for (let i = 0; i < n; i++) { let s = 0; for (let c = 0; c < src.length; c++) s += src[c][i]; out[i] = s / src.length; }
      return [out];
    }
    const out = [];
    for (let c = 0; c < targetCount; c++) out.push(new Float32Array(src[Math.min(c, src.length - 1)]));
    return out;
  }

  function deleteAudioSelection() {
    const c = selectedClip(); if (!c || c.type !== 'audio') return;
    if (!hasAudioSelection()) { toast('先在波形上拖拽选择要删除的一段', 'warn'); return; }
    const buf = c.buffer, sr = buf.sampleRate || SR, len = A.bufferLength(buf);
    let [s, e] = audioSelSamples(c); if (e <= s) { toast('选区太短，请重新选择', 'warn'); return; }
    stopPlayback(false);
    pushUndo();
    const sSec = s / sr, eSec = e / sr;
    mapMarkerAfterDelete(c, sSec, eSec);
    if (s <= 0 && e >= len) {
      state.audioSel = { start: 0, end: 0 };
      toast('已删除整段音频', 'good');
      removeEmptyAudioClip();
      return;
    }
    c.buffer = { sampleRate: sr, channels: spliceChannels(buf.channels, s, e, null) };
    state.audioSel = { start: sSec, end: sSec };
    afterAudioLengthChange(true);
    toast('已删除 ' + (eSec - sSec).toFixed(3) + ' 秒（Ctrl+Z 可撤销）', 'good');
  }
  function cropAudioSelection() {
    const c = selectedClip(); if (!c || c.type !== 'audio') return;
    if (!hasAudioSelection()) { toast('先在波形上拖拽选择要保留的片段', 'warn'); return; }
    const buf = c.buffer, sr = buf.sampleRate || SR, len = A.bufferLength(buf);
    let [s, e] = audioSelSamples(c); if (e - s < 2) { toast('选区太短，请重新选择', 'warn'); return; }
    stopPlayback(false); pushUndo();
    const sSec = s / sr, eSec = e / sr;
    if (c.markerSec != null) { if (c.markerSec < sSec - 1e-6 || c.markerSec > eSec + 1e-6) c.markerSec = null; else c.markerSec = round4(c.markerSec - sSec); }
    c.buffer = { sampleRate: sr, channels: A.sliceChannels(buf.channels, s, e) };
    state.audioSel = { start: 0, end: (e - s) / sr };
    state.audioSelOwner = c.id;
    afterAudioLengthChange(true);
    if (hasAudioSelection()) state.audioSel = { start: 0, end: A.bufferDuration(c.buffer) };
    updateAudioReadoutIfPresent();
    toast('已保留选区：' + ((e - s) / sr).toFixed(3) + ' 秒', 'good');
  }
  function updateAudioReadoutIfPresent() { updateAudioReadout(); updateEditorButtons(); drawWaveform(); }
  function trimAudioStart() {
    const c = selectedClip(); if (!c || c.type !== 'audio') return;
    const buf = c.buffer, sr = buf.sampleRate || SR, len = A.bufferLength(buf), dur = len / sr;
    let [s, e] = audioSelSamples(c);
    if (!hasAudioSelection()) {
      if (state.audioSel.start > 0.001 && state.audioSel.start < dur - 0.02) { s = e = Math.round(state.audioSel.start * sr); }
      else { toast('先在波形上选中开头要剪掉的部分（或把光标放在要保留的起点）', 'warn'); return; }
    }
    let cut = (s / sr <= 0.0005) ? e : s;
    if (cut < 2) { toast('选区从 0 开始且覆盖到结尾，没有可保留的部分', 'warn'); return; }
    if (cut >= len - 1) { toast('这样会删掉整个片段；要清空请直接点「删除选区」', 'warn'); return; }
    stopPlayback(false); pushUndo();
    const cutSec = cut / sr;
    mapMarkerAfterDelete(c, 0, cutSec);
    c.buffer = { sampleRate: sr, channels: A.sliceChannels(buf.channels, cut, len) };
    state.audioSel = { start: 0, end: 0 };
    state.audioSelOwner = c.id;
    afterAudioLengthChange(true);
    toast('已剪掉开头 ' + cutSec.toFixed(3) + ' 秒', 'good');
  }
  function trimAudioEnd() {
    const c = selectedClip(); if (!c || c.type !== 'audio') return;
    const buf = c.buffer, sr = buf.sampleRate || SR, len = A.bufferLength(buf), dur = len / sr;
    let [s, e] = audioSelSamples(c);
    if (!hasAudioSelection()) {
      if (state.audioSel.start > 0.001 && state.audioSel.start < dur - 0.02) { s = e = Math.round(state.audioSel.start * sr); }
      else { toast('先在波形上选中结尾要剪掉的部分（或把光标放在要保留的终点）', 'warn'); return; }
    }
    let cut = (e / sr >= dur - 0.0005) ? s : e;
    if (cut <= 2) { toast('这样会删掉整个片段；要清空请直接点「删除选区」', 'warn'); return; }
    if (cut >= len - 1) { toast('这一段已经在结尾，没有可剪掉的内容', 'warn'); return; }
    stopPlayback(false); pushUndo();
    const cutSec = cut / sr;
    if (c.markerSec != null && c.markerSec >= cutSec - 1e-6) c.markerSec = null;
    c.buffer = { sampleRate: sr, channels: A.sliceChannels(buf.channels, 0, cut) };
    state.audioSel = { start: cutSec, end: cutSec };
    state.audioSelOwner = c.id;
    afterAudioLengthChange(true);
    toast('已剪掉结尾 ' + (dur - cutSec).toFixed(3) + ' 秒', 'good');
  }
  function audioRegionFull(c) {
    const buf = c.buffer, sr = buf.sampleRate || SR, len = A.bufferLength(buf);
    if (hasAudioSelection()) { const se = audioSelSamples(c); return { s: se[0], e: se[1], sr: sr, full: false }; }
    return { s: 0, e: len, sr: sr, full: true };
  }
  function fadeAudioSelection(dir) {
    const c = selectedClip(); if (!c || c.type !== 'audio') return;
    const r = audioRegionFull(c);
    if (r.e - r.s < 2) { toast('区域太短，无法应用淡入淡出', 'warn'); return; }
    stopPlayback(false); pushUndo();
    A.fadeRegion(c.buffer.channels, r.s, r.e, dir);
    drawWaveform(); drawLanesContent();
    markDirty();
    toast('已对 ' + ((r.e - r.s) / r.sr).toFixed(3) + ' 秒应用' + (dir === 'in' ? '淡入' : '淡出'), 'good');
  }
  function normalizeAudioSelection() {
    const c = selectedClip(); if (!c || c.type !== 'audio') return;
    const r = audioRegionFull(c);
    if (A.regionPeak(c.buffer.channels, r.s, r.e) < 1e-5) { toast('所选区域几乎是静音，无法归一化', 'warn'); return; }
    stopPlayback(false); pushUndo();
    const gain = A.normalizeRegion(c.buffer.channels, r.s, r.e, A.dbToGain(-1));
    drawWaveform(); drawLanesContent(); markDirty();
    toast('已归一化到 -1.0 dBFS（增益 ×' + gain.toFixed(2) + '）', 'good');
  }
  function reverseAudioSelection() {
    const c = selectedClip(); if (!c || c.type !== 'audio') return;
    const r = audioRegionFull(c);
    stopPlayback(false); pushUndo();
    A.reverseRegion(c.buffer.channels, r.s, r.e);
    c.markerSec = null;
    drawWaveform(); drawLanesContent(); markDirty();
    toast('已反向播放' + (r.full ? '整段音频' : '选区'), 'good');
  }
  function copyAudioSelection(showToast) {
    const c = selectedClip(); if (!c || c.type !== 'audio') return false;
    if (!hasAudioSelection()) { if (showToast) toast('先在波形上拖拽选择要复制的部分', 'warn'); return false; }
    const sr = c.buffer.sampleRate || SR;
    const [s, e] = audioSelSamples(c);
    if (e - s < 2) { if (showToast) toast('选区太短，无法复制', 'warn'); return false; }
    state.audioClipboard = { channels: A.sliceChannels(c.buffer.channels, s, e), sampleRate: sr, duration: (e - s) / sr, sourceName: c.name };
    updateEditorButtons();
    if (showToast) toast('已复制选区 ' + ((e - s) / sr).toFixed(3) + ' 秒，移动到目标位置后按 Ctrl+V 粘贴', 'good');
    return true;
  }
  function cutAudioSelection() {
    if (!copyAudioSelection(false)) { toast('先在波形上拖拽选择要剪切的部分', 'warn'); return; }
    deleteAudioSelection();
  }
  function pasteAudioClipboard() {
    const c = selectedClip(); if (!c || c.type !== 'audio') return;
    const cb = state.audioClipboard;
    if (!cb || !cb.channels.length) { toast('剪贴板是空的：先在波形上选择一段并按 Ctrl+C 或 Ctrl+X', 'warn'); return; }
    const buf = c.buffer, sr = buf.sampleRate || SR, len = A.bufferLength(buf);
    let s, e;
    if (hasAudioSelection()) { const se = audioSelSamples(c); s = se[0]; e = se[1]; }
    else { s = clampNum(Math.round(state.audioSel.start * sr), 0, len); e = s; }
    const insert = adaptChannels(cb.channels, buf.channels.length);
    const clipLen = insert[0].length;
    if (clipLen < 1) return;
    stopPlayback(false); pushUndo();
    const sSec = s / sr, eSec = e / sr, insSec = clipLen / sr;
    if (c.markerSec != null) {
      if (c.markerSec > eSec + 1e-6) c.markerSec = round4(c.markerSec + insSec - (eSec - sSec));
      else if (c.markerSec >= sSec - 1e-6 && c.markerSec <= eSec + 1e-6) c.markerSec = null;
    }
    c.buffer = { sampleRate: sr, channels: spliceChannels(buf.channels, s, e, insert) };
    state.audioSel = { start: sSec, end: sSec + insSec };
    state.audioSelOwner = c.id;
    afterAudioLengthChange(false);
    updateAudioReadoutIfPresent();
    toast('已粘贴 ' + insSec.toFixed(3) + ' 秒' + (e > s ? '（替换了原选区）' : ''), 'good');
  }
  function selectAllAudio() {
    const c = selectedClip(); if (!c || c.type !== 'audio') return;
    const dur = A.bufferDuration(c.buffer);
    state.audioSel = { start: 0, end: dur };
    drawWaveform(); updateAudioReadout(); updateEditorButtons();
  }
  function applyPitchShift(semitones) {
    const c = selectedClip(); if (!c || c.type !== 'audio') return;
    const semi = Math.round(Number(semitones));
    if (!Number.isFinite(semi) || semi === 0) { toast('请输入 -12 到 +12 之间的非零半音数，例如 -2 或 +3', 'warn'); return; }
    if (semi < -12 || semi > 12) { toast('变调范围是 -12 到 +12 个半音', 'warn'); return; }
    const buf = c.buffer, sr = buf.sampleRate || SR, oldDur = A.bufferDuration(buf);
    const factor = Math.pow(2, semi / 12);
    const channels = A.resampleChannels(buf.channels, sr * factor, sr);
    if (!channels[0] || channels[0].length < 2) { toast('片段太短，无法变调', 'warn'); return; }
    stopPlayback(false); pushUndo();
    const newDur = channels[0].length / sr;
    c.buffer = { sampleRate: sr, channels: channels };
    if (c.markerSec != null) { const nm = c.markerSec / factor; c.markerSec = nm < newDur ? round4(nm) : null; }
    c.fadeIn = clampNum(c.fadeIn || 0, 0, newDur); c.fadeOut = clampNum(c.fadeOut || 0, 0, newDur);
    state.audioSel = { start: 0, end: 0 }; state.waveZoom = 1; state.audioView = { start: 0, end: newDur };
    state.audioSelOwner = c.id;
    afterAudioLengthChange(true);
    toast('已变调 ' + (semi > 0 ? '+' : '') + semi + ' 半音（时长 ' + oldDur.toFixed(2) + ' → ' + newDur.toFixed(2) + ' s）', 'good');
  }
  function playAudioSelection() {
    const c = selectedClip(), t = selectedTrack(); if (!c || c.type !== 'audio' || !t) return;
    if (!hasAudioSelection()) { toast('先在波形上拖拽选择要试听的一段', 'warn'); return; }
    if (!trackIsAudible(t)) { toast('当前音轨处于静音状态，先取消静音再试听', 'warn'); return; }
    startPlayback({ rangeStart: c.start + state.audioSel.start, rangeEnd: c.start + state.audioSel.end });
  }

  /* ====================================================================== *
   * 钢琴卷帘
   * ====================================================================== */
  function ensurePianoRange(clip, track) {
    const preset = (track && Synth.MAP[track.instrument]) || { midi: 60 };
    let low = clampNum(Math.floor((preset.midi - 12) / 12) * 12, 0, 91);
    let high = Math.min(127, low + 36);
    const notes = (clip && clip.notes) || [];
    if (notes.length) {
      let minN = 127, maxN = 0;
      notes.forEach(function (n) { if (n.midi < minN) minN = n.midi; if (n.midi > maxN) maxN = n.midi; });
      if (minN < low + 1) { low = Math.max(0, Math.floor((minN - 1) / 12) * 12); high = Math.min(127, low + 36); }
      if (maxN > high - 1) { high = Math.min(127, Math.ceil((maxN + 1) / 12) * 12); low = Math.max(0, high - 36); }
    }
    state.piano.lowMidi = low; state.piano.highMidi = high;
  }
  function getPianoLayout(clip) {
    const canvas = $('#pianoCanvas');
    if (!canvas) return null;
    const w = Math.max(100, canvas.clientWidth || 800), h = Math.max(80, canvas.clientHeight || 260);
    const keyW = 50, rulerH = 20;
    const gridX = keyW, gridTop = rulerH, gridW = Math.max(40, w - keyW), gridH = Math.max(30, h - rulerH);
    const low = state.piano.lowMidi, high = state.piano.highMidi;
    const rows = high - low + 1;
    const rowH = gridH / rows;
    const dur = Math.max(0.05, clip.duration || 2);
    const pxPerSec = gridW / dur;
    return { w: w, h: h, keyW: keyW, rulerH: rulerH, gridX: gridX, gridTop: gridTop, gridW: gridW, gridH: gridH, low: low, high: high, rows: rows, rowH: rowH, pxPerSec: pxPerSec };
  }
  function pianoYForMidi(L, midi) { return L.gridTop + (L.high - midi) * L.rowH; }
  function hitPianoNote(L, clip, x, y) {
    if (!clip || clip.type !== 'instrument') return null;
    const notes = clip.notes || [];
    for (let i = notes.length - 1; i >= 0; i--) {
      const n = notes[i];
      const nx = L.gridX + (n.start || 0) * L.pxPerSec;
      const nd = Math.min(n.dur || 0.2, Math.max(0.01, clip.duration - (n.start || 0)));
      const nw = Math.max(4, nd * L.pxPerSec - 1);
      const ny = pianoYForMidi(L, n.midi) + 0.8;
      const nh = Math.max(3, L.rowH - 1.6);
      if (x >= nx - 2 && x <= nx + nw + 4 && y >= ny - 2 && y <= ny + nh + 2) return n;
    }
    return null;
  }
  function drawPiano() {
    const canvas = $('#pianoCanvas');
    const clip = selectedClip(), track = selectedTrack();
    if (!canvas || !clip || clip.type !== 'instrument' || !track) return;
    const fit = fitCanvasFill(canvas);
    const ctx = fit.ctx;
    const L = getPianoLayout(clip);
    state.pianoLayout = L;
    const preset = Synth.MAP[track.instrument] || { oneShot: false };
    const color = track.color || '#5eead4';
    const beat = beatSec();
    const gridSec = beat * state.piano.gridDiv;
    const stepsPerBeat = Math.max(1, Math.round(1 / state.piano.gridDiv));
    const notes = clip.notes || [];

    // 背景
    ctx.clearRect(0, 0, L.w, L.h);
    ctx.fillStyle = PAL.pianoBg; ctx.fillRect(0, 0, L.w, L.h);

    // 音高行
    for (let m = L.low; m <= L.high; m++) {
      const y = pianoYForMidi(L, m);
      const pc = ((m % 12) + 12) % 12;
      const isBlack = [1, 3, 6, 8, 10].includes(pc);
      ctx.fillStyle = isBlack ? PAL.pianoRowBlack : PAL.pianoRowWhite;
      ctx.fillRect(L.gridX, y, L.gridW, L.rowH + 0.5);
      if (pc === 0) { ctx.fillStyle = PAL.pianoOctaveLine; ctx.fillRect(L.gridX, y, L.gridW, 1); }
    }

    // 垂直网格
    const totalSteps = Math.ceil(clip.duration / gridSec - 1e-9);
    for (let k = 0; k <= totalSteps; k++) {
      const x = Math.round(L.gridX + k * gridSec * L.pxPerSec) + 0.5;
      if (x > L.w + 1) break;
      const isBar = k % (stepsPerBeat * 4) === 0;
      const isBeat = k % stepsPerBeat === 0;
      ctx.strokeStyle = isBar ? PAL.pianoGridBar : isBeat ? PAL.pianoGridBeat : PAL.pianoGridMinor;
      ctx.beginPath(); ctx.moveTo(x, L.gridTop); ctx.lineTo(x, L.h); ctx.stroke();
    }

    // 标尺
    ctx.fillStyle = PAL.pianoRulerBg; ctx.fillRect(L.gridX, 0, L.gridW, L.rulerH);
    ctx.fillStyle = PAL.pianoRulerLine; ctx.fillRect(L.gridX, L.rulerH - 1, L.gridW, 1);
    ctx.fillStyle = PAL.pianoRulerBg; ctx.fillRect(0, 0, L.keyW, L.rulerH);
    ctx.font = '600 9.5px ' + FONT_MONO; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    const beatPx = beat * L.pxPerSec;
    const labelEvery = Math.max(1, Math.ceil(54 / Math.max(1, beatPx)));
    for (let b = 0; b * beat <= clip.duration + 1e-6; b++) {
      const x = Math.round(L.gridX + b * beat * L.pxPerSec) + 0.5;
      ctx.strokeStyle = PAL.pianoRulerTick;
      ctx.beginPath(); ctx.moveTo(x, L.rulerH - 7); ctx.lineTo(x, L.rulerH); ctx.stroke();
      if (b % labelEvery === 0 && x + 36 < L.w) {
        const t = b * beat;
        ctx.fillStyle = PAL.pianoRulerLabel;
        ctx.fillText(t.toFixed(t % 1 === 0 ? 1 : 2) + 's', x + 5, 9.5);
      }
    }

    // 左侧键盘
    for (let m = L.low; m <= L.high; m++) {
      const y = pianoYForMidi(L, m);
      const pc = ((m % 12) + 12) % 12;
      const isBlack = [1, 3, 6, 8, 10].includes(pc);
      const isC = pc === 0;
      ctx.fillStyle = isBlack ? PAL.keyBlack : (isC ? PAL.keyWhiteC : PAL.keyWhite);
      ctx.fillRect(0, y, L.keyW, L.rowH + 0.4);
      if (isC) { ctx.fillStyle = PAL.keyCStrip; ctx.fillRect(0, y, 3, L.rowH + 0.4); }
      ctx.fillStyle = PAL.keyBorder; ctx.fillRect(0, y + L.rowH - 1, L.keyW, 1);
      if (isC || L.rowH >= 11.5) {
        ctx.fillStyle = isBlack ? PAL.keyLabelBlack : PAL.keyLabelWhite;
        ctx.font = (isC ? '700 ' : '500 ') + '8.5px ' + FONT_MONO;
        ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
        ctx.fillText(midiName(m), L.keyW - 5, y + L.rowH / 2 + 0.5);
      }
    }
    ctx.fillStyle = PAL.keyDivider; ctx.fillRect(L.keyW - 1, L.rulerH, 1, L.gridH);
    ctx.fillStyle = PAL.pianoRulerLine; ctx.fillRect(0, L.rulerH - 1, L.keyW, 1);

    // 音符
    ctx.save();
    ctx.beginPath(); ctx.rect(L.gridX, L.gridTop, L.gridW, L.gridH); ctx.clip();
    const sorted = notes.slice().sort(function (a, b) { return (a.id === state.selectedNoteId ? 1 : 0) - (b.id === state.selectedNoteId ? 1 : 0); });
    sorted.forEach(function (n) {
      const sel = n.id === state.selectedNoteId;
      const nx = L.gridX + (n.start || 0) * L.pxPerSec;
      const nd = Math.min(n.dur || 0.2, Math.max(0.01, clip.duration - (n.start || 0)));
      const nw = Math.max(4, nd * L.pxPerSec - 1.2);
      const ny = pianoYForMidi(L, n.midi) + 1;
      const nh = Math.max(3.2, L.rowH - 2);
      if (nx > L.gridX + L.gridW) return;
      if (sel) {
        ctx.save(); ctx.shadowColor = PAL.noteShadow; ctx.shadowBlur = 9;
        roundRectPath(ctx, nx, ny, nw, nh, Math.min(3, nh / 2));
        ctx.fillStyle = PAL.noteSelFill; ctx.fill(); ctx.restore();
      } else {
        roundRectPath(ctx, nx, ny, nw, nh, Math.min(3, nh / 2));
        ctx.fillStyle = hexToRgba(color, 0.9); ctx.fill();
      }
      roundRectPath(ctx, nx + 0.5, ny + 0.5, Math.max(1, nw - 1), Math.max(1, nh - 1), Math.min(2.5, nh / 2));
      ctx.lineWidth = sel ? 1.4 : 1;
      ctx.strokeStyle = sel ? PAL.noteSelBorder : PAL.noteBorder;
      ctx.stroke();
      if (!preset.oneShot && nw > 14 && nh >= 7) {
        ctx.fillStyle = sel ? PAL.noteGripSel : PAL.noteGrip;
        roundRectPath(ctx, nx + nw - 4.5, ny + nh * 0.22, 1.8, nh * 0.56, 0.9); ctx.fill();
      }
      if (nw > 30 && nh >= 9) {
        ctx.font = (sel ? '700 ' : '600 ') + '9px ' + FONT_UI;
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillStyle = sel ? PAL.noteTextSel : PAL.noteText;
        ctx.fillText(fitText(ctx, midiName(n.midi), nw - 12), nx + 5, ny + nh / 2 + 0.5);
      }
    });
    ctx.restore();

    if (!notes.length) {
      ctx.font = '500 12px ' + FONT_UI; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = PAL.noteEmptyText;
      ctx.fillText('点击网格添加音符 · 左右拖动改变音高 / 起点 · 右键删除 · 拖右缘改时值', L.gridX + L.gridW / 2, L.gridTop + L.gridH / 2);
    }
    // 左缘小工具提示
    if (!notes.length && L.gridW > 120) {
      ctx.font = '500 10.5px ' + FONT_UI; ctx.fillStyle = PAL.noteEmptySub;
      ctx.fillText('点击左侧琴键可试听音高', L.gridX + L.gridW / 2, L.gridTop + L.gridH / 2 + 20);
    }
  }
  function updatePianoToolbarUI() {
    const vel = $('#noteVel'), out = $('#noteVelOut');
    const n = selectedNote();
    if (vel) {
      vel.disabled = !n;
      if (document.activeElement !== vel) vel.value = String(Math.round((n ? (n.vel == null ? 0.85 : n.vel) : 0.85) * 100));
    }
    if (out) out.textContent = String(vel ? vel.value : 85);
    updateNoteReadout();
    updateEditorButtons();
  }
  function updateNoteReadout() {
    const el = $('#noteReadout');
    if (!el) return;
    const n = selectedNote();
    if (n) {
      el.innerHTML = '已选中 <b>' + midiName(n.midi) + '</b> <span class="dim">· 起点</span> <b>' + n.start.toFixed(3) + '</b> s'
        + ' <span class="dim">· 时值</span> <b>' + n.dur.toFixed(3) + '</b> s'
        + ' <span class="dim">· 力度</span> <b>' + Math.round((n.vel == null ? 0.85 : n.vel) * 100) + '</b>';
    } else {
      el.innerHTML = '<span class="dim">点击空白处添加音符 · 拖动音符改变音高 / 位置 · 右键删除 · 非单发音色可拖右缘改时值</span>';
    }
  }
  function pianoCoords(e) {
    const r = els.editorBody.querySelector('#pianoCanvas').getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function pianoPointerDown(e) {
    if (e.button !== 0) return;
    const clip = selectedClip(), track = selectedTrack();
    if (!clip || clip.type !== 'instrument' || !track) return;
    const L = state.pianoLayout; if (!L) return;
    const pos = pianoCoords(e);
    const x = pos.x, y = pos.y;
    if (y < L.rulerH) {
      if (x >= L.gridX) {
        stopPlayback(false);
        const tt = clampNum((x - L.gridX) / L.pxPerSec, 0, clip.duration);
        state.time = clip.start + tt;
        updateTimeUI(); updatePlayhead(); updateStatus();
      }
      return;
    }
    if (x < L.keyW) {
      const midi = L.high - Math.floor((y - L.gridTop) / L.rowH);
      if (midi >= L.low && midi <= L.high) previewInstrument(track.instrument, midi, null, 0.85);
      return;
    }
    e.preventDefault();
    const preset = Synth.MAP[track.instrument] || { oneShot: false, dur: 0.3, midi: 60 };
    const tRel = clampNum((x - L.gridX) / L.pxPerSec, 0, clip.duration);
    const hit = hitPianoNote(L, clip, x, y);
    if (hit) {
      stopPlayback(false);
      state.selectedNoteId = hit.id;
      updatePianoToolbarUI();
      drawPiano(); drawLanesContent();
      const nx = L.gridX + hit.start * L.pxPerSec;
      const nw = Math.max(4, Math.min(hit.dur, Math.max(0.01, clip.duration - hit.start)) * L.pxPerSec - 1.2);
      const isResize = !preset.oneShot && x >= nx + nw - 5;
      beginGesture();
      state.pianoDrag = {
        type: isResize ? 'resize' : 'move', clipId: clip.id, noteId: hit.id, startX: x, startY: y,
        origStart: hit.start, origDur: hit.dur, origMidi: hit.midi, isNew: false, changed: false
      };
      previewInstrument(track.instrument, hit.midi, null, hit.vel == null ? 0.85 : hit.vel);
      return;
    }
    // 新建音符
    const step = pianoSnapSec();
    let st = state.snap ? Math.floor((tRel + 1e-9) / step) * step : tRel;
    let dur = preset.oneShot ? preset.dur : (state.snap ? step * 2 : 0.3);
    if (preset.oneShot && clip.duration < st + preset.dur + 0.01) {
      const need = Math.ceil((st + preset.dur + 0.15) * 4) / 4;
      if (need > 16) { toast('片段已到最大长度，无法在这里放置该单发音效', 'warn'); return; }
      clip.duration = need;
    }
    if (!preset.oneShot) dur = Math.min(dur, Math.max(0.03, clip.duration - st));
    if (st + 0.025 > clip.duration) {
      if (preset.oneShot) { st = Math.max(0, Math.floor((clip.duration - preset.dur) / (state.snap ? step : 0.01)) * (state.snap ? step : 0.01)); }
      else st = Math.max(0, clip.duration - Math.min(step, clip.duration));
    }
    if (clip.duration - st < 0.025) {
      const need = Math.ceil((Math.min(dur, 0.5) + 0.1) * 4) / 4;
      if (need > 16) { toast('片段太短，请先拉长片段或在右侧调大片段长度', 'warn'); return; }
      if (preset.oneShot) clip.duration = Math.min(16, Math.max(clip.duration, Math.ceil((st + preset.dur + 0.1) * 4) / 4));
      else clip.duration = Math.min(16, Math.max(clip.duration, st + Math.min(step * 2, 0.5)));
    }
    st = round5(clampNum(st, 0, Math.max(0, clip.duration - 0.02)));
    dur = round5(clampNum(preset.oneShot ? preset.dur : dur, 0.03, Math.max(0.03, clip.duration - st)));
    const midi = clampNum(L.high - Math.floor((y - L.gridTop) / L.rowH), L.low, L.high);
    stopPlayback(false);
    beginGesture();
    const note = { id: uid('note'), start: st, dur: dur, midi: midi, vel: 0.85 };
    clip.notes.push(note);
    state.selectedNoteId = note.id;
    markGesture();
    state.pianoDrag = {
      type: 'move', clipId: clip.id, noteId: note.id, startX: x, startY: y, origStart: note.start, origDur: note.dur,
      origMidi: note.midi, isNew: true, changed: true
    };
    ensurePianoRange(clip, track);
    drawPiano(); drawLanesContent();
    updatePianoToolbarUI();
    renderTimeline(); refreshInspector();
    previewInstrument(track.instrument, midi, null, 0.85);
  }
  function updatePianoDrag(e) {
    const d = state.pianoDrag; if (!d) return;
    const clip = selectedClip(), track = selectedTrack();
    if (!clip || clip.type !== 'instrument' || !track) return;
    const note = (clip.notes || []).find(function (n) { return n.id === d.noteId; });
    if (!note) return;
    const L = state.pianoLayout; if (!L) return;
    const pos = pianoCoords(e);
    const dx = pos.x - d.startX, dy = pos.y - d.startY;
    const preset = Synth.MAP[track.instrument] || { oneShot: false };
    const step = pianoSnapSec();
    if (d.type === 'move') {
      if (!d.isNew && Math.abs(dx) < 2 && Math.abs(dy) < 2) return;
      let rawStart = d.origStart + dx / L.pxPerSec;
      let st = state.snap ? Math.round(rawStart / step) * step : rawStart;
      st = round5(clampNum(st, 0, Math.max(0, clip.duration - note.dur)));
      const midi = clampNum(d.origMidi - Math.round(dy / L.rowH), L.low, L.high);
      if (st !== note.start || midi !== note.midi) {
        const pitchChanged = midi !== note.midi;
        note.start = st; note.midi = midi;
        d.changed = true; markGesture();
        drawPiano(); drawLanesContent(); updateNoteReadout();
        if (pitchChanged) previewInstrument(track.instrument, midi, null, note.vel == null ? 0.85 : note.vel);
      }
    } else {
      if (Math.abs(dx) < 1) return;
      let raw = d.origDur + dx / L.pxPerSec;
      let nd = state.snap ? Math.round(raw / step) * step : raw;
      nd = Math.max(state.snap ? step : 0.03, nd);
      nd = round5(clampNum(nd, 0.03, Math.max(0.03, clip.duration - note.start)));
      if (nd !== note.dur) {
        note.dur = nd; d.changed = true; markGesture();
        drawPiano(); drawLanesContent(); updateNoteReadout();
      }
    }
  }
  function finishPianoDrag() {
    const d = state.pianoDrag; state.pianoDrag = null;
    if (!d) return;
    endGesture(true);
    if (d.changed) {
      refreshInspector(); updateTimeUI(); updateStatus();
    }
    updatePianoToolbarUI();
  }
  function pianoContextMenu(e) {
    e.preventDefault();
    const clip = selectedClip(), track = selectedTrack();
    if (!clip || clip.type !== 'instrument' || !track) return;
    const L = state.pianoLayout; if (!L) return;
    const pos = pianoCoords(e);
    const hit = hitPianoNote(L, clip, pos.x, pos.y);
    if (!hit) return;
    stopPlayback(false);
    pushUndo();
    clip.notes = clip.notes.filter(function (n) { return n.id !== hit.id; });
    if (state.selectedNoteId === hit.id) state.selectedNoteId = null;
    drawPiano(); drawLanesContent(); updatePianoToolbarUI();
    markDirty();
    toast('已删除音符 ' + midiName(hit.midi), 'good');
  }
  function pianoHover(e) {
    if (state.pianoDrag) return;
    const canvas = els.editorBody.querySelector('#pianoCanvas'); if (!canvas) return;
    const clip = selectedClip(), track = selectedTrack();
    if (!clip || clip.type !== 'instrument' || !track) return;
    const L = state.pianoLayout; if (!L) return;
    const pos = pianoCoords(e);
    let cursor = 'default';
    if (pos.y < L.rulerH) cursor = pos.x >= L.gridX ? 'pointer' : 'default';
    else if (pos.x < L.keyW) cursor = 'pointer';
    else {
      const hit = hitPianoNote(L, clip, pos.x, pos.y);
      const preset = Synth.MAP[track.instrument] || { oneShot: false };
      if (hit) {
        const nx = L.gridX + hit.start * L.pxPerSec;
        const nw = Math.max(4, Math.min(hit.dur, Math.max(0.01, clip.duration - hit.start)) * L.pxPerSec - 1.2);
        cursor = (!preset.oneShot && pos.x >= nx + nw - 5) ? 'ew-resize' : 'grab';
      } else cursor = 'crosshair';
    }
    canvas.style.cursor = cursor;
  }
  function deleteSelectedNote() {
    const clip = selectedClip(), track = selectedTrack();
    if (!clip || clip.type !== 'instrument' || !track) return;
    const note = selectedNote(); if (!note) { toast('先在钢琴卷帘里选中一个音符', 'warn'); return; }
    stopPlayback(false); pushUndo();
    clip.notes = clip.notes.filter(function (n) { return n.id !== note.id; });
    state.selectedNoteId = null;
    drawPiano(); drawLanesContent(); updatePianoToolbarUI();
    markDirty();
    toast('已删除音符 ' + midiName(note.midi) + '（Ctrl+Z 可撤销）', 'good');
  }
  function gridLabel() {
    const d = state.piano.gridDiv;
    if (d >= 1) return '1/4';
    if (d === 0.5) return '1/8';
    if (d === 0.25) return '1/16';
    return '1/32';
  }
  function quantizeNotes() {
    const clip = selectedClip(), track = selectedTrack();
    if (!clip || clip.type !== 'instrument' || !track) return;
    if (!clip.notes || !clip.notes.length) { toast('片段里还没有音符', 'warn'); return; }
    const preset = Synth.MAP[track.instrument] || { oneShot: false };
    const step = pianoSnapSec();
    stopPlayback(false); pushUndo();
    clip.notes.forEach(function (n) {
      if (preset.oneShot) {
        let st = Math.max(0, Math.round(n.start / step) * step);
        if (st + preset.dur > clip.duration) clip.duration = Math.min(16, Math.ceil((st + preset.dur + 0.1) * 4) / 4);
        if (st + preset.dur > clip.duration) st = Math.max(0, clip.duration - preset.dur);
        n.start = round5(st); n.dur = round3(preset.dur);
      } else {
        let st = clampNum(Math.round(n.start / step) * step, 0, Math.max(0, clip.duration - step));
        let nd = Math.max(step, Math.round(n.dur / step) * step);
        nd = Math.min(nd, Math.max(step, clip.duration - st));
        n.start = round5(st); n.dur = round5(nd);
      }
    });
    ensurePianoRange(clip, track);
    renderTimeline(); renderEditor(); refreshInspector(); updateTimeUI(); markDirty();
    toast('已把所有音符量化到 ' + gridLabel() + ' 网格', 'good');
  }

  /* ====================================================================== *
   * 编辑器组装
   * ====================================================================== */
  function renderEditor() {
    const clip = selectedClip(), track = selectedTrack();
    if (!clip) {
      els.editorBar.innerHTML = '<div class="editor-label"><span class="editor-icon">' + iconHTML('i-wave') + '</span>片段编辑器</div>';
      const meta = Synth.MAP[state.selectedInstrument];
      els.editorBody.innerHTML = '<div class="empty-editor">'
        + '<div class="empty-art">' + iconHTML('i-wave') + '</div>'
        + '<h3>' + (project.tracks.length ? '选择一个片段开始编辑' : '开始制作你的游戏音效') + '</h3>'
        + '<p>' + (project.tracks.length ? '点击时间线里的音频 / 乐器片段。音频片段可在这里裁剪、删除、淡入淡出；乐器片段会打开钢琴卷帘，让你逐音符编辑。' : '从左侧乐器库挑选一个音色新建音轨，或导入自己的音频素材；也可以把音频文件直接拖进窗口。') + '</p>'
        + '<div class="empty-actions"><button class="mini-btn accent" data-empty-act="add" type="button">' + iconHTML('i-plus') + '用「' + esc(meta ? meta.name : '乐器') + '」新建音轨</button>'
        + '<button class="ghost-btn" data-empty-act="import" type="button">' + iconHTML('i-upload') + '导入音频素材</button></div>'
        + '<div class="empty-kbd">双击乐器轨的空白处可新建片段 · 按 Space 播放 · 按 Ctrl+Z 撤销</div></div>';
      return;
    }
    if (clip.type === 'audio') {
      els.editorBar.innerHTML = '<div class="editor-label"><span class="editor-icon">' + iconHTML('i-wave') + '</span>波形编辑<span class="editor-clip-name" id="editorClipName">' + esc(clip.name) + '</span></div>'
        + '<div class="editor-tools">'
        + '<button class="tool-btn primary-soft" data-act="play-sel" type="button" title="试听选中片段">' + iconHTML('i-play') + '试听</button>'
        + '<span class="tool-sep"></span>'
        + '<button class="tool-btn" data-act="delete" type="button" title="删除选中的波形区域（Delete）">' + iconHTML('i-trash') + '删除选区</button>'
        + '<button class="tool-btn" data-act="crop" type="button" title="只保留选中的波形区域">' + iconHTML('i-scissors') + '保留选区</button>'
        + '<button class="tool-btn" data-act="trim-start" type="button" title="剪掉开头：删除选区起点之前的部分（若选区从 0 开始，则删除选区本身）">剪掉开头</button>'
        + '<button class="tool-btn" data-act="trim-end" type="button" title="剪掉结尾：删除选区终点之后的部分（若选区到达结尾，则删除选区本身）">剪掉结尾</button>'
        + '<span class="tool-sep"></span>'
        + '<button class="tool-btn" data-act="fade-in" type="button" title="对选区应用淡入；未选择时对整段应用">淡入</button>'
        + '<button class="tool-btn" data-act="fade-out" type="button" title="对选区应用淡出；未选择时对整段应用">淡出</button>'
        + '<button class="tool-btn" data-act="normalize" type="button" title="将选区（或整段）峰值归一化到 -1 dBFS">归一化</button>'
        + '<button class="tool-btn" data-act="reverse" type="button" title="反向播放选区（或整段）">反向</button>'
        + '<span class="tool-sep"></span>'
        + '<button class="tool-btn icon-only" data-act="copy" type="button" title="复制选区 (Ctrl+C)">' + iconHTML('i-copy') + '</button>'
        + '<button class="tool-btn icon-only" data-act="cut" type="button" title="剪切选区 (Ctrl+X)">' + iconHTML('i-scissors') + '</button>'
        + '<button class="tool-btn icon-only" data-act="paste" type="button" title="粘贴到选区起点 / 光标处 (Ctrl+V)">' + iconHTML('i-paste') + '</button>'
        + '</div>';
      els.editorBody.innerHTML = '<div class="audio-editor">'
        + '<div class="wave-stage"><canvas id="waveCanvas"></canvas></div>'
        + '<div class="editor-foot"><div class="sel-readout" id="selReadout"></div>'
        + '<div class="wave-view-tools"><span class="foot-hint">滚轮平移 · Ctrl+滚轮缩放</span>'
        + '<div class="seg-btns" id="waveZoomBtns"><button class="seg-btn" data-zoom="1" type="button">1×</button><button class="seg-btn" data-zoom="2" type="button">2×</button><button class="seg-btn" data-zoom="4" type="button">4×</button><button class="seg-btn" data-zoom="8" type="button">8×</button><button class="seg-btn" data-zoom="16" type="button">16×</button></div>'
        + '<label class="wave-pan"><span>位置</span><input id="wavePan" type="range" min="0" max="1" step="0.001" value="0" aria-label="波形视图位置"></label>'
        + '</div></div></div>';
      wireAudioEditor();
      drawWaveform();
      updateWaveViewUI();
      updateAudioReadout();
      updateEditorButtons();
      return;
    }
    // 乐器片段
    const preset = Synth.MAP[track.instrument] || { name: '未知音色', oneShot: false };
    const gridOpts = [[1, '1/4'], [0.5, '1/8'], [0.25, '1/16'], [0.125, '1/32']].map(function (g) {
      return '<option value="' + g[0] + '"' + (state.piano.gridDiv === g[0] ? ' selected' : '') + '>' + g[1] + '</option>';
    }).join('');
    els.editorBar.innerHTML = '<div class="editor-label"><span class="editor-icon teal">' + iconHTML('i-piano') + '</span>钢琴卷帘<span class="editor-clip-name" id="editorClipName">' + esc(clip.name) + '</span></div>'
      + '<div class="editor-tools">'
      + '<button class="tool-btn" data-act="quantize" type="button" title="把所有音符的起点与时长吸附到当前网格">量化</button>'
      + '<button class="tool-btn" data-act="delete-note" type="button" title="删除选中的音符（Delete）">' + iconHTML('i-trash') + '删除音符</button>'
      + '</div>';
    els.editorBody.innerHTML = '<div class="piano-editor">'
      + '<div class="piano-toolbar">'
      + '<span class="piano-inst-name" style="color:' + esc(track.color || '#5eead4') + '">● ' + esc(preset.name) + '</span>'
      + '<label>网格 <select id="pianoGrid" class="select-input">' + gridOpts + '</select></label>'
      + '<span class="vel-box"><span>力度</span><input id="noteVel" type="range" min="10" max="100" step="1" value="85" aria-label="音符力度"><output id="noteVelOut">85</output></span>'
      + '<span class="spacer"></span>'
      + '<span class="piano-foot-note">' + (preset.oneShot ? '单发音效：音符长度固定' : '拖动音符右缘调整时值') + '</span>'
      + '</div>'
      + '<div class="piano-stage"><canvas id="pianoCanvas"></canvas></div>'
      + '<div class="editor-foot"><div class="sel-readout" id="noteReadout"></div><div class="piano-foot-note" id="pianoFootInfo"></div></div>'
      + '</div>';
    wirePianoEditor();
    drawPiano();
    updatePianoToolbarUI();
    const info = $('#pianoFootInfo');
    if (info) info.textContent = '片段 ' + clip.start.toFixed(2) + '–' + (clip.start + clip.duration).toFixed(2) + ' s · 音域 ' + midiName(state.piano.lowMidi) + '–' + midiName(state.piano.highMidi);
  }

  function wireAudioEditor() {
    const canvas = $('#waveCanvas');
    if (canvas) {
      canvas.addEventListener('pointerdown', wavePointerDown);
      canvas.addEventListener('pointermove', waveHover);
      canvas.addEventListener('dblclick', function () { selectAllAudio(); });
      canvas.addEventListener('wheel', waveWheel, { passive: false });
    }
    const pan = $('#wavePan');
    if (pan) {
      pan.addEventListener('input', function () {
        const c = selectedClip(); if (!c || c.type !== 'audio') return;
        const dur = A.bufferDuration(c.buffer), vLen = state.audioView.end - state.audioView.start;
        const s = clampNum(parseFloat(pan.value) || 0, 0, Math.max(0, dur - vLen));
        state.audioView = { start: s, end: s + vLen };
        drawWaveform();
      });
    }
  }
  function wirePianoEditor() {
    const canvas = $('#pianoCanvas');
    if (canvas) {
      canvas.addEventListener('pointerdown', pianoPointerDown);
      canvas.addEventListener('pointermove', pianoHover);
      canvas.addEventListener('contextmenu', pianoContextMenu);
    }
    const grid = $('#pianoGrid');
    if (grid) {
      grid.addEventListener('change', function () {
        state.piano.gridDiv = parseFloat(grid.value) || 0.25;
        drawPiano(); updateNoteReadout();
      });
    }
    const vel = $('#noteVel'), out = $('#noteVelOut');
    if (vel) {
      bindRange(vel, function (v) {
        if (out) out.textContent = String(Math.round(v));
        const n = selectedNote(); if (!n) return;
        n.vel = clampNum(v / 100, 0, 1);
        drawPiano(); drawLanesContent();
      }, function () { if (out) out.textContent = String(Math.round(parseFloat(vel.value))); });
      vel.disabled = !selectedNote();
    }
  }

  function onEditorClick(e) {
    const emptyBtn = e.target.closest('[data-empty-act]');
    if (emptyBtn) {
      if (emptyBtn.getAttribute('data-empty-act') === 'add') addInstrumentTrack(state.selectedInstrument);
      else if (emptyBtn.getAttribute('data-empty-act') === 'import') els.fileAudio.click();
      return;
    }
    const btn = e.target.closest('[data-act],[data-zoom]');
    if (!btn || btn.disabled) return;
    if (btn.hasAttribute('data-zoom')) { setWaveZoom(parseFloat(btn.getAttribute('data-zoom'))); return; }
    const act = btn.getAttribute('data-act');
    const clip = selectedClip(); if (!clip) return;
    if (clip.type === 'audio') {
      switch (act) {
        case 'play-sel': playAudioSelection(); break;
        case 'delete': deleteAudioSelection(); break;
        case 'crop': cropAudioSelection(); break;
        case 'trim-start': trimAudioStart(); break;
        case 'trim-end': trimAudioEnd(); break;
        case 'fade-in': fadeAudioSelection('in'); break;
        case 'fade-out': fadeAudioSelection('out'); break;
        case 'normalize': normalizeAudioSelection(); break;
        case 'reverse': reverseAudioSelection(); break;
        case 'copy': copyAudioSelection(true); break;
        case 'cut': cutAudioSelection(); break;
        case 'paste': pasteAudioClipboard(); break;
      }
    } else if (clip.type === 'instrument') {
      if (act === 'quantize') quantizeNotes();
      else if (act === 'delete-note') deleteSelectedNote();
    }
  }

  /* ====================================================================== *
   * 属性面板
   * ====================================================================== */
  function populateInstrumentSelect() {
    const groups = {};
    Synth.INSTRUMENTS.forEach(function (m) { (groups[m.cat] = groups[m.cat] || []).push(m); });
    els.selClipInstrument.innerHTML = Synth.CATEGORIES.map(function (c) {
      return '<optgroup label="' + esc(c.name) + '">' + (groups[c.id] || []).map(function (m) {
        return '<option value="' + m.id + '">' + esc(m.name) + (m.oneShot ? ' · 单发' : '') + '</option>';
      }).join('') + '</optgroup>';
    }).join('');
  }
  function setValIfIdle(el, v) {
    if (!el) return;
    if (document.activeElement !== el) el.value = v;
  }
  function refreshInspector() {
    const t = selectedTrack(), c = selectedClip();
    els.inspTrackEmpty.hidden = !!t;
    els.inspTrackFields.hidden = !t;
    els.inspTypeChip.classList.toggle('inst', !!(t && t.type === 'instrument'));
    if (t) {
      els.inspTypeChip.textContent = t.type === 'audio' ? '音频轨' : '乐器轨';
      setValIfIdle(els.inpTrackName, t.name);
      const vol = Math.round((t.volume == null ? 1 : t.volume) * 100);
      els.rngTrackVol.value = String(vol); els.outTrackVol.textContent = vol + '%';
      const pan = Math.round((t.pan || 0) * 100);
      els.rngTrackPan.value = String(pan);
      els.outTrackPan.textContent = pan === 0 ? '居中' : (pan < 0 ? '左 ' + (-pan) : '右 ' + pan);
      els.btnMuteInsp.classList.toggle('active-mute', !!t.muted);
      els.btnSoloInsp.classList.toggle('active-solo', !!t.solo);
      els.btnMuteInsp.textContent = t.muted ? '已静音' : '静音';
      els.btnSoloInsp.textContent = t.solo ? '独奏中' : '独奏';
    } else {
      els.inspTypeChip.textContent = '未选中';
      els.inspTypeChip.classList.remove('inst');
    }
    els.inspClipEmpty.hidden = !!c;
    els.inspClipFields.hidden = !c;
    els.inspClipChip.textContent = c ? (c.type === 'audio' ? '音频片段' : '乐器片段') : '未选中';
    if (c && t) {
      const isAudio = c.type === 'audio';
      setValIfIdle(els.inpClipName, c.name);
      els.inspInstrumentRow.hidden = isAudio;
      els.inspClipLenRow.hidden = isAudio;
      els.inspFadeRows.hidden = !isAudio;
      els.inspAudioProcess.hidden = !isAudio;
      setValIfIdle(els.inpClipStart, round3(c.start || 0).toFixed(2));
      if (!isAudio) {
        els.inpClipDur.max = '16';
        setValIfIdle(els.inpClipDur, round3(c.duration).toFixed(2));
        setValIfIdle(els.selClipInstrument, t.instrument);
      } else {
        const dur = A.bufferDuration(c.buffer);
        els.inpFadeIn.max = String(Math.max(0, dur).toFixed(2));
        els.inpFadeOut.max = String(Math.max(0, dur).toFixed(2));
        setValIfIdle(els.inpFadeIn, round3(c.fadeIn || 0).toFixed(2));
        setValIfIdle(els.inpFadeOut, round3(c.fadeOut || 0).toFixed(2));
      }
      const cg = Math.round((c.gain == null ? 1 : c.gain) * 100);
      els.rngClipGain.value = String(cg); els.outClipGain.textContent = cg + '%';
      els.btnDuplicateClip.textContent = '复制片段';
      els.btnDeleteClip.textContent = '删除片段';
    }
    const m = project.master;
    const mg = Math.round((m.gain == null ? 1 : m.gain) * 100);
    els.rngMasterGain.value = String(mg); els.outMasterGain.textContent = mg + '%';
    els.rngReverb.value = String(Math.round(m.reverb || 0)); els.outReverb.textContent = Math.round(m.reverb || 0) + '%';
    els.rngDelayMix.value = String(Math.round(m.delayMix || 0)); els.outDelayMix.textContent = Math.round(m.delayMix || 0) + '%';
    els.rngDelayFb.value = String(Math.round(m.delayFeedback == null ? 35 : m.delayFeedback)); els.outDelayFb.textContent = Math.round(m.delayFeedback == null ? 35 : m.delayFeedback) + '%';
    setValIfIdle(els.selDelayDiv, String(m.delayDiv == null ? 1 : m.delayDiv));
    setValIfIdle(els.bpmInput, String(project.bpm));
  }

  function bindRange(el, apply, onCommit) {
    if (!el) return;
    let snap = null;
    el.addEventListener('input', function () {
      if (!snap) {
        if (state.isPlaying) stopPlayback(false);
        snap = cloneProject(project);
      }
      apply(parseFloat(el.value));
      state.dirty = true;
      scheduleAutosave();
    });
    const commit = function () {
      if (!snap) return;
      const s = snap; snap = null;
      commitSnapshot(s);
      if (onCommit) onCommit();
    };
    el.addEventListener('change', commit);
    el.addEventListener('pointercancel', commit);
  }
  function bindLiveText(el, apply, finalize) {
    if (!el) return;
    let snap = null, dirty = false;
    el.addEventListener('focus', function () { snap = cloneProject(project); dirty = false; });
    el.addEventListener('keydown', function (e) { if (e.key === 'Enter') el.blur(); });
    el.addEventListener('input', function () {
      if (!dirty && state.isPlaying) stopPlayback(false);
      dirty = true;
      apply(el.value);
      state.dirty = true; scheduleAutosave();
    });
    const finish = function () {
      if (!dirty || !snap) { dirty = false; snap = null; return; }
      if (finalize) finalize(el.value);
      dirty = false;
      const s = snap; snap = null;
      commitSnapshot(s);
    };
    el.addEventListener('change', finish);
    el.addEventListener('blur', finish);
  }
  function bindNumberCommit(el, apply) {
    if (!el) return;
    el.addEventListener('keydown', function (e) { if (e.key === 'Enter') el.blur(); });
    el.addEventListener('change', function () {
      const ok = apply(el.value);
      if (ok === false) refreshInspector();
    });
  }

  function bindStaticControls() {
    // 顶部
    els.btnPlay.addEventListener('click', togglePlay);
    els.btnHome.addEventListener('click', function () { stopPlayback(false); state.time = 0; updateTimeUI(); updatePlayhead(); updateStatus(); });
    els.btnLoop.addEventListener('click', toggleLoop);
    els.btnUndo.addEventListener('click', undo);
    els.btnRedo.addEventListener('click', redo);
    els.btnSettings.addEventListener('click', openSettingsModal);
    els.btnCloseSettings.addEventListener('click', closeSettingsModal);
    els.btnCloseSettings2.addEventListener('click', closeSettingsModal);
    els.settingsModal.addEventListener('pointerdown', function (e) { if (e.target === els.settingsModal) closeSettingsModal(); });
    els.themeGrid.addEventListener('click', function (e) {
      const card = e.target.closest('.theme-card'); if (!card) return;
      const id = card.getAttribute('data-theme-id');
      if (id && id !== currentThemeId) applyTheme(id);
    });
    els.btnSave.addEventListener('click', saveProject);
    els.btnOpen.addEventListener('click', function () { els.fileProject.click(); });
    els.btnExport.addEventListener('click', openExportModal);
    els.bpmInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') els.bpmInput.blur(); });
    els.bpmInput.addEventListener('change', function () {
      let v = Math.round(Number(els.bpmInput.value));
      if (!Number.isFinite(v)) v = project.bpm;
      v = clampNum(v, 40, 240);
      els.bpmInput.value = String(v);
      if (v === project.bpm) return;
      stopPlayback(false); pushUndo();
      project.bpm = v;
      renderTimeline(); if (selectedClip() && selectedClip().type === 'instrument') drawPiano();
      refreshInspector(); markDirty();
    });

    // 时间线工具
    els.snapToggle.addEventListener('change', function () {
      state.snap = els.snapToggle.checked;
      toast(state.snap ? '网格吸附：开' : '网格吸附：关', '');
    });
    els.zoomRange.addEventListener('input', function () {
      const oldScroll = els.lanesScroll.scrollLeft;
      const meta = state.timelineMeta;
      const centerTime = meta ? (oldScroll + els.lanesScroll.clientWidth / 2) / meta.zoom : 0;
      state.timelineZoom = parseFloat(els.zoomRange.value) || 160;
      renderTimeline();
      const nm = state.timelineMeta;
      if (nm) els.lanesScroll.scrollLeft = Math.max(0, centerTime * nm.zoom - els.lanesScroll.clientWidth / 2);
      syncTimelineScroll();
    });
    els.btnAddInstrument.addEventListener('click', function () { addInstrumentTrack(state.selectedInstrument); });
    els.lanesScroll.addEventListener('scroll', syncTimelineScroll);
    els.trackHeadersInner.addEventListener('click', onTrackHeaderClick);
    els.rulerCanvas.addEventListener('pointerdown', onRulerDown);
    els.timelineCanvas.addEventListener('pointerdown', timelinePointerDown);
    els.timelineCanvas.addEventListener('dblclick', timelineDblClick);
    els.timelineCanvas.addEventListener('pointermove', timelineHover);
    els.timelineCanvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    // 乐器库
    els.libSearch.addEventListener('input', function () { state.instrumentQuery = els.libSearch.value; renderLibrary(); });
    els.catRow.addEventListener('click', function (e) {
      const chip = e.target.closest('.lib-tab'); if (!chip) return;
      state.instrumentCat = chip.getAttribute('data-cat'); renderLibrary();
    });
    els.instList.addEventListener('click', function (e) {
      const card = e.target.closest('.inst-card'); if (!card) return;
      const id = card.getAttribute('data-id');
      const actBtn = e.target.closest('[data-act]');
      const act = actBtn ? actBtn.getAttribute('data-act') : null;
      if (act === 'preview') { previewInstrument(id); return; }
      if (act === 'add') { addInstrumentTrack(id); return; }
      selectInstrument(id);
    });
    els.instList.addEventListener('dblclick', function (e) {
      if (e.target.closest('[data-act]')) return;
      const card = e.target.closest('.inst-card'); if (!card) return;
      addInstrumentTrack(card.getAttribute('data-id'));
    });
    els.instList.addEventListener('keydown', function (e) {
      const card = e.target.closest('.inst-card'); if (!card) return;
      if (e.key === 'Enter') { e.preventDefault(); selectInstrument(card.getAttribute('data-id')); addInstrumentTrack(card.getAttribute('data-id')); }
      else if (e.code === 'Space') { e.preventDefault(); previewInstrument(card.getAttribute('data-id')); }
    });
    els.btnImportAudio.addEventListener('click', function () { els.fileAudio.click(); });
    els.userPanelBody.addEventListener('click', onUserPanelClick);
    els.dirInput.addEventListener('change', onDirInputChange);
    els.fileAudio.addEventListener('change', function () {
      const files = Array.from(els.fileAudio.files || []);
      els.fileAudio.value = '';
      if (files.length) handleAudioFiles(files, 0);
    });
    els.fileProject.addEventListener('change', function () {
      const f = els.fileProject.files && els.fileProject.files[0];
      els.fileProject.value = '';
      if (f) openProjectFile(f);
    });

    // 编辑器
    els.editorPanel.addEventListener('click', onEditorClick);

    // 属性面板：音轨
    bindLiveText(els.inpTrackName, function (val) {
      const t = selectedTrack(); if (!t) return;
      t.name = val.trim() ? val : '未命名音轨';
      renderHeaders();
    }, function (val) {
      const t = selectedTrack(); if (!t) return;
      t.name = String(val || '').trim().slice(0, 28) || '未命名音轨';
      els.inpTrackName.value = t.name; renderHeaders();
    });
    bindRange(els.rngTrackVol, function (v) {
      const t = selectedTrack(); if (!t) return;
      t.volume = clampNum(v / 100, 0, 2);
      els.outTrackVol.textContent = Math.round(v) + '%';
    });
    bindRange(els.rngTrackPan, function (v) {
      const t = selectedTrack(); if (!t) return;
      t.pan = clampNum(v / 100, -1, 1);
      const p = Math.round(v);
      els.outTrackPan.textContent = p === 0 ? '居中' : (p < 0 ? '左 ' + (-p) : '右 ' + p);
    });
    els.btnMuteInsp.addEventListener('click', function () { const t = selectedTrack(); if (t) toggleMute(t.id); });
    els.btnSoloInsp.addEventListener('click', function () { const t = selectedTrack(); if (t) toggleSolo(t.id); });
    els.btnDeleteTrack.addEventListener('click', function () {
      const t = selectedTrack(); if (!t) return;
      const idx = project.tracks.indexOf(t);
      stopPlayback(false); pushUndo();
      project.tracks.splice(idx, 1);
      const next = project.tracks[Math.min(idx, project.tracks.length - 1)] || null;
      state.selectedTrackId = next ? next.id : null;
      state.selectedClipId = next && next.clips.length ? next.clips[0].id : null;
      state.selectedNoteId = null;
      selectClip(state.selectedTrackId, state.selectedClipId, { force: true, keepNote: false, silent: true });
      renderAll(); markDirty();
      toast('已删除音轨「' + t.name + '」（Ctrl+Z 可撤销）', 'good');
    });

    // 属性面板：片段
    bindLiveText(els.inpClipName, function (val) {
      const c = selectedClip(); if (!c) return;
      c.name = val.trim() ? val : (c.type === 'audio' ? '音频片段' : '乐器片段');
      const title = $('#editorClipName'); if (title) title.textContent = c.name;
      drawLanesContent();
    }, function (val) {
      const c = selectedClip(); if (!c) return;
      c.name = String(val || '').trim().slice(0, 36) || (c.type === 'audio' ? '音频片段' : '乐器片段');
      els.inpClipName.value = c.name;
      const title = $('#editorClipName'); if (title) title.textContent = c.name;
      drawLanesContent();
    });
    els.selClipInstrument.addEventListener('change', function () {
      const t = selectedTrack(), c = selectedClip();
      if (!t || !c || c.type !== 'instrument') return;
      const meta = Synth.MAP[els.selClipInstrument.value]; if (!meta) return;
      stopPlayback(false); stopPreview(); pushUndo();
      t.instrument = meta.id; t.color = catOf(meta.cat).color;
      if (meta.oneShot) (c.notes || []).forEach(function (n) { n.dur = round3(meta.dur); });
      state.selectedNoteId = null;
      ensurePianoRange(c, t);
      renderAll(); markDirty();
      previewInstrument(meta.id, meta.midi, meta.dur, 0.85);
      toast('音色已切换为「' + meta.name + '」', 'good');
    });
    bindNumberCommit(els.inpClipStart, function (val) {
      const c = selectedClip(); if (!c) return false;
      let v = Number(val);
      if (!Number.isFinite(v) || v < 0) { toast('起点必须是不小于 0 的秒数', 'warn'); return false; }
      v = round4(Math.min(v, 30));
      if (v === c.start) { els.inpClipStart.value = v.toFixed(2); return true; }
      stopPlayback(false); pushUndo();
      c.start = v;
      renderTimeline(); refreshInspector(); updateTimeUI(); markDirty();
      return true;
    });
    bindNumberCommit(els.inpClipDur, function (val) {
      const t = selectedTrack(), c = selectedClip();
      if (!t || !c || c.type !== 'instrument') return false;
      let v = Number(val);
      if (!Number.isFinite(v)) { toast('请输入有效的片段长度（秒）', 'warn'); return false; }
      v = round3(clampNum(v, 0.25, 16));
      if (v === c.duration) { els.inpClipDur.value = v.toFixed(2); return true; }
      stopPlayback(false); pushUndo();
      c.duration = v;
      const hidden = (c.notes || []).filter(function (n) { return n.start + n.dur > v + 0.0005; });
      renderTimeline(); renderEditor(); refreshInspector(); updateTimeUI(); markDirty();
      if (hidden.length) toast('片段长度已改为 ' + v.toFixed(2) + ' s，超出片段的 ' + hidden.length + ' 个音符尾部会被截断', 'warn');
      return true;
    });
    bindRange(els.rngClipGain, function (v) {
      const c = selectedClip(); if (!c) return;
      c.gain = clampNum(v / 100, 0, 2);
      els.outClipGain.textContent = Math.round(v) + '%';
      drawLanesContent();
    });
    bindNumberCommit(els.inpFadeIn, function (val) {
      const c = selectedClip(); if (!c || c.type !== 'audio') return false;
      let v = Number(val); if (!Number.isFinite(v)) return false;
      v = round3(clampNum(v, 0, A.bufferDuration(c.buffer)));
      if (v !== (c.fadeIn || 0)) { pushUndo(); c.fadeIn = v; }
      els.inpFadeIn.value = v.toFixed(2); markDirty(); drawLanesContent();
      return true;
    });
    bindNumberCommit(els.inpFadeOut, function (val) {
      const c = selectedClip(); if (!c || c.type !== 'audio') return false;
      let v = Number(val); if (!Number.isFinite(v)) return false;
      v = round3(clampNum(v, 0, A.bufferDuration(c.buffer)));
      if (v !== (c.fadeOut || 0)) { pushUndo(); c.fadeOut = v; }
      els.inpFadeOut.value = v.toFixed(2); markDirty(); drawLanesContent();
      return true;
    });
    els.btnApplyPitch.addEventListener('click', function () {
      const v = Number(els.inpPitch.value);
      if (!Number.isFinite(v) || Math.round(v) === 0) { toast('请输入非零半音数（-12 到 +12），例如 -2 表示降 2 个半音', 'warn'); return; }
      els.inpPitch.value = String(clampNum(Math.round(v), -12, 12));
      applyPitchShift(v);
    });
    els.btnDuplicateClip.addEventListener('click', duplicateSelectedClip);
    els.btnDeleteClip.addEventListener('click', deleteSelectedClip);

    // 母带
    bindRange(els.rngMasterGain, function (v) {
      project.master.gain = clampNum(v / 100, 0, 1.5);
      els.outMasterGain.textContent = Math.round(v) + '%';
    });
    bindRange(els.rngReverb, function (v) {
      project.master.reverb = clampNum(v, 0, 100);
      els.outReverb.textContent = Math.round(v) + '%';
    });
    bindRange(els.rngDelayMix, function (v) {
      project.master.delayMix = clampNum(v, 0, 100);
      els.outDelayMix.textContent = Math.round(v) + '%';
    });
    bindRange(els.rngDelayFb, function (v) {
      project.master.delayFeedback = clampNum(v, 0, 80);
      els.outDelayFb.textContent = Math.round(v) + '%';
    });
    els.selDelayDiv.addEventListener('change', function () {
      pushUndo();
      project.master.delayDiv = parseFloat(els.selDelayDiv.value) || 1;
      markDirty();
    });
    els.btnResetDemo.addEventListener('click', resetDemo);

    // 导出弹窗
    els.btnCloseExport.addEventListener('click', closeExportModal);
    els.btnCancelExport.addEventListener('click', closeExportModal);
    els.btnDoExport.addEventListener('click', doExport);
    els.btnPreviewExport.addEventListener('click', previewExport);
    els.exportModal.addEventListener('pointerdown', function (e) { if (e.target === els.exportModal) closeExportModal(); });
    ['expRate', 'expBits', 'expChannels', 'expNormalize', 'expTrim'].forEach(function (id) {
      const el = $(id); if (!el) return;
      el.addEventListener('change', function () { if (state.modalOpen) updateExportStats(); });
    });

    // 全局指针、键盘、拖放
    window.addEventListener('pointermove', onWindowPointerMove);
    window.addEventListener('pointerup', onWindowPointerUp);
    window.addEventListener('pointercancel', onWindowPointerUp);
    window.addEventListener('keydown', onWindowKeyDown);
    window.addEventListener('resize', function () {
      cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(onWindowResize);
    });
    document.addEventListener('visibilitychange', function () { if (document.hidden && state.dirty) autosaveNow(); });
    window.addEventListener('beforeunload', function () { if (state.dirty) autosaveNow(); });
    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(function (evt) { window.addEventListener(evt, onWindowDrag, false); });
  }

  function duplicateSelectedClip() {
    const t = selectedTrack(), c = selectedClip();
    if (!t || !c) return;
    stopPlayback(false); pushUndo();
    const len = clipDuration(c);
    const gap = state.snap ? timelineSnapSec() : 0.1;
    const start = round4(c.start + len + gap);
    let copy;
    if (c.type === 'audio') {
      copy = Object.assign({}, c, { id: uid('clip'), start: start, buffer: A.cloneBuffer(c.buffer) });
    } else {
      copy = Object.assign({}, c, {
        id: uid('clip'), start: start,
        notes: (c.notes || []).map(function (n) { return Object.assign({}, n, { id: uid('note') }); })
      });
    }
    t.clips.push(copy);
    selectClip(t.id, copy.id);
    markDirty();
    toast('已复制片段并放到后面（起点 ' + start.toFixed(2) + ' s）', 'good');
  }
  function deleteSelectedClip() {
    const t = selectedTrack(), c = selectedClip();
    if (!t || !c) return;
    const idx = t.clips.indexOf(c);
    stopPlayback(false); pushUndo();
    t.clips.splice(idx, 1);
    const next = t.clips[Math.min(idx, t.clips.length - 1)] || null;
    state.selectedClipId = next ? next.id : null;
    state.selectedNoteId = null;
    if (!next) state.audioSelOwner = (state.audioSelOwner === c.id) ? null : state.audioSelOwner;
    selectClip(t.id, state.selectedClipId, { force: true, keepNote: false, silent: true });
    renderAll(); markDirty();
    toast('已删除片段「' + c.name + '」；音轨保留，双击乐器轨空白处可再建片段（Ctrl+Z 可撤销）', 'good');
  }

  /* ====================================================================== *
   * 全局指针事件（拖拽统一处理）
   * ====================================================================== */
  function onWindowPointerMove(e) {
    if (state.drag) {
      if (state.drag.type === 'seek') { seekFromPointerEvent(e); return; }
      updateTimelineDrag(e);
    } else if (state.waveDrag) {
      updateWaveDrag(e);
    } else if (state.pianoDrag) {
      updatePianoDrag(e);
    }
  }
  function onWindowPointerUp() {
    if (state.drag) finishTimelineDrag();
    else if (state.waveDrag) finishWaveDrag();
    else if (state.pianoDrag) finishPianoDrag();
  }
  function onWindowResize() {
    if (!project) return;
    const scrollLeft = els.lanesScroll.scrollLeft;
    renderTimeline();
    els.lanesScroll.scrollLeft = scrollLeft;
    syncTimelineScroll();
    const c = selectedClip();
    if (c && c.type === 'audio') { drawWaveform(); }
    else if (c && c.type === 'instrument') { drawPiano(); }
    updateWaveViewUIIfAudio();
  }
  function updateWaveViewUIIfAudio() {
    const c = selectedClip();
    if (c && c.type === 'audio') updateWaveViewUI();
  }

  /* ====================================================================== *
   * 键盘快捷键
   * ====================================================================== */
  function onWindowKeyDown(e) {
    if (e.defaultPrevented) return; // 已被控件自身处理的按键（例如乐器卡片上的空格试听）不再触发全局快捷键
    const ae = document.activeElement;
    const tag = ae ? ae.tagName : '';
    const type = ae ? (ae.type || '') : '';
    const isText = tag === 'TEXTAREA' || tag === 'SELECT' || (tag === 'INPUT' && !['range', 'checkbox', 'radio', 'button', 'file'].includes(type)) || (ae && ae.isContentEditable);
    if (e.key === 'Escape') {
      if (state.settingsOpen) { closeSettingsModal(); return; }
      if (state.modalOpen) { closeExportModal(); return; }
      if (ae && (isText || tag === 'INPUT')) { ae.blur(); return; }
    }
    if (state.modalOpen || state.settingsOpen) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.code === 'KeyS') { e.preventDefault(); saveProject(); return; }
    if (isText) return;
    if (mod && e.code === 'KeyZ') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if (mod && e.code === 'KeyY') { e.preventDefault(); redo(); return; }
    if (e.code === 'Space') {
      if (tag === 'INPUT' && (type === 'checkbox' || type === 'radio')) return;
      if (tag === 'BUTTON') { e.preventDefault(); ae.blur(); togglePlay(); return; }
      e.preventDefault(); togglePlay(); return;
    }
    if (e.code === 'Home') { e.preventDefault(); stopPlayback(false); state.time = 0; updateTimeUI(); updatePlayhead(); updateStatus(); return; }
    if (e.code === 'KeyL' && !mod) { toggleLoop(); return; }
    const c = selectedClip();
    if (mod && e.code === 'KeyA') { if (c && c.type === 'audio') { e.preventDefault(); selectAllAudio(); } return; }
    if (mod && e.code === 'KeyC') { if (c && c.type === 'audio') { if (copyAudioSelection(true)) e.preventDefault(); } return; }
    if (mod && e.code === 'KeyX') { if (c && c.type === 'audio') { e.preventDefault(); cutAudioSelection(); } return; }
    if (mod && e.code === 'KeyV') { if (c && c.type === 'audio') { e.preventDefault(); pasteAudioClipboard(); } return; }
    if (mod && e.code === 'KeyD') {
      if (c) { e.preventDefault(); duplicateSelectedClip(); }
      return;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (!c) return;
      if (c.type === 'audio') {
        if (hasAudioSelection()) { e.preventDefault(); deleteAudioSelection(); }
        else if (e.key === 'Delete') { e.preventDefault(); deleteSelectedClip(); }
      } else if (c.type === 'instrument') {
        if (selectedNote()) { e.preventDefault(); deleteSelectedNote(); }
      }
      return;
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      if (!ae || tag !== 'INPUT') {
        e.preventDefault();
        const dt = (e.shiftKey ? 1 : 0.1);
        seekToTime(Math.max(0, state.time + (e.key === 'ArrowRight' ? dt : -dt)));
      }
    }
  }

  /* ====================================================================== *
   * 文件导入 / 工程打开保存
   * ====================================================================== */
  function stripExt(name) { return String(name || '').replace(/\.[^.]+$/, ''); }
  async function decodeAudioFile(file) {
    const ab = await file.arrayBuffer();
    let wavErr = null;
    try {
      const buf = A.decodeWav(ab);
      if (buf.sampleRate !== SR) { buf.channels = A.resampleChannels(buf.channels, buf.sampleRate, SR); buf.sampleRate = SR; }
      return buf;
    } catch (err) { wavErr = err; }
    try {
      const off = new OfflineAudioContext(2, 1, SR);
      const decoded = await off.decodeAudioData(ab.slice(0));
      const chCount = Math.min(2, decoded.numberOfChannels);
      const channels = [];
      for (let ch = 0; ch < chCount; ch++) channels.push(new Float32Array(decoded.getChannelData(ch)));
      let out = { sampleRate: decoded.sampleRate || SR, channels: channels };
      if (out.sampleRate !== SR) { out.channels = A.resampleChannels(out.channels, out.sampleRate, SR); out.sampleRate = SR; }
      return out;
    } catch (err2) {
      throw new Error('无法解码（格式不受支持或文件损坏）');
    }
  }
  async function handleAudioFiles(files, atTime) {
    const list = Array.from(files || []).filter(function (f) { return f && f.size > 0; });
    if (!list.length) return;
    const decoded = [];
    for (let i = 0; i < list.length; i++) {
      try {
        const buf = await decodeAudioFile(list[i]);
        if (!buf.channels.length || A.bufferLength(buf) < 2) throw new Error('音频内容为空');
        decoded.push({ name: list[i].name, base: stripExt(list[i].name), buffer: buf });
      } catch (err) {
        toast('无法导入「' + list[i].name + '」：' + err.message, 'error', 4000);
      }
    }
    if (!decoded.length) return;
    stopPlayback(false); stopPreview();
    pushUndo();
    let lastTrack = null, lastClip = null;
    decoded.forEach(function (it) {
      const track = {
        id: uid('trk'), type: 'audio', name: (it.base || '音频素材').slice(0, 28), color: '#ffb24a',
        volume: 1, pan: 0, muted: false, solo: false, clips: []
      };
      const clip = {
        id: uid('clip'), type: 'audio', name: it.name.slice(0, 48), start: round4(Math.max(0, atTime || 0)),
        gain: 1, fadeIn: 0, fadeOut: 0, markerSec: null, buffer: it.buffer
      };
      track.clips.push(clip);
      project.tracks.push(track);
      lastTrack = track; lastClip = clip;
    });
    state.selectedTrackId = lastTrack.id; state.selectedClipId = lastClip.id; state.selectedNoteId = null;
    state.audioSelOwner = lastClip.id; state.waveZoom = 1;
    state.audioSel = { start: 0, end: 0 };
    state.audioView = { start: 0, end: A.bufferDuration(lastClip.buffer) };
    state.pianoDrag = null; state.drag = null; state.waveDrag = null;
    renderAll(); markDirty();
    toast('已导入「' + decoded[0].name + '」' + (decoded.length > 1 ? ' 等 ' + decoded.length + ' 个素材' : '') + '（' + A.bufferDuration(lastClip.buffer).toFixed(2) + ' s）：在下方拖拽波形即可裁剪编辑', 'good', 4200);
  }

  async function openProjectFile(file) {
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      const p = deserializeProject(data.project || data);
      if (!p.tracks.length) { toast('工程文件里没有任何音轨', 'warn'); return; }
      applyLoadedProject(p, data.ui || null);
      state.undoStack = []; state.redoStack = [];
      updateUndoButtons(); autosaveNow();
    } catch (err) {
      console.error(err);
      toast('打开工程失败：' + (err && err.message ? err.message : '文件格式不正确'), 'error', 4500);
    }
  }
  function saveProject() {
    try {
      const data = serializeProjectForSave(project);
      const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
      const fname = sanitizeFilename(project.name) + '.sfxproj';
      downloadBlob(blob, fname);
      state.dirty = false;
      autosaveNow();
      updateStatus();
      toast('工程已保存：' + fname + '（下次点右上角「打开」即可继续编辑）', 'good', 4200);
    } catch (err) {
      toast('保存工程失败：' + err.message, 'error');
    }
  }

  /* ====================================================================== *
   * 导出 WAV
   * ====================================================================== */
  function openExportModal() {
    if (!project) return;
    let contentEnd = 0;
    try { contentEnd = A.projectContentEnd(project); } catch (err) { contentEnd = 0; }
    if (contentEnd <= 0.001) { toast('没有可导出的声音：请先添加音符、导入音频，或取消音轨静音', 'warn'); return; }
    stopPlayback(false); stopPreview();
    hideToast();
    state.modalOpen = true;
    els.exportModal.classList.add('open');
    els.exportModal.setAttribute('aria-hidden', 'false');
    els.expName.value = state.exportName || ((project.name || 'sound_effect') + '_edit');
    updateExportStats();
    setTimeout(function () { if (state.modalOpen) { els.expName.focus(); els.expName.select(); } }, 30);
  }
  function closeExportModal() {
    if (!state.modalOpen) return;
    state.modalOpen = false;
    els.exportModal.classList.remove('open');
    els.exportModal.setAttribute('aria-hidden', 'true');
    stopPreview('export');
    updateExportPreviewBtn();
  }
  function readExportOptions() {
    return {
      name: sanitizeFilename(els.expName.value),
      rate: parseInt(els.expRate.value, 10) || 44100,
      bits: parseInt(els.expBits.value, 10) || 16,
      channels: els.expChannels.value === 'mono' ? 'mono' : 'stereo',
      normalize: !!els.expNormalize.checked,
      trim: !!els.expTrim.checked
    };
  }
  function renderExportResult(opts) {
    return A.renderMix(project, {
      normalize: opts.normalize, trimTail: opts.trim, sampleRate: opts.rate, channels: opts.channels, softClip: true
    });
  }
  function updateExportStats() {
    if (!state.modalOpen) return;
    const el = els.expStats;
    try {
      const opts = readExportOptions();
      const res = renderExportResult(opts);
      if (res.peak <= 1e-6) { el.innerHTML = '<span class="warn">当前设置下没有可导出的声音（可能所有音轨都被静音）</span>'; return; }
      const ch = res.buffer.channels.length;
      const size = 44 + res.buffer.channels[0].length * ch * (opts.bits / 8);
      const peakDb = A.gainToDb(res.peak);
      const khz = opts.rate / 1000;
      const fmt = (Number.isInteger(khz) ? String(khz) : khz.toFixed(1).replace(/\.0$/, '')) + ' kHz';
      el.innerHTML = '时长 <b>' + res.duration.toFixed(2) + ' s</b>'
        + ' · 峰值 <b>' + peakDb.toFixed(1) + ' dBFS</b>'
        + ' · 大小约 <b>' + formatBytes(size) + '</b>'
        + ' <span class="ok">' + fmt + ' / ' + opts.bits + '-bit / ' + (ch === 1 ? '单声道' : '立体声') + '</span>';
    } catch (err) {
      el.innerHTML = '<span class="warn">计算失败：' + esc(err.message || String(err)) + '</span>';
    }
  }
  function updateExportPreviewBtn() {
    if (!els.btnPreviewExport) return;
    const playing = state.preview.key === 'export' && !!state.preview.source;
    const span = els.btnPreviewExport.querySelector('span');
    const use = els.btnPreviewExport.querySelector('use');
    if (span) span.textContent = playing ? '停止试听' : '试听成品';
    if (use) use.setAttribute('href', playing ? '#i-stop' : '#i-play');
  }
  function previewExport() {
    if (!state.modalOpen) return;
    if (state.preview.key === 'export' && state.preview.source) { stopPreview('export'); return; }
    stopPlayback(false);
    try {
      const opts = readExportOptions();
      const res = renderExportResult(opts);
      if (res.peak <= 1e-6) { toast('当前设置下没有声音可试听', 'warn'); return; }
      playPreviewBuffer(res.buffer, { key: 'export' });
    } catch (err) {
      toast('试听失败：' + err.message, 'error');
    }
  }
  function doExport() {
    if (!state.modalOpen) return;
    try {
      const opts = readExportOptions();
      const res = renderExportResult(opts);
      if (res.peak <= 1e-6) { toast('当前设置下没有可导出的声音', 'warn'); return; }
      const wav = A.encodeWav(res.buffer, opts.bits);
      const filename = opts.name + '.wav';
      downloadBlob(new Blob([wav], { type: 'audio/wav' }), filename);
      state.exportName = opts.name;
      closeExportModal();
      const ch = res.buffer.channels.length;
      toast('已导出 ' + filename + ' · ' + res.duration.toFixed(2) + ' s · ' + formatBytes(wav.byteLength) + ' · ' + opts.rate + ' Hz / ' + opts.bits + '-bit / ' + (ch === 1 ? '单声道' : '立体声'), 'good', 5200);
      try { autosaveNow(); } catch (err) { /* ignore */ }
    } catch (err) {
      console.error(err);
      toast('导出失败：' + (err && err.message ? err.message : String(err)), 'error', 4500);
    }
  }

  /* ====================================================================== *
   * 拖放导入
   * ====================================================================== */
  function dragHasFiles(e) {
    if (!e.dataTransfer) return false;
    const types = e.dataTransfer.types;
    if (!types) return false;
    for (let i = 0; i < types.length; i++) if (types[i] === 'Files') return true;
    return false;
  }
  function onWindowDrag(e) {
    if (!dragHasFiles(e)) return;
    e.preventDefault();
    if (e.type === 'dragenter') { dragDepth++; els.dropOverlay.classList.add('active'); }
    else if (e.type === 'dragover') { e.dataTransfer.dropEffect = 'copy'; els.dropOverlay.classList.add('active'); }
    else if (e.type === 'dragleave') {
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) els.dropOverlay.classList.remove('active');
    } else if (e.type === 'drop') {
      dragDepth = 0; els.dropOverlay.classList.remove('active');
      const files = Array.from(e.dataTransfer.files || []);
      if (!files.length) return;
      if (files.length === 1 && /\.sfxproj$/i.test(files[0].name)) { openProjectFile(files[0]); return; }
      let at = 0;
      const r = els.lanesScroll.getBoundingClientRect();
      if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
        const cr = els.timelineCanvas.getBoundingClientRect();
        at = snapTimelineTime(Math.max(0, (e.clientX - cr.left) / state.timelineZoom));
      }
      handleAudioFiles(files, at);
    }
  }

  /* ====================================================================== *
   * Toast
   * ====================================================================== */
  let toastTimer = 0;
  function hideToast() {
    clearTimeout(toastTimer);
    if (els.toast) els.toast.className = 'toast';
  }
  function toast(msg, type, duration) {
    if (!els.toast) return;
    els.toast.textContent = msg;
    els.toast.className = 'toast show' + (type ? ' ' + type : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { els.toast.className = 'toast'; }, duration || 2800);
  }

  /* ====================================================================== *
   * 汇总渲染
   * ====================================================================== */
  function renderAll() {
    if (!project) return;
    validateSelection();
    renderTimeline();
    updateLibrarySelection();
    renderEditor();
    refreshInspector();
    updateTransportUI();
    updateTimeUI();
    updatePlayhead();
    updateStatus();
    updateUndoButtons();
  }

  function cacheEls() {
    const ids = [
      'topbar', 'btnHome', 'btnPlay', 'btnLoop', 'timeNow', 'timeTotal', 'bpmInput', 'btnUndo', 'btnRedo', 'btnSave', 'btnOpen', 'btnExport',
      'libCount', 'libSearch', 'catRow', 'instList', 'btnImportAudio',
      'timelinePanel', 'snapToggle', 'zoomRange', 'btnAddInstrument', 'trackHeaders', 'trackHeadersInner', 'rulerViewport', 'rulerContent', 'rulerCanvas', 'rulerPlayhead', 'lanesScroll', 'lanesSizer', 'timelineCanvas', 'lanesPlayhead',
      'editorPanel', 'editorBar', 'editorBody',
      'inspector', 'inspectorInner', 'inspTypeChip', 'inspTrackEmpty', 'inspTrackFields', 'inpTrackName', 'rngTrackVol', 'outTrackVol', 'rngTrackPan', 'outTrackPan', 'btnMuteInsp', 'btnSoloInsp', 'btnDeleteTrack',
      'inspClipChip', 'inspClipEmpty', 'inspClipFields', 'inpClipName', 'inspInstrumentRow', 'selClipInstrument', 'inpClipStart', 'inspClipLenRow', 'inpClipDur', 'rngClipGain', 'outClipGain', 'inspFadeRows', 'inpFadeIn', 'inpFadeOut', 'inspAudioProcess', 'inpPitch', 'btnApplyPitch', 'btnDuplicateClip', 'btnDeleteClip',
      'rngMasterGain', 'outMasterGain', 'rngReverb', 'outReverb', 'rngDelayMix', 'outDelayMix', 'selDelayDiv', 'rngDelayFb', 'outDelayFb', 'btnResetDemo',
      'statusDot', 'statusMode', 'statusInfo', 'statusSave',
      'dropOverlay', 'exportModal', 'btnCloseExport', 'expName', 'expRate', 'expBits', 'expChannels', 'expNormalize', 'expTrim', 'expStats', 'btnPreviewExport', 'btnCancelExport', 'btnDoExport',
      'btnSettings', 'settingsModal', 'btnCloseSettings', 'btnCloseSettings2', 'themeGrid', 'settingsThemeName',
      'userPanel', 'userPanelBody', 'dirInput',
      'toast', 'fileAudio', 'fileProject'
    ];
    ids.forEach(function (id) { els[id] = $(id); });
  }

  function init() {
    cacheEls();
    initTheme();
    populateInstrumentSelect();
    renderLibrary();
    bindStaticControls();
    restoreUserFolder();

    // 尝试恢复草稿；没有则载入示例音频
    let restored = false;
    const saved = loadAutosaveRaw();
    if (saved && saved.project) {
      try {
        const p = deserializeProject(saved.project);
        if (p.tracks.length) {
          applyLoadedProject(p, saved.ui || null, { silentRestore: true });
          state.lastAutosaveAt = saved.savedAt || Date.now();
          updateStatus();
          restored = true;
          toast('已恢复上次自动保存的草稿；想从头开始，可在右侧属性面板底部点「重新载入示例音频」', 'good', 4200);
        }
      } catch (err) { console.warn('自动保存草稿无法恢复：', err); }
    }
    if (!restored) initInitialProject(false);
    else updateWaveViewUIIfAudio();

    // 初次布局完成后再量一次，防止字体 / 滚动条引起尺寸偏差
    requestAnimationFrame(function () {
      if (!project) return;
      renderTimeline();
      const c = selectedClip();
      if (c && c.type === 'audio') { drawWaveform(); updateWaveViewUI(); }
      else if (c && c.type === 'instrument') drawPiano();
    });
  }

  window.__sfxDebug = {
    state: state,
    getProject: function () { return project; },
    selectedClip: selectedClip,
    userLib: userLib,
    drawWaveform: drawWaveform,
    renderAll: renderAll,
    drawPiano: drawPiano
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
