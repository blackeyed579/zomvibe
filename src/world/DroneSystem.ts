import * as THREE from 'three';
import { DropItemType } from '../state/GameState';
import { SceneManager } from './SceneManager';
import { SoundFX } from '../audio/SoundFX';

interface DroneDeliveryTask {
  item: DropItemType;
  label: string;
  onDeliver: () => void;
}

export class DroneSystem {
  private sceneManager: SceneManager;
  private sfx: SoundFX;
  private padPosition: THREE.Vector3;

  private droneGroup: THREE.Group;
  private rotorHubs: THREE.Object3D[] = [];
  private clawArms: THREE.Object3D[] = [];
  private strobeLights: THREE.Mesh[] = [];
  private searchlightCone!: THREE.Mesh;
  private dronePointLight!: THREE.PointLight;
  private cargoCrateGroup!: THREE.Group;
  private crateBandMats: THREE.MeshBasicMaterial[] = [];

  private queue: DroneDeliveryTask[] = [];
  private activeTask: DroneDeliveryTask | null = null;
  private flightProgress = 0;
  private deliveredCurrent = false;

  constructor(sceneManager: SceneManager, padPosition: THREE.Vector3, sfx: SoundFX) {
    this.sceneManager = sceneManager;
    this.padPosition = padPosition;
    this.sfx = sfx;

    this.droneGroup = new THREE.Group();
    this.droneGroup.visible = false;

    this.buildDetailedQuadcopter();
    this.buildDetailedCargoCrate();

    this.sceneManager.scene.add(this.droneGroup);
  }

  private buildDetailedQuadcopter(): void {
    const carbonMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.78,
      roughness: 0.28,
    });
    const armorMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.65,
      roughness: 0.35,
    });
    const alloyMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.85,
      roughness: 0.2,
    });
    const cyanGlowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const amberGlowMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });

    // 1. Central Octagonal Armored Fuselage & Avionics Core
    const hullGeo = new THREE.CylinderGeometry(0.85, 1.05, 0.42, 8);
    const hull = new THREE.Mesh(hullGeo, carbonMat);
    hull.castShadow = true;
    this.droneGroup.add(hull);

    // Top Avionics Dome & GPS Mast
    const domeGeo = new THREE.CylinderGeometry(0.48, 0.72, 0.22, 8);
    const dome = new THREE.Mesh(domeGeo, armorMat);
    dome.position.y = 0.32;
    this.droneGroup.add(dome);

    const gpsGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.26, 12);
    const gps = new THREE.Mesh(gpsGeo, alloyMat);
    gps.position.set(0, 0.52, -0.15);
    this.droneGroup.add(gps);

    // Glowing Cyan Telemetry Visor Band around fuselage
    const visorRingGeo = new THREE.TorusGeometry(0.96, 0.045, 6, 8);
    const visorRing = new THREE.Mesh(visorRingGeo, cyanGlowMat);
    visorRing.rotation.x = Math.PI / 2;
    visorRing.rotation.z = Math.PI / 8;
    visorRing.position.y = 0.05;
    this.droneGroup.add(visorRing);

    // Forward Electro-Optical Gimbal Camera Pod (Nose)
    const gimbalSphereGeo = new THREE.SphereGeometry(0.24, 12, 12);
    const gimbal = new THREE.Mesh(gimbalSphereGeo, carbonMat);
    gimbal.position.set(0, -0.12, 0.92);
    this.droneGroup.add(gimbal);

    const eyeGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.08, 12);
    eyeGeo.rotateX(Math.PI / 2);
    const eye = new THREE.Mesh(eyeGeo, amberGlowMat);
    eye.position.set(0, -0.14, 1.12);
    this.droneGroup.add(eye);

    // Downward Volumetric Searchlight Cone + PointLight
    const coneGeo = new THREE.ConeGeometry(1.6, 3.8, 16, 1, true);
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.searchlightCone = new THREE.Mesh(coneGeo, coneMat);
    this.searchlightCone.position.set(0, -2.1, 0);
    this.droneGroup.add(this.searchlightCone);

    this.dronePointLight = new THREE.PointLight(0x38bdf8, 1.5, 12);
    this.dronePointLight.position.set(0, -0.5, 0);
    this.droneGroup.add(this.dronePointLight);

    // 2. Tubular Landing Skids
    const skidBarGeo = new THREE.CylinderGeometry(0.05, 0.05, 2.2, 8);
    skidBarGeo.rotateX(Math.PI / 2);
    const strutGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.55, 8);
    for (const xSide of [-0.78, 0.78]) {
      const skid = new THREE.Mesh(skidBarGeo, alloyMat);
      skid.position.set(xSide, -0.52, 0);
      this.droneGroup.add(skid);

      for (const zOff of [-0.55, 0.55]) {
        const strut = new THREE.Mesh(strutGeo, armorMat);
        strut.position.set(xSide * 0.85, -0.26, zOff);
        strut.rotation.z = xSide > 0 ? -0.25 : 0.25;
        this.droneGroup.add(strut);
      }
    }

    // 3. Four Diagonal Carbon Rotor Booms & Shrouded Ducted Fans
    const armConfigs: [number, number, number][] = [
      [-1.35, 1.35, 0xef4444], // Front-Left (Port Red Strobe)
      [1.35, 1.35, 0x10b981],  // Front-Right (Starboard Green Strobe)
      [-1.35, -1.35, 0x38bdf8], // Rear-Left (Cyan Strobe)
      [1.35, -1.35, 0x38bdf8],  // Rear-Right (Cyan Strobe)
    ];

    const boomGeo = new THREE.BoxGeometry(0.16, 0.14, 1.85);
    const shroudGeo = new THREE.TorusGeometry(0.76, 0.07, 8, 24);
    const motorGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.28, 12);
    const bladeGeo = new THREE.BoxGeometry(1.38, 0.025, 0.14);
    const discGeo = new THREE.CylinderGeometry(0.7, 0.7, 0.02, 20);
    const discMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.32,
    });

    for (const [ox, oz, strobeHex] of armConfigs) {
      // Diagonal Boom Arm
      const boom = new THREE.Mesh(boomGeo, armorMat);
      boom.position.set(ox * 0.52, 0.06, oz * 0.52);
      boom.lookAt(ox, 0.06, oz);
      boom.castShadow = true;
      this.droneGroup.add(boom);

      // Outer Protective Rotor Shroud Ring
      const shroud = new THREE.Mesh(shroudGeo, carbonMat);
      shroud.rotation.x = Math.PI / 2;
      shroud.position.set(ox, 0.18, oz);
      shroud.castShadow = true;
      this.droneGroup.add(shroud);

      // Brushless Motor Pod
      const motor = new THREE.Mesh(motorGeo, alloyMat);
      motor.position.set(ox, 0.14, oz);
      this.droneGroup.add(motor);

      // Navigation Strobe Light under Motor Pod
      const strobeGeo = new THREE.SphereGeometry(0.11, 8, 8);
      const strobeMat = new THREE.MeshBasicMaterial({ color: strobeHex });
      const strobe = new THREE.Mesh(strobeGeo, strobeMat);
      strobe.position.set(ox, -0.04, oz);
      this.droneGroup.add(strobe);
      this.strobeLights.push(strobe);

      // Spinning Rotor Hub (2 crossed 3D propeller blades + motion blur disc)
      const rotorHub = new THREE.Group();
      rotorHub.position.set(ox, 0.28, oz);

      const blade1 = new THREE.Mesh(bladeGeo, carbonMat);
      const blade2 = new THREE.Mesh(bladeGeo, carbonMat);
      blade2.rotation.y = Math.PI / 2;
      const blurDisc = new THREE.Mesh(discGeo, discMat);
      rotorHub.add(blade1, blade2, blurDisc);

      this.droneGroup.add(rotorHub);
      this.rotorHubs.push(rotorHub);
    }

    // 4. Articulated 4-Prong Cargo Winch Claws
    const clawGeo = new THREE.BoxGeometry(0.1, 0.55, 0.1);
    const clawOffsets = [
      [-0.52, 0.52],
      [0.52, 0.52],
      [-0.52, -0.52],
      [0.52, -0.52],
    ];
    for (const [cx, cz] of clawOffsets) {
      const claw = new THREE.Mesh(clawGeo, alloyMat);
      claw.position.set(cx, -0.35, cz);
      this.droneGroup.add(claw);
      this.clawArms.push(claw);
    }
  }

  private buildDetailedCargoCrate(): void {
    this.cargoCrateGroup = new THREE.Group();
    this.cargoCrateGroup.position.y = -0.82;

    // Main Reinforced Military Supply Box
    const coreGeo = new THREE.BoxGeometry(1.05, 0.92, 1.05);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.45,
      metalness: 0.6,
    });
    const core = new THREE.Mesh(coreGeo, coreMat);
    core.castShadow = true;
    this.cargoCrateGroup.add(core);

    // Steel Corner Bumper Frames
    const bumperMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      metalness: 0.75,
      roughness: 0.3,
    });
    const postGeo = new THREE.BoxGeometry(0.14, 0.98, 0.14);
    for (const sx of [-0.48, 0.48]) {
      for (const sz of [-0.48, 0.48]) {
        const post = new THREE.Mesh(postGeo, bumperMat);
        post.position.set(sx, 0, sz);
        this.cargoCrateGroup.add(post);
      }
    }

    // Glowing Color-Coded Telemetry Straps (changes color per item type!)
    const bandMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    this.crateBandMats.push(bandMat);
    const bandGeo1 = new THREE.BoxGeometry(1.1, 0.16, 1.1);
    const band1 = new THREE.Mesh(bandGeo1, bandMat);
    this.cargoCrateGroup.add(band1);

    const topBeaconGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.12, 8);
    const topBeacon = new THREE.Mesh(topBeaconGeo, bandMat);
    topBeacon.position.y = 0.5;
    this.cargoCrateGroup.add(topBeacon);

    this.droneGroup.add(this.cargoCrateGroup);
  }

  private getCrateColorForItem(item: DropItemType): number {
    switch (item) {
      case 'solar':
      case 'ammo':
        return 0x38bdf8;
      case 'battery':
        return 0x10b981;
      case 'miner':
        return 0xf59e0b;
      case 'turret':
      case 'rifleUpgrade':
        return 0xef4444;
      case 'turret_flame':
        return 0xf97316;
      case 'turret_railgun':
        return 0xa855f7;
      case 'repair':
        return 0xa855f7;
    }
  }

  public enqueueDelivery(item: DropItemType, label: string, onDeliver: () => void): void {
    this.queue.push({ item, label, onDeliver });
    this.sfx.playDroneDispatch();
  }

  public getStatusText(): { text: string; busy: boolean } {
    if (this.activeTask) {
      return {
        text: `DROPPING: ${this.activeTask.label.toUpperCase()}`,
        busy: true,
      };
    }
    if (this.queue.length > 0) {
      return {
        text: `QUEUED (${this.queue.length})`,
        busy: true,
      };
    }
    return { text: 'PAD READY', busy: false };
  }

  public update(dt: number): void {
    if (!this.activeTask && this.queue.length > 0) {
      this.activeTask = this.queue.shift()!;
      this.flightProgress = 0;
      this.deliveredCurrent = false;
      this.droneGroup.visible = true;
      this.cargoCrateGroup.visible = true;

      const crateColor = this.getCrateColorForItem(this.activeTask.item);
      for (const m of this.crateBandMats) {
        m.color.setHex(crateColor);
      }
    }

    if (!this.activeTask) return;

    // Spin 4 ducted rotor assemblies at high RPM
    for (let i = 0; i < this.rotorHubs.length; i++) {
      this.rotorHubs[i].rotation.y += dt * 38 * (i % 2 === 0 ? 1 : -1);
    }

    // Blink aviation strobe lights
    const strobeBlink = Math.sin(performance.now() * 0.025) > 0;
    for (const s of this.strobeLights) {
      s.scale.setScalar(strobeBlink ? 1.25 : 0.65);
    }

    this.flightProgress += dt / 2.5;

    const startPos = new THREE.Vector3(this.padPosition.x - 16, 25, this.padPosition.z + 14);
    const hoverPos = new THREE.Vector3(this.padPosition.x, 1.85, this.padPosition.z);
    const exitPos = new THREE.Vector3(this.padPosition.x + 18, 27, this.padPosition.z - 12);

    if (this.flightProgress < 0.5) {
      const t = this.flightProgress * 2;
      const smoothT = 1 - Math.pow(1 - t, 3);
      this.droneGroup.position.lerpVectors(startPos, hoverPos, smoothT);
      // Aerodynamic pitch/roll bank during approach
      this.droneGroup.rotation.z = (1 - smoothT) * -0.24;
      this.droneGroup.rotation.x = (1 - smoothT) * 0.16;

      // Claws locked tight around crate
      for (let i = 0; i < this.clawArms.length; i++) {
        this.clawArms[i].rotation.z = 0;
      }
    } else {
      if (!this.deliveredCurrent) {
        this.deliveredCurrent = true;
        this.cargoCrateGroup.visible = false;
        const crateColor = this.getCrateColorForItem(this.activeTask.item);
        this.sceneManager.spawnParticles(
          this.padPosition.clone().add(new THREE.Vector3(0, 0.9, 0)),
          crateColor,
          18
        );
        this.sceneManager.spawnShockwave(this.padPosition, crateColor, 3.6);
        this.sceneManager.addCameraShake(0.18);
        this.sfx.playCrateLand();
        this.activeTask.onDeliver();
      }
      const t = (this.flightProgress - 0.5) * 2;
      const smoothT = t * t;
      this.droneGroup.position.lerpVectors(hoverPos, exitPos, smoothT);
      this.droneGroup.rotation.z = smoothT * 0.28;
      this.droneGroup.rotation.x = -smoothT * 0.18;

      // Claws open outward after releasing crate
      for (let i = 0; i < this.clawArms.length; i++) {
        const dir = i % 2 === 0 ? -1 : 1;
        this.clawArms[i].rotation.z = dir * 0.38;
      }
    }

    if (this.flightProgress >= 1.0) {
      this.droneGroup.visible = false;
      this.activeTask = null;
    }
  }
}
