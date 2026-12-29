import { SimWorld } from './SimWorld';

export interface SimCommands {
  tick(dtSeconds: number): void;
  startCampaign(): void;
  retryCurrentMap(): void;
  cmdJumpToMap(mapIdx: number): void;
  cmdPlaceTurret(hardpointId: number, turretKind: number): number;
  cmdUpgradeTurret(hardpointId: number, branch: number): number;
  cmdSellTurret(hardpointId: number): number;
  cmdRepairCable(hardpointId: number): number;
  cmdUpgradeVanSystem(systemId: number): number;
  cmdSetPowerBus(minerMode: number, lightSlider: number, defPriority: boolean): void;
  cmdOrderDrone(skuId: number): number;
  cmdLaunchRecon(): number;
  cmdTriggerAbility(abilityId: number, x0: number, z0: number, x1: number, z1: number): number;
  cmdDetonateBarrel(barrelId: number): number;
  cmdManualFire(x: number, z: number): number;
  cmdDeployRoadDefense(kind: 0 | 1, x: number, z: number): number;
  setDifficulty(diff: number): void;
  cmdStartNightEarly(): void;
  cmdTogglePackTurret(hardpointId: number): void;
  cmdConfirmMigration(): void;
  skipRoadTrip(): void;
  cmdPickRoadsideDilemma(choiceIdx: number): void;
  getMapStaticLayoutJson(): string;
  getWaveIntelJson(): string;
  getScoreSummaryJson(): string;
}

/**
 * Zero-Copy TypedArray Bridge implementing SOLAR_CONVOY_SPEC.md Section 7 ABI.
 * Currently backed by the deterministic TypeScript SimWorld engine; ready for
 * transparent drop-in replacement with Rust/WASM exports later.
 */
export class WasmBridge implements SimCommands {
  public readonly world: SimWorld;

  constructor(seed?: number) {
    this.world = new SimWorld(seed);
  }

  public get zombieTransforms(): Float32Array { return this.world.zombieTransforms; }
  public get zombieMeta(): Uint32Array { return this.world.zombieMeta; }
  public get turretTransforms(): Float32Array { return this.world.turretTransforms; }
  public get turretMeta(): Uint32Array { return this.world.turretMeta; }
  public get projectileTransforms(): Float32Array { return this.world.projectileTransforms; }
  public get droneTransforms(): Float32Array { return this.world.droneTransforms; }
  public get cableSegments(): Float32Array { return this.world.cableSegments; }
  public get fxEvents(): Float32Array { return this.world.fxEvents; }
  public get hudSnapshot(): Float32Array { return this.world.hudSnapshot; }

  public activeZombieCount(): number { return this.world.activeZombieCount; }
  public activeTurretCount(): number { return this.world.activeTurretCount; }
  public activeProjectileCount(): number { return this.world.activeProjectileCount; }
  public activeDroneCount(): number { return this.world.activeDroneCount; }
  public activeCableCount(): number { return this.world.activeCableCount; }
  public fxEventCount(): number { return this.world.fxEventCount; }
  public clearFxEvents(): void { this.world.clearFxEvents(); }

  public tick(dtSeconds: number): void { this.world.tick(dtSeconds); }
  public startCampaign(): void { this.world.startCampaign(); }
  public retryCurrentMap(): void { this.world.retryCurrentMap(); }
  public cmdJumpToMap(mapIdx: number): void { this.world.cmdJumpToMap(mapIdx); }
  public cmdPlaceTurret(hpId: number, kind: number): number { return this.world.cmdPlaceTurret(hpId, kind); }
  public cmdUpgradeTurret(hpId: number, branch: number): number { return this.world.cmdUpgradeTurret(hpId, branch); }
  public cmdSellTurret(hpId: number): number { return this.world.cmdSellTurret(hpId); }
  public cmdRepairCable(hpId: number): number { return this.world.cmdRepairCable(hpId); }
  public cmdUpgradeVanSystem(sysId: number): number { return this.world.cmdUpgradeVanSystem(sysId); }
  public cmdSetPowerBus(mode: number, slider: number, defPri: boolean): void {
    this.world.cmdSetPowerBus(mode, slider, defPri);
  }
  public cmdOrderDrone(skuId: number): number { return this.world.cmdOrderDrone(skuId); }
  public cmdLaunchRecon(): number { return this.world.cmdLaunchRecon(); }
  public cmdTriggerAbility(id: number, x0: number, z0: number, x1: number, z1: number): number {
    return this.world.cmdTriggerAbility(id, x0, z0, x1, z1);
  }
  public cmdDetonateBarrel(barrelId: number): number { return this.world.cmdDetonateBarrel(barrelId); }
  public cmdManualFire(x: number, z: number): number { return this.world.cmdManualFire(x, z); }
  public cmdDeployRoadDefense(kind: 0 | 1, x: number, z: number): number {
    return this.world.cmdDeployRoadDefense(kind, x, z);
  }
  public setDifficulty(diff: number): void { this.world.setDifficulty(diff); }
  public cmdStartNightEarly(): void { this.world.cmdStartNightEarly(); }
  public cmdTogglePackTurret(hpId: number): void { this.world.cmdTogglePackTurret(hpId); }
  public cmdConfirmMigration(): void { this.world.cmdConfirmMigration(); }
  public skipRoadTrip(): void { this.world.skipRoadTrip(); }
  public cmdPickRoadsideDilemma(choiceIdx: number): void { this.world.cmdPickRoadsideDilemma(choiceIdx); }
  public getMapStaticLayoutJson(): string { return this.world.getMapStaticLayoutJson(); }
  public getWaveIntelJson(): string { return this.world.getWaveIntelJson(); }
  public getScoreSummaryJson(): string { return this.world.getScoreSummaryJson(); }
}
