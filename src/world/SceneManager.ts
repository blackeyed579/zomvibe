import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ScenarioConfig } from '../state/GameState';
import { ProceduralTextures } from './ProceduralTextures';
import { CityEnvironment } from './CityEnvironment';

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface Shockwave {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

interface MuzzleFlash {
  light: THREE.PointLight;
  mesh: THREE.Mesh;
  life: number;
  baseIntensity: number;
}

export class SceneManager {
  public scene: THREE.Scene;
  public camera: THREE.PerspectiveCamera;
  public renderer: THREE.WebGLRenderer;
  public composer: EffectComposer | null = null;
  public bloomEnabled = false;
  public dirty = true;
  public contextLost = false;
  public textures: ProceduralTextures;
  private cityEnv!: CityEnvironment;

  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private ambientLight: THREE.HemisphereLight;
  private bunkerSpotLight: THREE.PointLight;
  private perimeterFloodLights: THREE.PointLight[] = [];
  private sunOrb!: THREE.Mesh;
  private starField!: THREE.Points;
  private radarSweepMesh!: THREE.Mesh;
  private groundMat!: THREE.MeshStandardMaterial;
  private activeScenarioId = 'outpost';

  // Smoothly damped orbit camera spherical coordinates
  private camRadius = 38;
  private camTheta = Math.PI * 0.27;
  private camPhi = Math.PI * 0.31;
  private targetRadius = 38;
  private targetTheta = Math.PI * 0.27;
  private targetPhi = Math.PI * 0.31;
  private shakeIntensity = 0;

  private raycaster = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  private isDragging = false;
  private prevMouse = { x: 0, y: 0 };
  private activePointers = new Map<number, { x: number; y: number }>();
  private lastPinchDist = 0;

  private particles: Particle[] = [];
  private shockwaves: Shockwave[] = [];
  private muzzleFlashes: MuzzleFlash[] = [];
  private muzzleFlashCursor = 0;
  private particleMats = new Map<number, THREE.MeshBasicMaterial>();
  private particleGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
  private flashGeo = new THREE.SphereGeometry(0.24, 6, 6);

  private static readonly MAX_PARTICLES = 90;
  private static readonly MAX_SHOCKWAVES = 14;
  private static readonly MAX_MUZZLE_LIGHTS = 2;
  private static readonly MIN_CAM_RADIUS = 20;
  private static readonly MAX_CAM_RADIUS = 138;

  // Reusable scratch colors (zero per-frame GC allocations)
  private readonly daySkyColor = new THREE.Color(0x88c2f7);
  private readonly nightSkyColor = new THREE.Color(0x0b1322);
  private readonly currentSkyColor = new THREE.Color(0x88c2f7);
  private readonly daySunColor = new THREE.Color(0xfff6dc);
  private readonly nightMoonColor = new THREE.Color(0x7fb4ff);
  private readonly whiteColor = new THREE.Color(0xffffff);
  private readonly dayGroundColor = new THREE.Color(0xb8a389);

  constructor(canvas: HTMLCanvasElement) {
    this.textures = new ProceduralTextures();

    this.scene = new THREE.Scene();
    this.scene.background = this.currentSkyColor;
    this.scene.fog = new THREE.FogExp2(0x88c2f7, 0.0014);

    this.camera = new THREE.PerspectiveCamera(
      45,
      window.innerWidth / window.innerHeight,
      0.5,
      420
    );

    const ua = navigator.userAgent;
    const isSafari = /Safari/i.test(ua) && !/Chrome|Chromium|CriOS|Edg|OPR|Android/i.test(ua);
    const isMobile = window.innerWidth <= 820 || /iPhone|iPad|iPod|Android/i.test(ua);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !isMobile,
      powerPreference: 'default',
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(
      isSafari || isMobile ? 1 : Math.min(window.devicePixelRatio, 1.25)
    );
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.38;

    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.contextLost = true;
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.contextLost = false;
      this.dirty = true;
    });

    // Multi-point Tactical Lighting
    this.ambientLight = new THREE.HemisphereLight(0xffffff, 0xb8a389, 2.35);
    this.scene.add(this.ambientLight);

    this.sunLight = new THREE.DirectionalLight(0xfff6dc, 5.2);
    this.sunLight.position.set(34, 48, 28);
    this.sunLight.castShadow = true;
    const shadowSize = isSafari || isMobile ? 512 : 1024;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.sunLight.shadow.bias = -0.0005;
    const d = 42;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 150;
    this.scene.add(this.sunLight);

    // Cool cyan rim light from opposite angle for crisp 3D silhouette separation
    this.rimLight = new THREE.DirectionalLight(0x38bdf8, 0.95);
    this.rimLight.position.set(-35, 22, -28);
    this.scene.add(this.rimLight);

    this.bunkerSpotLight = new THREE.PointLight(0x38bdf8, 2.2, 54);
    this.bunkerSpotLight.position.set(0, 11, 0);
    this.scene.add(this.bunkerSpotLight);

    // 2 Diagonal Perimeter Stadium Floodlights illuminating the kill-zone at night
    const floodAngles = [Math.PI * 0.25, Math.PI * 1.25];
    for (const ang of floodAngles) {
      const fl = new THREE.PointLight(0xdbeafe, 0.0, 58, 1.25);
      fl.position.set(Math.cos(ang) * 23, 10.5, Math.sin(ang) * 23);
      this.scene.add(fl);
      this.perimeterFloodLights.push(fl);
    }

    // Pre-allocate 2 persistent pooled dynamic flash lights & spheres (zero shader recompiles)
    for (let i = 0; i < SceneManager.MAX_MUZZLE_LIGHTS; i++) {
      const light = new THREE.PointLight(0xfbbf24, 0, 14);
      light.visible = false;
      const mat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
      const mesh = new THREE.Mesh(this.flashGeo, mat);
      mesh.visible = false;
      mesh.scale.setScalar(1.5);
      this.scene.add(light, mesh);
      this.muzzleFlashes.push({ light, mesh, life: 0, baseIntensity: 4.6 });
    }

    this.buildSkyAndStars();
    this.buildEnvironment();
    this.cityEnv = new CityEnvironment(this.scene, this.textures);
    this.resetCamera();
    this.camRadius = this.targetRadius;
    this.camTheta = this.targetTheta;
    this.camPhi = this.targetPhi;
    this.updateCameraPosition();
    this.bindInput(canvas);

    window.addEventListener('resize', () => this.onResize());
  }

  private buildSkyAndStars(): void {
    // 3D Starfield dome (fades in during night waves)
    const starCount = 700;
    const positions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 135 + Math.random() * 45;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.44;
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi) + 8;
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xe2e8f0,
      size: 0.9,
      transparent: true,
      opacity: 0.1,
      fog: false,
    });
    this.starField = new THREE.Points(starGeo, starMat);
    this.scene.add(this.starField);

    // Visible Celestial Sun / Moon Orb
    const orbGeo = new THREE.SphereGeometry(4.2, 20, 20);
    const orbMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, fog: false });
    this.sunOrb = new THREE.Mesh(orbGeo, orbMat);
    this.scene.add(this.sunOrb);
  }

  private buildEnvironment(): void {
    // Textured Urban Ground Terrain (extended radius so full-map zoom-out sees zero cutoffs)
    const groundGeo = new THREE.CircleGeometry(165, 72);
    this.groundMat = new THREE.MeshStandardMaterial({
      map: this.textures.ground,
      color: 0x9aa6b5,
      roughness: 0.9,
      metalness: 0.04,
    });
    const ground = new THREE.Mesh(groundGeo, this.groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Ultra-subtle faded tarmac range markings (no harsh neon vector rings!)
    const sweepGeo = new THREE.RingGeometry(14.5, 32.5, 32, 1, 0, Math.PI * 0.14);
    const sweepMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.025,
      depthWrite: false,
    });
    this.radarSweepMesh = new THREE.Mesh(sweepGeo, sweepMat);
    this.radarSweepMesh.rotation.x = -Math.PI / 2;
    this.radarSweepMesh.position.y = 0.048;
    this.scene.add(this.radarSweepMesh);

    const rangeRingGeo = new THREE.RingGeometry(32.3, 32.5, 96);
    const rangeRingMat = new THREE.MeshBasicMaterial({
      color: 0x94a3b8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.16,
    });
    const rangeRing = new THREE.Mesh(rangeRingGeo, rangeRingMat);
    rangeRing.rotation.x = -Math.PI / 2;
    rangeRing.position.y = 0.042;
    this.scene.add(rangeRing);

    const dangerRingGeo = new THREE.RingGeometry(15.0, 15.2, 64);
    const dangerRingMat = new THREE.MeshBasicMaterial({
      color: 0xd97706,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.2,
    });
    const dangerRing = new THREE.Mesh(dangerRingGeo, dangerRingMat);
    dangerRing.rotation.x = -Math.PI / 2;
    dangerRing.position.y = 0.044;
    this.scene.add(dangerRing);
  }

  private bindInput(canvas: HTMLCanvasElement): void {
    canvas.style.touchAction = 'none';

    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this.activePointers.size === 1) {
        this.isDragging = true;
        this.prevMouse = { x: e.clientX, y: e.clientY };
      } else if (this.activePointers.size === 2) {
        this.isDragging = false;
        const pts = Array.from(this.activePointers.values());
        this.lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      }
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!this.activePointers.has(e.pointerId)) return;
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this.activePointers.size === 2) {
        // Two-finger pinch-to-zoom
        const pts = Array.from(this.activePointers.values());
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (this.lastPinchDist > 0) {
          const delta = this.lastPinchDist - dist;
          this.targetRadius = Math.max(
            SceneManager.MIN_CAM_RADIUS,
            Math.min(SceneManager.MAX_CAM_RADIUS, this.targetRadius + delta * 0.18)
          );
          this.dirty = true;
        }
        this.lastPinchDist = dist;
        return;
      }

      if (!this.isDragging) return;
      const dx = e.clientX - this.prevMouse.x;
      const dy = e.clientY - this.prevMouse.y;
      this.prevMouse = { x: e.clientX, y: e.clientY };

      this.targetTheta -= dx * 0.0075;
      this.targetPhi = Math.max(0.12, Math.min(Math.PI * 0.43, this.targetPhi - dy * 0.0065));
      this.dirty = true;
    });

    const releasePointer = (e: PointerEvent) => {
      this.activePointers.delete(e.pointerId);
      if (this.activePointers.size < 2) {
        this.lastPinchDist = 0;
      }
      if (this.activePointers.size === 1) {
        const remaining = Array.from(this.activePointers.values())[0];
        this.prevMouse = { x: remaining.x, y: remaining.y };
        this.isDragging = true;
      } else {
        this.isDragging = false;
      }
    };

    canvas.addEventListener('pointerup', releasePointer);
    canvas.addEventListener('pointercancel', releasePointer);

    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const zoomStep = e.ctrlKey ? e.deltaY * 0.35 : e.deltaY * 0.045;
        this.targetRadius = Math.max(
          SceneManager.MIN_CAM_RADIUS,
          Math.min(SceneManager.MAX_CAM_RADIUS, this.targetRadius + zoomStep)
        );
        this.dirty = true;
      },
      { passive: false }
    );
  }

  public resetCamera(): void {
    const isPortrait = window.innerHeight > window.innerWidth;
    this.targetRadius = isPortrait ? 56 : 38;
    this.targetTheta = Math.PI * 0.27;
    this.targetPhi = isPortrait ? Math.PI * 0.27 : Math.PI * 0.31;
    this.dirty = true;
  }

  public zoomBy(deltaRadius: number): void {
    this.targetRadius = Math.max(
      SceneManager.MIN_CAM_RADIUS,
      Math.min(SceneManager.MAX_CAM_RADIUS, this.targetRadius + deltaRadius)
    );
    if (this.targetRadius > 90) {
      this.targetPhi = Math.min(this.targetPhi, 0.28);
    }
    this.dirty = true;
  }

  public isOverviewMode(): boolean {
    return this.targetRadius >= 92;
  }

  public toggleOverviewCamera(): boolean {
    if (this.isOverviewMode()) {
      this.resetCamera();
      return false;
    }
    const isPortrait = window.innerHeight > window.innerWidth;
    this.targetRadius = isPortrait ? 132 : 112;
    this.targetPhi = 0.22;
    this.dirty = true;
    return true;
  }

  public getCityEnv(): CityEnvironment {
    return this.cityEnv;
  }

  public raycastGround(clientX: number, clientY: number): THREE.Vector3 | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hit = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(this.groundPlane, hit);
  }

  public addCameraShake(amount: number): void {
    this.shakeIntensity = Math.min(0.65, this.shakeIntensity + amount);
    this.dirty = true;
  }

  private updateCameraPosition(): void {
    const x = this.camRadius * Math.sin(this.camPhi) * Math.cos(this.camTheta);
    const y = this.camRadius * Math.cos(this.camPhi);
    const z = this.camRadius * Math.sin(this.camPhi) * Math.sin(this.camTheta);

    const sx = (Math.random() - 0.5) * this.shakeIntensity;
    const sy = (Math.random() - 0.5) * this.shakeIntensity;
    const sz = (Math.random() - 0.5) * this.shakeIntensity;

    this.camera.position.set(x + sx, y + sy, z + sz);
    this.camera.lookAt(0, 1.8, 0);
  }

  private getParticleMaterial(colorHex: number): THREE.MeshBasicMaterial {
    let mat = this.particleMats.get(colorHex);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({ color: colorHex });
      this.particleMats.set(colorHex, mat);
    }
    return mat;
  }

  public spawnParticles(pos: THREE.Vector3, colorHex: number, count = 6): void {
    const mat = this.getParticleMaterial(colorHex);
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= SceneManager.MAX_PARTICLES) {
        const oldest = this.particles.shift();
        if (oldest) {
          this.scene.remove(oldest.mesh);
        }
      }
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.copy(pos);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 7.2,
        Math.random() * 5.8 + 1.8,
        (Math.random() - 0.5) * 7.2
      );
      this.scene.add(mesh);
      this.particles.push({ mesh, vel, life: 0, maxLife: 0.35 + Math.random() * 0.28 });
    }
  }

  public spawnShockwave(pos: THREE.Vector3, colorHex: number, maxScale = 2.8): void {
    if (this.shockwaves.length >= SceneManager.MAX_SHOCKWAVES) {
      const oldest = this.shockwaves.shift();
      if (oldest) {
        this.scene.remove(oldest.mesh);
        oldest.mesh.geometry.dispose();
        (oldest.mesh.material as THREE.Material).dispose();
      }
    }
    const geo = new THREE.RingGeometry(0.45, 0.72, 24);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, 0.16, pos.z);
    this.scene.add(mesh);
    this.shockwaves.push({ mesh, life: 0, maxLife: 0.42, maxScale });
  }

  public setBloomEnabled(enabled: boolean): void {
    this.bloomEnabled = enabled;
    if (enabled && !this.composer) {
      const composer = new EffectComposer(this.renderer);
      composer.addPass(new RenderPass(this.scene, this.camera));
      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(window.innerWidth, window.innerHeight),
        0.32,
        0.5,
        0.78
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
      this.composer = composer;
    }
    this.dirty = true;
  }

  public applyScenario(scenario: ScenarioConfig): void {
    if (this.activeScenarioId === scenario.id) return;
    this.activeScenarioId = scenario.id;
    this.daySkyColor.setHex(scenario.skyDayHex);
    this.nightSkyColor.setHex(scenario.skyNightHex);
    this.daySunColor.setHex(scenario.sunColorHex);
    this.nightMoonColor.setHex(scenario.moonColorHex);
    this.groundMat.color.setHex(scenario.groundTintHex);
    this.cityEnv.applyScenario(scenario);
    this.dirty = true;
  }

  public getDrawCallCount(): number {
    return this.renderer.info.render.calls;
  }

  public pulseDynamicLight(
    pos: THREE.Vector3,
    colorHex: number,
    intensity: number,
    distance = 22,
    duration = 0.35
  ): void {
    let slot = this.muzzleFlashes.find((mf) => mf.life <= 0);
    if (!slot) {
      slot = this.muzzleFlashes[this.muzzleFlashCursor % this.muzzleFlashes.length];
      this.muzzleFlashCursor++;
    }
    slot.light.color.setHex(colorHex);
    slot.light.intensity = intensity;
    slot.light.distance = distance;
    slot.light.position.copy(pos);
    slot.light.visible = true;
    slot.mesh.visible = false;
    slot.baseIntensity = intensity;
    slot.life = duration;
  }

  public spawnMuzzleFlash(pos: THREE.Vector3, colorHex = 0xfbbf24): void {
    // Prefer an idle slot; otherwise recycle round-robin
    let slot = this.muzzleFlashes.find((mf) => mf.life <= 0);
    if (!slot) {
      slot = this.muzzleFlashes[this.muzzleFlashCursor % this.muzzleFlashes.length];
      this.muzzleFlashCursor++;
    }
    slot.light.color.setHex(colorHex);
    slot.light.intensity = 4.6;
    slot.light.distance = 12;
    slot.light.position.copy(pos);
    slot.light.visible = true;

    (slot.mesh.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
    slot.mesh.position.copy(pos);
    slot.mesh.scale.setScalar(1.5);
    slot.mesh.visible = true;
    slot.baseIntensity = 4.6;
    slot.life = 0.1;
  }

  public update(dt: number, sunFactor: number, isBlackout: boolean): void {
    // Smoothly damp orbit camera even when simulation is paused
    const damp = 0.14;
    this.camRadius += (this.targetRadius - this.camRadius) * damp;
    this.camTheta += (this.targetTheta - this.camTheta) * damp;
    this.camPhi += (this.targetPhi - this.camPhi) * damp;
    this.shakeIntensity = Math.max(0, this.shakeIntensity - 0.035);
    this.updateCameraPosition();

    // Rotate ground tactical radar sweep
    this.radarSweepMesh.rotation.z -= dt * 0.75;

    // Normalized 0 (night/assault sunFactor=0.12) -> 1 (day/prep sunFactor=1.0)
    const dayT = THREE.MathUtils.clamp((sunFactor - 0.12) / 0.88, 0, 1);

    // Dramatic Day vs. Night Tonal Contrast + lighter fog when zoomed out for full-map clarity
    this.currentSkyColor.copy(this.nightSkyColor).lerp(this.daySkyColor, dayT);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(this.currentSkyColor);
      const baseDensity = 0.0056 + (0.0014 - 0.0056) * dayT;
      const zoomFogScale = THREE.MathUtils.clamp(44 / Math.max(44, this.camRadius), 0.32, 1.0);
      this.scene.fog.density = baseDensity * zoomFogScale;
    }

    this.renderer.toneMappingExposure = 1.06 + (1.38 - 1.06) * dayT;

    const starMat = this.starField.material as THREE.PointsMaterial;
    starMat.opacity = Math.max(0.02, (1 - dayT) * 0.88);
    this.starField.rotation.y += dt * 0.008;

    // Warm golden sunlit afternoon during PREP -> Crisp cool-blue moonlight during ASSAULT
    this.sunLight.color.copy(this.nightMoonColor).lerp(this.daySunColor, dayT);
    this.sunLight.intensity = 0.95 + (5.2 - 0.95) * dayT;

    const sunAngle = (1 - dayT) * Math.PI * 0.45;
    const sx = Math.cos(sunAngle) * 42;
    const sy = Math.max(16, Math.sin((0.2 + dayT * 0.8) * Math.PI * 0.5) * 48);
    const sz = 28;
    this.sunLight.position.set(sx, sy, sz);

    this.sunOrb.position.set(sx * 2.5, sy * 2.0, sz * 2.5);
    (this.sunOrb.material as THREE.MeshBasicMaterial).color.setHex(
      dayT > 0.45 ? 0xfef08a : 0xdbeafe
    );

    // Warm sky/ground hemisphere in day -> moody slate-blue night ambient
    this.ambientLight.color.setHex(0x5b7db1).lerp(this.whiteColor, dayT);
    this.ambientLight.groundColor.setHex(0x161d2b).lerp(this.dayGroundColor, dayT);
    this.ambientLight.intensity = 0.68 + (2.35 - 0.68) * dayT;
    this.rimLight.intensity = 0.95 - dayT * 0.42;

    this.bunkerSpotLight.intensity = isBlackout ? 0.6 : (1 - dayT) * 2.4 + 0.25;
    this.bunkerSpotLight.color.setHex(isBlackout ? 0xef4444 : 0x38bdf8);

    // Ramp up the 2 diagonal perimeter kill-zone floodlights only as dusk falls (OFF during bright Day Prep)
    const nightFloodFade = THREE.MathUtils.clamp((0.65 - sunFactor) / 0.53, 0, 1);
    const floodIntensity = isBlackout ? 0.65 : nightFloodFade * 3.6;
    for (const fl of this.perimeterFloodLights) {
      fl.intensity = floodIntensity;
      fl.color.setHex(isBlackout ? 0xfca5a5 : 0xffe4a3);
    }

    // Update city streetlamps, volumetric shader cones, searchlights, fires & fuel barrels
    this.cityEnv.update(sunFactor, isBlackout, dt);

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= 15 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.scale.setScalar(1 - p.life / p.maxLife);
    }

    // Update shockwaves (properly dispose geometry & material on expiry)
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life += dt;
      if (sw.life >= sw.maxLife) {
        this.scene.remove(sw.mesh);
        sw.mesh.geometry.dispose();
        (sw.mesh.material as THREE.Material).dispose();
        this.shockwaves.splice(i, 1);
        continue;
      }
      const prog = sw.life / sw.maxLife;
      sw.mesh.scale.setScalar(1 + prog * sw.maxScale);
      (sw.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - prog) * 0.85;
    }

    // Update pooled muzzle flashes (hide in-place without scene remove/dispose)
    for (let i = 0; i < this.muzzleFlashes.length; i++) {
      const mf = this.muzzleFlashes[i];
      if (mf.life <= 0) continue;
      mf.life -= dt;
      if (mf.life <= 0) {
        mf.life = 0;
        mf.light.intensity = 0;
        mf.light.visible = false;
        mf.mesh.visible = false;
      }
    }
  }

  public render(): void {
    if (this.contextLost) return;
    if (this.bloomEnabled && this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    this.dirty = false;
  }

  private onResize(): void {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.composer?.setSize(window.innerWidth, window.innerHeight);
    this.dirty = true;
  }
}
