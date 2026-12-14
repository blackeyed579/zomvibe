import * as THREE from 'three';
import { ProceduralTextures } from './ProceduralTextures';

interface StreetLightRig {
  bulbMat: THREE.MeshBasicMaterial;
  coneMat: THREE.ShaderMaterial;
  poolMat: THREE.MeshBasicMaterial;
  pointLight?: THREE.PointLight;
  baseIntensity: number;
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
  bulbMat: THREE.MeshBasicMaterial;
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

export class CityEnvironment {
  private root = new THREE.Group();
  private textures: ProceduralTextures;
  private streetLights: StreetLightRig[] = [];
  private hazardLights: THREE.Mesh[] = [];
  private windowMats: THREE.MeshBasicMaterial[] = [];
  private fireEmitters: FireEmitter[] = [];
  private searchlights: SearchlightRig[] = [];
  private barrelBeaconMats: THREE.MeshBasicMaterial[] = [];
  public explosiveBarrels: ExplosiveBarrel[] = [];

  constructor(scene: THREE.Scene, textures: ProceduralTextures) {
    this.textures = textures;
    this.buildAvenuesAndCrosswalks();
    this.buildCityStreetlights();
    this.buildPerimeterTripodFloodlights();
    this.buildCitadelSearchlights();
    this.buildCityBlocks();
    this.buildUrbanPropsAndVehicles();
    this.buildExplosiveBarrels();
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
          float fresnel = pow(abs(dot(normalize(vNormal), normalize(vViewDir))), 1.7);
          float vFade = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
          gl_FragColor = vec4(uColor, opacity * fresnel * vFade);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  }

  private createBuildingWindowTexture(baseHex: string, accentHex: string): THREE.CanvasTexture {
    const w = 256;
    const h = 160;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, w, h);

    // Weathering, grime, soot & blast scorch marks
    for (let i = 0; i < 65; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const r = Math.random() * 26 + 8;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(
        0,
        Math.random() > 0.45 ? 'rgba(10, 12, 16, 0.55)' : 'rgba(90, 78, 66, 0.28)'
      );
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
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

    // Single-storey storefront windows (mix of dimly lit, shattered dark & boarded-up planks)
    const cols = 4;
    for (let c = 0; c < cols; c++) {
      const wx = 16 + c * 60;
      const wy = 46;
      const winW = 40;
      const winH = 66;
      const state = (c * 7 + baseHex.charCodeAt(1)) % 3;

      // Dark interior or dim flickering interior light
      ctx.fillStyle = state === 0 ? accentHex : '#090d14';
      ctx.fillRect(wx, wy, winW, winH);

      // Jagged shattered glass shards inside broken windows
      if (state !== 0) {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.25)';
        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.lineTo(wx + 16, wy);
        ctx.lineTo(wx + 6, wy + 24);
        ctx.closePath();
        ctx.fill();
      }

      // Wooden barricade planks nailed crookedly across broken storefront windows
      if (state === 2) {
        ctx.fillStyle = '#6b4423';
        ctx.save();
        ctx.translate(wx + winW / 2, wy + 22);
        ctx.rotate(-0.14);
        ctx.fillRect(-24, -5, 48, 10);
        ctx.restore();

        ctx.save();
        ctx.translate(wx + winW / 2, wy + 44);
        ctx.rotate(0.11);
        ctx.fillRect(-24, -5, 48, 10);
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

  private buildAvenuesAndCrosswalks(): void {
    // Realistic weathered PBR asphalt with stone-aggregate bump map & wet specular sheen
    const asphaltMat = new THREE.MeshStandardMaterial({
      map: this.textures.asphalt,
      bumpMap: this.textures.asphaltBump,
      bumpScale: 0.06,
      roughness: 0.68,
      metalness: 0.14,
    });
    const sidewalkMat = new THREE.MeshStandardMaterial({
      map: this.textures.concrete,
      bumpMap: this.textures.concreteBump,
      bumpScale: 0.04,
      color: 0x6b7788,
      roughness: 0.82,
      metalness: 0.08,
    });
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
    const sandbagGeo = new THREE.CapsuleGeometry(0.16, 0.38, 4, 6);
    sandbagGeo.rotateZ(Math.PI / 2);
    const sandbagMatA = new THREE.MeshStandardMaterial({ color: 0x7c6f58, roughness: 0.94 });
    const sandbagMatB = new THREE.MeshStandardMaterial({ color: 0x675b46, roughness: 0.96 });

    const fencePostGeo = new THREE.CylinderGeometry(0.04, 0.05, 1.35, 6);
    const wireStrandGeo = new THREE.CylinderGeometry(0.012, 0.012, 3.0, 4);
    wireStrandGeo.rotateZ(Math.PI / 2);
    const wireCoilGeo = new THREE.TorusGeometry(0.28, 0.02, 5, 12);
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x525e6e,
      roughness: 0.55,
      metalness: 0.72,
    });

    const addSandbagBarricade = (parent: THREE.Group, x: number, z: number, rotY: number) => {
      const sbGroup = new THREE.Group();
      sbGroup.position.set(x, 0, z);
      sbGroup.rotation.y = rotY;
      for (let row = 0; row < 3; row++) {
        const cols = 4 - (row === 2 ? 1 : 0);
        for (let col = 0; col < cols; col++) {
          const bag = new THREE.Mesh(sandbagGeo, (row + col) % 2 === 0 ? sandbagMatA : sandbagMatB);
          bag.position.set(
            (col - (cols - 1) / 2) * 0.62 + (row % 2) * 0.14,
            0.16 + row * 0.25,
            ((col + row) % 2 - 0.5) * 0.08
          );
          bag.rotation.y = ((col % 3) - 1) * 0.08;
          bag.castShadow = true;
          bag.receiveShadow = true;
          sbGroup.add(bag);
        }
      }
      parent.add(sbGroup);
    };

    const addBarbedWireFence = (parent: THREE.Group, x: number, z: number, rotY: number) => {
      const fw = new THREE.Group();
      fw.position.set(x, 0, z);
      fw.rotation.y = rotY;

      for (const px of [-1.45, 0, 1.45]) {
        const post = new THREE.Mesh(fencePostGeo, steelMat);
        post.position.set(px, 0.66, 0);
        post.rotation.z = px === 0 ? 0.04 : -0.05;
        post.castShadow = true;
        fw.add(post);
      }
      for (const wy of [0.42, 0.82, 1.18]) {
        const wire = new THREE.Mesh(wireStrandGeo, steelMat);
        wire.position.set(0, wy, 0);
        fw.add(wire);
      }
      for (let c = -3; c <= 3; c++) {
        const coil = new THREE.Mesh(wireCoilGeo, steelMat);
        coil.position.set(c * 0.42, 0.72, (c % 2) * 0.06);
        coil.rotation.y = 0.55 + (c % 2) * 0.3;
        coil.rotation.x = 0.22;
        fw.add(coil);
      }
      parent.add(fw);
    };

    for (let i = 0; i < 4; i++) {
      const roadGroup = new THREE.Group();
      roadGroup.rotation.y = (i * Math.PI) / 2;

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

      // Worn, faded & partially chipped yellow centerlines
      for (let d = 22; d < 88; d += 5.2) {
        if ((i + Math.floor(d)) % 7 === 0) continue; // worn-away / cratered gap in road paint
        const dash = new THREE.Mesh(
          new THREE.PlaneGeometry(0.2, 1.9 + ((d * 3) % 0.6)),
          yellowLineMat
        );
        dash.rotation.x = -Math.PI / 2;
        dash.position.set(0, 0.036, d);
        dash.receiveShadow = true;
        roadGroup.add(dash);
      }

      // Worn cracked crosswalk zebra stripes
      for (let s = -2.8; s <= 2.8; s += 1.12) {
        const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 2.2), crosswalkMat);
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(s, 0.038, 18.2);
        stripe.receiveShadow = true;
        roadGroup.add(stripe);
      }

      // Physical 3D road craters / sunken potholes & scattered asphalt debris along each avenue
      const potholeMat = new THREE.MeshStandardMaterial({ color: 0x0b0d11, roughness: 0.98 });
      const debrisGeo = new THREE.DodecahedronGeometry(0.28, 0);
      for (let p = 0; p < 4; p++) {
        const pz = 24 + p * 11.5 + (i % 2) * 2.5;
        const px = ((p + i) % 2 === 0 ? -1 : 1) * (1.1 + (p % 3) * 0.65);
        const hole = new THREE.Mesh(new THREE.CircleGeometry(0.95 + (p % 2) * 0.45, 9), potholeMat);
        hole.rotation.x = -Math.PI / 2;
        hole.position.set(px, 0.034, pz);
        roadGroup.add(hole);

        // Broken asphalt chunks next to the pothole
        for (let c = 0; c < 2; c++) {
          const chunk = new THREE.Mesh(debrisGeo, sidewalkMat);
          chunk.position.set(px + (c === 0 ? 0.85 : -0.75), 0.12, pz + (c === 0 ? 0.4 : -0.5));
          chunk.scale.set(1.1, 0.45, 0.85);
          chunk.rotation.set(0.3, p + c, 0.2);
          roadGroup.add(chunk);
        }
      }

      // Concrete Jersey roadblock barriers flanking the avenue edge (slightly askew from impacts)
      for (const bx of [-3.3, 3.3]) {
        const barrier = new THREE.Mesh(barrierGeo, sidewalkMat);
        barrier.position.set(bx, 0.425, 21.5);
        barrier.rotation.y = bx < 0 ? 0.34 : -0.22;
        barrier.castShadow = true;
        barrier.receiveShadow = true;
        roadGroup.add(barrier);
      }

      // Sandbag Barricades & Barbed-Wire Fence Segments flanking the street approaches
      addSandbagBarricade(roadGroup, -4.15, 18.0, 0.28);
      addSandbagBarricade(roadGroup, 4.15, 18.0, -0.28);
      addBarbedWireFence(roadGroup, -6.5, 16.9, 0.18);
      addBarbedWireFence(roadGroup, 6.5, 16.9, -0.18);
      addBarbedWireFence(roadGroup, -5.6, 23.4, -0.22);
      addBarbedWireFence(roadGroup, 5.6, 23.4, 0.22);

      this.root.add(roadGroup);
    }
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
    const coneGeo = new THREE.ConeGeometry(4.4, 6.1, 18, 1, true);
    const poolGeo = new THREE.CircleGeometry(5.2, 24);

    // Place 4 streetlamps along each of the 4 avenues (16 total city streetlamps!)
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
        pole.castShadow = true;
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

        // Glowing warm sodium-amber bulb
        const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
        const bulb = new THREE.Mesh(bulbGeo, bulbMat);
        bulb.position.set(inwardDir * 1.65, 5.92, 0);
        lampUnit.add(bulb);

        // Soft volumetric golden light cone beaming onto the street (Fresnel + vertical shader fade)
        const coneMat = this.createVolumetricConeMaterial(0xfef08a, 0.28);
        const cone = new THREE.Mesh(coneGeo, coneMat);
        cone.position.set(inwardDir * 1.65, 2.95, 0);
        lampUnit.add(cone);

        // Soft radial-gradient illuminated pool on the asphalt (no hard vector edges!)
        const poolMat = new THREE.MeshBasicMaterial({
          map: this.textures.softLightPool,
          color: 0xffe49e,
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });
        const pool = new THREE.Mesh(new THREE.PlaneGeometry(13.5, 13.5), poolMat);
        pool.rotation.x = -Math.PI / 2;
        pool.position.set(inwardDir * 1.65, 0.055, 0);
        lampUnit.add(pool);

        // Real warm PointLight on the 2 closest streetlamps per avenue (dimmer & moodier)
        let pointLight: THREE.PointLight | undefined;
        if (idx < 2) {
          pointLight = new THREE.PointLight(0xffcb78, 1.75, 21, 1.5);
          pointLight.position.set(inwardDir * 1.65, 5.4, 0);
          lampUnit.add(pointLight);
        }

        avenueGroup.add(lampUnit);
        this.streetLights.push({
          bulbMat,
          coneMat,
          poolMat,
          pointLight,
          baseIntensity: 1.75,
          flickerSeed: i * 11.3 + idx * 5.7,
          isFaulty: (i + idx) % 2 === 1, // Half of the city streetlamps have realistic dying electrical flicker!
        });
      });

      this.root.add(avenueGroup);
    }
  }

  private buildPerimeterTripodFloodlights(): void {
    // Yellow portable survival tripod floodlights (inspired by the reference image!)
    // Placed right outside the 4 diagonal corners of the perimeter wall aiming outward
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
    const genMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.5,
      metalness: 0.35,
    });

    const legGeo = new THREE.CylinderGeometry(0.04, 0.05, 2.8, 6);
    const headGeo = new THREE.BoxGeometry(0.9, 0.55, 0.22);
    const panelGeo = new THREE.PlaneGeometry(0.78, 0.44);
    const coneGeo = new THREE.ConeGeometry(4.2, 8.5, 16, 1, true);
    const poolGeo = new THREE.CircleGeometry(4.8, 20);

    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI) / 2 + Math.PI / 4;
      const dist = 15.6;
      const tripod = new THREE.Group();
      tripod.position.set(Math.cos(angle) * dist, 0, Math.sin(angle) * dist);
      tripod.lookAt(Math.cos(angle) * 35, 0, Math.sin(angle) * 35);

      // 3 Yellow tripod legs
      for (let l = 0; l < 3; l++) {
        const la = (l / 3) * Math.PI * 2;
        const leg = new THREE.Mesh(legGeo, yellowMat);
        leg.position.set(Math.cos(la) * 0.38, 1.35, Math.sin(la) * 0.38);
        leg.rotation.z = Math.cos(la) * 0.22;
        leg.rotation.x = -Math.sin(la) * 0.22;
        tripod.add(leg);
      }

      // Small red portable generator next to the tripod
      const gen = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.58, 0.55), genMat);
      gen.position.set(0.85, 0.29, -0.2);
      gen.castShadow = true;
      tripod.add(gen);

      // Halogen work-light head
      const head = new THREE.Mesh(headGeo, darkMat);
      head.position.set(0, 2.85, 0);
      head.rotation.x = 0.35;
      tripod.add(head);

      const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfffbeb });
      const panel = new THREE.Mesh(panelGeo, bulbMat);
      panel.position.set(0, 0, 0.12);
      head.add(panel);

      // Forward-angled soft volumetric warm beam cone (Fresnel + vertical shader fade)
      const coneMat = this.createVolumetricConeMaterial(0xfef3c7, 0.32);
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.rotation.x = -Math.PI * 0.36;
      cone.position.set(0, 1.45, 3.8);
      tripod.add(cone);

      // Soft radial spotlight pool in front of the tripod
      const poolMat = new THREE.MeshBasicMaterial({
        map: this.textures.softLightPool,
        color: 0xffeba8,
        transparent: true,
        opacity: 0.6,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(12.5, 12.5), poolMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(0, 0.06, 5.2);
      tripod.add(pool);

      const pointLight = new THREE.PointLight(0xffd68a, 2.05, 19, 1.45);
      pointLight.position.set(0, 3.2, 3.5);
      tripod.add(pointLight);

      this.root.add(tripod);
      this.streetLights.push({
        bulbMat,
        coneMat,
        poolMat,
        pointLight,
        baseIntensity: 2.05,
        flickerSeed: 37.5 + i * 9.1,
        isFaulty: i % 2 === 0, // Subtle generator stutter on half the work floodlights
      });
    }
  }

  private buildCitadelSearchlights(): void {
    // 2 Rotating warm-white volumetric searchlight beams mounted on opposite perimeter corners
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

    // Cone apex at origin extending +28m along +Z
    const searchConeGeo = new THREE.ConeGeometry(4.2, 28, 22, 1, true);
    searchConeGeo.translate(0, -14, 0);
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
      head.rotation.x = 0.13;
      turretPivot.add(head);

      const drum = new THREE.Mesh(drumGeo, housingMat);
      drum.castShadow = true;
      head.add(drum);

      const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
      const lens = new THREE.Mesh(lensGeo, bulbMat);
      lens.position.z = 0.47;
      head.add(lens);

      const coneMat = this.createVolumetricConeMaterial(0xf5f7ff, 0.22);
      const cone = new THREE.Mesh(searchConeGeo, coneMat);
      cone.position.z = 0.45;
      head.add(cone);

      this.root.add(mount);
      this.searchlights.push({
        turretPivot,
        coneMat,
        bulbMat,
        baseYaw,
        sweepArc: 0.85,
        speed: cfg.speed,
        phase: cfg.phase,
      });
    }
  }

  private buildCityBlocks(): void {
    // Low-profile 1-storey damaged post-apocalyptic storefronts & ruins (3.0m–4.2m tall)
    // so they frame the city streets authentically WITHOUT ever blocking the camera view!
    const warmTex = this.createBuildingWindowTexture('#323944', '#d9a83e');
    const cyanTex = this.createBuildingWindowTexture('#28313d', '#5ba4cf');
    const brickTex = this.createBuildingWindowTexture('#46312d', '#d98a36');

    const charredRoofMat = new THREE.MeshStandardMaterial({
      map: this.textures.concrete,
      bumpMap: this.textures.concreteBump,
      bumpScale: 0.05,
      color: 0x262b33,
      roughness: 0.92,
      metalness: 0.1,
    });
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
      sign?: { text: string; color: string };
    }[] = [
      // North-West Quadrant (Damaged 1-Storey Hardware Store & Garage Ruin)
      { x: -24, z: -23, w: 12, h: 3.8, d: 8.5, tex: warmTex, sign: { text: 'HARDWARE', color: '#facc15' } },
      { x: -37, z: -24, w: 9.5, h: 3.3, d: 9.5, tex: cyanTex },
      { x: -25, z: -36, w: 11.5, h: 3.6, d: 8.5, tex: brickTex },

      // North-East Quadrant (Damaged 1-Storey 24H Diner & Strip Mall)
      { x: 24, z: -23, w: 11, h: 3.5, d: 8.5, tex: brickTex, sign: { text: '24H DINER', color: '#fb7185' } },
      { x: 37, z: -24, w: 10, h: 4.1, d: 9.5, tex: warmTex },
      { x: 25, z: -37, w: 11, h: 3.4, d: 8.5, tex: cyanTex },

      // South-West Quadrant (Damaged 1-Storey Zom-Mart & Auto Shop)
      { x: -24, z: 24, w: 11.5, h: 3.7, d: 8.5, tex: cyanTex, sign: { text: 'ZOM-MART', color: '#38bdf8' } },
      { x: -38, z: 25, w: 9.5, h: 3.2, d: 9.0, tex: warmTex },
      { x: -24, z: 37, w: 11, h: 3.5, d: 8.5, tex: brickTex },

      // South-East Quadrant (Damaged 1-Storey Power Substation & Warehouse)
      { x: 25, z: 24, w: 11.5, h: 3.9, d: 8.5, tex: warmTex, sign: { text: 'POWER CO', color: '#34d399' } },
      { x: 38, z: 25, w: 10, h: 3.4, d: 9.0, tex: brickTex },
      { x: 25, z: 38, w: 10.5, h: 3.3, d: 8.5, tex: cyanTex },
    ];

    const rubbleGeo = new THREE.DodecahedronGeometry(0.65, 0);

    for (const cfg of buildingConfigs) {
      const bGroup = new THREE.Group();
      bGroup.position.set(cfg.x, 0, cfg.z);

      const wallMat = new THREE.MeshStandardMaterial({
        map: cfg.tex,
        bumpMap: this.textures.concreteBump,
        bumpScale: 0.04,
        roughness: 0.85,
        metalness: 0.08,
        emissiveMap: cfg.tex,
        emissive: new THREE.Color(0xffe6a3),
        emissiveIntensity: 0.22,
      });

      // Main 1-storey damaged storefront shell
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(cfg.w, cfg.h, cfg.d),
        [wallMat, wallMat, charredRoofMat, charredRoofMat, wallMat, wallMat]
      );
      body.position.y = cfg.h / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      bGroup.add(body);

      // Broken / jagged parapet wall fragments along roofline (shows blast damage)
      const p1 = new THREE.Mesh(new THREE.BoxGeometry(cfg.w * 0.42, 0.72, 0.35), charredRoofMat);
      p1.position.set(-cfg.w * 0.24, cfg.h + 0.3, cfg.z < 0 ? cfg.d / 2 - 0.18 : -cfg.d / 2 + 0.18);
      p1.rotation.z = -0.06;
      const p2 = new THREE.Mesh(new THREE.BoxGeometry(cfg.w * 0.28, 0.55, 0.35), charredRoofMat);
      p2.position.set(cfg.w * 0.3, cfg.h + 0.22, cfg.z < 0 ? cfg.d / 2 - 0.18 : -cfg.d / 2 + 0.18);
      p2.rotation.z = 0.08;
      bGroup.add(p1, p2);

      // Collapsed wooden/steel roof rafters sticking out of a caved-in roof crater
      const crater = new THREE.Mesh(
        new THREE.BoxGeometry(cfg.w * 0.48, 0.18, cfg.d * 0.48),
        new THREE.MeshStandardMaterial({ color: 0x0b0e13, roughness: 0.98 })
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

      // Fallen concrete rubble chunks scattered around the damaged corner
      const frontZ = cfg.z < 0 ? cfg.d / 2 + 0.75 : -cfg.d / 2 - 0.75;
      for (let r = 0; r < 5; r++) {
        const chunk = new THREE.Mesh(rubbleGeo, rubbleMat);
        chunk.position.set(
          (r - 2) * 1.6 + (r % 2) * 0.4,
          0.28,
          frontZ + ((r % 3) - 1) * 0.55
        );
        chunk.scale.set(0.7 + (r % 3) * 0.45, 0.45 + (r % 2) * 0.35, 0.75 + (r % 2) * 0.4);
        chunk.rotation.set(r * 0.7, r * 1.1, r * 0.4);
        chunk.castShadow = true;
        chunk.receiveShadow = true;
        bGroup.add(chunk);
      }

      // Slightly crooked/damaged Neon Rooftop Sign facing inward toward the compound
      if (cfg.sign) {
        const signTex = this.createNeonSignTexture(cfg.sign.text, cfg.sign.color);
        const signMat = new THREE.MeshBasicMaterial({ map: signTex });
        this.windowMats.push(signMat);
        const sign = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.25, 0.24), signMat);
        sign.position.set(0, cfg.h + 0.78, cfg.z < 0 ? cfg.d / 2 - 0.25 : -cfg.d / 2 + 0.25);
        sign.rotation.z = cfg.x < 0 ? -0.07 : 0.06; // slightly crooked from damage!
        if (cfg.z > 0) sign.rotation.y = Math.PI;
        bGroup.add(sign);
      }

      this.root.add(bGroup);
    }
  }

  private buildUrbanPropsAndVehicles(): void {
    // 1. Realistic Organic Gnarled Trees (tapered trunks, angled branches, irregular foliage clusters + dead trees)
    const barkMat = new THREE.MeshStandardMaterial({
      color: 0x3b2c20,
      roughness: 0.95,
      metalness: 0.04,
    });
    const foliageMats = [
      new THREE.MeshStandardMaterial({ color: 0x1f3622, roughness: 0.88 }),
      new THREE.MeshStandardMaterial({ color: 0x2b3e24, roughness: 0.9 }),
      new THREE.MeshStandardMaterial({ color: 0x3f3c26, roughness: 0.92 }), // autumn/dying olive
    ];
    const clusterGeo = new THREE.IcosahedronGeometry(1.05, 1);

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

      // Tapered gnarled trunk with slight natural lean
      const trunkH = isDead ? 3.4 : 2.9 + (idx % 3) * 0.4;
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.34, trunkH, 7),
        barkMat
      );
      trunk.position.y = trunkH / 2;
      trunk.rotation.z = ((idx % 2 === 0 ? 1 : -1) * 0.06);
      trunk.castShadow = true;
      trunk.receiveShadow = true;
      tree.add(trunk);

      // 4 Organic Forking Branches
      for (let b = 0; b < 4; b++) {
        const bAngle = (b / 4) * Math.PI * 2 + idx * 0.5;
        const bLen = 1.35 + (b % 2) * 0.45;
        const branch = new THREE.Mesh(
          new THREE.CylinderGeometry(0.04, 0.11, bLen, 6),
          barkMat
        );
        branch.position.set(
          Math.cos(bAngle) * 0.42,
          trunkH * 0.72 + b * 0.22,
          Math.sin(bAngle) * 0.42
        );
        branch.rotation.z = -Math.cos(bAngle) * 0.72;
        branch.rotation.x = Math.sin(bAngle) * 0.72;
        branch.castShadow = true;
        tree.add(branch);

        // Irregular organic multi-lobe foliage boughs (omitted on dead skeletal trees)
        if (!isDead) {
          const leafMat = foliageMats[(idx + b) % foliageMats.length];
          const bough = new THREE.Mesh(clusterGeo, leafMat);
          bough.position.set(
            Math.cos(bAngle) * 0.95,
            trunkH * 0.95 + (b % 2) * 0.55,
            Math.sin(bAngle) * 0.95
          );
          bough.scale.set(
            0.95 + (b % 2) * 0.35,
            0.72 + ((idx + b) % 3) * 0.18,
            0.9 + ((b + 1) % 2) * 0.3
          );
          bough.rotation.set(b * 0.5, idx, b * 0.3);
          bough.castShadow = true;
          bough.receiveShadow = true;
          tree.add(bough);
        }
      }

      if (!isDead) {
        // Upper crown canopy cluster
        const crown = new THREE.Mesh(clusterGeo, foliageMats[idx % foliageMats.length]);
        crown.position.set(0, trunkH + 0.85, 0);
        crown.scale.set(1.25, 0.95, 1.15);
        crown.castShadow = true;
        tree.add(crown);
      }

      this.root.add(tree);
    });

    // 2. Realistic Multi-Part Abandoned Vehicles (2 Burning Wrecks near perimeter corners + 2 abandoned sedans)
    this.spawnVehicle(16.8, -10.8, 0.35, 0x4b5563, 'rv', true);
    this.spawnVehicle(-17.5, 11.5, -0.45, 0x7a1c1c, 'truck', true);
    this.spawnVehicle(-11.2, -26.0, 0.18, 0x2b4566, 'sedan', false);
    this.spawnVehicle(11.4, 27.5, -0.22, 0xb5891b, 'sedan', false);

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

    let light: THREE.PointLight | undefined;
    if (withPointLight) {
      light = new THREE.PointLight(0xff6b1a, 2.5, 16, 1.5);
      light.position.set(x, y + 1.1 * scale, z);
      parent.add(light);
    }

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
    colorHex: number,
    style: 'sedan' | 'truck' | 'rv',
    isBurning = false
  ): void {
    const car = new THREE.Group();
    car.position.set(x, 0, z);
    car.rotation.y = rotY;
    // Slight realistic wrecked/flat-tire tilt
    car.rotation.z = (x > 0 ? 1 : -1) * 0.04;

    const len = style === 'rv' ? 5.6 : style === 'truck' ? 5.8 : 4.2;
    const w = style === 'sedan' ? 1.88 : 2.25;
    const h = style === 'sedan' ? 1.38 : 2.25;

    const bodyMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.52,
      metalness: 0.42,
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
      car.add(hood);

      const cabin = new THREE.Mesh(new THREE.BoxGeometry(w * 0.84, 0.54, len * 0.44), bodyMat);
      cabin.position.set(0, lowerH + 0.58, -0.15);
      cabin.castShadow = true;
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
      car.add(cab);

      const cabWs = new THREE.Mesh(new THREE.BoxGeometry(w * 0.84, 0.52, 0.1), glassMat);
      cabWs.position.set(0, lowerH + 0.78, len * 0.36);
      cabWs.rotation.x = -0.18;
      car.add(cabWs);

      const rearDeck = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, 0.72, len * 0.52), bodyMat);
      rearDeck.position.set(0, lowerH + 0.55, -len * 0.24);
      rearDeck.castShadow = true;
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
        tire.castShadow = true;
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
    // Dimmer, moodier night illumination with realistic electrical lamp flicker/blinking
    const nightStrength = Math.max(0.12, 1 - sunFactor * 0.88);
    const powerMult = isBlackout ? 0.22 : 1.0;

    for (const sl of this.streetLights) {
      let flicker = 1.0;
      if (sl.isFaulty && !isBlackout) {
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

      const eff = nightStrength * powerMult * flicker;
      sl.coneMat.uniforms.opacity.value = 0.28 * eff;
      sl.poolMat.opacity = 0.36 * eff;
      sl.bulbMat.color.setHex(
        flicker < 0.2 ? 0x3f3728 : isBlackout ? 0x991b1b : 0xf2c96b
      );
      if (sl.pointLight) {
        sl.pointLight.intensity = sl.baseIntensity * eff;
        sl.pointLight.color.setHex(isBlackout ? 0xef4444 : 0xf5be69);
      }
    }

    // Animate 2 Sweeping Citadel Searchlights across the dark avenues at night
    const searchStrength = isBlackout ? 0.08 : Math.max(0.06, 1 - sunFactor * 0.94);
    for (const sr of this.searchlights) {
      sr.turretPivot.rotation.y =
        sr.baseYaw + Math.sin(nowSec * sr.speed + sr.phase) * sr.sweepArc;
      sr.coneMat.uniforms.opacity.value = 0.26 * searchStrength;
      sr.bulbMat.color.setHex(isBlackout ? 0x7f1d1d : sunFactor < 0.5 ? 0xfef9c3 : 0x94a3b8);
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
  }
}
