import { GameState } from './state/GameState';
import { SoundFX } from './audio/SoundFX';
import { SceneManager } from './world/SceneManager';
import { BaseCompound } from './world/BaseCompound';
import { ZombieSystem } from './world/ZombieSystem';
import { TurretSystem } from './world/TurretSystem';
import { DroneSystem } from './world/DroneSystem';
import { HudController } from './ui/HudController';
import { AuthService } from './services/AuthService';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
console.info('ZomVibe.com v1.0.1 initialized');

const state = new GameState();
const sfx = new SoundFX();
const auth = new AuthService();
const sceneManager = new SceneManager(canvas);
const baseCompound = new BaseCompound(sceneManager.scene, sceneManager.textures);
const zombieSystem = new ZombieSystem(sceneManager, sfx);
const turretSystem = new TurretSystem(sceneManager, zombieSystem, sfx);
const droneSystem = new DroneSystem(sceneManager, baseCompound.padPosition, sfx);
const hud = new HudController(state, droneSystem, zombieSystem, sceneManager, sfx, auth);

let lastTime = performance.now();

function animate(now: number): void {
  requestAnimationFrame(animate);

  const rawDt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;

  // Freeze simulation delta when paused
  const dt = state.isPaused ? 0 : rawDt;

  if (!state.isPaused && state.phase === 'prep') {
    state.prepTimer -= dt;
    if (state.prepTimer <= 0) {
      zombieSystem.startWave(state);
    }
  }

  // Update AI turrets & get active firing count for power grid draw
  const firingCount = state.isPaused ? 0 : turretSystem.update(dt, state);

  // Update solar/battery/bitcoin economy
  state.updateEconomy(dt, firingCount);

  // Update zombies, dropship drones, and 3D compound meshes
  zombieSystem.update(dt, state);
  if (!state.isPaused) {
    droneSystem.update(dt);
  }
  baseCompound.update(dt, state);
  sceneManager.update(dt, state.sunFactor, state.isBlackout);

  // Sync HUD telemetry
  hud.update();

  // Render 3D frame
  sceneManager.render();
}

requestAnimationFrame(animate);
