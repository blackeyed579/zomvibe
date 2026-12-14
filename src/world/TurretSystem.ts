import * as THREE from 'three';
import { GameState } from '../state/GameState';
import { SceneManager } from './SceneManager';
import { ZombieEntity, ZombieSystem } from './ZombieSystem';
import { SoundFX } from '../audio/SoundFX';
import { CombatFX } from './CombatFX';

interface TurretNode {
  index: number;
  root: THREE.Group;
  head: THREE.Group;
  barrelCluster: THREE.Group;
  muzzlePoint: THREE.Object3D;
  laserLine: THREE.Line;
  statusLight: THREE.Mesh;
  cooldown: number;
  dryClickCooldown: number;
  recoilOffset: number;
}

interface TracerBeam {
  line: THREE.Line;
  life: number;
}

export class TurretSystem {
  private sceneManager: SceneManager;
  private zombieSystem: ZombieSystem;
  private sfx: SoundFX;

  private turrets: TurretNode[] = [];
  private tracers: TracerBeam[] = [];
  private combatFX: CombatFX | null = null;
  private builtCount = 0;
  private builtTier = 0;

  // Reusable vectors for per-shot VFX orientation
  private tmpQuat = new THREE.Quaternion();
  private tmpRight = new THREE.Vector3();
  private tmpEjectPos = new THREE.Vector3();
  private tmpAimDir = new THREE.Vector3();
  private tmpAimPoint = new THREE.Vector3();
  private tmpStartPos = new THREE.Vector3();
  private tmpSmokePos = new THREE.Vector3();

  // Matches the 8 Perimeter Wall Bastions at r = 13.5m
  public readonly turretRadius = 13.5;
  public readonly maxRange = 24.0;

  // Symmetric deployment order so 2 towers = opposite sides, 4 = all 4 quadrants, 8 = full octagon
  private readonly slotOrder = [0, 4, 2, 6, 1, 5, 3, 7];

  constructor(sceneManager: SceneManager, zombieSystem: ZombieSystem, sfx: SoundFX) {
    this.sceneManager = sceneManager;
    this.zombieSystem = zombieSystem;
    this.sfx = sfx;
  }

  public setCombatFX(fx: CombatFX): void {
    this.combatFX = fx;
  }

  private syncTurretMeshes(state: GameState): void {
    if (this.builtCount === state.turretCount && this.builtTier === state.rifleTier) {
      return;
    }

    for (const t of this.turrets) {
      this.sceneManager.scene.remove(t.root);
      this.sceneManager.scene.remove(t.laserLine);
    }
    this.turrets = [];
    this.builtCount = state.turretCount;
    this.builtTier = state.rifleTier;

    const yokeMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.45,
      metalness: 0.7,
    });

    const receiverColor =
      state.rifleTier >= 3 ? 0xf59e0b : state.rifleTier === 2 ? 0x0284c7 : 0x64748b;
    const receiverMat = new THREE.MeshStandardMaterial({
      color: receiverColor,
      roughness: 0.32,
      metalness: 0.75,
    });

    const gunmetalMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.88,
      roughness: 0.22,
    });

    const ammoBoxMat = new THREE.MeshStandardMaterial({
      color: 0x3f6212,
      roughness: 0.6,
      metalness: 0.4,
    });

    const opticsLensMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

    for (let i = 0; i < state.turretCount; i++) {
      const slotIdx = this.slotOrder[i % this.slotOrder.length];
      const angle = (slotIdx / state.maxTurrets) * Math.PI * 2 + Math.PI / 8;
      const x = Math.cos(angle) * this.turretRadius;
      const z = Math.sin(angle) * this.turretRadius;

      const root = new THREE.Group();
      // Mount directly on top of the 1.75m tall perimeter bastion tower
      root.position.set(x, 1.75, z);

      // Swivel Yaw Turntable Ring
      const baseRingGeo = new THREE.CylinderGeometry(0.82, 0.92, 0.28, 12);
      const baseRing = new THREE.Mesh(baseRingGeo, yokeMat);
      baseRing.position.y = 0.14;
      baseRing.castShadow = true;
      root.add(baseRing);

      // Rotating & Pitching Gun Head Assembly
      const head = new THREE.Group();
      head.position.y = 0.68;
      // Default look outward from center
      head.lookAt(x * 2, 1.75, z * 2);
      root.add(head);

      // Left & Right Yoke Support Arms
      const armGeo = new THREE.BoxGeometry(0.18, 0.62, 0.48);
      const leftYoke = new THREE.Mesh(armGeo, yokeMat);
      leftYoke.position.set(-0.48, -0.15, 0);
      const rightYoke = new THREE.Mesh(armGeo, yokeMat);
      rightYoke.position.set(0.48, -0.15, 0);
      head.add(leftYoke, rightYoke);

      // Armored Rifle Receiver Body
      const bodyGeo = new THREE.BoxGeometry(0.76, 0.56, 1.28);
      const body = new THREE.Mesh(bodyGeo, receiverMat);
      body.castShadow = true;
      head.add(body);

      // Side-Mounted Linked Ammo Magazine Drum
      const drumGeo = new THREE.BoxGeometry(0.38, 0.42, 0.65);
      const drum = new THREE.Mesh(drumGeo, ammoBoxMat);
      drum.position.set(-0.55, -0.04, -0.1);
      drum.castShadow = true;
      head.add(drum);

      // Top AI Optical Sensor & Laser Rangefinder Pod
      const podGeo = new THREE.BoxGeometry(0.38, 0.26, 0.52);
      const pod = new THREE.Mesh(podGeo, yokeMat);
      pod.position.set(0.12, 0.41, 0.1);
      head.add(pod);

      const lensGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.06, 12);
      lensGeo.rotateX(Math.PI / 2);
      const lens = new THREE.Mesh(lensGeo, opticsLensMat);
      lens.position.set(0.12, 0.41, 0.37);
      head.add(lens);

      // Status LED Beacon on rear of turret
      const ledGeo = new THREE.SphereGeometry(0.13, 8, 8);
      const ledMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
      const statusLight = new THREE.Mesh(ledGeo, ledMat);
      statusLight.position.set(-0.18, 0.42, -0.35);
      head.add(statusLight);

      // Barrel Cluster (recoils & spins on Mk III+)
      const barrelCluster = new THREE.Group();
      barrelCluster.position.set(0, 0.02, 0.65);
      head.add(barrelCluster);

      if (state.rifleTier === 1) {
        // Mk I: Heavy Auto-Rifle with perforated shroud & muzzle brake
        const shroudGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.75, 8);
        shroudGeo.rotateX(Math.PI / 2);
        const shroud = new THREE.Mesh(shroudGeo, yokeMat);
        shroud.position.z = 0.35;
        barrelCluster.add(shroud);

        const barrelGeo = new THREE.CylinderGeometry(0.075, 0.075, 1.35, 8);
        barrelGeo.rotateX(Math.PI / 2);
        const barrel = new THREE.Mesh(barrelGeo, gunmetalMat);
        barrel.position.z = 0.65;
        barrelCluster.add(barrel);
      } else if (state.rifleTier === 2) {
        // Mk II: Twin-Linked Bullpup Carbines with cyan energy rails
        const barrelGeo = new THREE.CylinderGeometry(0.07, 0.07, 1.4, 8);
        barrelGeo.rotateX(Math.PI / 2);
        for (const xOff of [-0.18, 0.18]) {
          const barrel = new THREE.Mesh(barrelGeo, gunmetalMat);
          barrel.position.set(xOff, 0, 0.68);
          barrelCluster.add(barrel);
        }
        const railGeo = new THREE.BoxGeometry(0.52, 0.08, 0.9);
        const rail = new THREE.Mesh(railGeo, opticsLensMat);
        rail.position.set(0, 0.12, 0.45);
        barrelCluster.add(rail);
      } else {
        // Mk III+: 4-Barrel Rotary Gatling Cannon with golden titanium clamp
        const subBarrelGeo = new THREE.CylinderGeometry(0.055, 0.055, 1.5, 8);
        subBarrelGeo.rotateX(Math.PI / 2);
        const offsets = [
          [-0.12, 0.12],
          [0.12, 0.12],
          [-0.12, -0.12],
          [0.12, -0.12],
        ];
        for (const [bx, by] of offsets) {
          const b = new THREE.Mesh(subBarrelGeo, gunmetalMat);
          b.position.set(bx, by, 0.72);
          barrelCluster.add(b);
        }
        const clampGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.16, 12);
        clampGeo.rotateX(Math.PI / 2);
        const clamp = new THREE.Mesh(clampGeo, receiverMat);
        clamp.position.z = 1.15;
        barrelCluster.add(clamp);
      }

      const muzzlePoint = new THREE.Object3D();
      muzzlePoint.position.set(0, 0.02, state.rifleTier >= 3 ? 2.15 : 2.05);
      head.add(muzzlePoint);

      // AI Laser Rangefinder Sight
      const laserGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(x, 2.4, z),
        new THREE.Vector3(x * 1.4, 0.5, z * 1.4),
      ]);
      const laserMat = new THREE.LineBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.38,
      });
      const laserLine = new THREE.Line(laserGeo, laserMat);

      this.sceneManager.scene.add(root);
      this.sceneManager.scene.add(laserLine);

      this.turrets.push({
        index: i,
        root,
        head,
        barrelCluster,
        muzzlePoint,
        laserLine,
        statusLight,
        cooldown: Math.random() * 0.2,
        dryClickCooldown: 0,
        recoilOffset: 0,
      });
    }
  }

  private findTarget(turretPos: THREE.Vector3, state: GameState): ZombieEntity | null {
    let best: ZombieEntity | null = null;
    let bestScore = Infinity;
    const ping = state.focusPingPos;

    for (const z of this.zombieSystem.zombies) {
      const distToTurret = Math.hypot(
        turretPos.x - z.group.position.x,
        turretPos.z - z.group.position.z
      );
      if (distToTurret > this.maxRange) continue;

      // Prioritize zombies closest to breaching the perimeter wall, with a slight preference for zombies in this turret's sector
      const distToCenter = Math.hypot(z.group.position.x, z.group.position.z);
      let score = distToCenter + distToTurret * 0.25;

      // Focus-fire tactical ping bonus for targets within 8.5m of player ping
      if (ping) {
        const distToPing = Math.hypot(
          z.group.position.x - ping.x,
          z.group.position.z - ping.z
        );
        if (distToPing <= 8.5) {
          score -= 18;
        }
      }

      if (score < bestScore) {
        bestScore = score;
        best = z;
      }
    }
    return best;
  }

  private spawnTracer(start: THREE.Vector3, end: THREE.Vector3, tier: number): void {
    const color = tier >= 3 ? 0xff9500 : 0xffb703;
    const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
    const mat = new THREE.LineBasicMaterial({ color });
    const line = new THREE.Line(geo, mat);
    this.sceneManager.scene.add(line);
    this.tracers.push({ line, life: 0.155 });
  }

  public update(dt: number, state: GameState): number {
    this.syncTurretMeshes(state);

    for (let i = this.tracers.length - 1; i >= 0; i--) {
      this.tracers[i].life -= dt;
      if (this.tracers[i].life <= 0) {
        const tr = this.tracers[i];
        this.sceneManager.scene.remove(tr.line);
        tr.line.geometry.dispose();
        (tr.line.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      }
    }

    let firingTurretCount = 0;

    const isOverclocked = state.overclockActiveTimer > 0;

    const fireIntervalBase = Math.max(0.10, 0.33 - (state.rifleTier - 1) * 0.04);
    const doctrineInterval =
      state.doctrine === 'conserve'
        ? fireIntervalBase * 1.45
        : state.doctrine === 'overdrive'
        ? fireIntervalBase * 0.68
        : fireIntervalBase;
    const fireInterval = isOverclocked ? doctrineInterval * 0.5 : doctrineInterval;

    const baseDamage = 25 * Math.pow(1.35, state.rifleTier - 1);
    const doctrineDamage =
      state.doctrine === 'conserve'
        ? baseDamage * 1.45
        : state.doctrine === 'overdrive'
        ? baseDamage * 0.92
        : baseDamage;
    const shotDamage = isOverclocked ? doctrineDamage * 1.25 : doctrineDamage;

    for (const t of this.turrets) {
      t.cooldown = Math.max(0, t.cooldown - dt);
      t.dryClickCooldown = Math.max(0, t.dryClickCooldown - dt);

      // Recover barrel recoil smoothly
      t.recoilOffset = Math.max(0, t.recoilOffset - dt * 1.8);
      t.barrelCluster.position.z = 0.65 - t.recoilOffset;

      const ledMat = t.statusLight.material as THREE.MeshBasicMaterial;
      if (state.isBlackout) {
        ledMat.color.setHex(0xef4444);
        t.laserLine.visible = false;
        continue;
      }

      if (isOverclocked) {
        const pulseGold = Math.sin(performance.now() * 0.018 + t.index) > 0;
        ledMat.color.setHex(pulseGold ? 0xfbbf24 : 0x38bdf8);
      } else {
        ledMat.color.setHex(state.ammo <= 0 ? 0xf59e0b : 0x10b981);
      }

      const target = this.findTarget(t.root.position, state);
      if (!target) {
        // Outward sector vigilance scan
        const baseOutwardAngle = Math.atan2(t.root.position.x, t.root.position.z);
        t.head.rotation.set(
          0,
          baseOutwardAngle + Math.sin(performance.now() * 0.0012 + t.index) * 0.45,
          0
        );
        t.laserLine.visible = false;
        continue;
      }

      const aimPoint = this.tmpAimPoint.copy(target.group.position).add(new THREE.Vector3(0, 1.35, 0));
      t.head.lookAt(aimPoint);

      if (state.rifleTier >= 3) {
        t.barrelCluster.rotation.z += dt * (isOverclocked ? 28 : 18);
      }

      const startPos = this.tmpStartPos;
      t.muzzlePoint.getWorldPosition(startPos);
      t.laserLine.geometry.setFromPoints([startPos, aimPoint]);
      t.laserLine.visible = true;

      if (t.cooldown <= 0) {
        if (state.ammo <= 0) {
          if (t.dryClickCooldown <= 0) {
            this.sfx.playDryClick();
            t.dryClickCooldown = 0.8;
          }
          continue;
        }

        state.ammo = Math.max(0, state.ammo - 1);
        t.cooldown = fireInterval;
        t.recoilOffset = 0.16;
        firingTurretCount++;

        const tracerColor = isOverclocked
          ? 0x38bdf8
          : state.rifleTier >= 3
          ? 0xff9500
          : 0xffb703;
        const thickTracer = isOverclocked || state.rifleTier >= 3;

        if (this.combatFX) {
          this.combatFX.spawnTracerBolt(startPos, aimPoint, tracerColor, thickTracer);

          this.tmpAimDir.subVectors(aimPoint, startPos).normalize();
          this.combatFX.spawnMuzzleBurst(startPos, this.tmpAimDir, tracerColor);

          // Eject spinning brass shell casing from right side of receiver
          t.head.getWorldQuaternion(this.tmpQuat);
          this.tmpRight.set(1, 0, 0).applyQuaternion(this.tmpQuat);
          this.tmpEjectPos.set(0.42, 0.1, 0.1);
          t.head.localToWorld(this.tmpEjectPos);
          this.combatFX.spawnShellCasing(this.tmpEjectPos, this.tmpRight);

          // Crisp muzzle smoke puff forward of the starburst
          this.tmpSmokePos.copy(startPos).addScaledVector(this.tmpAimDir, 0.42);
          this.combatFX.spawnSmokePuff(this.tmpSmokePos, 2, 0.92);
        } else {
          this.spawnTracer(startPos, aimPoint, state.rifleTier);
        }

        this.sceneManager.spawnMuzzleFlash(startPos, tracerColor);

        // 18% Critical Headshot Chance
        const isCrit = Math.random() < 0.18;
        const finalDamage = isCrit ? shotDamage * 1.9 : shotDamage;

        if (isCrit) {
          this.sceneManager.spawnParticles(aimPoint, 0xfef08a, 12);
          this.sceneManager.spawnParticles(aimPoint, 0x991b1b, 5);
          this.combatFX?.spawnFloatingText(aimPoint, 'CRIT!', '#fef08a', true);
          this.combatFX?.spawnGroundDecal(
            target.group.position.x,
            target.group.position.z,
            'blood',
            0.65
          );
        } else {
          this.sceneManager.spawnParticles(aimPoint, tracerColor, 7);
          if (
            state.rifleTier >= 3 ||
            isOverclocked ||
            target.kind === 'brute' ||
            Math.random() < 0.25
          ) {
            this.combatFX?.spawnGroundDecal(
              target.group.position.x,
              target.group.position.z,
              'blood',
              0.65
            );
          }
        }

        this.sfx.playRifleShot(state.rifleTier);
        this.zombieSystem.damageZombie(target, finalDamage, state);
      }
    }

    return firingTurretCount;
  }
}
