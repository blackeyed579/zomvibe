// ZOMVIBE: SOLAR CONVOY — Exact Constants, Tables, Maps & Dilemmas from SOLAR_CONVOY_SPEC.md

export const DT = 1.0 / 60.0;
export const DAY_DURATION_SEC = 45.0;

// Section 7.2 Pool Capacities & Strides
export const MAX_ZOMBIES = 512;
export const MAX_TURRETS = 32;
export const MAX_PROJECTILES = 512;
export const MAX_DRONES = 16;
export const MAX_CABLES = 32;
export const MAX_FX_EVENTS = 128;
export const HUD_SNAPSHOT_LEN = 64;

export const ZOMBIE_F32_STRIDE = 8;
export const ZOMBIE_U32_STRIDE = 2;
export const TURRET_F32_STRIDE = 8;
export const TURRET_U32_STRIDE = 2;
export const PROJ_F32_STRIDE = 8;
export const DRONE_F32_STRIDE = 8;
export const CABLE_F32_STRIDE = 8;
export const FX_F32_STRIDE = 8;

// Game State enum values (HUD snapshot[0])
export const GS_TITLE = 0;
export const GS_DAY = 1;
export const GS_NIGHT = 2;
export const GS_PACKUP = 3;
export const GS_ROADTRIP = 4;
export const GS_DILEMMA = 5;
export const GS_VICTORY = 6;
export const GS_DEFEAT = 7;

// Weather enum values (HUD snapshot[15])
export const WEATHER_CLEAR = 0;
export const WEATHER_DUST = 1;
export const WEATHER_FOG = 2;
export const WEATHER_OVERCAST = 3;
export const WEATHER_EMP = 4;

// Zombie Status Bitmask (meta[1])
export const ZS_STUNNED = 1 << 0;
export const ZS_SLOWED = 1 << 1;
export const ZS_BURNING = 1 << 2;
export const ZS_UV_MARKED = 1 << 3;
export const ZS_STEALTHED = 1 << 4;
export const ZS_ARMOR_CRACKED = 1 << 5;
export const ZS_HOWLER_BUFFED = 1 << 6;
export const ZS_ELITE = 1 << 7;

// Turret Status Bitmask (meta[1])
export const TS_ONLINE = 1 << 0;
export const TS_FIRING = 1 << 1;
export const TS_BROWNOUT = 1 << 2;
export const TS_CABLE_SEVERED = 1 << 3;
export const TS_EMP_STALLED = 1 << 4;
export const TS_RELAY_BUFFED = 1 << 5;

// FX Event Types (fx[0])
export const FX_MUZZLE = 1;
export const FX_EXPLOSION = 2;
export const FX_TESLA_ARC = 3;
export const FX_LASER_BEAM = 4;
export const FX_HIT_POPUP = 5;
export const FX_BTC_POPUP = 6;
export const FX_CABLE_SPARK = 7;
export const FX_BREAKER_TRIP = 8;
export const FX_EMP_ROAR = 9;
export const FX_DRONE_DROP = 10;
export const FX_BARREL_BLAST = 11;
export const FX_ZOMBIE_DEATH = 12;
export const FX_SNIPER_SHOT = 13;
export const FX_SURGE_HORN = 14;
export const FX_OVERDRIVE = 15;
export const FX_MINE_BLAST = 16;
export const FX_VAN_HIT = 17;

export interface DifficultySpec {
  id: 0 | 1 | 2;
  label: string;
  hpMult: number;
  countMult: number;
  speedMult: number;
  scoreMult: number;
  desc: string;
}

export const DIFFICULTY_SPECS: DifficultySpec[] = [
  { id: 0, label: 'SURVIVOR', hpMult: 1.18, countMult: 1.3, speedMult: 1.06, scoreMult: 1.0, desc: 'Intense tactical defense' },
  { id: 1, label: 'HARDCORE', hpMult: 1.52, countMult: 1.72, speedMult: 1.16, scoreMult: 1.5, desc: 'Relentless surges + tough elites' },
  { id: 2, label: 'NIGHTMARE', hpMult: 1.98, countMult: 2.25, speedMult: 1.26, scoreMult: 2.5, desc: 'Brutal swarms, zero mercy' },
];

export const BARRICADE_COST = 35;
export const BARRICADE_MAX_HP = 420;
export const MINE_COST = 25;
export const MANUAL_FIRE_CD = 0.36;
export const MANUAL_FIRE_AMMO = 2;
export const MANUAL_FIRE_DMG = 62;

export const MAP_ELITE_NAMES = [
  'HOOVER JUGGERNAUT',
  'IVANPAH SCORCHER',
  'MOUNTAIN PASS CRUSHER',
  'MOJAVE STALKER ALPHA',
  'CALICO DREADNOUGHT',
  'NARROWS BREAKER',
  'CAJON VOLT-WRECKER',
  'REFINERY BROODMOTHER',
  'ARROYO WARLORD',
  'APEX BEHEMOTH — 6TH ST VIADUCT',
];

// Projectile Kind IDs
export const PK_BULLET = 0;
export const PK_FLAK = 1;
export const PK_SHELL = 2;
export const PK_CRYO = 3;
export const PK_ACID = 4;
export const PK_BONE_POD = 5;
export const PK_STRAFE = 6;

// Drone Kind IDs
export const DK_SUPPLY = 0;
export const DK_RECON = 1;
export const DK_MOM_STRAFE = 2;
export const DK_CITADEL_SUPPORT = 3;

// Cable States
export const CS_HEALTHY = 0;
export const CS_STRAINED = 1;
export const CS_SEVERED = 2;
export const CS_EMP_ARC = 3;

// Section 2.2 Van System Upgrade Tables (index 0 = Tier 1, index 3 = Tier 4)
export const SOLAR_BASE = [18.0, 26.0, 36.0, 48.0];
export const E_MAX_TIERS = [1200, 1800, 2600, 3600];
export const RIG_MULT = [1.0, 1.45, 2.05, 2.8];
export const CARGO_SLOTS = [2, 3, 4, 5];
export const VAN_UPGRADE_COSTS = [0, 220, 420, 720]; // index = target tier - 1

// Section 2.3 ASIC Miner Modes (0=Off, 1=Eco, 2=Full, 3=Overclock)
export const M_DRAW = [0.0, 0.5, 1.0, 1.65];
export const M_HASH = [0.0, 0.62, 1.0, 1.38];
export const H_GEN = [0.0, 3.0, 7.5, 16.5];

// Section 2.4 Market SKUs & Drone Flight Time
export const DRONE_ETA_SEC = [42.0, 38.0, 34.0, 30.0, 26.0, 22.0, 18.0, 14.0, 10.0, 8.0];
export const RECON_COST_BU = 60.0;
export const CABLE_MAX_HP = 80.0;
export const CABLE_REPAIR_COST = 30;
export const CABLE_REPAIR_SEC = 4.0;

export interface MarketSkuSpec {
  id: number;
  name: string;
  shortName: string;
  basePrice: number;
  payloadDesc: string;
}

export const MARKET_SKUS: MarketSkuSpec[] = [
  { id: 0, name: 'Ammo Crate', shortName: 'AMMO', basePrice: 45, payloadDesc: '+180 Kinetic Ammo' },
  { id: 1, name: 'Kinetic Turret Kit', shortName: 'KIN KIT', basePrice: 75, payloadDesc: '+1 Kinetic Build Token' },
  { id: 2, name: 'Energy Core Kit', shortName: 'ENG KIT', basePrice: 85, payloadDesc: '+1 Energy Build Token' },
  { id: 3, name: 'Emergency Li-Ion Cell', shortName: 'LI-ION', basePrice: 65, payloadDesc: '+350 BU (+35 kWh)' },
  { id: 4, name: 'Van Armor Plate', shortName: 'ARMOR', basePrice: 80, payloadDesc: '+250 Van HP (+50 Max if full)' },
];

// Section 3.1 Core Turrets (0..5) & 12 Tier-3 Evolutions
export interface TurretSpec {
  id: number;
  name: string;
  shortName: string;
  category: 'kinetic' | 'energy';
  buildCost: number;
  range: number;
  minRange: number;
  rate: number;
  damage: number;
  ammoPerShot: number;
  buPerShot: number; // discrete per shot (or /s for continuous beam/aura)
  color: string;
  maxHp: number;
  evoAName: string;
  evoADesc: string;
  evoBName: string;
  evoBDesc: string;
  desc: string;
}

export const TURRET_SPECS: TurretSpec[] = [
  {
    id: 0,
    name: 'Scrap Gatling',
    shortName: 'GATLING',
    category: 'kinetic',
    buildCost: 90,
    range: 13.0,
    minRange: 0,
    rate: 5.0,
    damage: 11,
    ammoPerShot: 1,
    buPerShot: 0,
    color: '#fbbf24',
    maxHp: 220,
    evoAName: 'Vulcan Shredder',
    evoADesc: 'Spin-up to 8.5/s + 45% armor pierce',
    evoBName: 'Sky-Sweep Flak',
    evoBDesc: '18m AA flak; intercepts Spitter acid',
    desc: 'Rapid ballistic sentry (1 Ammo/shot)',
  },
  {
    id: 1,
    name: 'Barricade Shotgun',
    shortName: 'SHOTGUN',
    category: 'kinetic',
    buildCost: 100,
    range: 6.5,
    minRange: 0,
    rate: 0.9,
    damage: 42,
    ammoPerShot: 3,
    buPerShot: 0,
    color: '#f97316',
    maxHp: 320,
    evoAName: "Dragon's Breath",
    evoADesc: 'Ignites targets (18 DPS for 4s)',
    evoBName: 'Concussion Wall',
    evoBDesc: '0.8s AoE stun + 350 HP barrier',
    desc: '55° cone blast (3 Ammo/shot)',
  },
  {
    id: 2,
    name: 'Pipe Mortar',
    shortName: 'MORTAR',
    category: 'kinetic',
    buildCost: 135,
    range: 20.0,
    minRange: 5.0,
    rate: 0.4,
    damage: 78,
    ammoPerShot: 6,
    buPerShot: 0,
    color: '#ef4444',
    maxHp: 200,
    evoAName: 'Cluster Howitzer',
    evoADesc: 'Splits into 4 mini-shells (32 dmg)',
    evoBName: 'Cryo-Gel Lobber',
    evoBDesc: '4.5s puddle applying 45% slow',
    desc: 'Long-range 3.8m AoE (6 Ammo/shot)',
  },
  {
    id: 3,
    name: 'Tesla Arc Pylon',
    shortName: 'TESLA',
    category: 'energy',
    buildCost: 115,
    range: 10.5,
    minRange: 0,
    rate: 0.85,
    damage: 38,
    ammoPerShot: 0,
    buPerShot: 4.5,
    color: '#38bdf8',
    maxHp: 220,
    evoAName: 'Storm Spire',
    evoADesc: '6-target chain + 0.45s micro-stun',
    evoBName: 'EMP Disruptor',
    evoBDesc: 'Strips 60% armor 5s & interrupts casts',
    desc: '3-target lightning chain (4.5 BU/shot)',
  },
  {
    id: 4,
    name: 'Solar Focus Laser',
    shortName: 'LASER',
    category: 'energy',
    buildCost: 140,
    range: 14.5,
    minRange: 0,
    rate: 1.0,
    damage: 28,
    ammoPerShot: 0,
    buPerShot: 7.0, // per sec
    color: '#00f0ff',
    maxHp: 210,
    evoAName: 'Thermal Melt Beam',
    evoADesc: 'Ramps up to 240 DPS vs Brutes/Boss',
    evoBName: 'Prism Splitter',
    evoBDesc: 'Locks 3 targets (65% DPS each)',
    desc: 'Ramps 28→120 DPS (7.0 BU/s)',
  },
  {
    id: 5,
    name: 'Floodlight Sentry',
    shortName: 'LIGHT',
    category: 'energy',
    buildCost: 80,
    range: 15.0,
    minRange: 0,
    rate: 1.0,
    damage: 0,
    ammoPerShot: 0,
    buPerShot: 1.4, // bus draw
    color: '#fde047',
    maxHp: 200,
    evoAName: 'UV Sterilizer',
    evoADesc: 'Marks lit zombies for +30% DMG taken',
    evoBName: 'Capacitor Relay',
    evoBDesc: '+25% ROF, -20% BU & EMP shield (7m)',
    desc: 'Reveals Stalkers + lights lane',
  },
];

// Section 3.3 8 Zombie Archetypes + Boss (8)
export interface ZombieSpec {
  id: number;
  name: string;
  baseHp: number;
  speed: number;
  kinArmor: number;
  engArmor: number;
  vanDmg: number;
  bounty: number;
  scale: number;
  color: string;
  accent: string;
}

export const ZOMBIE_SPECS: ZombieSpec[] = [
  { id: 0, name: 'Shambler', baseHp: 65, speed: 1.9, kinArmor: 0, engArmor: 0, vanDmg: 12, bounty: 6, scale: 1.0, color: '#4d6b3b', accent: '#a3e635' },
  { id: 1, name: 'Sprinter', baseHp: 48, speed: 4.1, kinArmor: 0, engArmor: 0, vanDmg: 10, bounty: 9, scale: 0.92, color: '#8f2538', accent: '#fb7185' },
  { id: 2, name: 'Armored Brute', baseHp: 420, speed: 1.15, kinArmor: 0.6, engArmor: 0.1, vanDmg: 45, bounty: 28, scale: 1.55, color: '#334155', accent: '#f59e0b' },
  { id: 3, name: 'Acid Spitter', baseHp: 95, speed: 1.8, kinArmor: 0, engArmor: 0.15, vanDmg: 18, bounty: 16, scale: 1.08, color: '#1b6a3b', accent: '#4ade80' },
  { id: 4, name: 'Cable Sapper', baseHp: 70, speed: 3.2, kinArmor: 0.1, engArmor: 0, vanDmg: 8, bounty: 18, scale: 0.94, color: '#9a3412', accent: '#fb923c' },
  { id: 5, name: 'Night Stalker', baseHp: 110, speed: 2.8, kinArmor: 0.15, engArmor: 0, vanDmg: 24, bounty: 22, scale: 1.0, color: '#1e1b4b', accent: '#818cf8' },
  { id: 6, name: 'Voltaic Bloater', baseHp: 260, speed: 1.4, kinArmor: 0.15, engArmor: 0.4, vanDmg: 35, bounty: 24, scale: 1.38, color: '#4c1d95', accent: '#c084fc' },
  { id: 7, name: 'Howler Matriarch', baseHp: 340, speed: 1.6, kinArmor: 0.2, engArmor: 0.2, vanDmg: 25, bounty: 38, scale: 1.32, color: '#831843', accent: '#f43f5e' },
  { id: 8, name: 'Apex Behemoth', baseHp: 12000, speed: 0.75, kinArmor: 0.7, engArmor: 0.1, vanDmg: 140, bounty: 500, scale: 2.9, color: '#1c1917', accent: '#ff2a6d' },
];

// Hardpoint Definitions
export interface HardpointDef {
  id: number;
  x: number;
  z: number;
  tier: 0 | 1 | 2; // 0=Chassis, 1=InnerRing, 2=OuterChoke
  rangeBonus?: number;
}

export interface BarrelDef {
  id: number;
  x: number;
  z: number;
}

export interface LanePoint {
  x: number;
  z: number;
}

export type BiomeType =
  | 'canyon_desert'
  | 'solar_flats'
  | 'alpine_pass'
  | 'river_canyon'
  | 'mine_hills'
  | 'narrows_hwy'
  | 'cajon_rail'
  | 'refinery_river'
  | 'arroyo_canyon'
  | 'la_viaduct';

export interface MapSpec {
  index: number; // 0..9
  name: string;
  region: string;
  lat: number;
  lon: number;
  elevLabel: string;
  terrainAdvantage: string;
  biomeType: BiomeType;
  odometerKm: number;
  groundHex: number;
  accentHex: number;
  neonHex: number;
  solarMult: number;
  hashMult: number;
  geothermalBuS: number;
  droneEtaSec: number;
  nights: number;
  weatherId: number;
  weatherLabel: string;
  modifierText: string;
  vanX: number;
  vanZ: number;
  chassisCount: number;
  innerCount: number;
  outerCount: number;
  lanes: LanePoint[][];
  hardpoints: HardpointDef[];
  barrels: BarrelDef[];
  densityMult: number;
}

function buildRingHardpoints(
  vanX: number,
  vanZ: number,
  chassis: number,
  inner: number,
  outer: number,
  isBridge = false,
  outerRangeBonus = 0
): HardpointDef[] {
  const hps: HardpointDef[] = [];
  let id = 0;

  // Chassis slots mounted on/around Van roof & bumper
  const chassisOffsets: [number, number][] = [
    [-1.4, -0.9],
    [1.4, -0.9],
    [-1.4, 0.9],
    [1.4, 0.9],
  ];
  for (let i = 0; i < chassis; i++) {
    hps.push({ id: id++, x: vanX + chassisOffsets[i][0], z: vanZ + chassisOffsets[i][1], tier: 0 });
  }

  if (isBridge) {
    // Map 10 linear suspension bridge hardpoints ahead of Van at (+14, 0)
    const innerPos: [number, number][] = [
      [8.0, -3.5], [8.0, 3.5], [5.0, -5.8], [5.0, 5.8], [10.5, -6.2], [10.5, 6.2],
    ];
    for (let i = 0; i < inner; i++) {
      hps.push({ id: id++, x: innerPos[i][0], z: innerPos[i][1], tier: 1 });
    }
    const outerPos: [number, number][] = [
      [-1.0, -4.5], [-1.0, 4.5], [-7.5, -7.8], [-7.5, 7.8],
      [-13.5, -4.2], [-13.5, 4.2], [-20.0, -7.8], [-20.0, 7.8],
    ];
    for (let i = 0; i < outer; i++) {
      hps.push({ id: id++, x: outerPos[i][0], z: outerPos[i][1], tier: 2, rangeBonus: outerRangeBonus });
    }
    return hps;
  }

  // InnerRing (6.5–10.5m around Van)
  for (let i = 0; i < inner; i++) {
    const a = (i / inner) * Math.PI * 2 + Math.PI * 0.78;
    const r = i % 2 === 0 ? 7.6 : 9.2;
    hps.push({
      id: id++,
      x: Number((vanX + Math.cos(a) * r).toFixed(1)),
      z: Number((vanZ + Math.sin(a) * r).toFixed(1)),
      tier: 1,
    });
  }

  // OuterChoke (13.0–20.5m around Van)
  for (let i = 0; i < outer; i++) {
    const a = (i / outer) * Math.PI * 2 + Math.PI * 0.55;
    const r = i % 2 === 0 ? 14.5 : 17.8;
    hps.push({
      id: id++,
      x: Number(Math.max(-32, Math.min(30, vanX + Math.cos(a) * r)).toFixed(1)),
      z: Number(Math.max(-19, Math.min(19, vanZ + Math.sin(a) * r)).toFixed(1)),
      tier: 2,
      rangeBonus: outerRangeBonus,
    });
  }
  return hps;
}

export const MAP_SPECS: MapSpec[] = [
  {
    index: 0,
    name: 'Boulder City / Hoover Approach',
    region: 'NV • US-93 / I-11',
    lat: 35.978,
    lon: -114.832,
    elevLabel: '640–960m',
    terrainAdvantage: 'Colorado Gorge south flank + elevated east ridge',
    biomeType: 'canyon_desert',
    odometerKm: 460,
    groundHex: 0x8b6b50,
    accentHex: 0x6e4733,
    neonHex: 0xffae42,
    solarMult: 1.2,
    hashMult: 1.0,
    geothermalBuS: 0,
    droneEtaSec: 42,
    nights: 2,
    weatherId: WEATHER_CLEAR,
    weatherLabel: 'Clear Desert',
    modifierText: 'Bootcamp: 2 desert highway lanes, Colorado Gorge flank (+20% Solar)',
    vanX: 0,
    vanZ: 0,
    chassisCount: 2,
    innerCount: 4,
    outerCount: 4,
    lanes: [
      [{ x: -36, z: -6 }, { x: -16, z: -4 }, { x: 0, z: 0 }],
      [{ x: -6, z: -24 }, { x: -4, z: -12 }, { x: 0, z: 0 }],
    ],
    hardpoints: [
      ...buildRingHardpoints(0, 0, 2, 4, 0),
      { id: 6, x: 18, z: -10, tier: 2 },
      { id: 7, x: -16, z: 8, tier: 2 },
      { id: 8, x: -14, z: -12, tier: 2 },
      { id: 9, x: 12, z: 8, tier: 2 },
    ],
    barrels: [],
    densityMult: 1.0,
  },
  {
    index: 1,
    name: 'Ivanpah Solar Valley',
    region: 'CA • I-15 Mojave',
    lat: 35.556,
    lon: -115.462,
    elevLabel: '818–1,021m',
    terrainAdvantage: 'Clark Mountain west foothills overlook solar flats',
    biomeType: 'solar_flats',
    odometerKm: 405,
    groundHex: 0xa86b46,
    accentHex: 0x4d5a68,
    neonHex: 0x00f0ff,
    solarMult: 1.5,
    hashMult: 1.0,
    geothermalBuS: 0,
    droneEtaSec: 38,
    nights: 3,
    weatherId: WEATHER_DUST,
    weatherLabel: 'Desert Dust',
    modifierText: 'Real Ivanpah Flats (+50% Solar); Dust cuts Floodlights -30%',
    vanX: 0,
    vanZ: 0,
    chassisCount: 2,
    innerCount: 4,
    outerCount: 5,
    lanes: [
      [{ x: -36, z: 0 }, { x: -14, z: 0 }, { x: 0, z: 0 }],
      [{ x: -32, z: -20 }, { x: -12, z: -10 }, { x: 0, z: 0 }],
      [{ x: -32, z: 20 }, { x: -12, z: 10 }, { x: 0, z: 0 }],
    ],
    hardpoints: [
      ...buildRingHardpoints(0, 0, 2, 4, 0),
      { id: 6, x: -18, z: -7, tier: 2 },
      { id: 7, x: -18, z: 7, tier: 2 },
      { id: 8, x: 10, z: -16, tier: 2 },
      { id: 9, x: -10, z: -17, tier: 2 },
      { id: 10, x: -10, z: 17, tier: 2 },
    ],
    barrels: [],
    densityMult: 1.05,
  },
  {
    index: 2,
    name: 'Mountain Pass Summit',
    region: 'CA • I-15 Pass',
    lat: 35.47,
    lon: -115.545,
    elevLabel: '1,392–1,739m',
    terrainAdvantage: 'High granite ridges (+15–22% range) funnel gorge',
    biomeType: 'alpine_pass',
    odometerKm: 375,
    groundHex: 0x565d63,
    accentHex: 0x2d4f38,
    neonHex: 0xff3b30,
    solarMult: 0.95,
    hashMult: 1.0,
    geothermalBuS: 0,
    droneEtaSec: 34,
    nights: 3,
    weatherId: WEATHER_CLEAR,
    weatherLabel: 'Alpine Dusk',
    modifierText: 'Steep granite pass: High-ground bluffs +15%–22% range; Brutes & Sappers',
    vanX: 0,
    vanZ: 0,
    chassisCount: 2,
    innerCount: 3,
    outerCount: 6,
    lanes: [
      [{ x: -36, z: 0 }, { x: -18, z: 0 }, { x: 0, z: 0 }],
      [{ x: -18, z: -24 }, { x: -10, z: -12 }, { x: 0, z: 0 }],
    ],
    hardpoints: [
      ...buildRingHardpoints(0, 0, 2, 3, 0),
      { id: 5, x: -12, z: 15, tier: 2, rangeBonus: 0.1 },
      { id: 6, x: -6, z: 17, tier: 2, rangeBonus: 0.1 },
      { id: 7, x: -16, z: 9, tier: 2, rangeBonus: 0.08 },
      { id: 8, x: -16, z: -8, tier: 2, rangeBonus: 0.08 },
      { id: 9, x: 10, z: -14, tier: 2, rangeBonus: 0.08 },
      { id: 10, x: 12, z: 14, tier: 2, rangeBonus: 0.08 },
    ],
    barrels: [],
    densityMult: 1.08,
  },
  {
    index: 3,
    name: 'Afton Canyon — Mojave River',
    region: 'CA • Mojave Gorge',
    lat: 35.039,
    lon: -116.382,
    elevLabel: '406–575m',
    terrainAdvantage: 'Mojave River fords slow zombies -25%; canyon bluffs',
    biomeType: 'river_canyon',
    odometerKm: 305,
    groundHex: 0x7c5a44,
    accentHex: 0x2a5442,
    neonHex: 0x39ff14,
    solarMult: 0.9,
    hashMult: 1.0,
    geothermalBuS: 0,
    droneEtaSec: 30,
    nights: 3,
    weatherId: WEATHER_FOG,
    weatherLabel: 'Canyon Mist',
    modifierText: 'Mojave River slows fording waves -25%; mist cuts range -45%; Stalkers',
    vanX: 0,
    vanZ: 0,
    chassisCount: 3,
    innerCount: 4,
    outerCount: 5,
    lanes: [
      [{ x: -36, z: 0 }, { x: -16, z: 0 }, { x: 0, z: 0 }],
      [{ x: 0, z: 24 }, { x: 0, z: 12 }, { x: 0, z: 0 }],
    ],
    hardpoints: [
      ...buildRingHardpoints(0, 0, 3, 4, 0),
      { id: 7, x: 14, z: -14, tier: 2 },
      { id: 8, x: 10, z: -17, tier: 2 },
      { id: 9, x: -14, z: 9, tier: 2 },
      { id: 10, x: -16, z: -6, tier: 2 },
      { id: 11, x: 10, z: 15, tier: 2 },
    ],
    barrels: [],
    densityMult: 1.1,
  },
  {
    index: 4,
    name: 'Calico Mine & Barstow Hills',
    region: 'CA • Calico Basin',
    lat: 34.901,
    lon: -117.022,
    elevLabel: '628–749m',
    terrainAdvantage: 'Geothermal vent (+6 BU/s) + elevated south mine hills',
    biomeType: 'mine_hills',
    odometerKm: 245,
    groundHex: 0x6b4f3d,
    accentHex: 0x8f4b2b,
    neonHex: 0xff6b00,
    solarMult: 0.85,
    hashMult: 1.4,
    geothermalBuS: 6.0,
    droneEtaSec: 26,
    nights: 4,
    weatherId: WEATHER_CLEAR,
    weatherLabel: 'Geothermal Vent',
    modifierText: '+6.0 BU/s Geothermal + 1.40x BTC mining; +25% dense canyon waves',
    vanX: 0,
    vanZ: 0,
    chassisCount: 3,
    innerCount: 5,
    outerCount: 6,
    lanes: [
      [{ x: -34, z: -20 }, { x: -14, z: -8 }, { x: 0, z: 0 }],
      [{ x: -34, z: 20 }, { x: -14, z: 8 }, { x: 0, z: 0 }],
      [{ x: 24, z: -24 }, { x: 10, z: -10 }, { x: 0, z: 0 }],
    ],
    hardpoints: [
      ...buildRingHardpoints(0, 0, 3, 5, 0),
      { id: 8, x: -10, z: 17, tier: 2 },
      { id: 9, x: 10, z: 17, tier: 2 },
      { id: 10, x: 0, z: 16, tier: 2 },
      { id: 11, x: -17, z: -4, tier: 2 },
      { id: 12, x: 15, z: -8, tier: 2 },
      { id: 13, x: -8, z: -16, tier: 2 },
    ],
    barrels: [],
    densityMult: 1.25,
  },
  {
    index: 5,
    name: 'Victorville Mojave Narrows',
    region: 'CA • High Desert Hwy',
    lat: 34.536,
    lon: -117.291,
    elevLabel: '821–931m',
    terrainAdvantage: 'Mojave Narrows river crossing + overcast bluffs',
    biomeType: 'narrows_hwy',
    odometerKm: 180,
    groundHex: 0x5c5b56,
    accentHex: 0x45584b,
    neonHex: 0x2de2e6,
    solarMult: 0.55,
    hashMult: 1.0,
    geothermalBuS: 0,
    droneEtaSec: 22,
    nights: 4,
    weatherId: WEATHER_OVERCAST,
    weatherLabel: 'Heavy Overcast',
    modifierText: 'Cloud Crisis: Solar 0.55x — defend the Mojave River trestles!',
    vanX: 0,
    vanZ: 0,
    chassisCount: 3,
    innerCount: 5,
    outerCount: 6,
    lanes: [
      [{ x: -36, z: -10 }, { x: -14, z: -6 }, { x: 0, z: 0 }],
      [{ x: -10, z: 24 }, { x: -6, z: 12 }, { x: 0, z: 0 }],
      [{ x: 18, z: -24 }, { x: 8, z: -10 }, { x: 0, z: 0 }],
    ],
    hardpoints: [
      ...buildRingHardpoints(0, 0, 3, 5, 0),
      { id: 8, x: 17, z: -10, tier: 2 },
      { id: 9, x: -18, z: 8, tier: 2 },
      { id: 10, x: 13, z: -14, tier: 2 },
      { id: 11, x: 10, z: 14, tier: 2 },
      { id: 12, x: -10, z: -15, tier: 2 },
      { id: 13, x: -20, z: -4, tier: 2 },
    ],
    barrels: [],
    densityMult: 1.15,
  },
  {
    index: 6,
    name: 'Cajon Pass Summit',
    region: 'CA • I-15 / BNSF Cut',
    lat: 34.314,
    lon: -117.456,
    elevLabel: '891–1,457m',
    terrainAdvantage: '566m relief gorge! High ridges + rail cut chokepoints',
    biomeType: 'cajon_rail',
    odometerKm: 125,
    groundHex: 0x524c48,
    accentHex: 0x6e322a,
    neonHex: 0xb44cff,
    solarMult: 0.85,
    hashMult: 1.0,
    geothermalBuS: 0,
    droneEtaSec: 18,
    nights: 4,
    weatherId: WEATHER_EMP,
    weatherLabel: 'EMP Storm',
    modifierText: 'Cajon Gorge EMP stalls Outer turrets every 22s; Bloaters debut',
    vanX: 0,
    vanZ: 0,
    chassisCount: 3,
    innerCount: 4,
    outerCount: 7,
    lanes: [
      [{ x: -36, z: -12 }, { x: -15, z: -8 }, { x: 0, z: 0 }],
      [{ x: -36, z: -3 }, { x: -15, z: -2 }, { x: 0, z: 0 }],
      [{ x: -36, z: 6 }, { x: -15, z: 4 }, { x: 0, z: 0 }],
      [{ x: -36, z: 15 }, { x: -15, z: 10 }, { x: 0, z: 0 }],
    ],
    hardpoints: [
      ...buildRingHardpoints(0, 0, 3, 4, 0),
      { id: 7, x: 17, z: 10, tier: 2 },
      { id: 8, x: 14, z: 14, tier: 2 },
      { id: 9, x: 17, z: -10, tier: 2 },
      { id: 10, x: -14, z: -14, tier: 2 },
      { id: 11, x: -16, z: 1, tier: 2 },
      { id: 12, x: -12, z: 16, tier: 2 },
      { id: 13, x: 8, z: -16, tier: 2 },
    ],
    barrels: [],
    densityMult: 1.18,
  },
  {
    index: 7,
    name: 'San Bernardino — Santa Ana River',
    region: 'CA • Inland Empire',
    lat: 34.065,
    lon: -117.313,
    elevLabel: '271–331m',
    terrainAdvantage: 'Santa Ana River levee + 6 clickable Fuel Barrels',
    biomeType: 'refinery_river',
    odometerKm: 95,
    groundHex: 0x3f434a,
    accentHex: 0xc75b12,
    neonHex: 0xff9f1c,
    solarMult: 1.0,
    hashMult: 1.1,
    geothermalBuS: 0,
    droneEtaSec: 14,
    nights: 4,
    weatherId: WEATHER_CLEAR,
    weatherLabel: 'Refinery Haze',
    modifierText: '6 clickable Fuel Barrels (280 AoE dmg); Santa Ana River south flank',
    vanX: 0,
    vanZ: 0,
    chassisCount: 4,
    innerCount: 5,
    outerCount: 6,
    lanes: [
      [{ x: -36, z: -8 }, { x: -16, z: -4 }, { x: 0, z: 0 }],
      [{ x: -36, z: 11 }, { x: -16, z: 11 }, { x: -8, z: 5 }, { x: 0, z: 0 }],
      [{ x: 0, z: -24 }, { x: 0, z: -12 }, { x: 0, z: 0 }],
    ],
    hardpoints: [
      ...buildRingHardpoints(0, 0, 4, 5, 0),
      { id: 9, x: -10, z: -17, tier: 2 },
      { id: 10, x: 10, z: -17, tier: 2 },
      { id: 11, x: -18, z: 2, tier: 2 },
      { id: 12, x: 16, z: -8, tier: 2 },
      { id: 13, x: -14, z: 7, tier: 2 },
      { id: 14, x: 15, z: 6, tier: 2 },
    ],
    barrels: [
      { id: 0, x: -20, z: -5 },
      { id: 1, x: -12, z: -2.5 },
      { id: 2, x: -20, z: 11 },
      { id: 3, x: -11, z: 7.5 },
      { id: 4, x: 0, z: -15 },
      { id: 5, x: 2, z: -9 },
    ],
    densityMult: 1.22,
  },
  {
    index: 8,
    name: 'Pasadena Arroyo Seco Canyon',
    region: 'CA • SR-110 Approach',
    lat: 34.161,
    lon: -118.165,
    elevLabel: '243–531m',
    terrainAdvantage: 'Wooded canyon rim overlooking glowing Downtown LA',
    biomeType: 'arroyo_canyon',
    odometerKm: 22,
    groundHex: 0x3b493f,
    accentHex: 0x264234,
    neonHex: 0x00e5ff,
    solarMult: 1.05,
    hashMult: 1.0,
    geothermalBuS: 0,
    droneEtaSec: 10,
    nights: 5,
    weatherId: WEATHER_CLEAR,
    weatherLabel: 'LA Skyline Glow',
    modifierText: '360° Arroyo Seco rush; 10s Drones; Howler Matriarchs lead',
    vanX: 0,
    vanZ: 0,
    chassisCount: 4,
    innerCount: 6,
    outerCount: 6,
    lanes: [
      [{ x: -36, z: 0 }, { x: 0, z: 0 }],
      [{ x: 36, z: 0 }, { x: 0, z: 0 }],
      [{ x: 0, z: -24 }, { x: 0, z: 0 }],
      [{ x: 0, z: 24 }, { x: 0, z: 0 }],
    ],
    hardpoints: [
      ...buildRingHardpoints(0, 0, 4, 6, 0),
      { id: 10, x: -18, z: 9, tier: 2 },
      { id: 11, x: -10, z: 17, tier: 2 },
      { id: 12, x: -15, z: -9, tier: 2 },
      { id: 13, x: 14, z: -10, tier: 2 },
      { id: 14, x: 15, z: 11, tier: 2 },
      { id: 15, x: 9, z: -16, tier: 2 },
    ],
    barrels: [],
    densityMult: 1.28,
  },
  {
    index: 9,
    name: 'LA River — 6th Street Viaduct',
    region: 'CA • Downtown Los Angeles',
    lat: 34.038,
    lon: -118.227,
    elevLabel: '71–110m',
    terrainAdvantage: '6th St Viaduct spans concrete LA River into Safe City',
    biomeType: 'la_viaduct',
    odometerKm: 5,
    groundHex: 0x353b45,
    accentHex: 0x566070,
    neonHex: 0x00f5ff,
    solarMult: 1.1,
    hashMult: 1.0,
    geothermalBuS: 0,
    droneEtaSec: 8,
    nights: 4, // 3 vanguard waves + Boss wave
    weatherId: WEATHER_EMP,
    weatherLabel: 'LA Safe City Finale',
    modifierText: '3 Vanguard waves → APEX BEHEMOTH! LA Safe City Gates at +32m',
    vanX: 14,
    vanZ: 0,
    chassisCount: 4,
    innerCount: 6,
    outerCount: 8,
    lanes: [
      [{ x: -36, z: 0 }, { x: -10, z: 0 }, { x: 14, z: 0 }],
      [{ x: -36, z: -7.5 }, { x: -8, z: -7.5 }, { x: 8, z: -3.5 }, { x: 14, z: 0 }],
      [{ x: -36, z: 7.5 }, { x: -8, z: 7.5 }, { x: 8, z: 3.5 }, { x: 14, z: 0 }],
    ],
    hardpoints: buildRingHardpoints(14, 0, 4, 6, 8, true),
    barrels: [],
    densityMult: 1.25,
  },
];

// Section 5.2 All 9 Roadside Dilemma Cards
export interface DilemmaOption {
  label: string;
  desc: string;
}

export interface DilemmaCard {
  fromMap: number; // 0..8
  landmark: string;
  options: [DilemmaOption, DilemmaOption, DilemmaOption];
}

export const ROADSIDE_DILEMMAS: DilemmaCard[] = [
  {
    fromMap: 0,
    landmark: 'Nevada Stateline — Stranded EV Convoy',
    options: [
      { label: 'Siphon High-Volt Pack', desc: '+200 BU max battery permanently; Ivanpah Night 1 spawns +6 Sprinters.' },
      { label: 'Strip Copper Wiring', desc: '+140 ₿ instant.' },
      { label: 'Keep Moving to I-15', desc: 'Full Van repair + +90 Ammo.' },
    ],
  },
  {
    fromMap: 1,
    landmark: 'Nipton Road — Overturned CHP Cruiser',
    options: [
      { label: 'Crack Armory Safe', desc: '+320 Ammo & +1 Kinetic Kit; start Mountain Pass at 50% Battery.' },
      { label: 'Grab Tactical Vest', desc: '+100 Max Van HP.' },
      { label: 'Quick Scavenge', desc: '+120 Ammo + +60 ₿.' },
    ],
  },
  {
    fromMap: 2,
    landmark: 'Zzyzx Radio Relay Tower',
    options: [
      { label: 'Download LA Safe City Intel', desc: 'Free Recon ALL nights of Afton Canyon; -80 ₿.' },
      { label: 'Salvage Floodlight Array', desc: '+1 Free Floodlight Sentry in cargo.' },
      { label: 'Rest & Recharge', desc: 'Start Afton Canyon at 100% Battery.' },
    ],
  },
  {
    fromMap: 3,
    landmark: 'Barstow Flooded Server Bunker',
    options: [
      { label: 'Salvage ASIC Blades', desc: '+15% permanent BTC rate; +10 base heat floor.' },
      { label: 'Extract Cooling Gel', desc: 'Heat cools 30% faster at Calico Mine.' },
      { label: 'Sell Scrap Boards', desc: '+180 ₿ instant.' },
    ],
  },
  {
    fromMap: 4,
    landmark: 'Kramer Junction Solar Depot',
    options: [
      { label: 'Overload Super-Capacitor', desc: 'Start Mojave Narrows at 150% Battery; -15% Van HP.' },
      { label: 'Bolt Portable Panel', desc: 'Mojave Narrows Solar mult boosted 0.55x → 0.72x.' },
      { label: 'Collect Spare Cells', desc: '+2 Emergency Li-Ion Cells (+700 BU reserve).' },
    ],
  },
  {
    fromMap: 5,
    landmark: 'Derailed BNSF Flatbed',
    options: [
      { label: 'Prototype EMP Shell', desc: 'Reset CDs + +25% Energy DMG in Cajon Pass; Market scarcity +1.0.' },
      { label: 'Haul Armor Plating', desc: '+150 Max Van HP & full repair.' },
      { label: 'Take Ammo Pallets', desc: '+300 Ammo.' },
    ],
  },
  {
    fromMap: 6,
    landmark: 'San Bernardino Tanker Crash',
    options: [
      { label: 'Rig Fuel Siphons', desc: 'Refinery barrels deal 2x blast radius; +1 Spitter/wave.' },
      { label: 'Salvage High-Octane', desc: "Mom's Strafe Run CD -25% at Santa Ana River." },
      { label: 'Bypass Quietly', desc: '+160 ₿ & full Battery.' },
    ],
  },
  {
    fromMap: 7,
    landmark: 'Foothill Fwy (I-210) Checkpoint',
    options: [
      { label: 'Black-Market Overdrive', desc: 'Tier-3 upgrades -20% ₿ in Arroyo Seco; Van starts 75% HP.' },
      { label: 'Link LA Drone Relay', desc: 'Drone flight time cut to 6s in Arroyo Seco.' },
      { label: 'Field Maintenance', desc: 'Full Van repair + +220 Ammo.' },
    ],
  },
  {
    fromMap: 8,
    landmark: '6th Street Viaduct Toll Plaza',
    options: [
      { label: 'Commit Everything for LA', desc: 'Convert 50% ₿ into +35% Battery Cap & +400 Ammo for Boss.' },
      { label: 'Fortify Chassis', desc: 'Free 4 Chassis Slots (or +250 ₿ if maxed).' },
      { label: 'Full Prep', desc: '100% Van HP, 100% Battery, +180 Ammo.' },
    ],
  },
];
