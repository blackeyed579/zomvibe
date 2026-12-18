import * as THREE from 'three';
import { GameState } from '../state/GameState';
import { SceneManager } from './SceneManager';
import { SoundFX } from '../audio/SoundFX';

export type ZombieKind =
  | 'walker'
  | 'runner'
  | 'spitter'
  | 'sapper'
  | 'necro'
  | 'tunneler'
  | 'brute';

export interface CombatFXLike {
  spawnGroundDecal?(x: number, z: number, kind: 'blood' | 'scorch', scale?: number): void;
  spawnFirePatch?(x: number, z: number, duration?: number): void;
  spawnLightningArc?(
    start: THREE.Vector3,
    end: THREE.Vector3,
    life?: number,
    outerHex?: number,
    coreHex?: number
  ): void;
  spawnEmpArcRing?(origin?: THREE.Vector3): void;
  spawnAcidGlob?(start: THREE.Vector3, target: THREE.Vector3): void;
  spawnCryoArc?(start: THREE.Vector3, end: THREE.Vector3): void;
  spawnOrbitalBeam?(target: THREE.Vector3): void;
  spawnNecroPulse?(pos: THREE.Vector3): void;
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
  slowTimer: number;
  abilityCooldown: number;
  burrowTimer: number;
  hasBurrowed: boolean;
  bossPhase2: boolean;
  knockbackVel: THREE.Vector3;
  stompCooldown: number;
  baseShirtMat: THREE.MeshStandardMaterial;
}

interface CorpseEntity {
  group: THREE.Group;
  vel: THREE.Vector3;
  tilt: number;
  age: number;
  maxAge: number;
}

// Streamlined shared organic geometries (~11 meshes per zombie, zero boxes)
const GEO = {
  pelvis: new THREE.SphereGeometry(0.27, 10, 8),
  chest: new THREE.SphereGeometry(0.36, 12, 10),
  cranium: new THREE.SphereGeometry(0.22, 12, 10),
  jaw: new THREE.SphereGeometry(0.155, 10, 8),
  iris: new THREE.SphereGeometry(0.042, 8, 6),
  arm: new THREE.CapsuleGeometry(0.072, 0.54, 4, 8),
  leg: new THREE.CapsuleGeometry(0.098, 0.64, 4, 8),
  pustule: new THREE.SphereGeometry(0.14, 8, 8),
  club: new THREE.DodecahedronGeometry(0.24, 0),
  scar: new THREE.SphereGeometry(0.055, 8, 6),
  shadowDisc: new THREE.CircleGeometry(0.68, 14),
  hpBg: new THREE.PlaneGeometry(0.92, 0.1),
  hpFill: new THREE.PlaneGeometry(0.88, 0.065),
};

// Varied vivid survival contrast palettes for walkers
const WALKER_SHIRTS = [0xf97316, 0xe7e5e4, 0x2a4a75, 0x566b46, 0x991b1b, 0x475569];
const WALKER_PANTS = [0x1e3554, 0x26292e, 0x1b2538, 0x383127];
const SKIN_TINTS = [0x9aa48a, 0xb08b7e, 0x8ea88f, 0x9e746b, 0x452b28];

export class ZombieSystem {
  private static readonly MAX_ACTIVE_ZOMBIES = 72;
  private static readonly MAX_CORPSES = 18;
  private static readonly CORPSE_MAX_AGE = 6.5;

  private sceneManager: SceneManager;
  private sfx: SoundFX;
  private combatFX: CombatFXLike | null = null;
  public zombies: ZombieEntity[] = [];
  private corpses: CorpseEntity[] = [];
  private nextId = 1;
  private spawnTimer = 0;
  private bossSpawnedForWave = false;

  public readonly wallAttackRadius = 14.4;

  // Shared Material Palette Pool (zero per-zombie material allocations!)
  private skinMats: THREE.MeshStandardMaterial[] = [];
  private shirtMats: THREE.MeshStandardMaterial[] = [];
  private pantsMats: THREE.MeshStandardMaterial[] = [];
  private bootMat: THREE.MeshStandardMaterial;
  private eyeMat: THREE.MeshBasicMaterial;
  private woundMat: THREE.MeshStandardMaterial;
  private shadowMat: THREE.MeshBasicMaterial;
  private hpBgMat: THREE.MeshBasicMaterial;
  private hpFillMat: THREE.MeshBasicMaterial;
  private hpFillBruteMat: THREE.MeshBasicMaterial;
  private hpFillBossMat: THREE.MeshBasicMaterial;
  private hitFlashMat: THREE.MeshStandardMaterial;
  private burnMat: THREE.MeshStandardMaterial;
  private stunMat: THREE.MeshStandardMaterial;
  private cryoSlowMat: THREE.MeshStandardMaterial;
  private sapperPackMat: THREE.MeshStandardMaterial;
  private necroOrbMat: THREE.MeshBasicMaterial;
  private tunnelerShellMat: THREE.MeshStandardMaterial;
  private magmaMat: THREE.MeshStandardMaterial;
  private bileMat: THREE.MeshStandardMaterial;
  private rubbleMat: THREE.MeshStandardMaterial;

  // Scratch vectors (zero per-frame allocations)
  private tmpVecA = new THREE.Vector3();
  private tmpVecB = new THREE.Vector3();
  private tmpVecC = new THREE.Vector3();
  private tmpVecD = new THREE.Vector3();
  private railCandidates: { z: ZombieEntity; proj: number }[] = [];

  constructor(sceneManager: SceneManager, sfx: SoundFX) {
    this.sceneManager = sceneManager;
    this.sfx = sfx;

    const tex = this.sceneManager.textures;

    this.skinMats = SKIN_TINTS.map(
      (tint) =>
        new THREE.MeshStandardMaterial({
          map: tex.zombieSkin,
          bumpMap: tex.zombieSkinBump,
          bumpScale: 0.04,
          color: tint,
          roughness: 0.68,
          metalness: 0.04,
          emissive: tint,
          emissiveIntensity: 0.18,
        })
    );

    const makeShirtMat = (tint: number) =>
      new THREE.MeshStandardMaterial({
        map: tex.zombieCloth,
        color: tint,
        roughness: 0.88,
        metalness: 0.02,
        emissive: tint,
        emissiveIntensity: 0.18,
      });

    // Indices 0..5 walkers, 6 runner, 7 spitter, 8 brute, 9 boss, 10 sapper, 11 necro, 12 tunneler
    this.shirtMats = [
      ...WALKER_SHIRTS.map(makeShirtMat),
      makeShirtMat(0x991b1b),
      makeShirtMat(0xc9a227),
      makeShirtMat(0x2c333d),
      makeShirtMat(0x1c1917),
      makeShirtMat(0xea580c),
      makeShirtMat(0x581c87),
      makeShirtMat(0x78350f),
    ];

    const makePantsMat = (tint: number) =>
      new THREE.MeshStandardMaterial({
        map: tex.zombieCloth,
        color: tint,
        roughness: 0.92,
        metalness: 0.02,
        emissive: tint,
        emissiveIntensity: 0.1,
      });

    // Indices 0..3 walkers, 4 prison jumpsuit, 5 spitter, 6 boss
    this.pantsMats = [
      ...WALKER_PANTS.map(makePantsMat),
      makePantsMat(0xc85514),
      makePantsMat(0x8a6d18),
      makePantsMat(0x141210),
    ];

    this.bootMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.85 });
    this.eyeMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    this.woundMat = new THREE.MeshStandardMaterial({
      color: 0x7f1111,
      roughness: 0.35,
      metalness: 0.08,
    });
    this.shadowMat = new THREE.MeshBasicMaterial({
      color: 0x05070a,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    this.hpBgMat = new THREE.MeshBasicMaterial({
      color: 0x090d16,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    });
    this.hpFillMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      side: THREE.DoubleSide,
    });
    this.hpFillBruteMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      side: THREE.DoubleSide,
    });
    this.hpFillBossMat = new THREE.MeshBasicMaterial({
      color: 0xff5500,
      side: THREE.DoubleSide,
    });

    this.hitFlashMat = new THREE.MeshStandardMaterial({
      map: tex.zombieCloth,
      color: 0xfca5a5,
      emissive: 0x991b1b,
      emissiveIntensity: 0.85,
      roughness: 0.65,
    });
    this.burnMat = new THREE.MeshStandardMaterial({
      map: tex.zombieCloth,
      color: 0xfb923c,
      emissive: 0x9a3412,
      emissiveIntensity: 0.72,
      roughness: 0.75,
    });
    this.stunMat = new THREE.MeshStandardMaterial({
      map: tex.zombieCloth,
      color: 0x7dd3fc,
      emissive: 0x0284c7,
      emissiveIntensity: 0.78,
      roughness: 0.5,
    });
    this.cryoSlowMat = new THREE.MeshStandardMaterial({
      map: tex.zombieCloth,
      color: 0xbae6fd,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.65,
      roughness: 0.4,
    });
    this.sapperPackMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 1.4,
      roughness: 0.35,
    });
    this.necroOrbMat = new THREE.MeshBasicMaterial({ color: 0xd8b4fe });
    this.tunnelerShellMat = new THREE.MeshStandardMaterial({
      color: 0x92400e,
      roughness: 0.7,
      metalness: 0.25,
    });
    this.magmaMat = new THREE.MeshStandardMaterial({
      color: 0xff5500,
      emissive: 0xff4500,
      emissiveIntensity: 1.9,
      roughness: 0.25,
    });
    this.bileMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.75,
      roughness: 0.2,
    });
    this.rubbleMat = new THREE.MeshStandardMaterial({
      color: 0x52525b,
      roughness: 0.85,
      metalness: 0.25,
    });

    // Keep unused shared materials referenced cleanly without lint warnings
    void this.bootMat;
    void this.woundMat;
  }

  public setCombatFX(fx: CombatFXLike): void {
    this.combatFX = fx;
  }

  private removeCorpse(c: CorpseEntity): void {
    // Shared materials are pooled on ZombieSystem and never disposed per corpse
    this.sceneManager.scene.remove(c.group);
  }

  public clearAll(): void {
    for (const z of this.zombies) {
      this.sceneManager.scene.remove(z.group);
    }
    this.zombies = [];
    for (const c of this.corpses) {
      this.removeCorpse(c);
    }
    this.corpses = [];
    this.bossSpawnedForWave = false;
  }

  public startWave(state: GameState): void {
    state.phase = 'combat';
    const count = state.getWaveZombieCount(state.round);
    state.zombiesToSpawn = count;
    state.zombiesRemainingInWave = count;
    state.activeBoss = null;
    this.spawnTimer = 0.15;
    this.bossSpawnedForWave = false;
    this.sceneManager.getCityEnv().respawnBarrels();
    this.sfx.playWaveHorn();

    const lvl = state.getCurrentLevel();
    const rInLvl = state.getRoundInLevel();
    const scen = state.getScenario();
    state.addLog(
      `🚨 [${scen.badge} • R${rInLvl}/3 • ${state.getDifficultyLabel()}] ${count} hostiles inbound!`,
      'warn'
    );
  }

  private spawnZombie(
    state: GameState,
    forceBoss = false,
    forcedLane?: number,
    forcedKind?: ZombieKind,
    customPos?: { x: number; z: number }
  ): ZombieEntity {
    const round = state.round;
    const diff = state.difficulty;
    const scen = state.getScenario();
    const roll = Math.random();

    let kind: ZombieKind = forcedKind ?? 'walker';
    if (forceBoss) {
      kind = 'brute';
    } else if (!forcedKind) {
      if (round >= 7 && roll > 0.88) kind = 'tunneler';
      else if (round >= 7 && roll > 0.79) kind = 'necro';
      else if (round >= 3 && roll > 0.71) kind = 'sapper';
      else if (diff === 'ultrahard') {
        if (roll > 0.58) kind = 'brute';
        else if (roll > 0.44) kind = 'spitter';
        else if (roll > 0.28) kind = 'runner';
      } else if (diff === 'hard') {
        if (round >= 2 && roll > 0.62) kind = 'brute';
        else if (round >= 2 && roll > 0.48) kind = 'spitter';
        else if (roll > 0.32) kind = 'runner';
      } else {
        if (round >= 3 && roll > 0.62) kind = 'brute';
        else if (round >= 2 && roll > 0.48) kind = 'spitter';
        else if (round >= 2 && roll > 0.34) kind = 'runner';
      }
    }

    const diffHpMult = diff === 'ultrahard' ? 1.25 : diff === 'hard' ? 1.12 : 1.0;
    const diffSpeedMult = (diff === 'ultrahard' ? 1.28 : diff === 'hard' ? 1.14 : 1.0) * scen.enemySpeedMult;

    const hpScale = (1 + (round - 1) * 0.28) * diffHpMult;
    const maxHp = forceBoss
      ? 260 * hpScale * 4.6
      : kind === 'brute'
      ? 260 * hpScale
      : kind === 'necro'
      ? 165 * hpScale
      : kind === 'tunneler'
      ? 135 * hpScale
      : kind === 'spitter'
      ? 115 * hpScale
      : kind === 'sapper'
      ? 72 * hpScale
      : kind === 'runner'
      ? 60 * hpScale
      : 90 * hpScale;

    const baseSpeed = forceBoss
      ? 1.56
      : kind === 'runner'
      ? 4.45 + Math.random() * 0.6
      : kind === 'sapper'
      ? 3.85 + Math.random() * 0.35
      : kind === 'tunneler'
      ? 2.75
      : kind === 'necro'
      ? 2.25
      : kind === 'spitter'
      ? 2.85 + Math.random() * 0.35
      : kind === 'brute'
      ? 1.72
      : 2.5 + Math.random() * 0.4;

    const speed = baseSpeed * diffSpeedMult;
    const damagePerSec = forceBoss
      ? 72
      : kind === 'brute'
      ? 40
      : kind === 'tunneler'
      ? 34
      : kind === 'sapper'
      ? 140
      : kind === 'spitter'
      ? 22
      : kind === 'necro'
      ? 16
      : kind === 'runner'
      ? 17
      : 22;
    const btcReward =
      (forceBoss
        ? 0.018
        : kind === 'brute'
        ? 0.0024
        : kind === 'necro'
        ? 0.0032
        : kind === 'tunneler'
        ? 0.0022
        : kind === 'sapper'
        ? 0.002
        : kind === 'spitter'
        ? 0.0015
        : kind === 'runner'
        ? 0.0011
        : 0.0008) * scen.btcMult;
    const scoreValue = forceBoss
      ? 1800
      : kind === 'necro'
      ? 420
      : kind === 'brute'
      ? 350
      : kind === 'tunneler'
      ? 280
      : kind === 'sapper'
      ? 260
      : kind === 'spitter'
      ? 220
      : kind === 'runner'
      ? 150
      : 100;

    const group = new THREE.Group();
    const baseScale = forceBoss
      ? 2.55
      : kind === 'brute'
      ? 2.15
      : kind === 'necro'
      ? 1.75
      : kind === 'tunneler'
      ? 1.52
      : kind === 'sapper'
      ? 1.48
      : kind === 'spitter'
      ? 1.1 * 1.58
      : kind === 'runner'
      ? 0.95 * 1.58
      : (1.0 + (Math.random() - 0.5) * 0.1) * 1.58;
    group.scale.setScalar(baseScale);

    // Pick pooled materials (zero new Material allocations)
    const skinMat = forceBoss
      ? this.skinMats[4]
      : kind === 'brute'
      ? this.skinMats[3]
      : kind === 'spitter' || kind === 'necro'
      ? this.skinMats[2]
      : kind === 'runner' || kind === 'sapper'
      ? this.skinMats[1]
      : this.skinMats[0];

    const walkerShirtIdx = Math.floor(Math.random() * WALKER_SHIRTS.length);
    const shirtMat = forceBoss
      ? this.shirtMats[9]
      : kind === 'sapper'
      ? this.shirtMats[10]
      : kind === 'necro'
      ? this.shirtMats[11]
      : kind === 'tunneler'
      ? this.shirtMats[12]
      : kind === 'brute'
      ? this.shirtMats[8]
      : kind === 'spitter'
      ? this.shirtMats[7]
      : kind === 'runner'
      ? this.shirtMats[6]
      : this.shirtMats[walkerShirtIdx];

    const pantsMat = forceBoss
      ? this.pantsMats[6]
      : kind === 'spitter'
      ? this.pantsMats[5]
      : kind === 'walker' && walkerShirtIdx === 0
      ? this.pantsMats[4]
      : this.pantsMats[Math.floor(Math.random() * WALKER_PANTS.length)];

    // 1. Contact Shadow (1 mesh)
    const shadow = new THREE.Mesh(GEO.shadowDisc, this.shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.03;
    group.add(shadow);

    // 2. Sculpted Pelvis & 2 Organic Capsule Legs (3 meshes)
    const pelvis = new THREE.Mesh(GEO.pelvis, pantsMat);
    pelvis.scale.set(1.15, 0.76, 0.84);
    pelvis.position.y = 0.94;
    group.add(pelvis);

    const buildLeg = (xOffset: number): THREE.Group => {
      const hipRoot = new THREE.Group();
      hipRoot.position.set(xOffset, 0.92, 0);
      const legMesh = new THREE.Mesh(GEO.leg, pantsMat);
      legMesh.position.y = -0.44;
      hipRoot.add(legMesh);
      return hipRoot;
    };

    const leftLeg = buildLeg(-0.16);
    const rightLeg = buildLeg(0.16);
    group.add(leftLeg, rightLeg);

    // 3. Hunched Organic Upper Body -> Sculpted Chest (1 mesh)
    const upperBody = new THREE.Group();
    upperBody.position.set(0, 1.0, 0);
    upperBody.rotation.x = kind === 'runner' ? 0.36 : kind === 'brute' ? 0.24 : 0.16;
    group.add(upperBody);

    const chest = new THREE.Mesh(GEO.chest, shirtMat);
    chest.position.set(0, 0.44, 0.02);
    chest.scale.set(
      kind === 'brute' ? 1.42 : 1.08,
      1.32,
      kind === 'brute' ? 1.06 : kind === 'spitter' ? 1.15 : 0.82
    );
    // Selective Shadow Casting: torso only for Bosses, Brutes, and up to first 28 active zombies
    chest.castShadow = forceBoss || kind === 'brute' || this.zombies.length < 28;
    upperBody.add(chest);

    // 4. Sculpted Cranium + 2 Glowing Golden Eyes + Jaw (4 meshes)
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.88, 0.08);
    upperBody.add(headGroup);

    const cranium = new THREE.Mesh(GEO.cranium, skinMat);
    cranium.scale.set(0.88, 1.08, 0.98);
    cranium.position.set(0, 0.24, 0.06);
    headGroup.add(cranium);

    for (const ex of [-0.075, 0.075]) {
      const iris = new THREE.Mesh(GEO.iris, this.eyeMat);
      iris.position.set(ex, 0.25, 0.255);
      headGroup.add(iris);
    }

    const jawGroup = new THREE.Group();
    jawGroup.position.set(0, 0.13, 0.1);
    const jawMesh = new THREE.Mesh(GEO.jaw, skinMat);
    jawMesh.scale.set(0.84, 0.56, 0.95);
    jawMesh.position.set(0, -0.02, 0.05);
    jawGroup.add(jawMesh);
    headGroup.add(jawGroup);

    // 5. 2 Organic Angled Capsule Arms (2 meshes -> total 11 body meshes!)
    const buildArm = (side: -1 | 1): THREE.Group => {
      const shoulderX = (kind === 'brute' ? 0.54 : 0.39) * side;
      const armRoot = new THREE.Group();
      armRoot.position.set(shoulderX, 0.72, 0.03);

      const armMesh = new THREE.Mesh(GEO.arm, skinMat);
      armMesh.rotation.x = -Math.PI * 0.38;
      armMesh.position.set(side * -0.03, -0.14, 0.34);
      armRoot.add(armMesh);

      return armRoot;
    };

    const leftArm = buildArm(-1);
    const rightArm = buildArm(1);
    leftArm.rotation.x = -0.18;
    rightArm.rotation.x = 0.08;
    upperBody.add(leftArm, rightArm);

    // 6. Archetype Details (using shared pooled materials)
    if (kind === 'spitter') {
      const sacL = new THREE.Mesh(GEO.pustule, this.bileMat);
      sacL.position.set(-0.22, 0.68, -0.18);
      sacL.scale.setScalar(1.1);
      const sacR = new THREE.Mesh(GEO.pustule, this.bileMat);
      sacR.position.set(0.2, 0.62, -0.2);
      sacR.scale.setScalar(1.32);
      upperBody.add(sacL, sacR);
    } else if (kind === 'sapper') {
      const pack = new THREE.Mesh(GEO.chest, this.sapperPackMat);
      pack.position.set(0, 0.52, -0.24);
      pack.scale.set(0.68, 0.72, 0.52);
      const fuseOrb = new THREE.Mesh(GEO.pustule, this.magmaMat);
      fuseOrb.position.set(0, 0.85, 0.2);
      fuseOrb.scale.setScalar(0.8);
      upperBody.add(pack, fuseOrb);
    } else if (kind === 'necro') {
      const orb = new THREE.Mesh(GEO.pustule, this.necroOrbMat);
      orb.position.set(0.45, 1.08, 0.15);
      orb.scale.setScalar(1.05);
      const crown = new THREE.Mesh(GEO.jaw, this.necroOrbMat);
      crown.position.set(0, 0.55, 0);
      crown.scale.set(0.9, 0.55, 0.9);
      upperBody.add(orb);
      headGroup.add(crown);
    } else if (kind === 'tunneler') {
      const shell = new THREE.Mesh(GEO.club, this.tunnelerShellMat);
      shell.position.set(0, 0.62, -0.18);
      shell.scale.set(1.5, 1.3, 1.1);
      upperBody.add(shell);
    } else if (kind === 'brute') {
      const club = new THREE.Mesh(GEO.club, this.rubbleMat);
      club.scale.set(0.8, 0.8, 2.2);
      club.position.set(0, -0.22, 0.78);
      rightArm.add(club);

      if (forceBoss) {
        const chestScar = new THREE.Mesh(GEO.scar, this.magmaMat);
        chestScar.position.set(0.0, 0.5, 0.27);
        chestScar.scale.set(2.8, 0.55, 0.4);
        chestScar.rotation.z = 0.35;
        upperBody.add(chestScar);

        const clubEmber = new THREE.Mesh(GEO.pustule, this.magmaMat);
        clubEmber.position.set(0, -0.22, 0.98);
        clubEmber.scale.set(0.95, 0.95, 1.35);
        rightArm.add(clubEmber);
      }
    }

    // 7. Slim Floating HP Bar (initially hidden until damaged)
    const hpBg = new THREE.Mesh(GEO.hpBg, this.hpBgMat);
    hpBg.position.y = 2.48;
    hpBg.visible = false;
    group.add(hpBg);

    const fillMat = forceBoss
      ? this.hpFillBossMat
      : kind === 'brute'
      ? this.hpFillBruteMat
      : this.hpFillMat;
    const hpBarFill = new THREE.Mesh(GEO.hpFill, fillMat);
    hpBarFill.position.set(0, 2.48, 0.01);
    hpBarFill.visible = false;
    group.add(hpBarFill);

    // Spawn zombies marching down the active scenario lanes (or custom summoner position)
    let sx = 0;
    let sz = 0;
    if (customPos) {
      sx = customPos.x;
      sz = customPos.z;
    } else {
      const lanes = scen.activeLanes;
      const lane =
        forcedLane !== undefined ? forcedLane : lanes[Math.floor(Math.random() * lanes.length)];
      const laneAngle = (lane * Math.PI) / 2;
      const lateralSpread = forceBoss
        ? 0
        : (Math.random() - 0.5) * (forcedLane !== undefined ? 4.8 : 6.2);
      const spawnDist = forceBoss ? 48 : 42 + Math.random() * 14;
      sx = Math.cos(laneAngle) * spawnDist - Math.sin(laneAngle) * lateralSpread;
      sz = Math.sin(laneAngle) * spawnDist + Math.cos(laneAngle) * lateralSpread;
    }
    group.position.set(sx, 0, sz);
    group.lookAt(0, 0, 0);

    if (forceBoss) {
      this.sceneManager.addCameraShake(0.42);
      state.addLog(`🔥 BOSS: ${scen.bossName} inbound! Focus all fire!`, 'warn');
      this.tmpVecA.set(sx, 4.2, sz);
      this.combatFX?.spawnFloatingText?.(this.tmpVecA, `⚠️ ${scen.bossName}`, '#ff5500', true);
    }

    this.sceneManager.scene.add(group);
    const entity: ZombieEntity = {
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
      leftLeg,
      rightLeg,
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
      slowTimer: 0,
      abilityCooldown: kind === 'spitter' ? 1.8 : kind === 'necro' ? 3.5 : 0,
      burrowTimer: 0,
      hasBurrowed: false,
      bossPhase2: false,
      knockbackVel: new THREE.Vector3(),
      stompCooldown: 0,
      baseShirtMat: shirtMat,
    };
    this.zombies.push(entity);
    return entity;
  }

  public damageZombie(z: ZombieEntity, dmg: number, state: GameState, isDot = false): void {
    if (z.hp <= 0) return;
    z.hp -= dmg;

    if (!isDot) {
      z.hitFlashTimer = 0.08;
      z.torsoMesh.material = this.hitFlashMat;
    }

    if (z.hp > 0) {
      if (!z.hpBg.visible) {
        z.hpBg.visible = true;
        z.hpBarFill.visible = true;
      }
      z.hpBarFill.scale.x = Math.max(0.01, z.hp / z.maxHp);
      return;
    }

    // Zombie killed
    this.tmpVecA.copy(z.group.position);
    this.tmpVecA.y += 1.2;
    const bloodColor = z.kind === 'spitter' ? 0x22d3ee : z.isBoss ? 0xff5500 : 0x991b1b;
    this.sceneManager.spawnParticles(
      this.tmpVecA,
      bloodColor,
      z.isBoss ? 24 : z.kind === 'brute' ? 14 : 8
    );

    if (z.isBoss) {
      state.activeBoss = null;
      this.sceneManager.spawnShockwave(z.group.position, 0xff5500, 5.2);
      this.sceneManager.addCameraShake(0.48);
    } else if (z.kind === 'brute') {
      this.sceneManager.spawnShockwave(z.group.position, 0xf97316, 2.8);
      this.sceneManager.addCameraShake(0.26);
    } else if (z.kind === 'sapper') {
      const dist = Math.hypot(z.group.position.x, z.group.position.z);
      if (dist > this.wallAttackRadius + 0.8) {
        this.sfx.playSapperBlast();
        const blastPos = z.group.position.clone();
        this.combatFX?.spawnFloatingText?.(blastPos, '💥 SAPPER CHAIN!', '#fb923c', true);
        this.sceneManager.spawnShockwave(blastPos, 0xf97316, 3.8);
        for (let oi = this.zombies.length - 1; oi >= 0; oi--) {
          const oz = this.zombies[oi];
          if (oz === z || oz.hp <= 0) continue;
          if (Math.hypot(oz.group.position.x - blastPos.x, oz.group.position.z - blastPos.z) <= 5.2) {
            this.damageZombie(oz, 95, state, false);
          }
        }
      }
    }

    z.hpBg.visible = false;
    z.hpBarFill.visible = false;
    z.torsoMesh.castShadow = false;
    z.torsoMesh.material = z.baseShirtMat;

    const idx = this.zombies.indexOf(z);
    if (idx !== -1) this.zombies.splice(idx, 1);

    const awayDir = this.tmpVecB.set(z.group.position.x, 0, z.group.position.z);
    if (awayDir.lengthSq() < 0.001) {
      awayDir.set(0, 0, 1);
    } else {
      awayDir.normalize();
    }
    const knockSpeed = z.isBoss ? 4.2 : z.kind === 'brute' ? 5.2 : 7.4;
    const corpseVel = awayDir.clone().multiplyScalar(knockSpeed).add(z.knockbackVel);

    while (this.corpses.length >= ZombieSystem.MAX_CORPSES) {
      const oldest = this.corpses.shift()!;
      this.removeCorpse(oldest);
    }
    this.corpses.push({
      group: z.group,
      vel: corpseVel,
      tilt: 0,
      age: 0,
      maxAge: ZombieSystem.CORPSE_MAX_AGE,
    });

    this.combatFX?.spawnGroundDecal?.(
      z.group.position.x,
      z.group.position.z,
      'blood',
      z.isBoss ? 1.65 : z.kind === 'brute' ? 1.25 : 0.95
    );

    const bountyMult =
      state.perkBtcMult * (state.activeEvent === 'swarm_frenzy' ? 1.5 : 1.0);
    const btcEarned = Number((z.btcReward * bountyMult).toFixed(4));

    state.zombiesKilled++;
    state.btcBalance += btcEarned;
    state.totalBtcMined += btcEarned;
    const killRes = state.registerKill(z.scoreValue);
    state.zombiesRemainingInWave = Math.max(0, this.zombies.length + state.zombiesToSpawn);
    this.sfx.playZombieKill();

    this.tmpVecC.copy(this.tmpVecA);
    this.tmpVecC.y += 0.85;
    if (z.isBoss) {
      this.combatFX?.spawnFloatingText?.(
        this.tmpVecC,
        `👑 ALPHA SLAIN! +₿${btcEarned.toFixed(4)}`,
        '#ff6a00',
        true
      );
    } else if (z.kind === 'brute' || this.zombies.length <= 20 || state.zombiesKilled % 3 === 0) {
      this.combatFX?.spawnFloatingText?.(this.tmpVecC, `+₿${btcEarned.toFixed(4)}`, '#fbbf24');
    }

    if (killRes.combo > 0 && killRes.combo % 5 === 0) {
      this.tmpVecC.y += 0.8;
      this.combatFX?.spawnFloatingText?.(
        this.tmpVecC,
        `🔥 ${killRes.combo}x STREAK!`,
        '#f97316',
        true
      );
    }
  }

  public applyEmpPulse(radius: number, stunSec: number, dmg: number, state: GameState): number {
    let hitCount = 0;
    const origin = this.tmpVecD.set(0, 3.4, 0);
    this.combatFX?.spawnEmpArcRing?.(origin);
    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const z = this.zombies[i];
      const dist = Math.hypot(z.group.position.x, z.group.position.z);
      if (dist <= radius) {
        z.stunTimer = Math.max(z.stunTimer, stunSec);
        z.torsoMesh.material = this.stunMat;
        this.tmpVecB.set(z.group.position.x, z.group.position.y + 1.4, z.group.position.z);
        this.combatFX?.spawnLightningArc?.(origin, this.tmpVecB, 0.34);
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
    this.tmpVecD.set(pos.x, pos.y + 0.8, pos.z);
    this.sceneManager.spawnParticles(this.tmpVecD, 0xf97316, 18);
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

  /**
   * Flamethrower Tower cone attack: damages (dps * dt) and ignites all zombies within the cone.
   */
  public applyFlameCone(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    range: number,
    halfAngleCos: number,
    dps: number,
    dt: number,
    state: GameState
  ): number {
    const fDir = this.tmpVecD.set(dir.x, 0, dir.z);
    if (fDir.lengthSq() < 0.0001) return 0;
    fDir.normalize();

    const rangeSq = range * range;
    const dmg = dps * dt;
    let hitCount = 0;

    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const z = this.zombies[i];
      if (z.burrowTimer > 0) continue;
      const dx = z.group.position.x - origin.x;
      const dz = z.group.position.z - origin.z;
      const distSq = dx * dx + dz * dz;
      if (distSq > rangeSq) continue;

      const dist = Math.sqrt(distSq);
      if (dist > 0.001) {
        const dot = (dx / dist) * fDir.x + (dz / dist) * fDir.z;
        if (dot < halfAngleCos) continue;
      }

      z.burnTimer = Math.max(z.burnTimer, 3.5);
      if (z.hitFlashTimer <= 0 && z.stunTimer <= 0) {
        z.torsoMesh.material = this.burnMat;
      }
      this.damageZombie(z, dmg, state, true);
      hitCount++;
    }
    return hitCount;
  }

  /**
   * Railgun Tower piercing beam: hits up to maxPierce closest zombies within 1.25m XZ corridor
   * and returns the 3D beam endpoint at y = 1.35.
   */
  public applyRailgunLine(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    range: number,
    dmg: number,
    maxPierce: number,
    state: GameState
  ): THREE.Vector3 {
    const rDir = this.tmpVecD.set(dir.x, 0, dir.z);
    if (rDir.lengthSq() < 0.0001) {
      rDir.set(0, 0, 1);
    } else {
      rDir.normalize();
    }

    const candidates = this.railCandidates;
    candidates.length = 0;
    const corridorHalfWidth = 1.25;

    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (z.burrowTimer > 0) continue;
      const dx = z.group.position.x - origin.x;
      const dz = z.group.position.z - origin.z;
      const proj = dx * rDir.x + dz * rDir.z;
      if (proj < -0.5 || proj > range) continue;

      const perpDist = Math.abs(dx * -rDir.z + dz * rDir.x);
      if (perpDist <= corridorHalfWidth) {
        candidates.push({ z, proj });
      }
    }

    candidates.sort((a, b) => a.proj - b.proj);

    const hitLimit = Math.min(maxPierce, candidates.length);
    for (let i = 0; i < hitLimit; i++) {
      const z = candidates[i].z;
      z.knockbackVel.x += rDir.x * 6.5;
      z.knockbackVel.z += rDir.z * 6.5;
      this.combatFX?.spawnGroundDecal?.(z.group.position.x, z.group.position.z, 'blood', 0.9);
      this.tmpVecB.set(z.group.position.x, 1.35, z.group.position.z);
      this.sceneManager.spawnParticles(this.tmpVecB, 0x991b1b, 6);
      this.damageZombie(z, dmg, state, false);
    }

    return new THREE.Vector3(
      origin.x + rDir.x * range,
      1.35,
      origin.z + rDir.z * range
    );
  }

  /**
   * Cryo-Tesla chain arc: slows primary + jumps to up to maxChains nearby hostiles.
   */
  public applyCryoChain(
    primary: ZombieEntity,
    maxChains: number,
    dmg: number,
    slowSec: number,
    isNova: boolean,
    state: GameState
  ): void {
    const hitSet = new Set<ZombieEntity>([primary]);
    let prevPos = primary.group.position.clone().setY(1.35);

    primary.slowTimer = Math.max(primary.slowTimer, slowSec);
    this.damageZombie(primary, dmg, state);

    for (let jump = 1; jump < maxChains; jump++) {
      let bestNext: ZombieEntity | null = null;
      let bestDistSq = 100; // <= 10m jump radius
      for (const cand of this.zombies) {
        if (cand.hp <= 0 || cand.burrowTimer > 0 || hitSet.has(cand)) continue;
        const dx = cand.group.position.x - prevPos.x;
        const dz = cand.group.position.z - prevPos.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestNext = cand;
        }
      }
      if (!bestNext) break;
      hitSet.add(bestNext);
      const nextPos = bestNext.group.position.clone().setY(1.35);
      this.combatFX?.spawnCryoArc?.(prevPos, nextPos);
      bestNext.slowTimer = Math.max(bestNext.slowTimer, slowSec);
      this.damageZombie(bestNext, dmg * 0.75, state);
      prevPos = nextPos;
    }

    if (isNova) {
      const cx = primary.group.position.x;
      const cz = primary.group.position.z;
      this.sceneManager.spawnShockwave(primary.group.position, 0x38bdf8, 4.4);
      for (let i = this.zombies.length - 1; i >= 0; i--) {
        const z = this.zombies[i];
        if (z.hp <= 0 || z.burrowTimer > 0) continue;
        if (Math.hypot(z.group.position.x - cx, z.group.position.z - cz) <= 5.2) {
          z.slowTimer = Math.max(z.slowTimer, slowSec + 1.2);
          if (!hitSet.has(z)) {
            this.damageZombie(z, dmg * 0.55, state, true);
          }
        }
      }
    }
  }

  /**
   * Tactical Ability [5]: Orbital Ion Beam — massive sky strike vaporizing a 9.5m cluster.
   */
  public applyOrbitalStrike(target: THREE.Vector3, state: GameState): number {
    this.combatFX?.spawnOrbitalBeam?.(target);
    this.combatFX?.spawnGroundDecal?.(target.x, target.z, 'scorch', 2.4);
    this.sceneManager.spawnShockwave(target, 0x38bdf8, 9.5);
    this.sceneManager.addCameraShake(0.55);

    const strikeDmg = 620 * state.perkDamageMult;
    let hits = 0;
    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const z = this.zombies[i];
      const dx = z.group.position.x - target.x;
      const dz = z.group.position.z - target.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= 9.5) {
        const falloff = Math.max(0.55, 1 - dist / 14);
        z.stunTimer = Math.max(z.stunTimer, 2.2);
        this.damageZombie(z, strikeDmg * falloff, state);
        hits++;
      }
    }
    return hits;
  }

  private updateCorpses(dt: number): void {
    for (let i = this.corpses.length - 1; i >= 0; i--) {
      const c = this.corpses[i];
      c.age += dt;
      if (c.age >= c.maxAge) {
        this.removeCorpse(c);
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

    this.updateCorpses(dt);

    if (state.phase !== 'combat') return;

    // Streaming Active Horde Cap: only spawn while active count < 72
    if (state.zombiesToSpawn > 0 && this.zombies.length < ZombieSystem.MAX_ACTIVE_ZOMBIES) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        const isBossRound = state.getRoundInLevel(state.round) === GameState.ROUNDS_PER_LEVEL;
        if (isBossRound && !this.bossSpawnedForWave) {
          this.bossSpawnedForWave = true;
          this.spawnZombie(state, true);
          state.zombiesToSpawn--;
        }

        const availableSlots = ZombieSystem.MAX_ACTIVE_ZOMBIES - this.zombies.length;
        if (availableSlots > 0 && state.zombiesToSpawn > 0) {
          const desiredBurst =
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

          const lanes = state.getScenario().activeLanes;
          const burstMax = Math.min(availableSlots, desiredBurst);
          const burstLane = lanes[Math.floor(Math.random() * lanes.length)];
          for (let b = 0; b < burstMax; b++) {
            this.spawnZombie(state, false, burstMax > 1 ? burstLane : undefined);
            state.zombiesToSpawn--;
          }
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
    } else if (state.zombiesToSpawn > 0) {
      // Keep spawn timer primed while capped so streaming resumes smoothly on kills
      this.spawnTimer = Math.min(this.spawnTimer, 0.12);
    }

    const firePatches = this.combatFX?.getActiveFirePatches?.() ?? [];
    const cityEnv = this.sceneManager.getCityEnv();
    const fences = cityEnv.getActiveLaserFences();
    const scen = state.getScenario();
    let activeBossRef: ZombieEntity | null = null;

    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const z = this.zombies[i];
      if (z.isBoss) activeBossRef = z;

      // Multi-Phase Boss Enrage at <= 50% HP
      if (z.isBoss && !z.bossPhase2 && z.hp <= z.maxHp * 0.5) {
        z.bossPhase2 = true;
        z.speed *= 1.25;
        this.sceneManager.addCameraShake(0.45);
        this.sceneManager.spawnShockwave(z.group.position, 0xff5500, 6.2);
        state.addLog(`🔥 ${scen.bossName} PHASE 2 ENRAGED! Escorts inbound!`, 'warn');
        this.combatFX?.spawnFloatingText?.(
          z.group.position.clone().setY(4.2),
          '🔥 PHASE 2 ENRAGED!',
          '#ff4500',
          true
        );
        const escortKind: ZombieKind =
          scen.id === 'blizzard'
            ? 'sapper'
            : scen.id === 'bridge'
            ? 'tunneler'
            : 'runner';
        for (let e = 0; e < 4 && this.zombies.length < ZombieSystem.MAX_ACTIVE_ZOMBIES; e++) {
          const angOff = (e / 4) * Math.PI * 2;
          this.spawnZombie(state, false, undefined, escortKind, {
            x: z.group.position.x + Math.cos(angOff) * 3.2,
            z: z.group.position.z + Math.sin(angOff) * 3.2,
          });
        }
      }

      if (z.hitFlashTimer > 0) {
        z.hitFlashTimer -= dt;
      }
      if (z.slowTimer > 0) {
        z.slowTimer = Math.max(0, z.slowTimer - dt);
      }

      if (z.knockbackVel.lengthSq() > 0.01) {
        z.group.position.x += z.knockbackVel.x * dt;
        z.group.position.z += z.knockbackVel.z * dt;
        z.knockbackVel.multiplyScalar(Math.max(0, 1 - dt * 7.5));
      }

      // Check Proximity Mine Collision (surface hostiles only)
      if (z.burrowTimer <= 0) {
        const mineHit = cityEnv.checkMineTrigger(z.group.position.x, z.group.position.z);
        if (mineHit) {
          this.sfx.playExplosion();
          this.tmpVecA.set(mineHit.x, 0.2, mineHit.z);
          this.applyAoEExplosion(this.tmpVecA, 5.5, 165 * state.perkDamageMult, 3.0, state);
          if (z.hp <= 0) continue;
        }
      }

      // Check Laser Trip-Fence burn & slow
      let inFence = false;
      for (let l = 0; l < fences.length; l++) {
        const lf = fences[l];
        if (Math.hypot(z.group.position.x - lf.x, z.group.position.z - lf.z) <= 3.6) {
          // Signed perpendicular distance along lane direction
          const cosA = Math.cos(lf.laneAngle);
          const sinA = Math.sin(lf.laneAngle);
          const dx = z.group.position.x - lf.x;
          const dz = z.group.position.z - lf.z;
          const alongDist = Math.abs(dx * cosA + dz * sinA);
          const acrossDist = Math.abs(-dx * sinA + dz * cosA);
          if (alongDist <= 1.1 && acrossDist <= lf.halfWidth) {
            inFence = true;
            break;
          }
        }
      }
      if (inFence) {
        z.slowTimer = Math.max(z.slowTimer, 0.4);
        this.damageZombie(z, 65 * dt, state, true);
        if (z.hp <= 0) continue;
      }

      let inFirePatch = false;
      for (let f = 0; f < firePatches.length; f++) {
        const fp = firePatches[f];
        if (Math.hypot(z.group.position.x - fp.x, z.group.position.z - fp.z) <= fp.radius) {
          inFirePatch = true;
          break;
        }
      }

      const isBurning = z.burnTimer > 0 || inFirePatch;
      if (isBurning) {
        if (z.burnTimer > 0) z.burnTimer = Math.max(0, z.burnTimer - dt);
        if (Math.random() < dt * 4.5) {
          this.tmpVecA.set(z.group.position.x, z.group.position.y + 1.3, z.group.position.z);
          this.sceneManager.spawnParticles(this.tmpVecA, 0xf97316, 1);
        }
        this.damageZombie(z, 22 * dt, state, true);
        if (z.hp <= 0) continue;
      }

      if (z.stunTimer > 0) {
        z.stunTimer = Math.max(0, z.stunTimer - dt);
        z.upperBody.rotation.z = (Math.random() - 0.5) * 0.28;
        z.headGroup.rotation.y = (Math.random() - 0.5) * 0.36;
        z.torsoMesh.material = z.hitFlashTimer > 0 ? this.hitFlashMat : this.stunMat;
        if (z.stunTimer <= 0 && z.hitFlashTimer <= 0) {
          z.torsoMesh.material = isBurning
            ? this.burnMat
            : z.slowTimer > 0
            ? this.cryoSlowMat
            : z.baseShirtMat;
        }
        continue;
      }

      // Apply shared torso status material without mutating shared colors
      if (z.hitFlashTimer > 0) {
        z.torsoMesh.material = this.hitFlashMat;
      } else if (isBurning) {
        z.torsoMesh.material = this.burnMat;
      } else if (z.slowTimer > 0) {
        z.torsoMesh.material = this.cryoSlowMat;
      } else if (z.torsoMesh.material !== z.baseShirtMat) {
        z.torsoMesh.material = z.baseShirtMat;
      }

      const dist = Math.hypot(z.group.position.x, z.group.position.z);
      const effectiveSpeed = z.slowTimer > 0 ? z.speed * 0.45 : z.speed;

      // Tunneler Burrow Logic: surges underground at 26.5m and erupts right at perimeter (15.4m)
      if (z.kind === 'tunneler' && !z.hasBurrowed && dist <= 26.5 && z.slowTimer <= 0) {
        z.hasBurrowed = true;
        z.burrowTimer = 2.1;
        this.sceneManager.spawnParticles(z.group.position.clone().setY(0.5), 0x78350f, 10);
      }
      if (z.burrowTimer > 0) {
        z.burrowTimer -= dt;
        const dirX = -z.group.position.x / Math.max(1, dist);
        const dirZ = -z.group.position.z / Math.max(1, dist);
        z.group.position.x += dirX * 5.6 * dt;
        z.group.position.z += dirZ * 5.6 * dt;
        z.group.position.y = -2.4;
        if (Math.random() < dt * 10) {
          this.tmpVecA.set(z.group.position.x, 0.25, z.group.position.z);
          this.sceneManager.spawnParticles(this.tmpVecA, 0x78350f, 2);
        }
        const newDist = Math.hypot(z.group.position.x, z.group.position.z);
        if (z.burrowTimer <= 0 || newDist <= 15.4) {
          z.burrowTimer = 0;
          z.group.position.y = 0;
          this.sceneManager.spawnShockwave(z.group.position, 0x92400e, 2.4);
          this.combatFX?.spawnFloatingText?.(
            z.group.position.clone().setY(2.2),
            '🕳️ TUNNEL BREACH!',
            '#fb923c',
            false
          );
        }
        continue;
      }

      // Artillery Spitter Siege Mode (halts at 21.5-25.5m to bombard perimeter wall)
      if (z.kind === 'spitter' && dist <= 25.5 && dist >= 21.5) {
        z.abilityCooldown -= dt;
        if (z.abilityCooldown <= 0) {
          z.abilityCooldown = 2.6;
          const dirX = -z.group.position.x / dist;
          const dirZ = -z.group.position.z / dist;
          const targetPt = new THREE.Vector3(dirX * 14.0, 1.5, dirZ * 14.0);
          this.combatFX?.spawnAcidGlob?.(
            z.group.position.clone().setY(1.9),
            targetPt
          );
          state.bunkerHp = Math.max(0, state.bunkerHp - z.damagePerSec);
          if (state.bunkerHp <= 0) {
            state.phase = 'gameover';
            state.saveHighScores(true);
            state.addLog('💀 PERIMETER BREACHED! Acid bombardment broke the wall.', 'warn');
            return;
          }
        }
        z.upperBody.rotation.x = 0.25 + Math.sin(performance.now() * 0.008) * 0.12;
        continue;
      }

      // Necromancer Summon & Heal Mode (halts at 20.5-23.5m)
      if (z.kind === 'necro' && dist <= 23.5 && dist >= 20.5) {
        z.abilityCooldown -= dt;
        if (z.abilityCooldown <= 0) {
          z.abilityCooldown = 5.5;
          this.sfx.playNecroChant();
          this.combatFX?.spawnNecroPulse?.(z.group.position);
          for (const oz of this.zombies) {
            if (oz.hp > 0 && Math.hypot(oz.group.position.x - z.group.position.x, oz.group.position.z - z.group.position.z) <= 8.5) {
              oz.hp = Math.min(oz.maxHp, oz.hp + oz.maxHp * 0.18);
              if (oz.hpBg.visible) {
                oz.hpBarFill.scale.x = Math.max(0.01, oz.hp / oz.maxHp);
              }
            }
          }
          for (let s = 0; s < 2 && this.zombies.length < ZombieSystem.MAX_ACTIVE_ZOMBIES - 1; s++) {
            this.spawnZombie(state, false, undefined, 'runner', {
              x: z.group.position.x + (s === 0 ? -1.4 : 1.4),
              z: z.group.position.z + (s === 0 ? 1.2 : -1.2),
            });
          }
          this.combatFX?.spawnFloatingText?.(
            z.group.position.clone().setY(2.8),
            '☠️ NECRO RAISE!',
            '#d8b4fe',
            false
          );
        }
        z.upperBody.rotation.z = Math.sin(performance.now() * 0.006) * 0.14;
        continue;
      }

      if (dist > this.wallAttackRadius) {
        const dirX = -z.group.position.x / dist;
        const dirZ = -z.group.position.z / dist;
        z.group.position.x += dirX * effectiveSpeed * dt;
        z.group.position.z += dirZ * effectiveSpeed * dt;

        // Organic asymmetric zombie shamble
        z.walkPhase += dt * effectiveSpeed * 3.9;
        const s = Math.sin(z.walkPhase);
        const c = Math.cos(z.walkPhase);

        z.leftLeg.rotation.x = s * 0.62;
        z.rightLeg.rotation.x = -s * (z.kind === 'walker' ? 0.42 : 0.62);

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
      } else if (z.kind === 'sapper') {
        // Sapper Volatile Wall Breach: 140 Wall DMG + 10 kWh Battery Drain
        this.sfx.playSapperBlast();
        this.sceneManager.spawnShockwave(z.group.position, 0xf97316, 4.5);
        this.sceneManager.spawnParticles(z.group.position.clone().setY(1.2), 0xf97316, 16);
        this.sceneManager.addCameraShake(0.38);
        state.bunkerHp = Math.max(0, state.bunkerHp - z.damagePerSec);
        state.batteryKwh = Math.max(0, state.batteryKwh - 10);
        state.addLog('💣 SAPPER BREACH! -140 Wall HP & -10 kWh battery drained!', 'warn');
        this.combatFX?.spawnFloatingText?.(
          z.group.position.clone().setY(2.4),
          '💣 -140 HP • -10 kWh!',
          '#ef4444',
          true
        );
        z.hp = 0;
        this.zombies.splice(i, 1);
        this.sceneManager.scene.remove(z.group);
        if (state.bunkerHp <= 0) {
          state.phase = 'gameover';
          state.saveHighScores(true);
          state.addLog('💀 PERIMETER BREACHED! Sapper charges destroyed the wall.', 'warn');
          return;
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

        state.bunkerHp = Math.max(0, state.bunkerHp - z.damagePerSec * dt);
        if (state.bunkerHp <= 0) {
          state.phase = 'gameover';
          state.saveHighScores(true);
          state.addLog('💀 PERIMETER BREACHED! The bunker has fallen.', 'warn');
          return;
        }
      }
    }

    state.activeBoss =
      activeBossRef && activeBossRef.hp > 0
        ? {
            name: scen.bossName,
            hp: Math.ceil(activeBossRef.hp),
            maxHp: Math.ceil(activeBossRef.maxHp),
            phase: activeBossRef.bossPhase2 ? 2 : 1,
          }
        : null;

    state.zombiesRemainingInWave = this.zombies.length + state.zombiesToSpawn;

    if (state.zombiesToSpawn === 0 && this.zombies.length === 0) {
      const completedRound = state.round;
      const completedRoundInLvl = state.getRoundInLevel(completedRound);
      const completedLvl = state.getCurrentLevel(completedRound);

      const waveBonusBtc = Number((0.012 + completedRound * 0.004).toFixed(4));
      state.btcBalance += waveBonusBtc;
      state.totalBtcMined += waveBonusBtc;
      state.addScore(500 * completedRound);

      state.round++;
      state.rollWaveEvent();
      state.phase = 'prep';
      state.prepTimer = 18;
      state.saveHighScores();

      if (completedRoundInLvl === GameState.ROUNDS_PER_LEVEL) {
        const lvlBonusBtc = Number((0.02 * completedLvl).toFixed(4));
        state.btcBalance += lvlBonusBtc;
        state.totalBtcMined += lvlBonusBtc;
        state.addScore(1500 * completedLvl);
        state.pendingPerkChoice = true;
        state.isPaused = true;
        state.addLog(
          `🏆 LEVEL ${completedLvl} COMPLETED! +₿${lvlBonusBtc.toFixed(4)} Level Clear Bonus! Choose a Commander Perk.`,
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
