'use strict';

(() => {
  const STORAGE_KEY = 'align-dial:state:v1';
  const SCHEMA_VERSION = 1;
  const DAILY_COUNT = 5;
  const MAX_DAYS_KEPT = 120;
  const TASK_TYPES = ['center', 'horizon', 'spacing', 'kerning', 'balance'];
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const RELEASE_CODE = typeof RELEASE === 'string' ? RELEASE : 'v001';
  const VERSION_LABEL = RELEASE_CODE + ' · Beta';
  const SHARE_URL = 'https://peterkuo.github.io/align-dial/';

  // ---------- Utilities ----------
  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function hashSeed(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function localDateKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function shiftDateKey(key, deltaDays) {
    const [y, m, d] = key.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + deltaDays);
    return localDateKey(dt);
  }

  function svgEl(tag, attrs = {}) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      node.setAttribute(k, String(v));
    }
    return node;
  }

  function prefersReducedMotion() {
    try {
      return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      return false;
    }
  }

  function formatSigned(val, unit, decimals) {
    const fixed = Math.abs(val).toFixed(decimals);
    const clean = Number(fixed) === 0 ? fixed : (val > 0 ? '+' : '−') + fixed;
    return unit === '°' ? `${clean}°` : `${clean} ${unit}`;
  }

  function scoreForError(absErr, unit) {
    const scale = unit === '°' ? 2.2 : 14;
    const raw = 100 * Math.exp(-Math.pow(absErr / scale, 1.35));
    return Math.round(clamp(raw, 0, 100));
  }

  function tierForScore(score) {
    if (score >= 95) return { key: 'tierPerfect', cls: 'ok', pip: 'great' };
    if (score >= 82) return { key: 'tierGreat', cls: 'ok', pip: 'done' };
    if (score >= 60) return { key: 'tierGood', cls: 'warn', pip: 'done' };
    return { key: 'tierOff', cls: 'off', pip: 'off' };
  }

  function taskLabelKey(type) {
    if (type === 'center') return 'taskCenter';
    if (type === 'horizon') return 'taskHorizon';
    if (type === 'spacing') return 'taskSpacing';
    if (type === 'kerning') return 'taskKerning';
    return 'taskBalance';
  }

  // ---------- Safe Persistence ----------
  function defaultState() {
    return {
      schemaVersion: SCHEMA_VERSION,
      lang: null,
      prefs: { sound: false, haptic: false, fine: false },
      daily: {},
      practice: { count: 0, sumScore: 0, best: 0, lastType: 'all' }
    };
  }

  function sanitizeDailyEntry(entry, dateKey) {
    if (!entry || typeof entry !== 'object' || !Array.isArray(entry.items)) return null;
    const items = [];
    for (const item of entry.items.slice(0, DAILY_COUNT)) {
      if (!item || typeof item !== 'object') continue;
      if (!TASK_TYPES.includes(item.type)) continue;
      const err = Number(item.error);
      const score = Number(item.score);
      const lockedValue = Number(item.lockedValue);
      const unit = item.type === 'horizon' ? '°' : 'px';
      if (!Number.isFinite(err) || !Number.isFinite(score) || !Number.isFinite(lockedValue)) continue;
      items.push({
        type: item.type,
        error: err,
        unit,
        score: Math.round(clamp(score, 0, 100)),
        lockedValue
      });
    }
    if (!items.length) return null;
    const avg = items.reduce((s, it) => s + it.score, 0) / items.length;
    return {
      seed: typeof entry.seed === 'string' ? entry.seed : dateKey,
      items,
      avgScore: Number(avg.toFixed(1)),
      completedAt: items.length === DAILY_COUNT && typeof entry.completedAt === 'string' ? entry.completedAt : null
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return defaultState();
      const base = defaultState();
      if (typeof parsed.lang === 'string' && Object.prototype.hasOwnProperty.call(messages, parsed.lang)) {
        base.lang = parsed.lang;
      }
      if (parsed.prefs && typeof parsed.prefs === 'object') {
        base.prefs.sound = Boolean(parsed.prefs.sound);
        base.prefs.haptic = Boolean(parsed.prefs.haptic);
        base.prefs.fine = Boolean(parsed.prefs.fine);
      }
      if (parsed.daily && typeof parsed.daily === 'object') {
        const keys = Object.keys(parsed.daily)
          .filter(k => /^\d{4}-\d{2}-\d{2}$/.test(k))
          .sort()
          .slice(-MAX_DAYS_KEPT);
        for (const k of keys) {
          const clean = sanitizeDailyEntry(parsed.daily[k], k);
          if (clean) base.daily[k] = clean;
        }
      }
      if (parsed.practice && typeof parsed.practice === 'object') {
        const c = Number(parsed.practice.count);
        const s = Number(parsed.practice.sumScore);
        const b = Number(parsed.practice.best);
        base.practice.count = Number.isFinite(c) && c >= 0 ? Math.floor(c) : 0;
        base.practice.sumScore = Number.isFinite(s) && s >= 0 ? s : 0;
        base.practice.best = Number.isFinite(b) && b >= 0 && b <= 100 ? Math.round(b) : 0;
        if (parsed.practice.lastType === 'all' || TASK_TYPES.includes(parsed.practice.lastType)) {
          base.practice.lastType = parsed.practice.lastType;
        }
      }
      return base;
    } catch {
      return defaultState();
    }
  }

  function saveState() {
    try {
      const dailyKeys = Object.keys(state.daily).sort();
      while (dailyKeys.length > MAX_DAYS_KEPT) {
        delete state.daily[dailyKeys.shift()];
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage unavailable (private mode or quota exceeded); continue in memory.
    }
  }

  function clearStorage() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore restricted storage.
    }
  }

  // ---------- Vector Geometric Typography for Optical Kerning ----------
  // Each glyph is defined in height 60 (y: 0..60) using crisp stroke primitives so
  // appearance and equal-white-area optical profiles are 100% deterministic across OSes.
  const GLYPH_H = 60;
  const SW = 7.4;

  const GLYPHS = {
    A: {
      w: 44,
      segs: [[22, 0, 0, 60], [22, 0, 44, 60], [8, 40, 36, 40]]
    },
    V: {
      w: 44,
      segs: [[0, 0, 22, 60], [44, 0, 22, 60]]
    },
    T: {
      w: 42,
      segs: [[0, 3.7, 42, 3.7], [21, 3.7, 21, 60]]
    },
    L: {
      w: 36,
      segs: [[4.5, 0, 4.5, 56.3], [0.8, 56.3, 36, 56.3]]
    },
    H: {
      w: 40,
      segs: [[4.5, 0, 4.5, 60], [35.5, 0, 35.5, 60], [4.5, 30, 35.5, 30]]
    },
    I: {
      w: 14,
      segs: [[7, 0, 7, 60]]
    },
    O: {
      w: 46,
      ellipse: { cx: 23, cy: 30, rx: 19.2, ry: 26.2 }
    },
    N: {
      w: 42,
      segs: [[4.5, 0, 4.5, 60], [37.5, 0, 37.5, 60], [4.5, 4, 37.5, 56]]
    },
    E: {
      w: 36,
      segs: [[4.5, 0, 4.5, 60], [1, 3.7, 35, 3.7], [4.5, 30, 30, 30], [1, 56.3, 36, 56.3]]
    }
  };

  function glyphMeanEdges(key) {
    const g = GLYPHS[key];
    const slices = 12;
    let sumL = 0;
    let sumR = 0;
    for (let i = 0; i < slices; i++) {
      const y = ((i + 0.5) / slices) * GLYPH_H;
      let minX = g.w;
      let maxX = 0;
      if (g.ellipse) {
        const outerRx = g.ellipse.rx + SW / 2;
        const outerRy = g.ellipse.ry + SW / 2;
        const dy = (y - g.ellipse.cy) / outerRy;
        if (Math.abs(dy) <= 1) {
          const span = outerRx * Math.sqrt(Math.max(0, 1 - dy * dy));
          minX = Math.max(0, g.ellipse.cx - span);
          maxX = Math.min(g.w, g.ellipse.cx + span);
        }
      } else {
        for (const [x1, y1, x2, y2] of g.segs) {
          const loY = Math.min(y1, y2) - SW / 2;
          const hiY = Math.max(y1, y2) + SW / 2;
          if (y < loY || y > hiY) continue;
          if (Math.abs(y2 - y1) < 0.01) {
            minX = Math.min(minX, Math.min(x1, x2));
            maxX = Math.max(maxX, Math.max(x1, x2));
          } else {
            const t = clamp((y - y1) / (y2 - y1), 0, 1);
            const cx = x1 + (x2 - x1) * t;
            minX = Math.min(minX, cx - SW / 2);
            maxX = Math.max(maxX, cx + SW / 2);
          }
        }
      }
      sumL += clamp(minX, 0, g.w);
      sumR += clamp(maxX, 0, g.w);
    }
    return { l: sumL / slices, r: sumR / slices };
  }

  const GLYPH_EDGES = {};
  for (const k of Object.keys(GLYPHS)) GLYPH_EDGES[k] = glyphMeanEdges(k);

  const KERNING_TRIADS = [
    ['A', 'V', 'O'], ['T', 'O', 'A'], ['L', 'O', 'T'], ['V', 'A', 'L'],
    ['A', 'T', 'H'], ['T', 'I', 'L'], ['N', 'O', 'V'], ['L', 'I', 'A'],
    ['A', 'O', 'T'], ['H', 'O', 'L'], ['T', 'A', 'V'], ['E', 'O', 'L']
  ];

  function renderGlyph(key, x, y, color = '#1e1d1b') {
    const g = GLYPHS[key];
    const grp = svgEl('g', { transform: `translate(${x.toFixed(2)}, ${y.toFixed(2)})` });
    if (g.ellipse) {
      grp.appendChild(svgEl('ellipse', {
        cx: g.ellipse.cx, cy: g.ellipse.cy,
        rx: g.ellipse.rx, ry: g.ellipse.ry,
        fill: 'none', stroke: color, 'stroke-width': SW
      }));
    } else {
      for (const [x1, y1, x2, y2] of g.segs) {
        grp.appendChild(svgEl('line', {
          x1, y1, x2, y2,
          stroke: color, 'stroke-width': SW,
          'stroke-linecap': 'butt'
        }));
      }
    }
    return grp;
  }

  // ---------- Task Generator ----------
  function nonZeroOffset(rng, minMag, maxMag) {
    const sign = rng() < 0.5 ? -1 : 1;
    return sign * (minMag + rng() * (maxMag - minMag));
  }

  function createTask(type, rng) {
    if (type === 'center') {
      const angles = [0, 90, 30, -30, 45, -45];
      const deg = angles[Math.floor(rng() * angles.length)];
      const rad = (deg * Math.PI) / 180;
      const radius = 64 + Math.round(rng() * 14);
      const startOffset = Number(nonZeroOffset(rng, 8, 21).toFixed(2));
      return {
        type, unit: 'px', decimals: 1, min: -34, max: 34, step: 0.4, fineStep: 0.1,
        pxPerUnit: 4.4, startOffset, rad, radius, cx: 160, cy: 120
      };
    }
    if (type === 'horizon') {
      const startOffset = Number(nonZeroOffset(rng, 2.2, 6.4).toFixed(2));
      const monolithSide = rng() < 0.5 ? -1 : 1;
      const blockW = 28 + Math.round(rng() * 18);
      const blockH = 22 + Math.round(rng() * 20);
      const sunX = -monolithSide * (36 + Math.round(rng() * 28));
      return {
        type, unit: '°', decimals: 2, min: -10, max: 10, step: 0.2, fineStep: 0.05,
        pxPerUnit: 18, startOffset, cx: 160, cy: 132,
        barHalf: 92, monolithX: monolithSide * (18 + Math.round(rng() * 22)),
        blockW, blockH, sunX, sunR: 9 + Math.round(rng() * 4)
      };
    }
    if (type === 'spacing') {
      const span = 166 + Math.round(rng() * 52);
      const shift = Math.round((rng() - 0.5) * 18);
      const xA = 160 - span / 2 + shift;
      const xC = 160 + span / 2 + shift;
      const startOffset = Number(nonZeroOffset(rng, 9, 24).toFixed(2));
      const styleVariant = rng() < 0.5 ? 'dots' : 'bars';
      return {
        type, unit: 'px', decimals: 1, min: -36, max: 36, step: 0.4, fineStep: 0.1,
        pxPerUnit: 4.2, startOffset, xA, xC, cy: 120, styleVariant
      };
    }
    if (type === 'kerning') {
      const triad = KERNING_TRIADS[Math.floor(rng() * KERNING_TRIADS.length)];
      const [kL, kM, kR] = triad;
      const gap = 18 + Math.round(rng() * 10);
      const totalW = GLYPHS[kL].w + GLYPHS[kM].w + GLYPHS[kR].w + gap * 2;
      const xShift = Math.round((rng() - 0.5) * 14);
      const xL = 160 - totalW / 2 + xShift;
      const xR = xL + totalW - GLYPHS[kR].w;
      const eL = GLYPH_EDGES[kL];
      const eM = GLYPH_EDGES[kM];
      const eR = GLYPH_EDGES[kR];
      // Solve gap(L,M) === gap(M,R) using mean optical edge profiles
      const targetXM = (xL + eL.r + xR + eR.l - eM.l - eM.r) / 2;
      const startOffset = Number(nonZeroOffset(rng, 8, 19).toFixed(2));
      return {
        type, unit: 'px', decimals: 1, min: -32, max: 32, step: 0.4, fineStep: 0.1,
        pxPerUnit: 4.4, startOffset, triad, xL, xR, targetXM, yTop: 90
      };
    }
    // balance: torque equilibrium of two distinct solid masses on a flat beam
    const leftMass = 14 + Math.round(rng() * 16);  // radius or side weight
    const ratio = 1.45 + rng() * 0.95;
    const flip = rng() < 0.5;
    const w1 = Math.min(58, flip ? Math.round(leftMass * ratio) : leftMass);
    const w2 = Math.min(58, flip ? leftMass : Math.round(leftMass * ratio));
    const minX1 = Math.ceil(42 + w1 / 2 + 4);
    const maxX2 = Math.floor(278 - w2 / 2 - 4);
    const x1 = Math.max(minX1, 76 + Math.round(rng() * 24));
    const x2 = Math.min(maxX2, 244 - Math.round(rng() * 24));
    const leftIsCircle = flip;
    const rightIsCircle = !flip;
    const area1 = leftIsCircle ? (Math.PI / 4) * w1 * w1 : w1 * w1;
    const area2 = rightIsCircle ? (Math.PI / 4) * w2 * w2 : w2 * w2;
    const targetFulcrum = (area1 * x1 + area2 * x2) / (area1 + area2);
    const startOffset = Number(nonZeroOffset(rng, 10, 26).toFixed(2));
    return {
      type: 'balance', unit: 'px', decimals: 1, min: -38, max: 38, step: 0.4, fineStep: 0.1,
      pxPerUnit: 4.0, startOffset, x1, x2, w1, w2, targetFulcrum, beamY: 136,
      leftIsCircle, rightIsCircle
    };
  }

  function generateDailyTasks(dateKey) {
    const rng = mulberry32(hashSeed('align-dial:' + dateKey));
    const order = [...TASK_TYPES];
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    return order.map(type => createTask(type, rng));
  }

  // ---------- Audio & Haptic Detents (user gesture only, zero silent loops) ----------
  let audioCtx = null;
  let lastDetentBucket = 0;

  function triggerDetent(value, step) {
    const bucket = Math.round(value / (step * 2));
    if (bucket === lastDetentBucket) return;
    lastDetentBucket = bucket;
    if (state.prefs.haptic && typeof navigator.vibrate === 'function') {
      try { navigator.vibrate(3); } catch { /* ignore */ }
    }
    if (state.prefs.sound) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        if (!audioCtx) audioCtx = new AC();
        if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
        const now = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(1150, now);
        osc.frequency.exponentialRampToValueAtTime(420, now + 0.008);
        gain.gain.setValueAtTime(0.035, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.012);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.014);
      } catch { /* ignore audio errors */ }
    }
  }

  // ---------- DOM Refs ----------
  const el = {
    version: document.getElementById('version'),
    langSelect: document.getElementById('language'),
    helpBtn: document.getElementById('help'),
    helpDialog: document.getElementById('helpDialog'),
    modeDailyBtn: document.getElementById('modeDailyBtn'),
    modePracticeBtn: document.getElementById('modePracticeBtn'),
    progressPips: document.getElementById('progressPips'),
    shareBtn: document.getElementById('shareBtn'),
    playView: document.getElementById('playView'),
    resultsView: document.getElementById('resultsView'),
    practiceFilters: document.getElementById('practiceFilters'),
    taskCounter: document.getElementById('taskCounter'),
    taskTitle: document.getElementById('taskTitle'),
    stageSvg: document.getElementById('stageSvg'),
    feedbackStrip: document.getElementById('feedbackStrip'),
    feedbackTier: document.getElementById('feedbackTier'),
    feedbackError: document.getElementById('feedbackError'),
    feedbackScore: document.getElementById('feedbackScore'),
    fineBtn: document.getElementById('fineBtn'),
    nudgeLeft: document.getElementById('nudgeLeft'),
    nudgeRight: document.getElementById('nudgeRight'),
    dialTrack: document.getElementById('dialTrack'),
    dialScale: document.getElementById('dialScale'),
    actionBtn: document.getElementById('actionBtn'),
    resultsDate: document.getElementById('resultsDate'),
    resultsAvg: document.getElementById('resultsAvg'),
    resultsStreak: document.getElementById('resultsStreak'),
    breakdownList: document.getElementById('breakdownList'),
    curveStats: document.getElementById('curveStats'),
    curveWrap: document.getElementById('curveWrap'),
    posterCanvas: document.getElementById('posterCanvas'),
    copySummaryBtn: document.getElementById('copySummaryBtn'),
    shareResultBtn: document.getElementById('shareResultBtn'),
    downloadPosterBtn: document.getElementById('downloadPosterBtn'),
    goPracticeBtn: document.getElementById('goPracticeBtn'),
    toast: document.getElementById('toast'),
    errorBanner: document.getElementById('errorBanner'),
    errorReloadBtn: document.getElementById('errorReloadBtn'),
    errorResetBtn: document.getElementById('errorResetBtn'),
    prefSound: document.getElementById('prefSound'),
    prefHaptic: document.getElementById('prefHaptic'),
    prefFine: document.getElementById('prefFine'),
    resetDataBtn: document.getElementById('resetDataBtn'),
    undoResetBtn: document.getElementById('undoResetBtn')
  };

  // ---------- App State ----------
  const state = loadState();
  let todayKey = localDateKey();
  let dailyTasks = generateDailyTasks(todayKey);
  let mode = 'daily'; // 'daily' | 'practice'
  let practiceFilter = state.practice.lastType || 'all';
  let currentTask = null;
  let currentTaskIndex = 0;
  let dialValue = 0;
  let revealed = false;
  let lastResult = null;
  let fineMode = Boolean(state.prefs.fine);
  let undoSnapshot = null;
  let resetArmedTimer = null;
  let toastTimer = null;

  // Inertia physics state
  let inertiaRaf = 0;
  let dialScaleGroup = null;
  let dragging = false;
  let activePointerId = null;
  let lastPointerX = 0;
  let lastPointerTime = 0;
  let velocity = 0; // units per ms

  function currentLang() {
    const lang = document.documentElement.lang;
    return Object.prototype.hasOwnProperty.call(messages, lang) ? lang : 'en';
  }

  function t(key) {
    const pack = messages[currentLang()] || messages.en;
    return pack[key] || messages.en[key] || key;
  }

  function syncInRoundFlag() {
    const entry = state.daily[todayKey];
    window.__alignDialInRound = mode === 'daily' && Boolean(entry && entry.items.length < DAILY_COUNT);
  }

  // ---------- Localization ----------
  function populateLanguages() {
    el.langSelect.replaceChildren();
    const autoOpt = document.createElement('option');
    autoOpt.value = '';
    autoOpt.textContent = t('auto');
    el.langSelect.appendChild(autoOpt);
    for (const [code, pack] of Object.entries(messages)) {
      const opt = document.createElement('option');
      opt.value = code;
      opt.textContent = pack.name;
      el.langSelect.appendChild(opt);
    }
    el.langSelect.value = state.lang || '';
  }

  function resolveInitialLang() {
    try {
      const params = new URLSearchParams(location.search);
      const urlLang = matchLanguage(params.get('lang') || '');
      if (urlLang) return urlLang;
    } catch { /* ignore */ }
    if (state.lang) return state.lang;
    const langs = Array.isArray(navigator.languages) ? navigator.languages : [];
    return detectLanguage(langs, navigator.language || 'en');
  }

  function applyLanguage(lang) {
    const resolved = Object.prototype.hasOwnProperty.call(messages, lang) ? lang : 'en';
    document.documentElement.lang = resolved;
    document.documentElement.dir = resolved === 'ar' ? 'rtl' : 'ltr';
    document.title = t('appTitle');
    el.version.textContent = VERSION_LABEL;
    for (const node of document.querySelectorAll('[data-text]')) {
      const key = node.dataset.text;
      if (key) node.textContent = t(key);
    }
    el.langSelect.setAttribute('aria-label', t('language'));
    el.helpBtn.setAttribute('aria-label', t('help'));
    el.shareBtn.setAttribute('aria-label', t('share'));
    const autoOpt = el.langSelect.querySelector('option[value=""]');
    if (autoOpt) autoOpt.textContent = t('auto');
    updateFineButton();
    updatePlayChrome();
    if (!el.resultsView.hidden) renderResults();
  }

  // ---------- Toast (R098 Top Layer via Popover API with hidden fallback) ----------
  function hideToast() {
    try {
      if (typeof el.toast.hidePopover === 'function' && el.toast.matches(':popover-open')) {
        el.toast.hidePopover();
      }
    } catch { /* ignore */ }
    el.toast.hidden = true;
  }

  function showToast(message) {
    clearTimeout(toastTimer);
    el.toast.textContent = message;
    el.toast.hidden = false;
    try {
      if (typeof el.toast.showPopover === 'function') {
        if (!el.toast.matches(':popover-open')) el.toast.showPopover();
      }
    } catch { /* fallback to fixed positioning */ }
    toastTimer = setTimeout(hideToast, 1800);
  }

  // ---------- Build Vernier Dial Scale ----------
  function buildDialScale() {
    el.dialScale.replaceChildren();
    // Subtle center baseline rule
    el.dialScale.appendChild(svgEl('line', {
      x1: 0, y1: 50, x2: 600, y2: 50,
      stroke: '#c9c4b8', 'stroke-width': 1
    }));
    const grp = svgEl('g');
    const stepPx = 10;
    for (let i = -80; i <= 80; i++) {
      const x = 300 + i * stepPx;
      const isMajor = i % 10 === 0;
      const isMid = i % 5 === 0 && !isMajor;
      const h = isMajor ? 26 : isMid ? 17 : 10;
      grp.appendChild(svgEl('line', {
        x1: x, y1: 49 - h, x2: x, y2: 49,
        stroke: isMajor ? '#2c2a26' : isMid ? '#67635b' : '#a8a397',
        'stroke-width': isMajor ? 1.8 : 1.1,
        'stroke-linecap': 'round'
      }));
    }
    el.dialScale.appendChild(grp);
    dialScaleGroup = grp;
  }

  function updateDialVisual() {
    if (!dialScaleGroup || !currentTask) return;
    // 1:1 positive displacement so the vernier ticks follow the thumb directly
    const rawShift = dialValue * currentTask.pxPerUnit;
    // Modulo 100px keeps the infinite vernier drum seamlessly textured across all ranges
    const wrapped = ((rawShift % 100) + 100) % 100 - 50;
    dialScaleGroup.setAttribute('transform', `translate(${wrapped.toFixed(2)}, 0)`);
    el.dialTrack.setAttribute('aria-valuemin', String(currentTask.min));
    el.dialTrack.setAttribute('aria-valuemax', String(currentTask.max));
    el.dialTrack.setAttribute('aria-valuenow', dialValue.toFixed(currentTask.decimals));
  }

  // ---------- Stage Rendering ----------
  function renderStage() {
    const task = currentTask;
    if (!task) return;
    el.stageSvg.replaceChildren();
    const error = task.startOffset + dialValue;

    // Quiet paper registration border ticks at far corners (do not spoil center)
    const cornerLen = 7;
    const corners = [
      [14, 14, 1, 1], [306, 14, -1, 1],
      [14, 226, 1, -1], [306, 226, -1, -1]
    ];
    for (const [cx, cy, dx, dy] of corners) {
      el.stageSvg.appendChild(svgEl('path', {
        d: `M ${cx} ${cy + dy * cornerLen} L ${cx} ${cy} L ${cx + dx * cornerLen} ${cy}`,
        fill: 'none', stroke: '#cbc6ba', 'stroke-width': 1
      }));
    }

    if (task.type === 'center') {
      const { cx, cy, radius, rad } = task;
      // Outer reference ring
      el.stageSvg.appendChild(svgEl('circle', {
        cx, cy, r: radius, fill: 'none', stroke: '#1e1d1b', 'stroke-width': 1.8
      }));
      // Tiny outer compass marks outside ring (no internal crosshair)
      for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        el.stageSvg.appendChild(svgEl('line', {
          x1: cx + Math.cos(a) * (radius + 6),
          y1: cy + Math.sin(a) * (radius + 6),
          x2: cx + Math.cos(a) * (radius + 14),
          y2: cy + Math.sin(a) * (radius + 14),
          stroke: '#b6b1a5', 'stroke-width': 1.2
        }));
      }
      if (revealed) {
        // Subtle dashed axis + true center ring
        el.stageSvg.appendChild(svgEl('line', {
          x1: cx - Math.cos(rad) * radius, y1: cy - Math.sin(rad) * radius,
          x2: cx + Math.cos(rad) * radius, y2: cy + Math.sin(rad) * radius,
          stroke: '#c9c4b8', 'stroke-width': 1, 'stroke-dasharray': '3 3'
        }));
        el.stageSvg.appendChild(svgEl('circle', {
          cx, cy, r: 6.5, fill: 'none', stroke: '#266043', 'stroke-width': 1.8, 'stroke-dasharray': '2 2'
        }));
        el.stageSvg.appendChild(svgEl('circle', {
          cx, cy, r: 1.8, fill: '#266043'
        }));
      }
      const dx = cx + Math.cos(rad) * error;
      const dy = cy + Math.sin(rad) * error;
      if (revealed && Math.abs(error) > 0.5) {
        el.stageSvg.appendChild(svgEl('line', {
          x1: cx, y1: cy, x2: dx, y2: dy,
          stroke: '#c44a39', 'stroke-width': 1.5
        }));
      }
      el.stageSvg.appendChild(svgEl('circle', {
        cx: dx, cy: dy, r: 5.5, fill: '#1e1d1b'
      }));
    } else if (task.type === 'horizon') {
      const { cx, cy, barHalf, monolithX, blockW, blockH, sunX, sunR } = task;
      if (revealed) {
        el.stageSvg.appendChild(svgEl('line', {
          x1: cx - barHalf - 22, y1: cy, x2: cx + barHalf + 22, y2: cy,
          stroke: '#266043', 'stroke-width': 1.4, 'stroke-dasharray': '4 3'
        }));
      }
      const grp = svgEl('g', {
        transform: `rotate(${error.toFixed(3)} ${cx} ${cy})`
      });
      // Main datum horizon bar
      grp.appendChild(svgEl('line', {
        x1: cx - barHalf, y1: cy, x2: cx + barHalf, y2: cy,
        stroke: '#1e1d1b', 'stroke-width': 2.6, 'stroke-linecap': 'round'
      }));
      // End caps
      grp.appendChild(svgEl('line', {
        x1: cx - barHalf, y1: cy - 5, x2: cx - barHalf, y2: cy + 5,
        stroke: '#1e1d1b', 'stroke-width': 1.4
      }));
      grp.appendChild(svgEl('line', {
        x1: cx + barHalf, y1: cy - 5, x2: cx + barHalf, y2: cy + 5,
        stroke: '#1e1d1b', 'stroke-width': 1.4
      }));
      // Minimalist Swiss silhouette monolith + sun resting on the line
      grp.appendChild(svgEl('rect', {
        x: cx + monolithX - blockW / 2, y: cy - blockH,
        width: blockW, height: blockH, rx: 1, fill: '#2c4a3e'
      }));
      grp.appendChild(svgEl('circle', {
        cx: cx + sunX, cy: cy - sunR - 14, r: sunR,
        fill: '#1e1d1b'
      }));
      el.stageSvg.appendChild(grp);
    } else if (task.type === 'spacing') {
      const { xA, xC, cy, styleVariant } = task;
      const mid = (xA + xC) / 2;
      const xB = mid + error;
      // Top/bottom faint guide rule
      el.stageSvg.appendChild(svgEl('line', {
        x1: xA - 18, y1: cy + 44, x2: xC + 18, y2: cy + 44,
        stroke: '#d4d0c5', 'stroke-width': 1
      }));
      if (revealed) {
        // True midpoint tick
        el.stageSvg.appendChild(svgEl('line', {
          x1: mid, y1: cy - 42, x2: mid, y2: cy + 42,
          stroke: '#266043', 'stroke-width': 1.5, 'stroke-dasharray': '3 3'
        }));
        if (Math.abs(error) > 0.5) {
          el.stageSvg.appendChild(svgEl('line', {
            x1: mid, y1: cy + 44, x2: xB, y2: cy + 44,
            stroke: '#c44a39', 'stroke-width': 2
          }));
        }
      }
      if (styleVariant === 'dots') {
        el.stageSvg.appendChild(svgEl('circle', { cx: xA, cy, r: 10.5, fill: '#1e1d1b' }));
        el.stageSvg.appendChild(svgEl('circle', { cx: xB, cy, r: 10.5, fill: '#2c4a3e' }));
        el.stageSvg.appendChild(svgEl('circle', { cx: xC, cy, r: 10.5, fill: '#1e1d1b' }));
      } else {
        el.stageSvg.appendChild(svgEl('rect', { x: xA - 2.5, y: cy - 28, width: 5, height: 56, rx: 1, fill: '#1e1d1b' }));
        el.stageSvg.appendChild(svgEl('rect', { x: xB - 2.5, y: cy - 28, width: 5, height: 56, rx: 1, fill: '#2c4a3e' }));
        el.stageSvg.appendChild(svgEl('rect', { x: xC - 2.5, y: cy - 28, width: 5, height: 56, rx: 1, fill: '#1e1d1b' }));
      }
    } else if (task.type === 'kerning') {
      const { triad, xL, xR, targetXM, yTop } = task;
      const [kL, kM, kR] = triad;
      const xM = targetXM + error;
      // Quiet typographic baseline
      el.stageSvg.appendChild(svgEl('line', {
        x1: 32, y1: yTop + GLYPH_H, x2: 288, y2: yTop + GLYPH_H,
        stroke: '#d4d0c5', 'stroke-width': 1
      }));
      if (revealed) {
        const ghost = renderGlyph(kM, targetXM, yTop, '#266043');
        ghost.setAttribute('opacity', '0.35');
        el.stageSvg.appendChild(ghost);
      }
      el.stageSvg.appendChild(renderGlyph(kL, xL, yTop, '#1e1d1b'));
      el.stageSvg.appendChild(renderGlyph(kM, xM, yTop, '#2c4a3e'));
      el.stageSvg.appendChild(renderGlyph(kR, xR, yTop, '#1e1d1b'));
    } else if (task.type === 'balance') {
      const { x1, x2, w1, w2, targetFulcrum, beamY, leftIsCircle, rightIsCircle } = task;
      const fx = targetFulcrum + error;
      // Masses sitting directly on the beam
      if (leftIsCircle) {
        el.stageSvg.appendChild(svgEl('circle', {
          cx: x1, cy: beamY - w1 / 2 - 2, r: w1 / 2, fill: '#1e1d1b'
        }));
      } else {
        el.stageSvg.appendChild(svgEl('rect', {
          x: x1 - w1 / 2, y: beamY - w1 - 2, width: w1, height: w1, rx: 1.5, fill: '#1e1d1b'
        }));
      }
      if (rightIsCircle) {
        el.stageSvg.appendChild(svgEl('circle', {
          cx: x2, cy: beamY - w2 / 2 - 2, r: w2 / 2, fill: '#1e1d1b'
        }));
      } else {
        el.stageSvg.appendChild(svgEl('rect', {
          x: x2 - w2 / 2, y: beamY - w2 - 2, width: w2, height: w2, rx: 1.5, fill: '#1e1d1b'
        }));
      }
      // Thin architectural balance beam
      el.stageSvg.appendChild(svgEl('line', {
        x1: 42, y1: beamY, x2: 278, y2: beamY,
        stroke: '#1e1d1b', 'stroke-width': 3.2, 'stroke-linecap': 'round'
      }));
      if (revealed) {
        // True center-of-mass triangle in pine green
        el.stageSvg.appendChild(svgEl('polygon', {
          points: `${targetFulcrum},${beamY + 2} ${targetFulcrum - 8},${beamY + 20} ${targetFulcrum + 8},${beamY + 20}`,
          fill: 'none', stroke: '#266043', 'stroke-width': 1.8, 'stroke-dasharray': '3 2'
        }));
        if (Math.abs(error) > 0.5) {
          el.stageSvg.appendChild(svgEl('line', {
            x1: targetFulcrum, y1: beamY + 28, x2: fx, y2: beamY + 28,
            stroke: '#c44a39', 'stroke-width': 2
          }));
        }
      }
      // User's movable fulcrum triangle
      el.stageSvg.appendChild(svgEl('polygon', {
        points: `${fx},${beamY + 2} ${fx - 9},${beamY + 21} ${fx + 9},${beamY + 21}`,
        fill: '#2c4a3e'
      }));
    }

    updateDialVisual();
  }

  // ---------- Dial Value Manipulation ----------
  function setDialValue(nextVal, notifyDetent = false) {
    if (!currentTask || revealed) return;
    const clamped = clamp(nextVal, currentTask.min, currentTask.max);
    if (clamped === dialValue) return;
    dialValue = clamped;
    if (notifyDetent) triggerDetent(dialValue, fineMode ? currentTask.fineStep : currentTask.step);
    renderStage();
  }

  function stopInertia() {
    if (inertiaRaf) {
      cancelAnimationFrame(inertiaRaf);
      inertiaRaf = 0;
    }
    velocity = 0;
  }

  function stepDial(dir, isFineOverride = false) {
    if (!currentTask || revealed) return;
    stopInertia();
    const isFine = fineMode || Boolean(isFineOverride);
    const delta = isFine ? currentTask.fineStep : currentTask.step;
    setDialValue(dialValue + dir * delta, true);
  }

  function startInertia() {
    if (prefersReducedMotion() || Math.abs(velocity) < 0.002) {
      velocity = 0;
      return;
    }
    let last = performance.now();
    const tick = now => {
      if (dragging || revealed || !currentTask) {
        inertiaRaf = 0;
        return;
      }
      const dt = Math.min(48, now - last);
      last = now;
      const next = dialValue + velocity * dt;
      if (next <= currentTask.min || next >= currentTask.max) {
        setDialValue(next, false);
        velocity = 0;
        inertiaRaf = 0;
        return;
      }
      setDialValue(next, true);
      velocity *= Math.pow(0.0012, dt / 1000);
      if (Math.abs(velocity) < 0.0018) {
        velocity = 0;
        inertiaRaf = 0;
        return;
      }
      inertiaRaf = requestAnimationFrame(tick);
    };
    inertiaRaf = requestAnimationFrame(tick);
  }

  // ---------- Play Chrome & Progress Pips ----------
  function updateFineButton() {
    el.fineBtn.setAttribute('aria-pressed', String(fineMode));
    el.fineBtn.textContent = fineMode ? t('fineOn') : t('stdOn');
  }

  function updatePips() {
    el.progressPips.replaceChildren();
    if (mode !== 'daily') {
      const stat = document.createElement('span');
      stat.className = 'num-tab';
      stat.style.fontSize = '0.78rem';
      stat.style.color = 'var(--ink-muted)';
      const avg = state.practice.count ? Math.round(state.practice.sumScore / state.practice.count) : '—';
      stat.textContent = `${t('practiceStat')} ${state.practice.count} · ${avg}`;
      el.progressPips.appendChild(stat);
      return;
    }
    const entry = state.daily[todayKey];
    const items = entry ? entry.items : [];
    for (let i = 0; i < DAILY_COUNT; i++) {
      const pip = document.createElement('span');
      pip.className = 'pip';
      if (i < items.length) {
        pip.classList.add(tierForScore(items[i].score).pip);
      } else if (i === items.length && !revealed) {
        pip.classList.add('current');
      }
      el.progressPips.appendChild(pip);
    }
  }

  function updatePlayChrome() {
    const isDaily = mode === 'daily';
    el.modeDailyBtn.classList.toggle('active', isDaily);
    el.modeDailyBtn.setAttribute('aria-selected', String(isDaily));
    el.modePracticeBtn.classList.toggle('active', !isDaily);
    el.modePracticeBtn.setAttribute('aria-selected', String(!isDaily));
    el.practiceFilters.hidden = isDaily;

    for (const chip of el.practiceFilters.querySelectorAll('.filter-chip')) {
      chip.classList.toggle('active', chip.dataset.filter === practiceFilter);
    }

    if (currentTask) {
      el.taskCounter.textContent = isDaily
        ? `${String(currentTaskIndex + 1).padStart(2, '0')} / ${String(DAILY_COUNT).padStart(2, '0')}`
        : `#${String(state.practice.count + (revealed ? 0 : 1)).padStart(2, '0')}`;
      el.taskTitle.textContent = t(taskLabelKey(currentTask.type));
    }

    el.dialTrack.classList.toggle('locked', revealed);
    el.feedbackStrip.classList.toggle('revealed', revealed);
    if (revealed && lastResult) {
      const tier = tierForScore(lastResult.score);
      el.feedbackTier.textContent = t(tier.key);
      el.feedbackTier.className = 'tier-badge ' + tier.cls;
      el.feedbackError.textContent = formatSigned(lastResult.error, currentTask.unit, currentTask.decimals);
      el.feedbackScore.textContent = `${lastResult.score} / 100`;
    } else {
      el.feedbackTier.textContent = '';
      el.feedbackTier.className = 'tier-badge';
      el.feedbackError.textContent = '';
      el.feedbackScore.textContent = '';
    }

    if (!revealed) {
      el.actionBtn.textContent = t('lockIn');
    } else if (!isDaily) {
      el.actionBtn.textContent = t('nextPractice');
    } else if (currentTaskIndex >= DAILY_COUNT - 1) {
      el.actionBtn.textContent = t('viewResults');
    } else {
      el.actionBtn.textContent = t('nextTask');
    }

    updatePips();
    syncInRoundFlag();
  }

  // ---------- Flow Actions ----------
  function ensureTodayFresh() {
    const nowKey = localDateKey();
    if (nowKey !== todayKey) {
      todayKey = nowKey;
      dailyTasks = generateDailyTasks(todayKey);
    }
  }

  function loadDailyQuestion() {
    ensureTodayFresh();
    const entry = state.daily[todayKey];
    const done = entry ? entry.items.length : 0;
    if (done >= DAILY_COUNT) {
      el.playView.hidden = true;
      el.resultsView.hidden = false;
      renderResults();
      updatePips();
      syncInRoundFlag();
      return;
    }
    el.resultsView.hidden = true;
    el.playView.hidden = false;
    stopInertia();
    currentTaskIndex = done;
    currentTask = dailyTasks[currentTaskIndex];
    dialValue = 0;
    revealed = false;
    lastResult = null;
    lastDetentBucket = 0;
    updatePlayChrome();
    renderStage();
  }

  function loadPracticeQuestion() {
    el.resultsView.hidden = true;
    el.playView.hidden = false;
    stopInertia();
    const chosenType = practiceFilter === 'all'
      ? TASK_TYPES[Math.floor(Math.random() * TASK_TYPES.length)]
      : practiceFilter;
    currentTask = createTask(chosenType, Math.random);
    dialValue = 0;
    revealed = false;
    lastResult = null;
    lastDetentBucket = 0;
    updatePlayChrome();
    renderStage();
  }

  function lockIn() {
    if (!currentTask || revealed) return;
    stopInertia();
    const error = Number((currentTask.startOffset + dialValue).toFixed(currentTask.decimals));
    const score = scoreForError(Math.abs(error), currentTask.unit);
    lastResult = { type: currentTask.type, error, unit: currentTask.unit, score, lockedValue: Number(dialValue.toFixed(2)) };
    revealed = true;

    if (mode === 'daily') {
      ensureTodayFresh();
      if (!state.daily[todayKey]) {
        state.daily[todayKey] = { seed: todayKey, items: [], avgScore: 0, completedAt: null };
      }
      const entry = state.daily[todayKey];
      if (entry.items.length < DAILY_COUNT) {
        entry.items.push(lastResult);
        entry.avgScore = Number((entry.items.reduce((s, it) => s + it.score, 0) / entry.items.length).toFixed(1));
        if (entry.items.length === DAILY_COUNT) {
          entry.completedAt = new Date().toISOString();
        }
        saveState();
      }
    } else {
      state.practice.count += 1;
      state.practice.sumScore += score;
      if (score > state.practice.best) state.practice.best = score;
      saveState();
    }

    updatePlayChrome();
    renderStage();
  }

  function advance() {
    if (!revealed) {
      lockIn();
      return;
    }
    if (mode === 'daily') {
      loadDailyQuestion();
    } else {
      loadPracticeQuestion();
    }
  }

  // ---------- Streak & 30-Day Sparkline ----------
  function computeStreak() {
    let streak = 0;
    let cursor = todayKey;
    // Allow streak to continue if yesterday was completed and today is still open
    if (!state.daily[cursor]?.completedAt) {
      const yKey = shiftDateKey(cursor, -1);
      if (state.daily[yKey]?.completedAt) cursor = yKey;
      else return 0;
    }
    while (state.daily[cursor]?.completedAt) {
      streak += 1;
      cursor = shiftDateKey(cursor, -1);
    }
    return streak;
  }

  function getLast30DaysSeries() {
    const out = [];
    for (let i = 29; i >= 0; i--) {
      const key = shiftDateKey(todayKey, -i);
      const entry = state.daily[key];
      out.push({
        key,
        score: entry?.completedAt ? entry.avgScore : null
      });
    }
    return out;
  }

  function renderCurveSvg(series) {
    el.curveWrap.replaceChildren();
    const played = series.filter(p => p.score !== null);
    if (!played.length) {
      const empty = document.createElement('span');
      empty.className = 'curve-empty';
      empty.textContent = t('curveEmpty');
      el.curveWrap.appendChild(empty);
      el.curveStats.textContent = '';
      return;
    }
    const avg = (played.reduce((s, p) => s + p.score, 0) / played.length).toFixed(1);
    const best = Math.max(...played.map(p => p.score)).toFixed(0);
    el.curveStats.textContent = `${played.length}/30 · Avg ${avg} · Best ${best}`;

    const W = 360;
    const H = 82;
    const padX = 12;
    const padY = 12;
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', height: '82', role: 'img', 'aria-label': t('curveTitle') });
    // Target 90 hairline
    const y90 = padY + (1 - 90 / 100) * (H - padY * 2);
    svg.appendChild(svgEl('line', {
      x1: padX, y1: y90, x2: W - padX, y2: y90,
      stroke: '#c9c4b8', 'stroke-width': 1, 'stroke-dasharray': '3 3'
    }));
    const pts = [];
    series.forEach((p, i) => {
      if (p.score === null) return;
      const x = padX + (i / 29) * (W - padX * 2);
      const y = padY + (1 - clamp(p.score, 0, 100) / 100) * (H - padY * 2);
      pts.push([x, y, p.score, p.key]);
    });
    if (pts.length > 1) {
      const d = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
      svg.appendChild(svgEl('path', {
        d, fill: 'none', stroke: '#2c4a3e', 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round'
      }));
    }
    for (const [x, y, sc, key] of pts) {
      svg.appendChild(svgEl('circle', {
        cx: x.toFixed(1), cy: y.toFixed(1),
        r: key === todayKey ? 4.2 : 2.8,
        fill: key === todayKey ? '#c44a39' : '#2c4a3e'
      }));
    }
    el.curveWrap.appendChild(svg);
  }

  // ---------- Swiss Editorial Poster Generator (1080×1350 PNG) ----------
  function renderPosterCanvas(entry, streak, series) {
    const canvas = el.posterCanvas;
    if (!canvas || !canvas.getContext) return;
    const ctx = canvas.getContext('2d');
    const W = 1080;
    const H = 1350;
    const mono = 'ui-monospace, "Cascadia Mono", "SF Mono", "Menlo", monospace';
    const sans = '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang TC", "Noto Sans TC", sans-serif';

    ctx.fillStyle = '#f4f2ec';
    ctx.fillRect(0, 0, W, H);

    // Architectural frame
    ctx.strokeStyle = '#cbc6ba';
    ctx.lineWidth = 2;
    ctx.strokeRect(56, 56, W - 112, H - 112);

    // Header band
    ctx.fillStyle = '#1e1d1b';
    ctx.font = `700 44px ${sans}`;
    ctx.fillText('ALIGN DIAL', 96, 140);

    // Vermilion Swiss registration dot
    ctx.fillStyle = '#c44a39';
    ctx.beginPath();
    ctx.arc(W - 114, 124, 14, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#5f5c55';
    ctx.font = `500 28px ${mono}`;
    ctx.fillText(`${entry.seed}  ·  ${t('dailyDoneTitle')}`, 96, 190);

    ctx.strokeStyle = '#d4d0c5';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(96, 224);
    ctx.lineTo(W - 96, 224);
    ctx.stroke();

    // Hero score
    ctx.fillStyle = '#5f5c55';
    ctx.font = `600 24px ${sans}`;
    ctx.fillText(t('scoreLabel').toUpperCase(), 96, 290);

    ctx.fillStyle = '#1e1d1b';
    ctx.font = `700 184px ${mono}`;
    const scoreStr = entry.avgScore.toFixed(1);
    const scoreWidth = ctx.measureText(scoreStr).width;
    ctx.fillText(scoreStr, 90, 456);

    ctx.fillStyle = '#5f5c55';
    ctx.font = `500 46px ${mono}`;
    ctx.fillText('/ 100', Math.min(W - 230, 90 + scoreWidth + 16), 452);

    // Streak badge right (right-aligned to inner frame margin)
    ctx.textAlign = 'right';
    ctx.fillStyle = '#5f5c55';
    ctx.font = `600 22px ${sans}`;
    ctx.fillText(t('streakLabel').toUpperCase(), W - 96, 290);
    ctx.fillStyle = '#2c4a3e';
    ctx.font = `700 72px ${mono}`;
    ctx.fillText(`${streak}${t('daysUnit')}`, W - 96, 368);
    ctx.textAlign = 'left';

    ctx.strokeStyle = '#d4d0c5';
    ctx.beginPath();
    ctx.moveTo(96, 514);
    ctx.lineTo(W - 96, 514);
    ctx.stroke();

    // 5 task rows
    let y = 588;
    const barX = 430;
    const barW = 300;
    for (const item of entry.items) {
      ctx.fillStyle = '#1e1d1b';
      ctx.font = `600 32px ${sans}`;
      ctx.fillText(t(taskLabelKey(item.type)), 96, y, barX - 116);

      ctx.fillStyle = '#e4e0d6';
      ctx.fillRect(barX, y - 22, barW, 18);

      const tier = tierForScore(item.score);
      ctx.fillStyle = tier.cls === 'ok' ? '#266043' : tier.cls === 'warn' ? '#8c6222' : '#c44a39';
      ctx.fillRect(barX, y - 22, Math.max(4, (item.score / 100) * barW), 18);

      ctx.fillStyle = '#5f5c55';
      ctx.font = `500 28px ${mono}`;
      const decimals = item.unit === '°' ? 2 : 1;
      ctx.textAlign = 'right';
      ctx.fillText(formatSigned(item.error, item.unit, decimals), W - 180, y);

      ctx.fillStyle = '#1e1d1b';
      ctx.font = `700 32px ${mono}`;
      ctx.fillText(String(item.score), W - 96, y);
      ctx.textAlign = 'left';

      y += 74;
    }

    // Mini 30-day trend curve
    const gx = 96;
    const gy = 980;
    const gw = W - 192;
    const gh = 180;
    ctx.fillStyle = '#eae7df';
    ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = '#d4d0c5';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(gx, gy, gw, gh);

    ctx.fillStyle = '#5f5c55';
    ctx.font = `600 22px ${sans}`;
    ctx.fillText(t('curveTitle'), gx + 20, gy + 36);

    const pts = [];
    series.forEach((p, idx) => {
      if (p.score === null) return;
      const px = gx + 28 + (idx / 29) * (gw - 56);
      const py = gy + 58 + (1 - clamp(p.score, 0, 100) / 100) * (gh - 82);
      pts.push([px, py, p.key]);
    });
    if (pts.length > 1) {
      ctx.strokeStyle = '#2c4a3e';
      ctx.lineWidth = 4;
      ctx.beginPath();
      pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.stroke();
    }
    for (const [px, py, key] of pts) {
      ctx.fillStyle = key === todayKey ? '#c44a39' : '#2c4a3e';
      ctx.beginPath();
      ctx.arc(px, py, key === todayKey ? 7 : 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Footer
    ctx.strokeStyle = '#d4d0c5';
    ctx.beginPath();
    ctx.moveTo(96, 1212);
    ctx.lineTo(W - 96, 1212);
    ctx.stroke();

    ctx.fillStyle = '#5f5c55';
    ctx.font = `500 24px ${mono}`;
    ctx.fillText(`${VERSION_LABEL}  ·  by TaiOne`, 96, 1258);
    ctx.textAlign = 'right';
    ctx.fillText('peterkuo.github.io/align-dial/', W - 96, 1258);
    ctx.textAlign = 'left';
  }

  function renderResults() {
    const entry = state.daily[todayKey];
    if (!entry || entry.items.length < DAILY_COUNT) return;
    const streak = computeStreak();
    const series = getLast30DaysSeries();

    el.resultsDate.textContent = `${entry.seed}`;
    el.resultsAvg.textContent = entry.avgScore.toFixed(1);
    el.resultsStreak.textContent = `${streak}${t('daysUnit')}`;

    el.breakdownList.replaceChildren();
    for (const item of entry.items) {
      const row = document.createElement('div');
      row.className = 'breakdown-row';

      const name = document.createElement('span');
      name.textContent = t(taskLabelKey(item.type));

      const track = document.createElement('div');
      track.className = 'row-bar-track';
      const fill = document.createElement('div');
      fill.className = 'row-bar-fill ' + tierForScore(item.score).cls;
      fill.style.width = `${Math.max(4, item.score)}%`;
      track.appendChild(fill);

      const err = document.createElement('span');
      err.className = 'row-err num-tab';
      err.dir = 'ltr';
      err.textContent = formatSigned(item.error, item.unit, item.unit === '°' ? 2 : 1);

      const sc = document.createElement('span');
      sc.className = 'row-score num-tab';
      sc.dir = 'ltr';
      sc.textContent = String(item.score);

      row.append(name, track, err, sc);
      el.breakdownList.appendChild(row);
    }

    renderCurveSvg(series);
    renderPosterCanvas(entry, streak, series);
  }

  // ---------- Sharing & Export ----------
  function buildShareText() {
    const entry = state.daily[todayKey];
    if (entry && entry.items.length >= DAILY_COUNT) {
      const marks = entry.items.map(it => (it.score >= 90 ? '■' : it.score >= 70 ? '▣' : '□')).join('');
      const errs = entry.items.map(it => formatSigned(it.error, it.unit, it.unit === '°' ? 2 : 1)).join(' · ');
      return `Align Dial ${entry.seed} — ${entry.avgScore.toFixed(1)}/100\n${marks}  (${errs})\n${SHARE_URL}`;
    }
    if (mode === 'practice' && state.practice.count > 0) {
      const avg = (state.practice.sumScore / state.practice.count).toFixed(1);
      return `Align Dial · ${t('modePractice')} ${state.practice.count} (${avg}/100)\n${SHARE_URL}`;
    }
    return `Align Dial — ${t('appTitle')}\n${SHARE_URL}`;
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        showToast(t('copiedToast'));
        return true;
      }
    } catch { /* fallback below */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      showToast(ok ? t('copiedToast') : t('copyFailed'));
      return ok;
    } catch {
      showToast(t('copyFailed'));
      return false;
    }
  }

  async function handleShare(withPoster = false) {
    const text = buildShareText();
    const entry = state.daily[todayKey];
    const hasDailyDone = Boolean(entry && entry.items.length >= DAILY_COUNT);
    if (navigator.share) {
      try {
        if (withPoster && hasDailyDone && el.posterCanvas.toBlob) {
          if (el.resultsView.hidden) {
            renderPosterCanvas(entry, computeStreak(), getLast30DaysSeries());
          }
          const blob = await new Promise(resolve => el.posterCanvas.toBlob(resolve, 'image/png'));
          if (blob && typeof File === 'function') {
            const file = new File([blob], `align-dial-${todayKey}.png`, { type: 'image/png' });
            if (navigator.canShare && navigator.canShare({ files: [file] })) {
              await navigator.share({ title: 'Align Dial', text, files: [file] });
              showToast(t('sharedToast'));
              return;
            }
          }
        }
        await navigator.share({ title: 'Align Dial', text });
        showToast(t('sharedToast'));
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    await copyText(text);
  }

  function downloadPosterPng() {
    try {
      const dataUrl = el.posterCanvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.setAttribute('href', dataUrl);
      a.setAttribute('download', `align-dial-${todayKey}.png`);
      document.body.appendChild(a);
      a.click();
      a.remove();
      showToast(t('posterSaved'));
    } catch {
      showToast(t('copyFailed'));
    }
  }

  // ---------- Event Wiring ----------
  el.langSelect.addEventListener('change', () => {
    const chosen = el.langSelect.value;
    state.lang = chosen || null;
    saveState();
    const target = chosen || detectLanguage(navigator.languages || [], navigator.language || 'en');
    applyLanguage(target);
  });

  el.helpBtn.addEventListener('click', () => {
    el.prefSound.checked = state.prefs.sound;
    el.prefHaptic.checked = state.prefs.haptic;
    el.prefFine.checked = state.prefs.fine;
    if (typeof el.helpDialog.showModal === 'function') el.helpDialog.showModal();
    else el.helpDialog.setAttribute('open', '');
  });

  el.modeDailyBtn.addEventListener('click', () => {
    mode = 'daily';
    loadDailyQuestion();
  });

  el.modePracticeBtn.addEventListener('click', () => {
    mode = 'practice';
    loadPracticeQuestion();
  });

  for (const chip of el.practiceFilters.querySelectorAll('.filter-chip')) {
    chip.addEventListener('click', () => {
      practiceFilter = chip.dataset.filter || 'all';
      state.practice.lastType = practiceFilter;
      saveState();
      if (mode === 'practice') loadPracticeQuestion();
    });
  }

  el.shareBtn.addEventListener('click', () => {
    const entry = state.daily[todayKey];
    handleShare(Boolean(entry && entry.items.length >= DAILY_COUNT));
  });
  el.shareResultBtn.addEventListener('click', () => { handleShare(true); });
  el.copySummaryBtn.addEventListener('click', () => { copyText(buildShareText()); });
  el.downloadPosterBtn.addEventListener('click', downloadPosterPng);
  el.goPracticeBtn.addEventListener('click', () => {
    mode = 'practice';
    loadPracticeQuestion();
  });

  el.fineBtn.addEventListener('click', () => {
    fineMode = !fineMode;
    state.prefs.fine = fineMode;
    el.prefFine.checked = fineMode;
    saveState();
    updateFineButton();
  });

  el.nudgeLeft.addEventListener('click', () => stepDial(-1, false));
  el.nudgeRight.addEventListener('click', () => stepDial(1, false));
  el.actionBtn.addEventListener('click', advance);

  // Pointer drag with smooth damped inertia on lower lens-ring dial
  el.dialTrack.addEventListener('pointerdown', e => {
    if (revealed || !currentTask) return;
    stopInertia();
    dragging = true;
    activePointerId = e.pointerId;
    lastPointerX = e.clientX;
    lastPointerTime = performance.now();
    velocity = 0;
    try { el.dialTrack.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  });

  el.dialTrack.addEventListener('pointermove', e => {
    if (!dragging || e.pointerId !== activePointerId || revealed || !currentTask) return;
    const now = performance.now();
    const dx = e.clientX - lastPointerX;
    const dt = Math.max(1, now - lastPointerTime);
    const scale = (fineMode || e.shiftKey) ? 0.25 : 1;
    const deltaUnits = (dx / currentTask.pxPerUnit) * scale;
    velocity = velocity * 0.6 + (deltaUnits / dt) * 0.4;
    lastPointerX = e.clientX;
    lastPointerTime = now;
    setDialValue(dialValue + deltaUnits, true);
  });

  function endDrag(e) {
    if (!dragging || e.pointerId !== activePointerId) return;
    dragging = false;
    activePointerId = null;
    try { el.dialTrack.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
    if (Math.abs(velocity) > 0.002) startInertia();
  }

  el.dialTrack.addEventListener('pointerup', endDrag);
  el.dialTrack.addEventListener('pointercancel', endDrag);

  el.dialTrack.addEventListener('wheel', e => {
    if (revealed || !currentTask) return;
    e.preventDefault();
    const dir = (e.deltaY || e.deltaX) > 0 ? 1 : -1;
    stepDial(dir, e.shiftKey);
  }, { passive: false });

  // Preferences inside Help dialog
  el.prefSound.addEventListener('change', () => {
    state.prefs.sound = el.prefSound.checked;
    saveState();
  });
  el.prefHaptic.addEventListener('change', () => {
    state.prefs.haptic = el.prefHaptic.checked;
    saveState();
  });
  el.prefFine.addEventListener('change', () => {
    state.prefs.fine = el.prefFine.checked;
    fineMode = state.prefs.fine;
    updateFineButton();
    saveState();
  });

  // Two-step guarded Reset with Undo
  el.resetDataBtn.addEventListener('click', () => {
    if (el.resetDataBtn.dataset.armed !== '1') {
      el.resetDataBtn.dataset.armed = '1';
      el.resetDataBtn.textContent = t('resetConfirm');
      clearTimeout(resetArmedTimer);
      resetArmedTimer = setTimeout(() => {
        el.resetDataBtn.dataset.armed = '0';
        el.resetDataBtn.textContent = t('resetData');
      }, 4000);
      return;
    }
    clearTimeout(resetArmedTimer);
    el.resetDataBtn.dataset.armed = '0';
    el.resetDataBtn.textContent = t('resetData');
    undoSnapshot = JSON.stringify(state);
    state.daily = {};
    state.practice = { count: 0, sumScore: 0, best: 0, lastType: 'all' };
    practiceFilter = 'all';
    clearStorage();
    el.undoResetBtn.hidden = false;
    showToast(t('resetDone'));
    if (mode === 'daily') loadDailyQuestion();
    else loadPracticeQuestion();
  });

  el.undoResetBtn.addEventListener('click', () => {
    if (!undoSnapshot) return;
    try {
      const restored = JSON.parse(undoSnapshot);
      state.daily = restored.daily || {};
      state.practice = restored.practice || state.practice;
      practiceFilter = state.practice.lastType || 'all';
      saveState();
    } catch { /* ignore */ }
    undoSnapshot = null;
    el.undoResetBtn.hidden = true;
    if (mode === 'daily') loadDailyQuestion();
    else loadPracticeQuestion();
  });

  // Keyboard navigation
  document.addEventListener('keydown', e => {
    if (el.helpDialog.open) {
      if (e.key === 'Escape') el.helpDialog.close();
      return;
    }
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (e.key === '?') {
      e.preventDefault();
      el.helpBtn.click();
    } else if (e.key === 'ArrowLeft') {
      if (!el.playView.hidden) {
        e.preventDefault();
        stepDial(-1, e.shiftKey);
      }
    } else if (e.key === 'ArrowRight') {
      if (!el.playView.hidden) {
        e.preventDefault();
        stepDial(1, e.shiftKey);
      }
    } else if (e.key === 'f' || e.key === 'F') {
      fineMode = !fineMode;
      state.prefs.fine = fineMode;
      el.prefFine.checked = fineMode;
      saveState();
      updateFineButton();
    } else if ((e.key === 'Enter' || e.key === ' ') && tag !== 'BUTTON' && tag !== 'A') {
      if (!el.playView.hidden) {
        e.preventDefault();
        advance();
      }
    }
  });

  // Global error escape hatch (uses replace to stay strict-offline compliant)
  function showErrorBanner() {
    el.errorBanner.hidden = false;
  }
  window.addEventListener('error', showErrorBanner);
  window.addEventListener('unhandledrejection', showErrorBanner);

  el.errorReloadBtn.addEventListener('click', () => {
    location.replace(location.href);
  });
  el.errorResetBtn.addEventListener('click', () => {
    clearStorage();
    location.replace(location.href);
  });

  // ---------- Boot ----------
  buildDialScale();
  populateLanguages();
  applyLanguage(resolveInitialLang());
  loadDailyQuestion();
})();
