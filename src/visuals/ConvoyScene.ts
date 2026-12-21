import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {
  REAL_TERRAIN_MAPS,
  getHardpointElevationBonus,
  isMountainBlocker,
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
  FX_LASER_BEAM,
  FX_TESLA_ARC,
  GS_DAY,
  GS_ROADTRIP,
  GS_VICTORY,
  MAP_SPECS,
  MAX_PROJECTILES,
  MAX_ZOMBIES,
  MapSpec,
  PROJ_F32_STRIDE,
  TURRET_F32_STRIDE,
  TURRET_SPECS,
  TURRET_U32_STRIDE,
  ZOMBIE_F32_STRIDE,
  ZOMBIE_SPECS,
  ZOMBIE_U32_STRIDE,
  ZS_BURNING,
  ZS_SLOWED,
  ZS_STEALTHED,
  ZS_STUNNED,
  ZS_UV_MARKED,
} from '../sim/SpecData';
import { WasmBridge } from '../sim/WasmBridge';
import {
  getConcreteTexture,
  getRoadAsphaltTexture,
  getSkyscraperTexture,
  getSolarPanelTexture,
  getTerrainGroundTexture,
  getWaterTexture,
} from './TerrainTextures';

interface TurretVisual {
  group: THREE.Group;
  head: THREE.Group;
  kind: number;
  tier: number;
  branch: number;
  range: number;
  hpId: number;
  cone?: THREE.Mesh;
}

interface FxRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  maxRadius: number;
}

interface FxBeam {
  line: THREE.Line;
  mat: THREE.LineBasicMaterial;
  life: number;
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

export class ConvoyScene {
  public readonly scene = new THREE.Scene();
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  public bloomEnabled = true;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private moonLight: THREE.DirectionalLight;

  private envGroup = new THREE.Group();
  private terrainMesh: THREE.Mesh | null = null;
  private riverWaterTex: THREE.CanvasTexture | null = null;
  private hardpointMeshes: Map<number, THREE.Mesh> = new Map();
  private barrelMeshes: Map<number, THREE.Mesh> = new Map();
  private gateLeft: THREE.Mesh | null = null;
  private gateRight: THREE.Mesh | null = null;
  private citadelGroup: THREE.Group | null = null;

  private vanGroup = new THREE.Group();
  private solarPanelPivot = new THREE.Group();
  private asicLedMat!: THREE.MeshBasicMaterial;
  private headlightCones: THREE.Mesh[] = [];

  private turretVisuals: Map<number, TurretVisual> = new Map();
  private cableChains: CableChain[] = [];
  private rangeRing: THREE.Mesh;

  // 2-part Instanced Zombies (sculpted hunched body + glowing-eye head)
  private zombieBodyInst!: THREE.InstancedMesh;
  private zombieHeadInst!: THREE.InstancedMesh;
  private bossGroup = new THREE.Group();
  private bossVentMat!: THREE.MeshBasicMaterial;
  private projInst!: THREE.InstancedMesh;
  private droneMeshes: THREE.Group[] = [];

  private fxRings: FxRing[] = [];
  private fxBeams: FxBeam[] = [];
  private popups: FloatingPopup[] = [];
  private popupContainer: HTMLElement | null;

  private builtMapIdx = -1;
  private animTime = 0;

  // Camera state
  public camYaw = 0.0;
  public camDist = 42.0;
  public camTarget = new THREE.Vector3(0, 0, 0);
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
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene.background = new THREE.Color(0x131e33);
    this.scene.fog = new THREE.FogExp2(0x131e33, 0.0068);

    this.camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.5, 280);
    this.updateCameraPosition(0);

    // Rich three-point California desert/twilight lighting
    this.hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x3b2f26, 1.0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4d6, 2.3);
    this.sunLight.position.set(28, 38, 18);
    this.sunLight.castShadow = true;
    const shadowRes = window.innerWidth <= 820 ? 512 : 1024;
    this.sunLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 130;
    const d = 42;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0008;
    this.scene.add(this.sunLight);

    this.moonLight = new THREE.DirectionalLight(0x7aa2ff, 0.72);
    this.moonLight.position.set(-24, 26, -16);
    this.scene.add(this.moonLight);

    this.scene.add(this.envGroup);

    // Range highlight ring
    const rrGeo = new THREE.RingGeometry(0.95, 1.0, 48);
    rrGeo.rotateX(-Math.PI / 2);
    this.rangeRing = new THREE.Mesh(
      rrGeo,
      new THREE.MeshBasicMaterial({ color: 0x00f0ff, side: THREE.DoubleSide, transparent: true, opacity: 0.65, depthWrite: false })
    );
    this.rangeRing.position.y = 0.25;
    this.rangeRing.visible = false;
    this.scene.add(this.rangeRing);

    this.buildCamperVan();
    this.buildInstancedPools();
    this.buildBossMesh();
    this.initPostProcessing();
  }

  private initPostProcessing(): void {
    try {
      const composer = new EffectComposer(this.renderer);
      composer.addPass(new RenderPass(this.scene, this.camera));
      const bloom = new UnrealBloomPass(
        new THREE.Vector2(window.innerWidth, window.innerHeight),
        0.52,
        0.34,
        0.86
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

  private buildCamperVan(): void {
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.34, metalness: 0.35 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4, metalness: 0.2 });
    const armorMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.48, metalness: 0.72 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.92 });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.0, 2.6), bodyMat);
    chassis.position.y = 1.45;
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    this.vanGroup.add(chassis);

    // Expedition side stripe & armored lower skirt
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(5.24, 0.26, 2.64), stripeMat);
    stripe.position.y = 1.2;
    this.vanGroup.add(stripe);
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(5.3, 0.42, 2.7), armorMat);
    skirt.position.y = 0.68;
    this.vanGroup.add(skirt);

    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.45, 2.48), armorMat);
    cab.position.set(2.92, 1.18, 0);
    cab.castShadow = true;
    this.vanGroup.add(cab);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.74, 2.18), glassMat);
    windshield.position.set(2.68, 1.9, 0);
    this.vanGroup.add(windshield);

    // Side camper windows
    for (const wz of [-1.32, 1.32]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.56, 0.08), glassMat);
      win.position.set(0.7, 1.82, wz);
      this.vanGroup.add(win);
    }

    // Welded front bullbar + LED roof lightbar
    const bullbar = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.92, 2.82), armorMat);
    bullbar.position.set(3.9, 0.88, 0);
    this.vanGroup.add(bullbar);
    const lightbar = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.16, 1.9),
      new THREE.MeshBasicMaterial({ color: 0xfff7cc })
    );
    lightbar.position.set(2.5, 2.58, 0);
    this.vanGroup.add(lightbar);

    // Rear spare tire & cargo rack rails
    const wheelGeo = new THREE.CylinderGeometry(0.56, 0.56, 0.44, 14);
    wheelGeo.rotateX(Math.PI / 2);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });
    for (const [wx, wz] of [[-1.6, -1.3], [-1.6, 1.3], [1.9, -1.3], [1.9, 1.3]]) {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(wx, 0.56, wz);
      w.castShadow = true;
      this.vanGroup.add(w);
    }
    const spare = new THREE.Mesh(wheelGeo, wheelMat);
    spare.rotation.y = Math.PI / 2;
    spare.scale.set(0.88, 0.88, 0.72);
    spare.position.set(-2.78, 1.48, 0);
    this.vanGroup.add(spare);

    for (const rz of [-1.2, 1.2]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.12, 0.12), armorMat);
      rail.position.set(-0.1, 2.56, rz);
      this.vanGroup.add(rail);
    }

    // Side-mounted ASIC Miner Rack + live emissive LED strip
    const rack = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.95, 0.36), armorMat);
    rack.position.set(-0.2, 1.28, 1.42);
    this.vanGroup.add(rack);
    this.asicLedMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
    const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.14, 0.09), this.asicLedMat);
    ledStrip.position.set(-0.2, 1.48, 1.62);
    this.vanGroup.add(ledStrip);

    // Articulated Roof Solar Array with real photovoltaic cell texture
    this.solarPanelPivot.position.set(-0.2, 2.62, 0);
    const panelMat = new THREE.MeshStandardMaterial({
      map: getSolarPanelTexture(),
      roughness: 0.22,
      metalness: 0.58,
      emissive: 0x0369a1,
      emissiveIntensity: 0.35,
    });
    const panelFrame = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.1, 1.55), armorMat);
    const panelCells = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.12, 1.4), panelMat);
    panelCells.position.y = 0.02;
    this.solarPanelPivot.add(panelFrame, panelCells);
    this.vanGroup.add(this.solarPanelPivot);

    // Twin Volumetric Headlight Cones
    const coneGeo = new THREE.ConeGeometry(3.6, 15.0, 14, 1, true);
    coneGeo.rotateZ(Math.PI / 2);
    coneGeo.translate(7.5, 0, 0);
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xfff3b0,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    for (const hz of [-0.88, 0.88]) {
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.set(3.85, 0.92, hz);
      this.vanGroup.add(cone);
      this.headlightCones.push(cone);
    }

    this.scene.add(this.vanGroup);
  }

  private buildInstancedPools(): void {
    // 2-part articulated zombie silhouettes (torso + glowing-eye head) — 2 draw calls total!
    const bodyGeo = new THREE.CapsuleGeometry(0.36, 0.68, 4, 8);
    bodyGeo.translate(0, 0.72, 0);
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.68, metalness: 0.1 });
    this.zombieBodyInst = new THREE.InstancedMesh(bodyGeo, bodyMat, MAX_ZOMBIES);
    this.zombieBodyInst.count = 0;
    this.zombieBodyInst.castShadow = true;
    this.zombieBodyInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.zombieBodyInst);

    const headGeo = new THREE.SphereGeometry(0.28, 8, 8);
    headGeo.translate(0, 1.48, 0.08);
    const headMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.5,
      emissive: 0x331111,
      emissiveIntensity: 0.45,
    });
    this.zombieHeadInst = new THREE.InstancedMesh(headGeo, headMat, MAX_ZOMBIES);
    this.zombieHeadInst.count = 0;
    this.zombieHeadInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.zombieHeadInst);

    const pGeo = new THREE.SphereGeometry(0.23, 6, 6);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.projInst = new THREE.InstancedMesh(pGeo, pMat, MAX_PROJECTILES);
    this.projInst.count = 0;
    this.projInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.projInst);

    // Pre-allocate Drone meshes
    for (let i = 0; i < 16; i++) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 0.34, 1.15),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.72, roughness: 0.28 })
      );
      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0x00f0ff })
      );
      beacon.position.y = 0.26;
      const rotorGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.04, 8);
      const rotorMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.55 });
      for (const [rx, rz] of [[-0.65, -0.65], [0.65, -0.65], [-0.65, 0.65], [0.65, 0.65]]) {
        const r = new THREE.Mesh(rotorGeo, rotorMat);
        r.position.set(rx, 0.24, rz);
        g.add(r);
      }
      g.add(body, beacon);
      g.visible = false;
      this.scene.add(g);
      this.droneMeshes.push(g);
    }
  }

  private buildBossMesh(): void {
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.42, metalness: 0.62 });
    const torso = new THREE.Mesh(new THREE.BoxGeometry(2.9, 3.9, 2.3), hullMat);
    torso.position.y = 2.45;
    torso.castShadow = true;
    const shoulders = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.2, 1.6), hullMat);
    shoulders.position.y = 3.7;
    const head = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.3, 1.45), hullMat);
    head.position.set(0, 4.85, 0.35);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff2a6d });
    const visor = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.24, 0.14), eyeMat);
    visor.position.set(0, 4.95, 1.06);
    this.bossVentMat = new THREE.MeshBasicMaterial({ color: 0xff2a6d });
    const vent = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.65, 0.36), this.bossVentMat);
    vent.position.set(0, 2.85, -1.16);
    this.bossGroup.add(torso, shoulders, head, visor, vent);
    this.bossGroup.visible = false;
    this.scene.add(this.bossGroup);
  }

  private buildMapEnvironment(map: MapSpec): void {
    this.builtMapIdx = map.index;
    while (this.envGroup.children.length > 0) this.envGroup.remove(this.envGroup.children[0]);
    this.hardpointMeshes.clear();
    this.barrelMeshes.clear();
    this.turretVisuals.forEach((v) => this.scene.remove(v.group));
    this.turretVisuals.clear();
    this.cableChains.forEach((ch) => ch.segs.forEach((s) => this.scene.remove(s)));
    this.cableChains = [];
    this.gateLeft = null;
    this.gateRight = null;
    this.citadelGroup = null;
    this.terrainMesh = null;

    const realMap = REAL_TERRAIN_MAPS[map.index] || REAL_TERRAIN_MAPS[0];

    // 1. REAL DISPLACED 3D TERRAIN MESH (Copernicus 90m DEM!)
    const segX = 56;
    const segZ = 38;
    const tGeo = new THREE.PlaneGeometry(78, 54, segX, segZ);
    tGeo.rotateX(-Math.PI / 2);
    const pos = tGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      const vy = sampleTerrainHeight(map.index, vx, vz, map.lanes, map.vanX, map.vanZ);
      pos.setY(i, vy);
    }
    tGeo.computeVertexNormals();

    // Slope + Altitude vertex coloring for crisp, natural US Southwest geology
    const norm = tGeo.attributes.normal as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const baseCol = new THREE.Color(map.groundHex);
    const cliffCol = new THREE.Color(
      map.index === 0 || map.index === 1 || map.index === 3 || map.index === 4 ? 0x9b5a3c : 0x5c6066
    );
    const peakCol = new THREE.Color(
      map.index === 2 || map.index === 6 ? 0xcfd6de : map.index === 8 ? 0x546e4b : 0xc29a78
    );
    const bedCol = new THREE.Color(map.index === 9 ? 0x6b7280 : 0x2f3c42);
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const ny = norm.getY(i);
      tmp.copy(baseCol);
      if (y < -0.22) {
        const w = Math.min(1, (-0.22 - y) / 1.1);
        tmp.lerp(bedCol, w * 0.88);
      } else {
        // Steep slopes show rock strata
        const slope = Math.max(0, Math.min(1, (0.88 - ny) / 0.34));
        if (slope > 0.02) tmp.lerp(cliffCol, slope * 0.82);
        // High peaks brighten naturally
        if (y > 2.2) {
          const pk = Math.min(1, (y - 2.2) / 2.8);
          tmp.lerp(peakCol, pk * 0.7);
        }
      }
      colors[i * 3 + 0] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    tGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: map.index === 9 ? getConcreteTexture() : getTerrainGroundTexture(),
      roughness: 0.88,
      metalness: 0.05,
    });
    const terrain = new THREE.Mesh(tGeo, terrainMat);
    terrain.receiveShadow = true;
    this.envGroup.add(terrain);
    this.terrainMesh = terrain;

    // Earthen diorama skirt underneath sculpted tabletop relief
    const skirt = new THREE.Mesh(
      new THREE.BoxGeometry(78.2, 4.6, 54.2),
      new THREE.MeshStandardMaterial({ color: 0x1a1c22, roughness: 0.95 })
    );
    skirt.position.y = -3.8;
    this.envGroup.add(skirt);

    // 2. ANIMATED RIVER WATER & 3D BRIDGES (Colorado Gorge M1, Mojave M4/M6, Santa Ana M8, LA River M10)
    if (realMap.river) {
      this.riverWaterTex = getWaterTexture();
      const rivPts = realMap.river.pts.map(([rx, rz]) => new THREE.Vector3(rx, realMap.river!.waterY, rz));
      const rivCurve = new THREE.CatmullRomCurve3(rivPts);
      const ribbonGeo = this.buildRibbonGeometry(
        rivCurve,
        realMap.river.width * (realMap.river.kind === 'la_river' ? 0.85 : 0.95),
        28,
        realMap.river.waterY
      );
      const waterMat = new THREE.MeshStandardMaterial({
        map: this.riverWaterTex,
        color: realMap.river.kind === 'la_river' ? 0x38bdf8 : 0x0ea5e9,
        roughness: 0.16,
        metalness: 0.45,
        transparent: true,
        opacity: 0.86,
        emissive: 0x0c4a6e,
        emissiveIntensity: 0.25,
      });
      const waterMesh = new THREE.Mesh(ribbonGeo, waterMat);
      this.envGroup.add(waterMesh);

      // 3D Bridges over river crossings (lifted cleanly above riverbed & terrain edges)
      const deckMat = new THREE.MeshStandardMaterial({ map: getConcreteTexture(), color: 0x64748b, roughness: 0.78 });
      const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.6, roughness: 0.35 });
      for (const br of realMap.river.bridges) {
        const bg = new THREE.Group();
        const deck = new THREE.Mesh(new THREE.BoxGeometry(br.w, 0.44, br.l), deckMat);
        deck.position.y = 0.28;
        deck.receiveShadow = true;
        bg.add(deck);
        for (const rz of [-br.l * 0.47, br.l * 0.47]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(br.w, 0.58, 0.24), railMat);
          rail.position.set(0, 0.68, rz);
          bg.add(rail);
        }
        // Timber/concrete bridge pilings reaching riverbed
        for (const px of [-br.w * 0.34, br.w * 0.34]) {
          const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 2.4, 7), railMat);
          pile.position.set(px, -0.95, 0);
          bg.add(pile);
        }
        bg.position.set(br.x, 0, br.z);
        bg.rotation.y = br.rotY;
        this.envGroup.add(bg);
      }
    }

    // 3. TERRAIN-CONFORMING US HIGHWAY LANES + SPAWN GATES
    const roadMat = new THREE.MeshStandardMaterial({
      map: getRoadAsphaltTexture(),
      roughness: 0.85,
      metalness: 0.08,
    });
    const edgeGlowMat = new THREE.MeshBasicMaterial({ color: map.neonHex, transparent: true, opacity: 0.55 });
    for (const lane of map.lanes) {
      const pts = lane.map((p) => {
        const y = sampleTerrainHeight(map.index, p.x, p.z, map.lanes, map.vanX, map.vanZ);
        return new THREE.Vector3(p.x, y + 0.11, p.z);
      });
      const curve = new THREE.CatmullRomCurve3(pts);
      const roadGeo = this.buildTerrainRibbonGeometry(curve, 3.0, 28, map);
      const road = new THREE.Mesh(roadGeo, roadMat);
      road.receiveShadow = true;
      this.envGroup.add(road);

      // Subtle glowing guide line beside road
      const guide = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.14, 5, false), edgeGlowMat);
      this.envGroup.add(guide);

      // Spawn gate beacon at lane start
      const sp = lane[0];
      const spY = sampleTerrainHeight(map.index, sp.x, sp.z, map.lanes, map.vanX, map.vanZ);
      const gate = new THREE.Mesh(
        new THREE.RingGeometry(1.15, 1.75, 18),
        new THREE.MeshBasicMaterial({ color: 0xff3b30, side: THREE.DoubleSide, transparent: true, opacity: 0.82 })
      );
      gate.rotation.x = -Math.PI / 2;
      gate.position.set(sp.x, spY + 0.22, sp.z);
      this.envGroup.add(gate);
    }

    // 4. INSTANCED MOUNTAIN BOULDERS / CRAGS on real blocking cliffs (1 draw call!)
    if (map.index !== 9) {
      const rockSpots: { x: number; y: number; z: number; s: number }[] = [];
      for (let gx = -34; gx <= 34; gx += 5.5) {
        for (let gz = -22; gz <= 22; gz += 5.5) {
          if (isMountainBlocker(map.index, gx, gz, map.lanes, map.vanX, map.vanZ)) {
            const hy = sampleTerrainHeight(map.index, gx, gz, map.lanes, map.vanX, map.vanZ);
            // Keep clear of hardpoints
            if (map.hardpoints.some((hp) => Math.hypot(hp.x - gx, hp.z - gz) < 3.4)) continue;
            rockSpots.push({ x: gx, y: hy + 0.25, z: gz, s: 0.9 + ((Math.abs(gx * 7 + gz * 13) % 5) * 0.22) });
          }
        }
      }
      if (rockSpots.length > 0) {
        const rockGeo = new THREE.DodecahedronGeometry(1.35, 0);
        const rockMat = new THREE.MeshStandardMaterial({
          color: map.index <= 4 ? 0x8f563a : 0x565c66,
          roughness: 0.92,
        });
        const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockSpots.length);
        rockInst.castShadow = true;
        rockSpots.forEach((rs, idx) => {
          this.dummy.position.set(rs.x, rs.y, rs.z);
          this.dummy.rotation.set(idx * 0.7, idx * 1.1, 0);
          this.dummy.scale.set(rs.s * 1.2, rs.s * 0.85, rs.s);
          this.dummy.updateMatrix();
          rockInst.setMatrixAt(idx, this.dummy.matrix);
        });
        rockInst.instanceMatrix.needsUpdate = true;
        this.envGroup.add(rockInst);
      }
    }

    // 5. REGION-SPECIFIC REAL US LANDMARKS & FLORA
    this.buildRegionalLandmarks(map);

    // 6. DOWNTOWN LOS ANGELES SKYLINE (visible ahead on Map 9 Arroyo Seco & Map 10 6th St Viaduct!)
    if (map.index >= 8) {
      this.buildLosAngelesSkyline(map.index === 9);
    }

    // 7. MAP 10: 6TH STREET VIADUCT TWIN NEON ARCHES & LA SAFE CITY BLAST GATES
    if (map.index === 9) {
      const archMat = new THREE.MeshStandardMaterial({
        map: getConcreteTexture(),
        color: 0xcbd5e1,
        emissive: 0x0284c7,
        emissiveIntensity: 0.28,
        roughness: 0.45,
      });
      const neonTrimMat = new THREE.MeshBasicMaterial({ color: 0x00f5ff });
      // Iconic paired parabolic arches spanning over the LA River
      for (const ax of [-18, 2, 20]) {
        for (const az of [-9.4, 9.4]) {
          const archGeo = new THREE.TorusGeometry(6.8, 0.55, 8, 24, Math.PI);
          const arch = new THREE.Mesh(archGeo, archMat);
          arch.position.set(ax, 0.2, az);
          this.envGroup.add(arch);

          const strip = new THREE.Mesh(new THREE.TorusGeometry(7.2, 0.1, 6, 24, Math.PI), neonTrimMat);
          strip.position.set(ax, 0.2, az);
          this.envGroup.add(strip);
        }
      }
      // Massive opening LA Safe City Blast Gates at (+32, 0)
      const gateMat = new THREE.MeshStandardMaterial({
        color: 0x0284c7,
        emissive: 0x00f5ff,
        emissiveIntensity: 0.72,
        metalness: 0.65,
        roughness: 0.25,
      });
      this.gateLeft = new THREE.Mesh(new THREE.BoxGeometry(1.4, 9.5, 8.6), gateMat);
      this.gateLeft.position.set(32, 4.75, -4.5);
      this.gateRight = new THREE.Mesh(new THREE.BoxGeometry(1.4, 9.5, 8.6), gateMat);
      this.gateRight.position.set(32, 4.75, 4.5);
      this.envGroup.add(this.gateLeft, this.gateRight);
    }

    // 8. HARDPOINT PADS (anchored concrete pedestals on hills + golden High-Ground tactical rings!)
    const pedMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 });
    const vanGroundY = sampleTerrainHeight(map.index, map.vanX, map.vanZ, map.lanes, map.vanX, map.vanZ);
    for (const hp of map.hardpoints) {
      const hy = hp.tier === 0 ? vanGroundY + 2.52 : sampleTerrainHeight(map.index, hp.x, hp.z, map.lanes, map.vanX, map.vanZ);
      const bonus = getHardpointElevationBonus(map.index, hp.x, hp.z, map.lanes, map.vanX, map.vanZ) + (hp.rangeBonus || 0);
      const isHigh = hp.tier > 0 && bonus >= 0.08;
      const col = hp.tier === 0 ? 0x00f0ff : isHigh ? 0xfbbf24 : 0x38bdf8;

      if (hp.tier > 0) {
        const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.78, 2.6, 10), pedMat);
        ped.position.set(hp.x, hy - 0.92, hp.z);
        this.envGroup.add(ped);
      }

      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(hp.tier === 0 ? 0.78 : 1.38, hp.tier === 0 ? 0.88 : 1.54, 0.26, 16),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, emissive: col, emissiveIntensity: isHigh ? 0.65 : 0.44, roughness: 0.38 })
      );
      pad.position.set(hp.x, hp.tier === 0 ? hy : hy + 0.36, hp.z);
      pad.userData = { hardpointId: hp.id };
      this.envGroup.add(pad);
      this.hardpointMeshes.set(hp.id, pad);

      if (isHigh) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(1.62, 1.94, 20),
          new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide, transparent: true, opacity: 0.86 })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(hp.x, hy + 0.48, hp.z);
        this.envGroup.add(ring);
      }
    }

    // 9. Map 8 Explosive Fuel Barrels positioned directly on real terrain height
    const barrelMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.65 });
    for (const b of map.barrels) {
      const by = sampleTerrainHeight(map.index, b.x, b.z, map.lanes, map.vanX, map.vanZ);
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 1.85, 14), barrelMat);
      mesh.position.set(b.x, by + 0.94, b.z);
      mesh.userData = { barrelId: b.id };
      this.envGroup.add(mesh);
      this.barrelMeshes.set(b.id, mesh);
    }

    this.vanGroup.position.set(map.vanX, vanGroundY, map.vanZ);
    this.camTarget.set(map.vanX * 0.4, vanGroundY, map.vanZ);
  }

  private buildRibbonGeometry(
    curve: THREE.CatmullRomCurve3,
    width: number,
    segments: number,
    fixedY: number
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
    curve: THREE.CatmullRomCurve3,
    width: number,
    segments: number,
    map: MapSpec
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
      new THREE.MeshStandardMaterial({ color: 0x4b3621, roughness: 0.9 })
    );
    trunk.position.set(x, y + 0.75 * scale, z);
    const c1 = new THREE.Mesh(
      new THREE.ConeGeometry(1.3 * scale, 2.8 * scale, 7),
      new THREE.MeshStandardMaterial({ color: 0x1e4d36, roughness: 0.85 })
    );
    c1.position.set(x, y + 2.1 * scale, z);
    const c2 = new THREE.Mesh(
      new THREE.ConeGeometry(0.95 * scale, 2.2 * scale, 7),
      new THREE.MeshStandardMaterial({ color: 0x266345, roughness: 0.82 })
    );
    c2.position.set(x, y + 3.4 * scale, z);
    this.envGroup.add(trunk, c1, c2);
  }

  private addPalmTree(x: number, y: number, z: number, scale = 1.0): void {
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14 * scale, 0.24 * scale, 4.6 * scale, 6),
      new THREE.MeshStandardMaterial({ color: 0x6b4f3a, roughness: 0.9 })
    );
    trunk.position.set(x, y + 2.3 * scale, z);
    trunk.rotation.z = 0.08;
    const crown = new THREE.Mesh(
      new THREE.ConeGeometry(1.65 * scale, 1.1 * scale, 7),
      new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 0.75 })
    );
    crown.position.set(x - 0.18 * scale, y + 4.7 * scale, z);
    this.envGroup.add(trunk, crown);
  }

  private buildRegionalLandmarks(map: MapSpec): void {
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.45 });
    const concreteMat = new THREE.MeshStandardMaterial({ map: getConcreteTexture(), color: 0x9ca3af, roughness: 0.78 });
    const isClearOfPads = (x: number, z: number, minPadDist = 4.2) =>
      Math.hypot(x - map.vanX, z - map.vanZ) > 5.0 &&
      !map.hardpoints.some((hp) => Math.hypot(hp.x - x, hp.z - z) < minPadDist);

    if (map.index === 0) {
      // Boulder City / Hoover Dam Approach: concrete dam wall on south-east + amber lamps
      const dam = new THREE.Mesh(new THREE.BoxGeometry(16, 6.2, 2.4), concreteMat);
      dam.position.set(28, 1.2, 18);
      dam.rotation.y = -0.45;
      dam.castShadow = true;
      this.envGroup.add(dam);

      for (let i = -3; i <= 2; i++) {
        const lx = i * 10 - 6;
        const lz = -12;
        const ly = sampleTerrainHeight(map.index, lx, lz, map.lanes, map.vanX, map.vanZ);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 4.4, 6), darkMat);
        pole.position.set(lx, ly + 2.2, lz);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffae42 }));
        bulb.position.set(lx, ly + 4.45, lz);
        this.envGroup.add(pole, bulb);
      }
    } else if (map.index === 1) {
      // Ivanpah Solar Valley: real solar heliostat mirror arrays
      const mirrorMat = new THREE.MeshStandardMaterial({
        map: getSolarPanelTexture(),
        color: 0xe0f2fe,
        metalness: 0.75,
        roughness: 0.18,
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
      // Mountain Pass Summit: alpine pines along the steep granite walls (clear of hardpoints)
      for (let i = 0; i < 16; i++) {
        const tx = -28 + (i % 8) * 8.2;
        const tz = i < 8 ? -19 - (i % 2) * 2.2 : 18 + (i % 2) * 2.2;
        if (!isClearOfPads(tx, tz, 4.5)) continue;
        const ty = sampleTerrainHeight(map.index, tx, tz, map.lanes, map.vanX, map.vanZ);
        this.addPineTree(tx, ty, tz, 0.85 + (i % 3) * 0.2);
      }
    } else if (map.index === 3 || map.index === 5) {
      // Afton Canyon / Mojave Narrows: riparian cottonwood / scrub trees (clear of hardpoints)
      for (let i = 0; i < 10; i++) {
        const tx = -26 + i * 6;
        const tz = i % 2 === 0 ? -18 : 18;
        if (!isClearOfPads(tx, tz, 4.5)) continue;
        const ty = sampleTerrainHeight(map.index, tx, tz, map.lanes, map.vanX, map.vanZ);
        this.addPineTree(tx, ty, tz, 0.72);
      }
    } else if (map.index === 4) {
      // Calico Mine: wooden mine headframe & glowing geothermal vents
      const ventMat = new THREE.MeshBasicMaterial({ color: 0xff6b00, transparent: true, opacity: 0.7 });
      for (const [vx, vz] of [[18, 12], [-22, -6], [22, -12]]) {
        const vy = sampleTerrainHeight(map.index, vx, vz, map.lanes, map.vanX, map.vanZ);
        const vent = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.5, 16), ventMat);
        vent.rotation.x = -Math.PI / 2;
        vent.position.set(vx, vy + 0.16, vz);
        this.envGroup.add(vent);
      }
    } else if (map.index === 6) {
      // Cajon Pass: BNSF freight boxcars positioned west of inner ring + alpine pines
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
        this.addPineTree(tx, sampleTerrainHeight(map.index, tx, tz, map.lanes, map.vanX, map.vanZ), tz, 0.9);
      }
    } else if (map.index === 7) {
      // San Bernardino Refinery: storage tanks & hazard orange pipelines
      const tankMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.65, roughness: 0.38 });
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
      // Pasadena Arroyo Seco: California Palm Trees lining SR-110 canyon rim!
      for (const [px, pz] of [[-26, -15], [-18, -17], [12, -18], [22, -14], [-26, 15], [-16, 18], [16, 16], [24, 14]]) {
        const py = sampleTerrainHeight(map.index, px, pz, map.lanes, map.vanX, map.vanZ);
        this.addPalmTree(px, py, pz, 0.95);
      }
    }
  }

  private buildLosAngelesSkyline(isFinale: boolean): void {
    const cit = new THREE.Group();
    const towerTex = getSkyscraperTexture();
    const towerMat = new THREE.MeshStandardMaterial({
      map: towerTex,
      color: 0xdbeafe,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.28,
      roughness: 0.32,
      metalness: 0.55,
    });
    const baseX = isFinale ? 39 : 43;

    // Iconic Downtown LA silhouette framed cleanly inside viewport: US Bank Tower + Wilshire Grand spire
    const layout = [
      { z: -18, w: 4.2, h: 12, crown: false },
      { z: -11, w: 4.8, h: 18, crown: false },
      { z: -4, w: 5.0, h: 25, crown: true }, // US Bank Tower!
      { z: 3, w: 4.5, h: 21, crown: false }, // Wilshire Grand + spire
      { z: 10, w: 4.6, h: 16, crown: false },
      { z: 17, w: 4.0, h: 11, crown: false },
    ];
    for (const b of layout) {
      const tw = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.w), towerMat);
      tw.position.set(baseX, b.h * 0.5 - 1.5, b.z);
      cit.add(tw);
      if (b.crown) {
        const tier = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.5, 4.2, 12), towerMat);
        tier.position.set(baseX, b.h + 0.6, b.z);
        const halo = new THREE.Mesh(
          new THREE.TorusGeometry(2.1, 0.14, 6, 20),
          new THREE.MeshBasicMaterial({ color: 0x00f5ff })
        );
        halo.rotation.x = Math.PI / 2;
        halo.position.set(baseX, b.h + 2.4, b.z);
        cit.add(tier, halo);
      }
      if (b.z === 3) {
        const spire = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.25, 9.5, 6),
          new THREE.MeshBasicMaterial({ color: 0xf8fafc })
        );
        spire.position.set(baseX, b.h + 3.2, b.z);
        cit.add(spire);
      }
    }
    this.citadelGroup = cit;
    this.envGroup.add(cit);
  }

  private createTurretMesh(kind: number, tier: number, branch: number): { group: THREE.Group; head: THREE.Group; cone?: THREE.Mesh } {
    const spec = TURRET_SPECS[kind];
    const group = new THREE.Group();
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.72, roughness: 0.35 });
    const accentMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(spec.color),
      emissive: new THREE.Color(spec.color),
      emissiveIntensity: tier >= 3 ? 0.85 : 0.38,
      roughness: 0.3,
      metalness: 0.6,
    });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.14, 0.58, 8), baseMat);
    base.position.y = 0.29;
    base.castShadow = true;
    group.add(base);

    const head = new THREE.Group();
    head.position.y = 0.88;
    const housing = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.68, 1.32), accentMat);
    housing.castShadow = true;
    head.add(housing);

    let cone: THREE.Mesh | undefined;
    if (kind === 0) {
      const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.65, 8), baseMat);
      b1.rotation.x = Math.PI / 2;
      b1.position.set(tier >= 2 ? -0.2 : 0, 0, 0.92);
      head.add(b1);
      if (tier >= 2) {
        const b2 = b1.clone();
        b2.position.x = 0.2;
        head.add(b2);
      }
    } else if (kind === 2) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 1.38, 10), baseMat);
      tube.rotation.x = 0.55;
      tube.position.set(0, 0.4, 0.35);
      head.add(tube);
    } else if (kind === 3 || kind === 4) {
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.35, 1.65, 10), accentMat);
      spire.position.y = 0.85;
      head.add(spire);
    } else if (kind === 5) {
      const cGeo = new THREE.ConeGeometry(4.2, 14, 14, 1, true);
      cGeo.rotateX(-Math.PI / 2);
      cGeo.translate(0, 0, 7.0);
      cone = new THREE.Mesh(
        cGeo,
        new THREE.MeshBasicMaterial({
          color: branch === 1 ? 0xa855f7 : 0xfde047,
          transparent: true,
          opacity: 0.16,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      cone.position.y = 0.2;
      head.add(cone);
    }

    if (tier >= 3) {
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.95, 0.08, 6, 20),
        new THREE.MeshBasicMaterial({ color: branch === 1 ? 0x00f0ff : 0xfbbf24 })
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 0.65;
      group.add(halo);
    }

    group.add(head);
    return { group, head, cone };
  }

  public setSelectedHardpoint(hpId: number | null, range = 0): void {
    if (hpId === null) {
      this.rangeRing.visible = false;
      return;
    }
    const pad = this.hardpointMeshes.get(hpId);
    if (!pad) return;
    this.rangeRing.position.set(pad.position.x, pad.position.y + 0.18, pad.position.z);
    if (range > 0) {
      this.rangeRing.scale.set(range, 1, range);
      this.rangeRing.visible = true;
    } else {
      this.rangeRing.visible = false;
    }
  }

  public raycastClick(clientX: number, clientY: number): { hardpointId?: number; barrelId?: number; worldPoint?: THREE.Vector3 } {
    this.pointerNdc.x = (clientX / window.innerWidth) * 2 - 1;
    this.pointerNdc.y = -(clientY / window.innerHeight) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    const barrels = Array.from(this.barrelMeshes.values()).filter((m) => m.visible);
    const bHits = this.raycaster.intersectObjects(barrels, false);
    if (bHits.length > 0) return { barrelId: bHits[0].object.userData.barrelId };

    const pads = Array.from(this.hardpointMeshes.values());
    const pHits = this.raycaster.intersectObjects(pads, false);
    if (pHits.length > 0) return { hardpointId: pHits[0].object.userData.hardpointId };

    // Intersect actual displaced 3D terrain mesh first for accurate ridge/hill clicking!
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
      for (const [hpId, mesh] of this.hardpointMeshes.entries()) {
        if (Math.hypot(pt.x - mesh.position.x, pt.z - mesh.position.z) <= 2.2) {
          return { hardpointId: hpId };
        }
      }
      return { worldPoint: pt };
    }
    return {};
  }

  public updateCameraPosition(dt: number): void {
    this.camShake = Math.max(0, this.camShake - dt * 2.5);
    const dist = this.isOverview ? 68 : this.camDist;
    const pitch = THREE.MathUtils.degToRad(this.isOverview ? 60 : 41);
    const ox = Math.sin(this.camYaw) * Math.cos(pitch) * dist;
    const oy = Math.sin(pitch) * dist;
    const oz = Math.cos(this.camYaw) * Math.cos(pitch) * dist;
    const sx = (Math.random() - 0.5) * this.camShake;
    const sz = (Math.random() - 0.5) * this.camShake;
    this.camera.position.set(this.camTarget.x + ox + sx, this.camTarget.y + oy, this.camTarget.z + oz + sz);
    this.camera.lookAt(this.camTarget);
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
    const map = MAP_SPECS[mapIdx] || MAP_SPECS[0];

    if (mapIdx !== this.builtMapIdx) this.buildMapEnvironment(map);

    // Subtle river current UV animation
    if (this.riverWaterTex) {
      this.riverWaterTex.offset.x = (this.animTime * 0.16) % 1;
    }

    // Dynamic Southern California Golden-Hour Day / Readable Twilight Night
    const bgColor = this.scene.background as THREE.Color;
    const fog = this.scene.fog as THREE.FogExp2;
    if (gState === GS_DAY) {
      const sunAngle = phaseNorm * Math.PI;
      this.sunLight.position.set(Math.cos(sunAngle) * 38, Math.max(12, Math.sin(sunAngle) * 46), 20);
      this.sunLight.intensity = 2.0 + Math.sin(sunAngle) * 1.15;
      this.sunLight.color.setHex(phaseNorm > 0.78 ? 0xffa466 : 0xfff5de);
      this.hemiLight.intensity = 1.35;
      this.solarPanelPivot.rotation.z = Math.cos(sunAngle) * 0.25;
      bgColor.setHex(map.index === 1 || map.index === 0 ? 0x5c8ab5 : map.index === 3 ? 0x3b635b : 0x4574a4);
      fog.color.copy(bgColor);
      fog.density = map.index === 3 ? 0.009 : 0.0042;
    } else {
      this.sunLight.intensity = 0.62;
      this.sunLight.color.setHex(0x93beff);
      this.hemiLight.intensity = brownout ? 0.48 : 0.78;
      this.solarPanelPivot.rotation.z = 0;
      bgColor.setHex(brownout ? 0x0a0e18 : map.index === 3 ? 0x102420 : 0x111f3b);
      fog.color.copy(bgColor);
      fog.density = map.index === 3 ? 0.011 : 0.0062;
    }

    // Headlight cones & ASIC LEDs
    for (const c of this.headlightCones) c.visible = gState !== GS_DAY && !brownout;
    this.asicLedMat.color.setHex(
      minerMode === 0 ? 0x334155 : minerMode === 1 ? 0x10b981 : minerMode === 2 ? 0xfbbf24 : 0xef4444
    );

    // Van height & Cinematic Road-Trip camera
    const vanGroundY = sampleTerrainHeight(map.index, map.vanX, map.vanZ, map.lanes, map.vanX, map.vanZ);
    if (gState === GS_ROADTRIP) {
      const rx = -16 + phaseNorm * 32;
      const ry = sampleTerrainHeight(map.index, rx, 0, map.lanes, map.vanX, map.vanZ);
      this.vanGroup.position.set(rx, ry + Math.abs(Math.sin(phaseNorm * 40)) * 0.08, 0);
      this.camera.position.set(rx - 14, ry + 7.5, 13.5);
      this.camera.lookAt(rx + 9, ry + 1.5, 0);
    } else {
      this.vanGroup.position.set(map.vanX, vanGroundY, map.vanZ);
      this.updateCameraPosition(dt);
    }

    // Map 10 LA Safe City Blast Gates opening on Boss Phase 3 / Victory
    if (this.gateLeft && this.gateRight) {
      const targetZ = bossPhase >= 3 || gState === GS_VICTORY ? 10.5 : 4.5;
      this.gateLeft.position.z += (-targetZ - this.gateLeft.position.z) * dt * 1.5;
      this.gateRight.position.z += (targetZ - this.gateRight.position.z) * dt * 1.5;
    }

    // Update Explosive Fuel Barrels visibility
    for (const b of bridge.world.barrels) {
      const bm = this.barrelMeshes.get(b.id);
      if (bm) bm.visible = b.alive;
    }

    // Sync Turret Meshes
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
      activeIds.add(hpId);

      let vis = this.turretVisuals.get(hpId);
      if (!vis || vis.kind !== kind || vis.tier !== tier || vis.branch !== branch) {
        if (vis) this.scene.remove(vis.group);
        const built = this.createTurretMesh(kind, tier, branch);
        vis = { ...built, kind, tier, branch, range: tBuf[fb + 6], hpId };
        this.scene.add(vis.group);
        this.turretVisuals.set(hpId, vis);
      }
      vis.group.position.set(tBuf[fb + 0], tBuf[fb + 1], tBuf[fb + 2]);
      vis.head.rotation.y = tBuf[fb + 3];
      if (vis.cone) vis.cone.visible = !brownout && gState !== GS_DAY;
    }
    for (const [id, vis] of this.turretVisuals.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(vis.group);
        this.turretVisuals.delete(id);
      }
    }

    // Sync Terrain-Draped Glowing Neon Power Cables
    const cCount = bridge.activeCableCount();
    const cBuf = bridge.cableSegments;
    while (this.cableChains.length < cCount) {
      const segs: THREE.Mesh[] = [];
      const mat = new THREE.MeshBasicMaterial({ color: 0x00f0ff });
      const geo = new THREE.CylinderGeometry(0.11, 0.11, 1.0, 5);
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
        cState === CS_SEVERED ? 0xef4444 : cState === CS_EMP_ARC ? 0xa855f7 : cState === CS_STRAINED ? 0xffaa00 : 0x00f0ff
      );
      for (let s = 0; s < CABLE_SEGMENTS; s++) {
        const t0 = s / CABLE_SEGMENTS;
        const t1 = (s + 1) / CABLE_SEGMENTS;
        const x0 = sx + (ex - sx) * t0;
        const z0 = sz + (ez - sz) * t0;
        const x1 = sx + (ex - sx) * t1;
        const z1 = sz + (ez - sz) * t1;
        const y0 = sampleTerrainHeight(map.index, x0, z0, map.lanes, map.vanX, map.vanZ) + 0.25;
        const y1 = sampleTerrainHeight(map.index, x1, z1, map.lanes, map.vanX, map.vanZ) + 0.25;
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

    // Sync 2-Part Instanced Zombies + Dedicated Boss Mesh (all riding real DEM Y elevation!)
    const zCount = bridge.activeZombieCount();
    const zBuf = bridge.zombieTransforms;
    const zMeta = bridge.zombieMeta;
    let instIdx = 0;
    let bossVisible = false;
    for (let i = 0; i < zCount; i++) {
      const fb = i * ZOMBIE_F32_STRIDE;
      const ub = i * ZOMBIE_U32_STRIDE;
      const arch = (zMeta[ub] >> 16) & 0xff;
      const status = zMeta[ub + 1];
      const zy = zBuf[fb + 1];
      if (arch === 8) {
        bossVisible = true;
        this.bossGroup.position.set(zBuf[fb + 0], zy + Math.abs(Math.sin(zBuf[fb + 6])) * 0.25, zBuf[fb + 2]);
        this.bossGroup.rotation.y = zBuf[fb + 3];
        this.bossVentMat.color.setHex(bossPhase >= 3 ? 0xff003c : bossPhase === 2 ? 0xfbbf24 : 0x38bdf8);
        continue;
      }
      const spec = ZOMBIE_SPECS[arch] || ZOMBIE_SPECS[0];
      const bob = Math.abs(Math.sin(zBuf[fb + 6])) * 0.16;
      const lean = Math.sin(zBuf[fb + 6]) * 0.08;
      this.dummy.position.set(zBuf[fb + 0], zy + bob, zBuf[fb + 2]);
      this.dummy.rotation.set(0.12, zBuf[fb + 3], lean);
      this.dummy.scale.setScalar(zBuf[fb + 4] * (status & ZS_STEALTHED ? 0.85 : 1.0));
      this.dummy.updateMatrix();
      this.zombieBodyInst.setMatrixAt(instIdx, this.dummy.matrix);
      this.zombieHeadInst.setMatrixAt(instIdx, this.dummy.matrix);

      this.tmpColor.set(spec.color);
      if (zBuf[fb + 7] > 0.2) this.tmpColor.setHex(0xffffff);
      else if (status & ZS_STUNNED) this.tmpColor.setHex(0xfde047);
      else if (status & ZS_SLOWED) this.tmpColor.setHex(0x38bdf8);
      else if (status & ZS_BURNING) this.tmpColor.setHex(0xf97316);
      else if (status & ZS_UV_MARKED) this.tmpColor.setHex(0xc084fc);
      this.zombieBodyInst.setColorAt(instIdx, this.tmpColor);

      this.tmpColor.set(spec.accent);
      if (zBuf[fb + 7] > 0.2) this.tmpColor.setHex(0xffffff);
      this.zombieHeadInst.setColorAt(instIdx, this.tmpColor);
      instIdx++;
    }
    this.zombieBodyInst.count = instIdx;
    this.zombieHeadInst.count = instIdx;
    this.zombieBodyInst.instanceMatrix.needsUpdate = true;
    this.zombieHeadInst.instanceMatrix.needsUpdate = true;
    if (this.zombieBodyInst.instanceColor) this.zombieBodyInst.instanceColor.needsUpdate = true;
    if (this.zombieHeadInst.instanceColor) this.zombieHeadInst.instanceColor.needsUpdate = true;
    this.bossGroup.visible = bossVisible;

    // Sync Projectiles InstancedMesh
    const pCount = bridge.activeProjectileCount();
    const pBuf = bridge.projectileTransforms;
    for (let i = 0; i < pCount; i++) {
      const fb = i * PROJ_F32_STRIDE;
      this.dummy.position.set(pBuf[fb + 0], pBuf[fb + 1], pBuf[fb + 2]);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(pBuf[fb + 6] === 2 ? 1.85 : 1.0);
      this.dummy.updateMatrix();
      this.projInst.setMatrixAt(i, this.dummy.matrix);
      this.tmpColor.setHex(pBuf[fb + 6] === 4 ? 0x4ade80 : pBuf[fb + 6] === 3 ? 0x38bdf8 : pBuf[fb + 6] === 2 ? 0xf97316 : 0xfde047);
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

    // Drain Ephemeral FX Events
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

      if (type === FX_EXPLOSION || type === FX_BARREL_BLAST || type === FX_EMP_ROAR) {
        const col = type === FX_EMP_ROAR ? 0x00f0ff : 0xf97316;
        this.spawnRing(x, y, z, Math.max(2, ay), col);
        this.camShake = Math.max(this.camShake, type === FX_BARREL_BLAST ? 0.85 : 0.4);
      } else if (type === FX_TESLA_ARC || type === FX_LASER_BEAM) {
        this.spawnBeam(x, y, z, ax, ay, az, type === FX_LASER_BEAM ? 0x00f0ff : 0x7dd3fc);
      } else if (type === FX_BTC_POPUP && ax > 0) {
        this.spawnPopup(x, y, z, `+${Math.round(ax)}₿`, '#fbbf24');
      } else if (type === FX_BREAKER_TRIP) {
        this.spawnPopup(x, y + 3.2, z, 'BREAKER TRIP!', '#ef4444');
        this.camShake = Math.max(this.camShake, 0.7);
      } else if (type === FX_DRONE_DROP) {
        this.spawnPopup(x, y + 2.2, z, 'CARGO DELIVERED', '#34d399');
      } else if (type === FX_CABLE_SPARK) {
        this.spawnRing(x, y + 0.3, z, 1.4, 0xffaa00);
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
    const geo = new THREE.RingGeometry(0.7, 1.0, 24);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: hex, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y + 0.2, z);
    this.scene.add(mesh);
    this.fxRings.push({ mesh, mat, life: 0.38, maxLife: 0.38, maxRadius });
  }

  private spawnBeam(x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, hex: number): void {
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(x1, y1, z1),
      new THREE.Vector3(x2, y2, z2),
    ]);
    const mat = new THREE.LineBasicMaterial({ color: hex, transparent: true, opacity: 0.95 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.fxBeams.push({ line, mat, life: 0.14 });
  }

  private spawnPopup(x: number, y: number, z: number, text: string, color: string): void {
    if (!this.popupContainer || this.popups.length > 20) return;
    const el = document.createElement('div');
    el.className = 'fx-popup';
    el.textContent = text;
    el.style.color = color;
    this.popupContainer.appendChild(el);
    this.popups.push({ el, pos: new THREE.Vector3(x, y, z), life: 1.0 });
  }

  private updateTransientFx(dt: number): void {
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
        this.scene.remove(b.line);
        b.line.geometry.dispose();
        b.mat.dispose();
        this.fxBeams.splice(i, 1);
      } else {
        b.mat.opacity = b.life / 0.14;
      }
    }
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.life -= dt;
      p.pos.y += dt * 1.4;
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
