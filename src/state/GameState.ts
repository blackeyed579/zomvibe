export type FiringDoctrine = 'conserve' | 'balanced' | 'overdrive';

export type DifficultyMode = 'normal' | 'hard' | 'ultrahard';

export type TurretType = 'rifle' | 'flame' | 'railgun';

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
  'Sector 01: Outpost Awakening',
  'Sector 02: Dead Highway Siege',
  'Sector 03: Bio-Swarm Escalation',
  'Sector 04: Blood Moon Protocol',
  'Sector 05: Apex Juggernaut Herd',
  'Sector 06: Singularity Meltdown',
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
  public turretRoster: TurretType[] = ['rifle', 'rifle'];
  public turretCount = 2;
  public maxTurrets = 8;
  public rifleTier = 1;
  public doctrine: FiringDoctrine = 'balanced';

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

  // Bunker Health & Stats
  public bunkerHp = 1000;
  public bunkerMaxHp = 1000;
  public zombiesKilled = 0;
  public zombiesRemainingInWave = 0;
  public zombiesToSpawn = 0;

  // Kill-Streak Combo & Active Tactical Commander Abilities
  public comboCount = 0;
  public comboTimer = 0;
  public maxCombo = 0;
  public napalmCooldown = 0;
  public empCooldown = 0;
  public overclockCooldown = 0;
  public overclockActiveTimer = 0;
  public weldCooldown = 0;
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

  public getLevelTitle(round = this.round): string {
    const lvl = this.getCurrentLevel(round);
    return LEVEL_NAMES[(lvl - 1) % LEVEL_NAMES.length];
  }

  public getDifficultyScoreMult(): number {
    if (this.difficulty === 'ultrahard') return 3.0;
    if (this.difficulty === 'hard') return 1.75;
    return 1.0;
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
    this.turretRoster = ['rifle', 'rifle'];
    this.turretCount = 2;
    this.rifleTier = 1;
    this.doctrine = 'balanced';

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
    this.comboCount = 0;
    this.comboTimer = 0;
    this.maxCombo = 0;
    this.napalmCooldown = 0;
    this.empCooldown = 0;
    this.overclockCooldown = 0;
    this.overclockActiveTimer = 0;
    this.weldCooldown = 0;
    this.focusPingPos = null;
    this.focusPingTimer = 0;
    this.logs = [];
    this.recalcDerivedStats();
    this.addLog('Simulation rebooted. Level 1 (Round 1/3) started!', 'info');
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

    this.turretCount = this.turretRoster.length;
    this.solarPeakKw = (14.0 + (this.solarLevel - 1) * 9.0) * this.perkSolarMult;
    this.batteryMaxKwh = 65.0 + (this.batteryLevel - 1) * 40.0;
    this.baseHashrateTHs = 140 + (this.minerLevel - 1) * 105;
    this.minerMaxKw = 6.0 + (this.minerLevel - 1) * 3.2;
  }

  public deployTurret(type: TurretType): void {
    if (this.turretRoster.length >= this.maxTurrets) return;
    this.turretRoster.push(type);
    this.turretCount = this.turretRoster.length;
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

  public getEffectiveCooldownMult(ability: 'napalm' | 'emp' | 'overclock' | 'weld'): number {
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
        return Number((0.0280 + (this.turretCount - 2) * 0.0140).toFixed(4));
      case 'turret_flame':
        return Number((0.0360 + (this.turretCount - 2) * 0.0140).toFixed(4));
      case 'turret_railgun':
        return Number((0.0440 + (this.turretCount - 2) * 0.0140).toFixed(4));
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

    const eventSolarMult =
      this.activeEvent === 'solar_flare' ? 1.45 : this.activeEvent === 'emp_storm' ? 0.75 : 1.0;
    this.currentSolarKw = this.solarPeakKw * this.sunFactor * eventSolarMult;

    const doctrinePowerMult =
      this.doctrine === 'conserve' ? 1.35 : this.doctrine === 'overdrive' ? 1.5 : 1.0;
    const turretIdleKw = this.turretCount * 0.35 * doctrinePowerMult;
    const turretFiringKw = activeTurretFireCount * 0.85 * doctrinePowerMult;

    const requestedMinerKw = this.minerMaxKw * this.minerThrottle;

    this.currentLoadKw = turretIdleKw + turretFiringKw + (this.isBlackout ? 0 : requestedMinerKw);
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
      this.btcPerSecond = (this.effectiveHashrateTHs / 100) * 0.0021 * this.perkBtcMult * eventBtcMult;
      const mined = this.btcPerSecond * dt;
      this.btcBalance += mined;
      this.totalBtcMined += mined;
    }
  }
}
