import * as THREE from 'three';
import { GameState } from './state/GameState';
import { SoundFX } from './audio/SoundFX';
import { SceneManager } from './world/SceneManager';
import { BaseCompound } from './world/BaseCompound';
import { ZombieSystem } from './world/ZombieSystem';
import { TurretSystem } from './world/TurretSystem';
import { DroneSystem } from './world/DroneSystem';
import { CombatFX } from './world/CombatFX';
import { HudController } from './ui/HudController';
import { AuthService } from './services/AuthService';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const fxOverlay = document.getElementById('floating-fx-layer');
const bootStartMs = performance.now();

const state = new GameState();
const sfx = new SoundFX();
sfx.setVolume(state.sfxVolume);
const auth = new AuthService();
const sceneManager = new SceneManager(canvas);
const baseCompound = new BaseCompound(sceneManager.scene, sceneManager.textures);
const zombieSystem = new ZombieSystem(sceneManager, sfx);
const turretSystem = new TurretSystem(sceneManager, zombieSystem, sfx);
const droneSystem = new DroneSystem(sceneManager, baseCompound.padPosition, sfx);
const combatFX = new CombatFX(sceneManager.scene, sceneManager.camera, fxOverlay);

turretSystem.setCombatFX(combatFX);
zombieSystem.setCombatFX(combatFX);

const hud = new HudController(state, droneSystem, zombieSystem, sceneManager, sfx, auth);

// Unlock Web Audio cleanly on first Safari/mobile user gesture
window.addEventListener('pointerdown', () => sfx.unlock(), { once: true, passive: true });

// Apply initial sector biome lighting & weather
const initScenario = state.getScenario();
sceneManager.applyScenario(initScenario);
combatFX.setWeatherMode(initScenario.weather);

// Render initial backdrop frame & measure cold startup time + static draw calls
baseCompound.update(0, state);
sceneManager.update(0, state.sunFactor, state.isBlackout);
sceneManager.render();
console.info(
  `ZomVibe initialized in ${Math.round(performance.now() - bootStartMs)}ms · drawCalls=${sceneManager.getDrawCallCount()}`
);

function findBestClusterTarget(): THREE.Vector3 {
  if (state.focusPingPos) {
    return new THREE.Vector3(state.focusPingPos.x, 0, state.focusPingPos.z);
  }
  const zombies = zombieSystem.zombies;
  if (zombies.length === 0) {
    return new THREE.Vector3(0, 0, 20);
  }

  let bestPos = zombies[0].group.position.clone();
  let bestScore = -1;
  for (const candidate of zombies) {
    let nearby = 0;
    for (const other of zombies) {
      if (candidate.group.position.distanceToSquared(other.group.position) <= 49) {
        nearby++;
      }
    }
    const distBonus = Math.max(0, 32 - candidate.group.position.length()) * 0.12;
    const score = nearby + distBonus;
    if (score > bestScore) {
      bestScore = score;
      bestPos = candidate.group.position.clone();
    }
  }
  bestPos.y = 0;
  return bestPos;
}

hud.setAbilityHandlers({
  napalm: () => {
    if (state.napalmCooldown > 0 || state.btcBalance < 0.01) return;
    state.btcBalance -= 0.01;
    state.napalmCooldown = 12 * state.getEffectiveCooldownMult('napalm');
    const target = findBestClusterTarget();
    const hits = zombieSystem.applyAoEExplosion(target, 7.4, 190 * state.perkDamageMult, 6.5, state);
    sceneManager.pulseDynamicLight(target, 0xff6b1a, 7.0, 24, 0.55);
    sfx.playExplosion();
    combatFX.spawnFloatingText(
      target.clone().add(new THREE.Vector3(0, 2.2, 0)),
      hits > 0 ? `🔥 NAPALM (${hits} HIT)` : '🔥 NAPALM STRIKE!',
      '#fb923c',
      true
    );
    state.addLog(`🔥 Napalm Strike dropped (${hits} hostiles burned)!`, 'warn');
  },

  emp: () => {
    if (state.empCooldown > 0 || state.batteryKwh < 6 || state.isBlackout) return;
    state.batteryKwh = Math.max(0, state.batteryKwh - 6);
    state.empCooldown = 11 * state.getEffectiveCooldownMult('emp');
    const hits = zombieSystem.applyEmpPulse(29, 4.2, 70 * state.perkDamageMult, state);
    sceneManager.pulseDynamicLight(new THREE.Vector3(0, 3.0, 0), 0x38bdf8, 8.0, 32, 0.45);
    sceneManager.spawnShockwave(new THREE.Vector3(0, 0.25, 0), 0x38bdf8, 22);
    sfx.playEmpPulse();
    combatFX.spawnFloatingText(
      new THREE.Vector3(0, 4.6, 0),
      hits > 0 ? `⚡ TESLA EMP (${hits} STUN)` : '⚡ TESLA EMP!',
      '#38bdf8',
      true
    );
    state.addLog(`⚡ Tesla EMP Pulse stunned ${hits} hostiles (-6 kWh)!`, 'energy');
  },

  overclock: () => {
    if (state.overclockCooldown > 0 || state.batteryKwh < 5 || state.isBlackout) return;
    state.batteryKwh = Math.max(0, state.batteryKwh - 5);
    state.overclockCooldown = 14 * state.getEffectiveCooldownMult('overclock');
    state.overclockActiveTimer = 7.0;
    sfx.playOverclock();
    combatFX.spawnFloatingText(
      new THREE.Vector3(0, 4.6, 0),
      '⚡ AI OVERCLOCK (7s)!',
      '#fbbf24',
      true
    );
    state.addLog('⚡ AI Turret Overclock engaged for 7s (2× ROF, +25% DMG)!', 'btc');
  },

  weld: () => {
    if (state.weldCooldown > 0 || state.btcBalance < 0.015 || state.bunkerHp >= state.bunkerMaxHp) {
      return;
    }
    state.btcBalance -= 0.015;
    state.weldCooldown = 15 * state.getEffectiveCooldownMult('weld');
    state.bunkerHp = Math.min(state.bunkerMaxHp, state.bunkerHp + 260);
    baseCompound.triggerShieldPulse();
    sfx.playWallWeld();
    combatFX.spawnFloatingText(
      new THREE.Vector3(0, 4.4, 0),
      '🛡️ +260 WALL WELD',
      '#34d399',
      true
    );
    state.addLog('🛠️ Emergency Wall Weld restored +260 Perimeter HP!', 'energy');
  },

  orbital: () => {
    if (
      state.orbitalCooldown > 0 ||
      state.btcBalance < 0.028 ||
      state.batteryKwh < 10 ||
      state.isBlackout
    ) {
      return;
    }
    state.btcBalance -= 0.028;
    state.batteryKwh = Math.max(0, state.batteryKwh - 10);
    state.orbitalCooldown = 22 * state.getEffectiveCooldownMult('orbital');
    const target = findBestClusterTarget();
    const hits = zombieSystem.applyOrbitalStrike(target, state);
    sceneManager.pulseDynamicLight(target, 0x38bdf8, 10, 36, 0.75);
    sfx.playOrbitalBeam();
    combatFX.spawnFloatingText(
      target.clone().add(new THREE.Vector3(0, 2.8, 0)),
      hits > 0 ? `🛰️ ION BEAM (${hits} VAPORIZED)` : '🛰️ ION BEAM STRIKE!',
      '#22d3ee',
      true
    );
    state.addLog(`🛰️ Orbital Ion Beam struck (${hits} hostiles vaporized, -10 kWh)!`, 'energy');
  },
});

// Interactive 3D Battlefield Clicking (Detonate Explosive Fuel Barrels or Focus-Fire Ping)
let downClient = { x: 0, y: 0 };
canvas.addEventListener('pointerdown', (e) => {
  downClient = { x: e.clientX, y: e.clientY };
});

canvas.addEventListener('pointerup', (e) => {
  if (state.isPaused || state.phase === 'gameover') return;
  const dragDist = Math.hypot(e.clientX - downClient.x, e.clientY - downClient.y);
  if (dragDist > 7) return; // Ignore camera orbit drags

  const hit = sceneManager.raycastGround(e.clientX, e.clientY);
  if (!hit) return;

  // 1. Check if player clicked a mid-wave Parachute Supply Crate on the avenue
  const crateHit = sceneManager.getCityEnv().collectSupplyCrateAt(hit, 3.6);
  if (crateHit) {
    sfx.playCratePickup();
    sceneManager.spawnShockwave(crateHit.pos, 0x10b981, 3.2);
    sceneManager.spawnParticles(crateHit.pos.clone().add(new THREE.Vector3(0, 0.9, 0)), 0xfbbf24, 14);
    if (crateHit.reward === 'ammo') {
      state.ammo += 300;
      combatFX.spawnFloatingText(crateHit.pos, '📦 +300 AMMO!', '#38bdf8', true);
      state.addLog('📦 Supply Crate claimed: +300 Smart Ammo rounds!', 'drone');
    } else if (crateHit.reward === 'btc') {
      state.btcBalance += 0.0250;
      state.totalBtcMined += 0.0250;
      combatFX.spawnFloatingText(crateHit.pos, '₿ +0.0250 BTC!', '#fbbf24', true);
      state.addLog('📦 Supply Crate claimed: +₿0.0250 Bitcoin cache!', 'btc');
    } else {
      state.batteryKwh = Math.min(state.batteryMaxKwh, state.batteryKwh + 25);
      combatFX.spawnFloatingText(crateHit.pos, '🔋 +25 kWh CELL!', '#34d399', true);
      state.addLog('📦 Supply Crate claimed: +25 kWh emergency battery cell!', 'energy');
    }
    return;
  }

  // 2. Check if player clicked an explosive red/yellow fuel barrel along the avenues
  const barrelHit = sceneManager.getCityEnv().detonateBarrelAt(hit, 3.0);
  if (barrelHit) {
    const hits = zombieSystem.applyAoEExplosion(barrelHit.pos, 7.8, 230 * state.perkDamageMult, 5.5, state);
    sfx.playExplosion();
    combatFX.spawnFloatingText(
      barrelHit.pos.clone().add(new THREE.Vector3(0, 2.0, 0)),
      `💥 FUEL BLAST! (${hits})`,
      '#fbbf24',
      true
    );
    state.addLog(`💥 Fuel barrel detonated (${hits} hostiles caught in blast)!`, 'warn');
    return;
  }

  // 3. Check if player clicked an active Bastion Turret to inspect / upgrade / sell
  const turretSlot = turretSystem.getBastionSlotAt(hit, 2.7);
  if (turretSlot !== null) {
    state.selectedTurretSlot = turretSlot;
    sfx.playPing();
    hud.forceUpdate();
    return;
  }

  if (state.selectedTurretSlot !== null) {
    state.selectedTurretSlot = null;
    hud.forceUpdate();
  }

  // 4. Otherwise set AI Turret Focus-Fire Target Ping during combat
  if (state.phase === 'combat') {
    state.focusPingPos = { x: hit.x, z: hit.z };
    state.focusPingTimer = 8.0;
    combatFX.setFocusPing(hit.x, hit.z);
    sfx.playPing();
    combatFX.spawnFloatingText(
      hit.clone().add(new THREE.Vector3(0, 1.4, 0)),
      '🎯 FOCUS FIRE',
      '#f87171',
      false
    );
  }
});

let lastTime = performance.now();
let prevPhase: GameState['phase'] = state.phase;
let activeScenarioId = initScenario.id;
let prevPendingPerk = state.pendingPerkChoice;
let prevPaused = state.isPaused;
let prevCombo = 0;
let supplyCrateTimer = -1;
let hudAccumMs = 0;
let pausedRenderAccumMs = 0;
let hasRenderedInitialFrame = true;
let fpsFrameCount = 0;
let fpsWindowMs = 0;
let fpsMaxFrameMs = 0;

function animate(now: number): void {
  requestAnimationFrame(animate);

  const elapsedMs = now - lastTime;
  const rawDt = Math.min(0.1, elapsedMs / 1000);
  lastTime = now;

  // Reset FPS sampling cleanly when resuming from Auth or Pause overlay
  if (prevPaused && !state.isPaused) {
    fpsFrameCount = 0;
    fpsWindowMs = 0;
    fpsMaxFrameMs = 0;
    pausedRenderAccumMs = 0;
  }
  prevPaused = state.isPaused;

  // Throttle 3D rendering while Auth/Pause overlay is open so Safari UI stays responsive
  if (state.isPaused) {
    pausedRenderAccumMs += elapsedMs;
    if (!hasRenderedInitialFrame || sceneManager.dirty || pausedRenderAccumMs >= 330) {
      hasRenderedInitialFrame = true;
      pausedRenderAccumMs = 0;
      sceneManager.update(0, state.sunFactor, state.isBlackout);
      sceneManager.render();
    }
    return;
  }

  // Measure real active render FPS & frame-time every 0.5s
  fpsFrameCount++;
  fpsWindowMs += elapsedMs;
  if (elapsedMs > fpsMaxFrameMs) fpsMaxFrameMs = elapsedMs;
  if (fpsWindowMs >= 500) {
    state.fps = Math.round((fpsFrameCount * 1000) / fpsWindowMs);
    state.frameMs = fpsWindowMs / fpsFrameCount;
    state.maxFrameMs = fpsMaxFrameMs;
    fpsFrameCount = 0;
    fpsWindowMs = 0;
    fpsMaxFrameMs = 0;
  }

  // Scale active simulation delta by 1x/2x gameSpeed
  const dt = rawDt * state.gameSpeed;

  if (state.phase === 'prep') {
    state.prepTimer -= dt;
    if (state.prepTimer <= 0) {
      zombieSystem.startWave(state);
    }
  }

  // Respawn explosive fuel barrels & schedule mid-wave Supply Crate when transitioning into a new wave
  if (prevPhase !== state.phase) {
    if (state.phase === 'combat') {
      sceneManager.getCityEnv().respawnBarrels();
      supplyCrateTimer = 6.5;
    } else if (state.phase === 'prep') {
      state.focusPingPos = null;
      state.focusPingTimer = 0;
      supplyCrateTimer = -1;
      combatFX.clearFocusPing();
    }
    prevPhase = state.phase;
  }

  if (state.phase === 'combat' && supplyCrateTimer > 0) {
    supplyCrateTimer -= dt;
    if (supplyCrateTimer <= 0) {
      supplyCrateTimer = -1;
      sceneManager.getCityEnv().spawnSupplyCrate();
      sfx.playDroneDispatch();
      state.addLog('📦 SUPPLY CRATE DROPPED — Click the glowing parachute on the avenue to claim!', 'drone');
    }
  }

  // Sync biome scenario lighting & weather when progressing into a new Sector
  const currentScenario = state.getScenario();
  if (currentScenario.id !== activeScenarioId) {
    activeScenarioId = currentScenario.id;
    sceneManager.applyScenario(currentScenario);
    combatFX.setWeatherMode(currentScenario.weather);
    hud.showSectorBanner(currentScenario);
    state.addLog(`🗺️ Entered ${currentScenario.badge}: ${currentScenario.title}!`, 'info');
  }

  // Clear Focus-Fire Ring when timer expires
  if (!state.focusPingPos) {
    combatFX.clearFocusPing();
  }

  // Update active perimeter traps & report laser fence count for kW draw
  state.activeLaserFenceCount = sceneManager.getCityEnv().updateTraps(dt);

  // Update AI turrets & get active firing count for power grid draw
  const firingCount = turretSystem.update(dt, state);

  // Update solar/battery/bitcoin economy & ability cooldowns
  state.updateEconomy(dt, firingCount);

  // Combo streak chime every 5 kills
  if (state.comboCount > prevCombo && state.comboCount >= 5 && state.comboCount % 5 === 0) {
    sfx.playComboChime(state.comboCount);
  }
  prevCombo = state.comboCount;

  // Update zombies, dropship drones, 3D compound meshes, VFX & lighting
  zombieSystem.update(dt, state);
  droneSystem.update(dt);
  combatFX.update(dt, state.sunFactor);
  baseCompound.update(dt, state);
  sceneManager.update(dt, state.sunFactor, state.isBlackout);

  // Sync HUD telemetry (~10 Hz throttle + instant flush on phase/perk transitions)
  hudAccumMs += elapsedMs;
  const stateTransition =
    prevPhase !== state.phase || prevPendingPerk !== state.pendingPerkChoice;
  if (hudAccumMs >= 95 || stateTransition) {
    hudAccumMs = 0;
    prevPendingPerk = state.pendingPerkChoice;
    hud.update();
  }

  // Render 3D frame
  sceneManager.render();
}

requestAnimationFrame(animate);
