export type FiringDoctrine = 'conserve' | 'balanced' | 'overdrive';

export type DifficultyMode = 'normal' | 'hard' | 'ultrahard';

export type TurretType = 'rifle' | 'flame' | 'railgun' | 'cryo';

export type TurretBranch = 'none' | 'A' | 'B';

export interface TurretSlot {
  id: number;
  type: TurretType;
  tier: 1 | 2 | 3;
  branch: TurretBranch;
  totalSpent: number;
}

export type ScenarioId = 'outpost' | 'blizzard' | 'bridge' | 'toxic';

export interface ScenarioConfig {
  id: ScenarioId;
  sectorNumber: number;
  title: string;
  subtitle: string;
  badge: string;
  activeLanes: number[];
  weather: 'rain' | 'snow' | 'ash' | 'spores';
  solarMult: number;
  btcMult: number;
  scoreMult: number;
  enemySpeedMult: number;
  bossName: string;
  skyDayHex: number;
  skyNightHex: number;
  groundTintHex: number;
  sunColorHex: number;
  moonColorHex: number;
  accentHex: string;
}

export const SCENARIOS: ScenarioConfig[] = [
  {
    id: 'outpost',
    sectorNumber: 1,
    title: 'Outpost Crossroads',
    subtitle: '4-Avenue Urban Citadel • Classic Solar & Balanced Hostiles',
    badge: 'S1 • OUTPOST',
    activeLanes: [0, 1, 2, 3],
    weather: 'rain',
    solarMult: 1.0,
    btcMult: 1.0,
    scoreMult: 1.0,
    enemySpeedMult: 1.0,
    bossName: 'ALPHA JUGGERNAUT',
    skyDayHex: 0x88c2f7,
    skyNightHex: 0x0b1322,
    groundTintHex: 0x9aa6b5,
    sunColorHex: 0xfff6dc,
    moonColorHex: 0x7fb4ff,
    accentHex: '#38bdf8',
  },
  {
    id: 'blizzard',
    sectorNumber: 2,
    title: 'Frozen Power Plant',
    subtitle: 'Blizzard Chill (-28% Solar kW) • Sappers & Artillery Spitters',
    badge: 'S2 • BLIZZARD',
    activeLanes: [0, 1, 2, 3],
    weather: 'snow',
    solarMult: 0.72,
    btcMult: 1.15,
    scoreMult: 1.25,
    enemySpeedMult: 0.96,
    bossName: 'CRYO-SIEGE COLOSSUS',
    skyDayHex: 0x9ec4e6,
    skyNightHex: 0x0b1a30,
    groundTintHex: 0xd2e4f4,
    sunColorHex: 0xe0f2fe,
    moonColorHex: 0x93c5fd,
    accentHex: '#7dd3fc',
  },
  {
    id: 'bridge',
    sectorNumber: 3,
    title: 'Scorched Bridge Siege',
    subtitle: 'E/W Blocked (N/S 2-Lane Funnel) • Necromancers & Tunnelers',
    badge: 'S3 • BRIDGE',
    activeLanes: [0, 2],
    weather: 'ash',
    solarMult: 1.05,
    btcMult: 1.3,
    scoreMult: 1.45,
    enemySpeedMult: 1.04,
    bossName: 'INFERNO BREAKER LORD',
    skyDayHex: 0xb96c45,
    skyNightHex: 0x1a0b0d,
    groundTintHex: 0x6c5850,
    sunColorHex: 0xfdba74,
    moonColorHex: 0xfb7185,
    accentHex: '#fb923c',
  },
  {
    id: 'toxic',
    sectorNumber: 4,
    title: 'Toxic Bio-Ruins',
    subtitle: 'Spore Haze (+35% BTC, +12% Speed) • Combined Arms Swarm',
    badge: 'S4 • TOXIC',
    activeLanes: [0, 1, 2, 3],
    weather: 'spores',
    solarMult: 0.88,
    btcMult: 1.35,
    scoreMult: 1.6,
    enemySpeedMult: 1.12,
    bossName: 'APEX NECRO-TITAN',
    skyDayHex: 0x567b63,
    skyNightHex: 0x081a12,
    groundTintHex: 0x5c7258,
    sunColorHex: 0xd9f99d,
    moonColorHex: 0x6ee7b7,
    accentHex: '#34d399',
  },
];

export const TURRET_BRANCH_INFO: Record<
  TurretType,
  {
    baseName: string;
    A: { name: string; desc: string };
    B: { name: string; desc: string };
  }
> = {
  rifle: {
    baseName: 'Auto-Rifle Tower',
    A: { name: 'Vulcan Shredder', desc: '+75% ROF rotary hyper-fire' },
    B: { name: 'Gauss Marksman', desc: '30m range, +45% DMG & +35% crit' },
  },
  flame: {
    baseName: 'Flamethrower',
    A: { name: 'Napalm Projector', desc: 'Drops lingering fire patches' },
    B: { name: 'Thermite Lance', desc: '+70% DMG & 2× Thermal Shock' },
  },
  railgun: {
    baseName: 'Railgun Sniper',
    A: { name: 'Hyper-Coil Piercer', desc: 'Pierces 7 hostiles, +40% DMG' },
    B: { name: 'EMP Disruptor', desc: 'Stuns pierced Bosses/Necros 1.6s' },
  },
  cryo: {
    baseName: 'Cryo-Tesla Tower',
    A: { name: 'Cryo-Nova Pylon', desc: 'AoE frost nova, 65% slow' },
    B: { name: 'Arc Chain Spire', desc: 'Cryo lightning chains 6 targets' },
  },
};

export const SLOT_DEPLOY_ORDER = [0, 4, 2, 6, 1, 5, 3, 7];

export type WaveEventType = 'none' | 'solar_flare' | 'emp_storm' | 'swarm_frenzy';

export interface CommanderPerk {
  id: string;
  title: string;
  desc: string;
  icon: string;
}

export const COMMANDER_PERKS: CommanderPerk[] = [
  {
    id: 'solar_overdrive',
    title: 'Solar Overdrive',
    desc: '+30% peak Solar Array kW output',
    icon: '☀️',
  },
  {
    id: 'cryo_asics',
    title: 'Cryo-Cooled ASICs',
    desc: '+35% Bitcoin mining speed & bounty rate',
    icon: '⛏️',
  },
  {
    id: 'hollow_point',
    title: 'Hollow-Point Rounds',
    desc: '+25% global turret weapon damage',
    icon: '🔫',
  },
  {
    id: 'headshot_matrix',
    title: 'Headshot Matrix',
    desc: '+15% critical hit chance on turrets',
    icon: '🎯',
  },
  {
    id: 'capacitor_banks',
    title: 'Capacitor Banks',
    desc: '-25% cooldown on all 4 tactical abilities',
    icon: '⚡',
  },
  {
    id: 'reinforced_bastions',
    title: 'Reinforced Bastions',
    desc: '+350 Max Bunker HP & full armor weld',
    icon: '🛡️',
  },
];

export type DropItemType =
  | 'ammo'
  | 'turret'
  | 'turret_flame'
  | 'turret_railgun'
  | 'turret_cryo'
  | 'mines'
  | 'laser_fence'
  | 'rifleUpgrade'
  | 'solar'
  | 'battery'
  | 'miner'
  | 'repair';

export interface LogMessage {
  id: number;
  text: string;
  category: 'info' | 'btc' | 'energy' | 'warn' | 'drone';
}

export interface HighScoreRecord {
  bestScore: number;
  bestLevel: number;
  bestRound: number;
  bestKills: number;
  bestBtc: number;
}

export type HighScoreBoard = Record<DifficultyMode, HighScoreRecord>;

const STORAGE_KEY = 'zomvibe_highscores_v1';

export const LEVEL_NAMES: string[] = [
  'Sector 01: Outpost Crossroads',
  'Sector 02: Frozen Power Plant',
  'Sector 03: Scorched Bridge Siege',
  'Sector 04: Toxic Bio-Ruins',
  'Sector 05: Outpost Overdrive',
  'Sector 06: Absolute Zero Matrix',
];

export class GameState {
  public static readonly ROUNDS_PER_LEVEL = 3;

  // Difficulty & Pause State (starts paused until user logs in or starts from welcome screen)
  public difficulty: DifficultyMode = 'normal';
  public isPaused = true;
  public currentUsername = 'Guest Commander';
  public isGuest = true;
  public onHighScoreChanged?: (
    difficulty: DifficultyMode,
    record: HighScoreRecord,
    board: HighScoreBoard
  ) => void;

  // Level & Round Progression (Each Level consists of 3 Rounds)
  public round = 1; // Total global round (1, 2, 3 = Level 1; 4, 5, 6 = Level 2, etc.)
  public phase: 'prep' | 'combat' | 'gameover' = 'prep';
  public prepTimer = 26;
  public sunFactor = 1.0;

  // Score & High Scores
  public score = 0;
  public highScores: HighScoreBoard;

  // 1. ENERGY PILLAR (Solar Arrays + Battery Bank)
  public solarLevel = 1;
  public solarPeakKw = 14.0;
  public currentSolarKw = 14.0;
  public currentLoadKw = 6.2;
  public netKw = 7.8;

  public batteryLevel = 1;
  public batteryKwh = 58.0;
  public batteryMaxKwh = 65.0;
  public isBlackout = false;
  public autoEcoTriggeredThisWave = false;
  public autoEcoActive = false;
  public preAutoEcoThrottle: number | null = null;
  public autoSlowdownTriggeredThisWave = false;
  private highScoreDirty = false;
  private lastHighScoreSaveMs = 0;

  // Live Performance Telemetry
  public fps = 60;
  public frameMs = 16.7;
  public maxFrameMs = 16.7;

  // 2. BITCOIN PILLAR (ASIC Hashrate + BTC Wallet Balance)
  public minerLevel = 1;
  public baseHashrateTHs = 140;
  public effectiveHashrateTHs = 140;
  public minerMaxKw = 6.0;
  public minerThrottle = 1.0;
  public btcBalance = 0.0550;
  public btcPerSecond = 0.0028;
  public totalBtcMined = 0.0550;

  // 3. AMMO & AI TURRET PILLAR
  public ammo = 650;
  public turretSlots: (TurretSlot | null)[] = GameState.createInitialSlots();
  public turretCount = 2;
  public maxTurrets = 8;
  public rifleTier = 1;
  public doctrine: FiringDoctrine = 'balanced';
  public selectedTurretSlot: number | null = null;
  public activeLaserFenceCount = 0;

  // Simulation Speed, Audio Comfort, Wave Mutators & Roguelite Perks
  public gameSpeed: 1 | 2 = 1;
  public sfxVolume = 0.55;
  public activeEvent: WaveEventType = 'none';
  public activePerks: string[] = [];
  public pendingPerkChoice = false;
  public perkSolarMult = 1.0;
  public perkBtcMult = 1.0;
  public perkDamageMult = 1.0;
  public perkCritBonus = 0.0;
  public perkCooldownMult = 1.0;

  // Bunker Health, Boss Telemetry & Stats
  public bunkerHp = 1000;
  public bunkerMaxHp = 1000;
  public zombiesKilled = 0;
  public zombiesRemainingInWave = 0;
  public zombiesToSpawn = 0;
  public activeBoss: { name: string; hp: number; maxHp: number; phase: 1 | 2 } | null = null;

  // Kill-Streak Combo & Active Tactical Commander Abilities
  public comboCount = 0;
  public comboTimer = 0;
  public maxCombo = 0;
  public napalmCooldown = 0;
  public empCooldown = 0;
  public overclockCooldown = 0;
  public overclockActiveTimer = 0;
  public weldCooldown = 0;
  public orbitalCooldown = 0;
  public focusPingPos: { x: number; z: number } | null = null;
  public focusPingTimer = 0;

  // Event Log
  private logCounter = 0;
  public logs: LogMessage[] = [];

  constructor() {
    this.highScores = this.loadHighScores();
    this.recalcDerivedStats();
    this.addLog('Welcome to ZOMVIBE.COM — Solar grid online, ASIC miners hashing.', 'energy');
    this.addLog('Order Drone Dropships with ₿ BTC before nightfall!', 'drone');
  }

  private createDefaultBoard(): HighScoreBoard {
    const empty = (): HighScoreRecord => ({
      bestScore: 0,
      bestLevel: 1,
      bestRound: 1,
      bestKills: 0,
      bestBtc: 0,
    });
    return {
      normal: empty(),
      hard: empty(),
      ultrahard: empty(),
    };
  }

  private loadHighScores(): HighScoreBoard {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return this.createDefaultBoard();
      const parsed = JSON.parse(raw) as Partial<HighScoreBoard>;
      const def = this.createDefaultBoard();
      return {
        normal: { ...def.normal, ...(parsed.normal || {}) },
        hard: { ...def.hard, ...(parsed.hard || {}) },
        ultrahard: { ...def.ultrahard, ...(parsed.ultrahard || {}) },
      };
    } catch {
      return this.createDefaultBoard();
    }
  }

  public saveHighScores(force = false): void {
    const rec = this.highScores[this.difficulty];
    let updated = false;
    if (this.score > rec.bestScore) {
      rec.bestScore = Math.floor(this.score);
      updated = true;
    }
    const lvl = this.getCurrentLevel();
    if (lvl > rec.bestLevel) {
      rec.bestLevel = lvl;
      updated = true;
    }
    if (this.round > rec.bestRound) {
      rec.bestRound = this.round;
      updated = true;
    }
    if (this.zombiesKilled > rec.bestKills) {
      rec.bestKills = this.zombiesKilled;
      updated = true;
    }
    if (this.totalBtcMined > rec.bestBtc) {
      rec.bestBtc = Number(this.totalBtcMined.toFixed(4));
      updated = true;
    }
    if (updated) {
      this.highScoreDirty = true;
    }
    if (!this.highScoreDirty) return;

    const nowMs = performance.now();
    if (!force && nowMs - this.lastHighScoreSaveMs < 2000) {
      return;
    }

    this.highScoreDirty = false;
    this.lastHighScoreSaveMs = nowMs;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.highScores));
    } catch {
      // Ignore storage quota errors
    }
    if (this.onHighScoreChanged) {
      this.onHighScoreChanged(this.difficulty, rec, this.highScores);
    }
  }

  public applyUserProfile(username: string, isGuest: boolean, board: HighScoreBoard): void {
    this.currentUsername = username;
    this.isGuest = isGuest;
    const def = this.createDefaultBoard();
    this.highScores = {
      normal: { ...def.normal, ...(board.normal || {}) },
      hard: { ...def.hard, ...(board.hard || {}) },
      ultrahard: { ...def.ultrahard, ...(board.ultrahard || {}) },
    };
  }

  public getOverallBestScore(): { score: number; level: number; round: number; mode: string } {
    const modes: DifficultyMode[] = ['normal', 'hard', 'ultrahard'];
    let bestMode: DifficultyMode = this.difficulty;
    let best = this.highScores[this.difficulty];
    for (const m of modes) {
      if (this.highScores[m].bestScore > best.bestScore) {
        best = this.highScores[m];
        bestMode = m;
      }
    }
    const label = bestMode === 'ultrahard' ? 'ULTRA' : bestMode === 'hard' ? 'HARD' : 'NORMAL';
    return {
      score: Math.max(Math.floor(this.score), best.bestScore),
      level: Math.max(this.getCurrentLevel(), best.bestLevel),
      round: Math.max(this.round, best.bestRound),
      mode: label,
    };
  }

  /** Level number (1-indexed), where every 3 rounds is 1 Level */
  public getCurrentLevel(round = this.round): number {
    return Math.floor((round - 1) / GameState.ROUNDS_PER_LEVEL) + 1;
  }

  /** Round index within the current Level (1, 2, or 3) */
  public getRoundInLevel(round = this.round): number {
    return ((round - 1) % GameState.ROUNDS_PER_LEVEL) + 1;
  }

  private static createInitialSlots(): (TurretSlot | null)[] {
    const slots: (TurretSlot | null)[] = Array(8).fill(null);
    slots[0] = { id: 0, type: 'rifle', tier: 1, branch: 'none', totalSpent: 0.0280 };
    slots[4] = { id: 4, type: 'rifle', tier: 1, branch: 'none', totalSpent: 0.0280 };
    return slots;
  }

  public getScenario(round = this.round): ScenarioConfig {
    const lvl = this.getCurrentLevel(round);
    return SCENARIOS[(lvl - 1) % SCENARIOS.length];
  }

  public getLevelTitle(round = this.round): string {
    const lvl = this.getCurrentLevel(round);
    const scen = this.getScenario(round);
    return `Sector ${String(lvl).padStart(2, '0')}: ${scen.title}`;
  }

  public getDifficultyScoreMult(): number {
    const diffMult = this.difficulty === 'ultrahard' ? 3.0 : this.difficulty === 'hard' ? 1.75 : 1.0;
    return diffMult * this.getScenario().scoreMult;
  }

  public addScore(basePoints: number): void {
    const pts = Math.round(basePoints * this.getDifficultyScoreMult());
    this.score += pts;
    this.saveHighScores();
  }

  public registerKill(baseScore: number): { points: number; combo: number } {
    this.comboCount++;
    if (this.comboCount > this.maxCombo) {
      this.maxCombo = this.comboCount;
    }
    this.comboTimer = 4.5;
    const comboMult = 1 + Math.min(2.0, Math.floor(this.comboCount / 5) * 0.25);
    const pts = Math.round(baseScore * this.getDifficultyScoreMult() * comboMult);
    this.score += pts;
    this.saveHighScores();
    return { points: pts, combo: this.comboCount };
  }

  public reset(): void {
    this.round = 1;
    this.phase = 'prep';
    this.isPaused = false;
    this.prepTimer = 26;
    this.sunFactor = 1.0;
    this.score = 0;

    this.solarLevel = 1;
    this.batteryLevel = 1;
    this.batteryMaxKwh = 65.0;
    this.batteryKwh = 58.0;
    this.isBlackout = false;
    this.autoEcoTriggeredThisWave = false;
    this.autoEcoActive = false;
    this.preAutoEcoThrottle = null;
    this.autoSlowdownTriggeredThisWave = false;
    this.highScoreDirty = false;

    this.minerLevel = 1;
    this.minerThrottle = 1.0;
    this.btcBalance = 0.0550;
    this.totalBtcMined = 0.0550;

    this.ammo = 650;
    this.turretSlots = GameState.createInitialSlots();
    this.turretCount = 2;
    this.rifleTier = 1;
    this.doctrine = 'balanced';
    this.selectedTurretSlot = null;
    this.activeLaserFenceCount = 0;

    this.gameSpeed = 1;
    this.activeEvent = 'none';
    this.activePerks = [];
    this.pendingPerkChoice = false;
    this.perkSolarMult = 1.0;
    this.perkBtcMult = 1.0;
    this.perkDamageMult = 1.0;
    this.perkCritBonus = 0.0;
    this.perkCooldownMult = 1.0;

    this.bunkerHp = 1000;
    this.bunkerMaxHp = 1000;
    this.zombiesKilled = 0;
    this.zombiesRemainingInWave = 0;
    this.zombiesToSpawn = 0;
    this.activeBoss = null;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.maxCombo = 0;
    this.napalmCooldown = 0;
    this.empCooldown = 0;
    this.overclockCooldown = 0;
    this.overclockActiveTimer = 0;
    this.weldCooldown = 0;
    this.orbitalCooldown = 0;
    this.focusPingPos = null;
    this.focusPingTimer = 0;
    this.logs = [];
    this.recalcDerivedStats();
    this.addLog('Simulation rebooted. Sector 01: Outpost Crossroads started!', 'info');
  }

  public jumpToSector(sectorNumber: number): void {
    const targetSector = Math.max(1, Math.min(4, sectorNumber));
    const currentDiff = this.difficulty;
    const currVol = this.sfxVolume;
    this.reset();
    this.difficulty = currentDiff;
    this.sfxVolume = currVol;
    this.round = (targetSector - 1) * GameState.ROUNDS_PER_LEVEL + 1;

    if (targetSector === 2) {
      this.btcBalance = 0.14;
      this.totalBtcMined = 0.14;
      this.ammo = 950;
      this.solarLevel = 2;
      this.batteryLevel = 2;
      this.deployTurret('flame', 0.036);
      this.deployTurret('cryo', 0.038);
    } else if (targetSector === 3) {
      this.btcBalance = 0.22;
      this.totalBtcMined = 0.22;
      this.ammo = 1200;
      this.solarLevel = 2;
      this.batteryLevel = 3;
      this.minerLevel = 2;
      this.deployTurret('flame', 0.036);
      this.deployTurret('cryo', 0.038);
      this.deployTurret('railgun', 0.044);
    } else if (targetSector === 4) {
      this.btcBalance = 0.30;
      this.totalBtcMined = 0.30;
      this.ammo = 1500;
      this.solarLevel = 3;
      this.batteryLevel = 3;
      this.minerLevel = 2;
      this.deployTurret('flame', 0.036);
      this.deployTurret('cryo', 0.038);
      this.deployTurret('railgun', 0.044);
      this.deployTurret('rifle', 0.028);
    }

    this.recalcDerivedStats();
    this.batteryKwh = Number((this.batteryMaxKwh * 0.9).toFixed(1));
    this.rollWaveEvent();
    const scen = this.getScenario();
    this.addLog(`🗺️ Deployed to ${this.getLevelTitle()} — ${scen.subtitle}`, 'energy');
  }

  public addLog(text: string, category: LogMessage['category'] = 'info'): void {
    this.logs.push({ id: ++this.logCounter, text, category });
    if (this.logs.length > 6) {
      this.logs.shift();
    }
  }

  public recalcDerivedStats(): void {
    this.perkSolarMult = 1 + this.activePerks.filter((id) => id === 'solar_overdrive').length * 0.30;
    this.perkBtcMult = 1 + this.activePerks.filter((id) => id === 'cryo_asics').length * 0.35;
    this.perkDamageMult = 1 + this.activePerks.filter((id) => id === 'hollow_point').length * 0.25;
    this.perkCritBonus = this.activePerks.filter((id) => id === 'headshot_matrix').length * 0.15;
    const capCount = this.activePerks.filter((id) => id === 'capacitor_banks').length;
    this.perkCooldownMult = Math.pow(0.75, capCount);

    this.turretCount = this.turretSlots.filter((s) => s !== null).length;
    this.solarPeakKw = (14.0 + (this.solarLevel - 1) * 9.0) * this.perkSolarMult;
    this.batteryMaxKwh = 65.0 + (this.batteryLevel - 1) * 40.0;
    this.baseHashrateTHs = 140 + (this.minerLevel - 1) * 105;
    this.minerMaxKw = 6.0 + (this.minerLevel - 1) * 3.2;
  }

  public deployTurret(type: TurretType, cost = 0.028): number {
    for (const slotIdx of SLOT_DEPLOY_ORDER) {
      if (!this.turretSlots[slotIdx]) {
        this.turretSlots[slotIdx] = {
          id: slotIdx,
          type,
          tier: 1,
          branch: 'none',
          totalSpent: cost,
        };
        this.turretCount = this.turretSlots.filter((s) => s !== null).length;
        return slotIdx;
      }
    }
    return -1;
  }

  public getTurretUpgradeCost(slot: TurretSlot): number {
    return slot.tier === 1 ? 0.032 : 0.055;
  }

  public upgradeTurretSlot(
    slotIndex: number,
    branch?: 'A' | 'B'
  ): { ok: boolean; label?: string; cost?: number } {
    const slot = this.turretSlots[slotIndex];
    if (!slot || slot.tier >= 3) return { ok: false };
    const cost = this.getTurretUpgradeCost(slot);
    if (this.btcBalance < cost) return { ok: false };

    if (slot.tier === 1) {
      this.btcBalance -= cost;
      slot.tier = 2;
      slot.totalSpent += cost;
      return { ok: true, label: `${TURRET_BRANCH_INFO[slot.type].baseName} Mk 2`, cost };
    }

    if (!branch) return { ok: false };
    this.btcBalance -= cost;
    slot.tier = 3;
    slot.branch = branch;
    slot.totalSpent += cost;
    const info = TURRET_BRANCH_INFO[slot.type][branch];
    return { ok: true, label: info.name, cost };
  }

  public sellTurretSlot(slotIndex: number): number {
    const slot = this.turretSlots[slotIndex];
    if (!slot) return 0;
    const refund = Number((slot.totalSpent * 0.7).toFixed(4));
    this.btcBalance += refund;
    this.turretSlots[slotIndex] = null;
    this.turretCount = this.turretSlots.filter((s) => s !== null).length;
    if (this.selectedTurretSlot === slotIndex) {
      this.selectedTurretSlot = null;
    }
    return refund;
  }

  public rollWaveEvent(): void {
    if (this.round <= 1) {
      this.activeEvent = 'none';
      return;
    }
    const r = Math.random();
    if (r < 0.35) {
      this.activeEvent = 'solar_flare';
      this.addLog('☀️ WAVE EVENT: Solar Flare (+45% Solar kW & +25% BTC mining)!', 'energy');
    } else if (r < 0.65) {
      this.activeEvent = 'emp_storm';
      this.addLog('🌩️ WAVE EVENT: EMP Storm (-25% Solar, -35% EMP/Overclock CD)!', 'warn');
    } else {
      this.activeEvent = 'swarm_frenzy';
      this.addLog('☢️ WAVE EVENT: Swarm Frenzy (+50% BTC kill bounties)!', 'btc');
    }
  }

  public getWaveEventLabel(): string {
    switch (this.activeEvent) {
      case 'solar_flare':
        return '☀️ SOLAR FLARE (+45% kW)';
      case 'emp_storm':
        return '🌩️ EMP STORM (-35% CD)';
      case 'swarm_frenzy':
        return '☢️ SWARM FRENZY (1.5× BTC)';
      default:
        return '';
    }
  }

  public getEffectiveCooldownMult(
    ability: 'napalm' | 'emp' | 'overclock' | 'weld' | 'orbital'
  ): number {
    let mult = this.perkCooldownMult;
    if (this.activeEvent === 'emp_storm' && (ability === 'emp' || ability === 'overclock')) {
      mult *= 0.65;
    }
    return mult;
  }

  public applyPerk(perkId: string): void {
    this.activePerks.push(perkId);
    if (perkId === 'reinforced_bastions') {
      this.bunkerMaxHp += 350;
      this.bunkerHp = this.bunkerMaxHp;
    }
    this.recalcDerivedStats();
    this.pendingPerkChoice = false;
    const perk = COMMANDER_PERKS.find((p) => p.id === perkId);
    if (perk) {
      this.addLog(`${perk.icon} PERK ACQUIRED: ${perk.title} (${perk.desc})`, 'energy');
    }
  }

  public getWaveZombieCount(round = this.round): number {
    if (this.difficulty === 'ultrahard') {
      return Math.round(25 + round * 15 + Math.pow(round, 2.15) * 12);
    }
    if (this.difficulty === 'hard') {
      return Math.round(14 + round * 10 + Math.pow(round, 1.75) * 6);
    }
    return 10 + round * 6;
  }

  public getDifficultyLabel(): string {
    if (this.difficulty === 'ultrahard') return '💀 ULTRA HARD';
    if (this.difficulty === 'hard') return '🔥 HARD';
    return '🛡️ NORMAL';
  }

  public getCost(item: DropItemType): number {
    switch (item) {
      case 'ammo':
        return 0.0150;
      case 'turret':
        return Number((0.0280 + Math.max(0, this.turretCount - 2) * 0.0140).toFixed(4));
      case 'turret_flame':
        return Number((0.0360 + Math.max(0, this.turretCount - 2) * 0.0140).toFixed(4));
      case 'turret_railgun':
        return Number((0.0440 + Math.max(0, this.turretCount - 2) * 0.0140).toFixed(4));
      case 'turret_cryo':
        return Number((0.0380 + Math.max(0, this.turretCount - 2) * 0.0140).toFixed(4));
      case 'mines':
        return 0.0140;
      case 'laser_fence':
        return 0.0220;
      case 'rifleUpgrade':
        return Number((0.0420 * Math.pow(1.45, this.rifleTier - 1)).toFixed(4));
      case 'solar':
        return Number((0.0240 * Math.pow(1.35, this.solarLevel - 1)).toFixed(4));
      case 'battery':
        return Number((0.0220 * Math.pow(1.35, this.batteryLevel - 1)).toFixed(4));
      case 'miner':
        return Number((0.0340 * Math.pow(1.4, this.minerLevel - 1)).toFixed(4));
      case 'repair':
        return 0.0200;
    }
  }

  public updateEconomy(dt: number, activeTurretFireCount: number): void {
    if (this.phase === 'gameover' || this.isPaused) return;

    this.napalmCooldown = Math.max(0, this.napalmCooldown - dt);
    this.empCooldown = Math.max(0, this.empCooldown - dt);
    this.overclockCooldown = Math.max(0, this.overclockCooldown - dt);
    this.overclockActiveTimer = Math.max(0, this.overclockActiveTimer - dt);
    this.weldCooldown = Math.max(0, this.weldCooldown - dt);
    this.orbitalCooldown = Math.max(0, this.orbitalCooldown - dt);

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.comboCount = 0;
      }
    }
    if (this.focusPingTimer > 0) {
      this.focusPingTimer -= dt;
      if (this.focusPingTimer <= 0) {
        this.focusPingPos = null;
      }
    }

    const targetSun = this.phase === 'prep' ? 1.0 : 0.12;
    this.sunFactor += (targetSun - this.sunFactor) * Math.min(1, dt * 1.2);

    const scen = this.getScenario();
    const eventSolarMult =
      this.activeEvent === 'solar_flare' ? 1.45 : this.activeEvent === 'emp_storm' ? 0.75 : 1.0;
    this.currentSolarKw = this.solarPeakKw * this.sunFactor * eventSolarMult * scen.solarMult;

    const doctrinePowerMult =
      this.doctrine === 'conserve' ? 1.35 : this.doctrine === 'overdrive' ? 1.5 : 1.0;
    const turretIdleKw = this.turretCount * 0.35 * doctrinePowerMult;
    const turretFiringKw = activeTurretFireCount * 0.85 * doctrinePowerMult;
    const trapKw = this.activeLaserFenceCount * 0.65;

    const requestedMinerKw = this.minerMaxKw * this.minerThrottle;

    this.currentLoadKw = turretIdleKw + turretFiringKw + trapKw + (this.isBlackout ? 0 : requestedMinerKw);
    this.netKw = this.currentSolarKw - this.currentLoadKw;

    const timeCompression = 0.22;
    this.batteryKwh += this.netKw * timeCompression * dt;

    // Smart Auto-Eco protection & automatic recovery when daylight/battery stabilizes
    if (this.phase === 'prep') {
      this.autoEcoTriggeredThisWave = false;
      this.autoSlowdownTriggeredThisWave = false;
      if (this.autoEcoActive && this.preAutoEcoThrottle !== null) {
        this.minerThrottle = this.preAutoEcoThrottle;
        this.autoEcoActive = false;
        this.preAutoEcoThrottle = null;
        this.addLog(
          `☀️ Auto-Eco cleared: ASIC miners restored to ${Math.round(this.minerThrottle * 100)}%!`,
          'energy'
        );
      }
    } else {
      if (
        !this.autoEcoTriggeredThisWave &&
        this.batteryKwh < this.batteryMaxKwh * 0.24 &&
        this.minerThrottle > 0.25 &&
        this.netKw < 0
      ) {
        this.autoEcoTriggeredThisWave = true;
        this.autoEcoActive = true;
        this.preAutoEcoThrottle = this.minerThrottle;
        this.minerThrottle = 0.25;
        this.addLog(
          '🔋 Auto-Eco: ASIC miners throttled to 25% to protect turret power (auto-restores at dawn).',
          'energy'
        );
      } else if (
        this.autoEcoActive &&
        this.preAutoEcoThrottle !== null &&
        this.batteryKwh >= this.batteryMaxKwh * 0.55 &&
        this.netKw > 0
      ) {
        this.minerThrottle = this.preAutoEcoThrottle;
        this.autoEcoActive = false;
        this.preAutoEcoThrottle = null;
        this.addLog(
          `☀️ Auto-Eco cleared: ASIC miners restored to ${Math.round(this.minerThrottle * 100)}%!`,
          'energy'
        );
      }

      // Auto-Slowdown Safety Net on 2x speed during critical danger
      if (
        this.gameSpeed === 2 &&
        !this.autoSlowdownTriggeredThisWave &&
        (this.bunkerHp < this.bunkerMaxHp * 0.35 || this.batteryKwh < 6.0)
      ) {
        this.gameSpeed = 1;
        this.autoSlowdownTriggeredThisWave = true;
        this.addLog('⏱️ Critical Alert: Auto-slowed to 1× speed for tactical control!', 'warn');
      }
    }

    if (this.batteryKwh <= 0) {
      this.batteryKwh = 0;
      if (!this.isBlackout) {
        this.isBlackout = true;
        this.addLog('⚡ BLACKOUT! Battery at 0 kWh — AI Turrets & ASIC Miners offline!', 'warn');
      }
    } else if (this.batteryKwh > 2.5 && this.isBlackout) {
      this.isBlackout = false;
      this.addLog('🔋 Grid restored! AI Turrets & ASIC Miners back online.', 'energy');
    }

    if (this.batteryKwh > this.batteryMaxKwh) {
      this.batteryKwh = this.batteryMaxKwh;
    }

    if (this.isBlackout || this.minerThrottle <= 0) {
      this.effectiveHashrateTHs = 0;
      this.btcPerSecond = 0;
    } else {
      this.effectiveHashrateTHs = Math.round(this.baseHashrateTHs * this.minerThrottle);
      const eventBtcMult = this.activeEvent === 'solar_flare' ? 1.25 : 1.0;
      this.btcPerSecond =
        (this.effectiveHashrateTHs / 100) *
        0.0021 *
        this.perkBtcMult *
        eventBtcMult *
        scen.btcMult;
      const mined = this.btcPerSecond * dt;
      this.btcBalance += mined;
      this.totalBtcMined += mined;
    }
  }
}
