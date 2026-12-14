import * as THREE from 'three';
import { GameState } from '../state/GameState';
import { SceneManager } from './SceneManager';
import { SoundFX } from '../audio/SoundFX';

export type ZombieKind = 'walker' | 'runner' | 'spitter' | 'brute';

export interface ZombieEntity {
  id: number;
  kind: ZombieKind;
  group: THREE.Group;
  bodyMesh: THREE.Mesh;
  jawMesh: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  hpBarFill: THREE.Mesh;
  hp: number;
  maxHp: number;
  speed: number;
  damagePerSec: number;
  btcReward: number;
  scoreValue: number;
  walkPhase: number;
  hitFlashTimer: number;
}

export class ZombieSystem {
  private sceneManager: SceneManager;
  private sfx: SoundFX;
  public zombies: ZombieEntity[] = [];
  private nextId = 1;
  private spawnTimer = 0;

  public readonly wallAttackRadius = 14.4;

  constructor(sceneManager: SceneManager, sfx: SoundFX) {
    this.sceneManager = sceneManager;
    this.sfx = sfx;
  }

  public clearAll(): void {
    for (const z of this.zombies) {
      this.sceneManager.scene.remove(z.group);
    }
    this.zombies = [];
  }

  public startWave(state: GameState): void {
    state.phase = 'combat';
    const count = state.getWaveZombieCount(state.round);
    state.zombiesToSpawn = count;
    state.zombiesRemainingInWave = count;
    this.spawnTimer = 0.15;
    this.sfx.playWaveHorn();

    const lvl = state.getCurrentLevel();
    const rInLvl = state.getRoundInLevel();
    state.addLog(
      `🚨 [LV.${lvl} • ROUND ${rInLvl}/3 • ${state.getDifficultyLabel()}] ${count} hostiles inbound!`,
      'warn'
    );
  }

  private spawnZombie(state: GameState): void {
    const round = state.round;
    const diff = state.difficulty;
    const roll = Math.random();

    let kind: ZombieKind = 'walker';
    if (diff === 'ultrahard') {
      if (roll > 0.42) kind = 'runner';
      if (roll > 0.68) kind = 'spitter';
      if (roll > 0.82) kind = 'brute';
    } else if (diff === 'hard') {
      if (roll > 0.55) kind = 'runner';
      if (round >= 2 && roll > 0.74) kind = 'spitter';
      if (round >= 2 && roll > 0.85) kind = 'brute';
    } else {
      if (round >= 2 && roll > 0.68) kind = 'runner';
      if (round >= 2 && roll > 0.82) kind = 'spitter';
      if (round >= 3 && roll > 0.90) kind = 'brute';
    }

    const diffHpMult = diff === 'ultrahard' ? 1.25 : diff === 'hard' ? 1.12 : 1.0;
    const diffSpeedMult = diff === 'ultrahard' ? 1.28 : diff === 'hard' ? 1.14 : 1.0;

    const hpScale = (1 + (round - 1) * 0.28) * diffHpMult;
    const maxHp =
      kind === 'brute'
        ? 260 * hpScale
        : kind === 'spitter'
        ? 115 * hpScale
        : kind === 'runner'
        ? 60 * hpScale
        : 90 * hpScale;

    const baseSpeed =
      kind === 'runner'
        ? 4.45 + Math.random() * 0.6
        : kind === 'spitter'
        ? 2.85 + Math.random() * 0.35
        : kind === 'brute'
        ? 1.72
        : 2.5 + Math.random() * 0.4;

    const speed = baseSpeed * diffSpeedMult;
    const damagePerSec =
      kind === 'brute' ? 40 : kind === 'spitter' ? 28 : kind === 'runner' ? 17 : 22;
    const btcReward =
      kind === 'brute'
        ? 0.0024
        : kind === 'spitter'
        ? 0.0015
        : kind === 'runner'
        ? 0.0011
        : 0.0008;
    const scoreValue =
      kind === 'brute' ? 350 : kind === 'spitter' ? 220 : kind === 'runner' ? 150 : 100;

    const group = new THREE.Group();
    const scale =
      kind === 'brute' ? 1.52 : kind === 'spitter' ? 1.12 : kind === 'runner' ? 0.94 : 1.05;
    group.scale.setScalar(scale);

    // Materials (with subtle bio-emissive glow so zombies stay clearly visible at night)
    const torsoColor =
      kind === 'brute'
        ? 0x6b1d7a
        : kind === 'spitter'
        ? 0x164e63
        : kind === 'runner'
        ? 0x334155
        : 0x4d7c0f;
    const skinColor =
      kind === 'brute'
        ? 0xdc2626
        : kind === 'spitter'
        ? 0x22d3ee
        : kind === 'runner'
        ? 0xa3e635
        : 0x84cc16;

    const torsoMat = new THREE.MeshStandardMaterial({
      color: torsoColor,
      roughness: 0.72,
      emissive: torsoColor,
      emissiveIntensity: 0.22,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: skinColor,
      roughness: 0.6,
      emissive: skinColor,
      emissiveIntensity: 0.34,
    });
    const boneMat = new THREE.MeshStandardMaterial({
      color: 0xe7e5e4,
      roughness: 0.45,
      emissive: 0xa8a29e,
      emissiveIntensity: 0.15,
    });
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 });

    // 1. Multi-Segment Articulated Legs (Thigh + Knee + Boot)
    const buildLeg = (xOffset: number): THREE.Group => {
      const legRoot = new THREE.Group();
      legRoot.position.set(xOffset, 0.78, 0);

      const thighGeo = new THREE.BoxGeometry(0.25, 0.42, 0.27);
      const thigh = new THREE.Mesh(thighGeo, torsoMat);
      thigh.position.y = -0.21;
      thigh.castShadow = true;
      legRoot.add(thigh);

      const shinGeo = new THREE.BoxGeometry(0.21, 0.36, 0.23);
      const shin = new THREE.Mesh(shinGeo, skinMat);
      shin.position.set(0, -0.54, -0.02);
      legRoot.add(shin);

      const bootGeo = new THREE.BoxGeometry(0.26, 0.14, 0.36);
      const boot = new THREE.Mesh(bootGeo, bootMat);
      boot.position.set(0, -0.72, 0.05);
      legRoot.add(boot);

      return legRoot;
    };

    const leftLeg = buildLeg(-0.22);
    const rightLeg = buildLeg(0.22);
    group.add(leftLeg, rightLeg);

    // 2. Sculpted Ribcage & Torso + Exposed Bio-Core
    const bodyWidth = kind === 'brute' ? 0.98 : 0.74;
    const bodyDepth = kind === 'brute' ? 0.6 : 0.44;
    const bodyGeo = new THREE.BoxGeometry(bodyWidth, 1.05, bodyDepth);
    const bodyMesh = new THREE.Mesh(bodyGeo, torsoMat);
    bodyMesh.position.y = 1.28;
    bodyMesh.castShadow = true;
    if (kind === 'runner') {
      bodyMesh.rotation.x = 0.28;
    }
    group.add(bodyMesh);

    // Exposed Ribcage Slats & Glowing Chest Bio-Heart
    const coreColor =
      kind === 'brute'
        ? 0xf97316
        : kind === 'spitter'
        ? 0x22d3ee
        : kind === 'runner'
        ? 0xa3e635
        : 0xef4444;
    const coreMat = new THREE.MeshBasicMaterial({ color: coreColor });
    const heartGeo = new THREE.BoxGeometry(bodyWidth * 0.45, 0.45, 0.06);
    const heart = new THREE.Mesh(heartGeo, coreMat);
    heart.position.set(0, 0.08, bodyDepth * 0.5 + 0.01);
    bodyMesh.add(heart);

    const ribGeo = new THREE.BoxGeometry(bodyWidth * 0.78, 0.06, 0.08);
    for (const rY of [-0.12, 0.04, 0.2]) {
      const rib = new THREE.Mesh(ribGeo, boneMat);
      rib.position.set(0, rY, bodyDepth * 0.5 + 0.02);
      bodyMesh.add(rib);
    }

    // 3. Detailed Cranium, Brow Ridge, Glowing Eye Sockets & Snapping Lower Jaw
    const headRoot = new THREE.Group();
    headRoot.position.set(0, 2.02, kind === 'runner' ? 0.16 : 0.04);
    group.add(headRoot);

    const skullGeo = new THREE.BoxGeometry(0.48, 0.38, 0.48);
    const skull = new THREE.Mesh(skullGeo, skinMat);
    skull.position.y = 0.08;
    skull.castShadow = true;
    headRoot.add(skull);

    // Heavy Brow Ridge
    const browGeo = new THREE.BoxGeometry(0.52, 0.09, 0.14);
    const brow = new THREE.Mesh(browGeo, torsoMat);
    brow.position.set(0, 0.15, 0.22);
    headRoot.add(brow);

    // Dual Glowing Eyes
    const eyeGeo = new THREE.BoxGeometry(0.13, 0.08, 0.06);
    const eyeMat = new THREE.MeshBasicMaterial({ color: coreColor });
    for (const ex of [-0.12, 0.12]) {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(ex, 0.07, 0.24);
      headRoot.add(eye);
    }

    // Articulated Snapping Lower Jaw with Teeth
    const jawGroup = new THREE.Group();
    jawGroup.position.set(0, -0.08, 0.05);
    const jawGeo = new THREE.BoxGeometry(0.42, 0.12, 0.44);
    const jaw = new THREE.Mesh(jawGeo, skinMat);
    jaw.position.z = 0.05;
    jawGroup.add(jaw);

    const teethGeo = new THREE.BoxGeometry(0.34, 0.06, 0.05);
    const teeth = new THREE.Mesh(teethGeo, boneMat);
    teeth.position.set(0, 0.07, 0.23);
    jawGroup.add(teeth);
    headRoot.add(jawGroup);

    // 4. Multi-Segment Articulated Arms (Shoulder + Forearm + Claws)
    const buildArm = (xOffset: number): THREE.Group => {
      const armRoot = new THREE.Group();
      armRoot.position.set(xOffset, 1.65, 0);

      const upperGeo = new THREE.BoxGeometry(0.22, 0.22, 0.45);
      const upper = new THREE.Mesh(upperGeo, torsoMat);
      upper.position.set(0, -0.04, 0.18);
      upper.castShadow = true;
      armRoot.add(upper);

      const foreGeo = new THREE.BoxGeometry(0.19, 0.19, 0.48);
      const fore = new THREE.Mesh(foreGeo, skinMat);
      fore.position.set(0, -0.02, 0.56);
      fore.castShadow = true;
      armRoot.add(fore);

      // Sharp Bone Claws at fingertips
      const clawGeo = new THREE.ConeGeometry(0.05, 0.22, 4);
      clawGeo.rotateX(Math.PI / 2);
      for (const cx of [-0.05, 0.05]) {
        const claw = new THREE.Mesh(clawGeo, boneMat);
        claw.position.set(cx, -0.02, 0.86);
        armRoot.add(claw);
      }

      if (kind === 'runner') {
        // Forearm scythe blade for Runners
        const bladeGeo = new THREE.BoxGeometry(0.04, 0.14, 0.55);
        const blade = new THREE.Mesh(bladeGeo, coreMat);
        blade.position.set(xOffset > 0 ? 0.11 : -0.11, -0.08, 0.62);
        armRoot.add(blade);
      }

      return armRoot;
    };

    const armX = kind === 'brute' ? 0.62 : 0.48;
    const leftArm = buildArm(-armX);
    const rightArm = buildArm(armX);
    group.add(leftArm, rightArm);

    // 5. Special Archetype Equipment & Mutation Meshes
    if (kind === 'brute') {
      const armorMat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        metalness: 0.78,
        roughness: 0.3,
      });
      const pauldronGeo = new THREE.BoxGeometry(0.42, 0.38, 0.58);
      const pL = new THREE.Mesh(pauldronGeo, armorMat);
      pL.position.set(-0.65, 1.75, 0);
      const pR = new THREE.Mesh(pauldronGeo, armorMat);
      pR.position.set(0.65, 1.75, 0);

      // Shoulder Hazard Spikes
      const spikeGeo = new THREE.ConeGeometry(0.1, 0.35, 6);
      const sL = new THREE.Mesh(spikeGeo, boneMat);
      sL.position.set(-0.65, 2.08, 0);
      const sR = new THREE.Mesh(spikeGeo, boneMat);
      sR.position.set(0.65, 2.08, 0);
      group.add(pL, pR, sL, sR);
    } else if (kind === 'runner') {
      const spikeGeo = new THREE.ConeGeometry(0.09, 0.36, 4);
      for (let s = 0; s < 4; s++) {
        const spike = new THREE.Mesh(spikeGeo, coreMat);
        spike.rotation.x = -Math.PI * 0.38;
        spike.position.set(0, 1.05 + s * 0.22, -0.26);
        group.add(spike);
      }
    } else if (kind === 'spitter') {
      // Twin Pressurized Cyan Bio-Tanks on Back
      const tankGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.72, 10);
      for (const tx of [-0.18, 0.18]) {
        const tank = new THREE.Mesh(tankGeo, coreMat);
        tank.position.set(tx, 1.38, -0.32);
        group.add(tank);
      }
    } else {
      // Walker: Asymmetric Bio-Pustule on Left Shoulder
      const pustuleGeo = new THREE.DodecahedronGeometry(0.22, 0);
      const pustule = new THREE.Mesh(pustuleGeo, coreMat);
      pustule.position.set(-0.42, 1.78, 0.08);
      group.add(pustule);
    }

    // Floating HP bar
    const hpBgGeo = new THREE.PlaneGeometry(0.95, 0.12);
    const hpBgMat = new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide });
    const hpBg = new THREE.Mesh(hpBgGeo, hpBgMat);
    hpBg.position.y = 2.65;
    group.add(hpBg);

    const hpFillGeo = new THREE.PlaneGeometry(0.91, 0.08);
    const hpFillMat = new THREE.MeshBasicMaterial({
      color: coreColor,
      side: THREE.DoubleSide,
    });
    const hpBarFill = new THREE.Mesh(hpFillGeo, hpFillMat);
    hpBarFill.position.set(0, 2.65, 0.01);
    group.add(hpBarFill);

    // Glowing Tactical Ground Target Ring under each zombie for crisp night visibility
    const ringGeo = new THREE.RingGeometry(0.46, 0.58, 16);
    const ringMat = new THREE.MeshBasicMaterial({
      color: coreColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.7,
    });
    const groundRing = new THREE.Mesh(ringGeo, ringMat);
    groundRing.rotation.x = -Math.PI / 2;
    groundRing.position.y = 0.06;
    group.add(groundRing);

    // Spawn zombies marching down the 4 warm-lit city avenues (85%) so they pass right under
    // the golden streetlamps & crosswalks instead of clipping through corner city buildings!
    const lane = Math.floor(Math.random() * 4);
    const laneAngle = (lane * Math.PI) / 2;
    const lateralSpread = (Math.random() - 0.5) * 6.2; // stays inside the 7.6m avenue width
    const spawnDist = 42 + Math.random() * 14;
    const sx = Math.cos(laneAngle) * spawnDist - Math.sin(laneAngle) * lateralSpread;
    const sz = Math.sin(laneAngle) * spawnDist + Math.cos(laneAngle) * lateralSpread;
    group.position.set(sx, 0, sz);
    group.lookAt(0, 0, 0);

    this.sceneManager.scene.add(group);
    this.zombies.push({
      id: this.nextId++,
      kind,
      group,
      bodyMesh,
      jawMesh: jawGroup,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      hpBarFill,
      hp: maxHp,
      maxHp,
      speed,
      damagePerSec,
      btcReward,
      scoreValue,
      walkPhase: Math.random() * Math.PI * 2,
      hitFlashTimer: 0,
    });
  }

  public damageZombie(z: ZombieEntity, dmg: number, state: GameState): void {
    z.hp -= dmg;
    z.hitFlashTimer = 0.08;
    (z.bodyMesh.material as THREE.MeshStandardMaterial).emissive.setHex(0xffffff);

    const ratio = Math.max(0.01, z.hp / z.maxHp);
    z.hpBarFill.scale.x = ratio;

    if (z.hp <= 0) {
      const pos = z.group.position.clone().add(new THREE.Vector3(0, 1.2, 0));
      const bloodColor = z.kind === 'spitter' ? 0x22d3ee : z.kind === 'brute' ? 0xf97316 : 0x84cc16;
      this.sceneManager.spawnParticles(pos, bloodColor, z.kind === 'brute' ? 14 : 9);
      this.sceneManager.spawnShockwave(z.group.position, bloodColor, z.kind === 'brute' ? 3.2 : 1.7);
      if (z.kind === 'brute') {
        this.sceneManager.addCameraShake(0.28);
      }
      this.sceneManager.scene.remove(z.group);

      const idx = this.zombies.indexOf(z);
      if (idx !== -1) this.zombies.splice(idx, 1);

      state.zombiesKilled++;
      state.btcBalance += z.btcReward;
      state.totalBtcMined += z.btcReward;
      state.addScore(z.scoreValue);
      state.zombiesRemainingInWave = Math.max(0, this.zombies.length + state.zombiesToSpawn);
      this.sfx.playZombieKill();
    }
  }

  public update(dt: number, state: GameState): void {
    if (state.phase !== 'combat' || state.isPaused) return;

    if (state.zombiesToSpawn > 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        const burstMax =
          state.difficulty === 'ultrahard'
            ? Math.min(state.zombiesToSpawn, 2 + Math.floor(state.round * 0.8))
            : state.difficulty === 'hard'
            ? Math.min(state.zombiesToSpawn, 1 + Math.floor(state.round * 0.5))
            : 1;

        for (let b = 0; b < burstMax; b++) {
          this.spawnZombie(state);
          state.zombiesToSpawn--;
        }

        const speedFactor =
          state.difficulty === 'ultrahard' ? 0.38 : state.difficulty === 'hard' ? 0.62 : 1.0;
        const baseInterval = Math.max(0.14, (1.15 - state.round * 0.08) * speedFactor);
        this.spawnTimer = baseInterval * (0.6 + Math.random() * 0.6);
      }
    }

    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const z = this.zombies[i];

      if (z.hitFlashTimer > 0) {
        z.hitFlashTimer -= dt;
        if (z.hitFlashTimer <= 0) {
          (z.bodyMesh.material as THREE.MeshStandardMaterial).emissive.setHex(0x000000);
        }
      }

      const dist = Math.hypot(z.group.position.x, z.group.position.z);
      if (dist > this.wallAttackRadius) {
        const dirX = -z.group.position.x / dist;
        const dirZ = -z.group.position.z / dist;
        z.group.position.x += dirX * z.speed * dt;
        z.group.position.z += dirZ * z.speed * dt;

        // Articulated limb stride + snapping jaw animation
        z.walkPhase += dt * z.speed * 4.2;
        const swing = Math.sin(z.walkPhase) * 0.68;
        z.leftLeg.rotation.x = swing;
        z.rightLeg.rotation.x = -swing;
        z.leftArm.rotation.x = -swing * 0.48;
        z.rightArm.rotation.x = swing * 0.48;
        z.jawMesh.rotation.x = Math.abs(Math.sin(z.walkPhase * 0.7)) * 0.35;
        z.bodyMesh.rotation.z = Math.cos(z.walkPhase) * 0.1;
        z.group.position.y = Math.abs(Math.sin(z.walkPhase)) * 0.12;
      } else {
        // Battering & biting at the octagonal perimeter wall!
        z.walkPhase += dt * 10.0;
        const smash = Math.sin(z.walkPhase) * 0.75;
        z.leftArm.rotation.x = smash;
        z.rightArm.rotation.x = -smash;
        z.jawMesh.rotation.x = Math.abs(Math.sin(z.walkPhase * 1.5)) * 0.55;
        z.leftLeg.rotation.x = 0;
        z.rightLeg.rotation.x = 0;

        state.bunkerHp = Math.max(0, state.bunkerHp - z.damagePerSec * dt);
        if (state.bunkerHp <= 0) {
          state.phase = 'gameover';
          state.saveHighScores();
          state.addLog('💀 PERIMETER BREACHED! The bunker has fallen.', 'warn');
          return;
        }
      }
    }

    state.zombiesRemainingInWave = this.zombies.length + state.zombiesToSpawn;

    if (state.zombiesToSpawn === 0 && this.zombies.length === 0) {
      const completedRound = state.round;
      const completedRoundInLvl = state.getRoundInLevel(completedRound);
      const completedLvl = state.getCurrentLevel(completedRound);

      const waveBonusBtc = Number((0.0120 + completedRound * 0.0040).toFixed(4));
      state.btcBalance += waveBonusBtc;
      state.totalBtcMined += waveBonusBtc;
      state.addScore(500 * completedRound);

      state.round++;
      state.phase = 'prep';
      state.prepTimer = 18;
      state.saveHighScores();

      if (completedRoundInLvl === GameState.ROUNDS_PER_LEVEL) {
        // Level Clear Bonus!
        const lvlBonusBtc = Number((0.0200 * completedLvl).toFixed(4));
        state.btcBalance += lvlBonusBtc;
        state.totalBtcMined += lvlBonusBtc;
        state.addScore(1500 * completedLvl);
        state.addLog(
          `🏆 LEVEL ${completedLvl} COMPLETED! +₿${lvlBonusBtc.toFixed(4)} Level Clear Bonus! Advancing to Level ${completedLvl + 1}.`,
          'btc'
        );
      } else {
        state.addLog(
          `☀️ LV.${completedLvl} ROUND ${completedRoundInLvl}/3 CLEARED! +₿${waveBonusBtc.toFixed(4)} reward.`,
          'btc'
        );
      }
    }
  }
}
