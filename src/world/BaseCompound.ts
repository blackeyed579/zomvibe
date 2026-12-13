import * as THREE from 'three';
import { GameState } from '../state/GameState';
import { ProceduralTextures } from './ProceduralTextures';

interface EnergyPulse {
  mesh: THREE.Mesh;
  angle: number;
  progress: number;
  speed: number;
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
  private minerFans: THREE.Mesh[] = [];
  private energyPulses: EnergyPulse[] = [];
  private floodLampMats: THREE.MeshBasicMaterial[] = [];
  private wallStatusMats: THREE.MeshBasicMaterial[] = [];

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
    // Inner armored concrete courtyard slab with procedural riveted texture
    const slabGeo = new THREE.CylinderGeometry(13.5, 13.95, 0.28, 16);
    const slabMat = new THREE.MeshStandardMaterial({
      map: this.textures.concrete,
      color: 0x64748b,
      roughness: 0.72,
      metalness: 0.3,
    });
    const slab = new THREE.Mesh(slabGeo, slabMat);
    slab.position.y = 0.14;
    slab.receiveShadow = true;
    this.root.add(slab);

    // Glowing floor power conduit channels + animated energy packets
    const conduitDefs: [number, number][] = [
      [Math.PI * 0.92, 0x38bdf8],  // Solar -> Bunker
      [-Math.PI * 0.35, 0x10b981], // Battery -> Bunker
      [0.05, 0xf59e0b],            // Bunker -> ASIC Miners
    ];
    const pulseGeo = new THREE.BoxGeometry(0.32, 0.12, 0.65);

    conduitDefs.forEach(([ang, colorHex]) => {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.55,
      });
      const busGeo = new THREE.PlaneGeometry(0.24, 7.2);
      const bus = new THREE.Mesh(busGeo, mat);
      bus.rotation.x = -Math.PI / 2;
      bus.rotation.z = -ang + Math.PI / 2;
      bus.position.set(Math.cos(ang) * 6.4, 0.295, Math.sin(ang) * 6.4);
      this.root.add(bus);

      for (let p = 0; p < 2; p++) {
        const pMat = new THREE.MeshBasicMaterial({ color: colorHex });
        const pMesh = new THREE.Mesh(pulseGeo, pMat);
        pMesh.rotation.y = -ang + Math.PI / 2;
        this.root.add(pMesh);
        this.energyPulses.push({
          mesh: pMesh,
          angle: ang,
          progress: p * 0.5,
          speed: 0.45,
        });
      }
    });

    // Octagonal Perimeter Wall & 8 Gun Bastion Towers at r = 13.5m
    const bastions = this.getBastionPositions(8);
    const wallMat = new THREE.MeshStandardMaterial({
      map: this.textures.concrete,
      color: 0x94a3b8,
      roughness: 0.58,
      metalness: 0.45,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.35,
      metalness: 0.78,
    });
    const hazardMat = new THREE.MeshStandardMaterial({
      map: this.textures.hazardStripe,
      roughness: 0.45,
      metalness: 0.3,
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

      // Glowing bastion integrity ring
      const ringGeo = new THREE.RingGeometry(0.88, 1.06, 16);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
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

        const lampMat = new THREE.MeshBasicMaterial({ color: 0xbae6fd });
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

  private buildCentralBunker(): void {
    const bunkerGroup = new THREE.Group();

    const armorMat = new THREE.MeshStandardMaterial({
      map: this.textures.concrete,
      color: 0x94a3b8,
      roughness: 0.48,
      metalness: 0.55,
    });
    const darkArmorMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.35,
      metalness: 0.72,
    });

    // Tier 1: Sloped Armored Citadel Foundation
    const lowerGeo = new THREE.CylinderGeometry(3.2, 4.15, 2.05, 8);
    const lower = new THREE.Mesh(lowerGeo, armorMat);
    lower.position.y = 1.025;
    lower.castShadow = true;
    lower.receiveShadow = true;
    bunkerGroup.add(lower);

    // 4 Heavy Diagonal Blast Buttresses
    const buttressGeo = new THREE.BoxGeometry(0.95, 2.25, 1.45);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      const b = new THREE.Mesh(buttressGeo, darkArmorMat);
      b.position.set(Math.cos(a) * 3.32, 1.12, Math.sin(a) * 3.32);
      b.rotation.y = -a;
      b.castShadow = true;
      bunkerGroup.add(b);
    }

    // Tier 2: Command Operations Deck
    const midGeo = new THREE.CylinderGeometry(2.55, 2.95, 1.35, 8);
    const mid = new THREE.Mesh(midGeo, darkArmorMat);
    mid.position.y = 2.7;
    mid.castShadow = true;
    bunkerGroup.add(mid);

    // Glowing AI Command Core Visor Ring (blooms cleanly!)
    const ringGeo = new THREE.TorusGeometry(2.78, 0.11, 8, 32);
    this.bunkerRingMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const ring = new THREE.Mesh(ringGeo, this.bunkerRingMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 2.7;
    bunkerGroup.add(ring);

    // Tier 3: Roof Communications Cap
    const capGeo = new THREE.CylinderGeometry(1.65, 2.25, 0.62, 8);
    const cap = new THREE.Mesh(capGeo, armorMat);
    cap.position.y = 3.68;
    cap.castShadow = true;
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

    // 4 Corner Approach Guidance Lights around the helipad
    const lightGeo = new THREE.SphereGeometry(0.11, 8, 8);
    const lightMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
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

  public update(dt: number, state: GameState): void {
    this.syncInfrastructure(state);

    this.radarDish.rotation.y += dt * 1.45;
    const fanSpeed = state.isBlackout ? 0 : state.minerThrottle * 16;
    this.btcHoloMesh.rotation.y += dt * (0.65 + fanSpeed * 0.2);
    for (const fan of this.minerFans) {
      fan.rotation.x += dt * fanSpeed;
    }

    // Animate glowing energy pulses along floor conduits
    const flowMult = state.isBlackout ? 0 : 1;
    for (const ep of this.energyPulses) {
      ep.progress = (ep.progress + dt * ep.speed * flowMult) % 1;
      const r = 3.2 + ep.progress * 6.4;
      ep.mesh.position.set(Math.cos(ep.angle) * r, 0.34, Math.sin(ep.angle) * r);
      ep.mesh.visible = !state.isBlackout;
    }

    // Tilt solar arrays smoothly with sun elevation
    const targetTilt = 0.12 + (1 - state.sunFactor) * 0.48;
    for (const panel of this.solarPanels) {
      panel.rotation.x += (targetTilt - panel.rotation.x) * dt * 3;
    }

    // Battery state-of-charge LED pillars
    const soc = Math.max(0.06, state.batteryKwh / state.batteryMaxKwh);
    const ledColor = state.isBlackout
      ? 0xef4444
      : soc < 0.25
      ? 0xf59e0b
      : 0x10b981;

    for (const led of this.batteryLeds) {
      led.scale.y = soc;
      (led.material as THREE.MeshBasicMaterial).color.setHex(ledColor);
    }

    // Perimeter Bastion Health Accent Rings
    const hpRatio = state.bunkerHp / state.bunkerMaxHp;
    const wallHex = state.isBlackout
      ? 0xef4444
      : hpRatio < 0.35
      ? 0xef4444
      : hpRatio < 0.65
      ? 0xf59e0b
      : 0x38bdf8;
    for (const m of this.wallStatusMats) {
      m.color.setHex(wallHex);
    }

    // Floodlights glow bright white-cyan at night, dim during daylight
    const lampHex = state.isBlackout ? 0x334155 : state.sunFactor < 0.5 ? 0xe0f2fe : 0x64748b;
    for (const lm of this.floodLampMats) {
      lm.color.setHex(lampHex);
    }

    this.bunkerRingMat.color.setHex(state.isBlackout ? 0xef4444 : 0x38bdf8);
  }
}
