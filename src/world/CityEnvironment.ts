import * as THREE from 'three';
import { ProceduralTextures } from './ProceduralTextures';

interface StreetLightRig {
  bulbMat: THREE.MeshBasicMaterial;
  coneMat: THREE.MeshBasicMaterial;
  poolMat: THREE.MeshBasicMaterial;
  pointLight?: THREE.PointLight;
  baseIntensity: number;
}

export class CityEnvironment {
  private root = new THREE.Group();
  private textures: ProceduralTextures;
  private streetLights: StreetLightRig[] = [];
  private hazardLights: THREE.Mesh[] = [];
  private windowMats: THREE.MeshBasicMaterial[] = [];

  constructor(scene: THREE.Scene, textures: ProceduralTextures) {
    this.textures = textures;
    this.buildAvenuesAndCrosswalks();
    this.buildCityStreetlights();
    this.buildPerimeterTripodFloodlights();
    this.buildCityBlocks();
    this.buildUrbanPropsAndVehicles();
    scene.add(this.root);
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

      // Painted yellow road centerlines (lit by streetlights & headlights!)
      for (let d = 22; d < 88; d += 5.2) {
        const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 2.3), yellowLineMat);
        dash.rotation.x = -Math.PI / 2;
        dash.position.set(0, 0.036, d);
        dash.receiveShadow = true;
        roadGroup.add(dash);
      }

      // White painted crosswalk zebra stripes at compound approach
      for (let s = -2.8; s <= 2.8; s += 1.12) {
        const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 2.3), crosswalkMat);
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(s, 0.038, 18.2);
        stripe.receiveShadow = true;
        roadGroup.add(stripe);
      }

      // Concrete Jersey roadblock barriers flanking the avenue edge
      for (const bx of [-3.3, 3.3]) {
        const barrier = new THREE.Mesh(barrierGeo, sidewalkMat);
        barrier.position.set(bx, 0.425, 21.5);
        barrier.rotation.y = bx < 0 ? 0.28 : -0.28;
        barrier.castShadow = true;
        barrier.receiveShadow = true;
        roadGroup.add(barrier);
      }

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

        // Volumetric golden light cone beaming onto the street (soft additive glow)
        const coneMat = new THREE.MeshBasicMaterial({
          color: 0xfef08a,
          transparent: true,
          opacity: 0.08,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });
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

        // Real warm PointLight on the 2 closest streetlamps per avenue (8 warm lights total)
        let pointLight: THREE.PointLight | undefined;
        if (idx < 2) {
          pointLight = new THREE.PointLight(0xffd27d, 3.4, 24, 1.4);
          pointLight.position.set(inwardDir * 1.65, 5.4, 0);
          lampUnit.add(pointLight);
        }

        avenueGroup.add(lampUnit);
        this.streetLights.push({
          bulbMat,
          coneMat,
          poolMat,
          pointLight,
          baseIntensity: 3.4,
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

      // Forward-angled volumetric warm beam cone (soft additive)
      const coneMat = new THREE.MeshBasicMaterial({
        color: 0xfef3c7,
        transparent: true,
        opacity: 0.09,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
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

      const pointLight = new THREE.PointLight(0xffe094, 3.8, 22, 1.35);
      pointLight.position.set(0, 3.2, 3.5);
      tripod.add(pointLight);

      this.root.add(tripod);
      this.streetLights.push({
        bulbMat,
        coneMat,
        poolMat,
        pointLight,
        baseIntensity: 3.8,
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
    // 1. Stylized Evergreen Pine Trees lining the city sidewalks
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x1e4620, roughness: 0.85 });

    const treeCoords: [number, number][] = [
      [-14.5, -18],
      [-18, -14.5],
      [14.5, -18],
      [18, -14.5],
      [-14.5, 18],
      [-18, 14.5],
      [14.5, 18],
      [18, 14.5],
      [-31, -13],
      [31, -13],
      [-31, 13],
      [31, 13],
    ];

    for (const [tx, tz] of treeCoords) {
      const tree = new THREE.Group();
      tree.position.set(tx, 0, tz);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 1.6, 6), trunkMat);
      trunk.position.y = 0.8;
      trunk.castShadow = true;
      tree.add(trunk);

      const tier1 = new THREE.Mesh(new THREE.ConeGeometry(1.75, 2.8, 7), leafMat);
      tier1.position.y = 2.4;
      tier1.castShadow = true;
      const tier2 = new THREE.Mesh(new THREE.ConeGeometry(1.3, 2.4, 7), leafMat);
      tier2.position.y = 3.9;
      tier2.castShadow = true;
      const tier3 = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.8, 7), leafMat);
      tier3.position.y = 5.1;
      tree.add(tier1, tier2, tier3);
      this.root.add(tree);
    }

    // 2. Abandoned Armored Camper RV & Red Fire Truck parked near the street corners (nod to ref image!)
    this.spawnVehicle(16.5, -10.5, 0.35, 0x94a3b8, 5.2, 2.4, 2.3); // Armored Camper RV
    this.spawnVehicle(-17.5, 11.5, -0.45, 0xb91c1c, 5.6, 2.3, 2.2); // Vintage Red Fire Truck
    this.spawnVehicle(-11.2, -26.0, 0.12, 0x3b82f6, 3.8, 1.5, 1.9); // Parked Blue Sedan
    this.spawnVehicle(11.4, 27.5, -0.18, 0xeab308, 3.8, 1.5, 1.9); // Abandoned Taxi Cab

    // 3. Red Oil Barrels & Sandbag Clusters near the street barricades
    const barrelGeo = new THREE.CylinderGeometry(0.38, 0.38, 1.05, 10);
    const barrelMat = new THREE.MeshStandardMaterial({
      color: 0xb91c1c,
      roughness: 0.45,
      metalness: 0.5,
    });
    const barrelSpots: [number, number][] = [
      [-5.6, 17.2],
      [-6.3, 17.6],
      [5.6, -17.2],
      [6.2, -16.8],
      [17.2, 5.6],
      [-17.2, -5.6],
    ];
    for (const [bx, bz] of barrelSpots) {
      const barrel = new THREE.Mesh(barrelGeo, barrelMat);
      barrel.position.set(bx, 0.525, bz);
      barrel.castShadow = true;
      this.root.add(barrel);
    }
  }

  private spawnVehicle(
    x: number,
    z: number,
    rotY: number,
    colorHex: number,
    len: number,
    h: number,
    w: number
  ): void {
    const car = new THREE.Group();
    car.position.set(x, 0, z);
    car.rotation.y = rotY;

    const bodyMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.5,
      metalness: 0.45,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.2,
      metalness: 0.85,
    });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.58, len), bodyMat);
    chassis.position.y = h * 0.29 + 0.35;
    chassis.castShadow = true;
    car.add(chassis);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, h * 0.42, len * 0.58), glassMat);
    cabin.position.set(0, h * 0.78 + 0.35, -len * 0.05);
    cabin.castShadow = true;
    car.add(cabin);

    // 4 Wheels
    const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.32, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    for (const wx of [-w * 0.5, w * 0.5]) {
      for (const wz of [-len * 0.32, len * 0.32]) {
        const wheel = new THREE.Mesh(wheelGeo, wheelMat);
        wheel.position.set(wx, 0.42, wz);
        car.add(wheel);
      }
    }

    // Glowing Headlights + Blinking Amber Hazard Lights
    const headMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const hazardMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    for (const lx of [-w * 0.32, w * 0.32]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.1), headMat);
      hl.position.set(lx, 0.78, len * 0.5 + 0.03);
      car.add(hl);

      const hz = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.1), hazardMat);
      hz.position.set(lx, 0.78, -len * 0.5 - 0.03);
      car.add(hz);
      this.hazardLights.push(hz);
    }

    this.root.add(car);
  }

  public update(sunFactor: number, isBlackout: boolean): void {
    // Streetlights & Tripod Floodlights glow warmest and brightest during Night!
    const nightStrength = Math.max(0.18, 1 - sunFactor * 0.82);
    const powerMult = isBlackout ? 0.35 : 1.0;

    for (const sl of this.streetLights) {
      sl.coneMat.opacity = 0.095 * nightStrength * powerMult;
      sl.poolMat.opacity = 0.62 * nightStrength * powerMult;
      sl.bulbMat.color.setHex(isBlackout ? 0xfca5a5 : 0xfef08a);
      if (sl.pointLight) {
        sl.pointLight.intensity = sl.baseIntensity * nightStrength * powerMult;
        sl.pointLight.color.setHex(isBlackout ? 0xf87171 : 0xffd27d);
      }
    }

    // Blink abandoned vehicle amber hazard lights
    const blinkOn = Math.floor(performance.now() / 550) % 2 === 0;
    for (const hz of this.hazardLights) {
      hz.visible = blinkOn;
    }
  }
}
