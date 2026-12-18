(() => {
  'use strict';

  /* =========================================================
     1. CONSTANTS, STORAGE & STATE
     ========================================================= */
  const STORAGE_KEYS = {
    USERNAME: 'phyton_username',
    SETTINGS: 'phyton_settings',
    HIGHSCORES: 'phyton_highscores',
    LEADERBOARD: 'phyton_leaderboard'
  };

  const GRID_SIZE = 22;
  const INITIAL_SNAKE_LENGTH = 3;
  const NORMAL_POINTS = 35;
  const GOLD_POINTS = 70;
  const FOOD_TTL_MS = 5000;
  const GOLD_SPAWN_INTERVAL_MS = 45000;
  const MAX_LEVEL = 5;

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
    leaderboard: [],
    lbFilter: 'all',
    lastLeaderboardId: null,
    currentScreen: 'username',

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
  const MODES = {
    rendah: {
      label: 'Rendah',
      baseIntervalMs: 175,
      levelSpeedStepMs: 8,
      targets: [140, 315, 525, 770, 1050]
    },
    sedang: {
      label: 'Sedang',
      baseIntervalMs: 140,
      levelSpeedStepMs: 9,
      targets: [175, 385, 630, 910, 1225]
    },
    sulit: {
      label: 'Sulit',
      baseIntervalMs: 110,
      levelSpeedStepMs: 9,
      targets: [210, 455, 735, 1050, 1400]
    }
  };

  const LEVEL_THEMES = [
    {
      name: 'Hutan Zamrud',
      dark: {
        bg1: '#051912', bg2: '#0a291e', grid: 'rgba(52, 211, 153, 0.08)',
        wall: '#2c3e2d', wallHi: '#6ee7b7', wallBorder: '#10b981',
        snakeHead: '#84cc16', snakeTail: '#10b981',
        food: '#f43f5e', foodGlow: 'rgba(244, 63, 94, 0.6)'
      },
      light: {
        bg1: '#dcfce7', bg2: '#ecfdf5', grid: 'rgba(5, 150, 105, 0.11)',
        wall: '#475569', wallHi: '#a7f3d0', wallBorder: '#059669',
        snakeHead: '#16a34a', snakeTail: '#0d9488',
        food: '#e11d48', foodGlow: 'rgba(225, 29, 72, 0.35)'
      }
    },
    {
      name: 'Malam Neon',
      dark: {
        bg1: '#090f24', bg2: '#10193a', grid: 'rgba(56, 189, 248, 0.09)',
        wall: '#1e293b', wallHi: '#7dd3fc', wallBorder: '#38bdf8',
        snakeHead: '#22d3ee', snakeTail: '#6366f1',
        food: '#fb7185', foodGlow: 'rgba(251, 113, 133, 0.6)'
      },
      light: {
        bg1: '#e0f2fe', bg2: '#f0f9ff', grid: 'rgba(2, 132, 199, 0.11)',
        wall: '#334155', wallHi: '#bae6fd', wallBorder: '#0284c7',
        snakeHead: '#0284c7', snakeTail: '#4f46e5',
        food: '#e11d48', foodGlow: 'rgba(225, 29, 72, 0.35)'
      }
    },
    {
      name: 'Gurun Senja',
      dark: {
        bg1: '#231508', bg2: '#311e0c', grid: 'rgba(251, 191, 36, 0.08)',
        wall: '#6b3410', wallHi: '#fcd34d', wallBorder: '#f59e0b',
        snakeHead: '#14b8a6', snakeTail: '#06b6d4',
        food: '#ef4444', foodGlow: 'rgba(239, 68, 68, 0.6)'
      },
      light: {
        bg1: '#fef3c7', bg2: '#fffbeb', grid: 'rgba(217, 119, 6, 0.12)',
        wall: '#78350f', wallHi: '#fde68a', wallBorder: '#d97706',
        snakeHead: '#0d9488', snakeTail: '#0284c7',
        food: '#dc2626', foodGlow: 'rgba(220, 38, 38, 0.35)'
      }
    },
    {
      name: 'Samudra Dalam',
      dark: {
        bg1: '#041424', bg2: '#082038', grid: 'rgba(34, 211, 238, 0.08)',
        wall: '#163554', wallHi: '#67e8f9', wallBorder: '#06b6d4',
        snakeHead: '#38bdf8', snakeTail: '#2563eb',
        food: '#f97316', foodGlow: 'rgba(249, 115, 22, 0.6)'
      },
      light: {
        bg1: '#cffafe', bg2: '#ecfeff', grid: 'rgba(8, 145, 178, 0.12)',
        wall: '#1e3a8a', wallHi: '#a5f3fc', wallBorder: '#0891b2',
        snakeHead: '#0284c7', snakeTail: '#1d4ed8',
        food: '#ea580c', foodGlow: 'rgba(234, 88, 12, 0.35)'
      }
    },
    {
      name: 'Arena Vulkanik',
      dark: {
        bg1: '#1a0a10', bg2: '#2b1019', grid: 'rgba(249, 115, 22, 0.09)',
        wall: '#4a1818', wallHi: '#fdba74', wallBorder: '#f97316',
        snakeHead: '#facc15', snakeTail: '#ef4444',
        food: '#22d3ee', foodGlow: 'rgba(34, 211, 238, 0.65)'
      },
      light: {
        bg1: '#ffe4e6', bg2: '#fff1f2', grid: 'rgba(225, 29, 72, 0.11)',
        wall: '#7f1d1d', wallHi: '#fed7aa', wallBorder: '#ea580c',
        snakeHead: '#d97706', snakeTail: '#dc2626',
        food: '#0891b2', foodGlow: 'rgba(8, 145, 178, 0.38)'
      }
    }
  ];

  function isSafeSpawnCell(x, y) {
    return x >= 7 && x <= 16 && y >= 9 && y <= 13;
  }

  function buildLevelWalls(level) {
    const coords = [];
    const add = (x, y) => {
      if (x >= 0 && x < GRID_SIZE && y >= 0 && y < GRID_SIZE && !isSafeSpawnCell(x, y)) {
        if (!coords.some(c => c.x === x && c.y === y)) {
          coords.push({ x, y });
        }
      }
    };

    if (level === 1) {
      [
        [3, 3], [4, 3], [3, 4],
        [18, 3], [17, 3], [18, 4],
        [3, 18], [4, 18], [3, 17],
        [18, 18], [17, 18], [18, 17]
      ].forEach(([x, y]) => add(x, y));
    } else if (level === 2) {
      for (let x = 5; x <= 8; x++) { add(x, 5); add(x, 16); }
      for (let x = 13; x <= 16; x++) { add(x, 5); add(x, 16); }
      for (let y = 7; y <= 9; y++) { add(4, y); add(17, y); }
      for (let y = 12; y <= 14; y++) { add(4, y); add(17, y); }
    } else if (level === 3) {
      for (let x = 8; x <= 13; x++) { add(x, 4); add(x, 17); }
      for (let i = 0; i < 4; i++) {
        add(3 + i, 3 + i);
        add(18 - i, 3 + i);
        add(3 + i, 18 - i);
        add(18 - i, 18 - i);
      }
    } else if (level === 4) {
      for (let y = 4; y <= 8; y++) { add(6, y); add(15, y); }
      for (let y = 13; y <= 17; y++) { add(6, y); add(15, y); }
      for (let x = 2; x <= 4; x++) { add(x, 10); add(x, 11); }
      for (let x = 17; x <= 19; x++) { add(x, 10); add(x, 11); }
      add(10, 3); add(11, 3);
      add(10, 18); add(11, 18);
    } else if (level === 5) {
      for (let x = 4; x <= 8; x++) { add(x, 3); add(x, 18); }
      for (let x = 13; x <= 17; x++) { add(x, 3); add(x, 18); }
      for (let y = 5; y <= 8; y++) { add(3, y); add(18, y); }
      for (let y = 13; y <= 16; y++) { add(3, y); add(18, y); }
      add(9, 7); add(10, 6); add(11, 6); add(12, 7);
      add(9, 15); add(10, 16); add(11, 16); add(12, 15);
      add(5, 10); add(5, 11); add(16, 10); add(16, 11);
    }

    return coords;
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
        this.ctx.resume().catch(() => {});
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
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now);
          g.gain.setValueAtTime(0.42, now);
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
    lbConfirmBox: document.getElementById('lbConfirmBox'),
    btnConfirmClearLb: document.getElementById('btnConfirmClearLb'),
    btnCancelClearLb: document.getElementById('btnCancelClearLb'),
    lbTableBody: document.getElementById('lbTableBody'),
    lbEmptyState: document.getElementById('lbEmptyState'),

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
    hudThemeName: document.getElementById('hudThemeName'),
    hudLevel: document.getElementById('hudLevel'),
    hudScoreTarget: document.getElementById('hudScoreTarget'),
    hudHighScore: document.getElementById('hudHighScore'),
    hudGoldTimer: document.getElementById('hudGoldTimer'),
    hudProgressPct: document.getElementById('hudProgressPct'),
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
    }

    try {
      const savedSettings = JSON.parse(localStorage.getItem(STORAGE_KEYS.SETTINGS));
      if (savedSettings && typeof savedSettings === 'object') {
        state.settings = { ...DEFAULT_SETTINGS, ...savedSettings };
      }
    } catch (_) {}

    try {
      const savedHs = JSON.parse(localStorage.getItem(STORAGE_KEYS.HIGHSCORES));
      if (savedHs && typeof savedHs === 'object') {
        state.highScores = { ...state.highScores, ...savedHs };
      }
    } catch (_) {}

    try {
      const savedLb = JSON.parse(localStorage.getItem(STORAGE_KEYS.LEADERBOARD));
      if (Array.isArray(savedLb)) {
        state.leaderboard = savedLb;
      }
    } catch (_) {}
  }

  function saveSettings() {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(state.settings));
  }

  function saveHighScores() {
    localStorage.setItem(STORAGE_KEYS.HIGHSCORES, JSON.stringify(state.highScores));
  }

  function saveLeaderboard() {
    localStorage.setItem(STORAGE_KEYS.LEADERBOARD, JSON.stringify(state.leaderboard));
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
        <td>Lv. ${item.level}</td>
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
    Object.entries(screens).forEach(([key, node]) => {
      node.classList.toggle('active', key === name);
    });

    if (name === 'menu') {
      el.menuGreeting.textContent = `Halo, ${state.username}!`;
    } else if (name === 'modes') {
      el.hsRendah.textContent = `HS: ${state.highScores.rendah}`;
      el.hsSedang.textContent = `HS: ${state.highScores.sedang}`;
      el.hsSulit.textContent = `HS: ${state.highScores.sulit}`;
    } else if (name === 'leaderboard') {
      el.lbConfirmBox.hidden = true;
      renderLeaderboard();
    } else if (name === 'game') {
      resizeCanvas();
    }
  }

  function syncSettingsUI() {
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
    const maxW = Math.min(540, window.innerWidth - 44);
    const maxH = Math.min(540, window.innerHeight - 340);
    const raw = Math.max(280, Math.min(maxW, maxH));
    const cell = Math.floor(raw / GRID_SIZE);
    canvasCssSize = cell * GRID_SIZE;

    const dpr = window.devicePixelRatio || 1;
    el.canvas.style.width = `${canvasCssSize}px`;
    el.canvas.style.height = `${canvasCssSize}px`;
    el.canvas.width = Math.floor(canvasCssSize * dpr);
    el.canvas.height = Math.floor(canvasCssSize * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function getLevelTheme() {
    const idx = Math.min(state.level - 1, LEVEL_THEMES.length - 1);
    const t = LEVEL_THEMES[idx];
    return {
      name: t.name,
      palette: state.settings.theme === 'dark' ? t.dark : t.light
    };
  }

  function hexToRgb(hex) {
    const num = parseInt(hex.replace('#', ''), 16);
    return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
  }

  function lerpColor(hexA, hexB, t) {
    const a = hexToRgb(hexA);
    const b = hexToRgb(hexB);
    return `rgb(${Math.round(a.r + (b.r - a.r) * t)}, ${Math.round(a.g + (b.g - a.g) * t)}, ${Math.round(a.b + (b.b - a.b) * t)})`;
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
    const { palette } = getLevelTheme();

    // 1. Dynamic level background
    const bgGrad = ctx.createLinearGradient(0, 0, canvasCssSize, canvasCssSize);
    bgGrad.addColorStop(0, palette.bg1);
    bgGrad.addColorStop(1, palette.bg2);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, canvasCssSize, canvasCssSize);

    // 2. Subtle grid texture
    ctx.strokeStyle = palette.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 1; i < GRID_SIZE; i++) {
      const p = i * cell;
      ctx.moveTo(p, 0);
      ctx.lineTo(p, canvasCssSize);
      ctx.moveTo(0, p);
      ctx.lineTo(canvasCssSize, p);
    }
    ctx.stroke();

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

      // Leaf/stem accent & highlight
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
    el.hudThemeName.textContent = `Level ${state.level}: ${themeInfo.name}`;
    el.hudLevel.textContent = `${state.level} / ${MAX_LEVEL}`;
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
    el.hudProgressPct.textContent = `${pct}%`;
    el.hudLevelBar.style.width = `${pct}%`;

    const foodSec = Math.max(0, state.foodRemainingMs / 1000);
    const foodPct = Math.max(0, Math.min(100, (state.foodRemainingMs / FOOD_TTL_MS) * 100));
    el.hudFoodSec.textContent = `${foodSec.toFixed(1)}d`;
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
    state.walls = buildLevelWalls(1);
    state.goldFood = null;
    state.goldSpawnTimerMs = GOLD_SPAWN_INTERVAL_MS;

    resetSnake();
    spawnNormalFood(false);

    state.status = 'playing';
    state.tickAccumulator = 0;
    state.lastFrameTime = performance.now();

    el.btnPause.textContent = 'Pause';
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
      el.btnPause.textContent = 'Lanjut';
      showOverlay({
        badge: 'PAUSED',
        badgeBg: 'rgba(56, 189, 248, 0.28)',
        title: 'Permainan Dijeda',
        desc: 'Timer makanan & bintang emas ikut berhenti. Tekan Space / P untuk lanjut.',
        buttons: [
          { label: 'Lanjut Bermain', primary: true, onClick: togglePause },
          { label: 'Restart Mode', primary: false, onClick: () => startGame(state.mode) },
          { label: 'Kembali ke Menu', primary: false, onClick: quitToMenu }
        ]
      });
    } else if (state.status === 'paused') {
      state.status = 'playing';
      el.btnPause.textContent = 'Pause';
      state.lastFrameTime = performance.now();
      hideOverlay();
    }
  }

  function triggerLevelUp() {
    state.level += 1;
    state.levelStartScore = state.score;
    state.status = 'levelup';
    state.levelUpCountdown = 3.0;
    state.walls = buildLevelWalls(state.level);
    state.goldFood = null;

    resetSnake();
    spawnNormalFood(false);
    updateHUD();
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
      desc: `Hebat, ${state.username}! Semua 5 Level pada Mode ${MODES[state.mode].label} selesai dengan skor ${state.score}.`,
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
    if (state.score > state.highScores[state.mode]) {
      state.highScores[state.mode] = state.score;
      saveHighScores();
    }
  }

  function quitToMenu() {
    state.status = 'idle';
    audio.stopBgm();
    hideOverlay();
    el.btnPause.textContent = 'Pause';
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
    state.username = val;
    localStorage.setItem(STORAGE_KEYS.USERNAME, val);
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
    showScreen('menu');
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
    el.lbConfirmBox.hidden = false;
  });

  el.btnCancelClearLb.addEventListener('click', () => {
    audio.playClick();
    el.lbConfirmBox.hidden = true;
  });

  el.btnConfirmClearLb.addEventListener('click', () => {
    audio.playClick();
    state.leaderboard = [];
    state.lastLeaderboardId = null;
    saveLeaderboard();
    el.lbConfirmBox.hidden = true;
    renderLeaderboard();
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
