import { ConvoyAudio } from '../audio/ConvoyAudio';
import { AuthService, UserProfile } from '../services/AuthService';
import {
  REAL_TERRAIN_MAPS,
  getHardpointElevationBonus,
  getTerrainTacticalTag,
} from '../sim/RealTerrainData';
import {
  CARGO_SLOTS,
  FX_VAN_HIT,
  GS_DAY,
  GS_DEFEAT,
  GS_DILEMMA,
  GS_NIGHT,
  GS_PACKUP,
  GS_ROADTRIP,
  GS_VICTORY,
  MAP_ELITE_NAMES,
  MAP_SPECS,
  MARKET_SKUS,
  ROADSIDE_DILEMMAS,
  TURRET_SPECS,
  VAN_UPGRADE_COSTS,
} from '../sim/SpecData';
import { WasmBridge } from '../sim/WasmBridge';
import { CampaignScoreSummary, HighScoreBoard, createEmptyHighScoreBoard } from '../state/GameState';
import { ConvoyScene } from '../visuals/ConvoyScene';
import { renderUsRouteMapSvg } from './UsRouteMap';

declare global {
  interface Window {
    onCampaignComplete?: (summary: CampaignScoreSummary) => void;
  }
}

export class HudController {
  private bridge: WasmBridge;
  private scene: ConvoyScene;
  private audio: ConvoyAudio;
  private auth: AuthService;

  public paused = true;
  public gameSpeed: 1 | 2 = 1;
  public activeTool: 'sniper' | 'barricade' | 'mine' | 'mom' | 'kids' = 'sniper';
  private damageFlashUntil = 0;
  private selectedHpId: number | null = null;
  private authMode: 'login' | 'register' = 'login';
  private highScores: HighScoreBoard = createEmptyHighScoreBoard();
  private lastState = -1;
  private endScoreEmitted = false;
  private marketCollapsedDesktop = false;

  constructor(
    bridge: WasmBridge,
    scene: ConvoyScene,
    audio: ConvoyAudio,
    auth: AuthService
  ) {
    this.bridge = bridge;
    this.scene = scene;
    this.audio = audio;
    this.auth = auth;

    this.buildStaticLists();
    this.bindEvents();
    this.bindAuthEvents();
    void this.initAuth();
  }

  private el<T extends HTMLElement>(id: string): T {
    return document.getElementById(id) as T;
  }

  private buildStaticLists(): void {
    // Market SKU Buttons
    const skuList = this.el('market-sku-list');
    skuList.innerHTML = '';
    for (const sku of MARKET_SKUS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = `sku-btn-${sku.id}`;
      btn.className = 'sku-btn';
      btn.innerHTML = `
        <div><span>${sku.name}</span><small class="sku-sub">${sku.payloadDesc}</small></div>
        <strong id="sku-price-${sku.id}">${sku.basePrice} ₿</strong>
      `;
      btn.addEventListener('click', () => {
        if (this.bridge.cmdOrderDrone(sku.id) === 0) this.audio.playUiClick();
        this.update(60);
      });
      skuList.appendChild(btn);
    }

    // Van System Upgrades (0=Solar, 1=Battery, 2=Rig, 3=Cargo)
    const upgNames = ['Solar Panels', 'Battery Bank', 'ASIC Miner Rig', 'Cargo Rack'];
    const upgList = this.el('van-upgrade-list');
    upgList.innerHTML = '';
    upgNames.forEach((name, sysId) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = `van-upg-${sysId}`;
      btn.className = 'upg-btn';
      btn.innerHTML = `<span id="van-upg-lbl-${sysId}">${name} T1→T2</span><strong id="van-upg-cost-${sysId}">220 ₿</strong>`;
      btn.addEventListener('click', () => {
        if (this.bridge.cmdUpgradeVanSystem(sysId) === 0) this.audio.playUiClick();
        this.update(60);
      });
      upgList.appendChild(btn);
    });

    // Title screen US Southwest Route Map
    const authMap = document.getElementById('auth-route-map');
    if (authMap) {
      authMap.innerHTML = renderUsRouteMapSvg({ activeMapIdx: 0 });
    }

    // Map Quick-Jump Grid (1..10)
    const mjGrid = this.el('map-jump-grid');
    mjGrid.innerHTML = '';
    for (const map of MAP_SPECS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mj-btn';
      btn.dataset.mapIdx = String(map.index);
      btn.textContent = `M${map.index + 1} ${REAL_TERRAIN_MAPS[map.index].shortName}`;
      btn.title = `${map.name} (${map.elevLabel}) • ${map.odometerKm}km to LA`;
      btn.addEventListener('click', () => {
        this.bridge.cmdJumpToMap(map.index);
        this.selectHardpoint(null);
        this.endScoreEmitted = false;
        this.setPaused(false);
        this.update(60);
      });
      mjGrid.appendChild(btn);
    }
  }

  private bindEvents(): void {
    this.el('btn-start-dusk').addEventListener('click', () => {
      this.bridge.cmdStartNightEarly();
      this.audio.playUiClick();
    });
    this.el('btn-speed').addEventListener('click', () => {
      this.gameSpeed = this.gameSpeed === 1 ? 2 : 1;
      this.el('btn-speed').textContent = `${this.gameSpeed}×`;
      this.el('btn-speed').classList.toggle('active', this.gameSpeed === 2);
    });
    this.el('btn-zoom-in').addEventListener('click', () => {
      this.scene.isOverview = false;
      this.scene.camDist = Math.max(22, this.scene.camDist - 6);
    });
    this.el('btn-zoom-out').addEventListener('click', () => {
      this.scene.isOverview = false;
      this.scene.camDist = Math.min(72, this.scene.camDist + 6);
    });
    this.el('btn-map-view').addEventListener('click', () => {
      this.scene.isOverview = !this.scene.isOverview;
      this.el('btn-map-view').classList.toggle('active', this.scene.isOverview);
    });

    const isCompact = () => window.innerWidth <= 820 || window.innerHeight <= 500;
    const toggleMarket = () => {
      const drawer = this.el('market-drawer');
      if (isCompact()) {
        drawer.classList.remove('hidden');
        drawer.classList.toggle('open');
      } else {
        this.marketCollapsedDesktop = !this.marketCollapsedDesktop;
        drawer.classList.toggle('hidden', this.marketCollapsedDesktop);
      }
    };
    this.el('btn-toggle-market').addEventListener('click', toggleMarket);
    this.el('btn-close-market').addEventListener('click', () => {
      if (isCompact()) this.el('market-drawer').classList.remove('open');
      else {
        this.marketCollapsedDesktop = true;
        this.el('market-drawer').classList.add('hidden');
      }
    });
    this.el('btn-dismiss-tip').addEventListener('click', () => {
      this.el('hud-day1-tip').classList.add('hidden');
      this.el('hud-day1-tip').dataset.dismissed = '1';
    });

    // 3-Bus Power Controls
    const pushBus = () => {
      const mode = Number(document.querySelector<HTMLButtonElement>('.mode-btn.active')?.dataset.mode ?? 1);
      const light = Number(this.el<HTMLInputElement>('light-slider').value) / 100;
      const defPri = this.el<HTMLInputElement>('chk-def-priority').checked;
      this.bridge.cmdSetPowerBus(mode, light, defPri);
      this.el('light-val').textContent = `${Math.round(light * 100)}%`;
    };
    document.querySelectorAll<HTMLButtonElement>('.mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.mode-btn').forEach((b) => b.classList.toggle('active', b === btn));
        pushBus();
      });
    });
    this.el('light-slider').addEventListener('input', pushBus);
    this.el('chk-def-priority').addEventListener('change', pushBus);

    // Recon Micro-Drone
    this.el('btn-recon').addEventListener('click', () => {
      if (this.bridge.cmdLaunchRecon() === 0) this.audio.playUiClick();
      this.update(60);
    });

    // Tactical Road-Defense & Manual Sniper Tool Buttons [1/2/3]
    this.el('btn-mode-sniper').addEventListener('click', () => this.setActiveTool('sniper'));
    this.el('btn-mode-barricade').addEventListener('click', () => this.setActiveTool('barricade'));
    this.el('btn-mode-mine').addEventListener('click', () => this.setActiveTool('mine'));

    // Difficulty Selector (Title + Pause Menu synced!)
    const syncDiffBtns = (d: number) => {
      this.bridge.setDifficulty(d);
      document.querySelectorAll<HTMLButtonElement>('.diff-btn').forEach((b) => {
        b.classList.toggle('active', Number(b.dataset.diff) === d);
      });
    };
    document.querySelectorAll<HTMLButtonElement>('.diff-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        syncDiffBtns(Number(btn.dataset.diff));
        this.audio.playUiClick();
      });
    });

    // Family Active Abilities
    this.el('btn-ab-dad').addEventListener('click', () => this.triggerAbility(0));
    this.el('btn-ab-mom').addEventListener('click', () => {
      if (this.activeTool === 'mom') this.triggerAbility(1);
      else this.setActiveTool('mom');
    });
    this.el('btn-ab-kids').addEventListener('click', () => {
      if (this.activeTool === 'kids') this.triggerAbility(2);
      else this.setActiveTool('kids');
    });

    // Hardpoint Popup
    this.el('btn-hp-close').addEventListener('click', () => this.selectHardpoint(null));
    this.el('btn-hp-repair-cable').addEventListener('click', () => {
      if (this.selectedHpId !== null) this.bridge.cmdRepairCable(this.selectedHpId);
      this.refreshHardpointPopup();
    });
    this.el('btn-hp-sell').addEventListener('click', () => {
      if (this.selectedHpId !== null) {
        this.bridge.cmdSellTurret(this.selectedHpId);
        this.selectHardpoint(null);
      }
    });

    // Pack-Up & Road-Trip
    this.el('btn-confirm-migration').addEventListener('click', () => {
      this.bridge.cmdConfirmMigration();
      this.update(60);
    });
    this.el('btn-skip-rt').addEventListener('click', () => {
      this.bridge.skipRoadTrip();
      this.update(60);
    });

    // Pause Menu
    this.el('btn-open-menu').addEventListener('click', () => this.setPaused(!this.paused));
    this.el('btn-pause-close').addEventListener('click', () => this.setPaused(false));
    this.el('btn-resume').addEventListener('click', () => this.setPaused(false));
    this.el('btn-retry-map').addEventListener('click', () => {
      this.bridge.retryCurrentMap();
      this.scene.clearDecals();
      this.selectHardpoint(null);
      this.endScoreEmitted = false;
      this.setPaused(false);
    });
    this.el('btn-restart-camp').addEventListener('click', () => {
      this.bridge.startCampaign();
      this.scene.clearDecals();
      this.selectHardpoint(null);
      this.endScoreEmitted = false;
      this.setPaused(false);
    });
    this.el('btn-pause-logout').addEventListener('click', () => {
      this.auth.logout();
      this.el('pause-modal').classList.add('hidden');
      this.paused = true;
      this.el('auth-overlay').classList.remove('hidden');
    });
    this.el<HTMLInputElement>('vol-slider').addEventListener('input', (e) => {
      const pct = Number((e.target as HTMLInputElement).value);
      this.audio.setVolume(pct / 100);
      this.el('vol-val').textContent = `${pct}%`;
    });
    this.el('btn-bloom-toggle').addEventListener('click', () => {
      const next = !this.scene.bloomEnabled;
      this.scene.setBloomEnabled(next);
      this.el('btn-bloom-toggle').textContent = next ? 'BLOOM: ON' : 'BLOOM: OFF';
      this.el('btn-bloom-toggle').classList.toggle('active', next);
    });

    // End Modal
    this.el('btn-end-retry').addEventListener('click', () => {
      this.el('end-modal').classList.add('hidden');
      this.bridge.retryCurrentMap();
      this.endScoreEmitted = false;
    });
    this.el('btn-end-restart').addEventListener('click', () => {
      this.el('end-modal').classList.add('hidden');
      this.bridge.startCampaign();
      this.endScoreEmitted = false;
    });
  }

  public setActiveTool(tool: 'sniper' | 'barricade' | 'mine' | 'mom' | 'kids'): void {
    this.activeTool = tool;
    this.el('btn-mode-sniper').classList.toggle('active', tool === 'sniper');
    this.el('btn-mode-barricade').classList.toggle('active', tool === 'barricade');
    this.el('btn-mode-mine').classList.toggle('active', tool === 'mine');
    this.el('btn-ab-mom').classList.toggle('active', tool === 'mom');
    this.el('btn-ab-kids').classList.toggle('active', tool === 'kids');
    if (tool === 'sniper') this.scene.setAimReticle(0, 0, 1, 0, false);
    this.audio.playUiClick();
  }

  public notifyFxEvent(type: number): void {
    if (type === FX_VAN_HIT) {
      this.damageFlashUntil = performance.now() + 360;
    }
  }

  public handleWorldAction(x: number, z: number): void {
    if (this.activeTool === 'barricade') {
      if (this.bridge.cmdDeployRoadDefense(0, x, z) === 0) {
        this.audio.playUiClick();
        this.setActiveTool('sniper');
      }
      return;
    }
    if (this.activeTool === 'mine') {
      if (this.bridge.cmdDeployRoadDefense(1, x, z) === 0) {
        this.audio.playUiClick();
        this.setActiveTool('sniper');
      }
      return;
    }
    if (this.activeTool === 'mom') {
      this.bridge.cmdTriggerAbility(1, x - 9, z - 4, x + 9, z + 4);
      this.setActiveTool('sniper');
      return;
    }
    if (this.activeTool === 'kids') {
      this.bridge.cmdTriggerAbility(2, x, z, 0, 0);
      this.setActiveTool('sniper');
      return;
    }
    // Default during Night: Manual Roof Marksman Sniper Shot!
    if ((this.bridge.hudSnapshot[0] | 0) === GS_NIGHT) {
      this.bridge.cmdManualFire(x, z);
    }
  }

  public triggerAbility(id: number): void {
    const map = MAP_SPECS[this.bridge.hudSnapshot[14] | 0] || MAP_SPECS[0];
    if (id === 0) this.bridge.cmdTriggerAbility(0, map.vanX, map.vanZ, 0, 0);
    else if (id === 1) this.bridge.cmdTriggerAbility(1, map.vanX - 18, -6, map.vanX - 2, 6);
    else this.bridge.cmdTriggerAbility(2, map.vanX - 10, 0, 0, 0);
    this.setActiveTool('sniper');
  }

  public setPaused(p: boolean): void {
    this.paused = p;
    this.el('pause-modal').classList.toggle('hidden', !p);
    if (p) this.renderPauseMenu();
  }

  private renderPauseMenu(): void {
    const mIdx = this.bridge.hudSnapshot[14] | 0;
    const map = MAP_SPECS[mIdx];
    const rm = REAL_TERRAIN_MAPS[mIdx];
    this.el('pause-sub').textContent = `Map ${mIdx + 1}/10 • ${map.name} (${map.elevLabel})`;
    this.el('lb-user-lbl').textContent = this.auth.currentUser?.username || 'Guest';

    const pMap = document.getElementById('pause-route-map');
    if (pMap) {
      pMap.innerHTML = renderUsRouteMapSvg({ activeMapIdx: mIdx, interactive: true });
      pMap.querySelectorAll<SVGGElement>('.route-pin.clickable').forEach((pin) => {
        pin.addEventListener('click', () => {
          const idx = Number(pin.dataset.mapIdx);
          if (Number.isFinite(idx)) {
            this.bridge.cmdJumpToMap(idx);
            this.selectHardpoint(null);
            this.endScoreEmitted = false;
            this.setPaused(false);
            this.update(60);
          }
        });
      });
    }
    const gpsEl = document.getElementById('pause-gps-meta');
    if (gpsEl) {
      gpsEl.textContent = `${rm.lat.toFixed(3)}°N, ${Math.abs(rm.lon).toFixed(3)}°W • ${rm.minElevM}–${rm.maxElevM}m DEM • ${map.terrainAdvantage}`;
    }

    document.querySelectorAll<HTMLButtonElement>('.mj-btn').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.mapIdx) === mIdx);
    });
    void this.auth.getLeaderboard('normal').then((entries) => {
      this.el('lb-tbody').innerHTML =
        entries.length === 0
          ? '<tr><td colspan="5" style="color:#94a3b8">No scores yet.</td></tr>'
          : entries
              .map(
                (e, i) =>
                  `<tr><td>#${i + 1}</td><td>${e.username}</td><td style="color:#fbbf24">${e.bestScore}</td><td>M${e.bestLevel}</td><td>${e.bestKills}</td></tr>`
              )
              .join('');
    });
  }

  public selectHardpoint(hpId: number | null): void {
    this.selectedHpId = hpId;
    if (hpId === null) {
      this.el('hp-popup').classList.add('hidden');
      this.scene.setSelectedHardpoint(null);
      return;
    }
    this.refreshHardpointPopup();
  }

  private refreshHardpointPopup(): void {
    const hpId = this.selectedHpId;
    if (hpId === null) return;
    const map = MAP_SPECS[this.bridge.hudSnapshot[14] | 0];
    const hpDef = map.hardpoints.find((h) => h.id === hpId);
    if (!hpDef) return;
    const turret = this.bridge.world.getTurretRecord(hpId);

    this.el('hp-popup').classList.remove('hidden');
    const tierName = hpDef.tier === 0 ? 'CHASSIS' : hpDef.tier === 1 ? 'INNER RING' : 'OUTER RIDGE';
    this.el('hp-title').textContent = `${tierName} #${hpId + 1}`;
    const tBadge = document.getElementById('hp-terrain-badge');
    if (tBadge) {
      tBadge.textContent = getTerrainTacticalTag(map.index, hpDef.tier, hpDef.x, hpDef.z, map.lanes, map.vanX, map.vanZ);
    }
    const elevBonus = Math.min(
      0.24,
      (hpDef.rangeBonus || 0) + getHardpointElevationBonus(map.index, hpDef.x, hpDef.z, map.lanes, map.vanX, map.vanZ)
    );

    const buildGrid = this.el('hp-build-grid');
    const manageBox = this.el('hp-manage-box');

    if (!turret) {
      this.scene.setSelectedHardpoint(hpId, 0);
      this.el('hp-subtitle').textContent = elevBonus > 0 ? `High-ground bonus: +${Math.round(elevBonus * 100)}% Range!` : 'Build a Kinetic or Energy Turret';
      buildGrid.classList.remove('hidden');
      manageBox.classList.add('hidden');
      buildGrid.innerHTML = '';
      for (const spec of TURRET_SPECS) {
        const discount = spec.category === 'kinetic' ? (this.bridge.world.kinTokens > 0 ? 75 : 0) : (this.bridge.world.engTokens > 0 ? 85 : 0);
        const effCost = Math.max(0, spec.buildCost - discount);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `hp-t-btn ${spec.category}`;
        btn.disabled = this.bridge.world.btc < effCost;
        const dps = spec.id === 5 ? 'REVEAL' : spec.id === 4 ? '28→120 DPS' : `${Math.round(spec.damage * spec.rate)} DPS`;
        const effRng = (spec.range * (1 + elevBonus)).toFixed(1);
        const kwhStr = (spec.buPerShot / 10).toFixed(2).replace(/\.?0+$/, '');
        const costTag = spec.category === 'energy' ? `${kwhStr}kWh` : `${spec.ammoPerShot}Am`;
        btn.innerHTML = `<strong>${spec.shortName}</strong><span>${effCost} ₿ ${discount > 0 ? '★' : ''}</span><small>${dps} · ${effRng}m · ${costTag}</small>`;
        btn.addEventListener('click', () => {
          if (this.bridge.cmdPlaceTurret(hpId, spec.id) === 0) {
            this.audio.playUiClick();
            this.refreshHardpointPopup();
          }
        });
        buildGrid.appendChild(btn);
      }
      return;
    }

    const spec = TURRET_SPECS[turret.kind];
    this.scene.setSelectedHardpoint(hpId, turret.range);
    this.el('hp-subtitle').textContent = `${spec.name} • Tier ${turret.tier}${turret.branch === 1 ? 'A' : turret.branch === 2 ? 'B' : ''}`;
    buildGrid.classList.add('hidden');
    manageBox.classList.remove('hidden');
    this.el('hp-stat-line').textContent = `HP ${Math.ceil(turret.hp)}/${turret.maxHp} • Range ${turret.range.toFixed(1)}m • ${turret.cableSevered ? '⚠️ CABLE SEVERED' : 'ONLINE'}`;

    const upgBox = this.el('hp-upgrade-actions');
    upgBox.innerHTML = '';
    if (turret.tier === 1) {
      const c = Math.round(spec.buildCost * 0.85);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'action-btn';
      b.disabled = this.bridge.world.btc < c;
      b.textContent = `UPGRADE TO T2 (${c} ₿)`;
      b.style.gridColumn = '1 / -1';
      b.addEventListener('click', () => { this.bridge.cmdUpgradeTurret(hpId, 0); this.refreshHardpointPopup(); });
      upgBox.appendChild(b);
    } else if (turret.tier === 2) {
      const c = Math.round(spec.buildCost * 1.45 * (this.bridge.world.mapIdx === 8 && this.bridge.world.map9Tier3Discount ? 0.8 : 1.0));
      const a = document.createElement('button');
      a.type = 'button'; a.className = 'action-btn'; a.disabled = this.bridge.world.btc < c;
      a.innerHTML = `A: ${spec.evoAName}<br><small>${c} ₿</small>`;
      a.addEventListener('click', () => { this.bridge.cmdUpgradeTurret(hpId, 1); this.refreshHardpointPopup(); });
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'action-btn'; b.disabled = this.bridge.world.btc < c;
      b.innerHTML = `B: ${spec.evoBName}<br><small>${c} ₿</small>`;
      b.addEventListener('click', () => { this.bridge.cmdUpgradeTurret(hpId, 2); this.refreshHardpointPopup(); });
      upgBox.append(a, b);
    }

    this.el('btn-hp-repair-cable').classList.toggle('hidden', !turret.cableSevered);
    this.el('btn-hp-sell').textContent = `SALVAGE (+${Math.floor(turret.totalInvested * 0.65)} ₿)`;
  }

  private renderPackUpModal(): void {
    const list = this.el('packup-list');
    const maxSlots = CARGO_SLOTS[this.bridge.world.cargoTier - 1];
    const ground = [];
    for (const hp of MAP_SPECS[this.bridge.world.mapIdx].hardpoints) {
      if (hp.tier === 0) continue;
      const t = this.bridge.world.getTurretRecord(hp.id);
      if (t) ground.push(t);
    }
    const packedCount = ground.filter((t) => t.packed).length;
    this.el('packup-sub').textContent = `Cargo Rack: ${packedCount}/${maxSlots} slots packed. Unpacked turrets auto-salvage for 65% ₿.`;
    list.innerHTML = '';
    for (const t of ground) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `pack-item ${t.packed ? 'packed' : ''}`;
      btn.innerHTML = `<span>${TURRET_SPECS[t.kind].name} T${t.tier}</span><strong>${t.packed ? 'PACKED' : `SALVAGE +${Math.floor(t.totalInvested * 0.65)}₿`}</strong>`;
      btn.addEventListener('click', () => {
        this.bridge.cmdTogglePackTurret(t.hpId);
        this.renderPackUpModal();
      });
      list.appendChild(btn);
    }
  }

  private renderDilemmaModal(): void {
    const card = ROADSIDE_DILEMMAS[this.bridge.world.pendingDilemmaIdx];
    this.el('dilemma-title').textContent = card.landmark;
    const grid = this.el('dilemma-choices');
    grid.innerHTML = '';
    card.options.forEach((opt, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'dilemma-btn';
      b.innerHTML = `<strong>${String.fromCharCode(65 + i)}: ${opt.label}</strong><span>${opt.desc}</span>`;
      b.addEventListener('click', () => {
        this.bridge.cmdPickRoadsideDilemma(i);
        this.audio.playUiClick();
        this.update(60);
      });
      grid.appendChild(b);
    });
  }

  // --- AUTH ---
  private bindAuthEvents(): void {
    const tIn = this.el('tab-login');
    const tUp = this.el('tab-register');
    const sub = this.el('btn-auth-submit');
    const setMode = (m: 'login' | 'register') => {
      this.authMode = m;
      tIn.classList.toggle('active', m === 'login');
      tUp.classList.toggle('active', m === 'register');
      sub.textContent = m === 'login' ? 'SIGN IN & LAUNCH' : 'CREATE & LAUNCH';
    };
    tIn.addEventListener('click', () => setMode('login'));
    tUp.addEventListener('click', () => setMode('register'));

    this.el<HTMLFormElement>('auth-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const u = this.el<HTMLInputElement>('auth-username').value;
      const p = this.el<HTMLInputElement>('auth-password').value;
      const res = this.authMode === 'login' ? await this.auth.login(u, p) : await this.auth.register(u, p);
      if (!res.ok || !res.user) {
        this.el('auth-error').textContent = res.error || 'Failed';
        this.el('auth-error').classList.remove('hidden');
        return;
      }
      this.enterWithUser(res.user);
    });
    this.el('btn-play-guest').addEventListener('click', () => this.enterWithUser(this.auth.loginAsGuest()));
    this.el('btn-auth-play-now').addEventListener('click', () => {
      if (this.auth.currentUser) this.enterWithUser(this.auth.currentUser);
    });
    this.el('btn-auth-switch').addEventListener('click', () => {
      this.auth.logout();
      this.el('auth-welcome-back').classList.add('hidden');
      this.el('auth-form-container').classList.remove('hidden');
    });
  }

  private async initAuth(): Promise<void> {
    const u = await this.auth.init();
    this.el('auth-note').textContent = this.auth.backendAvailable ? 'Connected to zomvibe.com cloud.' : 'Offline local leaderboard active.';
    if (u && !u.isGuest) {
      this.el('auth-welcome-name').textContent = `Welcome back, ${u.username}!`;
      this.el('auth-welcome-stats').textContent = `Best: ${u.highScores.normal.bestScore} pts (Map ${u.highScores.normal.bestLevel})`;
      this.el('auth-form-container').classList.add('hidden');
      this.el('auth-welcome-back').classList.remove('hidden');
    }
  }

  private enterWithUser(user: UserProfile): void {
    this.audio.unlock();
    this.highScores = user.highScores;
    this.el('auth-overlay').classList.add('hidden');
    this.paused = false;
    this.bridge.startCampaign();
    this.update(60);
  }

  public update(fps: number): void {
    const h = this.bridge.hudSnapshot;
    const gState = h[0] | 0;
    const mapIdx = h[14] | 0;
    const map = MAP_SPECS[mapIdx] || MAP_SPECS[0];
    this.audio.setPhaseMood(gState, h[20] | 0);

    // Top HUD
    const rm = REAL_TERRAIN_MAPS[mapIdx] || REAL_TERRAIN_MAPS[0];
    this.el('hud-map-badge').textContent = `M${mapIdx + 1} • ${rm.shortName.toUpperCase()} • ${Math.round(h[24])}km→LA`;
    this.el('hud-map-badge').title = `${map.name} (${map.elevLabel}) — ${rm.lat.toFixed(3)}°N, ${Math.abs(rm.lon).toFixed(3)}°W`;
    const phaseChip = this.el('hud-phase-chip');
    phaseChip.classList.toggle('night', gState === GS_NIGHT);
    this.el('hud-phase-lbl').textContent = gState === GS_DAY ? `☀️ ${Math.ceil(45 - h[1] * 45)}s` : gState === GS_NIGHT ? `🌙 ${h[18] | 0} LEFT` : 'CONVOY';
    this.el('hud-wave-lbl').textContent = `W${h[16] | 0}/${h[17] | 0}`;
    this.el('btn-start-dusk').classList.toggle('hidden', gState !== GS_DAY);

    const vanHp = Math.ceil(h[9]);
    const vanMax = Math.ceil(h[10]);
    this.el('hud-van-hp').textContent = `${vanHp}/${vanMax}`;
    this.el('hud-van-bar').style.width = `${Math.max(0, (vanHp / Math.max(1, vanMax)) * 100)}%`;

    const netKw = h[4] - h[5];
    const kwEl = this.el('hud-kw-net');
    kwEl.textContent = `${netKw >= 0 ? '+' : ''}${netKw.toFixed(1)} kW`;
    kwEl.className = netKw >= 0 ? 'kw-pos' : 'kw-neg';
    this.el('hud-batt-kwh').textContent = (h[2] / 10).toFixed(1);
    this.el('hud-batt-bar').style.width = `${Math.max(0, Math.min(100, (h[2] / Math.max(1, h[3])) * 100))}%`;

    this.el('hud-btc').textContent = `${Math.floor(h[6])} ₿`;
    this.el('hud-btc-rate').textContent = `+${h[7].toFixed(1)}/s`;
    this.el('hud-ammo').textContent = String(Math.floor(h[8]));
    this.el('hud-fps').textContent = `${fps} FPS`;

    // Boss / Map Elite Bar, Surge Banner, Killstreak Combo & Damage Vignette
    const bossRatio = h[19];
    this.el('hud-boss-bar').classList.toggle('hidden', bossRatio < 0);
    if (bossRatio >= 0) {
      const bName = document.getElementById('boss-name-lbl');
      if (bName) bName.textContent = `👑 ${MAP_ELITE_NAMES[mapIdx] || 'ELITE THREAT'}`;
      this.el('boss-hp-fill').style.width = `${Math.max(0, bossRatio * 100)}%`;
      this.el('boss-hp-pct').textContent = `${Math.round(bossRatio * 100)}%`;
      this.el('boss-phase-tag').textContent = mapIdx === 9 ? `PHASE ${h[20] | 0}` : 'MAP ELITE';
    }

    const surgeEl = document.getElementById('hud-surge-banner');
    if (surgeEl) surgeEl.classList.toggle('hidden', h[47] <= 0);

    const comboVal = h[43] | 0;
    const odPct = h[44];
    const odOn = h[45] > 0.5;
    const comboRow = document.getElementById('hud-combo-row');
    if (comboRow) {
      comboRow.classList.toggle('hidden', gState !== GS_NIGHT || (comboVal < 2 && odPct < 8 && !odOn));
      comboRow.classList.toggle('overdrive', odOn);
      const cv = document.getElementById('hud-combo-val');
      if (cv) cv.textContent = odOn ? '🔥 OVERDRIVE ACTIVE!' : `${comboVal}× COMBO`;
      const of = document.getElementById('hud-od-fill');
      if (of) of.style.width = `${Math.min(100, odPct)}%`;
      const ol = document.getElementById('hud-od-lbl');
      if (ol) ol.textContent = odOn ? '+42% ROF • FREE kWh' : `OVERDRIVE ${Math.round(odPct)}%`;
    }

    const vig = document.getElementById('damage-vignette');
    if (vig) {
      const hitActive = performance.now() < this.damageFlashUntil || h[47] > 0;
      vig.classList.toggle('danger', hitActive);
      vig.classList.toggle('overdrive', !hitActive && odOn);
    }

    const alertEl = this.el('hud-alert');
    if (h[13] > 0) {
      alertEl.textContent = `⚡ BREAKER TRIPPED! Miners offline ${h[13].toFixed(1)}s`;
      alertEl.classList.remove('hidden');
    } else if (h[12] > 0.5) {
      alertEl.textContent = '⚠️ BROWNOUT (<15% kWh) — Energy fire -40% & dim lights!';
      alertEl.classList.remove('hidden');
    } else if (h[11] > 60) {
      alertEl.textContent = `🔥 HIGH ASIC HEAT (${Math.round(h[11])}°) — Sprinters enraged!`;
      alertEl.classList.remove('hidden');
    } else {
      alertEl.classList.add('hidden');
    }

    const intelEl = this.el('hud-intel-pill');
    if (h[25] > 0.5 && gState === GS_DAY) {
      intelEl.textContent = `📡 INTEL: ${map.weatherLabel} • ${map.modifierText}`;
      intelEl.classList.remove('hidden');
    } else {
      intelEl.classList.add('hidden');
    }

    // Power & Family Panel
    this.el('hud-heat-fill').style.width = `${h[11]}%`;
    this.el('hud-heat-val').textContent = `${Math.round(h[11])}°`;
    document.querySelectorAll<HTMLButtonElement>('.mode-btn').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.mode) === (h[26] | 0));
    });

    this.el('cd-dad').textContent = h[21] > 0 ? `${Math.ceil(h[21])}s` : 'REPAIR';
    this.el<HTMLButtonElement>('btn-ab-dad').disabled = h[21] > 0;
    this.el('cd-mom').textContent = h[22] > 0 ? `${Math.ceil(h[22])}s` : 'STRAFE';
    this.el<HTMLButtonElement>('btn-ab-mom').disabled = h[22] > 0;
    this.el('cd-kids').textContent = h[23] > 0 ? `${Math.ceil(h[23])}s` : 'DECOY';
    this.el<HTMLButtonElement>('btn-ab-kids').disabled = h[23] > 0;

    // Market Drawer Prices, Tokens, Inbound Drones & Van Upgrades
    this.el('hud-drone-eta').textContent = `ETA: ${h[38] | 0}s • ${gState === GS_NIGHT ? '2× NIGHT RATE' : 'DAY RATE'}`;
    this.el('tok-kin').textContent = `KIN TOKENS: ${this.bridge.world.kinTokens}`;
    this.el('tok-eng').textContent = `ENG TOKENS: ${this.bridge.world.engTokens}`;
    const inbound = this.bridge.world.getInboundDrones();
    const inEl = this.el('hud-inbound-drones');
    if (inbound.length > 0) {
      const next = inbound.sort((a, b) => a.etaSec - b.etaSec)[0];
      const lbl = next.kind === 3 ? 'CITADEL SUPPORT' : MARKET_SKUS[next.skuId]?.shortName || 'CARGO';
      inEl.textContent = `🛸 ${inbound.length} INBOUND • ${lbl} (${next.etaSec}s)`;
      inEl.classList.remove('hidden');
    } else {
      inEl.classList.add('hidden');
    }

    const tipEl = this.el('hud-day1-tip');
    tipEl.classList.toggle('hidden', gState !== GS_DAY || mapIdx !== 0 || (h[16] | 0) !== 1 || tipEl.dataset.dismissed === '1');
    for (let k = 0; k < 5; k++) {
      const price = Math.round(h[28 + k]);
      this.el(`sku-price-${k}`).textContent = `${price} ₿`;
      this.el<HTMLButtonElement>(`sku-btn-${k}`).disabled = h[6] < price;
    }
    this.el<HTMLButtonElement>('btn-recon').disabled = gState !== GS_DAY || h[25] > 0.5 || h[2] < 60;
    // Sync desktop/mobile drawer visibility cleanly on resize
    if (window.innerWidth > 820 && window.innerHeight > 500) {
      this.el('market-drawer').classList.toggle('hidden', this.marketCollapsedDesktop);
    } else {
      this.el('market-drawer').classList.remove('hidden');
    }

    const upgNames = ['Solar Panels', 'Battery Bank', 'ASIC Miner Rig', 'Cargo Rack'];
    for (let sys = 0; sys < 4; sys++) {
      const tier = h[39 + sys] | 0;
      const btn = this.el<HTMLButtonElement>(`van-upg-${sys}`);
      if (tier >= 4) {
        this.el(`van-upg-lbl-${sys}`).textContent = `${upgNames[sys]} (MAX)`;
        this.el(`van-upg-cost-${sys}`).textContent = 'T4';
        btn.disabled = true;
      } else {
        const cost = VAN_UPGRADE_COSTS[tier];
        this.el(`van-upg-lbl-${sys}`).textContent = `${upgNames[sys]} T${tier}→T${tier + 1}`;
        this.el(`van-upg-cost-${sys}`).textContent = `${cost} ₿`;
        btn.disabled = h[6] < cost;
      }
    }

    // State Modals
    if (gState !== this.lastState) {
      this.lastState = gState;
      this.el('packup-modal').classList.toggle('hidden', gState !== GS_PACKUP);
      this.el('roadtrip-overlay').classList.toggle('hidden', gState !== GS_ROADTRIP);
      this.el('dilemma-modal').classList.toggle('hidden', gState !== GS_DILEMMA);
      if (gState === GS_PACKUP) this.renderPackUpModal();
      if (gState === GS_DILEMMA) this.renderDilemmaModal();
    }

    if (gState === GS_ROADTRIP) {
      const from = MAP_SPECS[this.bridge.world.pendingDilemmaIdx];
      const to = MAP_SPECS[this.bridge.world.pendingDilemmaIdx + 1];
      this.el('rt-title').textContent = `I-15 → ${to.name.toUpperCase()}...`;
      this.el('rt-odo').textContent = `${Math.round(h[24])} km to LA (from ${from.odometerKm} km)`;
      const rtMap = document.getElementById('rt-route-map');
      if (rtMap) {
        rtMap.innerHTML = renderUsRouteMapSvg({
          activeMapIdx: from.index,
          compact: true,
          roadTripProgress: { fromIdx: from.index, toIdx: to.index, t: h[1] },
        });
      }
    }

    if ((gState === GS_VICTORY || gState === GS_DEFEAT) && !this.endScoreEmitted) {
      this.endScoreEmitted = true;
      const summary = JSON.parse(this.bridge.getScoreSummaryJson()) as CampaignScoreSummary;
      this.el('end-badge').textContent = summary.victory ? `VICTORY • GRADE ${summary.grade}` : 'CONVOY BREACHED';
      this.el('end-title').textContent = summary.victory ? 'LOS ANGELES SAFE CITY REACHED!' : 'VAN DESTROYED';
      this.el('end-stats').innerHTML = `
        <div>Score: <strong>${summary.score}</strong></div>
        <div>Map Reached: <strong>${summary.mapReached}/10 (${summary.odometerKm} km)</strong></div>
        <div>Total BTC Mined: <strong>${summary.totalBtcMined} ₿</strong></div>
        <div>Solar Harvested: <strong>${summary.totalKwhHarvested} kWh</strong></div>
        <div>Zombies Defeated: <strong>${summary.totalKills}</strong></div>
        <div>Zero-Brownout Bonus: <strong>${summary.zeroBrownoutBonus ? 'YES (+1000)' : 'NO'}</strong></div>
      `;
      this.el('end-modal').classList.remove('hidden');

      const rec = this.highScores.normal;
      if (summary.score > rec.bestScore) {
        rec.bestScore = summary.score;
        rec.bestLevel = summary.mapReached;
        rec.bestKills = Math.max(rec.bestKills, summary.totalKills);
        void this.auth.syncHighScores('normal', rec, this.highScores);
      }
      if (summary.victory) window.onCampaignComplete?.(summary);
    }
  }
}
