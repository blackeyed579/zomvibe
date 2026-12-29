import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {
  REAL_TERRAIN_MAPS,
  getHardpointElevationBonus,
  isMountainBlocker,
  isRiverChannel,
  sampleTerrainHeight,
} from '../sim/RealTerrainData';
import {
  CABLE_F32_STRIDE,
  CS_EMP_ARC,
  CS_SEVERED,
  CS_STRAINED,
  DRONE_F32_STRIDE,
  FX_BARREL_BLAST,
  FX_BREAKER_TRIP,
  FX_BTC_POPUP,
  FX_CABLE_SPARK,
  FX_DRONE_DROP,
  FX_EMP_ROAR,
  FX_EXPLOSION,
  FX_F32_STRIDE,
  FX_HIT_POPUP,
  FX_LASER_BEAM,
  FX_MINE_BLAST,
  FX_MUZZLE,
  FX_OVERDRIVE,
  FX_SNIPER_SHOT,
  FX_SURGE_HORN,
  FX_TESLA_ARC,
  FX_VAN_HIT,
  FX_ZOMBIE_DEATH,
  GS_DAY,
  GS_ROADTRIP,
  GS_VICTORY,
  MAP_SPECS,
  MAX_PROJECTILES,
  MAX_ZOMBIES,
  MapSpec,
  PROJ_F32_STRIDE,
  TURRET_F32_STRIDE,
  TURRET_U32_STRIDE,
  ZOMBIE_F32_STRIDE,
  ZOMBIE_SPECS,
  ZOMBIE_U32_STRIDE,
  ZS_BURNING,
  ZS_ELITE,
  ZS_SLOWED,
  ZS_STEALTHED,
  ZS_STUNNED,
  ZS_UV_MARKED,
} from '../sim/SpecData';
import { WasmBridge } from '../sim/WasmBridge';
import {
  BuiltTurretMesh,
  VanRig,
  createArmoredCamperVan,
  createBarbedWireBarricade,
  createBossBehemoth,
  createBurningBarrel,
  createDetailedBlastGateDoor,
  createLandmineMesh,
  createMilitaryTurret,
  createTacticalHardpointPad,
  createWreckedVehicle,
} from './ModelFactory';
import {
  getConcretePbr,
  getRoadAsphaltPbr,
  getSkyDomeTexture,
  getSkyscraperTexture,
  getSoftGlowTexture,
  getSolarPanelTexture,
  getTerrainGroundPbr,
  getWaterPbr,
} from './TerrainTextures';

interface TurretVisual extends BuiltTurretMesh {
  kind: number;
  tier: number;
  branch: number;
  hpTier: number;
  range: number;
  hpId: number;
}

interface FxRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  maxRadius: number;
}

interface FxBeam {
  mesh: THREE.Object3D;
  mat: THREE.Material;
  geo: THREE.BufferGeometry;
  life: number;
  maxLife: number;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  scale: number;
  life: number;
  maxLife: number;
  color: number;
  gravity: number;
}

interface FloatingPopup {
  el: HTMLDivElement;
  pos: THREE.Vector3;
  life: number;
}

interface CableChain {
  segs: THREE.Mesh[];
}

const CABLE_SEGMENTS = 6;
const MAX_PARTICLES = 320;
const MAX_DECALS = 40;
const MAX_AMBIENT_EMBERS = 90;

export class ConvoyScene {
  public readonly scene = new THREE.Scene();
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  public bloomEnabled = true;

  private skyDome!: THREE.Mesh;
  private skyMat!: THREE.MeshBasicMaterial;
  private skyIsNight = false;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private moonLight: THREE.DirectionalLight;
  private vanSpotLight: THREE.SpotLight;
  private vanSpotTarget = new THREE.Object3D();
  private flashLight: THREE.PointLight;
  private flashLife = 0;

  private envGroup = new THREE.Group();
  private terrainMesh: THREE.Mesh | null = null;
  private riverWaterTex: THREE.CanvasTexture | null = null;
  private riverNormalTex: THREE.CanvasTexture | null = null;
  private fireFlames: THREE.Object3D[] = [];
  private fireLights: THREE.PointLight[] = [];

  private hardpointGroups: Map<number, THREE.Group> = new Map();
  private barrelMeshes: Map<number, THREE.Mesh> = new Map();
  private roadDefenseMeshes: Map<number, THREE.Group> = new Map();
  private gateLeft: THREE.Group | null = null;
  private gateRight: THREE.Group | null = null;

  private vanRig!: VanRig;
  private turretVisuals: Map<number, TurretVisual> = new Map();
  private cableChains: CableChain[] = [];
  private rangeRing: THREE.Mesh;
  private aimReticle: THREE.Mesh;
  private eliteHalo: THREE.Mesh;

  // 4-Part Articulated Instanced Zombies (4 draw calls total for up to 512 zombies!)
  private zombieLegsInst!: THREE.InstancedMesh;
  private zombieTorsoInst!: THREE.InstancedMesh;
  private zombieArmsInst!: THREE.InstancedMesh;
  private zombieHeadInst!: THREE.InstancedMesh;
  private bossGroup!: THREE.Group;
  private bossVentMat!: THREE.MeshBasicMaterial;

  // Elongated Bullet Tracer Streaks & Pooled Combat Particles
  private projInst!: THREE.InstancedMesh;
  private particleInst!: THREE.InstancedMesh;
  private particles: Particle[] = [];
  private emberInst!: THREE.InstancedMesh;
  private emberSeeds: Float32Array;
  private decals: THREE.Mesh[] = [];
  private decalCursor = 0;
  private droneMeshes: THREE.Group[] = [];

  private fxRings: FxRing[] = [];
  private fxBeams: FxBeam[] = [];
  private popups: FloatingPopup[] = [];
  private popupContainer: HTMLElement | null;

  private builtMapIdx = -1;
  private animTime = 0;

  // Smooth Damped Camera State
  public camYaw = 0.0;
  public camDist = 38.0;
  public camTarget = new THREE.Vector3(0, 0, 0);
  private smoothYaw = 0.0;
  private smoothDist = 38.0;
  private smoothTarget = new THREE.Vector3(0, 0, 0);
  public isOverview = false;
  public camShake = 0;

  private dummy = new THREE.Object3D();
  private tmpColor = new THREE.Color();
  private tmpVec = new THREE.Vector3();
  private tmpVec2 = new THREE.Vector3();
  private upVec = new THREE.Vector3(0, 1, 0);
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();

  public onFxEvent?: (type: number, x: number, y: number, z: number, aux: number) => void;

  constructor(canvas: HTMLCanvasElement, popupContainer: HTMLElement | null) {
    this.popupContainer = popupContainer;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene.background = new THREE.Color(0x162238);
    this.scene.fog = new THREE.FogExp2(0x162238, 0.0052);

    this.camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.5, 320);

    // Procedural Sky Dome (Day Golden-Hour <-> Starry Twilight LA Horizon)
    this.skyMat = new THREE.MeshBasicMaterial({
      map: getSkyDomeTexture(false),
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(210, 24, 16), this.skyMat);
    this.scene.add(this.skyDome);

    // Cinematic Three-Point + Real Tactical SpotLight Lighting
    this.hemiLight = new THREE.HemisphereLight(0xcfe5ff, 0x3b2c22, 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff0d4, 2.4);
    this.sunLight.position.set(32, 42, 20);
    this.sunLight.castShadow = true;
    const shadowRes = window.innerWidth <= 820 ? 512 : 1024;
    this.sunLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 140;
    const d = 44;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);

    this.moonLight = new THREE.DirectionalLight(0x74a3ff, 0.82);
    this.moonLight.position.set(-28, 30, -18);
    this.scene.add(this.moonLight);

    // Real warm halogen SpotLight attached to RV headlights (dramatic night illumination!)
    this.vanSpotLight = new THREE.SpotLight(0xffdf9e, 55, 36, Math.PI * 0.28, 0.55, 1.3);
    this.vanSpotLight.castShadow = false;
    this.scene.add(this.vanSpotLight, this.vanSpotTarget);
    this.vanSpotLight.target = this.vanSpotTarget;

    // Dynamic Muzzle Flash / Explosion PointLight (creates AAA lighting pops on shots & blasts!)
    this.flashLight = new THREE.PointLight(0xffaa44, 0, 22, 1.6);
    this.scene.add(this.flashLight);

    this.scene.add(this.envGroup);

    // Tactical Range Ring
    const rrGeo = new THREE.RingGeometry(0.96, 1.0, 56);
    rrGeo.rotateX(-Math.PI / 2);
    this.rangeRing = new THREE.Mesh(
      rrGeo,
      new THREE.MeshBasicMaterial({ color: 0x00f0ff, side: THREE.DoubleSide, transparent: true, opacity: 0.65, depthWrite: false })
    );
    this.rangeRing.visible = false;
    this.scene.add(this.rangeRing);

    // Interactive Tactical Aiming Reticle (for Sniper / Barricade / Mine / Mom Strafe / Kids Decoy)
    const aimGeo = new THREE.RingGeometry(0.84, 1.0, 32);
    aimGeo.rotateX(-Math.PI / 2);
    this.aimReticle = new THREE.Mesh(
      aimGeo,
      new THREE.MeshBasicMaterial({ color: 0xf97316, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false })
    );
    this.aimReticle.visible = false;
    this.scene.add(this.aimReticle);

    // Pulsing Crimson/Gold Elite Aura Ring
    const ehGeo = new THREE.RingGeometry(1.1, 1.45, 24);
    ehGeo.rotateX(-Math.PI / 2);
    this.eliteHalo = new THREE.Mesh(
      ehGeo,
      new THREE.MeshBasicMaterial({ color: 0xff2a6d, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false })
    );
    this.eliteHalo.visible = false;
    this.scene.add(this.eliteHalo);

    // Build AAA Camper Van, Boss, Instanced Pools & Drifting Embers
    this.vanRig = createArmoredCamperVan();
    this.scene.add(this.vanRig.group);

    const boss = createBossBehemoth();
    this.bossGroup = boss.group;
    this.bossVentMat = boss.ventMat;
    this.bossGroup.visible = false;
    this.scene.add(this.bossGroup);

    this.emberSeeds = new Float32Array(MAX_AMBIENT_EMBERS * 3);
    for (let i = 0; i < MAX_AMBIENT_EMBERS; i++) {
      this.emberSeeds[i * 3 + 0] = (Math.random() - 0.5) * 72;
      this.emberSeeds[i * 3 + 1] = 0.6 + Math.random() * 8.5;
      this.emberSeeds[i * 3 + 2] = (Math.random() - 0.5) * 48;
    }

    this.buildInstancedPools();
    this.initPostProcessing();
    this.updateCameraPosition(1);
  }

  private initPostProcessing(): void {
    try {
      const composer = new EffectComposer(this.renderer);
      composer.addPass(new RenderPass(this.scene, this.camera));
      const bloom = new UnrealBloomPass(
        new THREE.Vector2(window.innerWidth, window.innerHeight),
        0.55,
        0.38,
        0.84
      );
      composer.addPass(bloom);
      this.composer = composer;
      this.bloomPass = bloom;
      this.bloomEnabled = window.innerWidth > 820;
    } catch {
      this.composer = null;
      this.bloomEnabled = false;
    }
  }

  public setBloomEnabled(enabled: boolean): void {
    this.bloomEnabled = enabled && this.composer !== null;
  }

  public resize(): void {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer?.setSize(w, h);
    this.bloomPass?.setSize(w, h);
  }

  private buildInstancedPools(): void {
    // 4-Part Articulated Humanoid Zombies (legs + hunched torso + reaching arms + glowing-eye head)
    const legGeo = new THREE.BoxGeometry(0.42, 0.58, 0.28);
    legGeo.translate(0, 0.29, 0);
    const legMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
    this.zombieLegsInst = new THREE.InstancedMesh(legGeo, legMat, MAX_ZOMBIES);
    this.zombieLegsInst.count = 0;
    this.zombieLegsInst.castShadow = true;
    this.zombieLegsInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.zombieLegsInst);

    const torsoGeo = new THREE.BoxGeometry(0.62, 0.66, 0.36);
    torsoGeo.translate(0, 0.88, 0.04);
    const torsoMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, metalness: 0.12 });
    this.zombieTorsoInst = new THREE.InstancedMesh(torsoGeo, torsoMat, MAX_ZOMBIES);
    this.zombieTorsoInst.count = 0;
    this.zombieTorsoInst.castShadow = true;
    this.zombieTorsoInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.zombieTorsoInst);

    // Outstretched reaching zombie arms!
    const armGeo = new THREE.BoxGeometry(0.84, 0.17, 0.68);
    armGeo.translate(0, 1.02, 0.36);
    const armMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 });
    this.zombieArmsInst = new THREE.InstancedMesh(armGeo, armMat, MAX_ZOMBIES);
    this.zombieArmsInst.count = 0;
    this.zombieArmsInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.zombieArmsInst);

    // Sculpted head with eerie emissive highlight so hordes pop crisply at night!
    const headGeo = new THREE.BoxGeometry(0.36, 0.38, 0.38);
    headGeo.translate(0, 1.42, 0.1);
    const headMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x551818,
      emissiveIntensity: 0.65,
      roughness: 0.52,
    });
    this.zombieHeadInst = new THREE.InstancedMesh(headGeo, headMat, MAX_ZOMBIES);
    this.zombieHeadInst.count = 0;
    this.zombieHeadInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.zombieHeadInst);

    // Elongated Glowing Bullet Tracer Streaks (oriented along flight velocity!)
    const pGeo = new THREE.BoxGeometry(0.11, 0.11, 1.35);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.projInst = new THREE.InstancedMesh(pGeo, pMat, MAX_PROJECTILES);
    this.projInst.count = 0;
    this.projInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.projInst);

    // Pooled 320-Particle Combat Burst System (fireballs, sparks, smoke, blood!)
    const ptGeo = new THREE.DodecahedronGeometry(0.24, 0);
    const ptMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleInst = new THREE.InstancedMesh(ptGeo, ptMat, MAX_PARTICLES);
    this.particleInst.count = 0;
    this.particleInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.particleInst);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
        scale: 1, life: 0, maxLife: 1, color: 0xffaa00, gravity: 9.8,
      });
    }

    // Atmospheric drifting desert ash / glowing night embers
    const embGeo = new THREE.BoxGeometry(0.11, 0.11, 0.11);
    const embMat = new THREE.MeshBasicMaterial({ color: 0xffb366, transparent: true, opacity: 0.72 });
    this.emberInst = new THREE.InstancedMesh(embGeo, embMat, MAX_AMBIENT_EMBERS);
    this.emberInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.emberInst);

    // Pre-allocated Ground Scorch & Blood Splatter Decals Ring Buffer
    const decGeo = new THREE.PlaneGeometry(1.0, 1.0);
    decGeo.rotateX(-Math.PI / 2);
    const glowTex = getSoftGlowTexture();
    for (let i = 0; i < MAX_DECALS; i++) {
      const m = new THREE.Mesh(
        decGeo,
        new THREE.MeshBasicMaterial({
          map: glowTex,
          color: 0x5c0b0b,
          transparent: true,
          opacity: 0.65,
          depthWrite: false,
        })
      );
      m.visible = false;
      this.scene.add(m);
      this.decals.push(m);
    }

    // Pre-allocate Quadcopter Drone meshes
    for (let i = 0; i < 16; i++) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(1.2, 0.34, 1.2),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.78, roughness: 0.25 })
      );
      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0x00f5ff })
      );
      beacon.position.y = 0.28;
      const cargo = new THREE.Mesh(
        new THREE.BoxGeometry(0.75, 0.45, 0.75),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5 })
      );
      cargo.position.y = -0.32;
      const rotorGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.04, 8);
      const rotorMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.58 });
      for (const [rx, rz] of [[-0.68, -0.68], [0.68, -0.68], [-0.68, 0.68], [0.68, 0.68]]) {
        const r = new THREE.Mesh(rotorGeo, rotorMat);
        r.position.set(rx, 0.24, rz);
        g.add(r);
      }
      g.add(body, beacon, cargo);
      g.visible = false;
      this.scene.add(g);
      this.droneMeshes.push(g);
    }
  }

  private spawnParticles(
    x: number, y: number, z: number,
    count: number, color: number, speed: number,
    scale = 1.0, gravity = 9.8, lifeSec = 0.45
  ): void {
    let spawned = 0;
    for (let i = 0; i < MAX_PARTICLES && spawned < count; i++) {
      const p = this.particles[i];
      if (p.active) continue;
      const a = Math.random() * Math.PI * 2;
      const sp = (0.35 + Math.random() * 0.65) * speed;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 0.4;
      p.y = y + (Math.random() - 0.5) * 0.3;
      p.z = z + (Math.random() - 0.5) * 0.4;
      p.vx = Math.cos(a) * sp;
      p.vy = (0.35 + Math.random() * 0.9) * speed;
      p.vz = Math.sin(a) * sp;
      p.scale = scale * (0.65 + Math.random() * 0.75);
      p.maxLife = lifeSec * (0.65 + Math.random() * 0.6);
      p.life = p.maxLife;
      p.color = color;
      p.gravity = gravity;
      spawned++;
    }
  }

  public clearDecals(): void {
    for (const d of this.decals) d.visible = false;
    this.decalCursor = 0;
  }

  private placeDecal(x: number, y: number, z: number, radius: number, color: number, opacity = 0.6): void {
    const m = this.decals[this.decalCursor % MAX_DECALS];
    this.decalCursor++;
    m.position.set(x, y + 0.14, z);
    m.scale.set(radius, 1, radius);
    const mat = m.material as THREE.MeshBasicMaterial;
    mat.color.setHex(color);
    mat.opacity = opacity;
    m.visible = true;
  }

  private triggerFlash(x: number, y: number, z: number, color: number, intensity = 38): void {
    this.flashLight.position.set(x, y + 1.2, z);
    this.flashLight.color.setHex(color);
    this.flashLight.intensity = intensity;
    this.flashLife = 0.11;
  }

  private buildMapEnvironment(map: MapSpec): void {
    this.builtMapIdx = map.index;
    while (this.envGroup.children.length > 0) this.envGroup.remove(this.envGroup.children[0]);
    this.hardpointGroups.clear();
    this.barrelMeshes.clear();
    this.fireFlames = [];
    this.fireLights = [];
    this.turretVisuals.forEach((v) => this.scene.remove(v.group));
    this.turretVisuals.clear();
    this.roadDefenseMeshes.forEach((g) => this.scene.remove(g));
    this.roadDefenseMeshes.clear();
    this.cableChains.forEach((ch) => ch.segs.forEach((s) => this.scene.remove(s)));
    this.cableChains = [];
    for (const d of this.decals) d.visible = false;
    this.gateLeft = null;
    this.gateRight = null;
    this.terrainMesh = null;

    const realMap = REAL_TERRAIN_MAPS[map.index] || REAL_TERRAIN_MAPS[0];

    // 1. REAL DISPLACED 3D TERRAIN MESH WITH PBR NORMAL MAPS (Copernicus 90m DEM!)
    const segX = 56;
    const segZ = 38;
    const tGeo = new THREE.PlaneGeometry(78, 54, segX, segZ);
    tGeo.rotateX(-Math.PI / 2);
    const pos = tGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      pos.setY(i, sampleTerrainHeight(map.index, vx, vz, map.lanes, map.vanX, map.vanZ));
    }
    tGeo.computeVertexNormals();

    const norm = tGeo.attributes.normal as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const baseCol = new THREE.Color(map.groundHex);
    const cliffCol = new THREE.Color(
      map.index === 0 || map.index === 1 || map.index === 3 || map.index === 4 ? 0x995234 : 0x5c616a
    );
    const peakCol = new THREE.Color(
      map.index === 2 || map.index === 6 ? 0xd4dbe3 : map.index === 8 ? 0x516e49 : 0xc79e7a
    );
    const bedCol = new THREE.Color(map.index === 9 ? 0x5f6773 : 0x2a3942);
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const ny = norm.getY(i);
      tmp.copy(baseCol);
      if (y < -0.22) {
        const w = Math.min(1, (-0.22 - y) / 1.1);
        tmp.lerp(bedCol, w * 0.88);
      } else {
        const slope = Math.max(0, Math.min(1, (0.89 - ny) / 0.32));
        if (slope > 0.02) tmp.lerp(cliffCol, slope * 0.86);
        if (y > 2.0) {
          const pk = Math.min(1, (y - 2.0) / 2.8);
          tmp.lerp(peakCol, pk * 0.72);
        }
      }
      colors[i * 3 + 0] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    tGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const terrainPbr = map.index === 9 ? getConcretePbr() : getTerrainGroundPbr();
    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: terrainPbr.map,
      normalMap: terrainPbr.normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughness: 0.9,
      metalness: 0.04,
    });
    const terrain = new THREE.Mesh(tGeo, terrainMat);
    terrain.receiveShadow = true;
    this.envGroup.add(terrain);
    this.terrainMesh = terrain;

    // Infinite horizon ground plane blending seamlessly into atmospheric fog (no floating slab cutoff!)
    const horizonGround = new THREE.Mesh(
      new THREE.PlaneGeometry(320, 260),
      new THREE.MeshStandardMaterial({
        color: map.index === 9 ? 0x161b26 : map.groundHex,
        roughness: 0.96,
        metalness: 0.02,
      })
    );
    horizonGround.rotation.x = -Math.PI / 2;
    horizonGround.position.y = map.index === 9 ? -2.75 : -1.85;
    this.envGroup.add(horizonGround);

    // 2. SHIMMERING NORMAL-MAPPED RIVERS & 3D BRIDGES
    if (realMap.river) {
      const wpbr = getWaterPbr();
      this.riverWaterTex = wpbr.map;
      this.riverNormalTex = wpbr.normalMap;
      const rivPts = realMap.river.pts.map(([rx, rz]) => new THREE.Vector3(rx, realMap.river!.waterY, rz));
      const rivCurve = new THREE.CatmullRomCurve3(rivPts);
      const ribbonGeo = this.buildRibbonGeometry(
        rivCurve,
        realMap.river.width * (realMap.river.kind === 'la_river' ? 0.85 : 0.95),
        28,
        realMap.river.waterY
      );
      const waterMat = new THREE.MeshStandardMaterial({
        map: wpbr.map,
        normalMap: wpbr.normalMap,
        normalScale: new THREE.Vector2(0.85, 0.85),
        color: realMap.river.kind === 'la_river' ? 0x38bdf8 : 0x0ea5e9,
        roughness: 0.14,
        metalness: 0.55,
        transparent: true,
        opacity: 0.88,
        emissive: 0x082f49,
        emissiveIntensity: 0.3,
      });
      this.envGroup.add(new THREE.Mesh(ribbonGeo, waterMat));

      const concretePbr = getConcretePbr();
      const deckMat = new THREE.MeshStandardMaterial({
        map: concretePbr.map,
        normalMap: concretePbr.normalMap,
        color: 0x707884,
        roughness: 0.82,
      });
      const railMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.68, roughness: 0.38 });
      for (const br of realMap.river.bridges) {
        const bg = new THREE.Group();
        const deck = new THREE.Mesh(new THREE.BoxGeometry(br.w, 0.44, br.l), deckMat);
        deck.position.y = 0.28;
        deck.receiveShadow = true;
        deck.castShadow = true;
        bg.add(deck);
        for (const rz of [-br.l * 0.47, br.l * 0.47]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(br.w, 0.62, 0.24), railMat);
          rail.position.set(0, 0.72, rz);
          bg.add(rail);
        }
        for (const px of [-br.w * 0.34, br.w * 0.34]) {
          const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 2.5, 8), railMat);
          pile.position.set(px, -0.95, 0);
          bg.add(pile);
        }
        bg.position.set(br.x, 0, br.z);
        bg.rotation.y = br.rotY;
        this.envGroup.add(bg);
      }
    }

    // 3. WEATHERED PBR ASPHALT HIGHWAY LANES + GLOWING SPAWN PORTALS
    const roadPbr = getRoadAsphaltPbr();
    const roadMat = new THREE.MeshStandardMaterial({
      map: roadPbr.map,
      normalMap: roadPbr.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughness: 0.86,
      metalness: 0.08,
    });
    for (const lane of map.lanes) {
      const pts = lane.map((p) => {
        const y = sampleTerrainHeight(map.index, p.x, p.z, map.lanes, map.vanX, map.vanZ);
        return new THREE.Vector3(p.x, y + 0.11, p.z);
      });
      const curve = new THREE.CatmullRomCurve3(pts);
      const road = new THREE.Mesh(this.buildTerrainRibbonGeometry(curve, 3.4, 30, map), roadMat);
      road.receiveShadow = true;
      this.envGroup.add(road);

      // Subtle red-orange danger flare ring at zombie spawn entry
      const sp = lane[0];
      const spY = sampleTerrainHeight(map.index, sp.x, sp.z, map.lanes, map.vanX, map.vanZ);
      const gate = new THREE.Mesh(
        new THREE.RingGeometry(1.15, 1.65, 20),
        new THREE.MeshBasicMaterial({ color: 0xff3b30, side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
      );
      gate.rotation.x = -Math.PI / 2;
      gate.position.set(sp.x, spY + 0.22, sp.z);
      this.envGroup.add(gate);
    }

    // 4. INSTANCED NATURAL MOUNTAIN CRAGS & CLIFF BOULDERS
    if (map.index !== 9) {
      const rockSpots: { x: number; y: number; z: number; s: number }[] = [];
      for (let gx = -34; gx <= 34; gx += 5.2) {
        for (let gz = -22; gz <= 22; gz += 5.2) {
          if (isMountainBlocker(map.index, gx, gz, map.lanes, map.vanX, map.vanZ)) {
            const hy = sampleTerrainHeight(map.index, gx, gz, map.lanes, map.vanX, map.vanZ);
            if (map.hardpoints.some((hp) => Math.hypot(hp.x - gx, hp.z - gz) < 3.6)) continue;
            rockSpots.push({ x: gx, y: hy + 0.28, z: gz, s: 0.95 + ((Math.abs(gx * 7 + gz * 13) % 5) * 0.24) });
          }
        }
      }
      if (rockSpots.length > 0) {
        const rockGeo = new THREE.DodecahedronGeometry(1.42, 0);
        const rockMat = new THREE.MeshStandardMaterial({
          color: map.index <= 4 ? 0x8a5136 : 0x525864,
          flatShading: true,
          roughness: 0.92,
        });
        const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockSpots.length);
        rockInst.castShadow = true;
        rockInst.receiveShadow = true;
        rockSpots.forEach((rs, idx) => {
          this.dummy.position.set(rs.x, rs.y, rs.z);
          this.dummy.rotation.set(idx * 0.7, idx * 1.1, idx * 0.4);
          this.dummy.scale.set(rs.s * 1.45, rs.s * 0.78, rs.s * 1.1);
          this.dummy.updateMatrix();
          rockInst.setMatrixAt(idx, this.dummy.matrix);
        });
        rockInst.instanceMatrix.needsUpdate = true;
        this.envGroup.add(rockInst);
      }
    }

    // 5. POST-APOCALYPTIC STORYTELLING PROPS (Wrecked Cars, Burning Fire Drums + Warm Firelights, Regional Landmarks!)
    this.buildRegionalLandmarks(map);

    // 6. DOWNTOWN LOS ANGELES SKYLINE (Map 9 & Map 10)
    if (map.index >= 8) {
      this.buildLosAngelesSkyline(map.index === 9);
    }

    // 7. MAP 10: ARCHITECTURAL 6TH STREET VIADUCT + ARMORED LA SAFE CITY BLAST GATES!
    if (map.index === 9) {
      const concretePbr = getConcretePbr();
      const archMat = new THREE.MeshStandardMaterial({
        map: concretePbr.map,
        normalMap: concretePbr.normalMap,
        color: 0xc2cbd6,
        roughness: 0.58,
        metalness: 0.14,
      });
      const cableMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.8, roughness: 0.3 });
      const glowTrimMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
      const lampBulbMat = new THREE.MeshBasicMaterial({ color: 0xffe4a0 });

      // Concrete roadway jersey barriers lining both sides of the Viaduct
      for (const bz of [-9.0, 9.0]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(70, 1.05, 0.55), archMat);
        wall.position.set(-1, 0.52, bz);
        wall.castShadow = true;
        this.envGroup.add(wall);
      }

      // Paired parabolic concrete Ribbon-of-Light arches with vertical suspender cables & warm streetlights!
      for (const ax of [-18, 2, 20]) {
        for (const az of [-9.4, 9.4]) {
          const arch = new THREE.Mesh(new THREE.TorusGeometry(6.8, 0.52, 8, 28, Math.PI), archMat);
          arch.position.set(ax, 0.35, az);
          arch.castShadow = true;
          this.envGroup.add(arch);

          // Crisp thin LED under-arch illumination strip
          const strip = new THREE.Mesh(new THREE.TorusGeometry(6.35, 0.08, 6, 28, Math.PI), glowTrimMat);
          strip.position.set(ax, 0.35, az);
          this.envGroup.add(strip);

          // Vertical steel suspender cables from arch down to deck
          for (let s = -4; s <= 4; s += 2) {
            const h = Math.sqrt(Math.max(0.5, 6.4 * 6.4 - s * s));
            const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, h, 5), cableMat);
            rod.position.set(ax + s, 0.35 + h * 0.5, az);
            this.envGroup.add(rod);
          }

          // Warm amber bridge streetlights
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 4.6, 6), cableMat);
          pole.position.set(ax - 7.8, 2.3, az * 0.94);
          const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), lampBulbMat);
          bulb.position.set(ax - 7.8, 4.6, az * 0.94);
          this.envGroup.add(pole, bulb);
        }
      }

      // Detailed Reinforced Steel Blast Gate Bunker + Opening Armored Doors at (+32, 0)
      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.8, 21), archMat);
      frame.position.set(32, 9.7, 0);
      this.envGroup.add(frame);
      for (const tz of [-10.2, 10.2]) {
        const tower = new THREE.Mesh(new THREE.BoxGeometry(3.4, 11.2, 3.2), archMat);
        tower.position.set(32, 5.6, tz);
        tower.castShadow = true;
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 8), new THREE.MeshBasicMaterial({ color: 0x00f5ff }));
        beacon.position.set(32, 11.6, tz);
        this.envGroup.add(tower, beacon);
      }
      this.gateLeft = createDetailedBlastGateDoor(true);
      this.gateLeft.position.set(32, 0, -4.3);
      this.gateRight = createDetailedBlastGateDoor(false);
      this.gateRight.position.set(32, 0, 4.3);
      this.envGroup.add(this.gateLeft, this.gateRight);
    }

    // 8. SLEEK TACTICAL CORNER-BRACKET HARDPOINT PADS (Zero ugly opaque blue discs!)
    const pedMat = new THREE.MeshStandardMaterial({ color: 0x2a313c, roughness: 0.85 });
    const vanGroundY = sampleTerrainHeight(map.index, map.vanX, map.vanZ, map.lanes, map.vanX, map.vanZ);
    for (const hp of map.hardpoints) {
      const hy = hp.tier === 0 ? vanGroundY + 2.66 : sampleTerrainHeight(map.index, hp.x, hp.z, map.lanes, map.vanX, map.vanZ);
      const bonus = getHardpointElevationBonus(map.index, hp.x, hp.z, map.lanes, map.vanX, map.vanZ) + (hp.rangeBonus || 0);
      const isHigh = hp.tier > 0 && bonus >= 0.08;

      if (hp.tier > 0 && hy > 0.35) {
        const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.52, 2.2, 8), pedMat);
        ped.position.set(hp.x, hy - 0.88, hp.z);
        this.envGroup.add(ped);
      }

      const padGroup = createTacticalHardpointPad(hp.tier, isHigh);
      padGroup.position.set(hp.x, hp.tier === 0 ? hy : hy + 0.24, hp.z);
      padGroup.traverse((obj) => { obj.userData = { hardpointId: hp.id }; });
      this.envGroup.add(padGroup);
      this.hardpointGroups.set(hp.id, padGroup);
    }

    // 9. Map 8 Explosive Fuel Barrels (bright crimson industrial hazard drums)
    const barrelMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0x991b1b,
      emissiveIntensity: 0.55,
      roughness: 0.45,
      metalness: 0.4,
    });
    for (const b of map.barrels) {
      const by = sampleTerrainHeight(map.index, b.x, b.z, map.lanes, map.vanX, map.vanZ);
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.88, 1.75, 14), barrelMat);
      mesh.position.set(b.x, by + 0.9, b.z);
      mesh.castShadow = true;
      mesh.userData = { barrelId: b.id };
      this.envGroup.add(mesh);
      this.barrelMeshes.set(b.id, mesh);
    }

    this.vanRig.group.position.set(map.vanX, vanGroundY, map.vanZ);
    this.camTarget.set(map.vanX * 0.4, vanGroundY, map.vanZ);
    this.smoothTarget.copy(this.camTarget);
  }

  private buildRibbonGeometry(
    curve: THREE.CatmullRomCurve3, width: number, segments: number, fixedY: number
  ): THREE.BufferGeometry {
    const verts: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const half = width * 0.5;
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const p = curve.getPoint(t);
      const tan = curve.getTangent(t);
      const nx = -tan.z;
      const nz = tan.x;
      const nl = Math.hypot(nx, nz) || 1;
      const sx = (nx / nl) * half;
      const sz = (nz / nl) * half;
      verts.push(p.x - sx, fixedY, p.z - sz, p.x + sx, fixedY, p.z + sz);
      uvs.push(t, 0, t, 1);
      if (i < segments) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  private buildTerrainRibbonGeometry(
    curve: THREE.CatmullRomCurve3, width: number, segments: number, map: MapSpec
  ): THREE.BufferGeometry {
    const verts: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const half = width * 0.5;
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const p = curve.getPoint(t);
      const tan = curve.getTangent(t);
      const nx = -tan.z;
      const nz = tan.x;
      const nl = Math.hypot(nx, nz) || 1;
      const sx = (nx / nl) * half;
      const sz = (nz / nl) * half;
      const yL = sampleTerrainHeight(map.index, p.x - sx, p.z - sz, map.lanes, map.vanX, map.vanZ) + 0.1;
      const yR = sampleTerrainHeight(map.index, p.x + sx, p.z + sz, map.lanes, map.vanX, map.vanZ) + 0.1;
      verts.push(p.x - sx, yL, p.z - sz, p.x + sx, yR, p.z + sz);
      uvs.push(t, 0, t, 1);
      if (i < segments) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  private addPineTree(x: number, y: number, z: number, scale = 1.0): void {
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18 * scale, 0.28 * scale, 1.5 * scale, 6),
      new THREE.MeshStandardMaterial({ color: 0x4b3621, roughness: 0.92 })
    );
    trunk.position.set(x, y + 0.75 * scale, z);
    const c1 = new THREE.Mesh(
      new THREE.ConeGeometry(1.35 * scale, 2.7 * scale, 7),
      new THREE.MeshStandardMaterial({ color: 0x1b4531, roughness: 0.86 })
    );
    c1.position.set(x, y + 2.1 * scale, z);
    c1.castShadow = true;
    const c2 = new THREE.Mesh(
      new THREE.ConeGeometry(0.98 * scale, 2.2 * scale, 7),
      new THREE.MeshStandardMaterial({ color: 0x245e42, roughness: 0.84 })
    );
    c2.position.set(x, y + 3.4 * scale, z);
    c2.castShadow = true;
    this.envGroup.add(trunk, c1, c2);
  }

  private addPalmTree(x: number, y: number, z: number, scale = 1.0): void {
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14 * scale, 0.24 * scale, 4.8 * scale, 6),
      new THREE.MeshStandardMaterial({ color: 0x6b4f3a, roughness: 0.9 })
    );
    trunk.position.set(x, y + 2.4 * scale, z);
    trunk.rotation.z = 0.09;
    trunk.castShadow = true;
    const crown = new THREE.Mesh(
      new THREE.ConeGeometry(1.75 * scale, 1.15 * scale, 7),
      new THREE.MeshStandardMaterial({ color: 0x2d6e35, roughness: 0.76 })
    );
    crown.position.set(x - 0.22 * scale, y + 4.9 * scale, z);
    this.envGroup.add(trunk, crown);
  }

  private buildRegionalLandmarks(map: MapSpec): void {
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.5 });
    const concretePbr = getConcretePbr();
    const concreteMat = new THREE.MeshStandardMaterial({
      map: concretePbr.map,
      normalMap: concretePbr.normalMap,
      color: 0x9ca3af,
      roughness: 0.82,
    });
    const isClearOfPads = (x: number, z: number, minPadDist = 4.4) =>
      Math.hypot(x - map.vanX, z - map.vanZ) > 5.4 &&
      !isRiverChannel(map.index, x, z) &&
      !isMountainBlocker(map.index, x, z, map.lanes, map.vanX, map.vanZ) &&
      !map.hardpoints.some((hp) => Math.hypot(hp.x - x, hp.z - z) < minPadDist);

    // Universal post-apocalyptic storytelling props: 2 flickering burning oil barrels with warm firelights + 2 wrecked cars!
    const fireSpots: [number, number][] =
      map.index === 9
        ? [[-10, -7.8], [6, 7.8]]
        : [[-10, -7.5], [9, 6.5]];
    for (const [fx, fz] of fireSpots) {
      if (map.index !== 9 && !isClearOfPads(fx, fz, 3.0)) continue;
      const fy = sampleTerrainHeight(map.index, fx, fz, map.lanes, map.vanX, map.vanZ);
      const barrel = createBurningBarrel();
      barrel.position.set(fx, fy, fz);
      this.envGroup.add(barrel);
      this.fireFlames.push(barrel.children[1]);

      const ptLight = new THREE.PointLight(0xff7b24, 18, 16, 1.8);
      ptLight.position.set(fx, fy + 1.8, fz);
      this.envGroup.add(ptLight);
      this.fireLights.push(ptLight);
    }

    const wreckSpots: [number, number, number, number][] =
      map.index === 9
        ? [[-24, -6.2, 0.35, 0x8b2626], [-15, 6.4, -0.45, 0x3b4d63]]
        : [[-22, 6.5, 0.5, 0x7c2d12], [13, -6.2, -0.7, 0x475569]];
    for (const [wx, wz, rot, col] of wreckSpots) {
      if (map.index !== 9 && !isClearOfPads(wx, wz, 3.4)) continue;
      const wy = sampleTerrainHeight(map.index, wx, wz, map.lanes, map.vanX, map.vanZ);
      const car = createWreckedVehicle(col);
      car.position.set(wx, wy, wz);
      car.rotation.y = rot;
      this.envGroup.add(car);
    }

    if (map.index === 0) {
      const dam = new THREE.Mesh(new THREE.BoxGeometry(16, 6.5, 2.6), concreteMat);
      dam.position.set(28, 1.2, 18);
      dam.rotation.y = -0.45;
      dam.castShadow = true;
      this.envGroup.add(dam);

      for (let i = -3; i <= 2; i++) {
        const lx = i * 10 - 6;
        const lz = -12;
        const ly = sampleTerrainHeight(map.index, lx, lz, map.lanes, map.vanX, map.vanZ);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 4.5, 6), darkMat);
        pole.position.set(lx, ly + 2.25, lz);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffb347 }));
        bulb.position.set(lx, ly + 4.5, lz);
        this.envGroup.add(pole, bulb);
      }
    } else if (map.index === 1) {
      const mirrorMat = new THREE.MeshStandardMaterial({
        map: getSolarPanelTexture(),
        color: 0xe0f2fe,
        metalness: 0.78,
        roughness: 0.16,
      });
      for (const [hx, hz] of [[16, -10], [22, -10], [28, -10], [16, 10], [22, 10], [28, 10], [-22, -15], [-22, 15]]) {
        const hy = sampleTerrainHeight(map.index, hx, hz, map.lanes, map.vanX, map.vanZ);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 1.8, 6), darkMat);
        post.position.set(hx, hy + 0.9, hz);
        const mirror = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 2.1), mirrorMat);
        mirror.position.set(hx, hy + 1.9, hz);
        mirror.rotation.x = 0.25;
        this.envGroup.add(post, mirror);
      }
    } else if (map.index === 2) {
      for (let i = 0; i < 16; i++) {
        const tx = -28 + (i % 8) * 8.2;
        const tz = i < 8 ? -19 - (i % 2) * 2.2 : 18 + (i % 2) * 2.2;
        if (!isClearOfPads(tx, tz, 4.5)) continue;
        this.addPineTree(tx, sampleTerrainHeight(map.index, tx, tz, map.lanes, map.vanX, map.vanZ), tz, 0.9 + (i % 3) * 0.2);
      }
    } else if (map.index === 3 || map.index === 5) {
      for (let i = 0; i < 10; i++) {
        const tx = -26 + i * 6;
        const tz = i % 2 === 0 ? -18 : 18;
        if (!isClearOfPads(tx, tz, 4.5)) continue;
        this.addPineTree(tx, sampleTerrainHeight(map.index, tx, tz, map.lanes, map.vanX, map.vanZ), tz, 0.78);
      }
    } else if (map.index === 4) {
      const ventMat = new THREE.MeshBasicMaterial({ color: 0xff6b00, transparent: true, opacity: 0.75 });
      for (const [vx, vz] of [[18, 12], [-22, -6], [22, -12]]) {
        const vy = sampleTerrainHeight(map.index, vx, vz, map.lanes, map.vanX, map.vanZ);
        const vent = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.5, 16), ventMat);
        vent.rotation.x = -Math.PI / 2;
        vent.position.set(vx, vy + 0.16, vz);
        this.envGroup.add(vent);
      }
    } else if (map.index === 6) {
      const carMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.78 });
      for (const bz of [-7.5, 1.5, 10.5]) {
        const by = sampleTerrainHeight(map.index, -27, bz, map.lanes, map.vanX, map.vanZ);
        const car = new THREE.Mesh(new THREE.BoxGeometry(8.8, 2.7, 2.4), carMat);
        car.position.set(-27, by + 1.35, bz);
        car.castShadow = true;
        this.envGroup.add(car);
      }
      for (let i = 0; i < 10; i++) {
        const tx = -26 + i * 6;
        const tz = i % 2 === 0 ? -20 : 20;
        if (!isClearOfPads(tx, tz, 4.5)) continue;
        this.addPineTree(tx, sampleTerrainHeight(map.index, tx, tz, map.lanes, map.vanX, map.vanZ), tz, 0.92);
      }
    } else if (map.index === 7) {
      const tankMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.68, roughness: 0.36 });
      const pipeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xc2410c, emissiveIntensity: 0.45 });
      for (const [tx, tz] of [[-24, -16], [-12, -17], [18, -15], [-24, -6], [18, 4]]) {
        const ty = sampleTerrainHeight(map.index, tx, tz, map.lanes, map.vanX, map.vanZ);
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 4.4, 14), tankMat);
        tank.position.set(tx, ty + 2.2, tz);
        tank.castShadow = true;
        this.envGroup.add(tank);
      }
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 42, 8), pipeMat);
      pipe.rotation.z = Math.PI / 2;
      pipe.position.set(-4, 1.4, -13);
      this.envGroup.add(pipe);
    } else if (map.index === 8) {
      for (const [px, pz] of [[-26, -15], [-18, -17], [12, -18], [22, -14], [-26, 15], [-16, 18], [16, 16], [24, 14]]) {
        this.addPalmTree(px, sampleTerrainHeight(map.index, px, pz, map.lanes, map.vanX, map.vanZ), pz, 0.98);
      }
    }
  }

  private buildLosAngelesSkyline(isFinale: boolean): void {
    const cit = new THREE.Group();
    const towerTex = getSkyscraperTexture();
    // Obsidian dark architectural glass towers where ONLY lit windows glow (via emissiveMap)!
    const darkTowerMat = new THREE.MeshStandardMaterial({
      color: 0x161f2e,
      map: towerTex,
      emissive: 0xffffff,
      emissiveMap: towerTex,
      emissiveIntensity: 0.95,
      roughness: 0.25,
      metalness: 0.72,
    });
    const warmTowerMat = new THREE.MeshStandardMaterial({
      color: 0x1d2230,
      map: towerTex,
      emissive: 0xffe4b5,
      emissiveMap: towerTex,
      emissiveIntensity: 0.82,
      roughness: 0.28,
      metalness: 0.65,
    });
    const redBeaconMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
    const baseX = isFinale ? 38.5 : 43;
    const layout = [
      { x: 2, z: -18, w: 4.4, d: 4.4, h: 14, crown: false, warm: true },
      { x: 0, z: -11, w: 5.0, d: 4.6, h: 20, crown: false, warm: false },
      { x: 1, z: -4, w: 5.2, d: 5.2, h: 26, crown: true, warm: false }, // US Bank Tower!
      { x: 0, z: 3, w: 4.6, d: 4.8, h: 22, crown: false, warm: true }, // Wilshire Grand + spire
      { x: 2, z: 10, w: 4.8, d: 4.5, h: 17, crown: false, warm: false },
      { x: 1, z: 17, w: 4.2, d: 4.2, h: 12, crown: false, warm: true },
    ];
    for (const b of layout) {
      const mat = b.warm ? warmTowerMat : darkTowerMat;
      const tw = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), mat);
      tw.position.set(baseX + b.x, b.h * 0.5 - 2.6, b.z);
      cit.add(tw);
      // Rooftop architectural penthouse setback + red aviation beacon
      const roof = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.68, 1.8, b.d * 0.68), mat);
      roof.position.set(baseX + b.x, b.h - 1.7, b.z);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), redBeaconMat);
      beacon.position.set(baseX + b.x, b.h - 0.6, b.z);
      cit.add(roof, beacon);

      if (b.crown) {
        const tier = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 2.5, 4.0, 12), mat);
        tier.position.set(baseX + b.x, b.h - 0.5, b.z);
        const halo = new THREE.Mesh(
          new THREE.TorusGeometry(2.05, 0.14, 6, 20),
          new THREE.MeshBasicMaterial({ color: 0x00f5ff })
        );
        halo.rotation.x = Math.PI / 2;
        halo.position.set(baseX + b.x, b.h + 1.3, b.z);
        cit.add(tier, halo);
      }
      if (b.z === 3) {
        const spire = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.22, 8.2, 6),
          new THREE.MeshBasicMaterial({ color: 0xe2e8f0 })
        );
        spire.position.set(baseX + b.x, b.h + 2.0, b.z);
        cit.add(spire);
      }
    }
    this.envGroup.add(cit);
  }

  public setSelectedHardpoint(hpId: number | null, range = 0): void {
    if (hpId === null) {
      this.rangeRing.visible = false;
      return;
    }
    const pad = this.hardpointGroups.get(hpId);
    if (!pad) return;
    this.rangeRing.position.set(pad.position.x, pad.position.y + 0.16, pad.position.z);
    if (range > 0) {
      this.rangeRing.scale.set(range, 1, range);
      this.rangeRing.visible = true;
    } else {
      this.rangeRing.visible = false;
    }
  }

  public setAimReticle(x: number, z: number, radius: number, colorHex: number, visible: boolean): void {
    this.aimReticle.visible = visible;
    if (!visible) return;
    const map = MAP_SPECS[this.builtMapIdx] || MAP_SPECS[0];
    const y = sampleTerrainHeight(map.index, x, z, map.lanes, map.vanX, map.vanZ);
    this.aimReticle.position.set(x, y + 0.22, z);
    this.aimReticle.scale.set(radius, 1, radius);
    (this.aimReticle.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
  }

  public raycastClick(clientX: number, clientY: number): { hardpointId?: number; barrelId?: number; worldPoint?: THREE.Vector3 } {
    this.pointerNdc.x = (clientX / window.innerWidth) * 2 - 1;
    this.pointerNdc.y = -(clientY / window.innerHeight) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    const barrels = Array.from(this.barrelMeshes.values()).filter((m) => m.visible);
    const bHits = this.raycaster.intersectObjects(barrels, false);
    if (bHits.length > 0) return { barrelId: bHits[0].object.userData.barrelId };

    const pads = Array.from(this.hardpointGroups.values());
    const pHits = this.raycaster.intersectObjects(pads, true);
    if (pHits.length > 0) {
      const id = pHits[0].object.userData?.hardpointId;
      if (id !== undefined) return { hardpointId: id };
    }

    let pt: THREE.Vector3 | null = null;
    if (this.terrainMesh) {
      const tHits = this.raycaster.intersectObject(this.terrainMesh, false);
      if (tHits.length > 0) pt = tHits[0].point.clone();
    }
    if (!pt) {
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      const fallback = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(plane, fallback)) pt = fallback;
    }

    if (pt) {
      for (const [bId, mesh] of this.barrelMeshes.entries()) {
        if (mesh.visible && Math.hypot(pt.x - mesh.position.x, pt.z - mesh.position.z) <= 2.4) {
          return { barrelId: bId };
        }
      }
      for (const [hpId, grp] of this.hardpointGroups.entries()) {
        if (Math.hypot(pt.x - grp.position.x, pt.z - grp.position.z) <= 2.0) {
          return { hardpointId: hpId };
        }
      }
      return { worldPoint: pt };
    }
    return {};
  }

  public raycastGround(clientX: number, clientY: number): THREE.Vector3 | null {
    this.pointerNdc.x = (clientX / window.innerWidth) * 2 - 1;
    this.pointerNdc.y = -(clientY / window.innerHeight) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    if (this.terrainMesh) {
      const hits = this.raycaster.intersectObject(this.terrainMesh, false);
      if (hits.length > 0) return hits[0].point.clone();
    }
    const pt = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), pt) ? pt : null;
  }

  public panCamera(dx: number, dz: number): void {
    const cos = Math.cos(this.smoothYaw);
    const sin = Math.sin(this.smoothYaw);
    this.camTarget.x = Math.max(-28, Math.min(28, this.camTarget.x + dx * cos - dz * sin));
    this.camTarget.z = Math.max(-18, Math.min(18, this.camTarget.z + dx * sin + dz * cos));
  }

  public updateCameraPosition(dt: number): void {
    this.camShake = Math.max(0, this.camShake - dt * 2.8);
    const lerp = Math.min(1, dt * 8.5);
    const targetDist = this.isOverview ? 64 : this.camDist;
    this.smoothYaw += (this.camYaw - this.smoothYaw) * lerp;
    this.smoothDist += (targetDist - this.smoothDist) * lerp;
    this.smoothTarget.lerp(this.camTarget, lerp);

    const pitch = THREE.MathUtils.degToRad(this.isOverview ? 58 : 40);
    const ox = Math.sin(this.smoothYaw) * Math.cos(pitch) * this.smoothDist;
    const oy = Math.sin(pitch) * this.smoothDist;
    const oz = Math.cos(this.smoothYaw) * Math.cos(pitch) * this.smoothDist;
    const sx = (Math.random() - 0.5) * this.camShake;
    const sz = (Math.random() - 0.5) * this.camShake;
    this.camera.position.set(this.smoothTarget.x + ox + sx, this.smoothTarget.y + oy, this.smoothTarget.z + oz + sz);
    this.camera.lookAt(this.smoothTarget);
    this.skyDome.position.copy(this.camera.position);
  }

  public render(bridge: WasmBridge, dt: number): void {
    this.animTime += dt;
    const h = bridge.hudSnapshot;
    const gState = h[0];
    const phaseNorm = h[1];
    const mapIdx = h[14] | 0;
    const brownout = h[12] > 0.5;
    const minerMode = h[26] | 0;
    const bossPhase = h[20] | 0;
    const overdriveOn = h[45] > 0.5;
    const manualYaw = h[50];
    const map = MAP_SPECS[mapIdx] || MAP_SPECS[0];

    if (mapIdx !== this.builtMapIdx) this.buildMapEnvironment(map);

    // River current UV animation
    if (this.riverWaterTex) {
      this.riverWaterTex.offset.x = (this.animTime * 0.16) % 1;
      if (this.riverNormalTex) this.riverNormalTex.offset.x = (this.animTime * 0.22) % 1;
    }

    // Flickering burning barrel flames & warm firelights
    for (let i = 0; i < this.fireFlames.length; i++) {
      const flick = 0.85 + Math.sin(this.animTime * 19 + i * 2.3) * 0.22;
      this.fireFlames[i].scale.set(flick, 0.85 + Math.cos(this.animTime * 23 + i) * 0.3, flick);
      if (this.fireLights[i]) this.fireLights[i].intensity = (gState === GS_DAY ? 7 : 26) * flick;
    }

    // Dynamic Muzzle/Explosion Flash PointLight decay
    if (this.flashLife > 0) {
      this.flashLife = Math.max(0, this.flashLife - dt);
      this.flashLight.intensity *= 0.8;
    } else {
      this.flashLight.intensity = 0;
    }

    // Sky Dome + Dynamic Golden-Hour Day / Atmospheric Spotlight Night Lighting
    const isNight = gState !== GS_DAY;
    if (isNight !== this.skyIsNight) {
      this.skyIsNight = isNight;
      this.skyMat.map = getSkyDomeTexture(isNight);
      this.skyMat.needsUpdate = true;
    }

    const bgColor = this.scene.background as THREE.Color;
    const fog = this.scene.fog as THREE.FogExp2;
    if (!isNight) {
      const sunAngle = phaseNorm * Math.PI;
      this.sunLight.position.set(Math.cos(sunAngle) * 38, Math.max(14, Math.sin(sunAngle) * 48), 22);
      this.sunLight.intensity = 2.1 + Math.sin(sunAngle) * 1.1;
      this.sunLight.color.setHex(phaseNorm > 0.78 ? 0xff9f59 : 0xfff2d6);
      this.hemiLight.intensity = 1.25;
      this.moonLight.intensity = 0.35;
      this.vanSpotLight.intensity = 0;
      this.vanRig.solarPivot.rotation.z = Math.cos(sunAngle) * 0.25;
      bgColor.setHex(0x638ab0);
      fog.color.setHex(map.index <= 1 ? 0xc29973 : 0x6b8dab);
      fog.density = map.index === 3 ? 0.0085 : 0.0038;
    } else {
      this.sunLight.intensity = 0.72;
      this.sunLight.color.setHex(0x88b4ff);
      this.hemiLight.intensity = brownout ? 0.45 : 0.78;
      this.moonLight.intensity = 0.95;
      this.vanSpotLight.intensity = brownout ? 18 : 65 * h[27];
      this.vanRig.solarPivot.rotation.z = 0;
      bgColor.setHex(brownout ? 0x070a12 : 0x0d172b);
      fog.color.setHex(brownout ? 0x090d16 : map.index === 3 ? 0x102420 : 0x111c33);
      fog.density = map.index === 3 ? 0.0105 : 0.0056;
    }

    // RV Headlights, Roof Sniper Turret & ASIC LEDs
    for (const g of this.vanRig.headlightGlows) g.visible = isNight && !brownout;
    this.vanRig.roofSniperHead.rotation.y = manualYaw;
    this.vanRig.asicLedMat.color.setHex(
      overdriveOn ? 0xfbbf24 : minerMode === 0 ? 0x334155 : minerMode === 1 ? 0x10b981 : minerMode === 2 ? 0xf59e0b : 0xef4444
    );

    const vanGroundY = sampleTerrainHeight(map.index, map.vanX, map.vanZ, map.lanes, map.vanX, map.vanZ);
    if (gState === GS_ROADTRIP) {
      const rx = -16 + phaseNorm * 32;
      const ry = sampleTerrainHeight(map.index, rx, 0, map.lanes, map.vanX, map.vanZ);
      this.vanRig.group.position.set(rx, ry + Math.abs(Math.sin(phaseNorm * 40)) * 0.08, 0);
      this.camera.position.set(rx - 14, ry + 7.5, 13.5);
      this.camera.lookAt(rx + 9, ry + 1.5, 0);
      this.skyDome.position.copy(this.camera.position);
    } else {
      this.vanRig.group.position.set(map.vanX, vanGroundY, map.vanZ);
      this.vanSpotLight.position.set(map.vanX + 3.8, vanGroundY + 2.4, map.vanZ);
      this.vanSpotTarget.position.set(map.vanX + 18, vanGroundY, map.vanZ);
      this.updateCameraPosition(dt);
    }

    // Map 10 LA Safe City Armored Blast Gates opening smoothly
    if (this.gateLeft && this.gateRight) {
      const targetZ = bossPhase >= 3 || gState === GS_VICTORY ? 10.6 : 4.3;
      this.gateLeft.position.z += (-targetZ - this.gateLeft.position.z) * dt * 1.5;
      this.gateRight.position.z += (targetZ - this.gateRight.position.z) * dt * 1.5;
    }

    // Fuel Barrels visibility
    for (const b of bridge.world.barrels) {
      const bm = this.barrelMeshes.get(b.id);
      if (bm) bm.visible = b.alive;
    }

    // Sync Deployed Road Defenses (Barbed-Wire Barricades & Landmines!)
    const activeRd = new Set<number>();
    for (const rd of bridge.world.roadDefenses) {
      if (!rd.alive) continue;
      activeRd.add(rd.id);
      let g = this.roadDefenseMeshes.get(rd.id);
      if (!g) {
        g = rd.kind === 0 ? createBarbedWireBarricade() : createLandmineMesh();
        g.position.set(rd.x, rd.y, rd.z);
        g.rotation.y = rd.rotY;
        this.scene.add(g);
        this.roadDefenseMeshes.set(rd.id, g);
      }
    }
    for (const [id, g] of this.roadDefenseMeshes.entries()) {
      if (!activeRd.has(id)) {
        this.scene.remove(g);
        this.roadDefenseMeshes.delete(id);
      }
    }

    // Sync Military Turrets (cleanly scaled on chassis roof vs full scale on terrain!)
    const activeIds = new Set<number>();
    const tCount = bridge.activeTurretCount();
    const tBuf = bridge.turretTransforms;
    const tMeta = bridge.turretMeta;
    for (let i = 0; i < tCount; i++) {
      const fb = i * TURRET_F32_STRIDE;
      const ub = i * TURRET_U32_STRIDE;
      const packed = tMeta[ub];
      const hpId = packed & 0xff;
      const kind = (packed >> 8) & 0xff;
      const tier = (packed >> 16) & 0xf;
      const branch = (packed >> 20) & 0xf;
      const hpDef = map.hardpoints.find((x) => x.id === hpId);
      const hpTier = hpDef ? hpDef.tier : 1;
      activeIds.add(hpId);

      // Hide raw ground bracket once a turret occupies the hardpoint
      const padG = this.hardpointGroups.get(hpId);
      if (padG) padG.scale.setScalar(0.65);

      let vis = this.turretVisuals.get(hpId);
      if (!vis || vis.kind !== kind || vis.tier !== tier || vis.branch !== branch) {
        if (vis) this.scene.remove(vis.group);
        const built = createMilitaryTurret(kind, tier, branch);
        if (hpTier === 0) built.group.scale.setScalar(0.64);
        vis = { ...built, kind, tier, branch, hpTier, range: tBuf[fb + 6], hpId };
        this.scene.add(vis.group);
        this.turretVisuals.set(hpId, vis);
      }
      const recoil = tBuf[fb + 5];
      vis.group.position.set(tBuf[fb + 0], tBuf[fb + 1], tBuf[fb + 2]);
      vis.head.rotation.y = tBuf[fb + 3];
      vis.head.position.z = -recoil * 0.14;
      if (vis.barrelSpin && tBuf[fb + 7] > 0.05) {
        vis.barrelSpin.rotation.z += dt * (12 + tBuf[fb + 7] * 18);
      }
      if (vis.lightPool) vis.lightPool.visible = isNight && !brownout;
    }
    for (const [id, vis] of this.turretVisuals.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(vis.group);
        this.turretVisuals.delete(id);
        const padG = this.hardpointGroups.get(id);
        if (padG) padG.scale.setScalar(1.0);
      }
    }

    // Sync Terrain-Draped Neon Power Cables
    const cCount = bridge.activeCableCount();
    const cBuf = bridge.cableSegments;
    while (this.cableChains.length < cCount) {
      const segs: THREE.Mesh[] = [];
      const mat = new THREE.MeshBasicMaterial({ color: 0x00f0ff });
      const geo = new THREE.CylinderGeometry(0.085, 0.085, 1.0, 5);
      for (let s = 0; s < CABLE_SEGMENTS; s++) {
        const m = new THREE.Mesh(geo, mat);
        this.scene.add(m);
        segs.push(m);
      }
      this.cableChains.push({ segs });
    }
    for (let i = 0; i < this.cableChains.length; i++) {
      const ch = this.cableChains[i];
      if (i >= cCount) {
        for (const s of ch.segs) s.visible = false;
        continue;
      }
      const cb = i * CABLE_F32_STRIDE;
      const sx = cBuf[cb + 0];
      const sz = cBuf[cb + 1];
      const ex = cBuf[cb + 2];
      const ez = cBuf[cb + 3];
      const cState = cBuf[cb + 6] | 0;
      const mat = ch.segs[0].material as THREE.MeshBasicMaterial;
      mat.color.setHex(
        overdriveOn ? 0xfbbf24 : cState === CS_SEVERED ? 0xef4444 : cState === CS_EMP_ARC ? 0xa855f7 : cState === CS_STRAINED ? 0xffaa00 : 0x00f0ff
      );
      for (let s = 0; s < CABLE_SEGMENTS; s++) {
        const t0 = s / CABLE_SEGMENTS;
        const t1 = (s + 1) / CABLE_SEGMENTS;
        const x0 = sx + (ex - sx) * t0;
        const z0 = sz + (ez - sz) * t0;
        const x1 = sx + (ex - sx) * t1;
        const z1 = sz + (ez - sz) * t1;
        const y0 = sampleTerrainHeight(map.index, x0, z0, map.lanes, map.vanX, map.vanZ) + 0.2;
        const y1 = sampleTerrainHeight(map.index, x1, z1, map.lanes, map.vanX, map.vanZ) + 0.2;
        const dx = x1 - x0;
        const dy = y1 - y0;
        const dz = z1 - z0;
        const len = Math.max(0.05, Math.hypot(dx, dy, dz));
        const seg = ch.segs[s];
        seg.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5);
        seg.scale.set(1, len, 1);
        seg.quaternion.setFromUnitVectors(this.upVec, this.tmpVec2.set(dx / len, dy / len, dz / len));
        seg.visible = true;
      }
    }

    // Sync 4-Part Articulated Instanced Zombies + Elite Aura + Boss Behemoth
    const zCount = bridge.activeZombieCount();
    const zBuf = bridge.zombieTransforms;
    const zMeta = bridge.zombieMeta;
    let instIdx = 0;
    let bossVisible = false;
    let eliteVisible = false;
    for (let i = 0; i < zCount; i++) {
      const fb = i * ZOMBIE_F32_STRIDE;
      const ub = i * ZOMBIE_U32_STRIDE;
      const arch = (zMeta[ub] >> 16) & 0xff;
      const status = zMeta[ub + 1];
      const zx = zBuf[fb + 0];
      const zy = zBuf[fb + 1];
      const zz = zBuf[fb + 2];
      const yaw = zBuf[fb + 3];
      const sc = zBuf[fb + 4] * (status & ZS_STEALTHED ? 0.82 : 1.0);
      const wp = zBuf[fb + 6];

      if (arch === 8) {
        bossVisible = true;
        this.bossGroup.position.set(zx, zy + Math.abs(Math.sin(wp)) * 0.28, zz);
        this.bossGroup.rotation.y = yaw;
        this.bossVentMat.color.setHex(bossPhase >= 3 ? 0xff003c : bossPhase === 2 ? 0xfbbf24 : 0x38bdf8);
        continue;
      }

      if (status & ZS_ELITE) {
        eliteVisible = true;
        this.eliteHalo.position.set(zx, zy + 0.2, zz);
        const pulse = 1.0 + Math.sin(this.animTime * 8) * 0.14;
        this.eliteHalo.scale.set(pulse, 1, pulse);
      }

      const spec = ZOMBIE_SPECS[arch] || ZOMBIE_SPECS[0];
      const bob = Math.abs(Math.sin(wp)) * 0.16;
      const sway = Math.sin(wp) * 0.14;

      // Legs
      this.dummy.position.set(zx, zy + bob * 0.4, zz);
      this.dummy.rotation.set(Math.sin(wp) * 0.22, yaw, 0);
      this.dummy.scale.setScalar(sc);
      this.dummy.updateMatrix();
      this.zombieLegsInst.setMatrixAt(instIdx, this.dummy.matrix);

      // Hunched Torso + Head
      this.dummy.position.set(zx, zy + bob, zz);
      this.dummy.rotation.set(0.18, yaw, sway);
      this.dummy.scale.setScalar(sc);
      this.dummy.updateMatrix();
      this.zombieTorsoInst.setMatrixAt(instIdx, this.dummy.matrix);
      this.zombieHeadInst.setMatrixAt(instIdx, this.dummy.matrix);

      // Reaching swaying zombie arms!
      this.dummy.rotation.set(0.12 + Math.cos(wp) * 0.18, yaw, -sway * 1.2);
      this.dummy.updateMatrix();
      this.zombieArmsInst.setMatrixAt(instIdx, this.dummy.matrix);

      // Colors with status tints & white hit-flash
      this.tmpColor.set(spec.color);
      if (zBuf[fb + 7] > 0.2) this.tmpColor.setHex(0xffffff);
      else if (status & ZS_STUNNED) this.tmpColor.setHex(0xfde047);
      else if (status & ZS_SLOWED) this.tmpColor.setHex(0x38bdf8);
      else if (status & ZS_BURNING) this.tmpColor.setHex(0xf97316);
      else if (status & ZS_UV_MARKED) this.tmpColor.setHex(0xc084fc);
      this.zombieTorsoInst.setColorAt(instIdx, this.tmpColor);
      this.zombieArmsInst.setColorAt(instIdx, this.tmpColor);

      this.tmpColor.setHex(0x282d38);
      this.zombieLegsInst.setColorAt(instIdx, this.tmpColor);

      this.tmpColor.set(status & ZS_ELITE ? '#ff2a6d' : spec.accent);
      if (zBuf[fb + 7] > 0.2) this.tmpColor.setHex(0xffffff);
      this.zombieHeadInst.setColorAt(instIdx, this.tmpColor);
      instIdx++;
    }
    this.zombieLegsInst.count = instIdx;
    this.zombieTorsoInst.count = instIdx;
    this.zombieArmsInst.count = instIdx;
    this.zombieHeadInst.count = instIdx;
    this.zombieLegsInst.instanceMatrix.needsUpdate = true;
    this.zombieTorsoInst.instanceMatrix.needsUpdate = true;
    this.zombieArmsInst.instanceMatrix.needsUpdate = true;
    this.zombieHeadInst.instanceMatrix.needsUpdate = true;
    if (this.zombieLegsInst.instanceColor) this.zombieLegsInst.instanceColor.needsUpdate = true;
    if (this.zombieTorsoInst.instanceColor) this.zombieTorsoInst.instanceColor.needsUpdate = true;
    if (this.zombieArmsInst.instanceColor) this.zombieArmsInst.instanceColor.needsUpdate = true;
    if (this.zombieHeadInst.instanceColor) this.zombieHeadInst.instanceColor.needsUpdate = true;
    this.bossGroup.visible = bossVisible;
    this.eliteHalo.visible = eliteVisible;

    // Sync Oriented Bullet Tracer Streaks!
    const pCount = bridge.activeProjectileCount();
    const pBuf = bridge.projectileTransforms;
    for (let i = 0; i < pCount; i++) {
      const fb = i * PROJ_F32_STRIDE;
      const px = pBuf[fb + 0];
      const py = pBuf[fb + 1];
      const pz = pBuf[fb + 2];
      const vx = pBuf[fb + 3];
      const vy = pBuf[fb + 4];
      const vz = pBuf[fb + 5];
      const kind = pBuf[fb + 6];
      this.dummy.position.set(px, py, pz);
      this.dummy.lookAt(px + vx, py + vy, pz + vz);
      if (kind === 2 || kind === 3) this.dummy.scale.set(2.4, 2.4, 0.75);
      else this.dummy.scale.set(1.0, 1.0, overdriveOn ? 1.55 : 1.0);
      this.dummy.updateMatrix();
      this.projInst.setMatrixAt(i, this.dummy.matrix);
      this.tmpColor.setHex(
        overdriveOn && kind <= 1 ? 0xffdf4d : kind === 4 ? 0x4ade80 : kind === 3 ? 0x38bdf8 : kind === 2 ? 0xff7b1c : 0xffec8b
      );
      this.projInst.setColorAt(i, this.tmpColor);
    }
    this.projInst.count = pCount;
    this.projInst.instanceMatrix.needsUpdate = true;
    if (this.projInst.instanceColor) this.projInst.instanceColor.needsUpdate = true;

    // Sync Drones
    const dCount = bridge.activeDroneCount();
    const dBuf = bridge.droneTransforms;
    for (let i = 0; i < this.droneMeshes.length; i++) {
      const dm = this.droneMeshes[i];
      if (i >= dCount) { dm.visible = false; continue; }
      const fb = i * DRONE_F32_STRIDE;
      dm.position.set(dBuf[fb + 0], dBuf[fb + 1], dBuf[fb + 2]);
      dm.rotation.y = dBuf[fb + 3];
      dm.visible = true;
    }

    // Animate Drifting Atmospheric Dust / Night Embers
    for (let i = 0; i < MAX_AMBIENT_EMBERS; i++) {
      const bx = this.emberSeeds[i * 3 + 0];
      const by = this.emberSeeds[i * 3 + 1];
      const bz = this.emberSeeds[i * 3 + 2];
      const ex = ((bx + this.animTime * 1.4 + 38) % 76) - 38;
      const ey = ((by + this.animTime * (isNight ? 0.55 : 0.15)) % 9.5) + 0.5;
      this.dummy.position.set(ex, ey, bz + Math.sin(this.animTime + i) * 0.8);
      this.dummy.rotation.set(this.animTime, i, 0);
      this.dummy.scale.setScalar(isNight ? 1.15 : 0.65);
      this.dummy.updateMatrix();
      this.emberInst.setMatrixAt(i, this.dummy.matrix);
    }
    this.emberInst.instanceMatrix.needsUpdate = true;

    // Drain Ephemeral FX Events -> Fireballs, Jagged Lightning, Sniper Beams, Blood Decals, Flash Lights!
    const fxCount = bridge.fxEventCount();
    const fxBuf = bridge.fxEvents;
    for (let i = 0; i < fxCount; i++) {
      const fb = i * FX_F32_STRIDE;
      const type = fxBuf[fb] | 0;
      const x = fxBuf[fb + 1];
      const y = fxBuf[fb + 2];
      const z = fxBuf[fb + 3];
      const ax = fxBuf[fb + 4];
      const ay = fxBuf[fb + 5];
      const az = fxBuf[fb + 6];
      this.onFxEvent?.(type, x, y, z, ax);

      if (type === FX_MUZZLE) {
        this.spawnParticles(x, y, z, 3, 0xffd166, 4.5, 0.55, 6.0, 0.14);
        this.triggerFlash(x, y, z, 0xffb347, 16);
      } else if (type === FX_EXPLOSION || type === FX_BARREL_BLAST || type === FX_MINE_BLAST || type === FX_EMP_ROAR) {
        const isEmp = type === FX_EMP_ROAR;
        const col = isEmp ? 0x00f5ff : 0xff7b1c;
        this.spawnRing(x, y, z, Math.max(2.4, ay), col);
        this.spawnParticles(x, y + 0.4, z, isEmp ? 18 : 26, isEmp ? 0x38bdf8 : 0xff6b1c, isEmp ? 8.5 : 10.5, 1.45, 7.5, 0.55);
        this.spawnParticles(x, y + 0.6, z, 10, 0x262626, 4.0, 2.0, -2.5, 0.72); // rising smoke!
        this.placeDecal(x, y, z, Math.min(6.5, ay * 0.9), 0x111111, 0.72);
        this.triggerFlash(x, y + 0.6, z, col, type === FX_BARREL_BLAST || type === FX_MINE_BLAST ? 68 : 34);
        this.camShake = Math.max(this.camShake, type === FX_BARREL_BLAST || type === FX_MINE_BLAST ? 1.1 : 0.48);
      } else if (type === FX_TESLA_ARC) {
        this.spawnJaggedLightning(x, y, z, ax, ay, az, 0x7dd3fc);
        this.spawnParticles(ax, ay, az, 4, 0x38bdf8, 5.0, 0.6, 5.0, 0.22);
      } else if (type === FX_LASER_BEAM) {
        this.spawnThickBeam(x, y, z, ax, ay, az, 0x00f5ff, 0.11, 0.1);
        this.spawnParticles(ax, ay, az, 2, 0x00f5ff, 3.5, 0.5, 4.0, 0.16);
      } else if (type === FX_SNIPER_SHOT) {
        this.spawnThickBeam(x, y, z, ax, ay, az, overdriveOn ? 0xfbbf24 : 0xff3b30, 0.15, 0.22);
        this.spawnParticles(ax, ay, az, 12, 0xff5a1f, 8.5, 0.85, 8.0, 0.35);
        this.triggerFlash(x, y, z, 0xff6b35, 34);
        this.camShake = Math.max(this.camShake, 0.32);
      } else if (type === FX_ZOMBIE_DEATH) {
        this.spawnParticles(x, y, z, 9, 0x991b1b, 5.5, 0.8, 12.0, 0.42);
        this.placeDecal(x, y - 0.75, z, 1.85, 0x6b0f0f, 0.65);
      } else if (type === FX_HIT_POPUP && ax > 0) {
        this.spawnPopup(x, y, z, ay > 0.5 ? `CRIT ${Math.round(ax)}!` : `${Math.round(ax)}`, ay > 0.5 ? '#ff3b30' : '#f8fafc');
      } else if (type === FX_BTC_POPUP && ax > 0) {
        this.spawnPopup(x, y, z, `+${Math.round(ax)}₿`, '#fbbf24');
      } else if (type === FX_BREAKER_TRIP) {
        this.spawnPopup(x, y + 3.2, z, '⚡ BREAKER TRIP!', '#ef4444');
        this.camShake = Math.max(this.camShake, 0.8);
      } else if (type === FX_OVERDRIVE) {
        this.spawnRing(x, y, z, 15, 0xfbbf24);
        this.spawnPopup(x, y + 3.4, z, '🔥 VIBE OVERDRIVE!', '#fbbf24');
        this.camShake = Math.max(this.camShake, 0.75);
      } else if (type === FX_SURGE_HORN) {
        this.camShake = Math.max(this.camShake, 0.55);
      } else if (type === FX_VAN_HIT) {
        this.camShake = Math.max(this.camShake, 0.7);
        this.spawnParticles(x, y + 1.0, z, 8, 0xfbbf24, 6.0, 0.7, 10.0, 0.3);
      } else if (type === FX_DRONE_DROP) {
        this.spawnPopup(x, y + 2.2, z, 'CARGO DELIVERED', '#34d399');
      } else if (type === FX_CABLE_SPARK) {
        this.spawnParticles(x, y, z, 6, 0xffaa00, 5.5, 0.55, 11.0, 0.25);
      }
    }
    if (fxCount > 0) bridge.clearFxEvents();

    this.updateTransientFx(dt);

    if (this.bloomEnabled && this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private spawnRing(x: number, y: number, z: number, maxRadius: number, hex: number): void {
    const geo = new THREE.RingGeometry(0.68, 1.0, 28);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: hex, side: THREE.DoubleSide, transparent: true, opacity: 0.92, depthWrite: false });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y + 0.22, z);
    this.scene.add(mesh);
    this.fxRings.push({ mesh, mat, life: 0.38, maxLife: 0.38, maxRadius });
  }

  private spawnJaggedLightning(x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, hex: number): void {
    const pts: THREE.Vector3[] = [];
    const steps = 5;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const jitter = s === 0 || s === steps ? 0 : 0.55;
      pts.push(
        new THREE.Vector3(
          x1 + (x2 - x1) * t + (Math.random() - 0.5) * jitter,
          y1 + (y2 - y1) * t + (Math.random() - 0.5) * jitter,
          z1 + (z2 - z1) * t + (Math.random() - 0.5) * jitter
        )
      );
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color: hex, transparent: true, opacity: 0.98 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.fxBeams.push({ mesh: line, mat, geo, life: 0.16, maxLife: 0.16 });
  }

  private spawnThickBeam(
    x1: number, y1: number, z1: number, x2: number, y2: number, z2: number,
    hex: number, radius: number, life: number
  ): void {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dz = z2 - z1;
    const len = Math.max(0.1, Math.hypot(dx, dy, dz));
    const geo = new THREE.CylinderGeometry(radius, radius, len, 6);
    const mat = new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.95 });
    const m = new THREE.Mesh(geo, mat);
    m.position.set((x1 + x2) * 0.5, (y1 + y2) * 0.5, (z1 + z2) * 0.5);
    m.quaternion.setFromUnitVectors(this.upVec, this.tmpVec2.set(dx / len, dy / len, dz / len));
    this.scene.add(m);
    this.fxBeams.push({ mesh: m, mat, geo, life, maxLife: life });
  }

  private spawnPopup(x: number, y: number, z: number, text: string, color: string): void {
    if (!this.popupContainer || this.popups.length > 22) return;
    const el = document.createElement('div');
    el.className = 'fx-popup';
    el.textContent = text;
    el.style.color = color;
    this.popupContainer.appendChild(el);
    this.popups.push({ el, pos: new THREE.Vector3(x, y, z), life: 0.95 });
  }

  private updateTransientFx(dt: number): void {
    // Update Pooled Combat Particles
    let pActive = 0;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.05, p.y + p.vy * dt);
      p.z += p.vz * dt;
      const ratio = p.life / p.maxLife;
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(p.life * 8, p.life * 5, 0);
      this.dummy.scale.setScalar(p.scale * (0.3 + ratio * 0.9));
      this.dummy.updateMatrix();
      this.particleInst.setMatrixAt(pActive, this.dummy.matrix);
      this.tmpColor.setHex(p.color);
      this.particleInst.setColorAt(pActive, this.tmpColor);
      pActive++;
    }
    this.particleInst.count = pActive;
    this.particleInst.instanceMatrix.needsUpdate = true;
    if (this.particleInst.instanceColor) this.particleInst.instanceColor.needsUpdate = true;

    for (let i = this.fxRings.length - 1; i >= 0; i--) {
      const r = this.fxRings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.scene.remove(r.mesh);
        r.mesh.geometry.dispose();
        r.mat.dispose();
        this.fxRings.splice(i, 1);
      } else {
        const s = 0.5 + (1 - r.life / r.maxLife) * r.maxRadius;
        r.mesh.scale.set(s, 1, s);
        r.mat.opacity = r.life / r.maxLife;
      }
    }
    for (let i = this.fxBeams.length - 1; i >= 0; i--) {
      const b = this.fxBeams[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.scene.remove(b.mesh);
        b.geo.dispose();
        b.mat.dispose();
        this.fxBeams.splice(i, 1);
      } else {
        (b.mat as THREE.MeshBasicMaterial).opacity = b.life / b.maxLife;
      }
    }
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.life -= dt;
      p.pos.y += dt * 1.5;
      if (p.life <= 0) {
        p.el.remove();
        this.popups.splice(i, 1);
      } else {
        this.tmpVec.copy(p.pos).project(this.camera);
        const sx = (this.tmpVec.x * 0.5 + 0.5) * window.innerWidth;
        const sy = (-this.tmpVec.y * 0.5 + 0.5) * window.innerHeight;
        p.el.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -50%)`;
        p.el.style.opacity = String(Math.min(1, p.life * 1.5));
      }
    }
  }
}
