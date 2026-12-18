import { ScenarioId } from '../state/GameState';

export const TILE_SIZE = 64;
export const GRID_COLS = 40;
export const GRID_ROWS = 28;
export const WORLD_W = GRID_COLS * TILE_SIZE; // 2560
export const WORLD_H = GRID_ROWS * TILE_SIZE; // 1792

// 2x2 Command Core occupies cols 19..20, rows 13..14 -> center (1280, 896)
export const CORE_COL = 19;
export const CORE_ROW = 13;
export const CORE_X = (CORE_COL + 1) * TILE_SIZE; // 1280
export const CORE_Y = (CORE_ROW + 1) * TILE_SIZE; // 896

export type TileKind =
  | 'ground'
  | 'road'
  | 'yard'
  | 'wall_ruin'
  | 'water'
  | 'solar_pad'
  | 'toxic';

export interface BarrelProp {
  id: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  alive: boolean;
}

export interface StreetLampProp {
  x: number;
  y: number;
  color: string;
}

export interface TopDownMap {
  scenarioId: ScenarioId;
  tiles: TileKind[]; // length GRID_COLS * GRID_ROWS
  lamps: StreetLampProp[];
  barrels: BarrelProp[];
  spawnPoints: { x: number; y: number }[];
}

export function tileIdx(col: number, row: number): number {
  return row * GRID_COLS + col;
}

export function inBounds(col: number, row: number): boolean {
  return col >= 0 && col < GRID_COLS && row >= 0 && row < GRID_ROWS;
}

export function isCoreTile(col: number, row: number): boolean {
  return col >= CORE_COL && col <= CORE_COL + 1 && row >= CORE_ROW && row <= CORE_ROW + 1;
}

export function isSolidTerrain(kind: TileKind): boolean {
  return kind === 'wall_ruin' || kind === 'water';
}

export function generateSectorMap(scenarioId: ScenarioId): TopDownMap {
  const tiles: TileKind[] = new Array(GRID_COLS * GRID_ROWS).fill('ground');

  const setTile = (c: number, r: number, kind: TileKind) => {
    if (inBounds(c, r)) tiles[tileIdx(c, r)] = kind;
  };
  const fillRect = (c0: number, r0: number, w: number, h: number, kind: TileKind) => {
    for (let r = r0; r < r0 + h; r++) {
      for (let c = c0; c < c0 + w; c++) {
        setTile(c, r, kind);
      }
    }
  };

  if (scenarioId === 'outpost') {
    // 4-way asphalt highways
    fillRect(18, 0, 4, GRID_ROWS, 'road');
    fillRect(0, 12, GRID_COLS, 4, 'road');
    // Central compound concrete apron
    fillRect(15, 9, 10, 10, 'yard');
    // Corner ruined factory L-walls creating tactical flank funnels
    fillRect(6, 4, 6, 2, 'wall_ruin');
    fillRect(6, 6, 2, 4, 'wall_ruin');
    fillRect(28, 4, 6, 2, 'wall_ruin');
    fillRect(32, 6, 2, 4, 'wall_ruin');
    fillRect(6, 22, 6, 2, 'wall_ruin');
    fillRect(6, 18, 2, 4, 'wall_ruin');
    fillRect(28, 22, 6, 2, 'wall_ruin');
    fillRect(32, 18, 2, 4, 'wall_ruin');
    // Inner cover pillars
    fillRect(13, 6, 2, 2, 'wall_ruin');
    fillRect(25, 6, 2, 2, 'wall_ruin');
    fillRect(13, 20, 2, 2, 'wall_ruin');
    fillRect(25, 20, 2, 2, 'wall_ruin');
  } else if (scenarioId === 'blizzard') {
    // Diagonal/perimeter power roads
    fillRect(18, 0, 4, GRID_ROWS, 'road');
    fillRect(0, 12, GRID_COLS, 4, 'road');
    fillRect(14, 8, 12, 12, 'yard');
    // Concrete substation bays
    fillRect(8, 3, 2, 6, 'wall_ruin');
    fillRect(30, 3, 2, 6, 'wall_ruin');
    fillRect(8, 19, 2, 6, 'wall_ruin');
    fillRect(30, 19, 2, 6, 'wall_ruin');
    fillRect(11, 10, 2, 2, 'wall_ruin');
    fillRect(27, 10, 2, 2, 'wall_ruin');
    fillRect(11, 16, 2, 2, 'wall_ruin');
    fillRect(27, 16, 2, 2, 'wall_ruin');
    fillRect(15, 4, 2, 2, 'wall_ruin');
    fillRect(23, 22, 2, 2, 'wall_ruin');
  } else if (scenarioId === 'bridge') {
    // Twin vertical rivers flanking the island compound with 3 bridged avenues!
    fillRect(7, 0, 3, GRID_ROWS, 'water');
    fillRect(30, 0, 3, GRID_ROWS, 'water');
    // Top, Center, Bottom horizontal highways spanning rivers
    fillRect(0, 4, GRID_COLS, 3, 'road');
    fillRect(0, 12, GRID_COLS, 4, 'road');
    fillRect(0, 21, GRID_COLS, 3, 'road');
    fillRect(14, 8, 12, 12, 'yard');
    // Bridgehead ruined concrete bunkers
    fillRect(11, 8, 2, 3, 'wall_ruin');
    fillRect(11, 17, 2, 3, 'wall_ruin');
    fillRect(27, 8, 2, 3, 'wall_ruin');
    fillRect(27, 17, 2, 3, 'wall_ruin');
  } else {
    // Toxic Bio-Ruins: winding containment rooms + glowing toxic pools
    fillRect(18, 0, 4, GRID_ROWS, 'road');
    fillRect(0, 12, GRID_COLS, 4, 'road');
    fillRect(15, 9, 10, 10, 'yard');
    // Bio-containment walls
    fillRect(9, 4, 5, 2, 'wall_ruin');
    fillRect(26, 4, 5, 2, 'wall_ruin');
    fillRect(9, 22, 5, 2, 'wall_ruin');
    fillRect(26, 22, 5, 2, 'wall_ruin');
    fillRect(5, 8, 2, 4, 'wall_ruin');
    fillRect(33, 8, 2, 4, 'wall_ruin');
    fillRect(5, 16, 2, 4, 'wall_ruin');
    fillRect(33, 16, 2, 4, 'wall_ruin');
    // Toxic pools along outer yards (slow down & burn unprotected steps)
    fillRect(11, 7, 3, 2, 'toxic');
    fillRect(26, 7, 3, 2, 'toxic');
    fillRect(11, 19, 3, 2, 'toxic');
    fillRect(26, 19, 3, 2, 'toxic');
  }

  // Always restore the Command Core yard & Solar Booster Pads around the base
  fillRect(17, 11, 6, 6, 'yard');
  const solarPads: [number, number][] = [
    [16, 10],
    [23, 10],
    [16, 17],
    [23, 17],
    [15, 13],
    [24, 14],
  ];
  for (const [sc, sr] of solarPads) {
    setTile(sc, sr, 'solar_pad');
  }

  // Warm overhead streetlamps along approaches & compound corners
  const lampTiles: [number, number][] = [
    [17, 10],
    [23, 10],
    [17, 17],
    [23, 17],
    [17, 4],
    [22, 4],
    [17, 23],
    [22, 23],
    [7, 11],
    [7, 16],
    [32, 11],
    [32, 16],
  ];
  const lamps: StreetLampProp[] = lampTiles.map(([c, r]) => ({
    x: (c + 0.5) * TILE_SIZE,
    y: (r + 0.5) * TILE_SIZE,
    color: scenarioId === 'blizzard' ? '#bae6fd' : scenarioId === 'toxic' ? '#86efac' : '#fde68a',
  }));

  // Explosive red barrels at strategic road choke points
  const barrelTiles: [number, number][] = [
    [19, 6],
    [20, 21],
    [11, 13],
    [28, 14],
    [14, 7],
    [25, 20],
  ];
  const barrels: BarrelProp[] = [];
  let barrelId = 1;
  for (const [bc, br] of barrelTiles) {
    if (!isSolidTerrain(tiles[tileIdx(bc, br)])) {
      barrels.push({
        id: barrelId++,
        x: (bc + 0.5) * TILE_SIZE,
        y: (br + 0.5) * TILE_SIZE,
        hp: 60,
        maxHp: 60,
        alive: true,
      });
    }
  }

  // Edge spawn coordinates avoiding solid terrain tiles
  const spawnPoints: { x: number; y: number }[] = [];
  for (let c = 2; c < GRID_COLS - 2; c += 2) {
    if (!isSolidTerrain(tiles[tileIdx(c, 0)])) {
      spawnPoints.push({ x: (c + 0.5) * TILE_SIZE, y: 24 });
    }
    if (!isSolidTerrain(tiles[tileIdx(c, GRID_ROWS - 1)])) {
      spawnPoints.push({ x: (c + 0.5) * TILE_SIZE, y: WORLD_H - 24 });
    }
  }
  for (let r = 2; r < GRID_ROWS - 2; r += 2) {
    if (!isSolidTerrain(tiles[tileIdx(0, r)])) {
      spawnPoints.push({ x: 24, y: (r + 0.5) * TILE_SIZE });
    }
    if (!isSolidTerrain(tiles[tileIdx(GRID_COLS - 1, r)])) {
      spawnPoints.push({ x: WORLD_W - 24, y: (r + 0.5) * TILE_SIZE });
    }
  }

  return { scenarioId, tiles, lamps, barrels, spawnPoints };
}

/**
 * Zero-allocation Bucketed Dijkstra Flow-Field targeting the 2x2 Command Core.
 * - Ruin walls & water: impassable
 * - Open tiles: cost 1 (toxic: 2)
 * - Player structures / barricades: cost 14 (zombies detour around open mazes, or smash straight through sealed walls!)
 */
export class FlowField {
  public readonly dist = new Uint16Array(GRID_COLS * GRID_ROWS);
  public readonly dirX = new Float32Array(GRID_COLS * GRID_ROWS);
  public readonly dirY = new Float32Array(GRID_COLS * GRID_ROWS);

  private static readonly NUM_BUCKETS = 64;
  private buckets: number[][] = Array.from({ length: FlowField.NUM_BUCKETS }, () => []);

  public rebuild(map: TopDownMap, blockedMask: Uint8Array): void {
    const N = GRID_COLS * GRID_ROWS;
    this.dist.fill(65535);
    for (let b = 0; b < FlowField.NUM_BUCKETS; b++) {
      this.buckets[b].length = 0;
    }

    // Seed all 4 Command Core tiles at distance 0
    for (let r = CORE_ROW; r <= CORE_ROW + 1; r++) {
      for (let c = CORE_COL; c <= CORE_COL + 1; c++) {
        const idx = tileIdx(c, r);
        this.dist[idx] = 0;
        this.buckets[0].push(idx);
      }
    }

    let currentDist = 0;
    let remaining = 4;
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];

    let emptyRun = 0;
    while (remaining > 0 && emptyRun < FlowField.NUM_BUCKETS) {
      const bucket = this.buckets[currentDist % FlowField.NUM_BUCKETS];
      if (bucket.length === 0) {
        currentDist++;
        emptyRun++;
        continue;
      }
      emptyRun = 0;

      for (let bi = 0; bi < bucket.length; bi++) {
        const cur = bucket[bi];
        remaining--;
        if (this.dist[cur] < currentDist) continue;

        const cc = cur % GRID_COLS;
        const cr = (cur / GRID_COLS) | 0;

        for (let d = 0; d < 4; d++) {
          const nc = cc + dirs[d][0];
          const nr = cr + dirs[d][1];
          if (!inBounds(nc, nr)) continue;

          const nIdx = tileIdx(nc, nr);
          const kind = map.tiles[nIdx];
          if (isSolidTerrain(kind)) continue;

          let stepCost = kind === 'toxic' ? 2 : 1;
          if (blockedMask[nIdx] === 1) stepCost = 14;

          const nd = currentDist + stepCost;
          if (nd < this.dist[nIdx] && nd < N * 15) {
            this.dist[nIdx] = nd;
            this.buckets[nd % FlowField.NUM_BUCKETS].push(nIdx);
            remaining++;
          }
        }
      }
      bucket.length = 0;
      currentDist++;
    }

    // Compute smooth direction vectors pointing toward lowest-cost neighbor
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        const idx = tileIdx(c, r);
        if (isCoreTile(c, r)) {
          this.dirX[idx] = 0;
          this.dirY[idx] = 0;
          continue;
        }
        let bestDist = this.dist[idx];
        let bx = 0;
        let by = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (dc === 0 && dr === 0) continue;
            const nc = c + dc;
            const nr = r + dr;
            if (!inBounds(nc, nr)) continue;
            // Avoid corner-clipping diagonal ruin walls
            if (dc !== 0 && dr !== 0) {
              if (
                isSolidTerrain(map.tiles[tileIdx(c + dc, r)]) ||
                isSolidTerrain(map.tiles[tileIdx(c, r + dr)])
              ) {
                continue;
              }
            }
            const nd = this.dist[tileIdx(nc, nr)];
            if (nd < bestDist) {
              bestDist = nd;
              bx = dc;
              by = dr;
            }
          }
        }
        const len = Math.hypot(bx, by);
        if (len > 0) {
          this.dirX[idx] = bx / len;
          this.dirY[idx] = by / len;
        } else {
          // Fallback vector pointing directly at Command Core center
          const cx = (c + 0.5) * TILE_SIZE;
          const cy = (r + 0.5) * TILE_SIZE;
          const dx = CORE_X - cx;
          const dy = CORE_Y - cy;
          const cl = Math.hypot(dx, dy) || 1;
          this.dirX[idx] = dx / cl;
          this.dirY[idx] = dy / cl;
        }
      }
    }
  }

  public sampleDir(wx: number, wy: number): { dx: number; dy: number } {
    const c = Math.max(0, Math.min(GRID_COLS - 1, (wx / TILE_SIZE) | 0));
    const r = Math.max(0, Math.min(GRID_ROWS - 1, (wy / TILE_SIZE) | 0));
    const idx = tileIdx(c, r);
    return { dx: this.dirX[idx], dy: this.dirY[idx] };
  }
}
