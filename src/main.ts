import './style.css';
import { SoundFX } from './audio/SoundFX';
import { AuthService } from './services/AuthService';
import { BUILD_CATALOG, GameState } from './state/GameState';
import { TILE_SIZE } from './topdown/MapData';
import { TopDownEngine } from './topdown/TopDownEngine';
import { TopDownRenderer } from './topdown/TopDownRenderer';
import { HudController } from './ui/HudController';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const state = new GameState();
const sfx = new SoundFX();
const auth = new AuthService();
const engine = new TopDownEngine(state, sfx);
const renderer = new TopDownRenderer(canvas);
const hud = new HudController(state, engine, sfx, auth);

window.addEventListener('pointerdown', () => sfx.unlock(), { once: true, passive: true });
window.addEventListener('resize', () => renderer.resize());

// Input State
const keys = new Set<string>();
let pointerScreenX = window.innerWidth * 0.5;
let pointerScreenY = window.innerHeight * 0.35;
let mouseFiring = false;
let isMobileTouch = window.matchMedia('(hover: none) and (pointer: coarse)').matches;

// Mobile Virtual Twin-Stick State
let joyMoveX = 0;
let joyMoveY = 0;
let joyFireActive = false;

window.addEventListener('keydown', (e) => {
  const tag = (e.target as HTMLElement | null)?.tagName;
  if (tag === 'INPUT' && (e.target as HTMLInputElement).type !== 'range') return;
  if (!document.getElementById('auth-overlay')?.classList.contains('hidden')) return;

  const k = e.key.toLowerCase();
  keys.add(k);

  if (e.key === 'Escape' || k === 'p') {
    if (state.selectedBuild) {
      state.selectedBuild = null;
      hud.forceUpdate();
    } else if (state.selectedStructureId !== null) {
      state.selectedStructureId = null;
      hud.forceUpdate();
    } else {
      hud.togglePauseMenu();
    }
    return;
  }

  if (state.isPaused || state.phase === 'gameover') return;

  if (e.code === 'Space' || k === 'shift') {
    e.preventDefault();
    const mx = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
    const my = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
    engine.triggerDash(mx, my);
    return;
  }

  if (k === 'g') {
    engine.triggerEmp();
    hud.forceUpdate();
    return;
  }
  if (k === 'h') {
    const { wx, wy } = renderer.screenToWorld(pointerScreenX, pointerScreenY, engine);
    engine.triggerOrbital(wx, wy);
    hud.forceUpdate();
    return;
  }
  if (k === 'f') {
    hud.toggleSpeed();
    return;
  }
  if (k === 'z') {
    hud.toggleOverview();
    return;
  }
  if (e.key === '-' || e.key === '_') {
    hud.adjustZoom(-0.14);
    return;
  }
  if (e.key === '+' || e.key === '=') {
    hud.adjustZoom(0.14);
    return;
  }

  // Hotkeys [1..0] for Build Hotbar
  const match = BUILD_CATALOG.find((item) => item.hotkey === e.key);
  if (match) {
    if (match.instantDrop) {
      engine.requestBuild(0, 0, 'ammo_drop');
    } else {
      state.selectedBuild = state.selectedBuild === match.id ? null : match.id;
      state.selectedStructureId = null;
    }
    hud.forceUpdate();
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.key.toLowerCase());
});

canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') return;
  isMobileTouch = false;
  pointerScreenX = e.clientX;
  pointerScreenY = e.clientY;
});

canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  if (state.selectedBuild) {
    state.selectedBuild = null;
    hud.forceUpdate();
    return;
  }
  const { wx, wy } = renderer.screenToWorld(e.clientX, e.clientY, engine);
  const st = engine.getStructureAtWorld(wx, wy, 36);
  state.selectedStructureId = st ? st.id : null;
  hud.forceUpdate();
});

canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch') {
    isMobileTouch = true;
    const { wx, wy } = renderer.screenToWorld(e.clientX, e.clientY, engine);
    if (state.selectedBuild) {
      const col = Math.floor(wx / TILE_SIZE);
      const row = Math.floor(wy / TILE_SIZE);
      engine.requestBuild(col, row, state.selectedBuild);
      hud.forceUpdate();
      return;
    }
    const st = engine.getStructureAtWorld(wx, wy, 38);
    if (st) {
      state.selectedStructureId = st.id;
      hud.forceUpdate();
    }
    return;
  }

  if (e.button !== 0 || state.isPaused || state.phase === 'gameover') return;
  pointerScreenX = e.clientX;
  pointerScreenY = e.clientY;
  const { wx, wy } = renderer.screenToWorld(e.clientX, e.clientY, engine);

  // Build Mode Placement
  if (state.selectedBuild) {
    const col = Math.floor(wx / TILE_SIZE);
    const row = Math.floor(wy / TILE_SIZE);
    engine.requestBuild(col, row, state.selectedBuild);
    hud.forceUpdate();
    return;
  }

  // Click on placed structure to open Upgrade / Evolve / Salvage Inspector
  const hitStruct = engine.getStructureAtWorld(wx, wy, 28);
  if (hitStruct) {
    state.selectedStructureId = hitStruct.id;
    hud.forceUpdate();
    return;
  }

  // Otherwise clear inspector and fire weapon!
  if (state.selectedStructureId !== null) {
    state.selectedStructureId = null;
    hud.forceUpdate();
  }
  mouseFiring = true;
});

window.addEventListener('pointerup', () => {
  mouseFiring = false;
});

canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    hud.adjustZoom(e.deltaY > 0 ? -0.09 : 0.09);
  },
  { passive: false }
);

// Virtual Twin-Stick Setup
function bindVirtualPad(
  padId: string,
  knobId: string,
  onUpdate: (dx: number, dy: number, active: boolean) => void
): void {
  const pad = document.getElementById(padId);
  const knob = document.getElementById(knobId);
  if (!pad || !knob) return;
  let activeId: number | null = null;
  const maxR = 32;

  const updateStick = (clientX: number, clientY: number, active: boolean) => {
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    onUpdate(dx / maxR, dy / maxR, active);
  };

  pad.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    isMobileTouch = true;
    activeId = e.pointerId;
    pad.setPointerCapture(e.pointerId);
    updateStick(e.clientX, e.clientY, true);
  });
  pad.addEventListener('pointermove', (e) => {
    if (e.pointerId !== activeId) return;
    updateStick(e.clientX, e.clientY, true);
  });
  const end = (e: PointerEvent) => {
    if (e.pointerId !== activeId) return;
    activeId = null;
    knob.style.transform = 'translate(0px, 0px)';
    onUpdate(0, 0, false);
  };
  pad.addEventListener('pointerup', end);
  pad.addEventListener('pointercancel', end);
}

bindVirtualPad('touch-move-pad', 'touch-move-knob', (dx, dy) => {
  joyMoveX = dx;
  joyMoveY = dy;
});
bindVirtualPad('touch-fire-pad', 'touch-fire-knob', (dx, dy, active) => {
  joyFireActive = active;
  if (active && Math.hypot(dx, dy) > 0.25) {
    engine.player.aimAngle = Math.atan2(dy, dx);
  }
});

// Main 60 FPS Loop
let lastMs = performance.now();
let hudAccum = 0;
let fpsCount = 0;
let fpsWindow = 0;
let maxFrame = 0;

function frame(now: number): void {
  requestAnimationFrame(frame);
  const rawMs = now - lastMs;
  const rawDt = Math.min(0.05, rawMs / 1000);
  lastMs = now;

  fpsCount++;
  fpsWindow += rawMs;
  if (rawMs > maxFrame) maxFrame = rawMs;
  if (fpsWindow >= 500) {
    state.fps = Math.round((fpsCount * 1000) / fpsWindow);
    state.frameMs = fpsWindow / fpsCount;
    state.maxFrameMs = maxFrame;
    fpsCount = 0;
    fpsWindow = 0;
    maxFrame = 0;
  }

  const dt = state.isPaused ? 0 : rawDt * state.gameSpeed;

  const kbX = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
  const kbY = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
  const moveX = Math.abs(joyMoveX) > 0.08 ? joyMoveX : kbX;
  const moveY = Math.abs(joyMoveY) > 0.08 ? joyMoveY : kbY;

  const { wx, wy } = renderer.screenToWorld(pointerScreenX, pointerScreenY, engine);

  engine.update(dt, {
    moveX,
    moveY,
    aimWorldX: isMobileTouch ? engine.player.x + Math.cos(engine.player.aimAngle) * 180 : wx,
    aimWorldY: isMobileTouch ? engine.player.y + Math.sin(engine.player.aimAngle) * 180 : wy,
    firing: mouseFiring || joyFireActive,
    autoAimNearest: isMobileTouch && joyFireActive,
    repairing: keys.has('e'),
  });

  renderer.render(engine, rawDt, pointerScreenX, pointerScreenY, isMobileTouch);

  hudAccum += rawMs;
  if (hudAccum >= 95) {
    hudAccum = 0;
    hud.update();
  }
}

hud.update();
renderer.render(engine, 0, pointerScreenX, pointerScreenY, isMobileTouch);
requestAnimationFrame(frame);
