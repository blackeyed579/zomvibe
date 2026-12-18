import { SoundFX } from '../audio/SoundFX';
import { AuthService, UserProfile } from '../services/AuthService';
import {
  BUILD_CATALOG,
  COMMANDER_PERKS,
  CommanderPerk,
  DifficultyMode,
  GameState,
  ScenarioConfig,
  TURRET_BRANCH_INFO,
} from '../state/GameState';
import { TILE_SIZE } from '../topdown/MapData';
import { TopDownEngine, isTurretKind } from '../topdown/TopDownEngine';

export class HudController {
  private state: GameState;
  private engine: TopDownEngine;
  private sfx: SoundFX;
  private auth: AuthService;

  private authMode: 'login' | 'register' = 'login';
  private lastLogId = 0;
  private lastFps = -1;
  private perkRendered = false;
  private bannerTimer: number | null = null;
  private lastSectorShown = 1;

  constructor(state: GameState, engine: TopDownEngine, sfx: SoundFX, auth: AuthService) {
    this.state = state;
    this.engine = engine;
    this.sfx = sfx;
    this.auth = auth;

    this.state.onHighScoreChanged = (diff, rec, board) => {
      void this.auth.syncHighScores(diff, rec, board);
    };

    this.buildCatalogButtons();
    this.bindEvents();
    this.bindAuthEvents();
    this.sfx.setVolume(this.state.sfxVolume);
    void this.initAuthUI();
  }

  private el<T extends HTMLElement>(id: string): T {
    return document.getElementById(id) as T;
  }

  private buildCatalogButtons(): void {
    const grid = this.el('build-grid');
    grid.innerHTML = '';
    for (const item of BUILD_CATALOG) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = `build-btn-${item.id}`;
      btn.className = 'build-btn';
      btn.title = `${item.label} [${item.hotkey}] — ${item.desc} (₿${item.cost.toFixed(3)})`;
      btn.innerHTML = `
        <span class="b-hk">${item.hotkey}</span>
        <span class="b-dot" style="background:${item.color}"></span>
        <span class="b-name">${item.shortLabel}</span>
        <span class="b-cost">₿${item.cost.toFixed(3)}</span>
      `;
      btn.addEventListener('click', () => {
        if (item.instantDrop) {
          this.engine.requestBuild(0, 0, 'ammo_drop');
          this.forceUpdate();
          return;
        }
        if (this.state.selectedBuild === item.id) {
          this.state.selectedBuild = null;
        } else {
          this.state.selectedBuild = item.id;
          this.state.selectedStructureId = null;
          this.el('build-hotbar').classList.remove('mobile-open');
        }
        this.forceUpdate();
      });
      grid.appendChild(btn);
    }
  }

  private bindEvents(): void {
    // Quick Launch Wave
    this.el('hud-quick-launch').addEventListener('click', () => {
      if (this.state.phase === 'prep' && !this.state.isPaused) {
        this.state.btcBalance += 0.008;
        this.state.totalBtcMined += 0.008;
        this.state.addScore(150);
        this.engine.startWave();
        this.forceUpdate();
      }
    });

    // Cancel build
    this.el('btn-cancel-build').addEventListener('click', () => {
      this.state.selectedBuild = null;
      this.forceUpdate();
    });

    // ASIC Throttle
    this.el<HTMLInputElement>('miner-throttle').addEventListener('input', (e) => {
      this.state.minerThrottle = Number((e.target as HTMLInputElement).value) / 100;
      this.forceUpdate();
    });

    // Speed & Zoom Controls
    this.el('btn-speed-toggle').addEventListener('click', () => this.toggleSpeed());
    this.el('btn-zoom-out').addEventListener('click', () => this.adjustZoom(-0.14));
    this.el('btn-zoom-in').addEventListener('click', () => this.adjustZoom(0.14));
    this.el('btn-cam-overview').addEventListener('click', () => this.toggleOverview());

    // Weapon Selection / Unlock
    this.el('wep-rifle').addEventListener('click', () => {
      this.engine.unlockOrSelectWeapon('rifle');
      this.forceUpdate();
    });
    this.el('wep-shotgun').addEventListener('click', () => {
      this.engine.unlockOrSelectWeapon('shotgun');
      this.forceUpdate();
    });
    this.el('wep-plasma').addEventListener('click', () => {
      this.engine.unlockOrSelectWeapon('plasma');
      this.forceUpdate();
    });

    // Tactical Buttons
    this.el('btn-dash').addEventListener('click', () => {
      this.engine.triggerDash(0, 0);
      this.forceUpdate();
    });
    this.el('btn-emp').addEventListener('click', () => {
      this.engine.triggerEmp();
      this.forceUpdate();
    });
    this.el('btn-orbital').addEventListener('click', () => {
      this.engine.triggerOrbital();
      this.forceUpdate();
    });

    // Mobile Build Drawer & Quick Place
    this.el('mob-btn-build').addEventListener('click', () => {
      this.el('build-hotbar').classList.toggle('mobile-open');
    });
    this.el('mob-btn-dash').addEventListener('click', () => this.engine.triggerDash(0, 0));
    this.el('mob-btn-place').addEventListener('click', () => {
      if (!this.state.selectedBuild) return;
      const gx = this.engine.player.x + Math.cos(this.engine.player.aimAngle) * 76;
      const gy = this.engine.player.y + Math.sin(this.engine.player.aimAngle) * 76;
      const col = Math.floor(gx / TILE_SIZE);
      const row = Math.floor(gy / TILE_SIZE);
      if (this.engine.requestBuild(col, row, this.state.selectedBuild)) {
        this.forceUpdate();
      }
    });

    // Structure Inspector Controls
    this.el('btn-si-close').addEventListener('click', () => {
      this.state.selectedStructureId = null;
      this.forceUpdate();
    });
    this.el('btn-si-repair').addEventListener('click', () => {
      if (this.state.selectedStructureId !== null) {
        this.engine.repairStructure(this.state.selectedStructureId);
        this.forceUpdate();
      }
    });
    this.el('btn-si-upgrade').addEventListener('click', () => {
      if (this.state.selectedStructureId !== null) {
        this.engine.upgradeStructure(this.state.selectedStructureId);
        this.forceUpdate();
      }
    });
    this.el('btn-si-branch-a').addEventListener('click', () => {
      if (this.state.selectedStructureId !== null) {
        this.engine.upgradeStructure(this.state.selectedStructureId, 'A');
        this.forceUpdate();
      }
    });
    this.el('btn-si-branch-b').addEventListener('click', () => {
      if (this.state.selectedStructureId !== null) {
        this.engine.upgradeStructure(this.state.selectedStructureId, 'B');
        this.forceUpdate();
      }
    });
    this.el('btn-si-sell').addEventListener('click', () => {
      if (this.state.selectedStructureId !== null) {
        this.engine.sellStructure(this.state.selectedStructureId);
        this.forceUpdate();
      }
    });

    // Pause Menu Controls
    this.el('btn-open-menu').addEventListener('click', () => this.togglePauseMenu());
    this.el('btn-menu-resume').addEventListener('click', () => this.setPaused(false));
    this.el('btn-menu-restart').addEventListener('click', () => this.restartGame());
    this.el('btn-restart').addEventListener('click', () => this.restartGame());
    this.el('btn-menu-logout').addEventListener('click', () => {
      this.state.saveHighScores(true);
      this.auth.logout();
      this.el('pause-menu-modal').classList.add('hidden');
      this.state.isPaused = true;
      this.showAuthFormMode();
      this.el('auth-overlay').classList.remove('hidden');
    });

    // Difficulty Switcher
    const diffBtns = document.querySelectorAll<HTMLButtonElement>('.diff-btn');
    diffBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = (btn.dataset.diff as DifficultyMode) || 'normal';
        this.state.difficulty = mode;
        diffBtns.forEach((b) => b.classList.toggle('active', b.dataset.diff === mode));
        this.renderPauseMenuContent();
        this.forceUpdate();
      });
    });

    // SFX Volume Slider
    this.el<HTMLInputElement>('menu-sfx-volume').addEventListener('input', (e) => {
      const pct = Number((e.target as HTMLInputElement).value);
      this.state.sfxVolume = pct / 100;
      this.sfx.setVolume(this.state.sfxVolume);
      this.el('menu-sfx-val').textContent = `${pct}%`;
    });

    // Sector Quick-Jump Buttons
    document.querySelectorAll<HTMLButtonElement>('.sector-jump-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sector = Number(btn.dataset.jumpSector) || 1;
        this.engine.jumpToSector(sector);
        this.lastSectorShown = sector;
        this.setPaused(false);
        this.showSectorBanner(this.state.getScenario());
        this.forceUpdate();
      });
    });
  }

  public toggleSpeed(): void {
    this.state.gameSpeed = this.state.gameSpeed === 1 ? 2 : 1;
    this.el('speed-toggle-label').textContent = `${this.state.gameSpeed}×`;
    this.el('btn-speed-toggle').classList.toggle('active', this.state.gameSpeed === 2);
  }

  public adjustZoom(delta: number): void {
    this.state.isOverviewZoom = false;
    this.state.zoomLevel = Math.max(0.45, Math.min(1.25, this.state.zoomLevel + delta));
    this.el('btn-cam-overview').classList.remove('active');
    this.el('btn-cam-overview').textContent = 'MAP';
  }

  public toggleOverview(): void {
    this.state.isOverviewZoom = !this.state.isOverviewZoom;
    const btn = this.el('btn-cam-overview');
    btn.classList.toggle('active', this.state.isOverviewZoom);
    btn.textContent = this.state.isOverviewZoom ? 'ZOOM' : 'MAP';
  }

  public togglePauseMenu(): void {
    if (this.state.pendingPerkChoice || this.state.phase === 'gameover') return;
    this.setPaused(!this.state.isPaused);
  }

  private setPaused(paused: boolean): void {
    this.state.isPaused = paused;
    this.state.saveHighScores(true);
    const modal = this.el('pause-menu-modal');
    if (paused) {
      this.renderPauseMenuContent();
      modal.classList.remove('hidden');
      this.el('btn-open-menu').textContent = '▶ RESUME';
    } else {
      modal.classList.add('hidden');
      this.el('btn-open-menu').textContent = '⏸ MENU';
    }
    this.forceUpdate();
  }

  private restartGame(): void {
    this.state.saveHighScores(true);
    this.engine.resetRun();
    this.lastSectorShown = 1;
    this.perkRendered = false;
    this.el('modal-overlay').classList.add('hidden');
    this.el('pause-menu-modal').classList.add('hidden');
    this.el('perk-modal').classList.add('hidden');
    this.state.isPaused = false;
    this.el('btn-open-menu').textContent = '⏸ MENU';
    this.forceUpdate();
  }

  public showSectorBanner(scen: ScenarioConfig): void {
    const banner = this.el('sector-banner');
    this.el('sector-banner-badge').textContent = scen.badge;
    this.el('sector-banner-title').textContent = scen.title;
    this.el('sector-banner-sub').textContent = scen.subtitle;
    banner.classList.remove('hidden');
    if (this.bannerTimer !== null) window.clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => {
      banner.classList.add('hidden');
      this.bannerTimer = null;
    }, 3800);
  }

  // --- AUTH & LEADERBOARD ---
  private bindAuthEvents(): void {
    const tabLogin = this.el('tab-login');
    const tabRegister = this.el('tab-register');
    const submitBtn = this.el('btn-auth-submit');

    const switchMode = (mode: 'login' | 'register') => {
      this.authMode = mode;
      tabLogin.classList.toggle('active', mode === 'login');
      tabRegister.classList.toggle('active', mode === 'register');
      submitBtn.textContent = mode === 'login' ? 'SIGN IN & PLAY' : 'CREATE ACCOUNT & PLAY';
      this.el('auth-error').classList.add('hidden');
    };
    tabLogin.addEventListener('click', () => switchMode('login'));
    tabRegister.addEventListener('click', () => switchMode('register'));

    this.el<HTMLFormElement>('auth-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const username = this.el<HTMLInputElement>('auth-username').value;
      const password = this.el<HTMLInputElement>('auth-password').value;
      const errEl = this.el('auth-error');
      errEl.classList.add('hidden');
      submitBtn.setAttribute('disabled', 'true');
      const res =
        this.authMode === 'login'
          ? await this.auth.login(username, password)
          : await this.auth.register(username, password);
      submitBtn.removeAttribute('disabled');
      if (!res.ok || !res.user) {
        errEl.textContent = res.error || 'Authentication failed';
        errEl.classList.remove('hidden');
        return;
      }
      this.enterGameWithUser(res.user);
    });

    this.el('btn-play-guest').addEventListener('click', () => {
      this.enterGameWithUser(this.auth.loginAsGuest());
    });
    this.el('btn-auth-play-now').addEventListener('click', () => {
      if (this.auth.currentUser) this.enterGameWithUser(this.auth.currentUser);
    });
    this.el('btn-auth-switch').addEventListener('click', () => {
      this.auth.logout();
      this.showAuthFormMode();
    });
  }

  private async initAuthUI(): Promise<void> {
    const existing = await this.auth.init();
    this.el('auth-storage-note').textContent = this.auth.backendAvailable
      ? 'Connected to zomvibe.com cloud leaderboard.'
      : 'Local offline mode active.';
    if (existing && !existing.isGuest) {
      this.el('auth-welcome-name').textContent = `Welcome back, ${existing.username}!`;
      const norm = existing.highScores.normal;
      this.el('auth-welcome-stats').textContent = `Best: ${norm.bestScore.toLocaleString()} pts (Lv.${norm.bestLevel})`;
      this.el('auth-form-container').classList.add('hidden');
      this.el('auth-welcome-back').classList.remove('hidden');
    } else {
      this.showAuthFormMode();
    }
  }

  private showAuthFormMode(): void {
    this.el('auth-welcome-back').classList.add('hidden');
    this.el('auth-form-container').classList.remove('hidden');
  }

  private enterGameWithUser(user: UserProfile): void {
    this.sfx.unlock();
    this.state.loadUserProfile(user.username, user.isGuest, user.highScores);
    this.el('auth-overlay').classList.add('hidden');
    this.state.isPaused = false;
    this.showSectorBanner(this.state.getScenario());
    this.forceUpdate();
  }

  private renderPauseMenuContent(): void {
    const s = this.state;
    const currLvl = s.getCurrentLevel();
    const rInLvl = s.getRoundInLevel();
    this.el('menu-level-subtitle').textContent = s.getLevelTitle();
    this.el('menu-curr-level').textContent = `Lv.${currLvl}`;
    this.el('menu-curr-round').textContent = `R${rInLvl}/3`;
    this.el('menu-curr-score').textContent = Math.floor(s.score).toLocaleString();
    this.el('menu-curr-kills').textContent = String(s.zombiesKilled);
    this.el('menu-account-badge').textContent = s.isGuest ? 'Guest' : s.currentUsername;

    const activeSec = s.getScenario().sectorNumber;
    document.querySelectorAll<HTMLButtonElement>('.sector-jump-btn').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.jumpSector) === activeSec);
    });

    const modes: { key: DifficultyMode; label: string }[] = [
      { key: 'normal', label: 'NORMAL' },
      { key: 'hard', label: 'HARD' },
      { key: 'ultrahard', label: 'ULTRA HARD' },
    ];
    this.el('menu-highscore-tbody').innerHTML = modes
      .map((m) => {
        const rec = s.highScores[m.key];
        return `<tr><td>${m.label}</td><td style="color:#fbbf24;font-weight:800;">${rec.bestScore.toLocaleString()}</td><td>Lv.${rec.bestLevel}</td><td>R${rec.bestRound}</td><td>${rec.bestKills}</td></tr>`;
      })
      .join('');

    void this.auth.getLeaderboard(s.difficulty).then((entries) => {
      this.el('menu-leaderboard-tbody').innerHTML =
        entries.length === 0
          ? '<tr><td colspan="5" style="color:#94a3b8;">No signed-in scores yet.</td></tr>'
          : entries
              .map(
                (e, i) =>
                  `<tr><td>#${i + 1}</td><td>${e.username}</td><td style="color:#fbbf24;">${e.bestScore.toLocaleString()}</td><td>Lv.${e.bestLevel} R${e.bestRound}</td><td>${e.bestKills}</td></tr>`
              )
              .join('');
    });
  }

  private renderPerkModal(): void {
    const grid = this.el('perk-cards-grid');
    const pool = [...COMMANDER_PERKS].sort(() => Math.random() - 0.5).slice(0, 3);
    grid.innerHTML = '';
    for (const perk of pool) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'perk-card';
      card.innerHTML = `
        <div class="perk-card-icon">${perk.icon}</div>
        <div class="perk-card-title">${perk.title}</div>
        <div class="perk-card-desc">${perk.desc}</div>
      `;
      card.addEventListener('click', () => {
        this.state.applyPerk(perk.id);
        this.state.isPaused = false;
        this.el('perk-modal').classList.add('hidden');
        this.perkRendered = false;
        this.forceUpdate();
      });
      grid.appendChild(card);
    }
    this.state.isPaused = true;
    this.el('perk-modal').classList.remove('hidden');
    this.perkRendered = true;
  }

  private pushToast(text: string, cat: string): void {
    const feed = this.el('toast-feed');
    const div = document.createElement('div');
    div.className = `toast-pill ${cat}`;
    div.textContent = text;
    feed.appendChild(div);
    while (feed.children.length > 3) feed.firstElementChild?.remove();
    window.setTimeout(() => div.classList.add('fading'), 3400);
    window.setTimeout(() => div.remove(), 3800);
  }

  private syncStructureInspector(): void {
    const panel = this.el('structure-inspector');
    const id = this.state.selectedStructureId;
    const st = id !== null && !this.state.isPaused ? this.engine.structures.find((x) => x.id === id) : null;
    if (!st) {
      panel.classList.add('hidden');
      return;
    }

    panel.classList.remove('hidden');
    const item = this.state.getBuildItem(st.kind);
    this.el('si-title').textContent = item.label.toUpperCase();
    this.el('si-tier-badge').textContent =
      st.tier >= 3 && st.branch !== 'none' ? `MK 3 (${st.branch})` : `MK ${st.tier}`;
    this.el('si-hp-text').textContent = `${Math.ceil(st.hp)} / ${st.maxHp} HP`;

    const repairBtn = this.el<HTMLButtonElement>('btn-si-repair');
    repairBtn.disabled = st.hp >= st.maxHp || this.state.btcBalance < 0.002;

    const upBtn = this.el<HTMLButtonElement>('btn-si-upgrade');
    const branchesEl = this.el('si-branches');
    const descEl = this.el('si-desc');

    if (isTurretKind(st.kind)) {
      const info = TURRET_BRANCH_INFO[st.kind];
      if (st.tier === 1) {
        descEl.textContent = 'Upgrade to Mk 2 to unlock specialization';
        upBtn.classList.remove('hidden');
        upBtn.disabled = this.state.btcBalance < 0.032;
        this.el('si-upgrade-cost').textContent = '₿0.0320';
        branchesEl.classList.add('hidden');
      } else if (st.tier === 2) {
        descEl.textContent = 'Choose Mk 3 Evolution (₿0.0550):';
        upBtn.classList.add('hidden');
        branchesEl.classList.remove('hidden');
        this.el<HTMLButtonElement>('btn-si-branch-a').disabled = this.state.btcBalance < 0.055;
        this.el<HTMLButtonElement>('btn-si-branch-b').disabled = this.state.btcBalance < 0.055;
        this.el('si-br-a-name').textContent = info.A.name;
        this.el('si-br-a-desc').textContent = info.A.desc;
        this.el('si-br-b-name').textContent = info.B.name;
        this.el('si-br-b-desc').textContent = info.B.desc;
      } else {
        const chosen = st.branch === 'B' ? info.B : info.A;
        descEl.textContent = `MAXED: ${chosen.name} — ${chosen.desc}`;
        upBtn.classList.add('hidden');
        branchesEl.classList.add('hidden');
      }
    } else {
      descEl.textContent = item.desc;
      upBtn.classList.add('hidden');
      branchesEl.classList.add('hidden');
    }

    this.el('si-sell-amt').textContent = `+₿${(st.totalSpent * 0.7).toFixed(4)}`;
  }

  public forceUpdate(): void {
    this.update();
  }

  public update(): void {
    const s = this.state;
    const currLvl = s.getCurrentLevel();
    const rInLvl = s.getRoundInLevel();
    const scen = s.getScenario();

    if (scen.sectorNumber !== this.lastSectorShown && !s.isPaused) {
      this.lastSectorShown = scen.sectorNumber;
      this.showSectorBanner(scen);
    }

    const waveBadge = this.el('hud-wave-badge');
    waveBadge.textContent = `LV.${currLvl} • R${rInLvl}/3`;
    waveBadge.classList.toggle('combat', s.phase === 'combat');
    this.el('hud-score').textContent = Math.floor(s.score).toLocaleString();
    this.el('hud-core-hp').textContent = `${Math.ceil(s.coreHp)}/${s.coreMaxHp}`;
    this.el('hud-core-bar').style.width = `${Math.max(0, (s.coreHp / s.coreMaxHp) * 100)}%`;

    this.el('hud-time-icon').textContent = s.phase === 'prep' ? '☀️' : '🌙';
    this.el('hud-time-label').textContent =
      s.phase === 'prep' ? `DAY` : `NIGHT • ${s.zombiesRemaining}`;

    const netEl = this.el('hud-net-kw');
    netEl.textContent = `${s.netKw >= 0 ? '+' : ''}${s.netKw.toFixed(1)} kW`;
    netEl.className = `kw-val ${s.netKw >= 0 ? 'positive' : 'negative'}`;
    this.el('hud-battery-kwh').textContent = s.batteryKwh.toFixed(1);
    this.el('hud-battery-bar').style.width = `${Math.max(0, (s.batteryKwh / s.batteryMaxKwh) * 100)}%`;

    this.el('hud-btc-balance').textContent = s.btcBalance.toFixed(4);
    this.el('hud-hashrate').textContent = `${s.effectiveHashrateTHs} TH/s`;
    this.el('hud-ammo-count').textContent = String(s.ammo);

    if (s.fps !== this.lastFps) {
      this.lastFps = s.fps;
      this.el('hud-fps').textContent = `${s.fps} FPS`;
    }

    // Center Banners
    const ql = this.el('hud-quick-launch');
    if (s.phase === 'prep' && !s.isPaused) {
      const nextCount = s.getWaveZombieCount(s.round);
      ql.textContent = `☀️ NIGHT IN ${Math.ceil(s.prepTimer)}s • ${nextCount} ZOMBIES — 🚨 LAUNCH (+₿0.0080)`;
      ql.classList.remove('hidden');
    } else {
      ql.classList.add('hidden');
    }

    const bossBar = this.el('hud-boss-bar');
    if (s.activeBoss) {
      bossBar.classList.remove('hidden');
      this.el('boss-name').textContent = `👑 ${s.activeBoss.name}`;
      const ph = this.el('boss-phase-badge');
      ph.textContent = s.activeBoss.phase >= 2 ? 'PHASE 2 • ENRAGED' : 'PHASE 1';
      ph.classList.toggle('enraged', s.activeBoss.phase >= 2);
      this.el('boss-hp-fill').style.width = `${Math.max(0, (s.activeBoss.hp / s.activeBoss.maxHp) * 100)}%`;
      this.el('boss-hp-text').textContent = `${Math.ceil(s.activeBoss.hp)} / ${Math.ceil(s.activeBoss.maxHp)}`;
    } else {
      bossBar.classList.add('hidden');
    }

    const ev = this.el('hud-event-pill');
    if (s.activeEvent !== 'none') {
      ev.textContent = s.getWaveEventLabel();
      ev.classList.remove('hidden');
    } else {
      ev.classList.add('hidden');
    }

    const combo = this.el('hud-combo-badge');
    if (s.comboCount >= 4) {
      combo.textContent = `🔥 ${s.comboCount}x STREAK`;
      combo.classList.remove('hidden');
    } else {
      combo.classList.add('hidden');
    }

    const alertEl = this.el('alert-banner');
    if (s.isBlackout) {
      alertEl.textContent = '🚨 GRID BLACKOUT (0 kWh) — TURRET SPOTLIGHTS & ASICS OFFLINE!';
      alertEl.classList.remove('hidden');
    } else if (s.ammo <= 0) {
      alertEl.textContent = '🚨 OUT OF AMMO — PRESS [0] FOR DRONE AMMO DROP OR USE PLASMA!';
      alertEl.classList.remove('hidden');
    } else {
      alertEl.classList.add('hidden');
    }

    // Commander Panel
    this.el('hud-player-hp').textContent = s.playerRespawnTimer > 0 ? `${Math.ceil(s.playerRespawnTimer)}s` : String(Math.ceil(s.playerHp));
    this.el('hud-player-hp-bar').style.width = `${Math.max(0, (s.playerHp / s.playerMaxHp) * 100)}%`;
    this.el('hud-player-shd').textContent = String(Math.ceil(s.playerShield));
    this.el('hud-player-shd-bar').style.width = `${Math.max(0, (s.playerShield / s.playerMaxShield) * 100)}%`;

    this.el('wep-rifle').classList.toggle('active', s.activeWeapon === 'rifle');
    this.el('wep-shotgun').classList.toggle('active', s.activeWeapon === 'shotgun');
    this.el('wep-plasma').classList.toggle('active', s.activeWeapon === 'plasma');
    this.el('wep-shotgun-sub').textContent = s.unlockedWeapons.has('shotgun') ? 'OWNED' : '₿0.045';
    this.el('wep-plasma-sub').textContent = s.unlockedWeapons.has('plasma') ? 'kWh' : '₿0.075';

    const dashBtn = this.el<HTMLButtonElement>('btn-dash');
    dashBtn.disabled = s.dashCooldown > 0.05 || s.isPaused;
    this.el('cd-dash').textContent = s.dashCooldown > 0.05 ? `${s.dashCooldown.toFixed(1)}s` : 'SPACE';

    const empBtn = this.el<HTMLButtonElement>('btn-emp');
    empBtn.disabled = s.empCooldown > 0.05 || s.batteryKwh < 6 || s.isBlackout || s.isPaused;
    this.el('cd-emp').textContent = s.empCooldown > 0.05 ? `${Math.ceil(s.empCooldown)}s` : '6kWh';

    const orbBtn = this.el<HTMLButtonElement>('btn-orbital');
    orbBtn.disabled = s.orbitalCooldown > 0.05 || s.btcBalance < 0.028 || s.batteryKwh < 10 || s.isBlackout || s.isPaused;
    this.el('cd-orbital').textContent = s.orbitalCooldown > 0.05 ? `${Math.ceil(s.orbitalCooldown)}s` : '₿.028';

    // Build Hotbar Affordability & Active Selection
    for (const item of BUILD_CATALOG) {
      const btn = this.el<HTMLButtonElement>(`build-btn-${item.id}`);
      btn.disabled = s.btcBalance < item.cost || s.isPaused;
      btn.classList.toggle('selected', s.selectedBuild === item.id);
    }
    this.el('btn-cancel-build').classList.toggle('hidden', s.selectedBuild === null);
    this.el('mob-btn-place').classList.toggle('hidden', s.selectedBuild === null || s.selectedBuild === 'ammo_drop');

    this.syncStructureInspector();

    // Logs -> Toasts
    for (const l of s.logs) {
      if (l.id > this.lastLogId) {
        this.pushToast(l.text, l.category);
        this.lastLogId = l.id;
      }
    }

    if (s.pendingPerkChoice && !this.perkRendered && s.phase !== 'gameover') {
      this.renderPerkModal();
    }

    if (s.phase === 'gameover') {
      s.saveHighScores(true);
      const modal = this.el('modal-overlay');
      if (modal.classList.contains('hidden')) {
        modal.classList.remove('hidden');
        this.el('modal-stats').innerHTML = `
          <div>Score: <strong>${Math.floor(s.score).toLocaleString()}</strong></div>
          <div>Reached: <strong>Level ${currLvl} • Round ${rInLvl}/3</strong></div>
          <div>Zombies Killed: <strong>${s.zombiesKilled}</strong></div>
          <div>Total BTC Mined: <strong>₿${s.totalBtcMined.toFixed(4)}</strong></div>
        `;
      }
    }
  }
}
