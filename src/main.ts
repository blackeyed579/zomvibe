import './style.css';
import { ConvoyAudio } from './audio/ConvoyAudio';
import { AuthService } from './services/AuthService';
import { GS_NIGHT, GS_ROADTRIP } from './sim/SpecData';
import { WasmBridge } from './sim/WasmBridge';
import { HudController } from './ui/HudController';
import { ConvoyScene } from './visuals/ConvoyScene';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const popupLayer = document.getElementById('fx-popups');

const bridge = new WasmBridge();
const audio = new ConvoyAudio();
const auth = new AuthService();
const scene = new ConvoyScene(canvas, popupLayer);
const hud = new HudController(bridge, scene, audio, auth);

scene.onFxEvent = (type) => {
  audio.handleFxEvent(type);
  hud.notifyFxEvent(type);
};

window.addEventListener('pointerdown', () => audio.unlock(), { once: true, passive: true });
window.addEventListener('resize', () => scene.resize());
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// Smooth Camera Orbit / Right-Drag Pan / Manual Sniper & Tactical Placement
let dragging = false;
let dragButton = 0;
let downX = 0;
let downY = 0;
let lastX = 0;
let lastY = 0;
let holdingFire = false;
let cursorX = window.innerWidth * 0.5;
let cursorY = window.innerHeight * 0.5;

const keysDown = new Set<string>();

canvas.addEventListener('pointerdown', (e) => {
  dragging = true;
  dragButton = e.button;
  downX = e.clientX;
  downY = e.clientY;
  lastX = e.clientX;
  lastY = e.clientY;
  cursorX = e.clientX;
  cursorY = e.clientY;
  if (e.button === 0 && hud.activeTool === 'sniper' && (bridge.hudSnapshot[0] | 0) === GS_NIGHT) {
    holdingFire = true;
  }
});

window.addEventListener('pointermove', (e) => {
  cursorX = e.clientX;
  cursorY = e.clientY;
  if (hud.paused) return;

  // Live 3D Tactical Aiming Reticle when placing Barricade/Mine/Mom/Kids!
  if (hud.activeTool !== 'sniper') {
    const pt = scene.raycastGround(e.clientX, e.clientY);
    if (pt) {
      const rad = hud.activeTool === 'mom' ? 4.5 : hud.activeTool === 'kids' ? 6.0 : hud.activeTool === 'mine' ? 2.6 : 2.1;
      const col = hud.activeTool === 'barricade' ? 0xf59e0b : hud.activeTool === 'mine' ? 0xef4444 : hud.activeTool === 'mom' ? 0xf97316 : 0xfbbf24;
      scene.setAimReticle(pt.x, pt.z, rad, col, true);
    }
  }

  if (!dragging) return;
  const dx = e.clientX - lastX;
  const dy = e.clientY - lastY;
  lastX = e.clientX;
  lastY = e.clientY;
  if (Math.hypot(e.clientX - downX, e.clientY - downY) > 7) {
    holdingFire = false;
    if (dragButton === 2 || e.shiftKey) {
      scene.panCamera(-dx * 0.055, -dy * 0.055);
    } else {
      scene.camYaw -= dx * 0.0052;
    }
  }
});

window.addEventListener('pointerup', (e) => {
  const wasDragging = dragging;
  dragging = false;
  holdingFire = false;
  if (!wasDragging || hud.paused) return;

  if (bridge.hudSnapshot[0] === GS_ROADTRIP) {
    bridge.skipRoadTrip();
    return;
  }

  if (dragButton === 2) {
    if (hud.activeTool !== 'sniper') hud.setActiveTool('sniper');
    return;
  }

  if (Math.hypot(e.clientX - downX, e.clientY - downY) <= 8) {
    // Non-sniper active placement tools take priority on ground click
    if (hud.activeTool !== 'sniper') {
      const pt = scene.raycastGround(e.clientX, e.clientY);
      if (pt) hud.handleWorldAction(pt.x, pt.z);
      return;
    }

    const hit = scene.raycastClick(e.clientX, e.clientY);
    if (hit.barrelId !== undefined) {
      bridge.cmdDetonateBarrel(hit.barrelId);
    } else if (
      (bridge.hudSnapshot[0] | 0) === GS_NIGHT &&
      hud.activeTool === 'sniper' &&
      hit.worldPoint === undefined &&
      hit.hardpointId !== undefined
    ) {
      // During Night Sniper mode, if a zombie is close to the clicked point, shoot it instead of interrupting with build menu!
      const pt = scene.raycastGround(e.clientX, e.clientY);
      let nearZombie = false;
      if (pt) {
        const zc = bridge.activeZombieCount();
        const zb = bridge.zombieTransforms;
        for (let i = 0; i < zc; i++) {
          if (Math.hypot(zb[i * 8] - pt.x, zb[i * 8 + 2] - pt.z) <= 3.0) { nearZombie = true; break; }
        }
      }
      if (nearZombie && pt) {
        hud.handleWorldAction(pt.x, pt.z);
      } else {
        hud.selectHardpoint(hit.hardpointId);
      }
    } else if (hit.hardpointId !== undefined) {
      hud.selectHardpoint(hit.hardpointId);
    } else if (hit.worldPoint) {
      hud.selectHardpoint(null);
      hud.handleWorldAction(hit.worldPoint.x, hit.worldPoint.z);
    } else {
      hud.selectHardpoint(null);
    }
  }
});

canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    scene.isOverview = false;
    scene.camDist = Math.max(20, Math.min(72, scene.camDist + (e.deltaY > 0 ? 3.5 : -3.5)));
  },
  { passive: false }
);

// Keyboard hotkeys + WASD Smooth Battlefield Panning
window.addEventListener('keydown', (e) => {
  const tag = (e.target as HTMLElement | null)?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  if (!document.getElementById('auth-overlay')?.classList.contains('hidden')) return;

  const k = e.key.toLowerCase();
  keysDown.add(k);

  if (e.key === 'Escape') {
    if (hud.activeTool !== 'sniper') {
      hud.setActiveTool('sniper');
      return;
    }
    hud.selectHardpoint(null);
    hud.setPaused(!hud.paused);
  } else if (e.code === 'Space' && bridge.hudSnapshot[0] === GS_ROADTRIP) {
    e.preventDefault();
    bridge.skipRoadTrip();
  } else if (k === '1') {
    hud.setActiveTool('sniper');
  } else if (k === '2') {
    hud.setActiveTool('barricade');
  } else if (k === '3') {
    hud.setActiveTool('mine');
  } else if (k === 'q') {
    hud.triggerAbility(0);
  } else if (k === 'r') {
    hud.setActiveTool('mom');
  } else if (k === 'e') {
    hud.setActiveTool('kids');
  } else if (k === 'z') {
    scene.isOverview = !scene.isOverview;
  }
});

window.addEventListener('keyup', (e) => {
  keysDown.delete(e.key.toLowerCase());
});

// Main 60 FPS Loop
let lastMs = performance.now();
let hudAccum = 0;
let fpsFrames = 0;
let fpsMs = 0;
let currentFps = 60;

function loop(now: number): void {
  requestAnimationFrame(loop);
  const rawMs = now - lastMs;
  const rawDt = Math.min(0.05, rawMs / 1000);
  lastMs = now;

  fpsFrames++;
  fpsMs += rawMs;
  if (fpsMs >= 500) {
    currentFps = Math.round((fpsFrames * 1000) / fpsMs);
    fpsFrames = 0;
    fpsMs = 0;
  }

  if (!hud.paused) {
    // WASD / Arrow camera pan
    const panSpd = 24 * rawDt;
    let px = 0;
    let pz = 0;
    if (keysDown.has('a') || keysDown.has('arrowleft')) px -= panSpd;
    if (keysDown.has('d') || keysDown.has('arrowright')) px += panSpd;
    if (keysDown.has('w') || keysDown.has('arrowup')) pz -= panSpd;
    if (keysDown.has('s') || keysDown.has('arrowdown')) pz += panSpd;
    if (px !== 0 || pz !== 0) scene.panCamera(px, pz);

    // Hold-to-fire Manual Roof Sniper during Night!
    if (holdingFire && (bridge.hudSnapshot[0] | 0) === GS_NIGHT) {
      const pt = scene.raycastGround(cursorX, cursorY);
      if (pt) bridge.cmdManualFire(pt.x, pt.z);
    }

    bridge.tick(rawDt * hud.gameSpeed);
  }
  scene.render(bridge, rawDt);

  hudAccum += rawMs;
  if (hudAccum >= 100) {
    hudAccum = 0;
    hud.update(currentFps);
  }
}

hud.update(60);
scene.render(bridge, 0);
requestAnimationFrame(loop);
