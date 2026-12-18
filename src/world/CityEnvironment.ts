import * as THREE from 'three';
import { ScenarioConfig } from '../state/GameState';
import { ProceduralTextures } from './ProceduralTextures';

interface StreetLightRig {
  bulbMat: THREE.MeshBasicMaterial;
  coneMat: THREE.ShaderMaterial;
  coneMesh: THREE.Mesh;
  poolMat: THREE.MeshBasicMaterial;
  poolMesh: THREE.Mesh;
  pointLight?: THREE.PointLight;
  baseIntensity: number;
  baseConeOpacity: number;
  basePoolOpacity: number;
  unlitBulbHex: number;
  litBulbHex: number;
  flickerSeed: number;
  isFaulty: boolean;
}

interface FireSmokePuff {
  mesh: THREE.Mesh;
  phase: number;
  speed: number;
  driftX: number;
  driftZ: number;
  baseX: number;
  baseY: number;
  baseZ: number;
}

interface FireEmitter {
  flames: { mesh: THREE.Mesh; baseScaleY: number; phase: number }[];
  smoke: FireSmokePuff[];
  light?: THREE.PointLight;
  baseIntensity: number;
  seed: number;
}

interface SearchlightRig {
  turretPivot: THREE.Group;
  coneMat: THREE.ShaderMaterial;
  coneMesh: THREE.Mesh;
  poolMat: THREE.MeshBasicMaterial;
  poolMesh: THREE.Mesh;
  bulbMat: THREE.MeshBasicMaterial;
  sx: number;
  sz: number;
  baseYaw: number;
  sweepArc: number;
  speed: number;
  phase: number;
}

export interface ExplosiveBarrel {
  id: number;
  mesh: THREE.Group;
  pos: THREE.Vector3;
  alive: boolean;
}

export type SupplyCrateReward = 'ammo' | 'btc' | 'energy';

export interface ActiveSupplyCrate {
  mesh: THREE.Group;
  pos: THREE.Vector3;
  reward: SupplyCrateReward;
  alive: boolean;
  life: number;
}

interface SupplyCrateRig {
  dropGroup: THREE.Group;
  chuteGroup: THREE.Group;
  crateMesh: THREE.Mesh;
  crateMat: THREE.MeshStandardMaterial;
  beaconMesh: THREE.Mesh;
  beaconMat: THREE.MeshBasicMaterial;
  ringMesh: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  age: number;
  disposables: Array<{ dispose(): void }>;
}

export interface ActiveLaserFence {
  group: THREE.Group;
  beamMat: THREE.MeshBasicMaterial;
  x: number;
  z: number;
  laneAngle: number;
  halfWidth: number;
  life: number;
}

interface ActiveMine {
  group: THREE.Group;
  ringMat: THREE.MeshBasicMaterial;
  x: number;
  z: number;
}

export class CityEnvironment {
  private root = new THREE.Group();
  private textures: ProceduralTextures;
  private streetLights: StreetLightRig[] = [];
  private hazardLights: THREE.Mesh[] = [];
  private buildingWallMats: THREE.MeshStandardMaterial[] = [];
  private signMats: THREE.MeshBasicMaterial[] = [];
  private fireEmitters: FireEmitter[] = [];
  private searchlights: SearchlightRig[] = [];
  private barrelBeaconMats: THREE.MeshBasicMaterial[] = [];
  public explosiveBarrels: ExplosiveBarrel[] = [];
  public activeSupplyCrate: ActiveSupplyCrate | null = null;
  private roadMat!: THREE.MeshStandardMaterial;
  private sidewalkMat!: THREE.MeshStandardMaterial;
  private roofMat!: THREE.MeshStandardMaterial;
  private bridgeBlockades: THREE.Group[] = [];
  private activeMines: ActiveMine[] = [];
  private activeFences: ActiveLaserFence[] = [];
  private mineDiscGeo?: THREE.CylinderGeometry;
  private mineRingGeo?: THREE.RingGeometry;
  private fencePostTrapGeo?: THREE.CylinderGeometry;
  private fenceBeamGeo?: THREE.CylinderGeometry;
  private supplyCrateRig: SupplyCrateRig | null = null;
  private supplyParachuteTex?: THREE.CanvasTexture;
  private supplyBoxGeo?: THREE.BoxGeometry;
  private supplyBandGeo?: THREE.BoxGeometry;
  private supplyLidGeo?: THREE.BoxGeometry;
  private supplyCapGeo?: THREE.CylinderGeometry;
  private supplyBeaconGeo?: THREE.CylinderGeometry;
  private supplyRingGeo?: THREE.RingGeometry;
  private supplyChuteGeo?: THREE.SphereGeometry;
  private supplyCordGeo?: THREE.CylinderGeometry;
  private readonly darkInkEdgeMat = new THREE.LineBasicMaterial({
    color: 0x090d14,
    transparent: true,
    opacity: 0.45,
  });
  private sharedBannerMats?: THREE.MeshStandardMaterial[];
  private sharedBannerGeo?: THREE.PlaneGeometry;
  private sharedNewspaperMat?: THREE.MeshStandardMaterial;
  private sharedNewspaperGeo?: THREE.PlaneGeometry;
  private sharedOilPoolMat?: THREE.MeshBasicMaterial;
  private sharedSandbagMatA?: THREE.MeshStandardMaterial;
  private sharedSandbagMatB?: THREE.MeshStandardMaterial;

  constructor(scene: THREE.Scene, textures: ProceduralTextures) {
    this.textures = textures;
    this.buildAvenuesAndCrosswalks();
    this.buildCityStreetlights();
    this.buildPerimeterTripodFloodlights();
    this.buildCitadelSearchlights();
    this.buildCityBlocks();
    this.buildUrbanPropsAndVehicles();
    this.buildExplosiveBarrels();
    this.buildBridgeBlockades();
    scene.add(this.root);
  }

  private createVolumetricConeMaterial(colorHex: number, opacity: number): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(colorHex) },
        opacity: { value: opacity },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          vUv = uv;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPosition.xyz);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float opacity;
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          float fresnel = pow(abs(dot(normalize(vNormal), normalize(vViewDir))), 2.8);
          float vFade = pow(smoothstep(0.0, 0.58, vUv.y), 1.8) * smoothstep(1.0, 0.85, vUv.y);
          gl_FragColor = vec4(uColor, opacity * fresnel * vFade);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  }

  private addDarkOutline(
    mesh: THREE.Mesh,
    edgeGeo?: THREE.EdgesGeometry
  ): THREE.EdgesGeometry {
    const geo = edgeGeo ?? new THREE.EdgesGeometry(mesh.geometry, 24);
    const lines = new THREE.LineSegments(geo, this.darkInkEdgeMat);
    mesh.add(lines);
    return geo;
  }

  private createBuildingWindowTexture(baseHex: string): THREE.CanvasTexture {
    const w = 256;
    const h = 160;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, w, h);

    // Fast weathering, grime, soot & blast scorch circles (zero heavy radial gradients)
    for (let i = 0; i < 14; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const r = Math.random() * 24 + 8;
      ctx.fillStyle =
        i % 2 === 0 ? 'rgba(10, 12, 16, 0.24)' : 'rgba(72, 78, 88, 0.14)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Cracked brick / concrete fissures
    ctx.strokeStyle = 'rgba(8, 10, 14, 0.78)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 12; i++) {
      ctx.beginPath();
      let cx = Math.random() * w;
      let cy = Math.random() * h;
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 4; s++) {
        cx += (Math.random() - 0.5) * 42;
        cy += (Math.random() - 0.3) * 32;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }

    // Single-storey storefront windows: cool reflective daytime glass (#4c6682 / #2c3e54),
    // shattered panes & crooked boarded planks (NO warm orange/tan in diffuse!)
    const cols = 4;
    for (let c = 0; c < cols; c++) {
      const wx = 16 + c * 60;
      const wy = 46;
      const winW = 40;
      const winH = 66;
      const state = (c * 7 + baseHex.charCodeAt(1)) % 3;

      if (state === 0) {
        // Cool sunlit sky-reflective daytime glass
        const glassGrad = ctx.createLinearGradient(wx, wy, wx + winW, wy + winH);
        glassGrad.addColorStop(0, '#4c6682');
        glassGrad.addColorStop(0.52, '#2c3e54');
        glassGrad.addColorStop(1, '#1a2738');
        ctx.fillStyle = glassGrad;
        ctx.fillRect(wx, wy, winW, winH);

        // Diagonal daylight reflection glint across glass
        ctx.fillStyle = 'rgba(186, 214, 240, 0.22)';
        ctx.beginPath();
        ctx.moveTo(wx + 4, wy + 2);
        ctx.lineTo(wx + 20, wy + 2);
        ctx.lineTo(wx + 8, wy + winH - 4);
        ctx.lineTo(wx + 2, wy + winH - 4);
        ctx.closePath();
        ctx.fill();

        // Thin window pane mullions
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.72)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(wx + winW / 2, wy);
        ctx.lineTo(wx + winW / 2, wy + winH);
        ctx.moveTo(wx, wy + winH * 0.45);
        ctx.lineTo(wx + winW, wy + winH * 0.45);
        ctx.stroke();
      } else {
        // Dark interior behind broken / boarded glass
        ctx.fillStyle = '#0c131d';
        ctx.fillRect(wx, wy, winW, winH);

        // Cool reflective shattered glass shards inside broken windows
        ctx.fillStyle = 'rgba(76, 102, 130, 0.55)';
        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.lineTo(wx + 18, wy);
        ctx.lineTo(wx + 7, wy + 26);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = 'rgba(44, 62, 84, 0.48)';
        ctx.beginPath();
        ctx.moveTo(wx + winW, wy + winH);
        ctx.lineTo(wx + winW - 14, wy + winH);
        ctx.lineTo(wx + winW - 4, wy + winH - 22);
        ctx.closePath();
        ctx.fill();
      }

      // Wooden barricade planks nailed crookedly across boarded storefront windows
      if (state === 2) {
        ctx.fillStyle = '#6b4423';
        ctx.save();
        ctx.translate(wx + winW / 2, wy + 22);
        ctx.rotate(-0.14);
        ctx.fillRect(-24, -5, 48, 10);
        ctx.fillStyle = 'rgba(15, 18, 22, 0.65)';
        ctx.fillRect(-19, -1, 3, 3);
        ctx.fillRect(16, -1, 3, 3);
        ctx.restore();

        ctx.fillStyle = '#5a381c';
        ctx.save();
        ctx.translate(wx + winW / 2, wy + 44);
        ctx.rotate(0.11);
        ctx.fillRect(-24, -5, 48, 10);
        ctx.fillStyle = 'rgba(15, 18, 22, 0.65)';
        ctx.fillRect(-17, -1, 3, 3);
        ctx.fillRect(15, -1, 3, 3);
        ctx.restore();
      }

      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 3;
      ctx.strokeRect(wx, wy, winW, winH);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createBuildingEmissiveTexture(
    baseHex: string,
    primaryLitHex: string,
    secondaryLitHex = '#7dd3fc'
  ): THREE.CanvasTexture {
    const w = 256;
    const h = 160;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;

    // Pure black everywhere except lit night windows
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);

    const cols = 4;
    for (let c = 0; c < cols; c++) {
      const wx = 16 + c * 60;
      const wy = 46;
      const winW = 40;
      const winH = 66;
      const state = (c * 7 + baseHex.charCodeAt(1)) % 3;

      if (state === 0) {
        const litColor = c === 3 ? secondaryLitHex : primaryLitHex;
        const grad = ctx.createRadialGradient(
          wx + winW * 0.5,
          wy + winH * 0.45,
          4,
          wx + winW * 0.5,
          wy + winH * 0.5,
          winH * 0.7
        );
        grad.addColorStop(0, litColor);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0.82)');
        ctx.fillStyle = litColor;
        ctx.fillRect(wx + 2, wy + 2, winW - 4, winH - 4);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
        ctx.fillRect(wx + 2, wy + 2, winW - 4, winH - 4);
        ctx.fillStyle = grad;
        ctx.fillRect(wx + 2, wy + 2, winW - 4, winH - 4);

        // Keep dark mullion bars unlit at night for crisp pane realism
        ctx.fillStyle = '#000000';
        ctx.fillRect(wx + winW / 2 - 1, wy, 2, winH);
        ctx.fillRect(wx, wy + winH * 0.45 - 1, winW, 2);
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createVehiclePaintTexture(
    baseHex: string,
    stripeHex: string,
    label?: string
  ): THREE.CanvasTexture {
    const w = 256;
    const h = 128;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, w, h);

    // Subtle upper sun-fade & lower road grime gradient
    const shade = ctx.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, 'rgba(255, 255, 255, 0.12)');
    shade.addColorStop(0.45, 'rgba(0, 0, 0, 0)');
    shade.addColorStop(0.8, 'rgba(18, 16, 14, 0.25)');
    shade.addColorStop(1, 'rgba(12, 10, 9, 0.55)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, h);

    // Rescue / racing / taxi stripe across mid-beltline
    if (label === 'TAXI') {
      const sq = 10;
      const y = 60;
      for (let x = 0; x < w; x += sq) {
        ctx.fillStyle = (x / sq) % 2 === 0 ? '#111827' : '#fef08a';
        ctx.fillRect(x, y, sq, 8);
        ctx.fillStyle = (x / sq) % 2 === 0 ? '#fef08a' : '#111827';
        ctx.fillRect(x, y + 8, sq, 8);
      }
    } else {
      ctx.fillStyle = stripeHex;
      ctx.fillRect(0, 58, w, 14);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.fillRect(0, 58, w, 3);
    }

    // Panel seams & door outlines
    ctx.strokeStyle = 'rgba(9, 13, 20, 0.72)';
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    for (const px of [58, 128, 198]) {
      ctx.beginPath();
      ctx.moveTo(px, 14);
      ctx.lineTo(px, h - 10);
      ctx.stroke();
    }
    // Door handles
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(102, 50, 14, 5);
    ctx.fillRect(172, 50, 14, 5);

    // Fast rust patches & gritty scratches (zero radial gradients)
    ctx.fillStyle = 'rgba(112, 52, 22, 0.28)';
    for (let i = 0; i < 10; i++) {
      const rx = (i * 37) % w;
      const ry = 76 + ((i * 19) % 42);
      const rw = 8 + (i % 5) * 4;
      ctx.beginPath();
      ctx.arc(rx, ry, rw, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = 'rgba(226, 232, 240, 0.28)';
    ctx.lineWidth = 1.2;
    for (let s = 0; s < 6; s++) {
      const sx = 24 + s * 38;
      const sy = 34 + (s % 3) * 24;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 18, sy + (s % 2 === 0 ? 3 : -2));
      ctx.stroke();
    }

    // Stenciled fleet/rescue decal
    if (label) {
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.fillRect(88, 28, 80, 24);
      ctx.strokeStyle = stripeHex;
      ctx.lineWidth = 2;
      ctx.strokeRect(88, 28, 80, 24);
      ctx.fillStyle = label === 'TAXI' ? '#facc15' : '#f8fafc';
      ctx.font = 'bold 16px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 128, 41);
      ctx.restore();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createSandbagTexture(oilStained = false): THREE.CanvasTexture {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = oilStained ? '#695c48' : '#7e7059';
    ctx.fillRect(0, 0, size, size);

    // Burlap weave lines
    ctx.strokeStyle = 'rgba(30, 24, 16, 0.22)';
    ctx.lineWidth = 1;
    for (let i = 0; i < size; i += 6) {
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
    }

    // Heavy oil / soot stain blotches
    const stains = oilStained ? 10 : 4;
    for (let i = 0; i < stains; i++) {
      const ox = ((i * 43 + 19) % 100) + 14;
      const oy = ((i * 29 + 23) % 90) + 18;
      const r = 16 + (i % 4) * 9;
      const g = ctx.createRadialGradient(ox, oy, 2, ox, oy, r);
      g.addColorStop(0, oilStained ? 'rgba(10, 12, 16, 0.78)' : 'rgba(20, 18, 14, 0.42)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(ox, oy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createOilStainDecalTexture(): THREE.CanvasTexture {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    for (let i = 0; i < 6; i++) {
      const ox = size / 2 + (i - 2.5) * 10;
      const oy = size / 2 + ((i % 3) - 1) * 9;
      const r = 24 + (i % 3) * 12;
      const g = ctx.createRadialGradient(ox, oy, 2, ox, oy, r);
      g.addColorStop(0, 'rgba(8, 10, 14, 0.85)');
      g.addColorStop(0.55, 'rgba(22, 20, 18, 0.5)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(ox, oy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createBannerTexture(
    text: string,
    bgHex: string,
    fgHex: string,
    accentHex: string
  ): THREE.CanvasTexture {
    const w = 256;
    const h = 96;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;

    ctx.clearRect(0, 0, w, h);

    // Tattered / frayed banner silhouette
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(6, 10);
    ctx.lineTo(w - 10, 6);
    ctx.lineTo(w - 4, 34);
    ctx.lineTo(w - 18, 48);
    ctx.lineTo(w - 6, 84);
    ctx.lineTo(w * 0.65, 88);
    ctx.lineTo(w * 0.58, 76);
    ctx.lineTo(w * 0.48, 90);
    ctx.lineTo(12, 86);
    ctx.lineTo(4, 52);
    ctx.lineTo(14, 38);
    ctx.closePath();
    ctx.clip();

    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 12, w - 22, h - 26);

    ctx.fillStyle = fgHex;
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2 + 2);

    // Dirt, grime & tire tread streaks across fallen banner
    for (let i = 0; i < 8; i++) {
      const gx = 20 + i * 30;
      const gy = (i % 2) * 45 + 22;
      const g = ctx.createRadialGradient(gx, gy, 2, gx, gy, 24);
      g.addColorStop(0, 'rgba(15, 14, 12, 0.55)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(gx, gy, 24, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createNewspaperTexture(): THREE.CanvasTexture {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#d4cfc2';
    ctx.fillRect(0, 0, size, size);

    // Headline bar
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(10, 12, 108, 18);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 11px serif';
    ctx.fillText('CITY EVACUATION', 14, 24);

    // Newsprint text columns & photo box
    ctx.fillStyle = '#475569';
    ctx.fillRect(10, 36, 48, 36);
    ctx.fillStyle = '#64748b';
    for (let row = 0; row < 10; row++) {
      const y = 38 + row * 8;
      if (row < 5) {
        ctx.fillRect(64, y, 52, 3);
      } else {
        ctx.fillRect(10, y, 50, 3);
        ctx.fillRect(64, y, 52, 3);
      }
    }

    // Coffee / mud smudge
    const g = ctx.createRadialGradient(84, 88, 2, 84, 88, 24);
    g.addColorStop(0, 'rgba(42, 32, 22, 0.45)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(84, 88, 24, 0, Math.PI * 2);
    ctx.fill();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createNeonSignTexture(text: string, colorHex: string): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, 256, 64);
    ctx.strokeStyle = colorHex;
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 248, 56);
    ctx.fillStyle = colorHex;
    ctx.font = 'bold 30px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 34);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createAwningTexture(stripeA: string, stripeB: string): THREE.CanvasTexture {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const stripeW = 16;
    for (let x = 0; x < size; x += stripeW * 2) {
      ctx.fillStyle = stripeA;
      ctx.fillRect(x, 0, stripeW, size);
      ctx.fillStyle = stripeB;
      ctx.fillRect(x + stripeW, 0, stripeW, size);
    }
    // Weathered grime & dirt along awning edge
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, 'rgba(12, 14, 18, 0.35)');
    grad.addColorStop(0.7, 'rgba(0, 0, 0, 0.05)');
    grad.addColorStop(1, 'rgba(12, 14, 18, 0.45)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.repeat.set(3, 1);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private emitInstancedBatch(
    parent: THREE.Group,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    matrices: THREE.Matrix4[],
    receiveShadow = false,
    colors?: THREE.Color[]
  ): void {
    if (matrices.length === 0) return;
    const inst = new THREE.InstancedMesh(geo, mat, matrices.length);
    inst.receiveShadow = receiveShadow;
    for (let i = 0; i < matrices.length; i++) {
      inst.setMatrixAt(i, matrices[i]);
      if (colors?.[i]) {
        inst.setColorAt(i, colors[i]);
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    if (colors && inst.instanceColor) inst.instanceColor.needsUpdate = true;
    parent.add(inst);
  }

  private buildAvenuesAndCrosswalks(): void {
    // Realistic weathered PBR asphalt with stone-aggregate bump map & wet specular sheen
    this.roadMat = new THREE.MeshStandardMaterial({
      map: this.textures.asphalt,
      bumpMap: this.textures.asphaltBump,
      bumpScale: 0.06,
      roughness: 0.68,
      metalness: 0.14,
    });
    const asphaltMat = this.roadMat;
    this.sidewalkMat = new THREE.MeshStandardMaterial({
      map: this.textures.concrete,
      bumpMap: this.textures.concreteBump,
      bumpScale: 0.04,
      color: 0x6b7788,
      roughness: 0.82,
      metalness: 0.08,
    });
    const sidewalkMat = this.sidewalkMat;
    const yellowLineMat = new THREE.MeshStandardMaterial({
      color: 0xd9a826,
      roughness: 0.72,
      metalness: 0.05,
    });
    const crosswalkMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.78,
      transparent: true,
      opacity: 0.76,
    });
    const barrierGeo = new THREE.BoxGeometry(2.1, 0.85, 0.65);
    const barrierEdgeGeo = new THREE.EdgesGeometry(barrierGeo, 24);
    const sandbagGeo = new THREE.CapsuleGeometry(0.16, 0.38, 4, 6);
    sandbagGeo.rotateZ(Math.PI / 2);
    this.sharedSandbagMatA ??= new THREE.MeshStandardMaterial({
      map: this.createSandbagTexture(false),
      roughness: 0.94,
    });
    this.sharedSandbagMatB ??= new THREE.MeshStandardMaterial({
      map: this.createSandbagTexture(true),
      roughness: 0.95,
    });
    this.sharedOilPoolMat ??= new THREE.MeshBasicMaterial({
      map: this.createOilStainDecalTexture(),
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    const oilPoolGeo = new THREE.PlaneGeometry(2.8, 2.2);

    const fencePostGeo = new THREE.CylinderGeometry(0.04, 0.05, 1.35, 6);
    const wireStrandGeo = new THREE.CylinderGeometry(0.012, 0.012, 3.0, 4);
    wireStrandGeo.rotateZ(Math.PI / 2);
    const wireCoilGeo = new THREE.TorusGeometry(0.28, 0.02, 5, 12);
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x525e6e,
      roughness: 0.55,
      metalness: 0.72,
    });
    const potholeMat = new THREE.MeshStandardMaterial({ color: 0x0b0d11, roughness: 0.98 });
    const debrisGeo = new THREE.DodecahedronGeometry(0.28, 0);
    const dashGeo = new THREE.PlaneGeometry(0.2, 1.0);
    const stripeGeo = new THREE.PlaneGeometry(0.58, 2.2);
    const holeGeo = new THREE.CircleGeometry(1.0, 9);

    // Instanced debris materials & geometries shared across all 4 avenues
    const coneOrangeMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.55 });
    const coneBandMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.45 });
    const rubberMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.92 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x7a5432, roughness: 0.92 });
    const woodDarkMat = new THREE.MeshStandardMaterial({ color: 0x5c3e24, roughness: 0.94 });
    const crateOliveMat = new THREE.MeshStandardMaterial({ color: 0x4b593c, roughness: 0.84 });
    const scrapMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      side: THREE.DoubleSide,
    });
    const coneBodyGeo = new THREE.ConeGeometry(0.17, 0.54, 8);
    const coneBandGeo = new THREE.CylinderGeometry(0.088, 0.125, 0.13, 8);
    const coneBaseGeo = new THREE.BoxGeometry(0.36, 0.045, 0.36);
    const plankGeo = new THREE.BoxGeometry(1.1, 0.038, 0.16);
    const runnerGeo = new THREE.BoxGeometry(0.08, 0.075, 1.0);
    const scrapGeo = new THREE.PlaneGeometry(0.32, 0.22);

    // Batch collectors across all 4 avenues -> single InstancedMesh per geometry/material
    const sandbagMatricesA: THREE.Matrix4[] = [];
    const sandbagMatricesB: THREE.Matrix4[] = [];
    const fencePostMatrices: THREE.Matrix4[] = [];
    const fenceStrandMatrices: THREE.Matrix4[] = [];
    const fenceCoilMatrices: THREE.Matrix4[] = [];
    const dashMatrices: THREE.Matrix4[] = [];
    const stripeMatrices: THREE.Matrix4[] = [];
    const holeMatrices: THREE.Matrix4[] = [];
    const debrisMatrices: THREE.Matrix4[] = [];
    const coneBaseMatrices: THREE.Matrix4[] = [];
    const coneBodyMatrices: THREE.Matrix4[] = [];
    const coneBandMatrices: THREE.Matrix4[] = [];
    const palletRunnerMatrices: THREE.Matrix4[] = [];
    const palletPlankMatrices: THREE.Matrix4[] = [];
    const scrapMatrices: THREE.Matrix4[] = [];
    const scrapColors: THREE.Color[] = [];
    const paperColorPalette = [
      new THREE.Color(0xe2e8f0),
      new THREE.Color(0xfef08a),
      new THREE.Color(0xfca5a5),
      new THREE.Color(0xa8a29e),
    ];

    const roadDummy = new THREE.Object3D();
    const subDummy = new THREE.Object3D();
    const itemDummy = new THREE.Object3D();
    roadDummy.add(subDummy);
    subDummy.add(itemDummy);

    const recordSubItem = (target: THREE.Matrix4[]) => {
      roadDummy.updateMatrixWorld(true);
      target.push(itemDummy.matrixWorld.clone());
    };

    const addSandbagBarricade = (
      parent: THREE.Group,
      x: number,
      z: number,
      rotY: number,
      oilStained = false
    ) => {
      subDummy.position.set(x, 0, z);
      subDummy.rotation.set(0, rotY, 0);
      subDummy.scale.set(1, 1, 1);
      itemDummy.rotation.set(0, 0, 0);
      itemDummy.scale.set(1, 1, 1);

      for (let row = 0; row < 3; row++) {
        const cols = 4 - (row === 2 ? 1 : 0);
        for (let col = 0; col < cols; col++) {
          const useOil = oilStained ? (row === 0 || (row + col) % 2 === 1) : (row + col) % 2 === 0;
          itemDummy.position.set(
            (col - (cols - 1) / 2) * 0.62 + (row % 2) * 0.14,
            0.16 + row * 0.25,
            ((col + row) % 2 - 0.5) * 0.08
          );
          itemDummy.rotation.y = ((col % 3) - 1) * 0.08;
          recordSubItem(useOil ? sandbagMatricesB : sandbagMatricesA);
        }
      }
      if (oilStained) {
        const oilPool = new THREE.Mesh(oilPoolGeo, this.sharedOilPoolMat!);
        oilPool.rotation.set(-Math.PI / 2, 0, 0);
        oilPool.position.set(x + Math.sin(rotY) * 0.2, 0.039, z + Math.cos(rotY) * 0.2);
        oilPool.rotation.z = rotY;
        parent.add(oilPool);
      }
    };

    const addBarbedWireFence = (x: number, z: number, rotY: number) => {
      subDummy.position.set(x, 0, z);
      subDummy.rotation.set(0, rotY, 0);
      subDummy.scale.set(1, 1, 1);
      itemDummy.scale.set(1, 1, 1);

      for (const px of [-1.45, 0, 1.45]) {
        itemDummy.position.set(px, 0.66, 0);
        itemDummy.rotation.set(0, 0, px === 0 ? 0.04 : -0.05);
        recordSubItem(fencePostMatrices);
      }
      itemDummy.rotation.set(0, 0, 0);
      for (const wy of [0.42, 0.82, 1.18]) {
        itemDummy.position.set(0, wy, 0);
        recordSubItem(fenceStrandMatrices);
      }
      for (let c = -3; c <= 3; c++) {
        itemDummy.position.set(c * 0.42, 0.72, (c % 2) * 0.06);
        itemDummy.rotation.set(0.22, 0.55 + (c % 2) * 0.3, 0);
        recordSubItem(fenceCoilMatrices);
      }
    };

    for (let i = 0; i < 4; i++) {
      const roadGroup = new THREE.Group();
      roadGroup.rotation.y = (i * Math.PI) / 2;
      roadDummy.position.set(0, 0, 0);
      roadDummy.rotation.set(0, (i * Math.PI) / 2, 0);
      subDummy.position.set(0, 0, 0);
      subDummy.rotation.set(0, 0, 0);
      subDummy.scale.set(1, 1, 1);

      // Wide 2-lane weathered asphalt street
      const road = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 80), asphaltMat);
      road.rotation.x = -Math.PI / 2;
      road.position.set(0, 0.02, 54);
      road.receiveShadow = true;
      roadGroup.add(road);

      // Raised concrete sidewalks flanking both sides of the avenue
      for (const side of [-4.9, 4.9]) {
        const sw = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.18, 78), sidewalkMat);
        sw.position.set(side, 0.09, 55);
        sw.receiveShadow = true;
        roadGroup.add(sw);
      }

      // Worn, faded & partially chipped yellow centerlines (instanced)
      for (let d = 22; d < 88; d += 5.2) {
        if ((i + Math.floor(d)) % 7 === 0) continue; // worn-away / cratered gap in road paint
        itemDummy.position.set(0, 0.036, d);
        itemDummy.rotation.set(-Math.PI / 2, 0, 0);
        itemDummy.scale.set(1, 1.9 + ((d * 3) % 0.6), 1);
        recordSubItem(dashMatrices);
      }

      // Worn cracked crosswalk zebra stripes (instanced)
      itemDummy.scale.set(1, 1, 1);
      itemDummy.rotation.set(-Math.PI / 2, 0, 0);
      for (let s = -2.8; s <= 2.8; s += 1.12) {
        itemDummy.position.set(s, 0.038, 18.2);
        recordSubItem(stripeMatrices);
      }

      // Physical 3D road craters / sunken potholes & scattered asphalt debris (instanced)
      for (let p = 0; p < 4; p++) {
        const pz = 24 + p * 11.5 + (i % 2) * 2.5;
        const px = ((p + i) % 2 === 0 ? -1 : 1) * (1.1 + (p % 3) * 0.65);
        itemDummy.position.set(px, 0.034, pz);
        itemDummy.rotation.set(-Math.PI / 2, 0, 0);
        itemDummy.scale.setScalar(0.95 + (p % 2) * 0.45);
        recordSubItem(holeMatrices);

        for (let c = 0; c < 2; c++) {
          itemDummy.position.set(px + (c === 0 ? 0.85 : -0.75), 0.12, pz + (c === 0 ? 0.4 : -0.5));
          itemDummy.scale.set(1.1, 0.45, 0.85);
          itemDummy.rotation.set(0.3, p + c, 0.2);
          recordSubItem(debrisMatrices);
        }
      }

      // Concrete Jersey roadblock barriers flanking the avenue edge (slightly askew from impacts)
      for (const bx of [-3.3, 3.3]) {
        const barrier = new THREE.Mesh(barrierGeo, sidewalkMat);
        barrier.position.set(bx, 0.425, 21.5);
        barrier.rotation.y = bx < 0 ? 0.34 : -0.22;
        barrier.receiveShadow = true;
        this.addDarkOutline(barrier, barrierEdgeGeo);
        roadGroup.add(barrier);
      }

      // Oil-stained sandbag choke walls & Barbed-Wire Fence Segments flanking the crosswalks
      addSandbagBarricade(roadGroup, -4.15, 18.0, 0.28, true);
      addSandbagBarricade(roadGroup, 4.15, 18.0, -0.28, true);
      addSandbagBarricade(roadGroup, -3.25, 16.4, 0.46, true);
      addSandbagBarricade(roadGroup, 3.25, 16.4, -0.46, true);
      addBarbedWireFence(-6.5, 16.9, 0.18);
      addBarbedWireFence(6.5, 16.9, -0.18);
      addBarbedWireFence(-5.6, 23.4, -0.22);
      addBarbedWireFence(5.6, 23.4, 0.22);

      // Traffic cones around crosswalk & barriers (instanced across all 4 avenues)
      const recordTrafficCone = (x: number, z: number, tipped: boolean, yaw: number) => {
        subDummy.position.set(x, tipped ? 0.17 : 0.03, z);
        subDummy.rotation.set(0, yaw, tipped ? Math.PI * 0.44 : 0);
        subDummy.scale.set(1, 1, 1);
        itemDummy.rotation.set(0, 0, 0);
        itemDummy.scale.set(1, 1, 1);

        itemDummy.position.set(0, 0.022, 0);
        recordSubItem(coneBaseMatrices);
        itemDummy.position.set(0, 0.29, 0);
        recordSubItem(coneBodyMatrices);
        itemDummy.position.set(0, 0.34, 0);
        recordSubItem(coneBandMatrices);
      };
      recordTrafficCone(-2.7, 19.8, false, 0.2);
      recordTrafficCone(2.6, 20.3, true, 0.8 + i * 0.5);
      recordTrafficCone(-1.8, 22.8, true, -0.6 + i * 0.3);
      recordTrafficCone(3.4, 24.4, false, -0.4);
      recordTrafficCone(-4.1, 26.2, false, 0.1);

      // Wooden pallets along avenue edges (instanced across all 4 avenues)
      const recordPallet = (x: number, y: number, z: number, rotX: number, rotY: number, rotZ: number) => {
        subDummy.position.set(x, y, z);
        subDummy.rotation.set(rotX, rotY, rotZ);
        subDummy.scale.set(1, 1, 1);
        itemDummy.rotation.set(0, 0, 0);
        itemDummy.scale.set(1, 1, 1);
        for (const rx of [-0.42, 0, 0.42]) {
          itemDummy.position.set(rx, 0.038, 0);
          recordSubItem(palletRunnerMatrices);
        }
        for (let s = -2; s <= 2; s++) {
          itemDummy.position.set(0, 0.095, s * 0.21);
          recordSubItem(palletPlankMatrices);
        }
      };
      recordPallet(-3.6, 0.36, 20.5, 0.28, 0.45, 0.72);
      recordPallet(4.2, 0.04, 25.4, 0, -0.35 + i * 0.2, 0.05);

      subDummy.position.set(0, 0, 0);
      subDummy.rotation.set(0, 0, 0);
      subDummy.scale.set(1, 1, 1);
      for (let s = 0; s < 10; s++) {
        itemDummy.rotation.set(-Math.PI / 2, 0, (s * 1.1 + i) % Math.PI);
        itemDummy.position.set(
          Math.sin(s * 2.3 + i) * 3.1,
          0.041 + (s % 3) * 0.002,
          16.8 + (s % 5) * 2.1
        );
        itemDummy.scale.set(0.75 + (s % 3) * 0.25, 0.7 + ((s + 1) % 2) * 0.3, 1);
        recordSubItem(scrapMatrices);
        scrapColors.push(paperColorPalette[(s + i) % paperColorPalette.length]);
      }

      // Crates, newspapers, fallen banners, confetti & streamers
      this.addAvenueSurvivalDebris(roadGroup, i, crateOliveMat, woodMat);

      this.root.add(roadGroup);
    }

    // Emit unified InstancedMeshes across all 4 avenues
    this.emitInstancedBatch(this.root, sandbagGeo, this.sharedSandbagMatA!, sandbagMatricesA, true);
    this.emitInstancedBatch(this.root, sandbagGeo, this.sharedSandbagMatB!, sandbagMatricesB, true);
    this.emitInstancedBatch(this.root, fencePostGeo, steelMat, fencePostMatrices);
    this.emitInstancedBatch(this.root, wireStrandGeo, steelMat, fenceStrandMatrices);
    this.emitInstancedBatch(this.root, wireCoilGeo, steelMat, fenceCoilMatrices);
    this.emitInstancedBatch(this.root, dashGeo, yellowLineMat, dashMatrices, true);
    this.emitInstancedBatch(this.root, stripeGeo, crosswalkMat, stripeMatrices, true);
    this.emitInstancedBatch(this.root, holeGeo, potholeMat, holeMatrices);
    this.emitInstancedBatch(this.root, debrisGeo, sidewalkMat, debrisMatrices);
    this.emitInstancedBatch(this.root, coneBaseGeo, rubberMat, coneBaseMatrices);
    this.emitInstancedBatch(this.root, coneBodyGeo, coneOrangeMat, coneBodyMatrices);
    this.emitInstancedBatch(this.root, coneBandGeo, coneBandMat, coneBandMatrices);
    this.emitInstancedBatch(this.root, runnerGeo, woodDarkMat, palletRunnerMatrices);
    this.emitInstancedBatch(this.root, plankGeo, woodMat, palletPlankMatrices);
    this.emitInstancedBatch(this.root, scrapGeo, scrapMat, scrapMatrices, false, scrapColors);
  }

  private addAvenueSurvivalDebris(
    roadGroup: THREE.Group,
    avenueIdx: number,
    crateOliveMat: THREE.MeshStandardMaterial,
    woodMat: THREE.MeshStandardMaterial
  ): void {
    const crateGeo = new THREE.BoxGeometry(0.62, 0.52, 0.62);
    const crate1 = new THREE.Mesh(crateGeo, crateOliveMat);
    crate1.position.set(4.15, 0.38, 25.3);
    crate1.rotation.set(0.04, 0.4, -0.06);
    roadGroup.add(crate1);

    const crate2 = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.4, 0.48), woodMat);
    crate2.position.set(-4.35, 0.28, 23.8);
    crate2.rotation.y = -0.32;
    roadGroup.add(crate2);

    // Folded/crumpled Newspaper debris along curbs & crosswalk edges
    if (!this.sharedNewspaperMat) {
      this.sharedNewspaperMat = new THREE.MeshStandardMaterial({
        map: this.createNewspaperTexture(),
        roughness: 0.94,
        side: THREE.DoubleSide,
      });
      const npGeo = new THREE.PlaneGeometry(0.44, 0.56, 3, 2);
      const posAttr = npGeo.attributes.position;
      for (let vi = 0; vi < posAttr.count; vi++) {
        const vx = posAttr.getX(vi);
        const vy = posAttr.getY(vi);
        // Subtle corner curl & center fold
        const curl = Math.abs(vx) * 0.08 + Math.max(0, vy) * 0.04;
        posAttr.setZ(vi, curl);
      }
      npGeo.computeVertexNormals();
      this.sharedNewspaperGeo = npGeo;
    }
    const newsSpots: [number, number, number][] = [
      [-3.7, 17.1, 0.4],
      [3.4, 22.4, -0.8],
      [-2.1, 24.9, 1.3],
      [4.5, 19.2, -0.25],
      [-4.6, 26.8, 0.9],
      [1.8, 27.6, -1.1],
    ];
    newsSpots.forEach(([nx, nz, nrot], nIdx) => {
      const sheet = new THREE.Mesh(this.sharedNewspaperGeo!, this.sharedNewspaperMat!);
      sheet.rotation.x = -Math.PI / 2;
      sheet.rotation.z = nrot + avenueIdx * 0.7;
      sheet.position.set(nx, Math.abs(nx) > 3.8 ? 0.188 : 0.043 + (nIdx % 2) * 0.003, nz);
      sheet.receiveShadow = true;
      roadGroup.add(sheet);
    });

    // Tattered fallen parade street banners ("SURVIVE", "PARADE", "STAY BACK") draped across avenue curbs
    if (!this.sharedBannerMats) {
      this.sharedBannerMats = [
        new THREE.MeshStandardMaterial({
          map: this.createBannerTexture('SURVIVE', '#991b1b', '#fef08a', '#facc15'),
          transparent: true,
          alphaTest: 0.35,
          roughness: 0.9,
          side: THREE.DoubleSide,
        }),
        new THREE.MeshStandardMaterial({
          map: this.createBannerTexture('PARADE', '#1d4ed8', '#f8fafc', '#fbbf24'),
          transparent: true,
          alphaTest: 0.35,
          roughness: 0.9,
          side: THREE.DoubleSide,
        }),
        new THREE.MeshStandardMaterial({
          map: this.createBannerTexture('STAY BACK', '#ca8a04', '#0f172a', '#18181b'),
          transparent: true,
          alphaTest: 0.35,
          roughness: 0.9,
          side: THREE.DoubleSide,
        }),
      ];
      const bGeo = new THREE.PlaneGeometry(2.9, 0.92, 10, 4);
      const bPos = bGeo.attributes.position;
      for (let vi = 0; vi < bPos.count; vi++) {
        const vx = bPos.getX(vi);
        const vy = bPos.getY(vi);
        // Crinkled fabric ripples & slight curb drape
        const ripple = Math.sin(vx * 3.1 + vy * 2.2) * 0.06 + Math.cos(vx * 5.2) * 0.03;
        const drape = vx < -0.5 ? 0.14 : 0;
        bPos.setZ(vi, ripple + drape);
      }
      bGeo.computeVertexNormals();
      this.sharedBannerGeo = bGeo;
    }

    const bannerSpecs: [number, number, number, number][] = [
      [-3.9, 22.8, 0.42, 0],
      [3.85, 25.2, -0.55, 1],
    ];
    bannerSpecs.forEach(([bx, bz, brot, offsetIdx]) => {
      const mat = this.sharedBannerMats![(avenueIdx + offsetIdx) % this.sharedBannerMats!.length];
      const banner = new THREE.Mesh(this.sharedBannerGeo!, mat);
      banner.rotation.x = -Math.PI / 2 + 0.06;
      banner.rotation.z = brot;
      banner.position.set(bx, 0.14, bz);
      banner.receiveShadow = true;
      roadGroup.add(banner);
    });

    // Scattered colorful parade confetti & curled streamers (InstancedMesh for 60fps performance)
    const confettiCount = 42;
    const confettiGeo = new THREE.PlaneGeometry(0.11, 0.07);
    const confettiMat = new THREE.MeshStandardMaterial({
      roughness: 0.78,
      side: THREE.DoubleSide,
    });
    const confettiInst = new THREE.InstancedMesh(confettiGeo, confettiMat, confettiCount);
    const confettiPalette = [
      new THREE.Color(0xef4444),
      new THREE.Color(0xfacc15),
      new THREE.Color(0x38bdf8),
      new THREE.Color(0xec4899),
      new THREE.Color(0x34d399),
    ];
    const dummy = new THREE.Object3D();
    for (let c = 0; c < confettiCount; c++) {
      const cx = Math.sin(c * 4.7 + avenueIdx * 1.9) * 4.5;
      const cz = 15.6 + ((c * 1.37 + avenueIdx * 0.9) % 14.5);
      const cy = Math.abs(cx) > 3.85 ? 0.186 + (c % 3) * 0.002 : 0.042 + (c % 3) * 0.002;
      dummy.position.set(cx, cy, cz);
      dummy.rotation.set(-Math.PI / 2 + ((c % 3) - 1) * 0.12, (c * 0.6) % 0.3, c * 1.4);
      dummy.scale.setScalar(0.8 + (c % 4) * 0.2);
      dummy.updateMatrix();
      confettiInst.setMatrixAt(c, dummy.matrix);
      confettiInst.setColorAt(c, confettiPalette[(c + avenueIdx) % confettiPalette.length]);
    }
    confettiInst.instanceMatrix.needsUpdate = true;
    if (confettiInst.instanceColor) confettiInst.instanceColor.needsUpdate = true;
    roadGroup.add(confettiInst);

    const streamerCount = 14;
    const streamerGeo = new THREE.PlaneGeometry(0.46, 0.055, 5, 1);
    const sPos = streamerGeo.attributes.position;
    for (let vi = 0; vi < sPos.count; vi++) {
      const vx = sPos.getX(vi);
      sPos.setZ(vi, Math.sin(vx * 11) * 0.04);
    }
    streamerGeo.computeVertexNormals();
    const streamerInst = new THREE.InstancedMesh(streamerGeo, confettiMat, streamerCount);
    for (let st = 0; st < streamerCount; st++) {
      const sx = Math.cos(st * 3.1 + avenueIdx) * 4.3;
      const sz = 16.0 + ((st * 2.1 + avenueIdx) % 13.0);
      const sy = Math.abs(sx) > 3.85 ? 0.192 : 0.048;
      dummy.position.set(sx, sy, sz);
      dummy.rotation.set(-Math.PI / 2, 0.1, st * 0.9 + avenueIdx);
      dummy.scale.set(0.85 + (st % 3) * 0.25, 1, 1);
      dummy.updateMatrix();
      streamerInst.setMatrixAt(st, dummy.matrix);
      streamerInst.setColorAt(st, confettiPalette[(st * 2 + avenueIdx) % confettiPalette.length]);
    }
    streamerInst.instanceMatrix.needsUpdate = true;
    if (streamerInst.instanceColor) streamerInst.instanceColor.needsUpdate = true;
    roadGroup.add(streamerInst);
  }

  private buildCityStreetlights(): void {
    const poleMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.75,
      roughness: 0.35,
    });
    const housingMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.7,
      roughness: 0.3,
    });

    const poleGeo = new THREE.CylinderGeometry(0.1, 0.14, 6.2, 8);
    const armGeo = new THREE.BoxGeometry(0.12, 0.12, 1.85);
    const lampBoxGeo = new THREE.BoxGeometry(0.52, 0.16, 0.85);
    const bulbGeo = new THREE.BoxGeometry(0.42, 0.08, 0.68);
    const coneGeo = new THREE.ConeGeometry(4.4, 6.1, 28, 1, true);

    // Place 3 streetlamps along each of the 4 avenues (12 total city streetlamps!)
    const distances = [19.5, 30.5, 42.0];

    for (let i = 0; i < 4; i++) {
      const avenueGroup = new THREE.Group();
      avenueGroup.rotation.y = (i * Math.PI) / 2;

      distances.forEach((dist, idx) => {
        const side = idx % 2 === 0 ? -4.4 : 4.4;
        const inwardDir = side < 0 ? 1 : -1;

        const lampUnit = new THREE.Group();
        lampUnit.position.set(side, 0, dist);

        // Tall steel streetlamp pole
        const pole = new THREE.Mesh(poleGeo, poleMat);
        pole.position.y = 3.1;
        lampUnit.add(pole);

        // Cantilever arm reaching over the asphalt lane
        const arm = new THREE.Mesh(armGeo, poleMat);
        arm.rotation.y = Math.PI / 2;
        arm.position.set(inwardDir * 0.85, 6.1, 0);
        lampUnit.add(arm);

        // Lamp housing
        const housing = new THREE.Mesh(lampBoxGeo, housingMat);
        housing.position.set(inwardDir * 1.65, 6.02, 0);
        lampUnit.add(housing);

        // Sodium-amber bulb (unlit slate in daylight, warm sodium glow at night)
        const bulbMat = new THREE.MeshBasicMaterial({ color: 0x475569 });
        const bulb = new THREE.Mesh(bulbGeo, bulbMat);
        bulb.position.set(inwardDir * 1.65, 5.92, 0);
        lampUnit.add(bulb);

        // Ultra-soft volumetric light haze (opacity <= 0.045, off in daylight)
        const baseConeOpacity = 0.042;
        const coneMat = this.createVolumetricConeMaterial(0xfef08a, 0.0);
        const cone = new THREE.Mesh(coneGeo, coneMat);
        cone.position.set(inwardDir * 1.65, 2.95, 0);
        cone.visible = false;
        lampUnit.add(cone);

        // Boosted soft radial-gradient illuminated pool on the asphalt
        const basePoolOpacity = 0.78;
        const poolMat = new THREE.MeshBasicMaterial({
          map: this.textures.softLightPool,
          color: 0xffe49e,
          transparent: true,
          opacity: 0.0,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });
        const pool = new THREE.Mesh(new THREE.PlaneGeometry(15.0, 15.0), poolMat);
        pool.rotation.x = -Math.PI / 2;
        pool.position.set(inwardDir * 1.65, 0.055, 0);
        pool.visible = false;
        lampUnit.add(pool);

        // Keep 0 per-streetlamp PointLights for 60fps shader speed (cones + additive pools light night avenues)
        const pointLight: THREE.PointLight | undefined = undefined;

        avenueGroup.add(lampUnit);
        this.streetLights.push({
          bulbMat,
          coneMat,
          coneMesh: cone,
          poolMat,
          poolMesh: pool,
          pointLight,
          baseIntensity: 2.1,
          baseConeOpacity,
          basePoolOpacity,
          unlitBulbHex: 0x475569,
          litBulbHex: 0xf2c96b,
          flickerSeed: i * 11.3 + idx * 5.7,
          isFaulty: (i + idx) % 2 === 1, // Half of the city streetlamps have realistic dying electrical flicker!
        });
      });

      this.root.add(avenueGroup);
    }
  }

  private createPortableGenerator(): THREE.Group {
    const gen = new THREE.Group();

    const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.75 });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65, metalness: 0.6 });
    const tankRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.38, metalness: 0.35 });
    const tankYellowMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.42, metalness: 0.25 });
    const mufflerMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.72, metalness: 0.55 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.88 });
    const panelMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5, metalness: 0.4 });
    const gaugeMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
    const switchMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const socketMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });

    // Skid base & vibration pads / wheels
    const skid = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.05, 0.58), frameMat);
    skid.position.y = 0.08;
    gen.add(skid);

    const wheelGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.06, 10);
    wheelGeo.rotateX(Math.PI / 2);
    for (const wz of [-0.28, 0.28]) {
      const wheel = new THREE.Mesh(wheelGeo, mufflerMat);
      wheel.position.set(-0.36, 0.085, wz);
      gen.add(wheel);
    }

    // Dark steel tubular roll-cage frame (4 uprights, 4 top rails, 4 bottom rails)
    const postGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.58, 6);
    for (const cx of [-0.4, 0.4]) {
      for (const cz of [-0.26, 0.26]) {
        const post = new THREE.Mesh(postGeo, frameMat);
        post.position.set(cx, 0.37, cz);
        gen.add(post);
      }
    }
    const longRailGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.82, 6);
    longRailGeo.rotateZ(Math.PI / 2);
    const shortRailGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.54, 6);
    shortRailGeo.rotateX(Math.PI / 2);
    for (const ry of [0.1, 0.65]) {
      for (const cz of [-0.26, 0.26]) {
        const lr = new THREE.Mesh(longRailGeo, frameMat);
        lr.position.set(0, ry, cz);
        gen.add(lr);
      }
      for (const cx of [-0.4, 0.4]) {
        const sr = new THREE.Mesh(shortRailGeo, frameMat);
        sr.position.set(cx, ry, 0);
        gen.add(sr);
      }
    }

    // Engine block & alternator drum inside cage
    const engine = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.36), ironMat);
    engine.position.set(-0.1, 0.25, 0);
    gen.add(engine);

    const alternator = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.24, 10), ironMat);
    alternator.rotation.z = Math.PI / 2;
    alternator.position.set(0.18, 0.24, 0);
    gen.add(alternator);

    // Top yellow/red diesel fuel tank + chrome filler cap
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.16, 0.44), tankRedMat);
    tank.position.set(-0.04, 0.53, 0);
    gen.add(tank);

    const tankTrim = new THREE.Mesh(new THREE.BoxGeometry(0.59, 0.055, 0.45), tankYellowMat);
    tankTrim.position.set(-0.04, 0.47, 0);
    gen.add(tankTrim);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.035, 8), chromeMat);
    cap.position.set(-0.18, 0.625, 0.1);
    gen.add(cap);

    // Black cylindrical exhaust muffler + angled exhaust pipe
    const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.26, 10), mufflerMat);
    muffler.rotation.x = Math.PI / 2;
    muffler.position.set(-0.28, 0.38, -0.18);
    gen.add(muffler);

    const tailpipe = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.22, 8), mufflerMat);
    tailpipe.position.set(-0.34, 0.49, -0.28);
    tailpipe.rotation.set(-0.45, 0, 0.25);
    gen.add(tailpipe);

    // Control gauge face on the front end-plate
    const controlBox = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.42), panelMat);
    controlBox.position.set(0.37, 0.32, 0);
    gen.add(controlBox);

    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 12), gaugeMat);
    dial.rotation.z = Math.PI / 2;
    dial.position.set(0.4, 0.4, -0.09);
    gen.add(dial);

    const killSwitch = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.045, 0.045), switchMat);
    killSwitch.position.set(0.4, 0.41, 0.08);
    gen.add(killSwitch);

    for (const sz of [-0.08, 0.08]) {
      const socket = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.065, 0.065), socketMat);
      socket.position.set(0.4, 0.25, sz);
      gen.add(socket);
    }

    return gen;
  }

  private buildPerimeterTripodFloodlights(): void {
    // Yellow portable survival tripod floodlights positioned near the 4 avenues,
    // aiming cleanly downward onto each avenue approach & crosswalk kill-zone
    const yellowMat = new THREE.MeshStandardMaterial({
      color: 0xeab308,
      roughness: 0.4,
      metalness: 0.4,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.5,
      metalness: 0.6,
    });

    const legGeo = new THREE.CylinderGeometry(0.04, 0.05, 2.8, 6);
    const headGeo = new THREE.BoxGeometry(0.9, 0.55, 0.22);
    const panelGeo = new THREE.PlaneGeometry(0.78, 0.44);
    // Apex at origin extending +8.2m along +Z so beam originates right at the halogen face
    const coneGeo = new THREE.ConeGeometry(3.8, 8.2, 28, 1, true);
    coneGeo.translate(0, -4.1, 0);
    coneGeo.rotateX(-Math.PI / 2);

    for (let i = 0; i < 4; i++) {
      const aveAngle = (i * Math.PI) / 2;
      const posAngle = aveAngle + 0.31;
      const dist = 15.4;
      const tripod = new THREE.Group();
      tripod.position.set(Math.cos(posAngle) * dist, 0, Math.sin(posAngle) * dist);
      // Aim cleanly down the corresponding main avenue approach
      tripod.lookAt(Math.cos(aveAngle) * 23, 0, Math.sin(aveAngle) * 23);

      // 3 Yellow tripod legs
      for (let l = 0; l < 3; l++) {
        const la = (l / 3) * Math.PI * 2;
        const leg = new THREE.Mesh(legGeo, yellowMat);
        leg.position.set(Math.cos(la) * 0.38, 1.35, Math.sin(la) * 0.38);
        leg.rotation.z = Math.cos(la) * 0.22;
        leg.rotation.x = -Math.sin(la) * 0.22;
        tripod.add(leg);
      }

      // Detailed portable diesel generator beside the tripod + connecting power cable
      const gen = this.createPortableGenerator();
      gen.position.set(0.92, 0, -0.32);
      gen.rotation.y = -0.35;
      tripod.add(gen);

      const cord = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.02, 0.9, 5),
        darkMat
      );
      cord.rotation.z = Math.PI / 2;
      cord.rotation.y = 0.35;
      cord.position.set(0.45, 0.025, -0.15);
      tripod.add(cord);

      // Halogen work-light head tilted downward onto the avenue asphalt
      const head = new THREE.Mesh(headGeo, darkMat);
      head.position.set(0, 2.85, 0);
      head.rotation.x = 0.36;
      tripod.add(head);

      const bulbMat = new THREE.MeshBasicMaterial({ color: 0x64748b });
      const panel = new THREE.Mesh(panelGeo, bulbMat);
      panel.position.set(0, 0, 0.12);
      head.add(panel);

      // Ultra-soft feathered beam cone attached directly to head (opacity <= 0.055)
      const baseConeOpacity = 0.052;
      const coneMat = this.createVolumetricConeMaterial(0xfef3c7, 0.0);
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.set(0, 0, 0.14);
      cone.visible = false;
      head.add(cone);

      // Boosted soft radial spotlight pool right where beam hits the avenue approach
      const basePoolOpacity = 0.86;
      const poolMat = new THREE.MeshBasicMaterial({
        map: this.textures.softLightPool,
        color: 0xffeba8,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(14.0, 14.0), poolMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(0, 0.06, 6.8);
      pool.visible = false;
      tripod.add(pool);

      this.root.add(tripod);
      this.streetLights.push({
        bulbMat,
        coneMat,
        coneMesh: cone,
        poolMat,
        poolMesh: pool,
        pointLight: undefined,
        baseIntensity: 2.35,
        baseConeOpacity,
        basePoolOpacity,
        unlitBulbHex: 0x64748b,
        litBulbHex: 0xfffbeb,
        flickerSeed: 37.5 + i * 9.1,
        isFaulty: i % 2 === 0, // Subtle generator stutter on half the work floodlights
      });
    }
  }

  private buildCitadelSearchlights(): void {
    // 2 Rotating warm-white searchlights mounted on opposite perimeter corners,
    // pitched downward so beams land cleanly on the 4 avenue approaches
    const towerMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.45,
      metalness: 0.72,
    });
    const housingMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.38,
      metalness: 0.78,
    });

    const poleGeo = new THREE.CylinderGeometry(0.14, 0.22, 3.6, 8);
    const drumGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.92, 12);
    drumGeo.rotateX(Math.PI / 2);
    const lensGeo = new THREE.CircleGeometry(0.36, 12);

    // Cone apex at origin extending +15.5m along +Z (lands cleanly on asphalt with 0.235 downward pitch)
    const searchConeGeo = new THREE.ConeGeometry(3.1, 15.5, 28, 1, true);
    searchConeGeo.translate(0, -7.75, 0);
    searchConeGeo.rotateX(-Math.PI / 2);

    const configs = [
      { angle: Math.PI / 4, speed: 0.48, phase: 0 },
      { angle: (5 * Math.PI) / 4, speed: 0.42, phase: Math.PI * 0.65 },
    ];

    for (const cfg of configs) {
      const dist = 14.3;
      const sx = Math.cos(cfg.angle) * dist;
      const sz = Math.sin(cfg.angle) * dist;

      const mount = new THREE.Group();
      mount.position.set(sx, 0, sz);

      const pole = new THREE.Mesh(poleGeo, towerMat);
      pole.position.y = 1.8;
      pole.castShadow = true;
      mount.add(pole);

      const turretPivot = new THREE.Group();
      turretPivot.position.y = 3.65;
      const baseYaw = Math.atan2(sx, sz);
      turretPivot.rotation.y = baseYaw;
      mount.add(turretPivot);

      const head = new THREE.Group();
      head.rotation.x = 0.235;
      turretPivot.add(head);

      const drum = new THREE.Mesh(drumGeo, housingMat);
      drum.castShadow = true;
      head.add(drum);

      const bulbMat = new THREE.MeshBasicMaterial({ color: 0x64748b });
      const lens = new THREE.Mesh(lensGeo, bulbMat);
      lens.position.z = 0.47;
      head.add(lens);

      const coneMat = this.createVolumetricConeMaterial(0xf5f7ff, 0.0);
      const cone = new THREE.Mesh(searchConeGeo, coneMat);
      cone.position.z = 0.45;
      cone.visible = false;
      head.add(cone);

      const poolMat = new THREE.MeshBasicMaterial({
        map: this.textures.softLightPool,
        color: 0xeef2ff,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const poolMesh = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 11.5), poolMat);
      poolMesh.rotation.x = -Math.PI / 2;
      poolMesh.position.set(sx, 0.062, sz);
      poolMesh.visible = false;
      this.root.add(poolMesh);

      this.root.add(mount);
      this.searchlights.push({
        turretPivot,
        coneMat,
        coneMesh: cone,
        poolMat,
        poolMesh,
        bulbMat,
        sx,
        sz,
        baseYaw,
        sweepArc: 0.55,
        speed: cfg.speed,
        phase: cfg.phase,
      });
    }
  }

  private buildCityBlocks(): void {
    // Low-profile 1-storey damaged post-apocalyptic storefronts & ruins (3.0m–4.2m tall)
    // so they frame the city streets authentically WITHOUT ever blocking the camera view!
    const slateWallTex = this.createBuildingWindowTexture('#323944');
    const coolWallTex = this.createBuildingWindowTexture('#28313d');
    const brickWallTex = this.createBuildingWindowTexture('#46312d');

    const slateNightTex = this.createBuildingEmissiveTexture('#323944', '#ffd166', '#7dd3fc');
    const coolNightTex = this.createBuildingEmissiveTexture('#28313d', '#7dd3fc', '#ffd166');
    const brickNightTex = this.createBuildingEmissiveTexture('#46312d', '#ffd166', '#7dd3fc');

    this.roofMat = new THREE.MeshStandardMaterial({
      map: this.textures.concrete,
      bumpMap: this.textures.concreteBump,
      bumpScale: 0.05,
      color: 0x262b33,
      roughness: 0.92,
      metalness: 0.1,
    });
    const charredRoofMat = this.roofMat;
    const rubbleMat = new THREE.MeshStandardMaterial({
      color: 0x4b5563,
      roughness: 0.92,
      metalness: 0.08,
    });
    const beamMat = new THREE.MeshStandardMaterial({
      color: 0x3b2618,
      roughness: 0.88,
    });

    const buildingConfigs: {
      x: number;
      z: number;
      w: number;
      h: number;
      d: number;
      tex: THREE.CanvasTexture;
      nightTex: THREE.CanvasTexture;
      sign?: { text: string; color: string };
    }[] = [
      // North-West Quadrant (Damaged 1-Storey Hardware Store & Garage Ruin)
      { x: -24, z: -23, w: 12, h: 3.8, d: 8.5, tex: slateWallTex, nightTex: slateNightTex, sign: { text: 'HARDWARE', color: '#facc15' } },
      { x: -37, z: -24, w: 9.5, h: 3.3, d: 9.5, tex: coolWallTex, nightTex: coolNightTex },
      { x: -25, z: -36, w: 11.5, h: 3.6, d: 8.5, tex: brickWallTex, nightTex: brickNightTex },

      // North-East Quadrant (Damaged 1-Storey 24H Diner & Strip Mall)
      { x: 24, z: -23, w: 11, h: 3.5, d: 8.5, tex: brickWallTex, nightTex: brickNightTex, sign: { text: '24H DINER', color: '#fb7185' } },
      { x: 37, z: -24, w: 10, h: 4.1, d: 9.5, tex: slateWallTex, nightTex: slateNightTex },
      { x: 25, z: -37, w: 11, h: 3.4, d: 8.5, tex: coolWallTex, nightTex: coolNightTex },

      // South-West Quadrant (Damaged 1-Storey Zom-Mart & Auto Shop)
      { x: -24, z: 24, w: 11.5, h: 3.7, d: 8.5, tex: coolWallTex, nightTex: coolNightTex, sign: { text: 'ZOM-MART', color: '#38bdf8' } },
      { x: -38, z: 25, w: 9.5, h: 3.2, d: 9.0, tex: slateWallTex, nightTex: slateNightTex },
      { x: -24, z: 37, w: 11, h: 3.5, d: 8.5, tex: brickWallTex, nightTex: brickNightTex },

      // South-East Quadrant (Damaged 1-Storey Power Substation & Warehouse)
      { x: 25, z: 24, w: 11.5, h: 3.9, d: 8.5, tex: slateWallTex, nightTex: slateNightTex, sign: { text: 'POWER CO', color: '#34d399' } },
      { x: 38, z: 25, w: 10, h: 3.4, d: 9.0, tex: brickWallTex, nightTex: brickNightTex },
      { x: 25, z: 38, w: 10.5, h: 3.3, d: 8.5, tex: coolWallTex, nightTex: coolNightTex },
    ];

    const rubbleGeo = new THREE.DodecahedronGeometry(0.65, 0);
    const roofWirePostGeo = new THREE.CylinderGeometry(0.025, 0.03, 0.52, 5);
    const roofCoilGeo = new THREE.TorusGeometry(0.18, 0.016, 4, 10);
    const wireSteelMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.55,
      metalness: 0.72,
    });
    const awningBracketGeo = new THREE.BoxGeometry(0.08, 0.08, 1.35);
    const craterMat = new THREE.MeshStandardMaterial({ color: 0x0b0e13, roughness: 0.98 });

    const rubbleMatrices: THREE.Matrix4[] = [];
    const roofPostMatrices: THREE.Matrix4[] = [];
    const roofCoilMatrices: THREE.Matrix4[] = [];
    const bDummy = new THREE.Object3D();
    const recordBuildingItem = (target: THREE.Matrix4[]) => {
      bDummy.updateMatrix();
      target.push(bDummy.matrix.clone());
    };

    for (const cfg of buildingConfigs) {
      const bGroup = new THREE.Group();
      bGroup.position.set(cfg.x, 0, cfg.z);

      const wallMat = new THREE.MeshStandardMaterial({
        map: cfg.tex,
        bumpMap: this.textures.concreteBump,
        bumpScale: 0.04,
        roughness: 0.85,
        metalness: 0.08,
        emissiveMap: cfg.nightTex,
        emissive: new THREE.Color(0xffdfa0),
        emissiveIntensity: 0.0,
      });
      this.buildingWallMats.push(wallMat);

      // Main 1-storey damaged storefront shell
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(cfg.w, cfg.h, cfg.d),
        [wallMat, wallMat, charredRoofMat, charredRoofMat, wallMat, wallMat]
      );
      body.position.y = cfg.h / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      this.addDarkOutline(body);
      bGroup.add(body);

      // Broken / jagged parapet wall fragments along roofline (shows blast damage)
      const p1 = new THREE.Mesh(new THREE.BoxGeometry(cfg.w * 0.42, 0.72, 0.35), charredRoofMat);
      p1.position.set(-cfg.w * 0.24, cfg.h + 0.3, cfg.z < 0 ? cfg.d / 2 - 0.18 : -cfg.d / 2 + 0.18);
      p1.rotation.z = -0.06;
      this.addDarkOutline(p1);
      const p2 = new THREE.Mesh(new THREE.BoxGeometry(cfg.w * 0.28, 0.55, 0.35), charredRoofMat);
      p2.position.set(cfg.w * 0.3, cfg.h + 0.22, cfg.z < 0 ? cfg.d / 2 - 0.18 : -cfg.d / 2 + 0.18);
      p2.rotation.z = 0.08;
      this.addDarkOutline(p2);
      bGroup.add(p1, p2);

      // Collapsed wooden/steel roof rafters sticking out of a caved-in roof crater
      const crater = new THREE.Mesh(
        new THREE.BoxGeometry(cfg.w * 0.48, 0.18, cfg.d * 0.48),
        craterMat
      );
      crater.position.set(cfg.w * 0.1, cfg.h + 0.02, 0);
      bGroup.add(crater);

      for (let b = 0; b < 3; b++) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(cfg.w * 0.44, 0.14, 0.18), beamMat);
        beam.position.set(cfg.w * 0.08, cfg.h + 0.18, -1.2 + b * 1.15);
        beam.rotation.z = (b % 2 === 0 ? 1 : -1) * 0.22;
        beam.rotation.y = (b - 1) * 0.12;
        bGroup.add(beam);
      }

      // Fallen concrete rubble chunks scattered around the damaged corner (instanced)
      const frontZ = cfg.z < 0 ? cfg.d / 2 + 0.75 : -cfg.d / 2 - 0.75;
      for (let r = 0; r < 5; r++) {
        bDummy.position.set(
          cfg.x + (r - 2) * 1.6 + (r % 2) * 0.4,
          0.28,
          cfg.z + frontZ + ((r % 3) - 1) * 0.55
        );
        bDummy.scale.set(0.7 + (r % 3) * 0.45, 0.45 + (r % 2) * 0.35, 0.75 + (r % 2) * 0.4);
        bDummy.rotation.set(r * 0.7, r * 1.1, r * 0.4);
        recordBuildingItem(rubbleMatrices);
      }

      // Slightly crooked/damaged Neon Rooftop Sign + Storefront Awning Canopy + Barbed-Wire Roof Trim
      if (cfg.sign) {
        const frontDir = cfg.z < 0 ? 1 : -1;
        const frontEdgeZ = frontDir * (cfg.d / 2);

        const signTex = this.createNeonSignTexture(cfg.sign.text, cfg.sign.color);
        const signMat = new THREE.MeshBasicMaterial({ map: signTex, color: 0x6b7280 });
        this.signMats.push(signMat);
        const sign = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.25, 0.24), signMat);
        sign.position.set(0, cfg.h + 0.78, frontEdgeZ - frontDir * 0.25);
        sign.rotation.z = cfg.x < 0 ? -0.07 : 0.06; // slightly crooked from damage!
        if (cfg.z > 0) sign.rotation.y = Math.PI;
        bGroup.add(sign);

        // Striped weathered fabric storefront awning canopy
        const awningPalettes: Record<string, [string, string]> = {
          HARDWARE: ['#b45309', '#374151'],
          '24H DINER': ['#991b1b', '#d6d3d1'],
          'ZOM-MART': ['#0e7490', '#334155'],
          'POWER CO': ['#ca8a04', '#1f2937'],
        };
        const [stripeA, stripeB] = awningPalettes[cfg.sign.text] ?? ['#475569', '#1e293b'];
        const awningMat = new THREE.MeshStandardMaterial({
          map: this.createAwningTexture(stripeA, stripeB),
          roughness: 0.88,
          metalness: 0.05,
        });
        const awningW = cfg.w * 0.74;
        const awningPivot = new THREE.Group();
        awningPivot.position.set(0, cfg.h * 0.68, frontEdgeZ);
        awningPivot.rotation.x = frontDir * 0.34;

        const canopy = new THREE.Mesh(new THREE.BoxGeometry(awningW, 0.07, 1.45), awningMat);
        canopy.position.set(0, 0, frontDir * 0.72);
        canopy.castShadow = true;
        canopy.receiveShadow = true;
        this.addDarkOutline(canopy);
        awningPivot.add(canopy);

        const valance = new THREE.Mesh(new THREE.BoxGeometry(awningW, 0.22, 0.05), awningMat);
        valance.position.set(0, -0.11, frontDir * 1.42);
        valance.rotation.x = -frontDir * 0.34;
        awningPivot.add(valance);

        for (const bx of [-awningW * 0.44, awningW * 0.44]) {
          const bracket = new THREE.Mesh(awningBracketGeo, wireSteelMat);
          bracket.position.set(bx, -0.06, frontDir * 0.66);
          awningPivot.add(bracket);
        }
        bGroup.add(awningPivot);

        // Barbed-wire trim along the front roofline parapet
        const wireSpan = cfg.w * 0.92;
        const wireStrandGeo = new THREE.CylinderGeometry(0.012, 0.012, wireSpan, 4);
        wireStrandGeo.rotateZ(Math.PI / 2);

        const postCount = 5;
        bDummy.scale.set(1, 1, 1);
        for (let p = 0; p < postCount; p++) {
          const px = -wireSpan / 2 + (p / (postCount - 1)) * wireSpan;
          bDummy.position.set(cfg.x + px, cfg.h + 0.24, cfg.z + frontEdgeZ - frontDir * 0.14);
          bDummy.rotation.set(frontDir * 0.28, 0, 0);
          recordBuildingItem(roofPostMatrices);
        }
        for (const wy of [cfg.h + 0.34, cfg.h + 0.46]) {
          const strand = new THREE.Mesh(wireStrandGeo, wireSteelMat);
          strand.position.set(0, wy, frontEdgeZ - frontDir * 0.06);
          bGroup.add(strand);
        }
        const coilCount = Math.floor(wireSpan / 0.52);
        for (let c = 0; c < coilCount; c++) {
          const cx = -wireSpan / 2 + 0.26 + c * 0.52;
          bDummy.position.set(cfg.x + cx, cfg.h + 0.38, cfg.z + frontEdgeZ - frontDir * 0.06);
          bDummy.rotation.set(0.2, 0.45 + (c % 2) * 0.35, 0);
          recordBuildingItem(roofCoilMatrices);
        }
      }

      this.root.add(bGroup);
    }

    this.emitInstancedBatch(this.root, rubbleGeo, rubbleMat, rubbleMatrices, true);
    this.emitInstancedBatch(this.root, roofWirePostGeo, wireSteelMat, roofPostMatrices);
    this.emitInstancedBatch(this.root, roofCoilGeo, wireSteelMat, roofCoilMatrices);
  }

  private buildUrbanPropsAndVehicles(): void {
    // 1. Multi-Tier Jagged Stylized Pine/Evergreen Trees + Gnarled Skeletal Dead Trees
    const barkMat = new THREE.MeshStandardMaterial({
      color: 0x3b2c20,
      roughness: 0.95,
      metalness: 0.04,
    });
    const pineMats = [
      new THREE.MeshStandardMaterial({ color: 0x1b3422, roughness: 0.9, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: 0x243e25, roughness: 0.9, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: 0x2e4627, roughness: 0.92, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: 0x3a4729, roughness: 0.92, flatShading: true }), // weathered olive pine
    ];

    // Flared 7-sided irregular evergreen tier geometries (zero sphere blobs!)
    const tierGeos = [
      new THREE.ConeGeometry(1.9, 2.0, 7),
      new THREE.ConeGeometry(1.52, 1.85, 7),
      new THREE.ConeGeometry(1.14, 1.65, 7),
      new THREE.ConeGeometry(0.74, 1.45, 7),
    ];

    const treeCoords: [number, number, boolean][] = [
      [-14.5, -18, false],
      [-18, -14.5, false],
      [14.5, -18, true], // Dead gnarled tree
      [18, -14.5, false],
      [-14.5, 18, false],
      [-18, 14.5, true], // Dead gnarled tree
      [14.5, 18, false],
      [18, 14.5, false],
      [-31, -13, false],
      [31, -13, false],
      [-31, 13, false],
      [31, 13, true],
    ];

    treeCoords.forEach(([tx, tz, isDead], idx) => {
      const tree = new THREE.Group();
      tree.position.set(tx, 0, tz);
      tree.rotation.y = idx * 1.4;

      if (isDead) {
        // Gnarled skeletal dead tree with crooked leafless branches & secondary twigs
        const trunkH = 3.5;
        const trunk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.12, 0.34, trunkH, 7),
          barkMat
        );
        trunk.position.y = trunkH / 2;
        trunk.rotation.z = (idx % 2 === 0 ? 1 : -1) * 0.08;
        trunk.castShadow = true;
        trunk.receiveShadow = true;
        tree.add(trunk);

        for (let b = 0; b < 5; b++) {
          const bAngle = (b / 5) * Math.PI * 2 + idx * 0.55;
          const bLen = 1.3 + (b % 2) * 0.5;
          const branch = new THREE.Mesh(
            new THREE.CylinderGeometry(0.03, 0.11, bLen, 6),
            barkMat
          );
          branch.position.set(
            Math.cos(bAngle) * 0.44,
            trunkH * 0.65 + b * 0.22,
            Math.sin(bAngle) * 0.44
          );
          branch.rotation.z = -Math.cos(bAngle) * 0.78;
          branch.rotation.x = Math.sin(bAngle) * 0.78;
          tree.add(branch);
        }
      } else {
        // Multi-tier jagged pine/evergreen silhouette (sturdy bark trunk + 4 rotated flared ConeGeometry tiers)
        const scaleMult = 0.92 + (idx % 3) * 0.11;
        const trunkH = 2.6 * scaleMult;
        const trunk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.15, 0.34, trunkH, 7),
          barkMat
        );
        trunk.position.y = trunkH / 2;
        trunk.rotation.z = (idx % 2 === 0 ? 1 : -1) * 0.04;
        trunk.castShadow = true;
        trunk.receiveShadow = true;
        tree.add(trunk);

        const tierHeights = [trunkH * 0.76, trunkH * 1.18, trunkH * 1.56, trunkH * 1.94];
        tierGeos.forEach((geo, tIdx) => {
          const tier = new THREE.Mesh(geo, pineMats[(idx + tIdx) % pineMats.length]);
          tier.position.y = tierHeights[tIdx];
          tier.rotation.y = tIdx * 0.48 + idx * 0.3;
          // Slight natural asymmetry per tier so pine silhouette looks jagged & organic
          tier.scale.set(
            scaleMult * (0.94 + ((idx + tIdx) % 2) * 0.14),
            scaleMult * (0.96 + (tIdx % 2) * 0.1),
            scaleMult * (0.92 + ((idx + tIdx + 1) % 2) * 0.15)
          );
          tier.rotation.z = ((tIdx % 2 === 0 ? 1 : -1) * 0.04);
          tier.castShadow = true;
          tier.receiveShadow = true;
          tree.add(tier);
        });
      }

      this.root.add(tree);
    });

    // 2. Realistic Multi-Part Abandoned Vehicles (2 Burning Wrecks near perimeter corners + 2 abandoned sedans)
    this.spawnVehicle(16.8, -10.8, 0.35, '#5a6573', 'rv', true, '#d97706', 'UNIT 7');
    this.spawnVehicle(-17.5, 11.5, -0.45, '#8c1d1d', 'truck', true, '#facc15', 'FD-04');
    this.spawnVehicle(-11.2, -26.0, 0.18, '#2b4566', 'sedan', false, '#cbd5e1', 'PD-09');
    this.spawnVehicle(11.4, 27.5, -0.22, '#ca8a04', 'sedan', false, '#18181b', 'TAXI');

    // 3. Rusted Oil & Burning Fire Barrels near the street barricades
    const barrelGeo = new THREE.CylinderGeometry(0.36, 0.38, 1.02, 12);
    const barrelMat = new THREE.MeshStandardMaterial({
      color: 0x8c2323,
      roughness: 0.62,
      metalness: 0.45,
    });
    const burnBarrelMat = new THREE.MeshStandardMaterial({
      color: 0x292524,
      roughness: 0.85,
      metalness: 0.55,
    });
    const emberMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    const barrelSpots: [number, number, boolean][] = [
      [-5.6, 17.2, true],
      [-6.3, 17.6, false],
      [5.6, -17.2, true],
      [6.2, -16.8, false],
      [17.2, 5.6, false],
      [-17.2, -5.6, false],
    ];
    barrelSpots.forEach(([bx, bz, isBurning], idx) => {
      const barrel = new THREE.Mesh(barrelGeo, isBurning ? burnBarrelMat : barrelMat);
      barrel.position.set(bx, 0.51, bz);
      barrel.castShadow = true;
      this.root.add(barrel);

      if (isBurning) {
        const ember = new THREE.Mesh(new THREE.CircleGeometry(0.32, 10), emberMat);
        ember.rotation.x = -Math.PI / 2;
        ember.position.set(bx, 1.03, bz);
        this.root.add(ember);
        this.addFireEffect(this.root, bx, 1.02, bz, 0.62, false, 19.3 + idx * 7.1);
      }
    });
  }

  private buildExplosiveBarrels(): void {
    // 6 Bright Red/Yellow Hazard-Banded Interactive Explosive Fuel Barrels along avenue choke points
    const drumGeo = new THREE.CylinderGeometry(0.42, 0.44, 1.18, 14);
    const bandGeo = new THREE.CylinderGeometry(0.436, 0.436, 0.34, 14);
    const capGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.08, 8);

    const drumMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.4,
      metalness: 0.48,
    });
    const bandMat = new THREE.MeshStandardMaterial({
      map: this.textures.hazardStripe,
      color: 0xfacc15,
      roughness: 0.45,
      metalness: 0.25,
    });

    const barrelLocations: [number, number][] = [
      [-2.2, 24.5],
      [2.3, 31.0],
      [2.2, -24.5],
      [-2.3, -31.0],
      [25.0, 2.2],
      [-25.0, -2.2],
    ];

    barrelLocations.forEach(([bx, bz], i) => {
      const group = new THREE.Group();
      group.position.set(bx, 0, bz);

      const drum = new THREE.Mesh(drumGeo, drumMat);
      drum.position.y = 0.59;
      drum.castShadow = true;
      drum.receiveShadow = true;
      group.add(drum);

      const band = new THREE.Mesh(bandGeo, bandMat);
      band.position.y = 0.62;
      group.add(band);

      const beaconMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
      this.barrelBeaconMats.push(beaconMat);
      const cap = new THREE.Mesh(capGeo, beaconMat);
      cap.position.set(0.14, 1.2, 0);
      group.add(cap);

      this.root.add(group);
      this.explosiveBarrels.push({
        id: i + 1,
        mesh: group,
        pos: new THREE.Vector3(bx, 0, bz),
        alive: true,
      });
    });
  }

  public detonateBarrelAt(pos: THREE.Vector3, radius: number): { pos: THREE.Vector3 } | null {
    let closest: ExplosiveBarrel | null = null;
    let bestDist = Infinity;
    for (const b of this.explosiveBarrels) {
      if (!b.alive) continue;
      const d = Math.hypot(b.pos.x - pos.x, b.pos.z - pos.z);
      if (d <= radius && d < bestDist) {
        bestDist = d;
        closest = b;
      }
    }
    if (!closest) return null;
    closest.alive = false;
    closest.mesh.visible = false;
    return { pos: closest.pos.clone() };
  }

  public respawnBarrels(): void {
    for (const b of this.explosiveBarrels) {
      b.alive = true;
      b.mesh.visible = true;
    }
  }

  private getSupplyParachuteTexture(): THREE.CanvasTexture {
    if (this.supplyParachuteTex) return this.supplyParachuteTex;
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const stripes = 8;
    const stripeW = size / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#f8fafc' : i % 4 === 1 ? '#10b981' : '#f59e0b';
      ctx.fillRect(i * stripeW, 0, stripeW, size);
    }
    ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
    ctx.fillRect(0, size - 18, size, 18);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.supplyParachuteTex = tex;
    return tex;
  }

  private clearSupplyCrate(): void {
    if (this.activeSupplyCrate) {
      this.activeSupplyCrate.mesh.visible = false;
      this.root.remove(this.activeSupplyCrate.mesh);
      this.activeSupplyCrate = null;
    }
    if (this.supplyCrateRig) {
      for (const d of this.supplyCrateRig.disposables) {
        d.dispose();
      }
      this.supplyCrateRig = null;
    }
  }

  public spawnSupplyCrate(): void {
    this.clearSupplyCrate();

    // Pick one of 3 unobstructed mid-avenue positions (avoids bottom-left HUD & right shop drawer)
    const cleanSpots: [number, number][] = [
      [0, -18.5],
      [18.5, 0],
      [-17.8, -2.2],
      [2.2, -18.2],
    ];
    const [bx, bz] = cleanSpots[Math.floor(Math.random() * cleanSpots.length)];
    const x = bx + (Math.random() - 0.5) * 1.4;
    const z = bz + (Math.random() - 0.5) * 1.4;

    const rewards: SupplyCrateReward[] = ['ammo', 'btc', 'energy'];
    const reward = rewards[Math.floor(Math.random() * rewards.length)];

    // Lazily allocate shared crate & parachute geometries once
    this.supplyBoxGeo ??= new THREE.BoxGeometry(1.18, 0.88, 1.18);
    this.supplyBandGeo ??= new THREE.BoxGeometry(1.23, 0.22, 1.23);
    this.supplyLidGeo ??= new THREE.BoxGeometry(1.25, 0.14, 1.25);
    this.supplyCapGeo ??= new THREE.CylinderGeometry(0.16, 0.2, 0.14, 10);
    if (!this.supplyBeaconGeo) {
      this.supplyBeaconGeo = new THREE.CylinderGeometry(0.18, 0.72, 14.0, 16, 1, true);
      this.supplyBeaconGeo.translate(0, 7.0, 0);
    }
    if (!this.supplyRingGeo) {
      this.supplyRingGeo = new THREE.RingGeometry(1.12, 1.48, 32);
      this.supplyRingGeo.rotateX(-Math.PI / 2);
    }
    this.supplyChuteGeo ??= new THREE.SphereGeometry(
      1.35,
      16,
      10,
      0,
      Math.PI * 2,
      0,
      Math.PI * 0.48
    );
    this.supplyCordGeo ??= new THREE.CylinderGeometry(0.015, 0.015, 2.25, 4);

    const disposables: Array<{ dispose(): void }> = [];
    const crateMat = new THREE.MeshStandardMaterial({
      color: 0x059669,
      emissive: 0x10b981,
      emissiveIntensity: 0.45,
      roughness: 0.34,
      metalness: 0.55,
    });
    const goldTrimMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.35,
      roughness: 0.32,
      metalness: 0.65,
    });
    const rewardCapHex =
      reward === 'btc' ? 0xfbbf24 : reward === 'energy' ? 0x38bdf8 : 0x34d399;
    const capMat = new THREE.MeshBasicMaterial({ color: rewardCapHex });
    const chuteMat = new THREE.MeshStandardMaterial({
      map: this.getSupplyParachuteTexture(),
      roughness: 0.65,
      side: THREE.DoubleSide,
    });
    const cordMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
    const beaconMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    disposables.push(crateMat, goldTrimMat, capMat, chuteMat, cordMat, beaconMat, ringMat);

    const crateRoot = new THREE.Group();
    crateRoot.position.set(x, 0, z);

    // Pulsing ground landing ring
    const ringMesh = new THREE.Mesh(this.supplyRingGeo, ringMat);
    ringMesh.position.y = 0.06;
    crateRoot.add(ringMesh);

    // Soft vertical beacon beam
    const beaconMesh = new THREE.Mesh(this.supplyBeaconGeo, beaconMat);
    beaconMesh.position.y = 0.05;
    crateRoot.add(beaconMesh);

    // Descending crate + parachute assembly
    const dropGroup = new THREE.Group();
    dropGroup.position.y = 14.0;
    crateRoot.add(dropGroup);

    const crateMesh = new THREE.Mesh(this.supplyBoxGeo, crateMat);
    crateMesh.position.y = 0.46;
    crateMesh.castShadow = true;
    crateMesh.receiveShadow = true;
    dropGroup.add(crateMesh);

    const bandMesh = new THREE.Mesh(this.supplyBandGeo, goldTrimMat);
    bandMesh.position.y = 0;
    crateMesh.add(bandMesh);

    const lidMesh = new THREE.Mesh(this.supplyLidGeo, goldTrimMat);
    lidMesh.position.y = 0.44;
    crateMesh.add(lidMesh);

    const capMesh = new THREE.Mesh(this.supplyCapGeo, capMat);
    capMesh.position.y = 0.54;
    crateMesh.add(capMesh);

    // White-striped open parachute canopy & 4 suspension cords
    const chuteGroup = new THREE.Group();
    chuteGroup.position.y = 2.85;
    dropGroup.add(chuteGroup);

    const canopy = new THREE.Mesh(this.supplyChuteGeo, chuteMat);
    canopy.position.y = 0.05;
    canopy.castShadow = true;
    chuteGroup.add(canopy);

    const cornerOffsets: [number, number][] = [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ];
    for (const [cx, cz] of cornerOffsets) {
      const cord = new THREE.Mesh(this.supplyCordGeo, cordMat);
      cord.position.set(cx * 0.68, -0.95, cz * 0.68);
      cord.rotation.z = cx * 0.22;
      cord.rotation.x = -cz * 0.22;
      chuteGroup.add(cord);
    }

    this.root.add(crateRoot);

    this.activeSupplyCrate = {
      mesh: crateRoot,
      pos: new THREE.Vector3(x, 0, z),
      reward,
      alive: true,
      life: 18.0,
    };
    this.supplyCrateRig = {
      dropGroup,
      chuteGroup,
      crateMesh,
      crateMat,
      beaconMesh,
      beaconMat,
      ringMesh,
      ringMat,
      age: 0,
      disposables,
    };
  }

  public collectSupplyCrateAt(
    pos: THREE.Vector3,
    radius: number
  ): { reward: SupplyCrateReward; pos: THREE.Vector3 } | null {
    if (!this.activeSupplyCrate || !this.activeSupplyCrate.alive) return null;
    const dist = Math.hypot(
      this.activeSupplyCrate.pos.x - pos.x,
      this.activeSupplyCrate.pos.z - pos.z
    );
    if (dist > radius) return null;

    const reward = this.activeSupplyCrate.reward;
    const collectedPos = this.activeSupplyCrate.pos.clone();
    this.activeSupplyCrate.alive = false;
    this.clearSupplyCrate();
    return { reward, pos: collectedPos };
  }

  private addFireEffect(
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    scale: number,
    withPointLight: boolean,
    seed: number
  ): void {
    const flameColors = [0xdc2626, 0xf97316, 0xfef08a];
    const flameScales: [number, number][] = [
      [0.48 * scale, 1.35 * scale],
      [0.34 * scale, 1.05 * scale],
      [0.2 * scale, 0.72 * scale],
    ];

    const flames: { mesh: THREE.Mesh; baseScaleY: number; phase: number }[] = [];
    const coneGeo = new THREE.ConeGeometry(1, 1, 8);
    coneGeo.translate(0, 0.5, 0);

    flameColors.forEach((col, idx) => {
      const fMat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: idx === 2 ? 0.92 : 0.74,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(coneGeo, fMat);
      const [rw, rh] = flameScales[idx];
      mesh.scale.set(rw, rh, rw);
      mesh.position.set(x + (idx - 1) * 0.05 * scale, y, z);
      parent.add(mesh);
      flames.push({ mesh, baseScaleY: rh, phase: seed + idx * 2.1 });
    });

    const smokeGeo = new THREE.DodecahedronGeometry(0.36 * scale, 1);
    const smoke: FireSmokePuff[] = [];
    for (let s = 0; s < 5; s++) {
      const sMat = new THREE.MeshBasicMaterial({
        color: 0x18181b,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      });
      const puff = new THREE.Mesh(smokeGeo, sMat);
      puff.position.set(x, y + 0.5 * scale, z);
      parent.add(puff);
      smoke.push({
        mesh: puff,
        phase: (s / 5) + (seed % 1),
        speed: 0.38 + (s % 2) * 0.1,
        driftX: (s % 2 === 0 ? 1 : -1) * 0.25 * scale,
        driftZ: ((s % 3) - 1) * 0.2 * scale,
        baseX: x,
        baseY: y + 0.45 * scale,
        baseZ: z,
      });
    }

    const light: THREE.PointLight | undefined = withPointLight ? undefined : undefined;

    this.fireEmitters.push({
      flames,
      smoke,
      light,
      baseIntensity: 2.5,
      seed,
    });
  }

  private spawnVehicle(
    x: number,
    z: number,
    rotY: number,
    baseHex: string,
    style: 'sedan' | 'truck' | 'rv',
    isBurning = false,
    stripeHex = '#cbd5e1',
    label?: string
  ): void {
    const car = new THREE.Group();
    car.position.set(x, 0, z);
    car.rotation.y = rotY;
    // Slight realistic wrecked/flat-tire tilt
    car.rotation.z = (x > 0 ? 1 : -1) * 0.04;

    const len = style === 'rv' ? 5.6 : style === 'truck' ? 5.8 : 4.2;
    const w = style === 'sedan' ? 1.88 : 2.25;
    const h = style === 'sedan' ? 1.38 : 2.25;

    const paintTex = this.createVehiclePaintTexture(baseHex, stripeHex, label);
    const bodyMat = new THREE.MeshStandardMaterial({
      map: paintTex,
      color: 0xffffff,
      roughness: 0.56,
      metalness: 0.34,
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: 0x1e242d,
      roughness: 0.55,
      metalness: 0.68,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.25,
      metalness: 0.88,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x0b1220,
      roughness: 0.14,
      metalness: 0.9,
    });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x111317, roughness: 0.92 });

    // Lower body chassis
    const lowerH = style === 'sedan' ? 0.62 : 0.88;
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(w, lowerH, len), bodyMat);
    chassis.position.y = lowerH / 2 + 0.34;
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    this.addDarkOutline(chassis);
    car.add(chassis);

    // Front & Rear Metal Bumpers + Radiator Grille
    const bumperGeo = new THREE.BoxGeometry(w + 0.1, 0.2, 0.24);
    const frontBumper = new THREE.Mesh(bumperGeo, darkMetalMat);
    frontBumper.position.set(0, 0.44, len / 2 + 0.06);
    const rearBumper = new THREE.Mesh(bumperGeo, darkMetalMat);
    rearBumper.position.set(0, 0.44, -len / 2 - 0.06);
    car.add(frontBumper, rearBumper);

    const grille = new THREE.Mesh(new THREE.BoxGeometry(w * 0.58, 0.32, 0.08), darkMetalMat);
    grille.position.set(0, 0.68, len / 2 + 0.02);
    car.add(grille);

    if (style === 'sedan') {
      // Sloped Hood & Aerodynamic Cabin Greenhouse + Angled Windshield + Rear Trunk
      const hood = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, 0.14, len * 0.3), bodyMat);
      hood.position.set(0, lowerH + 0.34, len * 0.3);
      hood.rotation.x = 0.09;
      this.addDarkOutline(hood);
      car.add(hood);

      const cabin = new THREE.Mesh(new THREE.BoxGeometry(w * 0.84, 0.54, len * 0.44), bodyMat);
      cabin.position.set(0, lowerH + 0.58, -0.15);
      cabin.castShadow = true;
      this.addDarkOutline(cabin);
      car.add(cabin);

      // Sloped front & rear dark reflective windshields
      const wsGeo = new THREE.BoxGeometry(w * 0.78, 0.48, 0.08);
      const frontWs = new THREE.Mesh(wsGeo, glassMat);
      frontWs.position.set(0, lowerH + 0.56, len * 0.11);
      frontWs.rotation.x = -0.52;
      const rearWs = new THREE.Mesh(wsGeo, glassMat);
      rearWs.position.set(0, lowerH + 0.56, -len * 0.22);
      rearWs.rotation.x = 0.46;
      car.add(frontWs, rearWs);

      // Side windows & side mirrors
      const sideGlass = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.87, 0.38, len * 0.36),
        glassMat
      );
      sideGlass.position.set(0, lowerH + 0.58, -0.15);
      car.add(sideGlass);

      for (const sx of [-w * 0.52, w * 0.52]) {
        const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.12), darkMetalMat);
        mirror.position.set(sx, lowerH + 0.4, len * 0.12);
        car.add(mirror);
      }
    } else if (style === 'rv') {
      // Full-height Armored Camper Body + Sloped Nose + Rooftop Cargo Rack & Barrels
      const upperBody = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, h * 0.62, len * 0.86), bodyMat);
      upperBody.position.set(0, lowerH + h * 0.31 + 0.2, -len * 0.05);
      upperBody.castShadow = true;
      this.addDarkOutline(upperBody);
      car.add(upperBody);

      const frontWs = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, 0.62, 0.1), glassMat);
      frontWs.position.set(0, lowerH + 0.55, len * 0.39);
      frontWs.rotation.x = -0.22;
      car.add(frontWs);

      // Rooftop steel cargo rack + supply crate
      const rack = new THREE.Mesh(new THREE.BoxGeometry(w * 0.85, 0.12, len * 0.65), darkMetalMat);
      rack.position.set(0, lowerH + h * 0.62 + 0.28, -0.35);
      car.add(rack);
    } else {
      // Vintage Fire/Utility Truck: Front Cab + Rear Equipment Bed + Emergency Lightbar
      const cab = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, 0.95, len * 0.34), bodyMat);
      cab.position.set(0, lowerH + 0.72, len * 0.18);
      cab.castShadow = true;
      this.addDarkOutline(cab);
      car.add(cab);

      const cabWs = new THREE.Mesh(new THREE.BoxGeometry(w * 0.84, 0.52, 0.1), glassMat);
      cabWs.position.set(0, lowerH + 0.78, len * 0.36);
      cabWs.rotation.x = -0.18;
      car.add(cabWs);

      const rearDeck = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, 0.72, len * 0.52), bodyMat);
      rearDeck.position.set(0, lowerH + 0.55, -len * 0.24);
      rearDeck.castShadow = true;
      this.addDarkOutline(rearDeck);
      car.add(rearDeck);

      // Roof Red/Amber Emergency Lightbar
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.16, 0.24),
        new THREE.MeshBasicMaterial({ color: 0xef4444 })
      );
      bar.position.set(0, lowerH + 1.28, len * 0.22);
      car.add(bar);
      this.hazardLights.push(bar);
    }

    // 4 Realistic Tires with Metallic Alloy Rims
    const tireGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.32, 14);
    tireGeo.rotateZ(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.34, 10);
    rimGeo.rotateZ(Math.PI / 2);
    for (const wx of [-w * 0.49, w * 0.49]) {
      for (const wz of [-len * 0.31, len * 0.31]) {
        const tire = new THREE.Mesh(tireGeo, tireMat);
        tire.position.set(wx, 0.42, wz);
        const rim = new THREE.Mesh(rimGeo, chromeMat);
        rim.position.set(wx, 0.42, wz);
        car.add(tire, rim);
      }
    }

    // Dim Warm Headlights + Blinking Amber Hazard Tail-Lights
    const headMat = new THREE.MeshBasicMaterial({ color: 0xd9c27a });
    const hazardMat = new THREE.MeshBasicMaterial({ color: 0xea580c });
    for (const lx of [-w * 0.34, w * 0.34]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.08), headMat);
      hl.position.set(lx, 0.72, len / 2 + 0.03);
      car.add(hl);

      const hz = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.15, 0.08), hazardMat);
      hz.position.set(lx, 0.72, -len / 2 - 0.03);
      car.add(hz);
      this.hazardLights.push(hz);
    }

    if (isBurning) {
      const fireY = style === 'rv' ? 1.55 : 1.38;
      const fireZ = style === 'rv' ? 1.2 : 0.9;
      this.addFireEffect(car, 0, fireY, fireZ, 1.18, true, x * 1.7 + z * 0.9);
    }

    this.root.add(car);
  }

  public update(sunFactor: number, isBlackout: boolean, dt = 0.016): void {
    const nowSec = performance.now() * 0.001;

    // Building windows: OFF in Day Prep (sunFactor > 0.55), warm lit at night (0.78)
    const windowNightT = sunFactor > 0.55 ? 0.0 : THREE.MathUtils.clamp((0.55 - sunFactor) / 0.43, 0, 1);
    const windowEmissive = isBlackout ? windowNightT * 0.08 : windowNightT * 0.78;
    for (const wm of this.buildingWallMats) {
      wm.emissiveIntensity = windowEmissive;
    }

    // Neon rooftop signs: unlit painted boards in daylight, glowing neon at night
    const signBright = sunFactor > 0.55 ? 0.44 : THREE.MathUtils.lerp(isBlackout ? 0.22 : 1.0, 0.44, (sunFactor - 0.12) / 0.43);
    for (const sm of this.signMats) {
      sm.color.setScalar(signBright);
    }

    // Streetlamps & tripod floodlights: OFF completely during daylight (sunFactor > 0.65), ramp up as dusk falls
    const lampNightT = sunFactor > 0.65 ? 0.0 : THREE.MathUtils.clamp((0.65 - sunFactor) / 0.53, 0, 1);
    const nightStrength = Math.max(0.12, 1 - sunFactor * 0.88);
    const powerMult = isBlackout ? 0.22 : 1.0;

    for (const sl of this.streetLights) {
      let flicker = 1.0;
      if (sl.isFaulty && !isBlackout && lampNightT > 0.01) {
        // Realistic dying sodium/fluorescent lamp stutter (steady most of the time, brief irregular blinks!)
        const wave1 = Math.sin(nowSec * 3.7 + sl.flickerSeed);
        const wave2 = Math.sin(nowSec * 19.3 + sl.flickerSeed * 2.1);
        const wave3 = Math.sin(nowSec * 0.85 + sl.flickerSeed * 0.7);
        if (wave3 > 0.62 && wave2 > 0.15) {
          flicker = 0.08; // sharp electrical blink-out!
        } else if (wave1 > 0.82) {
          flicker = 0.48; // brief voltage dip
        }
      }

      const eff = lampNightT * powerMult * flicker;
      const isLit = eff > 0.002;
      sl.coneMesh.visible = isLit;
      sl.poolMesh.visible = isLit;
      sl.coneMat.uniforms.opacity.value = sl.baseConeOpacity * eff;
      sl.poolMat.opacity = sl.basePoolOpacity * eff;
      sl.bulbMat.color.setHex(
        !isLit
          ? sl.unlitBulbHex
          : flicker < 0.2
          ? 0x3f3728
          : isBlackout
          ? 0x991b1b
          : sl.litBulbHex
      );
      if (sl.pointLight) {
        sl.pointLight.intensity = sl.baseIntensity * eff;
        sl.pointLight.color.setHex(isBlackout ? 0xef4444 : 0xf5be69);
      }
    }

    // 2 Sweeping Citadel Searchlights: OFF during day (sunFactor > 0.65), sweep avenue approaches at night
    const searchStrength = isBlackout || sunFactor > 0.65 ? 0.0 : THREE.MathUtils.clamp((0.65 - sunFactor) / 0.53, 0, 1);
    const searchLit = searchStrength > 0.002;
    for (const sr of this.searchlights) {
      const yaw = sr.baseYaw + Math.sin(nowSec * sr.speed + sr.phase) * sr.sweepArc;
      sr.turretPivot.rotation.y = yaw;
      sr.coneMesh.visible = searchLit;
      sr.poolMesh.visible = searchLit;
      sr.coneMat.uniforms.opacity.value = 0.042 * searchStrength;
      sr.poolMat.opacity = 0.58 * searchStrength;
      sr.poolMesh.position.set(sr.sx + Math.sin(yaw) * 13.5, 0.062, sr.sz + Math.cos(yaw) * 13.5);
      sr.bulbMat.color.setHex(isBlackout ? 0x7f1d1d : searchLit ? 0xfef9c3 : 0x64748b);
    }

    // Animate burning wrecked vehicles & fire barrels (flickering flames, rising smoke, warm light)
    for (const fe of this.fireEmitters) {
      const f1 = Math.sin(nowSec * 13.7 + fe.seed);
      const f2 = Math.cos(nowSec * 21.3 + fe.seed * 1.4);
      const flicker = 0.82 + 0.18 * (f1 * 0.6 + f2 * 0.4);

      for (const fl of fe.flames) {
        const localFlick = 0.82 + Math.sin(nowSec * 16.5 + fl.phase) * 0.24;
        fl.mesh.scale.y = fl.baseScaleY * localFlick;
        fl.mesh.rotation.y = nowSec * 2.5 + fl.phase;
      }

      for (const sm of fe.smoke) {
        sm.phase = (sm.phase + dt * sm.speed) % 1;
        const p = sm.phase;
        sm.mesh.position.set(
          sm.baseX + sm.driftX * p + Math.sin(nowSec * 1.8 + p * 6) * 0.14,
          sm.baseY + p * 3.1,
          sm.baseZ + sm.driftZ * p
        );
        const s = 0.65 + p * 1.65;
        sm.mesh.scale.setScalar(s);
        (sm.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.44;
      }

      if (fe.light) {
        fe.light.intensity = fe.baseIntensity * flicker * (0.7 + nightStrength * 0.45);
      }
    }

    // Subtle warning pulse on interactive explosive fuel barrels
    const pulse = 0.55 + 0.45 * Math.sin(nowSec * 4.5);
    for (const bm of this.barrelBeaconMats) {
      bm.color.setRGB(1.0, 0.55 + pulse * 0.35, 0.08);
    }

    // Blink abandoned vehicle hazard lights & fire truck roof bar
    const blinkOn = Math.floor(nowSec * 1.9) % 2 === 0;
    for (const hz of this.hazardLights) {
      hz.visible = blinkOn;
    }

    // Animate Mid-Wave Airdrop Supply Crate (1.2s parachute descent, beacon spin/pulse, 18s expiry)
    if (this.activeSupplyCrate && this.activeSupplyCrate.alive && this.supplyCrateRig) {
      this.activeSupplyCrate.life -= dt;
      if (this.activeSupplyCrate.life <= 0) {
        this.clearSupplyCrate();
      } else {
        const rig = this.supplyCrateRig;
        rig.age += dt;

        if (rig.age < 1.2) {
          const dropT = rig.age / 1.2;
          const eased = 1 - Math.pow(1 - dropT, 2.4);
          rig.dropGroup.position.y = (1 - eased) * 14.0;
          rig.dropGroup.rotation.z = Math.sin(rig.age * 5.0) * (1 - dropT) * 0.14;
        } else {
          rig.dropGroup.position.y = 0.08 + Math.sin(nowSec * 3.2) * 0.06;
          rig.dropGroup.rotation.z = 0;
          const postAge = rig.age - 1.2;
          const chuteScaleY = Math.max(0.28, 1.0 - postAge * 0.45);
          rig.chuteGroup.scale.set(1.0 + (1.0 - chuteScaleY) * 0.18, chuteScaleY, 1.0 + (1.0 - chuteScaleY) * 0.18);
          rig.chuteGroup.position.y = 2.85 - (1.0 - chuteScaleY) * 1.15;
          rig.chuteGroup.rotation.z = Math.sin(nowSec * 2.2) * 0.08;
        }

        rig.crateMesh.rotation.y += dt * 0.65;

        const urgency =
          this.activeSupplyCrate.life < 3.5 ? 0.45 + 0.55 * Math.sin(nowSec * 16.0) : 1.0;
        rig.beaconMesh.rotation.y += dt * 1.4;
        rig.beaconMat.opacity = (0.24 + Math.sin(nowSec * 4.5) * 0.08) * urgency;

        const ringPulse = 1.0 + Math.sin(nowSec * 5.5) * 0.15;
        rig.ringMesh.scale.setScalar(ringPulse);
        rig.ringMesh.rotation.z += dt * 1.2;
        rig.ringMat.opacity = (0.72 + Math.sin(nowSec * 5.5) * 0.2) * urgency;
        rig.crateMat.emissiveIntensity = 0.42 + Math.sin(nowSec * 4.0) * 0.18;
      }
    }
  }

  private buildBridgeBlockades(): void {
    const barrierGeo = new THREE.BoxGeometry(8.8, 1.35, 1.1);
    const barrierMat = new THREE.MeshStandardMaterial({
      color: 0x292524,
      roughness: 0.86,
      metalness: 0.25,
    });
    const laserMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.82,
    });
    const beamGeo = new THREE.BoxGeometry(8.4, 0.14, 0.14);

    for (const lane of [1, 3]) {
      const ang = (lane * Math.PI) / 2;
      const g = new THREE.Group();
      g.position.set(Math.cos(ang) * 25.0, 0, Math.sin(ang) * 25.0);
      g.rotation.y = Math.atan2(Math.cos(ang), Math.sin(ang));

      const wall = new THREE.Mesh(barrierGeo, barrierMat);
      wall.position.y = 0.68;
      wall.receiveShadow = true;
      g.add(wall);

      for (const yOff of [1.55, 1.95]) {
        const beam = new THREE.Mesh(beamGeo, laserMat);
        beam.position.y = yOff;
        g.add(beam);
      }
      g.visible = false;
      this.root.add(g);
      this.bridgeBlockades.push(g);
    }
  }

  public applyScenario(scenario: ScenarioConfig): void {
    const showBlockades = scenario.id === 'bridge';
    for (const b of this.bridgeBlockades) {
      b.visible = showBlockades;
    }
    if (scenario.id === 'blizzard') {
      this.roadMat.color.setHex(0xb8cde0);
      this.sidewalkMat.color.setHex(0x9fb8cf);
      this.roofMat.color.setHex(0x7c97b2);
    } else if (scenario.id === 'bridge') {
      this.roadMat.color.setHex(0x8c7065);
      this.sidewalkMat.color.setHex(0x69534c);
      this.roofMat.color.setHex(0x3a2622);
    } else if (scenario.id === 'toxic') {
      this.roadMat.color.setHex(0x6e856d);
      this.sidewalkMat.color.setHex(0x556b54);
      this.roofMat.color.setHex(0x253827);
    } else {
      this.roadMat.color.setHex(0xffffff);
      this.sidewalkMat.color.setHex(0x6b7788);
      this.roofMat.color.setHex(0x262b33);
    }
  }

  public deployMinePack(activeLanes: number[]): number {
    if (this.activeMines.length >= 12) return 0;
    this.mineDiscGeo ??= new THREE.CylinderGeometry(0.45, 0.52, 0.14, 12);
    this.mineRingGeo ??= new THREE.RingGeometry(0.55, 0.72, 16);
    this.mineRingGeo.rotateX(-Math.PI / 2);

    const discMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.45,
      metalness: 0.7,
    });
    let placed = 0;
    for (let i = 0; i < 3 && this.activeMines.length < 12; i++) {
      const lane = activeLanes[(this.activeMines.length + i) % activeLanes.length];
      const ang = (lane * Math.PI) / 2;
      const dist = 17.5 + ((this.activeMines.length + i) % 3) * 2.1;
      const lat = (((this.activeMines.length + i) % 3) - 1) * 1.9;
      const mx = Math.cos(ang) * dist - Math.sin(ang) * lat;
      const mz = Math.sin(ang) * dist + Math.cos(ang) * lat;

      const tooClose = this.activeMines.some((m) => Math.hypot(m.x - mx, m.z - mz) < 1.6);
      if (tooClose) continue;

      const group = new THREE.Group();
      group.position.set(mx, 0.05, mz);
      const disc = new THREE.Mesh(this.mineDiscGeo, discMat);
      disc.position.y = 0.07;
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xef4444,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      });
      const ring = new THREE.Mesh(this.mineRingGeo, ringMat);
      ring.position.y = 0.02;
      group.add(disc, ring);
      this.root.add(group);
      this.activeMines.push({ group, ringMat, x: mx, z: mz });
      placed++;
    }
    return placed;
  }

  public checkMineTrigger(zx: number, zz: number): { x: number; z: number } | null {
    for (let i = this.activeMines.length - 1; i >= 0; i--) {
      const m = this.activeMines[i];
      if (Math.hypot(m.x - zx, m.z - zz) <= 2.3) {
        this.root.remove(m.group);
        m.ringMat.dispose();
        this.activeMines.splice(i, 1);
        return { x: m.x, z: m.z };
      }
    }
    return null;
  }

  public deployLaserFence(activeLanes: number[]): boolean {
    if (this.activeFences.length >= activeLanes.length) return false;
    const usedAngles = new Set(this.activeFences.map((f) => Math.round(f.laneAngle * 100)));
    const targetLane =
      activeLanes.find((l) => !usedAngles.has(Math.round(((l * Math.PI) / 2) * 100))) ??
      activeLanes[0];
    const ang = (targetLane * Math.PI) / 2;
    const dist = 19.2;
    const fx = Math.cos(ang) * dist;
    const fz = Math.sin(ang) * dist;

    this.fencePostTrapGeo ??= new THREE.CylinderGeometry(0.14, 0.18, 1.4, 8);
    this.fenceBeamGeo ??= new THREE.CylinderGeometry(0.055, 0.055, 7.6, 8);
    this.fenceBeamGeo.rotateX(Math.PI / 2);

    const postMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.8,
      roughness: 0.3,
    });
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xe879f9,
      transparent: true,
      opacity: 0.85,
    });

    const group = new THREE.Group();
    group.position.set(fx, 0, fz);
    group.rotation.y = ang;

    for (const side of [-3.8, 3.8]) {
      const post = new THREE.Mesh(this.fencePostTrapGeo, postMat);
      post.position.set(0, 0.7, side);
      group.add(post);
    }
    for (const yBeam of [0.45, 0.85, 1.2]) {
      const beam = new THREE.Mesh(this.fenceBeamGeo, beamMat);
      beam.position.set(0, yBeam, 0);
      group.add(beam);
    }

    this.root.add(group);
    this.activeFences.push({
      group,
      beamMat,
      x: fx,
      z: fz,
      laneAngle: ang,
      halfWidth: 4.0,
      life: 40,
    });
    return true;
  }

  public getActiveLaserFences(): ReadonlyArray<ActiveLaserFence> {
    return this.activeFences;
  }

  public updateTraps(dt: number): number {
    const nowSec = performance.now() * 0.001;
    const blink = 0.45 + 0.55 * Math.abs(Math.sin(nowSec * 5.2));
    for (const m of this.activeMines) {
      m.ringMat.opacity = blink;
    }

    for (let i = this.activeFences.length - 1; i >= 0; i--) {
      const f = this.activeFences[i];
      f.life -= dt;
      if (f.life <= 0) {
        this.root.remove(f.group);
        f.beamMat.dispose();
        this.activeFences.splice(i, 1);
      } else {
        const pulse = 0.7 + 0.3 * Math.sin(nowSec * 14 + i);
        f.beamMat.opacity = f.life < 4 ? (f.life / 4) * 0.85 : pulse * 0.88;
      }
    }
    return this.activeFences.length;
  }

  public clearTraps(): void {
    this.clearSupplyCrate();
    for (const m of this.activeMines) {
      this.root.remove(m.group);
      m.ringMat.dispose();
    }
    this.activeMines = [];
    for (const f of this.activeFences) {
      this.root.remove(f.group);
      f.beamMat.dispose();
    }
    this.activeFences = [];
  }
}
