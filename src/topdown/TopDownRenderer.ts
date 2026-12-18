import { ScenarioConfig, ScenarioId } from '../state/GameState';
import {
  CORE_COL,
  CORE_ROW,
  CORE_X,
  CORE_Y,
  GRID_COLS,
  GRID_ROWS,
  TILE_SIZE,
  WORLD_H,
  WORLD_W,
  inBounds,
  tileIdx,
} from './MapData';
import {
  PlacedStructure,
  TopDownEngine,
  isTurretKind,
} from './TopDownEngine';

interface WeatherParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  len: number;
}

export class TopDownRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;

  private terrainCanvas: HTMLCanvasElement;
  private terrainCtx: CanvasRenderingContext2D;
  private decalCanvas: HTMLCanvasElement;
  private decalCtx: CanvasRenderingContext2D;
  private lightCanvas: HTMLCanvasElement;
  private lightCtx: CanvasRenderingContext2D;

  private bakedScenarioId: ScenarioId | null = null;
  private weatherParticles: WeatherParticle[] = [];

  public viewW = 1280;
  public viewH = 800;
  public dpr = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Could not initialize 2D context');
    this.ctx = ctx;

    this.terrainCanvas = document.createElement('canvas');
    this.terrainCanvas.width = WORLD_W;
    this.terrainCanvas.height = WORLD_H;
    this.terrainCtx = this.terrainCanvas.getContext('2d')!;

    this.decalCanvas = document.createElement('canvas');
    this.decalCanvas.width = WORLD_W;
    this.decalCanvas.height = WORLD_H;
    this.decalCtx = this.decalCanvas.getContext('2d')!;

    this.lightCanvas = document.createElement('canvas');
    this.lightCanvas.width = 640;
    this.lightCanvas.height = 400;
    this.lightCtx = this.lightCanvas.getContext('2d')!;

    for (let i = 0; i < 85; i++) {
      this.weatherParticles.push({
        x: Math.random() * 1400,
        y: Math.random() * 900,
        vx: -40 - Math.random() * 40,
        vy: 160 + Math.random() * 160,
        len: 8 + Math.random() * 10,
      });
    }

    this.resize();
  }

  public resize(): void {
    this.viewW = Math.max(320, window.innerWidth);
    this.viewH = Math.max(240, window.innerHeight);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.round(this.viewW * this.dpr);
    this.canvas.height = Math.round(this.viewH * this.dpr);

    this.lightCanvas.width = Math.max(160, Math.ceil(this.viewW * 0.5));
    this.lightCanvas.height = Math.max(120, Math.ceil(this.viewH * 0.5));
  }

  public getEffectiveZoom(engine: TopDownEngine): number {
    if (engine.state.isOverviewZoom) {
      return Math.min(this.viewW / WORLD_W, this.viewH / WORLD_H) * 0.94;
    }
    return engine.state.zoomLevel;
  }

  public screenToWorld(sx: number, sy: number, engine: TopDownEngine): { wx: number; wy: number } {
    const zoom = this.getEffectiveZoom(engine);
    const camX = engine.state.isOverviewZoom ? WORLD_W * 0.5 : engine.cam.x;
    const camY = engine.state.isOverviewZoom ? WORLD_H * 0.5 : engine.cam.y;
    return {
      wx: (sx - this.viewW * 0.5) / zoom + camX,
      wy: (sy - this.viewH * 0.5) / zoom + camY,
    };
  }

  private bakeTerrain(engine: TopDownEngine, scen: ScenarioConfig): void {
    this.bakedScenarioId = scen.id;
    const tc = this.terrainCtx;
    const map = engine.map;

    tc.fillStyle = scen.groundColor;
    tc.fillRect(0, 0, WORLD_W, WORLD_H);

    // Subtle ground grid tiles & biome surfaces
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        const x = c * TILE_SIZE;
        const y = r * TILE_SIZE;
        const kind = map.tiles[tileIdx(c, r)];

        if (kind === 'road') {
          tc.fillStyle = scen.roadColor;
          tc.fillRect(x, y, TILE_SIZE, TILE_SIZE);
          // Asphalt wear speckles
          if ((c + r) % 3 === 0) {
            tc.fillStyle = 'rgba(255,255,255,0.025)';
            tc.fillRect(x + 8, y + 10, 12, 4);
          }
        } else if (kind === 'yard') {
          tc.fillStyle = scen.yardColor;
          tc.fillRect(x, y, TILE_SIZE, TILE_SIZE);
          tc.strokeStyle = 'rgba(148,163,184,0.12)';
          tc.lineWidth = 1;
          tc.strokeRect(x + 0.5, y + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
        } else if (kind === 'solar_pad') {
          tc.fillStyle = '#293548';
          tc.fillRect(x, y, TILE_SIZE, TILE_SIZE);
          tc.strokeStyle = 'rgba(251,191,36,0.55)';
          tc.lineWidth = 2;
          tc.setLineDash([6, 4]);
          tc.strokeRect(x + 5, y + 5, TILE_SIZE - 10, TILE_SIZE - 10);
          tc.setLineDash([]);
          tc.fillStyle = 'rgba(251,191,36,0.14)';
          tc.fillRect(x + 7, y + 7, TILE_SIZE - 14, TILE_SIZE - 14);
        } else if (kind === 'water') {
          tc.fillStyle = '#0c2742';
          tc.fillRect(x, y, TILE_SIZE, TILE_SIZE);
          tc.fillStyle = 'rgba(56,189,248,0.12)';
          tc.fillRect(x + 6, y + ((r * 13) % 44), TILE_SIZE - 22, 4);
        } else if (kind === 'toxic') {
          tc.fillStyle = '#153622';
          tc.fillRect(x, y, TILE_SIZE, TILE_SIZE);
          tc.fillStyle = 'rgba(74,222,128,0.22)';
          tc.beginPath();
          tc.arc(x + 32, y + 32, 22, 0, Math.PI * 2);
          tc.fill();
        } else if (kind === 'wall_ruin') {
          // Drop shadow
          tc.fillStyle = 'rgba(0,0,0,0.45)';
          tc.fillRect(x + 6, y + 6, TILE_SIZE, TILE_SIZE);
          tc.fillStyle = scen.ruinColor;
          tc.fillRect(x + 1, y + 1, TILE_SIZE - 2, TILE_SIZE - 2);
          tc.strokeStyle = 'rgba(255,255,255,0.14)';
          tc.lineWidth = 2;
          tc.strokeRect(x + 3, y + 3, TILE_SIZE - 6, TILE_SIZE - 6);
          // Roof rebar / cracks
          tc.fillStyle = 'rgba(0,0,0,0.2)';
          tc.fillRect(x + 12, y + 14, TILE_SIZE - 24, 6);
        } else {
          // Subtle tile seam on natural dirt/concrete
          tc.strokeStyle = 'rgba(255,255,255,0.03)';
          tc.lineWidth = 1;
          tc.strokeRect(x + 0.5, y + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
        }
      }
    }

    // Road lane yellow dashes
    tc.fillStyle = 'rgba(251, 191, 36, 0.32)';
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        if (map.tiles[tileIdx(c, r)] !== 'road') continue;
        if (c === 19 && r % 2 === 0 && (r < 11 || r > 16)) {
          tc.fillRect(c * TILE_SIZE + TILE_SIZE - 3, r * TILE_SIZE + 14, 6, 36);
        }
        if (r === 13 && c % 2 === 0 && (c < 17 || c > 22)) {
          tc.fillRect(c * TILE_SIZE + 14, r * TILE_SIZE + TILE_SIZE - 3, 36, 6);
        }
      }
    }

    // Streetlamp bases
    for (const lamp of map.lamps) {
      tc.fillStyle = '#0f172a';
      tc.beginPath();
      tc.arc(lamp.x, lamp.y, 7, 0, Math.PI * 2);
      tc.fill();
      tc.fillStyle = lamp.color;
      tc.beginPath();
      tc.arc(lamp.x, lamp.y, 3.5, 0, Math.PI * 2);
      tc.fill();
    }
  }

  private flushDecals(engine: TopDownEngine): void {
    if (engine.clearDecalsFlag) {
      this.decalCtx.clearRect(0, 0, WORLD_W, WORLD_H);
      engine.clearDecalsFlag = false;
    }
    if (engine.pendingDecals.length === 0) return;
    const dc = this.decalCtx;
    for (const d of engine.pendingDecals) {
      if (d.type === 'blood') {
        dc.fillStyle = 'rgba(127, 29, 29, 0.55)';
        dc.beginPath();
        dc.ellipse(d.x, d.y, d.radius, d.radius * 0.72, d.angle, 0, Math.PI * 2);
        dc.fill();
      } else if (d.type === 'scorch') {
        const g = dc.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.radius);
        g.addColorStop(0, 'rgba(10, 10, 10, 0.65)');
        g.addColorStop(1, 'rgba(10, 10, 10, 0)');
        dc.fillStyle = g;
        dc.beginPath();
        dc.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
        dc.fill();
      } else if (d.type === 'shell') {
        dc.save();
        dc.translate(d.x, d.y);
        dc.rotate(d.angle);
        dc.fillStyle = 'rgba(251, 191, 36, 0.55)';
        dc.fillRect(-3, -1, 5, 2.2);
        dc.restore();
      }
    }
    engine.pendingDecals.length = 0;
  }

  public render(
    engine: TopDownEngine,
    dt: number,
    pointerScreenX: number,
    pointerScreenY: number,
    isMobileTouch: boolean
  ): void {
    const scen = engine.state.getScenario();
    if (this.bakedScenarioId !== scen.id) {
      this.bakeTerrain(engine, scen);
    }
    this.flushDecals(engine);

    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // Clear outer edges
    ctx.fillStyle = '#050811';
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    const zoom = this.getEffectiveZoom(engine);
    const camX = engine.state.isOverviewZoom ? WORLD_W * 0.5 : engine.cam.x;
    const camY = engine.state.isOverviewZoom ? WORLD_H * 0.5 : engine.cam.y;
    const shakeX = engine.cam.shake > 0 ? (Math.random() - 0.5) * engine.cam.shake : 0;
    const shakeY = engine.cam.shake > 0 ? (Math.random() - 0.5) * engine.cam.shake : 0;

    // World Transform
    ctx.save();
    ctx.translate(this.viewW * 0.5 + shakeX, this.viewH * 0.5 + shakeY);
    ctx.scale(zoom, zoom);
    ctx.translate(-camX, -camY);

    // 1. Pre-baked Terrain & Decals
    ctx.drawImage(this.terrainCanvas, 0, 0);
    ctx.drawImage(this.decalCanvas, 0, 0);

    // 2. Fire & Acid Ground Patches
    for (const fp of engine.firePatches) {
      ctx.save();
      ctx.fillStyle = fp.isAcid ? 'rgba(74, 222, 128, 0.34)' : 'rgba(249, 115, 22, 0.32)';
      ctx.beginPath();
      ctx.arc(fp.x, fp.y, fp.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = fp.isAcid ? 'rgba(134, 239, 172, 0.65)' : 'rgba(251, 191, 36, 0.65)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // 3. Loot Drops & Supply Crate
    const nowSec = performance.now() * 0.001;
    for (const l of engine.lootDrops) {
      const bob = Math.sin(nowSec * 6 + l.x) * 2.5;
      ctx.fillStyle = l.kind === 'ammo' ? '#38bdf8' : '#fbbf24';
      ctx.beginPath();
      ctx.arc(l.x, l.y + bob, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    if (engine.supplyCrate) {
      const sc = engine.supplyCrate;
      const pulse = 18 + Math.sin(nowSec * 5) * 4;
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(sc.x, sc.y, pulse + 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#059669';
      ctx.fillRect(sc.x - 16, sc.y - 16, 32, 32);
      ctx.strokeStyle = '#fde047';
      ctx.strokeRect(sc.x - 16, sc.y - 16, 32, 32);
    }

    // 4. Command Core (2x2 hub)
    this.drawCommandCore(ctx, engine, nowSec);

    // 5. Explosive Fuel Barrels
    for (const b of engine.map.barrels) {
      if (!b.alive) continue;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.arc(3, 3, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(0, 0, 4 + Math.sin(nowSec * 6 + b.id) * 1.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 6. Player Placed Structures & Pending Dropship Markers
    for (const d of engine.drones) {
      if (d.returning || d.itemId === 'ammo_drop') continue;
      const gx = d.targetCol * TILE_SIZE;
      const gy = d.targetRow * TILE_SIZE;
      ctx.strokeStyle = d.color;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.strokeRect(gx + 4, gy + 4, TILE_SIZE - 8, TILE_SIZE - 8);
      ctx.setLineDash([]);
    }
    for (const st of engine.structures) {
      this.drawStructure(ctx, st, engine.state.selectedStructureId === st.id, engine.state.isBlackout, nowSec);
    }

    // 7. Build Placement Ghost Preview (when build mode active)
    if (engine.state.selectedBuild && !isMobileTouch) {
      const { wx, wy } = this.screenToWorld(pointerScreenX, pointerScreenY, engine);
      this.drawBuildGhost(ctx, engine, wx, wy);
    } else if (engine.state.selectedBuild && isMobileTouch) {
      // Snap ghost 1 tile in front of Commander on touch devices
      const gx = engine.player.x + Math.cos(engine.player.aimAngle) * 76;
      const gy = engine.player.y + Math.sin(engine.player.aimAngle) * 76;
      this.drawBuildGhost(ctx, engine, gx, gy);
    }

    // 8. Dash Afterimages & Commander
    for (const dg of engine.dashGhosts) {
      ctx.save();
      ctx.globalAlpha = (dg.life / 0.22) * 0.45;
      ctx.translate(dg.x, dg.y);
      ctx.rotate(dg.angle);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    if (engine.state.playerRespawnTimer <= 0) {
      this.drawPlayer(ctx, engine);
    }

    // 9. Zombies
    for (const z of engine.zombies) {
      this.drawZombie(ctx, z);
    }

    // 10. Flame Cones, Beams, Projectiles, Explosions, Particles
    for (const fc of engine.flameCones) {
      const a = fc.life / fc.maxLife;
      ctx.save();
      ctx.translate(fc.x, fc.y);
      ctx.rotate(fc.angle);
      const grad = ctx.createRadialGradient(12, 0, 4, 12, 0, fc.range);
      grad.addColorStop(0, `rgba(254, 240, 138, ${0.85 * a})`);
      grad.addColorStop(0.55, `rgba(249, 115, 22, ${0.65 * a})`);
      grad.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.arc(0, 0, fc.range, -0.44, 0.44);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    for (const b of engine.beams) {
      const alpha = b.life / b.maxLife;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = b.color;
      ctx.lineWidth = b.width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.5, b.width * 0.35);
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();
      ctx.restore();
    }

    for (const p of engine.projectiles) {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      // Tracer tail
      ctx.strokeStyle = p.color;
      ctx.lineWidth = p.radius * 1.1;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.022, p.y - p.vy * 0.022);
      ctx.stroke();
    }

    for (const ex of engine.explosions) {
      const alpha = ex.life / ex.maxLife;
      ctx.save();
      ctx.globalAlpha = alpha * 0.72;
      ctx.strokeStyle = ex.color;
      ctx.lineWidth = 5 * alpha + 1.5;
      ctx.beginPath();
      ctx.arc(ex.x, ex.y, ex.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = ex.color;
      ctx.globalAlpha = alpha * 0.16;
      ctx.fill();
      ctx.restore();
    }

    for (const pt of engine.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size * 0.5, pt.y - pt.size * 0.5, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;

    // 11. Overhead Dropship Drones (with offset ground shadows)
    for (const d of engine.drones) {
      this.drawDrone(ctx, d);
    }

    ctx.restore(); // End World Transform

    // 12. Dynamic Night Darkness & Flashlight/Spotlight Lighting Composite
    this.drawDynamicLighting(engine, camX, camY, zoom);

    // 13. Floating Combat Text (drawn crisp above darkness so popups are readable at night!)
    ctx.save();
    ctx.translate(this.viewW * 0.5 + shakeX, this.viewH * 0.5 + shakeY);
    ctx.scale(zoom, zoom);
    ctx.translate(-camX, -camY);
    ctx.textAlign = 'center';
    for (const ft of engine.floatingTexts) {
      ctx.globalAlpha = Math.min(1, ft.life * 1.4);
      ctx.font = `${ft.bold ? '800 15px' : '700 12px'} JetBrains Mono, monospace`;
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fillText(ft.text, ft.x + 1.5, ft.y + 1.5);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    // 14. Weather Overlay
    this.drawWeather(ctx, scen, dt);

    // 15. Desktop Reticle & Tactical Minimap
    if (!isMobileTouch && !engine.state.isPaused && engine.state.phase !== 'gameover') {
      this.drawAimReticle(ctx, pointerScreenX, pointerScreenY, engine);
    }
    if (!engine.state.isOverviewZoom && this.viewW > 760) {
      this.drawMinimap(ctx, engine);
    }

    ctx.restore();
  }

  private drawCommandCore(ctx: CanvasRenderingContext2D, engine: TopDownEngine, nowSec: number): void {
    const x = CORE_X;
    const y = CORE_Y;
    ctx.save();
    ctx.translate(x, y);

    // Heavy bunker octagon
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(-58, -54, 120, 120);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-56, -56, 112, 112);
    ctx.strokeStyle = engine.state.isBlackout ? '#ef4444' : '#38bdf8';
    ctx.lineWidth = 4;
    ctx.strokeRect(-56, -56, 112, 112);

    // Inner core reactor circle
    const hpPct = Math.max(0, engine.state.coreHp / engine.state.coreMaxHp);
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = hpPct > 0.5 ? '#38bdf8' : hpPct > 0.25 ? '#fbbf24' : '#ef4444';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 28, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * hpPct);
    ctx.stroke();

    // Pulsing core crystal
    ctx.fillStyle = engine.state.isBlackout ? '#991b1b' : '#22d3ee';
    ctx.beginPath();
    ctx.arc(0, 0, 11 + Math.sin(nowSec * 4) * 2, 0, Math.PI * 2);
    ctx.fill();

    // Rotating radar sweep
    ctx.rotate(nowSec * 1.4);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-16, 0);
    ctx.lineTo(16, 0);
    ctx.stroke();

    ctx.restore();
  }

  private drawStructure(
    ctx: CanvasRenderingContext2D,
    st: PlacedStructure,
    isSelected: boolean,
    isBlackout: boolean,
    nowSec: number
  ): void {
    ctx.save();
    ctx.translate(st.x, st.y);

    if (isSelected) {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (st.kind === 'wall') {
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(-25, -23, 54, 54);
      ctx.fillStyle = '#475569';
      ctx.fillRect(-26, -26, 52, 52);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 3;
      ctx.strokeRect(-26, -26, 52, 52);
      // Hazard stripes
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(-20, -4, 40, 8);
    } else if (st.kind === 'solar') {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-25, -25, 50, 50);
      ctx.fillStyle = '#0369a1';
      ctx.fillRect(-21, -21, 42, 42);
      ctx.strokeStyle = st.onSolarPad ? '#fbbf24' : '#38bdf8';
      ctx.lineWidth = 2;
      ctx.strokeRect(-21, -21, 42, 42);
      // PV grid crosslines
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-21, 0);
      ctx.lineTo(21, 0);
      ctx.moveTo(0, -21);
      ctx.lineTo(0, 21);
      ctx.stroke();
    } else if (st.kind === 'battery') {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-24, -24, 48, 48);
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(-24, -24, 48, 48);
      ctx.fillStyle = isBlackout ? '#ef4444' : '#10b981';
      ctx.fillRect(-16, -15, 13, 30);
      ctx.fillRect(3, -15, 13, 30);
    } else if (st.kind === 'miner') {
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(-25, -25, 50, 50);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(-25, -25, 50, 50);
      // Hash blades + spinning fan
      ctx.fillStyle = '#374151';
      ctx.fillRect(-18, -18, 36, 36);
      ctx.fillStyle = isBlackout ? '#64748b' : '#fbbf24';
      ctx.font = 'bold 18px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('₿', 0, 1);
    } else if (st.kind === 'mine') {
      ctx.fillStyle = '#7f1d1d';
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = Math.sin(nowSec * 8 + st.id) > 0 ? '#fef08a' : '#ef4444';
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (isTurretKind(st.kind)) {
      const col =
        st.kind === 'flame_turret'
          ? '#f97316'
          : st.kind === 'cryo_turret'
          ? '#22d3ee'
          : st.kind === 'rail_turret'
          ? '#a855f7'
          : '#10b981';

      // Octagonal pedestal
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.arc(2, 3, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(0, 0, 23, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = st.tier >= 3 ? '#fbbf24' : col;
      ctx.lineWidth = st.tier >= 2 ? 3.5 : 2.5;
      ctx.stroke();

      // Rotating Head & Barrel(s)
      ctx.save();
      ctx.rotate(st.aimAngle);
      const kick = -st.recoil;
      ctx.fillStyle = col;
      ctx.fillRect(kick - 10, -10, 22, 20);
      ctx.fillStyle = '#e2e8f0';
      if (st.kind === 'rail_turret') {
        ctx.fillRect(kick + 8, -7, 26, 4);
        ctx.fillRect(kick + 8, 3, 26, 4);
      } else if (st.kind === 'flame_turret') {
        ctx.fillStyle = '#ea580c';
        ctx.fillRect(kick + 8, -8, 18, 16);
      } else if (st.kind === 'cryo_turret') {
        ctx.fillStyle = '#67e8f9';
        ctx.beginPath();
        ctx.arc(0, 0, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(kick + 7, -4, 15, 8);
      } else {
        ctx.fillRect(kick + 8, st.tier >= 2 ? -5 : -2.5, 22, 4);
        if (st.tier >= 2) ctx.fillRect(kick + 8, 2, 22, 4);
      }
      ctx.restore();

      // Tier pip badge
      if (st.tier > 1) {
        ctx.fillStyle = st.branch !== 'none' ? '#fbbf24' : '#38bdf8';
        ctx.font = '800 10px JetBrains Mono, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(st.branch !== 'none' ? `M3${st.branch}` : `M2`, 0, -26);
      }
    }

    // Structure HP Bar (shown when damaged)
    if (st.hp < st.maxHp) {
      const w = 44;
      const pct = Math.max(0, st.hp / st.maxHp);
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fillRect(-w / 2, 26, w, 5);
      ctx.fillStyle = pct > 0.45 ? '#34d399' : '#ef4444';
      ctx.fillRect(-w / 2, 26, w * pct, 5);
    }

    ctx.restore();
  }

  private drawPlayer(ctx: CanvasRenderingContext2D, engine: TopDownEngine): void {
    const p = engine.player;
    const s = engine.state;
    ctx.save();
    ctx.translate(p.x, p.y);

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.arc(2, 4, 18, 0, Math.PI * 2);
    ctx.fill();

    // Shield ring aura
    if (s.playerShield > 1) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.rotate(p.aimAngle);

    // Weapon Barrel
    const rx = -p.recoil;
    ctx.fillStyle = s.activeWeapon === 'plasma' ? '#22d3ee' : s.activeWeapon === 'shotgun' ? '#fbbf24' : '#cbd5e1';
    ctx.fillRect(rx + 8, -3.5, s.activeWeapon === 'shotgun' ? 20 : 25, 7);

    // Muzzle flash
    if (p.muzzleFlash > 0) {
      ctx.fillStyle = s.activeWeapon === 'plasma' ? '#a5f3fc' : '#fef08a';
      ctx.beginPath();
      ctx.arc(34, 0, 9, 0, Math.PI * 2);
      ctx.fill();
    }

    // Shoulders / Armor
    ctx.fillStyle = '#0284c7';
    ctx.beginPath();
    ctx.ellipse(0, 0, 12, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Helmet + Glowing Visor
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(2, 0, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(5, -5, 5, 10);

    ctx.restore();
  }

  private drawZombie(ctx: CanvasRenderingContext2D, z: TopDownEngine['zombies'][number]): void {
    ctx.save();
    ctx.translate(z.x, z.y);

    // Status rings
    if (z.slowTimer > 0) {
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, z.radius + 4, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (z.stunTimer > 0) {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, z.radius + 6, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.save();
    ctx.rotate(z.angle);

    // Shoulders & arms reaching forward
    const sway = Math.sin(z.walkPhase) * 3;
    const coatColor =
      z.hitFlash > 0
        ? '#ffffff'
        : z.kind === 'boss'
        ? z.bossPhase === 2
          ? '#b91c1c'
          : '#4c1d95'
        : z.kind === 'sapper'
        ? '#ea580c'
        : z.kind === 'spitter'
        ? '#15803d'
        : z.kind === 'necro'
        ? '#7e22ce'
        : z.kind === 'runner'
        ? '#9f1239'
        : '#3f6212';

    // Arms
    ctx.fillStyle = z.hitFlash > 0 ? '#ffffff' : '#84cc16';
    ctx.fillRect(4, -z.radius * 0.85, z.radius * 0.9, 4.5);
    ctx.fillRect(4 + sway * 0.5, z.radius * 0.85 - 4.5, z.radius * 0.9, 4.5);

    // Torso
    ctx.fillStyle = coatColor;
    ctx.beginPath();
    ctx.ellipse(0, sway * 0.25, z.radius * 0.72, z.radius * 0.95, 0, 0, Math.PI * 2);
    ctx.fill();

    // Head + Glowing eyes
    ctx.fillStyle = z.hitFlash > 0 ? '#ffffff' : '#a3e635';
    ctx.beginPath();
    ctx.arc(3, 0, z.radius * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = z.kind === 'boss' || z.kind === 'sapper' ? '#fbbf24' : '#ef4444';
    ctx.fillRect(z.radius * 0.42, -4, 3.5, 2.5);
    ctx.fillRect(z.radius * 0.42, 1.5, 3.5, 2.5);

    ctx.restore();

    // HP Bar when damaged
    if (z.hp < z.maxHp) {
      const w = z.kind === 'boss' ? 54 : 28;
      const pct = Math.max(0, z.hp / z.maxHp);
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fillRect(-w / 2, -z.radius - 10, w, 4);
      ctx.fillStyle = z.kind === 'boss' ? '#f97316' : '#ef4444';
      ctx.fillRect(-w / 2, -z.radius - 10, w * pct, 4);
    }

    ctx.restore();
  }

  private drawDrone(ctx: CanvasRenderingContext2D, d: TopDownEngine['drones'][number]): void {
    // Ground drop shadow
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.arc(d.x + 14, d.y + 18, 13, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(d.x, d.y);

    // X-frame arms
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-14, -14);
    ctx.lineTo(14, 14);
    ctx.moveTo(14, -14);
    ctx.lineTo(-14, 14);
    ctx.stroke();

    // Center chassis + cargo color
    ctx.fillStyle = d.returning ? '#475569' : d.color;
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();

    // 4 spinning rotor blurs
    for (const [rx, ry] of [
      [-14, -14],
      [14, -14],
      [-14, 14],
      [14, 14],
    ]) {
      ctx.fillStyle = 'rgba(186, 230, 253, 0.35)';
      ctx.beginPath();
      ctx.arc(rx, ry, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(rx + Math.cos(d.rotorAngle) * 7, ry + Math.sin(d.rotorAngle) * 7);
      ctx.lineTo(rx - Math.cos(d.rotorAngle) * 7, ry - Math.sin(d.rotorAngle) * 7);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawBuildGhost(ctx: CanvasRenderingContext2D, engine: TopDownEngine, wx: number, wy: number): void {
    const buildId = engine.state.selectedBuild;
    if (!buildId) return;
    const col = Math.floor(wx / TILE_SIZE);
    const row = Math.floor(wy / TILE_SIZE);
    if (!inBounds(col, row)) return;

    const gx = (col + 0.5) * TILE_SIZE;
    const gy = (row + 0.5) * TILE_SIZE;
    const check = engine.canBuildAt(col, row, buildId);
    const tint = check.ok ? 'rgba(16, 185, 129, 0.35)' : 'rgba(239, 68, 68, 0.38)';
    const border = check.ok ? '#34d399' : '#ef4444';

    ctx.save();
    ctx.fillStyle = tint;
    ctx.fillRect(col * TILE_SIZE + 2, row * TILE_SIZE + 2, TILE_SIZE - 4, TILE_SIZE - 4);
    ctx.strokeStyle = border;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(col * TILE_SIZE + 2, row * TILE_SIZE + 2, TILE_SIZE - 4, TILE_SIZE - 4);

    if (
      buildId === 'rifle_turret' ||
      buildId === 'flame_turret' ||
      buildId === 'cryo_turret' ||
      buildId === 'rail_turret'
    ) {
      const range = buildId === 'rail_turret' ? 540 : buildId === 'cryo_turret' ? 330 : buildId === 'flame_turret' ? 245 : 375;
      ctx.strokeStyle = check.ok ? 'rgba(56, 189, 248, 0.45)' : 'rgba(239, 68, 68, 0.35)';
      ctx.setLineDash([8, 6]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(gx, gy, range, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Power tether line back to Command Core
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.4)';
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(CORE_X, CORE_Y);
    ctx.lineTo(gx, gy);
    ctx.stroke();
    ctx.restore();
  }

  private drawDynamicLighting(
    engine: TopDownEngine,
    camX: number,
    camY: number,
    zoom: number
  ): void {
    const sun = engine.state.sunFactor;
    const isNight = sun < 0.65;
    const baseDarkAlpha = engine.state.isBlackout
      ? 0.88
      : isNight
      ? Math.min(0.8, (1 - sun) * 0.9)
      : 0.08;

    if (baseDarkAlpha <= 0.08) return;

    const lc = this.lightCtx;
    const lw = this.lightCanvas.width;
    const lh = this.lightCanvas.height;
    const scaleX = lw / this.viewW;
    const scaleY = lh / this.viewH;

    lc.save();
    lc.globalCompositeOperation = 'source-over';
    lc.clearRect(0, 0, lw, lh);
    lc.fillStyle = `rgba(4, 9, 20, ${baseDarkAlpha})`;
    lc.fillRect(0, 0, lw, lh);

    // Match world transform on half-res light canvas
    lc.translate(lw * 0.5, lh * 0.5);
    lc.scale(zoom * scaleX, zoom * scaleY);
    lc.translate(-camX, -camY);
    lc.globalCompositeOperation = 'destination-out';

    const punchCircle = (wx: number, wy: number, radius: number, strength = 1.0) => {
      const g = lc.createRadialGradient(wx, wy, 2, wx, wy, radius);
      g.addColorStop(0, `rgba(0,0,0,${strength})`);
      g.addColorStop(0.55, `rgba(0,0,0,${strength * 0.6})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lc.fillStyle = g;
      lc.beginPath();
      lc.arc(wx, wy, radius, 0, Math.PI * 2);
      lc.fill();
    };

    // Core emergency glow
    punchCircle(CORE_X, CORE_Y, engine.state.isBlackout ? 130 : 280, 0.95);

    // Commander's tactical Flashlight Beam (stays on even in Blackout!)
    if (engine.state.playerRespawnTimer <= 0) {
      const p = engine.player;
      punchCircle(p.x, p.y, 130, 0.95);
      lc.save();
      lc.translate(p.x, p.y);
      lc.rotate(p.aimAngle);
      const beamG = lc.createRadialGradient(16, 0, 10, 16, 0, 470);
      beamG.addColorStop(0, 'rgba(0,0,0,0.98)');
      beamG.addColorStop(0.7, 'rgba(0,0,0,0.68)');
      beamG.addColorStop(1, 'rgba(0,0,0,0)');
      lc.fillStyle = beamG;
      lc.beginPath();
      lc.moveTo(0, 0);
      lc.arc(0, 0, 470, -0.34, 0.34);
      lc.closePath();
      lc.fill();
      lc.restore();
    }

    if (!engine.state.isBlackout) {
      // Streetlamps
      for (const lamp of engine.map.lamps) {
        punchCircle(lamp.x, lamp.y, 165, 0.72);
      }

      // Powered Turret Spotlights!
      for (const st of engine.structures) {
        if (st.kind === 'miner' || st.kind === 'battery' || st.kind === 'solar') {
          punchCircle(st.x, st.y, 85, 0.5);
          continue;
        }
        if (!isTurretKind(st.kind)) continue;
        punchCircle(st.x, st.y, 90, 0.75);
        lc.save();
        lc.translate(st.x, st.y);
        lc.rotate(st.aimAngle);
        const sg = lc.createRadialGradient(10, 0, 8, 10, 0, 290);
        sg.addColorStop(0, 'rgba(0,0,0,0.85)');
        sg.addColorStop(1, 'rgba(0,0,0,0)');
        lc.fillStyle = sg;
        lc.beginPath();
        lc.moveTo(0, 0);
        lc.arc(0, 0, 290, -0.25, 0.25);
        lc.closePath();
        lc.fill();
        lc.restore();
      }
    }

    // Muzzle flashes, fire patches & explosions illuminate the night!
    for (const ex of engine.explosions) punchCircle(ex.x, ex.y, ex.maxRadius * 1.1, 0.95);
    for (const fp of engine.firePatches) punchCircle(fp.x, fp.y, fp.radius * 2.1, 0.75);
    if (engine.supplyCrate) punchCircle(engine.supplyCrate.x, engine.supplyCrate.y, 130, 0.85);

    lc.restore();
    this.ctx.drawImage(this.lightCanvas, 0, 0, this.viewW, this.viewH);
  }

  private drawWeather(ctx: CanvasRenderingContext2D, scen: ScenarioConfig, dt: number): void {
    ctx.save();
    for (const wp of this.weatherParticles) {
      wp.x += wp.vx * dt;
      wp.y += wp.vy * dt;
      if (wp.y > this.viewH + 20) {
        wp.y = -20;
        wp.x = Math.random() * (this.viewW + 200);
      }
      if (wp.x < -20) wp.x += this.viewW + 40;

      if (scen.weather === 'rain') {
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.16)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(wp.x, wp.y);
        ctx.lineTo(wp.x + wp.vx * 0.03, wp.y + wp.vy * 0.03);
        ctx.stroke();
      } else if (scen.weather === 'snow') {
        ctx.fillStyle = 'rgba(241, 245, 249, 0.45)';
        ctx.beginPath();
        ctx.arc(wp.x, wp.y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (scen.weather === 'ash') {
        ctx.fillStyle = 'rgba(251, 146, 60, 0.42)';
        ctx.fillRect(wp.x, wp.y, 2.5, 2.5);
      } else {
        ctx.fillStyle = 'rgba(74, 222, 128, 0.36)';
        ctx.beginPath();
        ctx.arc(wp.x, wp.y, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawAimReticle(
    ctx: CanvasRenderingContext2D,
    sx: number,
    sy: number,
    engine: TopDownEngine
  ): void {
    if (engine.state.selectedBuild) return;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.9)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.stroke();
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      ctx.beginPath();
      ctx.moveTo(dx * 6, dy * 6);
      ctx.lineTo(dx * 15, dy * 15);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawMinimap(ctx: CanvasRenderingContext2D, engine: TopDownEngine): void {
    const mw = 160;
    const mh = 112;
    const mx = this.viewW - mw - 14;
    const my = 62;

    ctx.save();
    ctx.fillStyle = 'rgba(6, 11, 20, 0.86)';
    ctx.fillRect(mx, my, mw, mh);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(mx, my, mw, mh);

    const sx = mw / WORLD_W;
    const sy = mh / WORLD_H;

    // Static ruins & water blocks
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        const k = engine.map.tiles[tileIdx(c, r)];
        if (k === 'wall_ruin') ctx.fillStyle = '#475569';
        else if (k === 'water') ctx.fillStyle = '#0c4a6e';
        else continue;
        ctx.fillRect(mx + c * TILE_SIZE * sx, my + r * TILE_SIZE * sy, Math.ceil(TILE_SIZE * sx), Math.ceil(TILE_SIZE * sy));
      }
    }

    // Core
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(mx + CORE_COL * TILE_SIZE * sx, my + CORE_ROW * TILE_SIZE * sy, 8, 8);

    // Structures
    for (const st of engine.structures) {
      ctx.fillStyle = isTurretKind(st.kind) ? '#10b981' : st.kind === 'solar' ? '#0ea5e9' : '#94a3b8';
      ctx.fillRect(mx + st.x * sx - 1.5, my + st.y * sy - 1.5, 3, 3);
    }

    // Zombies
    ctx.fillStyle = '#ef4444';
    for (const z of engine.zombies) {
      ctx.fillRect(mx + z.x * sx - 1, my + z.y * sy - 1, z.kind === 'boss' ? 4 : 2.2, z.kind === 'boss' ? 4 : 2.2);
    }

    // Commander
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(mx + engine.player.x * sx, my + engine.player.y * sy, 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}
