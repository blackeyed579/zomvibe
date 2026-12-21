import './style.css';
import { ConvoyAudio } from './audio/ConvoyAudio';
import { AuthService } from './services/AuthService';
import { GS_ROADTRIP } from './sim/SpecData';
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

scene.onFxEvent = (type) => audio.handleFxEvent(type);

window.addEventListener('pointerdown', () => audio.unlock(), { once: true, passive: true });
window.addEventListener('resize', () => scene.resize());

// Raycast interaction & camera orbit/zoom
let dragging = false;
let downX = 0;
let downY = 0;
let lastX = 0;

canvas.addEventListener('pointerdown', (e) => {
  dragging = true;
  downX = e.clientX;
  downY = e.clientY;
  lastX = e.clientX;
});

window.addEventListener('pointermove', (e) => {
  if (!dragging || hud.paused) return;
  const dx = e.clientX - lastX;
  lastX = e.clientX;
  if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) {
    scene.camYaw -= dx * 0.005;
  }
});

window.addEventListener('pointerup', (e) => {
  if (!dragging) return;
  dragging = false;
  if (hud.paused) return;

  if (bridge.hudSnapshot[0] === GS_ROADTRIP) {
    bridge.skipRoadTrip();
    return;
  }

  if (Math.hypot(e.clientX - downX, e.clientY - downY) <= 7) {
    const hit = scene.raycastClick(e.clientX, e.clientY);
    if (hit.barrelId !== undefined) {
      bridge.cmdDetonateBarrel(hit.barrelId);
    } else if (hit.hardpointId !== undefined) {
      hud.selectHardpoint(hit.hardpointId);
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
    scene.camDist = Math.max(22, Math.min(72, scene.camDist + (e.deltaY > 0 ? 3.5 : -3.5)));
  },
  { passive: false }
);

// Keyboard hotkeys
window.addEventListener('keydown', (e) => {
  const tag = (e.target as HTMLElement | null)?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  if (!document.getElementById('auth-overlay')?.classList.contains('hidden')) return;

  const k = e.key.toLowerCase();
  if (e.key === 'Escape') {
    hud.selectHardpoint(null);
    hud.setPaused(!hud.paused);
  } else if (e.code === 'Space' && bridge.hudSnapshot[0] === GS_ROADTRIP) {
    e.preventDefault();
    bridge.skipRoadTrip();
  } else if (k === 'q') {
    hud.triggerAbility(0);
  } else if (k === 'w') {
    hud.triggerAbility(1);
  } else if (k === 'e') {
    hud.triggerAbility(2);
  } else if (k === 'z') {
    scene.isOverview = !scene.isOverview;
  }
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
