import { SoundFX } from '../audio/SoundFX';
import {
  BuildItemId,
  GameState,
  ScenarioId,
  TURRET_BRANCH_INFO,
  TurretBranch,
  TurretKind,
  WeaponId,
} from '../state/GameState';
import {
  CORE_COL,
  CORE_ROW,
  CORE_X,
  CORE_Y,
  FlowField,
  GRID_COLS,
  GRID_ROWS,
  TILE_SIZE,
  TopDownMap,
  WORLD_H,
  WORLD_W,
  generateSectorMap,
  inBounds,
  isCoreTile,
  isSolidTerrain,
  tileIdx,
} from './MapData';

export type StructureKind = Exclude<BuildItemId, 'ammo_drop'>;

export interface PlacedStructure {
  id: number;
  kind: StructureKind;
  col: number;
  row: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  tier: 1 | 2 | 3;
  branch: TurretBranch;
  totalSpent: number;
  cooldown: number;
  aimAngle: number;
  recoil: number;
  onSolarPad: boolean;
}

export type ZombieKind = 'walker' | 'runner' | 'spitter' | 'sapper' | 'necro' | 'boss';

export interface ZombieEntity {
  id: number;
  kind: ZombieKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  btcReward: number;
  scoreValue: number;
  angle: number;
  walkPhase: number;
  attackCd: number;
  specialCd: number;
  slowTimer: number;
  burnTimer: number;
  stunTimer: number;
  hitFlash: number;
  bossPhase: 1 | 2;
}

export interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  color: string;
  radius: number;
  life: number;
  pierceLeft: number;
  fromPlayer: boolean;
  knockback: number;
  slowSec: number;
  isAcid?: boolean;
  hitIds?: Set<number>;
}

export interface DroneOrder {
  id: number;
  itemId: BuildItemId;
  targetCol: number;
  targetRow: number;
  tx: number;
  ty: number;
  x: number;
  y: number;
  startX: number;
  startY: number;
  progress: number;
  duration: number;
  rotorAngle: number;
  cost: number;
  color: string;
  returning: boolean;
}

export interface BeamFX {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  width: number;
  life: number;
  maxLife: number;
}

export interface ExplosionFX {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface FlameConeFX {
  x: number;
  y: number;
  angle: number;
  range: number;
  life: number;
  maxLife: number;
}

export interface FirePatch {
  x: number;
  y: number;
  radius: number;
  dps: number;
  life: number;
  isAcid?: boolean;
}

export interface ParticleFX {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  bold: boolean;
}

export interface LootDrop {
  x: number;
  y: number;
  kind: 'btc' | 'ammo' | 'energy';
  amount: number;
  life: number;
}

export interface DecalEvent {
  type: 'blood' | 'scorch' | 'shell';
  x: number;
  y: number;
  radius: number;
  angle: number;
}

export interface PlayerDashGhost {
  x: number;
  y: number;
  angle: number;
  life: number;
}

export interface InputState {
  moveX: number;
  moveY: number;
  aimWorldX: number;
  aimWorldY: number;
  firing: boolean;
  autoAimNearest: boolean;
  repairing: boolean;
}

export function isTurretKind(kind: StructureKind): kind is TurretKind {
  return (
    kind === 'rifle_turret' ||
    kind === 'flame_turret' ||
    kind === 'cryo_turret' ||
    kind === 'rail_turret'
  );
}

export function isWalkableForStructure(kind: StructureKind): boolean {
  return kind === 'mine' || kind === 'solar';
}

export class TopDownEngine {
  public state: GameState;
  private sfx: SoundFX;

  public map!: TopDownMap;
  public flowField = new FlowField();
  public blockedMask = new Uint8Array(GRID_COLS * GRID_ROWS);
  public structures: PlacedStructure[] = [];
  public drones: DroneOrder[] = [];
  public zombies: ZombieEntity[] = [];
  public projectiles: Projectile[] = [];
  public beams: BeamFX[] = [];
  public explosions: ExplosionFX[] = [];
  public flameCones: FlameConeFX[] = [];
  public firePatches: FirePatch[] = [];
  public particles: ParticleFX[] = [];
  public floatingTexts: FloatingText[] = [];
  public lootDrops: LootDrop[] = [];
  public dashGhosts: PlayerDashGhost[] = [];
  public pendingDecals: DecalEvent[] = [];
  public supplyCrate: { x: number; y: number; reward: 'btc' | 'ammo' | 'energy'; life: number } | null = null;

  public player = {
    x: CORE_X,
    y: CORE_Y + 115,
    vx: 0,
    vy: 0,
    radius: 17,
    aimAngle: -Math.PI / 2,
    fireCd: 0,
    recoil: 0,
    muzzleFlash: 0,
    dashTimer: 0,
    dashDirX: 0,
    dashDirY: 0,
    invulnTimer: 0,
    walkPhase: 0,
  };

  public cam = {
    x: CORE_X,
    y: CORE_Y + 40,
    shake: 0,
  };

  private nextId = 1;
  private zombiesToSpawn = 0;
  private spawnTimer = 0;
  private bossSpawnedWave = false;
  private supplyTimer = -1;
  private shieldRegenDelay = 0;
  private activeScenarioId: ScenarioId = 'outpost';
  public clearDecalsFlag = false;

  constructor(state: GameState, sfx: SoundFX) {
    this.state = state;
    this.sfx = sfx;
    this.initSector(this.state.getScenario().id, 1);
  }

  public initSector(scenarioId: ScenarioId, sectorNum: number): void {
    this.activeScenarioId = scenarioId;
    this.map = generateSectorMap(scenarioId);
    this.structures = [];
    this.drones = [];
    this.zombies = [];
    this.projectiles = [];
    this.beams = [];
    this.explosions = [];
    this.flameCones = [];
    this.firePatches = [];
    this.particles = [];
    this.floatingTexts = [];
    this.lootDrops = [];
    this.dashGhosts = [];
    this.supplyCrate = null;
    this.zombiesToSpawn = 0;
    this.bossSpawnedWave = false;
    this.state.activeBoss = null;
    this.state.selectedStructureId = null;
    this.clearDecalsFlag = true;

    this.player.x = CORE_X;
    this.player.y = CORE_Y + 115;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.dashTimer = 0;
    this.cam.x = CORE_X;
    this.cam.y = CORE_Y + 25;

    this.seedStarterBase(sectorNum);
    this.rebuildFlowField();
    this.recalcGridStats();
  }

  private seedStarterBase(sectorNum: number): void {
    const placeFree = (col: number, row: number, kind: StructureKind, tier: 1 | 2 = 1) => {
      if (!inBounds(col, row) || isCoreTile(col, row)) return;
      if (isSolidTerrain(this.map.tiles[tileIdx(col, row)])) return;
      if (this.getStructureAtTile(col, row)) return;
      const item = this.state.getBuildItem(kind);
      const maxHp = tier === 2 ? Math.round(item.maxHp * 1.35) : item.maxHp;
      this.structures.push({
        id: this.nextId++,
        kind,
        col,
        row,
        x: (col + 0.5) * TILE_SIZE,
        y: (row + 0.5) * TILE_SIZE,
        hp: maxHp,
        maxHp,
        tier,
        branch: 'none',
        totalSpent: item.cost,
        cooldown: Math.random() * 0.2,
        aimAngle: Math.atan2((row + 0.5) * TILE_SIZE - CORE_Y, (col + 0.5) * TILE_SIZE - CORE_X),
        recoil: 0,
        onSolarPad: this.map.tiles[tileIdx(col, row)] === 'solar_pad',
      });
    };

    // Starter base layout around Command Core (cols 19-20, rows 13-14)
    placeFree(16, 10, 'solar');
    placeFree(23, 10, 'solar');
    placeFree(16, 17, 'battery');
    placeFree(23, 17, 'miner');
    placeFree(17, 12, 'rifle_turret');
    placeFree(22, 15, 'rifle_turret');

    // Protective outer corner walls
    const wallSpots: [number, number][] = [
      [17, 10],
      [22, 10],
      [17, 17],
      [22, 17],
      [15, 11],
      [24, 11],
      [15, 16],
      [24, 16],
    ];
    for (const [wc, wr] of wallSpots) placeFree(wc, wr, 'wall');

    if (sectorNum >= 2) {
      placeFree(15, 13, 'solar');
      placeFree(22, 12, 'flame_turret');
      placeFree(17, 15, 'cryo_turret');
    }
    if (sectorNum >= 3) {
      placeFree(24, 14, 'solar');
      placeFree(18, 10, 'rail_turret', 2);
      placeFree(16, 16, 'battery');
    }
    if (sectorNum >= 4) {
      placeFree(21, 17, 'cryo_turret', 2);
      placeFree(18, 17, 'flame_turret', 2);
      placeFree(23, 16, 'miner');
    }
  }

  public getStructureAtTile(col: number, row: number): PlacedStructure | undefined {
    return this.structures.find((s) => s.col === col && s.row === row);
  }

  public getStructureAtWorld(wx: number, wy: number, maxDist = 36): PlacedStructure | null {
    let best: PlacedStructure | null = null;
    let bestD = maxDist;
    for (const s of this.structures) {
      const d = Math.hypot(s.x - wx, s.y - wy);
      if (d <= bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  public canBuildAt(col: number, row: number, itemId: BuildItemId): { ok: boolean; reason?: string } {
    if (!inBounds(col, row)) return { ok: false, reason: 'Out of bounds' };
    if (itemId === 'ammo_drop') {
      return this.state.btcBalance >= this.state.getBuildItem(itemId).cost
        ? { ok: true }
        : { ok: false, reason: 'Low BTC' };
    }
    if (isCoreTile(col, row)) return { ok: false, reason: 'Command Core tile' };
    const tile = this.map.tiles[tileIdx(col, row)];
    if (isSolidTerrain(tile)) return { ok: false, reason: 'Blocked terrain' };
    if (tile === 'toxic' && itemId !== 'mine') return { ok: false, reason: 'Toxic hazard pool' };
    if (this.getStructureAtTile(col, row)) return { ok: false, reason: 'Tile occupied' };
    if (this.drones.some((d) => !d.returning && d.targetCol === col && d.targetRow === row)) {
      return { ok: false, reason: 'Drop inbound' };
    }
    const cost = this.state.getBuildItem(itemId).cost;
    if (this.state.btcBalance < cost) return { ok: false, reason: 'Insufficient BTC' };
    return { ok: true };
  }

  public requestBuild(col: number, row: number, itemId: BuildItemId): boolean {
    if (this.state.phase === 'gameover' || this.state.isPaused) return false;
    const check = this.canBuildAt(col, row, itemId);
    if (!check.ok) {
      if (check.reason) this.sfx.playDryClick();
      return false;
    }

    const item = this.state.getBuildItem(itemId);
    this.state.btcBalance -= item.cost;

    const tx = itemId === 'ammo_drop' ? this.player.x : (col + 0.5) * TILE_SIZE;
    const ty = itemId === 'ammo_drop' ? this.player.y : (row + 0.5) * TILE_SIZE;

    // Pick nearest map perimeter edge so dropship swoops in fast and visibly
    const dists = [
      { x: tx, y: -40, d: ty },
      { x: tx, y: WORLD_H + 40, d: WORLD_H - ty },
      { x: -40, y: ty, d: tx },
      { x: WORLD_W + 40, y: ty, d: WORLD_W - tx },
    ].sort((a, b) => a.d - b.d);

    const start = dists[0];
    this.drones.push({
      id: this.nextId++,
      itemId,
      targetCol: col,
      targetRow: row,
      tx,
      ty,
      x: start.x,
      y: start.y,
      startX: start.x,
      startY: start.y,
      progress: 0,
      duration: itemId === 'ammo_drop' ? 0.9 : 1.05,
      rotorAngle: 0,
      cost: item.cost,
      color: item.color,
      returning: false,
    });

    this.sfx.playDroneDispatch();
    this.floatingTexts.push({
      x: tx,
      y: ty - 14,
      text: `🛸 ${item.shortLabel} INBOUND`,
      color: item.color,
      life: 1.0,
      bold: false,
    });
    return true;
  }

  public upgradeStructure(structId: number, branch?: 'A' | 'B'): boolean {
    const s = this.structures.find((st) => st.id === structId);
    if (!s || s.tier >= 3 || !isTurretKind(s.kind)) return false;
    const cost = s.tier === 1 ? 0.032 : 0.055;
    if (this.state.btcBalance < cost) return false;
    if (s.tier === 2 && !branch) return false;

    this.state.btcBalance -= cost;
    s.totalSpent += cost;
    if (s.tier === 1) {
      s.tier = 2;
      s.maxHp = Math.round(s.maxHp * 1.35);
      s.hp = s.maxHp;
      this.state.addLog(`⬆️ ${TURRET_BRANCH_INFO[s.kind].baseName} upgraded to Mk 2!`, 'drone');
    } else if (branch) {
      s.tier = 3;
      s.branch = branch;
      s.maxHp = Math.round(s.maxHp * 1.35);
      s.hp = s.maxHp;
      const bInfo = TURRET_BRANCH_INFO[s.kind][branch];
      this.state.addLog(`⚡ Evolved to ${bInfo.name}!`, 'drone');
    }
    this.sfx.playTurretEvolve();
    this.spawnParticles(s.x, s.y, '#fbbf24', 12, 110);
    return true;
  }

  public repairStructure(structId: number): boolean {
    const s = this.structures.find((st) => st.id === structId);
    if (!s || s.hp >= s.maxHp) return false;
    const missing = s.maxHp - s.hp;
    const cost = Math.max(0.002, Number(((missing / s.maxHp) * 0.01).toFixed(4)));
    if (this.state.btcBalance < cost) return false;
    this.state.btcBalance -= cost;
    s.hp = s.maxHp;
    this.sfx.playWallWeld();
    this.spawnParticles(s.x, s.y, '#34d399', 10, 90);
    return true;
  }

  public sellStructure(structId: number): number {
    const idx = this.structures.findIndex((st) => st.id === structId);
    if (idx === -1) return 0;
    const s = this.structures[idx];
    const refund = Number((s.totalSpent * 0.7).toFixed(4));
    this.state.btcBalance += refund;
    this.structures.splice(idx, 1);
    if (this.state.selectedStructureId === structId) this.state.selectedStructureId = null;
    this.rebuildFlowField();
    this.recalcGridStats();
    this.sfx.playCratePickup();
    this.floatingTexts.push({
      x: s.x,
      y: s.y - 12,
      text: `+₿${refund.toFixed(4)}`,
      color: '#fbbf24',
      life: 1.2,
      bold: true,
    });
    return refund;
  }

  public unlockOrSelectWeapon(weapon: WeaponId): boolean {
    if (this.state.unlockedWeapons.has(weapon)) {
      this.state.activeWeapon = weapon;
      return true;
    }
    const cost = weapon === 'shotgun' ? 0.045 : 0.075;
    if (this.state.btcBalance < cost) return false;
    this.state.btcBalance -= cost;
    this.state.unlockedWeapons.add(weapon);
    this.state.activeWeapon = weapon;
    this.sfx.playTurretEvolve();
    this.state.addLog(`🔫 Equipped ${weapon.toUpperCase()}!`, 'drone');
    return true;
  }

  public triggerDash(moveX: number, moveY: number): boolean {
    if (this.state.dashCooldown > 0 || this.state.playerRespawnTimer > 0 || this.state.isPaused) {
      return false;
    }
    let dx = moveX;
    let dy = moveY;
    const len = Math.hypot(dx, dy);
    if (len > 0.05) {
      dx /= len;
      dy /= len;
    } else {
      dx = Math.cos(this.player.aimAngle);
      dy = Math.sin(this.player.aimAngle);
    }
    this.player.dashDirX = dx;
    this.player.dashDirY = dy;
    this.player.dashTimer = 0.22;
    this.player.invulnTimer = 0.32;
    this.state.dashCooldown = 2.2 * (this.state.activePerks.includes('servo_boots') ? 0.7 : 1.0);
    this.sfx.playDash();
    this.spawnParticles(this.player.x, this.player.y, '#38bdf8', 10, 120);
    return true;
  }

  public triggerEmp(): boolean {
    if (this.state.empCooldown > 0 || this.state.batteryKwh < 6 || this.state.isBlackout || this.state.isPaused) {
      return false;
    }
    this.state.batteryKwh = Math.max(0, this.state.batteryKwh - 6);
    const cdMult = this.state.perkCooldownMult * (this.state.activeEvent === 'emp_storm' ? 0.65 : 1);
    this.state.empCooldown = 12 * cdMult;

    const origins = [
      { x: this.player.x, y: this.player.y },
      { x: CORE_X, y: CORE_Y },
    ];
    let hitCount = 0;
    const empRadius = 320;
    const empDmg = 85 * this.state.perkDamageMult;

    for (const o of origins) {
      this.explosions.push({
        x: o.x,
        y: o.y,
        radius: 20,
        maxRadius: empRadius,
        color: '#38bdf8',
        life: 0.45,
        maxLife: 0.45,
      });
    }

    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const z = this.zombies[i];
      const dPlayer = Math.hypot(z.x - this.player.x, z.y - this.player.y);
      const dCore = Math.hypot(z.x - CORE_X, z.y - CORE_Y);
      if (dPlayer <= empRadius || dCore <= empRadius) {
        z.stunTimer = Math.max(z.stunTimer, 4.0);
        const src = dPlayer <= dCore ? origins[0] : origins[1];
        this.beams.push({
          x1: src.x,
          y1: src.y,
          x2: z.x,
          y2: z.y,
          color: '#7dd3fc',
          width: 3,
          life: 0.25,
          maxLife: 0.25,
        });
        this.damageZombie(z, empDmg);
        hitCount++;
      }
    }

    this.cam.shake = Math.max(this.cam.shake, 10);
    this.sfx.playEmpPulse();
    this.floatingTexts.push({
      x: this.player.x,
      y: this.player.y - 26,
      text: `⚡ TESLA EMP (${hitCount} STUN)`,
      color: '#38bdf8',
      life: 1.4,
      bold: true,
    });
    this.state.addLog(`⚡ Tesla EMP stunned ${hitCount} zombies (-6 kWh)!`, 'energy');
    return true;
  }

  public triggerOrbital(targetX?: number, targetY?: number): boolean {
    if (
      this.state.orbitalCooldown > 0 ||
      this.state.btcBalance < 0.028 ||
      this.state.batteryKwh < 10 ||
      this.state.isBlackout ||
      this.state.isPaused
    ) {
      return false;
    }

    // Pick densest zombie cluster or explicit point
    let bx = targetX ?? this.player.x + Math.cos(this.player.aimAngle) * 200;
    let by = targetY ?? this.player.y + Math.sin(this.player.aimAngle) * 200;
    if (this.zombies.length > 0 && targetX === undefined) {
      let bestScore = -1;
      for (const z of this.zombies) {
        let count = 0;
        for (const o of this.zombies) {
          if (Math.hypot(o.x - z.x, o.y - z.y) <= 200) count++;
        }
        if (count > bestScore) {
          bestScore = count;
          bx = z.x;
          by = z.y;
        }
      }
    }

    this.state.btcBalance -= 0.028;
    this.state.batteryKwh = Math.max(0, this.state.batteryKwh - 10);
    this.state.orbitalCooldown = 22 * this.state.perkCooldownMult;

    const strikeR = 250;
    const strikeDmg = 680 * this.state.perkDamageMult;
    this.beams.push({ x1: bx, y1: -200, x2: bx, y2: by, color: '#a5f3fc', width: 34, life: 0.45, maxLife: 0.45 });
    this.explosions.push({ x: bx, y: by, radius: 24, maxRadius: strikeR, color: '#22d3ee', life: 0.55, maxLife: 0.55 });
    this.pendingDecals.push({ type: 'scorch', x: bx, y: by, radius: 85, angle: 0 });
    this.spawnParticles(bx, by, '#38bdf8', 28, 220);

    let hits = 0;
    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const z = this.zombies[i];
      const d = Math.hypot(z.x - bx, z.y - by);
      if (d <= strikeR) {
        const falloff = Math.max(0.55, 1 - d / (strikeR * 1.3));
        z.stunTimer = Math.max(z.stunTimer, 2.2);
        this.damageZombie(z, strikeDmg * falloff);
        hits++;
      }
    }

    this.cam.shake = Math.max(this.cam.shake, 18);
    this.sfx.playOrbitalBeam();
    this.floatingTexts.push({
      x: bx,
      y: by - 26,
      text: `🛰️ ION BEAM (${hits} HIT)`,
      color: '#22d3ee',
      life: 1.5,
      bold: true,
    });
    this.state.addLog(`🛰️ Orbital Ion Beam vaporized ${hits} hostiles (-10 kWh)!`, 'energy');
    return true;
  }

  public startWave(): void {
    if (this.state.phase !== 'prep') return;
    this.state.phase = 'combat';
    this.state.sunFactor = 0.14;
    this.zombiesToSpawn = this.state.getWaveZombieCount(this.state.round);
    this.state.zombiesRemaining = this.zombiesToSpawn + this.zombies.length;
    this.bossSpawnedWave = false;
    this.supplyTimer = 6.5;
    this.spawnTimer = 0.25;
    this.state.rollWaveEvent();

    // Refresh any destroyed fuel barrels at start of wave
    for (const b of this.map.barrels) {
      if (!b.alive) {
        b.alive = true;
        b.hp = b.maxHp;
      }
    }

    this.sfx.playWaveHorn();
    this.state.addLog(
      `🌙 NIGHT ${this.state.round}: ${this.zombiesToSpawn} zombies incoming!`,
      'warn'
    );
  }

  public jumpToSector(sectorNum: number): void {
    const s = Math.max(1, Math.min(4, sectorNum));
    const diff = this.state.difficulty;
    const vol = this.state.sfxVolume;
    this.state.reset();
    this.state.difficulty = diff;
    this.state.sfxVolume = vol;
    this.state.round = (s - 1) * GameState.ROUNDS_PER_LEVEL + 1;

    if (s === 2) {
      this.state.btcBalance = 0.15;
      this.state.ammo = 900;
    } else if (s === 3) {
      this.state.btcBalance = 0.22;
      this.state.ammo = 1150;
      this.state.unlockedWeapons.add('shotgun');
    } else if (s === 4) {
      this.state.btcBalance = 0.30;
      this.state.ammo = 1400;
      this.state.unlockedWeapons.add('shotgun');
      this.state.unlockedWeapons.add('plasma');
    }

    const scen = this.state.getScenario();
    this.initSector(scen.id, s);
    this.state.batteryKwh = Number((this.state.batteryMaxKwh * 0.9).toFixed(1));
    this.state.addLog(`🗺️ Deployed to ${this.state.getLevelTitle()}!`, 'energy');
  }

  public resetRun(): void {
    this.state.reset();
    this.initSector(this.state.getScenario().id, 1);
  }

  public rebuildFlowField(): void {
    this.blockedMask.fill(0);
    for (const st of this.structures) {
      if (st.kind !== 'mine') {
        this.blockedMask[tileIdx(st.col, st.row)] = 1;
      }
    }
    this.flowField.rebuild(this.map, this.blockedMask);
  }

  public recalcGridStats(): void {
    let solarKw = 4.0; // Command Core backup roof solar
    let battMax = 45.0; // Command Core internal cell
    let hashrate = 40;
    let minerKw = 0;
    let turretLoad = 0;
    let tCount = 0;

    for (const s of this.structures) {
      if (s.kind === 'solar') {
        solarKw += s.onSolarPad ? 8.5 * 1.25 : 8.5;
      } else if (s.kind === 'battery') {
        battMax += 45;
      } else if (s.kind === 'miner') {
        hashrate += 140;
        minerKw += 4.5;
      } else if (isTurretKind(s.kind)) {
        tCount++;
        const item = this.state.getBuildItem(s.kind);
        turretLoad += item.kwDraw;
      }
    }

    this.state.solarPeakKw = Number((solarKw * this.state.perkSolarMult).toFixed(1));
    this.state.batteryMaxKwh = battMax;
    if (this.state.batteryKwh > battMax) this.state.batteryKwh = battMax;
    this.state.baseHashrateTHs = hashrate;
    this.state.minerMaxKw = Number(minerKw.toFixed(1));
    this.state.structureCount = this.structures.length;
    this.state.turretCount = tCount;
    // Turret standby stored for load calc
    void turretLoad;
  }

  public update(dt: number, input: InputState): void {
    if (this.state.phase === 'gameover' || this.state.isPaused) return;

    const scen = this.state.getScenario();
    if (scen.id !== this.activeScenarioId) {
      this.initSector(scen.id, scen.sectorNumber);
    }

    // Prep / Day countdown
    if (this.state.phase === 'prep') {
      this.state.prepTimer -= dt;
      this.state.sunFactor = Math.max(0.25, Math.min(1.0, this.state.prepTimer / 22));
      if (this.state.prepTimer <= 0) {
        this.startWave();
      }
    } else {
      this.state.sunFactor = 0.12;
    }

    // Spawn Wave Hostiles
    if (this.state.phase === 'combat') {
      this.updateWaveSpawning(dt);
    }

    // Cooldowns & Buffs
    this.state.dashCooldown = Math.max(0, this.state.dashCooldown - dt);
    this.state.empCooldown = Math.max(0, this.state.empCooldown - dt);
    this.state.orbitalCooldown = Math.max(0, this.state.orbitalCooldown - dt);
    if (this.state.comboTimer > 0) {
      this.state.comboTimer -= dt;
      if (this.state.comboTimer <= 0) this.state.comboCount = 0;
    }

    // Update Commander movement, aiming, weapon firing & repair
    this.updatePlayer(dt, input);

    // Update Drone dropship deliveries
    this.updateDrones(dt);

    // Update Turrets (targeting, spotlighting, shooting)
    const activeTurrets = this.updateTurrets(dt);

    // Update Economy (Solar kW, Battery kWh, ASIC Mining, Blackout)
    this.updateEconomy(dt, activeTurrets);

    // Update Fire/Acid patches, Projectiles, Zombies & Loot
    this.updateFirePatches(dt);
    this.updateProjectiles(dt);
    this.updateZombies(dt);
    this.updateLootAndCrates(dt);
    this.updateVFX(dt);

    // Camera smooth tracking + screen shake
    const lookX = Math.cos(this.player.aimAngle) * 55;
    const lookY = Math.sin(this.player.aimAngle) * 55;
    const targetCamX = this.player.x + lookX;
    const targetCamY = this.player.y + lookY;
    this.cam.x += (targetCamX - this.cam.x) * Math.min(1, dt * 8.5);
    this.cam.y += (targetCamY - this.cam.y) * Math.min(1, dt * 8.5);
    this.cam.shake = Math.max(0, this.cam.shake - dt * 28);

    // Wave Clear Check
    if (
      this.state.phase === 'combat' &&
      this.zombiesToSpawn <= 0 &&
      this.zombies.length === 0
    ) {
      this.onWaveCleared();
    }
  }

  private updateWaveSpawning(dt: number): void {
    const isBossWave = this.state.getRoundInLevel() === 3;
    if (isBossWave && !this.bossSpawnedWave && this.zombiesToSpawn <= 4) {
      this.bossSpawnedWave = true;
      this.spawnZombie('boss');
    }

    if (this.zombiesToSpawn > 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        const diffRate =
          this.state.difficulty === 'ultrahard' ? 0.28 : this.state.difficulty === 'hard' ? 0.48 : 0.72;
        this.spawnTimer = Math.max(0.18, diffRate - this.state.round * 0.02);
        const batch = this.zombiesToSpawn > 16 && this.state.difficulty !== 'normal' ? 2 : 1;
        for (let i = 0; i < batch && this.zombiesToSpawn > 0; i++) {
          this.spawnZombie(this.pickZombieKind());
          this.zombiesToSpawn--;
        }
      }
    }

    if (this.supplyTimer > 0) {
      this.supplyTimer -= dt;
      if (this.supplyTimer <= 0) {
        this.supplyTimer = -1;
        this.spawnSupplyCrate();
      }
    }
    this.state.zombiesRemaining = this.zombiesToSpawn + this.zombies.length;
  }

  private pickZombieKind(): ZombieKind {
    const sec = this.state.getScenario().sectorNumber;
    const r = Math.random();
    if (sec >= 3 && r < 0.09) return 'necro';
    if (sec >= 2 && r < 0.22) return 'sapper';
    if (r < 0.36) return 'spitter';
    if (r < 0.62) return 'runner';
    return 'walker';
  }

  private spawnZombie(kind: ZombieKind, sx?: number, sy?: number): void {
    const pt =
      sx !== undefined && sy !== undefined
        ? { x: sx, y: sy }
        : this.map.spawnPoints[Math.floor(Math.random() * this.map.spawnPoints.length)];
    const scen = this.state.getScenario();
    const scale = 1 + (this.state.round - 1) * 0.24;
    const diffHp =
      this.state.difficulty === 'ultrahard' ? 1.35 : this.state.difficulty === 'hard' ? 1.15 : 1.0;

    let hp = 68 * scale * diffHp;
    let speed = 84 * scen.enemySpeedMult;
    let radius = 15;
    let damage = 14;
    let btcReward = 0.0018;
    let scoreValue = 25;

    if (kind === 'runner') {
      hp = 44 * scale * diffHp;
      speed = 148 * scen.enemySpeedMult;
      radius = 13;
      damage = 12;
      btcReward = 0.0022;
      scoreValue = 35;
    } else if (kind === 'spitter') {
      hp = 62 * scale * diffHp;
      speed = 76 * scen.enemySpeedMult;
      radius = 15;
      damage = 18;
      btcReward = 0.003;
      scoreValue = 45;
    } else if (kind === 'sapper') {
      hp = 92 * scale * diffHp;
      speed = 112 * scen.enemySpeedMult;
      radius = 16;
      damage = 34;
      btcReward = 0.0035;
      scoreValue = 55;
    } else if (kind === 'necro') {
      hp = 150 * scale * diffHp;
      speed = 64 * scen.enemySpeedMult;
      radius = 18;
      damage = 16;
      btcReward = 0.0055;
      scoreValue = 80;
    } else if (kind === 'boss') {
      hp = 1150 * scale * diffHp;
      speed = 66 * scen.enemySpeedMult;
      radius = 28;
      damage = 42;
      btcReward = 0.045;
      scoreValue = 450;
      this.state.activeBoss = { name: scen.bossName, hp, maxHp: hp, phase: 1 };
      this.state.addLog(`👑 WARNING: ${scen.bossName} has entered the sector!`, 'warn');
      this.sfx.playWaveHorn();
    }

    const angle = Math.atan2(CORE_Y - pt.y, CORE_X - pt.x);
    this.zombies.push({
      id: this.nextId++,
      kind,
      x: pt.x + (Math.random() - 0.5) * 16,
      y: pt.y + (Math.random() - 0.5) * 16,
      vx: 0,
      vy: 0,
      radius,
      hp,
      maxHp: hp,
      speed,
      damage,
      btcReward,
      scoreValue,
      angle,
      walkPhase: Math.random() * Math.PI * 2,
      attackCd: 0,
      specialCd: 2.0 + Math.random() * 1.5,
      slowTimer: 0,
      burnTimer: 0,
      stunTimer: 0,
      hitFlash: 0,
      bossPhase: 1,
    });
  }

  private spawnSupplyCrate(): void {
    const angles = [0.6, 2.5, 3.8, 5.4];
    const ang = angles[Math.floor(Math.random() * angles.length)];
    const r = 340 + Math.random() * 200;
    const cx = Math.max(96, Math.min(WORLD_W - 96, CORE_X + Math.cos(ang) * r));
    const cy = Math.max(96, Math.min(WORLD_H - 96, CORE_Y + Math.sin(ang) * r));
    const rewards: ('btc' | 'ammo' | 'energy')[] = ['btc', 'ammo', 'energy'];
    const reward = rewards[Math.floor(Math.random() * rewards.length)];
    this.supplyCrate = { x: cx, y: cy, reward, life: 22 };
    this.sfx.playDroneDispatch();
    this.state.addLog('📦 Airdrop Supply Crate spotted on the map — go grab it!', 'drone');
  }

  private updatePlayer(dt: number, input: InputState): void {
    if (this.state.playerRespawnTimer > 0) {
      this.state.playerRespawnTimer -= dt;
      if (this.state.playerRespawnTimer <= 0) {
        this.state.playerRespawnTimer = 0;
        this.state.playerHp = this.state.playerMaxHp;
        this.state.playerShield = this.state.playerMaxShield;
        this.player.x = CORE_X;
        this.player.y = CORE_Y + 115;
        this.player.invulnTimer = 2.0;
        this.spawnParticles(this.player.x, this.player.y, '#38bdf8', 18, 130);
        this.state.addLog('🫡 Commander respawned at Command Core!', 'energy');
      }
      return;
    }

    this.player.invulnTimer = Math.max(0, this.player.invulnTimer - dt);
    this.player.fireCd = Math.max(0, this.player.fireCd - dt);
    this.player.recoil = Math.max(0, this.player.recoil - dt * 18);
    this.player.muzzleFlash = Math.max(0, this.player.muzzleFlash - dt);

    // Shield recharge after avoiding damage for 3.5s
    this.shieldRegenDelay = Math.max(0, this.shieldRegenDelay - dt);
    if (this.shieldRegenDelay <= 0 && this.state.playerShield < this.state.playerMaxShield) {
      this.state.playerShield = Math.min(
        this.state.playerMaxShield,
        this.state.playerShield + dt * 12
      );
    }

    const baseSpeed = 235 * this.state.perkSpeedMult;
    const tile = this.map.tiles[tileIdx((this.player.x / TILE_SIZE) | 0, (this.player.y / TILE_SIZE) | 0)];
    const toxicSlow = tile === 'toxic' && this.player.dashTimer <= 0 ? 0.72 : 1.0;

    if (this.player.dashTimer > 0) {
      this.player.dashTimer -= dt;
      const dashSpeed = 680 * this.state.perkSpeedMult;
      this.moveCircleWithCollisions(this.player, this.player.dashDirX * dashSpeed * dt, this.player.dashDirY * dashSpeed * dt, true);
      if (Math.random() < 0.7) {
        this.dashGhosts.push({ x: this.player.x, y: this.player.y, angle: this.player.aimAngle, life: 0.22 });
      }
    } else {
      const mLen = Math.hypot(input.moveX, input.moveY);
      const mx = mLen > 0.05 ? (input.moveX / Math.max(1, mLen)) * baseSpeed * toxicSlow : 0;
      const my = mLen > 0.05 ? (input.moveY / Math.max(1, mLen)) * baseSpeed * toxicSlow : 0;
      if (mLen > 0.05) this.player.walkPhase += dt * 11;
      this.moveCircleWithCollisions(this.player, mx * dt, my * dt, false);
    }

    // Toxic tile gentle damage
    if (tile === 'toxic' && this.player.dashTimer <= 0 && this.player.invulnTimer <= 0) {
      this.damagePlayer(8 * dt);
    }

    // Aiming (direct cursor OR smart nearest visible target on mobile)
    if (input.autoAimNearest && this.zombies.length > 0) {
      let bestZ: ZombieEntity | null = null;
      let bestD = 520;
      for (const z of this.zombies) {
        const d = Math.hypot(z.x - this.player.x, z.y - this.player.y);
        if (d < bestD) {
          bestD = d;
          bestZ = z;
        }
      }
      if (bestZ) {
        this.player.aimAngle = Math.atan2(bestZ.y - this.player.y, bestZ.x - this.player.x);
      } else {
        this.player.aimAngle = Math.atan2(input.aimWorldY - this.player.y, input.aimWorldX - this.player.x);
      }
    } else {
      this.player.aimAngle = Math.atan2(input.aimWorldY - this.player.y, input.aimWorldX - this.player.x);
    }

    // Field Wrench Repair [E] near damaged buildings
    if (input.repairing) {
      for (const s of this.structures) {
        if (s.hp < s.maxHp && Math.hypot(s.x - this.player.x, s.y - this.player.y) <= 105) {
          s.hp = Math.min(s.maxHp, s.hp + 65 * dt);
          if (Math.random() < 0.22) this.spawnParticles(s.x, s.y, '#34d399', 2, 55);
        }
      }
    }

    // Weapon Firing (skipped if placing structure!)
    if (input.firing && !this.state.selectedBuild && this.player.fireCd <= 0) {
      this.firePlayerWeapon();
    }
  }

  private firePlayerWeapon(): void {
    const w = this.state.activeWeapon;
    const ang = this.player.aimAngle;
    const mx = this.player.x + Math.cos(ang) * 24;
    const my = this.player.y + Math.sin(ang) * 24;

    if (w === 'plasma') {
      if (this.state.batteryKwh < 0.16 || this.state.isBlackout) {
        this.player.fireCd = 0.25;
        this.sfx.playDryClick();
        return;
      }
      this.state.batteryKwh = Math.max(0, this.state.batteryKwh - 0.16);
      this.player.fireCd = 0.17;
      this.player.recoil = 4;
      this.player.muzzleFlash = 0.06;
      const spd = 920;
      this.projectiles.push({
        x: mx,
        y: my,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        damage: 44 * this.state.perkDamageMult,
        color: '#22d3ee',
        radius: 5,
        life: 0.9,
        pierceLeft: 3,
        fromPlayer: true,
        knockback: 90,
        slowSec: 0.9,
        hitIds: new Set(),
      });
      this.sfx.playCryoArc();
      return;
    }

    if (w === 'shotgun') {
      if (this.state.ammo < 2) {
        this.player.fireCd = 0.35;
        this.sfx.playDryClick();
        return;
      }
      this.state.ammo -= 2;
      this.player.fireCd = 0.56;
      this.player.recoil = 7;
      this.player.muzzleFlash = 0.09;
      for (let p = 0; p < 6; p++) {
        const spread = (Math.random() - 0.5) * 0.34;
        const a = ang + spread;
        const spd = 760 + Math.random() * 80;
        this.projectiles.push({
          x: mx,
          y: my,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          damage: 24 * this.state.perkDamageMult,
          color: '#fbbf24',
          radius: 3.6,
          life: 0.48,
          pierceLeft: 1,
          fromPlayer: true,
          knockback: 185,
          slowSec: 0,
        });
      }
      this.pendingDecals.push({ type: 'shell', x: this.player.x, y: this.player.y, radius: 3, angle: ang });
      this.sfx.playShotgun();
      return;
    }

    // Default M4 Rifle
    if (this.state.ammo < 1) {
      this.player.fireCd = 0.25;
      this.sfx.playDryClick();
      return;
    }
    this.state.ammo -= 1;
    this.player.fireCd = 0.115;
    this.player.recoil = 3.5;
    this.player.muzzleFlash = 0.055;
    const spread = (Math.random() - 0.5) * 0.06;
    const a = ang + spread;
    const spd = 880;
    this.projectiles.push({
      x: mx,
      y: my,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      damage: 29 * this.state.perkDamageMult,
      color: '#fde047',
      radius: 3.4,
      life: 0.85,
      pierceLeft: 1,
      fromPlayer: true,
      knockback: 65,
      slowSec: 0,
    });
    if (Math.random() < 0.4) {
      this.pendingDecals.push({ type: 'shell', x: this.player.x, y: this.player.y, radius: 2.5, angle: ang });
    }
    this.sfx.playRifleShot(2);
  }

  private moveCircleWithCollisions(
    ent: { x: number; y: number; radius: number },
    dx: number,
    dy: number,
    ignoreStructures: boolean
  ): void {
    const resolveAxis = (nx: number, ny: number): boolean => {
      if (nx < ent.radius || nx > WORLD_W - ent.radius || ny < ent.radius || ny > WORLD_H - ent.radius) {
        return false;
      }
      const c0 = Math.max(0, Math.floor((nx - ent.radius) / TILE_SIZE));
      const c1 = Math.min(GRID_COLS - 1, Math.floor((nx + ent.radius) / TILE_SIZE));
      const r0 = Math.max(0, Math.floor((ny - ent.radius) / TILE_SIZE));
      const r1 = Math.min(GRID_ROWS - 1, Math.floor((ny + ent.radius) / TILE_SIZE));
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          if (isCoreTile(c, r) || isSolidTerrain(this.map.tiles[tileIdx(c, r)])) {
            return false;
          }
          if (!ignoreStructures) {
            const st = this.getStructureAtTile(c, r);
            if (st && st.kind === 'wall') return false;
          }
        }
      }
      return true;
    };

    if (resolveAxis(ent.x + dx, ent.y)) ent.x += dx;
    if (resolveAxis(ent.x, ent.y + dy)) ent.y += dy;
  }

  private updateDrones(dt: number): void {
    for (let i = this.drones.length - 1; i >= 0; i--) {
      const d = this.drones[i];
      d.rotorAngle += dt * 26;
      d.progress += dt / d.duration;

      if (!d.returning) {
        if (d.progress >= 1) {
          // Drop Cargo!
          this.completeDroneDrop(d);
          d.returning = true;
          d.progress = 0;
          d.duration = 0.9;
        } else {
          const ease = 1 - Math.pow(1 - d.progress, 2);
          d.x = d.startX + (d.tx - d.startX) * ease;
          d.y = d.startY + (d.ty - d.startY) * ease;
        }
      } else {
        const ease = d.progress * d.progress;
        d.x = d.tx + (d.startX - d.tx) * ease;
        d.y = d.ty + (d.startY - d.ty) * ease;
        if (d.progress >= 1) {
          this.drones.splice(i, 1);
        }
      }
    }
  }

  private completeDroneDrop(d: DroneOrder): void {
    if (d.itemId === 'ammo_drop') {
      this.state.ammo += 400;
      this.sfx.playCratePickup();
      this.spawnParticles(d.tx, d.ty, '#f59e0b', 14, 120);
      this.floatingTexts.push({ x: d.tx, y: d.ty - 16, text: '+400 AMMO', color: '#fde047', life: 1.3, bold: true });
      this.state.addLog('📦 Ammo Drop delivered (+400 rounds)!', 'drone');
      return;
    }

    const kind = d.itemId as StructureKind;
    // Double check tile wasn't occupied while drone was en route
    if (this.getStructureAtTile(d.targetCol, d.targetRow)) {
      this.state.btcBalance += d.cost;
      return;
    }

    const item = this.state.getBuildItem(d.itemId);
    const tile = this.map.tiles[tileIdx(d.targetCol, d.targetRow)];
    this.structures.push({
      id: this.nextId++,
      kind,
      col: d.targetCol,
      row: d.targetRow,
      x: (d.targetCol + 0.5) * TILE_SIZE,
      y: (d.targetRow + 0.5) * TILE_SIZE,
      hp: item.maxHp,
      maxHp: item.maxHp,
      tier: 1,
      branch: 'none',
      totalSpent: item.cost,
      cooldown: 0.1,
      aimAngle: Math.atan2((d.targetRow + 0.5) * TILE_SIZE - CORE_Y, (d.targetCol + 0.5) * TILE_SIZE - CORE_X),
      recoil: 0,
      onSolarPad: tile === 'solar_pad',
    });

    if (kind === 'battery') {
      this.state.batteryKwh += 15;
    }

    this.rebuildFlowField();
    this.recalcGridStats();
    this.sfx.playBuildPlace();
    this.spawnParticles(d.tx, d.ty, item.color, 12, 95);
    this.floatingTexts.push({
      x: d.tx,
      y: d.ty - 14,
      text: `${item.shortLabel} ONLINE`,
      color: item.color,
      life: 1.1,
      bold: true,
    });
  }

  private updateTurrets(dt: number): number {
    let firingCount = 0;

    for (const st of this.structures) {
      if (!isTurretKind(st.kind)) continue;
      st.cooldown = Math.max(0, st.cooldown - dt);
      st.recoil = Math.max(0, st.recoil - dt * 15);

      if (this.state.isBlackout) continue;

      const range =
        st.kind === 'rail_turret' ? 540 : st.kind === 'cryo_turret' ? 330 : st.kind === 'flame_turret' ? 245 : 375;

      // Pick best target in range
      let target: ZombieEntity | null = null;
      let bestScore = Infinity;
      for (const z of this.zombies) {
        if (z.hp <= 0) continue;
        const d = Math.hypot(z.x - st.x, z.y - st.y);
        if (d > range) continue;
        let score = Math.hypot(z.x - CORE_X, z.y - CORE_Y) + d * 0.2;
        if (st.kind === 'rail_turret') {
          score = -z.hp * 0.4 + d * 0.25;
          if (z.kind === 'boss') score -= 9000;
          else if (z.kind === 'necro') score -= 5000;
          else if (z.kind === 'sapper') score -= 3500;
        } else if (st.kind === 'cryo_turret') {
          if (z.slowTimer <= 0.1) score -= 220;
        }
        if (score < bestScore) {
          bestScore = score;
          target = z;
        }
      }

      if (!target) {
        st.aimAngle += dt * 0.35;
        continue;
      }

      st.aimAngle = Math.atan2(target.y - st.y, target.x - st.x);
      if (st.cooldown > 0) continue;

      if (st.kind === 'cryo_turret') {
        if (this.state.batteryKwh < 0.2) continue;
        this.state.batteryKwh = Math.max(0, this.state.batteryKwh - 0.2);
        st.cooldown = Math.max(0.75, 1.15 - (st.tier - 1) * 0.15);
        st.recoil = 3;
        firingCount++;

        const dmg = 34 * Math.pow(1.38, st.tier - 1) * this.state.perkDamageMult;
        const chains = st.branch === 'B' ? 6 : st.tier >= 2 ? 4 : 3;
        const slowSec = st.branch === 'A' ? 5.2 : 3.6;

        const hitSet = new Set<ZombieEntity>([target]);
        let prevX = st.x;
        let prevY = st.y;
        let curr: ZombieEntity | null = target;

        for (let jump = 0; jump < chains && curr; jump++) {
          this.beams.push({
            x1: prevX,
            y1: prevY,
            x2: curr.x,
            y2: curr.y,
            color: '#22d3ee',
            width: jump === 0 ? 3.5 : 2.2,
            life: 0.2,
            maxLife: 0.2,
          });
          curr.slowTimer = Math.max(curr.slowTimer, slowSec);
          this.damageZombie(curr, jump === 0 ? dmg : dmg * 0.72);
          prevX = curr.x;
          prevY = curr.y;

          let nextCand: ZombieEntity | null = null;
          let nextBest = 190;
          for (const c of this.zombies) {
            if (c.hp <= 0 || hitSet.has(c)) continue;
            const d = Math.hypot(c.x - prevX, c.y - prevY);
            if (d < nextBest) {
              nextBest = d;
              nextCand = c;
            }
          }
          if (nextCand) hitSet.add(nextCand);
          curr = nextCand;
        }

        if (st.branch === 'A') {
          this.explosions.push({ x: target.x, y: target.y, radius: 14, maxRadius: 120, color: '#38bdf8', life: 0.28, maxLife: 0.28 });
          for (const z of this.zombies) {
            if (Math.hypot(z.x - target.x, z.y - target.y) <= 120) {
              z.slowTimer = Math.max(z.slowTimer, slowSec);
            }
          }
        }
        this.sfx.playCryoArc();
        continue;
      }

      if (this.state.ammo <= 0) continue;
      this.state.ammo = Math.max(0, this.state.ammo - 1);
      firingCount++;
      const frozenMult = target.slowTimer > 0 ? (st.kind === 'flame_turret' && st.branch === 'B' ? 2.2 : 1.45) : 1.0;

      if (st.kind === 'flame_turret') {
        st.cooldown = 0.22;
        st.recoil = 2;
        const dps = 55 * Math.pow(1.36, st.tier - 1) * (st.branch === 'B' ? 1.7 : 1.0) * this.state.perkDamageMult * frozenMult;
        this.flameCones.push({ x: st.x, y: st.y, angle: st.aimAngle, range, life: 0.16, maxLife: 0.16 });
        for (let i = this.zombies.length - 1; i >= 0; i--) {
          const z = this.zombies[i];
          const dx = z.x - st.x;
          const dy = z.y - st.y;
          const d = Math.hypot(dx, dy);
          if (d > range) continue;
          const diffAng = Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - st.aimAngle), Math.cos(Math.atan2(dy, dx) - st.aimAngle)));
          if (diffAng <= 0.45) {
            z.burnTimer = Math.max(z.burnTimer, 3.2);
            this.damageZombie(z, dps * 0.22);
          }
        }
        if (st.branch === 'A' && Math.random() < 0.35) {
          this.firePatches.push({ x: target.x, y: target.y, radius: 44, dps: 28, life: 5.5 });
        }
        this.sfx.playFlameWhoosh();
      } else if (st.kind === 'rail_turret') {
        if (this.state.batteryKwh < 0.35) continue;
        this.state.batteryKwh = Math.max(0, this.state.batteryKwh - 0.35);
        st.cooldown = st.tier >= 2 ? 1.15 : 1.35;
        st.recoil = 7;

        const dirX = Math.cos(st.aimAngle);
        const dirY = Math.sin(st.aimAngle);
        const endX = st.x + dirX * range;
        const endY = st.y + dirY * range;
        const maxPierce = st.branch === 'A' ? 8 : 4;
        const dmg = 145 * Math.pow(1.32, st.tier - 1) * (st.branch === 'A' ? 1.4 : 1.0) * this.state.perkDamageMult * frozenMult;

        const hits: { z: ZombieEntity; proj: number }[] = [];
        for (const z of this.zombies) {
          const rx = z.x - st.x;
          const ry = z.y - st.y;
          const proj = rx * dirX + ry * dirY;
          if (proj < 0 || proj > range) continue;
          const perp = Math.abs(rx * -dirY + ry * dirX);
          if (perp <= z.radius + 14) hits.push({ z, proj });
        }
        hits.sort((a, b) => a.proj - b.proj);
        for (let hi = 0; hi < Math.min(maxPierce, hits.length); hi++) {
          const hz = hits[hi].z;
          if (st.branch === 'B') hz.stunTimer = Math.max(hz.stunTimer, 1.8);
          this.damageZombie(hz, dmg);
        }

        this.beams.push({ x1: st.x, y1: st.y, x2: endX, y2: endY, color: '#c084fc', width: 5, life: 0.24, maxLife: 0.24 });
        this.sfx.playRailgunCrack();
      } else {
        // Auto-Rifle Turret
        const baseInterval = Math.max(0.1, 0.32 - (st.tier - 1) * 0.05);
        st.cooldown = st.branch === 'A' ? baseInterval * 0.58 : baseInterval;
        st.recoil = 4;
        const dmg = 26 * Math.pow(1.38, st.tier - 1) * (st.branch === 'B' ? 1.65 : 1.0) * this.state.perkDamageMult * frozenMult;
        const spd = 920;
        this.projectiles.push({
          x: st.x + Math.cos(st.aimAngle) * 22,
          y: st.y + Math.sin(st.aimAngle) * 22,
          vx: Math.cos(st.aimAngle) * spd,
          vy: Math.sin(st.aimAngle) * spd,
          damage: dmg,
          color: st.tier >= 3 ? '#fbbf24' : '#34d399',
          radius: 3.4,
          life: 0.65,
          pierceLeft: st.branch === 'B' ? 2 : 1,
          fromPlayer: false,
          knockback: 45,
          slowSec: 0,
        });
        this.sfx.playRifleShot(st.tier);
      }
    }

    return firingCount;
  }

  private updateEconomy(dt: number, activeTurrets: number): void {
    const scen = this.state.getScenario();
    const flare = this.state.activeEvent === 'solar_flare' ? 1.45 : 1.0;
    const empSol = this.state.activeEvent === 'emp_storm' ? 0.8 : 1.0;
    this.state.currentSolarKw = Number(
      (this.state.solarPeakKw * this.state.sunFactor * scen.solarMult * flare * empSol).toFixed(1)
    );

    const turretStandbyKw = this.state.turretCount * 0.75 + activeTurrets * 0.45;
    const minerKw = this.state.isBlackout ? 0 : this.state.minerMaxKw * this.state.minerThrottle;
    this.state.currentLoadKw = Number((1.2 + turretStandbyKw + minerKw).toFixed(1));
    this.state.netKw = Number((this.state.currentSolarKw - this.state.currentLoadKw).toFixed(1));

    const kwhDelta = (this.state.netKw * dt) / 14;
    this.state.batteryKwh = Math.max(0, Math.min(this.state.batteryMaxKwh, this.state.batteryKwh + kwhDelta));

    if (this.state.batteryKwh <= 0.05 && this.state.netKw < 0) {
      if (!this.state.isBlackout) {
        this.state.isBlackout = true;
        this.sfx.playDryClick();
        this.state.addLog('🔌 BLACKOUT! Battery depleted — throttle ASIC miners or place Solar!', 'warn');
      }
    } else if (this.state.isBlackout && this.state.batteryKwh >= 3.5) {
      this.state.isBlackout = false;
      this.state.addLog('⚡ Grid power restored!', 'energy');
    }

    const activeMining = this.state.isBlackout ? 0 : this.state.minerThrottle;
    this.state.effectiveHashrateTHs = Math.round(this.state.baseHashrateTHs * activeMining);
    const btcMult = scen.btcMult * this.state.perkBtcMult * (this.state.activeEvent === 'solar_flare' ? 1.25 : 1.0);
    this.state.btcPerSecond = Number(((this.state.effectiveHashrateTHs / 48000) * btcMult).toFixed(5));
    const mined = this.state.btcPerSecond * dt;
    this.state.btcBalance += mined;
    this.state.totalBtcMined += mined;
  }

  private updateFirePatches(dt: number): void {
    for (let i = this.firePatches.length - 1; i >= 0; i--) {
      const fp = this.firePatches[i];
      fp.life -= dt;
      if (fp.life <= 0) {
        this.firePatches.splice(i, 1);
        continue;
      }
      for (let zi = this.zombies.length - 1; zi >= 0; zi--) {
        const z = this.zombies[zi];
        if (Math.hypot(z.x - fp.x, z.y - fp.y) <= fp.radius + z.radius) {
          this.damageZombie(z, fp.dps * dt);
        }
      }
      if (fp.isAcid && this.player.invulnTimer <= 0) {
        if (Math.hypot(this.player.x - fp.x, this.player.y - fp.y) <= fp.radius + this.player.radius) {
          this.damagePlayer(14 * dt);
        }
      }
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.life <= 0 || p.x < 0 || p.x > WORLD_W || p.y < 0 || p.y > WORLD_H) {
        this.projectiles.splice(i, 1);
        continue;
      }

      const col = (p.x / TILE_SIZE) | 0;
      const row = (p.y / TILE_SIZE) | 0;
      if (inBounds(col, row) && this.map.tiles[tileIdx(col, row)] === 'wall_ruin') {
        this.spawnParticles(p.x, p.y, '#94a3b8', 3, 60);
        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.isAcid) {
        // Enemy acid glob
        if (Math.hypot(this.player.x - p.x, this.player.y - p.y) <= this.player.radius + p.radius + 4) {
          this.damagePlayer(p.damage);
          this.firePatches.push({ x: p.x, y: p.y, radius: 34, dps: 10, life: 4.0, isAcid: true });
          this.projectiles.splice(i, 1);
        } else if (Math.hypot(CORE_X - p.x, CORE_Y - p.y) <= 58) {
          this.damageCore(p.damage);
          this.projectiles.splice(i, 1);
        }
        continue;
      }

      // Check explosive fuel barrels!
      let hitBarrel = false;
      for (const b of this.map.barrels) {
        if (!b.alive) continue;
        if (Math.hypot(b.x - p.x, b.y - p.y) <= 22) {
          b.hp -= p.damage;
          hitBarrel = true;
          if (b.hp <= 0) this.detonateBarrel(b);
          break;
        }
      }
      if (hitBarrel) {
        this.projectiles.splice(i, 1);
        continue;
      }

      // Hit zombies
      let consumed = false;
      for (let zi = this.zombies.length - 1; zi >= 0; zi--) {
        const z = this.zombies[zi];
        if (p.hitIds?.has(z.id)) continue;
        if (Math.hypot(z.x - p.x, z.y - p.y) <= z.radius + p.radius + 3) {
          p.hitIds?.add(z.id);
          const dLen = Math.hypot(p.vx, p.vy) || 1;
          z.vx += (p.vx / dLen) * p.knockback;
          z.vy += (p.vy / dLen) * p.knockback;
          if (p.slowSec > 0) z.slowTimer = Math.max(z.slowTimer, p.slowSec);
          this.damageZombie(z, p.damage);
          p.pierceLeft--;
          if (p.pierceLeft <= 0) {
            consumed = true;
            break;
          }
        }
      }
      if (consumed) this.projectiles.splice(i, 1);
    }
  }

  public detonateBarrel(b: { x: number; y: number; alive: boolean }): void {
    b.alive = false;
    this.triggerExplosion(b.x, b.y, 175, 290 * this.state.perkDamageMult, '#f97316');
    this.firePatches.push({ x: b.x, y: b.y, radius: 60, dps: 25, life: 6.0 });
    this.floatingTexts.push({ x: b.x, y: b.y - 18, text: '💥 BARREL BLAST!', color: '#fbbf24', life: 1.3, bold: true });
  }

  private triggerExplosion(x: number, y: number, radius: number, dmg: number, color: string): void {
    this.explosions.push({ x, y, radius: 14, maxRadius: radius, color, life: 0.4, maxLife: 0.4 });
    this.pendingDecals.push({ type: 'scorch', x, y, radius: radius * 0.45, angle: 0 });
    this.spawnParticles(x, y, color, 20, 190);
    this.cam.shake = Math.max(this.cam.shake, 11);
    this.sfx.playExplosion();

    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const z = this.zombies[i];
      const d = Math.hypot(z.x - x, z.y - y);
      if (d <= radius) {
        const falloff = Math.max(0.45, 1 - d / (radius * 1.25));
        z.burnTimer = Math.max(z.burnTimer, 3.0);
        this.damageZombie(z, dmg * falloff);
      }
    }
  }

  private updateZombies(dt: number): void {
    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const z = this.zombies[i];
      z.hitFlash = Math.max(0, z.hitFlash - dt);
      z.attackCd = Math.max(0, z.attackCd - dt);
      z.specialCd = Math.max(0, z.specialCd - dt);
      z.slowTimer = Math.max(0, z.slowTimer - dt);
      z.stunTimer = Math.max(0, z.stunTimer - dt);
      z.vx *= Math.pow(0.05, dt);
      z.vy *= Math.pow(0.05, dt);

      if (z.burnTimer > 0) {
        z.burnTimer -= dt;
        this.damageZombie(z, 26 * dt);
        if (z.hp <= 0) continue;
      }

      if (z.kind === 'boss' && z.bossPhase === 1 && z.hp <= z.maxHp * 0.5) {
        z.bossPhase = 2;
        z.speed *= 1.28;
        this.floatingTexts.push({ x: z.x, y: z.y - 30, text: '💢 BOSS ENRAGED!', color: '#ef4444', life: 1.6, bold: true });
        for (let k = 0; k < 4; k++) {
          const ang = (k / 4) * Math.PI * 2;
          this.spawnZombie('runner', z.x + Math.cos(ang) * 48, z.y + Math.sin(ang) * 48);
        }
      }
      if (z.kind === 'boss' && this.state.activeBoss) {
        this.state.activeBoss.hp = Math.max(0, z.hp);
        this.state.activeBoss.phase = z.bossPhase;
      }

      if (z.stunTimer > 0) continue;

      // Ranged specials (Spitter / Necromancer)
      const distPlayer = Math.hypot(this.player.x - z.x, this.player.y - z.y);
      const distCore = Math.hypot(CORE_X - z.x, CORE_Y - z.y);

      if (z.kind === 'spitter' && z.specialCd <= 0 && (distPlayer < 410 || distCore < 410)) {
        z.specialCd = 3.2;
        const aimP = distPlayer < distCore;
        const tx = aimP ? this.player.x : CORE_X;
        const ty = aimP ? this.player.y : CORE_Y;
        const ang = Math.atan2(ty - z.y, tx - z.x);
        this.projectiles.push({
          x: z.x,
          y: z.y,
          vx: Math.cos(ang) * 380,
          vy: Math.sin(ang) * 380,
          damage: 16,
          color: '#4ade80',
          radius: 6,
          life: 1.15,
          pierceLeft: 1,
          fromPlayer: false,
          knockback: 0,
          slowSec: 0,
          isAcid: true,
        });
      } else if (z.kind === 'necro' && z.specialCd <= 0 && distCore < 560) {
        z.specialCd = 6.0;
        this.sfx.playNecroChant();
        this.explosions.push({ x: z.x, y: z.y, radius: 10, maxRadius: 110, color: '#a855f7', life: 0.45, maxLife: 0.45 });
        if (this.zombies.length < 95) {
          this.spawnZombie('walker', z.x + 28, z.y - 24);
          this.spawnZombie('walker', z.x - 28, z.y + 24);
        }
        this.floatingTexts.push({ x: z.x, y: z.y - 20, text: '💀 NECRO RAISE!', color: '#c084fc', life: 1.2, bold: true });
      }

      // Movement vector: Runners & nearby zombies chase Commander if close, else FlowField to Core
      let dirX = 0;
      let dirY = 0;
      if (this.state.playerRespawnTimer <= 0 && ((z.kind === 'runner' && distPlayer < 360) || distPlayer < 190)) {
        dirX = (this.player.x - z.x) / (distPlayer || 1);
        dirY = (this.player.y - z.y) / (distPlayer || 1);
      } else {
        const flow = this.flowField.sampleDir(z.x, z.y);
        dirX = flow.dx;
        dirY = flow.dy;
      }

      const moveMult = z.slowTimer > 0 ? 0.45 : 1.0;
      const step = z.speed * moveMult * dt;
      const nx = z.x + dirX * step + z.vx * dt;
      const ny = z.y + dirY * step + z.vy * dt;

      z.angle = Math.atan2(dirY, dirX);
      z.walkPhase += dt * 9 * moveMult;

      // Check proximity mines & blocking player structures
      let blockedStruct: PlacedStructure | null = null;
      const col = Math.max(0, Math.min(GRID_COLS - 1, (nx / TILE_SIZE) | 0));
      const row = Math.max(0, Math.min(GRID_ROWS - 1, (ny / TILE_SIZE) | 0));
      const st = this.getStructureAtTile(col, row);
      if (st) {
        if (st.kind === 'mine') {
          this.detonateMine(st);
          continue;
        }
        if (st.kind !== 'solar') blockedStruct = st;
      }

      if (blockedStruct) {
        if (z.attackCd <= 0) {
          z.attackCd = 0.75;
          if (z.kind === 'sapper') {
            this.triggerExplosion(z.x, z.y, 130, 0, '#f97316');
            blockedStruct.hp -= 180;
            this.damageZombie(z, z.maxHp + 10);
          } else {
            blockedStruct.hp -= z.damage;
          }
          if (blockedStruct.hp <= 0) {
            this.destroyStructure(blockedStruct);
          }
        }
      } else if (distCore <= 68) {
        if (z.attackCd <= 0) {
          z.attackCd = 0.85;
          this.damageCore(z.kind === 'sapper' ? 110 : z.damage);
          if (z.kind === 'sapper') {
            this.damageZombie(z, z.maxHp + 10);
          }
        }
      } else {
        this.moveCircleWithCollisions(z, nx - z.x, ny - z.y, true);
      }

      // Melee strike against Commander
      if (this.state.playerRespawnTimer <= 0 && distPlayer <= this.player.radius + z.radius + 6 && z.attackCd <= 0) {
        z.attackCd = 0.8;
        this.damagePlayer(z.damage);
      }
    }
  }

  private detonateMine(st: PlacedStructure): void {
    const idx = this.structures.indexOf(st);
    if (idx !== -1) this.structures.splice(idx, 1);
    this.triggerExplosion(st.x, st.y, 160, 230 * this.state.perkDamageMult, '#ef4444');
    this.recalcGridStats();
  }

  private destroyStructure(st: PlacedStructure): void {
    const idx = this.structures.indexOf(st);
    if (idx === -1) return;
    this.structures.splice(idx, 1);
    if (this.state.selectedStructureId === st.id) this.state.selectedStructureId = null;
    this.spawnParticles(st.x, st.y, '#94a3b8', 14, 130);
    this.sfx.playExplosion();
    this.rebuildFlowField();
    this.recalcGridStats();
    this.state.addLog(`💥 ${this.state.getBuildItem(st.kind).shortLabel} destroyed!`, 'warn');
  }

  public damageZombie(z: ZombieEntity, dmg: number): void {
    if (z.hp <= 0) return;
    z.hp -= dmg;
    z.hitFlash = 0.08;
    if (z.hp > 0) return;

    const idx = this.zombies.indexOf(z);
    if (idx !== -1) this.zombies.splice(idx, 1);

    this.pendingDecals.push({
      type: 'blood',
      x: z.x,
      y: z.y,
      radius: z.kind === 'boss' ? 32 : 16,
      angle: Math.random() * Math.PI * 2,
    });
    this.spawnParticles(z.x, z.y, z.kind === 'spitter' ? '#4ade80' : '#dc2626', z.kind === 'boss' ? 24 : 9, 130);

    if (z.kind === 'boss') {
      this.state.activeBoss = null;
      this.triggerExplosion(z.x, z.y, 160, 0, '#f97316');
      this.floatingTexts.push({ x: z.x, y: z.y - 24, text: '👑 BOSS SLAIN!', color: '#fbbf24', life: 1.6, bold: true });
    } else if (z.kind === 'sapper') {
      this.triggerExplosion(z.x, z.y, 115, 90, '#fb923c');
    }

    const bountyMult = this.state.perkBtcMult * (this.state.activeEvent === 'swarm_frenzy' ? 1.5 : 1.0);
    const btcGain = Number((z.btcReward * bountyMult).toFixed(4));
    this.state.zombiesKilled++;
    this.state.btcBalance += btcGain;
    this.state.totalBtcMined += btcGain;
    this.state.registerKill(z.scoreValue);
    this.sfx.playZombieKill();

    // Physical Loot Drops (magnetic pickup!)
    if (z.kind === 'boss' || Math.random() < 0.24) {
      const ammoDrop = Math.random() < 0.45;
      this.lootDrops.push({
        x: z.x,
        y: z.y,
        kind: ammoDrop ? 'ammo' : 'btc',
        amount: ammoDrop ? 35 : Number((btcGain * 1.6).toFixed(4)),
        life: 16,
      });
    }
  }

  private damagePlayer(dmg: number): void {
    if (this.player.invulnTimer > 0 || this.state.playerRespawnTimer > 0) return;
    this.shieldRegenDelay = 3.5;
    let rem = dmg;
    if (this.state.playerShield > 0) {
      const absorbed = Math.min(this.state.playerShield, rem);
      this.state.playerShield -= absorbed;
      rem -= absorbed;
    }
    this.state.playerHp = Math.max(0, this.state.playerHp - rem);
    if (this.state.playerHp <= 0) {
      this.state.playerRespawnTimer = 6.0;
      this.spawnParticles(this.player.x, this.player.y, '#ef4444', 18, 150);
      this.state.addLog('💀 Commander downed! Respawning at Core in 6s — turrets hold the line!', 'warn');
    }
  }

  private damageCore(dmg: number): void {
    this.state.coreHp = Math.max(0, this.state.coreHp - dmg);
    this.cam.shake = Math.max(this.cam.shake, 5);
    if (this.state.coreHp <= 0) {
      this.state.phase = 'gameover';
      this.state.activeBoss = null;
      this.state.saveHighScores(true);
      this.sfx.playNecroChant();
    }
  }

  private updateLootAndCrates(dt: number): void {
    for (let i = this.lootDrops.length - 1; i >= 0; i--) {
      const l = this.lootDrops[i];
      l.life -= dt;
      if (l.life <= 0) {
        this.lootDrops.splice(i, 1);
        continue;
      }
      if (this.state.playerRespawnTimer > 0) continue;
      const d = Math.hypot(this.player.x - l.x, this.player.y - l.y);
      if (d < 150) {
        const pull = 340 * dt;
        l.x += ((this.player.x - l.x) / (d || 1)) * pull;
        l.y += ((this.player.y - l.y) / (d || 1)) * pull;
      }
      if (d < 26) {
        if (l.kind === 'ammo') {
          this.state.ammo += l.amount;
          this.floatingTexts.push({ x: l.x, y: l.y - 12, text: `+${l.amount} AMMO`, color: '#38bdf8', life: 0.9, bold: false });
        } else {
          this.state.btcBalance += l.amount;
          this.state.totalBtcMined += l.amount;
          this.floatingTexts.push({ x: l.x, y: l.y - 12, text: `+₿${l.amount.toFixed(4)}`, color: '#fbbf24', life: 0.9, bold: false });
        }
        this.sfx.playCratePickup();
        this.lootDrops.splice(i, 1);
      }
    }

    if (this.supplyCrate) {
      this.supplyCrate.life -= dt;
      if (this.supplyCrate.life <= 0) {
        this.supplyCrate = null;
      } else if (
        this.state.playerRespawnTimer <= 0 &&
        Math.hypot(this.player.x - this.supplyCrate.x, this.player.y - this.supplyCrate.y) <= 36
      ) {
        const rw = this.supplyCrate.reward;
        if (rw === 'ammo') {
          this.state.ammo += 320;
          this.floatingTexts.push({ x: this.player.x, y: this.player.y - 20, text: '📦 +320 AMMO!', color: '#38bdf8', life: 1.4, bold: true });
        } else if (rw === 'btc') {
          this.state.btcBalance += 0.03;
          this.state.totalBtcMined += 0.03;
          this.floatingTexts.push({ x: this.player.x, y: this.player.y - 20, text: '📦 +₿0.030!', color: '#fbbf24', life: 1.4, bold: true });
        } else {
          this.state.batteryKwh = Math.min(this.state.batteryMaxKwh, this.state.batteryKwh + 30);
          this.floatingTexts.push({ x: this.player.x, y: this.player.y - 20, text: '🔋 +30 kWh!', color: '#34d399', life: 1.4, bold: true });
        }
        this.sfx.playCratePickup();
        this.supplyCrate = null;
      }
    }
  }

  private onWaveCleared(): void {
    const prevSector = this.state.getScenario().sectorNumber;
    this.state.phase = 'prep';
    this.state.prepTimer = 26;
    this.state.sunFactor = 1.0;
    this.state.activeEvent = 'none';
    this.state.activeBoss = null;

    const bonusBtc = Number((0.02 + this.state.round * 0.005).toFixed(4));
    this.state.btcBalance += bonusBtc;
    this.state.totalBtcMined += bonusBtc;
    this.state.addScore(250 + this.state.round * 60);
    this.state.ammo += 120;
    this.state.playerHp = Math.min(this.state.playerMaxHp, this.state.playerHp + 60);

    const clearedSectorRound = this.state.getRoundInLevel() === GameState.ROUNDS_PER_LEVEL;
    this.state.round++;
    this.sfx.playTurretEvolve();
    this.state.addLog(`☀️ WAVE CLEARED! +₿${bonusBtc.toFixed(4)} & +120 Ammo. Prepare for Night ${this.state.round}!`, 'energy');

    const newScen = this.state.getScenario();
    if (newScen.sectorNumber !== prevSector) {
      this.initSector(newScen.id, newScen.sectorNumber);
    }

    if (clearedSectorRound) {
      this.state.pendingPerkChoice = true;
    }
  }

  private spawnParticles(x: number, y: number, color: string, count: number, maxSpeed: number): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length > 260) break;
      const a = Math.random() * Math.PI * 2;
      const s = Math.random() * maxSpeed;
      const life = 0.25 + Math.random() * 0.3;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        size: 2 + Math.random() * 3.5,
        color,
        life,
        maxLife: life,
      });
    }
  }

  private updateVFX(dt: number): void {
    for (let i = this.beams.length - 1; i >= 0; i--) {
      this.beams[i].life -= dt;
      if (this.beams[i].life <= 0) this.beams.splice(i, 1);
    }
    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const ex = this.explosions[i];
      ex.life -= dt;
      ex.radius = ex.maxRadius * (1 - ex.life / ex.maxLife);
      if (ex.life <= 0) this.explosions.splice(i, 1);
    }
    for (let i = this.flameCones.length - 1; i >= 0; i--) {
      this.flameCones[i].life -= dt;
      if (this.flameCones[i].life <= 0) this.flameCones.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.92;
      pt.vy *= 0.92;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y -= 26 * dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
    for (let i = this.dashGhosts.length - 1; i >= 0; i--) {
      this.dashGhosts[i].life -= dt;
      if (this.dashGhosts[i].life <= 0) this.dashGhosts.splice(i, 1);
    }
  }
}
