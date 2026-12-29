import { CampaignScoreSummary } from '../state/GameState';
import {
  getHardpointElevationBonus,
  isInRiverFord,
  isMountainBlocker,
  sampleTerrainHeight,
} from './RealTerrainData';
import {
  BARRICADE_COST,
  BARRICADE_MAX_HP,
  CABLE_F32_STRIDE,
  CABLE_MAX_HP,
  CABLE_REPAIR_COST,
  CABLE_REPAIR_SEC,
  CARGO_SLOTS,
  CS_EMP_ARC,
  CS_HEALTHY,
  CS_SEVERED,
  CS_STRAINED,
  DAY_DURATION_SEC,
  DIFFICULTY_SPECS,
  DK_CITADEL_SUPPORT,
  DK_MOM_STRAFE,
  DK_RECON,
  DK_SUPPLY,
  DRONE_ETA_SEC,
  DRONE_F32_STRIDE,
  DT,
  E_MAX_TIERS,
  FX_BARREL_BLAST,
  FX_BREAKER_TRIP,
  FX_BTC_POPUP,
  FX_CABLE_SPARK,
  FX_DRONE_DROP,
  FX_EMP_ROAR,
  FX_EXPLOSION,
  FX_F32_STRIDE,
  FX_HIT_POPUP,
  FX_LASER_BEAM,
  FX_MINE_BLAST,
  FX_MUZZLE,
  FX_OVERDRIVE,
  FX_SNIPER_SHOT,
  FX_SURGE_HORN,
  FX_TESLA_ARC,
  FX_VAN_HIT,
  FX_ZOMBIE_DEATH,
  GS_DAY,
  GS_DEFEAT,
  GS_DILEMMA,
  GS_NIGHT,
  GS_PACKUP,
  GS_ROADTRIP,
  GS_TITLE,
  GS_VICTORY,
  HUD_SNAPSHOT_LEN,
  H_GEN,
  MANUAL_FIRE_AMMO,
  MANUAL_FIRE_CD,
  MANUAL_FIRE_DMG,
  MAP_SPECS,
  MARKET_SKUS,
  MAX_CABLES,
  MAX_DRONES,
  MAX_FX_EVENTS,
  MAX_PROJECTILES,
  MAX_TURRETS,
  MAX_ZOMBIES,
  MINE_COST,
  M_DRAW,
  M_HASH,
  PK_ACID,
  PK_BONE_POD,
  PK_BULLET,
  PK_CRYO,
  PK_FLAK,
  PK_SHELL,
  PK_STRAFE,
  PROJ_F32_STRIDE,
  RECON_COST_BU,
  RIG_MULT,
  SOLAR_BASE,
  TS_BROWNOUT,
  TS_CABLE_SEVERED,
  TS_EMP_STALLED,
  TS_FIRING,
  TS_ONLINE,
  TS_RELAY_BUFFED,
  TURRET_F32_STRIDE,
  TURRET_SPECS,
  TURRET_U32_STRIDE,
  VAN_UPGRADE_COSTS,
  ZOMBIE_F32_STRIDE,
  ZOMBIE_SPECS,
  ZOMBIE_U32_STRIDE,
  ZS_ARMOR_CRACKED,
  ZS_BURNING,
  ZS_ELITE,
  ZS_HOWLER_BUFFED,
  ZS_SLOWED,
  ZS_STEALTHED,
  ZS_STUNNED,
  ZS_UV_MARKED,
} from './SpecData';

class SeededRng {
  private s: number;
  constructor(seed = 0x5f3759df) {
    this.s = seed >>> 0;
  }
  public nextF32(): number {
    let t = (this.s += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  public range(lo: number, hi: number): number {
    return lo + (hi - lo) * this.nextF32();
  }
}

interface ZombieRec {
  active: boolean;
  id: number;
  archetype: number; // 0..7, 8=Boss
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  walkPhase: number;
  hitFlash: number;
  laneIdx: number;
  wpIdx: number;
  attackCd: number;
  specialCd: number;
  stunTimer: number;
  slowTimer: number;
  burnTimer: number;
  burnDps: number;
  uvTimer: number;
  armorCrackTimer: number;
  howlerBuffTimer: number;
  bossPhase: number;
  isElite: boolean;
  laserRampHits: number;
  targetDroneIdx: number;
  targetCableHpIdx: number;
}

export interface RoadDefenseRec {
  id: number;
  kind: 0 | 1; // 0 = Barbed-Wire Barricade, 1 = Proximity Blast Mine
  x: number;
  y: number;
  z: number;
  rotY: number;
  hp: number;
  maxHp: number;
  armTimer: number;
  alive: boolean;
}

interface TurretRec {
  active: boolean;
  hpId: number;
  x: number;
  y: number;
  z: number;
  hpTier: 0 | 1 | 2;
  kind: number; // 0..5
  tier: 1 | 2 | 3;
  branch: 0 | 1 | 2; // 0=None, 1=A, 2=B
  hp: number;
  maxHp: number;
  totalInvested: number;
  yaw: number;
  pitch: number;
  recoil: number;
  fireCd: number;
  range: number;
  spinup: number;
  laserTargetId: number;
  laserRampSec: number;
  cableHp: number;
  cableSevered: boolean;
  cableRepairTimer: number;
  empStallTimer: number;
  firingVisual: number;
  relayBuffed: boolean;
  packed: boolean;
}

interface ProjRec {
  active: boolean;
  kind: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  damage: number;
  life: number;
  maxLife: number;
  aoe: number;
  isEnergy: boolean;
  armorPierce: number;
  applyBurn: number;
  applyStun: number;
  applyCryo: boolean;
  isCluster: boolean;
  targetX: number;
  targetZ: number;
}

interface DroneRec {
  active: boolean;
  kind: number;
  skuId: number;
  x: number;
  y: number;
  z: number;
  startX: number;
  startZ: number;
  endX: number;
  endZ: number;
  yaw: number;
  rotorPhase: number;
  hp: number;
  maxHp: number;
  elapsed: number;
  duration: number;
  strafeFireCd: number;
}

interface CryoPuddle {
  active: boolean;
  x: number;
  z: number;
  radius: number;
  life: number;
}

interface BarrelState {
  id: number;
  x: number;
  z: number;
  alive: boolean;
}

interface PackedItem {
  kind: number;
  tier: 1 | 2 | 3;
  branch: 0 | 1 | 2;
  invested: number;
}

interface MapSnapshot {
  mapIdx: number;
  btc: number;
  ammo: number;
  batteryBu: number;
  vanHp: number;
  vanMaxHp: number;
  solarTier: number;
  batteryTier: number;
  rigTier: number;
  cargoTier: number;
  kinTokens: number;
  engTokens: number;
  scarcity: number[];
  turrets: {
    hpId: number;
    kind: number;
    tier: 1 | 2 | 3;
    branch: 0 | 1 | 2;
    invested: number;
  }[];
  packedInventory: PackedItem[];
}

export class SimWorld {
  // Zero-Copy ABI Buffers (Section 7.2)
  public readonly zombieTransforms = new Float32Array(MAX_ZOMBIES * ZOMBIE_F32_STRIDE);
  public readonly zombieMeta = new Uint32Array(MAX_ZOMBIES * ZOMBIE_U32_STRIDE);
  public readonly turretTransforms = new Float32Array(MAX_TURRETS * TURRET_F32_STRIDE);
  public readonly turretMeta = new Uint32Array(MAX_TURRETS * TURRET_U32_STRIDE);
  public readonly projectileTransforms = new Float32Array(MAX_PROJECTILES * PROJ_F32_STRIDE);
  public readonly droneTransforms = new Float32Array(MAX_DRONES * DRONE_F32_STRIDE);
  public readonly cableSegments = new Float32Array(MAX_CABLES * CABLE_F32_STRIDE);
  public readonly fxEvents = new Float32Array(MAX_FX_EVENTS * FX_F32_STRIDE);
  public readonly hudSnapshot = new Float32Array(HUD_SNAPSHOT_LEN);

  public activeZombieCount = 0;
  public activeTurretCount = 0;
  public activeProjectileCount = 0;
  public activeDroneCount = 0;
  public activeCableCount = 0;
  public fxEventCount = 0;

  // Deterministic PRNG & Fixed Timestep Accumulator
  private rng = new SeededRng(0xc01207a);
  private accumulator = 0;
  private simTime = 0;
  private nextEntityId = 1;

  // Game Progression State
  public gameState = GS_TITLE;
  public mapIdx = 0;
  public waveIdx = 1; // 1-based within current map
  public dayTimer = 0;
  public roadTripTimer = 0;
  public phaseClockNorm = 0;
  public pendingDilemmaIdx = 0;
  public victorySlowMo = 0;

  // Economy & Van Systems
  public btc = 280;
  public btcFrac = 0;
  public btcPerSec = 0;
  public totalBtcMined = 0;
  public totalKwhHarvested = 0;
  public ammo = 320;
  public batteryBu = 960;
  public batteryMaxBu = 1200;
  public bonusMaxBu = 0;
  public solarKw = 0;
  public drainKw = 0;
  public vanHp = 600;
  public vanMaxHp = 600;

  public solarTier = 1; // 1..4
  public batteryTier = 1;
  public rigTier = 1;
  public cargoTier = 1;

  public minerMode = 1; // 0=Off,1=Eco,2=Full,3=Overclock
  public lightSlider = 0.9;
  public defensePriority = true;
  public minerHeat = 0;
  public heatFloor = 0;
  public brownout = false;
  public brownoutsTriggered = 0;
  public minerOfflineTimer = 0;
  public energyTurretStun = 0;

  // Market & Inventory
  public scarcity = [0, 0, 0, 0, 0];
  public kinTokens = 1;
  public engTokens = 0;
  public packedInventory: PackedItem[] = [];
  public extraCellStock = 0;
  public dronesSaved = 0;
  public dronesLost = 0;

  // Dilemma / Map Modifiers
  public permanentBtcMult = 1.0;
  public freeReconMap4 = false;
  public coolingMultMap5 = 1.0;
  public map6SolarBoost = false;
  public map7EnergyDmgBoost = false;
  public map8BarrelDouble = false;
  public map8MomCdCut = false;
  public map9Tier3Discount = false;
  public map9FastDrone = false;
  public bonusChassisMap10 = false;
  public extraSprintersNextNight = 0;
  public extraSpitterPerWave = 0;

  // Abilities & Lure
  public abilityCdDad = 0;
  public abilityCdMom = 0;
  public abilityCdKids = 0;
  public kidsTurboTimer = 0;
  public decoyTimer = 0;
  public decoyX = 0;
  public decoyZ = 0;

  // Wave Intel, Difficulty & Active Combat Systems
  public difficulty: 0 | 1 | 2 = 1; // Default: HARDCORE for real AAA tension!
  public reconRevealed = false;
  public waveSpawnQueue: number[] = [];
  public waveInitialTotal = 1;
  public spawnTimer = 0;
  public surgeTriggered = false;
  public surgeBannerTimer = 0;
  public map7LightningTimer = 22.0;
  public bossSupportDroneTimer = 18.0;
  public totalKills = 0;
  public score = 0;

  // Manual Roof Marksman, Priority Focus, Combo & Overdrive
  public manualFireCd = 0;
  public priorityZombieId = -1;
  public lastManualYaw = 0;
  public comboCount = 0;
  public comboDecayTimer = 0;
  public overdrivePct = 0;
  public overdriveTimer = 0;
  public roadDefenses: RoadDefenseRec[] = [];
  private nextRoadDefId = 1;

  // Pools
  private zombies: ZombieRec[] = [];
  private turrets: TurretRec[] = [];
  private projectiles: ProjRec[] = [];
  private drones: DroneRec[] = [];
  private cryoPuddles: CryoPuddle[] = [];
  public barrels: BarrelState[] = [];
  private preMapSnapshot: MapSnapshot | null = null;

  constructor(seed = 0xc01207a) {
    this.rng = new SeededRng(seed);
    for (let i = 0; i < MAX_ZOMBIES; i++) {
      this.zombies.push({
        active: false, id: 0, archetype: 0, x: 0, y: 0, z: 0, yaw: 0, hp: 0, maxHp: 1,
        walkPhase: 0, hitFlash: 0, laneIdx: 0, wpIdx: 0, attackCd: 0, specialCd: 0,
        stunTimer: 0, slowTimer: 0, burnTimer: 0, burnDps: 0, uvTimer: 0,
        armorCrackTimer: 0, howlerBuffTimer: 0, bossPhase: 0, isElite: false, laserRampHits: 0,
        targetDroneIdx: -1, targetCableHpIdx: -1,
      });
    }
    for (let i = 0; i < MAX_TURRETS; i++) {
      this.turrets.push({
        active: false, hpId: 0, x: 0, y: 0, z: 0, hpTier: 0, kind: 0, tier: 1, branch: 0,
        hp: 0, maxHp: 1, totalInvested: 0, yaw: 0, pitch: 0, recoil: 0, fireCd: 0, range: 10,
        spinup: 0, laserTargetId: -1, laserRampSec: 0, cableHp: CABLE_MAX_HP, cableSevered: false,
        cableRepairTimer: 0, empStallTimer: 0, firingVisual: 0, relayBuffed: false, packed: false,
      });
    }
    for (let i = 0; i < MAX_PROJECTILES; i++) {
      this.projectiles.push({
        active: false, kind: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, damage: 0,
        life: 0, maxLife: 1, aoe: 0, isEnergy: false, armorPierce: 0, applyBurn: 0,
        applyStun: 0, applyCryo: false, isCluster: false, targetX: 0, targetZ: 0,
      });
    }
    for (let i = 0; i < MAX_DRONES; i++) {
      this.drones.push({
        active: false, kind: 0, skuId: 0, x: 0, y: 8, z: 0, startX: 36, startZ: 0,
        endX: 0, endZ: 0, yaw: 0, rotorPhase: 0, hp: 100, maxHp: 100, elapsed: 0,
        duration: 10, strafeFireCd: 0,
      });
    }
    for (let i = 0; i < 16; i++) {
      this.cryoPuddles.push({ active: false, x: 0, z: 0, radius: 3.6, life: 0 });
    }
    this.loadMap(0, true);
    this.gameState = GS_TITLE;
    this.syncBuffers();
  }

  public setDifficulty(diff: number): void {
    this.difficulty = Math.max(0, Math.min(2, Math.round(diff))) as 0 | 1 | 2;
  }

  public startCampaign(): void {
    this.btc = 225;
    this.btcFrac = 0;
    this.totalBtcMined = 0;
    this.totalKwhHarvested = 0;
    this.ammo = 230;
    this.solarTier = 1;
    this.batteryTier = 1;
    this.rigTier = 1;
    this.cargoTier = 1;
    this.bonusMaxBu = 0;
    this.batteryMaxBu = E_MAX_TIERS[0];
    this.batteryBu = 840;
    this.vanMaxHp = 550;
    this.vanHp = 550;
    this.minerMode = 1;
    this.lightSlider = 0.9;
    this.defensePriority = true;
    this.minerHeat = 0;
    this.heatFloor = 0;
    this.brownout = false;
    this.brownoutsTriggered = 0;
    this.scarcity = [0, 0, 0, 0, 0];
    this.kinTokens = 1;
    this.engTokens = 0;
    this.packedInventory = [];
    this.dronesSaved = 0;
    this.dronesLost = 0;
    this.totalKills = 0;
    this.score = 0;
    this.comboCount = 0;
    this.comboDecayTimer = 0;
    this.overdrivePct = 0;
    this.overdriveTimer = 0;
    this.priorityZombieId = -1;
    this.manualFireCd = 0;
    this.roadDefenses = [];
    this.permanentBtcMult = 1.0;
    this.freeReconMap4 = false;
    this.coolingMultMap5 = 1.0;
    this.map6SolarBoost = false;
    this.map7EnergyDmgBoost = false;
    this.map8BarrelDouble = false;
    this.map8MomCdCut = false;
    this.map9Tier3Discount = false;
    this.map9FastDrone = false;
    this.bonusChassisMap10 = false;
    this.extraSprintersNextNight = 0;
    this.extraSpitterPerWave = 0;
    this.loadMap(0, true);
    this.saveSnapshot();
  }

  public cmdJumpToMap(mapIdx: number): void {
    const idx = Math.max(0, Math.min(9, mapIdx));
    this.solarTier = Math.min(4, 1 + Math.floor(idx / 3));
    this.batteryTier = Math.min(4, 1 + Math.floor(idx / 3));
    this.rigTier = Math.min(4, 1 + Math.floor(idx / 3));
    this.cargoTier = Math.min(4, 1 + Math.floor(idx / 3));
    this.batteryMaxBu = E_MAX_TIERS[this.batteryTier - 1] + this.bonusMaxBu;
    this.batteryBu = this.batteryMaxBu * 0.78;
    this.vanMaxHp = 550 + idx * 50;
    this.vanHp = this.vanMaxHp;
    this.btc = 270 + idx * 75;
    this.ammo = 280 + idx * 70;
    this.minerHeat = 0;
    this.comboCount = 0;
    this.overdrivePct = 0;
    this.overdriveTimer = 0;
    this.roadDefenses = [];
    this.kinTokens = 1;
    this.engTokens = idx >= 2 ? 1 : 0;
    this.scarcity = [0, 0, 0, 0, 0];
    this.loadMap(idx, true);
    this.saveSnapshot();
  }

  private saveSnapshot(): void {
    this.preMapSnapshot = {
      mapIdx: this.mapIdx,
      btc: this.btc,
      ammo: this.ammo,
      batteryBu: this.batteryBu,
      vanHp: this.vanHp,
      vanMaxHp: this.vanMaxHp,
      solarTier: this.solarTier,
      batteryTier: this.batteryTier,
      rigTier: this.rigTier,
      cargoTier: this.cargoTier,
      kinTokens: this.kinTokens,
      engTokens: this.engTokens,
      scarcity: [...this.scarcity],
      turrets: this.turrets
        .filter((t) => t.active)
        .map((t) => ({ hpId: t.hpId, kind: t.kind, tier: t.tier, branch: t.branch, invested: t.totalInvested })),
      packedInventory: this.packedInventory.map((p) => ({ ...p })),
    };
  }

  public retryCurrentMap(): void {
    if (!this.preMapSnapshot) {
      this.loadMap(this.mapIdx, true);
      return;
    }
    const s = this.preMapSnapshot;
    this.btc = s.btc;
    this.ammo = s.ammo;
    this.batteryBu = s.batteryBu;
    this.vanHp = s.vanHp;
    this.vanMaxHp = s.vanMaxHp;
    this.solarTier = s.solarTier;
    this.batteryTier = s.batteryTier;
    this.rigTier = s.rigTier;
    this.cargoTier = s.cargoTier;
    this.kinTokens = s.kinTokens;
    this.engTokens = s.engTokens;
    this.scarcity = [...s.scarcity];
    this.packedInventory = s.packedInventory.map((p) => ({ ...p }));
    this.loadMap(s.mapIdx, false);
    for (const t of s.turrets) {
      this.spawnTurretInternal(t.hpId, t.kind, t.tier, t.branch, t.invested);
    }
    this.syncBuffers();
  }

  private loadMap(idx: number, seedStarter: boolean): void {
    this.mapIdx = idx;
    this.waveIdx = 1;
    this.dayTimer = 9.0; // Start in crisp morning sun so initial kW reads positive!
    this.minerHeat = this.heatFloor;
    this.gameState = GS_DAY;
    this.reconRevealed = idx === 3 && this.freeReconMap4;
    this.abilityCdDad = 0;
    this.abilityCdMom = 0;
    this.abilityCdKids = 0;
    this.kidsTurboTimer = 0;
    this.decoyTimer = 0;
    this.minerOfflineTimer = 0;
    this.energyTurretStun = 0;
    this.brownout = false;
    this.map7LightningTimer = 22.0;
    this.bossSupportDroneTimer = 18.0;
    this.waveSpawnQueue = [];

    for (const z of this.zombies) z.active = false;
    for (const p of this.projectiles) p.active = false;
    for (const d of this.drones) d.active = false;
    for (const c of this.cryoPuddles) c.active = false;
    this.roadDefenses = [];
    this.priorityZombieId = -1;
    this.surgeTriggered = false;
    this.surgeBannerTimer = 0;

    const map = MAP_SPECS[idx];
    this.barrels = map.barrels.map((b) => ({ id: b.id, x: b.x, z: b.z, alive: true }));

    // Carry over chassis turrets intact; clear ground turrets if re-seeding
    const prevChassis: PackedItem[] = [];
    if (!seedStarter) {
      for (const t of this.turrets) t.active = false;
    } else {
      for (const t of this.turrets) {
        if (t.active && t.hpTier === 0) {
          prevChassis.push({ kind: t.kind, tier: t.tier, branch: t.branch, invested: t.totalInvested });
        }
        t.active = false;
      }
      // Deploy free starter turrets on Map 1 or carry-overs
      if (idx === 0) {
        this.spawnTurretInternal(0, 0, 1, 0, TURRET_SPECS[0].buildCost); // Chassis Gatling
        this.spawnTurretInternal(1, 5, 1, 0, TURRET_SPECS[5].buildCost); // Chassis Floodlight
      } else {
        // Restore chassis turrets
        prevChassis.forEach((p, ci) => {
          if (ci < map.chassisCount) {
            this.spawnTurretInternal(ci, p.kind, p.tier, p.branch, p.invested);
          }
        });
        // Auto-deploy packed cargo turrets onto first open inner hardpoints
        let hpCursor = map.chassisCount;
        while (this.packedInventory.length > 0 && hpCursor < map.hardpoints.length) {
          const item = this.packedInventory.shift()!;
          this.spawnTurretInternal(hpCursor++, item.kind, item.tier, item.branch, item.invested);
        }
        // If empty (e.g. direct map jump), populate balanced showcase squad
        if (this.turrets.every((t) => !t.active)) {
          this.spawnTurretInternal(0, 0, idx >= 5 ? 2 : 1, 0, 90);
          this.spawnTurretInternal(1, 4, idx >= 6 ? 2 : 1, 0, 140);
          if (map.chassisCount >= 3) this.spawnTurretInternal(2, 5, 1, 0, 80);
          if (map.hardpoints.length > map.chassisCount + 1) {
            this.spawnTurretInternal(map.chassisCount, 3, idx >= 7 ? 2 : 1, 0, 115);
            this.spawnTurretInternal(map.chassisCount + 1, 2, 1, 0, 135);
          }
        }
      }
    }

    this.batteryMaxBu = E_MAX_TIERS[this.batteryTier - 1] + this.bonusMaxBu;
    if (this.batteryBu > this.batteryMaxBu && idx !== 5) this.batteryBu = this.batteryMaxBu;
    this.buildWaveQueue();
  }

  private spawnTurretInternal(
    hpId: number,
    kind: number,
    tier: 1 | 2 | 3,
    branch: 0 | 1 | 2,
    invested: number
  ): boolean {
    const map = MAP_SPECS[this.mapIdx];
    const hpDef = map.hardpoints.find((h) => h.id === hpId);
    if (!hpDef) return false;
    const slot = this.turrets.find((t) => !t.active);
    if (!slot) return false;
    const spec = TURRET_SPECS[kind];
    const groundY = sampleTerrainHeight(this.mapIdx, hpDef.x, hpDef.z, map.lanes, map.vanX, map.vanZ);
    const vanGroundY = sampleTerrainHeight(this.mapIdx, map.vanX, map.vanZ, map.lanes, map.vanX, map.vanZ);
    const elevBonus = getHardpointElevationBonus(this.mapIdx, hpDef.x, hpDef.z, map.lanes, map.vanX, map.vanZ);
    const bonusRange = 1 + Math.min(0.24, (hpDef.rangeBonus || 0) + elevBonus);
    const maxHp = Math.round((spec.maxHp + (kind === 1 && branch === 2 ? 350 : 0)) * (tier >= 2 ? 1.25 : 1));
    slot.active = true;
    slot.hpId = hpId;
    slot.x = hpDef.x;
    slot.y = hpDef.tier === 0 ? vanGroundY + 2.45 : groundY;
    slot.z = hpDef.z;
    slot.hpTier = hpDef.tier;
    slot.kind = kind;
    slot.tier = tier;
    slot.branch = branch;
    slot.hp = maxHp;
    slot.maxHp = maxHp;
    slot.totalInvested = invested;
    slot.yaw = Math.atan2(hpDef.z - map.vanZ, hpDef.x - map.vanX);
    slot.pitch = 0;
    slot.recoil = 0;
    slot.fireCd = 0;
    slot.range = spec.range * (tier >= 2 ? 1.1 : 1.0) * bonusRange;
    if (kind === 0 && branch === 2) slot.range = 18.0 * bonusRange; // Sky-Sweep Flak
    slot.spinup = 0;
    slot.laserTargetId = -1;
    slot.laserRampSec = 0;
    slot.cableHp = CABLE_MAX_HP;
    slot.cableSevered = false;
    slot.cableRepairTimer = 0;
    slot.empStallTimer = 0;
    slot.firingVisual = 0;
    slot.relayBuffed = false;
    slot.packed = false;
    return true;
  }

  public getEffectiveMarketPrice(skuId: number): number {
    const sku = MARKET_SKUS[skuId];
    if (!sku) return 9999;
    const distanceSurcharge = 1.0 + 0.04 * (9 - this.mapIdx);
    const emergencyMult = this.gameState === GS_NIGHT ? 2.0 : 1.0;
    const scarcityMult = 1.0 + 0.12 * (this.scarcity[skuId] || 0);
    return Math.round(sku.basePrice * scarcityMult * distanceSurcharge * emergencyMult);
  }

  private emitFx(
    type: number,
    x: number,
    y: number,
    z: number,
    ax = 0,
    ay = 0,
    az = 0,
    color = 0
  ): void {
    if (this.fxEventCount >= MAX_FX_EVENTS) return;
    const base = this.fxEventCount * FX_F32_STRIDE;
    this.fxEvents[base + 0] = type;
    this.fxEvents[base + 1] = x;
    this.fxEvents[base + 2] = y;
    this.fxEvents[base + 3] = z;
    this.fxEvents[base + 4] = ax;
    this.fxEvents[base + 5] = ay;
    this.fxEvents[base + 6] = az;
    this.fxEvents[base + 7] = color;
    this.fxEventCount++;
  }

  public clearFxEvents(): void {
    this.fxEventCount = 0;
  }

  // --- JS -> SIM COMMANDS (Section 7.3) ---
  public cmdPlaceTurret(hardpointId: number, turretKind: number): number {
    if (this.gameState !== GS_DAY && this.gameState !== GS_NIGHT) return 1;
    const map = MAP_SPECS[this.mapIdx];
    const hpDef = map.hardpoints.find((h) => h.id === hardpointId);
    if (!hpDef) return 5;
    if (this.turrets.some((t) => t.active && t.hpId === hardpointId)) return 2;
    const spec = TURRET_SPECS[turretKind];
    if (!spec) return 3;

    let cost = spec.buildCost;
    let usedToken = false;
    if (spec.category === 'kinetic' && this.kinTokens > 0) {
      cost = Math.max(0, cost - 75);
      usedToken = true;
    } else if (spec.category === 'energy' && this.engTokens > 0) {
      cost = Math.max(0, cost - 85);
      usedToken = true;
    }
    if (this.btc < cost) return 4;
    if (usedToken) {
      if (spec.category === 'kinetic') this.kinTokens--;
      else this.engTokens--;
    }
    this.btc -= cost;
    // Record actual BTC spent so token-discounted turrets cannot create an infinite-BTC salvage loop!
    this.spawnTurretInternal(hardpointId, turretKind, 1, 0, cost);
    this.syncBuffers();
    return 0;
  }

  public cmdUpgradeTurret(hardpointId: number, branch: number): number {
    const t = this.turrets.find((x) => x.active && x.hpId === hardpointId);
    if (!t || t.tier >= 3) return 1;
    const spec = TURRET_SPECS[t.kind];
    let cost = 0;
    if (t.tier === 1) {
      cost = Math.round(spec.buildCost * 0.85);
      if (this.btc < cost) return 2;
      this.btc -= cost;
      t.tier = 2;
      t.totalInvested += cost;
      t.maxHp = Math.round(t.maxHp * 1.25);
      t.hp = t.maxHp;
      t.range *= 1.1;
    } else {
      if (branch !== 1 && branch !== 2) return 3;
      cost = Math.round(spec.buildCost * 1.45 * (this.mapIdx === 8 && this.map9Tier3Discount ? 0.8 : 1.0));
      if (this.btc < cost) return 2;
      this.btc -= cost;
      t.tier = 3;
      t.branch = branch as 1 | 2;
      t.totalInvested += cost;
      if (t.kind === 0 && branch === 2) {
        const map = MAP_SPECS[this.mapIdx];
        const hpDef = map.hardpoints.find((h) => h.id === t.hpId);
        const elevBonus = hpDef
          ? Math.min(0.24, (hpDef.rangeBonus || 0) + getHardpointElevationBonus(this.mapIdx, hpDef.x, hpDef.z, map.lanes, map.vanX, map.vanZ))
          : 0;
        t.range = 18.0 * (1 + elevBonus);
      }
      if (t.kind === 1 && branch === 2) {
        t.maxHp += 350;
        t.hp = t.maxHp;
      }
    }
    this.syncBuffers();
    return 0;
  }

  public cmdSellTurret(hardpointId: number): number {
    const t = this.turrets.find((x) => x.active && x.hpId === hardpointId);
    if (!t) return 1;
    const refund = Math.floor(t.totalInvested * 0.65);
    this.btc += refund;
    t.active = false;
    this.emitFx(FX_BTC_POPUP, t.x, 1.5, t.z, refund, 0, 0, 1);
    this.syncBuffers();
    return 0;
  }

  public cmdRepairCable(hardpointId: number): number {
    const t = this.turrets.find((x) => x.active && x.hpId === hardpointId);
    if (!t || !t.cableSevered) return 1;
    if (this.btc < CABLE_REPAIR_COST) return 2;
    this.btc -= CABLE_REPAIR_COST;
    t.cableRepairTimer = CABLE_REPAIR_SEC;
    return 0;
  }

  public cmdUpgradeVanSystem(systemId: number): number {
    const tier =
      systemId === 0 ? this.solarTier : systemId === 1 ? this.batteryTier : systemId === 2 ? this.rigTier : this.cargoTier;
    if (tier >= 4) return 1;
    const cost = VAN_UPGRADE_COSTS[tier];
    if (this.btc < cost) return 2;
    this.btc -= cost;
    if (systemId === 0) this.solarTier++;
    else if (systemId === 1) {
      this.batteryTier++;
      this.batteryMaxBu = E_MAX_TIERS[this.batteryTier - 1] + this.bonusMaxBu;
      this.batteryBu = Math.min(this.batteryMaxBu, this.batteryBu + 300);
    } else if (systemId === 2) this.rigTier++;
    else this.cargoTier++;
    this.syncBuffers();
    return 0;
  }

  public cmdSetPowerBus(minerMode: number, lightSlider: number, defPriority: boolean): void {
    this.minerMode = Math.max(0, Math.min(3, Math.round(minerMode)));
    this.lightSlider = Math.max(0.5, Math.min(1.0, lightSlider));
    this.defensePriority = Boolean(defPriority);
  }

  public cmdOrderDrone(skuId: number): number {
    if (skuId < 0 || skuId >= 5) return 1;
    const price = this.getEffectiveMarketPrice(skuId);
    if (this.btc < price) return 2;
    const d = this.drones.find((x) => !x.active);
    if (!d) return 3;
    this.btc -= price;
    this.scarcity[skuId] += 1.0;

    const map = MAP_SPECS[this.mapIdx];
    const eta = this.mapIdx === 8 && this.map9FastDrone ? 6.0 : DRONE_ETA_SEC[this.mapIdx];
    d.active = true;
    d.kind = DK_SUPPLY;
    d.skuId = skuId;
    d.startX = 36;
    d.startZ = this.rng.range(-8, 8);
    d.endX = map.vanX;
    d.endZ = map.vanZ;
    d.x = d.startX;
    d.y = 8.0;
    d.z = d.startZ;
    d.hp = 100;
    d.maxHp = 100;
    d.elapsed = 0;
    d.duration = eta;
    return 0;
  }

  public cmdLaunchRecon(): number {
    if (this.gameState !== GS_DAY || this.reconRevealed || this.batteryBu < RECON_COST_BU) return 1;
    this.batteryBu -= RECON_COST_BU;
    this.reconRevealed = true;
    const d = this.drones.find((x) => !x.active);
    if (d) {
      d.active = true;
      d.kind = DK_RECON;
      d.skuId = 0;
      d.startX = MAP_SPECS[this.mapIdx].vanX;
      d.startZ = MAP_SPECS[this.mapIdx].vanZ;
      d.endX = -24;
      d.endZ = 0;
      d.x = d.startX;
      d.y = 6.5;
      d.z = d.startZ;
      d.hp = 100;
      d.maxHp = 100;
      d.elapsed = 0;
      d.duration = 4.5;
    }
    return 0;
  }

  public cmdTriggerAbility(abilityId: number, x0: number, z0: number, x1: number, z1: number): number {
    const map = MAP_SPECS[this.mapIdx];
    if (abilityId === 0) {
      // Dad: Surge Repair (35s CD)
      if (this.abilityCdDad > 0) return 1;
      this.abilityCdDad = 35.0;
      this.vanHp = Math.min(this.vanMaxHp, this.vanHp + this.vanMaxHp * 0.25);
      for (const t of this.turrets) {
        if (!t.active) continue;
        if (Math.hypot(t.x - map.vanX, t.z - map.vanZ) <= 12.0) {
          t.hp = Math.min(t.maxHp, t.hp + t.maxHp * 0.25);
          t.cableSevered = false;
          t.cableHp = CABLE_MAX_HP;
          t.cableRepairTimer = 0;
          t.empStallTimer = 0;
        }
      }
      this.emitFx(FX_TESLA_ARC, map.vanX, 1.5, map.vanZ, map.vanX, 1.5, map.vanZ, 2);
      return 0;
    }
    if (abilityId === 1) {
      // Mom: Drone Strafe Run (40s CD)
      if (this.abilityCdMom > 0) return 1;
      this.abilityCdMom = this.mapIdx === 7 && this.map8MomCdCut ? 30.0 : 40.0;
      const d = this.drones.find((x) => !x.active);
      if (d) {
        d.active = true;
        d.kind = DK_MOM_STRAFE;
        d.startX = x0;
        d.startZ = z0;
        d.endX = x1;
        d.endZ = z1;
        d.x = x0;
        d.y = 7.0;
        d.z = z0;
        d.hp = 999;
        d.maxHp = 999;
        d.elapsed = 0;
        d.duration = 2.6;
        d.strafeFireCd = 0;
      }
      return 0;
    }
    if (abilityId === 2) {
      // Kids: Decoy Horn + ASIC Turbo (45s CD)
      if (this.abilityCdKids > 0) return 1;
      this.abilityCdKids = 45.0;
      this.decoyTimer = 5.0;
      this.decoyX = x0;
      this.decoyZ = z0;
      this.kidsTurboTimer = 8.0;
      this.emitFx(FX_EXPLOSION, x0, 0.5, z0, 0, 5.0, 0, 3);
      return 0;
    }
    return 2;
  }

  public cmdDetonateBarrel(barrelId: number): number {
    const b = this.barrels.find((x) => x.id === barrelId && x.alive);
    if (!b) return 1;
    b.alive = false;
    const map = MAP_SPECS[this.mapIdx];
    const bY = sampleTerrainHeight(this.mapIdx, b.x, b.z, map.lanes, map.vanX, map.vanZ);
    const rad = this.mapIdx === 7 && this.map8BarrelDouble ? 11.0 : 5.5;
    this.emitFx(FX_BARREL_BLAST, b.x, bY + 0.5, b.z, 0, rad, 0, 0);
    for (const z of this.zombies) {
      if (!z.active) continue;
      if (Math.hypot(z.x - b.x, z.z - b.z) <= rad) {
        this.damageZombie(z, 280, true, 1.0);
      }
    }
    return 0;
  }

  // Active Player Manual Roof Marksman Rifle (Click/Hold zombies or ground during Night!)
  public cmdManualFire(tx: number, tz: number): number {
    if (this.gameState !== GS_NIGHT) return 1;
    if (this.manualFireCd > 0) return 2;
    const ammoCost = this.overdriveTimer > 0 ? 0 : MANUAL_FIRE_AMMO;
    if (this.ammo < ammoCost) return 3;

    const map = MAP_SPECS[this.mapIdx];
    this.ammo -= ammoCost;
    this.manualFireCd = this.overdriveTimer > 0 ? MANUAL_FIRE_CD * 0.55 : MANUAL_FIRE_CD;

    // Snap onto nearest living zombie within 3.8m of click (generous tactile feel!)
    let best: ZombieRec | null = null;
    let bestD = 3.8;
    for (const z of this.zombies) {
      if (!z.active) continue;
      const d = Math.hypot(z.x - tx, z.z - tz);
      if (d < bestD) { bestD = d; best = z; }
    }

    const vanY = sampleTerrainHeight(this.mapIdx, map.vanX, map.vanZ, map.lanes, map.vanX, map.vanZ) + 2.95;
    const hitX = best ? best.x : tx;
    const hitZ = best ? best.z : tz;
    const hitY = best
      ? best.y + 1.25
      : sampleTerrainHeight(this.mapIdx, tx, tz, map.lanes, map.vanX, map.vanZ) + 0.4;
    this.lastManualYaw = Math.atan2(hitX - map.vanX, hitZ - map.vanZ);

    this.emitFx(FX_SNIPER_SHOT, map.vanX + 1.8, vanY, map.vanZ, hitX, hitY, hitZ, best ? 1 : 0);

    if (best) {
      this.priorityZombieId = best.id;
      const isCritTarget = best.isElite || best.archetype === 8 || best.archetype === 2 || best.archetype === 3 || best.archetype === 4;
      const dmg = MANUAL_FIRE_DMG * (1 + this.mapIdx * 0.14) * (isCritTarget ? 2.1 : 1.25);
      this.damageZombie(best, dmg, false, 0.55);
      this.emitFx(FX_HIT_POPUP, hitX, hitY + 0.6, hitZ, Math.round(dmg), isCritTarget ? 1 : 0, 0, 0);
      // Small piercing splash if Overdrive active!
      if (this.overdriveTimer > 0) {
        for (const oz of this.zombies) {
          if (oz.active && oz !== best && Math.hypot(oz.x - hitX, oz.z - hitZ) <= 2.8) {
            this.damageZombie(oz, dmg * 0.45, true, 0.5);
          }
        }
      }
    }
    return 0;
  }

  // Deployable Tactical Road Defenses: 0 = Barbed-Wire Barricade (35 BTC), 1 = Blast Mine (25 BTC)
  public cmdDeployRoadDefense(kind: 0 | 1, x: number, z: number): number {
    if (this.gameState !== GS_DAY && this.gameState !== GS_NIGHT) return 1;
    const cost = kind === 0 ? BARRICADE_COST : MINE_COST;
    if (this.btc < cost) return 2;
    const map = MAP_SPECS[this.mapIdx];
    if (Math.hypot(x - map.vanX, z - map.vanZ) < 4.5) return 3;
    if (Math.abs(x) > 35 || Math.abs(z) > 22) return 4;
    if (this.roadDefenses.filter((r) => r.alive).length >= 12) return 5;

    this.btc -= cost;
    const y = sampleTerrainHeight(this.mapIdx, x, z, map.lanes, map.vanX, map.vanZ);
    const rotY = Math.atan2(map.vanZ - z, map.vanX - x);
    this.roadDefenses.push({
      id: this.nextRoadDefId++,
      kind,
      x,
      y,
      z,
      rotY,
      hp: kind === 0 ? BARRICADE_MAX_HP : 40,
      maxHp: kind === 0 ? BARRICADE_MAX_HP : 40,
      armTimer: kind === 1 ? 0.45 : 0,
      alive: true,
    });
    this.syncBuffers();
    return 0;
  }

  public cmdStartNightEarly(): void {
    if (this.gameState !== GS_DAY) return;
    this.beginNight();
  }

  public cmdTogglePackTurret(hardpointId: number): void {
    if (this.gameState !== GS_PACKUP) return;
    const t = this.turrets.find((x) => x.active && x.hpId === hardpointId && x.hpTier > 0);
    if (!t) return;
    const maxSlots = CARGO_SLOTS[this.cargoTier - 1];
    const currentPacked = this.turrets.filter((x) => x.active && x.hpTier > 0 && x.packed).length;
    if (t.packed) t.packed = false;
    else if (currentPacked < maxSlots) t.packed = true;
  }

  public cmdConfirmMigration(): void {
    if (this.gameState !== GS_PACKUP) return;
    const maxSlots = CARGO_SLOTS[this.cargoTier - 1];
    let packedCount = 0;
    this.packedInventory = [];
    for (const t of this.turrets) {
      if (!t.active || t.hpTier === 0) continue;
      if (t.packed && packedCount < maxSlots) {
        this.packedInventory.push({ kind: t.kind, tier: t.tier, branch: t.branch, invested: t.totalInvested });
        packedCount++;
      } else {
        // Auto-salvage 65%
        this.btc += Math.floor(t.totalInvested * 0.65);
      }
    }
    this.pendingDilemmaIdx = this.mapIdx;
    this.roadTripTimer = 0;
    this.gameState = GS_ROADTRIP;
  }

  public skipRoadTrip(): void {
    if (this.gameState !== GS_ROADTRIP) return;
    this.gameState = GS_DILEMMA;
  }

  public cmdPickRoadsideDilemma(choiceIdx: number): void {
    if (this.gameState !== GS_DILEMMA) return;
    const m = this.pendingDilemmaIdx;
    if (m === 0) {
      if (choiceIdx === 0) { this.bonusMaxBu += 200; this.extraSprintersNextNight += 6; }
      else if (choiceIdx === 1) this.btc += 140;
      else { this.vanHp = this.vanMaxHp; this.ammo += 90; }
    } else if (m === 1) {
      if (choiceIdx === 0) { this.ammo += 320; this.kinTokens++; this.batteryBu = this.batteryMaxBu * 0.5; }
      else if (choiceIdx === 1) { this.vanMaxHp += 100; this.vanHp += 100; }
      else { this.ammo += 120; this.btc += 60; }
    } else if (m === 2) {
      if (choiceIdx === 0) { this.freeReconMap4 = true; this.btc = Math.max(0, this.btc - 80); }
      else if (choiceIdx === 1) this.packedInventory.push({ kind: 5, tier: 1, branch: 0, invested: 80 });
      else this.batteryBu = this.batteryMaxBu;
    } else if (m === 3) {
      if (choiceIdx === 0) { this.permanentBtcMult *= 1.15; this.heatFloor += 10; }
      else if (choiceIdx === 1) this.coolingMultMap5 = 1.3;
      else this.btc += 180;
    } else if (m === 4) {
      if (choiceIdx === 0) { this.batteryBu = this.batteryMaxBu * 1.5; this.vanHp *= 0.85; }
      else if (choiceIdx === 1) this.map6SolarBoost = true;
      else this.extraCellStock += 2;
    } else if (m === 5) {
      if (choiceIdx === 0) {
        this.abilityCdDad = 0; this.abilityCdMom = 0; this.abilityCdKids = 0;
        this.map7EnergyDmgBoost = true;
        for (let k = 0; k < 5; k++) this.scarcity[k] += 1.0;
      } else if (choiceIdx === 1) { this.vanMaxHp += 150; this.vanHp = this.vanMaxHp; }
      else this.ammo += 300;
    } else if (m === 6) {
      if (choiceIdx === 0) { this.map8BarrelDouble = true; this.extraSpitterPerWave = 1; }
      else if (choiceIdx === 1) this.map8MomCdCut = true;
      else { this.btc += 160; this.batteryBu = this.batteryMaxBu; }
    } else if (m === 7) {
      if (choiceIdx === 0) { this.map9Tier3Discount = true; this.vanHp = Math.min(this.vanHp, this.vanMaxHp * 0.75); }
      else if (choiceIdx === 1) this.map9FastDrone = true;
      else { this.vanHp = this.vanMaxHp; this.ammo += 220; }
    } else if (m === 8) {
      if (choiceIdx === 0) {
        this.btc = Math.floor(this.btc * 0.5);
        this.bonusMaxBu += Math.round(this.batteryMaxBu * 0.35);
        this.ammo += 400;
      } else if (choiceIdx === 1) { this.bonusChassisMap10 = true; this.btc += 250; }
      else { this.vanHp = this.vanMaxHp; this.batteryBu = this.batteryMaxBu; this.ammo += 180; }
    }

    // Dawn Market mean-reversion
    for (let k = 0; k < 5; k++) this.scarcity[k] = Math.max(0, this.scarcity[k] * 0.65 - 0.35);
    this.loadMap(m + 1, true);
    this.saveSnapshot();
    this.syncBuffers();
  }

  // --- SIMULATION TICK ---
  public tick(dtSeconds: number): void {
    const clamped = Math.min(0.1, Math.max(0, dtSeconds));
    if (this.gameState === GS_TITLE || this.gameState === GS_VICTORY || this.gameState === GS_DEFEAT) {
      this.syncBuffers();
      return;
    }
    this.accumulator += clamped;
    while (this.accumulator >= DT) {
      this.stepFixed();
      this.accumulator -= DT;
    }
    this.syncBuffers();
  }

  public stepFixed(): void {
    this.simTime += DT;

    if (this.gameState === GS_ROADTRIP) {
      this.roadTripTimer += DT;
      this.phaseClockNorm = Math.min(1, this.roadTripTimer / 4.3);
      if (this.roadTripTimer >= 4.3) {
        this.gameState = GS_DILEMMA;
      }
      return;
    }
    if (this.gameState === GS_PACKUP || this.gameState === GS_DILEMMA) return;

    if (this.victorySlowMo > 0) {
      this.victorySlowMo -= DT;
      if (this.victorySlowMo <= 0) this.gameState = GS_VICTORY;
      return;
    }

    this.abilityCdDad = Math.max(0, this.abilityCdDad - DT);
    this.abilityCdMom = Math.max(0, this.abilityCdMom - DT);
    this.abilityCdKids = Math.max(0, this.abilityCdKids - DT);
    this.kidsTurboTimer = Math.max(0, this.kidsTurboTimer - DT);
    this.decoyTimer = Math.max(0, this.decoyTimer - DT);
    this.minerOfflineTimer = Math.max(0, this.minerOfflineTimer - DT);
    this.energyTurretStun = Math.max(0, this.energyTurretStun - DT);
    this.manualFireCd = Math.max(0, this.manualFireCd - DT);
    this.surgeBannerTimer = Math.max(0, this.surgeBannerTimer - DT);
    if (this.comboDecayTimer > 0) {
      this.comboDecayTimer -= DT;
      if (this.comboDecayTimer <= 0) this.comboCount = 0;
    }
    if (this.overdriveTimer > 0) {
      this.overdriveTimer = Math.max(0, this.overdriveTimer - DT);
      this.overdrivePct = (this.overdriveTimer / 8.0) * 100;
    }

    this.updatePowerBus();
    this.updateDrones();
    this.updateCryoPuddles();

    if (this.gameState === GS_DAY) {
      this.dayTimer += DT;
      this.phaseClockNorm = Math.min(1, this.dayTimer / DAY_DURATION_SEC);
      if (this.dayTimer >= DAY_DURATION_SEC) this.beginNight();
    } else if (this.gameState === GS_NIGHT) {
      this.updateNightSpawning();
      this.updateMap7Lightning();
      this.updateRoadDefenses();
      this.updateTurrets();
      this.updateProjectiles();
      this.updateZombies();

      const aliveZ = this.countAliveZombies();
      this.phaseClockNorm = Math.max(0, Math.min(1, 1 - (aliveZ + this.waveSpawnQueue.length) / Math.max(1, this.waveInitialTotal)));
      if (aliveZ === 0 && this.waveSpawnQueue.length === 0) {
        this.onWaveCleared();
      }
    }
  }

  private updatePowerBus(): void {
    const map = MAP_SPECS[this.mapIdx];
    const solarMult = this.mapIdx === 5 && this.map6SolarBoost ? 0.72 : map.solarMult;

    if (this.gameState === GS_DAY) {
      const irr = Math.pow(Math.sin(Math.PI * Math.min(1, this.dayTimer / DAY_DURATION_SEC)), 1.35);
      this.solarKw = SOLAR_BASE[this.solarTier - 1] * solarMult * irr + map.geothermalBuS;
    } else {
      this.solarKw = map.geothermalBuS;
    }
    this.totalKwhHarvested += (this.solarKw * DT) / 10.0;

    if (this.defensePriority && this.batteryBu / Math.max(1, this.batteryMaxBu) < 0.2 && this.minerMode > 0) {
      this.minerMode = 0;
    }

    let floodCount = 0;
    let energyTurrets = 0;
    for (const t of this.turrets) {
      if (!t.active || t.cableSevered) continue;
      if (t.kind === 5) floodCount++;
      if (t.kind >= 3) energyTurrets++;
    }

    const dMiners =
      this.minerOfflineTimer > 0 ? 0 : 8.0 * RIG_MULT[this.rigTier - 1] * M_DRAW[this.minerMode];
    const dLights = 0.8 + floodCount * 1.4 * this.lightSlider;
    const dPassive = energyTurrets * 0.35;
    this.drainKw = dMiners + dLights + dPassive;

    this.batteryBu = Math.max(
      0,
      Math.min(this.batteryMaxBu * (this.batteryBu > this.batteryMaxBu ? 1.5 : 1.0), this.batteryBu + (this.solarKw - this.drainKw) * DT)
    );
    const chargePct = this.batteryBu / Math.max(1, this.batteryMaxBu);

    if (!this.brownout && chargePct < 0.15) {
      this.brownout = true;
      this.brownoutsTriggered++;
    } else if (this.brownout && chargePct >= 0.2) {
      this.brownout = false;
    }

    // Overclock breaker trip check during brownout
    if (this.brownout && this.minerMode === 3 && this.minerOfflineTimer <= 0) {
      const pTrip = 1.0 - Math.exp(-0.25 * DT);
      if (this.rng.nextF32() < pTrip) {
        this.minerOfflineTimer = 4.0;
        this.energyTurretStun = 1.5;
        this.emitFx(FX_BREAKER_TRIP, map.vanX, 2.0, map.vanZ, 0, 0, 0, 0);
      }
    }

    // BTC Mining Yield
    const minerHashPen = this.brownout ? 0.5 : 1.0;
    const kidsMult = this.kidsTurboTimer > 0 ? 1.75 : 1.0;
    this.btcPerSec =
      this.minerOfflineTimer > 0
        ? 0
        : 3.4 * RIG_MULT[this.rigTier - 1] * M_HASH[this.minerMode] * map.hashMult * minerHashPen * kidsMult * this.permanentBtcMult;
    this.btcFrac += this.btcPerSec * DT;
    if (this.btcFrac >= 1.0) {
      const whole = Math.floor(this.btcFrac);
      this.btc += whole;
      this.totalBtcMined += whole;
      this.btcFrac -= whole;
    }

    // Miner Heat
    const coolRate = 6.0 * (this.mapIdx === 4 ? this.coolingMultMap5 : 1.0);
    const heatDelta = H_GEN[this.minerMode] - coolRate;
    this.minerHeat = Math.max(this.heatFloor, Math.min(100, this.minerHeat + heatDelta * DT));
  }

  private beginNight(): void {
    this.gameState = GS_NIGHT;
    this.phaseClockNorm = 0;
    this.spawnTimer = 0.25;
    for (const b of this.barrels) b.alive = true;
    this.buildWaveQueue();
  }

  private buildWaveQueue(): void {
    const map = MAP_SPECS[this.mapIdx];
    const diff = DIFFICULTY_SPECS[this.difficulty] || DIFFICULTY_SPECS[1];
    const q: number[] = [];
    this.surgeTriggered = false;
    this.surgeBannerTimer = 0;

    // Final Map 10 Wave 4 = Apex Behemoth Boss + intense escort waves!
    if (this.mapIdx === 9 && this.waveIdx === map.nights) {
      q.push(8); // Boss
      const escorts = Math.round(14 * diff.countMult);
      for (let i = 0; i < escorts; i++) q.push(i % 3 === 0 ? 3 : i % 2 === 0 ? 1 : 4);
      this.waveSpawnQueue = q;
      this.waveInitialTotal = q.length;
      return;
    }

    const baseCount = Math.round((13 + this.mapIdx * 5 + this.waveIdx * 6) * map.densityMult * diff.countMult);
    for (let i = 0; i < baseCount; i++) {
      const r = this.rng.nextF32();
      if (this.mapIdx >= 8 && r < 0.09) q.push(7); // Howler
      else if (this.mapIdx >= 6 && r < 0.18) q.push(6); // Bloater
      else if (this.mapIdx >= 3 && r < 0.29) q.push(5); // Stalker
      else if (this.mapIdx >= 2 && r < 0.42) q.push(4); // Sapper
      else if (this.mapIdx >= 1 && r < 0.54) q.push(2); // Brute (arrives earlier for real challenge!)
      else if (this.mapIdx >= 1 && r < 0.67) q.push(3); // Spitter
      else if ((this.mapIdx >= 0 && this.waveIdx >= 1) && r < 0.84) q.push(1); // Sprinters from Night 1!
      else q.push(0); // Shambler
    }
    if (this.mapIdx === 1 && this.waveIdx === 1 && this.extraSprintersNextNight > 0) {
      for (let i = 0; i < this.extraSprintersNextNight; i++) q.push(1);
    }
    for (let i = 0; i < this.extraSpitterPerWave; i++) q.push(3);

    // Every map's final wave spawns a signature Map Elite Mini-Boss (tagged with negative sentinel -100 - arch)!
    if (this.waveIdx === map.nights && this.mapIdx < 9) {
      const eliteArch = this.mapIdx === 3 ? 5 : this.mapIdx === 6 ? 6 : this.mapIdx === 7 || this.mapIdx === 8 ? 7 : 2;
      q.splice(Math.floor(q.length * 0.55), 0, -(100 + eliteArch));
      if (this.difficulty === 2) {
        // Nightmare double-elite climax!
        q.splice(Math.floor(q.length * 0.8), 0, -(100 + eliteArch));
      }
    }

    this.waveSpawnQueue = q;
    this.waveInitialTotal = Math.max(1, q.length);
  }

  private updateNightSpawning(): void {
    if (this.waveSpawnQueue.length === 0) return;
    const diff = DIFFICULTY_SPECS[this.difficulty] || DIFFICULTY_SPECS[1];

    // Mid-wave HORDE SURGE climax (fires warning horn + spawns a burst of Sprinters/Sappers!)
    if (!this.surgeTriggered && this.waveSpawnQueue.length <= Math.floor(this.waveInitialTotal * 0.52) && this.waveInitialTotal >= 14) {
      this.surgeTriggered = true;
      this.surgeBannerTimer = 4.2;
      const map = MAP_SPECS[this.mapIdx];
      this.emitFx(FX_SURGE_HORN, map.vanX, 3.0, map.vanZ, 0, 0, 0, 0);
      const surgeBurst = Math.min(4 + this.difficulty * 2, this.waveSpawnQueue.length);
      for (let b = 0; b < surgeBurst; b++) {
        const entry = this.waveSpawnQueue.shift()!;
        if (entry < 0) this.spawnZombie(-(entry + 100), undefined, undefined, true);
        else this.spawnZombie(entry);
      }
      this.spawnTimer = 1.1;
      return;
    }

    this.spawnTimer -= DT;
    if (this.spawnTimer <= 0) {
      // Coordinated assault pulses (1-3 zombies per burst instead of boring 1-by-1 trickle!)
      const pulse = this.waveSpawnQueue.length > 8 && this.rng.nextF32() < 0.45 ? 2 : 1;
      for (let p = 0; p < pulse && this.waveSpawnQueue.length > 0; p++) {
        const entry = this.waveSpawnQueue.shift()!;
        if (entry < 0) {
          this.spawnZombie(-(entry + 100), undefined, undefined, true);
        } else {
          this.spawnZombie(entry);
        }
      }
      const baseGap = Math.max(0.24, (0.76 - this.mapIdx * 0.045) / Math.sqrt(diff.countMult));
      this.spawnTimer = baseGap * (pulse > 1 ? 1.35 : 1.0);
    }

    // Map 10 Boss Phase 2 Citadel Support Drones every 18s
    const boss = this.zombies.find((z) => z.active && z.archetype === 8);
    if (boss && boss.bossPhase >= 2) {
      this.bossSupportDroneTimer -= DT;
      if (this.bossSupportDroneTimer <= 0) {
        this.bossSupportDroneTimer = 18.0;
        const d = this.drones.find((x) => !x.active);
        if (d) {
          d.active = true;
          d.kind = DK_CITADEL_SUPPORT;
          d.skuId = 0;
          d.startX = 36;
          d.startZ = 0;
          d.endX = MAP_SPECS[9].vanX;
          d.endZ = 0;
          d.x = 36; d.y = 8; d.z = 0;
          d.hp = 100; d.maxHp = 100;
          d.elapsed = 0; d.duration = 8.0;
        }
      }
    }
  }

  private spawnZombie(archetype: number, sx?: number, sz?: number, isElite = false): void {
    const z = this.zombies.find((x) => !x.active);
    if (!z) return;
    const map = MAP_SPECS[this.mapIdx];
    const spec = ZOMBIE_SPECS[archetype];
    const diff = DIFFICULTY_SPECS[this.difficulty] || DIFFICULTY_SPECS[1];
    const laneIdx = Math.floor(this.rng.nextF32() * map.lanes.length);
    const lane = map.lanes[laneIdx];
    const baseScaled = archetype === 8 ? 12000 * diff.hpMult : spec.baseHp * (1.0 + 0.16 * this.mapIdx) * diff.hpMult;
    const scaledHp = isElite ? baseScaled * 3.8 : baseScaled;

    z.active = true;
    z.id = this.nextEntityId++;
    z.archetype = archetype;
    z.isElite = isElite;
    z.x = sx !== undefined ? sx : lane[0].x + this.rng.range(-1.6, 1.6);
    z.z = sz !== undefined ? sz : lane[0].z + this.rng.range(-1.6, 1.6);
    z.y = sampleTerrainHeight(this.mapIdx, z.x, z.z, map.lanes, map.vanX, map.vanZ);
    z.yaw = Math.atan2(map.vanZ - z.z, map.vanX - z.x);
    z.hp = scaledHp;
    z.maxHp = scaledHp;
    z.walkPhase = this.rng.range(0, 6.28);
    z.hitFlash = 0;
    z.laneIdx = laneIdx;
    z.wpIdx = 1;
    z.attackCd = 0;
    z.specialCd = 2.0;
    z.stunTimer = 0;
    z.slowTimer = 0;
    z.burnTimer = 0;
    z.burnDps = 0;
    z.uvTimer = 0;
    z.armorCrackTimer = 0;
    z.howlerBuffTimer = 0;
    z.bossPhase = archetype === 8 ? 1 : 0;
    z.laserRampHits = 0;
    z.targetDroneIdx = -1;
    z.targetCableHpIdx = -1;
  }

  private updateMap7Lightning(): void {
    if (this.mapIdx !== 6) return;
    this.map7LightningTimer -= DT;
    if (this.map7LightningTimer > 0) return;
    this.map7LightningTimer = 22.0;
    const outer = this.turrets.filter((t) => t.active && t.hpTier === 2 && !t.relayBuffed);
    if (outer.length === 0) return;
    const victim = outer[Math.floor(this.rng.nextF32() * outer.length)];
    victim.empStallTimer = 4.0;
    this.emitFx(FX_TESLA_ARC, victim.x, 10, victim.z, victim.x, 0.5, victim.z, 3);
  }

  private updateDrones(): void {
    for (const d of this.drones) {
      if (!d.active) continue;
      d.rotorPhase += DT * 28.0;
      d.elapsed += DT;
      const t = Math.min(1, d.elapsed / d.duration);
      d.x = d.startX + (d.endX - d.startX) * t;
      d.z = d.startZ + (d.endZ - d.startZ) * t;
      d.yaw = Math.atan2(d.endZ - d.startZ, d.endX - d.startX);

      // Mom Strafe Run sweeps vector dealing 140 kinetic DPS (3m width)
      if (d.kind === DK_MOM_STRAFE) {
        d.strafeFireCd -= DT;
        if (d.strafeFireCd <= 0) {
          d.strafeFireCd = 0.14;
          for (const z of this.zombies) {
            if (!z.active) continue;
            if (Math.hypot(z.x - d.x, z.z - d.z) <= 3.5) {
              this.damageZombie(z, z.archetype === 3 ? 34 : 20, false, 0.25);
            }
          }
          this.emitFx(FX_MUZZLE, d.x, 6.2, d.z, d.x, 0.3, d.z, 2);
        }
      }

      if (t >= 1) {
        if (d.kind === DK_SUPPLY) {
          this.deliverSupply(d.skuId);
          this.dronesSaved++;
          this.emitFx(FX_DRONE_DROP, d.endX, 1.0, d.endZ, d.skuId, 0, 0, 0);
        } else if (d.kind === DK_CITADEL_SUPPORT) {
          this.ammo += 150;
          this.batteryBu = Math.min(this.batteryMaxBu, this.batteryBu + 200);
          this.dronesSaved++;
          this.emitFx(FX_DRONE_DROP, d.endX, 1.0, d.endZ, 0, 0, 0, 1);
        }
        d.active = false;
      }
    }
  }

  private deliverSupply(skuId: number): void {
    if (skuId === 0) this.ammo += 180;
    else if (skuId === 1) this.kinTokens++;
    else if (skuId === 2) this.engTokens++;
    else if (skuId === 3) this.batteryBu = Math.min(this.batteryMaxBu, this.batteryBu + 350);
    else if (skuId === 4) {
      if (this.vanHp >= this.vanMaxHp) {
        this.vanMaxHp += 50;
        this.vanHp = this.vanMaxHp;
      } else {
        this.vanHp = Math.min(this.vanMaxHp, this.vanHp + 250);
      }
    }
  }

  private updateCryoPuddles(): void {
    for (const c of this.cryoPuddles) {
      if (!c.active) continue;
      c.life -= DT;
      if (c.life <= 0) { c.active = false; continue; }
      for (const z of this.zombies) {
        if (z.active && Math.hypot(z.x - c.x, z.z - c.z) <= c.radius) {
          z.slowTimer = Math.max(z.slowTimer, 0.3);
        }
      }
    }
  }

  private updateRoadDefenses(): void {
    for (const rd of this.roadDefenses) {
      if (!rd.alive) continue;
      if (rd.kind === 1) {
        if (rd.armTimer > 0) { rd.armTimer -= DT; continue; }
        // Proximity blast mine check
        let triggered = false;
        for (const z of this.zombies) {
          if (z.active && Math.hypot(z.x - rd.x, z.z - rd.z) <= 2.3) {
            triggered = true;
            break;
          }
        }
        if (triggered) {
          rd.alive = false;
          this.emitFx(FX_MINE_BLAST, rd.x, rd.y + 0.5, rd.z, 0, 5.2, 0, 0);
          for (const z of this.zombies) {
            if (z.active && Math.hypot(z.x - rd.x, z.z - rd.z) <= 5.2) {
              this.damageZombie(z, 270 * (1 + this.mapIdx * 0.12), true, 0.7);
              z.stunTimer = Math.max(z.stunTimer, 1.2);
            }
          }
        }
      }
    }
  }

  private updateTurrets(): void {
    const map = MAP_SPECS[this.mapIdx];
    const dustMult = map.weatherId === 1 ? 0.7 : 1.0;
    const fogMult = map.weatherId === 2 ? 0.55 : 1.0;
    const lightRangeMult = (this.brownout ? 0.65 : 1.0) * this.lightSlider * dustMult;
    const energyFireMult = this.brownout ? 0.6 : 1.0;

    // Reset Relay buffs and apply Capacitor Relay (Light Tier 3B)
    for (const t of this.turrets) t.relayBuffed = false;
    for (const src of this.turrets) {
      if (!src.active || src.kind !== 5 || src.tier !== 3 || src.branch !== 2 || src.cableSevered) continue;
      for (const dst of this.turrets) {
        if (dst.active && Math.hypot(dst.x - src.x, dst.z - src.z) <= 7.0) dst.relayBuffed = true;
      }
    }

    // Floodlight Stalker reveal & UV mark
    for (const z of this.zombies) {
      if (!z.active) continue;
      const dVan = Math.hypot(z.x - map.vanX, z.z - map.vanZ);
      let revealed = dVan <= 3.5;
      for (const t of this.turrets) {
        if (!t.active || t.kind !== 5 || t.cableSevered || t.empStallTimer > 0) continue;
        if (Math.hypot(z.x - t.x, z.z - t.z) <= 15.0 * lightRangeMult) {
          revealed = true;
          if (t.tier === 3 && t.branch === 1) z.uvTimer = Math.max(z.uvTimer, 0.35);
        }
      }
      z.uvTimer = Math.max(0, z.uvTimer - DT);
      if (z.archetype === 5 && !revealed) {
        z.targetCableHpIdx = -99; // marker handled via status bit
      } else if (z.archetype === 5 && z.targetCableHpIdx === -99) {
        z.targetCableHpIdx = -1;
      }
    }

    for (const t of this.turrets) {
      if (!t.active) continue;
      t.recoil = Math.max(0, t.recoil - DT * 5.0);
      t.firingVisual = Math.max(0, t.firingVisual - DT);
      t.empStallTimer = Math.max(0, t.empStallTimer - DT);

      if (t.cableRepairTimer > 0) {
        t.cableRepairTimer -= DT;
        if (t.cableRepairTimer <= 0) {
          t.cableSevered = false;
          t.cableHp = CABLE_MAX_HP;
        }
      }

      const spec = TURRET_SPECS[t.kind];
      const isEnergy = spec.category === 'energy';
      if (t.kind === 5) continue; // Floodlight handled above
      if (t.cableSevered && isEnergy) continue;
      if (isEnergy && (t.empStallTimer > 0 || this.energyTurretStun > 0)) continue;

      t.fireCd = Math.max(0, t.fireCd - DT);
      const effRange = t.range * (t.kind === 5 ? lightRangeMult : fogMult);

      // Acquire best target (prioritize player's Manual Focus Target if in range!)
      let target: ZombieRec | null = null;
      let bestDist = Infinity;
      for (const z of this.zombies) {
        if (!z.active) continue;
        if (z.archetype === 5 && z.targetCableHpIdx === -99) continue;
        const d = Math.hypot(z.x - t.x, z.z - t.z);
        if (d > effRange || d < spec.minRange) continue;
        if (z.id === this.priorityZombieId) { target = z; break; }
        if (d < bestDist) { bestDist = d; target = z; }
      }
      if (!target) {
        t.laserRampSec = Math.max(0, t.laserRampSec - DT);
        t.spinup = Math.max(0, t.spinup - DT * 1.5);
        continue;
      }

      t.yaw = Math.atan2(target.x - t.x, target.z - t.z);
      const dmgTierMult = (t.tier === 1 ? 1.0 : t.tier === 2 ? 1.35 : 1.55) * (isEnergy && this.mapIdx === 6 && this.map7EnergyDmgBoost ? 1.25 : 1.0);
      const overdriveRof = this.overdriveTimer > 0 ? 1.42 : 1.0;
      const rofMult = (t.relayBuffed ? 1.25 : 1.0) * (isEnergy ? energyFireMult : t.cableSevered ? 0.5 : 1.0) * overdriveRof;
      const buCostMult = this.overdriveTimer > 0 ? 0.0 : t.relayBuffed ? 0.8 : 1.0;

      // Solar Focus Laser (continuous beam)
      if (t.kind === 4) {
        const buNeed = spec.buPerShot * buCostMult * DT;
        if (this.batteryBu < buNeed) continue;
        this.batteryBu -= buNeed;
        t.firingVisual = 0.1;
        t.laserRampSec = Math.min(4.0, t.laserRampSec + DT);
        const maxDps = t.tier === 3 && t.branch === 1 ? 240 : 120;
        const dps = (28 + ((maxDps - 28) * t.laserRampSec) / 4.0) * dmgTierMult;
        const targets = t.tier === 3 && t.branch === 2 ? this.findNearestZombies(t.x, t.z, effRange, 3) : [target];
        const share = targets.length > 1 ? 0.65 : 1.0;
        for (const lz of targets) {
          if (lz.archetype === 8 && t.laserRampSec > 3.0) lz.armorCrackTimer = Math.max(lz.armorCrackTimer, 8.0);
          this.damageZombie(lz, dps * share * DT, true, 0);
          this.emitFx(FX_LASER_BEAM, t.x, t.y + 1.1, t.z, lz.x, lz.y + 1.0, lz.z, 0);
        }
        continue;
      }

      if (t.fireCd > 0) continue;

      if (isEnergy) {
        const shotBu = spec.buPerShot * buCostMult;
        if (this.batteryBu < shotBu) continue;
        this.batteryBu -= shotBu;
      } else {
        if (this.ammo < spec.ammoPerShot) continue;
        this.ammo -= spec.ammoPerShot;
      }

      t.firingVisual = 0.12;
      t.recoil = 1.0;
      const baseDmg = spec.damage * dmgTierMult;

      if (t.kind === 0) {
        // Scrap Gatling / Vulcan / Sky-Sweep Flak
        t.spinup = Math.min(1, t.spinup + 0.18);
        const rate = (t.tier === 3 && t.branch === 1 ? 5.0 + t.spinup * 3.5 : spec.rate) * rofMult;
        t.fireCd = 1.0 / rate;
        this.spawnProjectile(
          t.tier === 3 && t.branch === 2 ? PK_FLAK : PK_BULLET,
          t.x, t.y + 1.0, t.z, target.x, 0.9, target.z, 32, baseDmg, 0, false,
          t.tier === 3 && t.branch === 1 ? 0.45 : 0, 0, 0, false, false
        );
        this.emitFx(FX_MUZZLE, t.x, t.y + 1.0, t.z, 0, 0, 0, 0);
      } else if (t.kind === 1) {
        // Barricade Shotgun / Dragon's Breath / Concussion Wall
        t.fireCd = 1.0 / (spec.rate * rofMult);
        for (const z of this.zombies) {
          if (!z.active) continue;
          const d = Math.hypot(z.x - t.x, z.z - t.z);
          if (d > effRange) continue;
          this.damageZombie(z, baseDmg, false, 0);
          if (t.tier === 3 && t.branch === 1) { z.burnTimer = 4.0; z.burnDps = 18; }
          if (t.tier === 3 && t.branch === 2) z.stunTimer = Math.max(z.stunTimer, 0.8);
        }
        this.emitFx(FX_EXPLOSION, t.x + Math.sin(t.yaw) * 2.5, 0.8, t.z + Math.cos(t.yaw) * 2.5, 0, 2.5, 0, 1);
      } else if (t.kind === 2) {
        // Pipe Mortar / Cluster / Cryo-Gel
        t.fireCd = 1.0 / (spec.rate * rofMult);
        this.spawnProjectile(
          t.tier === 3 && t.branch === 2 ? PK_CRYO : PK_SHELL,
          t.x, t.y + 1.4, t.z, target.x, 0.2, target.z, 15, baseDmg, 3.8, false, 0, 0, 0,
          t.tier === 3 && t.branch === 2, t.tier === 3 && t.branch === 1
        );
      } else if (t.kind === 3) {
        // Tesla Arc Pylon / Storm Spire / EMP Disruptor
        t.fireCd = 1.0 / (spec.rate * rofMult);
        const chains = this.findNearestZombies(target.x, target.z, 7.0, t.tier === 3 && t.branch === 1 ? 6 : 3);
        let px = t.x; let py = t.y + 1.4; let pz = t.z;
        for (const cz of chains) {
          this.damageZombie(cz, baseDmg, true, 0);
          if (t.tier === 3 && t.branch === 1) cz.stunTimer = Math.max(cz.stunTimer, 0.45);
          if (t.tier === 3 && t.branch === 2) cz.armorCrackTimer = Math.max(cz.armorCrackTimer, 5.0);
          this.emitFx(FX_TESLA_ARC, px, py, pz, cz.x, cz.y + 1.0, cz.z, 0);
          px = cz.x; py = cz.y + 1.0; pz = cz.z;
        }
      }
    }
  }

  private findNearestZombies(x: number, z: number, range: number, maxCount: number): ZombieRec[] {
    const out: ZombieRec[] = [];
    for (const zo of this.zombies) {
      if (!zo.active) continue;
      if (Math.hypot(zo.x - x, zo.z - z) <= range) out.push(zo);
    }
    out.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
    return out.slice(0, maxCount);
  }

  private spawnProjectile(
    kind: number, x: number, y: number, z: number, tx: number, ty: number, tz: number,
    speed: number, damage: number, aoe: number, isEnergy: boolean, armorPierce: number,
    applyBurn: number, applyStun: number, applyCryo: boolean, isCluster: boolean
  ): void {
    const p = this.projectiles.find((pr) => !pr.active);
    if (!p) return;
    const dx = tx - x; const dy = ty - y; const dz = tz - z;
    const dist = Math.hypot(dx, dy, dz) || 1;
    p.active = true;
    p.kind = kind;
    p.x = x; p.y = y; p.z = z;
    p.vx = (dx / dist) * speed;
    p.vy = (dy / dist) * speed;
    p.vz = (dz / dist) * speed;
    p.damage = damage;
    p.maxLife = dist / speed + 0.2;
    p.life = p.maxLife;
    p.aoe = aoe;
    p.isEnergy = isEnergy;
    p.armorPierce = armorPierce;
    p.applyBurn = applyBurn;
    p.applyStun = applyStun;
    p.applyCryo = applyCryo;
    p.isCluster = isCluster;
    p.targetX = tx; p.targetZ = tz;
  }

  private updateProjectiles(): void {
    for (const p of this.projectiles) {
      if (!p.active) continue;
      p.life -= DT;
      p.x += p.vx * DT;
      p.y += p.vy * DT;
      p.z += p.vz * DT;

      if (p.kind === PK_ACID) {
        if (p.life <= 0) {
          p.active = false;
          for (const d of this.drones) {
            if (d.active && d.kind === DK_SUPPLY && Math.hypot(d.x - p.x, d.z - p.z) <= 3.5) {
              d.hp -= 28;
              if (d.hp <= 0) { d.active = false; this.dronesLost++; }
            }
          }
          if (Math.hypot(p.x - MAP_SPECS[this.mapIdx].vanX, p.z - MAP_SPECS[this.mapIdx].vanZ) <= 4.0) {
            this.vanHp = Math.max(0, this.vanHp - 16);
          }
        }
        continue;
      }

      if (p.kind === PK_BONE_POD) {
        if (p.life <= 0) {
          p.active = false;
          this.spawnZombie(4, p.x, p.z - 0.8);
          this.spawnZombie(4, p.x, p.z + 0.8);
          this.emitFx(FX_EXPLOSION, p.x, 0.5, p.z, 0, 2.2, 0, 2);
        }
        continue;
      }

      if (p.aoe > 0) {
        if (p.life <= 0 || Math.hypot(p.x - p.targetX, p.z - p.targetZ) <= 0.9) {
          p.active = false;
          this.emitFx(FX_EXPLOSION, p.x, 0.5, p.z, 0, p.aoe, 0, 0);
          for (const z of this.zombies) {
            if (z.active && Math.hypot(z.x - p.x, z.z - p.z) <= p.aoe) {
              this.damageZombie(z, p.damage, p.isEnergy, p.armorPierce);
              if (p.applyCryo) z.slowTimer = Math.max(z.slowTimer, 4.5);
            }
          }
          if (p.applyCryo) {
            const pud = this.cryoPuddles.find((c) => !c.active);
            if (pud) { pud.active = true; pud.x = p.x; pud.z = p.z; pud.radius = 3.6; pud.life = 4.5; }
          }
          if (p.isCluster) {
            for (let c = 0; c < 4; c++) {
              const a = (c / 4) * Math.PI * 2;
              this.spawnProjectile(PK_BULLET, p.x, 1.8, p.z, p.x + Math.cos(a) * 3.5, 0.2, p.z + Math.sin(a) * 3.5, 14, 32, 2.0, false, 0, 0, 0, false, false);
            }
          }
        }
        continue;
      }

      // Direct ballistic hit
      let hit = false;
      for (const z of this.zombies) {
        if (!z.active) continue;
        if (Math.hypot(z.x - p.x, z.z - p.z) <= (z.archetype === 8 ? 2.6 : 1.05)) {
          this.damageZombie(z, p.damage, p.isEnergy, p.armorPierce);
          hit = true;
          break;
        }
      }
      if (hit || p.life <= 0) p.active = false;
    }
  }

  private updateZombies(): void {
    const map = MAP_SPECS[this.mapIdx];
    const heatExcess = Math.max(0, (this.minerHeat - 60) / 40);
    const sprinterSpeedMult = 1.0 + 0.12 * heatExcess;

    for (const z of this.zombies) {
      if (!z.active) continue;
      z.hitFlash = Math.max(0, z.hitFlash - DT * 6.0);
      z.stunTimer = Math.max(0, z.stunTimer - DT);
      z.slowTimer = Math.max(0, z.slowTimer - DT);
      z.armorCrackTimer = Math.max(0, z.armorCrackTimer - DT);
      z.howlerBuffTimer = Math.max(0, z.howlerBuffTimer - DT);
      z.attackCd = Math.max(0, z.attackCd - DT);
      z.specialCd = Math.max(0, z.specialCd - DT);

      if (z.burnTimer > 0) {
        z.burnTimer -= DT;
        this.damageZombie(z, z.burnDps * DT, true, 1.0);
        if (!z.active) continue;
      }

      // Boss Phases & Specials (Section 6)
      if (z.archetype === 8) {
        const ratio = z.hp / z.maxHp;
        if (z.bossPhase === 1 && ratio <= 0.65) {
          z.bossPhase = 2;
          this.batteryBu *= 0.6;
          this.energyTurretStun = 5.0;
          this.emitFx(FX_EMP_ROAR, z.x, 2.0, z.z, 0, 22.0, 0, 0);
        } else if (z.bossPhase === 2 && ratio <= 0.3) {
          z.bossPhase = 3;
          z.armorCrackTimer = 999;
        }
        if (z.bossPhase === 1 && z.specialCd <= 0) {
          z.specialCd = 12.0;
          this.spawnProjectile(PK_BONE_POD, z.x, 3.0, z.z, z.x + 12, 0.3, -8, 12, 0, 0, false, 0, 0, 0, false, false);
          this.spawnProjectile(PK_BONE_POD, z.x, 3.0, z.z, z.x + 12, 0.3, 8, 12, 0, 0, false, 0, 0, 0, false, false);
        } else if (z.bossPhase === 2 && z.specialCd <= 0) {
          z.specialCd = 15.0;
          for (let k = 0; k < 3; k++) this.spawnZombie(3, z.x - 2, (k - 1) * 4);
        }
      }

      if (z.archetype === 7 && z.specialCd <= 0) {
        z.specialCd = 10.0;
        for (const o of this.zombies) {
          if (o.active && Math.hypot(o.x - z.x, o.z - z.z) <= 9.0) o.howlerBuffTimer = 2.0;
        }
        for (let k = 0; k < 3; k++) this.spawnZombie(0, z.x + this.rng.range(-2, 2), z.z + this.rng.range(-2, 2));
      }

      if (z.stunTimer > 0) continue;

      const spec = ZOMBIE_SPECS[z.archetype];
      const diff = DIFFICULTY_SPECS[this.difficulty] || DIFFICULTY_SPECS[1];
      let spd = (z.archetype === 8 && z.bossPhase === 3 ? 1.15 : spec.speed) * diff.speedMult;
      if (z.isElite) spd *= 0.88;
      if (z.archetype === 1) spd *= sprinterSpeedMult;
      if (z.slowTimer > 0) spd *= 0.55;
      if (z.howlerBuffTimer > 0) spd *= 1.3;
      // River ford wading slow (real Mojave / Santa Ana River crossings outside bridges!)
      if (z.archetype !== 8 && isInRiverFord(this.mapIdx, z.x, z.z)) spd *= 0.75;

      // Barbed-wire Barricade physical blocking! Zombies must chew through roadblocks!
      let blockedByBarricade = false;
      for (const rd of this.roadDefenses) {
        if (!rd.alive || rd.kind !== 0) continue;
        if (Math.hypot(z.x - rd.x, z.z - rd.z) <= 2.35) {
          blockedByBarricade = true;
          if (z.attackCd <= 0) {
            z.attackCd = 0.75;
            rd.hp -= spec.vanDmg * (z.isElite ? 2.2 : 1.0);
            this.emitFx(FX_CABLE_SPARK, rd.x, rd.y + 0.7, rd.z, 0, 0, 0, 0);
            if (rd.hp <= 0) rd.alive = false;
          }
          break;
        }
      }
      if (blockedByBarricade) continue;

      // Acid Spitter targets Supply Drones within 18m or Outer Turrets
      if (z.archetype === 3 && z.specialCd <= 0) {
        const supplyDrone = this.drones.find((d) => d.active && d.kind === DK_SUPPLY && Math.hypot(d.x - z.x, d.z - z.z) <= 18.0);
        const distVan = Math.hypot(map.vanX - z.x, map.vanZ - z.z);
        if (supplyDrone) {
          z.specialCd = 2.8;
          this.spawnProjectile(PK_ACID, z.x, 1.3, z.z, supplyDrone.x, supplyDrone.y, supplyDrone.z, 18, 24, 0, true, 0, 0, 0, false, false);
          continue;
        } else if (distVan <= 17.0) {
          z.specialCd = 3.0;
          this.spawnProjectile(PK_ACID, z.x, 1.3, z.z, map.vanX, 1.0, map.vanZ, 16, 18, 0, true, 0, 0, 0, false, false);
          continue;
        }
      }

      // Target Selection: Decoy -> Cable Sapper -> Van
      let tx = map.vanX;
      let tz = map.vanZ;
      if (this.decoyTimer > 0 && z.archetype !== 8 && Math.hypot(z.x - this.decoyX, z.z - this.decoyZ) <= 14.0) {
        tx = this.decoyX; tz = this.decoyZ;
      } else if (z.archetype === 4) {
        const exposed = this.turrets.find((t) => t.active && t.hpTier > 0 && !t.cableSevered);
        if (exposed) {
          tx = exposed.x * 0.5 + map.vanX * 0.5;
          tz = exposed.z * 0.5 + map.vanZ * 0.5;
          if (Math.hypot(z.x - tx, z.z - tz) <= 1.8) {
            if (z.attackCd <= 0) {
              z.attackCd = 0.5;
              exposed.cableHp -= 12.5;
              this.emitFx(FX_CABLE_SPARK, tx, 0.4, tz, 0, 0, 0, 0);
              if (exposed.cableHp <= 0) { exposed.cableSevered = true; exposed.cableHp = 0; }
            }
            continue;
          }
        }
      } else {
        const lane = map.lanes[z.laneIdx];
        if (z.wpIdx < lane.length) {
          tx = lane[z.wpIdx].x; tz = lane[z.wpIdx].z;
          if (Math.hypot(tx - z.x, tz - z.z) <= 1.6) z.wpIdx++;
        }
      }

      const dVan = Math.hypot(map.vanX - z.x, map.vanZ - z.z);
      if (dVan <= (z.archetype === 8 ? 4.2 : 2.8)) {
        if (z.attackCd <= 0) {
          z.attackCd = 0.9;
          const dmg = spec.vanDmg * (z.isElite ? 2.0 : 1.0);
          this.vanHp = Math.max(0, this.vanHp - dmg);
          this.emitFx(FX_VAN_HIT, map.vanX, 1.5, map.vanZ, dmg, 0, 0, 0);
          if (this.vanHp <= 0) {
            this.gameState = GS_DEFEAT;
            return;
          }
        }
        continue;
      }

      const dx = tx - z.x;
      const dz = tz - z.z;
      const len = Math.hypot(dx, dz) || 1;
      const dirX = dx / len;
      const dirZ = dz / len;
      let nextX = z.x + dirX * spd * DT;
      let nextZ = z.z + dirZ * spd * DT;

      // Mountain/canyon wall collision: slide smoothly around steep terrain cliffs
      if (z.archetype !== 8 && isMountainBlocker(this.mapIdx, nextX, nextZ, map.lanes, map.vanX, map.vanZ)) {
        const perpX = -dirZ;
        const perpZ = dirX;
        const s1x = z.x + perpX * spd * DT;
        const s1z = z.z + perpZ * spd * DT;
        const s2x = z.x - perpX * spd * DT;
        const s2z = z.z - perpZ * spd * DT;
        const h1 = sampleTerrainHeight(this.mapIdx, s1x, s1z, map.lanes, map.vanX, map.vanZ);
        const h2 = sampleTerrainHeight(this.mapIdx, s2x, s2z, map.lanes, map.vanX, map.vanZ);
        if (h1 <= h2 && h1 < 2.2) {
          nextX = s1x; nextZ = s1z;
        } else if (h2 < 2.2) {
          nextX = s2x; nextZ = s2z;
        } else {
          nextX = z.x; nextZ = z.z;
        }
      }

      z.x = nextX;
      z.z = nextZ;
      z.y = sampleTerrainHeight(this.mapIdx, z.x, z.z, map.lanes, map.vanX, map.vanZ);
      z.yaw = Math.atan2(dx, dz);
      z.walkPhase += DT * spd * 4.0;
    }
  }

  private damageZombie(z: ZombieRec, rawDmg: number, isEnergy: boolean, armorPierce: number): void {
    if (!z.active) return;
    const spec = ZOMBIE_SPECS[z.archetype];
    let armor = isEnergy ? spec.engArmor : spec.kinArmor;
    if (z.archetype === 8 && z.bossPhase === 3) armor = 0;
    else if (z.armorCrackTimer > 0) armor = Math.min(armor, 0.25);
    armor = Math.max(0, armor - armorPierce);

    const uvMult = z.uvTimer > 0 ? 1.3 : 1.0;
    const critMult = z.archetype === 8 && z.bossPhase === 3 ? 2.0 : 1.0;
    z.hp -= rawDmg * (1.0 - armor) * uvMult * critMult;
    z.hitFlash = 1.0;

    if (z.hp <= 0) {
      z.active = false;
      if (this.priorityZombieId === z.id) this.priorityZombieId = -1;
      this.totalKills++;

      // Killstreak Combo & Vibe Overdrive!
      this.comboCount = Math.min(50, this.comboCount + 1);
      this.comboDecayTimer = 3.2;
      const comboMult = this.comboCount >= 20 ? 1.5 : this.comboCount >= 10 ? 1.25 : 1.0;
      if (this.overdriveTimer <= 0) {
        this.overdrivePct = Math.min(100, this.overdrivePct + (z.isElite ? 28 : 4.2));
        if (this.overdrivePct >= 100) {
          this.overdriveTimer = 8.0;
          const map = MAP_SPECS[this.mapIdx];
          this.emitFx(FX_OVERDRIVE, map.vanX, 2.6, map.vanZ, 0, 14, 0, 0);
        }
      }

      const diff = DIFFICULTY_SPECS[this.difficulty] || DIFFICULTY_SPECS[1];
      const bounty = Math.round((z.isElite ? Math.max(110, spec.bounty * 4) : spec.bounty) * comboMult);
      this.btc += bounty;
      this.totalBtcMined += bounty;
      this.score += Math.round(bounty * 12 * diff.scoreMult);
      this.emitFx(FX_ZOMBIE_DEATH, z.x, z.y + 0.8, z.z, z.archetype, 0, 0, 0);
      this.emitFx(FX_BTC_POPUP, z.x, z.y + 1.6, z.z, bounty, 0, 0, 0);

      if (z.archetype === 6) {
        // Voltaic Bloater death EMP
        this.batteryBu = Math.max(0, this.batteryBu - 45);
        this.emitFx(FX_EMP_ROAR, z.x, 1.0, z.z, 0, 5.5, 0, 0);
        for (const t of this.turrets) {
          if (t.active && t.kind >= 3 && Math.hypot(t.x - z.x, t.z - z.z) <= 5.5) {
            t.empStallTimer = 2.5;
          }
        }
      }

      if (z.archetype === 8) {
        this.score += 5000;
        this.victorySlowMo = 1.5;
        this.emitFx(FX_EXPLOSION, z.x, 2.0, z.z, 0, 12.0, 0, 2);
      }
    }
  }

  private onWaveCleared(): void {
    const map = MAP_SPECS[this.mapIdx];
    this.score += 300 + this.mapIdx * 120;
    this.btc += 55 + this.mapIdx * 15;
    if (this.waveIdx < map.nights) {
      this.waveIdx++;
      this.dayTimer = 0;
      this.reconRevealed = this.mapIdx === 3 && this.freeReconMap4;
      for (let k = 0; k < 5; k++) this.scarcity[k] = Math.max(0, this.scarcity[k] * 0.65 - 0.35);
      this.gameState = GS_DAY;
    } else if (this.mapIdx < 9) {
      // Transition to Pack-Up before Road-Trip
      this.gameState = GS_PACKUP;
      // Default-pack highest invested ground turrets up to slot limit
      const maxSlots = CARGO_SLOTS[this.cargoTier - 1];
      const ground = this.turrets.filter((t) => t.active && t.hpTier > 0).sort((a, b) => b.totalInvested - a.totalInvested);
      ground.forEach((t, i) => { t.packed = i < maxSlots; });
    } else {
      this.gameState = GS_VICTORY;
    }
  }

  private countAliveZombies(): number {
    let n = 0;
    for (const z of this.zombies) if (z.active) n++;
    return n;
  }

  // Pack all active entities into Zero-Copy TypedArrays (Section 7.2)
  public syncBuffers(): void {
    const map = MAP_SPECS[this.mapIdx];
    let zc = 0;
    let bossHpRatio = -1.0;
    let bossPhase = 0;
    for (const z of this.zombies) {
      if (!z.active) continue;
      if (z.archetype === 8 || z.isElite) {
        bossHpRatio = Math.max(0, z.hp / z.maxHp);
        bossPhase = z.archetype === 8 ? z.bossPhase : 1;
      }
      const fb = zc * ZOMBIE_F32_STRIDE;
      this.zombieTransforms[fb + 0] = z.x;
      this.zombieTransforms[fb + 1] = z.y;
      this.zombieTransforms[fb + 2] = z.z;
      this.zombieTransforms[fb + 3] = z.yaw;
      this.zombieTransforms[fb + 4] = ZOMBIE_SPECS[z.archetype].scale * (z.isElite ? 1.55 : 1.0);
      this.zombieTransforms[fb + 5] = Math.max(0, z.hp / z.maxHp);
      this.zombieTransforms[fb + 6] = z.walkPhase;
      this.zombieTransforms[fb + 7] = z.hitFlash;

      let mask = 0;
      if (z.stunTimer > 0) mask |= ZS_STUNNED;
      if (z.slowTimer > 0) mask |= ZS_SLOWED;
      if (z.burnTimer > 0) mask |= ZS_BURNING;
      if (z.uvTimer > 0) mask |= ZS_UV_MARKED;
      if (z.archetype === 5 && z.targetCableHpIdx === -99) mask |= ZS_STEALTHED;
      if (z.armorCrackTimer > 0) mask |= ZS_ARMOR_CRACKED;
      if (z.howlerBuffTimer > 0) mask |= ZS_HOWLER_BUFFED;
      if (z.isElite) mask |= ZS_ELITE;

      const ub = zc * ZOMBIE_U32_STRIDE;
      this.zombieMeta[ub + 0] = (z.id & 0xffff) | ((z.archetype & 0xff) << 16) | ((z.bossPhase & 0xff) << 24);
      this.zombieMeta[ub + 1] = mask;
      zc++;
    }
    this.activeZombieCount = zc;

    let tc = 0;
    let cc = 0;
    for (const t of this.turrets) {
      if (!t.active) continue;
      const fb = tc * TURRET_F32_STRIDE;
      this.turretTransforms[fb + 0] = t.x;
      this.turretTransforms[fb + 1] = t.y;
      this.turretTransforms[fb + 2] = t.z;
      this.turretTransforms[fb + 3] = t.yaw;
      this.turretTransforms[fb + 4] = t.pitch;
      this.turretTransforms[fb + 5] = t.recoil;
      this.turretTransforms[fb + 6] = t.range;
      this.turretTransforms[fb + 7] = t.kind === 4 ? t.laserRampSec / 4.0 : t.spinup;

      let mask = TS_ONLINE;
      if (t.firingVisual > 0) mask |= TS_FIRING;
      if (this.brownout) mask |= TS_BROWNOUT;
      if (t.cableSevered) mask |= TS_CABLE_SEVERED;
      if (t.empStallTimer > 0 || (t.kind >= 3 && this.energyTurretStun > 0)) mask |= TS_EMP_STALLED;
      if (t.relayBuffed) mask |= TS_RELAY_BUFFED;

      const ub = tc * TURRET_U32_STRIDE;
      this.turretMeta[ub + 0] = (t.hpId & 0xff) | ((t.kind & 0xff) << 8) | ((t.tier & 0xf) << 16) | ((t.branch & 0xf) << 20);
      this.turretMeta[ub + 1] = mask;
      tc++;

      // Emit Neon Power Cable for Inner/Outer ground turrets
      if (t.hpTier > 0 && cc < MAX_CABLES) {
        const cb = cc * CABLE_F32_STRIDE;
        this.cableSegments[cb + 0] = map.vanX;
        this.cableSegments[cb + 1] = map.vanZ;
        this.cableSegments[cb + 2] = t.x;
        this.cableSegments[cb + 3] = t.z;
        this.cableSegments[cb + 4] = this.brownout ? 1.0 : 0.4;
        this.cableSegments[cb + 5] = t.cableHp / CABLE_MAX_HP;
        this.cableSegments[cb + 6] = t.cableSevered ? CS_SEVERED : t.empStallTimer > 0 ? CS_EMP_ARC : this.brownout ? CS_STRAINED : CS_HEALTHY;
        this.cableSegments[cb + 7] = this.simTime;
        cc++;
      }
    }
    this.activeTurretCount = tc;
    this.activeCableCount = cc;

    let pc = 0;
    for (const p of this.projectiles) {
      if (!p.active) continue;
      const fb = pc * PROJ_F32_STRIDE;
      this.projectileTransforms[fb + 0] = p.x;
      this.projectileTransforms[fb + 1] = p.y;
      this.projectileTransforms[fb + 2] = p.z;
      this.projectileTransforms[fb + 3] = p.vx;
      this.projectileTransforms[fb + 4] = p.vy;
      this.projectileTransforms[fb + 5] = p.vz;
      this.projectileTransforms[fb + 6] = p.kind;
      this.projectileTransforms[fb + 7] = Math.max(0, p.life / p.maxLife);
      pc++;
    }
    this.activeProjectileCount = pc;

    let dc = 0;
    for (const d of this.drones) {
      if (!d.active) continue;
      const fb = dc * DRONE_F32_STRIDE;
      this.droneTransforms[fb + 0] = d.x;
      this.droneTransforms[fb + 1] = d.y;
      this.droneTransforms[fb + 2] = d.z;
      this.droneTransforms[fb + 3] = d.yaw;
      this.droneTransforms[fb + 4] = d.rotorPhase;
      this.droneTransforms[fb + 5] = Math.max(0, d.hp / d.maxHp);
      this.droneTransforms[fb + 6] = d.kind;
      this.droneTransforms[fb + 7] = d.skuId;
      dc++;
    }
    this.activeDroneCount = dc;

    // HUD Snapshot (Section 7.2 #7)
    const h = this.hudSnapshot;
    h[0] = this.gameState;
    h[1] = this.phaseClockNorm;
    h[2] = this.batteryBu;
    h[3] = this.batteryMaxBu;
    h[4] = this.solarKw;
    h[5] = this.drainKw;
    h[6] = this.btc;
    h[7] = this.btcPerSec;
    h[8] = this.ammo;
    h[9] = this.vanHp;
    h[10] = this.vanMaxHp;
    h[11] = this.minerHeat;
    h[12] = this.brownout ? 1 : 0;
    h[13] = this.minerOfflineTimer;
    h[14] = this.mapIdx;
    h[15] = map.weatherId;
    h[16] = this.waveIdx;
    h[17] = map.nights;
    h[18] = this.countAliveZombies() + this.waveSpawnQueue.length;
    h[19] = bossHpRatio;
    h[20] = bossPhase;
    h[21] = this.abilityCdDad;
    h[22] = this.abilityCdMom;
    h[23] = this.abilityCdKids;
    h[24] = this.gameState === GS_ROADTRIP
      ? MAP_SPECS[this.pendingDilemmaIdx].odometerKm - (MAP_SPECS[this.pendingDilemmaIdx].odometerKm - MAP_SPECS[this.pendingDilemmaIdx + 1].odometerKm) * this.phaseClockNorm
      : map.odometerKm;
    h[25] = this.reconRevealed ? 1 : 0;
    h[26] = this.minerMode;
    h[27] = this.lightSlider;
    for (let k = 0; k < 5; k++) {
      h[28 + k] = this.getEffectiveMarketPrice(k);
      h[33 + k] = this.scarcity[k];
    }
    h[38] = this.mapIdx === 8 && this.map9FastDrone ? 6 : DRONE_ETA_SEC[this.mapIdx];
    h[39] = this.solarTier;
    h[40] = this.batteryTier;
    h[41] = this.rigTier;
    h[42] = this.cargoTier;
    h[43] = this.comboCount;
    h[44] = this.overdrivePct;
    h[45] = this.overdriveTimer > 0 ? 1 : 0;
    h[46] = this.difficulty;
    h[47] = this.surgeBannerTimer;
    h[48] = this.manualFireCd;
    h[49] = this.roadDefenses.filter((r) => r.alive).length;
    h[50] = this.lastManualYaw;
  }

  public getMapStaticLayoutJson(): string {
    return JSON.stringify(MAP_SPECS[this.mapIdx]);
  }

  public getWaveIntelJson(): string {
    const counts: Record<number, number> = {};
    for (const a of this.waveSpawnQueue) counts[a] = (counts[a] || 0) + 1;
    return JSON.stringify({
      mapIdx: this.mapIdx,
      waveIdx: this.waveIdx,
      total: this.waveSpawnQueue.length,
      weather: MAP_SPECS[this.mapIdx].weatherLabel,
      counts,
    });
  }

  public getScoreSummaryJson(): string {
    const zeroBrownout = this.brownoutsTriggered === 0;
    const finalScore = this.score + (zeroBrownout ? 1000 : 0);
    const grade: 'S' | 'A' | 'B' | 'C' =
      this.gameState === GS_VICTORY && zeroBrownout
        ? 'S'
        : this.gameState === GS_VICTORY
        ? 'A'
        : this.mapIdx >= 5
        ? 'B'
        : 'C';
    const summary: CampaignScoreSummary = {
      victory: this.gameState === GS_VICTORY,
      grade,
      score: Math.round(finalScore),
      mapReached: this.mapIdx + 1,
      odometerKm: Math.round(this.hudSnapshot[24]),
      totalBtcMined: Math.round(this.totalBtcMined),
      totalKwhHarvested: Math.round(this.totalKwhHarvested),
      totalKills: this.totalKills,
      zeroBrownoutBonus: zeroBrownout,
      dronesSaved: this.dronesSaved,
      dronesLost: this.dronesLost,
      brownoutsTriggered: this.brownoutsTriggered,
    };
    return JSON.stringify(summary);
  }

  public getTurretRecord(hpId: number): TurretRec | undefined {
    return this.turrets.find((t) => t.active && t.hpId === hpId);
  }

  public getInboundDrones(): { kind: number; skuId: number; etaSec: number }[] {
    return this.drones
      .filter((d) => d.active && (d.kind === DK_SUPPLY || d.kind === DK_CITADEL_SUPPORT))
      .map((d) => ({
        kind: d.kind,
        skuId: d.skuId,
        etaSec: Math.max(0, Math.ceil(d.duration - d.elapsed)),
      }));
  }
}
