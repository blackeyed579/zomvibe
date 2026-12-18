export type DifficultyMode = 'normal' | 'hard' | 'ultrahard';
export type WeaponId = 'rifle' | 'shotgun' | 'plasma';
export type TurretBranch = 'none' | 'A' | 'B';
export type TurretKind = 'rifle_turret' | 'flame_turret' | 'cryo_turret' | 'rail_turret';
export type BuildItemId =
  | 'wall'
  | 'rifle_turret'
  | 'flame_turret'
  | 'cryo_turret'
  | 'rail_turret'
  | 'solar'
  | 'battery'
  | 'miner'
  | 'mine'
  | 'ammo_drop';

export type ScenarioId = 'outpost' | 'blizzard' | 'bridge' | 'toxic';
export type WaveEventType = 'none' | 'solar_flare' | 'emp_storm' | 'swarm_frenzy';

export interface ScenarioConfig {
  id: ScenarioId;
  sectorNumber: number;
  title: string;
  subtitle: string;
  badge: string;
  weather: 'rain' | 'snow' | 'ash' | 'spores';
  solarMult: number;
  btcMult: number;
  scoreMult: number;
  enemySpeedMult: number;
  bossName: string;
  groundColor: string;
  roadColor: string;
  yardColor: string;
  ruinColor: string;
  accentHex: string;
}

export const SCENARIOS: ScenarioConfig[] = [
  {
    id: 'outpost',
    sectorNumber: 1,
    title: 'Outpost Crossroads',
    subtitle: '4-Way Industrial Ruins • Solar Pads & Explosive Barrels',
    badge: 'S1 • OUTPOST',
    weather: 'rain',
    solarMult: 1.0,
    btcMult: 1.0,
    scoreMult: 1.0,
    enemySpeedMult: 1.0,
    bossName: 'ALPHA JUGGERNAUT',
    groundColor: '#1b222c',
    roadColor: '#252c37',
    yardColor: '#303946',
    ruinColor: '#3f4959',
    accentHex: '#38bdf8',
  },
  {
    id: 'blizzard',
    sectorNumber: 2,
    title: 'Frozen Substation',
    subtitle: 'Blizzard Chill (-28% Solar kW) • Sappers & Spitters',
    badge: 'S2 • BLIZZARD',
    weather: 'snow',
    solarMult: 0.72,
    btcMult: 1.15,
    scoreMult: 1.2,
    enemySpeedMult: 1.04,
    bossName: 'GLACIAL BEHEMOTH',
    groundColor: '#253243',
    roadColor: '#2f3d50',
    yardColor: '#3d4f66',
    ruinColor: '#4c617a',
    accentHex: '#7dd3fc',
  },
  {
    id: 'bridge',
    sectorNumber: 3,
    title: 'Highway Bridge Siege',
    subtitle: 'Twin E/W Canal Bridges • Necros & Armored Swarms',
    badge: 'S3 • BRIDGE',
    weather: 'ash',
    solarMult: 0.9,
    btcMult: 1.3,
    scoreMult: 1.35,
    enemySpeedMult: 1.08,
    bossName: 'IRON WARDEN',
    groundColor: '#211c1b',
    roadColor: '#322b29',
    yardColor: '#3f3532',
    ruinColor: '#54433e',
    accentHex: '#fb923c',
  },
  {
    id: 'toxic',
    sectorNumber: 4,
    title: 'Toxic Bio-Ruins',
    subtitle: 'Spore Maze (+35% BTC, 1.6x Score) • Acid Pools & Combined Arms',
    badge: 'S4 • TOXIC',
    weather: 'spores',
    solarMult: 0.85,
    btcMult: 1.35,
    scoreMult: 1.6,
    enemySpeedMult: 1.14,
    bossName: 'PLAGUE OVERLORD',
    groundColor: '#18241e',
    roadColor: '#23312a',
    yardColor: '#2c3d34',
    ruinColor: '#3b4e44',
    accentHex: '#4ade80',
  },
];

export interface BuildCatalogItem {
  id: BuildItemId;
  hotkey: string;
  label: string;
  shortLabel: string;
  cost: number;
  maxHp: number;
  kwDraw: number;
  color: string;
  desc: string;
  instantDrop?: boolean;
}

export const BUILD_CATALOG: BuildCatalogItem[] = [
  {
    id: 'wall',
    hotkey: '1',
    label: 'Barricade Wall',
    shortLabel: 'WALL',
    cost: 0.008,
    maxHp: 520,
    kwDraw: 0,
    color: '#94a3b8',
    desc: 'Reinforced maze barrier (520 HP)',
  },
  {
    id: 'rifle_turret',
    hotkey: '2',
    label: 'Auto-Rifle Turret',
    shortLabel: 'RIFLE',
    cost: 0.026,
    maxHp: 320,
    kwDraw: 0.8,
    color: '#10b981',
    desc: 'Rapid ballistic sentry + spotlight',
  },
  {
    id: 'flame_turret',
    hotkey: '3',
    label: 'Flamethrower',
    shortLabel: 'FLAME',
    cost: 0.036,
    maxHp: 340,
    kwDraw: 1.0,
    color: '#f97316',
    desc: 'Wide napalm cone + burn damage',
  },
  {
    id: 'cryo_turret',
    hotkey: '4',
    label: 'Cryo-Tesla Coil',
    shortLabel: 'CRYO',
    cost: 0.038,
    maxHp: 320,
    kwDraw: 1.4,
    color: '#22d3ee',
    desc: 'No ammo needed! Chains frost + 1.5x Thermal Shock',
  },
  {
    id: 'rail_turret',
    hotkey: '5',
    label: 'Railgun Sniper',
    shortLabel: 'RAIL',
    cost: 0.046,
    maxHp: 300,
    kwDraw: 1.8,
    color: '#a855f7',
    desc: 'Long-range piercing beam (Boss killer)',
  },
  {
    id: 'solar',
    hotkey: '6',
    label: 'Solar Array (+8.5 kW)',
    shortLabel: 'SOLAR',
    cost: 0.022,
    maxHp: 240,
    kwDraw: -8.5,
    color: '#38bdf8',
    desc: 'Daylight power (+25% on gold Solar Pads)',
  },
  {
    id: 'battery',
    hotkey: '7',
    label: 'Battery Pack (+45 kWh)',
    shortLabel: 'BATT',
    cost: 0.020,
    maxHp: 300,
    kwDraw: 0,
    color: '#34d399',
    desc: '+45 kWh night energy reserve (+15 kWh)',
  },
  {
    id: 'miner',
    hotkey: '8',
    label: 'ASIC Rig (+140 TH/s)',
    shortLabel: 'ASIC',
    cost: 0.032,
    maxHp: 280,
    kwDraw: 4.5,
    color: '#fbbf24',
    desc: 'Mines continuous BTC using grid kW',
  },
  {
    id: 'mine',
    hotkey: '9',
    label: 'Proximity Mine',
    shortLabel: 'MINE',
    cost: 0.010,
    maxHp: 80,
    kwDraw: 0,
    color: '#ef4444',
    desc: 'Armed road explosive (155px blast)',
  },
  {
    id: 'ammo_drop',
    hotkey: '0',
    label: 'Ammo Crate (+400)',
    shortLabel: 'AMMO',
    cost: 0.014,
    maxHp: 0,
    kwDraw: 0,
    color: '#f59e0b',
    desc: 'Drone air-drops +400 rounds to your position',
    instantDrop: true,
  },
];

export interface BranchChoiceInfo {
  name: string;
  desc: string;
}

export const TURRET_BRANCH_INFO: Record<
  TurretKind,
  { baseName: string; A: BranchChoiceInfo; B: BranchChoiceInfo }
> = {
  rifle_turret: {
    baseName: 'Auto-Rifle Turret',
    A: { name: 'Vulcan Shredder', desc: '+70% fire rate rotary bursts' },
    B: { name: 'Depleted AP Gun', desc: '+65% damage, pierces 2 hostiles' },
  },
  flame_turret: {
    baseName: 'Flamethrower',
    A: { name: 'Napalm Spill', desc: 'Drops lingering fire pools' },
    B: { name: 'Thermite Jet', desc: '+70% DPS & 2.2x vs Frozen' },
  },
  cryo_turret: {
    baseName: 'Cryo-Tesla Coil',
    A: { name: 'Cryo-Nova Pylon', desc: 'AoE frost pulse (55% slow)' },
    B: { name: 'Arc Chain Spire', desc: 'Frost lightning jumps 6 targets' },
  },
  rail_turret: {
    baseName: 'Railgun Sniper',
    A: { name: 'Hyper-Piercer', desc: 'Pierces 8 targets & +40% DMG' },
    B: { name: 'EMP Disruptor', desc: 'Stuns Bosses & Necros for 1.8s' },
  },
};

export interface CommanderPerk {
  id: string;
  title: string;
  desc: string;
  icon: string;
}

export const COMMANDER_PERKS: CommanderPerk[] = [
  { id: 'solar_overdrive', title: 'Solar Overdrive', desc: '+30% Solar Array kW output', icon: '☀️' },
  { id: 'cryo_asics', title: 'Cryo-Cooled ASICs', desc: '+35% Bitcoin mining & kill bounties', icon: '⛏️' },
  { id: 'hollow_point', title: 'Hollow-Point Rounds', desc: '+25% Commander & Turret damage', icon: '🔫' },
  { id: 'servo_boots', title: 'Exo-Servo Boots', desc: '+18% Move Speed & -30% Dash CD', icon: '⚡' },
  { id: 'capacitor_banks', title: 'Super-Capacitors', desc: '-25% Ability Cooldowns & +25 kWh', icon: '🔋' },
  { id: 'reinforced_core', title: 'Titanium Plating', desc: '+450 Command Core HP & Full Repair', icon: '🛡️' },
];

export interface HighScoreRecord {
  bestScore: number;
  bestLevel: number;
  bestRound: number;
  bestKills: number;
  bestBtc: number;
}

export type HighScoreBoard = Record<DifficultyMode, HighScoreRecord>;

export interface LogMessage {
  id: number;
  text: string;
  category: 'info' | 'warn' | 'btc' | 'energy' | 'drone';
}

const HIGH_SCORE_STORAGE_KEY = 'zomvibe_td2_scores_v1';

export class GameState {
  public static readonly ROUNDS_PER_LEVEL = 3;

  public difficulty: DifficultyMode = 'normal';
  public isPaused = true;
  public currentUsername = 'Guest Commander';
  public isGuest = true;
  public onHighScoreChanged?: (
    difficulty: DifficultyMode,
    record: HighScoreRecord,
    board: HighScoreBoard
  ) => void;

  public round = 1;
  public phase: 'prep' | 'combat' | 'gameover' = 'prep';
  public prepTimer = 28;
  public sunFactor = 1.0;

  public score = 0;
  public highScores: HighScoreBoard;

  // Live Economy (driven by actual placed map structures!)
  public solarPeakKw = 17.0;
  public currentSolarKw = 17.0;
  public currentLoadKw = 6.1;
  public netKw = 10.9;

  public batteryKwh = 70.0;
  public batteryMaxKwh = 85.0;
  public isBlackout = false;
  public autoEcoActive = false;

  public baseHashrateTHs = 140;
  public effectiveHashrateTHs = 140;
  public minerMaxKw = 4.5;
  public minerThrottle = 1.0;
  public btcBalance = 0.085;
  public btcPerSecond = 0.003;
  public totalBtcMined = 0.085;
  public ammo = 650;

  // Commander Live State
  public playerHp = 180;
  public playerMaxHp = 180;
  public playerShield = 60;
  public playerMaxShield = 60;
  public playerRespawnTimer = 0;
  public activeWeapon: WeaponId = 'rifle';
  public unlockedWeapons: Set<WeaponId> = new Set(['rifle']);

  // Core & Wave State
  public coreHp = 1500;
  public coreMaxHp = 1500;
  public structureCount = 0;
  public turretCount = 0;
  public zombiesKilled = 0;
  public zombiesRemaining = 0;
  public comboCount = 0;
  public comboTimer = 0;
  public maxCombo = 0;
  public activeBoss: { name: string; hp: number; maxHp: number; phase: 1 | 2 } | null = null;

  // Cooldowns & Modifiers
  public dashCooldown = 0;
  public empCooldown = 0;
  public orbitalCooldown = 0;
  public gameSpeed: 1 | 2 = 1;
  public sfxVolume = 0.55;
  public activeEvent: WaveEventType = 'none';
  public activePerks: string[] = [];
  public pendingPerkChoice = false;
  public perkSolarMult = 1.0;
  public perkBtcMult = 1.0;
  public perkDamageMult = 1.0;
  public perkSpeedMult = 1.0;
  public perkCooldownMult = 1.0;

  // Selection & Build Mode
  public selectedBuild: BuildItemId | null = null;
  public selectedStructureId: number | null = null;
  public zoomLevel = 0.88;
  public isOverviewZoom = false;

  // Performance Telemetry
  public fps = 60;
  public frameMs = 16.7;
  public maxFrameMs = 16.7;

  // Logs
  public logs: LogMessage[] = [];
  private logCounter = 1;
  private highScoreDirty = false;
  private lastHighScoreSaveMs = 0;

  constructor() {
    this.highScores = this.loadHighScores();
    this.addLog('Welcome to ZomVibe Top-Down! Move with WASD, aim & shoot with mouse, build with [1-9].', 'info');
  }

  private createEmptyBoard(): HighScoreBoard {
    const empty = (): HighScoreRecord => ({
      bestScore: 0,
      bestLevel: 1,
      bestRound: 1,
      bestKills: 0,
      bestBtc: 0,
    });
    return { normal: empty(), hard: empty(), ultrahard: empty() };
  }

  private loadHighScores(): HighScoreBoard {
    const fallback = this.createEmptyBoard();
    try {
      const raw = localStorage.getItem(HIGH_SCORE_STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as Partial<HighScoreBoard>;
      for (const mode of ['normal', 'hard', 'ultrahard'] as DifficultyMode[]) {
        if (parsed[mode]) fallback[mode] = { ...fallback[mode], ...parsed[mode] };
      }
    } catch {
      // Ignore parse errors
    }
    return fallback;
  }

  public loadUserProfile(username: string, isGuest: boolean, board: HighScoreBoard): void {
    this.currentUsername = username;
    this.isGuest = isGuest;
    const base = this.createEmptyBoard();
    for (const mode of ['normal', 'hard', 'ultrahard'] as DifficultyMode[]) {
      if (board[mode]) base[mode] = { ...base[mode], ...board[mode] };
    }
    this.highScores = base;
    this.saveHighScores(true);
  }

  public saveHighScores(force = false): void {
    const rec = this.highScores[this.difficulty];
    const lvl = this.getCurrentLevel();
    let changed = false;
    if (Math.floor(this.score) > rec.bestScore) {
      rec.bestScore = Math.floor(this.score);
      changed = true;
    }
    if (lvl > rec.bestLevel) {
      rec.bestLevel = lvl;
      changed = true;
    }
    if (this.round > rec.bestRound) {
      rec.bestRound = this.round;
      changed = true;
    }
    if (this.zombiesKilled > rec.bestKills) {
      rec.bestKills = this.zombiesKilled;
      changed = true;
    }
    if (this.totalBtcMined > rec.bestBtc) {
      rec.bestBtc = Number(this.totalBtcMined.toFixed(4));
      changed = true;
    }

    if (changed) this.highScoreDirty = true;
    const nowMs = performance.now();
    if (!force && (!this.highScoreDirty || nowMs - this.lastHighScoreSaveMs < 1500)) return;
    if (!this.highScoreDirty && !force) return;

    this.highScoreDirty = false;
    this.lastHighScoreSaveMs = nowMs;
    try {
      if (this.isGuest) {
        localStorage.setItem(HIGH_SCORE_STORAGE_KEY, JSON.stringify(this.highScores));
      }
      if (changed || force) {
        this.onHighScoreChanged?.(this.difficulty, rec, this.highScores);
      }
    } catch {
      // Ignore quota errors
    }
  }

  public getCurrentLevel(round = this.round): number {
    return Math.floor((round - 1) / GameState.ROUNDS_PER_LEVEL) + 1;
  }

  public getRoundInLevel(round = this.round): number {
    return ((round - 1) % GameState.ROUNDS_PER_LEVEL) + 1;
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

  public getDifficultyLabel(): string {
    if (this.difficulty === 'ultrahard') return '💀 ULTRA HARD';
    if (this.difficulty === 'hard') return '🔥 HARD';
    return '🛡️ NORMAL';
  }

  public getDifficultyScoreMult(): number {
    const diff = this.difficulty === 'ultrahard' ? 3.0 : this.difficulty === 'hard' ? 1.75 : 1.0;
    return diff * this.getScenario().scoreMult;
  }

  public getWaveZombieCount(round = this.round): number {
    if (this.difficulty === 'ultrahard') {
      return Math.round(24 + round * 14 + Math.pow(round, 2.0) * 8);
    }
    if (this.difficulty === 'hard') {
      return Math.round(16 + round * 9 + Math.pow(round, 1.6) * 5);
    }
    return 12 + round * 7;
  }

  public getBuildItem(id: BuildItemId): BuildCatalogItem {
    return BUILD_CATALOG.find((b) => b.id === id) || BUILD_CATALOG[0];
  }

  public addLog(text: string, category: LogMessage['category'] = 'info'): void {
    this.logs.push({ id: this.logCounter++, text, category });
    if (this.logs.length > 10) this.logs.shift();
  }

  public addScore(basePoints: number): void {
    this.score += Math.round(basePoints * this.getDifficultyScoreMult());
    this.saveHighScores();
  }

  public registerKill(basePoints: number): { points: number; combo: number } {
    this.comboCount++;
    if (this.comboCount > this.maxCombo) this.maxCombo = this.comboCount;
    this.comboTimer = 4.5;
    const comboMult = 1 + Math.min(2.0, Math.floor(this.comboCount / 5) * 0.25);
    const points = Math.round(basePoints * this.getDifficultyScoreMult() * comboMult);
    this.score += points;
    this.saveHighScores();
    return { points, combo: this.comboCount };
  }

  public recalcPerkMults(): void {
    this.perkSolarMult = 1.0;
    this.perkBtcMult = 1.0;
    this.perkDamageMult = 1.0;
    this.perkSpeedMult = 1.0;
    this.perkCooldownMult = 1.0;
    for (const p of this.activePerks) {
      if (p === 'solar_overdrive') this.perkSolarMult += 0.3;
      else if (p === 'cryo_asics') this.perkBtcMult += 0.35;
      else if (p === 'hollow_point') this.perkDamageMult += 0.25;
      else if (p === 'servo_boots') this.perkSpeedMult += 0.18;
      else if (p === 'capacitor_banks') this.perkCooldownMult *= 0.78;
    }
  }

  public applyPerk(perkId: string): void {
    this.activePerks.push(perkId);
    if (perkId === 'reinforced_core') {
      this.coreMaxHp += 450;
      this.coreHp = this.coreMaxHp;
    } else if (perkId === 'capacitor_banks') {
      this.batteryKwh = Math.min(this.batteryMaxKwh, this.batteryKwh + 25);
    }
    this.recalcPerkMults();
    this.pendingPerkChoice = false;
    const perk = COMMANDER_PERKS.find((p) => p.id === perkId);
    if (perk) {
      this.addLog(`${perk.icon} PERK: ${perk.title} (${perk.desc})`, 'energy');
    }
  }

  public rollWaveEvent(): void {
    if (this.round <= 1) {
      this.activeEvent = 'none';
      return;
    }
    const r = Math.random();
    if (r < 0.35) {
      this.activeEvent = 'solar_flare';
      this.addLog('☀️ SOLAR FLARE (+45% Solar kW & +25% BTC mining)!', 'energy');
    } else if (r < 0.65) {
      this.activeEvent = 'emp_storm';
      this.addLog('🌩️ EMP STORM (-20% Solar, -35% EMP Cooldown)!', 'warn');
    } else {
      this.activeEvent = 'swarm_frenzy';
      this.addLog('☢️ SWARM FRENZY (+50% BTC kill bounties)!', 'btc');
    }
  }

  public getWaveEventLabel(): string {
    if (this.activeEvent === 'solar_flare') return '☀️ SOLAR FLARE (+45% kW)';
    if (this.activeEvent === 'emp_storm') return '🌩️ EMP STORM (-35% CD)';
    if (this.activeEvent === 'swarm_frenzy') return '☢️ SWARM FRENZY (1.5x BTC)';
    return '';
  }

  public reset(): void {
    this.round = 1;
    this.phase = 'prep';
    this.prepTimer = 28;
    this.sunFactor = 1.0;
    this.score = 0;

    this.batteryKwh = 70.0;
    this.isBlackout = false;
    this.autoEcoActive = false;
    this.minerThrottle = 1.0;
    this.btcBalance = 0.085;
    this.totalBtcMined = 0.085;
    this.ammo = 650;

    this.playerHp = 180;
    this.playerMaxHp = 180;
    this.playerShield = 60;
    this.playerMaxShield = 60;
    this.playerRespawnTimer = 0;
    this.activeWeapon = 'rifle';
    this.unlockedWeapons = new Set(['rifle']);

    this.coreHp = 1500;
    this.coreMaxHp = 1500;
    this.zombiesKilled = 0;
    this.zombiesRemaining = 0;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.maxCombo = 0;
    this.activeBoss = null;

    this.dashCooldown = 0;
    this.empCooldown = 0;
    this.orbitalCooldown = 0;
    this.activeEvent = 'none';
    this.activePerks = [];
    this.pendingPerkChoice = false;
    this.selectedBuild = null;
    this.selectedStructureId = null;
    this.recalcPerkMults();
    this.logs = [];
    this.addLog('Sector 01 initialized. Protect the Command Core & solar grid!', 'info');
  }
}
