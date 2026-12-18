(() => {
  'use strict';

  /* =========================================================
     1. CONSTANTS, STORAGE & STATE
     ========================================================= */
  const STORAGE_KEYS = {
    USERNAME: 'phyton_username',
    LAST_USERNAME: 'phyton_last_username',
    SETTINGS: 'phyton_settings',
    HIGHSCORES: 'phyton_highscores',
    LEADERBOARD: 'phyton_leaderboard',
    MAXLEVELS: 'phyton_maxlevels'
  };

  const GRID_SIZE = 22;
  const INITIAL_SNAKE_LENGTH = 6;
  const NORMAL_POINTS = 35;
  const GOLD_POINTS = 70;
  const FOOD_TTL_MS = 5000;
  const GOLD_SPAWN_INTERVAL_MS = 45000;
  const MAX_LEVEL = 50;
  const PAUSE_ICON = '❚❚';
  const RESUME_ICON = '▶';

  const DEFAULT_SETTINGS = {
    bgmVolume: 45,
    eatVolume: 80,
    gameOverVolume: 80,
    theme: 'dark',
    speed: 5
  };

  const SPEED_LABELS = {
    1: 'Sangat Lambat',
    2: 'Lambat',
    3: 'Santai',
    4: 'Sedang-',
    5: 'Normal',
    6: 'Sedang+',
    7: 'Cepat',
    8: 'Sangat Cepat',
    9: 'Turbo',
    10: 'Kilat'
  };

  const state = {
    username: '',
    settings: { ...DEFAULT_SETTINGS },
    highScores: { rendah: 0, sedang: 0, sulit: 0 },
    maxLevels: { rendah: 1, sedang: 1, sulit: 1 },
    leaderboard: [],
    lbFilter: 'all',
    lastLeaderboardId: null,
    currentScreen: 'username',
    settingsReturnScreen: 'menu',

    // Gameplay state
    mode: 'rendah',
    level: 1,
    score: 0,
    levelStartScore: 0,
    status: 'idle', // 'idle' | 'playing' | 'paused' | 'levelup' | 'gameover' | 'victory'

    snake: [],
    dir: { x: 1, y: 0 },
    inputQueue: [],
    walls: [],

    // Foods
    food: { x: 15, y: 11 },
    foodRemainingMs: FOOD_TTL_MS,
    foodPopAnim: 0,

    goldFood: null, // { x, y } | null
    goldSpawnTimerMs: GOLD_SPAWN_INTERVAL_MS,
    goldPopAnim: 0,

    // Visual effects
    particles: [],
    floatingTexts: [],
    animClock: 0,
    toastTimer: null,

    // Loop timing
    lastFrameTime: 0,
    tickAccumulator: 0,
    levelUpCountdown: 0,
    rafId: null
  };

  /* =========================================================
     2. MODE & LEVEL CONFIGURATIONS
     ========================================================= */
  const roundTo35 = v => Math.max(NORMAL_POINTS, Math.round(v / NORMAL_POINTS) * NORMAL_POINTS);

  // Target kumulatif level L = jumlah roundTo35(a + b * l) untuk l = 1..L
  // Jumlah tembok level L = round(w0 + w1 * L) (dibulatkan; area aman spawn tetap kosong)
  const MODES = {
    rendah: { label: 'Rendah', baseIntervalMs: 175, levelSpeedStepMs: 1.6, a: 105, b: 7, w0: 8, w1: 0.9 },
    sedang: { label: 'Sedang', baseIntervalMs: 140, levelSpeedStepMs: 1.5, a: 140, b: 9, w0: 12, w1: 1.3 },
    sulit: { label: 'Sulit', baseIntervalMs: 110, levelSpeedStepMs: 1.2, a: 175, b: 11, w0: 16, w1: 1.5 }
  };

  Object.values(MODES).forEach(m => {
    let sum = 0;
    m.targets = Array.from({ length: MAX_LEVEL }, (_, i) => (sum += roundTo35(m.a + m.b * (i + 1))));
  });

  function wallCountFor(mode, level) {
    return Math.round(MODES[mode].w0 + MODES[mode].w1 * level);
  }

  // [nama, hue latar, saturasi latar, hue ular, hue makanan]
  const THEME_DEFS = [
    ['Hutan Zamrud', 150, 55, 75, 350], ['Malam Neon', 225, 60, 170, 330],
    ['Gurun Senja', 32, 60, 175, 5], ['Samudra Dalam', 200, 65, 50, 340],
    ['Arena Vulkanik', 10, 60, 50, 190], ['Tundra Es', 195, 35, 265, 355],
    ['Cyberpunk Ungu', 280, 60, 160, 50], ['Hutan Sakura', 335, 40, 150, 200],
    ['Ruang Angkasa', 245, 55, 190, 40], ['Kuil Emas', 45, 55, 205, 350],
    ['Rawa Lumut', 95, 45, 30, 300], ['Karang Tropis', 175, 55, 10, 55]
  ];

  function buildPalette(def, dark) {
    const [, h, s, sn, fd] = def;
    return dark ? {
      bg1: `hsl(${h}, ${s}%, 7%)`, bg2: `hsl(${h}, ${s}%, 13%)`, grid: `hsla(${h}, 80%, 65%, 0.1)`,
      wall: `hsl(${h}, ${s * 0.6}%, 24%)`, wallHi: `hsl(${h}, 85%, 78%)`, wallBorder: `hsl(${h}, 80%, 55%)`,
      snakeHead: [sn, 90, 60], snakeTail: [sn + 45, 85, 50],
      food: `hsl(${fd}, 90%, 62%)`, foodGlow: `hsla(${fd}, 95%, 60%, 0.6)`
    } : {
      bg1: `hsl(${h}, ${s}%, 90%)`, bg2: `hsl(${h}, ${s}%, 96%)`, grid: `hsla(${h}, 70%, 35%, 0.13)`,
      wall: `hsl(${h}, ${s * 0.7}%, 28%)`, wallHi: `hsl(${h}, 70%, 80%)`, wallBorder: `hsl(${h}, 75%, 40%)`,
      snakeHead: [sn, 80, 34], snakeTail: [sn + 45, 75, 28],
      food: `hsl(${fd}, 85%, 45%)`, foodGlow: `hsla(${fd}, 90%, 45%, 0.35)`
    };
  }

  const G = GRID_SIZE, GM = GRID_SIZE - 1;

  function isSafeSpawnCell(x, y) {
    return x >= 7 && x <= 16 && y >= 9 && y <= 13;
  }

  function mulberry32(a) {
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const WALL_PATTERNS = [
    a => { for (const [x, y] of [[2, 2], [19, 2], [2, 19], [19, 19]]) for (let i = 0; i < 4; i++) { const dx = x < 11 ? i : -i, dy = y < 11 ? i : -i; a(x + dx, y); a(x, y + dy); } },
    a => { for (let x = 5; x <= 16; x++) if (x < 9 || x > 12) { a(x, 4); a(x, 17); } },
    a => { for (let y = 5; y <= 16; y++) if (y < 9 || y > 13) { a(4, y); a(17, y); } },
    a => { for (let i = 0; i < 7; i++) { a(2 + i, 2 + i); a(19 - i, 2 + i); a(2 + i, 19 - i); a(19 - i, 19 - i); } },
    a => { for (let y = 3; y < G; y += 5) for (let x = 3; x < G; x += 5) { a(x, y); a(x + 1, y); } },
    a => { for (let i = 0; i < G; i++) if (i % 6 < 3) { a(i, 3); a(GM - i, 18); } },
    a => { for (let x = 3; x <= 18; x++) { a(x, x % 2 ? 5 : 6); a(x, x % 2 ? 16 : 15); } },
    a => { for (let i = 0; i < 6; i++) { a(10, i); a(11, i); a(10, GM - i); a(11, GM - i); a(i, 6); a(GM - i, 6); a(i, 15); a(GM - i, 15); } },
    a => { for (let i = 3; i <= 18; i++) if (i < 8 || i > 13) { a(i, 3); a(i, 18); a(3, i); a(18, i); } },
    a => { for (let y = 2; y < G; y += 4) for (let x = ((y / 4) | 0) % 2 ? 4 : 2; x < G; x += 4) a(x, y); },
    a => { for (let i = 0; i < 8; i++) { a(6 + i, 4 + (i >> 1)); a(15 - i, 17 - (i >> 1)); } },
    a => { for (let y = 4; y <= 17; y += 13) for (let x = 4; x <= 17; x++) if (x % 4) a(x, y); for (let x = 4; x <= 17; x += 13) for (let y = 5; y <= 16; y++) if (y % 4) a(x, y); }
  ];

  // Deterministik: pola (12 jenis) x pencerminan (4) x sebaran acak berbenih (level + mode)
  function buildLevelWalls(level, mode) {
    const cells = [], seen = new Set();
    const flip = Math.floor((level - 1) / WALL_PATTERNS.length) % 4;
    const add = (x, y) => {
      if (flip & 1) x = GM - x;
      if (flip & 2) y = GM - y;
      if (x < 0 || y < 0 || x >= G || y >= G || isSafeSpawnCell(x, y)) return;
      const k = y * G + x;
      if (seen.has(k)) return;
      seen.add(k);
      cells.push({ x, y });
    };

    WALL_PATTERNS[(level - 1) % WALL_PATTERNS.length](add);
    const want = wallCountFor(mode, level);

    let out = cells;
    if (cells.length > want) {
      out = cells.filter((_, i) => Math.floor((i + 1) * want / cells.length) !== Math.floor(i * want / cells.length));
      seen.clear();
      out.forEach(c => seen.add(c.y * G + c.x));
    }
    cells.length = 0;
    out.forEach(c => cells.push(c));

    const rnd = mulberry32(level * 7919 + mode.length * 104729);
    for (let guard = 0; cells.length < want && guard < 2000; guard++) {
      let x = Math.floor(rnd() * G), y = Math.floor(rnd() * G);
      if (flip & 1) x = GM - x;
      if (flip & 2) y = GM - y;
      add(x, y);
    }

    // Tutup petak tertutup yang tidak terjangkau dari posisi spawn (dengan wrap-around)
    const wallSet = new Set(cells.map(c => c.y * G + c.x));
    const stack = [11 * G + 11], reach = new Set(stack);
    while (stack.length) {
      const k = stack.pop(), x = k % G, y = (k / G) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nk = ((y + dy + G) % G) * G + ((x + dx + G) % G);
        if (!wallSet.has(nk) && !reach.has(nk)) { reach.add(nk); stack.push(nk); }
      }
    }
    for (let k = 0; k < G * G; k++) if (!wallSet.has(k) && !reach.has(k)) cells.push({ x: k % G, y: (k / G) | 0 });
    return cells;
  }

  /* =========================================================
     3. WEB AUDIO API SYNTHESIZER
     ========================================================= */
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.bgmGain = null;
      this.eatGain = null;
      this.gameOverGain = null;
      this.bgmTimer = null;
      this.bgmStep = 0;
      this.isBgmPlaying = false;
    }

    init() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this.bgmGain = this.ctx.createGain();
        this.eatGain = this.ctx.createGain();
        this.gameOverGain = this.ctx.createGain();

        this.bgmGain.connect(this.ctx.destination);
        this.eatGain.connect(this.ctx.destination);
        this.gameOverGain.connect(this.ctx.destination);
        this.syncVolumes();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => { });
      }
    }

    syncVolumes() {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      this.bgmGain.gain.setTargetAtTime((state.settings.bgmVolume / 100) * 0.15, now, 0.03);
      this.eatGain.gain.setTargetAtTime((state.settings.eatVolume / 100) * 0.36, now, 0.02);
      this.gameOverGain.gain.setTargetAtTime((state.settings.gameOverVolume / 100) * 0.42, now, 0.02);
    }

    playClick() {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(780, now + 0.045);
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.055);
    }

    playEatNormal() {
      this.init();
      if (!this.ctx || state.settings.eatVolume <= 0) return;
      const now = this.ctx.currentTime;
      [587.33, 880].forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.055);
        g.gain.setValueAtTime(0.85, now + idx * 0.055);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.11);
        osc.connect(g);
        g.connect(this.eatGain);
        osc.start(now + idx * 0.055);
        osc.stop(now + idx * 0.055 + 0.12);
      });
    }

    playEatGold() {
      this.init();
      if (!this.ctx || state.settings.eatVolume <= 0) return;
      const now = this.ctx.currentTime;
      [783.99, 987.77, 1174.66, 1567.98].forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.05);
        g.gain.setValueAtTime(0.95, now + idx * 0.05);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.05 + 0.18);
        osc.connect(g);
        g.connect(this.eatGain);
        osc.start(now + idx * 0.05);
        osc.stop(now + idx * 0.05 + 0.19);
      });
    }

    playGoldSpawn() {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      [880, 1318.51].forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.07);
        g.gain.setValueAtTime(0.14, now + idx * 0.07);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.2);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(now + idx * 0.07);
        osc.stop(now + idx * 0.07 + 0.22);
      });
    }

    playLevelUp() {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);
        g.gain.setValueAtTime(0.22, now + idx * 0.08);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.24);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 0.25);
      });
    }

    playVictory() {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5, 987.77, 1318.51].forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.095);
        g.gain.setValueAtTime(0.25, now + idx * 0.095);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.095 + 0.3);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(now + idx * 0.095);
        osc.stop(now + idx * 0.095 + 0.32);
      });
    }

    playGameOver() {
      this.init();
      if (!this.ctx || state.settings.gameOverVolume <= 0) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(310, now);
      osc.frequency.exponentialRampToValueAtTime(62, now + 0.46);
      g.gain.setValueAtTime(0.75, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
      osc.connect(g);
      g.connect(this.gameOverGain);
      osc.start(now);
      osc.stop(now + 0.52);
    }

    startBgm() {
      this.init();
      if (!this.ctx || this.isBgmPlaying) return;
      this.isBgmPlaying = true;
      const scale = [261.63, 329.63, 392.00, 440.00, 392.00, 329.63, 293.66, 392.00];
      const tick = () => {
        if (!this.isBgmPlaying || !this.ctx) return;
        if (state.settings.bgmVolume > 0 && state.status === 'playing') {
          const now = this.ctx.currentTime;
          const freq = scale[this.bgmStep % scale.length];
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'square';
          osc.frequency.setValueAtTime(freq, now);
          g.gain.setValueAtTime(0.26, now);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.27);
          osc.connect(g);
          g.connect(this.bgmGain);
          osc.start(now);
          osc.stop(now + 0.29);

          if (this.bgmStep % 2 === 0) {
            const bass = this.ctx.createOscillator();
            const bg = this.ctx.createGain();
            bass.type = 'triangle';
            bass.frequency.setValueAtTime(freq / 2, now);
            bg.gain.setValueAtTime(0.28, now);
            bg.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
            bass.connect(bg);
            bg.connect(this.bgmGain);
            bass.start(now);
            bass.stop(now + 0.35);
          }
        }
        this.bgmStep++;
      };
      tick();
      this.bgmTimer = window.setInterval(tick, 320);
    }

    stopBgm() {
      this.isBgmPlaying = false;
      if (this.bgmTimer) {
        clearInterval(this.bgmTimer);
        this.bgmTimer = null;
      }
    }
  }

  const audio = new SoundEngine();

  /* =========================================================
     4. DOM REFERENCES
     ========================================================= */
  const screens = {
    username: document.getElementById('screen-username'),
    menu: document.getElementById('screen-menu'),
    modes: document.getElementById('screen-modes'),
    leaderboard: document.getElementById('screen-leaderboard'),
    settings: document.getElementById('screen-settings'),
    game: document.getElementById('screen-game')
  };

  const el = {
    usernameForm: document.getElementById('usernameForm'),
    usernameInput: document.getElementById('usernameInput'),
    usernameError: document.getElementById('usernameError'),
    menuGreeting: document.getElementById('menuGreeting'),

    btnGoPlay: document.getElementById('btnGoPlay'),
    btnGoLeaderboard: document.getElementById('btnGoLeaderboard'),
    btnGoSettings: document.getElementById('btnGoSettings'),
    btnBackFromModes: document.getElementById('btnBackFromModes'),
    btnBackFromLb: document.getElementById('btnBackFromLb'),
    btnBackFromSettings: document.getElementById('btnBackFromSettings'),

    hsRendah: document.getElementById('hs-rendah'),
    hsSedang: document.getElementById('hs-sedang'),
    hsSulit: document.getElementById('hs-sulit'),

    btnClearLbPrompt: document.getElementById('btnClearLbPrompt'),
    lbTableBody: document.getElementById('lbTableBody'),
    lbEmptyState: document.getElementById('lbEmptyState'),

    valUser: document.getElementById('valUser'),
    settingsUsernameInput: document.getElementById('settingsUsernameInput'),
    settingsUsernameMsg: document.getElementById('settingsUsernameMsg'),
    btnSaveUsername: document.getElementById('btnSaveUsername'),
    btnLogout: document.getElementById('btnLogout'),
    valTheme: document.getElementById('valTheme'),
    valSpeed: document.getElementById('valSpeed'),
    valBgm: document.getElementById('valBgm'),
    valEat: document.getElementById('valEat'),
    valGameOver: document.getElementById('valGameOver'),
    rangeSpeed: document.getElementById('rangeSpeed'),
    rangeBgm: document.getElementById('rangeBgm'),
    rangeEat: document.getElementById('rangeEat'),
    rangeGameOver: document.getElementById('rangeGameOver'),

    hudPlayerName: document.getElementById('hudPlayerName'),
    hudMode: document.getElementById('hudMode'),
    hudLevel: document.getElementById('hudLevel'),
    hudScoreTarget: document.getElementById('hudScoreTarget'),
    hudHighScore: document.getElementById('hudHighScore'),
    hudGoldTimer: document.getElementById('hudGoldTimer'),
    hudLevelBar: document.getElementById('hudLevelBar'),
    hudFoodSec: document.getElementById('hudFoodSec'),
    hudFoodBar: document.getElementById('hudFoodBar'),

    btnPause: document.getElementById('btnPause'),
    btnQuitGame: document.getElementById('btnQuitGame'),

    canvasStage: document.getElementById('canvasStage'),
    canvas: document.getElementById('gameCanvas'),
    stageToast: document.getElementById('stageToast'),
    levelFlash: document.getElementById('levelFlash'),
    stageOverlay: document.getElementById('stageOverlay'),
    overlayBadge: document.getElementById('overlayBadge'),
    overlayTitle: document.getElementById('overlayTitle'),
    overlayDesc: document.getElementById('overlayDesc'),
    overlayCountdown: document.getElementById('overlayCountdown'),
    overlayActions: document.getElementById('overlayActions')
  };

  const ctx = el.canvas.getContext('2d');
  let canvasCssSize = 484;

  /* =========================================================
     5. PERSISTENCE & LEADERBOARD HELPERS
     ========================================================= */
  function loadPersistedData() {
    const savedName = localStorage.getItem(STORAGE_KEYS.USERNAME);
    if (savedName && savedName.trim()) {
      state.username = savedName.trim();
      if (!localStorage.getItem(STORAGE_KEYS.LAST_USERNAME)) {
        localStorage.setItem(STORAGE_KEYS.LAST_USERNAME, state.username);
      }
    }

    try {
      const savedSettings = JSON.parse(localStorage.getItem(STORAGE_KEYS.SETTINGS));
      if (savedSettings && typeof savedSettings === 'object') {
        state.settings = { ...DEFAULT_SETTINGS, ...savedSettings };
      }
    } catch (_) { }

    try {
      const savedHs = JSON.parse(localStorage.getItem(STORAGE_KEYS.HIGHSCORES));
      if (savedHs && typeof savedHs === 'object') {
        state.highScores = { ...state.highScores, ...savedHs };
      }
    } catch (_) { }

    try {
      const savedMl = JSON.parse(localStorage.getItem(STORAGE_KEYS.MAXLEVELS));
      if (savedMl && typeof savedMl === 'object') {
        state.maxLevels = { ...state.maxLevels, ...savedMl };
      }
    } catch (_) { }

    try {
      const savedLb = JSON.parse(localStorage.getItem(STORAGE_KEYS.LEADERBOARD));
      if (Array.isArray(savedLb)) {
        state.leaderboard = savedLb;
      }
    } catch (_) { }
  }

  function saveSettings() {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(state.settings));
  }

  function saveMaxLevels() {
    localStorage.setItem(STORAGE_KEYS.MAXLEVELS, JSON.stringify(state.maxLevels));
  }

  function saveHighScores() {
    localStorage.setItem(STORAGE_KEYS.HIGHSCORES, JSON.stringify(state.highScores));
  }

  function saveLeaderboard() {
    localStorage.setItem(STORAGE_KEYS.LEADERBOARD, JSON.stringify(state.leaderboard));
  }

  function resetPlayerProgress() {
    state.highScores = { rendah: 0, sedang: 0, sulit: 0 };
    state.maxLevels = { rendah: 1, sedang: 1, sulit: 1 };
    state.leaderboard = [];
    state.lastLeaderboardId = null;
    state.level = 1;
    state.score = 0;
    state.levelStartScore = 0;
    saveHighScores();
    saveMaxLevels();
    saveLeaderboard();
  }

  function recordLeaderboardEntry() {
    const entry = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      username: state.username,
      mode: state.mode,
      level: state.level,
      score: state.score,
      date: new Date().toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      }),
      timestamp: Date.now()
    };
    state.lastLeaderboardId = entry.id;
    state.leaderboard.push(entry);
    state.leaderboard.sort((a, b) => b.score - a.score || b.timestamp - a.timestamp);
    state.leaderboard = state.leaderboard.slice(0, 50);
    saveLeaderboard();
  }

  function renderLeaderboard() {
    const filtered = state.lbFilter === 'all'
      ? state.leaderboard
      : state.leaderboard.filter(item => item.mode === state.lbFilter);

    el.lbTableBody.innerHTML = '';
    el.lbEmptyState.hidden = filtered.length > 0;

    filtered.forEach((item, index) => {
      const rank = index + 1;
      const tr = document.createElement('tr');
      const isRecent = item.id === state.lastLeaderboardId;
      const isCurrentUser = item.username === state.username;
      if (isRecent || isCurrentUser) {
        tr.classList.add('is-highlight');
      }

      let rankHtml = `<span class="rank-badge">#${rank}</span>`;
      if (rank === 1) rankHtml = `<span class="rank-badge rank-1">&#129351; #1</span>`;
      else if (rank === 2) rankHtml = `<span class="rank-badge rank-2">&#129352; #2</span>`;
      else if (rank === 3) rankHtml = `<span class="rank-badge rank-3">&#129353; #3</span>`;

      const modeLabel = MODES[item.mode] ? MODES[item.mode].label : item.mode;

      tr.innerHTML = `
        <td>${rankHtml}</td>
        <td><strong>${escapeHtml(item.username)}</strong></td>
        <td>${escapeHtml(modeLabel)}</td>
        <td>Lv. ${item.level}/${MAX_LEVEL}</td>
        <td class="lb-score">${item.score}</td>
        <td>${escapeHtml(item.date)}</td>
      `;
      el.lbTableBody.appendChild(tr);
    });
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, ch => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[ch]));
  }

  function applyTheme() {
    document.documentElement.setAttribute('data-theme', state.settings.theme);
    el.valTheme.textContent = state.settings.theme === 'dark' ? 'Mode Gelap' : 'Mode Siang';
    document.querySelectorAll('[data-theme-opt]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.themeOpt === state.settings.theme);
    });
  }

  /* =========================================================
     6. UI NAVIGATION
     ========================================================= */
  function showScreen(name) {
    state.currentScreen = name;
    document.body.classList.toggle('in-game', name === 'game');
    Object.entries(screens).forEach(([key, node]) => {
      node.classList.toggle('active', key === name);
    });

    if (name === 'menu') {
      el.menuGreeting.textContent = `Halo, ${state.username}!`;
    } else if (name === 'modes') {
      Object.keys(MODES).forEach(k => {
        const m = MODES[k];
        document.getElementById(`hs-${k}`).textContent = `HS: ${state.highScores[k]} • Lv. ${state.maxLevels[k]}/${MAX_LEVEL}`;
        document.getElementById(`info-${k}`).textContent = `Target Lv.1: ${m.targets[0]} • Lv.${MAX_LEVEL}: ${m.targets[MAX_LEVEL - 1]} • Tembok: ${wallCountFor(k, 1)}–${wallCountFor(k, MAX_LEVEL)}`;
      });
    } else if (name === 'leaderboard') {
      renderLeaderboard();
    } else if (name === 'game') {
      resizeCanvas();
    }
  }

  function syncSettingsUI() {
    el.valUser.textContent = state.username;
    el.settingsUsernameInput.value = state.username;
    el.settingsUsernameMsg.textContent = '';
    el.rangeSpeed.value = state.settings.speed;
    el.valSpeed.textContent = `${state.settings.speed} — ${SPEED_LABELS[state.settings.speed] || 'Normal'}`;

    el.rangeBgm.value = state.settings.bgmVolume;
    el.valBgm.textContent = `${state.settings.bgmVolume}%`;

    el.rangeEat.value = state.settings.eatVolume;
    el.valEat.textContent = `${state.settings.eatVolume}%`;

    el.rangeGameOver.value = state.settings.gameOverVolume;
    el.valGameOver.textContent = `${state.settings.gameOverVolume}%`;

    applyTheme();
  }

  /* =========================================================
     7. CANVAS HIDPI & RENDERER
     ========================================================= */
  function resizeCanvas() {
    el.canvas.style.width = '0px';
    el.canvas.style.height = '0px';
    const raw = Math.min(el.canvasStage.clientWidth, el.canvasStage.clientHeight) - 16;
    const cell = Math.max(10, Math.floor(raw / GRID_SIZE));
    canvasCssSize = cell * GRID_SIZE;

    const dpr = window.devicePixelRatio || 1;
    el.canvas.style.width = `${canvasCssSize}px`;
    el.canvas.style.height = `${canvasCssSize}px`;
    el.canvas.width = Math.floor(canvasCssSize * dpr);
    el.canvas.height = Math.floor(canvasCssSize * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function getLevelTheme() {
    const idx = (state.level - 1) % THEME_DEFS.length;
    const def = THEME_DEFS[idx];
    return {
      name: def[0],
      palette: buildPalette(def, state.settings.theme === 'dark'),
      motif: (state.level - 1 + Math.floor((state.level - 1) / THEME_DEFS.length)) % 6
    };
  }

  function lerpColor(a, b, t) {
    return `hsl(${a[0] + (b[0] - a[0]) * t}, ${a[1] + (b[1] - a[1]) * t}%, ${a[2] + (b[2] - a[2]) * t}%)`;
  }

  function drawRoundedRect(x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function drawStar(cx, cy, spikes, outerR, innerR, rotation) {
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = rotation + (i * Math.PI) / spikes - Math.PI / 2;
      const x = cx + Math.cos(angle) * r;
      const y = cy + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function renderGame() {
    const cell = canvasCssSize / GRID_SIZE;
    const { palette, motif } = getLevelTheme();

    // 1. Dynamic level background
    const bgGrad = ctx.createLinearGradient(0, 0, canvasCssSize, canvasCssSize);
    bgGrad.addColorStop(0, palette.bg1);
    bgGrad.addColorStop(1, palette.bg2);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, canvasCssSize, canvasCssSize);

    // 2. Motif tekstur (berganti tiap level)
    const S = canvasCssSize;
    ctx.save();
    ctx.strokeStyle = palette.grid;
    ctx.fillStyle = palette.grid;
    ctx.lineWidth = 1;
    if (motif === 2) {
      for (let y = 0; y < GRID_SIZE; y++) for (let x = 0; x < GRID_SIZE; x++) if ((x + y) % 2 === 0) ctx.fillRect(x * cell, y * cell, cell, cell);
    } else if (motif === 1) {
      for (let j = 0; j <= GRID_SIZE; j++) for (let i = 0; i <= GRID_SIZE; i++) { ctx.beginPath(); ctx.arc(i * cell, j * cell, 1.8, 0, Math.PI * 2); ctx.fill(); }
    } else {
      ctx.beginPath();
      if (motif === 5) ctx.setLineDash([4, 5]);
      if (motif === 3) {
        for (let k = -S; k < S; k += cell * 2) { ctx.moveTo(k, 0); ctx.lineTo(k + S, S); }
      } else if (motif === 4) {
        for (let j = 0; j < GRID_SIZE; j++) for (let i = 0; i < GRID_SIZE; i++) {
          const cx = i * cell + cell / 2, cy = j * cell + cell / 2;
          ctx.moveTo(cx - 3, cy); ctx.lineTo(cx + 3, cy); ctx.moveTo(cx, cy - 3); ctx.lineTo(cx, cy + 3);
        }
      } else {
        for (let i = 1; i < GRID_SIZE; i++) { const p = i * cell; ctx.moveTo(p, 0); ctx.lineTo(p, S); ctx.moveTo(0, p); ctx.lineTo(S, p); }
      }
      ctx.stroke();
    }
    ctx.restore();

    // 3. Solid beveled obstacle walls
    state.walls.forEach(w => {
      const px = w.x * cell + 1.5;
      const py = w.y * cell + 1.5;
      const size = cell - 3;

      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
      ctx.shadowBlur = 4;
      drawRoundedRect(px, py, size, size, 5);
      ctx.fillStyle = palette.wall;
      ctx.fill();
      ctx.restore();

      // Top-left bevel highlight
      ctx.strokeStyle = palette.wallHi;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(px + 3, py + size - 3);
      ctx.lineTo(px + 3, py + 3);
      ctx.lineTo(px + size - 3, py + 3);
      ctx.stroke();

      drawRoundedRect(px, py, size, size, 5);
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = palette.wallBorder;
      ctx.stroke();
    });

    // 4. Normal Food (+35) with pulse, 5s countdown ring & pop animation
    {
      const fx = state.food.x * cell + cell / 2;
      const fy = state.food.y * cell + cell / 2;
      const pulse = 1 + Math.sin(state.animClock * 6) * 0.08;
      const pop = 1 + state.foodPopAnim * 0.45;
      const foodR = cell * 0.32 * pulse * pop;

      const ratio = Math.max(0, state.foodRemainingMs / FOOD_TTL_MS);
      const ringR = cell * 0.46;

      ctx.beginPath();
      ctx.arc(fx, fy, ringR, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(fx, fy, ringR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
      ctx.strokeStyle = ratio < 0.3 ? '#ef4444' : '#f59e0b';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.stroke();

      ctx.save();
      ctx.shadowColor = palette.foodGlow;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(fx, fy, foodR, 0, Math.PI * 2);
      ctx.fillStyle = palette.food;
      ctx.fill();
      ctx.restore();

      // Daun apel
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.ellipse(fx + foodR * 0.4, fy - foodR * 1.05, foodR * 0.38, foodR * 0.18, -0.5, 0, Math.PI * 2);
      ctx.fill();
      // Highlight
      ctx.beginPath();
      ctx.arc(fx - foodR * 0.28, fy - foodR * 0.28, foodR * 0.26, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
      ctx.fill();
    }

    // 5. Golden Food (+70) shimmering star
    if (state.goldFood) {
      const gx = state.goldFood.x * cell + cell / 2;
      const gy = state.goldFood.y * cell + cell / 2;
      const shimmer = 1 + Math.sin(state.animClock * 9) * 0.1;
      const pop = 1 + state.goldPopAnim * 0.5;
      const outerR = cell * 0.4 * shimmer * pop;
      const innerR = outerR * 0.48;
      const rot = state.animClock * 1.6;

      ctx.save();
      ctx.shadowColor = 'rgba(250, 204, 21, 0.85)';
      ctx.shadowBlur = 18;
      drawStar(gx, gy, 5, outerR, innerR, rot);
      const starGrad = ctx.createRadialGradient(gx, gy, 2, gx, gy, outerR);
      starGrad.addColorStop(0, '#fef08a');
      starGrad.addColorStop(0.6, '#facc15');
      starGrad.addColorStop(1, '#d97706');
      ctx.fillStyle = starGrad;
      ctx.fill();
      ctx.restore();

      // Kilau sparkle yang mengorbit
      for (let k = 0; k < 4; k++) {
        const ang = state.animClock * 2.2 + k * Math.PI / 2;
        const rr = outerR * (1.35 + 0.2 * Math.sin(state.animClock * 5 + k));
        ctx.fillStyle = `rgba(255, 247, 200, ${0.5 + 0.5 * Math.sin(state.animClock * 7 + k * 2)})`;
        ctx.beginPath();
        ctx.arc(gx + Math.cos(ang) * rr, gy + Math.sin(ang) * rr, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 6. Snake body (rounded segments, gradient, soft shadow)
    const head = state.snake[0];
    const distToNormal = Math.abs(head.x - state.food.x) + Math.abs(head.y - state.food.y);
    const distToGold = state.goldFood
      ? Math.abs(head.x - state.goldFood.x) + Math.abs(head.y - state.goldFood.y)
      : 99;
    const isNearFood = Math.min(distToNormal, distToGold) <= 3;

    const len = state.snake.length;
    for (let i = len - 1; i >= 0; i--) {
      const seg = state.snake[i];
      const t = len > 1 ? i / (len - 1) : 0;
      const color = lerpColor(palette.snakeHead, palette.snakeTail, t);
      const pad = i === 0 ? 1.0 : 2.0;
      const sx = seg.x * cell + pad;
      const sy = seg.y * cell + pad;
      const sw = cell - pad * 2;

      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
      ctx.shadowBlur = i === 0 ? 8 : 4;
      drawRoundedRect(sx, sy, sw, sw, i === 0 ? 8 : 6);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.restore();

      if (i === 0) {
        drawSnakeHeadDetails(seg.x * cell, seg.y * cell, cell, isNearFood);
      }
    }

    // 7. Particles
    state.particles.forEach(p => {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.fill();
    });
    ctx.globalAlpha = 1;

    // 8. Floating scores ("+35", "+70")
    ctx.font = `800 ${Math.max(12, Math.round(cell * 0.56))}px ${getComputedStyle(document.body).fontFamily}`;
    ctx.textAlign = 'center';
    state.floatingTexts.forEach(ft => {
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    });
    ctx.globalAlpha = 1;
  }

  function drawSnakeHeadDetails(cx, cy, cell, isNearFood) {
    const dx = state.dir.x;
    const dy = state.dir.y;

    // Flicking forked tongue (periodic or faster when near food)
    const tongueCycle = isNearFood
      ? Math.sin(state.animClock * 16) > 0
      : Math.sin(state.animClock * 4.2) > 0.72;

    if (tongueCycle && state.status !== 'gameover') {
      const startX = cx + cell / 2 + dx * (cell * 0.44);
      const startY = cy + cell / 2 + dy * (cell * 0.44);
      const tipX = startX + dx * (cell * 0.24);
      const tipY = startY + dy * (cell * 0.24);
      const perpX = -dy * (cell * 0.08);
      const perpY = dx * (cell * 0.08);

      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(tipX, tipY);
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(tipX + dx * 2 + perpX, tipY + dy * 2 + perpY);
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(tipX + dx * 2 - perpX, tipY + dy * 2 - perpY);
      ctx.stroke();
    }

    const baseR = Math.max(2.2, cell * (isNearFood ? 0.135 : 0.11));
    const pupilR = baseR * 0.55;

    let e1, e2;
    if (dx === 1) {
      e1 = { x: cx + cell * 0.68, y: cy + cell * 0.3 };
      e2 = { x: cx + cell * 0.68, y: cy + cell * 0.7 };
    } else if (dx === -1) {
      e1 = { x: cx + cell * 0.32, y: cy + cell * 0.3 };
      e2 = { x: cx + cell * 0.32, y: cy + cell * 0.7 };
    } else if (dy === -1) {
      e1 = { x: cx + cell * 0.3, y: cy + cell * 0.32 };
      e2 = { x: cx + cell * 0.7, y: cy + cell * 0.32 };
    } else {
      e1 = { x: cx + cell * 0.3, y: cy + cell * 0.68 };
      e2 = { x: cx + cell * 0.7, y: cy + cell * 0.68 };
    }

    [e1, e2].forEach(eye => {
      if (state.status === 'gameover') {
        // X-eyes on death
        const s = baseR * 0.85;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(eye.x - s, eye.y - s);
        ctx.lineTo(eye.x + s, eye.y + s);
        ctx.moveTo(eye.x + s, eye.y - s);
        ctx.lineTo(eye.x - s, eye.y + s);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(eye.x, eye.y, baseR, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(eye.x + dx * (baseR * 0.28), eye.y + dy * (baseR * 0.28), pupilR, 0, Math.PI * 2);
        ctx.fillStyle = '#0f172a';
        ctx.fill();
      }
    });
  }

  /* =========================================================
     8. GAMEPLAY MECHANICS & LOOP
     ========================================================= */
  function spawnParticles(gridX, gridY, color, count = 14) {
    const cell = canvasCssSize / GRID_SIZE;
    const cx = gridX * cell + cell / 2;
    const cy = gridY * cell + cell / 2;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.45;
      const speed = 45 + Math.random() * 95;
      state.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 2 + Math.random() * 2.6,
        color,
        life: 0.48,
        maxLife: 0.48
      });
    }
  }

  function spawnFloatingText(gridX, gridY, text, color) {
    const cell = canvasCssSize / GRID_SIZE;
    state.floatingTexts.push({
      x: gridX * cell + cell / 2,
      y: gridY * cell + cell * 0.25,
      text,
      color,
      life: 0.85,
      maxLife: 0.85
    });
  }

  function showStageToast(message) {
    el.stageToast.textContent = message;
    el.stageToast.classList.add('show');
    if (state.toastTimer) clearTimeout(state.toastTimer);
    state.toastTimer = window.setTimeout(() => {
      el.stageToast.classList.remove('show');
    }, 2400);
  }

  function isCellOccupied(x, y) {
    if (state.snake.some(s => s.x === x && s.y === y)) return true;
    if (state.walls.some(w => w.x === x && w.y === y)) return true;
    if (state.food && state.food.x === x && state.food.y === y) return true;
    if (state.goldFood && state.goldFood.x === x && state.goldFood.y === y) return true;
    return false;
  }

  function getRandomEmptyCell(excludeCell = null) {
    const empty = [];
    for (let x = 0; x < GRID_SIZE; x++) {
      for (let y = 0; y < GRID_SIZE; y++) {
        if (excludeCell && x === excludeCell.x && y === excludeCell.y) continue;
        if (!isCellOccupied(x, y)) empty.push({ x, y });
      }
    }
    if (empty.length === 0) return null;
    return empty[Math.floor(Math.random() * empty.length)];
  }

  function spawnNormalFood(avoidPrev = false) {
    const prev = avoidPrev ? state.food : null;
    const oldFood = state.food;
    state.food = { x: -1, y: -1 };
    const pick = getRandomEmptyCell(prev);
    state.food = pick || oldFood;
    state.foodRemainingMs = FOOD_TTL_MS;
    state.foodPopAnim = 1.0;
  }

  function spawnGoldenFood() {
    const pick = getRandomEmptyCell();
    if (!pick) return;
    state.goldFood = pick;
    state.goldPopAnim = 1.0;
    audio.playGoldSpawn();
    showStageToast('★ Makanan Emas Muncul! (+70 Poin)');
  }

  function resetSnake() {
    state.snake = [];
    for (let i = 0; i < INITIAL_SNAKE_LENGTH; i++) {
      state.snake.push({ x: 11 - i, y: 11 });
    }
    state.dir = { x: 1, y: 0 };
    state.inputQueue = [];
  }

  function getTickIntervalMs() {
    const modeCfg = MODES[state.mode];
    const speedOffset = (5 - state.settings.speed) * 11;
    const levelOffset = (state.level - 1) * modeCfg.levelSpeedStepMs;
    return Math.max(50, modeCfg.baseIntervalMs + speedOffset - levelOffset);
  }

  function getCurrentTargetScore() {
    return MODES[state.mode].targets[state.level - 1];
  }

  function updateHUD() {
    const modeCfg = MODES[state.mode];
    const target = getCurrentTargetScore();
    const themeInfo = getLevelTheme();

    el.hudPlayerName.textContent = state.username;
    el.hudMode.textContent = `Mode: ${modeCfg.label}`;
    el.hudLevel.title = themeInfo.name;
    el.hudLevel.textContent = `Lv. ${state.level}/${MAX_LEVEL}`;
    el.hudScoreTarget.textContent = `${state.score} / ${target}`;
    el.hudHighScore.textContent = state.highScores[state.mode];

    if (state.goldFood) {
      el.hudGoldTimer.textContent = 'Aktif! (+70)';
    } else {
      const goldSec = Math.ceil(Math.max(0, state.goldSpawnTimerMs) / 1000);
      el.hudGoldTimer.textContent = `Emas: ${goldSec}d`;
    }

    const span = Math.max(1, target - state.levelStartScore);
    const pct = Math.min(100, Math.max(0, Math.round(((state.score - state.levelStartScore) / span) * 100)));
    el.hudLevelBar.style.width = `${pct}%`;

    const foodSec = Math.max(0, state.foodRemainingMs / 1000);
    const foodPct = Math.max(0, Math.min(100, (state.foodRemainingMs / FOOD_TTL_MS) * 100));
    el.hudFoodSec.textContent = `Makanan: ${foodSec.toFixed(1)}d`;
    el.hudFoodBar.style.width = `${foodPct}%`;
    el.hudFoodBar.classList.toggle('urgent', state.foodRemainingMs < 1500);
  }

  function hideOverlay() {
    el.stageOverlay.classList.remove('active');
    el.overlayCountdown.hidden = true;
  }

  function showOverlay({ badge, badgeBg, title, desc, showCountdown = false, buttons = [] }) {
    el.overlayBadge.textContent = badge;
    el.overlayBadge.style.background = badgeBg || 'rgba(16, 185, 129, 0.25)';
    el.overlayBadge.style.color = '#ffffff';
    el.overlayTitle.textContent = title;
    el.overlayDesc.textContent = desc;
    el.overlayCountdown.hidden = !showCountdown;
    el.overlayActions.innerHTML = '';

    buttons.forEach(cfg => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `btn ${cfg.primary ? 'btn-primary' : 'btn-secondary'}`;
      btn.textContent = cfg.label;
      btn.addEventListener('click', () => {
        audio.playClick();
        cfg.onClick();
      });
      el.overlayActions.appendChild(btn);
    });

    el.stageOverlay.classList.add('active');
  }

  function startGame(mode) {
    state.mode = mode;
    state.level = 1;
    state.score = 0;
    state.levelStartScore = 0;
    state.particles = [];
    state.floatingTexts = [];
    state.walls = buildLevelWalls(1, mode);
    state.goldFood = null;
    state.goldSpawnTimerMs = GOLD_SPAWN_INTERVAL_MS;

    resetSnake();
    spawnNormalFood(false);

    state.status = 'playing';
    state.tickAccumulator = 0;
    state.lastFrameTime = performance.now();

    el.btnPause.textContent = PAUSE_ICON;
    hideOverlay();
    showScreen('game');
    updateHUD();
    audio.startBgm();

    if (!state.rafId) {
      state.rafId = requestAnimationFrame(gameLoop);
    }
  }

  function togglePause() {
    if (state.status === 'playing') {
      state.status = 'paused';
      el.btnPause.textContent = RESUME_ICON;
      showOverlay({
        badge: 'PAUSED',
        badgeBg: 'rgba(56, 189, 248, 0.28)',
        title: 'Permainan Dijeda',
        desc: 'Timer makanan & bintang emas ikut berhenti. Mulai Ulang mengulang level ini dengan skor awal level.',
        buttons: [
          { label: 'Lanjut Bermain', primary: true, onClick: togglePause },
          { label: 'Setting', primary: false, onClick: openSettingsFromPause },
          { label: 'Mulai Ulang', primary: false, onClick: restartCurrentLevel },
          { label: 'Kembali ke Menu', primary: false, onClick: quitToMenu }
        ]
      });
    } else if (state.status === 'paused') {
      state.status = 'playing';
      el.btnPause.textContent = PAUSE_ICON;
      state.lastFrameTime = performance.now();
      hideOverlay();
    }
  }

  function openSettingsFromPause() {
    state.settingsReturnScreen = 'game';
    syncSettingsUI();
    showScreen('settings');
  }

  function restartCurrentLevel() {
    state.score = state.levelStartScore;
    state.particles = [];
    state.floatingTexts = [];
    state.goldFood = null;
    state.goldSpawnTimerMs = GOLD_SPAWN_INTERVAL_MS;

    resetSnake();
    spawnNormalFood(false);

    state.status = 'playing';
    state.tickAccumulator = 0;
    state.lastFrameTime = performance.now();

    el.btnPause.textContent = PAUSE_ICON;
    hideOverlay();
    updateHUD();
  }

  function triggerLevelUp() {
    state.level += 1;
    state.levelStartScore = state.score;
    state.status = 'levelup';
    state.levelUpCountdown = 3.0;
    state.walls = buildLevelWalls(state.level, state.mode);
    state.goldFood = null;

    resetSnake();
    spawnNormalFood(false);
    updateHUD();
    updateHighScoreIfNeeded();
    audio.playLevelUp();

    el.levelFlash.classList.remove('active');
    void el.levelFlash.offsetWidth;
    el.levelFlash.classList.add('active');

    const themeInfo = getLevelTheme();
    const nextTarget = getCurrentTargetScore();
    el.overlayCountdown.textContent = '3';
    showOverlay({
      badge: 'LEVEL UP!',
      badgeBg: 'rgba(16, 185, 129, 0.38)',
      title: `Level ${state.level}: ${themeInfo.name}`,
      desc: `Arena baru terbuka! Target skor berikutnya: ${nextTarget}.`,
      showCountdown: true,
      buttons: [
        {
          label: 'Lanjut Cepat',
          primary: true,
          onClick: () => {
            if (state.status === 'levelup') {
              state.status = 'playing';
              state.lastFrameTime = performance.now();
              hideOverlay();
            }
          }
        }
      ]
    });
  }

  function triggerVictory() {
    state.status = 'victory';
    audio.stopBgm();
    audio.playVictory();
    updateHighScoreIfNeeded();
    recordLeaderboardEntry();
    updateHUD();

    showOverlay({
      badge: 'VICTORY!',
      badgeBg: 'rgba(245, 158, 11, 0.4)',
      title: 'Kemenangan Sempurna!',
      desc: `Hebat, ${state.username}! Semua ${MAX_LEVEL} Level pada Mode ${MODES[state.mode].label} selesai dengan skor ${state.score}.`,
      buttons: [
        { label: 'Main Lagi', primary: true, onClick: () => startGame(state.mode) },
        { label: 'Papan Peringkat', primary: false, onClick: () => { hideOverlay(); showScreen('leaderboard'); } },
        { label: 'Kembali ke Menu', primary: false, onClick: quitToMenu }
      ]
    });
  }

  function triggerGameOver(reason) {
    state.status = 'gameover';
    audio.stopBgm();
    audio.playGameOver();
    updateHighScoreIfNeeded();
    recordLeaderboardEntry();
    updateHUD();

    el.canvasStage.classList.remove('shake');
    void el.canvasStage.offsetWidth;
    el.canvasStage.classList.add('shake');

    showOverlay({
      badge: 'GAME OVER',
      badgeBg: 'rgba(239, 68, 68, 0.38)',
      title: 'Ular Mati!',
      desc: `${reason} Skor akhir: ${state.score} (Level ${state.level}).`,
      buttons: [
        { label: 'Main Lagi', primary: true, onClick: () => startGame(state.mode) },
        { label: 'Papan Peringkat', primary: false, onClick: () => { hideOverlay(); showScreen('leaderboard'); } },
        { label: 'Kembali ke Menu', primary: false, onClick: quitToMenu }
      ]
    });
  }

  function updateHighScoreIfNeeded() {
    if (state.level > state.maxLevels[state.mode]) {
      state.maxLevels[state.mode] = state.level;
      saveMaxLevels();
    }
    if (state.score > state.highScores[state.mode]) {
      state.highScores[state.mode] = state.score;
      saveHighScores();
    }
  }

  function quitToMenu() {
    state.status = 'idle';
    audio.stopBgm();
    hideOverlay();
    el.btnPause.textContent = PAUSE_ICON;
    showScreen('menu');
  }

  function stepSimulation() {
    if (state.inputQueue.length > 0) {
      state.dir = state.inputQueue.shift();
    }

    const head = state.snake[0];
    // Wrap-around edges
    const nextX = (head.x + state.dir.x + GRID_SIZE) % GRID_SIZE;
    const nextY = (head.y + state.dir.y + GRID_SIZE) % GRID_SIZE;

    // Wall collision
    if (state.walls.some(w => w.x === nextX && w.y === nextY)) {
      triggerGameOver('Kepala ular menabrak tembok halangan.');
      return;
    }

    const willEatNormal = nextX === state.food.x && nextY === state.food.y;
    const willEatGold = state.goldFood && nextX === state.goldFood.x && nextY === state.goldFood.y;
    const willGrow = willEatNormal || willEatGold;

    // Self-collision
    const bodyToCheck = willGrow ? state.snake : state.snake.slice(0, -1);
    if (bodyToCheck.some(seg => seg.x === nextX && seg.y === nextY)) {
      triggerGameOver('Ular menabrak tubuhnya sendiri.');
      return;
    }

    state.snake.unshift({ x: nextX, y: nextY });

    if (willGrow) {
      const { palette } = getLevelTheme();

      if (willEatNormal) {
        state.score += NORMAL_POINTS;
        audio.playEatNormal();
        spawnParticles(nextX, nextY, palette.food, 14);
        spawnFloatingText(nextX, nextY, `+${NORMAL_POINTS}`, '#f8fafc');
      }

      if (willEatGold) {
        state.score += GOLD_POINTS;
        state.goldFood = null;
        state.goldSpawnTimerMs = GOLD_SPAWN_INTERVAL_MS;
        audio.playEatGold();
        spawnParticles(nextX, nextY, '#facc15', 22);
        spawnFloatingText(nextX, nextY, `+${GOLD_POINTS}`, '#facc15');
      }

      updateHighScoreIfNeeded();

      const target = getCurrentTargetScore();
      if (state.score >= target) {
        if (state.level >= MAX_LEVEL) {
          triggerVictory();
          return;
        } else {
          triggerLevelUp();
          return;
        }
      }

      if (willEatNormal) {
        spawnNormalFood(false);
      }
    } else {
      state.snake.pop();
    }

    updateHUD();
  }

  function gameLoop(now) {
    const dtMs = Math.min(100, Math.max(0, now - state.lastFrameTime));
    const dtSec = dtMs / 1000;
    state.lastFrameTime = now;
    state.animClock += dtSec;

    // Particles
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      p.life -= dtSec;
      if (p.life <= 0) state.particles.splice(i, 1);
    }

    // Floating scores
    for (let i = state.floatingTexts.length - 1; i >= 0; i--) {
      const ft = state.floatingTexts[i];
      ft.y -= 34 * dtSec;
      ft.life -= dtSec;
      if (ft.life <= 0) state.floatingTexts.splice(i, 1);
    }

    if (state.foodPopAnim > 0) {
      state.foodPopAnim = Math.max(0, state.foodPopAnim - dtSec * 4.5);
    }
    if (state.goldPopAnim > 0) {
      state.goldPopAnim = Math.max(0, state.goldPopAnim - dtSec * 4.0);
    }

    if (state.status === 'levelup') {
      state.levelUpCountdown -= dtSec;
      el.overlayCountdown.textContent = String(Math.max(1, Math.ceil(state.levelUpCountdown)));
      if (state.levelUpCountdown <= 0) {
        state.status = 'playing';
        hideOverlay();
      }
    } else if (state.status === 'playing') {
      // 5-second normal food timer
      state.foodRemainingMs -= dtMs;
      if (state.foodRemainingMs <= 0) {
        const { palette } = getLevelTheme();
        spawnParticles(state.food.x, state.food.y, palette.wallBorder, 8);
        spawnNormalFood(true);
      }

      // 45-second golden food spawn timer (pauses automatically when not playing)
      if (!state.goldFood) {
        state.goldSpawnTimerMs -= dtMs;
        if (state.goldSpawnTimerMs <= 0) {
          spawnGoldenFood();
          state.goldSpawnTimerMs = GOLD_SPAWN_INTERVAL_MS;
        }
      }

      const interval = getTickIntervalMs();
      state.tickAccumulator += dtMs;
      while (state.tickAccumulator >= interval && state.status === 'playing') {
        state.tickAccumulator -= interval;
        stepSimulation();
      }

      updateHUD();
    }

    if (state.currentScreen === 'game') {
      renderGame();
    }

    state.rafId = requestAnimationFrame(gameLoop);
  }

  /* =========================================================
     9. INPUT CONTROLS (KEYBOARD, D-PAD, SWIPE)
     ========================================================= */
  const DIR_MAP = {
    UP: { x: 0, y: -1 },
    DOWN: { x: 0, y: 1 },
    LEFT: { x: -1, y: 0 },
    RIGHT: { x: 1, y: 0 }
  };

  function queueDirection(dirKey) {
    if (state.status !== 'playing') return;
    const next = DIR_MAP[dirKey];
    if (!next) return;

    const ref = state.inputQueue.length > 0
      ? state.inputQueue[state.inputQueue.length - 1]
      : state.dir;

    if (next.x === -ref.x && next.y === -ref.y) return;
    if (next.x === ref.x && next.y === ref.y) return;

    if (state.inputQueue.length < 2) {
      state.inputQueue.push(next);
    }
  }

  window.addEventListener('keydown', (e) => {
    if (state.currentScreen !== 'game') return;
    const key = e.key.toLowerCase();

    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
      e.preventDefault();
    }

    if (key === 'arrowup' || key === 'w') queueDirection('UP');
    else if (key === 'arrowdown' || key === 's') queueDirection('DOWN');
    else if (key === 'arrowleft' || key === 'a') queueDirection('LEFT');
    else if (key === 'arrowright' || key === 'd') queueDirection('RIGHT');
    else if (key === ' ' || key === 'p') togglePause();
  });

  document.querySelectorAll('.dpad-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      audio.init();
      queueDirection(btn.dataset.dir);
    });
  });

  let touchStartX = 0;
  let touchStartY = 0;
  el.canvasStage.addEventListener('touchstart', (e) => {
    if (e.touches.length > 0) {
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    }
  }, { passive: true });

  el.canvasStage.addEventListener('touchend', (e) => {
    if (e.changedTouches.length === 0) return;
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = e.changedTouches[0].clientY - touchStartY;
    if (Math.abs(dx) < 22 && Math.abs(dy) < 22) return;

    if (Math.abs(dx) > Math.abs(dy)) {
      queueDirection(dx > 0 ? 'RIGHT' : 'LEFT');
    } else {
      queueDirection(dy > 0 ? 'DOWN' : 'UP');
    }
  }, { passive: true });

  /* =========================================================
     10. EVENT BINDINGS & BOOT
     ========================================================= */
  el.usernameForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = el.usernameInput.value.trim();
    if (!val) {
      el.usernameError.textContent = 'Username tidak boleh kosong.';
      el.usernameInput.focus();
      return;
    }
    el.usernameError.textContent = '';
    const lastUser = localStorage.getItem(STORAGE_KEYS.LAST_USERNAME);
    if (lastUser && lastUser !== val) {
      resetPlayerProgress();
    }
    state.username = val;
    localStorage.setItem(STORAGE_KEYS.USERNAME, val);
    localStorage.setItem(STORAGE_KEYS.LAST_USERNAME, val);
    audio.playClick();
    showScreen('menu');
  });

  el.btnGoPlay.addEventListener('click', () => {
    audio.playClick();
    showScreen('modes');
  });

  el.btnGoLeaderboard.addEventListener('click', () => {
    audio.playClick();
    showScreen('leaderboard');
  });

  el.btnGoSettings.addEventListener('click', () => {
    audio.playClick();
    state.settingsReturnScreen = 'menu';
    syncSettingsUI();
    showScreen('settings');
  });

  el.btnBackFromModes.addEventListener('click', () => {
    audio.playClick();
    showScreen('menu');
  });

  el.btnBackFromLb.addEventListener('click', () => {
    audio.playClick();
    showScreen('menu');
  });

  el.btnBackFromSettings.addEventListener('click', () => {
    audio.playClick();
    saveSettings();
    const targetScreen = state.settingsReturnScreen || 'menu';
    state.settingsReturnScreen = 'menu';
    showScreen(targetScreen);
    if (targetScreen === 'game') {
      updateHUD();
      renderGame();
    }
  });

  document.querySelectorAll('.mode-card').forEach(card => {
    card.addEventListener('click', () => {
      audio.playClick();
      startGame(card.dataset.mode);
    });
  });

  // Leaderboard filters & clear
  document.querySelectorAll('.filter-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      audio.playClick();
      state.lbFilter = tab.dataset.lbFilter;
      document.querySelectorAll('.filter-tab').forEach(t => t.classList.toggle('active', t === tab));
      renderLeaderboard();
    });
  });

  el.btnClearLbPrompt.addEventListener('click', () => {
    audio.playClick();
    if (!window.confirm('Yakin ingin menghapus seluruh riwayat skor lokal?')) return;
    state.leaderboard = [];
    state.lastLeaderboardId = null;
    saveLeaderboard();
    renderLeaderboard();
  });

  // Akun: ganti username & keluar game
  function saveNewUsername() {
    const val = el.settingsUsernameInput.value.trim();
    el.settingsUsernameMsg.classList.toggle('ok', !!val);
    if (!val) {
      el.settingsUsernameMsg.textContent = 'Username tidak boleh kosong.';
      el.settingsUsernameInput.focus();
      return;
    }
    const isDifferentUser = state.username && val !== state.username;
    if (isDifferentUser) {
      resetPlayerProgress();
    }
    state.username = val;
    localStorage.setItem(STORAGE_KEYS.USERNAME, val);
    localStorage.setItem(STORAGE_KEYS.LAST_USERNAME, val);
    el.valUser.textContent = val;
    el.menuGreeting.textContent = `Halo, ${val}!`;
    el.settingsUsernameMsg.textContent = isDifferentUser
      ? 'Username diganti. Data gameplay & peringkat direset dari awal.'
      : 'Username berhasil disimpan.';
  }

  el.btnSaveUsername.addEventListener('click', () => {
    audio.playClick();
    saveNewUsername();
  });

  el.settingsUsernameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') saveNewUsername();
  });

  el.btnLogout.addEventListener('click', () => {
    audio.playClick();
    if (!window.confirm('Keluar dari game dan tutup website?')) return;

    saveSettings();
    localStorage.removeItem(STORAGE_KEYS.USERNAME);
    state.username = '';
    state.status = 'idle';
    audio.stopBgm();
    el.usernameInput.value = '';
    el.usernameError.textContent = '';

    // Coba tutup tab/jendela website
    window.close();

    // Fallback jika browser memblokir window.close()
    setTimeout(() => {
      window.location.replace('about:blank');
    }, 150);
  });
  // Settings listeners
  document.querySelectorAll('[data-theme-opt]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.settings.theme = btn.dataset.themeOpt;
      applyTheme();
      saveSettings();
      audio.playClick();
    });
  });

  el.rangeSpeed.addEventListener('input', (e) => {
    state.settings.speed = Number(e.target.value);
    el.valSpeed.textContent = `${state.settings.speed} — ${SPEED_LABELS[state.settings.speed] || 'Normal'}`;
    saveSettings();
  });

  el.rangeBgm.addEventListener('input', (e) => {
    state.settings.bgmVolume = Number(e.target.value);
    el.valBgm.textContent = `${state.settings.bgmVolume}%`;
    audio.syncVolumes();
    saveSettings();
  });

  el.rangeEat.addEventListener('input', (e) => {
    state.settings.eatVolume = Number(e.target.value);
    el.valEat.textContent = `${state.settings.eatVolume}%`;
    audio.syncVolumes();
    saveSettings();
  });

  el.rangeGameOver.addEventListener('input', (e) => {
    state.settings.gameOverVolume = Number(e.target.value);
    el.valGameOver.textContent = `${state.settings.gameOverVolume}%`;
    audio.syncVolumes();
    saveSettings();
  });

  el.btnPause.addEventListener('click', () => {
    audio.playClick();
    togglePause();
  });

  el.btnQuitGame.addEventListener('click', () => {
    audio.playClick();
    quitToMenu();
  });

  window.addEventListener('resize', () => {
    if (state.currentScreen === 'game') {
      resizeCanvas();
      renderGame();
    }
  });

  // Boot
  loadPersistedData();
  syncSettingsUI();
  if (state.username) {
    showScreen('menu');
  } else {
    showScreen('username');
  }
})();