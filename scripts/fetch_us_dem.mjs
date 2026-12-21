#!/usr/bin/env node
// Fetches real Copernicus 90m DEM elevation grids from Open-Meteo Elevation API
// for all 10 real US Southwest waypoints along the I-15 / Route 66 corridor to Los Angeles Safe City,
// and bakes them into src/sim/RealTerrainData.ts (zero runtime network calls).

import fs from 'node:fs';
import path from 'node:path';

const GRID_W = 9; // X: West (-39) -> East (+39)
const GRID_H = 7; // Z: North (-27) -> South (+27)
const WORLD_HALF_X = 39.0;
const WORLD_HALF_Z = 27.0;

const WAYPOINTS = [
  {
    index: 0,
    shortName: 'Boulder City',
    state: 'NV',
    lat: 35.978,
    lon: -114.832,
    spanLat: 0.016,
    spanLon: 0.024,
    reliefScale: 4.8,
    svgPos: { x: 248, y: 42 },
    river: {
      kind: 'gorge',
      label: 'Colorado Gorge',
      // South-east gorge edge flanking the Hoover Dam approach
      pts: [
        [8, 28],
        [18, 21],
        [30, 15],
        [42, 10],
      ],
      width: 6.2,
      waterY: -1.15,
      depth: 1.55,
      bridges: [],
      fordSlow: false,
    },
  },
  {
    index: 1,
    shortName: 'Ivanpah Flats',
    state: 'CA',
    lat: 35.556,
    lon: -115.462,
    spanLat: 0.018,
    spanLon: 0.026,
    reliefScale: 4.6,
    svgPos: { x: 222, y: 66 },
    river: null,
  },
  {
    index: 2,
    shortName: 'Mountain Pass',
    state: 'CA',
    lat: 35.47,
    lon: -115.545,
    spanLat: 0.018,
    spanLon: 0.024,
    reliefScale: 5.8,
    svgPos: { x: 205, y: 78 },
    river: null,
  },
  {
    index: 3,
    shortName: 'Afton Canyon',
    state: 'CA',
    lat: 35.039,
    lon: -116.382,
    spanLat: 0.016,
    spanLon: 0.024,
    reliefScale: 5.4,
    svgPos: { x: 170, y: 98 },
    river: {
      kind: 'river',
      label: 'Mojave River',
      pts: [
        [-42, -13],
        [-18, -9],
        [-4, -2],
        [12, 8],
        [42, 12],
      ],
      width: 5.4,
      waterY: -0.65,
      depth: 1.25,
      bridges: [
        { x: -16, z: 0, rotY: 0, w: 7.5, l: 5.2 },
        { x: 0, z: 12, rotY: Math.PI / 2, w: 6.2, l: 5.2 },
      ],
      fordSlow: true,
    },
  },
  {
    index: 4,
    shortName: 'Calico Mine',
    state: 'CA',
    lat: 34.901,
    lon: -117.022,
    spanLat: 0.017,
    spanLon: 0.025,
    reliefScale: 5.6,
    svgPos: { x: 140, y: 112 },
    river: null,
  },
  {
    index: 5,
    shortName: 'Mojave Narrows',
    state: 'CA',
    lat: 34.536,
    lon: -117.291,
    spanLat: 0.016,
    spanLon: 0.024,
    reliefScale: 4.8,
    svgPos: { x: 122, y: 132 },
    river: {
      kind: 'river',
      label: 'Mojave Narrows',
      pts: [
        [-22, -28],
        [-14, -10],
        [-12, 6],
        [-2, 20],
        [8, 28],
      ],
      width: 4.8,
      waterY: -0.7,
      depth: 1.2,
      bridges: [
        { x: -14, z: -6, rotY: 0.22, w: 7.0, l: 5.0 },
        { x: -6, z: 12, rotY: 0.7, w: 6.5, l: 4.8 },
      ],
      fordSlow: true,
    },
  },
  {
    index: 6,
    shortName: 'Cajon Pass',
    state: 'CA',
    lat: 34.314,
    lon: -117.456,
    spanLat: 0.018,
    spanLon: 0.025,
    reliefScale: 6.0,
    svgPos: { x: 108, y: 149 },
    river: null,
  },
  {
    index: 7,
    shortName: 'San Bernardino',
    state: 'CA',
    lat: 34.065,
    lon: -117.313,
    spanLat: 0.016,
    spanLon: 0.024,
    reliefScale: 4.2,
    svgPos: { x: 126, y: 168 },
    river: {
      kind: 'river',
      label: 'Santa Ana River',
      pts: [
        [-42, 16],
        [-18, 12],
        [2, 10],
        [22, 13],
        [42, 18],
      ],
      width: 4.6,
      waterY: -0.68,
      depth: 1.18,
      bridges: [
        { x: -16, z: 11, rotY: 0.1, w: 6.8, l: 4.8 },
      ],
      fordSlow: true,
    },
  },
  {
    index: 8,
    shortName: 'Arroyo Seco',
    state: 'CA',
    lat: 34.161,
    lon: -118.165,
    spanLat: 0.017,
    spanLon: 0.024,
    reliefScale: 5.5,
    svgPos: { x: 76, y: 162 },
    river: null,
  },
  {
    index: 9,
    shortName: 'LA 6th St Viaduct',
    state: 'CA',
    lat: 34.038,
    lon: -118.227,
    spanLat: 0.014,
    spanLon: 0.02,
    reliefScale: 3.4,
    svgPos: { x: 56, y: 178 },
    river: {
      kind: 'la_river',
      label: 'LA River Channel',
      pts: [
        [2, -28],
        [2, 0],
        [2, 28],
      ],
      width: 11.5,
      waterY: -2.1,
      depth: 2.6,
      bridges: [],
      fordSlow: false,
    },
  },
];

async function fetchGrid(wp) {
  const lats = [];
  const lons = [];
  // Row-major: row 0 = North (Z = -WORLD_HALF_Z), row H-1 = South (Z = +WORLD_HALF_Z)
  for (let r = 0; r < GRID_H; r++) {
    const v = r / (GRID_H - 1); // 0..1 north->south
    const lat = wp.lat + (0.5 - v) * wp.spanLat * 2;
    for (let c = 0; c < GRID_W; c++) {
      const u = c / (GRID_W - 1); // 0..1 west->east
      const lon = wp.lon + (u - 0.5) * wp.spanLon * 2;
      lats.push(lat.toFixed(5));
      lons.push(lon.toFixed(5));
    }
  }
  const url = `https://api.open-meteo.com/v1/elevation?latitude=${lats.join(',')}&longitude=${lons.join(',')}`;
  const res = await fetch(url, { headers: { 'User-Agent': 'ZomVibe-SolarConvoy/1.0' } });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${wp.shortName}: ${await res.text()}`);
  }
  const data = await res.json();
  if (!Array.isArray(data.elevation) || data.elevation.length !== GRID_W * GRID_H) {
    throw new Error(`Invalid elevation payload for ${wp.shortName}: ${JSON.stringify(data).slice(0, 180)}`);
  }
  const elevM = data.elevation.map((n) => {
    const v = Number(n);
    if (!Number.isFinite(v)) throw new Error(`Non-finite elevation for ${wp.shortName}: ${n}`);
    return Math.round(v * 10) / 10;
  });
  const minElevM = Math.min(...elevM);
  const maxElevM = Math.max(...elevM);
  const meanElevM = Math.round((elevM.reduce((a, b) => a + b, 0) / elevM.length) * 10) / 10;
  return { ...wp, elevM, minElevM, maxElevM, meanElevM };
}

function generateTs(results) {
  const entries = results
    .map((m) => {
      const riverBlock = m.river
        ? `{
      kind: '${m.river.kind}',
      label: '${m.river.label}',
      pts: ${JSON.stringify(m.river.pts)},
      width: ${m.river.width},
      waterY: ${m.river.waterY},
      depth: ${m.river.depth},
      bridges: ${JSON.stringify(m.river.bridges)},
      fordSlow: ${m.river.fordSlow},
    }`
        : 'null';
      return `  {
    index: ${m.index},
    shortName: '${m.shortName}',
    state: '${m.state}',
    lat: ${m.lat},
    lon: ${m.lon},
    minElevM: ${m.minElevM},
    maxElevM: ${m.maxElevM},
    meanElevM: ${m.meanElevM},
    reliefScale: ${m.reliefScale},
    svgPos: { x: ${m.svgPos.x}, y: ${m.svgPos.y} },
    river: ${riverBlock},
    elevM: [${m.elevM.join(', ')}],
  }`;
    })
    .join(',\n');

  return `// AUTO-GENERATED by scripts/fetch_us_dem.mjs from real Copernicus 90m DEM (Open-Meteo Elevation API)
// Zero runtime network calls. Real US Southwest elevation grids along I-15 -> Los Angeles Safe City.

export const TERRAIN_GRID_W = ${GRID_W};
export const TERRAIN_GRID_H = ${GRID_H};
export const WORLD_HALF_X = ${WORLD_HALF_X};
export const WORLD_HALF_Z = ${WORLD_HALF_Z};

export interface RiverBridgeDef {
  x: number;
  z: number;
  rotY: number;
  w: number;
  l: number;
}

export interface RiverDef {
  kind: 'gorge' | 'river' | 'la_river';
  label: string;
  pts: [number, number][];
  width: number;
  waterY: number;
  depth: number;
  bridges: RiverBridgeDef[];
  fordSlow: boolean;
}

export interface RealTerrainMap {
  index: number;
  shortName: string;
  state: string;
  lat: number;
  lon: number;
  minElevM: number;
  maxElevM: number;
  meanElevM: number;
  reliefScale: number;
  svgPos: { x: number; y: number };
  river: RiverDef | null;
  elevM: number[]; // length 63 (9 x 7, row-major North->South, West->East)
}

export const REAL_TERRAIN_MAPS: RealTerrainMap[] = [
${entries}
];

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1e-6)));
  return t * t * (3 - 2 * t);
}

function distToSegmentSq(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const abx = bx - ax;
  const abz = bz - az;
  const apx = px - ax;
  const apz = pz - az;
  const abLenSq = abx * abx + abz * abz;
  const t = abLenSq > 1e-6 ? Math.max(0, Math.min(1, (apx * abx + apz * abz) / abLenSq)) : 0;
  const cx = ax + abx * t;
  const cz = az + abz * t;
  const dx = px - cx;
  const dz = pz - cz;
  return dx * dx + dz * dz;
}

export function distToPolyline(px: number, pz: number, pts: { x: number; z: number }[] | [number, number][]): number {
  let minSq = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const ax = Array.isArray(p0) ? p0[0] : p0.x;
    const az = Array.isArray(p0) ? p0[1] : p0.z;
    const bx = Array.isArray(p1) ? p1[0] : p1.x;
    const bz = Array.isArray(p1) ? p1[1] : p1.z;
    const dSq = distToSegmentSq(px, pz, ax, az, bx, bz);
    if (dSq < minSq) minSq = dSq;
  }
  return Math.sqrt(minSq);
}

export function sampleRawDemNormalized(mapIdx: number, x: number, z: number): number {
  const m = REAL_TERRAIN_MAPS[mapIdx] || REAL_TERRAIN_MAPS[0];
  const u = Math.max(0, Math.min(1, (x + WORLD_HALF_X) / (WORLD_HALF_X * 2)));
  const v = Math.max(0, Math.min(1, (z + WORLD_HALF_Z) / (WORLD_HALF_Z * 2)));
  const gx = u * (TERRAIN_GRID_W - 1);
  const gz = v * (TERRAIN_GRID_H - 1);
  const x0 = Math.floor(gx);
  const z0 = Math.floor(gz);
  const x1 = Math.min(TERRAIN_GRID_W - 1, x0 + 1);
  const z1 = Math.min(TERRAIN_GRID_H - 1, z0 + 1);
  const fx = gx - x0;
  const fz = gz - z0;

  const h00 = m.elevM[z0 * TERRAIN_GRID_W + x0];
  const h10 = m.elevM[z0 * TERRAIN_GRID_W + x1];
  const h01 = m.elevM[z1 * TERRAIN_GRID_W + x0];
  const h11 = m.elevM[z1 * TERRAIN_GRID_W + x1];
  const top = h00 + (h10 - h00) * fx;
  const bot = h01 + (h11 - h01) * fx;
  const elev = top + (bot - top) * fz;
  const span = Math.max(12, m.maxElevM - m.minElevM);
  return Math.max(0, Math.min(1, (elev - m.minElevM) / span));
}

export function isOnBridge(mapIdx: number, x: number, z: number): boolean {
  const m = REAL_TERRAIN_MAPS[mapIdx];
  if (!m || !m.river) return false;
  if (m.river.kind === 'la_river') {
    // 6th Street Viaduct deck spans Z in [-9, +9] over the LA River
    return Math.abs(z) <= 9.2;
  }
  for (const br of m.river.bridges) {
    const dx = x - br.x;
    const dz = z - br.z;
    const c = Math.cos(-br.rotY);
    const s = Math.sin(-br.rotY);
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    if (Math.abs(lx) <= br.w * 0.55 && Math.abs(lz) <= br.l * 0.55) return true;
  }
  return false;
}

export function isRiverChannel(mapIdx: number, x: number, z: number): boolean {
  const m = REAL_TERRAIN_MAPS[mapIdx];
  if (!m || !m.river) return false;
  if (isOnBridge(mapIdx, x, z)) return false;
  return distToPolyline(x, z, m.river.pts) <= m.river.width * 0.52;
}

export function isInRiverFord(mapIdx: number, x: number, z: number): boolean {
  const m = REAL_TERRAIN_MAPS[mapIdx];
  if (!m || !m.river || !m.river.fordSlow) return false;
  return isRiverChannel(mapIdx, x, z);
}

export function sampleTerrainHeight(
  mapIdx: number,
  x: number,
  z: number,
  lanes: { x: number; z: number }[][],
  vanX: number,
  vanZ: number
): number {
  const m = REAL_TERRAIN_MAPS[mapIdx] || REAL_TERRAIN_MAPS[0];

  // Map 10: Iconic 6th Street Viaduct deck (Y=0) spanning recessed concrete LA River channel (-2.6m)
  if (m.index === 9) {
    const onDeck = Math.abs(z) <= 9.2;
    if (onDeck) return 0.0;
    const dRiv = distToPolyline(x, z, m.river!.pts);
    if (dRiv <= 6.2) return -m.river!.depth;
    if (dRiv <= 9.5) {
      const bank = smoothstep(6.2, 9.5, dRiv);
      return -m.river!.depth * (1 - bank);
    }
    const raw = sampleRawDemNormalized(mapIdx, x, z);
    return raw * 1.4;
  }

  // Real Copernicus DEM normalized height, centered relative to valley floor
  const norm = sampleRawDemNormalized(mapIdx, x, z);
  const centerNorm = sampleRawDemNormalized(mapIdx, vanX, vanZ);
  let h = (norm - centerNorm * 0.62) * m.reliefScale;

  // Amplify outer canyon/mountain framing naturally while keeping center playable
  const distVan = Math.hypot(x - vanX, z - vanZ);
  const outerBoost = smoothstep(13.5, 31.0, distVan) * 1.45;
  h += outerBoost * Math.max(0.15, norm);

  // Subtle natural pass carving along real highway/canyon lanes
  let minLaneDist = Infinity;
  for (let i = 0; i < lanes.length; i++) {
    const d = distToPolyline(x, z, lanes[i]);
    if (d < minLaneDist) minLaneDist = d;
  }
  const laneCarve = 1.0 - smoothstep(1.8, 5.2, minLaneDist);
  // Keep gentle highway grade rather than totally flat
  h = h * (1.0 - laneCarve * 0.78) + Math.min(0.65, Math.max(-0.15, h * 0.22)) * laneCarve;

  // Smooth Van staging pad around (vanX, vanZ)
  const vanFlatten = 1.0 - smoothstep(3.8, 7.6, distVan);
  h *= 1.0 - vanFlatten;

  // Carve real river/gorge channel (skip carving where bridges cross)
  if (m.river) {
    const dRiv = distToPolyline(x, z, m.river.pts);
    const halfW = m.river.width * 0.5;
    if (dRiv < halfW + 2.8) {
      const riverMask = 1.0 - smoothstep(halfW * 0.55, halfW + 2.6, dRiv);
      const bridgeMask = isOnBridge(mapIdx, x, z) ? 1.0 : 0.0;
      const carve = riverMask * (1.0 - bridgeMask);
      const bedY = -m.river.depth;
      h = h * (1.0 - carve) + bedY * carve;
    }
  }

  return Math.max(-2.6, Math.min(6.2, h));
}

export function isMountainBlocker(
  mapIdx: number,
  x: number,
  z: number,
  lanes: { x: number; z: number }[][],
  vanX: number,
  vanZ: number
): boolean {
  const m = REAL_TERRAIN_MAPS[mapIdx];
  if (!m || m.index === 9) return false;
  if (Math.hypot(x - vanX, z - vanZ) <= 6.0) return false;
  return sampleTerrainHeight(mapIdx, x, z, lanes, vanX, vanZ) >= 1.95;
}

export function getHardpointElevationBonus(
  mapIdx: number,
  x: number,
  z: number,
  lanes: { x: number; z: number }[][],
  vanX: number,
  vanZ: number
): number {
  const m = REAL_TERRAIN_MAPS[mapIdx];
  if (!m || m.index === 9) return 0;
  const h = sampleTerrainHeight(mapIdx, x, z, lanes, vanX, vanZ);
  if (h < 0.72) return 0;
  // Scale +10% at 0.72m ridge up to +22% at 2.6m+ mountain bluff
  const bonus = 0.1 + smoothstep(0.72, 2.6, h) * 0.12;
  return Math.round(bonus * 100) / 100;
}

export function getTerrainTacticalTag(
  mapIdx: number,
  hpTier: 0 | 1 | 2,
  x: number,
  z: number,
  lanes: { x: number; z: number }[][],
  vanX: number,
  vanZ: number
): string {
  if (hpTier === 0) return 'ROOF CHASSIS • NO CABLE';
  const m = REAL_TERRAIN_MAPS[mapIdx];
  if (m && m.index === 9) return 'VIADUCT DECK • BRIDGEHEAD';
  const bonus = getHardpointElevationBonus(mapIdx, x, z, lanes, vanX, vanZ);
  if (bonus >= 0.1) return \`⛰️ HIGH GROUND +\${Math.round(bonus * 100)}% RNG\`;
  if (m && m.river && distToPolyline(x, z, m.river.pts) <= m.river.width * 0.85 + 3.8) {
    return '🌉 RIVER CHOKEPOINT';
  }
  return hpTier === 2 ? 'OUTER RIDGE PERIMETER' : 'VALLEY PERIMETER';
}
`;
}

async function main() {
  console.log('Fetching real Copernicus 90m DEM elevation data from Open-Meteo for 10 US waypoints...');
  const results = [];
  for (const wp of WAYPOINTS) {
    const r = await fetchGrid(wp);
    console.log(
      `  M${r.index + 1} ${r.shortName}, ${r.state} (${r.lat}, ${r.lon}): min=${r.minElevM}m max=${r.maxElevM}m mean=${r.meanElevM}m relief=${(r.maxElevM - r.minElevM).toFixed(1)}m`
    );
    results.push(r);
    await new Promise((res) => setTimeout(res, 150));
  }
  const outPath = path.resolve(process.cwd(), 'src/sim/RealTerrainData.ts');
  fs.writeFileSync(outPath, generateTs(results), 'utf8');
  console.log(`Wrote ${outPath} successfully.`);
}

main().catch((err) => {
  console.error('DEM fetch failed:', err.message);
  process.exit(1);
});
