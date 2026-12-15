import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { WeaponSystem } from './weapons.js';

// ============================================================================
// SUPABASE REALTIME CONFIGURATION (Online Multiplayer)
// ============================================================================
// How to enable Online Multiplayer (no database tables required):
//   1. Create a free project at https://supabase.com
//   2. Open Project Settings -> API
//   3. Copy your Project URL and Publishable (anon public) Key below.
//   4. Ensure Realtime is enabled (enabled by default on new projects).
//
// Leave both empty to play Single Player vs. CPU immediately without errors!
const SUPABASE_URL = 'https://cthglidwiigaffhrqgzu.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_euNvd8tZPcI9M3rIJiJDEg_tlFq05OF';

// ============================================================================
// GAME CONSTANTS & PLAYER PALETTE
// ============================================================================
const MAZE_SIZE = 19;               // 19x19 tile maze
const TILE_SIZE = 2.0;              // World units per tile (38x38 arena)
const HALF_WORLD = (MAZE_SIZE * TILE_SIZE) / 2;
const WALL_HEIGHT = 1.65;
const MATCH_DURATION = 120;         // 2 minutes (02:00)

const PLAYER_RADIUS = 0.44;
const PLAYER_SPEED = 5.4;           // World units / sec
const SHOTGUN_COOLDOWN = 0.45;      // High-frequency snappy shotgun fire (~2.2 shots/sec)
const SHOTGUN_PELLETS = 4;          // 4-pellet spread
const SHOTGUN_SPREAD = 0.42;        // ~24 degrees total cone (radians)
const PELLET_SPEED = 19.5;          // World units / sec
const PELLET_RANGE = 8.4;           // ~4.2 tiles short-range shotgun
const HIT_INVULN_TIME = 0.5;        // 0.5s invulnerability after a blast
const SAME_SHOT_GRACE = 0.14;       // Allows all 4 pellets of ONE blast to connect
const KNOCKBACK_FORCE = 7.6;

const INITIAL_COINS = 50;
const MIN_COINS_THRESHOLD = 35;
const COIN_RESPAWN_MIN = 2.0;
const COIN_RESPAWN_MAX = 3.0;
const CHEST_FIRST_SPAWN = 16;
const CHEST_RESPAWN_INTERVAL = 28;
const CHEST_BONUS_COINS = 8;

const BOSS_SPAWN_TIME = 30;         // Spawns during the final 30 seconds (00:30)
const BOSS_RADIUS = 0.85;           // Larger slam & shotgun hitbox matching 2x giant Boss
const BOSS_WALL_RADIUS = 0.44;      // Sleek corridor sliding radius (never wedges in halls)
const BOSS_BASE_SPEED = 5.30;       // Relentless chase right behind player speed (5.4)
const BOSS_SLOW_MULT = 0.52;        // Slows down to ~52% when shot by a player
const BOSS_SLOW_DURATION = 0.65;    // Seconds slowed per shotgun blast
const BOSS_DETECT_RANGE = 16.5;     // Actively locks onto nearby characters within ~8.25 tiles
const BOSS_HIT_IMMUNITY = 2.8;      // Immunity after a slam so Boss pivots to hunt others!
const BOSS_KNOCKBACK = 10.5;
const BOSS_COIN_DROP_RATIO = 0.10;  // Drops 10% of the slammed player's coins

// Boss count scales with total players (humans + bots) in the match:
// 1-3 players -> 1 Boss | 4 -> 2 | 5 -> 3 | 6 -> 4 | 7 -> 5 | 8 -> 6 (players - 2)
function getBossCountForPlayers(playerCount) {
  return playerCount <= 3 ? 1 : playerCount - 2;
}

// Normal killable enemies (appear 1 minute into the match, one-time wave)
const MINION_SPAWN_TIME = 60;       // 01:00 remaining (1 minute after game start)
const MINION_PER_PLAYER = 3;        // Total normal enemies = playerCount * 3
const MINION_MAX_HP = 3;            // 1 pellet = 1 hit -> dies after 3 pellet hits
const MINION_RADIUS = 0.44;         // Same size as player characters
const MINION_SPEED = 4.25;          // Active chase & patrol, kiteable with shotgun
const MINION_DETECT_RANGE = 12.0;   // Chases nearby players within ~6 tiles
const MINION_HIT_IMMUNITY = 1.8;    // Anti-stunlock immunity on minion hit
const MINION_KNOCKBACK = 7.2;
const MINION_COIN_DROP_RATIO = 0.05;// Drops 5% of the hit player's coins onto floor
const MINION_KILL_COINS = 3;        // Bursts 3 bonus gold coins onto floor when killed

const PLAYER_COLORS = [
  {
    id: 'TOMMY',
    name: 'Tommy',
    hex: '#ef4444',
    num: 0xef4444,
    dark: 0x991b1b,
    hat: 'bandana',
    glb: 'Character/Roster/P1_Tommy.glb',
    portrait: 'Character/Roster/P1_Tommy.png',
    topY: 1.26,
  },
  {
    id: 'LILY',
    name: 'Lily',
    hex: '#2dd4bf',
    num: 0x2dd4bf,
    dark: 0x0f766e,
    hat: 'cap',
    glb: 'Character/Roster/P2_Lily.glb',
    portrait: 'Character/Roster/P2_Lily.png',
    topY: 1.24,
  },
  {
    id: 'SOPHIE',
    name: 'Princess Sophie',
    hex: '#f472b6',
    num: 0xf472b6,
    dark: 0xbe185d,
    hat: 'cap',
    glb: 'Character/Roster/P3_PrincessSophie.glb',
    portrait: 'Character/Roster/P3_PrincessSophie.png',
    topY: 1.35,
  },
  {
    id: 'REX',
    name: 'Rex',
    hex: '#22c55e',
    num: 0x22c55e,
    dark: 0x15803d,
    hat: 'helmet',
    glb: 'Character/Roster/P4_Rex.glb',
    portrait: 'Character/Roster/P4_Rex.png',
    topY: 1.28,
  },
  {
    id: 'BARKLEY',
    name: 'Barkley',
    hex: '#3b82f6',
    num: 0x3b82f6,
    dark: 0x1d4ed8,
    hat: 'explorer',
    glb: 'Character/Roster/P5_Barkley.glb',
    portrait: 'Character/Roster/P5_Barkley.png',
    topY: 1.22,
  },
  {
    id: 'FELIX',
    name: 'Felix',
    hex: '#a855f7',
    num: 0xa855f7,
    dark: 0x6b21a8,
    hat: 'hood',
    glb: 'Character/Roster/P6_Felix.glb',
    portrait: 'Character/Roster/P6_Felix.png',
    topY: 1.31,
  },
  {
    id: 'SLIME',
    name: 'Slime',
    hex: '#facc15',
    num: 0xfacc15,
    dark: 0xb45309,
    hat: 'hardhat',
    glb: 'Character/Roster/P7_Slime.glb',
    portrait: 'Character/Roster/P7_Slime.png',
    topY: 1.33,
  },
  {
    id: 'BUNNY',
    name: 'Bunny',
    hex: '#fb923c',
    num: 0xfb923c,
    dark: 0xc2410c,
    hat: 'bandana',
    glb: 'Character/Roster/P8_Bunny.glb',
    portrait: 'Character/Roster/P8_Bunny.png',
    topY: 1.50,
  },
];

const BOT_NAMES = PLAYER_COLORS.map((c) => c.id);
const AXIS_X = new THREE.Vector3(1, 0, 0);
const TMP_QUAT = new THREE.Quaternion();
const TMP_VEC3 = new THREE.Vector3();
const TMP_PROJ_VEC = new THREE.Vector3();
const TMP_SPEC_VEC = new THREE.Vector3();
const BFS_VISITED = new Uint8Array(MAZE_SIZE * MAZE_SIZE);
const BFS_PARENT = new Int16Array(MAZE_SIZE * MAZE_SIZE);
const BFS_QUEUE = new Int16Array(MAZE_SIZE * MAZE_SIZE);

// ============================================================================
// UTILITY FUNCTIONS & DETERMINISTIC RNG
// ============================================================================
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  return a + diff * t;
}

function tileToWorld(tx, tz) {
  return {
    x: (tx + 0.5) * TILE_SIZE - HALF_WORLD,
    z: (tz + 0.5) * TILE_SIZE - HALF_WORLD,
  };
}

function worldToTile(wx, wz) {
  return {
    tx: Math.floor((wx + HALF_WORLD) / TILE_SIZE),
    tz: Math.floor((wz + HALF_WORLD) / TILE_SIZE),
  };
}

function formatTime(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function uid() {
  return 'p_' + Math.random().toString(36).slice(2, 10);
}

// ============================================================================
// PROCEDURAL WEB AUDIO SFX ENGINE (Zero external audio files needed)
// ============================================================================
class SoundFX {
  constructor() {
    this.ctx = null;
    this.masterOut = null;
    this.muted = false;
    this.musicMuted = false;
    this.musicGain = null;
    this.musicMode = 'off'; // 'off' | 'normal' | 'boss'
    this.musicTimer = null;
    this.musicStep = 0;

    // Auto-unlock Web Audio on ANY user gesture (critical for iOS Safari, Android Chrome & Online clients)
    const gestureUnlock = () => this.unlock();
    ['pointerdown', 'touchstart', 'touchend', 'click', 'keydown'].forEach((evt) => {
      window.addEventListener(evt, gestureUnlock, { passive: true, capture: true });
    });
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        this.ctx = new AC();
        // Soft limiter/compressor so punchy SFX + BGM stay loud, clean, and never clip
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -10;
        comp.knee.value = 18;
        comp.ratio.value = 6;
        comp.attack.value = 0.005;
        comp.release.value = 0.15;
        comp.connect(this.ctx.destination);
        this.masterOut = comp;

        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = this.musicMuted ? 0 : 0.52;
        this.musicGain.connect(this.masterOut);

        // Pre-allocate reusable noise buffer once (zero GC churn on drums & shotgun!)
        const nLen = Math.floor(this.ctx.sampleRate * 0.25);
        this.noiseBuf = this.ctx.createBuffer(1, nLen, this.ctx.sampleRate);
        const nd = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < nLen; i++) nd[i] = Math.random() * 2 - 1;
      }
    }
    if (this.ctx) {
      if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') {
        this.ctx.resume().catch(() => {});
      }
      // iOS Safari hardware audio wake-up (1-sample silent buffer inside user gesture)
      try {
        const silent = this.ctx.createBuffer(1, 1, 22050);
        const src = this.ctx.createBufferSource();
        src.buffer = silent;
        src.connect(this.ctx.destination);
        src.start(0);
      } catch (_) {}
    }
  }

  get out() {
    return this.masterOut || (this.ctx ? this.ctx.destination : null);
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  toggleMusic() {
    this.musicMuted = !this.musicMuted;
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(this.musicMuted ? 0 : 0.52, this.ctx.currentTime, 0.05);
    }
    return this.musicMuted;
  }

  startMusic(mode = 'normal') {
    this.unlock();
    if (this.musicMode === mode && this.musicTimer) return;
    this.stopMusic();
    this.musicMode = mode;
    this.musicStep = 0;

    // Step duration in ms (16th-note arcade groove: 126 BPM normal, 156 BPM boss!)
    const stepMs = mode === 'boss' ? 96 : 119;
    this.playMusicStep();
    this.musicTimer = setInterval(() => this.playMusicStep(), stepMs);
  }

  setMusicMode(mode) {
    if (this.musicMode === mode) return;
    if (mode === 'off') {
      this.stopMusic();
    } else {
      this.startMusic(mode);
    }
  }

  stopMusic() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    this.musicMode = 'off';
  }

  playSynthNote(freq, dur, type, vol, startTime, filterFreq = 2200) {
    if (!this.ctx || !this.musicGain || !freq) return;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, startTime);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(vol, startTime + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

    osc.connect(filter).connect(g).connect(this.musicGain);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.02);
  }

  playDrum(kind, startTime, vol = 0.28) {
    if (!this.ctx || !this.musicGain) return;
    if (kind === 'kick') {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(135, startTime);
      osc.frequency.exponentialRampToValueAtTime(38, startTime + 0.09);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol, startTime);
      g.gain.exponentialRampToValueAtTime(0.001, startTime + 0.11);
      osc.connect(g).connect(this.musicGain);
      osc.start(startTime);
      osc.stop(startTime + 0.12);
    } else {
      // Crisp hi-hat / snare tick reusing pre-allocated noise buffer
      if (!this.noiseBuf) return;
      const dur = kind === 'snare' ? 0.08 : 0.032;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(kind === 'snare' ? 1400 : 5200, startTime);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol, startTime);
      g.gain.exponentialRampToValueAtTime(0.001, startTime + dur);
      src.connect(hp).connect(g).connect(this.musicGain);
      src.start(startTime, 0, dur);
    }
  }

  playMusicStep() {
    if (!this.ctx || this.musicMuted || this.musicMode === 'off') return;
    if (this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime + 0.01;
    const step = this.musicStep % 32;
    this.musicStep++;

    if (this.musicMode === 'normal') {
      // Upbeat, adventurous D-minor / F-major arcade dungeon groove
      const bass = [
        146.83, 0, 146.83, 0, 220.0, 0, 174.61, 0,
        130.81, 0, 130.81, 0, 196.0, 0, 164.81, 0,
        116.54, 0, 116.54, 0, 174.61, 0, 146.83, 0,
        130.81, 0, 146.83, 0, 164.81, 0, 196.0, 0,
      ];
      const lead = [
        587.33, 0, 659.25, 698.46, 0, 587.33, 440.0, 0,
        523.25, 0, 587.33, 659.25, 0, 523.25, 392.0, 0,
        466.16, 0, 523.25, 587.33, 0, 698.46, 659.25, 0,
        587.33, 523.25, 440.0, 0, 523.25, 587.33, 659.25, 0,
      ];
      const chord = [293.66, 261.63, 233.08, 261.63][Math.floor(step / 8)];

      if (bass[step]) this.playSynthNote(bass[step], 0.16, 'triangle', 0.44, now, 1000);
      if (lead[step]) this.playSynthNote(lead[step], 0.15, 'square', 0.24, now, 2200);
      if (step % 4 === 2) this.playSynthNote(chord, 0.12, 'triangle', 0.16, now, 1400);

      if (step % 4 === 0) this.playDrum('kick', now, 0.42);
      if (step % 8 === 4) this.playDrum('snare', now, 0.22);
      if (step % 2 === 1) this.playDrum('hat', now, 0.10);
    } else {
      // Intense Boss Chase Mode! Fast, dark driving Phrygian/minor synth tension
      const bass = [
        110.0, 110.0, 0, 110.0, 116.54, 0, 110.0, 98.0,
        110.0, 110.0, 0, 130.81, 123.47, 0, 116.54, 98.0,
        87.31, 87.31, 0, 87.31, 98.0, 0, 110.0, 0,
        82.41, 82.41, 98.0, 110.0, 116.54, 110.0, 98.0, 82.41,
      ];
      const lead = [
        440.0, 0, 466.16, 440.0, 523.25, 0, 466.16, 440.0,
        587.33, 0, 523.25, 466.16, 440.0, 0, 392.0, 0,
        349.23, 0, 440.0, 466.16, 523.25, 0, 587.33, 659.25,
        698.46, 659.25, 587.33, 523.25, 466.16, 440.0, 392.0, 329.63,
      ];

      if (bass[step]) this.playSynthNote(bass[step], 0.11, 'sawtooth', 0.34, now, 900);
      if (lead[step]) this.playSynthNote(lead[step], 0.11, 'square', 0.26, now, 2600);

      if (step % 4 === 0 || step % 16 === 10) this.playDrum('kick', now, 0.50);
      if (step % 4 === 2) this.playDrum('snare', now, 0.26);
      this.playDrum('hat', now, step % 2 === 0 ? 0.12 : 0.07);
    }
  }

  playShotgun(volume = 0.44) {
    if (this.muted || !this.ctx || !this.out) return;
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    const now = this.ctx.currentTime;

    // Punchy noise burst reusing pre-allocated buffer
    if (this.noiseBuf) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuf;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1800, now);
      filter.frequency.exponentialRampToValueAtTime(240, now + 0.2);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

      noise.connect(filter).connect(gain).connect(this.out);
      noise.start(now, 0, 0.22);
    }

    // Low boom thump
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.14);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(volume * 0.9, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(og).connect(this.out);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  playCoin(pitchOffset = 0) {
    if (this.muted || !this.ctx || !this.out) return;
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    const base = 920 + pitchOffset * 80;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.setValueAtTime(base * 1.32, now + 0.055);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.26, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    osc.connect(gain).connect(this.out);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  playHitSteal() {
    if (this.muted || !this.ctx || !this.out) return;
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(90, now + 0.12);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain).connect(this.out);
    osc.start(now);
    osc.stop(now + 0.15);
    this.playCoin(2);
  }

  playChest() {
    if (this.muted || !this.ctx || !this.out) return;
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    const notes = [523.25, 659.25, 783.99, 1046.5];
    const now = this.ctx.currentTime;
    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.07);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.28, now + i * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.26);
      osc.connect(gain).connect(this.out);
      osc.start(now + i * 0.07);
      osc.stop(now + i * 0.07 + 0.28);
    });
  }

  playTick() {
    if (this.muted || !this.ctx || !this.out) return;
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(660, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain).connect(this.out);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  playCountdownBeep(isGo = false) {
    if (this.muted || !this.ctx || !this.out) return;
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = isGo ? 'triangle' : 'square';
    osc.frequency.setValueAtTime(isGo ? 880 : 440, now);
    if (isGo) osc.frequency.setValueAtTime(1174.66, now + 0.09);
    const dur = isGo ? 0.34 : 0.16;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(isGo ? 0.34 : 0.20, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g).connect(this.out);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  playMonsterRoar() {
    if (this.muted || !this.ctx || !this.out) return;
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.72);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(750, now);
    filter.frequency.exponentialRampToValueAtTime(180, now + 0.72);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.48, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.76);
    osc.connect(filter).connect(g).connect(this.out);
    osc.start(now);
    osc.stop(now + 0.78);

    const osc2 = this.ctx.createOscillator();
    osc2.type = 'square';
    osc2.frequency.setValueAtTime(75, now);
    osc2.frequency.exponentialRampToValueAtTime(34, now + 0.65);
    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.28, now);
    g2.gain.exponentialRampToValueAtTime(0.001, now + 0.68);
    osc2.connect(filter).connect(g2).connect(this.out);
    osc2.start(now);
    osc2.stop(now + 0.7);
  }

  playArmorClang() {
    if (this.muted || !this.ctx || !this.out) return;
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(175, now + 0.14);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(g).connect(this.out);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  playMonsterSlam() {
    if (this.muted || !this.ctx || !this.out) return;
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(30, now + 0.28);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.48, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.30);
    osc.connect(g).connect(this.out);
    osc.start(now);
    osc.stop(now + 0.32);
    this.playCoin(-3);
  }
}

const sfx = new SoundFX();

// ============================================================================
// PROCEDURAL CANVAS TEXTURES (Dungeon Bricks, Stone Floor, Crates)
// ============================================================================
function createBrickSideTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');

  // Mortar background
  ctx.fillStyle = '#2d1c19';
  ctx.fillRect(0, 0, 256, 256);

  const rows = 6;
  const cols = 4;
  const rh = 256 / rows;
  const cw = 256 / cols;
  const shades = ['#7d4436', '#8a4c3d', '#6e3a2e', '#753f32', '#945242'];

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const bx = col * cw + offset + 3;
      const by = r * rh + 3;
      const bw = cw - 6;
      const bh = rh - 6;

      ctx.fillStyle = shades[(r * 7 + col * 3 + 11) % shades.length];
      ctx.fillRect(bx, by, bw, bh);

      // Subtle brick top highlight and bottom shadow
      ctx.fillStyle = 'rgba(255, 210, 180, 0.14)';
      ctx.fillRect(bx, by, bw, 5);
      ctx.fillStyle = 'rgba(20, 10, 8, 0.25)';
      ctx.fillRect(bx, by + bh - 5, bw, 5);
    }
  }

  // Dark weathered stone base rim
  ctx.fillStyle = 'rgba(18, 12, 12, 0.45)';
  ctx.fillRect(0, 236, 256, 20);
  // Top trim highlight
  ctx.fillStyle = '#a06454';
  ctx.fillRect(0, 0, 256, 9);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createBrickTopTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#5c362d';
  ctx.fillRect(0, 0, 128, 128);

  // Subtle recessed stone block cap
  ctx.fillStyle = '#4d2c25';
  ctx.fillRect(10, 10, 108, 108);

  // Outer warm bevel
  ctx.strokeStyle = '#a46352';
  ctx.lineWidth = 7;
  ctx.strokeRect(3, 3, 122, 122);

  // Subtle stone speckles
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,215,190,0.06)' : 'rgba(0,0,0,0.12)';
    ctx.fillRect((i * 37) % 120 + 4, (i * 53) % 120 + 4, 4, 4);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFloorTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');

  // Deep grout base
  ctx.fillStyle = '#363b42';
  ctx.fillRect(0, 0, 256, 256);

  const tiles = 4;
  const sz = 256 / tiles;
  const greys = ['#5c616a', '#555b63', '#636972', '#525760', '#5f656e'];

  for (let y = 0; y < tiles; y++) {
    for (let x = 0; x < tiles; x++) {
      const px = x * sz + 3;
      const py = y * sz + 3;
      const pw = sz - 6;
      const ph = sz - 6;

      ctx.fillStyle = greys[(x * 5 + y * 3) % greys.length];
      ctx.beginPath();
      ctx.roundRect(px, py, pw, ph, 6);
      ctx.fill();

      // Subtle bevel highlight
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(px + 4, py + 3, pw - 8, 4);
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fillRect(px + 4, py + ph - 6, pw - 8, 4);

      // Occasional stone crack
      if ((x + y * 2) % 5 === 0) {
        ctx.strokeStyle = 'rgba(25, 28, 34, 0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(px + 12, py + 15);
        ctx.lineTo(px + 26, py + 28);
        ctx.lineTo(px + 20, py + 42);
        ctx.stroke();
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(MAZE_SIZE / 2, MAZE_SIZE / 2);
  return tex;
}

function createCrateTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');

  // Plank background
  ctx.fillStyle = '#8b5a2b';
  ctx.fillRect(0, 0, 128, 128);

  // Horizontal planks
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#9c6734' : '#855529';
    ctx.fillRect(0, i * 32 + 2, 128, 28);
    ctx.fillStyle = '#472a12';
    ctx.fillRect(0, i * 32, 128, 3);
  }

  // Diagonal brace
  ctx.strokeStyle = '#a8723d';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(14, 114);
  ctx.lineTo(114, 14);
  ctx.stroke();

  // Outer frame
  ctx.strokeStyle = '#70451f';
  ctx.lineWidth = 18;
  ctx.strokeRect(9, 9, 110, 110);
  ctx.strokeStyle = '#3b210d';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, 124, 124);
  ctx.strokeRect(18, 18, 92, 92);

  // Corner iron nails
  ctx.fillStyle = '#2e2520';
  [10, 118].forEach((nx) => {
    [10, 118].forEach((ny) => {
      ctx.beginPath();
      ctx.arc(nx, ny, 3.5, 0, Math.PI * 2);
      ctx.fill();
    });
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ============================================================================
// LOOP-HEAVY 19x19 MAZE GENERATOR (Seeded & Minimal Dead Ends)
// ============================================================================
function generateMaze(seed) {
  const rng = mulberry32(seed);
  // 1 = solid brick wall, 0 = walkable floor
  const grid = Array.from({ length: MAZE_SIZE }, () => Array(MAZE_SIZE).fill(1));

  // Step 1: Randomized DFS on odd coordinates
  const dirs = [
    [0, -2],
    [2, 0],
    [0, 2],
    [-2, 0],
  ];

  function carve(x, z) {
    grid[z][x] = 0;
    const order = dirs.slice().sort(() => rng() - 0.5);
    for (const [dx, dz] of order) {
      const nx = x + dx;
      const nz = z + dz;
      if (nx > 0 && nx < MAZE_SIZE - 1 && nz > 0 && nz < MAZE_SIZE - 1 && grid[nz][nx] === 1) {
        grid[z + dz / 2][x + dx / 2] = 0;
        carve(nx, nz);
      }
    }
  }
  carve(1, 1);

  // Step 2: Open central 3x3 bonus plaza (tiles 8..10, 8..10) + 4 cardinal entries
  for (let z = 8; z <= 10; z++) {
    for (let x = 8; x <= 10; x++) {
      grid[z][x] = 0;
    }
  }
  grid[7][9] = 0;
  grid[11][9] = 0;
  grid[9][7] = 0;
  grid[9][11] = 0;

  // Step 3: Carve extra loops for fast flanks and chases (~34% of dividing walls)
  for (let z = 1; z < MAZE_SIZE - 1; z++) {
    for (let x = 1; x < MAZE_SIZE - 1; x++) {
      if (grid[z][x] !== 1) continue;
      const horizOpen = grid[z][x - 1] === 0 && grid[z][x + 1] === 0;
      const vertOpen = grid[z - 1][x] === 0 && grid[z + 1][x] === 0;
      if ((horizOpen || vertOpen) && rng() < 0.34) {
        grid[z][x] = 0;
      }
    }
  }

  // Step 4: Eliminate dead ends so players can't easily get corner-trapped
  const card = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  for (let pass = 0; pass < 3; pass++) {
    for (let z = 1; z < MAZE_SIZE - 1; z++) {
      for (let x = 1; x < MAZE_SIZE - 1; x++) {
        if (grid[z][x] !== 0) continue;
        let openCount = 0;
        const removable = [];
        for (const [dx, dz] of card) {
          const nx = x + dx;
          const nz = z + dz;
          if (grid[nz][nx] === 0) {
            openCount++;
          } else if (nx > 0 && nx < MAZE_SIZE - 1 && nz > 0 && nz < MAZE_SIZE - 1) {
            // Prefer removing a wall that opens into another walkable tile
            const nnx = nx + dx;
            const nnz = nz + dz;
            if (nnx > 0 && nnx < MAZE_SIZE - 1 && nnz > 0 && nnz < MAZE_SIZE - 1 && grid[nnz][nnx] === 0) {
              removable.push([nx, nz]);
            }
          }
        }
        if (openCount <= 1 && removable.length > 0) {
          const pick = removable[Math.floor(rng() * removable.length)];
          grid[pick[1]][pick[0]] = 0;
        }
      }
    }
  }

  // Step 5: Pick 8 well-spaced spawn tiles around the arena
  const preferredSpawns = [
    [1, 1], [17, 1], [1, 17], [17, 17],
    [9, 1], [9, 17], [1, 9], [17, 9],
  ];
  const spawns = preferredSpawns.map(([sx, sz]) => {
    grid[sz][sx] = 0;
    // Guarantee at least 1 neighbor open
    if (sx === 1) grid[sz][2] = 0;
    if (sx === 17) grid[sz][16] = 0;
    if (sz === 1) grid[2][sx] = 0;
    if (sz === 17) grid[16][sx] = 0;
    return { tx: sx, tz: sz };
  });

  // Step 6: Place decorative tactical wooden crates tucked against walls
  // (Sized smaller than half-tile so corridors stay smoothly passable while offering cover!)
  const crates = [];
  const spawnSet = new Set(spawns.map((s) => `${s.tx},${s.tz}`));

  for (let z = 1; z < MAZE_SIZE - 1; z++) {
    for (let x = 1; x < MAZE_SIZE - 1; x++) {
      if (grid[z][x] !== 0) continue;
      if (x >= 7 && x <= 11 && z >= 7 && z <= 11) continue; // Keep center clear
      if (spawnSet.has(`${x},${z}`)) continue;

      // Only place near an adjacent wall in wider spots (>= 2 open neighbors)
      let openN = 0;
      const wallSides = [];
      for (const [dx, dz] of card) {
        if (grid[z + dz][x + dx] === 0) openN++;
        else wallSides.push([dx, dz]);
      }
      if (openN >= 2 && wallSides.length >= 1 && rng() < 0.12 && crates.length < 22) {
        const [wx, wz] = wallSides[Math.floor(rng() * wallSides.length)];
        const base = tileToWorld(x, z);
        const crateHalf = 0.36;
        // Tuck right against the wall face
        const cx = base.x + wx * (TILE_SIZE * 0.5 - crateHalf - 0.04);
        const cz = base.z + wz * (TILE_SIZE * 0.5 - crateHalf - 0.04);
        crates.push({ x: cx, z: cz, half: crateHalf, tx: x, tz: z });
      }
    }
  }

  // Step 7: Place wall-mounted torches on south-facing & side walls
  const torches = [];
  for (let z = 0; z < MAZE_SIZE - 1; z++) {
    for (let x = 1; x < MAZE_SIZE - 1; x++) {
      if (grid[z][x] === 1 && grid[z + 1][x] === 0 && rng() < 0.24) {
        const w = tileToWorld(x, z);
        torches.push({ x: w.x, z: w.z + TILE_SIZE * 0.5 + 0.08, dir: 'south' });
      }
    }
  }
  // Ensure 4 central courtyard braziers for dramatic central glow
  const brazierTiles = [
    [8, 8], [10, 8], [8, 10], [10, 10],
  ];

  return { grid, spawns, crates, torches, brazierTiles };
}

// ============================================================================
// 3D MESH BUILDERS (Characters, Crown, Coins, Chest, Torches)
// ============================================================================
function createCharacterMesh(colorSpec) {
  const root = new THREE.Group();

  const suitMat = new THREE.MeshStandardMaterial({
    color: colorSpec.num,
    roughness: 0.45,
    metalness: 0.08,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: colorSpec.dark,
    roughness: 0.55,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xf7caa2,
    roughness: 0.6,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x262933,
    roughness: 0.7,
  });
  const gunMetalMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.35,
    metalness: 0.75,
  });
  const gunWoodMat = new THREE.MeshStandardMaterial({
    color: 0x8a4b25,
    roughness: 0.65,
  });

  // Ground shadow & colored base ring
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.46, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.38, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const baseRing = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.52, 24),
    new THREE.MeshBasicMaterial({ color: colorSpec.num, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false })
  );
  baseRing.rotation.x = -Math.PI / 2;
  baseRing.position.y = 0.03;
  root.add(baseRing);

  // Body pivot for walk bobbing & rotation
  const body = new THREE.Group();
  root.add(body);

  // Feet / Boots
  const footGeo = new THREE.BoxGeometry(0.22, 0.2, 0.3);
  const leftFoot = new THREE.Mesh(footGeo, bootMat);
  leftFoot.position.set(-0.16, 0.1, 0);
  leftFoot.castShadow = true;
  const rightFoot = new THREE.Mesh(footGeo, bootMat);
  rightFoot.position.set(0.16, 0.1, 0);
  rightFoot.castShadow = true;
  body.add(leftFoot, rightFoot);

  // Torso Jacket
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.54, 0.4), suitMat);
  torso.position.y = 0.47;
  torso.castShadow = true;
  body.add(torso);

  // Dark belt
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.1, 0.42), bootMat);
  belt.position.y = 0.27;
  body.add(belt);

  // Head
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.44, 0.46), skinMat);
  head.position.y = 0.96;
  head.castShadow = true;
  body.add(head);

  // Expressive Eyes (facing +Z local forward)
  const eyeGeo = new THREE.BoxGeometry(0.08, 0.1, 0.05);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111827 });
  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(-0.12, 0.96, 0.23);
  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.position.set(0.12, 0.96, 0.23);
  body.add(leftEye, rightEye);

  // Distinct Headgear per color
  if (colorSpec.hat === 'bandana') {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.16, 0.5), suitMat);
    band.position.y = 1.13;
    const crownCap = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.14, 0.46), darkMat);
    crownCap.position.y = 1.24;
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.24), suitMat);
    tail.position.set(0.06, 1.1, -0.32);
    tail.rotation.x = -0.3;
    body.add(band, crownCap, tail);
  } else if (colorSpec.hat === 'cap') {
    const capTop = new THREE.Mesh(new THREE.BoxGeometry(0.51, 0.2, 0.5), suitMat);
    capTop.position.y = 1.2;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.24), darkMat);
    visor.position.set(0, 1.12, 0.3);
    body.add(capTop, visor);
  } else if (colorSpec.hat === 'helmet') {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), suitMat);
    dome.position.y = 1.12;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.08, 12), darkMat);
    rim.position.y = 1.12;
    body.add(dome, rim);
  } else if (colorSpec.hat === 'hardhat') {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.31, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), suitMat);
    dome.position.y = 1.13;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.06, 12), darkMat);
    brim.position.y = 1.13;
    body.add(dome, brim);
  } else if (colorSpec.hat === 'explorer') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.05, 14), darkMat);
    brim.position.y = 1.15;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.22, 12), suitMat);
    top.position.y = 1.26;
    body.add(brim, top);
  } else {
    // Hood / hair
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.22, 0.52), suitMat);
    hood.position.y = 1.2;
    body.add(hood);
  }

  // Arms & Short Pump Shotgun (pointing +Z)
  const gunPivot = new THREE.Group();
  gunPivot.position.set(0.26, 0.54, 0.14);
  body.add(gunPivot);

  const armMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.36), suitMat);
  armMesh.position.set(0, 0, 0.08);
  gunPivot.add(armMesh);

  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.28), gunWoodMat);
  stock.position.set(0, -0.02, 0.02);
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.14, 0.34), gunMetalMat);
  receiver.position.set(0, 0.02, 0.28);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.44, 8), gunMetalMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.05, 0.55);
  const pump = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.22), gunWoodMat);
  pump.position.set(0, -0.02, 0.52);

  gunPivot.add(stock, receiver, barrel, pump);

  // Left support arm
  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 0.34), suitMat);
  leftArm.position.set(-0.28, 0.5, 0.14);
  leftArm.rotation.y = 0.45;
  body.add(leftArm);

  // Floating Golden Crown (hidden unless #1 leader)
  const crown = createCrownMesh();
  crown.position.y = 1.62;
  crown.visible = false;
  root.add(crown);

  // Chunky readable 2.5D character scale
  root.scale.setScalar(1.16);

  return {
    root,
    body,
    isGlb: false,
    leftFoot,
    rightFoot,
    gunPivot,
    weaponNode: null,
    bones: null,
    restQ: null,
    baseRing,
    crown,
    crownBaseY: 1.62,
    labelBaseY: 1.60,
    labelCrownY: 2.02,
    flashMats: [suitMat, skinMat, darkMat],
  };
}

function createRosterCharacterRig(colorSpec, templateScene) {
  if (!templateScene) {
    return createCharacterMesh(colorSpec);
  }

  const root = new THREE.Group();

  // Ground shadow & colored base ring
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.48, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.4, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const baseRing = new THREE.Mesh(
    new THREE.RingGeometry(0.45, 0.56, 24),
    new THREE.MeshBasicMaterial({
      color: colorSpec.num,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  baseRing.rotation.x = -Math.PI / 2;
  baseRing.position.y = 0.03;
  root.add(baseRing);

  // Body pivot that rotates toward aim direction (+Z forward)
  const body = new THREE.Group();
  root.add(body);

  const model = SkeletonUtils.clone(templateScene);
  const modelScale = 1.24;
  model.scale.setScalar(modelScale);
  model.position.y = 0.068; // Align shoes cleanly on ground y = 0
  body.add(model);

  const bones = {};
  const restQ = {};
  const flashMats = [];
  let weaponNode = null;
  let pelvisBaseY = 0.36;

  model.traverse((obj) => {
    if (obj.isBone || ['Pelvis', 'Spine', 'Head', 'Thigh_L', 'Shin_L', 'Thigh_R', 'Shin_R', 'UpperArm_L', 'Forearm_L', 'UpperArm_R', 'Forearm_R'].includes(obj.name)) {
      bones[obj.name] = obj;
      restQ[obj.name] = obj.quaternion.clone();
      if (obj.name === 'Pelvis') pelvisBaseY = obj.position.y;
    }
    if (obj.name && obj.name.endsWith('_Weapon')) {
      weaponNode = obj;
    }
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      // Clone material per instance so hit-flash only affects this player
      const cloneMat = (m) => {
        const cm = m.clone();
        if (cm.emissive) flashMats.push(cm);
        return cm;
      };
      obj.material = Array.isArray(obj.material) ? obj.material.map(cloneMat) : cloneMat(obj.material);
    }
  });

  // Floating Golden Crown positioned above this character's specific height (e.g. tall bunny ears)
  const topWorldY = (colorSpec.topY || 1.3) * modelScale + 0.06;
  const crownBaseY = topWorldY + 0.16;
  const crown = createCrownMesh();
  crown.position.y = crownBaseY;
  crown.visible = false;
  root.add(crown);

  return {
    root,
    body,
    isGlb: true,
    bones,
    restQ,
    pelvisBaseY,
    weaponNode,
    baseRing,
    crown,
    crownBaseY,
    labelBaseY: topWorldY + 0.24,
    labelCrownY: crownBaseY + 0.38,
    flashMats,
  };
}

function createCrownMesh() {
  const group = new THREE.Group();
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xd97706,
    emissiveIntensity: 0.45,
    roughness: 0.22,
    metalness: 0.85,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.19, 0.12, 8), goldMat);
  group.add(base);

  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.18, 4), goldMat);
    spike.position.set(Math.cos(a) * 0.17, 0.13, Math.sin(a) * 0.17);
    group.add(spike);
  }
  return group;
}

const SHARED_COIN_GEO = new THREE.CylinderGeometry(0.32, 0.32, 0.11, 18);
const SHARED_COIN_MAT = new THREE.MeshStandardMaterial({
  color: 0xfef08a,
  emissive: 0xeab308,
  emissiveIntensity: 0.58,
  roughness: 0.25,
  metalness: 0.35,
});
const SHARED_PELLET_GEO = new THREE.BoxGeometry(0.11, 0.11, 0.44);
const SHARED_PELLET_MAT = new THREE.MeshBasicMaterial({ color: 0xfef08a });
const SHARED_FLASH_GEO = new THREE.OctahedronGeometry(0.34, 0);
const SHARED_SMOKE_GEO = new THREE.SphereGeometry(0.18, 7, 7);
const SHARED_SPARK_GEO = new THREE.BoxGeometry(0.11, 0.11, 0.11);

function createCoinMesh() {
  const m = new THREE.Mesh(SHARED_COIN_GEO, SHARED_COIN_MAT);
  m.rotation.z = Math.PI / 2;
  return m;
}

function createTreasureChestMesh() {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.55 });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xd97706,
    emissiveIntensity: 0.55,
    roughness: 0.25,
    metalness: 0.85,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.5, 0.64), woodMat);
  base.position.y = 0.25;
  base.castShadow = true;
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.92, 10, 1, false, 0, Math.PI), woodMat);
  lid.rotation.z = Math.PI / 2;
  lid.position.y = 0.5;
  lid.castShadow = true;

  // Gold straps & clasp
  [-0.3, 0.3].forEach((ox) => {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.56, 0.68), goldMat);
    strap.position.set(ox, 0.32, 0);
    g.add(strap);
  });
  const lock = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 0.12), goldMat);
  lock.position.set(0, 0.42, 0.34);

  // Glowing aura ring on floor
  const aura = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.88, 24),
    new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false })
  );
  aura.rotation.x = -Math.PI / 2;
  aura.position.y = 0.05;

  // No dynamic PointLight here (avoids WebGL shader recompile stutter on chest spawn/pickup!)
  g.add(base, lid, lock, aura);
  g.userData.aura = aura;
  return g;
}

function createBossMonsterMesh(withLight = true) {
  const root = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xe11d48,
    emissive: 0x9f1239,
    emissiveIntensity: 0.58,
    roughness: 0.22,
    metalness: 0.55,
  });
  bodyMat.userData.baseEmissive = 0x9f1239;
  bodyMat.userData.baseEmissiveIntensity = 0.58;

  const armorMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xb45309,
    emissiveIntensity: 0.42,
    roughness: 0.18,
    metalness: 0.78,
  });
  armorMat.userData.baseEmissive = 0xb45309;
  armorMat.userData.baseEmissiveIntensity = 0.42;

  const lavaMat = new THREE.MeshStandardMaterial({
    color: 0xfde047,
    emissive: 0xff6b00,
    emissiveIntensity: 1.35,
    roughness: 0.18,
  });
  const hornMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xd97706,
    emissiveIntensity: 0.34,
    roughness: 0.22,
    metalness: 0.35,
  });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffff99 });

  // Ground shadow & pulsing red danger aura ring (scaled for 2x giant boss)
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(1.18, 24),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.54, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const aura = new THREE.Mesh(
    new THREE.RingGeometry(1.02, 1.42, 28),
    new THREE.MeshBasicMaterial({
      color: 0xff6b00,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  aura.rotation.x = -Math.PI / 2;
  aura.position.y = 0.04;
  root.add(aura);

  // Shining golden-crimson crown halo ring on top of head so Boss shines brilliantly from overhead!
  const crownGlow = new THREE.Mesh(
    new THREE.RingGeometry(0.45, 0.68, 20),
    new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  crownGlow.rotation.x = -Math.PI / 2;
  crownGlow.position.y = 4.25;
  root.add(crownGlow);

  const body = new THREE.Group();
  // +100% Giant Boss scale (2x towering height, chunky massive build)
  body.scale.set(1.75, 2.0, 1.75);
  root.add(body);

  // Heavy Stomping Legs
  const legGeo = new THREE.BoxGeometry(0.36, 0.55, 0.42);
  const leftLeg = new THREE.Mesh(legGeo, armorMat);
  leftLeg.position.set(-0.28, 0.28, 0);
  leftLeg.castShadow = true;
  const rightLeg = new THREE.Mesh(legGeo, armorMat);
  rightLeg.position.set(0.28, 0.28, 0);
  rightLeg.castShadow = true;
  body.add(leftLeg, rightLeg);

  // Massive Armored Torso + Glowing Magma Core
  const torso = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.92, 0.78), bodyMat);
  torso.position.y = 0.96;
  torso.castShadow = true;
  body.add(torso);

  const magmaCore = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.46, 0.82), lavaMat);
  magmaCore.position.y = 0.98;
  body.add(magmaCore);

  // Spiked Shoulder Pauldrons
  [-0.66, 0.66].forEach((sx) => {
    const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.36, 0.52), armorMat);
    pauldron.position.set(sx, 1.32, 0);
    pauldron.castShadow = true;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 5), hornMat);
    spike.position.set(sx * 1.08, 1.62, 0);
    spike.rotation.z = sx > 0 ? -0.35 : 0.35;
    body.add(pauldron, spike);
  });

  // Huge Clawed Arms (pivot at shoulders for stomping & slam swings)
  const makeArm = (side) => {
    const piv = new THREE.Group();
    piv.position.set(side * 0.7, 1.18, 0.08);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.68, 0.34), bodyMat);
    arm.position.set(0, -0.32, 0.14);
    arm.rotation.x = -0.35;
    arm.castShadow = true;
    const fist = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.3, 0.38), armorMat);
    fist.position.set(0, -0.62, 0.28);
    fist.castShadow = true;
    // Glowing claws
    for (let c = -1; c <= 1; c++) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.2, 4), lavaMat);
      claw.rotation.x = Math.PI * 0.75;
      claw.position.set(c * 0.1, -0.72, 0.44);
      piv.add(claw);
    }
    piv.add(arm, fist);
    return piv;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  body.add(leftArm, rightArm);

  // Fierce Horned Head
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.66, 0.72), bodyMat);
  head.position.set(0, 1.72, 0.1);
  head.castShadow = true;
  body.add(head);

  // Angry Brow & Glowing Eyes (+Z forward)
  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.14, 0.22), armorMat);
  brow.position.set(0, 1.88, 0.42);
  const leftEye = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.08), eyeMat);
  leftEye.position.set(-0.19, 1.76, 0.45);
  const rightEye = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.08), eyeMat);
  rightEye.position.set(0.19, 1.76, 0.45);
  // Glowing fiery maw / fangs
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.08), lavaMat);
  mouth.position.set(0, 1.52, 0.44);
  body.add(brow, leftEye, rightEye, mouth);

  // Giant Curved Horns
  [-1, 1].forEach((side) => {
    const hornBase = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.56, 6), hornMat);
    hornBase.position.set(side * 0.44, 2.02, 0.08);
    hornBase.rotation.z = -side * 0.65;
    hornBase.rotation.x = 0.25;
    const hornTip = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.42, 6), hornMat);
    hornTip.position.set(side * 0.64, 2.26, 0.22);
    hornTip.rotation.z = -side * 0.18;
    hornTip.rotation.x = 0.35;
    body.add(hornBase, hornTip);
  });

  // No dynamic PointLight added at runtime (avoids WebGL shader recompile freeze when Bosses spawn!)
  return {
    root,
    body,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    aura,
    bossLight: null,
    flashMats: [bodyMat, armorMat],
  };
}

// Player-sized killable Dungeon Minion / Imp (shared geometries for crisp 60fps even with 24 minions!)
const MINION_SHADOW_GEO = new THREE.CircleGeometry(0.46, 16);
const MINION_RING_GEO = new THREE.RingGeometry(0.42, 0.52, 18);
const MINION_LEG_GEO = new THREE.BoxGeometry(0.20, 0.24, 0.24);
const MINION_TORSO_GEO = new THREE.BoxGeometry(0.54, 0.52, 0.40);
const MINION_HEAD_GEO = new THREE.BoxGeometry(0.48, 0.44, 0.46);
const MINION_EAR_GEO = new THREE.ConeGeometry(0.10, 0.30, 5);
const MINION_HORN_GEO = new THREE.ConeGeometry(0.06, 0.22, 5);
const MINION_ARM_GEO = new THREE.BoxGeometry(0.16, 0.38, 0.18);
const MINION_EYE_GEO = new THREE.BoxGeometry(0.11, 0.09, 0.06);

function createMinionMesh() {
  const root = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0x7c3aed,
    roughness: 0.55,
    metalness: 0.1,
  });
  const tunicMat = new THREE.MeshStandardMaterial({
    color: 0x312e81,
    roughness: 0.65,
  });
  const hornMat = new THREE.MeshStandardMaterial({
    color: 0xfde68a,
    roughness: 0.45,
  });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });

  const shadow = new THREE.Mesh(
    MINION_SHADOW_GEO,
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.38, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const ring = new THREE.Mesh(
    MINION_RING_GEO,
    new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  root.add(ring);

  const body = new THREE.Group();
  // Match player character scale (~1.45-1.55 world units tall)
  body.scale.setScalar(1.18);
  root.add(body);

  const leftLeg = new THREE.Mesh(MINION_LEG_GEO, tunicMat);
  leftLeg.position.set(-0.15, 0.12, 0);
  const rightLeg = new THREE.Mesh(MINION_LEG_GEO, tunicMat);
  rightLeg.position.set(0.15, 0.12, 0);
  body.add(leftLeg, rightLeg);

  const torso = new THREE.Mesh(MINION_TORSO_GEO, tunicMat);
  torso.position.y = 0.48;
  body.add(torso);

  const leftArm = new THREE.Mesh(MINION_ARM_GEO, skinMat);
  leftArm.position.set(-0.34, 0.52, 0.08);
  leftArm.rotation.x = -0.5;
  const rightArm = new THREE.Mesh(MINION_ARM_GEO, skinMat);
  rightArm.position.set(0.34, 0.52, 0.08);
  rightArm.rotation.x = -0.5;
  body.add(leftArm, rightArm);

  const head = new THREE.Mesh(MINION_HEAD_GEO, skinMat);
  head.position.y = 0.96;
  body.add(head);

  // Pointy goblin ears & mini horns
  [-1, 1].forEach((side) => {
    const ear = new THREE.Mesh(MINION_EAR_GEO, skinMat);
    ear.position.set(side * 0.34, 0.98, 0);
    ear.rotation.z = -side * 1.15;
    const horn = new THREE.Mesh(MINION_HORN_GEO, hornMat);
    horn.position.set(side * 0.16, 1.24, 0.05);
    horn.rotation.z = -side * 0.25;
    const eye = new THREE.Mesh(MINION_EYE_GEO, eyeMat);
    eye.position.set(side * 0.12, 0.98, 0.23);
    body.add(ear, horn, eye);
  });

  return {
    root,
    body,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    flashMats: [skinMat, tunicMat],
  };
}

// ============================================================================
// MAIN GAME ENGINE
// ============================================================================
class MazeCombatGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.worldOverlay = document.getElementById('world-overlay');
    this.minimapCanvas = document.getElementById('minimap-canvas');
    this.minimapCtx = this.minimapCanvas.getContext('2d');

    // UI Elements
    this.ui = {
      hud: document.getElementById('hud'),
      menu: document.getElementById('menu-overlay'),
      lobby: document.getElementById('lobby-overlay'),
      results: document.getElementById('results-overlay'),
      timer: document.getElementById('hud-timer'),
      timerBox: document.getElementById('timer-box'),
      roomSub: document.getElementById('hud-room-sub'),
      eventBanner: document.getElementById('hud-event-banner'),
      startCountdown: document.getElementById('start-countdown'),
      startCountdownText: document.getElementById('start-countdown-text'),
      leaderboard: document.getElementById('leaderboard-list'),
      mobileSelfRank: document.getElementById('mobile-self-rank'),
      mobileSelfCoins: document.getElementById('mobile-self-coins'),
      specBadge: document.getElementById('spectator-room-badge'),
      specRoomCode: document.getElementById('spec-room-code'),
      specPlayerCount: document.getElementById('spec-player-count'),
      reloadProgress: document.getElementById('reload-progress'),
      btnFire: document.getElementById('btn-fire'),
      btnAutoAim: document.getElementById('btn-autoaim'),
      chkAutoAim: document.getElementById('chk-autoaim'),
      joyZone: document.getElementById('joystick-zone'),
      joyBase: document.getElementById('joystick-base'),
      joyKnob: document.getElementById('joystick-knob'),
      inputName: document.getElementById('input-name'),
      colorPicker: document.getElementById('color-picker'),
      selectedCharLabel: document.getElementById('selected-char-label'),
      botSlider: document.getElementById('bot-count-slider'),
      botLabel: document.getElementById('bot-count-label'),
      supabaseWarn: document.getElementById('supabase-warning'),
      onlineError: document.getElementById('online-error'),
      inputRoomCode: document.getElementById('input-room-code'),
      lobbyRoleBadge: document.getElementById('lobby-role-badge'),
      lobbyCodeDisplay: document.getElementById('lobby-code-display'),
      lobbyHostControls: document.getElementById('lobby-host-controls'),
      lobbySpectatorCheck: document.getElementById('lobby-spectator-checkbox'),
      lobbyBotSelect: document.getElementById('lobby-bot-select'),
      lobbyCount: document.getElementById('lobby-count'),
      lobbyRoster: document.getElementById('lobby-roster'),
      lobbyCharSection: document.getElementById('lobby-char-section'),
      lobbyCharPicker: document.getElementById('lobby-char-picker'),
      lobbyStatus: document.getElementById('lobby-status-msg'),
      btnHostStart: document.getElementById('btn-host-start'),
      resultsWinner: document.getElementById('results-winner'),
      podiumTop3: document.getElementById('podium-top3'),
      resultsTable: document.getElementById('results-table'),
      btnPlayAgain: document.getElementById('btn-play-again'),
    };

    // Match & Net State
    this.mode = 'menu'; // 'menu' | 'lobby' | 'playing' | 'results'
    this.isOnline = false;
    this.isHost = true;
    this.isSpectator = false;
    this.roomCode = 'SOLO';
    this.localId = uid();
    this.selectedColorIdx = 0;
    this.lobbyJoinedAt = 0;

    // Supabase Realtime State
    this.supabase = null;
    this.channel = null;
    this.lobbyPeers = new Map(); // id -> { id, name, colorIdx, isHost, isSpectator }
    this.remoteInputs = new Map(); // id -> { mx, mz, aim, wantFire }
    this.netTickTimer = 0;
    this.inputSendTimer = 0;

    // World & Entities
    this.maze = null;
    this.mazeSeed = 12345;
    this.players = new Map(); // id -> player obj
    this.coins = new Map();   // coinId -> { id, x, z, mesh, phase }
    this.nextCoinId = 1;
    this.pellets = [];
    this.particles = [];
    this.flyingCoins = [];
    this.droppedCoinArcs = [];
    this.floatPopups = [];
    this.torchFlames = [];
    this.torchLights = [];

    this.bosses = [];
    this.bossSpawned = false;
    this.minions = [];
    this.minionWaveSpawned = false;
    this.shakeTimer = 0;
    this.shakeIntensity = 0;

    this.bonusChest = null; // { x, z, mesh, active }
    this.chestTimer = CHEST_FIRST_SPAWN;
    this.coinRespawnTimer = 2.2;
    this.timeLeft = MATCH_DURATION;
    this.startCountdown = 0;
    this.lastStartCountStep = 0;
    this.goBannerTimer = 0;
    this.lastCountdownTick = 11;
    this.bannerTimer = 0;
    this.lastLeaderboardHash = '';
    this.minimapTimer = 0;
    this.muzzleLightTimer = 0;
    this.minimapWallCache = document.createElement('canvas');
    this.minimapWallCache.width = this.minimapCanvas.width;
    this.minimapWallCache.height = this.minimapCanvas.height;

    // Input State
    this.keys = new Set();
    this.mouseActive = false;
    this.mouseNdc = new THREE.Vector2();
    this.mouseWorld = new THREE.Vector3();
    this.raycaster = new THREE.Raycaster();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.6);
    this.joyInput = { active: false, pointerId: null, x: 0, z: 0 };
    this.fireHeld = false;
    this.wantFireOnce = false;
    this.autoAimEnabled = true;

    // Three.js Setup & Preload 8 Rigged Roster GLBs (with Draco decompression)
    this.gltfLoader = new GLTFLoader();
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/');
    this.gltfLoader.setDRACOLoader(dracoLoader);
    this.charTemplates = new Array(PLAYER_COLORS.length).fill(null);
    this.rosterReadyPromise = this.preloadCharacterRoster();

    this.sfx = sfx;
    this.tileToWorldFn = tileToWorld;
    this.worldToTileFn = worldToTile;

    this.initThree();
    this.weaponSys = new WeaponSystem(this);
    this.initUI();
    this.initControls();

    // Render an attractive live background dungeon maze behind the start menu
    this.buildArena(Math.floor(Math.random() * 900000) + 100000);
    this.positionSpectatorCamera(true);

    // Main loop
    this.lastTime = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  // --------------------------------------------------------------------------
  // THREE.JS RENDERER, SCENE, LIGHTING & TEXTURES
  // --------------------------------------------------------------------------
  initThree() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    // Cap DPR at 1.5 so 4K/Retina PC monitors stay locked at 60 FPS in Chrome & Firefox
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x161922);

    this.camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.5, 160);
    this.camTarget = new THREE.Vector3(0, 0, 0);

    // Fixed Permanent Lights (light count NEVER changes -> ZERO WebGL shader recompiles!)
    const hemi = new THREE.HemisphereLight(0xc2d0e6, 0x4a3628, 1.05);
    this.scene.add(hemi);

    const dirLight = new THREE.DirectionalLight(0xfff1dc, 0.92);
    dirLight.position.set(12, 34, 16);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    dirLight.shadow.camera.near = 5;
    dirLight.shadow.camera.far = 75;
    const d = 24;
    dirLight.shadow.camera.left = -d;
    dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d;
    dirLight.shadow.camera.bottom = -d;
    dirLight.shadow.bias = -0.0008;
    this.scene.add(dirLight);

    // 3 permanent warm dungeon ambient torches + 1 permanent pooled muzzle-flash light
    this.fixedTorchLights = [
      { pos: [0, 3.2, 0], base: 3.4, dist: 20, phase: 0.5 },
      { pos: [-10, 2.6, -10], base: 2.8, dist: 20, phase: 1.7 },
      { pos: [10, 2.6, 10], base: 2.8, dist: 20, phase: 3.1 },
    ].map((cfg) => {
      const pt = new THREE.PointLight(0xff9f43, cfg.base, cfg.dist, 1.4);
      pt.position.set(...cfg.pos);
      this.scene.add(pt);
      return { light: pt, base: cfg.base, phase: cfg.phase };
    });

    this.muzzleFlashLight = new THREE.PointLight(0xff8c00, 0, 7.5);
    this.muzzleFlashLight.position.set(0, -10, 0);
    this.scene.add(this.muzzleFlashLight);

    // Procedural Textures
    this.tex = {
      brickSide: createBrickSideTexture(),
      brickTop: createBrickTopTexture(),
      floor: createFloorTexture(),
      crate: createCrateTexture(),
    };

    // Scene Groups for clean rebuild between matches
    this.arenaGroup = new THREE.Group();
    this.entityGroup = new THREE.Group();
    this.vfxGroup = new THREE.Group();
    this.scene.add(this.arenaGroup, this.entityGroup, this.vfxGroup);

    window.addEventListener('resize', () => this.onResize());
  }

  onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  // --------------------------------------------------------------------------
  // BUILD 3D DUNGEON ARENA FROM SEED
  // --------------------------------------------------------------------------
  clearGroup(group) {
    while (group.children.length > 0) {
      group.remove(group.children[0]);
    }
  }

  buildArena(seed) {
    this.mazeSeed = seed;
    this.maze = generateMaze(seed);

    this.clearGroup(this.arenaGroup);
    this.clearGroup(this.entityGroup);
    this.clearGroup(this.vfxGroup);
    this.worldOverlay.innerHTML = '';

    this.players.clear();
    this.coins.clear();
    this.pellets = [];
    this.particles = [];
    this.flyingCoins = [];
    this.droppedCoinArcs = [];
    this.floatPopups = [];
    this.torchFlames = [];
    this.torchLights = [];
    this.bosses = [];
    this.bossSpawned = false;
    this.minions = [];
    this.minionWaveSpawned = false;
    this.shakeTimer = 0;
    this.shakeIntensity = 0;
    this.bonusChest = null;
    this.nextCoinId = 1;

    // 1. Stone Tile Dungeon Floor
    const floorSize = MAZE_SIZE * TILE_SIZE;
    const floorMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(floorSize, floorSize),
      new THREE.MeshStandardMaterial({ map: this.tex.floor, roughness: 0.88, metalness: 0.05 })
    );
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.receiveShadow = true;
    this.arenaGroup.add(floorMesh);

    // Subtle dark outer void border frame
    const outerFrame = new THREE.Mesh(
      new THREE.PlaneGeometry(floorSize + 40, floorSize + 40),
      new THREE.MeshBasicMaterial({ color: 0x11151d })
    );
    outerFrame.rotation.x = -Math.PI / 2;
    outerFrame.position.y = -0.05;
    this.arenaGroup.add(outerFrame);

    // 2. Extruded 3D Brick Maze Walls (InstancedMesh for crisp 60 FPS!)
    const wallPositions = [];
    for (let z = 0; z < MAZE_SIZE; z++) {
      for (let x = 0; x < MAZE_SIZE; x++) {
        if (this.maze.grid[z][x] === 1) {
          wallPositions.push(tileToWorld(x, z));
        }
      }
    }

    const wallGeo = new THREE.BoxGeometry(TILE_SIZE, WALL_HEIGHT, TILE_SIZE);
    const sideMat = new THREE.MeshStandardMaterial({ map: this.tex.brickSide, roughness: 0.82 });
    const topMat = new THREE.MeshStandardMaterial({ map: this.tex.brickTop, roughness: 0.78 });
    const wallMats = [sideMat, sideMat, topMat, topMat, sideMat, sideMat];

    const wallInst = new THREE.InstancedMesh(wallGeo, wallMats, wallPositions.length);
    wallInst.castShadow = true;
    wallInst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    wallPositions.forEach((pos, idx) => {
      dummy.position.set(pos.x, WALL_HEIGHT / 2, pos.z);
      dummy.updateMatrix();
      wallInst.setMatrixAt(idx, dummy.matrix);
    });
    wallInst.instanceMatrix.needsUpdate = true;
    this.arenaGroup.add(wallInst);

    // 2b. Decorative Dungeon Gate Arches on the 4 outer walls (north/south/east/west)
    const archMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.72 });
    const archDark = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 });
    [
      { x: 0, z: -HALF_WORLD + 0.35, ry: 0 },
      { x: 0, z: HALF_WORLD - 0.35, ry: Math.PI },
      { x: -HALF_WORLD + 0.35, z: 0, ry: Math.PI / 2 },
      { x: HALF_WORLD - 0.35, z: 0, ry: -Math.PI / 2 },
    ].forEach((a) => {
      const ag = new THREE.Group();
      ag.position.set(a.x, 0, a.z);
      ag.rotation.y = a.ry;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.9, 0.75), archMat);
      frame.position.y = 0.95;
      const door = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 0.8), archDark);
      door.position.y = 0.7;
      ag.add(frame, door);
      this.arenaGroup.add(ag);
    });

    // 3. Central Courtyard Decorative Plinth (where Bonus Chest spawns)
    const plinthMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.8 });
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 1.6), plinthMat);
    plinth.position.set(0, 0.06, 0);
    plinth.receiveShadow = true;
    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1.05, 4),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.25, side: THREE.DoubleSide })
    );
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.rotation.z = Math.PI / 4;
    innerRing.position.y = 0.03;
    this.arenaGroup.add(plinth, innerRing);

    // 4. Wooden Crates (Cover Props)
    const crateGeo = new THREE.BoxGeometry(0.72, 0.72, 0.72);
    const crateMat = new THREE.MeshStandardMaterial({ map: this.tex.crate, roughness: 0.75 });
    for (const cr of this.maze.crates) {
      const m = new THREE.Mesh(crateGeo, crateMat);
      m.position.set(cr.x, 0.36, cr.z);
      m.castShadow = true;
      m.receiveShadow = true;
      this.arenaGroup.add(m);
    }

    // 5. Flickering Wall Torches & Central Braziers (shared geometries, zero runtime PointLight churn!)
    const stickGeo = new THREE.CylinderGeometry(0.05, 0.04, 0.36, 6);
    const stickMat = new THREE.MeshStandardMaterial({ color: 0x4b2e19, roughness: 0.9 });
    const flameGeo = new THREE.ConeGeometry(0.13, 0.32, 6);
    const outerGlowGeo = new THREE.SphereGeometry(0.17, 6, 6);
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xffb703 });
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xff6b00, transparent: true, opacity: 0.55 });

    this.maze.torches.forEach((t, i) => {
      const g = new THREE.Group();
      g.position.set(t.x, 1.02, t.z);

      const stick = new THREE.Mesh(stickGeo, stickMat);
      stick.rotation.x = 0.28;
      g.add(stick);

      const flame = new THREE.Mesh(flameGeo, flameMat);
      flame.position.set(0, 0.24, 0.06);
      const outer = new THREE.Mesh(outerGlowGeo, glowMat);
      outer.position.set(0, 0.2, 0.06);
      g.add(flame, outer);
      this.torchFlames.push({ mesh: flame, outer, phase: i * 1.7 });
      this.arenaGroup.add(g);
    });

    // 4 Central Plaza Braziers
    const brazierGeo = new THREE.CylinderGeometry(0.22, 0.16, 0.42, 6);
    const brazierMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.6, metalness: 0.5 });
    const brazierFlameGeo = new THREE.ConeGeometry(0.16, 0.38, 6);
    const brazierOuterGeo = new THREE.SphereGeometry(0.2, 6, 6);
    this.maze.brazierTiles.forEach(([bx, bz], i) => {
      const pos = tileToWorld(bx, bz);
      const ox = bx === 8 ? -0.58 : 0.58;
      const oz = bz === 8 ? -0.58 : 0.58;
      const g = new THREE.Group();
      g.position.set(pos.x + ox, 0.21, pos.z + oz);
      g.add(new THREE.Mesh(brazierGeo, brazierMat));

      const flame = new THREE.Mesh(brazierFlameGeo, flameMat);
      flame.position.y = 0.34;
      const outer = new THREE.Mesh(brazierOuterGeo, glowMat);
      outer.position.y = 0.3;
      g.add(flame, outer);
      this.torchFlames.push({ mesh: flame, outer, phase: i * 1.3 + 4 });
      this.arenaGroup.add(g);
    });

    // Pre-render static 19x19 Minimap maze walls ONCE per match (eliminates 361 fillRects/frame!)
    this.cacheMinimapWalls();
  }

  cacheMinimapWalls() {
    if (!this.maze) return;
    const ctx = this.minimapWallCache.getContext('2d');
    const w = this.minimapWallCache.width;
    const h = this.minimapWallCache.height;
    const cell = w / MAZE_SIZE;
    ctx.clearRect(0, 0, w, h);
    for (let z = 0; z < MAZE_SIZE; z++) {
      for (let x = 0; x < MAZE_SIZE; x++) {
        ctx.fillStyle = this.maze.grid[z][x] === 1 ? '#64748b' : '#1e293b';
        ctx.fillRect(x * cell, z * cell, cell + 0.4, cell + 0.4);
      }
    }
  }

  // --------------------------------------------------------------------------
  // PRELOAD ALL 8 CHARACTER ROSTER GLB MODELS
  // --------------------------------------------------------------------------
  preloadCharacterRoster() {
    const loads = PLAYER_COLORS.map(
      (charSpec, idx) =>
        new Promise((resolve) => {
          this.gltfLoader.load(
            charSpec.glb,
            (gltf) => {
              this.charTemplates[idx] = gltf.scene;
              resolve();
            },
            undefined,
            (err) => {
              console.warn(`Could not load ${charSpec.glb}, using fallback mesh:`, err);
              resolve();
            }
          );
        })
    );
    return Promise.all(loads);
  }

  // --------------------------------------------------------------------------
  // UI BINDINGS & MENU FLOW
  // --------------------------------------------------------------------------
  initUI() {
    // Populate 8 playable Character Roster cards with portraits
    const defaultNames = new Set(PLAYER_COLORS.map((c) => c.id).concat(['PLAYER 1', '']));
    PLAYER_COLORS.forEach((charSpec, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'char-card' + (idx === this.selectedColorIdx ? ' selected' : '');
      btn.style.setProperty('--char-accent', charSpec.hex);
      btn.title = `P${idx + 1} ${charSpec.name}`;
      btn.innerHTML = `
        <img class="char-avatar" src="${charSpec.portrait}" alt="${this.escapeHtml(charSpec.name)}" loading="eager" />
        <span class="char-name">${this.escapeHtml(charSpec.name)}</span>
      `;
      btn.addEventListener('click', () => {
        this.selectedColorIdx = idx;
        this.ui.colorPicker.querySelectorAll('.char-card').forEach((el, i) => {
          el.classList.toggle('selected', i === idx);
        });
        if (this.ui.selectedCharLabel) {
          this.ui.selectedCharLabel.textContent = `P${idx + 1} • ${charSpec.name.toUpperCase()}`;
        }
        // Auto-update callsign if player hasn't typed a custom nickname
        const curName = (this.ui.inputName.value || '').trim().toUpperCase();
        if (defaultNames.has(curName)) {
          this.ui.inputName.value = charSpec.id;
        }
      });
      this.ui.colorPicker.appendChild(btn);
    });

    // Mode tabs
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tab;
        document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
        document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${tab}`));
        this.ui.onlineError.classList.add('hidden');
      });
    });

    // Bot count slider
    this.ui.botSlider.addEventListener('input', () => {
      const n = Number(this.ui.botSlider.value);
      this.ui.botLabel.textContent = `${n} ${n === 1 ? 'Bot' : 'Bots'}`;
    });

    // Host Role Radio Pills
    document.querySelectorAll('input[name="host-role"]').forEach((radio) => {
      radio.addEventListener('change', () => {
        const isSpec = radio.value === 'spectator' && radio.checked;
        document.getElementById('opt-host-play').classList.toggle('active', !isSpec);
        document.getElementById('opt-host-spec').classList.toggle('active', isSpec);
      });
    });

    // Show Supabase warning if keys left empty
    if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
      this.ui.supabaseWarn.classList.remove('hidden');
    }

    // Start Single Player
    document.getElementById('btn-start-solo').addEventListener('click', () => {
      sfx.unlock();
      this.startSinglePlayer();
    });

    // Online Create / Join
    document.getElementById('btn-create-room').addEventListener('click', () => {
      sfx.unlock();
      this.createOnlineRoom();
    });

    document.getElementById('btn-join-room').addEventListener('click', () => {
      sfx.unlock();
      this.joinOnlineRoom();
    });

    // Lobby buttons
    document.getElementById('btn-copy-code').addEventListener('click', () => {
      navigator.clipboard?.writeText(this.roomCode).catch(() => {});
      const btn = document.getElementById('btn-copy-code');
      btn.textContent = '✓ Copied!';
      setTimeout(() => (btn.textContent = '📋 Copy Code'), 1500);
    });

    this.ui.lobbySpectatorCheck.addEventListener('change', () => {
      this.isSpectator = this.ui.lobbySpectatorCheck.checked;
      this.updatePresenceState();
      this.renderLobbyRoster();
    });

    this.ui.lobbyBotSelect.addEventListener('change', () => {
      this.renderLobbyRoster();
    });

    document.getElementById('btn-leave-lobby').addEventListener('click', () => this.leaveToMenu());
    this.ui.btnHostStart.addEventListener('click', () => {
      sfx.unlock();
      this.hostStartOnlineMatch();
    });

    // Sync Auto-Aim option between Start Menu checkbox & In-Game HUD button
    const syncAutoAimUI = () => {
      if (this.ui.chkAutoAim) this.ui.chkAutoAim.checked = this.autoAimEnabled;
      if (this.ui.btnAutoAim) {
        this.ui.btnAutoAim.classList.toggle('active-toggle', this.autoAimEnabled);
        this.ui.btnAutoAim.classList.toggle('muted', !this.autoAimEnabled);
        this.ui.btnAutoAim.title = this.autoAimEnabled ? 'Auto-Aim: ON (Click to disable)' : 'Auto-Aim: OFF (Click to enable)';
      }
    };
    syncAutoAimUI();

    this.ui.chkAutoAim?.addEventListener('change', () => {
      this.autoAimEnabled = Boolean(this.ui.chkAutoAim.checked);
      syncAutoAimUI();
    });

    this.ui.btnAutoAim?.addEventListener('click', () => {
      sfx.unlock();
      this.autoAimEnabled = !this.autoAimEnabled;
      syncAutoAimUI();
      this.weaponSys?.showWeaponToast(
        this.autoAimEnabled ? '🎯 AUTO-AIM ENABLED' : '🎯 AUTO-AIM DISABLED (MANUAL)',
        this.autoAimEnabled ? 'rarity-common' : ''
      );
    });

    // In-game utility buttons
    document.getElementById('btn-music').addEventListener('click', (e) => {
      sfx.unlock();
      const musicMuted = sfx.toggleMusic();
      e.currentTarget.classList.toggle('muted', musicMuted);
      e.currentTarget.title = musicMuted ? 'Unmute Music' : 'Mute Music';
    });
    document.getElementById('btn-mute').addEventListener('click', (e) => {
      sfx.unlock();
      const muted = sfx.toggleMute();
      e.currentTarget.textContent = muted ? '🔇' : '🔊';
      e.currentTarget.classList.toggle('muted', muted);
    });
    document.getElementById('btn-leave-match').addEventListener('click', () => this.leaveToMenu());

    // Results buttons
    document.getElementById('btn-results-menu').addEventListener('click', () => this.leaveToMenu());
    this.ui.btnPlayAgain.addEventListener('click', () => {
      sfx.unlock();
      if (!this.isOnline) {
        this.startSinglePlayer();
      } else if (this.isHost) {
        this.hostStartOnlineMatch();
      }
    });
  }

  // --------------------------------------------------------------------------
  // DESKTOP & MOBILE TOUCH CONTROLS
  // --------------------------------------------------------------------------
  initControls() {
    // Keyboard
    window.addEventListener('keydown', (e) => {
      if (this.mode !== 'playing' || this.isSpectator) return;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      this.keys.add(e.code);
      if (e.code === 'Space') {
        sfx.unlock();
        this.fireHeld = true;
        this.wantFireOnce = true;
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'Space') this.fireHeld = false;
    });

    // Mouse aiming & clicking on canvas
    this.canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || this.mode !== 'playing' || this.isSpectator) return;
      this.mouseActive = true;
      this.mouseNdc.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.mouseNdc.y = -(e.clientY / window.innerHeight) * 2 + 1;
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      if (this.mode !== 'playing' || this.isSpectator) return;
      sfx.unlock();
      this.mouseActive = true;
      this.mouseNdc.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.mouseNdc.y = -(e.clientY / window.innerHeight) * 2 + 1;
      this.fireHeld = true;
      this.wantFireOnce = true;
    });

    window.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'mouse' && e.button === 0) {
        this.fireHeld = false;
      }
    });

    // Mobile Virtual Joystick (multi-touch pointerId tracked)
    const maxRadius = 42;
    const updateJoy = (clientX, clientY) => {
      const rect = this.ui.joyBase.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxRadius) {
        dx = (dx / dist) * maxRadius;
        dy = (dy / dist) * maxRadius;
      }
      this.ui.joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.joyInput.x = dist > 6 ? dx / maxRadius : 0;
      this.joyInput.z = dist > 6 ? dy / maxRadius : 0;
      this.mouseActive = false; // Switch aiming to joystick direction
    };

    this.ui.joyZone.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      sfx.unlock();
      this.joyInput.active = true;
      this.joyInput.pointerId = e.pointerId;
      this.ui.joyZone.setPointerCapture(e.pointerId);
      updateJoy(e.clientX, e.clientY);
    });

    this.ui.joyZone.addEventListener('pointermove', (e) => {
      if (!this.joyInput.active || e.pointerId !== this.joyInput.pointerId) return;
      e.preventDefault();
      updateJoy(e.clientX, e.clientY);
    });

    const endJoy = (e) => {
      if (e.pointerId !== this.joyInput.pointerId) return;
      this.joyInput.active = false;
      this.joyInput.pointerId = null;
      this.joyInput.x = 0;
      this.joyInput.z = 0;
      this.ui.joyKnob.style.transform = 'translate(0px, 0px)';
    };
    this.ui.joyZone.addEventListener('pointerup', endJoy);
    this.ui.joyZone.addEventListener('pointercancel', endJoy);

    // Large FIRE Button (independent pointerId)
    let firePointerId = null;
    this.ui.btnFire.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      sfx.unlock();
      firePointerId = e.pointerId;
      this.ui.btnFire.setPointerCapture(e.pointerId);
      this.ui.btnFire.classList.add('firing');
      this.fireHeld = true;
      this.wantFireOnce = true;
    });

    const endFire = (e) => {
      if (e.pointerId !== firePointerId) return;
      firePointerId = null;
      this.ui.btnFire.classList.remove('firing');
      this.fireHeld = false;
    };
    this.ui.btnFire.addEventListener('pointerup', endFire);
    this.ui.btnFire.addEventListener('pointercancel', endFire);
  }

  getPlayerNickname() {
    const raw = (this.ui.inputName.value || '').trim().toUpperCase();
    return raw.slice(0, 12) || PLAYER_COLORS[this.selectedColorIdx].id;
  }

  // --------------------------------------------------------------------------
  // SINGLE PLAYER STARTUP
  // --------------------------------------------------------------------------
  async startSinglePlayer() {
    await this.rosterReadyPromise;
    this.cleanupNetwork();
    this.isOnline = false;
    this.isHost = true;
    this.isSpectator = false;
    this.roomCode = 'SOLO';

    const botCount = clamp(Number(this.ui.botSlider.value) || 3, 1, 5);
    const seed = Math.floor(Math.random() * 899999) + 100000;

    const participants = [
      {
        id: this.localId,
        slot: 1,
        name: this.getPlayerNickname(),
        colorIdx: this.selectedColorIdx,
        isBot: false,
      },
    ];

    // Pick distinct colors for CPU bots
    const availableColors = PLAYER_COLORS.map((_, i) => i).filter((i) => i !== this.selectedColorIdx);
    for (let i = 0; i < botCount; i++) {
      const cIdx = availableColors[i % availableColors.length];
      participants.push({
        id: `bot_${i + 1}`,
        slot: i + 2,
        name: BOT_NAMES[cIdx],
        colorIdx: cIdx,
        isBot: true,
      });
    }

    this.beginMatch(seed, participants);
  }

  // --------------------------------------------------------------------------
  // SUPABASE REALTIME MULTIPLAYER (Broadcast & Presence, Zero DB Tables)
  // --------------------------------------------------------------------------
  async ensureSupabase() {
    if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
      this.showOnlineError('Please paste SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY at the top of game.js first.');
      return null;
    }
    if (!this.supabase) {
      try {
        const mod = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
        this.supabase = mod.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
          realtime: { params: { eventsPerSecond: 30 } },
        });
      } catch (err) {
        this.showOnlineError('Failed to load Supabase client library. Check your internet connection.');
        return null;
      }
    }
    return this.supabase;
  }

  showOnlineError(msg) {
    this.ui.onlineError.textContent = msg;
    this.ui.onlineError.classList.remove('hidden');
  }

  async createOnlineRoom() {
    this.ui.onlineError.classList.add('hidden');
    const sb = await this.ensureSupabase();
    if (!sb) return;

    this.isOnline = true;
    this.isHost = true;
    this.isSpectator = document.querySelector('input[name="host-role"]:checked')?.value === 'spectator';
    this.roomCode = String(Math.floor(100000 + Math.random() * 900000));

    await this.connectRoomChannel();
  }

  async joinOnlineRoom() {
    this.ui.onlineError.classList.add('hidden');
    const code = (this.ui.inputRoomCode.value || '').replace(/\D/g, '');
    if (code.length !== 6) {
      this.showOnlineError('Please enter a valid 6-digit numeric invitation code.');
      return;
    }
    const sb = await this.ensureSupabase();
    if (!sb) return;

    this.isOnline = true;
    this.isHost = false;
    this.isSpectator = false;
    this.roomCode = code;

    await this.connectRoomChannel();
  }

  async connectRoomChannel() {
    this.cleanupNetwork();
    this.lobbyPeers.clear();
    this.remoteInputs.clear();
    this.lobbyJoinedAt = Date.now();

    this.mode = 'lobby';
    this.ui.menu.classList.add('hidden');
    this.ui.results.classList.add('hidden');
    this.ui.hud.classList.add('hidden');
    this.ui.lobby.classList.remove('hidden');

    this.ui.lobbyCodeDisplay.textContent = this.roomCode;
    this.ui.lobbyRoleBadge.textContent = this.isHost ? 'HOST LOBBY' : 'PLAYER LOBBY';
    this.ui.lobbyHostControls.classList.toggle('hidden', !this.isHost);
    this.ui.btnHostStart.classList.toggle('hidden', !this.isHost);
    this.ui.lobbySpectatorCheck.checked = this.isSpectator;
    this.ui.lobbyStatus.textContent = 'Connecting to Supabase Realtime...';

    const channelName = `maze-combat-room-${this.roomCode}`;
    this.channel = this.supabase.channel(channelName, {
      config: {
        presence: { key: this.localId },
        broadcast: { self: false },
      },
    });

    // Presence sync -> update lobby roster & guarantee unique characters!
    this.channel.on('presence', { event: 'sync' }, () => {
      const state = this.channel.presenceState();
      this.lobbyPeers.clear();
      Object.values(state).forEach((entries) => {
        if (entries && entries.length > 0) {
          const p = entries[entries.length - 1];
          this.lobbyPeers.set(p.id, p);
        }
      });
      this.resolveMyCharacterConflict();
      this.renderLobbyRoster();
    });

    // Broadcast: Host starts match for everyone
    this.channel.on('broadcast', { event: 'match_start' }, async ({ payload }) => {
      if (this.isHost) return;
      await this.rosterReadyPromise;
      const myEntry = (payload.participants || []).find((p) => p.id === this.localId);
      if (myEntry) this.applyLocalCharacterSelection(myEntry.colorIdx, false);
      this.beginMatch(payload.seed, payload.participants, payload.coins);
    });

    // Broadcast: Client input intents -> Host referee
    this.channel.on('broadcast', { event: 'player_input' }, ({ payload }) => {
      if (!this.isHost || this.mode !== 'playing') return;
      const prev = this.remoteInputs.get(payload.id) || { mx: 0, mz: 0, aim: 0, wantFire: false };
      this.remoteInputs.set(payload.id, {
        mx: clamp(payload.mx || 0, -1, 1),
        mz: clamp(payload.mz || 0, -1, 1),
        aim: payload.aim || 0,
        wantFire: prev.wantFire || Boolean(payload.wantFire),
      });
    });

    // Broadcast: Host authoritative state snapshot -> Clients
    this.channel.on('broadcast', { event: 'state_snap' }, ({ payload }) => {
      if (this.isHost || this.mode !== 'playing') return;
      this.applyHostSnapshot(payload);
    });

    // Broadcast: Instant combat / pickup events -> Clients
    this.channel.on('broadcast', { event: 'vfx_event' }, ({ payload }) => {
      if (this.isHost || this.mode !== 'playing') return;
      this.handleRemoteVfxEvent(payload);
    });

    // Broadcast: Match end -> Clients
    this.channel.on('broadcast', { event: 'match_end' }, ({ payload }) => {
      if (this.isHost) return;
      this.finishMatch(payload.standings);
    });

    // Broadcast: Mystery Chest & 12 Special Weapons Realtime sync
    this.channel.on('broadcast', { event: 'CHEST_SPAWN' }, ({ payload }) => {
      this.weaponSys.handleChestSpawnEvent(payload);
    });
    this.channel.on('broadcast', { event: 'CHEST_PICKUP' }, ({ payload }) => {
      this.weaponSys.handleChestPickupEvent(payload);
    });
    this.channel.on('broadcast', { event: 'WEAPON_TRIGGER' }, ({ payload }) => {
      this.weaponSys.handleWeaponTriggerEvent(payload);
    });
    this.channel.on('broadcast', { event: 'weapon_use' }, ({ payload }) => {
      this.weaponSys.handleClientWeaponUse(payload);
    });

    this.channel.subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await this.updatePresenceState();
        this.ui.lobbyStatus.textContent = this.isHost
          ? 'Share the 6-digit code above, then press START MATCH!'
          : 'Connected! Waiting for the Host to start the match...';
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        this.ui.lobbyStatus.textContent = 'Connection issue with Supabase Realtime. Check your keys & network.';
      }
    });
  }

  async updatePresenceState() {
    if (!this.channel) return;
    await this.channel.track({
      id: this.localId,
      name: this.getPlayerNickname(),
      colorIdx: this.selectedColorIdx,
      isHost: this.isHost,
      isSpectator: this.isSpectator,
      joinedAt: this.lobbyJoinedAt || Date.now(),
    });
  }

  applyLocalCharacterSelection(idx, updatePresence = true) {
    const safeIdx = ((Number(idx) || 0) % PLAYER_COLORS.length + PLAYER_COLORS.length) % PLAYER_COLORS.length;
    const defaultNames = new Set(PLAYER_COLORS.map((c) => c.id).concat(['PLAYER 1', '']));
    const charSpec = PLAYER_COLORS[safeIdx];
    this.selectedColorIdx = safeIdx;

    // Sync Start Menu character cards & label
    this.ui.colorPicker.querySelectorAll('.char-card').forEach((el, i) => {
      el.classList.toggle('selected', i === safeIdx);
    });
    if (this.ui.selectedCharLabel) {
      this.ui.selectedCharLabel.textContent = `P${safeIdx + 1} • ${charSpec.name.toUpperCase()}`;
    }
    const curName = (this.ui.inputName.value || '').trim().toUpperCase();
    if (defaultNames.has(curName)) {
      this.ui.inputName.value = charSpec.id;
    }

    if (updatePresence && this.mode === 'lobby' && this.channel) {
      this.updatePresenceState();
    }
  }

  sortPeersByPriority(peers) {
    return peers.slice().sort((a, b) => {
      if (Boolean(a.isHost) !== Boolean(b.isHost)) return a.isHost ? -1 : 1;
      const ja = Number(a.joinedAt) || 0;
      const jb = Number(b.joinedAt) || 0;
      if (ja !== jb) return ja - jb;
      return String(a.id).localeCompare(String(b.id));
    });
  }

  resolveMyCharacterConflict() {
    if (this.mode !== 'lobby' || this.isSpectator) return;
    const active = this.sortPeersByPriority(
      Array.from(this.lobbyPeers.values()).filter((p) => !p.isSpectator)
    );
    const claimedBeforeMe = new Set();
    let conflict = false;

    for (const p of active) {
      const cIdx = ((Number(p.colorIdx) || 0) % PLAYER_COLORS.length + PLAYER_COLORS.length) % PLAYER_COLORS.length;
      if (p.id === this.localId) {
        if (claimedBeforeMe.has(this.selectedColorIdx)) {
          conflict = true;
        }
        break;
      }
      claimedBeforeMe.add(cIdx);
    }

    if (conflict) {
      const allTaken = new Set(
        active.filter((p) => p.id !== this.localId).map((p) => Number(p.colorIdx) % PLAYER_COLORS.length)
      );
      const freeIdx = PLAYER_COLORS.findIndex((_, i) => !allTaken.has(i));
      if (freeIdx !== -1 && freeIdx !== this.selectedColorIdx) {
        this.applyLocalCharacterSelection(freeIdx, true);
      }
    }
  }

  renderLobbyCharPicker(activeFighters) {
    if (!this.ui.lobbyCharSection || !this.ui.lobbyCharPicker) return;
    this.ui.lobbyCharSection.classList.toggle('hidden', this.isSpectator);
    if (this.isSpectator) return;

    const takenByOther = new Map();
    activeFighters.forEach((p) => {
      if (p.id !== this.localId) {
        const cIdx = ((Number(p.colorIdx) || 0) % PLAYER_COLORS.length + PLAYER_COLORS.length) % PLAYER_COLORS.length;
        takenByOther.set(cIdx, p.name);
      }
    });

    this.ui.lobbyCharPicker.innerHTML = '';
    PLAYER_COLORS.forEach((charSpec, idx) => {
      const owner = takenByOther.get(idx);
      const isSelected = idx === this.selectedColorIdx;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lobby-char-btn' + (isSelected ? ' selected' : '') + (owner ? ' taken' : '');
      btn.style.setProperty('--char-accent', charSpec.hex);
      btn.disabled = Boolean(owner);
      btn.title = owner ? `Taken by ${owner}` : `Choose ${charSpec.name}`;
      btn.innerHTML = `
        <img src="${charSpec.portrait}" alt="${this.escapeHtml(charSpec.name)}" />
        <span>${this.escapeHtml(charSpec.id)}</span>
      `;
      if (!owner) {
        btn.addEventListener('click', () => {
          this.applyLocalCharacterSelection(idx, true);
          this.renderLobbyRoster();
        });
      }
      this.ui.lobbyCharPicker.appendChild(btn);
    });
  }

  renderLobbyRoster() {
    const peers = this.sortPeersByPriority(Array.from(this.lobbyPeers.values()));
    const activeFighters = peers.filter((p) => !p.isSpectator);
    this.ui.lobbyCount.textContent = `${activeFighters.length} / 8`;
    this.ui.lobbyRoster.innerHTML = '';

    peers.forEach((p) => {
      const cIdx = ((Number(p.colorIdx) || 0) % PLAYER_COLORS.length + PLAYER_COLORS.length) % PLAYER_COLORS.length;
      const col = PLAYER_COLORS[cIdx];
      const item = document.createElement('div');
      item.className = 'roster-item';
      const avatarHtml = p.isSpectator
        ? `<span class="roster-dot" style="background:#94a3b8"></span>`
        : `<img class="roster-avatar" style="--char-accent:${col.hex}" src="${col.portrait}" alt="${this.escapeHtml(col.name)}" />`;
      item.innerHTML = `
        ${avatarHtml}
        <span>${this.escapeHtml(p.name)}</span>
        <span class="roster-tag">${p.isSpectator ? '📺 SPECTATOR' : p.isHost ? 'HOST' : 'READY'}</span>
      `;
      this.ui.lobbyRoster.appendChild(item);
    });

    this.renderLobbyCharPicker(activeFighters);

    if (this.isHost) {
      const realCount = activeFighters.length;
      const autoFillBots = realCount >= 2 ? Math.max(0, 4 - realCount) : 0;
      const extraBots = Number(this.ui.lobbyBotSelect.value) || 0;
      const totalBots = Math.min(Math.max(0, 8 - realCount), autoFillBots + extraBots);
      const totalFighters = realCount + totalBots;

      // Multiplayer requires at least 2 real players!
      this.ui.btnHostStart.disabled = realCount < 2;
      if (realCount < 2) {
        this.ui.lobbyStatus.textContent = `Need at least 2 real players to start (${realCount}/2 joined). Share code ${this.roomCode}!`;
      } else if (totalBots > 0) {
        this.ui.lobbyStatus.textContent = `Ready! ${realCount} real players + ${totalBots} CPU bot${totalBots > 1 ? 's' : ''} = ${totalFighters} total fighters.`;
      } else {
        this.ui.lobbyStatus.textContent = `Ready! ${realCount} real players connected — press START MATCH!`;
      }
    }
  }

  async hostStartOnlineMatch() {
    if (!this.isHost || !this.channel) return;
    await this.rosterReadyPromise;

    const peers = this.sortPeersByPriority(
      Array.from(this.lobbyPeers.values()).filter((p) => !p.isSpectator)
    ).slice(0, 8);
    // Enforce minimum 2 real players in Online Multiplayer
    if (peers.length < 2) {
      this.ui.lobbyStatus.textContent = `Need at least 2 real players to start (${peers.length}/2 joined).`;
      return;
    }

    const usedColors = new Set();
    const defaultCharNames = new Set(PLAYER_COLORS.map((c) => c.id));
    const participants = [];

    peers.forEach((peer, idx) => {
      let cIdx = ((Number(peer.colorIdx) || 0) % PLAYER_COLORS.length + PLAYER_COLORS.length) % PLAYER_COLORS.length;
      const wasDuplicate = usedColors.has(cIdx);
      if (wasDuplicate) {
        const free = PLAYER_COLORS.findIndex((_, i) => !usedColors.has(i));
        if (free !== -1) cIdx = free;
      }
      usedColors.add(cIdx);

      // If character was auto-reassigned due to conflict and player used a default character name,
      // update their name to match their assigned character so no two players share a character/name!
      let finalName = peer.name || PLAYER_COLORS[cIdx].id;
      if (wasDuplicate && defaultCharNames.has(String(finalName).trim().toUpperCase())) {
        finalName = PLAYER_COLORS[cIdx].id;
      }

      participants.push({
        id: peer.id,
        slot: idx + 1,
        name: finalName,
        colorIdx: cIdx,
        isBot: false,
      });
    });

    // Automatically add CPU bots so total players is at least 4 (+ any extra Host-selected bots up to 8)
    const autoFillBots = Math.max(0, 4 - participants.length);
    const extraBots = Number(this.ui.lobbyBotSelect.value) || 0;
    const botCount = clamp(autoFillBots + extraBots, 0, Math.max(0, 8 - participants.length));
    for (let b = 0; b < botCount; b++) {
      const free = PLAYER_COLORS.findIndex((_, i) => !usedColors.has(i));
      const cIdx = free !== -1 ? free : b % PLAYER_COLORS.length;
      usedColors.add(cIdx);
      participants.push({
        id: `bot_${b + 1}`,
        slot: participants.length + 1,
        name: BOT_NAMES[cIdx],
        colorIdx: cIdx,
        isBot: true,
      });
    }

    if (participants.length === 0) return;

    const seed = Math.floor(Math.random() * 899999) + 100000;
    this.beginMatch(seed, participants);

    // Broadcast initial match config + initial coins to all joined clients
    const initialCoins = Array.from(this.coins.values()).map((c) => ({
      id: c.id,
      x: Number(c.x.toFixed(2)),
      z: Number(c.z.toFixed(2)),
    }));

    this.channel.send({
      type: 'broadcast',
      event: 'match_start',
      payload: { seed, participants, coins: initialCoins },
    });
  }

  cleanupNetwork() {
    if (this.channel && this.supabase) {
      this.supabase.removeChannel(this.channel);
    }
    this.channel = null;
    this.remoteInputs.clear();
  }

  leaveToMenu() {
    this.cleanupNetwork();
    sfx.stopMusic();
    this.weaponSys?.reset(false);
    this.mode = 'menu';
    this.isOnline = false;
    this.isSpectator = false;
    this.ui.hud.classList.add('hidden');
    this.ui.startCountdown?.classList.add('hidden');
    this.ui.lobby.classList.add('hidden');
    this.ui.results.classList.add('hidden');
    this.ui.menu.classList.remove('hidden');
    this.worldOverlay.innerHTML = '';
  }

  // --------------------------------------------------------------------------
  // MATCH INITIALIZATION
  // --------------------------------------------------------------------------
  beginMatch(seed, participants, syncedCoins = null) {
    this.buildArena(seed);

    this.mode = 'playing';
    const params = new URLSearchParams(window.location.search);
    if (params.has('boss')) {
      this.timeLeft = BOSS_SPAWN_TIME + 3;
    } else if (params.has('wave')) {
      this.timeLeft = MINION_SPAWN_TIME + 3;
    } else {
      this.timeLeft = MATCH_DURATION;
    }
    this.weaponSys.reset(params.has('chest'));
    this.lastCountdownTick = 11;
    this.chestTimer = CHEST_FIRST_SPAWN;
    this.coinRespawnTimer = 2.4;
    this.bannerTimer = 0;

    // Toggle UI screens
    this.ui.menu.classList.add('hidden');
    this.ui.lobby.classList.add('hidden');
    this.ui.results.classList.add('hidden');
    this.ui.hud.classList.remove('hidden');
    this.ui.hud.classList.toggle('spectator-mode', this.isSpectator);
    this.ui.specBadge.classList.toggle('hidden', !this.isSpectator);
    this.ui.timerBox.classList.remove('urgent');
    this.ui.eventBanner.classList.add('hidden');

    // Spawn all players at their assigned spawn points
    participants.forEach((p, idx) => {
      const sp = this.maze.spawns[idx % this.maze.spawns.length];
      const pos = tileToWorld(sp.tx, sp.tz);
      this.spawnPlayer({
        id: p.id,
        slot: p.slot,
        name: p.name,
        colorIdx: p.colorIdx,
        isBot: p.isBot,
        x: pos.x,
        z: pos.z,
      });
    });

    // Spawn initial ~50 floor coins (Host generates; Clients load Host's synced coins)
    if (syncedCoins) {
      syncedCoins.forEach((c) => this.addCoinEntity(c.id, c.x, c.z));
    } else {
      this.spawnInitialCoins(INITIAL_COINS);
    }

    // Room labels
    const countStr = `(${participants.length}/8)`;
    this.ui.roomSub.textContent = `ROOM: ${this.roomCode} ${countStr}`;
    this.ui.specRoomCode.textContent = this.roomCode;
    this.ui.specPlayerCount.textContent = `(${participants.length}/8 PLAYERS)`;

    // Snap camera immediately
    if (this.isSpectator) {
      this.positionSpectatorCamera(true);
    } else {
      const me = this.players.get(this.localId);
      if (me) {
        this.camTarget.set(me.x, 0, me.z);
        this.updatePlayerCamera(1);
      }
    }

    this.updateLeaderboardUI(true);
    this.drawMinimap();

    // 3-second pre-match countdown (3 -> 2 -> 1 -> GO!)
    this.startCountdown = 3.0;
    this.lastStartCountStep = 4;
    this.goBannerTimer = 0;
    this.ui.timer.textContent = formatTime(this.timeLeft);
    sfx.stopMusic();
    this.showStartCountdownStep('3', 'step-3', false);
    this.lastStartCountStep = 3;
  }

  showStartCountdownStep(text, stepClass, isGo) {
    if (!this.ui.startCountdown || !this.ui.startCountdownText) return;
    this.ui.startCountdown.classList.remove('hidden');
    const el = this.ui.startCountdownText;
    el.textContent = text;
    el.className = `start-countdown-text ${stepClass}`;
    // Restart CSS pop animation cleanly on each digit
    void el.offsetWidth;
    sfx.playCountdownBeep(isGo);
  }

  spawnPlayer(cfg) {
    const idx = cfg.colorIdx % PLAYER_COLORS.length;
    const colorSpec = PLAYER_COLORS[idx];
    const rig = createRosterCharacterRig(colorSpec, this.charTemplates[idx]);
    rig.root.position.set(cfg.x, 0, cfg.z);

    if (cfg.id === this.localId) {
      rig.baseRing.material.color.setHex(0xffffff);
      rig.baseRing.material.opacity = 0.72;
    }
    this.entityGroup.add(rig.root);

    // Projected floating HTML label
    const tagEl = document.createElement('div');
    tagEl.className = 'player-tag';
    tagEl.innerHTML = `
      <div class="player-tag-main" style="color:${colorSpec.hex}">
        <span>P${cfg.slot} ${this.escapeHtml(cfg.name)}</span>
        <span class="player-tag-coin">(<span class="coin-num">0</span> <span class="coin-dot"></span>)</span>
      </div>
      ${cfg.id === this.localId ? '<span class="player-tag-you">&lt;YOU&gt;</span>' : ''}
      <span class="status-badge hidden"></span>
    `;
    this.worldOverlay.appendChild(tagEl);

    const player = {
      id: cfg.id,
      slot: cfg.slot,
      name: cfg.name,
      colorIdx: cfg.colorIdx,
      color: colorSpec,
      isBot: Boolean(cfg.isBot),
      x: cfg.x,
      z: cfg.z,
      targetX: cfg.x,
      targetZ: cfg.z,
      vx: 0,
      vz: 0,
      knockX: 0,
      knockZ: 0,
      aim: 0,
      targetAim: 0,
      coins: 0,
      lastRenderedCoins: 0,
      cooldown: 0,
      invulnUntil: 0,
      lastHitShotId: null,
      lastHitShotUntil: 0,
      flashTimer: 0,
      bossImmunityUntil: 0,
      minionImmunityUntil: 0,
      recoil: 0,
      walkPhase: 0,
      rig,
      tagEl,
      coinNumEl: tagEl.querySelector('.coin-num'),
      statusEl: tagEl.querySelector('.status-badge'),
      lastStatusText: '',
      // Bot AI state
      aiPath: [],
      aiRepathTimer: Math.random() * 0.4,
      aiGoalType: 'coin',
      aiRetreatTimer: 0,
    };

    this.players.set(player.id, player);
    this.weaponSys.initPlayerState(player);
    return player;
  }

  // --------------------------------------------------------------------------
  // COINS & CENTRAL BONUS TREASURE CHEST
  // --------------------------------------------------------------------------
  getEmptyCoinTiles(minDistFromPlayers = 1.6) {
    const candidates = [];
    const occupied = new Set();

    // Avoid spawns on initial setup and avoid existing coins
    this.coins.forEach((c) => {
      const t = worldToTile(c.x, c.z);
      occupied.add(`${t.tx},${t.tz}`);
    });
    // Avoid crates & center plinth
    this.maze.crates.forEach((cr) => occupied.add(`${cr.tx},${cr.tz}`));
    occupied.add('9,9');

    for (let z = 1; z < MAZE_SIZE - 1; z++) {
      for (let x = 1; x < MAZE_SIZE - 1; x++) {
        if (this.maze.grid[z][x] !== 0) continue;
        if (occupied.has(`${x},${z}`)) continue;
        const w = tileToWorld(x, z);

        let tooClose = false;
        for (const p of this.players.values()) {
          if (Math.hypot(p.x - w.x, p.z - w.z) < minDistFromPlayers) {
            tooClose = true;
            break;
          }
        }
        if (!tooClose) candidates.push({ tx: x, tz: z, x: w.x, z: w.z });
      }
    }
    return candidates;
  }

  spawnInitialCoins(targetCount) {
    const candidates = this.getEmptyCoinTiles(2.6);
    // Shuffle
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    }
    const count = Math.min(targetCount, candidates.length);
    for (let i = 0; i < count; i++) {
      const c = candidates[i];
      this.addCoinEntity(this.nextCoinId++, c.x, c.z);
    }
  }

  spawnSingleCoin() {
    const candidates = this.getEmptyCoinTiles(4.5);
    if (candidates.length === 0) return;
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    const id = this.nextCoinId++;
    this.addCoinEntity(id, pick.x, pick.z);
    if (this.isOnline && this.isHost) {
      this.broadcastVfx({ type: 'coin_spawn', id, x: pick.x, z: pick.z });
    }
  }

  addCoinEntity(id, x, z) {
    if (this.coins.has(id)) return;
    const mesh = createCoinMesh();
    mesh.position.set(x, 0.45, z);
    this.entityGroup.add(mesh);
    this.coins.set(id, { id, x, z, mesh, phase: Math.random() * Math.PI * 2 });
  }

  removeCoinEntity(id) {
    const c = this.coins.get(id);
    if (!c) return;
    this.entityGroup.remove(c.mesh);
    this.coins.delete(id);
  }

  spawnBonusChest() {
    if (this.bonusChest?.active) return;
    const mesh = createTreasureChestMesh();
    mesh.position.set(0, 0.12, 0);
    this.entityGroup.add(mesh);
    this.bonusChest = { x: 0, z: 0, mesh, active: true };
    this.showEventBanner('💰 BONUS TREASURE CHEST IN CENTER (+8 COINS)!');
    sfx.playChest();
    if (this.isOnline && this.isHost) {
      this.broadcastVfx({ type: 'chest_spawn' });
    }
  }

  collectBonusChest(player) {
    if (!this.bonusChest?.active) return;
    this.entityGroup.remove(this.bonusChest.mesh);
    this.bonusChest.active = false;
    this.chestTimer = CHEST_RESPAWN_INTERVAL;

    player.coins += CHEST_BONUS_COINS;
    this.spawnSparks(0, 0.6, 0, 0xfde047, 18);
    this.spawnFloatingText(player.x, 1.8, player.z, `+${CHEST_BONUS_COINS}`, 'bonus');
    sfx.playChest();
    this.showEventBanner(`🏆 ${player.name} CLAIMED THE BONUS CHEST (+${CHEST_BONUS_COINS})!`);

    if (this.isOnline && this.isHost) {
      this.broadcastVfx({ type: 'chest_pickup', playerId: player.id });
    }
  }

  showEventBanner(text, isBoss = false) {
    this.ui.eventBanner.textContent = text;
    this.ui.eventBanner.classList.toggle('boss-alert', isBoss);
    this.ui.eventBanner.classList.remove('hidden');
    this.bannerTimer = isBoss ? 4.5 : 3.5;
  }

  triggerScreenShake(intensity = 0.45, duration = 0.35) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  // --------------------------------------------------------------------------
  // UNDEFEATABLE FINAL-30s BOSS MONSTERS (Count scales with player count)
  // --------------------------------------------------------------------------
  findNearestWalkableTile(targetTx, targetTz) {
    let best = { tx: 9, tz: 9 };
    let bestDist = Infinity;
    for (let z = 1; z < MAZE_SIZE - 1; z++) {
      for (let x = 1; x < MAZE_SIZE - 1; x++) {
        if (this.maze.grid[z][x] !== 0) continue;
        const d = Math.hypot(x - targetTx, z - targetTz);
        if (d < bestDist) {
          bestDist = d;
          best = { tx: x, tz: z };
        }
      }
    }
    return best;
  }

  createBossEntity(id, x, z, totalCount) {
    // Cap PointLights at 3 bosses so even 7 simultaneous giant bosses run at 60 FPS on mobile WebGL
    const rig = createBossMonsterMesh(id < 3);
    rig.root.position.set(x, 0, z);
    this.entityGroup.add(rig.root);

    const label = totalCount > 1 ? `☠️ BEAST #${id + 1}` : '☠️ DUNGEON BEAST';
    const tagEl = document.createElement('div');
    tagEl.className = 'player-tag boss-tag';
    tagEl.innerHTML = `<div class="player-tag-main">${label}</div>`;
    this.worldOverlay.appendChild(tagEl);

    return {
      id,
      active: true,
      x,
      z,
      targetX: x,
      targetZ: z,
      aim: 0,
      targetAim: 0,
      vx: 0,
      vz: 0,
      slowTimer: 0,
      slamAnim: 0,
      walkPhase: id * 1.4,
      aiPath: [],
      repathTimer: 0,
      patrolTarget: null,
      chasing: false,
      stuckTimer: 0,
      lastCheckX: x,
      lastCheckZ: z,
      rig,
      tagEl,
    };
  }

  spawnBossMonsters(syncedSpawns = null) {
    if (this.bosses.length > 0) return;
    this.bossSpawned = true;

    let spawnList = syncedSpawns;
    if (!spawnList) {
      const count = getBossCountForPlayers(this.players.size);
      // 7 distinct arena anchors so up to 7 giant bosses (8-player room) spread cleanly!
      const preferredAnchors = [
        [9, 9],   // Boss 1: Central courtyard
        [5, 13],  // Boss 2: Lower-left mid-arena
        [13, 5],  // Boss 3: Upper-right mid-arena
        [5, 5],   // Boss 4: Upper-left mid-arena
        [13, 13], // Boss 5: Lower-right mid-arena
        [9, 3],   // Boss 6: North corridor
        [9, 15],  // Boss 7: South corridor
      ];
      spawnList = [];
      for (let i = 0; i < count; i++) {
        const [ax, az] = preferredAnchors[i % preferredAnchors.length];
        const t = this.findNearestWalkableTile(ax, az);
        const w = tileToWorld(t.tx, t.tz);
        spawnList.push({ id: i, x: Number(w.x.toFixed(2)), z: Number(w.z.toFixed(2)) });
      }
    }

    const total = spawnList.length;
    spawnList.forEach((sp) => {
      const boss = this.createBossEntity(sp.id, sp.x, sp.z, total);
      this.bosses.push(boss);
      this.spawnSparks(sp.x, 1.4, sp.z, 0xff3b00, 20);
    });

    // Dramatic entrance!
    this.triggerScreenShake(0.6, 0.55);
    sfx.playMonsterRoar();
    sfx.setMusicMode('boss');
    const msg =
      total === 1
        ? '☠️ FINAL 30s — 1 UNDEFEATABLE MONSTER UNLEASHED!'
        : `☠️ FINAL 30s — ${total} UNDEFEATABLE MONSTERS UNLEASHED!`;
    this.showEventBanner(msg, true);

    if (this.isOnline && this.isHost) {
      this.broadcastVfx({ type: 'monster_spawn', spawns: spawnList });
    }
  }

  // --------------------------------------------------------------------------
  // KILLABLE NORMAL ENEMIES (Appear at 1:00, Count = Players x 3, 5 HP = 5 pellets)
  // --------------------------------------------------------------------------
  createMinionEntity(id, x, z) {
    const rig = createMinionMesh();
    rig.root.position.set(x, 0, z);
    this.entityGroup.add(rig.root);

    // Compact 5-segment floating HP bar
    const hpEl = document.createElement('div');
    hpEl.className = 'minion-hp-wrap';
    for (let i = 0; i < MINION_MAX_HP; i++) {
      const seg = document.createElement('span');
      seg.className = 'minion-hp-seg';
      hpEl.appendChild(seg);
    }
    this.worldOverlay.appendChild(hpEl);

    return {
      id,
      alive: true,
      hp: MINION_MAX_HP,
      x,
      z,
      targetX: x,
      targetZ: z,
      aim: Math.random() * Math.PI * 2,
      targetAim: 0,
      vx: 0,
      vz: 0,
      knockX: 0,
      knockZ: 0,
      flashTimer: 0,
      walkPhase: id * 0.9,
      aiPath: [],
      repathTimer: Math.random() * 0.4,
      patrolTarget: null,
      stuckTimer: 0,
      lastCheckX: x,
      lastCheckZ: z,
      rig,
      hpEl,
      hpSegs: Array.from(hpEl.children),
    };
  }

  updateMinionHpBar(m) {
    m.hpSegs.forEach((seg, idx) => {
      seg.classList.toggle('empty', idx >= m.hp);
    });
    m.hpEl.classList.toggle('mid', m.hp === 2);
    m.hpEl.classList.toggle('low', m.hp <= 1);
  }

  spawnMinionWave(syncedSpawns = null) {
    if (this.minionWaveSpawned) return;
    this.minionWaveSpawned = true;

    let spawnList = syncedSpawns;
    if (!spawnList) {
      const count = this.players.size * MINION_PER_PLAYER;
      // Pick distinct walkable corridor tiles spread across the maze, away from players
      const candidates = [];
      for (let z = 1; z < MAZE_SIZE - 1; z++) {
        for (let x = 1; x < MAZE_SIZE - 1; x++) {
          if (this.maze.grid[z][x] !== 0) continue;
          const w = tileToWorld(x, z);
          let nearPlayer = false;
          for (const p of this.players.values()) {
            if (Math.hypot(p.x - w.x, p.z - w.z) < 3.8) {
              nearPlayer = true;
              break;
            }
          }
          if (!nearPlayer) candidates.push({ x: w.x, z: w.z });
        }
      }
      // Shuffle candidates
      for (let i = candidates.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
      }
      spawnList = [];
      for (let i = 0; i < count; i++) {
        const c = candidates[i % Math.max(1, candidates.length)] || { x: 0, z: 0 };
        spawnList.push({ id: i + 1, x: Number(c.x.toFixed(2)), z: Number(c.z.toFixed(2)) });
      }
    }

    spawnList.forEach((sp) => {
      const m = this.createMinionEntity(sp.id, sp.x, sp.z);
      this.minions.push(m);
      this.spawnSparks(sp.x, 0.7, sp.z, 0xa855f7, 8);
    });

    sfx.playChest();
    this.showEventBanner(`👾 1-MINUTE WAVE — ${spawnList.length} DUNGEON MINIONS SPAWNED!`);

    if (this.isOnline && this.isHost) {
      this.broadcastVfx({ type: 'minion_wave', spawns: spawnList });
    }
  }

  scatterFloorCoins(originX, originZ, count) {
    const drops = [];
    for (let i = 0; i < count; i++) {
      let landX = originX;
      let landZ = originZ;
      for (let attempt = 0; attempt < 16; attempt++) {
        const ang = (i / Math.max(1, count)) * Math.PI * 2 + (Math.random() - 0.5) * 0.9;
        const dist = 1.25 + Math.random() * 1.55;
        const tx = originX + Math.cos(ang) * dist;
        const tz = originZ + Math.sin(ang) * dist;
        if (!this.pointHitsObstacle(tx, tz, 0.28)) {
          landX = tx;
          landZ = tz;
          break;
        }
      }
      const coinId = this.nextCoinId++;
      drops.push({ id: coinId, x: Number(landX.toFixed(2)), z: Number(landZ.toFixed(2)) });
      this.spawnDroppedCoinArc(coinId, originX, originZ, landX, landZ);
    }
    return drops;
  }

  handlePelletHitMinion(minion, pellet) {
    if (!minion.alive) return;
    minion.hp -= 1; // 1 pellet = 1 hit (3 hits kills it)
    minion.flashTimer = 0.2;
    this.updateMinionHpBar(minion);

    const kLen = Math.hypot(pellet.vx, pellet.vz) || 1;
    minion.knockX = (pellet.vx / kLen) * 4.5;
    minion.knockZ = (pellet.vz / kLen) * 4.5;

    this.spawnSparks(pellet.x, 0.75, pellet.z, 0xc084fc, 5);

    if (minion.hp <= 0) {
      const drops = this.scatterFloorCoins(minion.x, minion.z, MINION_KILL_COINS);
      this.removeMinionVisuals(minion);
      sfx.playHitSteal();
      if (this.isOnline && this.isHost) {
        this.broadcastVfx({ type: 'minion_kill', id: minion.id, x: minion.x, z: minion.z, drops });
      }
    } else {
      if (this.isOnline && this.isHost) {
        this.broadcastVfx({ type: 'minion_hit', id: minion.id, hp: minion.hp, x: pellet.x, z: pellet.z });
      }
    }
  }

  removeMinionVisuals(minion) {
    if (!minion.alive) return;
    minion.alive = false;
    this.spawnSparks(minion.x, 0.8, minion.z, 0xfde047, 14);
    this.spawnSparks(minion.x, 0.8, minion.z, 0xa855f7, 10);
    this.entityGroup.remove(minion.rig.root);
    minion.hpEl.remove();
  }

  handleMinionHitPlayer(minion, victim) {
    const now = performance.now() / 1000;
    if (this.weaponSys.isPlayerShielded(victim, now)) {
      this.weaponSys.flashShieldRipple(victim);
      return;
    }
    if (now < victim.minionImmunityUntil || now < victim.bossImmunityUntil) return;
    victim.minionImmunityUntil = now + MINION_HIT_IMMUNITY;
    victim.flashTimer = 0.32;

    const dx = victim.x - minion.x;
    const dz = victim.z - minion.z;
    const len = Math.hypot(dx, dz) || 1;
    victim.knockX = (dx / len) * MINION_KNOCKBACK;
    victim.knockZ = (dz / len) * MINION_KNOCKBACK;

    // Drop 5% of the player's coins onto nearby walkable floor tiles!
    const dropCount = victim.coins > 0 ? Math.max(1, Math.round(victim.coins * MINION_COIN_DROP_RATIO)) : 0;
    let drops = [];
    if (dropCount > 0) {
      victim.coins -= dropCount;
      drops = this.scatterFloorCoins(victim.x, victim.z, dropCount);
    }

    this.applyMinionHitVisuals(victim, dropCount);

    // Pivot minion to roam away slightly after striking so it doesn't camp
    const myT = worldToTile(minion.x, minion.z);
    minion.aiPath = [];
    minion.patrolTarget = this.pickRandomWalkableTile(myT);
    minion.repathTimer = 0;

    if (this.isOnline && this.isHost) {
      this.broadcastVfx({ type: 'minion_slam', victimId: victim.id, dropCount, drops });
    }
  }

  applyMinionHitVisuals(victim, dropCount) {
    victim.flashTimer = 0.32;
    this.spawnSparks(victim.x, 0.75, victim.z, 0xf97316, 10);
    sfx.playHitSteal();
    if (victim.id === this.localId) {
      this.triggerScreenShake(0.26, 0.2);
    }
    if (dropCount > 0) {
      this.spawnFloatingText(victim.x, 1.65, victim.z, `-${dropCount}`, 'loss');
    }
  }

  updateMinions(dt) {
    if (this.minions.length === 0) return;
    const nowSec = performance.now() / 1000;

    for (let i = this.minions.length - 1; i >= 0; i--) {
      const m = this.minions[i];
      if (!m.alive) {
        this.minions.splice(i, 1);
        continue;
      }
      m.flashTimer = Math.max(0, m.flashTimer - dt);

      if (this.isHost) {
        m.repathTimer -= dt;
        m.stuckTimer += dt;

        // Find nearest non-immune player within MINION_DETECT_RANGE
        let targetPlayer = null;
        let nearestDist = MINION_DETECT_RANGE;
        for (const p of this.players.values()) {
          if (nowSec < p.minionImmunityUntil) continue;
          const d = Math.hypot(p.x - m.x, p.z - m.z);
          if (d < nearestDist) {
            nearestDist = d;
            targetPlayer = p;
          }
        }

        const myT = worldToTile(m.x, m.z);

        // Stuck-watchdog
        if (m.stuckTimer >= 0.5) {
          const md = Math.hypot(m.x - m.lastCheckX, m.z - m.lastCheckZ);
          m.lastCheckX = m.x;
          m.lastCheckZ = m.z;
          m.stuckTimer = 0;
          if (md < 0.25) {
            const tc = tileToWorld(myT.tx, myT.tz);
            m.x = lerp(m.x, tc.x, 0.5);
            m.z = lerp(m.z, tc.z, 0.5);
            m.aiPath = [];
            m.patrolTarget = this.pickRandomWalkableTile(myT);
            m.repathTimer = 0;
          }
        }

        if (m.repathTimer <= 0 || m.aiPath.length === 0) {
          if (targetPlayer) {
            m.repathTimer = 0.4;
            m.patrolTarget = null;
            const pt = worldToTile(targetPlayer.x, targetPlayer.z);
            m.aiPath = this.bfsPath(myT.tx, myT.tz, pt.tx, pt.tz);
          } else {
            m.repathTimer = 0.8;
            if (!m.patrolTarget || (myT.tx === m.patrolTarget.tx && myT.tz === m.patrolTarget.tz) || m.aiPath.length === 0) {
              m.patrolTarget = this.pickRandomWalkableTile(myT);
            }
            m.aiPath = this.bfsPath(myT.tx, myT.tz, m.patrolTarget.tx, m.patrolTarget.tz);
          }
        }

        while (m.aiPath.length > 0) {
          const w = tileToWorld(m.aiPath[0].tx, m.aiPath[0].tz);
          if (Math.hypot(w.x - m.x, w.z - m.z) < 0.45) {
            m.aiPath.shift();
          } else {
            break;
          }
        }

        let mx = 0;
        let mz = 0;
        if (
          targetPlayer &&
          nearestDist < 3.2 &&
          this.hasWideWallClearance(m.x, m.z, targetPlayer.x, targetPlayer.z, MINION_RADIUS)
        ) {
          const dx = targetPlayer.x - m.x;
          const dz = targetPlayer.z - m.z;
          const len = Math.hypot(dx, dz) || 1;
          mx = dx / len;
          mz = dz / len;
        } else if (m.aiPath.length > 0) {
          const w = tileToWorld(m.aiPath[0].tx, m.aiPath[0].tz);
          const dx = w.x - m.x;
          const dz = w.z - m.z;
          const d = Math.hypot(dx, dz) || 1;
          mx = dx / d;
          mz = dz / d;
        }

        // Mild minion-to-minion separation
        for (const other of this.minions) {
          if (other === m || !other.alive) continue;
          const sdx = m.x - other.x;
          const sdz = m.z - other.z;
          const sd = Math.hypot(sdx, sdz);
          if (sd > 0.001 && sd < 0.95) {
            mx += (sdx / sd) * (0.95 - sd) * 0.9;
            mz += (sdz / sd) * (0.95 - sd) * 0.9;
          }
        }
        const ml = Math.hypot(mx, mz);
        if (ml > 1) {
          mx /= ml;
          mz /= ml;
        }

        const spd = targetPlayer ? MINION_SPEED : MINION_SPEED * 0.85;
        const dx = (mx * spd + m.knockX) * dt;
        const dz = (mz * spd + m.knockZ) * dt;
        m.knockX *= Math.exp(-10 * dt);
        m.knockZ *= Math.exp(-10 * dt);

        const prevX = m.x;
        const prevZ = m.z;
        const moved = this.moveWithCollision(m.x, m.z, dx, dz, MINION_RADIUS, true);
        m.x = moved.x;
        m.z = moved.z;
        m.vx = (m.x - prevX) / Math.max(dt, 0.001);
        m.vz = (m.z - prevZ) / Math.max(dt, 0.001);

        if (Math.hypot(mx, mz) > 0.1) {
          m.aim = lerpAngle(m.aim, Math.atan2(mx, mz), Math.min(1, dt * 11));
        }

        // Check contact with players
        for (const p of this.players.values()) {
          if (Math.hypot(p.x - m.x, p.z - m.z) < PLAYER_RADIUS + MINION_RADIUS) {
            this.handleMinionHitPlayer(m, p);
          }
        }
      } else {
        const prevX = m.x;
        const prevZ = m.z;
        m.x = lerp(m.x, m.targetX, Math.min(1, dt * 12));
        m.z = lerp(m.z, m.targetZ, Math.min(1, dt * 12));
        m.vx = (m.x - prevX) / Math.max(dt, 0.001);
        m.vz = (m.z - prevZ) / Math.max(dt, 0.001);
        m.aim = lerpAngle(m.aim, m.targetAim, Math.min(1, dt * 12));
      }

      // Animate Minion Rig
      const vSpd = Math.hypot(m.vx, m.vz);
      m.rig.root.position.set(m.x, 0, m.z);
      m.rig.body.rotation.y = m.aim;
      m.walkPhase += dt * Math.max(2.0, vSpd * 2.8);
      const step = vSpd > 0.25 ? Math.sin(m.walkPhase) : 0;
      m.rig.leftLeg.position.z = step * 0.14;
      m.rig.rightLeg.position.z = -step * 0.14;
      m.rig.body.position.y = Math.abs(step) * 0.07;

      // Hit flash
      const fAmt = m.flashTimer > 0 ? 0.9 : 0;
      m.rig.flashMats.forEach((mat) => {
        mat.emissive.setHex(0xffffff);
        mat.emissiveIntensity = fAmt;
      });
    }
  }

  pickRandomWalkableTile(minTileDistFrom = null) {
    let best = { tx: 9, tz: 9 };
    let bestDist = -1;
    for (let tries = 0; tries < 50; tries++) {
      const tx = 1 + Math.floor(Math.random() * (MAZE_SIZE - 2));
      const tz = 1 + Math.floor(Math.random() * (MAZE_SIZE - 2));
      if (this.maze.grid[tz][tx] !== 0) continue;
      if (!minTileDistFrom) return { tx, tz };
      const d = Math.hypot(tx - minTileDistFrom.tx, tz - minTileDistFrom.tz);
      if (d >= 7) return { tx, tz };
      if (d > bestDist) {
        bestDist = d;
        best = { tx, tz };
      }
    }
    return best;
  }

  hasWideWallClearance(x1, z1, x2, z2, halfWidth = 0.42) {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.01) return true;
    const px = (-dz / dist) * halfWidth;
    const pz = (dx / dist) * halfWidth;
    const steps = Math.ceil(dist / 0.35);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const cx = lerp(x1, x2, t);
      const cz = lerp(z1, z2, t);
      // Check center and both side edges against solid brick walls
      const cT = worldToTile(cx, cz);
      const lT = worldToTile(cx + px, cz + pz);
      const rT = worldToTile(cx - px, cz - pz);
      if (
        this.isSolidTile(cT.tx, cT.tz) ||
        this.isSolidTile(lT.tx, lT.tz) ||
        this.isSolidTile(rT.tx, rT.tz)
      ) {
        return false;
      }
    }
    return true;
  }

  handlePelletHitBoss(boss, pellet) {
    if (!boss?.active) return;
    boss.slowTimer = BOSS_SLOW_DURATION;
    this.spawnSparks(pellet.x, 0.9, pellet.z, 0x93c5fd, 6);
    sfx.playArmorClang();

    if (this.isOnline && this.isHost) {
      this.broadcastVfx({ type: 'monster_slow', bossId: boss.id, x: pellet.x, z: pellet.z });
    }
  }

  spawnDroppedCoinArc(coinId, startX, startZ, endX, endZ) {
    const mesh = createCoinMesh();
    mesh.position.set(startX, 0.9, startZ);
    this.vfxGroup.add(mesh);
    this.droppedCoinArcs.push({
      coinId,
      mesh,
      startX,
      startZ,
      endX,
      endZ,
      t: 0,
      duration: 0.42 + Math.random() * 0.14,
      arcHeight: 1.45 + Math.random() * 0.65,
    });
  }

  handleBossSlamPlayer(boss, victim) {
    const now = performance.now() / 1000;
    if (this.weaponSys.isPlayerShielded(victim, now)) {
      this.weaponSys.flashShieldRipple(victim);
      return;
    }
    if (now < victim.bossImmunityUntil) return;
    victim.bossImmunityUntil = now + BOSS_HIT_IMMUNITY;
    victim.flashTimer = 0.4;
    boss.slamAnim = 1.0;

    // Strong knockback away from the boss
    const dx = victim.x - boss.x;
    const dz = victim.z - boss.z;
    const len = Math.hypot(dx, dz) || 1;
    victim.knockX = (dx / len) * BOSS_KNOCKBACK;
    victim.knockZ = (dz / len) * BOSS_KNOCKBACK;
    victim.aiRetreatTimer = 1.4;

    // Drop 10% of the player's coins onto nearby walkable floor tiles!
    const dropCount = victim.coins > 0 ? Math.max(1, Math.round(victim.coins * BOSS_COIN_DROP_RATIO)) : 0;
    const drops = [];
    if (dropCount > 0) {
      victim.coins -= dropCount;
      for (let i = 0; i < dropCount; i++) {
        // Pick a walkable landing spot scattered around the hit player
        let landX = victim.x;
        let landZ = victim.z;
        for (let attempt = 0; attempt < 16; attempt++) {
          const ang = (i / dropCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.9;
          const dist = 1.35 + Math.random() * 1.65;
          const tx = victim.x + Math.cos(ang) * dist;
          const tz = victim.z + Math.sin(ang) * dist;
          if (!this.pointHitsObstacle(tx, tz, 0.28)) {
            landX = tx;
            landZ = tz;
            break;
          }
        }
        const coinId = this.nextCoinId++;
        drops.push({ id: coinId, x: Number(landX.toFixed(2)), z: Number(landZ.toFixed(2)) });
        this.spawnDroppedCoinArc(coinId, victim.x, victim.z, landX, landZ);
      }
    }

    this.applyBossSlamVisuals(boss, victim, dropCount);

    // Immediately break target lock & pick a fresh distant patrol tile if no other prey nearby
    const myT = worldToTile(boss.x, boss.z);
    boss.aiPath = [];
    boss.patrolTarget = this.pickRandomWalkableTile(myT);
    boss.repathTimer = 0;

    if (this.isOnline && this.isHost) {
      this.broadcastVfx({
        type: 'monster_slam',
        bossId: boss.id,
        victimId: victim.id,
        dropCount,
        drops,
      });
    }
  }

  applyBossSlamVisuals(boss, victim, dropCount) {
    victim.flashTimer = 0.4;
    if (boss) boss.slamAnim = 1.0;
    this.spawnSparks(victim.x, 0.85, victim.z, 0xff3b00, 14);
    sfx.playMonsterSlam();
    if (victim.id === this.localId) {
      this.triggerScreenShake(0.45, 0.32);
    }
    if (dropCount > 0) {
      this.spawnFloatingText(victim.x, 1.75, victim.z, `-${dropCount}`, 'loss');
    }
  }

  updateBossMonsters(dt) {
    if (this.bosses.length === 0) return;
    const nowSec = performance.now() / 1000;
    const claimedTargets = new Set();

    for (const b of this.bosses) {
      if (!b.active) continue;
      b.slowTimer = Math.max(0, b.slowTimer - dt);
      b.slamAnim = Math.max(0, b.slamAnim - dt * 3.2);

      if (this.isHost) {
        b.repathTimer -= dt;
        b.stuckTimer += dt;

        // Find nearest NON-IMMUNE nearby character within BOSS_DETECT_RANGE
        // (Add a spread preference penalty if another Boss is already chasing that player)
        let targetPlayer = null;
        let bestScore = BOSS_DETECT_RANGE;
        let nearestDist = Infinity;
        for (const p of this.players.values()) {
          if (nowSec < p.bossImmunityUntil) continue;
          const d = Math.hypot(p.x - b.x, p.z - b.z);
          if (d >= BOSS_DETECT_RANGE) continue;
          const score = d + (claimedTargets.has(p.id) ? 6.0 : 0);
          if (score < bestScore) {
            bestScore = score;
            nearestDist = d;
            targetPlayer = p;
          }
        }
        if (targetPlayer) claimedTargets.add(targetPlayer.id);
        b.chasing = Boolean(targetPlayer);

        const myT = worldToTile(b.x, b.z);

        // Stuck-detector watchdog: if Boss barely moved over 0.4s, center it cleanly & repath!
        if (b.stuckTimer >= 0.4) {
          const movedDist = Math.hypot(b.x - b.lastCheckX, b.z - b.lastCheckZ);
          b.lastCheckX = b.x;
          b.lastCheckZ = b.z;
          b.stuckTimer = 0;
          if (movedDist < 0.28 && b.slowTimer <= 0) {
            const tileCenter = tileToWorld(myT.tx, myT.tz);
            b.x = lerp(b.x, tileCenter.x, 0.55);
            b.z = lerp(b.z, tileCenter.z, 0.55);
            b.aiPath = [];
            b.patrolTarget = this.pickRandomWalkableTile(myT);
            b.repathTimer = 0;
          }
        }

        if (b.repathTimer <= 0 || b.aiPath.length === 0) {
          if (targetPlayer) {
            b.repathTimer = 0.25;
            b.patrolTarget = null;
            const pt = worldToTile(targetPlayer.x, targetPlayer.z);
            b.aiPath = this.bfsPath(myT.tx, myT.tz, pt.tx, pt.tz);
          } else {
            b.repathTimer = 0.55;
            if (
              !b.patrolTarget ||
              (myT.tx === b.patrolTarget.tx && myT.tz === b.patrolTarget.tz) ||
              b.aiPath.length === 0
            ) {
              b.patrolTarget = this.pickRandomWalkableTile(myT);
            }
            b.aiPath = this.bfsPath(myT.tx, myT.tz, b.patrolTarget.tx, b.patrolTarget.tz);
          }
        }

        // Advance past any already-reached BFS waypoints with zero pause
        while (b.aiPath.length > 0) {
          const w = tileToWorld(b.aiPath[0].tx, b.aiPath[0].tz);
          if (Math.hypot(w.x - b.x, w.z - b.z) < 0.48) {
            b.aiPath.shift();
          } else {
            break;
          }
        }

        // Compute movement vector
        let mx = 0;
        let mz = 0;
        if (
          targetPlayer &&
          nearestDist < 3.6 &&
          this.hasWideWallClearance(b.x, b.z, targetPlayer.x, targetPlayer.z, BOSS_WALL_RADIUS)
        ) {
          const dx = targetPlayer.x - b.x;
          const dz = targetPlayer.z - b.z;
          const len = Math.hypot(dx, dz) || 1;
          mx = dx / len;
          mz = dz / len;
        } else if (b.aiPath.length > 0) {
          const w = tileToWorld(b.aiPath[0].tx, b.aiPath[0].tz);
          const dx = w.x - b.x;
          const dz = w.z - b.z;
          const d = Math.hypot(dx, dz) || 1;
          mx = dx / d;
          mz = dz / d;
        } else if (targetPlayer) {
          const dx = targetPlayer.x - b.x;
          const dz = targetPlayer.z - b.z;
          const len = Math.hypot(dx, dz) || 1;
          mx = dx / len;
          mz = dz / len;
        } else {
          b.patrolTarget = this.pickRandomWalkableTile(myT);
          b.aiPath = this.bfsPath(myT.tx, myT.tz, b.patrolTarget.tx, b.patrolTarget.tz);
        }

        // Gentle Boss-to-Boss separation so multiple bosses never overlap into one mesh
        for (const other of this.bosses) {
          if (other === b || !other.active) continue;
          const sdx = b.x - other.x;
          const sdz = b.z - other.z;
          const sd = Math.hypot(sdx, sdz);
          if (sd > 0.001 && sd < 1.55) {
            const push = (1.55 - sd) * 0.85;
            mx += (sdx / sd) * push;
            mz += (sdz / sd) * push;
          }
        }
        const mLen = Math.hypot(mx, mz);
        if (mLen > 1) {
          mx /= mLen;
          mz /= mLen;
        }

        const speedMult = b.slowTimer > 0 ? BOSS_SLOW_MULT : targetPlayer ? 1.0 : 0.92;
        const moveSpd = BOSS_BASE_SPEED * speedMult;
        const prevX = b.x;
        const prevZ = b.z;
        const moved = this.moveWithCollision(b.x, b.z, mx * moveSpd * dt, mz * moveSpd * dt, BOSS_WALL_RADIUS, true);
        b.x = moved.x;
        b.z = moved.z;
        b.vx = (b.x - prevX) / Math.max(dt, 0.001);
        b.vz = (b.z - prevZ) / Math.max(dt, 0.001);

        if (Math.hypot(mx, mz) > 0.1) {
          b.aim = lerpAngle(b.aim, Math.atan2(mx, mz), Math.min(1, dt * 12));
        }

        // Check slam contact against all players
        for (const p of this.players.values()) {
          if (Math.hypot(p.x - b.x, p.z - b.z) < PLAYER_RADIUS + BOSS_RADIUS) {
            this.handleBossSlamPlayer(b, p);
          }
        }
      } else {
        // Client smooth interpolation of Boss Monster
        const prevX = b.x;
        const prevZ = b.z;
        b.x = lerp(b.x, b.targetX, Math.min(1, dt * 12));
        b.z = lerp(b.z, b.targetZ, Math.min(1, dt * 12));
        b.vx = (b.x - prevX) / Math.max(dt, 0.001);
        b.vz = (b.z - prevZ) / Math.max(dt, 0.001);
        b.aim = lerpAngle(b.aim, b.targetAim, Math.min(1, dt * 12));
      }

      // Animate Procedural 3D Boss Monster
      const spd = Math.hypot(b.vx, b.vz);
      b.rig.root.position.set(b.x, 0, b.z);
      b.rig.body.rotation.y = b.aim;
      b.rig.body.rotation.x = lerp(b.rig.body.rotation.x, b.chasing ? 0.14 : 0.04, Math.min(1, dt * 8));
      b.walkPhase += dt * Math.max(2.2, spd * 2.3);

      const stomp = spd > 0.25 ? Math.sin(b.walkPhase) : 0;
      b.rig.leftLeg.position.z = stomp * 0.22;
      b.rig.rightLeg.position.z = -stomp * 0.22;
      b.rig.body.position.y = Math.abs(stomp) * 0.11;

      const slamSwing = Math.sin(b.slamAnim * Math.PI) * 1.25;
      b.rig.leftArm.rotation.x = -stomp * 0.55 - slamSwing;
      b.rig.rightArm.rotation.x = stomp * 0.55 - slamSwing;

      // Blue-white frost/stagger flash when slowed by shotgun fire; otherwise glowing ruby-gold shine!
      const isSlowed = b.slowTimer > 0;
      b.rig.flashMats.forEach((m) => {
        if (isSlowed) {
          m.emissive.setHex(0x60a5fa);
          m.emissiveIntensity = 0.85;
        } else {
          m.emissive.setHex(m.userData.baseEmissive ?? 0x9f1239);
          m.emissiveIntensity = m.userData.baseEmissiveIntensity ?? 0.55;
        }
      });
    }
  }

  // --------------------------------------------------------------------------
  // COLLISION & PHYSICS (Smooth Wall + Crate Sliding)
  // --------------------------------------------------------------------------
  isSolidTile(tx, tz) {
    if (tx < 0 || tz < 0 || tx >= MAZE_SIZE || tz >= MAZE_SIZE) return true;
    return this.maze.grid[tz][tx] === 1;
  }

  resolveCircleBox(px, pz, r, bx, bz, halfW, halfH) {
    const closestX = clamp(px, bx - halfW, bx + halfW);
    const closestZ = clamp(pz, bz - halfH, bz + halfH);
    const dx = px - closestX;
    const dz = pz - closestZ;
    const distSq = dx * dx + dz * dz;
    if (distSq < r * r) {
      const dist = Math.sqrt(distSq);
      if (dist > 0.0001) {
        const push = r - dist;
        return { x: px + (dx / dist) * push, z: pz + (dz / dist) * push, hit: true };
      } else {
        // Fallback push along shallowest axis
        const ox = halfW + r - Math.abs(px - bx);
        const oz = halfH + r - Math.abs(pz - bz);
        if (ox < oz) return { x: px + (px >= bx ? ox : -ox), z: pz, hit: true };
        return { x: px, z: pz + (pz >= bz ? oz : -oz), hit: true };
      }
    }
    return { x: px, z: pz, hit: false };
  }

  moveWithCollision(px, pz, dx, dz, radius, ignoreCrates = false) {
    let nx = px + dx;
    let nz = pz + dz;

    // Resolve against neighboring maze walls
    const center = worldToTile(nx, nz);
    for (let tz = center.tz - 1; tz <= center.tz + 1; tz++) {
      for (let tx = center.tx - 1; tx <= center.tx + 1; tx++) {
        if (!this.isSolidTile(tx, tz)) continue;
        const w = tileToWorld(tx, tz);
        const res = this.resolveCircleBox(nx, nz, radius, w.x, w.z, TILE_SIZE * 0.5, TILE_SIZE * 0.5);
        nx = res.x;
        nz = res.z;
      }
    }

    // Resolve against wooden cover crates (Boss tramples past crates so it never wedges!)
    if (!ignoreCrates) {
      for (const cr of this.maze.crates) {
        if (Math.abs(nx - cr.x) > 1.4 || Math.abs(nz - cr.z) > 1.4) continue;
        const res = this.resolveCircleBox(nx, nz, radius, cr.x, cr.z, cr.half, cr.half);
        nx = res.x;
        nz = res.z;
      }
    }

    const limit = HALF_WORLD - TILE_SIZE - radius;
    nx = clamp(nx, -limit, limit);
    nz = clamp(nz, -limit, limit);
    return { x: nx, z: nz };
  }

  pointHitsObstacle(x, z, r = 0.08) {
    const t = worldToTile(x, z);
    if (this.isSolidTile(t.tx, t.tz)) return true;
    for (const cr of this.maze.crates) {
      if (Math.abs(x - cr.x) < cr.half + r && Math.abs(z - cr.z) < cr.half + r) return true;
    }
    return false;
  }

  hasLineOfSight(x1, z1, x2, z2) {
    const dist = Math.hypot(x2 - x1, z2 - z1);
    const steps = Math.ceil(dist / 0.45);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (this.pointHitsObstacle(lerp(x1, x2, t), lerp(z1, z2, t), 0.05)) return false;
    }
    return true;
  }

  // --------------------------------------------------------------------------
  // SHORT-RANGE SHOTGUN & COIN-STEAL COMBAT
  // --------------------------------------------------------------------------
  fireShotgun(shooter, angleOverride = null) {
    if (shooter.cooldown > 0) return;
    shooter.cooldown = SHOTGUN_COOLDOWN;
    shooter.recoil = 1.0;

    const aim = angleOverride !== null ? angleOverride : shooter.aim;
    const shotId = `${shooter.id}_${performance.now().toFixed(0)}_${Math.random().toString(36).slice(2, 5)}`;

    // Muzzle world position directly from the character's 3D weapon barrel (or right-hand offset)
    let muzzleX = shooter.x + Math.sin(aim) * 0.72 - Math.cos(aim) * 0.28;
    let muzzleZ = shooter.z + Math.cos(aim) * 0.72 + Math.sin(aim) * 0.28;
    if (shooter.rig.weaponNode) {
      shooter.rig.root.updateMatrixWorld(true);
      shooter.rig.weaponNode.getWorldPosition(TMP_VEC3);
      muzzleX = TMP_VEC3.x + Math.sin(aim) * 0.34;
      muzzleZ = TMP_VEC3.z + Math.cos(aim) * 0.34;
    }

    this.spawnShotgunVfx(muzzleX, muzzleZ, aim, shooter.id === this.localId);

    // Spawn 4 spread pellets
    for (let i = 0; i < SHOTGUN_PELLETS; i++) {
      const frac = SHOTGUN_PELLETS > 1 ? i / (SHOTGUN_PELLETS - 1) - 0.5 : 0;
      const spreadAngle = aim + frac * SHOTGUN_SPREAD + (Math.random() - 0.5) * 0.035;
      this.spawnPellet(shooter.id, shotId, muzzleX, muzzleZ, spreadAngle);
    }

    if (this.isOnline && this.isHost) {
      this.broadcastVfx({ type: 'shot', shooterId: shooter.id, x: muzzleX, z: muzzleZ, aim });
    }
  }

  spawnPellet(shooterId, shotId, x, z, angle) {
    const mesh = new THREE.Mesh(SHARED_PELLET_GEO, SHARED_PELLET_MAT);
    mesh.position.set(x, 0.62, z);
    mesh.rotation.y = angle;
    this.vfxGroup.add(mesh);

    this.pellets.push({
      shooterId,
      shotId,
      x,
      z,
      vx: Math.sin(angle) * PELLET_SPEED,
      vz: Math.cos(angle) * PELLET_SPEED,
      dist: 0,
      mesh,
    });
  }

  spawnShotgunVfx(x, z, aim, isLocal) {
    sfx.playShotgun(isLocal ? 0.48 : 0.22);

    // Reuse permanent pooled muzzle flash PointLight (ZERO shader recompiles!)
    if (this.muzzleFlashLight) {
      this.muzzleFlashLight.position.set(x, 0.85, z);
      this.muzzleFlashLight.intensity = 4.2;
      this.muzzleLightTimer = 0.085;
    }

    // Bright Muzzle Flash Star
    const flash = new THREE.Mesh(
      SHARED_FLASH_GEO,
      new THREE.MeshBasicMaterial({ color: 0xffb703, transparent: true, opacity: 0.95 })
    );
    flash.position.set(x, 0.62, z);
    flash.scale.set(0.85, 0.85, 1.7);
    flash.rotation.y = aim;
    this.vfxGroup.add(flash);

    this.particles.push({
      mesh: flash,
      disposeMat: true,
      vx: Math.sin(aim) * 1.5,
      vy: 0,
      vz: Math.cos(aim) * 1.5,
      life: 0.09,
      maxLife: 0.09,
      grow: 2.2,
    });

    // Billowing Smoke Puffs (capped cleanly so large firefights stay 60fps)
    const smokeCount = this.particles.length > 50 ? 2 : 4;
    for (let i = 0; i < smokeCount; i++) {
      const smoke = new THREE.Mesh(
        SHARED_SMOKE_GEO,
        new THREE.MeshBasicMaterial({ color: 0xd1d5db, transparent: true, opacity: 0.62 })
      );
      smoke.scale.setScalar(0.8 + Math.random() * 0.5);
      smoke.position.set(x, 0.6 + (Math.random() - 0.5) * 0.15, z);
      this.vfxGroup.add(smoke);

      const sa = aim + (Math.random() - 0.5) * 0.7;
      const spd = 2.2 + Math.random() * 2.5;
      this.particles.push({
        mesh: smoke,
        disposeMat: true,
        vx: Math.sin(sa) * spd,
        vy: 0.9 + Math.random() * 0.6,
        vz: Math.cos(sa) * spd,
        life: 0.32 + Math.random() * 0.14,
        maxLife: 0.46,
        grow: 2.5,
        drag: 4.5,
      });
    }
  }

  spawnSparks(x, y, z, colorHex = 0xff922b, count = 7) {
    const budget = Math.max(0, 68 - this.particles.length);
    const actual = Math.min(count, budget);
    for (let i = 0; i < actual; i++) {
      const spark = new THREE.Mesh(
        SHARED_SPARK_GEO,
        new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 })
      );
      spark.position.set(x, y, z);
      this.vfxGroup.add(spark);

      const a = Math.random() * Math.PI * 2;
      const spd = 2.5 + Math.random() * 4.5;
      this.particles.push({
        mesh: spark,
        disposeMat: true,
        vx: Math.cos(a) * spd,
        vy: 2.2 + Math.random() * 3.0,
        vz: Math.sin(a) * spd,
        life: 0.24 + Math.random() * 0.14,
        maxLife: 0.38,
        gravity: 12,
      });
    }
  }

  spawnFlyingCoins(fromPlayer, toPlayer, count) {
    for (let i = 0; i < count; i++) {
      const mesh = createCoinMesh();
      mesh.scale.setScalar(0.9);
      mesh.position.set(fromPlayer.x, 0.9, fromPlayer.z);
      this.vfxGroup.add(mesh);

      this.flyingCoins.push({
        mesh,
        startX: fromPlayer.x + (Math.random() - 0.5) * 0.35,
        startZ: fromPlayer.z + (Math.random() - 0.5) * 0.35,
        toId: toPlayer.id,
        t: -i * 0.06, // Slight stagger for dramatic coin stream
        duration: 0.48,
        arcHeight: 1.55 + Math.random() * 0.75,
        sideCurve: (Math.random() - 0.5) * 1.4,
      });
    }
  }

  spawnFloatingText(x, y, z, text, kind = 'gain', mergeKey = null) {
    // Merge rapid multi-pellet hits from the SAME shotgun blast into "-3" / "+3"
    if (mergeKey) {
      const existing = this.floatPopups.find((f) => f.mergeKey === mergeKey && f.age < 0.25);
      if (existing) {
        const delta = parseInt(text, 10) || 0;
        existing.amount += delta;
        const sign = existing.amount > 0 ? '+' : '';
        existing.el.innerHTML = `${sign}${existing.amount} <span class="coin-dot"></span>`;
        existing.age = 0;
        return;
      }
    }

    const el = document.createElement('div');
    el.className = `float-popup ${kind}`;
    const isCoinDelta = /^[+-]\d+/.test(String(text));
    el.innerHTML = isCoinDelta ? `${text} <span class="coin-dot"></span>` : this.escapeHtml(text);
    this.worldOverlay.appendChild(el);

    this.floatPopups.push({
      el,
      x,
      y,
      z,
      age: 0,
      life: 1.05,
      mergeKey,
      amount: parseInt(text, 10) || 0,
    });
  }

  handlePelletHit(pellet, victim) {
    const now = performance.now() / 1000;
    const isSameBlast = victim.lastHitShotId === pellet.shotId && now <= victim.lastHitShotUntil;
    if (!isSameBlast && now < victim.invulnUntil) {
      return false; // Protected by 0.5s invulnerability
    }

    const shooter = this.players.get(pellet.shooterId);
    if (!shooter) return true;

    // Trigger/refresh same-shot burst window + 0.5s post-hit invulnerability
    if (!isSameBlast) {
      victim.lastHitShotId = pellet.shotId;
      victim.lastHitShotUntil = now + SAME_SHOT_GRACE;
      victim.invulnUntil = now + HIT_INVULN_TIME;

      // Apply knockback once per blast
      const kLen = Math.hypot(pellet.vx, pellet.vz) || 1;
      victim.knockX = (pellet.vx / kLen) * KNOCKBACK_FORCE;
      victim.knockZ = (pellet.vz / kLen) * KNOCKBACK_FORCE;
      victim.aiRetreatTimer = 0.7;
    }

    victim.flashTimer = 0.26;
    const stolen = victim.coins > 0 ? 1 : 0;
    if (stolen > 0) {
      victim.coins -= stolen;
      shooter.coins += stolen;
    }

    // When hit by another player and coins become 0 -> Dizzy for 3 seconds!
    const becameDizzy = victim.coins <= 0;
    if (becameDizzy) {
      this.weaponSys.triggerZeroCoinDizzy(victim, now);
    }

    this.applyHitVisuals(shooter, victim, stolen, pellet.shotId);

    if (this.isOnline && this.isHost) {
      this.broadcastVfx({
        type: 'hit',
        shooterId: shooter.id,
        victimId: victim.id,
        stolen,
        shotId: pellet.shotId,
        dizzy: becameDizzy,
      });
    }
    return true;
  }

  applyHitVisuals(shooter, victim, stolen, shotId) {
    victim.flashTimer = 0.26;
    this.spawnSparks(victim.x, 0.75, victim.z, 0xff7b00, 9);
    sfx.playHitSteal();

    if (stolen > 0) {
      this.spawnFlyingCoins(victim, shooter, stolen);
      this.spawnFloatingText(victim.x, 1.55, victim.z, `-${stolen}`, 'loss', `loss_${shotId}_${victim.id}`);
      this.spawnFloatingText(shooter.x, 1.65, shooter.z, `+${stolen}`, 'gain', `gain_${shotId}_${shooter.id}`);
    }
  }

  // --------------------------------------------------------------------------
  // SMART CPU BOT AI (BFS Maze Pathfinding + Combat & Leader Hunt)
  // --------------------------------------------------------------------------
  bfsPath(startTx, startTz, goalTx, goalTz) {
    if (startTx === goalTx && startTz === goalTz) return [];
    const key = (x, z) => z * MAZE_SIZE + x;
    BFS_VISITED.fill(0);
    BFS_PARENT.fill(-1);
    const startKey = key(startTx, startTz);
    const targetKey = key(goalTx, goalTz);

    let head = 0;
    let tail = 0;
    BFS_QUEUE[tail++] = startKey;
    BFS_VISITED[startKey] = 1;

    const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    let found = false;

    while (head < tail) {
      const cur = BFS_QUEUE[head++];
      if (cur === targetKey) {
        found = true;
        break;
      }
      const cx = cur % MAZE_SIZE;
      const cz = (cur - cx) / MAZE_SIZE;
      for (let d = 0; d < 4; d++) {
        const nx = cx + dirs[d][0];
        const nz = cz + dirs[d][1];
        if (nx <= 0 || nz <= 0 || nx >= MAZE_SIZE - 1 || nz >= MAZE_SIZE - 1) continue;
        if (this.maze.grid[nz][nx] !== 0) continue;
        const nk = nz * MAZE_SIZE + nx;
        if (!BFS_VISITED[nk]) {
          BFS_VISITED[nk] = 1;
          BFS_PARENT[nk] = cur;
          BFS_QUEUE[tail++] = nk;
        }
      }
    }

    if (!found) return [];
    const path = [];
    let cur = targetKey;
    while (cur !== startKey && cur !== -1) {
      const px = cur % MAZE_SIZE;
      path.push({ tx: px, tz: (cur - px) / MAZE_SIZE });
      cur = BFS_PARENT[cur];
    }
    path.reverse();
    return path;
  }

  computeBotInput(bot, dt) {
    bot.aiRepathTimer -= dt;
    bot.aiRetreatTimer = Math.max(0, bot.aiRetreatTimer - dt);

    // Find nearest visible enemy or coin-rich leader
    let nearestEnemy = null;
    let nearestDist = Infinity;
    let leader = null;
    let bestCoins = -1;

    for (const other of this.players.values()) {
      if (other.id === bot.id) continue;
      if (other.coins > bestCoins) {
        bestCoins = other.coins;
        leader = other;
      }
      const d = Math.hypot(other.x - bot.x, other.z - bot.z);
      if (d < nearestDist) {
        nearestDist = d;
        nearestEnemy = other;
      }
    }

    const canSeeEnemy =
      nearestEnemy &&
      nearestDist < 8.5 &&
      this.hasLineOfSight(bot.x, bot.z, nearestEnemy.x, nearestEnemy.z);

    // Recompute maze goal every ~0.55s
    if (bot.aiRepathTimer <= 0 || bot.aiPath.length === 0) {
      bot.aiRepathTimer = 0.5 + Math.random() * 0.35;
      const myT = worldToTile(bot.x, bot.z);
      let goalT = null;

      // Priority 1: Landed Mystery Treasure Chest nearby if bot has no weapon yet
      const nearbyChest = !bot.heldWeapon
        ? this.weaponSys.chests.find((ch) => ch.landed && Math.hypot(ch.x - bot.x, ch.z - bot.z) < 12)
        : null;
      if (nearbyChest) {
        goalT = worldToTile(nearbyChest.x, nearbyChest.z);
      } else if (this.bonusChest?.active && Math.hypot(bot.x, bot.z) < 16) {
        goalT = { tx: 9, tz: 9 };
      }
      // Priority 2: Hunt nearby enemy carrying coins, or hunt the #1 leader when trailing
      else if (nearestEnemy && nearestDist < 10 && nearestEnemy.coins > 0 && bot.aiRetreatTimer <= 0) {
        goalT = worldToTile(nearestEnemy.x, nearestEnemy.z);
      } else if (leader && leader.coins > bot.coins + 4 && Math.random() < 0.45) {
        goalT = worldToTile(leader.x, leader.z);
      }
      // Priority 3: Nearest gold coin
      else {
        let bestCoin = null;
        let bestScore = Infinity;
        for (const c of this.coins.values()) {
          const d = Math.hypot(c.x - bot.x, c.z - bot.z);
          if (d < bestScore) {
            bestScore = d;
            bestCoin = c;
          }
        }
        if (bestCoin) {
          goalT = worldToTile(bestCoin.x, bestCoin.z);
        } else {
          goalT = { tx: 9, tz: 9 };
        }
      }

      if (goalT) {
        bot.aiPath = this.bfsPath(myT.tx, myT.tz, goalT.tx, goalT.tz);
      }
    }

    // Steering along BFS waypoints
    let mx = 0;
    let mz = 0;

    // Evasive instinct when any undefeatable Boss Monster is right next to a bot
    let nearestBoss = null;
    let bossDist = Infinity;
    for (const b of this.bosses) {
      if (!b.active) continue;
      const d = Math.hypot(b.x - bot.x, b.z - bot.z);
      if (d < bossDist) {
        bossDist = d;
        nearestBoss = b;
      }
    }
    const bossThreat = nearestBoss && bossDist < 4.6 && this.hasLineOfSight(bot.x, bot.z, nearestBoss.x, nearestBoss.z);

    if (bossThreat) {
      // Pick the open walkable neighbor tile that moves furthest from the nearest Boss (never pin into a corner!)
      const myT = worldToTile(bot.x, bot.z);
      const card = [[0, -1], [1, 0], [0, 1], [-1, 0]];
      let bestTile = null;
      let bestDist = -1;
      for (const [dx, dz] of card) {
        const nx = myT.tx + dx;
        const nz = myT.tz + dz;
        if (this.isSolidTile(nx, nz)) continue;
        const w = tileToWorld(nx, nz);
        const d = Math.hypot(w.x - nearestBoss.x, w.z - nearestBoss.z);
        if (d > bestDist) {
          bestDist = d;
          bestTile = w;
        }
      }
      if (bestTile) {
        const dx = bestTile.x - bot.x;
        const dz = bestTile.z - bot.z;
        const len = Math.hypot(dx, dz) || 1;
        mx = dx / len;
        mz = dz / len;
      }
    } else if (canSeeEnemy && bot.aiRetreatTimer > 0) {
      // Brief dodge back if just hit
      const dx = bot.x - nearestEnemy.x;
      const dz = bot.z - nearestEnemy.z;
      const len = Math.hypot(dx, dz) || 1;
      mx = dx / len;
      mz = dz / len;
    } else if (canSeeEnemy && nearestDist < 5.5 && nearestEnemy.coins > 0) {
      // Close to effective shotgun range (~2.5 units)
      const dx = nearestEnemy.x - bot.x;
      const dz = nearestEnemy.z - bot.z;
      const len = Math.hypot(dx, dz) || 1;
      if (nearestDist > 2.4) {
        mx = dx / len;
        mz = dz / len;
      } else {
        // Strafe slightly
        mx = -dz / len * 0.65;
        mz = dx / len * 0.65;
      }
    } else if (bot.aiPath.length > 0) {
      const nextTile = bot.aiPath[0];
      const target = tileToWorld(nextTile.tx, nextTile.tz);
      const dx = target.x - bot.x;
      const dz = target.z - bot.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.42) {
        bot.aiPath.shift();
      } else {
        mx = dx / dist;
        mz = dz / dist;
      }
    }

    // Aiming & Firing
    let aim = bot.aim;
    let wantFire = false;

    // Also check if a killable Normal Enemy is right in front of the bot
    let nearestMinion = null;
    let nearestMinionDist = PELLET_RANGE * 0.85;
    for (const m of this.minions) {
      if (!m.alive) continue;
      const d = Math.hypot(m.x - bot.x, m.z - bot.z);
      if (d < nearestMinionDist && this.hasLineOfSight(bot.x, bot.z, m.x, m.z)) {
        nearestMinionDist = d;
        nearestMinion = m;
      }
    }

    if (bossThreat && bossDist < PELLET_RANGE * 0.85 && bot.cooldown <= 0) {
      // Shoot the nearest monster to slow it down while escaping!
      const targetAim = Math.atan2(nearestBoss.x - bot.x, nearestBoss.z - bot.z);
      aim = lerpAngle(bot.aim, targetAim, Math.min(1, dt * 14));
      const angleErr = Math.abs(((targetAim - aim + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (angleErr < 0.35) wantFire = true;
    } else if (canSeeEnemy && nearestDist < PELLET_RANGE * 0.88) {
      const targetAim = Math.atan2(nearestEnemy.x - bot.x, nearestEnemy.z - bot.z);
      aim = lerpAngle(bot.aim, targetAim, Math.min(1, dt * 11));
      const angleErr = Math.abs(((targetAim - aim + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (angleErr < 0.28 && bot.cooldown <= 0 && (nearestEnemy.coins > 0 || nearestDist < 4.5)) {
        wantFire = true;
      }
    } else if (nearestMinion && bot.cooldown <= 0) {
      const targetAim = Math.atan2(nearestMinion.x - bot.x, nearestMinion.z - bot.z);
      aim = lerpAngle(bot.aim, targetAim, Math.min(1, dt * 12));
      const angleErr = Math.abs(((targetAim - aim + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (angleErr < 0.32) wantFire = true;
    } else if (Math.hypot(mx, mz) > 0.1) {
      aim = lerpAngle(bot.aim, Math.atan2(mx, mz), Math.min(1, dt * 9));
    }

    return { mx, mz, aim, wantFire };
  }

  // --------------------------------------------------------------------------
  // LOCAL INPUT COMPUTATION
  // --------------------------------------------------------------------------
  findAutoAimAngle(me) {
    if (!me) return null;
    const maxRange = PELLET_RANGE * 1.15;

    // Priority 1: Nearest visible enemy player in range
    let bestTarget = null;
    let bestDist = maxRange;
    for (const p of this.players.values()) {
      if (p.id === me.id) continue;
      const d = Math.hypot(p.x - me.x, p.z - me.z);
      if (d < bestDist && this.hasLineOfSight(me.x, me.z, p.x, p.z)) {
        bestDist = d;
        bestTarget = p;
      }
    }
    if (bestTarget) return Math.atan2(bestTarget.x - me.x, bestTarget.z - me.z);

    // Priority 2: Nearest visible killable Normal Enemy (Minion)
    bestDist = maxRange;
    for (const m of this.minions) {
      if (!m.alive) continue;
      const d = Math.hypot(m.x - me.x, m.z - me.z);
      if (d < bestDist && this.hasLineOfSight(me.x, me.z, m.x, m.z)) {
        bestDist = d;
        bestTarget = m;
      }
    }
    if (bestTarget) return Math.atan2(bestTarget.x - me.x, bestTarget.z - me.z);

    // Priority 3: Nearest visible Giant Boss Monster (so you can slow it while retreating!)
    bestDist = maxRange;
    for (const b of this.bosses) {
      if (!b.active) continue;
      const d = Math.hypot(b.x - me.x, b.z - me.z);
      if (d < bestDist && this.hasLineOfSight(me.x, me.z, b.x, b.z)) {
        bestDist = d;
        bestTarget = b;
      }
    }
    if (bestTarget) return Math.atan2(bestTarget.x - me.x, bestTarget.z - me.z);

    return null;
  }

  getLocalInput() {
    let mx = 0;
    let mz = 0;

    if (this.joyInput.active) {
      mx = this.joyInput.x;
      mz = this.joyInput.z;
    } else {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) mz -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) mz += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
      const len = Math.hypot(mx, mz);
      if (len > 1) {
        mx /= len;
        mz /= len;
      }
    }

    const me = this.players.get(this.localId);
    let aim = me ? me.aim : 0;

    // Auto-Aim Assist: automatically locks onto nearest visible opponent / minion / boss in range!
    const autoAngle = this.autoAimEnabled ? this.findAutoAimAngle(me) : null;
    if (autoAngle !== null) {
      aim = autoAngle;
    } else if (me && this.mouseActive) {
      this.raycaster.setFromCamera(this.mouseNdc, this.camera);
      if (this.raycaster.ray.intersectPlane(this.groundPlane, this.mouseWorld)) {
        aim = Math.atan2(this.mouseWorld.x - me.x, this.mouseWorld.z - me.z);
      }
    } else if (Math.hypot(mx, mz) > 0.15) {
      aim = Math.atan2(mx, mz);
    }

    const wantFire = this.fireHeld || this.wantFireOnce;
    this.wantFireOnce = false;
    return { mx, mz, aim, wantFire };
  }

  // --------------------------------------------------------------------------
  // NETWORK SYNC (HOST BROADCASTS & CLIENT RECONCILIATION)
  // --------------------------------------------------------------------------
  broadcastVfx(payload) {
    if (!this.channel) return;
    this.channel.send({ type: 'broadcast', event: 'vfx_event', payload });
  }

  broadcastHostSnapshot() {
    if (!this.channel) return;
    const players = [];
    this.players.forEach((p) => {
      players.push({
        id: p.id,
        x: Number(p.x.toFixed(2)),
        z: Number(p.z.toFixed(2)),
        aim: Number(p.aim.toFixed(2)),
        coins: p.coins,
        cd: Number(p.cooldown.toFixed(2)),
      });
    });

    this.channel.send({
      type: 'broadcast',
      event: 'state_snap',
      payload: {
        t: Number(this.timeLeft.toFixed(2)),
        players,
        chest: Boolean(this.bonusChest?.active),
        bosses: this.bosses
          .filter((b) => b.active)
          .map((b) => ({
            id: b.id,
            x: Number(b.x.toFixed(2)),
            z: Number(b.z.toFixed(2)),
            aim: Number(b.aim.toFixed(2)),
            slow: b.slowTimer > 0,
          })),
        minions: this.minions
          .filter((m) => m.alive)
          .map((m) => ({
            id: m.id,
            x: Number(m.x.toFixed(2)),
            z: Number(m.z.toFixed(2)),
            aim: Number(m.aim.toFixed(2)),
            hp: m.hp,
          })),
      },
    });
  }

  applyHostSnapshot(snap) {
    this.timeLeft = snap.t;

    if (snap.chest && !this.bonusChest?.active) {
      this.spawnBonusChest();
    } else if (!snap.chest && this.bonusChest?.active) {
      this.entityGroup.remove(this.bonusChest.mesh);
      this.bonusChest.active = false;
    }

    if (Array.isArray(snap.bosses) && snap.bosses.length > 0) {
      if (this.bosses.length === 0) {
        this.spawnBossMonsters(snap.bosses.map((sb) => ({ id: sb.id, x: sb.x, z: sb.z })));
      }
      snap.bosses.forEach((sb) => {
        const boss = this.bosses.find((b) => b.id === sb.id);
        if (!boss) return;
        boss.targetX = sb.x;
        boss.targetZ = sb.z;
        boss.targetAim = sb.aim;
        boss.slowTimer = sb.slow ? 0.25 : 0;
      });
    }

    if (Array.isArray(snap.minions)) {
      if (!this.minionWaveSpawned && snap.minions.length > 0) {
        this.spawnMinionWave(snap.minions.map((sm) => ({ id: sm.id, x: sm.x, z: sm.z })));
      }
      const aliveIds = new Set(snap.minions.map((sm) => sm.id));
      this.minions.forEach((m) => {
        if (m.alive && !aliveIds.has(m.id)) this.removeMinionVisuals(m);
      });
      snap.minions.forEach((sm) => {
        const m = this.minions.find((x) => x.id === sm.id);
        if (!m || !m.alive) return;
        m.targetX = sm.x;
        m.targetZ = sm.z;
        m.targetAim = sm.aim;
        if (m.hp !== sm.hp) {
          m.hp = sm.hp;
          this.updateMinionHpBar(m);
        }
      });
    }

    snap.players.forEach((sp) => {
      const p = this.players.get(sp.id);
      if (!p) return;
      p.coins = sp.coins;
      if (p.id === this.localId) {
        // Gentle reconciliation on local player so movement stays responsive
        const err = Math.hypot(sp.x - p.x, sp.z - p.z);
        if (err > 1.8) {
          p.x = sp.x;
          p.z = sp.z;
        } else {
          p.x = lerp(p.x, sp.x, 0.22);
          p.z = lerp(p.z, sp.z, 0.22);
        }
        p.cooldown = sp.cd;
      } else {
        p.targetX = sp.x;
        p.targetZ = sp.z;
        p.targetAim = sp.aim;
      }
    });
  }

  handleRemoteVfxEvent(ev) {
    if (ev.type === 'shot') {
      const shooter = this.players.get(ev.shooterId);
      if (shooter) shooter.recoil = 1.0;
      this.spawnShotgunVfx(ev.x, ev.z, ev.aim, ev.shooterId === this.localId);
      for (let i = 0; i < SHOTGUN_PELLETS; i++) {
        const frac = i / (SHOTGUN_PELLETS - 1) - 0.5;
        this.spawnPellet(ev.shooterId, 'remote', ev.x, ev.z, ev.aim + frac * SHOTGUN_SPREAD);
      }
    } else if (ev.type === 'hit') {
      const shooter = this.players.get(ev.shooterId);
      const victim = this.players.get(ev.victimId);
      if (shooter && victim) {
        this.applyHitVisuals(shooter, victim, ev.stolen, ev.shotId);
        if (ev.dizzy) {
          victim.coins = 0;
          this.weaponSys.triggerZeroCoinDizzy(victim);
        }
      }
    } else if (ev.type === 'coin_pickup') {
      this.removeCoinEntity(ev.coinId);
      if (ev.playerId === this.localId) sfx.playCoin();
    } else if (ev.type === 'coin_spawn') {
      this.addCoinEntity(ev.id, ev.x, ev.z);
    } else if (ev.type === 'chest_spawn') {
      this.spawnBonusChest();
    } else if (ev.type === 'chest_pickup') {
      const p = this.players.get(ev.playerId);
      if (this.bonusChest?.active) {
        this.entityGroup.remove(this.bonusChest.mesh);
        this.bonusChest.active = false;
      }
      if (p) {
        this.spawnSparks(0, 0.6, 0, 0xfde047, 18);
        this.spawnFloatingText(p.x, 1.8, p.z, `+${CHEST_BONUS_COINS}`, 'bonus');
        sfx.playChest();
        this.showEventBanner(`🏆 ${p.name} CLAIMED THE BONUS CHEST (+${CHEST_BONUS_COINS})!`);
      }
    } else if (ev.type === 'monster_spawn') {
      this.spawnBossMonsters(ev.spawns || null);
    } else if (ev.type === 'monster_slow') {
      const boss = this.bosses.find((b) => b.id === ev.bossId) || this.bosses[0];
      if (boss?.active) boss.slowTimer = BOSS_SLOW_DURATION;
      this.spawnSparks(ev.x, 0.9, ev.z, 0x93c5fd, 6);
      sfx.playArmorClang();
    } else if (ev.type === 'monster_slam') {
      const boss = this.bosses.find((b) => b.id === ev.bossId) || this.bosses[0];
      const victim = this.players.get(ev.victimId);
      if (victim) {
        this.applyBossSlamVisuals(boss, victim, ev.dropCount);
        (ev.drops || []).forEach((d) => {
          this.spawnDroppedCoinArc(d.id, victim.x, victim.z, d.x, d.z);
        });
      }
    } else if (ev.type === 'minion_wave') {
      this.spawnMinionWave(ev.spawns || null);
    } else if (ev.type === 'minion_hit') {
      const m = this.minions.find((x) => x.id === ev.id);
      if (m && m.alive) {
        m.hp = ev.hp;
        m.flashTimer = 0.2;
        this.updateMinionHpBar(m);
      }
      this.spawnSparks(ev.x, 0.75, ev.z, 0xc084fc, 5);
    } else if (ev.type === 'minion_kill') {
      const m = this.minions.find((x) => x.id === ev.id);
      if (m) this.removeMinionVisuals(m);
      sfx.playHitSteal();
      (ev.drops || []).forEach((d) => {
        this.spawnDroppedCoinArc(d.id, ev.x, ev.z, d.x, d.z);
      });
    } else if (ev.type === 'minion_slam') {
      const victim = this.players.get(ev.victimId);
      if (victim) {
        this.applyMinionHitVisuals(victim, ev.dropCount);
        (ev.drops || []).forEach((d) => {
          this.spawnDroppedCoinArc(d.id, victim.x, victim.z, d.x, d.z);
        });
      }
    }
  }

  // --------------------------------------------------------------------------
  // SIMULATION STEP
  // --------------------------------------------------------------------------
  updateSimulation(dt) {
    // Handle 3-2-1-GO pre-match countdown (freezes match timer & movement until GO!)
    if (this.startCountdown > 0) {
      this.startCountdown = Math.max(0, this.startCountdown - dt);
      const step = Math.ceil(this.startCountdown);
      if (step > 0 && step < this.lastStartCountStep) {
        this.lastStartCountStep = step;
        this.showStartCountdownStep(String(step), `step-${step}`, false);
      }
      if (this.startCountdown <= 0) {
        this.showStartCountdownStep('GO!', 'step-go', true);
        this.goBannerTimer = 0.65;
        sfx.startMusic('normal');
      }
      return;
    }

    if (this.goBannerTimer > 0) {
      this.goBannerTimer -= dt;
      if (this.goBannerTimer <= 0) {
        this.ui.startCountdown?.classList.add('hidden');
      }
    }

    // Banner auto-hide
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.ui.eventBanner.classList.add('hidden');
    }

    // Match timer (Host authoritative; clients also smoothly decrement between snaps)
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    this.ui.timer.textContent = formatTime(this.timeLeft);
    this.ui.timerBox.classList.toggle('urgent', this.timeLeft <= 15);

    const ceilSec = Math.ceil(this.timeLeft);
    if (ceilSec <= 10 && ceilSec > 0 && ceilSec < this.lastCountdownTick) {
      this.lastCountdownTick = ceilSec;
      sfx.playTick();
    }

    if (this.isHost && !this.minionWaveSpawned && this.timeLeft <= MINION_SPAWN_TIME && this.timeLeft > 0) {
      this.spawnMinionWave();
    }

    if (this.isHost && !this.bossSpawned && this.timeLeft <= BOSS_SPAWN_TIME && this.timeLeft > 0) {
      this.spawnBossMonsters();
    }

    if (this.isHost && this.timeLeft <= 0) {
      const standings = this.getSortedPlayers().map((p) => ({
        id: p.id,
        slot: p.slot,
        name: p.name,
        colorIdx: p.colorIdx,
        coins: p.coins,
      }));
      if (this.isOnline && this.channel) {
        this.channel.send({ type: 'broadcast', event: 'match_end', payload: { standings } });
      }
      this.finishMatch(standings);
      return;
    }

    // 1. Update Players
    const localInput = !this.isSpectator ? this.getLocalInput() : null;

    if (this.isOnline && !this.isHost && localInput) {
      // Send client inputs to Host referee at ~25Hz or immediately on fire
      this.inputSendTimer -= dt;
      if (this.inputSendTimer <= 0 || localInput.wantFire) {
        this.inputSendTimer = 0.04;
        this.channel?.send({
          type: 'broadcast',
          event: 'player_input',
          payload: {
            id: this.localId,
            mx: Number(localInput.mx.toFixed(2)),
            mz: Number(localInput.mz.toFixed(2)),
            aim: Number(localInput.aim.toFixed(2)),
            wantFire: localInput.wantFire,
          },
        });
      }
    }

    const nowSec = performance.now() / 1000;

    for (const p of this.players.values()) {
      p.cooldown = Math.max(0, p.cooldown - dt);
      p.flashTimer = Math.max(0, p.flashTimer - dt);
      p.recoil = Math.max(0, p.recoil - dt * 5.5);

      let input = { mx: 0, mz: 0, aim: p.aim, wantFire: false };

      if (this.isHost) {
        if (p.isBot) {
          input = this.computeBotInput(p, dt);
        } else if (p.id === this.localId && localInput) {
          input = localInput;
        } else {
          const ri = this.remoteInputs.get(p.id);
          if (ri) {
            input = { ...ri };
            ri.wantFire = false;
          }
        }

        // Enforce Freeze/Stun/Slime immobilization, 0-coin Dizzy slowdown, and Reversed Controls
        let moveFactor = 1.0;
        if (this.weaponSys.isPlayerImmobilized(p, nowSec)) {
          input.mx = 0;
          input.mz = 0;
          input.wantFire = false;
        } else {
          if (this.weaponSys.isPlayerDizzy(p, nowSec)) {
            moveFactor = 0.55;
          }
          if (this.weaponSys.isPlayerReversed(p, nowSec)) {
            input.mx = -input.mx;
            input.mz = -input.mz;
          }
        }

        // Apply movement + knockback decay (Ghost Cloak walks straight through brick walls!)
        const dx = (input.mx * PLAYER_SPEED * moveFactor + p.knockX) * dt;
        const dz = (input.mz * PLAYER_SPEED * moveFactor + p.knockZ) * dt;
        p.knockX *= Math.exp(-10 * dt);
        p.knockZ *= Math.exp(-10 * dt);

        const prevX = p.x;
        const prevZ = p.z;
        let moved;
        if (this.weaponSys.isPlayerGhost(p, nowSec)) {
          const limit = HALF_WORLD - TILE_SIZE - PLAYER_RADIUS;
          moved = { x: clamp(p.x + dx, -limit, limit), z: clamp(p.z + dz, -limit, limit) };
        } else {
          moved = this.moveWithCollision(p.x, p.z, dx, dz, PLAYER_RADIUS);
        }
        p.x = moved.x;
        p.z = moved.z;
        p.vx = (p.x - prevX) / Math.max(dt, 0.001);
        p.vz = (p.z - prevZ) / Math.max(dt, 0.001);
        p.aim = lerpAngle(p.aim, input.aim, Math.min(1, dt * 18));

        if (input.wantFire && p.cooldown <= 0) {
          this.fireShotgun(p, p.aim);
        }

        // Host checks floor coin pickups
        for (const c of this.coins.values()) {
          if (Math.hypot(p.x - c.x, p.z - c.z) < PLAYER_RADIUS + 0.42) {
            p.coins += 1;
            this.removeCoinEntity(c.id);
            this.spawnSparks(c.x, 0.45, c.z, 0xfde047, 5);
            if (p.id === this.localId) sfx.playCoin();
            if (this.isOnline) {
              this.broadcastVfx({ type: 'coin_pickup', coinId: c.id, playerId: p.id });
            }
          }
        }

        // Host checks central bonus chest pickup
        if (this.bonusChest?.active && Math.hypot(p.x - this.bonusChest.x, p.z - this.bonusChest.z) < 1.15) {
          this.collectBonusChest(p);
        }
      } else {
        // Non-host Client: Local movement prediction + smooth remote interpolation
        if (p.id === this.localId && localInput) {
          const prevX = p.x;
          const prevZ = p.z;
          let lmx = localInput.mx;
          let lmz = localInput.mz;
          let lFactor = 1.0;
          if (this.weaponSys.isPlayerImmobilized(p, nowSec)) {
            lmx = 0;
            lmz = 0;
          } else {
            if (this.weaponSys.isPlayerDizzy(p, nowSec)) lFactor = 0.55;
            if (this.weaponSys.isPlayerReversed(p, nowSec)) {
              lmx = -lmx;
              lmz = -lmz;
            }
          }
          let moved;
          if (this.weaponSys.isPlayerGhost(p, nowSec)) {
            const limit = HALF_WORLD - TILE_SIZE - PLAYER_RADIUS;
            moved = {
              x: clamp(p.x + lmx * PLAYER_SPEED * lFactor * dt, -limit, limit),
              z: clamp(p.z + lmz * PLAYER_SPEED * lFactor * dt, -limit, limit),
            };
          } else {
            moved = this.moveWithCollision(
              p.x,
              p.z,
              lmx * PLAYER_SPEED * lFactor * dt,
              lmz * PLAYER_SPEED * lFactor * dt,
              PLAYER_RADIUS
            );
          }
          p.x = moved.x;
          p.z = moved.z;
          p.vx = (p.x - prevX) / Math.max(dt, 0.001);
          p.vz = (p.z - prevZ) / Math.max(dt, 0.001);
          p.aim = lerpAngle(p.aim, localInput.aim, Math.min(1, dt * 18));
        } else {
          const prevX = p.x;
          const prevZ = p.z;
          p.x = lerp(p.x, p.targetX, Math.min(1, dt * 14));
          p.z = lerp(p.z, p.targetZ, Math.min(1, dt * 14));
          p.vx = (p.x - prevX) / Math.max(dt, 0.001);
          p.vz = (p.z - prevZ) / Math.max(dt, 0.001);
          p.aim = lerpAngle(p.aim, p.targetAim, Math.min(1, dt * 14));
        }
      }

      // Animate 3D Character Rig (Skeletal GLB or Procedural Fallback)
      const speed = Math.hypot(p.vx, p.vz);
      p.rig.root.position.set(p.x, 0, p.z);
      p.rig.body.rotation.y = p.aim;

      if (p.rig.isGlb && p.rig.bones) {
        const b = p.rig.bones;
        const rq = p.rig.restQ;
        const moving = speed > 0.35;
        if (moving) {
          p.walkPhase += dt * speed * 2.7;
        } else {
          // Smoothly relax stride phase toward neutral
          p.walkPhase = lerp(p.walkPhase, Math.round(p.walkPhase / Math.PI) * Math.PI, Math.min(1, dt * 10));
        }

        const stride = moving ? Math.sin(p.walkPhase) * 0.62 : 0;
        const bounce = moving ? Math.abs(Math.sin(p.walkPhase)) * 0.055 : Math.sin(nowSec * 3.0 + p.slot) * 0.012;

        if (b.Pelvis) {
          b.Pelvis.position.y = p.rig.pelvisBaseY + bounce;
        }
        if (b.Thigh_L) {
          TMP_QUAT.setFromAxisAngle(AXIS_X, stride);
          b.Thigh_L.quaternion.copy(TMP_QUAT).multiply(rq.Thigh_L);
        }
        if (b.Thigh_R) {
          TMP_QUAT.setFromAxisAngle(AXIS_X, -stride);
          b.Thigh_R.quaternion.copy(TMP_QUAT).multiply(rq.Thigh_R);
        }
        if (b.Shin_L) {
          const kneeL = moving ? Math.max(0, -Math.sin(p.walkPhase)) * 0.55 : 0;
          TMP_QUAT.setFromAxisAngle(AXIS_X, kneeL);
          b.Shin_L.quaternion.copy(TMP_QUAT).multiply(rq.Shin_L);
        }
        if (b.Shin_R) {
          const kneeR = moving ? Math.max(0, Math.sin(p.walkPhase)) * 0.55 : 0;
          TMP_QUAT.setFromAxisAngle(AXIS_X, kneeR);
          b.Shin_R.quaternion.copy(TMP_QUAT).multiply(rq.Shin_R);
        }
        if (b.UpperArm_L) {
          TMP_QUAT.setFromAxisAngle(AXIS_X, -stride * 0.55);
          b.UpperArm_L.quaternion.copy(TMP_QUAT).multiply(rq.UpperArm_L);
        }
        if (b.UpperArm_R) {
          // Aim slightly steady + punchy upward kickback recoil when firing
          const recoilPitch = -p.recoil * 0.58 + stride * 0.14;
          TMP_QUAT.setFromAxisAngle(AXIS_X, recoilPitch);
          b.UpperArm_R.quaternion.copy(TMP_QUAT).multiply(rq.UpperArm_R);
        }
      } else {
        if (speed > 0.35) {
          p.walkPhase += dt * speed * 2.5;
          p.rig.leftFoot.position.z = Math.sin(p.walkPhase) * 0.14;
          p.rig.rightFoot.position.z = -Math.sin(p.walkPhase) * 0.14;
          p.rig.body.position.y = Math.abs(Math.sin(p.walkPhase)) * 0.06;
        } else {
          p.rig.leftFoot.position.z = lerp(p.rig.leftFoot.position.z, 0, dt * 10);
          p.rig.rightFoot.position.z = lerp(p.rig.rightFoot.position.z, 0, dt * 10);
          p.rig.body.position.y = lerp(p.rig.body.position.y, 0, dt * 10);
        }
        // Shotgun kickback recoil
        p.rig.gunPivot.position.z = 0.14 - p.recoil * 0.14;
      }

      // Hit-flash / 0.5s invulnerability shimmer
      const invulnShimmer = nowSec < p.invulnUntil && Math.floor(nowSec * 22) % 2 === 0;
      const flashAmt = p.flashTimer > 0 ? 0.85 : invulnShimmer ? 0.35 : 0;
      p.rig.flashMats.forEach((m) => {
        m.emissive.setHex(p.flashTimer > 0 ? 0xffaa44 : 0xffffff);
        m.emissiveIntensity = flashAmt;
      });
    }

    // 2. Host Coin Respawn, Mystery Chests & Special Weapons, Normal Minions, Boss Monsters
    this.weaponSys.update(dt, nowSec);
    this.updateMinions(dt);
    this.updateBossMonsters(dt);

    if (this.isHost) {
      if (this.coins.size < MIN_COINS_THRESHOLD) {
        this.coinRespawnTimer -= dt;
        if (this.coinRespawnTimer <= 0) {
          this.spawnSingleCoin();
          this.coinRespawnTimer = COIN_RESPAWN_MIN + Math.random() * (COIN_RESPAWN_MAX - COIN_RESPAWN_MIN);
        }
      }

      if (!this.bonusChest?.active) {
        this.chestTimer -= dt;
        if (this.chestTimer <= 0) {
          this.spawnBonusChest();
        }
      }

      // Broadcast authoritative snapshot at 20Hz
      if (this.isOnline) {
        this.netTickTimer -= dt;
        if (this.netTickTimer <= 0) {
          this.netTickTimer = 0.05;
          this.broadcastHostSnapshot();
        }
      }
    }

    // 3. Update Pellets
    for (let i = this.pellets.length - 1; i >= 0; i--) {
      const pel = this.pellets[i];
      const stepX = pel.vx * dt;
      const stepZ = pel.vz * dt;
      pel.x += stepX;
      pel.z += stepZ;
      pel.dist += Math.hypot(stepX, stepZ);
      pel.mesh.position.set(pel.x, 0.62, pel.z);

      let remove = pel.dist >= PELLET_RANGE;

      if (!remove && this.pointHitsObstacle(pel.x, pel.z, 0.08)) {
        this.spawnSparks(pel.x, 0.62, pel.z, 0xfde047, 4);
        remove = true;
      }

      // Pellet hit against any Undefeatable Boss Monster -> slows that monster down!
      if (!remove && this.bosses.length > 0) {
        for (const boss of this.bosses) {
          if (!boss.active) continue;
          if (Math.hypot(pel.x - boss.x, pel.z - boss.z) < BOSS_RADIUS + 0.18) {
            if (this.isHost) {
              this.handlePelletHitBoss(boss, pel);
            } else {
              this.spawnSparks(pel.x, 0.9, pel.z, 0x93c5fd, 5);
            }
            remove = true;
            break;
          }
        }
      }

      // Pellet hit against any Killable Normal Enemy (1 pellet = 1 hit, 5 hits = kill + floor coin burst!)
      if (!remove && this.minions.length > 0) {
        for (const m of this.minions) {
          if (!m.alive) continue;
          if (Math.hypot(pel.x - m.x, pel.z - m.z) < MINION_RADIUS + 0.18) {
            if (this.isHost) {
              this.handlePelletHitMinion(m, pel);
            } else {
              this.spawnSparks(pel.x, 0.75, pel.z, 0xc084fc, 5);
            }
            remove = true;
            break;
          }
        }
      }

      // Hit detection (Host is authoritative; Bubble Shield reflects pellets back at attacker!)
      if (!remove) {
        for (const victim of this.players.values()) {
          if (victim.id === pel.shooterId) continue;
          if (Math.hypot(pel.x - victim.x, pel.z - victim.z) < PLAYER_RADIUS + 0.16) {
            if (this.weaponSys.isPlayerShielded(victim, nowSec)) {
              this.weaponSys.flashShieldRipple(victim);
              pel.shooterId = victim.id;
              pel.vx = -pel.vx;
              pel.vz = -pel.vz;
              pel.dist = 0;
              pel.mesh.rotation.y += Math.PI;
              break;
            }
            if (this.isHost) {
              const registered = this.handlePelletHit(pel, victim);
              if (registered) remove = true;
            } else {
              remove = true;
            }
            break;
          }
        }
      }

      if (remove) {
        this.vfxGroup.remove(pel.mesh);
        this.pellets.splice(i, 1);
      }
    }

    // 4. Update Reload Ring on FIRE Button
    if (!this.isSpectator) {
      const me = this.players.get(this.localId);
      if (me) {
        const circ = 339.292;
        const frac = clamp(1 - me.cooldown / SHOTGUN_COOLDOWN, 0, 1);
        this.ui.reloadProgress.style.strokeDashoffset = String(circ * (1 - frac));
        this.ui.btnFire.classList.toggle('reloading', me.cooldown > 0.02);
      }
    }
  }

  // --------------------------------------------------------------------------
  // AMBIENT ANIMATIONS (Coins, Chest, Torches, Flying Coins, Particles)
  // --------------------------------------------------------------------------
  updateVisuals(dt, nowSec) {
    // Spin & bob floor coins
    this.coins.forEach((c) => {
      c.mesh.rotation.x = 0.35;
      c.mesh.rotation.y = nowSec * 2.8 + c.phase;
      c.mesh.position.y = 0.46 + Math.sin(nowSec * 3.4 + c.phase) * 0.08;
    });

    // Bonus chest pulse
    if (this.bonusChest?.active) {
      const s = 1 + Math.sin(nowSec * 5) * 0.12;
      this.bonusChest.mesh.userData.aura.scale.set(s, s, 1);
      this.bonusChest.mesh.rotation.y = Math.sin(nowSec * 1.4) * 0.12;
    }

    // Flickering wall torches & permanent warm dungeon lights
    this.torchFlames.forEach((tf) => {
      const flick = 0.85 + Math.sin(nowSec * 14 + tf.phase) * 0.15 + Math.sin(nowSec * 23 + tf.phase * 2) * 0.08;
      tf.mesh.scale.set(flick, 0.9 + flick * 0.25, flick);
      tf.outer.scale.setScalar(0.88 + flick * 0.18);
    });
    if (this.fixedTorchLights) {
      this.fixedTorchLights.forEach((tl) => {
        tl.light.intensity = tl.base * (0.90 + Math.sin(nowSec * 10 + tl.phase) * 0.10);
      });
    }
    if (this.muzzleLightTimer > 0) {
      this.muzzleLightTimer -= dt;
      if (this.muzzleLightTimer <= 0 && this.muzzleFlashLight) {
        this.muzzleFlashLight.intensity = 0;
      }
    }

    // Leader golden crown
    const sorted = this.getSortedPlayers();
    const leaderId = sorted.length > 0 && sorted[0].coins > 0 ? sorted[0].id : null;
    this.players.forEach((p) => {
      const isLeader = p.id === leaderId;
      p.rig.crown.visible = isLeader;
      if (isLeader) {
        p.rig.crown.rotation.y = nowSec * 2.2;
        p.rig.crown.position.y = (p.rig.crownBaseY || 1.62) + Math.sin(nowSec * 4.5) * 0.08;
      }
    });

    // Particles (muzzle flash, smoke puffs, sparks)
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.vfxGroup.remove(pt.mesh);
        if (pt.disposeMat && pt.mesh.material) pt.mesh.material.dispose();
        if (pt.extraLight) this.vfxGroup.remove(pt.extraLight);
        this.particles.splice(i, 1);
        continue;
      }
      if (pt.gravity) pt.vy -= pt.gravity * dt;
      if (pt.drag) {
        const d = Math.exp(-pt.drag * dt);
        pt.vx *= d;
        pt.vz *= d;
      }
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y = Math.max(0.06, pt.mesh.position.y + pt.vy * dt);
      pt.mesh.position.z += pt.vz * dt;
      if (pt.grow) {
        pt.mesh.scale.addScalar(pt.grow * dt);
      }
      const alpha = clamp(pt.life / pt.maxLife, 0, 1);
      if (pt.mesh.material.opacity !== undefined) {
        pt.mesh.material.opacity = alpha * 0.85;
      }
    }

    // Animated coins flying directly from hit victim to shooter
    for (let i = this.flyingCoins.length - 1; i >= 0; i--) {
      const fc = this.flyingCoins[i];
      fc.t += dt / fc.duration;
      if (fc.t < 0) continue;
      if (fc.t >= 1) {
        this.vfxGroup.remove(fc.mesh);
        this.flyingCoins.splice(i, 1);
        continue;
      }
      const target = this.players.get(fc.toId);
      const ex = target ? target.x : fc.startX;
      const ez = target ? target.z : fc.startZ;
      const u = fc.t;
      const perpX = -(ez - fc.startZ);
      const perpZ = ex - fc.startX;
      const pLen = Math.hypot(perpX, perpZ) || 1;
      const curve = Math.sin(u * Math.PI) * fc.sideCurve;

      fc.mesh.position.set(
        lerp(fc.startX, ex, u) + (perpX / pLen) * curve * 0.45,
        0.75 + Math.sin(u * Math.PI) * fc.arcHeight,
        lerp(fc.startZ, ez, u) + (perpZ / pLen) * curve * 0.45
      );
      fc.mesh.rotation.y += dt * 14;
    }

    // Animated coins scattered onto the floor when Boss slams a player (10% coin drop)
    for (let i = this.droppedCoinArcs.length - 1; i >= 0; i--) {
      const dc = this.droppedCoinArcs[i];
      dc.t += dt / dc.duration;
      if (dc.t >= 1) {
        this.vfxGroup.remove(dc.mesh);
        this.addCoinEntity(dc.coinId, dc.endX, dc.endZ);
        this.droppedCoinArcs.splice(i, 1);
        continue;
      }
      const u = dc.t;
      dc.mesh.position.set(
        lerp(dc.startX, dc.endX, u),
        0.5 + Math.sin(u * Math.PI) * dc.arcHeight,
        lerp(dc.startZ, dc.endZ, u)
      );
      dc.mesh.rotation.y += dt * 16;
    }

    // Normal Enemies floating 3-segment HP bars (GPU transform3d -> zero layout reflow!)
    for (const m of this.minions) {
      if (!m.alive) continue;
      const mProj = this.projectToScreen(m.x, 1.82, m.z);
      if (mProj.visible) {
        m.hpEl.style.transform = `translate3d(${mProj.x | 0}px, ${mProj.y | 0}px, 0) translate(-50%, -100%)`;
        m.hpEl.style.opacity = '1';
      } else {
        m.hpEl.style.opacity = '0';
      }
    }

    // Giant 2x Boss Monsters danger aura pulse & floating labels
    for (const boss of this.bosses) {
      if (!boss.active) continue;
      const s = 1 + Math.sin(nowSec * 7 + boss.id) * 0.14;
      boss.rig.aura.scale.set(s, s, 1);
      const bProj = this.projectToScreen(boss.x, 5.05, boss.z);
      if (bProj.visible) {
        boss.tagEl.style.transform = `translate3d(${bProj.x | 0}px, ${bProj.y | 0}px, 0) translate(-50%, -100%)`;
        boss.tagEl.style.opacity = '1';
      } else {
        boss.tagEl.style.opacity = '0';
      }
    }

    // Floating -X / +X popups
    for (let i = this.floatPopups.length - 1; i >= 0; i--) {
      const fp = this.floatPopups[i];
      fp.age += dt;
      if (fp.age >= fp.life) {
        fp.el.remove();
        this.floatPopups.splice(i, 1);
        continue;
      }
      fp.y += dt * 1.35;
      const proj = this.projectToScreen(fp.x, fp.y, fp.z);
      fp.el.style.transform = `translate3d(${proj.x | 0}px, ${proj.y | 0}px, 0) translate(-50%, -50%)`;
      fp.el.style.opacity = String(clamp(1 - Math.pow(fp.age / fp.life, 2), 0, 1));
    }

    // Update projected player name, coin tags & active status badges (Dizzy/Frozen/Slimed/Stunned)
    this.players.forEach((p) => {
      if (p.coins !== p.lastRenderedCoins) {
        p.lastRenderedCoins = p.coins;
        p.coinNumEl.textContent = String(p.coins);
      }
      if (p.statusEl) {
        let statusText = '';
        if (nowSec < p.frozenUntil) statusText = '❄️ FROZEN';
        else if (nowSec < p.slimedUntil) statusText = '🧪 STUCK';
        else if (nowSec < p.stunnedUntil) statusText = '⚡ STUNNED';
        else if (nowSec < p.dizzyUntil) statusText = '💫 DIZZY!';
        if (statusText !== p.lastStatusText) {
          p.lastStatusText = statusText;
          p.statusEl.textContent = statusText;
          p.statusEl.classList.toggle('hidden', !statusText);
        }
      }
      const labelY = p.rig.crown.visible ? (p.rig.labelCrownY || 1.98) : (p.rig.labelBaseY || 1.56);
      const proj = this.projectToScreen(p.x, labelY, p.z);
      if (proj.visible) {
        p.tagEl.style.transform = `translate3d(${proj.x | 0}px, ${proj.y | 0}px, 0) translate(-50%, -100%)`;
        p.tagEl.style.opacity = '1';
      } else {
        p.tagEl.style.opacity = '0';
      }
    });
  }

  projectToScreen(wx, wy, wz) {
    TMP_PROJ_VEC.set(wx, wy, wz).project(this.camera);
    return {
      x: (TMP_PROJ_VEC.x * 0.5 + 0.5) * window.innerWidth,
      y: (-TMP_PROJ_VEC.y * 0.5 + 0.5) * window.innerHeight,
      visible:
        TMP_PROJ_VEC.z < 1 &&
        TMP_PROJ_VEC.x >= -1.2 &&
        TMP_PROJ_VEC.x <= 1.2 &&
        TMP_PROJ_VEC.y >= -1.2 &&
        TMP_PROJ_VEC.y <= 1.2,
    };
  }

  // --------------------------------------------------------------------------
  // CAMERA CONTROLLERS (9x9 Player Follow Cam + Full-Map Spectator Cam)
  // --------------------------------------------------------------------------
  updatePlayerCamera(dt) {
    const me = this.players.get(this.localId);
    if (!me) return;

    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const isMobilePhone =
      window.innerWidth <= 760 ||
      (window.innerHeight <= 500 && window.matchMedia?.('(pointer: coarse)').matches);

    // Keep roughly 9x9 tiles clearly visible; zoom IN by 20% on mobile phones for larger, clearer action!
    let visibleSpan = aspect < 1 ? 18.5 / Math.max(aspect, 0.52) : 17.5;
    if (isMobilePhone) visibleSpan *= 0.8;
    const fovRad = (this.camera.fov * Math.PI) / 180;
    const camHeight = (visibleSpan * 0.5) / Math.tan(fovRad * 0.5);
    const zTilt = camHeight * 0.42;

    // Clamp target softly inside maze borders so player never sees empty outer void
    const halfVisZ = Math.min(HALF_WORLD - 2.5, visibleSpan * 0.46);
    const halfVisX = Math.min(HALF_WORLD - 2.5, halfVisZ * aspect);
    const clampX = Math.max(0, HALF_WORLD - halfVisX);
    const clampZ = Math.max(0, HALF_WORLD - halfVisZ);

    const desiredX = clamp(me.x, -clampX, clampX);
    const desiredZ = clamp(me.z, -clampZ, clampZ);

    const smooth = dt >= 1 ? 1 : 1 - Math.exp(-8.5 * dt);
    this.camTarget.x = lerp(this.camTarget.x, desiredX, smooth);
    this.camTarget.z = lerp(this.camTarget.z, desiredZ, smooth);

    let sx = 0;
    let sz = 0;
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      sx = (Math.random() - 0.5) * this.shakeIntensity;
      sz = (Math.random() - 0.5) * this.shakeIntensity;
      if (this.shakeTimer <= 0) this.shakeIntensity = 0;
    }

    this.camera.position.set(this.camTarget.x + sx, camHeight, this.camTarget.z + zTilt + sz);
    this.camera.lookAt(this.camTarget.x + sx * 0.5, 0, this.camTarget.z + sz * 0.5);
  }

  positionSpectatorCamera(instant = false) {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const arenaSpan = MAZE_SIZE * TILE_SIZE + 5.0; // Slight breathing room for HUD
    const fovRad = (this.camera.fov * Math.PI) / 180;

    // Fit full 19x19 maze both vertically and horizontally
    const hNeededV = (arenaSpan * 0.5) / Math.tan(fovRad * 0.5);
    const hNeededH = (arenaSpan * 0.5) / (Math.tan(fovRad * 0.5) * Math.max(aspect, 0.45));
    const camHeight = Math.max(hNeededV, hNeededH) * 1.05;
    const zTilt = camHeight * 0.22; // Slight 2.5D depth tilt like Reference Image 2

    if (instant) {
      this.camera.position.set(0, camHeight, zTilt);
    } else {
      TMP_SPEC_VEC.set(0, camHeight, zTilt);
      this.camera.position.lerp(TMP_SPEC_VEC, 0.12);
    }
    this.camera.lookAt(0, 0, 0.8);
  }

  // --------------------------------------------------------------------------
  // HUD: MINIMAP & COMPACT LIVE LEADERBOARD
  // --------------------------------------------------------------------------
  getSortedPlayers() {
    return Array.from(this.players.values()).sort((a, b) => {
      if (b.coins !== a.coins) return b.coins - a.coins;
      return a.slot - b.slot;
    });
  }

  updateLeaderboardUI(force = false) {
    const sorted = this.getSortedPlayers();
    const hash = `${this.isSpectator ? 'S' : 'P'}:` + sorted.map((p) => `${p.id}=${p.coins}`).join('|');
    if (!force && hash === this.lastLeaderboardHash) return;
    this.lastLeaderboardHash = hash;

    // Update compact Mobile Self-Status Pill (only current player's Rank #1/#2/#3... + Coins!)
    if (!this.isSpectator && this.ui.mobileSelfRank && this.ui.mobileSelfCoins) {
      const myIdx = sorted.findIndex((p) => p.id === this.localId);
      if (myIdx !== -1) {
        const myRank = myIdx + 1;
        const me = sorted[myIdx];
        this.ui.mobileSelfRank.textContent = myRank === 1 ? `👑 #1` : `#${myRank}`;
        this.ui.mobileSelfCoins.textContent = String(me.coins);
      }
    }

    const container = this.ui.leaderboard;
    container.innerHTML = '';

    const maxShown = this.isSpectator ? sorted.length : 4;
    let localShown = false;

    const addRow = (p, rank) => {
      const isYou = !this.isSpectator && p.id === this.localId;
      if (isYou) localShown = true;
      const row = document.createElement('div');
      row.className = 'lb-row' + (isYou ? ' is-you' : '');
      const crownHtml = rank === 1 && p.coins > 0 ? '<span class="lb-crown">👑</span>' : '';
      const prefix = this.isSpectator ? '' : `${rank}. `;
      row.innerHTML = `
        <div class="lb-left">
          ${crownHtml}
          <span class="lb-name" style="color:${p.color.hex}">${prefix}${this.escapeHtml(p.name)}</span>
          ${isYou ? '<span class="lb-you-tag">&lt;YOU&gt;</span>' : ''}
        </div>
        <span class="lb-score">${this.isSpectator ? p.coins : `(${p.coins})`}</span>
      `;
      container.appendChild(row);
    };

    sorted.slice(0, maxShown).forEach((p, idx) => addRow(p, idx + 1));

    // If local player is ranked below Top 4, append their rank below a subtle divider
    if (!this.isSpectator && !localShown) {
      const idx = sorted.findIndex((p) => p.id === this.localId);
      if (idx !== -1) {
        const div = document.createElement('div');
        div.className = 'lb-divider';
        container.appendChild(div);
        addRow(sorted[idx], idx + 1);
      }
    }
  }

  drawMinimap() {
    if (this.isSpectator || !this.maze) return;
    const ctx = this.minimapCtx;
    const w = this.minimapCanvas.width;
    const h = this.minimapCanvas.height;
    const cell = w / MAZE_SIZE;

    // Single fast blit of pre-rendered static 19x19 maze walls
    ctx.drawImage(this.minimapWallCache, 0, 0);

    // Bonus chest pulsing square in center
    if (this.bonusChest?.active) {
      const pulse = 0.65 + Math.sin(performance.now() * 0.008) * 0.35;
      ctx.fillStyle = `rgba(250, 204, 21, ${pulse})`;
      ctx.fillRect(9 * cell + 1, 9 * cell + 1, cell - 2, cell - 2);
    }

    const sorted = this.getSortedPlayers();
    const leaderId = sorted.length > 0 && sorted[0].coins > 0 ? sorted[0].id : null;

    // Draw opponents first, local player last
    for (const p of this.players.values()) {
      const mx = ((p.x + HALF_WORLD) / (MAZE_SIZE * TILE_SIZE)) * w;
      const mz = ((p.z + HALF_WORLD) / (MAZE_SIZE * TILE_SIZE)) * h;

      if (p.id === this.localId) continue;

      ctx.beginPath();
      ctx.arc(mx, mz, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = p.color.hex;
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = '#0f172a';
      ctx.stroke();

      if (p.id === leaderId) {
        this.drawMiniCrown(ctx, mx, mz - 9);
      }
    }

    // Draw Local Player directional arrow + YOU label
    const me = this.players.get(this.localId);
    if (me) {
      const mx = ((me.x + HALF_WORLD) / (MAZE_SIZE * TILE_SIZE)) * w;
      const mz = ((me.z + HALF_WORLD) / (MAZE_SIZE * TILE_SIZE)) * h;

      ctx.save();
      ctx.translate(mx, mz);
      // Aim angle: 0 faces +Z (down on minimap), PI/2 faces +X (right)
      ctx.rotate(-me.aim + Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(-5.5, -5.2);
      ctx.lineTo(-3, 0);
      ctx.lineTo(-5.5, 5.2);
      ctx.closePath();
      ctx.fillStyle = me.color.hex;
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.restore();

      ctx.font = 'bold 9px Chakra Petch, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('YOU', mx, Math.min(h - 3, mz + 14));

      if (me.id === leaderId) {
        this.drawMiniCrown(ctx, mx, mz - 10);
      }
    }

    // Mystery Parachute Chest markers on Minimap
    this.weaponSys.drawMinimapMarkers(ctx, w, h, HALF_WORLD, MAZE_SIZE * TILE_SIZE);

    // Killable Normal Enemy markers on Minimap (small purple-orange diamonds)
    for (const m of this.minions) {
      if (!m.alive) continue;
      const mx = ((m.x + HALF_WORLD) / (MAZE_SIZE * TILE_SIZE)) * w;
      const mz = ((m.z + HALF_WORLD) / (MAZE_SIZE * TILE_SIZE)) * h;
      ctx.save();
      ctx.translate(mx, mz);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#c084fc';
      ctx.fillRect(-2.4, -2.4, 4.8, 4.8);
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 1;
      ctx.strokeRect(-2.4, -2.4, 4.8, 4.8);
      ctx.restore();
    }

    // Pulsing Red Boss Monster Icons on Minimap
    for (const boss of this.bosses) {
      if (!boss.active) continue;
      const bx = ((boss.x + HALF_WORLD) / (MAZE_SIZE * TILE_SIZE)) * w;
      const bz = ((boss.z + HALF_WORLD) / (MAZE_SIZE * TILE_SIZE)) * h;
      const pulse = 5.5 + Math.sin(performance.now() * 0.012 + boss.id) * 1.8;

      ctx.beginPath();
      ctx.arc(bx, bz, pulse + 2.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(239, 68, 68, 0.35)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(bx, bz, 5.4, 0, Math.PI * 2);
      ctx.fillStyle = '#ef4444';
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#fef08a';
      ctx.stroke();

      // Tiny horns on minimap boss marker
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(bx - 3, bz - 2, 2, 2);
      ctx.fillRect(bx + 1, bz - 2, 2, 2);
    }
  }

  drawMiniCrown(ctx, x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.moveTo(-6, 3);
    ctx.lineTo(-7, -3);
    ctx.lineTo(-3, 0);
    ctx.lineTo(0, -5);
    ctx.lineTo(3, 0);
    ctx.lineTo(7, -3);
    ctx.lineTo(6, 3);
    ctx.closePath();
    ctx.fillStyle = '#facc15';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#78350f';
    ctx.stroke();
    ctx.restore();
  }

  // --------------------------------------------------------------------------
  // MATCH END & PODIUM SCOREBOARD
  // --------------------------------------------------------------------------
  finishMatch(standings) {
    this.mode = 'results';
    sfx.stopMusic();
    this.weaponSys?.reset(false);
    this.fireHeld = false;
    this.keys.clear();
    this.ui.hud.classList.add('hidden');
    this.ui.results.classList.remove('hidden');

    const winner = standings[0];
    this.ui.resultsWinner.textContent = winner
      ? `${winner.name} WINS WITH ${winner.coins} COINS!`
      : 'MATCH COMPLETE!';

    // Top 3 Podium
    const medals = ['🥇', '🥈', '🥉'];
    this.ui.podiumTop3.innerHTML = '';
    standings.slice(0, 3).forEach((p, i) => {
      const col = PLAYER_COLORS[p.colorIdx % PLAYER_COLORS.length];
      const div = document.createElement('div');
      div.className = `podium-slot rank-${i + 1}`;
      div.innerHTML = `
        <div class="podium-rank">${medals[i]}</div>
        <img class="podium-avatar" src="${col.portrait}" alt="${this.escapeHtml(col.name)}" />
        <div class="podium-name" style="color:${col.hex}">${this.escapeHtml(p.name)}</div>
        <div class="podium-coins">${p.coins} 🪙</div>
      `;
      this.ui.podiumTop3.appendChild(div);
    });

    // Full Standings Table
    this.ui.resultsTable.innerHTML = '';
    standings.forEach((p, i) => {
      const col = PLAYER_COLORS[p.colorIdx % PLAYER_COLORS.length];
      const row = document.createElement('div');
      row.className = 'res-row';
      row.innerHTML = `
        <span style="color:${col.hex}">#${i + 1} &nbsp;P${p.slot} ${this.escapeHtml(p.name)} ${p.id === this.localId ? '<YOU>' : ''}</span>
        <span style="color:#fde047">${p.coins} 🪙</span>
      `;
      this.ui.resultsTable.appendChild(row);
    });

    // Online non-host clients wait for Host to click Play Again
    if (this.isOnline && !this.isHost) {
      this.ui.btnPlayAgain.textContent = 'WAITING FOR HOST...';
      this.ui.btnPlayAgain.disabled = true;
    } else {
      this.ui.btnPlayAgain.textContent = 'PLAY AGAIN';
      this.ui.btnPlayAgain.disabled = false;
    }

    sfx.playChest();
  }

  escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  // --------------------------------------------------------------------------
  // MAIN ANIMATION LOOP
  // --------------------------------------------------------------------------
  loop(now) {
    requestAnimationFrame((t) => this.loop(t));

    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;
    const nowSec = now / 1000;

    if (this.mode === 'playing') {
      this.updateSimulation(dt);
      this.updateVisuals(dt, nowSec);

      if (this.isSpectator) {
        this.positionSpectatorCamera(false);
      } else {
        this.updatePlayerCamera(dt);
      }

      // Refresh HUD leaderboard & throttled 20Hz minimap
      this.updateLeaderboardUI();
      this.minimapTimer -= dt;
      if (this.minimapTimer <= 0) {
        this.minimapTimer = 0.05;
        this.drawMinimap();
      }
    } else {
      // Gentle slow camera orbit over the dungeon arena while in menu/lobby
      const angle = nowSec * 0.14;
      this.camera.position.set(Math.sin(angle) * 16, 30, Math.cos(angle) * 16 + 6);
      this.camera.lookAt(0, 0, 0);
      this.updateVisuals(dt, nowSec);
    }

    this.renderer.render(this.scene, this.camera);
  }
}

// Launch game when DOM is ready
window.addEventListener('DOMContentLoaded', () => {
  window.mazeCombat = new MazeCombatGame();
});
