import * as THREE from 'three';
import { TURRET_SPECS } from '../sim/SpecData';
import {
  getConcretePbr,
  getMetalArmorPbr,
  getSolarPanelTexture,
  getSoftGlowTexture,
} from './TerrainTextures';

export interface VanRig {
  group: THREE.Group;
  solarPivot: THREE.Group;
  asicLedMat: THREE.MeshBasicMaterial;
  headlightGlows: THREE.Mesh[];
  roofSniperHead: THREE.Group;
}

export function createArmoredCamperVan(): VanRig {
  const group = new THREE.Group();
  const armorPbr = getMetalArmorPbr();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xd6d3cb, // weathered expedition tan-grey RV paint
    map: armorPbr.map,
    normalMap: armorPbr.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.55,
    metalness: 0.28,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.48,
    metalness: 0.2,
  });
  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x2a313b,
    map: armorPbr.map,
    normalMap: armorPbr.normalMap,
    roughness: 0.48,
    metalness: 0.72,
  });
  const rustSteelMat = new THREE.MeshStandardMaterial({
    color: 0x4b3b32,
    normalMap: armorPbr.normalMap,
    roughness: 0.75,
    metalness: 0.55,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0b1524,
    roughness: 0.08,
    metalness: 0.95,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x16191f, roughness: 0.92, metalness: 0.08 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.4, metalness: 0.8 });

  // Lower reinforced chassis frame
  const underbody = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.42, 2.58), darkSteelMat);
  underbody.position.set(0.3, 0.62, 0);
  underbody.castShadow = true;
  group.add(underbody);

  // Main RV camper hull + beveled roof cap
  const hull = new THREE.Mesh(new THREE.BoxGeometry(4.9, 1.92, 2.66), bodyMat);
  hull.position.set(-0.25, 1.66, 0);
  hull.castShadow = true;
  hull.receiveShadow = true;
  group.add(hull);

  // Side armored rib plates & expedition racing stripe
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(4.96, 0.24, 2.7), stripeMat);
  stripe.position.set(-0.25, 1.38, 0);
  group.add(stripe);

  for (const sz of [-1.36, 1.36]) {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.56, 0.08), rustSteelMat);
    plate.position.set(-0.25, 0.95, sz);
    group.add(plate);
    // Louvered armored side windows
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.52, 0.08), glassMat);
    win.position.set(0.55, 1.94, sz);
    group.add(win);
    for (let bar = -2; bar <= 2; bar++) {
      const grate = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.54, 0.12), darkSteelMat);
      grate.position.set(0.55 + bar * 0.3, 1.94, sz);
      group.add(grate);
    }
  }

  // Sloped armored forward cab & hood
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.56, 2.52), bodyMat);
  cab.position.set(2.55, 1.52, 0);
  cab.castShadow = true;
  group.add(cab);

  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.92, 2.42), darkSteelMat);
  hood.position.set(3.45, 1.18, 0);
  hood.rotation.z = -0.1;
  hood.castShadow = true;
  group.add(hood);

  // Armored windshield + cage bars
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.72, 2.24), glassMat);
  windshield.position.set(3.25, 1.94, 0);
  windshield.rotation.z = 0.24;
  group.add(windshield);
  for (let i = -2; i <= 2; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.78, 0.06), darkSteelMat);
    bar.position.set(3.34, 1.94, i * 0.48);
    bar.rotation.z = 0.24;
    group.add(bar);
  }

  // Spiked Mad-Max welded steel bullbar
  const bullbar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.95, 2.76), darkSteelMat);
  bullbar.position.set(4.12, 0.95, 0);
  group.add(bullbar);
  const spikeGeo = new THREE.ConeGeometry(0.11, 0.55, 5);
  spikeGeo.rotateZ(-Math.PI / 2);
  for (let sz = -1.05; sz <= 1.06; sz += 0.52) {
    const sp = new THREE.Mesh(spikeGeo, rustSteelMat);
    sp.position.set(4.42, 0.85, sz);
    group.add(sp);
  }

  // Heavy off-road wheels with rims & arches
  const wheelGeo = new THREE.CylinderGeometry(0.58, 0.58, 0.48, 16);
  wheelGeo.rotateX(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.52, 10);
  hubGeo.rotateX(Math.PI / 2);
  for (const [wx, wz] of [[-1.55, -1.32], [-1.55, 1.32], [2.4, -1.32], [2.4, 1.32]]) {
    const w = new THREE.Mesh(wheelGeo, tireMat);
    w.position.set(wx, 0.58, wz);
    w.castShadow = true;
    const h = new THREE.Mesh(hubGeo, rimMat);
    h.position.set(wx, 0.58, wz);
    group.add(w, h);
  }
  // Rear spare tire & roof access ladder
  const spare = new THREE.Mesh(wheelGeo, tireMat);
  spare.rotation.y = Math.PI / 2;
  spare.scale.set(0.86, 0.86, 0.72);
  spare.position.set(-2.92, 1.48, -0.45);
  group.add(spare);
  for (const lz of [0.55, 0.95]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.0, 6), darkSteelMat);
    rail.position.set(-2.78, 1.68, lz);
    group.add(rail);
  }

  // Roof expedition cage rails + jerry cans + razor wire coil silhouette
  for (const rz of [-1.24, 1.24]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.14, 0.1), darkSteelMat);
    rail.position.set(-0.25, 2.74, rz);
    group.add(rail);
  }
  const canMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.6 });
  const can = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.52, 0.28), canMat);
  can.position.set(-2.25, 2.86, 0.85);
  group.add(can);

  // Side ASIC Bitcoin Mining Rack with twin cooling fans & glowing status blades
  const rack = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.98, 0.38), darkSteelMat);
  rack.position.set(-0.65, 1.38, 1.48);
  group.add(rack);
  const asicLedMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
  for (let b = 0; b < 3; b++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.09, 0.08), asicLedMat);
    blade.position.set(-0.65, 1.15 + b * 0.22, 1.68);
    group.add(blade);
  }

  // Articulated Roof Solar Array (framed photovoltaic array)
  const solarPivot = new THREE.Group();
  solarPivot.position.set(-0.35, 2.78, 0);
  const panelMat = new THREE.MeshStandardMaterial({
    map: getSolarPanelTexture(),
    roughness: 0.18,
    metalness: 0.62,
    emissive: 0x075985,
    emissiveIntensity: 0.25,
  });
  const panelFrame = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.1, 1.72), darkSteelMat);
  const panelCells = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.12, 1.56), panelMat);
  panelCells.position.y = 0.02;
  solarPivot.add(panelFrame, panelCells);
  group.add(solarPivot);

  // Manual Roof Marksman Sniper Cupola (rotates toward player's manual shot!)
  const roofSniperHead = new THREE.Group();
  roofSniperHead.position.set(1.95, 2.76, 0);
  const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 0.36, 10), darkSteelMat);
  const rifle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.65, 8), darkSteelMat);
  rifle.rotation.x = Math.PI / 2;
  rifle.position.set(0, 0.16, 0.8);
  const scope = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.45), new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
  scope.position.set(0, 0.3, 0.35);
  roofSniperHead.add(cupola, rifle, scope);
  group.add(roofSniperHead);

  // Warm Halogen Headlight Bulbs + Soft Ground Glow Pools (NOT ugly flat triangles!)
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfff5c2 });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const glowTex = getSoftGlowTexture();
  const headlightGlows: THREE.Mesh[] = [];
  for (const hz of [-0.88, 0.88]) {
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.34), bulbMat);
    bulb.position.set(4.06, 1.15, hz);
    group.add(bulb);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 0.32), tailMat);
    tail.position.set(-2.74, 1.25, hz);
    group.add(tail);
  }
  // Roof twin off-road flood lamps
  for (const hz of [-0.55, 0.55]) {
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 0.18, 8), bulbMat);
    lamp.rotation.z = Math.PI / 2;
    lamp.position.set(2.85, 2.54, hz);
    group.add(lamp);
  }
  // Soft forward ground light-pool decal ahead of the RV
  const poolMat = new THREE.MeshBasicMaterial({
    map: glowTex,
    color: 0xffdfa0,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(18, 12), poolMat);
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(11.5, 0.16, 0);
  group.add(pool);
  headlightGlows.push(pool);

  return { group, solarPivot, asicLedMat, headlightGlows, roofSniperHead };
}

export interface BuiltTurretMesh {
  group: THREE.Group;
  head: THREE.Group;
  barrelSpin?: THREE.Object3D;
  lightPool?: THREE.Mesh;
}

export function createMilitaryTurret(kind: number, tier: number, branch: number): BuiltTurretMesh {
  const spec = TURRET_SPECS[kind];
  const armorPbr = getMetalArmorPbr();
  const group = new THREE.Group();

  const gunmetal = new THREE.MeshStandardMaterial({
    color: 0x2b323c,
    map: armorPbr.map,
    normalMap: armorPbr.normalMap,
    metalness: 0.78,
    roughness: 0.36,
  });
  const olivePlate = new THREE.MeshStandardMaterial({
    color: kind < 3 ? 0x4b5340 : 0x233548,
    map: armorPbr.map,
    normalMap: armorPbr.normalMap,
    metalness: 0.52,
    roughness: 0.52,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(spec.color),
    emissive: new THREE.Color(spec.color),
    emissiveIntensity: tier >= 3 ? 1.05 : 0.48,
    roughness: 0.25,
    metalness: 0.65,
  });
  const sandbagMat = new THREE.MeshStandardMaterial({ color: 0x8a795d, roughness: 0.94 });

  // Heavy armored octagonal pedestal + tripod legs
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 1.06, 0.48, 8), gunmetal);
  base.position.y = 0.24;
  base.castShadow = true;
  group.add(base);

  // Subtle sandbag collar around Tier 2+ or Shotgun turrets
  if (kind === 1 || tier >= 2) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const bag = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.28, 0.34), sandbagMat);
      bag.position.set(Math.cos(a) * 1.05, 0.16, Math.sin(a) * 1.05);
      bag.rotation.y = -a + Math.PI / 2;
      group.add(bag);
    }
  }

  const head = new THREE.Group();
  head.position.y = 0.78;
  let barrelSpin: THREE.Object3D | undefined;
  let lightPool: THREE.Mesh | undefined;

  if (kind === 0) {
    // SCRAP GATLING: armored gun shield + ammo drum + 6-barrel rotating minigun cluster
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.52, 0.96), olivePlate);
    housing.castShadow = true;
    const shield = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.78, 0.12), gunmetal);
    shield.position.set(0, 0.1, 0.36);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.46, 10), accentMat);
    drum.rotation.z = Math.PI / 2;
    drum.position.set(-0.5, -0.05, -0.05);
    const cluster = new THREE.Group();
    cluster.position.set(0, 0.04, 0.88);
    const bCount = tier >= 2 ? 6 : 4;
    for (let b = 0; b < bCount; b++) {
      const a = (b / bCount) * Math.PI * 2;
      const brl = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.38, 6), gunmetal);
      brl.rotation.x = Math.PI / 2;
      brl.position.set(Math.cos(a) * 0.11, Math.sin(a) * 0.11, 0);
      cluster.add(brl);
    }
    const clamp = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.14, 10), accentMat);
    clamp.rotation.x = Math.PI / 2;
    clamp.position.z = 0.45;
    cluster.add(clamp);
    barrelSpin = cluster;
    head.add(housing, shield, drum, cluster);
  } else if (kind === 1) {
    // BARRICADE SHOTGUN: heavy twin flak barrels + angled steel blast barricade
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.56, 0.92), olivePlate);
    const shield = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.95, 0.16), gunmetal);
    shield.position.set(0, 0.05, 0.48);
    shield.rotation.x = -0.18;
    for (const bx of [-0.22, 0.22]) {
      const brl = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 1.15, 8), gunmetal);
      brl.rotation.x = Math.PI / 2;
      brl.position.set(bx, 0.12, 0.72);
      head.add(brl);
    }
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.12, 0.18), accentMat);
    stripe.position.set(0, 0.34, 0.48);
    head.add(housing, shield, stripe);
  } else if (kind === 2) {
    // PIPE MORTAR: angled artillery cannon + hydraulic pistons + shell rack
    const cradle = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.42, 1.05), olivePlate);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 1.55, 12), gunmetal);
    tube.rotation.x = 0.58;
    tube.position.set(0, 0.52, 0.26);
    tube.castShadow = true;
    const muzzleRing = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.06, 6, 12), accentMat);
    muzzleRing.position.set(0, 1.16, 0.68);
    muzzleRing.rotation.x = -0.95;
    head.add(cradle, tube, muzzleRing);
  } else if (kind === 3) {
    // TESLA ARC PYLON: stepped copper toroidal coils + glowing emitter sphere
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 1.75, 10), gunmetal);
    core.position.y = 0.72;
    core.castShadow = true;
    head.add(core);
    for (let r = 0; r < (tier >= 2 ? 4 : 3); r++) {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.42 - r * 0.05, 0.08, 8, 16), accentMat);
      coil.rotation.x = Math.PI / 2;
      coil.position.y = 0.35 + r * 0.36;
      head.add(coil);
    }
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 12), new THREE.MeshBasicMaterial({ color: 0x7dd3fc }));
    orb.position.y = 1.72;
    head.add(orb);
  } else if (kind === 4) {
    // SOLAR FOCUS LASER: parabolic dish mirror + glowing cyan emitter lens
    const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.52, 0.72), gunmetal);
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.22, 0.42, 14), olivePlate);
    dish.rotation.x = Math.PI / 2;
    dish.position.set(0, 0.32, 0.25);
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 12), new THREE.MeshBasicMaterial({ color: 0x00f5ff }));
    lens.position.set(0, 0.32, 0.56);
    head.add(yoke, dish, lens);
  } else {
    // FLOODLIGHT SENTRY: tall industrial truss mast + dual halogen floodlights + soft warm light pool!
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.17, 2.8, 6), gunmetal);
    mast.position.y = 1.2;
    mast.castShadow = true;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.18, 0.2), gunmetal);
    bar.position.set(0, 2.55, 0);
    const lampCol = branch === 1 ? 0xc084fc : 0xfff3b0;
    const lampMat = new THREE.MeshBasicMaterial({ color: lampCol });
    for (const lx of [-0.36, 0.36]) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.26, 0.24), gunmetal);
      box.position.set(lx, 2.62, 0.14);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.2), lampMat);
      face.position.set(lx, 2.62, 0.27);
      head.add(box, face);
    }
    const pool = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 16),
      new THREE.MeshBasicMaterial({
        map: getSoftGlowTexture(),
        color: branch === 1 ? 0xa855f7 : 0xffe49e,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0, -0.58, 6.2);
    lightPool = pool;
    head.add(mast, bar, pool);
  }

  // Tier 3 upgrade holographic tactical collar
  if (tier >= 3) {
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.055, 6, 24),
      new THREE.MeshBasicMaterial({ color: branch === 1 ? 0x00f5ff : 0xfbbf24 })
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 0.54;
    group.add(halo);
  }

  group.add(head);
  return { group, head, barrelSpin, lightPool };
}

// Sleek low-profile tactical corner-bracket hardpoint (replaces giant opaque cyan pancakes!)
export function createTacticalHardpointPad(tier: 0 | 1 | 2, isHighGround: boolean): THREE.Group {
  const g = new THREE.Group();
  const radius = tier === 0 ? 0.62 : 1.18;
  const accentHex = tier === 0 ? 0x38bdf8 : isHighGround ? 0xfbbf24 : 0x22d3ee;

  // Invisible generous click-hitbox cylinder
  const hitMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 1.15, radius * 1.15, 0.35, 12),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitMesh.position.y = 0.14;
  g.add(hitMesh);

  // Subtle etched steel anchor plate
  const plateMat = new THREE.MeshStandardMaterial({
    color: 0x1e242c,
    roughness: 0.65,
    metalness: 0.6,
    transparent: true,
    opacity: 0.72,
  });
  const plate = new THREE.Mesh(new THREE.RingGeometry(radius * 0.45, radius * 0.88, 8), plateMat);
  plate.rotation.x = -Math.PI / 2;
  plate.position.y = 0.04;
  g.add(plate);

  // Crisp glowing tactical ring outline
  const ringMat = new THREE.MeshBasicMaterial({
    color: accentHex,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: isHighGround ? 0.85 : 0.58,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(radius * 0.88, radius * 1.0, 24), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.07;
  g.add(ring);

  // 4 metallic corner anchor stakes
  const stakeMat = new THREE.MeshStandardMaterial({ color: accentHex, emissive: accentHex, emissiveIntensity: 0.5 });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const stake = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.16), stakeMat);
    stake.position.set(Math.cos(a) * radius * 0.94, 0.11, Math.sin(a) * radius * 0.94);
    g.add(stake);
  }

  return g;
}

export function createWreckedVehicle(colorHex: number): THREE.Group {
  const g = new THREE.Group();
  const armorPbr = getMetalArmorPbr();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    map: armorPbr.map,
    normalMap: armorPbr.normalMap,
    roughness: 0.82,
    metalness: 0.35,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x161a20, roughness: 0.9 });

  const lower = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.72, 1.55), bodyMat);
  lower.position.y = 0.52;
  lower.castShadow = true;
  lower.receiveShadow = true;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.62, 1.38), bodyMat);
  cabin.position.set(-0.2, 1.08, 0);
  cabin.castShadow = true;
  g.add(lower, cabin);

  const wGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.24, 10);
  wGeo.rotateX(Math.PI / 2);
  for (const [wx, wz] of [[-1.05, -0.78], [-1.05, 0.78], [1.05, -0.78], [1.05, 0.78]]) {
    const w = new THREE.Mesh(wGeo, darkMat);
    w.position.set(wx, 0.32, wz);
    g.add(w);
  }
  return g;
}

export function createBurningBarrel(): THREE.Group {
  const g = new THREE.Group();
  const rust = new THREE.MeshStandardMaterial({ color: 0x5c3a28, roughness: 0.85, metalness: 0.45 });
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 1.05, 10), rust);
  drum.position.y = 0.52;
  drum.castShadow = true;
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.32, 0.82, 7),
    new THREE.MeshBasicMaterial({ color: 0xff8c1a })
  );
  flame.position.y = 1.24;
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(6.5, 6.5),
    new THREE.MeshBasicMaterial({
      map: getSoftGlowTexture(),
      color: 0xff7b24,
      transparent: true,
      opacity: 0.38,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.14;
  g.add(drum, flame, glow);
  return g;
}

export function createBarbedWireBarricade(): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x5c4732, roughness: 0.9 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.75, roughness: 0.4 });
  const hazard = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xb45309, emissiveIntensity: 0.3 });

  // Steel A-frame concrete/jersey barrier + razor wire coils
  const block = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.88, 3.6), new THREE.MeshStandardMaterial({
    map: getConcretePbr().map,
    color: 0x7c838d,
    roughness: 0.88,
  }));
  block.position.y = 0.44;
  block.castShadow = true;
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 3.7), hazard);
  rail.position.y = 0.92;
  g.add(block, rail);

  for (let i = -2; i <= 2; i++) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.25, 0.12), wood);
    post.position.set(0, 0.62, i * 0.75);
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.04, 5, 10), steel);
    coil.position.set(0, 1.15, i * 0.65);
    g.add(post, coil);
  }
  return g;
}

export function createLandmineMesh(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.52, 0.18, 12),
    new THREE.MeshStandardMaterial({ color: 0x2f3830, metalness: 0.6, roughness: 0.5 })
  );
  body.position.y = 0.09;
  const led = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xff2a2a })
  );
  led.position.y = 0.21;
  g.add(body, led);
  return g;
}

export function createDetailedBlastGateDoor(isLeft: boolean): THREE.Group {
  const g = new THREE.Group();
  const armorPbr = getMetalArmorPbr();
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x293240,
    map: armorPbr.map,
    normalMap: armorPbr.normalMap,
    metalness: 0.76,
    roughness: 0.38,
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0x92400e,
    emissiveIntensity: 0.35,
  });
  const neonMat = new THREE.MeshBasicMaterial({ color: 0x00f5ff });

  const slab = new THREE.Mesh(new THREE.BoxGeometry(1.5, 8.8, 8.4), steelMat);
  slab.position.y = 4.4;
  slab.castShadow = true;
  g.add(slab);

  // Horizontal structural blast ribs & warning beacons
  for (const ry of [1.4, 4.4, 7.4]) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.52, 8.5), steelMat);
    rib.position.y = ry;
    g.add(rib);
  }
  const haz = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.36, 8.45), hazardMat);
  haz.position.y = 0.55;
  g.add(haz);

  const trim = new THREE.Mesh(new THREE.BoxGeometry(1.95, 7.6, 0.18), neonMat);
  trim.position.set(0, 4.4, isLeft ? 4.1 : -4.1);
  g.add(trim);

  return g;
}

export function createBossBehemoth(): { group: THREE.Group; ventMat: THREE.MeshBasicMaterial } {
  const group = new THREE.Group();
  const armorPbr = getMetalArmorPbr();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0x2d2424, roughness: 0.75 });
  const plateMat = new THREE.MeshStandardMaterial({
    color: 0x1c2128,
    map: armorPbr.map,
    normalMap: armorPbr.normalMap,
    metalness: 0.72,
    roughness: 0.38,
  });
  const ventMat = new THREE.MeshBasicMaterial({ color: 0xff2a6d });

  // Heavy legs
  for (const lx of [-0.95, 0.95]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.0, 1.15), plateMat);
    leg.position.set(lx, 1.0, 0);
    leg.castShadow = true;
    group.add(leg);
  }
  // Hulking hunched torso + spiked pauldrons
  const torso = new THREE.Mesh(new THREE.BoxGeometry(2.9, 2.6, 2.1), skinMat);
  torso.position.set(0, 3.0, 0.1);
  torso.castShadow = true;
  const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.9, 0.55), plateMat);
  chestPlate.position.set(0, 3.1, 1.15);
  group.add(torso, chestPlate);

  for (const sx of [-1.95, 1.95]) {
    const pauldron = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), plateMat);
    pauldron.position.set(sx, 4.0, 0.1);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.85, 2.4, 0.95), skinMat);
    arm.position.set(sx * 1.05, 2.5, 0.45);
    arm.rotation.x = -0.35;
    group.add(pauldron, arm);
  }
  // Armored horned head + glowing visor
  const head = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.25, 1.35), plateMat);
  head.position.set(0, 4.85, 0.55);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.24, 0.18), ventMat);
  visor.position.set(0, 4.95, 1.22);
  // Glowing dorsal weak-point reactor vents
  const vent = new THREE.Mesh(new THREE.BoxGeometry(1.85, 1.75, 0.42), ventMat);
  vent.position.set(0, 3.25, -1.05);
  group.add(head, visor, vent);

  return { group, ventMat };
}
