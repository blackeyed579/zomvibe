import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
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
  private cableLines: THREE.Line[] = [];
  private rangeRing: THREE.Mesh;

  private zombieInst!: THREE.InstancedMesh;
  private bossGroup = new THREE.Group();
  private bossVentMat!: THREE.MeshBasicMaterial;
  private projInst!: THREE.InstancedMesh;
  private droneMeshes: THREE.Group[] = [];

  private fxRings: FxRing[] = [];
  private fxBeams: FxBeam[] = [];
  private popups: FloatingPopup[] = [];
  private popupContainer: HTMLElement | null;

  private builtMapIdx = -1;
  private selectedHardpointId: number | null = null;

  // Camera state
  public camYaw = 0.0;
  public camDist = 42.0;
  public camTarget = new THREE.Vector3(0, 0, 0);
  public isOverview = false;
  public camShake = 0;

  private dummy = new THREE.Object3D();
  private tmpColor = new THREE.Color();
  private tmpVec = new THREE.Vector3();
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
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene.background = new THREE.Color(0x131926);
    this.scene.fog = new THREE.FogExp2(0x131926, 0.0085);

    this.camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.5, 240);
    this.updateCameraPosition(0);

    // Three-point stylized daylight / night lights
    this.hemiLight = new THREE.HemisphereLight(0xbde0fe, 0x1e293b, 0.9);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4d6, 2.1);
    this.sunLight.position.set(28, 36, 18);
    this.sunLight.castShadow = true;
    const shadowRes = window.innerWidth <= 820 ? 512 : 1024;
    this.sunLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 120;
    const d = 38;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.scene.add(this.sunLight);

    this.moonLight = new THREE.DirectionalLight(0x4f75ff, 0.55);
    this.moonLight.position.set(-22, 24, -14);
    this.scene.add(this.moonLight);

    this.scene.add(this.envGroup);

    // Range highlight ring
    const rrGeo = new THREE.RingGeometry(0.95, 1.0, 48);
    rrGeo.rotateX(-Math.PI / 2);
    this.rangeRing = new THREE.Mesh(
      rrGeo,
      new THREE.MeshBasicMaterial({ color: 0x00f0ff, side: THREE.DoubleSide, transparent: true, opacity: 0.55, depthWrite: false })
    );
    this.rangeRing.position.y = 0.09;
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
        0.58,
        0.35,
        0.85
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
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.38, metalness: 0.35 });
    const armorMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.72 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.12, metalness: 0.9 });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.0, 2.6), bodyMat);
    chassis.position.y = 1.45;
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    this.vanGroup.add(chassis);

    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.4, 2.45), armorMat);
    cab.position.set(2.9, 1.15, 0);
    cab.castShadow = true;
    this.vanGroup.add(cab);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.72, 2.15), glassMat);
    windshield.position.set(2.65, 1.9, 0);
    this.vanGroup.add(windshield);

    const bullbar = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.85, 2.75), armorMat);
    bullbar.position.set(3.85, 0.85, 0);
    this.vanGroup.add(bullbar);

    // Wheels
    const wheelGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.42, 14);
    wheelGeo.rotateX(Math.PI / 2);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });
    for (const [wx, wz] of [[-1.6, -1.3], [-1.6, 1.3], [1.9, -1.3], [1.9, 1.3]]) {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(wx, 0.55, wz);
      this.vanGroup.add(w);
    }

    // Side-mounted ASIC Miner Rack + live emissive LED strip
    const rack = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.95, 0.35), armorMat);
    rack.position.set(-0.2, 1.25, 1.42);
    this.vanGroup.add(rack);
    this.asicLedMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
    const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.14, 0.08), this.asicLedMat);
    ledStrip.position.set(-0.2, 1.45, 1.6);
    this.vanGroup.add(ledStrip);

    // Articulated Roof Solar Array (tracks sun during Day, folds flat in Road-Trip!)
    this.solarPanelPivot.position.set(-0.4, 2.55, 0);
    const panelMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.25, metalness: 0.6, emissive: 0x0c4a6e, emissiveIntensity: 0.35 });
    const panelFrame = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.1, 2.2), armorMat);
    const panelCells = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.12, 2.0), panelMat);
    panelCells.position.y = 0.02;
    this.solarPanelPivot.add(panelFrame, panelCells);
    this.vanGroup.add(this.solarPanelPivot);

    // Twin Volumetric Headlight Cones
    const coneGeo = new THREE.ConeGeometry(3.4, 14.0, 14, 1, true);
    coneGeo.rotateZ(Math.PI / 2);
    coneGeo.translate(7.0, 0, 0);
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xfff3b0,
      transparent: true,
      opacity: 0.13,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    for (const hz of [-0.85, 0.85]) {
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.set(3.8, 0.9, hz);
      this.vanGroup.add(cone);
      this.headlightCones.push(cone);
    }

    this.scene.add(this.vanGroup);
  }

  private buildInstancedPools(): void {
    const zGeo = new THREE.CapsuleGeometry(0.42, 0.82, 4, 8);
    zGeo.translate(0, 0.85, 0);
    const zMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65, metalness: 0.1 });
    this.zombieInst = new THREE.InstancedMesh(zGeo, zMat, MAX_ZOMBIES);
    this.zombieInst.count = 0;
    this.zombieInst.castShadow = true;
    this.zombieInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.zombieInst);

    const pGeo = new THREE.SphereGeometry(0.22, 6, 6);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.projInst = new THREE.InstancedMesh(pGeo, pMat, MAX_PROJECTILES);
    this.projInst.count = 0;
    this.projInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.projInst);

    // Pre-allocate Drone meshes
    for (let i = 0; i < 16; i++) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.35, 1.1),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.3 })
      );
      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0x00f0ff })
      );
      beacon.position.y = 0.25;
      const rotorGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.04, 8);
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
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.45, metalness: 0.6 });
    const torso = new THREE.Mesh(new THREE.BoxGeometry(2.8, 3.8, 2.2), hullMat);
    torso.position.y = 2.4;
    torso.castShadow = true;
    const head = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.3, 1.4), hullMat);
    head.position.set(0, 4.7, 0.3);
    this.bossVentMat = new THREE.MeshBasicMaterial({ color: 0xff2a6d });
    const vent = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.6, 0.35), this.bossVentMat);
    vent.position.set(0, 2.8, -1.12);
    this.bossGroup.add(torso, head, vent);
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
    this.cableLines.forEach((l) => this.scene.remove(l));
    this.cableLines = [];
    this.gateLeft = null;
    this.gateRight = null;
    this.citadelGroup = null;

    // Ground Slab
    const groundGeo = map.index === 9 ? new THREE.BoxGeometry(74, 1.2, 18) : new THREE.BoxGeometry(78, 1.2, 54);
    const ground = new THREE.Mesh(
      groundGeo,
      new THREE.MeshStandardMaterial({ color: map.groundHex, roughness: 0.88, metalness: 0.08 })
    );
    ground.position.y = -0.6;
    ground.receiveShadow = true;
    this.envGroup.add(ground);

    // Subtle Diorama Grid
    const grid = new THREE.GridHelper(74, 24, map.neonHex, 0x1e293b);
    grid.position.y = 0.02;
    (grid.material as THREE.Material).opacity = 0.14;
    (grid.material as THREE.Material).transparent = true;
    this.envGroup.add(grid);

    // Neon Lane Paths
    const laneMat = new THREE.MeshBasicMaterial({ color: map.neonHex, transparent: true, opacity: 0.45 });
    for (const lane of map.lanes) {
      const pts = lane.map((p) => new THREE.Vector3(p.x, 0.05, p.z));
      const curve = new THREE.CatmullRomCurve3(pts);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.28, 6, false), laneMat);
      this.envGroup.add(tube);
    }

    // Biome Storytelling Props
    const propMat = new THREE.MeshStandardMaterial({ color: map.accentHex, roughness: 0.82 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.4 });
    if (map.index === 0) {
      // Amber streetlamps
      for (let i = -3; i <= 2; i++) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 4.5, 6), darkMat);
        pole.position.set(i * 10 - 6, 2.25, -12);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), new THREE.MeshBasicMaterial({ color: map.neonHex }));
        bulb.position.set(i * 10 - 6, 4.5, -12);
        this.envGroup.add(pole, bulb);
      }
    } else if (map.index === 2) {
      // Alpine Pine Trees
      for (let i = 0; i < 18; i++) {
        const tree = new THREE.Mesh(new THREE.ConeGeometry(1.4, 4.6, 7), propMat);
        tree.position.set(-28 + (i % 6) * 11, 2.3, i < 9 ? -18 - (i % 3) * 1.5 : 17 + (i % 3) * 1.5);
        this.envGroup.add(tree);
      }
    } else if (map.index === 6) {
      // Rail Yard Boxcars
      for (const bz of [-8, 1, 10]) {
        const car = new THREE.Mesh(new THREE.BoxGeometry(10, 3.0, 2.6), propMat);
        car.position.set(-20, 1.5, bz);
        car.castShadow = true;
        this.envGroup.add(car);
      }
    }

    // Glowing Eastern Citadel Skyline (visible on Map 9 & Map 10!)
    if (map.index >= 8) {
      const cit = new THREE.Group();
      const towerMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x0284c7, emissiveIntensity: 0.35 });
      for (let i = 0; i < 9; i++) {
        const h = 14 + (i % 3) * 11;
        const tw = new THREE.Mesh(new THREE.BoxGeometry(4.5, h, 4.5), towerMat);
        tw.position.set(42, h * 0.5, -24 + i * 6);
        cit.add(tw);
      }
      this.citadelGroup = cit;
      this.envGroup.add(cit);
    }

    // Map 10 Suspension Bridge Towers & Opening Blast Gates at (+32, 0)
    if (map.index === 9) {
      const tMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.65, roughness: 0.38 });
      for (const tx of [-16, 18]) {
        for (const tz of [-9.2, 9.2]) {
          const pylon = new THREE.Mesh(new THREE.BoxGeometry(1.8, 16, 1.8), tMat);
          pylon.position.set(tx, 7.5, tz);
          this.envGroup.add(pylon);
        }
      }
      const gateMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x00f5ff, emissiveIntensity: 0.7 });
      this.gateLeft = new THREE.Mesh(new THREE.BoxGeometry(1.2, 9, 8.5), gateMat);
      this.gateLeft.position.set(32, 4.5, -4.5);
      this.gateRight = new THREE.Mesh(new THREE.BoxGeometry(1.2, 9, 8.5), gateMat);
      this.gateRight.position.set(32, 4.5, 4.5);
      this.envGroup.add(this.gateLeft, this.gateRight);
    }

    // Hardpoint Pads
    for (const hp of map.hardpoints) {
      const col = hp.tier === 0 ? 0x00f0ff : hp.tier === 1 ? 0x38bdf8 : 0xfbbf24;
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(1.25, 1.4, 0.24, 16),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, emissive: col, emissiveIntensity: 0.28, roughness: 0.5 })
      );
      pad.position.set(hp.x, hp.tier === 0 ? 2.45 : 0.12, hp.z);
      pad.userData = { hardpointId: hp.id };
      this.envGroup.add(pad);
      this.hardpointMeshes.set(hp.id, pad);
    }

    // Map 8 Explosive Fuel Barrels
    const barrelMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x7f1d1d, emissiveIntensity: 0.4 });
    for (const b of map.barrels) {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 1.5, 12), barrelMat);
      mesh.position.set(b.x, 0.75, b.z);
      mesh.userData = { barrelId: b.id };
      this.envGroup.add(mesh);
      this.barrelMeshes.set(b.id, mesh);
    }

    this.vanGroup.position.set(map.vanX, 0, map.vanZ);
    this.camTarget.set(map.vanX * 0.4, 0, map.vanZ);
  }

  private createTurretMesh(kind: number, tier: number, branch: number): { group: THREE.Group; head: THREE.Group; cone?: THREE.Mesh } {
    const spec = TURRET_SPECS[kind];
    const group = new THREE.Group();
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.72, roughness: 0.35 });
    const accentMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(spec.color),
      emissive: new THREE.Color(spec.color),
      emissiveIntensity: tier >= 3 ? 0.85 : 0.35,
      roughness: 0.3,
      metalness: 0.6,
    });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.12, 0.55, 8), baseMat);
    base.position.y = 0.28;
    group.add(base);

    const head = new THREE.Group();
    head.position.y = 0.85;
    const housing = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.68, 1.3), accentMat);
    housing.castShadow = true;
    head.add(housing);

    let cone: THREE.Mesh | undefined;
    if (kind === 0) {
      const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.6, 8), baseMat);
      b1.rotation.x = Math.PI / 2;
      b1.position.set(tier >= 2 ? -0.2 : 0, 0, 0.9);
      head.add(b1);
      if (tier >= 2) {
        const b2 = b1.clone();
        b2.position.x = 0.2;
        head.add(b2);
      }
    } else if (kind === 2) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 1.35, 10), baseMat);
      tube.rotation.x = 0.55;
      tube.position.set(0, 0.4, 0.35);
      head.add(tube);
    } else if (kind === 3 || kind === 4) {
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.35, 1.6, 10), accentMat);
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
    this.selectedHardpointId = hpId;
    if (hpId === null) {
      this.rangeRing.visible = false;
      return;
    }
    const pad = this.hardpointMeshes.get(hpId);
    if (!pad) return;
    this.rangeRing.position.set(pad.position.x, 0.12, pad.position.z);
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

    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const pt = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(plane, pt)) return { worldPoint: pt };
    return {};
  }

  public updateCameraPosition(dt: number): void {
    this.camShake = Math.max(0, this.camShake - dt * 2.5);
    const dist = this.isOverview ? 66 : this.camDist;
    const pitch = THREE.MathUtils.degToRad(this.isOverview ? 62 : 42);
    const ox = Math.sin(this.camYaw) * Math.cos(pitch) * dist;
    const oy = Math.sin(pitch) * dist;
    const oz = Math.cos(this.camYaw) * Math.cos(pitch) * dist;
    const sx = (Math.random() - 0.5) * this.camShake;
    const sz = (Math.random() - 0.5) * this.camShake;
    this.camera.position.set(this.camTarget.x + ox + sx, this.camTarget.y + oy, this.camTarget.z + oz + sz);
    this.camera.lookAt(this.camTarget);
  }

  public render(bridge: WasmBridge, dt: number): void {
    const h = bridge.hudSnapshot;
    const gState = h[0];
    const phaseNorm = h[1];
    const mapIdx = h[14] | 0;
    const brownout = h[12] > 0.5;
    const minerMode = h[26] | 0;
    const bossPhase = h[20] | 0;
    const map = MAP_SPECS[mapIdx] || MAP_SPECS[0];

    if (mapIdx !== this.builtMapIdx) this.buildMapEnvironment(map);

    // Dynamic Day/Night Lighting & Sky
    if (gState === GS_DAY) {
      const sunAngle = phaseNorm * Math.PI;
      this.sunLight.position.set(Math.cos(sunAngle) * 35, Math.max(6, Math.sin(sunAngle) * 42), 18);
      this.sunLight.intensity = 1.2 + Math.sin(sunAngle) * 1.3;
      this.sunLight.color.setHex(phaseNorm > 0.8 ? 0xff7b3b : 0xfff4d6);
      this.hemiLight.intensity = 0.85;
      this.solarPanelPivot.rotation.z = Math.cos(sunAngle) * 0.25;
      this.scene.background = this.tmpColor.setHex(0x1f2d42);
      (this.scene.fog as THREE.FogExp2).color.setHex(0x1f2d42);
    } else {
      this.sunLight.intensity = 0.22;
      this.hemiLight.intensity = brownout ? 0.3 : 0.48;
      this.solarPanelPivot.rotation.z = 0;
      this.scene.background = this.tmpColor.setHex(brownout ? 0x090b12 : 0x0d1526);
      (this.scene.fog as THREE.FogExp2).color.setHex(brownout ? 0x090b12 : 0x0d1526);
    }

    // Headlight cones & ASIC LEDs
    for (const c of this.headlightCones) c.visible = gState !== GS_DAY && !brownout;
    this.asicLedMat.color.setHex(
      minerMode === 0 ? 0x334155 : minerMode === 1 ? 0x10b981 : minerMode === 2 ? 0xfbbf24 : 0xef4444
    );

    // Cinematic Road-Trip camera & Van animation
    if (gState === GS_ROADTRIP) {
      this.vanGroup.position.set(-16 + phaseNorm * 32, Math.abs(Math.sin(phaseNorm * 40)) * 0.08, 0);
      this.camera.position.set(this.vanGroup.position.x - 14, 7.5, 13);
      this.camera.lookAt(this.vanGroup.position.x + 8, 1.5, 0);
    } else {
      this.vanGroup.position.set(map.vanX, 0, map.vanZ);
      this.updateCameraPosition(dt);
    }

    // Map 10 Citadel Blast Gates opening on Boss Phase 3 / Victory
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

    // Sync Neon Power Cables
    const cCount = bridge.activeCableCount();
    const cBuf = bridge.cableSegments;
    while (this.cableLines.length < cCount) {
      const l = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
        new THREE.LineBasicMaterial({ color: 0x00f0ff })
      );
      this.scene.add(l);
      this.cableLines.push(l);
    }
    for (let i = 0; i < this.cableLines.length; i++) {
      const l = this.cableLines[i];
      if (i >= cCount) { l.visible = false; continue; }
      const cb = i * CABLE_F32_STRIDE;
      const pos = l.geometry.getAttribute('position') as THREE.BufferAttribute;
      pos.setXYZ(0, cBuf[cb + 0], 0.25, cBuf[cb + 1]);
      pos.setXYZ(1, cBuf[cb + 2], 0.25, cBuf[cb + 3]);
      pos.needsUpdate = true;
      const cState = cBuf[cb + 6] | 0;
      const mat = l.material as THREE.LineBasicMaterial;
      mat.color.setHex(
        cState === CS_SEVERED ? 0xef4444 : cState === CS_EMP_ARC ? 0xa855f7 : cState === CS_STRAINED ? 0xffaa00 : 0x00f0ff
      );
      l.visible = true;
    }

    // Sync Zombie InstancedMesh + Dedicated Boss Mesh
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
      if (arch === 8) {
        bossVisible = true;
        this.bossGroup.position.set(zBuf[fb + 0], Math.abs(Math.sin(zBuf[fb + 6])) * 0.25, zBuf[fb + 2]);
        this.bossGroup.rotation.y = zBuf[fb + 3];
        this.bossVentMat.color.setHex(bossPhase >= 3 ? 0xff003c : bossPhase === 2 ? 0xfbbf24 : 0x38bdf8);
        continue;
      }
      const spec = ZOMBIE_SPECS[arch] || ZOMBIE_SPECS[0];
      const bob = Math.abs(Math.sin(zBuf[fb + 6])) * 0.16;
      this.dummy.position.set(zBuf[fb + 0], bob, zBuf[fb + 2]);
      this.dummy.rotation.set(0, zBuf[fb + 3], 0);
      this.dummy.scale.setScalar(zBuf[fb + 4] * (status & ZS_STEALTHED ? 0.85 : 1.0));
      this.dummy.updateMatrix();
      this.zombieInst.setMatrixAt(instIdx, this.dummy.matrix);

      this.tmpColor.set(spec.color);
      if (zBuf[fb + 7] > 0.2) this.tmpColor.setHex(0xffffff);
      else if (status & ZS_STUNNED) this.tmpColor.setHex(0xfde047);
      else if (status & ZS_SLOWED) this.tmpColor.setHex(0x38bdf8);
      else if (status & ZS_BURNING) this.tmpColor.setHex(0xf97316);
      else if (status & ZS_UV_MARKED) this.tmpColor.setHex(0xc084fc);
      this.zombieInst.setColorAt(instIdx, this.tmpColor);
      instIdx++;
    }
    this.zombieInst.count = instIdx;
    this.zombieInst.instanceMatrix.needsUpdate = true;
    if (this.zombieInst.instanceColor) this.zombieInst.instanceColor.needsUpdate = true;
    this.bossGroup.visible = bossVisible;

    // Sync Projectiles InstancedMesh
    const pCount = bridge.activeProjectileCount();
    const pBuf = bridge.projectileTransforms;
    for (let i = 0; i < pCount; i++) {
      const fb = i * PROJ_F32_STRIDE;
      this.dummy.position.set(pBuf[fb + 0], pBuf[fb + 1], pBuf[fb + 2]);
      this.dummy.scale.setScalar(pBuf[fb + 6] === 2 ? 1.8 : 1.0);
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
        this.spawnPopup(x, 3.2, z, 'BREAKER TRIP!', '#ef4444');
        this.camShake = Math.max(this.camShake, 0.7);
      } else if (type === FX_DRONE_DROP) {
        this.spawnPopup(x, 2.2, z, 'CARGO DELIVERED', '#34d399');
      } else if (type === FX_CABLE_SPARK) {
        this.spawnRing(x, 0.3, z, 1.4, 0xffaa00);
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
    mesh.position.set(x, Math.max(0.15, y * 0.25), z);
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
