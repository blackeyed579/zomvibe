import * as THREE from 'three';
import { GameState } from '../state/GameState';
import { ProceduralTextures } from './ProceduralTextures';

interface EnergyPulse {
  mesh: THREE.Mesh;
  angle: number;
  progress: number;
  speed: number;
}

interface ShieldPulse {
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  wall: THREE.Mesh;
  wallMat: THREE.MeshBasicMaterial;
  progress: number;
}

export class BaseCompound {
  private scene: THREE.Scene;
  private textures: ProceduralTextures;
  private root = new THREE.Group();

  private solarGroup = new THREE.Group();
  private batteryGroup = new THREE.Group();
  private minerGroup = new THREE.Group();

  private solarPanels: THREE.Object3D[] = [];
  private batteryLeds: THREE.Mesh[] = [];
  private batteryLedMats: THREE.MeshBasicMaterial[] = [];
  private minerFans: THREE.Mesh[] = [];
  private energyPulses: EnergyPulse[] = [];
  private shieldPulses: ShieldPulse[] = [];
  private floodLampMats: THREE.MeshBasicMaterial[] = [];
  private wallStatusMats: THREE.MeshBasicMaterial[] = [];

  private shieldRingGeo = new THREE.RingGeometry(0.94, 1.0, 48);
  private shieldWallGeo = new THREE.CylinderGeometry(1, 1, 2.1, 48, 1, true);
  private readonly darkInkEdgeMat = new THREE.LineBasicMaterial({
    color: 0x090d14,
    transparent: true,
    opacity: 0.45,
  });

  private bunkerRingMat!: THREE.MeshBasicMaterial;
  private radarDish!: THREE.Object3D;
  private btcHoloMesh!: THREE.Mesh;

  private builtSolarLevel = 0;
  private builtBatteryLevel = 0;
  private builtMinerLevel = 0;

  public readonly padPosition = new THREE.Vector3(0, 0.35, 7.6);
  public readonly perimeterRadius = 13.5;

  constructor(scene: THREE.Scene, textures: ProceduralTextures) {
    this.scene = scene;
    this.textures = textures;
    this.scene.add(this.root);

    this.buildCourtyardAndPerimeterWall();
    this.buildCourtyardDetails();
    this.buildCentralBunker();
    this.buildDroneLandingPad();

    this.root.add(this.solarGroup);
    this.root.add(this.batteryGroup);
    this.root.add(this.minerGroup);
  }

  public getBastionPositions(maxTurrets = 8): THREE.Vector3[] {
    const positions: THREE.Vector3[] = [];
    for (let i = 0; i < maxTurrets; i++) {
      const angle = (i / maxTurrets) * Math.PI * 2 + Math.PI / 8;
      positions.push(
        new THREE.Vector3(
          Math.cos(angle) * this.perimeterRadius,
          0,
          Math.sin(angle) * this.perimeterRadius
        )
      );
    }
    return positions;
  }

  private buildCourtyardAndPerimeterWall(): void {
    // Inner armored weathered-steel & concrete courtyard slab (bright sunlit concrete in day)
    const slabGeo = new THREE.CylinderGeometry(13.5, 13.95, 0.28, 16);
    const slabMat = new THREE.MeshStandardMaterial({
      map: this.textures.concrete,
      color: 0xb4c0d0,
      roughness: 0.84,
      metalness: 0.14,
    });
    const slab = new THREE.Mesh(slabGeo, slabMat);
    slab.position.y = 0.14;
    slab.receiveShadow = true;
    this.root.add(slab);

    // Gritty weathered industrial steel power conduit tracks + muted amber/emerald indicator LEDs
    const conduitDefs: [number, number][] = [
      [Math.PI * 0.92, 0xd97706],  // Solar -> Bunker (warm industrial amber)
      [-Math.PI * 0.35, 0x059669], // Battery -> Bunker (tactical emerald)
      [0.05, 0xb45309],            // Bunker -> ASIC Miners (warm amber)
    ];
    const steelTrackMat = new THREE.MeshStandardMaterial({
      color: 0x1e2530,
      roughness: 0.52,
      metalness: 0.78,
    });
    const trackGeo = new THREE.BoxGeometry(0.46, 0.05, 7.2);
    const pulseGeo = new THREE.BoxGeometry(0.18, 0.07, 0.42);

    conduitDefs.forEach(([ang, colorHex]) => {
      const track = new THREE.Mesh(trackGeo, steelTrackMat);
      track.rotation.y = -ang + Math.PI / 2;
      track.position.set(Math.cos(ang) * 6.4, 0.285, Math.sin(ang) * 6.4);
      track.receiveShadow = true;
      this.root.add(track);

      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.38,
      });
      const busGeo = new THREE.PlaneGeometry(0.1, 7.0);
      const bus = new THREE.Mesh(busGeo, mat);
      bus.rotation.x = -Math.PI / 2;
      bus.rotation.z = -ang + Math.PI / 2;
      bus.position.set(Math.cos(ang) * 6.4, 0.315, Math.sin(ang) * 6.4);
      this.root.add(bus);

      for (let p = 0; p < 2; p++) {
        const pMat = new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: 0.75,
        });
        const pMesh = new THREE.Mesh(pulseGeo, pMat);
        pMesh.rotation.y = -ang + Math.PI / 2;
        this.root.add(pMesh);
        this.energyPulses.push({
          mesh: pMesh,
          angle: ang,
          progress: p * 0.5,
          speed: 0.42,
        });
      }
    });

    // Octagonal Perimeter Wall & 8 Gun Bastion Towers at r = 13.5m
    const bastions = this.getBastionPositions(8);
    const wallMat = new THREE.MeshStandardMaterial({
      map: this.textures.concrete,
      color: 0x8a97a8,
      roughness: 0.76,
      metalness: 0.22,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.45,
      metalness: 0.78,
    });
    const hazardMat = new THREE.MeshStandardMaterial({
      map: this.textures.hazardStripe,
      roughness: 0.55,
      metalness: 0.25,
    });

    for (let i = 0; i < bastions.length; i++) {
      const curr = bastions[i];
      const next = bastions[(i + 1) % bastions.length];

      // 1. Heavy Octagonal Corner Bastion Pedestal
      const bastionGroup = new THREE.Group();
      bastionGroup.position.copy(curr);

      const towerBaseGeo = new THREE.CylinderGeometry(1.38, 1.65, 1.72, 8);
      const towerBase = new THREE.Mesh(towerBaseGeo, wallMat);
      towerBase.position.y = 0.86;
      towerBase.castShadow = true;
      towerBase.receiveShadow = true;
      bastionGroup.add(towerBase);

      const collarGeo = new THREE.CylinderGeometry(1.45, 1.45, 0.24, 8);
      const collar = new THREE.Mesh(collarGeo, trimMat);
      collar.position.y = 1.66;
      bastionGroup.add(collar);

      // Tactical muted emerald/amber bastion integrity indicator LED ring
      const ringGeo = new THREE.RingGeometry(0.92, 1.04, 16);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x10b981,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      });
      this.wallStatusMats.push(ringMat);
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 1.79;
      bastionGroup.add(ring);

      // Add tall perimeter Floodlight Masts on every other bastion (4 cardinal-diagonal towers)
      if (i % 2 === 0) {
        const poleGeo = new THREE.CylinderGeometry(0.06, 0.09, 3.6, 6);
        const pole = new THREE.Mesh(poleGeo, trimMat);
        pole.position.set(0, 3.4, 0);
        // Offset pole slightly inward so it doesn't interfere with gun barrel
        const inward = curr.clone().normalize().multiplyScalar(-1.05);
        pole.position.x = inward.x;
        pole.position.z = inward.z;
        bastionGroup.add(pole);

        const lampMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
        this.floodLampMats.push(lampMat);
        const lampGeo = new THREE.BoxGeometry(0.42, 0.22, 0.22);
        const lamp = new THREE.Mesh(lampGeo, lampMat);
        lamp.position.set(inward.x, 5.2, inward.z);
        lamp.lookAt(curr.x * 2, 0, curr.z * 2);
        bastionGroup.add(lamp);
      }

      this.root.add(bastionGroup);

      // 2. Reinforced Curtain Wall segment with hazard chevron parapet
      const mid = curr.clone().add(next).multiplyScalar(0.5);
      const segLen = curr.distanceTo(next) - 2.25;
      const wallSegGeo = new THREE.BoxGeometry(segLen, 1.28, 0.92);
      const wallSeg = new THREE.Mesh(wallSegGeo, wallMat);
      wallSeg.position.set(mid.x, 0.64, mid.z);
      wallSeg.lookAt(next.x, 0.64, next.z);
      wallSeg.rotateY(Math.PI / 2);
      wallSeg.castShadow = true;
      wallSeg.receiveShadow = true;
      this.root.add(wallSeg);

      const railGeo = new THREE.BoxGeometry(segLen * 0.92, 0.14, 0.98);
      const rail = new THREE.Mesh(railGeo, hazardMat);
      rail.position.set(mid.x, 1.32, mid.z);
      rail.lookAt(next.x, 1.32, next.z);
      rail.rotateY(Math.PI / 2);
      this.root.add(rail);
    }
  }

  private createOilStainTexture(): THREE.CanvasTexture {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const cx = size / 2;
    const cy = size / 2;

    for (let i = 0; i < 6; i++) {
      const ox = cx + (i - 2.5) * 9;
      const oy = cy + ((i % 3) - 1) * 8;
      const r = 24 + (i % 3) * 12;
      const g = ctx.createRadialGradient(ox, oy, 2, ox, oy, r);
      g.addColorStop(0, 'rgba(14, 16, 20, 0.72)');
      g.addColorStop(0.55, 'rgba(28, 26, 22, 0.42)');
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

  private buildCourtyardDetails(): void {
    const deckY = 0.28;
    const curbMat = new THREE.MeshStandardMaterial({
      map: this.textures.concrete,
      color: 0x7c8896,
      roughness: 0.85,
      metalness: 0.12,
    });
    const grateMat = new THREE.MeshStandardMaterial({
      color: 0x262f3b,
      roughness: 0.5,
      metalness: 0.72,
    });
    const cableOrangeMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.65,
      metalness: 0.1,
    });
    const woodMatA = new THREE.MeshStandardMaterial({ color: 0x7c5836, roughness: 0.92 });
    const woodMatB = new THREE.MeshStandardMaterial({ color: 0x614226, roughness: 0.94 });
    const crateOliveMat = new THREE.MeshStandardMaterial({ color: 0x4b593c, roughness: 0.82 });
    const crateSlateMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.72, metalness: 0.25 });

    // 1. Concrete Cable Trenches (recessed grating channels with concrete curbs & insulated cables)
    const addCableTrench = (cx: number, cz: number, length: number, rotY: number) => {
      const tGroup = new THREE.Group();
      tGroup.position.set(cx, deckY, cz);
      tGroup.rotation.y = rotY;

      const bed = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.035, length), grateMat);
      bed.position.y = 0.018;
      bed.receiveShadow = true;
      tGroup.add(bed);

      for (const side of [-0.36, 0.36]) {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.055, length), curbMat);
        curb.position.set(side, 0.028, 0);
        curb.receiveShadow = true;
        tGroup.add(curb);
      }

      // Cross-rib steel grating slats
      const ribGeo = new THREE.BoxGeometry(0.56, 0.016, 0.09);
      const ribCount = Math.floor(length / 0.26);
      for (let r = 0; r < ribCount; r++) {
        const rz = -length / 2 + 0.15 + r * 0.26;
        const rib = new THREE.Mesh(ribGeo, curbMat);
        rib.position.set(0, 0.04, rz);
        tGroup.add(rib);
      }

      // Heavy orange power conduit running along the trench lip
      const cable = new THREE.Mesh(
        new THREE.CylinderGeometry(0.032, 0.032, length * 0.96, 6),
        cableOrangeMat
      );
      cable.rotation.x = Math.PI / 2;
      cable.position.set(0.24, 0.048, 0);
      tGroup.add(cable);

      this.root.add(tGroup);
    };

    // Trench links from bunker apron toward helipad and perimeter wall service bays
    addCableTrench(-2.1, 4.4, 3.8, -0.35);
    addCableTrench(2.2, 4.4, 3.8, 0.35);
    addCableTrench(-11.2, 0.8, 5.4, 0.08);
    addCableTrench(11.2, -0.8, 5.2, -0.08);
    addCableTrench(0.0, -11.4, 6.2, Math.PI / 2);

    // 2. Stacked Wooden Pallets & Tactical Supply Crates tucked around courtyard perimeter
    const plankGeo = new THREE.BoxGeometry(1.15, 0.04, 0.16);
    const runnerGeo = new THREE.BoxGeometry(0.09, 0.08, 1.05);
    const addPallet = (parent: THREE.Group, x: number, y: number, z: number, rotY: number) => {
      const pGroup = new THREE.Group();
      pGroup.position.set(x, y, z);
      pGroup.rotation.y = rotY;
      for (const rx of [-0.46, 0, 0.46]) {
        const runner = new THREE.Mesh(runnerGeo, woodMatB);
        runner.position.set(rx, 0.04, 0);
        runner.castShadow = true;
        runner.receiveShadow = true;
        pGroup.add(runner);
      }
      for (let s = -2; s <= 2; s++) {
        const plank = new THREE.Mesh(plankGeo, s % 2 === 0 ? woodMatA : woodMatB);
        plank.position.set(0, 0.1, s * 0.22);
        plank.castShadow = true;
        plank.receiveShadow = true;
        pGroup.add(plank);
      }
      parent.add(pGroup);
    };

    const crateClusterSpots: [number, number, number][] = [
      [-4.4, 9.8, 0.22],
      [4.3, 9.8, -0.35],
      [-10.6, -5.6, 0.65],
      [10.5, -5.8, -0.55],
      [10.6, 5.8, 0.4],
      [-1.5, -11.3, 0.15],
    ];

    const bigCrateGeo = new THREE.BoxGeometry(0.68, 0.56, 0.68);
    const smallCrateGeo = new THREE.BoxGeometry(0.48, 0.42, 0.52);

    crateClusterSpots.forEach(([cx, cz, rotY], idx) => {
      const cGroup = new THREE.Group();
      cGroup.position.set(cx, deckY, cz);
      cGroup.rotation.y = rotY;

      addPallet(cGroup, 0, 0, 0, 0);
      if (idx % 2 === 0) {
        addPallet(cGroup, 0.04, 0.12, -0.02, 0.09);
      }

      const baseY = idx % 2 === 0 ? 0.24 : 0.12;
      const c1 = new THREE.Mesh(bigCrateGeo, idx % 2 === 0 ? crateOliveMat : woodMatA);
      c1.position.set(-0.18, baseY + 0.28, 0.05);
      c1.rotation.y = 0.08;
      c1.castShadow = true;
      c1.receiveShadow = true;
      cGroup.add(c1);

      const c2 = new THREE.Mesh(smallCrateGeo, crateSlateMat);
      c2.position.set(0.32, baseY + 0.21, -0.14);
      c2.rotation.y = -0.24;
      c2.castShadow = true;
      c2.receiveShadow = true;
      cGroup.add(c2);

      const c3 = new THREE.Mesh(smallCrateGeo, woodMatB);
      c3.position.set(-0.14, baseY + 0.56 + 0.21, 0.02);
      c3.rotation.y = 0.32;
      c3.castShadow = true;
      cGroup.add(c3);

      this.root.add(cGroup);
    });

    // 3. Industrial Oil Stain & Grime Accents on Courtyard Slab
    const oilMat = new THREE.MeshBasicMaterial({
      map: this.createOilStainTexture(),
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    });
    const oilSpots: [number, number, number, number][] = [
      [5.4, 5.2, 2.3, 0.4],
      [-5.6, 5.4, 1.9, -0.8],
      [8.2, -3.2, 2.5, 1.1],
      [-8.4, -3.8, 2.1, 0.2],
      [1.8, 10.2, 2.4, -0.3],
      [-3.4, -10.1, 2.2, 0.7],
      [0.4, -4.7, 2.0, 0.1],
    ];
    const stainGeo = new THREE.PlaneGeometry(1, 1);
    for (const [ox, oz, scale, rot] of oilSpots) {
      const stain = new THREE.Mesh(stainGeo, oilMat);
      stain.rotation.x = -Math.PI / 2;
      stain.rotation.z = rot;
      stain.scale.set(scale, scale * 0.78, 1);
      stain.position.set(ox, deckY + 0.008, oz);
      this.root.add(stain);
    }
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

  private buildCentralBunker(): void {
    const bunkerGroup = new THREE.Group();

    const armorMat = new THREE.MeshStandardMaterial({
      map: this.textures.concrete,
      color: 0x8592a3,
      roughness: 0.65,
      metalness: 0.34,
    });
    const darkArmorMat = new THREE.MeshStandardMaterial({
      color: 0x1e2530,
      roughness: 0.42,
      metalness: 0.72,
    });

    // Tier 1: Sloped Armored Citadel Foundation
    const lowerGeo = new THREE.CylinderGeometry(3.2, 4.15, 2.05, 8);
    const lower = new THREE.Mesh(lowerGeo, armorMat);
    lower.position.y = 1.025;
    lower.castShadow = true;
    lower.receiveShadow = true;
    this.addDarkOutline(lower);
    bunkerGroup.add(lower);

    // 4 Heavy Diagonal Blast Buttresses
    const buttressGeo = new THREE.BoxGeometry(0.95, 2.25, 1.45);
    const buttressEdgeGeo = new THREE.EdgesGeometry(buttressGeo, 24);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      const b = new THREE.Mesh(buttressGeo, darkArmorMat);
      b.position.set(Math.cos(a) * 3.32, 1.12, Math.sin(a) * 3.32);
      b.rotation.y = -a;
      b.castShadow = true;
      this.addDarkOutline(b, buttressEdgeGeo);
      bunkerGroup.add(b);
    }

    // Tier 2: Command Operations Deck
    const midGeo = new THREE.CylinderGeometry(2.55, 2.95, 1.35, 8);
    const mid = new THREE.Mesh(midGeo, darkArmorMat);
    mid.position.y = 2.7;
    mid.castShadow = true;
    this.addDarkOutline(mid);
    bunkerGroup.add(mid);

    // Tactical Industrial Indicator Visor Ring (emerald/amber LED)
    const ringGeo = new THREE.TorusGeometry(2.74, 0.075, 8, 32);
    this.bunkerRingMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
    const ring = new THREE.Mesh(ringGeo, this.bunkerRingMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 2.7;
    bunkerGroup.add(ring);

    // Tier 3: Roof Communications Cap
    const capGeo = new THREE.CylinderGeometry(1.65, 2.25, 0.62, 8);
    const cap = new THREE.Mesh(capGeo, armorMat);
    cap.position.y = 3.68;
    cap.castShadow = true;
    this.addDarkOutline(cap);
    bunkerGroup.add(cap);

    // Rotating Dual-Panel Radar Array
    this.radarDish = new THREE.Group();
    this.radarDish.position.set(-0.92, 4.22, -0.5);
    const mastGeo = new THREE.CylinderGeometry(0.1, 0.14, 0.85, 8);
    const mast = new THREE.Mesh(mastGeo, darkArmorMat);
    this.radarDish.add(mast);
    const dishGeo = new THREE.BoxGeometry(1.25, 0.45, 0.12);
    const dishMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.78 });
    const dish = new THREE.Mesh(dishGeo, dishMat);
    dish.position.set(0, 0.48, 0.15);
    dish.rotation.x = -0.35;
    this.radarDish.add(dish);
    bunkerGroup.add(this.radarDish);

    // Floating Bitcoin / AI Core Hologram Beacon
    const holoGeo = new THREE.OctahedronGeometry(0.72, 0);
    const holoMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      wireframe: true,
    });
    this.btcHoloMesh = new THREE.Mesh(holoGeo, holoMat);
    this.btcHoloMesh.position.set(0.55, 5.0, 0);
    bunkerGroup.add(this.btcHoloMesh);

    this.root.add(bunkerGroup);
  }

  private buildDroneLandingPad(): void {
    const padGroup = new THREE.Group();
    padGroup.position.copy(this.padPosition);

    const sideMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.5,
      metalness: 0.6,
    });
    const topMat = new THREE.MeshStandardMaterial({
      map: this.textures.helipad,
      roughness: 0.4,
      metalness: 0.35,
    });

    const platformGeo = new THREE.CylinderGeometry(2.35, 2.6, 0.28, 16);
    const platform = new THREE.Mesh(platformGeo, [sideMat, topMat, sideMat]);
    platform.receiveShadow = true;
    padGroup.add(platform);

    // 4 Corner Approach Guidance Lights around the helipad (aviation amber)
    const lightGeo = new THREE.SphereGeometry(0.11, 8, 8);
    const lightMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      const bulb = new THREE.Mesh(lightGeo, lightMat);
      bulb.position.set(Math.cos(a) * 2.25, 0.22, Math.sin(a) * 2.25);
      padGroup.add(bulb);
    }

    this.root.add(padGroup);
  }

  private syncInfrastructure(state: GameState): void {
    // 1. WEST / NORTH-WEST SECTOR: Photovoltaic Solar Tracker Field
    if (this.builtSolarLevel !== state.solarLevel) {
      this.builtSolarLevel = state.solarLevel;
      this.solarGroup.clear();
      this.solarPanels = [];

      const solarSlots: [number, number][] = [
        [-6.2, -1.8],
        [-6.2, 1.8],
        [-5.2, -4.8],
        [-5.2, 4.8],
        [-9.2, -3.2],
        [-9.2, 0.0],
        [-9.2, 3.2],
        [-8.2, -6.0],
        [-8.2, 6.0],
        [-2.4, -6.5],
        [-5.4, -7.8],
        [-2.2, -9.4],
      ];

      const count = Math.min(solarSlots.length, 2 + state.solarLevel * 2);

      const cellGeo = new THREE.BoxGeometry(2.32, 0.08, 1.52);
      const cellMat = new THREE.MeshStandardMaterial({
        map: this.textures.solarCell,
        roughness: 0.18,
        metalness: 0.72,
        emissive: 0x0284c7,
        emissiveIntensity: 0.18,
      });
      const postGeo = new THREE.CylinderGeometry(0.11, 0.16, 1.25, 8);
      const postMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.65 });

      for (let i = 0; i < count; i++) {
        const [x, z] = solarSlots[i];
        const unit = new THREE.Group();
        unit.position.set(x, 0.25, z);

        const post = new THREE.Mesh(postGeo, postMat);
        post.position.y = 0.625;
        post.castShadow = true;
        unit.add(post);

        const panelHead = new THREE.Group();
        panelHead.position.y = 1.25;
        panelHead.rotation.x = 0.35;

        const panel = new THREE.Mesh(cellGeo, cellMat);
        panel.castShadow = true;
        panelHead.add(panel);

        unit.add(panelHead);
        this.solarGroup.add(unit);
        this.solarPanels.push(panelHead);
      }
    }

    // 2. NORTH-EAST SECTOR: Megapack Battery Substation Racks
    if (this.builtBatteryLevel !== state.batteryLevel) {
      this.builtBatteryLevel = state.batteryLevel;
      this.batteryGroup.clear();
      this.batteryLeds = [];
      this.batteryLedMats = [];

      const batterySlots: [number, number][] = [
        [1.2, -6.2],
        [3.1, -6.2],
        [5.0, -6.2],
        [1.2, -8.4],
        [3.1, -8.4],
        [5.0, -8.4],
        [6.9, -6.2],
        [6.9, -8.4],
        [3.1, -10.4],
        [5.0, -10.4],
      ];

      const count = Math.min(batterySlots.length, 1 + state.batteryLevel);
      const rackGeo = new THREE.BoxGeometry(1.36, 2.15, 1.36);
      const rackMat = new THREE.MeshStandardMaterial({
        map: this.textures.concrete,
        color: 0x475569,
        roughness: 0.38,
        metalness: 0.68,
      });
      const capGeo = new THREE.BoxGeometry(1.44, 0.18, 1.44);
      const capMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.78 });
      const ledGeo = new THREE.BoxGeometry(0.24, 1.68, 1.42);

      for (let i = 0; i < count; i++) {
        const [x, z] = batterySlots[i];
        const rack = new THREE.Mesh(rackGeo, rackMat);
        rack.position.set(x, 1.28, z);
        rack.castShadow = true;
        this.batteryGroup.add(rack);

        const cap = new THREE.Mesh(capGeo, capMat);
        cap.position.set(x, 2.4, z);
        this.batteryGroup.add(cap);

        const ledMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
        const led = new THREE.Mesh(ledGeo, ledMat);
        led.position.set(x, 1.28, z);
        this.batteryGroup.add(led);
        this.batteryLeds.push(led);
        this.batteryLedMats.push(ledMat);
      }
    }

    // 3. EAST / SOUTH-EAST SECTOR: Corrugated Bitcoin ASIC Hydro-Mining Containers
    if (this.builtMinerLevel !== state.minerLevel) {
      this.builtMinerLevel = state.minerLevel;
      this.minerGroup.clear();
      this.minerFans = [];

      const minerSlots: [number, number][] = [
        [6.4, -1.8],
        [6.4, 1.2],
        [6.4, 4.2],
        [9.5, -1.8],
        [9.5, 1.2],
        [9.5, 4.2],
        [5.2, 6.8],
        [8.3, 6.8],
      ];

      const count = Math.min(minerSlots.length, state.minerLevel);
      const boxGeo = new THREE.BoxGeometry(2.62, 1.88, 1.66);
      const boxMat = new THREE.MeshStandardMaterial({
        map: this.textures.container,
        roughness: 0.45,
        metalness: 0.68,
      });
      const fanBladeGeo = new THREE.BoxGeometry(0.08, 0.95, 0.22);
      const fanMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });

      for (let i = 0; i < count; i++) {
        const [x, z] = minerSlots[i];
        const container = new THREE.Mesh(boxGeo, boxMat);
        container.position.set(x, 1.18, z);
        container.castShadow = true;
        this.minerGroup.add(container);

        for (const zOff of [-0.42, 0.42]) {
          const fan = new THREE.Mesh(fanBladeGeo, fanMat);
          fan.position.set(x - 1.35, 1.12, z + zOff);
          this.minerGroup.add(fan);
          this.minerFans.push(fan);
        }
      }
    }
  }

  public triggerShieldPulse(): void {
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x2dd4bf,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.shieldRingGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.25;
    ring.scale.setScalar(this.perimeterRadius);

    const wallMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const wall = new THREE.Mesh(this.shieldWallGeo, wallMat);
    wall.position.y = 1.05;
    wall.scale.set(this.perimeterRadius, 1, this.perimeterRadius);

    this.root.add(ring, wall);
    this.shieldPulses.push({ ring, ringMat, wall, wallMat, progress: 0 });
  }

  /** Strictly zero per-frame heap allocations for 60fps simulation. */
  public update(dt: number, state: GameState): void {
    this.syncInfrastructure(state);

    // Animate Emergency Wall Weld protective shield pulse rings (r = 13.5 -> 18m)
    for (let i = this.shieldPulses.length - 1; i >= 0; i--) {
      const sp = this.shieldPulses[i];
      sp.progress += dt / 0.85;
      if (sp.progress >= 1) {
        this.root.remove(sp.ring, sp.wall);
        sp.ringMat.dispose();
        sp.wallMat.dispose();
        this.shieldPulses.splice(i, 1);
        continue;
      }
      const r = this.perimeterRadius + sp.progress * 4.5;
      const fade = 1 - sp.progress;
      sp.ring.scale.setScalar(r);
      sp.ringMat.opacity = fade * 0.82;
      sp.wall.scale.set(r, 1 + sp.progress * 0.35, r);
      sp.wallMat.opacity = fade * 0.52;
    }

    this.radarDish.rotation.y += dt * 1.45;
    const fanSpeed = state.isBlackout ? 0 : state.minerThrottle * 16;
    this.btcHoloMesh.rotation.y += dt * (0.65 + fanSpeed * 0.2);
    for (let i = 0, len = this.minerFans.length; i < len; i++) {
      this.minerFans[i].rotation.x += dt * fanSpeed;
    }

    // Animate muted industrial energy pulses along steel floor conduits
    const flowMult = state.isBlackout ? 0 : 1;
    for (let i = 0, len = this.energyPulses.length; i < len; i++) {
      const ep = this.energyPulses[i];
      ep.progress = (ep.progress + dt * ep.speed * flowMult) % 1;
      const r = 3.2 + ep.progress * 6.4;
      ep.mesh.position.set(Math.cos(ep.angle) * r, 0.33, Math.sin(ep.angle) * r);
      ep.mesh.visible = !state.isBlackout;
    }

    // Tilt solar arrays smoothly with sun elevation
    const targetTilt = 0.12 + (1 - state.sunFactor) * 0.48;
    for (let i = 0, len = this.solarPanels.length; i < len; i++) {
      const panel = this.solarPanels[i];
      panel.rotation.x += (targetTilt - panel.rotation.x) * dt * 3;
    }

    // Battery state-of-charge LED pillars
    const soc = Math.max(0.06, state.batteryKwh / state.batteryMaxKwh);
    const ledColor = state.isBlackout
      ? 0xef4444
      : soc < 0.25
      ? 0xf59e0b
      : 0x10b981;

    for (let i = 0, len = this.batteryLeds.length; i < len; i++) {
      this.batteryLeds[i].scale.y = soc;
      this.batteryLedMats[i].color.setHex(ledColor);
    }

    // Perimeter Bastion Health Indicator LEDs (tactical emerald / amber / crimson)
    const hpRatio = state.bunkerHp / state.bunkerMaxHp;
    const wallHex = state.isBlackout
      ? 0xef4444
      : hpRatio < 0.35
      ? 0xef4444
      : hpRatio < 0.65
      ? 0xf59e0b
      : 0x10b981;
    for (let i = 0, len = this.wallStatusMats.length; i < len; i++) {
      this.wallStatusMats[i].color.setHex(wallHex);
    }

    // Floodlights glow warm halogen white at night, dim weathered steel during daylight
    const lampHex = state.isBlackout ? 0x7f1d1d : state.sunFactor < 0.5 ? 0xfef3c7 : 0x475569;
    for (let i = 0, len = this.floodLampMats.length; i < len; i++) {
      this.floodLampMats[i].color.setHex(lampHex);
    }

    this.bunkerRingMat.color.setHex(
      state.isBlackout ? 0xef4444 : hpRatio < 0.4 ? 0xf59e0b : 0x10b981
    );
  }
}
