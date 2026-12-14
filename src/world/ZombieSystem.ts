import * as THREE from 'three';
import { GameState } from '../state/GameState';
import { SceneManager } from './SceneManager';
import { SoundFX } from '../audio/SoundFX';

export type ZombieKind = 'walker' | 'runner' | 'spitter' | 'brute';

export interface CombatFXLike {
  spawnGroundDecal?(x: number, z: number, kind: 'blood' | 'scorch', scale?: number): void;
  spawnFirePatch?(x: number, z: number, duration?: number): void;
  spawnLightningArc?(start: THREE.Vector3, end: THREE.Vector3, life?: number): void;
  spawnEmpArcRing?(origin?: THREE.Vector3): void;
  spawnFloatingText?(worldPos: THREE.Vector3, text: string, colorCss: string, big?: boolean): void;
  getActiveFirePatches?(): ReadonlyArray<{ x: number; z: number; radius: number }>;
}

export interface ZombieEntity {
  id: number;
  kind: ZombieKind;
  isBoss: boolean;
  group: THREE.Group;
  upperBody: THREE.Group;
  torsoMesh: THREE.Mesh;
  headGroup: THREE.Group;
  jawGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftKnee: THREE.Group;
  rightKnee: THREE.Group;
  hpBg: THREE.Mesh;
  hpBarFill: THREE.Mesh;
  hp: number;
  maxHp: number;
  speed: number;
  damagePerSec: number;
  btcReward: number;
  scoreValue: number;
  walkPhase: number;
  limpBias: number;
  hitFlashTimer: number;
  stunTimer: number;
  burnTimer: number;
  knockbackVel: THREE.Vector3;
  stompCooldown: number;
  baseShirtEmissive: number;
  materials: THREE.Material[];
}

interface CorpseEntity {
  group: THREE.Group;
  vel: THREE.Vector3;
  tilt: number;
  age: number;
  maxAge: number;
  materials: THREE.Material[];
}

// Shared organic geometries for smooth 60fps rendering even during huge swarms
const GEO = {
  pelvis: new THREE.SphereGeometry(0.27, 10, 8),
  abdomen: new THREE.CylinderGeometry(0.24, 0.21, 0.42, 10),
  chest: new THREE.SphereGeometry(0.35, 12, 10),
  shoulder: new THREE.SphereGeometry(0.14, 8, 8),
  neck: new THREE.CylinderGeometry(0.095, 0.12, 0.24, 8),
  cranium: new THREE.SphereGeometry(0.22, 12, 10),
  jaw: new THREE.SphereGeometry(0.16, 10, 8),
  eyeSocket: new THREE.SphereGeometry(0.055, 8, 6),
  iris: new THREE.SphereGeometry(0.038, 8, 6),
  nose: new THREE.ConeGeometry(0.035, 0.09, 5),
  upperArm: new THREE.CapsuleGeometry(0.075, 0.34, 4, 8),
  foreArm: new THREE.CapsuleGeometry(0.062, 0.34, 4, 8),
  hand: new THREE.SphereGeometry(0.072, 7, 6),
  finger: new THREE.CapsuleGeometry(0.016, 0.08, 3, 5),
  thigh: new THREE.CapsuleGeometry(0.105, 0.36, 4, 8),
  knee: new THREE.SphereGeometry(0.09, 7, 6),
  calf: new THREE.CapsuleGeometry(0.082, 0.38, 4, 8),
  boot: new THREE.CapsuleGeometry(0.08, 0.14, 4, 7),
  pustule: new THREE.SphereGeometry(0.14, 8, 8),
  shadowDisc: new THREE.CircleGeometry(0.68, 16),
  hpBg: new THREE.PlaneGeometry(0.92, 0.1),
  hpFill: new THREE.PlaneGeometry(0.88, 0.065),
};

// Varied vivid survival contrast palettes for walkers (prison jumpsuits, bloodstained white tees, dark denim, fatigues)
const WALKER_SHIRTS = [0xf97316, 0xe7e5e4, 0x2a4a75, 0x566b46, 0x991b1b, 0x475569];
const WALKER_PANTS = [0x1e3554, 0x26292e, 0x1b2538, 0x383127];

export class ZombieSystem {
  private sceneManager: SceneManager;
  private sfx: SoundFX;
  private combatFX: CombatFXLike | null = null;
  public zombies: ZombieEntity[] = [];
  private corpses: CorpseEntity[] = [];
  private nextId = 1;
  private spawnTimer = 0;
  private bossSpawnedForWave = false;

  public readonly wallAttackRadius = 14.4;

  constructor(sceneManager: SceneManager, sfx: SoundFX) {
    this.sceneManager = sceneManager;
    this.sfx = sfx;
  }

  public setCombatFX(fx: CombatFXLike): void {
    this.combatFX = fx;
  }

  private disposeCorpse(c: CorpseEntity): void {
    this.sceneManager.scene.remove(c.group);
    for (const m of c.materials) {
      m.dispose();
    }
  }

  public clearAll(): void {
    for (const z of this.zombies) {
      this.sceneManager.scene.remove(z.group);
      for (const m of z.materials) {
        m.dispose();
      }
    }
    this.zombies = [];
    for (const c of this.corpses) {
      this.disposeCorpse(c);
    }
    this.corpses = [];
    this.bossSpawnedForWave = false;
  }

  public startWave(state: GameState): void {
    state.phase = 'combat';
    const count = state.getWaveZombieCount(state.round);
    state.zombiesToSpawn = count;
    state.zombiesRemainingInWave = count;
    this.spawnTimer = 0.15;
    this.bossSpawnedForWave = false;
    this.sceneManager.getCityEnv().respawnBarrels();
    this.sfx.playWaveHorn();

    const lvl = state.getCurrentLevel();
    const rInLvl = state.getRoundInLevel();
    state.addLog(
      `🚨 [LV.${lvl} • ROUND ${rInLvl}/3 • ${state.getDifficultyLabel()}] ${count} hostiles inbound!`,
      'warn'
    );
  }

  private spawnZombie(state: GameState, forceBoss = false, forcedLane?: number): void {
    const round = state.round;
    const diff = state.difficulty;
    const roll = Math.random();

    let kind: ZombieKind = 'walker';
    if (forceBoss) {
      kind = 'brute';
    } else if (diff === 'ultrahard') {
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
    const maxHp = forceBoss
      ? 260 * hpScale * 4.2
      : kind === 'brute'
      ? 260 * hpScale
      : kind === 'spitter'
      ? 115 * hpScale
      : kind === 'runner'
      ? 60 * hpScale
      : 90 * hpScale;

    const baseSpeed = forceBoss
      ? 1.56
      : kind === 'runner'
      ? 4.45 + Math.random() * 0.6
      : kind === 'spitter'
      ? 2.85 + Math.random() * 0.35
      : kind === 'brute'
      ? 1.72
      : 2.5 + Math.random() * 0.4;

    const speed = baseSpeed * diffSpeedMult;
    const damagePerSec = forceBoss
      ? 68
      : kind === 'brute'
      ? 40
      : kind === 'spitter'
      ? 28
      : kind === 'runner'
      ? 17
      : 22;
    const btcReward = forceBoss
      ? 0.0150
      : kind === 'brute'
      ? 0.0024
      : kind === 'spitter'
      ? 0.0015
      : kind === 'runner'
      ? 0.0011
      : 0.0008;
    const scoreValue = forceBoss
      ? 1500
      : kind === 'brute'
      ? 350
      : kind === 'spitter'
      ? 220
      : kind === 'runner'
      ? 150
      : 100;

    const group = new THREE.Group();
    // Scale zombies to 1.58x base (Brutes 2.15x, Boss Alpha 2.55x) for unmistakable silhouette presence
    const baseScale = forceBoss
      ? 2.55
      : kind === 'brute'
      ? 2.15
      : kind === 'spitter'
      ? 1.1 * 1.58
      : kind === 'runner'
      ? 0.95 * 1.58
      : (1.0 + (Math.random() - 0.5) * 0.1) * 1.58;
    group.scale.setScalar(baseScale);

    const tex = this.sceneManager.textures;

    // Realistic PBR skin & tattered clothing materials
    const skinTint = forceBoss
      ? 0x452b28
      : kind === 'brute'
      ? 0x9e746b
      : kind === 'spitter'
      ? 0x8ea88f
      : kind === 'runner'
      ? 0xb08b7e
      : 0x9aa48a;

    const walkerShirtIdx = Math.floor(Math.random() * WALKER_SHIRTS.length);
    const shirtTint = forceBoss
      ? 0x1c1917
      : kind === 'brute'
      ? 0x2c333d
      : kind === 'spitter'
      ? 0xc9a227 // weathered yellow hazmat suit
      : kind === 'runner'
      ? 0x991b1b
      : WALKER_SHIRTS[walkerShirtIdx];

    // Prison jumpsuit (index 0) pairs matching torn orange pants; others wear dark denim/cargos
    const pantsTint = forceBoss
      ? 0x141210
      : kind === 'spitter'
      ? 0x8a6d18
      : kind === 'walker' && walkerShirtIdx === 0
      ? 0xc85514
      : WALKER_PANTS[Math.floor(Math.random() * WALKER_PANTS.length)];

    const skinMat = new THREE.MeshStandardMaterial({
      map: tex.zombieSkin,
      bumpMap: tex.zombieSkinBump,
      bumpScale: 0.04,
      color: skinTint,
      roughness: 0.68,
      metalness: 0.04,
      emissive: skinTint,
      emissiveIntensity: 0.18,
    });

    const shirtMat = new THREE.MeshStandardMaterial({
      map: tex.zombieCloth,
      color: shirtTint,
      roughness: 0.88,
      metalness: 0.02,
      emissive: shirtTint,
      emissiveIntensity: 0.18,
    });

    const pantsMat = new THREE.MeshStandardMaterial({
      map: tex.zombieCloth,
      color: pantsTint,
      roughness: 0.92,
      metalness: 0.02,
      emissive: pantsTint,
      emissiveIntensity: 0.1,
    });

    const darkSocketMat = new THREE.MeshStandardMaterial({ color: 0x160c0c, roughness: 0.95 });
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.85 });
    const eyeHex = 0xfef08a;
    const irisMat = new THREE.MeshBasicMaterial({ color: eyeHex });

    // Soft realistic contact shadow disc on ground (replaces vector neon ring!)
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x05070a,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    const woundMat = new THREE.MeshStandardMaterial({
      color: 0x7f1111,
      roughness: 0.35,
      metalness: 0.08,
    });
    const hpBgMat = new THREE.MeshBasicMaterial({
      color: 0x090d16,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    });
    const hpFillMat = new THREE.MeshBasicMaterial({
      color: forceBoss ? 0xff5500 : kind === 'brute' ? 0xf97316 : 0xef4444,
      side: THREE.DoubleSide,
    });

    const entityMaterials: THREE.Material[] = [
      skinMat,
      shirtMat,
      pantsMat,
      darkSocketMat,
      bootMat,
      irisMat,
      shadowMat,
      woundMat,
      hpBgMat,
      hpFillMat,
    ];
    const shadow = new THREE.Mesh(GEO.shadowDisc, shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.03;
    group.add(shadow);

    // 1. Sculpted Pelvis & Two-Segment Articulated Organic Legs
    const pelvis = new THREE.Mesh(GEO.pelvis, pantsMat);
    pelvis.scale.set(1.15, 0.72, 0.82);
    pelvis.position.y = 0.96;
    pelvis.castShadow = true;
    group.add(pelvis);

    const buildOrganicLeg = (xOffset: number) => {
      const hipRoot = new THREE.Group();
      hipRoot.position.set(xOffset, 0.92, 0);

      const thigh = new THREE.Mesh(GEO.thigh, pantsMat);
      thigh.position.y = -0.23;
      thigh.castShadow = true;
      hipRoot.add(thigh);

      const kneePivot = new THREE.Group();
      kneePivot.position.set(0, -0.46, 0);
      hipRoot.add(kneePivot);

      const kneeCap = new THREE.Mesh(GEO.knee, pantsMat);
      kneePivot.add(kneeCap);

      const calf = new THREE.Mesh(GEO.calf, pantsMat);
      calf.position.y = -0.22;
      calf.castShadow = true;
      kneePivot.add(calf);

      const boot = new THREE.Mesh(GEO.boot, bootMat);
      boot.rotation.x = Math.PI / 2;
      boot.position.set(0, -0.44, 0.06);
      kneePivot.add(boot);

      return { hipRoot, kneePivot };
    };

    const legL = buildOrganicLeg(-0.16);
    const legR = buildOrganicLeg(0.16);
    group.add(legL.hipRoot, legR.hipRoot);

    // 2. Hunched Organic Upper Body (Waist -> Sculpted Ribcage/Chest -> Neck -> Skull)
    const upperBody = new THREE.Group();
    upperBody.position.set(0, 1.0, 0);
    // Authentic zombie forward hunch
    upperBody.rotation.x = kind === 'runner' ? 0.36 : kind === 'brute' ? 0.24 : 0.16;
    group.add(upperBody);

    const abdomen = new THREE.Mesh(GEO.abdomen, shirtMat);
    abdomen.position.y = 0.2;
    abdomen.scale.set(kind === 'brute' ? 1.32 : 1.0, 1.0, kind === 'spitter' ? 1.35 : 0.88);
    abdomen.castShadow = true;
    upperBody.add(abdomen);

    const chest = new THREE.Mesh(GEO.chest, shirtMat);
    chest.position.set(0, 0.54, 0.02);
    chest.scale.set(
      kind === 'brute' ? 1.42 : 1.08,
      1.06,
      kind === 'brute' ? 1.05 : 0.78
    );
    chest.castShadow = true;
    upperBody.add(chest);

    // Subtle bloody laceration patch on chest (extra prominent on bloodstained white tees!)
    const wound = new THREE.Mesh(GEO.eyeSocket, woundMat);
    const isWhiteTee = kind === 'walker' && walkerShirtIdx === 1;
    wound.scale.set(isWhiteTee ? 3.5 : 2.4, isWhiteTee ? 3.8 : 2.8, 0.6);
    wound.position.set(0.06, 0.52, 0.26);
    upperBody.add(wound);

    // 3. Craning Neck & Sculpted Humanoid Zombie Head
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.88, 0.08);
    upperBody.add(headGroup);

    const neck = new THREE.Mesh(GEO.neck, skinMat);
    neck.position.set(0, 0.06, 0.02);
    neck.rotation.x = 0.22;
    headGroup.add(neck);

    const cranium = new THREE.Mesh(GEO.cranium, skinMat);
    cranium.scale.set(0.88, 1.08, 0.98);
    cranium.position.set(0, 0.26, 0.06);
    cranium.castShadow = true;
    headGroup.add(cranium);

    // Sunken dark orbital eye sockets + eerie pinprick glowing irises
    for (const ex of [-0.075, 0.075]) {
      const socket = new THREE.Mesh(GEO.eyeSocket, darkSocketMat);
      socket.scale.set(1.0, 0.8, 0.6);
      socket.position.set(ex, 0.27, 0.24);
      headGroup.add(socket);

      const iris = new THREE.Mesh(GEO.iris, irisMat);
      iris.position.set(ex, 0.27, 0.268);
      headGroup.add(iris);
    }

    // Sculpted Nose Bridge
    const nose = new THREE.Mesh(GEO.nose, skinMat);
    nose.rotation.x = Math.PI * 0.42;
    nose.position.set(0, 0.23, 0.27);
    headGroup.add(nose);

    // Articulated Hanging Lower Jaw with Dark Mouth Cavity
    const jawGroup = new THREE.Group();
    jawGroup.position.set(0, 0.14, 0.1);
    const jawMesh = new THREE.Mesh(GEO.jaw, skinMat);
    jawMesh.scale.set(0.84, 0.58, 0.95);
    jawMesh.position.set(0, -0.02, 0.05);
    jawGroup.add(jawMesh);

    const mouthCav = new THREE.Mesh(GEO.eyeSocket, darkSocketMat);
    mouthCav.scale.set(1.5, 0.75, 0.7);
    mouthCav.position.set(0, 0.02, 0.14);
    jawGroup.add(mouthCav);
    headGroup.add(jawGroup);

    // 4. Sculpted Organic Arms (Deltoid + Upper Arm + Bent Elbow + Forearm + Reaching Hand)
    const buildOrganicArm = (side: -1 | 1): THREE.Group => {
      const shoulderX = (kind === 'brute' ? 0.54 : 0.39) * side;
      const armRoot = new THREE.Group();
      armRoot.position.set(shoulderX, 0.72, 0.03);

      const deltoid = new THREE.Mesh(GEO.shoulder, shirtMat);
      deltoid.scale.setScalar(kind === 'brute' ? 1.45 : 1.0);
      armRoot.add(deltoid);

      // Upper arm angled forward in shambling reach
      const upperArm = new THREE.Mesh(GEO.upperArm, shirtMat);
      upperArm.rotation.x = -Math.PI * 0.32;
      upperArm.position.set(0, -0.14, 0.18);
      upperArm.castShadow = true;
      armRoot.add(upperArm);

      // Bent forearm & bare decayed skin reaching forward
      const foreArm = new THREE.Mesh(GEO.foreArm, skinMat);
      foreArm.rotation.x = -Math.PI * 0.46;
      foreArm.position.set(side * -0.03, -0.22, 0.52);
      foreArm.castShadow = true;
      armRoot.add(foreArm);

      // Organic Hand & 3 Splayed Fingers
      const hand = new THREE.Mesh(GEO.hand, skinMat);
      hand.scale.set(0.9, 0.65, 1.15);
      hand.position.set(side * -0.04, -0.22, 0.76);
      armRoot.add(hand);

      for (const fOff of [-0.04, 0, 0.04]) {
        const finger = new THREE.Mesh(GEO.finger, skinMat);
        finger.rotation.x = Math.PI * 0.45;
        finger.position.set(side * -0.04 + fOff, -0.23, 0.85);
        armRoot.add(finger);
      }

      return armRoot;
    };

    const leftArm = buildOrganicArm(-1);
    const rightArm = buildOrganicArm(1);
    // Asymmetric undead posture
    leftArm.rotation.x = -0.18;
    rightArm.rotation.x = 0.08;
    upperBody.add(leftArm, rightArm);

    // 5. Realistic Archetype Details
    if (kind === 'spitter') {
      // Translucent glowing toxic bile pustules on shoulders & upper back
      const bileMat = new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x06b6d4,
        emissiveIntensity: 0.75,
        roughness: 0.2,
      });
      entityMaterials.push(bileMat);
      for (const [px, py, pz, s] of [
        [-0.22, 0.72, -0.18, 1.1],
        [0.2, 0.66, -0.2, 1.35],
        [0.02, 0.54, -0.25, 1.0],
      ]) {
        const sac = new THREE.Mesh(GEO.pustule, bileMat);
        sac.position.set(px, py, pz);
        sac.scale.setScalar(s);
        upperBody.add(sac);
      }
    } else if (kind === 'brute') {
      // Heavy jagged concrete/steel scrap club in right hand
      const rubbleMat = new THREE.MeshStandardMaterial({
        color: forceBoss ? 0x27272a : 0x52525b,
        roughness: 0.85,
        metalness: 0.25,
      });
      entityMaterials.push(rubbleMat);
      const club = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), rubbleMat);
      club.scale.set(0.8, 0.8, 2.2);
      club.position.set(0, -0.22, 0.96);
      rightArm.add(club);

      if (forceBoss) {
        // Boss Alpha Brute: Glowing molten magma scars across torso, shoulders, cranium & magma club core
        const magmaMat = new THREE.MeshStandardMaterial({
          color: 0xff5500,
          emissive: 0xff4500,
          emissiveIntensity: 1.9,
          roughness: 0.25,
        });
        entityMaterials.push(magmaMat);

        const scarCoords: [number, number, number, number, number, number, number][] = [
          [0.0, 0.56, 0.27, 2.8, 0.55, 0.4, 0.35],
          [-0.16, 0.42, 0.25, 2.2, 0.45, 0.4, -0.45],
          [0.14, 0.65, -0.24, 2.4, 0.5, 0.4, 0.25],
          [-0.55, 0.76, 0.05, 1.4, 0.45, 1.4, 0.15],
          [0.55, 0.76, 0.05, 1.4, 0.45, 1.4, -0.15],
        ];
        for (const [sx, sy, sz, scx, scy, scz, rz] of scarCoords) {
          const scar = new THREE.Mesh(GEO.eyeSocket, magmaMat);
          scar.position.set(sx, sy, sz);
          scar.scale.set(scx, scy, scz);
          scar.rotation.z = rz;
          upperBody.add(scar);
        }

        const headScar = new THREE.Mesh(GEO.eyeSocket, magmaMat);
        headScar.position.set(0.06, 0.34, 0.18);
        headScar.scale.set(1.8, 0.45, 1.4);
        headScar.rotation.z = 0.42;
        headGroup.add(headScar);

        const clubEmber = new THREE.Mesh(GEO.pustule, magmaMat);
        clubEmber.position.set(0, -0.22, 1.18);
        clubEmber.scale.set(0.95, 0.95, 1.4);
        rightArm.add(clubEmber);
      }
    }

    // Subtle slim floating HP bar (only turns bright once damaged)
    const hpBg = new THREE.Mesh(GEO.hpBg, hpBgMat);
    hpBg.position.y = 2.48;
    group.add(hpBg);

    const hpBarFill = new THREE.Mesh(GEO.hpFill, hpFillMat);
    hpBarFill.position.set(0, 2.48, 0.01);
    group.add(hpBarFill);

    // Spawn zombies marching down the 4 warm-lit city avenues
    const lane = forcedLane !== undefined ? forcedLane : Math.floor(Math.random() * 4);
    const laneAngle = (lane * Math.PI) / 2;
    const lateralSpread = forceBoss
      ? 0
      : (Math.random() - 0.5) * (forcedLane !== undefined ? 4.8 : 6.2);
    const spawnDist = forceBoss ? 48 : 42 + Math.random() * 14;
    const sx = Math.cos(laneAngle) * spawnDist - Math.sin(laneAngle) * lateralSpread;
    const sz = Math.sin(laneAngle) * spawnDist + Math.cos(laneAngle) * lateralSpread;
    group.position.set(sx, 0, sz);
    group.lookAt(0, 0, 0);

    if (forceBoss) {
      this.sceneManager.addCameraShake(0.42);
      state.addLog('🔥 ALPHA BOSS BRUTE inbound! Focus all fire!', 'warn');
      this.combatFX?.spawnFloatingText?.(
        new THREE.Vector3(sx, 4.2, sz),
        '⚠️ ALPHA BOSS',
        '#ff5500',
        true
      );
    }

    this.sceneManager.scene.add(group);
    this.zombies.push({
      id: this.nextId++,
      kind,
      isBoss: forceBoss,
      group,
      upperBody,
      torsoMesh: chest,
      headGroup,
      jawGroup,
      leftArm,
      rightArm,
      leftLeg: legL.hipRoot,
      rightLeg: legR.hipRoot,
      leftKnee: legL.kneePivot,
      rightKnee: legR.kneePivot,
      hpBg,
      hpBarFill,
      hp: maxHp,
      maxHp,
      speed,
      damagePerSec,
      btcReward,
      scoreValue,
      walkPhase: Math.random() * Math.PI * 2,
      limpBias: Math.random() > 0.5 ? 1 : -1,
      hitFlashTimer: 0,
      stunTimer: 0,
      burnTimer: 0,
      knockbackVel: new THREE.Vector3(),
      stompCooldown: 0,
      baseShirtEmissive: shirtTint,
      materials: entityMaterials,
    });
  }

  public damageZombie(z: ZombieEntity, dmg: number, state: GameState, isDot = false): void {
    if (z.hp <= 0) return;
    z.hp -= dmg;

    if (!isDot) {
      z.hitFlashTimer = 0.08;
      const torsoMat = z.torsoMesh.material as THREE.MeshStandardMaterial;
      torsoMat.emissive.setHex(0x991b1b);
      torsoMat.emissiveIntensity = 0.75;
    }

    const ratio = Math.max(0.01, z.hp / z.maxHp);
    z.hpBarFill.scale.x = ratio;

    if (z.hp <= 0) {
      const pos = z.group.position.clone().add(new THREE.Vector3(0, 1.2, 0));
      const bloodColor = z.kind === 'spitter' ? 0x22d3ee : z.isBoss ? 0xff5500 : 0x991b1b;
      this.sceneManager.spawnParticles(pos, bloodColor, z.isBoss ? 24 : z.kind === 'brute' ? 14 : 8);
      if (z.isBoss) {
        this.sceneManager.spawnShockwave(z.group.position, 0xff5500, 5.2);
        this.sceneManager.addCameraShake(0.48);
      } else if (z.kind === 'brute') {
        this.sceneManager.spawnShockwave(z.group.position, 0xf97316, 2.8);
        this.sceneManager.addCameraShake(0.26);
      }

      // Move killed zombie into lingering corpses[] with backward knockback away from bunker
      z.hpBg.visible = false;
      z.hpBarFill.visible = false;
      const torsoMat = z.torsoMesh.material as THREE.MeshStandardMaterial;
      torsoMat.emissive.setHex(0x000000);
      torsoMat.emissiveIntensity = 0;

      const idx = this.zombies.indexOf(z);
      if (idx !== -1) this.zombies.splice(idx, 1);

      const awayDir = z.group.position.clone().setY(0);
      if (awayDir.lengthSq() < 0.001) {
        awayDir.set(0, 0, 1);
      } else {
        awayDir.normalize();
      }
      const knockSpeed = z.isBoss ? 4.2 : z.kind === 'brute' ? 5.2 : 7.4;
      const corpseVel = awayDir.multiplyScalar(knockSpeed).add(z.knockbackVel);

      while (this.corpses.length >= 45) {
        const oldest = this.corpses.shift()!;
        this.disposeCorpse(oldest);
      }
      this.corpses.push({
        group: z.group,
        vel: corpseVel,
        tilt: 0,
        age: 0,
        maxAge: 12.0,
        materials: z.materials,
      });

      this.combatFX?.spawnGroundDecal?.(
        z.group.position.x,
        z.group.position.z,
        'blood',
        z.isBoss ? 1.65 : z.kind === 'brute' ? 1.25 : 0.95
      );

      state.zombiesKilled++;
      state.btcBalance += z.btcReward;
      state.totalBtcMined += z.btcReward;
      const killRes = state.registerKill(z.scoreValue);
      state.zombiesRemainingInWave = Math.max(0, this.zombies.length + state.zombiesToSpawn);
      this.sfx.playZombieKill();

      const textPos = pos.clone().add(new THREE.Vector3(0, 0.85, 0));
      if (z.isBoss) {
        this.combatFX?.spawnFloatingText?.(
          textPos,
          `👑 ALPHA SLAIN! +₿${z.btcReward.toFixed(4)}`,
          '#ff6a00',
          true
        );
      } else {
        this.combatFX?.spawnFloatingText?.(textPos, `+₿${z.btcReward.toFixed(4)}`, '#fbbf24');
      }

      if (killRes.combo > 0 && killRes.combo % 5 === 0) {
        this.combatFX?.spawnFloatingText?.(
          textPos.clone().add(new THREE.Vector3(0, 0.8, 0)),
          `🔥 ${killRes.combo}x STREAK!`,
          '#f97316',
          true
        );
      }
    }
  }

  public applyEmpPulse(radius: number, stunSec: number, dmg: number, state: GameState): number {
    let hitCount = 0;
    const origin = new THREE.Vector3(0, 3.4, 0);
    this.combatFX?.spawnEmpArcRing?.(origin);
    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const z = this.zombies[i];
      const dist = Math.hypot(z.group.position.x, z.group.position.z);
      if (dist <= radius) {
        z.stunTimer = Math.max(z.stunTimer, stunSec);
        const zCenter = z.group.position.clone().add(new THREE.Vector3(0, 1.4, 0));
        this.combatFX?.spawnLightningArc?.(origin, zCenter, 0.34);
        this.damageZombie(z, dmg, state);
        hitCount++;
      }
    }
    return hitCount;
  }

  public applyAoEExplosion(
    pos: THREE.Vector3,
    radius: number,
    dmg: number,
    burnSec: number,
    state: GameState
  ): number {
    this.combatFX?.spawnGroundDecal?.(pos.x, pos.z, 'scorch', Math.max(1.0, radius * 0.25));
    this.combatFX?.spawnFirePatch?.(pos.x, pos.z, Math.max(8.0, burnSec));
    this.sceneManager.spawnShockwave(pos, 0xf97316, radius * 0.65);
    this.sceneManager.spawnParticles(pos.clone().add(new THREE.Vector3(0, 0.8, 0)), 0xf97316, 18);
    this.sceneManager.addCameraShake(0.35);

    let hitCount = 0;
    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const z = this.zombies[i];
      const dx = z.group.position.x - pos.x;
      const dz = z.group.position.z - pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= radius) {
        const falloff = Math.max(0.4, 1 - dist / radius);
        if (dist > 0.05) {
          z.knockbackVel.x += (dx / dist) * 9.5 * falloff;
          z.knockbackVel.z += (dz / dist) * 9.5 * falloff;
        }
        z.burnTimer = Math.max(z.burnTimer, burnSec);
        this.damageZombie(z, dmg * falloff, state);
        hitCount++;
      }
    }
    return hitCount;
  }

  private updateCorpses(dt: number): void {
    for (let i = this.corpses.length - 1; i >= 0; i--) {
      const c = this.corpses[i];
      c.age += dt;
      if (c.age >= c.maxAge) {
        this.disposeCorpse(c);
        this.corpses.splice(i, 1);
        continue;
      }

      if (c.vel.lengthSq() > 0.01) {
        c.group.position.x += c.vel.x * dt;
        c.group.position.z += c.vel.z * dt;
        c.vel.multiplyScalar(Math.max(0, 1 - dt * 5.8));
      }

      if (c.tilt < Math.PI / 2) {
        c.tilt = Math.min(Math.PI / 2, c.tilt + dt * 5.4);
        c.group.rotation.x = -c.tilt;
        c.group.position.y = (c.tilt / (Math.PI / 2)) * 0.22;
      }

      if (c.age > c.maxAge - 1.5) {
        c.group.position.y -= dt * 0.65;
      }
    }
  }

  public update(dt: number, state: GameState): void {
    if (state.isPaused) return;

    // Keep corpses toppling & decaying smoothly even right after wave completion
    this.updateCorpses(dt);

    if (state.phase !== 'combat') return;

    if (state.zombiesToSpawn > 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        const isBossRound = state.getRoundInLevel(state.round) === GameState.ROUNDS_PER_LEVEL;
        if (isBossRound && !this.bossSpawnedForWave) {
          this.bossSpawnedForWave = true;
          this.spawnZombie(state, true);
          state.zombiesToSpawn--;
        }

        const burstMax =
          state.difficulty === 'ultrahard'
            ? Math.min(state.zombiesToSpawn, 2 + Math.floor(state.round * 0.8))
            : state.difficulty === 'hard'
            ? Math.min(
                state.zombiesToSpawn,
                state.round === 1 ? 2 : 1 + Math.floor(state.round * 0.5)
              )
            : state.round === 1
            ? Math.min(state.zombiesToSpawn, 2)
            : Math.min(state.zombiesToSpawn, 1 + Math.floor(state.round * 0.35));

        const burstLane = Math.floor(Math.random() * 4);
        for (let b = 0; b < burstMax; b++) {
          this.spawnZombie(state, false, burstMax > 1 ? burstLane : undefined);
          state.zombiesToSpawn--;
        }

        if (state.round === 1) {
          this.spawnTimer = 0.45 + Math.random() * 0.3;
        } else {
          const speedFactor =
            state.difficulty === 'ultrahard' ? 0.38 : state.difficulty === 'hard' ? 0.62 : 1.0;
          const baseInterval = Math.max(0.14, (1.15 - state.round * 0.08) * speedFactor);
          this.spawnTimer = baseInterval * (0.6 + Math.random() * 0.6);
        }
      }
    }

    const firePatches = this.combatFX?.getActiveFirePatches?.() ?? [];

    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const z = this.zombies[i];

      const torsoMat = z.torsoMesh.material as THREE.MeshStandardMaterial;

      if (z.hitFlashTimer > 0) {
        z.hitFlashTimer -= dt;
        if (z.hitFlashTimer <= 0) {
          torsoMat.emissive.setHex(z.baseShirtEmissive);
          torsoMat.emissiveIntensity = 0.18;
        }
      }

      if (z.knockbackVel.lengthSq() > 0.01) {
        z.group.position.x += z.knockbackVel.x * dt;
        z.group.position.z += z.knockbackVel.z * dt;
        z.knockbackVel.multiplyScalar(Math.max(0, 1 - dt * 7.5));
      }

      let inFirePatch = false;
      for (const fp of firePatches) {
        if (Math.hypot(z.group.position.x - fp.x, z.group.position.z - fp.z) <= fp.radius) {
          inFirePatch = true;
          break;
        }
      }

      if (z.burnTimer > 0 || inFirePatch) {
        if (z.burnTimer > 0) z.burnTimer = Math.max(0, z.burnTimer - dt);
        if (z.hitFlashTimer <= 0) {
          torsoMat.emissive.setHex(0x9a3412);
          torsoMat.emissiveIntensity = 0.65;
        }
        if (Math.random() < dt * 4.5) {
          this.sceneManager.spawnParticles(
            z.group.position.clone().add(new THREE.Vector3(0, 1.3, 0)),
            0xf97316,
            1
          );
        }
        this.damageZombie(z, 22 * dt, state, true);
        if (z.hp <= 0) continue;
      } else if (z.hitFlashTimer <= 0 && z.stunTimer <= 0) {
        torsoMat.emissive.setHex(z.baseShirtEmissive);
        torsoMat.emissiveIntensity = 0.18;
      }

      if (z.stunTimer > 0) {
        z.stunTimer = Math.max(0, z.stunTimer - dt);
        z.upperBody.rotation.z = (Math.random() - 0.5) * 0.28;
        z.headGroup.rotation.y = (Math.random() - 0.5) * 0.36;
        torsoMat.emissive.setHex(0x0284c7);
        torsoMat.emissiveIntensity = 0.7;
        if (z.stunTimer <= 0 && z.hitFlashTimer <= 0) {
          torsoMat.emissive.setHex(z.baseShirtEmissive);
          torsoMat.emissiveIntensity = 0.18;
        }
        continue;
      }

      const dist = Math.hypot(z.group.position.x, z.group.position.z);
      if (dist > this.wallAttackRadius) {
        const dirX = -z.group.position.x / dist;
        const dirZ = -z.group.position.z / dist;
        z.group.position.x += dirX * z.speed * dt;
        z.group.position.z += dirZ * z.speed * dt;

        // Organic asymmetric zombie shamble (bent knees, torso sway, head loll, clawing reach)
        z.walkPhase += dt * z.speed * 3.9;
        const s = Math.sin(z.walkPhase);
        const c = Math.cos(z.walkPhase);

        z.leftLeg.rotation.x = s * 0.62;
        z.rightLeg.rotation.x = -s * (z.kind === 'walker' ? 0.42 : 0.62); // Walker limp!
        z.leftKnee.rotation.x = Math.max(0, -c) * 0.72;
        z.rightKnee.rotation.x = Math.max(0, c) * 0.68;

        z.upperBody.rotation.z = s * 0.11 * z.limpBias;
        z.headGroup.rotation.z = -s * 0.16 * z.limpBias;
        z.headGroup.rotation.y = c * 0.14;
        z.jawGroup.rotation.x = Math.abs(Math.sin(z.walkPhase * 0.6)) * 0.32;

        z.leftArm.rotation.x = -0.18 + s * 0.28;
        z.rightArm.rotation.x = 0.08 - s * 0.26;
        z.group.position.y = Math.abs(s) * 0.09;

        if (z.isBoss) {
          z.stompCooldown -= dt;
          if (z.stompCooldown <= 0 && Math.abs(s) > 0.94) {
            z.stompCooldown = 0.45;
            this.sceneManager.addCameraShake(0.11);
          }
        }
      } else {
        // Feral lunging & tearing at the perimeter wall
        z.walkPhase += dt * 9.2;
        const smash = Math.sin(z.walkPhase);
        z.leftArm.rotation.x = -0.35 + smash * 0.75;
        z.rightArm.rotation.x = -0.35 - smash * 0.75;
        z.upperBody.rotation.x = 0.25 + Math.abs(smash) * 0.22;
        z.jawGroup.rotation.x = 0.2 + Math.abs(smash) * 0.45;
        z.leftLeg.rotation.x = 0;
        z.rightLeg.rotation.x = 0;
        z.leftKnee.rotation.x = 0.15;
        z.rightKnee.rotation.x = 0.15;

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
