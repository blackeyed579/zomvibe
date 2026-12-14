import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ProceduralTextures } from './ProceduralTextures';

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
}

export class SceneManager {
  public scene: THREE.Scene;
  public camera: THREE.PerspectiveCamera;
  public renderer: THREE.WebGLRenderer;
  public composer: EffectComposer;
  public textures: ProceduralTextures;

  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private ambientLight: THREE.HemisphereLight;
  private bunkerSpotLight: THREE.PointLight;
  private perimeterFloodLights: THREE.PointLight[] = [];
  private sunOrb!: THREE.Mesh;
  private starField!: THREE.Points;
  private radarSweepMesh!: THREE.Mesh;

  // Smoothly damped orbit camera spherical coordinates
  private camRadius = 43;
  private camTheta = Math.PI * 0.27;
  private camPhi = Math.PI * 0.30;
  private targetRadius = 43;
  private targetTheta = Math.PI * 0.27;
  private targetPhi = Math.PI * 0.30;
  private shakeIntensity = 0;

  private isDragging = false;
  private prevMouse = { x: 0, y: 0 };
  private activePointers = new Map<number, { x: number; y: number }>();
  private lastPinchDist = 0;

  private particles: Particle[] = [];
  private shockwaves: Shockwave[] = [];
  private muzzleFlashes: MuzzleFlash[] = [];
  private particleGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
  private flashGeo = new THREE.SphereGeometry(0.24, 6, 6);

  constructor(canvas: HTMLCanvasElement) {
    this.textures = new ProceduralTextures();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x111f38);
    this.scene.fog = new THREE.FogExp2(0x111f38, 0.0052);

    this.camera = new THREE.PerspectiveCamera(
      45,
      window.innerWidth / window.innerHeight,
      0.5,
      300
    );

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    // Post-processing Bloom Pipeline
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.42, // subtle cinematic glow strength
      0.55, // radius
      0.72  // threshold so only emissives/tracers/lights bloom
    );
    this.composer.addPass(bloomPass);
    this.composer.addPass(new OutputPass());

    // Multi-point Tactical Lighting
    this.ambientLight = new THREE.HemisphereLight(0xcbe6ff, 0x162033, 0.95);
    this.scene.add(this.ambientLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1dc, 2.2);
    this.sunLight.position.set(34, 48, 28);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.bias = -0.0004;
    const d = 54;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 150;
    this.scene.add(this.sunLight);

    // Cool cyan rim light from opposite angle for crisp 3D silhouette separation
    this.rimLight = new THREE.DirectionalLight(0x38bdf8, 0.55);
    this.rimLight.position.set(-35, 22, -28);
    this.scene.add(this.rimLight);

    this.bunkerSpotLight = new THREE.PointLight(0x38bdf8, 2.2, 54);
    this.bunkerSpotLight.position.set(0, 11, 0);
    this.scene.add(this.bunkerSpotLight);

    // 4 Perimeter Stadium Floodlights illuminating the kill-zone at night
    const floodAngles = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2];
    for (const ang of floodAngles) {
      const fl = new THREE.PointLight(0xdbeafe, 2.6, 44, 1.3);
      fl.position.set(Math.cos(ang) * 23, 9.5, Math.sin(ang) * 23);
      this.scene.add(fl);
      this.perimeterFloodLights.push(fl);
    }

    this.buildSkyAndStars();
    this.buildEnvironment();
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
    // Textured Wasteland Terrain
    const groundGeo = new THREE.CircleGeometry(120, 72);
    const groundMat = new THREE.MeshStandardMaterial({
      map: this.textures.ground,
      roughness: 0.92,
      metalness: 0.08,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // 4 Cardinal Kill-Zone Approach Highways with glowing lane beacons
    const roadMat = new THREE.MeshStandardMaterial({
      map: this.textures.concrete,
      color: 0x3b485e,
      roughness: 0.85,
      metalness: 0.12,
    });
    const stripeMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.55,
    });
    const beaconGeo = new THREE.CylinderGeometry(0.08, 0.1, 0.45, 6);
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

    for (let i = 0; i < 4; i++) {
      const roadGroup = new THREE.Group();
      roadGroup.rotation.y = (i * Math.PI) / 2;

      const roadGeo = new THREE.PlaneGeometry(5.6, 76);
      const road = new THREE.Mesh(roadGeo, roadMat);
      road.rotation.x = -Math.PI / 2;
      road.position.set(0, 0.02, 51.5);
      road.receiveShadow = true;
      roadGroup.add(road);

      for (let dist = 19; dist < 84; dist += 5.5) {
        const dashGeo = new THREE.PlaneGeometry(0.24, 2.4);
        const dash = new THREE.Mesh(dashGeo, stripeMat);
        dash.rotation.x = -Math.PI / 2;
        dash.position.set(0, 0.035, dist);
        roadGroup.add(dash);

        // Roadside red warning bollards near perimeter
        if (dist <= 36 && dist % 11 < 6) {
          for (const side of [-3.1, 3.1]) {
            const b = new THREE.Mesh(beaconGeo, beaconMat);
            b.position.set(side, 0.22, dist);
            roadGroup.add(b);
          }
        }
      }

      this.scene.add(roadGroup);
    }

    // Subtle polar tactical grid
    const grid = new THREE.PolarGridHelper(64, 16, 6, 64, 0x1e293b, 0x0f2544);
    grid.position.y = 0.028;
    this.scene.add(grid);

    // Animated Radar Sweep Sector on the ground (r = 14..32.5m)
    const sweepGeo = new THREE.RingGeometry(14.5, 32.5, 32, 1, 0, Math.PI * 0.16);
    const sweepMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.07,
      depthWrite: false,
    });
    this.radarSweepMesh = new THREE.Mesh(sweepGeo, sweepMat);
    this.radarSweepMesh.rotation.x = -Math.PI / 2;
    this.radarSweepMesh.position.y = 0.05;
    this.scene.add(this.radarSweepMesh);

    // Outer Turret Max-Range Ring (r = 32.5m)
    const rangeRingGeo = new THREE.RingGeometry(32.2, 32.55, 96);
    const rangeRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.42,
    });
    const rangeRing = new THREE.Mesh(rangeRingGeo, rangeRingMat);
    rangeRing.rotation.x = -Math.PI / 2;
    rangeRing.position.y = 0.045;
    this.scene.add(rangeRing);

    // Perimeter Danger Warning Ring (r = 15.2m)
    const dangerRingGeo = new THREE.RingGeometry(14.95, 15.3, 64);
    const dangerRingMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.48,
    });
    const dangerRing = new THREE.Mesh(dangerRingGeo, dangerRingMat);
    dangerRing.rotation.x = -Math.PI / 2;
    dangerRing.position.y = 0.048;
    this.scene.add(dangerRing);

    // Outer Wasteland Boulders & Jagged Rock Formations
    const rockGeo = new THREE.DodecahedronGeometry(1.4, 0);
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x263142,
      roughness: 0.92,
      metalness: 0.1,
    });
    for (let i = 0; i < 42; i++) {
      const angle = (i / 42) * Math.PI * 2 + 0.11;
      if (Math.abs(Math.sin(angle * 2)) < 0.2) continue;
      const dist = 35 + (i % 7) * 5.4;
      const rock = new THREE.Mesh(rockGeo, rockMat);
      rock.position.set(Math.cos(angle) * dist, 0.5, Math.sin(angle) * dist);
      rock.scale.set(0.9 + (i % 4) * 0.5, 0.6 + (i % 3) * 0.45, 0.9 + (i % 2) * 0.55);
      rock.rotation.set(i * 0.3, i * 1.7, 0);
      rock.castShadow = true;
      rock.receiveShadow = true;
      this.scene.add(rock);
    }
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
          this.targetRadius = Math.max(20, Math.min(82, this.targetRadius + delta * 0.14));
        }
        this.lastPinchDist = dist;
        return;
      }

      if (!this.isDragging) return;
      const dx = e.clientX - this.prevMouse.x;
      const dy = e.clientY - this.prevMouse.y;
      this.prevMouse = { x: e.clientX, y: e.clientY };

      this.targetTheta -= dx * 0.0075;
      this.targetPhi = Math.max(0.22, Math.min(Math.PI * 0.43, this.targetPhi - dy * 0.0065));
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
        this.targetRadius = Math.max(20, Math.min(82, this.targetRadius + e.deltaY * 0.03));
      },
      { passive: false }
    );
  }

  public resetCamera(): void {
    const isPortrait = window.innerHeight > window.innerWidth;
    this.targetRadius = isPortrait ? 64 : 43;
    this.targetTheta = Math.PI * 0.27;
    this.targetPhi = isPortrait ? Math.PI * 0.27 : Math.PI * 0.30;
  }

  public addCameraShake(amount: number): void {
    this.shakeIntensity = Math.min(0.65, this.shakeIntensity + amount);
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

  public spawnParticles(pos: THREE.Vector3, colorHex: number, count = 6): void {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    for (let i = 0; i < count; i++) {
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

  public spawnMuzzleFlash(pos: THREE.Vector3, colorHex = 0xfbbf24): void {
    if (this.muzzleFlashes.length > 6) return; // Cap active dynamic point lights for smooth FPS
    const light = new THREE.PointLight(colorHex, 3.2, 9);
    light.position.copy(pos);
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    const mesh = new THREE.Mesh(this.flashGeo, mat);
    mesh.position.copy(pos);
    this.scene.add(light, mesh);
    this.muzzleFlashes.push({ light, mesh, life: 0.055 });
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

    // Interpolate sky, fog, moonlight & perimeter floodlights so night stays vivid & readable
    const daySky = new THREE.Color(0x1a365d);
    const nightSky = new THREE.Color(0x101d35);
    const currentSky = nightSky.clone().lerp(daySky, sunFactor);

    this.scene.background = currentSky;
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(currentSky);
    }

    const starMat = this.starField.material as THREE.PointsMaterial;
    starMat.opacity = Math.max(0.08, (1 - sunFactor) * 0.85);
    this.starField.rotation.y += dt * 0.008;

    // Warm sunlight during day -> Crisp bright silver-blue moonlight during night
    const daySunColor = new THREE.Color(0xfff1dc);
    const nightMoonColor = new THREE.Color(0x93c5fd);
    this.sunLight.color.copy(nightMoonColor).lerp(daySunColor, sunFactor);
    this.sunLight.intensity = 1.15 + sunFactor * 1.25;

    const sunAngle = (1 - sunFactor) * Math.PI * 0.45;
    const sx = Math.cos(sunAngle) * 42;
    const sy = Math.max(16, Math.sin((0.2 + sunFactor * 0.8) * Math.PI * 0.5) * 48);
    const sz = 28;
    this.sunLight.position.set(sx, sy, sz);

    this.sunOrb.position.set(sx * 2.5, sy * 2.0, sz * 2.5);
    (this.sunOrb.material as THREE.MeshBasicMaterial).color.setHex(
      sunFactor > 0.45 ? 0xfde68a : 0xe0f2fe
    );

    // Keep hemisphere ambient & rim light bright enough to clearly see zombies & terrain at night
    this.ambientLight.intensity = 0.88 + sunFactor * 0.42;
    this.rimLight.intensity = 1.05 - sunFactor * 0.35;

    this.bunkerSpotLight.intensity = isBlackout ? 0.6 : 2.6 - sunFactor * 0.8;
    this.bunkerSpotLight.color.setHex(isBlackout ? 0xef4444 : 0x38bdf8);

    // Ramp up the 4 perimeter kill-zone floodlights automatically as night falls
    const floodIntensity = isBlackout ? 0.55 : (1 - sunFactor) * 3.4 + 0.6;
    for (const fl of this.perimeterFloodLights) {
      fl.intensity = floodIntensity;
      fl.color.setHex(isBlackout ? 0xfca5a5 : 0xdbeafe);
    }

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

    // Update shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life += dt;
      if (sw.life >= sw.maxLife) {
        this.scene.remove(sw.mesh);
        this.shockwaves.splice(i, 1);
        continue;
      }
      const prog = sw.life / sw.maxLife;
      sw.mesh.scale.setScalar(1 + prog * sw.maxScale);
      (sw.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - prog) * 0.85;
    }

    // Update muzzle flashes
    for (let i = this.muzzleFlashes.length - 1; i >= 0; i--) {
      const mf = this.muzzleFlashes[i];
      mf.life -= dt;
      if (mf.life <= 0) {
        this.scene.remove(mf.light, mf.mesh);
        this.muzzleFlashes.splice(i, 1);
      }
    }
  }

  public render(): void {
    this.composer.render();
  }

  private onResize(): void {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.composer.setSize(window.innerWidth, window.innerHeight);
  }
}
