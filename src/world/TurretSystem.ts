import * as THREE from 'three';
import { GameState, TurretBranch, TurretType } from '../state/GameState';
import { SceneManager } from './SceneManager';
import { ZombieEntity, ZombieSystem } from './ZombieSystem';
import { SoundFX } from '../audio/SoundFX';
import { CombatFX } from './CombatFX';

interface TurretNode {
  index: number;
  slotIdx: number;
  type: TurretType;
  tier: 1 | 2 | 3;
  branch: TurretBranch;
  range: number;
  root: THREE.Group;
  head: THREE.Group;
  barrelCluster: THREE.Group;
  muzzlePoint: THREE.Object3D;
  laserLine: THREE.Line;
  statusLight: THREE.Mesh;
  pilotFlame?: THREE.Mesh;
  coilMat?: THREE.MeshBasicMaterial;
  cryoRing?: THREE.Mesh;
  cooldown: number;
  dryClickCooldown: number;
  recoilOffset: number;
  barrelRestZ: number;
}

interface TracerBeam {
  line: THREE.Line;
  life: number;
}

const FLAME_CONE_HALF_ANGLE_RAD = (24 * Math.PI) / 180; // ~48° full cone
const FLAME_CONE_COS = Math.cos(FLAME_CONE_HALF_ANGLE_RAD);
const FLAME_RANGE = 16.5;
const RAILGUN_RANGE = 31.5;
const RIFLE_RANGE = 24.0;
const CRYO_RANGE = 22.0;

export class TurretSystem {
  private sceneManager: SceneManager;
  private zombieSystem: ZombieSystem;
  private sfx: SoundFX;

  private turrets: TurretNode[] = [];
  private tracers: TracerBeam[] = [];
  private combatFX: CombatFX | null = null;
  private builtRosterKey = '';
  private builtTier = 0;

  // Reusable vectors for zero-allocation per-frame targeting & VFX orientation
  private tmpQuat = new THREE.Quaternion();
  private tmpRight = new THREE.Vector3();
  private tmpEjectPos = new THREE.Vector3();
  private tmpAimDir = new THREE.Vector3();
  private tmpAimPoint = new THREE.Vector3();
  private tmpStartPos = new THREE.Vector3();
  private tmpSmokePos = new THREE.Vector3();
  private tmpBeamEnd = new THREE.Vector3();
  private railHitCandidates: { zombie: ZombieEntity; distAlong: number }[] = [];

  // Shared geometries & materials across turret rebuilds (persistent to avoid mid-wave shader stalls)
  private sharedMaterials: THREE.Material[] = [];
  private sharedGeos: THREE.BufferGeometry[] = [];
  private yokeMat!: THREE.MeshStandardMaterial;
  private gunmetalMat!: THREE.MeshStandardMaterial;
  private ammoBoxMat!: THREE.MeshStandardMaterial;
  private opticsLensMat!: THREE.MeshBasicMaterial;
  private flameOrangeMat!: THREE.MeshStandardMaterial;
  private napalmTankMat!: THREE.MeshStandardMaterial;
  private hazardYellowMat!: THREE.MeshStandardMaterial;
  private igniterGlowMat!: THREE.MeshBasicMaterial;
  private railSlateMat!: THREE.MeshStandardMaterial;
  private railAlloyMat!: THREE.MeshStandardMaterial;
  private railOpticMat!: THREE.MeshBasicMaterial;
  private rifleCollarMat!: THREE.MeshBasicMaterial;
  private flameCollarMat!: THREE.MeshBasicMaterial;
  private railCollarMat!: THREE.MeshBasicMaterial;
  private cryoCollarMat!: THREE.MeshBasicMaterial;
  private cryoSlateMat!: THREE.MeshStandardMaterial;
  private cryoFrostMat!: THREE.MeshStandardMaterial;
  private cryoCoreMat!: THREE.MeshBasicMaterial;
  private goldTrimMat!: THREE.MeshStandardMaterial;
  private branchAMat!: THREE.MeshBasicMaterial;
  private branchBMat!: THREE.MeshBasicMaterial;
  private selectionRingMesh!: THREE.Mesh;
  private collarRingGeo!: THREE.RingGeometry;
  private flameRangeRingGeo!: THREE.RingGeometry;
  private flameRangeRingMat!: THREE.MeshBasicMaterial;

  // Matches the 8 Perimeter Wall Bastions at r = 13.5m
  public readonly turretRadius = 13.5;
  public readonly maxRange = RIFLE_RANGE;

  constructor(sceneManager: SceneManager, zombieSystem: ZombieSystem, sfx: SoundFX) {
    this.sceneManager = sceneManager;
    this.zombieSystem = zombieSystem;
    this.sfx = sfx;

    this.yokeMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.7 });
    this.gunmetalMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.88, roughness: 0.22 });
    this.ammoBoxMat = new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.6, metalness: 0.4 });
    this.opticsLensMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    this.flameOrangeMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.46, metalness: 0.48 });
    this.napalmTankMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.34, metalness: 0.45 });
    this.hazardYellowMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.45, metalness: 0.3 });
    this.igniterGlowMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    this.railSlateMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.26, metalness: 0.86 });
    this.railAlloyMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.24, metalness: 0.9 });
    this.railOpticMat = new THREE.MeshBasicMaterial({ color: 0xa855f7 });

    this.rifleCollarMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.75,
    });
    this.flameCollarMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
    });
    this.railCollarMat = new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
    });
    this.cryoCollarMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    });
    this.cryoSlateMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.8 });
    this.cryoFrostMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.25, metalness: 0.45 });
    this.cryoCoreMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    this.goldTrimMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.32, metalness: 0.82 });
    this.branchAMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    this.branchBMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });

    const selRingGeo = new THREE.RingGeometry(1.18, 1.48, 28);
    selRingGeo.rotateX(-Math.PI / 2);
    const selRingMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    this.selectionRingMesh = new THREE.Mesh(selRingGeo, selRingMat);
    this.selectionRingMesh.visible = false;
    this.sceneManager.scene.add(this.selectionRingMesh);

    this.collarRingGeo = new THREE.RingGeometry(0.94, 1.14, 24);
    this.collarRingGeo.rotateX(-Math.PI / 2);

    this.flameRangeRingGeo = new THREE.RingGeometry(FLAME_RANGE - 0.14, FLAME_RANGE, 36);
    this.flameRangeRingMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    });
  }

  public setCombatFX(fx: CombatFX): void {
    this.combatFX = fx;
  }

  public getBastionSlotAt(worldPoint: THREE.Vector3, maxDist = 2.6): number | null {
    let bestSlot: number | null = null;
    let bestDist = maxDist;
    for (const t of this.turrets) {
      const dist = Math.hypot(
        worldPoint.x - t.root.position.x,
        worldPoint.z - t.root.position.z
      );
      if (dist <= bestDist) {
        bestDist = dist;
        bestSlot = t.slotIdx;
      }
    }
    return bestSlot;
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.sharedGeos.push(geo);
    return geo;
  }

  private trackMat<T extends THREE.Material>(mat: T): T {
    this.sharedMaterials.push(mat);
    return mat;
  }

  private disposeTurretAssets(): void {
    for (const t of this.turrets) {
      this.sceneManager.scene.remove(t.root);
      this.sceneManager.scene.remove(t.laserLine);
      t.laserLine.geometry.dispose();
      (t.laserLine.material as THREE.Material).dispose();
      (t.statusLight.material as THREE.Material).dispose();
      if (t.pilotFlame) {
        (t.pilotFlame.material as THREE.Material).dispose();
      }
      if (t.coilMat) {
        t.coilMat.dispose();
      }
    }
    this.turrets = [];

    for (const g of this.sharedGeos) g.dispose();
    for (const m of this.sharedMaterials) m.dispose();
    this.sharedGeos = [];
    this.sharedMaterials = [];
  }

  private syncTurretMeshes(state: GameState): void {
    const rosterKey = state.turretSlots
      .map((s) => (s ? `${s.type}:${s.tier}:${s.branch}` : '_'))
      .join(',');
    if (rosterKey === this.builtRosterKey && state.rifleTier === this.builtTier) {
      return;
    }

    this.disposeTurretAssets();
    this.builtRosterKey = rosterKey;
    this.builtTier = state.rifleTier;

    // Persistent shared materials for instant zero-stall turret deploys
    const yokeMat = this.yokeMat;
    const gunmetalMat = this.gunmetalMat;
    const ammoBoxMat = this.ammoBoxMat;
    const opticsLensMat = this.opticsLensMat;

    // Per-tier rifle receiver mats
    const rifleT1Mat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.34, metalness: 0.72 }));
    const rifleT2Mat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.3, metalness: 0.78 }));
    const rifleT3Mat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.28, metalness: 0.82 }));

    // Flamethrower materials
    const flameOrangeMat = this.flameOrangeMat;
    const napalmTankMat = this.napalmTankMat;
    const hazardYellowMat = this.hazardYellowMat;
    const igniterGlowMat = this.igniterGlowMat;

    // Railgun materials
    const railSlateMat = this.railSlateMat;
    const railAlloyMat = this.railAlloyMat;
    const railOpticMat = this.railOpticMat;

    // Shared base geometries
    const baseRingGeo = this.trackGeo(new THREE.CylinderGeometry(0.82, 0.92, 0.28, 12));
    const armGeo = this.trackGeo(new THREE.BoxGeometry(0.18, 0.62, 0.48));
    const ledGeo = this.trackGeo(new THREE.SphereGeometry(0.13, 8, 8));
    const chevronGeo = this.trackGeo(new THREE.BoxGeometry(0.98, 0.12, 0.22));
    const crownHaloGeo = this.trackGeo(new THREE.TorusGeometry(0.46, 0.045, 6, 16));
    crownHaloGeo.rotateX(Math.PI / 2);

    // Rifle geometries
    const rifleBodyGeo = this.trackGeo(new THREE.BoxGeometry(0.76, 0.56, 1.28));
    const drumGeo = this.trackGeo(new THREE.BoxGeometry(0.38, 0.42, 0.65));
    const podGeo = this.trackGeo(new THREE.BoxGeometry(0.38, 0.26, 0.52));
    const lensGeo = this.trackGeo(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 12));
    lensGeo.rotateX(Math.PI / 2);

    // Flamethrower geometries
    const flameBodyGeo = this.trackGeo(new THREE.BoxGeometry(0.82, 0.58, 1.24));
    const tankGeo = this.trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 0.96, 12));
    tankGeo.rotateX(Math.PI / 2);
    const tankCapGeo = this.trackGeo(new THREE.SphereGeometry(0.18, 10, 8));
    const tankBandGeo = this.trackGeo(new THREE.CylinderGeometry(0.192, 0.192, 0.14, 12));
    tankBandGeo.rotateX(Math.PI / 2);
    const nozzleShroudGeo = this.trackGeo(new THREE.BoxGeometry(0.48, 0.28, 0.88));
    const nozzleNeckGeo = this.trackGeo(new THREE.CylinderGeometry(0.15, 0.2, 0.45, 10));
    nozzleNeckGeo.rotateX(Math.PI / 2);
    const slotVentGeo = this.trackGeo(new THREE.BoxGeometry(0.51, 0.06, 0.12));
    const prongGeo = this.trackGeo(new THREE.BoxGeometry(0.04, 0.04, 0.28));
    const pilotGeo = this.trackGeo(new THREE.ConeGeometry(0.055, 0.2, 8));
    pilotGeo.rotateX(Math.PI / 2);

    // Railgun geometries
    const railBodyGeo = this.trackGeo(new THREE.BoxGeometry(0.72, 0.52, 1.44));
    const railCheekGeo = this.trackGeo(new THREE.BoxGeometry(0.14, 0.36, 1.12));
    const capPackGeo = this.trackGeo(new THREE.BoxGeometry(0.54, 0.44, 0.38));
    const railBarGeo = this.trackGeo(new THREE.BoxGeometry(0.09, 0.15, 2.25));
    const breechGeo = this.trackGeo(new THREE.BoxGeometry(0.44, 0.24, 0.48));
    const coilGeo = this.trackGeo(new THREE.TorusGeometry(0.22, 0.038, 6, 12));
    const scopeGeo = this.trackGeo(new THREE.CylinderGeometry(0.1, 0.12, 0.68, 10));
    scopeGeo.rotateX(Math.PI / 2);

    // Cryo-Tesla geometries
    const cryoBodyGeo = this.trackGeo(new THREE.BoxGeometry(0.78, 0.54, 1.18));
    const cryoSpireGeo = this.trackGeo(new THREE.CylinderGeometry(0.14, 0.28, 0.92, 10));
    const cryoCellGeo = this.trackGeo(new THREE.CylinderGeometry(0.16, 0.16, 0.86, 10));
    const cryoEmitterGeo = this.trackGeo(new THREE.TorusGeometry(0.32, 0.048, 8, 16));
    const cryoTipGeo = this.trackGeo(new THREE.OctahedronGeometry(0.2, 0));

    let builtOrderIdx = 0;
    for (let slotIdx = 0; slotIdx < state.turretSlots.length; slotIdx++) {
      const slot = state.turretSlots[slotIdx];
      if (!slot) continue;

      const type: TurretType = slot.type;
      const tier: 1 | 2 | 3 = slot.tier;
      const branch: TurretBranch = slot.branch;
      const i = builtOrderIdx++;
      const angle = (slotIdx / state.maxTurrets) * Math.PI * 2 + Math.PI / 8;
      const x = Math.cos(angle) * this.turretRadius;
      const z = Math.sin(angle) * this.turretRadius;

      const root = new THREE.Group();
      root.position.set(x, 1.75, z);

      const baseRing = new THREE.Mesh(baseRingGeo, yokeMat);
      baseRing.position.y = 0.14;
      baseRing.castShadow = true;
      root.add(baseRing);

      // Class-colored bastion collar for instant night silhouette distinction
      const collarMat =
        type === 'flame'
          ? this.flameCollarMat
          : type === 'railgun'
          ? this.railCollarMat
          : type === 'cryo'
          ? this.cryoCollarMat
          : this.rifleCollarMat;
      const collarRing = new THREE.Mesh(this.collarRingGeo, collarMat);
      collarRing.position.y = 0.04;
      root.add(collarRing);

      const head = new THREE.Group();
      head.position.y = 0.68;
      head.lookAt(x * 2, 1.75, z * 2);
      root.add(head);

      const leftYoke = new THREE.Mesh(armGeo, yokeMat);
      leftYoke.position.set(-0.48, -0.15, 0);
      const rightYoke = new THREE.Mesh(armGeo, yokeMat);
      rightYoke.position.set(0.48, -0.15, 0);
      head.add(leftYoke, rightYoke);

      // Tier 2/3 armor trim & Evolution Branch Halo
      if (tier >= 2) {
        const armorBand = new THREE.Mesh(chevronGeo, this.goldTrimMat);
        armorBand.position.set(0, -0.18, -0.25);
        head.add(armorBand);
      }
      if (tier >= 3 && branch !== 'none') {
        const halo = new THREE.Mesh(
          crownHaloGeo,
          branch === 'A' ? this.branchAMat : this.branchBMat
        );
        halo.position.set(0, 0.56, 0);
        head.add(halo);
      }

      const ledMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
      const statusLight = new THREE.Mesh(ledGeo, ledMat);
      statusLight.position.set(-0.18, 0.42, -0.35);
      head.add(statusLight);

      const barrelRestZ = 0.65;
      const barrelCluster = new THREE.Group();
      barrelCluster.position.set(0, 0.02, barrelRestZ);
      head.add(barrelCluster);

      const muzzlePoint = new THREE.Object3D();
      let pilotFlame: THREE.Mesh | undefined;
      let coilMat: THREE.MeshBasicMaterial | undefined;
      let cryoRing: THREE.Mesh | undefined;
      let range = RIFLE_RANGE;
      let laserColor = 0x38bdf8;
      let laserOpacity = 0.38;

      if (type === 'flame') {
        range = FLAME_RANGE;
        laserColor = 0xf97316;
        laserOpacity = 0.26;

        // Weathered hazard-orange armored housing
        const body = new THREE.Mesh(flameBodyGeo, flameOrangeMat);
        body.castShadow = true;
        head.add(body);

        // Dark steel top heat shield plate
        const capPlate = new THREE.Mesh(podGeo, yokeMat);
        capPlate.position.set(0, 0.34, -0.05);
        head.add(capPlate);

        // Twin pressurized red-orange napalm fuel cylinders strapped to both sides
        for (const side of [-1, 1]) {
          const tx = side * 0.58;
          const tank = new THREE.Mesh(tankGeo, napalmTankMat);
          tank.position.set(tx, -0.02, -0.04);
          tank.castShadow = true;
          head.add(tank);

          const frontCap = new THREE.Mesh(tankCapGeo, napalmTankMat);
          frontCap.position.set(tx, -0.02, 0.44);
          const rearCap = new THREE.Mesh(tankCapGeo, napalmTankMat);
          rearCap.position.set(tx, -0.02, -0.52);
          head.add(frontCap, rearCap);

          for (const bz of [-0.26, 0.2]) {
            const strap = new THREE.Mesh(tankBandGeo, gunmetalMat);
            strap.position.set(tx, -0.02, bz);
            head.add(strap);
          }

          const hazardBand = new THREE.Mesh(tankBandGeo, hazardYellowMat);
          hazardBand.position.set(tx, -0.02, -0.03);
          head.add(hazardBand);
        }

        // Thermal optic pod
        const pod = new THREE.Mesh(podGeo, gunmetalMat);
        pod.position.set(0.14, 0.4, 0.16);
        head.add(pod);
        const lens = new THREE.Mesh(lensGeo, igniterGlowMat);
        lens.position.set(0.14, 0.4, 0.43);
        head.add(lens);

        // Wide slotted igniter nozzle assembly
        const neck = new THREE.Mesh(nozzleNeckGeo, gunmetalMat);
        neck.position.z = 0.22;
        barrelCluster.add(neck);

        const shroud = new THREE.Mesh(nozzleShroudGeo, yokeMat);
        shroud.position.z = 0.64;
        shroud.castShadow = true;
        barrelCluster.add(shroud);

        for (const sz of [0.42, 0.64, 0.86]) {
          const vent = new THREE.Mesh(slotVentGeo, igniterGlowMat);
          vent.position.z = sz;
          barrelCluster.add(vent);
        }

        for (const px of [-0.14, 0.14]) {
          const prong = new THREE.Mesh(prongGeo, gunmetalMat);
          prong.position.set(px, -0.04, 1.14);
          barrelCluster.add(prong);
        }

        // Tiny glowing blue pilot flame between igniter prongs
        const pilotMat = new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.95,
        });
        pilotFlame = new THREE.Mesh(pilotGeo, pilotMat);
        pilotFlame.position.set(0, -0.02, 1.24);
        barrelCluster.add(pilotFlame);

        muzzlePoint.position.set(0, 0.02, 1.84);
        head.add(muzzlePoint);
      } else if (type === 'railgun') {
        range = RAILGUN_RANGE;
        laserColor = 0xa855f7;
        laserOpacity = 0.44;

        // Sleek dark-slate sniper housing + angled side cheeks + rear capacitor bank
        const body = new THREE.Mesh(railBodyGeo, railSlateMat);
        body.castShadow = true;
        head.add(body);

        for (const side of [-1, 1]) {
          const cheek = new THREE.Mesh(railCheekGeo, railAlloyMat);
          cheek.position.set(side * 0.42, -0.04, 0.05);
          head.add(cheek);
        }

        const capPack = new THREE.Mesh(capPackGeo, gunmetalMat);
        capPack.position.set(0, 0.08, -0.82);
        head.add(capPack);

        coilMat = new THREE.MeshBasicMaterial({ color: 0x8b5cf6 });
        const rearCell = new THREE.Mesh(
          this.trackGeo(new THREE.BoxGeometry(0.42, 0.12, 0.42)),
          coilMat
        );
        rearCell.position.set(0, 0.32, -0.78);
        head.add(rearCell);

        // Long-range optical scope pod
        const scope = new THREE.Mesh(scopeGeo, gunmetalMat);
        scope.position.set(0.16, 0.39, 0.22);
        head.add(scope);
        const scopeLens = new THREE.Mesh(lensGeo, railOpticMat);
        scopeLens.position.set(0.16, 0.39, 0.57);
        head.add(scopeLens);

        // Twin extended 2.25m parallel accelerator rails + glowing violet/cyan coils
        const breech = new THREE.Mesh(breechGeo, railAlloyMat);
        breech.position.z = 0.22;
        barrelCluster.add(breech);

        for (const rx of [-0.16, 0.16]) {
          const rail = new THREE.Mesh(railBarGeo, railAlloyMat);
          rail.position.set(rx, 0, 1.125);
          rail.castShadow = true;
          barrelCluster.add(rail);
        }

        // 5 electromagnetic accelerator coils along the 2.25m barrel
        for (let c = 0; c < 5; c++) {
          const coil = new THREE.Mesh(coilGeo, coilMat);
          coil.position.set(0, 0, 0.35 + c * 0.44);
          barrelCluster.add(coil);
        }

        muzzlePoint.position.set(0, 0.02, 2.95);
        head.add(muzzlePoint);
      } else if (type === 'cryo') {
        range = CRYO_RANGE;
        laserColor = 0x22d3ee;
        laserOpacity = 0.36;

        const body = new THREE.Mesh(cryoBodyGeo, this.cryoSlateMat);
        body.castShadow = true;
        head.add(body);

        for (const side of [-1, 1]) {
          const cryoTank = new THREE.Mesh(cryoCellGeo, this.cryoFrostMat);
          cryoTank.position.set(side * 0.54, 0.06, -0.05);
          head.add(cryoTank);
        }

        const spire = new THREE.Mesh(cryoSpireGeo, this.cryoSlateMat);
        spire.position.set(0, 0.52, 0.05);
        head.add(spire);

        cryoRing = new THREE.Mesh(cryoEmitterGeo, this.cryoCoreMat);
        cryoRing.position.set(0, 0.72, 0.05);
        head.add(cryoRing);

        const crystal = new THREE.Mesh(cryoTipGeo, this.cryoCoreMat);
        crystal.position.set(0, 1.05, 0.05);
        head.add(crystal);

        const emitterLens = new THREE.Mesh(cryoTipGeo, this.cryoCoreMat);
        emitterLens.scale.set(0.8, 0.8, 1.4);
        emitterLens.position.set(0, 0.04, 0.55);
        barrelCluster.add(emitterLens);

        muzzlePoint.position.set(0, 0.45, 1.25);
        head.add(muzzlePoint);
      } else {
        // Default: Auto-Rifle / Twin Carbine / Rotary Gatling
        range = RIFLE_RANGE;
        laserColor = 0x38bdf8;
        laserOpacity = 0.38;

        const rifleReceiverMat = tier >= 3 ? rifleT3Mat : tier === 2 ? rifleT2Mat : rifleT1Mat;
        const body = new THREE.Mesh(rifleBodyGeo, rifleReceiverMat);
        body.castShadow = true;
        head.add(body);

        const drum = new THREE.Mesh(drumGeo, ammoBoxMat);
        drum.position.set(-0.55, -0.04, -0.1);
        drum.castShadow = true;
        head.add(drum);

        const pod = new THREE.Mesh(podGeo, yokeMat);
        pod.position.set(0.12, 0.41, 0.1);
        head.add(pod);

        const lens = new THREE.Mesh(lensGeo, opticsLensMat);
        lens.position.set(0.12, 0.41, 0.37);
        head.add(lens);

        if (tier === 1) {
          const shroudGeo = this.trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.75, 8));
          shroudGeo.rotateX(Math.PI / 2);
          const shroud = new THREE.Mesh(shroudGeo, yokeMat);
          shroud.position.z = 0.35;
          barrelCluster.add(shroud);

          const barrelGeo = this.trackGeo(new THREE.CylinderGeometry(0.075, 0.075, 1.35, 8));
          barrelGeo.rotateX(Math.PI / 2);
          const barrel = new THREE.Mesh(barrelGeo, gunmetalMat);
          barrel.position.z = 0.65;
          barrelCluster.add(barrel);
        } else if (tier === 2) {
          const barrelGeo = this.trackGeo(new THREE.CylinderGeometry(0.07, 0.07, 1.4, 8));
          barrelGeo.rotateX(Math.PI / 2);
          for (const xOff of [-0.18, 0.18]) {
            const barrel = new THREE.Mesh(barrelGeo, gunmetalMat);
            barrel.position.set(xOff, 0, 0.68);
            barrelCluster.add(barrel);
          }
          const railGeo = this.trackGeo(new THREE.BoxGeometry(0.52, 0.08, 0.9));
          const rail = new THREE.Mesh(railGeo, opticsLensMat);
          rail.position.set(0, 0.12, 0.45);
          barrelCluster.add(rail);
        } else {
          const subBarrelGeo = this.trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 1.5, 8));
          subBarrelGeo.rotateX(Math.PI / 2);
          const offsets = [
            [-0.12, 0.12],
            [0.12, 0.12],
            [-0.12, -0.12],
            [0.12, -0.12],
          ];
          for (const [bx, by] of offsets) {
            const b = new THREE.Mesh(subBarrelGeo, gunmetalMat);
            b.position.set(bx, by, 0.72);
            barrelCluster.add(b);
          }
          const clampGeo = this.trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.16, 12));
          clampGeo.rotateX(Math.PI / 2);
          const clamp = new THREE.Mesh(clampGeo, rifleReceiverMat);
          clamp.position.z = 1.15;
          barrelCluster.add(clamp);
        }

        muzzlePoint.position.set(0, 0.02, tier >= 3 ? 2.15 : 2.05);
        head.add(muzzlePoint);
      }

      // AI Laser Rangefinder Sight + Subtle Flamethrower Kill-Range Ring
      if (type === 'flame') {
        const rangeRing = new THREE.Mesh(this.flameRangeRingGeo, this.flameRangeRingMat);
        rangeRing.rotation.x = -Math.PI / 2;
        rangeRing.position.y = -1.70;
        root.add(rangeRing);
      }

      const laserGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(x, 2.4, z),
        new THREE.Vector3(x * 1.4, 0.5, z * 1.4),
      ]);
      const laserMat = new THREE.LineBasicMaterial({
        color: laserColor,
        transparent: true,
        opacity: laserOpacity,
      });
      const laserLine = new THREE.Line(laserGeo, laserMat);

      this.sceneManager.scene.add(root);
      this.sceneManager.scene.add(laserLine);

      this.turrets.push({
        index: i,
        slotIdx,
        type,
        tier,
        branch,
        range,
        root,
        head,
        barrelCluster,
        muzzlePoint,
        laserLine,
        statusLight,
        pilotFlame,
        coilMat,
        cryoRing,
        cooldown: Math.random() * 0.2,
        dryClickCooldown: 0,
        recoilOffset: 0,
        barrelRestZ,
      });
    }
  }

  private findTarget(turret: TurretNode, state: GameState): ZombieEntity | null {
    let best: ZombieEntity | null = null;
    let bestScore = Infinity;
    const ping = state.focusPingPos;
    const tx = turret.root.position.x;
    const tz = turret.root.position.z;

    for (const z of this.zombieSystem.zombies) {
      if (z.hp <= 0 || z.burrowTimer > 0) continue;
      const zx = z.group.position.x;
      const zz = z.group.position.z;
      const distToTurret = Math.hypot(tx - zx, tz - zz);
      if (distToTurret > turret.range) continue;

      const distToCenter = Math.hypot(zx, zz);
      let score: number;

      if (turret.type === 'railgun') {
        // Long-range avenue sniper: prioritize Bosses, Necros, Sappers, Spitters, Brutes
        score = -z.hp * 0.35 + distToCenter * 0.5;
        if (z.isBoss) score -= 15000;
        else if (z.kind === 'necro') score -= 8500;
        else if (z.kind === 'sapper') score -= 5500;
        else if (z.kind === 'spitter') score -= 3500;
        else if (z.kind === 'brute') score -= 2200;
      } else if (turret.type === 'cryo') {
        score = distToCenter + distToTurret * 0.2;
        if (z.slowTimer <= 0.15) score -= 6.5;
        if (z.kind === 'sapper' || z.kind === 'runner' || z.kind === 'tunneler') score -= 3.5;
      } else {
        score = distToCenter + distToTurret * 0.25;
        if (z.kind === 'sapper') score -= 4.0;
      }

      if (ping) {
        const distToPing = Math.hypot(zx - ping.x, zz - ping.z);
        if (distToPing <= 8.5) {
          score -= turret.type === 'railgun' ? 15000 : 18;
        }
      }

      if (score < bestScore) {
        bestScore = score;
        best = z;
      }
    }
    return best;
  }

  private spawnTracer(start: THREE.Vector3, end: THREE.Vector3, tier: number): void {
    const color = tier >= 3 ? 0xff9500 : 0xffb703;
    const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
    const mat = new THREE.LineBasicMaterial({ color });
    const line = new THREE.Line(geo, mat);
    this.sceneManager.scene.add(line);
    this.tracers.push({ line, life: 0.155 });
  }

  private fallbackFlameCone(
    startPos: THREE.Vector3,
    aimDir: THREE.Vector3,
    range: number,
    damage: number,
    state: GameState
  ): void {
    const dirLenXZ = Math.hypot(aimDir.x, aimDir.z) || 1;
    const ndx = aimDir.x / dirLenXZ;
    const ndz = aimDir.z / dirLenXZ;

    const zombies = this.zombieSystem.zombies;
    for (let i = zombies.length - 1; i >= 0; i--) {
      const z = zombies[i];
      const dx = z.group.position.x - startPos.x;
      const dz = z.group.position.z - startPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > range) continue;
      if (dist > 0.25) {
        const dot = (dx / dist) * ndx + (dz / dist) * ndz;
        if (dot < FLAME_CONE_COS) continue;
      }
      z.burnTimer = Math.max(z.burnTimer, 3.0);
      this.zombieSystem.damageZombie(z, damage, state);
    }
  }

  private fallbackRailgunLine(
    startPos: THREE.Vector3,
    aimDir: THREE.Vector3,
    range: number,
    damage: number,
    maxPierce: number,
    state: GameState
  ): void {
    const dirLenXZ = Math.hypot(aimDir.x, aimDir.z) || 1;
    const ndx = aimDir.x / dirLenXZ;
    const ndz = aimDir.z / dirLenXZ;

    this.railHitCandidates.length = 0;
    for (const z of this.zombieSystem.zombies) {
      const dx = z.group.position.x - startPos.x;
      const dz = z.group.position.z - startPos.z;
      const t = dx * ndx + dz * ndz;
      if (t < 0 || t > range) continue;
      const perp = Math.hypot(dx - ndx * t, dz - ndz * t);
      const hitRad = z.isBoss ? 1.55 : z.kind === 'brute' ? 1.3 : 1.05;
      if (perp <= hitRad) {
        this.railHitCandidates.push({ zombie: z, distAlong: t });
      }
    }

    this.railHitCandidates.sort((a, b) => a.distAlong - b.distAlong);
    const hits = Math.min(maxPierce, this.railHitCandidates.length);
    for (let i = 0; i < hits; i++) {
      this.zombieSystem.damageZombie(this.railHitCandidates[i].zombie, damage, state);
    }
  }

  public update(dt: number, state: GameState): number {
    this.syncTurretMeshes(state);

    for (let i = this.tracers.length - 1; i >= 0; i--) {
      this.tracers[i].life -= dt;
      if (this.tracers[i].life <= 0) {
        const tr = this.tracers[i];
        this.sceneManager.scene.remove(tr.line);
        tr.line.geometry.dispose();
        (tr.line.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      }
    }

    let firingTurretCount = 0;
    const nowMs = performance.now();
    const isOverclocked = state.overclockActiveTimer > 0;

    // Update golden selection highlight ring under selected bastion turret
    if (state.selectedTurretSlot !== null && state.turretSlots[state.selectedTurretSlot]) {
      const angle = (state.selectedTurretSlot / state.maxTurrets) * Math.PI * 2 + Math.PI / 8;
      this.selectionRingMesh.position.set(
        Math.cos(angle) * this.turretRadius,
        1.81,
        Math.sin(angle) * this.turretRadius
      );
      const pulse = 1 + Math.sin(nowMs * 0.008) * 0.08;
      this.selectionRingMesh.scale.set(pulse, 1, pulse);
      this.selectionRingMesh.visible = true;
    } else {
      this.selectionRingMesh.visible = false;
    }

    for (const t of this.turrets) {
      t.cooldown = Math.max(0, t.cooldown - dt);
      t.dryClickCooldown = Math.max(0, t.dryClickCooldown - dt);

      // Compute per-turret stats from individual Tier (1..3) + Evolution Branch (A/B)
      const effectiveRifleTier = Math.max(t.tier, state.rifleTier);
      const rifleIntervalBase = Math.max(0.08, 0.33 - (effectiveRifleTier - 1) * 0.045);
      const doctrineInterval =
        state.doctrine === 'conserve'
          ? rifleIntervalBase * 1.45
          : state.doctrine === 'overdrive'
          ? rifleIntervalBase * 0.68
          : rifleIntervalBase;
      const branchRifleInterval = t.branch === 'A' ? doctrineInterval * 0.65 : doctrineInterval;
      const rifleFireInterval = isOverclocked ? branchRifleInterval * 0.5 : branchRifleInterval;

      const rifleBaseDamage = 25 * Math.pow(1.4, effectiveRifleTier - 1);
      const doctrineDamage =
        state.doctrine === 'conserve'
          ? rifleBaseDamage * 1.45
          : state.doctrine === 'overdrive'
          ? rifleBaseDamage * 0.92
          : rifleBaseDamage;
      const branchRifleDamage =
        t.branch === 'B'
          ? doctrineDamage * 1.65
          : t.branch === 'A'
          ? doctrineDamage * 0.85
          : doctrineDamage;
      const rifleShotDamage =
        (isOverclocked ? branchRifleDamage * 1.25 : branchRifleDamage) * state.perkDamageMult;

      const flamePulseInterval = isOverclocked ? 0.12 : 0.24;
      const flameBaseDps =
        48 * Math.pow(1.38, t.tier - 1) * (t.branch === 'B' ? 1.7 : 1.0) * state.perkDamageMult;

      const railFireInterval = isOverclocked ? 0.675 : t.tier >= 2 ? 1.18 : 1.35;
      const railShotDamage =
        135 *
        Math.pow(1.3, t.tier - 1) *
        (t.branch === 'A' ? 1.4 : 1.0) *
        state.perkDamageMult;

      const cryoFireInterval = isOverclocked ? 0.65 : Math.max(0.85, 1.15 - (t.tier - 1) * 0.12);

      // Recover barrel recoil smoothly
      t.recoilOffset = Math.max(0, t.recoilOffset - dt * 1.8);
      t.barrelCluster.position.z = t.barrelRestZ - t.recoilOffset;

      if (t.cryoRing) {
        t.cryoRing.rotation.z += dt * (state.isBlackout ? 0.4 : 3.6);
        t.cryoRing.rotation.x += dt * (state.isBlackout ? 0.2 : 1.3);
      }

      // Animate class-specific idle accents
      if (t.pilotFlame) {
        t.pilotFlame.visible = !state.isBlackout && state.ammo > 0;
        if (t.pilotFlame.visible) {
          const flick = 0.85 + Math.sin(nowMs * 0.025 + t.index) * 0.22;
          t.pilotFlame.scale.set(flick, flick, 0.8 + Math.cos(nowMs * 0.032) * 0.28);
        }
      }
      if (t.coilMat) {
        if (state.isBlackout || state.batteryKwh < 0.35) {
          t.coilMat.color.setHex(0x334155);
        } else {
          const chargeRatio = 1 - Math.min(1, t.cooldown / railFireInterval);
          // Blend violet -> bright cyan as capacitor reaches full charge
          t.coilMat.color.setRGB(
            0.55 * (1 - chargeRatio * 0.65),
            0.36 + chargeRatio * 0.55,
            0.96
          );
        }
      }

      const ledMat = t.statusLight.material as THREE.MeshBasicMaterial;
      if (state.isBlackout) {
        ledMat.color.setHex(0xef4444);
        t.laserLine.visible = false;
        continue;
      }

      if (isOverclocked) {
        const pulseGold = Math.sin(nowMs * 0.018 + t.index) > 0;
        ledMat.color.setHex(pulseGold ? 0xfbbf24 : 0x38bdf8);
      } else {
        const lowEnergyForRail = t.type === 'railgun' && state.batteryKwh < 0.35;
        const lowEnergyForCryo = t.type === 'cryo' && state.batteryKwh < 0.22;
        const needsAmmo = t.type !== 'cryo' && state.ammo <= 0;
        const readyHex =
          t.type === 'flame'
            ? 0xf97316
            : t.type === 'railgun'
            ? 0xa855f7
            : t.type === 'cryo'
            ? 0x22d3ee
            : 0x10b981;
        ledMat.color.setHex(needsAmmo || lowEnergyForRail || lowEnergyForCryo ? 0xf59e0b : readyHex);
      }

      const target = this.findTarget(t, state);
      if (!target) {
        const baseOutwardAngle = Math.atan2(t.root.position.x, t.root.position.z);
        t.head.rotation.set(
          0,
          baseOutwardAngle + Math.sin(nowMs * 0.0012 + t.index) * 0.45,
          0
        );
        t.laserLine.visible = false;
        continue;
      }

      const aimPoint = this.tmpAimPoint.copy(target.group.position);
      aimPoint.y += 1.35;
      t.head.lookAt(aimPoint);

      if (t.type === 'rifle' && effectiveRifleTier >= 3) {
        t.barrelCluster.rotation.z += dt * (isOverclocked ? 28 : 18);
      }

      const startPos = this.tmpStartPos;
      t.muzzlePoint.getWorldPosition(startPos);
      const posAttr = t.laserLine.geometry.getAttribute('position') as THREE.BufferAttribute;
      posAttr.setXYZ(0, startPos.x, startPos.y, startPos.z);
      posAttr.setXYZ(1, aimPoint.x, aimPoint.y, aimPoint.z);
      posAttr.needsUpdate = true;
      t.laserLine.visible = true;

      if (t.cooldown > 0) continue;

      if (
        (t.type !== 'cryo' && state.ammo <= 0) ||
        (t.type === 'railgun' && state.batteryKwh < 0.35) ||
        (t.type === 'cryo' && state.batteryKwh < 0.22)
      ) {
        if (t.dryClickCooldown <= 0) {
          this.sfx.playDryClick();
          t.dryClickCooldown = 0.8;
        }
        continue;
      }

      if (t.type !== 'cryo') {
        state.ammo = Math.max(0, state.ammo - 1);
      }
      firingTurretCount++;
      this.tmpAimDir.subVectors(aimPoint, startPos).normalize();
      const isFrozenTarget = target.slowTimer > 0;

      if (t.type === 'flame') {
        t.cooldown = flamePulseInterval;
        t.recoilOffset = 0.08;

        if (this.combatFX) {
          this.combatFX.spawnFlameJet(startPos, this.tmpAimDir, FLAME_RANGE);
          if (t.branch === 'A' && Math.random() < 0.35) {
            this.combatFX.spawnFirePatch(target.group.position.x, target.group.position.z, 5.5);
          }
        } else {
          this.sceneManager.spawnParticles(startPos, 0xf97316, 4);
        }
        this.sceneManager.spawnMuzzleFlash(startPos, 0xf97316);

        // Thermal Shock synergy: frozen zombies take 1.4x (or 2.0x on Thermite Lance)
        const thermalMult = isFrozenTarget ? (t.branch === 'B' ? 2.0 : 1.4) : 1.0;
        if (isFrozenTarget && Math.random() < 0.35) {
          this.combatFX?.spawnFloatingText?.(aimPoint, '🔥 THERMAL SHOCK!', '#38bdf8', true);
        }

        this.zombieSystem.applyFlameCone(
          startPos,
          this.tmpAimDir,
          FLAME_RANGE,
          FLAME_CONE_COS,
          flameBaseDps * thermalMult,
          flamePulseInterval,
          state
        );

        this.sfx.playFlameWhoosh();
      } else if (t.type === 'railgun') {
        state.batteryKwh = Math.max(0, state.batteryKwh - 0.35);
        t.cooldown = railFireInterval;
        t.recoilOffset = 0.28;

        const maxPierce = t.branch === 'A' ? 7 : t.branch === 'B' ? 5 : 4;
        const railThermalMult = isFrozenTarget ? 1.4 : 1.0;
        const beamEnd = this.zombieSystem.applyRailgunLine(
          startPos,
          this.tmpAimDir,
          RAILGUN_RANGE,
          railShotDamage * railThermalMult,
          maxPierce,
          state
        );

        if (t.branch === 'B') {
          target.stunTimer = Math.max(target.stunTimer, 1.6);
          this.combatFX?.spawnLightningArc?.(startPos, aimPoint, 0.25);
        }

        if (this.combatFX) {
          this.combatFX.spawnRailBeam(startPos, beamEnd);
          this.combatFX.spawnMuzzleBurst(startPos, this.tmpAimDir, 0x38bdf8);
        } else {
          this.spawnTracer(startPos, beamEnd, 3);
        }

        this.sceneManager.spawnMuzzleFlash(startPos, 0x38bdf8);
        this.sceneManager.spawnParticles(aimPoint, 0xa855f7, 8);
        this.sfx.playRailgunCrack();
      } else if (t.type === 'cryo') {
        state.batteryKwh = Math.max(0, state.batteryKwh - 0.22);
        t.cooldown = cryoFireInterval;
        t.recoilOffset = 0.1;

        const maxChains = t.branch === 'B' ? 6 : t.tier >= 2 ? 4 : 3;
        const slowSec = t.branch === 'A' ? 5.2 : 3.6;
        const cryoDmg = 34 * Math.pow(1.35, t.tier - 1) * state.perkDamageMult;

        this.combatFX?.spawnCryoArc?.(startPos, aimPoint);
        this.sceneManager.spawnMuzzleFlash(startPos, 0x22d3ee);
        this.zombieSystem.applyCryoChain(
          target,
          maxChains,
          cryoDmg,
          slowSec,
          t.branch === 'A',
          state
        );
        this.sfx.playCryoArc();
      } else {
        // Auto-Rifle / Twin Carbine / Rotary Gatling
        t.cooldown = rifleFireInterval;
        t.recoilOffset = 0.16;

        const tracerColor = isOverclocked
          ? 0x38bdf8
          : effectiveRifleTier >= 3
          ? 0xff9500
          : 0xffb703;
        const thickTracer = isOverclocked || effectiveRifleTier >= 3 || t.branch === 'B';

        if (this.combatFX) {
          this.combatFX.spawnTracerBolt(startPos, aimPoint, tracerColor, thickTracer);
          this.combatFX.spawnMuzzleBurst(startPos, this.tmpAimDir, tracerColor);

          t.head.getWorldQuaternion(this.tmpQuat);
          this.tmpRight.set(1, 0, 0).applyQuaternion(this.tmpQuat);
          this.tmpEjectPos.set(0.42, 0.1, 0.1);
          t.head.localToWorld(this.tmpEjectPos);
          this.combatFX.spawnShellCasing(this.tmpEjectPos, this.tmpRight);

          this.tmpSmokePos.copy(startPos).addScaledVector(this.tmpAimDir, 0.42);
          this.combatFX.spawnSmokePuff(this.tmpSmokePos, 2, 0.92);
        } else {
          this.spawnTracer(startPos, aimPoint, effectiveRifleTier);
        }

        this.sceneManager.spawnMuzzleFlash(startPos, tracerColor);

        const critChance = 0.18 + state.perkCritBonus + (t.branch === 'A' ? 0.10 : 0);
        const isCrit = Math.random() < critChance;
        const armorApMult =
          t.branch === 'B' && (target.isBoss || target.kind === 'brute') ? 1.35 : 1.0;
        const thermalMult = isFrozenTarget ? 1.4 : 1.0;
        const finalDamage =
          (isCrit ? rifleShotDamage * 1.9 : rifleShotDamage) * armorApMult * thermalMult;

        if (isCrit) {
          this.sceneManager.spawnParticles(aimPoint, 0xfef08a, 12);
          this.sceneManager.spawnParticles(aimPoint, 0x991b1b, 5);
          this.combatFX?.spawnFloatingText(aimPoint, 'CRIT!', '#fef08a', true);
          this.combatFX?.spawnGroundDecal(
            target.group.position.x,
            target.group.position.z,
            'blood',
            0.65
          );
        } else {
          this.sceneManager.spawnParticles(aimPoint, tracerColor, 7);
          if (
            effectiveRifleTier >= 3 ||
            isOverclocked ||
            target.kind === 'brute' ||
            Math.random() < 0.25
          ) {
            this.combatFX?.spawnGroundDecal(
              target.group.position.x,
              target.group.position.z,
              'blood',
              0.65
            );
          }
        }

        this.sfx.playRifleShot(effectiveRifleTier);
        this.zombieSystem.damageZombie(target, finalDamage, state);
      }
    }

    return firingTurretCount;
  }
}
