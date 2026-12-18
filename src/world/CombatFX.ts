import * as THREE from 'three';

interface TracerBolt {
  group: THREE.Group;
  outerMat: THREE.MeshBasicMaterial;
  coreMat: THREE.MeshBasicMaterial;
  outerMesh: THREE.Mesh;
  coreMesh: THREE.Mesh;
  baseRadius: number;
  length: number;
  life: number;
  maxLife: number;
}

interface ShellCasing {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  spin: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface SmokePuff {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vel: THREE.Vector3;
  startScale: number;
  endScale: number;
  initialOpacity: number;
  life: number;
  maxLife: number;
}

interface GroundDecal {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  holdDuration: number;
  fadeDuration: number;
  baseOpacity: number;
}

interface FlameTongue {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  baseX: number;
  baseZ: number;
  baseScaleXZ: number;
  baseScaleY: number;
  phase: number;
  speed: number;
}

interface FirePatch {
  x: number;
  z: number;
  radius: number;
  group: THREE.Group;
  glowMat: THREE.MeshBasicMaterial;
  flames: FlameTongue[];
  light: THREE.PointLight | null;
  smokeCooldown: number;
  age: number;
  duration: number;
}

interface LightningArc {
  group: THREE.Group;
  outerInst: THREE.InstancedMesh;
  coreInst: THREE.InstancedMesh;
  outerMat: THREE.MeshBasicMaterial;
  coreMat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
}

interface ShockDome {
  group: THREE.Group;
  domeMesh: THREE.Mesh;
  domeMat: THREE.MeshBasicMaterial;
  innerMesh: THREE.Mesh | null;
  innerMat: THREE.MeshBasicMaterial | null;
  ringMesh: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  spireMesh: THREE.Mesh | null;
  spireMat: THREE.MeshBasicMaterial | null;
  light: THREE.PointLight | null;
  baseLightIntensity: number;
  startRadius: number;
  endRadius: number;
  age: number;
  duration: number;
}

interface MuzzleBurst {
  group: THREE.Group;
  coreMat: THREE.MeshBasicMaterial;
  flareMat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
}

interface AcidGlob {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  start: THREE.Vector3;
  target: THREE.Vector3;
  age: number;
  duration: number;
}

interface OrbitalBeamFX {
  group: THREE.Group;
  coreMat: THREE.MeshBasicMaterial;
  outerMat: THREE.MeshBasicMaterial;
  ringMesh: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  age: number;
  duration: number;
}

interface NecroPulseFX {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  duration: number;
}

interface FloatingPopup {
  el: HTMLSpanElement;
  worldPos: THREE.Vector3;
  offsetX: number;
  offsetY: number;
  age: number;
  maxLife: number;
  big: boolean;
}

const UP_AXIS = new THREE.Vector3(0, 1, 0);

/**
 * High-impact AAA 3D & 2D combat VFX subsystem for ZomVibe.
 * Reuses shared geometries and enforces strict entity/light/DOM caps for 60fps.
 */
export class CombatFX {
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private overlayContainer: HTMLElement | null;

  // Shared Geometries
  private tracerGeo = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true);
  private casingGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.098, 6);
  private smokeGeo = new THREE.IcosahedronGeometry(0.18, 1);
  private decalGeo = new THREE.PlaneGeometry(1, 1);
  private flameGeo = new THREE.ConeGeometry(0.32, 1.15, 6);
  private fireGlowGeo = new THREE.CircleGeometry(6.0, 28);
  private muzzleCoreGeo = new THREE.SphereGeometry(0.16, 8, 6);
  private muzzleJetGeo = new THREE.ConeGeometry(0.17, 0.82, 6);
  private muzzleSpikeGeo = new THREE.ConeGeometry(0.09, 0.58, 5);
  private lightningSegGeo = new THREE.CylinderGeometry(1, 1, 1, 6, 1, false);
  private fireballSphereGeo = new THREE.SphereGeometry(1, 20, 14);
  private empHemisphereGeo = new THREE.SphereGeometry(1, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.52);
  private shockTorusGeo = new THREE.TorusGeometry(1, 0.065, 10, 48);

  // Shared Materials
  private casingMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    metalness: 0.92,
    roughness: 0.22,
    emissive: 0x713f12,
    emissiveIntensity: 0.25,
  });

  // Procedural Decal & Particle Textures
  private bloodTextures: THREE.CanvasTexture[] = [];
  private scorchTextures: THREE.CanvasTexture[] = [];
  private fireGlowTexture: THREE.CanvasTexture;
  private emberTexture: THREE.CanvasTexture;
  private rainTexture: THREE.CanvasTexture;

  // Active FX Pools
  private tracers: TracerBolt[] = [];
  private casings: ShellCasing[] = [];
  private smokePuffs: SmokePuff[] = [];
  private decals: GroundDecal[] = [];
  private firePatches: FirePatch[] = [];
  private lightningArcs: LightningArc[] = [];
  private shockDomes: ShockDome[] = [];
  private muzzleBursts: MuzzleBurst[] = [];
  private acidGlobs: AcidGlob[] = [];
  private orbitalBeams: OrbitalBeamFX[] = [];
  private necroPulses: NecroPulseFX[] = [];
  private popups: FloatingPopup[] = [];
  private weatherMode: 'rain' | 'snow' | 'ash' | 'spores' = 'rain';
  private acidGlobGeo = new THREE.SphereGeometry(0.28, 8, 8);
  private orbitalCoreGeo = new THREE.CylinderGeometry(0.85, 1.15, 38, 14, 1, true);
  private orbitalOuterGeo = new THREE.CylinderGeometry(2.1, 2.8, 38, 16, 1, true);
  private necroRingGeo = new THREE.RingGeometry(1.1, 1.45, 24);

  // Caps (tightened for massive 60fps waves)
  private static readonly MAX_TRACERS = 44;
  private static readonly MAX_CASINGS = 32;
  private static readonly MAX_SMOKE = 48;
  private static readonly MAX_DECALS = 56;
  private static readonly MAX_MUZZLE_BURSTS = 24;
  private static readonly MAX_LIGHTNING_ARCS = 120;
  private static readonly MAX_POPUPS = 10;

  // Focus-Fire Ping Ring
  private pingGroup: THREE.Group;
  private pingOuterRing: THREE.Mesh;
  private pingInnerRing: THREE.Mesh;
  private pingCrosshairGroup: THREE.Group;
  private pingBeacon: THREE.Mesh;
  private pingOuterMat: THREE.MeshBasicMaterial;
  private pingInnerMat: THREE.MeshBasicMaterial;
  private pingBeaconMat: THREE.MeshBasicMaterial;
  private pingActive = false;
  private pingTime = 0;

  // Atmospheric Night Ash/Embers & Rain Streaks
  private emberPoints: THREE.Points;
  private emberMat: THREE.PointsMaterial;
  private emberPositions: Float32Array;
  private emberVelocities: Float32Array;
  private emberCount = 220;

  private rainPoints: THREE.Points;
  private rainMat: THREE.PointsMaterial;
  private rainPositions: Float32Array;
  private rainVelocities: Float32Array;
  private rainCount = 260;

  // Reusable scratch vectors & matrix (zero per-frame GC churn)
  private tmpVecA = new THREE.Vector3();
  private tmpVecB = new THREE.Vector3();
  private tmpVecC = new THREE.Vector3();
  private tmpVecD = new THREE.Vector3();
  private tmpQuat = new THREE.Quaternion();
  private tmpMatrix = new THREE.Matrix4();

  constructor(
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    overlayContainer: HTMLElement | null
  ) {
    this.scene = scene;
    this.camera = camera;
    this.overlayContainer = overlayContainer;

    // Shift flame cone pivot to exact base (1.15 / 2 = 0.575) so 100% of every flame stands tall above y = 0
    this.flameGeo.translate(0, 0.575, 0);
    // Shift muzzle flash cones to base so starburst & jet radiate outward from muzzle
    this.muzzleJetGeo.translate(0, 0.41, 0);
    this.muzzleSpikeGeo.translate(0, 0.29, 0);
    // Orient expanding shockwave torus flat on the XZ ground plane
    this.shockTorusGeo.rotateX(Math.PI / 2);

    // Pre-generate procedural textures once
    this.bloodTextures = [
      this.createSplatterTexture('blood', 11),
      this.createSplatterTexture('blood', 47),
    ];
    this.scorchTextures = [
      this.createSplatterTexture('scorch', 23),
      this.createSplatterTexture('scorch', 79),
    ];
    this.fireGlowTexture = this.createRadialGlowTexture();
    this.emberTexture = this.createSoftDotTexture();
    this.rainTexture = this.createRainStreakTexture();

    // Build Focus-Fire Tactical Ping Ring
    this.pingGroup = new THREE.Group();
    this.pingGroup.visible = false;

    this.pingOuterMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const outerGeo = new THREE.RingGeometry(1.55, 1.85, 32);
    outerGeo.rotateX(-Math.PI / 2);
    this.pingOuterRing = new THREE.Mesh(outerGeo, this.pingOuterMat);
    this.pingOuterRing.position.y = 0.06;
    this.pingGroup.add(this.pingOuterRing);

    this.pingInnerMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const innerGeo = new THREE.RingGeometry(0.55, 0.78, 24);
    innerGeo.rotateX(-Math.PI / 2);
    this.pingInnerRing = new THREE.Mesh(innerGeo, this.pingInnerMat);
    this.pingInnerRing.position.y = 0.065;
    this.pingGroup.add(this.pingInnerRing);

    // 4 tactical crosshair ticks around ping ring
    this.pingCrosshairGroup = new THREE.Group();
    this.pingCrosshairGroup.position.y = 0.07;
    const tickGeo = new THREE.PlaneGeometry(0.22, 0.75);
    tickGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      const tick = new THREE.Mesh(tickGeo, this.pingOuterMat);
      const angle = (i * Math.PI) / 2;
      tick.position.set(Math.sin(angle) * 2.1, 0, Math.cos(angle) * 2.1);
      tick.rotation.y = angle;
      this.pingCrosshairGroup.add(tick);
    }
    this.pingGroup.add(this.pingCrosshairGroup);

    // Vertical faint tactical target column
    this.pingBeaconMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const beaconGeo = new THREE.CylinderGeometry(0.08, 0.55, 5.5, 12, 1, true);
    beaconGeo.translate(0, 2.75, 0);
    this.pingBeacon = new THREE.Mesh(beaconGeo, this.pingBeaconMat);
    this.pingGroup.add(this.pingBeacon);

    this.scene.add(this.pingGroup);

    // Build Atmospheric Embers/Ash Points
    this.emberPositions = new Float32Array(this.emberCount * 3);
    this.emberVelocities = new Float32Array(this.emberCount * 3);
    const emberColors = new Float32Array(this.emberCount * 3);
    const emberPalette = [
      new THREE.Color(0xf97316),
      new THREE.Color(0xfbbf24),
      new THREE.Color(0xef4444),
      new THREE.Color(0x94a3b8),
    ];

    for (let i = 0; i < this.emberCount; i++) {
      const idx = i * 3;
      this.emberPositions[idx] = (Math.random() - 0.5) * 96;
      this.emberPositions[idx + 1] = Math.random() * 18 + 0.3;
      this.emberPositions[idx + 2] = (Math.random() - 0.5) * 96;

      this.emberVelocities[idx] = 1.4 + Math.random() * 2.2;
      this.emberVelocities[idx + 1] = 0.5 + Math.random() * 1.4;
      this.emberVelocities[idx + 2] = 0.8 + Math.random() * 1.5;

      const c = emberPalette[i % emberPalette.length];
      emberColors[idx] = c.r;
      emberColors[idx + 1] = c.g;
      emberColors[idx + 2] = c.b;
    }

    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute('position', new THREE.BufferAttribute(this.emberPositions, 3));
    emberGeo.setAttribute('color', new THREE.BufferAttribute(emberColors, 3));
    this.emberMat = new THREE.PointsMaterial({
      size: 0.42,
      map: this.emberTexture,
      vertexColors: true,
      transparent: true,
      opacity: 0.25,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.emberPoints = new THREE.Points(emberGeo, this.emberMat);
    this.emberPoints.frustumCulled = false;
    this.scene.add(this.emberPoints);

    // Build Subtle Diagonal Rain Streaks Points
    this.rainPositions = new Float32Array(this.rainCount * 3);
    this.rainVelocities = new Float32Array(this.rainCount * 3);
    for (let i = 0; i < this.rainCount; i++) {
      const idx = i * 3;
      this.rainPositions[idx] = (Math.random() - 0.5) * 100;
      this.rainPositions[idx + 1] = Math.random() * 28 + 0.5;
      this.rainPositions[idx + 2] = (Math.random() - 0.5) * 100;

      this.rainVelocities[idx] = 3.5 + Math.random() * 1.5;
      this.rainVelocities[idx + 1] = -(16 + Math.random() * 6);
      this.rainVelocities[idx + 2] = 2.0 + Math.random() * 1.2;
    }

    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    this.rainMat = new THREE.PointsMaterial({
      color: 0xbae6fd,
      size: 0.72,
      map: this.rainTexture,
      transparent: true,
      opacity: 0.08,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.rainPoints = new THREE.Points(rainGeo, this.rainMat);
    this.rainPoints.frustumCulled = false;
    this.scene.add(this.rainPoints);
  }

  private seededRand(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  private createSplatterTexture(kind: 'blood' | 'scorch', seed: number): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const rand = this.seededRand(seed);
    const cx = size / 2;
    const cy = size / 2;

    if (kind === 'blood') {
      // Irregular dark crimson/arterial central pool
      const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, size * 0.36);
      grad.addColorStop(0, 'rgba(115, 8, 12, 0.97)');
      grad.addColorStop(0.55, 'rgba(158, 16, 20, 0.88)');
      grad.addColorStop(1, 'rgba(85, 6, 10, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      const lobes = 16;
      for (let i = 0; i <= lobes; i++) {
        const a = (i / lobes) * Math.PI * 2;
        const r = size * (0.18 + rand() * 0.15);
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();

      // Radial droplets & splatter streaks
      for (let i = 0; i < 32; i++) {
        const angle = rand() * Math.PI * 2;
        const dist = size * (0.14 + rand() * 0.33);
        const rx = cx + Math.cos(angle) * dist;
        const ry = cy + Math.sin(angle) * dist;
        const radius = 3.5 + rand() * 12;
        ctx.fillStyle = `rgba(${120 + Math.floor(rand() * 50)}, 12, 16, ${0.65 + rand() * 0.32})`;
        ctx.beginPath();
        ctx.ellipse(rx, ry, radius * (0.7 + rand() * 0.7), radius * 0.65, angle, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Charred scorch crater with radial carbon blast rays
      const grad = ctx.createRadialGradient(cx, cy, 6, cx, cy, size * 0.45);
      grad.addColorStop(0, 'rgba(8, 8, 10, 0.95)');
      grad.addColorStop(0.35, 'rgba(20, 18, 18, 0.85)');
      grad.addColorStop(0.7, 'rgba(35, 24, 16, 0.42)');
      grad.addColorStop(1, 'rgba(12, 10, 10, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);

      // Irregular blast rays
      for (let i = 0; i < 22; i++) {
        const angle = rand() * Math.PI * 2;
        const len = size * (0.24 + rand() * 0.22);
        ctx.strokeStyle = `rgba(14, 12, 12, ${0.35 + rand() * 0.4})`;
        ctx.lineWidth = 3 + rand() * 8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(angle) * len, cy + Math.sin(angle) * len);
        ctx.stroke();
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  private createRadialGlowTexture(): THREE.CanvasTexture {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0, 'rgba(255, 190, 70, 0.9)');
    grad.addColorStop(0.4, 'rgba(255, 90, 20, 0.55)');
    grad.addColorStop(0.78, 'rgba(180, 35, 10, 0.18)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  private createSoftDotTexture(): THREE.CanvasTexture {
    const size = 32;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.45, 'rgba(255, 230, 180, 0.65)');
    grad.addColorStop(1, 'rgba(255, 200, 120, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  private createRainStreakTexture(): THREE.CanvasTexture {
    const size = 32;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.strokeStyle = 'rgba(215, 240, 255, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(10, 3);
    ctx.lineTo(22, 29);
    ctx.stroke();
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  public spawnTracerBolt(
    start: THREE.Vector3,
    end: THREE.Vector3,
    colorHex: number,
    thick = false
  ): void {
    if (this.tracers.length >= CombatFX.MAX_TRACERS) {
      const oldest = this.tracers.shift();
      if (oldest) this.disposeTracer(oldest);
    }

    this.tmpVecA.subVectors(end, start);
    const len = this.tmpVecA.length();
    if (len < 0.05) return;

    const dir = this.tmpVecB.copy(this.tmpVecA).divideScalar(len);
    this.tmpQuat.setFromUnitVectors(UP_AXIS, dir);

    const mid = this.tmpVecC.addVectors(start, end).multiplyScalar(0.5);
    const group = new THREE.Group();
    group.position.copy(mid);
    group.quaternion.copy(this.tmpQuat);

    const baseRadius = thick ? 0.165 : 0.115;

    const outerMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: thick ? 0.95 : 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const outerMesh = new THREE.Mesh(this.tracerGeo, outerMat);
    outerMesh.scale.set(baseRadius, len, baseRadius);

    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const coreMesh = new THREE.Mesh(this.tracerGeo, coreMat);
    coreMesh.scale.set(baseRadius * 0.5, len, baseRadius * 0.5);

    group.add(outerMesh, coreMesh);
    this.scene.add(group);

    const maxLife = thick ? 0.18 : 0.155;
    this.tracers.push({
      group,
      outerMat,
      coreMat,
      outerMesh,
      coreMesh,
      baseRadius,
      length: len,
      life: maxLife,
      maxLife,
    });
  }

  private disposeTracer(t: TracerBolt): void {
    this.scene.remove(t.group);
    t.outerMat.dispose();
    t.coreMat.dispose();
  }

  /**
   * Thick glowing electric-violet/cyan piercing beam for Railgun Towers (0.28s).
   */
  public spawnRailBeam(start: THREE.Vector3, end: THREE.Vector3): void {
    if (this.tracers.length >= CombatFX.MAX_TRACERS) {
      const oldest = this.tracers.shift();
      if (oldest) this.disposeTracer(oldest);
    }

    this.tmpVecA.subVectors(end, start);
    const len = this.tmpVecA.length();
    if (len < 0.05) return;

    const dir = this.tmpVecB.copy(this.tmpVecA).divideScalar(len);
    this.tmpQuat.setFromUnitVectors(UP_AXIS, dir);

    const mid = this.tmpVecC.addVectors(start, end).multiplyScalar(0.5);
    const group = new THREE.Group();
    group.position.copy(mid);
    group.quaternion.copy(this.tmpQuat);

    const baseRadius = 0.34;

    const outerMat = new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const outerMesh = new THREE.Mesh(this.tracerGeo, outerMat);
    outerMesh.scale.set(baseRadius, len, baseRadius);

    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const coreMesh = new THREE.Mesh(this.tracerGeo, coreMat);
    coreMesh.scale.set(baseRadius * 0.44, len, baseRadius * 0.44);

    group.add(outerMesh, coreMesh);
    this.scene.add(group);

    const maxLife = 0.28;
    this.tracers.push({
      group,
      outerMat,
      coreMat,
      outerMesh,
      coreMesh,
      baseRadius,
      length: len,
      life: maxLife,
      maxLife,
    });
  }

  /**
   * Bursts 5 expanding fiery orange/yellow flame puffs traveling forward along dir over 0.38s.
   */
  public spawnFlameJet(start: THREE.Vector3, dir: THREE.Vector3, range: number): void {
    const normDir = this.tmpVecA.copy(dir);
    if (normDir.lengthSq() < 0.0001) normDir.set(0, 0, 1);
    else normDir.normalize();

    const flameColors = [0xfef08a, 0xfbbf24, 0xf97316, 0xff5500, 0xea580c];
    const puffCount = 5;
    const baseSpeed = Math.max(8, range / 0.38);

    for (let i = 0; i < puffCount; i++) {
      if (this.smokePuffs.length >= CombatFX.MAX_SMOKE) {
        const oldest = this.smokePuffs.shift();
        if (oldest) {
          this.scene.remove(oldest.mesh);
          oldest.mat.dispose();
        }
      }

      const initialOpacity = 0.88;
      const mat = new THREE.MeshBasicMaterial({
        color: flameColors[i % flameColors.length],
        transparent: true,
        opacity: initialOpacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      const mesh = new THREE.Mesh(this.smokeGeo, mat);
      const stepOffset = i * 0.28;
      mesh.position.set(
        start.x + normDir.x * stepOffset + (Math.random() - 0.5) * 0.22,
        start.y + normDir.y * stepOffset + (Math.random() - 0.5) * 0.14,
        start.z + normDir.z * stepOffset + (Math.random() - 0.5) * 0.22
      );
      const startScale = 0.38 + Math.random() * 0.18;
      mesh.scale.setScalar(startScale);
      this.scene.add(mesh);

      const speedMult = 0.72 + (i / puffCount) * 0.38 + (Math.random() - 0.5) * 0.14;
      const maxLife = 0.36 + Math.random() * 0.04;
      this.smokePuffs.push({
        mesh,
        mat,
        vel: new THREE.Vector3(
          normDir.x * baseSpeed * speedMult + (Math.random() - 0.5) * 2.2,
          1.15 + Math.random() * 0.9,
          normDir.z * baseSpeed * speedMult + (Math.random() - 0.5) * 2.2
        ),
        startScale,
        endScale: startScale * (2.6 + Math.random() * 0.8),
        initialOpacity,
        life: maxLife,
        maxLife,
      });
    }
  }

  /**
   * 3D Starburst Muzzle Flash oriented along the firing vector.
   */
  public spawnMuzzleBurst(pos: THREE.Vector3, dir: THREE.Vector3, colorHex: number): void {
    if (this.muzzleBursts.length >= CombatFX.MAX_MUZZLE_BURSTS) {
      const oldest = this.muzzleBursts.shift();
      if (oldest) {
        this.scene.remove(oldest.group);
        oldest.coreMat.dispose();
        oldest.flareMat.dispose();
      }
    }

    const normDir = this.tmpVecA.copy(dir);
    if (normDir.lengthSq() < 0.0001) normDir.set(0, 0, 1);
    else normDir.normalize();

    this.tmpQuat.setFromUnitVectors(UP_AXIS, normDir);
    const group = new THREE.Group();
    group.position.copy(pos);
    group.quaternion.copy(this.tmpQuat);

    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const flareMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const core = new THREE.Mesh(this.muzzleCoreGeo, coreMat);
    group.add(core);

    const jet = new THREE.Mesh(this.muzzleJetGeo, flareMat);
    group.add(jet);

    const spinOffset = Math.random() * Math.PI * 0.5;
    for (let i = 0; i < 4; i++) {
      const spike = new THREE.Mesh(this.muzzleSpikeGeo, flareMat);
      const angle = spinOffset + (i * Math.PI) / 2;
      spike.rotation.y = angle;
      spike.rotation.z = Math.PI * 0.42;
      group.add(spike);
    }

    group.scale.setScalar(1.45);
    this.scene.add(group);
    this.muzzleBursts.push({
      group,
      coreMat,
      flareMat,
      life: 0.115,
      maxLife: 0.115,
    });
  }

  public spawnShellCasing(pos: THREE.Vector3, rightDir: THREE.Vector3): void {
    if (this.casings.length >= CombatFX.MAX_CASINGS) {
      const oldest = this.casings.shift();
      if (oldest) this.scene.remove(oldest.mesh);
    }

    const mesh = new THREE.Mesh(this.casingGeo, this.casingMat);
    mesh.position.copy(pos);
    mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
    this.scene.add(mesh);

    const sideSpeed = 2.6 + Math.random() * 1.6;
    const dir = this.tmpVecA.copy(rightDir).normalize();
    const vel = new THREE.Vector3(
      dir.x * sideSpeed + (Math.random() - 0.5) * 0.9,
      2.1 + Math.random() * 1.4,
      dir.z * sideSpeed + (Math.random() - 0.5) * 0.9
    );

    const spin = new THREE.Vector3(
      (Math.random() - 0.5) * 28,
      (Math.random() - 0.5) * 28,
      (Math.random() - 0.5) * 28
    );

    this.casings.push({
      mesh,
      vel,
      spin,
      life: 0.85,
      maxLife: 0.85,
    });
  }

  public spawnSmokePuff(pos: THREE.Vector3, count = 2, scale = 1, dark = false): void {
    for (let i = 0; i < count; i++) {
      if (this.smokePuffs.length >= CombatFX.MAX_SMOKE) {
        const oldest = this.smokePuffs.shift();
        if (oldest) {
          this.scene.remove(oldest.mesh);
          oldest.mat.dispose();
        }
      }

      const shade = dark ? (i % 2 === 0 ? 0x1c1f26 : 0x2b303a) : 0xb8c4d4;
      const initialOpacity = dark ? 0.48 + Math.random() * 0.16 : 0.34 + Math.random() * 0.14;
      const mat = new THREE.MeshBasicMaterial({
        color: shade,
        transparent: true,
        opacity: initialOpacity,
        depthWrite: false,
      });

      const mesh = new THREE.Mesh(this.smokeGeo, mat);
      mesh.position.set(
        pos.x + (Math.random() - 0.5) * 0.32 * scale,
        pos.y + (Math.random() - 0.5) * 0.2 * scale,
        pos.z + (Math.random() - 0.5) * 0.32 * scale
      );
      const startScale = (0.48 + Math.random() * 0.28) * scale;
      mesh.scale.setScalar(startScale);
      this.scene.add(mesh);

      const maxLife = dark ? 1.15 + Math.random() * 0.55 : 0.65 + Math.random() * 0.4;
      this.smokePuffs.push({
        mesh,
        mat,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * (dark ? 1.1 : 0.85) + 0.35,
          dark ? 1.85 + Math.random() * 1.45 : 1.05 + Math.random() * 0.85,
          (Math.random() - 0.5) * (dark ? 1.1 : 0.85) + 0.2
        ),
        startScale,
        endScale: startScale * (dark ? 2.9 + Math.random() * 1.1 : 2.4 + Math.random() * 0.9),
        initialOpacity,
        life: maxLife,
        maxLife,
      });
    }
  }

  public spawnGroundDecal(
    x: number,
    z: number,
    kind: 'blood' | 'scorch',
    scale = 1
  ): void {
    if (this.decals.length >= CombatFX.MAX_DECALS) {
      const oldest = this.decals.shift();
      if (oldest) {
        this.scene.remove(oldest.mesh);
        oldest.mat.dispose();
      }
    }

    const pool = kind === 'blood' ? this.bloodTextures : this.scorchTextures;
    const tex = pool[Math.floor(Math.random() * pool.length)];
    const baseOpacity = 0.92;

    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: baseOpacity,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    const mesh = new THREE.Mesh(this.decalGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = Math.random() * Math.PI * 2;
    const baseSize = kind === 'scorch' ? 3.4 * 1.5 : 1.75 * 1.85;
    const size = baseSize * scale * (0.85 + Math.random() * 0.35);
    mesh.scale.set(size, size, 1);
    mesh.position.set(x, 0.045, z);

    this.scene.add(mesh);
    this.decals.push({
      mesh,
      mat,
      age: 0,
      holdDuration: 28.0,
      fadeDuration: 3.0,
      baseOpacity,
    });
  }

  public spawnFirePatch(x: number, z: number, duration = 8.0): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    // Glowing charred orange-red magma carpet (radius 6.0m)
    const glowMat = new THREE.MeshBasicMaterial({
      map: this.fireGlowTexture,
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const glowPlane = new THREE.Mesh(this.fireGlowGeo, glowMat);
    glowPlane.rotation.x = -Math.PI / 2;
    glowPlane.position.y = 0.055;
    group.add(glowPlane);

    // 22 layered roaring flame cones reaching 2.2m - 4.2m tall
    const flames: FlameTongue[] = [];
    const coreColors = [0xfef9c3, 0xfef08a, 0xfde047];
    const outerColors = [0xdc2626, 0xff4500, 0xf97316, 0xfb923c, 0xfbbf24];
    const flameCount = 22;
    for (let i = 0; i < flameCount; i++) {
      const isCore = i < 6;
      const angle = (i / flameCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const dist = isCore ? 0.15 + Math.random() * 1.45 : 1.55 + Math.random() * 3.35;
      const fx = Math.cos(angle) * dist;
      const fz = Math.sin(angle) * dist;

      const mat = new THREE.MeshBasicMaterial({
        color: isCore
          ? coreColors[i % coreColors.length]
          : outerColors[i % outerColors.length],
        transparent: true,
        opacity: isCore ? 0.94 : 0.86,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      const mesh = new THREE.Mesh(this.flameGeo, mat);
      const baseScaleXZ = isCore ? 1.15 + Math.random() * 0.65 : 1.1 + Math.random() * 1.0;
      const baseScaleY = isCore ? 2.6 + Math.random() * 1.0 : 2.0 + Math.random() * 1.25;
      mesh.position.set(fx, 0.04, fz);
      mesh.scale.set(baseScaleXZ, baseScaleY, baseScaleXZ);
      group.add(mesh);

      flames.push({
        mesh,
        mat,
        baseX: fx,
        baseZ: fz,
        baseScaleXZ,
        baseScaleY,
        phase: Math.random() * Math.PI * 2,
        speed: 8.5 + Math.random() * 7.5,
      });
    }

    // Zero runtime PointLight allocs (prevents WebGL shader recompiles)
    const light: THREE.PointLight | null = null;

    this.scene.add(group);
    this.firePatches.push({
      x,
      z,
      radius: 6.0,
      group,
      glowMat,
      flames,
      light,
      smokeCooldown: 0.03,
      age: 0,
      duration,
    });

    // Immediate expanding Aerial Napalm Fireball Dome (radius 1.4m -> 6.8m over 0.65s) + Shockwave Ring
    const domeGroup = new THREE.Group();
    domeGroup.position.set(x, 0.25, z);

    const domeMat = new THREE.MeshBasicMaterial({
      color: 0xff6b1a,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const domeMesh = new THREE.Mesh(this.fireballSphereGeo, domeMat);
    domeMesh.scale.setScalar(1.4);

    const innerMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const innerMesh = new THREE.Mesh(this.fireballSphereGeo, innerMat);
    innerMesh.scale.setScalar(1.4 * 0.68);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(this.shockTorusGeo, ringMat);
    ringMesh.position.y = -0.15;
    ringMesh.scale.setScalar(1.4);

    domeGroup.add(domeMesh, innerMesh, ringMesh);
    this.scene.add(domeGroup);
    this.shockDomes.push({
      group: domeGroup,
      domeMesh,
      domeMat,
      innerMesh,
      innerMat,
      ringMesh,
      ringMat,
      spireMesh: null,
      spireMat: null,
      light: null,
      baseLightIntensity: 0,
      startRadius: 1.4,
      endRadius: 6.8,
      age: 0,
      duration: 0.65,
    });

    // Immediate burst of 10 billowing dark smoke puffs above the fireball
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 + Math.random() * 0.4;
      const dist = Math.random() * 2.8;
      this.tmpVecA.set(
        x + Math.cos(ang) * dist,
        1.35 + Math.random() * 1.4,
        z + Math.sin(ang) * dist
      );
      this.spawnSmokePuff(this.tmpVecA, 1, 2.25 + Math.random() * 0.65, true);
    }
  }

  public getActiveFirePatches(): { x: number; z: number; radius: number }[] {
    return this.firePatches.map((p) => ({ x: p.x, z: p.z, radius: p.radius }));
  }

  private disposeLightningArc(arc: LightningArc): void {
    this.scene.remove(arc.group);
    arc.outerInst.dispose();
    arc.coreInst.dispose();
    arc.outerMat.dispose();
    arc.coreMat.dispose();
  }

  public spawnLightningArc(
    start: THREE.Vector3,
    end: THREE.Vector3,
    life = 0.45,
    outerHex = 0x22d3ee,
    coreHex = 0xffffff
  ): void {
    const segments = 9;
    const points: THREE.Vector3[] = [];
    const span = this.tmpVecA.subVectors(end, start);
    const len = span.length();
    if (len < 0.1) return;

    // Perpendicular basis for jagged lightning offsets
    const dir = this.tmpVecB.copy(span).divideScalar(len);
    const perpA = new THREE.Vector3(-dir.z, 0.25, dir.x).normalize();
    const perpB = new THREE.Vector3().crossVectors(dir, perpA).normalize();

    const jitterAmp = Math.min(1.3, len * 0.16);
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const pt = new THREE.Vector3().lerpVectors(start, end, t);
      if (i > 0 && i < segments) {
        const envelope = Math.sin(t * Math.PI);
        const offA = (Math.random() - 0.5) * 2 * jitterAmp * envelope;
        const offB = (Math.random() - 0.5) * 1.35 * jitterAmp * envelope;
        pt.addScaledVector(perpA, offA).addScaledVector(perpB, offB);
      }
      points.push(pt);
    }

    if (this.lightningArcs.length >= CombatFX.MAX_LIGHTNING_ARCS) {
      const oldest = this.lightningArcs.shift();
      if (oldest) this.disposeLightningArc(oldest);
    }

    const outerMat = new THREE.MeshBasicMaterial({
      color: outerHex,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const coreMat = new THREE.MeshBasicMaterial({
      color: coreHex,
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const outerInst = new THREE.InstancedMesh(this.lightningSegGeo, outerMat, segments);
    const coreInst = new THREE.InstancedMesh(this.lightningSegGeo, coreMat, segments);
    outerInst.frustumCulled = false;
    coreInst.frustumCulled = false;

    for (let i = 0; i < segments; i++) {
      const p0 = points[i];
      const p1 = points[i + 1];
      this.tmpVecA.subVectors(p1, p0);
      const segLen = Math.max(0.05, this.tmpVecA.length());
      this.tmpVecB.copy(this.tmpVecA).divideScalar(segLen);
      this.tmpQuat.setFromUnitVectors(UP_AXIS, this.tmpVecB);
      this.tmpVecC.addVectors(p0, p1).multiplyScalar(0.5);

      const paddedLen = segLen + 0.08;
      this.tmpVecD.set(0.14, paddedLen, 0.14);
      this.tmpMatrix.compose(this.tmpVecC, this.tmpQuat, this.tmpVecD);
      outerInst.setMatrixAt(i, this.tmpMatrix);

      this.tmpVecD.set(0.055, paddedLen, 0.055);
      this.tmpMatrix.compose(this.tmpVecC, this.tmpQuat, this.tmpVecD);
      coreInst.setMatrixAt(i, this.tmpMatrix);
    }
    outerInst.instanceMatrix.needsUpdate = true;
    coreInst.instanceMatrix.needsUpdate = true;

    const group = new THREE.Group();
    group.add(outerInst, coreInst);
    this.scene.add(group);

    this.lightningArcs.push({
      group,
      outerInst,
      coreInst,
      outerMat,
      coreMat,
      life,
      maxLife: life,
    });
  }

  /**
   * Fires 14 thick volumetric 3D jagged cyan lightning bolts radiating across all 4 avenues
   * (r = 7m -> 28m) + cross-ring arcs + expanding 3D Cyan Electric Shockwave Dome + Tesla Spire Flash.
   */
  public spawnEmpArcRing(origin = new THREE.Vector3(0, 3.4, 0)): void {
    const boltCount = 8;
    const innerPts: THREE.Vector3[] = [];

    for (let i = 0; i < boltCount; i++) {
      const angle = (i / boltCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.1;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);

      const inner = new THREE.Vector3(cos * 7.0, 1.85, sin * 7.0);
      const outer = new THREE.Vector3(cos * 28.0, 0.55, sin * 28.0);

      innerPts.push(inner);

      // Radial jagged street bolt (7m -> 28m)
      this.spawnLightningArc(inner, outer, 0.42);
    }

    // Compact cross-ring arcs (kept to <= 10 bolts total with radial arcs)
    for (let i = 0; i < 2; i++) {
      const a = i * 4;
      const b = (a + 1) % boltCount;
      this.spawnLightningArc(innerPts[a], innerPts[b], 0.36);
    }

    // Crisp translucent Cyan Electric Shockwave Dome + Ring (balanced opacity so battlefield stays readable)
    const empGroup = new THREE.Group();
    empGroup.position.set(origin.x, 0.08, origin.z);

    const domeMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const domeMesh = new THREE.Mesh(this.empHemisphereGeo, domeMat);
    domeMesh.scale.setScalar(2.5);

    const innerMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const innerMesh = new THREE.Mesh(this.empHemisphereGeo, innerMat);
    innerMesh.scale.setScalar(2.5 * 0.92);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(this.shockTorusGeo, ringMat);
    ringMesh.position.y = 0.25;
    ringMesh.scale.setScalar(2.5);

    // Central Tesla Spire Flash
    const spireMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const spireMesh = new THREE.Mesh(this.fireballSphereGeo, spireMat);
    spireMesh.position.y = Math.max(0.5, origin.y);
    spireMesh.scale.setScalar(2.1);

    empGroup.add(domeMesh, innerMesh, ringMesh, spireMesh);
    this.scene.add(empGroup);
    this.shockDomes.push({
      group: empGroup,
      domeMesh,
      domeMat,
      innerMesh,
      innerMat,
      ringMesh,
      ringMat,
      spireMesh,
      spireMat,
      light: null,
      baseLightIntensity: 0,
      startRadius: 2.5,
      endRadius: 28.0,
      age: 0,
      duration: 0.48,
    });
  }

  public setWeatherMode(mode: 'rain' | 'snow' | 'ash' | 'spores'): void {
    this.weatherMode = mode;
    if (mode === 'snow') {
      this.rainMat.color.setHex(0xf0f9ff);
      this.rainMat.size = 0.95;
      this.emberMat.color.setHex(0xbae6fd);
      this.emberMat.size = 0.48;
    } else if (mode === 'ash') {
      this.rainMat.color.setHex(0xfdba74);
      this.rainMat.size = 0.55;
      this.emberMat.color.setHex(0xff6b1a);
      this.emberMat.size = 0.62;
    } else if (mode === 'spores') {
      this.rainMat.color.setHex(0x4ade80);
      this.rainMat.size = 0.65;
      this.emberMat.color.setHex(0x86efac);
      this.emberMat.size = 0.56;
    } else {
      this.rainMat.color.setHex(0xbae6fd);
      this.rainMat.size = 0.72;
      this.emberMat.color.setHex(0xffffff);
      this.emberMat.size = 0.42;
    }
  }

  public spawnCryoArc(start: THREE.Vector3, end: THREE.Vector3): void {
    this.spawnLightningArc(start, end, 0.22, 0x38bdf8, 0xf0f9ff);
  }

  public spawnAcidGlob(start: THREE.Vector3, target: THREE.Vector3): void {
    if (this.acidGlobs.length >= 16) {
      const oldest = this.acidGlobs.shift();
      if (oldest) {
        this.scene.remove(oldest.mesh);
        oldest.mat.dispose();
      }
    }
    const mat = new THREE.MeshBasicMaterial({ color: 0x4ade80 });
    const mesh = new THREE.Mesh(this.acidGlobGeo, mat);
    mesh.position.copy(start);
    this.scene.add(mesh);
    this.acidGlobs.push({
      mesh,
      mat,
      start: start.clone(),
      target: target.clone(),
      age: 0,
      duration: 0.65,
    });
  }

  public spawnOrbitalBeam(target: THREE.Vector3): void {
    const group = new THREE.Group();
    group.position.set(target.x, 0, target.z);

    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xf0f9ff,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const core = new THREE.Mesh(this.orbitalCoreGeo, coreMat);
    core.position.y = 19;

    const outerMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const outer = new THREE.Mesh(this.orbitalOuterGeo, outerMat);
    outer.position.y = 19;

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const ringMesh = new THREE.Mesh(this.shockTorusGeo, ringMat);
    ringMesh.position.y = 0.25;

    group.add(core, outer, ringMesh);
    this.scene.add(group);
    this.orbitalBeams.push({
      group,
      coreMat,
      outerMat,
      ringMesh,
      ringMat,
      age: 0,
      duration: 1.15,
    });
  }

  public spawnNecroPulse(pos: THREE.Vector3): void {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xc084fc,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(this.necroRingGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, 0.14, pos.z);
    this.scene.add(mesh);
    this.necroPulses.push({ mesh, mat, age: 0, duration: 0.85 });
  }

  public setFocusPing(x: number, z: number): void {
    this.pingGroup.position.set(x, 0, z);
    this.pingGroup.visible = true;
    this.pingActive = true;
    this.pingTime = 0;
  }

  public clearFocusPing(): void {
    this.pingActive = false;
    this.pingGroup.visible = false;
  }

  public spawnFloatingText(
    worldPos: THREE.Vector3,
    text: string,
    colorCss: string,
    big = false
  ): void {
    if (!this.overlayContainer) return;

    // Skip if behind camera
    this.tmpVecA.copy(worldPos).project(this.camera);
    if (this.tmpVecA.z > 1 || this.tmpVecA.z < -1) return;

    if (this.popups.length >= CombatFX.MAX_POPUPS) {
      const oldest = this.popups.shift();
      if (oldest) oldest.el.remove();
    }

    const span = document.createElement('span');
    span.className = big ? 'fx-float big' : 'fx-float';
    span.textContent = text;
    span.style.position = 'absolute';
    span.style.pointerEvents = 'none';
    span.style.color = colorCss;
    span.style.left = '0px';
    span.style.top = '0px';
    span.style.willChange = 'transform, opacity';

    const popup: FloatingPopup = {
      el: span,
      worldPos: worldPos.clone(),
      offsetX: (Math.random() - 0.5) * 52, // ±26px horizontal stagger
      offsetY: (Math.random() - 0.5) * 28, // ±14px vertical stagger
      age: 0,
      maxLife: 0.85,
      big,
    };

    this.positionPopup(popup);
    this.overlayContainer.appendChild(span);
    this.popups.push(popup);
  }

  private positionPopup(popup: FloatingPopup): void {
    if (!this.overlayContainer) return;
    const width = this.overlayContainer.clientWidth || window.innerWidth;
    const height = this.overlayContainer.clientHeight || window.innerHeight;

    this.tmpVecA.copy(popup.worldPos);
    this.tmpVecA.y += popup.age * 1.75;
    this.tmpVecA.project(this.camera);

    if (this.tmpVecA.z > 1 || this.tmpVecA.z < -1) {
      popup.el.style.display = 'none';
      return;
    }

    popup.el.style.display = '';
    const sx = (this.tmpVecA.x * 0.5 + 0.5) * width + popup.offsetX;
    const sy = (-this.tmpVecA.y * 0.5 + 0.5) * height + popup.offsetY;
    const t = Math.min(1, popup.age / popup.maxLife);
    const scale = popup.big ? 1.0 + Math.sin(Math.min(1, t * 4) * Math.PI) * 0.18 : 1.0;

    popup.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%) scale(${scale.toFixed(2)})`;
    popup.el.style.opacity = t > 0.6 ? Math.max(0, (1 - t) / 0.4).toFixed(2) : '1';
  }

  public update(dt: number, sunFactor: number): void {
    const clampedDt = Math.min(dt, 0.1);

    // 1. Update Volumetric Tracer Bolts
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const b = this.tracers[i];
      b.life -= clampedDt;
      if (b.life <= 0) {
        this.disposeTracer(b);
        this.tracers.splice(i, 1);
        continue;
      }
      const ratio = b.life / b.maxLife;
      b.outerMat.opacity = ratio * 0.9;
      b.coreMat.opacity = ratio * 1.0;
      const r = b.baseRadius * (0.55 + 0.45 * ratio);
      b.outerMesh.scale.set(r, b.length, r);
      b.coreMesh.scale.set(r * 0.5, b.length, r * 0.5);
    }

    // 1b. Update 3D Starburst Muzzle Flashes
    for (let i = this.muzzleBursts.length - 1; i >= 0; i--) {
      const mb = this.muzzleBursts[i];
      mb.life -= clampedDt;
      if (mb.life <= 0) {
        this.scene.remove(mb.group);
        mb.coreMat.dispose();
        mb.flareMat.dispose();
        this.muzzleBursts.splice(i, 1);
        continue;
      }
      const ratio = mb.life / mb.maxLife;
      const pulseScale = 1.45 * (0.85 + (1 - ratio) * 0.65);
      mb.group.scale.setScalar(pulseScale);
      mb.coreMat.opacity = ratio;
      mb.flareMat.opacity = ratio * 0.94;
    }

    // 2. Update Spinning Brass Shell Casings
    for (let i = this.casings.length - 1; i >= 0; i--) {
      const c = this.casings[i];
      c.life -= clampedDt;
      if (c.life <= 0) {
        this.scene.remove(c.mesh);
        this.casings.splice(i, 1);
        continue;
      }

      c.vel.y -= 14.5 * clampedDt;
      c.mesh.position.addScaledVector(c.vel, clampedDt);
      c.mesh.rotation.x += c.spin.x * clampedDt;
      c.mesh.rotation.y += c.spin.y * clampedDt;
      c.mesh.rotation.z += c.spin.z * clampedDt;

      if (c.mesh.position.y < 0.035) {
        c.mesh.position.y = 0.035;
        if (c.vel.y < 0) {
          c.vel.y = -c.vel.y * 0.42;
          c.vel.x *= 0.65;
          c.vel.z *= 0.65;
          c.spin.multiplyScalar(0.6);
        }
      }

      // Shrink gracefully in final 0.15s (keeps 1 shared material for all casings!)
      if (c.life < 0.15) {
        c.mesh.scale.setScalar(Math.max(0.01, c.life / 0.15));
      }
    }

    // 3. Update Muzzle & Fire Smoke Puffs
    for (let i = this.smokePuffs.length - 1; i >= 0; i--) {
      const s = this.smokePuffs[i];
      s.life -= clampedDt;
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        s.mat.dispose();
        this.smokePuffs.splice(i, 1);
        continue;
      }
      const progress = 1 - s.life / s.maxLife;
      s.mesh.position.addScaledVector(s.vel, clampedDt);
      const scale = s.startScale + (s.endScale - s.startScale) * progress;
      s.mesh.scale.setScalar(scale);
      s.mat.opacity = s.initialOpacity * Math.pow(1 - progress, 1.35);
    }

    // 4. Update Persistent Ground Decals (22s hold then smooth fade)
    for (let i = this.decals.length - 1; i >= 0; i--) {
      const d = this.decals[i];
      d.age += clampedDt;
      if (d.age > d.holdDuration) {
        const fadeT = (d.age - d.holdDuration) / d.fadeDuration;
        if (fadeT >= 1) {
          this.scene.remove(d.mesh);
          d.mat.dispose();
          this.decals.splice(i, 1);
          continue;
        }
        d.mat.opacity = d.baseOpacity * (1 - fadeT);
      }
    }

    // 5. Update Burning Napalm Fire Patches
    for (let i = this.firePatches.length - 1; i >= 0; i--) {
      const fp = this.firePatches[i];
      fp.age += clampedDt;
      if (fp.age >= fp.duration) {
        this.scene.remove(fp.group);
        fp.glowMat.dispose();
        for (const f of fp.flames) f.mat.dispose();
        this.firePatches.splice(i, 1);
        continue;
      }

      const remaining = fp.duration - fp.age;
      const fade = remaining < 1.1 ? Math.max(0, remaining / 1.1) : 1.0;

      fp.glowMat.opacity = (0.78 + Math.sin(fp.age * 11) * 0.12) * fade;

      for (const f of fp.flames) {
        const t = fp.age * f.speed + f.phase;
        const flickerY = 0.78 + Math.sin(t) * 0.28 + Math.cos(t * 1.7) * 0.14;
        const flickerXZ = 0.88 + Math.cos(t * 1.3) * 0.14;
        f.mesh.scale.set(
          f.baseScaleXZ * flickerXZ * fade,
          f.baseScaleY * flickerY * fade,
          f.baseScaleXZ * flickerXZ * fade
        );
        f.mesh.rotation.z = Math.sin(t * 0.9) * 0.16;
        f.mesh.rotation.x = Math.cos(t * 1.1) * 0.14;
        f.mat.opacity = (0.68 + Math.sin(t * 1.5) * 0.16) * fade;
      }

      if (fp.light) {
        const burst = fp.age < 0.65 ? (1 - fp.age / 0.65) * 4.5 : 0;
        fp.light.intensity =
          (5.2 + burst + Math.sin(fp.age * 17) * 1.1 + Math.cos(fp.age * 29) * 0.6) * fade;
      }

      fp.smokeCooldown -= clampedDt;
      if (fp.smokeCooldown <= 0 && fade > 0.2) {
        fp.smokeCooldown = 0.1 + Math.random() * 0.08;
        this.tmpVecA.set(
          fp.x + (Math.random() - 0.5) * 4.2,
          1.35,
          fp.z + (Math.random() - 0.5) * 4.2
        );
        this.spawnSmokePuff(this.tmpVecA, 2, 2.05, true);
      }
    }

    // 5b. Update Expanding Napalm Fireball & EMP Shockwave Domes
    for (let i = this.shockDomes.length - 1; i >= 0; i--) {
      const d = this.shockDomes[i];
      d.age += clampedDt;
      if (d.age >= d.duration) {
        this.scene.remove(d.group);
        d.domeMat.dispose();
        d.innerMat?.dispose();
        d.ringMat.dispose();
        d.spireMat?.dispose();
        this.shockDomes.splice(i, 1);
        continue;
      }

      const t = d.age / d.duration;
      const eased = 1 - Math.pow(1 - t, 2.1);
      const r = d.startRadius + (d.endRadius - d.startRadius) * eased;
      const fade = Math.pow(1 - t, 1.35);

      d.domeMesh.scale.setScalar(r);
      d.domeMat.opacity = (d.spireMesh ? 0.56 : 0.78) * fade;

      if (d.innerMesh && d.innerMat) {
        d.innerMesh.scale.setScalar(r * (d.spireMesh ? 0.92 : 0.68));
        d.innerMat.opacity = (d.spireMesh ? 0.36 : 0.92) * Math.pow(1 - t, 1.75);
      }

      d.ringMesh.scale.setScalar(r * 1.04);
      d.ringMat.opacity = 0.96 * fade;

      if (d.spireMesh && d.spireMat) {
        const spireScale = 2.4 + eased * 2.8;
        d.spireMesh.scale.set(spireScale, spireScale * 1.25, spireScale);
        d.spireMat.opacity = Math.pow(1 - t, 2.0);
      }

      if (d.light) {
        d.light.intensity = d.baseLightIntensity * Math.pow(1 - t, 1.8);
      }
    }

    // 6. Update Volumetric 3D Tesla Lightning Arcs
    for (let i = this.lightningArcs.length - 1; i >= 0; i--) {
      const arc = this.lightningArcs[i];
      arc.life -= clampedDt;
      if (arc.life <= 0) {
        this.disposeLightningArc(arc);
        this.lightningArcs.splice(i, 1);
        continue;
      }
      const ratio = arc.life / arc.maxLife;
      const flicker = 0.76 + Math.random() * 0.24;
      arc.coreMat.opacity = ratio * flicker;
      arc.outerMat.opacity = ratio * 0.9 * flicker;
    }

    // 7. Update Focus-Fire Ping Ring
    if (this.pingActive) {
      this.pingTime += clampedDt;
      const pulse = 1 + Math.sin(this.pingTime * 6.5) * 0.14;
      const innerPulse = 0.75 + ((this.pingTime * 1.9) % 1) * 0.75;

      this.pingOuterRing.scale.setScalar(pulse);
      this.pingCrosshairGroup.rotation.y += clampedDt * 1.6;
      this.pingInnerRing.scale.setScalar(innerPulse);
      this.pingInnerMat.opacity = Math.max(0.15, 1.0 - ((this.pingTime * 1.9) % 1));
      this.pingBeaconMat.opacity = 0.16 + Math.sin(this.pingTime * 5) * 0.08;
    }

    // 8. Update Atmospheric Embers/Ash & Scenario Weather Streaks
    const nightWeight = THREE.MathUtils.clamp((0.55 - sunFactor) / 0.45, 0, 1);
    if (this.weatherMode === 'snow') {
      this.emberMat.opacity = 0.26 + nightWeight * 0.28;
      this.rainMat.opacity = 0.48 + nightWeight * 0.22;
    } else if (this.weatherMode === 'ash') {
      this.emberMat.opacity = 0.45 + nightWeight * 0.38;
      this.rainMat.opacity = 0.22 + nightWeight * 0.16;
    } else if (this.weatherMode === 'spores') {
      this.emberMat.opacity = 0.34 + nightWeight * 0.36;
      this.rainMat.opacity = 0.2 + nightWeight * 0.2;
    } else {
      this.emberMat.opacity = 0.12 + nightWeight * 0.62;
      this.rainMat.opacity = 0.03 + nightWeight * 0.24;
    }

    const emberSpeedMult =
      this.weatherMode === 'snow'
        ? 0.45
        : this.weatherMode === 'spores'
        ? 0.55
        : 0.7 + nightWeight * 0.75;
    for (let i = 0; i < this.emberCount; i++) {
      const idx = i * 3;
      this.emberPositions[idx] += this.emberVelocities[idx] * emberSpeedMult * clampedDt;
      this.emberPositions[idx + 1] += this.emberVelocities[idx + 1] * emberSpeedMult * clampedDt;
      this.emberPositions[idx + 2] += this.emberVelocities[idx + 2] * emberSpeedMult * clampedDt;

      if (this.emberPositions[idx] > 48) this.emberPositions[idx] = -48;
      if (this.emberPositions[idx + 1] > 19) this.emberPositions[idx + 1] = 0.3;
      if (this.emberPositions[idx + 2] > 48) this.emberPositions[idx + 2] = -48;
    }
    (this.emberPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;

    const rainSpeedMult =
      this.weatherMode === 'snow'
        ? 0.22
        : this.weatherMode === 'spores'
        ? 0.18
        : 0.8 + nightWeight * 0.55;
    for (let i = 0; i < this.rainCount; i++) {
      const idx = i * 3;
      this.rainPositions[idx] += this.rainVelocities[idx] * rainSpeedMult * clampedDt;
      this.rainPositions[idx + 1] += this.rainVelocities[idx + 1] * rainSpeedMult * clampedDt;
      this.rainPositions[idx + 2] += this.rainVelocities[idx + 2] * rainSpeedMult * clampedDt;

      if (this.rainPositions[idx + 1] < 0.2) {
        this.rainPositions[idx] = (Math.random() - 0.5) * 100;
        this.rainPositions[idx + 1] = 26 + Math.random() * 6;
        this.rainPositions[idx + 2] = (Math.random() - 0.5) * 100;
      }
    }
    (this.rainPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;

    // 8b. Update Arcing Acid Globs, Orbital Ion Beams & Necro Ritual Pulses
    for (let i = this.acidGlobs.length - 1; i >= 0; i--) {
      const ag = this.acidGlobs[i];
      ag.age += clampedDt;
      if (ag.age >= ag.duration) {
        this.scene.remove(ag.mesh);
        ag.mat.dispose();
        this.acidGlobs.splice(i, 1);
        continue;
      }
      const t = ag.age / ag.duration;
      ag.mesh.position.lerpVectors(ag.start, ag.target, t);
      ag.mesh.position.y += Math.sin(t * Math.PI) * 5.2;
    }

    for (let i = this.orbitalBeams.length - 1; i >= 0; i--) {
      const ob = this.orbitalBeams[i];
      ob.age += clampedDt;
      if (ob.age >= ob.duration) {
        this.scene.remove(ob.group);
        ob.coreMat.dispose();
        ob.outerMat.dispose();
        ob.ringMat.dispose();
        this.orbitalBeams.splice(i, 1);
        continue;
      }
      const t = ob.age / ob.duration;
      const fade = 1 - Math.pow(t, 1.8);
      ob.coreMat.opacity = 0.96 * fade;
      ob.outerMat.opacity = 0.65 * fade;
      ob.ringMesh.scale.setScalar(1.2 + t * 8.5);
      ob.ringMat.opacity = 0.92 * fade;
    }

    for (let i = this.necroPulses.length - 1; i >= 0; i--) {
      const np = this.necroPulses[i];
      np.age += clampedDt;
      if (np.age >= np.duration) {
        this.scene.remove(np.mesh);
        np.mat.dispose();
        this.necroPulses.splice(i, 1);
        continue;
      }
      const t = np.age / np.duration;
      np.mesh.scale.setScalar(1 + t * 3.8);
      np.mat.opacity = 0.9 * (1 - t);
    }

    // 9. Update 3D-to-2D Floating Combat Popups
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.age += clampedDt;
      if (p.age >= p.maxLife) {
        p.el.remove();
        this.popups.splice(i, 1);
        continue;
      }
      this.positionPopup(p);
    }
  }
}
