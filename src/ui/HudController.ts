import {
  COMMANDER_PERKS,
  CommanderPerk,
  DifficultyMode,
  DropItemType,
  FiringDoctrine,
  GameState,
  LEVEL_NAMES,
  ScenarioConfig,
  TURRET_BRANCH_INFO,
  TurretSlot,
} from '../state/GameState';
import { DroneSystem } from '../world/DroneSystem';
import { ZombieSystem } from '../world/ZombieSystem';
import { SceneManager } from '../world/SceneManager';
import { SoundFX } from '../audio/SoundFX';
import { AuthService, UserProfile } from '../services/AuthService';

export interface AbilityHandlers {
  napalm: () => void;
  emp: () => void;
  overclock: () => void;
  weld: () => void;
  orbital: () => void;
}

type AbilityKey = keyof AbilityHandlers;

export class HudController {
  private state: GameState;
  private droneSystem: DroneSystem;
  private zombieSystem: ZombieSystem;
  private sceneManager: SceneManager;
  private sfx: SoundFX;
  private auth: AuthService;

  private lastLogVersion = 0;
  private lastComboCount = 0;
  private lastPhase: GameState['phase'] = 'prep';
  private manualShopOverrideInCombat = false;
  private authMode: 'login' | 'register' = 'login';
  private abilityHandlers: AbilityHandlers | null = null;
  private perkModalRendered = false;
  private lastShopInteractionMs = 0;
  private lastSyncedSpeed: 1 | 2 | null = null;
  private lastSyncedFps = -1;
  private lastSyncedFrameMs = -1;
  private pendingDiffConfirm: { mode: DifficultyMode; expiresAt: number } | null = null;
  private sectorBannerTimer: number | null = null;

  constructor(
    state: GameState,
    droneSystem: DroneSystem,
    zombieSystem: ZombieSystem,
    sceneManager: SceneManager,
    sfx: SoundFX,
    auth: AuthService
  ) {
    this.state = state;
    this.droneSystem = droneSystem;
    this.zombieSystem = zombieSystem;
    this.sceneManager = sceneManager;
    this.sfx = sfx;
    this.auth = auth;

    this.state.onHighScoreChanged = (difficulty, rec, board) => {
      void this.auth.syncHighScores(difficulty, rec, board);
    };

    this.bindEvents();
    this.bindAuthEvents();
    (this.sfx as { setVolume?: (v: number) => void }).setVolume?.(this.state.sfxVolume);
    this.syncSpeedUI();
    void this.initAuthUI();
  }

  /** Register active tactical ability callbacks from main game loop */
  public setAbilityHandlers(handlers: AbilityHandlers): void {
    this.abilityHandlers = handlers;
  }

  private el<T extends HTMLElement>(id: string): T {
    return document.getElementById(id) as T;
  }

  private isShopMobileViewport(): boolean {
    return window.innerWidth <= 820;
  }

  private toggleShop(forceOpen?: boolean): void {
    const shopEl = this.el('drone-shop');
    if (this.isShopMobileViewport()) {
      const mobShopBtn = this.el('mob-btn-shop');
      const mobGridPopover = this.el('mobile-grid-popover');
      const mobGridBtn = this.el('mob-btn-grid');
      const willOpen =
        typeof forceOpen === 'boolean' ? forceOpen : !shopEl.classList.contains('mobile-open');
      mobGridPopover.classList.add('hidden');
      mobGridBtn.classList.remove('active');
      shopEl.classList.toggle('mobile-open', willOpen);
      mobShopBtn.classList.toggle('active', willOpen);
      return;
    }

    const willOpen =
      typeof forceOpen === 'boolean' ? forceOpen : shopEl.classList.contains('collapsed');
    shopEl.classList.toggle('collapsed', !willOpen);
    if (this.state.phase === 'combat') {
      this.manualShopOverrideInCombat = willOpen;
    }
    this.el('btn-toggle-shop').classList.toggle('open', willOpen);
    this.forceUpdate();
  }

  private triggerAbility(key: AbilityKey): void {
    const s = this.state;
    if (s.isPaused || s.phase === 'gameover') return;

    const canExecute =
      (key === 'napalm' && s.napalmCooldown <= 0.05 && s.btcBalance >= 0.010) ||
      (key === 'emp' && s.empCooldown <= 0.05 && s.batteryKwh >= 6 && !s.isBlackout) ||
      (key === 'overclock' &&
        s.overclockCooldown <= 0.05 &&
        s.batteryKwh >= 5 &&
        !s.isBlackout) ||
      (key === 'weld' &&
        s.weldCooldown <= 0.05 &&
        s.btcBalance >= 0.015 &&
        s.bunkerHp < s.bunkerMaxHp) ||
      (key === 'orbital' &&
        s.orbitalCooldown <= 0.05 &&
        s.btcBalance >= 0.028 &&
        s.batteryKwh >= 10 &&
        !s.isBlackout);

    if (!canExecute) return;
    this.abilityHandlers?.[key]();
    this.forceUpdate();
  }

  private bindEvents(): void {
    const shopDrawer = this.el('drone-shop');
    shopDrawer.addEventListener('pointerdown', () => {
      this.lastShopInteractionMs = performance.now();
    });

    // ASIC Miner Power Throttle Sliders (Drawer + Mobile Popover synced)
    const syncThrottle = (pct: number) => {
      this.state.minerThrottle = pct / 100;
      this.state.autoEcoActive = false;
      this.state.preAutoEcoThrottle = null;
      this.el<HTMLInputElement>('miner-throttle').value = String(pct);
      this.el('miner-throttle-val').textContent = `${pct}%`;
      this.el<HTMLInputElement>('mob-miner-throttle').value = String(pct);
      this.el('mob-miner-throttle-val').textContent = `${pct}%`;
      this.el('mob-grid-sub').textContent = `${pct}% ASIC`;
      this.forceUpdate();
    };

    this.el<HTMLInputElement>('miner-throttle').addEventListener('input', (e) => {
      syncThrottle(Number((e.target as HTMLInputElement).value));
    });
    this.el<HTMLInputElement>('mob-miner-throttle').addEventListener('input', (e) => {
      syncThrottle(Number((e.target as HTMLInputElement).value));
    });

    // AI Firing Doctrine Buttons (Drawer + Mobile Popover synced)
    const docBtns = document.querySelectorAll<HTMLButtonElement>('.doc-btn');
    docBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const chosen = (btn.dataset.doctrine as FiringDoctrine) || 'balanced';
        docBtns.forEach((b) => b.classList.toggle('active', b.dataset.doctrine === chosen));
        this.state.doctrine = chosen;
        this.state.addLog(
          `🤖 AI Turret Doctrine set to ${this.state.doctrine.toUpperCase()}.`,
          'info'
        );
        this.forceUpdate();
      });
    });

    // Difficulty Mode Buttons (Top Bar + Mobile Popover synced, guarded mid-run)
    const diffBtns = document.querySelectorAll<HTMLButtonElement>('.diff-btn');
    diffBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const chosen = (btn.dataset.diff as DifficultyMode) || 'normal';
        if (chosen === this.state.difficulty) return;

        const nowMs = performance.now();
        const midRun = this.state.round > 1 || this.state.zombiesKilled > 0;
        if (
          midRun &&
          (!this.pendingDiffConfirm ||
            this.pendingDiffConfirm.mode !== chosen ||
            nowMs > this.pendingDiffConfirm.expiresAt)
        ) {
          this.pendingDiffConfirm = { mode: chosen, expiresAt: nowMs + 4000 };
          const prevMode = this.state.difficulty;
          this.state.difficulty = chosen;
          const previewCount = this.state.getWaveZombieCount(this.state.round);
          this.state.difficulty = prevMode;
          this.pushToast(
            `⚠️ Mid-run switch to ${chosen.toUpperCase()} scales wave to ${previewCount} zombies — click ${chosen.toUpperCase()} again to confirm!`,
            'warn'
          );
          return;
        }

        this.pendingDiffConfirm = null;
        diffBtns.forEach((b) => b.classList.toggle('active', b.dataset.diff === chosen));
        this.state.difficulty = chosen;
        const nextCount = this.state.getWaveZombieCount(this.state.round);
        this.state.addLog(
          `${this.state.getDifficultyLabel()} Mode engaged — Round ${this.state.round} swarm: ${nextCount} zombies!`,
          'warn'
        );
        this.forceUpdate();
      });
    });

    // Drone Shop Buttons
    this.el('buy-ammo').addEventListener('click', () => this.orderDrop('ammo'));
    this.el('buy-turret').addEventListener('click', () => this.orderDrop('turret'));
    this.el('buy-turret-flame').addEventListener('click', () => this.orderDrop('turret_flame'));
    this.el('buy-turret-railgun').addEventListener('click', () => this.orderDrop('turret_railgun'));
    this.el('buy-turret-cryo').addEventListener('click', () => this.orderDrop('turret_cryo'));
    this.el('buy-mines').addEventListener('click', () => this.orderDrop('mines'));
    this.el('buy-laser-fence').addEventListener('click', () => this.orderDrop('laser_fence'));
    this.el('buy-rifle-upgrade').addEventListener('click', () => this.orderDrop('rifleUpgrade'));
    this.el('buy-solar').addEventListener('click', () => this.orderDrop('solar'));
    this.el('buy-battery').addEventListener('click', () => this.orderDrop('battery'));
    this.el('buy-miner').addEventListener('click', () => this.orderDrop('miner'));
    this.el('buy-repair').addEventListener('click', () => this.orderDrop('repair'));

    // Tactical Ability Hotbar Buttons
    this.el('btn-ability-napalm').addEventListener('click', () => this.triggerAbility('napalm'));
    this.el('btn-ability-emp').addEventListener('click', () => this.triggerAbility('emp'));
    this.el('btn-ability-overclock').addEventListener('click', () =>
      this.triggerAbility('overclock')
    );
    this.el('btn-ability-weld').addEventListener('click', () => this.triggerAbility('weld'));
    this.el('btn-ability-orbital').addEventListener('click', () => this.triggerAbility('orbital'));

    // Bastion Turret Upgrade / Evolution / Sell Inspector Controls
    this.el('btn-ti-close').addEventListener('click', () => {
      this.state.selectedTurretSlot = null;
      this.forceUpdate();
    });
    this.el('btn-ti-upgrade').addEventListener('click', () => {
      const slotIdx = this.state.selectedTurretSlot;
      if (slotIdx === null) return;
      const res = this.state.upgradeTurretSlot(slotIdx);
      if (res.ok) {
        this.sfx.playTurretEvolve();
        this.state.addLog(`⬆️ Bastion #${slotIdx + 1} upgraded to ${res.label}!`, 'drone');
        this.forceUpdate();
      }
    });
    this.el('btn-ti-branch-a').addEventListener('click', () => {
      const slotIdx = this.state.selectedTurretSlot;
      if (slotIdx === null) return;
      const res = this.state.upgradeTurretSlot(slotIdx, 'A');
      if (res.ok) {
        this.sfx.playTurretEvolve();
        this.state.addLog(`⚡ Bastion #${slotIdx + 1} evolved: ${res.label}!`, 'drone');
        this.forceUpdate();
      }
    });
    this.el('btn-ti-branch-b').addEventListener('click', () => {
      const slotIdx = this.state.selectedTurretSlot;
      if (slotIdx === null) return;
      const res = this.state.upgradeTurretSlot(slotIdx, 'B');
      if (res.ok) {
        this.sfx.playTurretEvolve();
        this.state.addLog(`🔥 Bastion #${slotIdx + 1} evolved: ${res.label}!`, 'drone');
        this.forceUpdate();
      }
    });
    this.el('btn-ti-sell').addEventListener('click', () => {
      const slotIdx = this.state.selectedTurretSlot;
      if (slotIdx === null) return;
      const refund = this.state.sellTurretSlot(slotIdx);
      if (refund > 0) {
        this.sfx.playCratePickup();
        this.state.addLog(`♻️ Salvaged Bastion #${slotIdx + 1} for +₿${refund.toFixed(4)}!`, 'btc');
        this.forceUpdate();
      }
    });

    // Pause Menu Sector Quick-Jump Buttons
    document.querySelectorAll<HTMLButtonElement>('.sector-jump-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sector = Number(btn.dataset.jumpSector) || 1;
        this.jumpToSector(sector);
      });
    });

    // Launch Wave Early Button (Drawer + Quick Launch Pill)
    const launchWave = () => {
      if (this.state.phase === 'prep' && !this.state.isPaused) {
        const earlyBonus = 0.0080;
        this.state.btcBalance += earlyBonus;
        this.state.totalBtcMined += earlyBonus;
        this.state.addScore(150);
        this.state.addLog(`⚡ Early Wave Launch bonus: +₿${earlyBonus.toFixed(4)}`, 'btc');
        this.zombieSystem.startWave(this.state);
        this.forceUpdate();
      }
    };
    this.el('btn-next-wave').addEventListener('click', launchWave);
    this.el('hud-quick-launch').addEventListener('click', launchWave);

    // Pause / Command Menu Controls
    this.el('btn-open-menu').addEventListener('click', () => this.togglePauseMenu());
    this.el('btn-menu-resume').addEventListener('click', () => this.setPaused(false));

    // Simulation Speed Toggles (Top Bar, Mobile Popover & Pause Menu)
    this.el('btn-speed-toggle').addEventListener('click', () => this.toggleGameSpeed());
    this.el('mob-btn-speed').addEventListener('click', () => this.toggleGameSpeed());
    document.querySelectorAll<HTMLButtonElement>('.menu-speed-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextSpeed: 1 | 2 = btn.dataset.speed === '2' ? 2 : 1;
        if (this.state.gameSpeed !== nextSpeed) {
          this.state.gameSpeed = nextSpeed;
          this.state.addLog(`⏩ Simulation speed set to ${nextSpeed}×.`, 'info');
          this.syncSpeedUI();
        }
      });
    });

    // Graphics Mode Toggles (SMOOTH vs BLOOM inside Pause Menu)
    const gfxBtns = document.querySelectorAll<HTMLButtonElement>('.menu-gfx-btn');
    gfxBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const useBloom = btn.dataset.gfx === 'bloom';
        this.sceneManager.setBloomEnabled(useBloom);
        gfxBtns.forEach((b) => b.classList.toggle('active', b === btn));
        this.state.addLog(
          useBloom ? '✨ Graphics Mode: Post-Processing Bloom ON' : '⚡ Graphics Mode: Smooth 60 FPS',
          'info'
        );
      });
    });

    // Audio Comfort Volume Slider inside Pause Menu
    const sfxSlider = this.el<HTMLInputElement>('menu-sfx-volume');
    sfxSlider.addEventListener('input', (e) => {
      const pct = Number((e.target as HTMLInputElement).value);
      this.state.sfxVolume = pct / 100;
      (this.sfx as { setVolume?: (v: number) => void }).setVolume?.(pct / 100);
      this.el('menu-sfx-val').textContent = `${pct}%`;
    });

    // Keyboard Shortcuts: Esc/P (Pause), B (Shop), F (1x/2x Speed), 1-4 (Tactical Abilities)
    window.addEventListener('keydown', (e) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      const isTextInput =
        (tag === 'INPUT' && (target as HTMLInputElement).type !== 'range') ||
        tag === 'TEXTAREA' ||
        target?.isContentEditable;
      if (isTextInput) return;
      if (!this.el('auth-overlay').classList.contains('hidden')) return;

      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        if (e.key !== 'Escape' && tag === 'INPUT') return;
        if (this.state.phase !== 'gameover' && !this.state.pendingPerkChoice) {
          this.togglePauseMenu();
        }
        return;
      }

      if (tag === 'INPUT') return;

      if (e.key === 'b' || e.key === 'B') {
        if (
          this.state.phase !== 'gameover' &&
          !this.state.isPaused &&
          !this.state.pendingPerkChoice
        ) {
          this.toggleShop();
        }
        return;
      }

      if (e.key === 'f' || e.key === 'F') {
        if (
          this.state.phase !== 'gameover' &&
          !this.state.isPaused &&
          !this.state.pendingPerkChoice
        ) {
          this.toggleGameSpeed();
        }
        return;
      }

      if (e.key === 'z' || e.key === 'Z') {
        this.sceneManager.toggleOverviewCamera();
        this.syncZoomUI();
        return;
      }

      if (e.key === '-' || e.key === '_') {
        this.sceneManager.zoomBy(18);
        this.syncZoomUI();
        return;
      }

      if (e.key === '+' || e.key === '=') {
        this.sceneManager.zoomBy(-18);
        this.syncZoomUI();
        return;
      }

      if (e.key === '1') this.triggerAbility('napalm');
      else if (e.key === '2') this.triggerAbility('emp');
      else if (e.key === '3') this.triggerAbility('overclock');
      else if (e.key === '4') this.triggerAbility('weld');
      else if (e.key === '5') this.triggerAbility('orbital');
    });

    // Switch Account / Logout button inside Pause Menu
    this.el('btn-menu-logout').addEventListener('click', () => {
      this.state.saveHighScores(true);
      this.auth.logout();
      this.el('pause-menu-modal').classList.add('hidden');
      this.state.isPaused = true;
      this.showAuthFormMode();
      this.el('auth-overlay').classList.remove('hidden');
    });

    // Restart Buttons
    this.el('btn-menu-restart').addEventListener('click', () => this.restartGame());
    this.el('btn-restart').addEventListener('click', () => this.restartGame());

    // Camera & Audio Utility Controls
    this.el('btn-cam-reset').addEventListener('click', () => {
      this.sceneManager.resetCamera();
      this.syncZoomUI();
    });
    this.el('btn-zoom-out').addEventListener('click', () => {
      this.sceneManager.zoomBy(18);
      this.syncZoomUI();
    });
    this.el('btn-zoom-in').addEventListener('click', () => {
      this.sceneManager.zoomBy(-18);
      this.syncZoomUI();
    });
    this.el('btn-cam-overview').addEventListener('click', () => {
      this.sceneManager.toggleOverviewCamera();
      this.syncZoomUI();
    });
    this.el('mob-btn-zoom-out').addEventListener('click', () => {
      this.sceneManager.zoomBy(18);
      this.syncZoomUI();
    });
    this.el('mob-btn-zoom-in').addEventListener('click', () => {
      this.sceneManager.zoomBy(-18);
      this.syncZoomUI();
    });
    this.el('mob-btn-overview').addEventListener('click', () => {
      this.sceneManager.toggleOverviewCamera();
      this.syncZoomUI();
    });

    const audioBtn = this.el('btn-audio-toggle');
    const mobAudioBtn = this.el('mob-btn-sfx');
    const toggleAudio = () => {
      this.sfx.enabled = !this.sfx.enabled;
      const label = this.sfx.enabled ? 'SFX: ON' : 'SFX: OFF';
      audioBtn.textContent = label;
      mobAudioBtn.textContent = label;
    };
    audioBtn.addEventListener('click', toggleAudio);
    mobAudioBtn.addEventListener('click', toggleAudio);

    // Top Bar SHOP [B] Toggle
    this.el('btn-toggle-shop').addEventListener('click', () => this.toggleShop());

    // Mobile Bottom Dock & Popover Controls
    const shopEl = this.el('drone-shop');
    const mobShopBtn = this.el('mob-btn-shop');
    const mobGridBtn = this.el('mob-btn-grid');
    const mobGridPopover = this.el('mobile-grid-popover');

    const closeMobileDrawers = () => {
      shopEl.classList.remove('mobile-open');
      mobShopBtn.classList.remove('active');
      mobGridPopover.classList.add('hidden');
      mobGridBtn.classList.remove('active');
    };

    mobShopBtn.addEventListener('click', () => {
      const willOpen = !shopEl.classList.contains('mobile-open');
      closeMobileDrawers();
      if (willOpen) {
        shopEl.classList.add('mobile-open');
        mobShopBtn.classList.add('active');
      }
    });

    this.el('btn-close-shop-mobile').addEventListener('click', () => {
      if (this.isShopMobileViewport()) {
        closeMobileDrawers();
      } else {
        this.toggleShop(false);
      }
    });

    mobGridBtn.addEventListener('click', () => {
      const willOpen = mobGridPopover.classList.contains('hidden');
      closeMobileDrawers();
      if (willOpen) {
        mobGridPopover.classList.remove('hidden');
        mobGridBtn.classList.add('active');
      }
    });

    this.el('btn-close-grid-mobile').addEventListener('click', closeMobileDrawers);

    this.el('mob-btn-wave').addEventListener('click', () => {
      closeMobileDrawers();
      this.el('btn-next-wave').click();
    });

    this.el('mob-btn-menu').addEventListener('click', () => {
      closeMobileDrawers();
      this.togglePauseMenu();
    });

    this.el('mob-btn-cam').addEventListener('click', () => {
      this.sceneManager.resetCamera();
      this.syncZoomUI();
      closeMobileDrawers();
    });

    // Cleanly reset drawer/sheet state on viewport orientation or desktop<->mobile resize
    window.addEventListener('resize', () => {
      closeMobileDrawers();
      if (window.innerHeight <= 500 && window.innerWidth > 820) {
        shopEl.classList.add('collapsed');
      }
      this.forceUpdate();
    });
  }

  private async initAuthUI(): Promise<void> {
    const existing = await this.auth.init();
    const noteEl = this.el('auth-storage-note');
    noteEl.textContent = this.auth.backendAvailable
      ? 'Connected to ZomVibe.com Cloud Leaderboard'
      : 'Local Profile Mode (Cloud sync activates automatically on zomvibe.com)';

    if (existing) {
      this.state.applyUserProfile(existing.username, existing.isGuest, existing.highScores);
      this.showWelcomeBack(existing);
    } else {
      this.showAuthFormMode();
    }
  }

  private showWelcomeBack(user: UserProfile): void {
    this.el('auth-form-container').classList.add('hidden');
    this.el('auth-welcome-back').classList.remove('hidden');
    this.el('auth-welcome-name').textContent = `Welcome back, ${user.username}!`;
    const best = this.state.getOverallBestScore();
    this.el('auth-welcome-stats').innerHTML = `
      <div>Highest Score: <strong style="color:#fbbf24;">${best.score.toLocaleString()} pts</strong> (${best.mode})</div>
      <div>Best Progress: <strong style="color:#38bdf8;">Level ${best.level} • Round ${best.round}</strong></div>
    `;
  }

  private showAuthFormMode(): void {
    this.el('auth-welcome-back').classList.add('hidden');
    this.el('auth-form-container').classList.remove('hidden');
    this.el('auth-error').classList.add('hidden');
  }

  private bindAuthEvents(): void {
    const tabLogin = this.el('tab-login');
    const tabReg = this.el('tab-register');
    const submitBtn = this.el('btn-auth-submit');
    const passInput = this.el<HTMLInputElement>('auth-password');
    const errBox = this.el('auth-error');

    const setMode = (mode: 'login' | 'register') => {
      this.authMode = mode;
      tabLogin.classList.toggle('active', mode === 'login');
      tabReg.classList.toggle('active', mode === 'register');
      submitBtn.textContent = mode === 'login' ? 'SIGN IN & PLAY' : 'CREATE ACCOUNT & PLAY';
      passInput.autocomplete = mode === 'login' ? 'current-password' : 'new-password';
      errBox.classList.add('hidden');
    };

    tabLogin.addEventListener('click', () => setMode('login'));
    tabReg.addEventListener('click', () => setMode('register'));

    this.el('auth-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      errBox.classList.add('hidden');
      const username = this.el<HTMLInputElement>('auth-username').value;
      const password = passInput.value;

      submitBtn.textContent = 'AUTHENTICATING...';
      const result =
        this.authMode === 'login'
          ? await this.auth.login(username, password)
          : await this.auth.register(username, password);

      if (!result.ok || !result.user) {
        errBox.textContent = result.error || 'Authentication failed.';
        errBox.classList.remove('hidden');
        submitBtn.textContent =
          this.authMode === 'login' ? 'SIGN IN & PLAY' : 'CREATE ACCOUNT & PLAY';
        return;
      }

      this.enterGameWithUser(result.user);
    });

    this.el('btn-play-guest').addEventListener('click', () => {
      const guest = this.auth.loginAsGuest();
      this.enterGameWithUser(guest);
    });

    this.el('btn-auth-play-now').addEventListener('click', () => {
      if (this.auth.currentUser) {
        this.enterGameWithUser(this.auth.currentUser);
      }
    });

    this.el('btn-auth-switch').addEventListener('click', () => {
      this.auth.logout();
      this.showAuthFormMode();
    });
  }

  private enterGameWithUser(user: UserProfile): void {
    this.sfx.unlock();
    this.state.applyUserProfile(user.username, user.isGuest, user.highScores);
    this.el('auth-overlay').classList.add('hidden');
    this.state.isPaused = false;
    this.state.addLog(
      user.isGuest
        ? 'Entered as Guest Commander. Sign up anytime to save high scores!'
        : `Welcome Commander ${user.username}! High scores will auto-save.`,
      'info'
    );
    this.forceUpdate();
  }

  private syncZoomUI(): void {
    const overview = this.sceneManager.isOverviewMode();
    const deskBtn = this.el('btn-cam-overview');
    const mobBtn = this.el('mob-btn-overview');
    deskBtn.classList.toggle('active', overview);
    deskBtn.textContent = overview ? 'CLOSE VIEW' : 'FULL MAP';
    mobBtn.classList.toggle('active', overview);
    mobBtn.textContent = overview ? 'CLOSE' : 'MAP';
  }

  private toggleGameSpeed(): void {
    if (this.state.phase === 'gameover') return;
    this.state.gameSpeed = this.state.gameSpeed === 1 ? 2 : 1;
    this.state.addLog(`⏩ Simulation speed set to ${this.state.gameSpeed}×.`, 'info');
    this.syncSpeedUI();
    this.forceUpdate();
  }

  public forceUpdate(): void {
    this.update();
  }

  private syncSpeedUI(): void {
    const speed = this.state.gameSpeed;
    if (this.lastSyncedSpeed === speed) return;
    this.lastSyncedSpeed = speed;

    const speedBtn = this.el('btn-speed-toggle');
    this.el('speed-toggle-label').textContent = `${speed}×`;
    speedBtn.classList.toggle('active', speed === 2);

    this.el('mob-btn-speed').textContent = `SPEED: ${speed}×`;

    document.querySelectorAll<HTMLButtonElement>('.menu-speed-btn').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.speed) === speed);
    });
  }

  public togglePauseMenu(): void {
    if (this.state.pendingPerkChoice) return;
    this.setPaused(!this.state.isPaused);
  }

  private setPaused(paused: boolean): void {
    if (this.state.phase === 'gameover') return;
    this.state.isPaused = paused;
    this.state.saveHighScores(true);

    const modal = this.el('pause-menu-modal');
    const topBtn = this.el('btn-open-menu');

    if (paused) {
      this.renderPauseMenuContent();
      modal.classList.remove('hidden');
      topBtn.textContent = '▶ RESUME';
    } else {
      modal.classList.add('hidden');
      topBtn.textContent = '⏸ MENU';
    }
    this.forceUpdate();
  }

  private restartGame(): void {
    this.state.saveHighScores(true);
    this.zombieSystem.clearAll();
    this.sceneManager.getCityEnv().clearTraps();
    this.state.reset();
    this.sceneManager.applyScenario(this.state.getScenario());
    this.lastPhase = 'prep';
    this.manualShopOverrideInCombat = false;
    this.lastComboCount = 0;
    this.perkModalRendered = false;
    this.lastSyncedSpeed = null;
    this.pendingDiffConfirm = null;

    this.el('drone-shop').classList.remove('collapsed');
    this.el('btn-toggle-shop').classList.add('open');
    this.el('modal-overlay').classList.add('hidden');
    this.el('pause-menu-modal').classList.add('hidden');
    this.el('perk-modal').classList.add('hidden');
    this.el('btn-open-menu').textContent = '⏸ MENU';
    this.el('hud-combo-badge').classList.add('hidden');
    this.el('hud-event-pill').className = 'hidden';
    this.el('toast-feed').innerHTML = '';
    this.syncSpeedUI();

    this.el<HTMLInputElement>('miner-throttle').value = '100';
    this.el('miner-throttle-val').textContent = '100%';
    this.el<HTMLInputElement>('mob-miner-throttle').value = '100';
    this.el('mob-miner-throttle-val').textContent = '100%';
    this.el('mob-grid-sub').textContent = '100% ASIC';

    document.querySelectorAll<HTMLButtonElement>('.doc-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.doctrine === 'balanced');
    });
  }

  private renderPauseMenuContent(): void {
    const s = this.state;
    const currLvl = s.getCurrentLevel();
    const rInLvl = s.getRoundInLevel();

    this.el('menu-sector-subtitle').textContent = `${s.getLevelTitle()} • Level ${currLvl} (Round ${rInLvl}/3) • ${s.getDifficultyLabel()}`;
    this.el('menu-curr-score').textContent = Math.floor(s.score).toLocaleString();
    this.el('menu-curr-level').textContent = `LV. ${currLvl} (R${rInLvl}/3)`;
    this.el('menu-curr-round').textContent = `Round ${s.round}`;
    this.el('menu-curr-kills').textContent = String(s.zombiesKilled);

    const sfxPct = Math.round(s.sfxVolume * 100);
    this.el<HTMLInputElement>('menu-sfx-volume').value = String(sfxPct);
    this.el('menu-sfx-val').textContent = `${sfxPct}%`;
    this.lastSyncedSpeed = null;
    this.syncSpeedUI();
    document.querySelectorAll<HTMLButtonElement>('.menu-gfx-btn').forEach((btn) => {
      btn.classList.toggle('active', (btn.dataset.gfx === 'bloom') === this.sceneManager.bloomEnabled);
    });

    // Populate High Scores Table by Difficulty
    const modes: { key: DifficultyMode; label: string }[] = [
      { key: 'normal', label: '🛡️ Normal (1.0x Score)' },
      { key: 'hard', label: '🔥 Hard (1.75x Score)' },
      { key: 'ultrahard', label: '💀 Ultra Hard (3.0x Score)' },
    ];

    this.el('menu-highscore-tbody').innerHTML = modes
      .map(({ key, label }) => {
        const rec = s.highScores[key];
        const isCurrent = s.difficulty === key;
        const bestLvlInRec = s.getCurrentLevel(rec.bestRound);
        const bestRInRec = s.getRoundInLevel(rec.bestRound);
        return `
          <tr class="${isCurrent ? 'active-row' : ''}">
            <td><strong>${label}</strong></td>
            <td style="color:#fbbf24;font-weight:800;">${rec.bestScore.toLocaleString()} pts</td>
            <td style="color:#38bdf8;">Level ${rec.bestLevel}</td>
            <td>Round ${rec.bestRound} <small style="color:#94a3b8;">(Lv.${bestLvlInRec} R${bestRInRec}/3)</small></td>
            <td>${rec.bestKills} kills</td>
          </tr>
        `;
      })
      .join('');

    // Populate Campaign Levels & Round Breakdown (6 Levels × 3 Rounds each)
    const maxLevelsToShow = Math.max(6, currLvl + 1);
    const cardsHtml: string[] = [];

    for (let lvl = 1; lvl <= maxLevelsToShow; lvl++) {
      const startRound = (lvl - 1) * GameState.ROUNDS_PER_LEVEL + 1;
      const lvlName = LEVEL_NAMES[(lvl - 1) % LEVEL_NAMES.length];
      const statusClass =
        lvl < currLvl ? 'completed' : lvl === currLvl ? 'current' : '';

      const chipsHtml: string[] = [];
      for (let rIdx = 1; rIdx <= GameState.ROUNDS_PER_LEVEL; rIdx++) {
        const globalRound = startRound + rIdx - 1;
        const zCount = s.getWaveZombieCount(globalRound);
        const chipClass =
          globalRound < s.round
            ? 'cleared'
            : globalRound === s.round
            ? 'current'
            : '';
        chipsHtml.push(
          `<div class="lvl-round-chip ${chipClass}" title="Global Round ${globalRound}: ${zCount} Zombies">
            R${rIdx}/3 • ${zCount}🧟
          </div>`
        );
      }

      cardsHtml.push(`
        <div class="level-card ${statusClass}">
          <div class="level-card-title">LV.${lvl} — ${lvlName.split(': ')[1] || lvlName}</div>
          <div class="level-rounds-row">${chipsHtml.join('')}</div>
        </div>
      `);
    }

    this.el('menu-levels-grid').innerHTML = cardsHtml.join('');

    // Render Account Badge & Live Leaderboard
    this.el('menu-lb-mode').textContent = s.difficulty.toUpperCase();
    this.el('menu-account-badge').textContent = s.isGuest
      ? 'Guest Mode (Not Synced)'
      : `Signed in: ${s.currentUsername}`;

    const lbBody = this.el('menu-leaderboard-tbody');
    lbBody.innerHTML = '<tr><td colspan="5" style="color:#94a3b8;">Loading top commanders...</td></tr>';

    void this.auth.getLeaderboard(s.difficulty).then((entries) => {
      if (entries.length === 0) {
        lbBody.innerHTML =
          '<tr><td colspan="5" style="color:#94a3b8;">No ranked scores yet for this difficulty. Play a wave to claim #1!</td></tr>';
        return;
      }
      lbBody.innerHTML = entries
        .map((e, idx) => {
          const isMe = !s.isGuest && e.username.toLowerCase() === s.currentUsername.toLowerCase();
          return `
            <tr class="${isMe ? 'active-row' : ''}">
              <td><strong>#${idx + 1}</strong></td>
              <td>${e.username}${isMe ? ' <small style="color:#38bdf8;">(YOU)</small>' : ''}</td>
              <td style="color:#fbbf24;font-weight:800;">${e.bestScore.toLocaleString()} pts</td>
              <td style="color:#38bdf8;">Lv.${e.bestLevel} • R${e.bestRound}</td>
              <td>${e.bestKills}</td>
            </tr>
          `;
        })
        .join('');
    });
  }

  public showSectorBanner(scen: ScenarioConfig): void {
    const banner = this.el('sector-banner');
    this.el('sector-banner-badge').textContent = scen.badge;
    this.el('sector-banner-title').textContent = scen.title;
    this.el('sector-banner-sub').textContent = scen.subtitle;
    banner.classList.remove('hidden');
    if (this.sectorBannerTimer !== null) {
      window.clearTimeout(this.sectorBannerTimer);
    }
    this.sectorBannerTimer = window.setTimeout(() => {
      banner.classList.add('hidden');
      this.sectorBannerTimer = null;
    }, 4200);
  }

  private jumpToSector(sectorNumber: number): void {
    this.zombieSystem.clearAll();
    this.sceneManager.getCityEnv().clearTraps();
    this.state.jumpToSector(sectorNumber);
    const scen = this.state.getScenario();
    this.sceneManager.applyScenario(scen);
    this.lastPhase = 'prep';
    this.manualShopOverrideInCombat = false;
    this.setPaused(false);
    this.showSectorBanner(scen);
    this.forceUpdate();
  }

  private orderDrop(item: DropItemType): void {
    if (this.state.phase === 'gameover' || this.state.isPaused) return;
    if (
      (item === 'turret' ||
        item === 'turret_flame' ||
        item === 'turret_railgun' ||
        item === 'turret_cryo') &&
      this.state.turretCount >= this.state.maxTurrets
    ) {
      return;
    }

    const cost = this.state.getCost(item);
    if (this.state.btcBalance < cost) return;

    this.state.btcBalance -= cost;

    switch (item) {
      case 'ammo':
        this.state.addLog('🛸 Drone dispatched with +450 Rounds Ammo Crate...', 'drone');
        this.droneSystem.enqueueDelivery('ammo', 'Ammo +450', () => {
          this.state.ammo += 450;
          this.state.addLog('📦 Ammo Crate landed! +450 Rounds stocked.', 'drone');
        });
        break;

      case 'turret':
        this.state.addLog('🛸 Drone dispatched with Auto-Rifle Tower...', 'drone');
        this.droneSystem.enqueueDelivery('turret', 'Rifle Tower', () => {
          this.state.deployTurret('rifle', cost);
          this.state.addLog(
            `🤖 Auto-Rifle Tower #${this.state.turretCount} deployed on bastion!`,
            'drone'
          );
        });
        break;

      case 'turret_flame':
        this.state.addLog('🛸 Drone dispatched with Flamethrower Tower...', 'drone');
        this.droneSystem.enqueueDelivery('turret_flame', 'Flame Tower', () => {
          this.state.deployTurret('flame', cost);
          this.state.addLog(
            `🔥 Flamethrower Tower #${this.state.turretCount} mounted on bastion!`,
            'drone'
          );
        });
        break;

      case 'turret_railgun':
        this.state.addLog('🛸 Drone dispatched with Railgun Sniper Tower...', 'drone');
        this.droneSystem.enqueueDelivery('turret_railgun', 'Railgun Tower', () => {
          this.state.deployTurret('railgun', cost);
          this.state.addLog(
            `⚡ Railgun Sniper Tower #${this.state.turretCount} online on bastion!`,
            'drone'
          );
        });
        break;

      case 'turret_cryo':
        this.state.addLog('🛸 Drone dispatched with Cryo-Tesla Pylon...', 'drone');
        this.droneSystem.enqueueDelivery('turret_cryo', 'Cryo-Tesla', () => {
          this.state.deployTurret('cryo', cost);
          this.state.addLog(
            `❄️ Cryo-Tesla Tower #${this.state.turretCount} online on bastion!`,
            'drone'
          );
        });
        break;

      case 'mines':
        this.state.addLog('🛸 Drone deploying Proximity Mines along active lanes...', 'drone');
        this.droneSystem.enqueueDelivery('mines', 'Mines ×3', () => {
          const placed = this.sceneManager
            .getCityEnv()
            .deployMinePack(this.state.getScenario().activeLanes);
          this.state.addLog(
            placed > 0
              ? `💣 Armed ${placed} Proximity Mines on active avenues!`
              : '💣 Road mine grid at max 12 capacity!',
            'warn'
          );
        });
        break;

      case 'laser_fence':
        this.state.addLog('🛸 Drone installing Plasma Slow Laser Fence...', 'drone');
        this.droneSystem.enqueueDelivery('laser_fence', 'Laser Fence', () => {
          this.sceneManager
            .getCityEnv()
            .deployLaserFence(this.state.getScenario().activeLanes);
          this.state.addLog(
            '⚡ Plasma Laser Fence activated across avenue (40s burn & slow)!',
            'energy'
          );
        });
        break;

      case 'rifleUpgrade':
        this.state.addLog('🛸 Drone delivering AI Rifle Caliber & Barrel Upgrade...', 'drone');
        this.droneSystem.enqueueDelivery(
          'rifleUpgrade',
          `Rifles Mk ${this.state.rifleTier + 1}`,
          () => {
            this.state.rifleTier++;
            this.state.addLog(
              `🔫 All AI Turrets upgraded to Mk ${this.state.rifleTier} (+35% DMG & faster ROF)!`,
              'drone'
            );
          }
        );
        break;

      case 'solar':
        this.state.addLog('🛸 Drone delivering Solar Array Expansion panels...', 'drone');
        this.droneSystem.enqueueDelivery('solar', 'Solar Array', () => {
          this.state.solarLevel++;
          this.state.recalcDerivedStats();
          this.state.addLog(
            `☀️ Solar Array upgraded to Lv.${this.state.solarLevel} (${this.state.solarPeakKw.toFixed(1)} kW peak)!`,
            'energy'
          );
        });
        break;

      case 'battery':
        this.state.addLog('🛸 Drone delivering Megapack Battery Rack...', 'drone');
        this.droneSystem.enqueueDelivery('battery', 'Battery Rack', () => {
          this.state.batteryLevel++;
          this.state.recalcDerivedStats();
          this.state.batteryKwh = Math.min(
            this.state.batteryMaxKwh,
            this.state.batteryKwh + 18
          );
          this.state.addLog(
            `🔋 Battery Bank expanded to ${this.state.batteryMaxKwh.toFixed(0)} kWh (+18 kWh pre-charge)!`,
            'energy'
          );
        });
        break;

      case 'miner':
        this.state.addLog('🛸 Drone delivering ASIC Bitcoin Miner Container...', 'drone');
        this.droneSystem.enqueueDelivery('miner', 'ASIC Miner', () => {
          this.state.minerLevel++;
          this.state.recalcDerivedStats();
          this.state.addLog(
            `⛏️ ASIC Mining Farm upgraded to Lv.${this.state.minerLevel} (${this.state.baseHashrateTHs} TH/s)!`,
            'btc'
          );
        });
        break;

      case 'repair':
        this.state.addLog('🛸 Drone delivering Nano-Weld Bunker Repair Kit...', 'drone');
        this.droneSystem.enqueueDelivery('repair', 'Nano-Repair', () => {
          this.state.bunkerHp = Math.min(this.state.bunkerMaxHp, this.state.bunkerHp + 300);
          this.state.addLog('🛠️ Bunker perimeter repaired (+300 HP).', 'info');
        });
        break;
    }

    this.forceUpdate();
  }

  private pickRandomPerks(count: number): CommanderPerk[] {
    const pool = [...COMMANDER_PERKS];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, Math.min(count, pool.length));
  }

  private renderPerkModal(): void {
    const perkModal = this.el('perk-modal');
    const grid = this.el('perk-cards-grid');
    const choices = this.pickRandomPerks(3);

    grid.innerHTML = '';
    for (const perk of choices) {
      const ownedStacks = this.state.activePerks.filter((id) => id === perk.id).length;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'perk-card';
      card.innerHTML = `
        ${ownedStacks > 0 ? `<span class="perk-card-stacks">ACTIVE ×${ownedStacks}</span>` : ''}
        <div class="perk-card-icon">${perk.icon}</div>
        <div class="perk-card-title">${perk.title}</div>
        <div class="perk-card-desc">${perk.desc}</div>
        <span class="perk-card-cta">EQUIP PERK</span>
      `;
      card.addEventListener('click', () => {
        this.state.applyPerk(perk.id);
        this.state.isPaused = false;
        perkModal.classList.add('hidden');
        this.perkModalRendered = false;
        const latestLog = this.state.logs[this.state.logs.length - 1];
        if (latestLog && latestLog.id > this.lastLogVersion) {
          this.lastLogVersion = latestLog.id;
        }
        this.pushToast(`${perk.icon} PERK ACQUIRED: ${perk.title} — ${perk.desc}`, 'energy');
      });
      grid.appendChild(card);
    }

    if (!this.state.isPaused) {
      this.state.isPaused = true;
    }
    perkModal.classList.remove('hidden');
    this.perkModalRendered = true;
  }

  private pushToast(text: string, category: string): void {
    const feed = this.el('toast-feed');
    const toast = document.createElement('div');
    toast.className = `toast-pill ${category}`;
    toast.textContent = text;
    feed.appendChild(toast);

    while (feed.children.length > 3) {
      feed.firstElementChild?.remove();
    }

    window.setTimeout(() => {
      toast.classList.add('fading');
    }, 3600);
    window.setTimeout(() => {
      toast.remove();
    }, 4000);
  }

  private updateAbilityButton(
    btnId: string,
    cdId: string,
    cooldown: number,
    canAfford: boolean,
    activeTimer = 0
  ): void {
    const s = this.state;
    const btn = this.el<HTMLButtonElement>(btnId);
    const cdEl = this.el(cdId);
    const onCd = cooldown > 0.05;

    btn.disabled = s.isPaused || s.phase === 'gameover' || onCd || !canAfford;
    btn.classList.toggle('insufficient', !onCd && !canAfford);
    btn.classList.toggle('active-surge', activeTimer > 0.05);

    if (onCd) {
      cdEl.textContent = `${Math.ceil(cooldown)}s`;
      cdEl.classList.remove('hidden');
    } else if (activeTimer > 0.05) {
      cdEl.textContent = `${Math.ceil(activeTimer)}s`;
      cdEl.classList.remove('hidden');
    } else {
      cdEl.classList.add('hidden');
    }
  }

  private syncTurretInspector(): void {
    const s = this.state;
    const panel = this.el('turret-inspector');
    const slotIdx = s.selectedTurretSlot;
    const slot: TurretSlot | null =
      slotIdx !== null && !s.isPaused && s.phase !== 'gameover'
        ? s.turretSlots[slotIdx] ?? null
        : null;

    if (!slot || slotIdx === null) {
      panel.classList.add('hidden');
      return;
    }

    panel.classList.remove('hidden');
    const info = TURRET_BRANCH_INFO[slot.type];
    this.el('ti-title').textContent = `BASTION #${slotIdx + 1} • ${info.baseName.toUpperCase()}`;
    this.el('ti-tier-badge').textContent =
      slot.tier >= 3 && slot.branch !== 'none' ? `MK 3 (${slot.branch})` : `MK ${slot.tier}`;

    const descEl = this.el('ti-branch-desc');
    const upBtn = this.el<HTMLButtonElement>('btn-ti-upgrade');
    const branchesEl = this.el('ti-branches');
    const branchABtn = this.el<HTMLButtonElement>('btn-ti-branch-a');
    const branchBBtn = this.el<HTMLButtonElement>('btn-ti-branch-b');

    if (slot.tier === 1) {
      const upCost = s.getTurretUpgradeCost(slot);
      descEl.textContent = 'Upgrade to Mk 2 (+40% Power) to unlock Mk 3 Specialization';
      upBtn.classList.remove('hidden');
      upBtn.disabled = s.btcBalance < upCost;
      this.el('ti-upgrade-label').textContent = 'UPGRADE TO MK 2';
      this.el('ti-upgrade-cost').textContent = `₿${upCost.toFixed(4)}`;
      branchesEl.classList.add('hidden');
    } else if (slot.tier === 2) {
      const evoCost = s.getTurretUpgradeCost(slot);
      descEl.textContent = `Select Mk 3 Evolution Path (Cost: ₿${evoCost.toFixed(4)}):`;
      upBtn.classList.add('hidden');
      branchesEl.classList.remove('hidden');
      branchABtn.disabled = s.btcBalance < evoCost;
      branchBBtn.disabled = s.btcBalance < evoCost;
      this.el('ti-branch-a-name').textContent = info.A.name;
      this.el('ti-branch-a-desc').textContent = info.A.desc;
      this.el('ti-branch-b-name').textContent = info.B.name;
      this.el('ti-branch-b-desc').textContent = info.B.desc;
    } else {
      const chosen = slot.branch === 'B' ? info.B : info.A;
      descEl.textContent = `MAX EVOLUTION: ${chosen.name} — ${chosen.desc}`;
      upBtn.classList.add('hidden');
      branchesEl.classList.add('hidden');
    }

    const refund = Number((slot.totalSpent * 0.7).toFixed(4));
    this.el('ti-sell-amt').textContent = `+₿${refund.toFixed(4)}`;
  }

  public update(): void {
    const s = this.state;
    const currLvl = s.getCurrentLevel();
    const rInLvl = s.getRoundInLevel();

    // Auto-collapse Dropship Drawer on Night Assault ONLY if player isn't actively shopping
    const shopEl = this.el('drone-shop');
    if (s.phase !== this.lastPhase) {
      if (this.lastPhase === 'prep' && s.phase === 'combat') {
        const recentlyInteracted = performance.now() - this.lastShopInteractionMs < 6000;
        if (!this.manualShopOverrideInCombat && !recentlyInteracted) {
          shopEl.classList.add('collapsed');
        }
      } else if (s.phase === 'prep') {
        this.manualShopOverrideInCombat = false;
        if (window.innerHeight > 500) {
          shopEl.classList.remove('collapsed');
        }
      }
      this.lastPhase = s.phase;
    }
    const shopToggleBtn = this.el('btn-toggle-shop');
    const shopIsOpen = !shopEl.classList.contains('collapsed');
    shopToggleBtn.classList.toggle('open', shopIsOpen);

    // Top Bar Left: Wave Badge, Score, Wall HP
    const waveBadge = this.el('hud-wave-badge');
    waveBadge.textContent = `LV.${currLvl} • R${rInLvl}/3`;
    waveBadge.classList.toggle('combat', s.phase === 'combat');
    this.el('hud-score').textContent = Math.floor(s.score).toLocaleString();

    this.el('hud-bunker-hp').textContent = `${Math.ceil(s.bunkerHp)}/${s.bunkerMaxHp}`;
    const hpPct = Math.max(0, Math.min(100, (s.bunkerHp / s.bunkerMaxHp) * 100));
    const hpGrad =
      hpPct < 30
        ? 'linear-gradient(90deg, #b91c1c, #ef4444)'
        : hpPct < 60
        ? 'linear-gradient(90deg, #d97706, #fbbf24)'
        : 'linear-gradient(90deg, #0284c7, #38bdf8)';
    const hpBar = this.el('hud-bunker-bar');
    hpBar.style.width = `${hpPct}%`;
    hpBar.style.background = hpGrad;
    const mobHpBar = this.el('mob-bunker-bar');
    mobHpBar.style.width = `${hpPct}%`;
    mobHpBar.style.background = hpGrad;

    // Top Bar Center: Day / Night Pill
    const phasePill = this.el('hud-phase-pill');
    if (s.phase === 'prep') {
      phasePill.classList.remove('night');
      this.el('hud-time-icon').textContent = '☀️';
      this.el('hud-time-label').textContent = `DAY • ${(s.sunFactor * 100).toFixed(0)}%`;
    } else {
      phasePill.classList.add('night');
      this.el('hud-time-icon').textContent = '🌙';
      this.el('hud-time-label').textContent = `NIGHT • ${s.zombiesRemainingInWave}`;
    }

    // Top Bar Right: 3 Compact Resource Pills
    const netEl = this.el('hud-net-kw');
    const sign = s.netKw >= 0 ? '+' : '';
    netEl.textContent = `${sign}${s.netKw.toFixed(1)} kW`;
    netEl.classList.toggle('positive', s.netKw >= 0);
    netEl.classList.toggle('negative', s.netKw < 0);

    this.el('hud-battery-kwh').textContent = s.batteryKwh.toFixed(1);
    const pct = Math.max(0, Math.min(100, (s.batteryKwh / s.batteryMaxKwh) * 100));
    const bar = this.el('hud-battery-bar');
    bar.style.width = `${pct}%`;
    bar.style.background =
      pct < 20 ? '#ef4444' : pct < 45 ? '#f59e0b' : 'linear-gradient(90deg, #059669, #34d399)';

    this.el('hud-btc-balance').textContent = s.btcBalance.toFixed(4);
    this.el('hud-hashrate').textContent = `${s.effectiveHashrateTHs} TH/s`;

    const actualMinerKw = s.isBlackout ? 0 : s.minerMaxKw * s.minerThrottle;
    this.el('hud-miner-kw').textContent = `${actualMinerKw.toFixed(1)} kW`;
    const throttlePct = Math.round(s.minerThrottle * 100);
    this.el<HTMLInputElement>('miner-throttle').value = String(throttlePct);
    this.el('miner-throttle-val').textContent = `${throttlePct}%`;
    this.el<HTMLInputElement>('mob-miner-throttle').value = String(throttlePct);
    this.el('mob-miner-throttle-val').textContent = `${throttlePct}%`;
    this.el('mob-grid-sub').textContent = s.autoEcoActive ? `${throttlePct}% ECO` : `${throttlePct}% ASIC`;
    this.el('auto-eco-badge').classList.toggle('hidden', !s.autoEcoActive);
    this.el('mob-auto-eco-badge').classList.toggle('hidden', !s.autoEcoActive);

    const drawCalls = this.sceneManager.getDrawCallCount();
    if (s.fps !== this.lastSyncedFps || Math.abs(s.frameMs - this.lastSyncedFrameMs) >= 0.05) {
      this.lastSyncedFps = s.fps;
      this.lastSyncedFrameMs = s.frameMs;
      const fpsEl = this.el('hud-fps');
      fpsEl.textContent = `${s.fps} FPS`;
      fpsEl.title = `Live Render: ${s.fps} FPS (${s.frameMs.toFixed(1)}ms avg, ${s.maxFrameMs.toFixed(1)}ms max · ${drawCalls} calls)`;
      fpsEl.style.color = s.fps >= 45 ? '#34d399' : s.fps >= 28 ? '#fbbf24' : '#f87171';
    }

    this.el('hud-ammo-count').textContent = String(s.ammo);
    this.el('hud-turret-count').textContent = `${s.turretCount}/${s.maxTurrets} TOWERS`;
    this.syncSpeedUI();

    // Active Wave Event Pill & Sector Boss Health Bar
    const bossBar = this.el('hud-boss-bar');
    if (s.activeBoss) {
      bossBar.classList.remove('hidden');
      this.el('boss-name').textContent = `👑 ${s.activeBoss.name}`;
      const phaseBadge = this.el('boss-phase-badge');
      phaseBadge.textContent = s.activeBoss.phase >= 2 ? 'PHASE 2 • ENRAGED' : 'PHASE 1';
      phaseBadge.classList.toggle('enraged', s.activeBoss.phase >= 2);
      const bPct = Math.max(0, Math.min(100, (s.activeBoss.hp / s.activeBoss.maxHp) * 100));
      this.el('boss-hp-fill').style.width = `${bPct}%`;
      this.el('boss-hp-text').textContent = `${Math.ceil(s.activeBoss.hp)} / ${Math.ceil(s.activeBoss.maxHp)}`;
    } else {
      bossBar.classList.add('hidden');
    }

    const eventPill = this.el('hud-event-pill');
    if (s.activeEvent !== 'none') {
      eventPill.textContent = s.getWaveEventLabel();
      eventPill.className = `event-${s.activeEvent}`;
    } else {
      eventPill.className = 'hidden';
    }

    // Kill Streak Combo Pill
    const comboBadge = this.el('hud-combo-badge');
    if (s.comboCount >= 3) {
      const comboMult = 1 + Math.min(2.0, Math.floor(s.comboCount / 5) * 0.25);
      const multStr =
        comboMult === Math.floor(comboMult)
          ? comboMult.toFixed(1)
          : String(Number(comboMult.toFixed(2)));
      comboBadge.textContent = `🔥 ${s.comboCount}x STREAK • ${multStr}x PTS`;
      comboBadge.classList.remove('hidden');
      if (s.comboCount !== this.lastComboCount) {
        comboBadge.classList.remove('combo-pop');
        void comboBadge.offsetWidth;
        comboBadge.classList.add('combo-pop');
      }
    } else {
      comboBadge.classList.add('hidden');
    }
    this.lastComboCount = s.comboCount;

    // Alert Banner
    const alertBanner = this.el('alert-banner');
    if (s.isBlackout) {
      alertBanner.textContent =
        '🚨 GRID BLACKOUT (0 kWh) — LOWER ASIC MINER POWER OR WAIT FOR DAYLIGHT!';
      alertBanner.classList.remove('hidden');
    } else if (s.ammo === 0) {
      alertBanner.textContent = '🚨 OUT OF AMMO (0 ROUNDS) — ORDER DRONE AMMO DROP IMMEDIATELY!';
      alertBanner.classList.remove('hidden');
    } else if (pct < 22 && s.netKw < 0) {
      alertBanner.textContent =
        '⚠️ LOW BATTERY RESERVE — CONSIDER THROTTLING BITCOIN MINERS DURING NIGHT WAVE!';
      alertBanner.classList.remove('hidden');
    } else {
      alertBanner.classList.add('hidden');
    }

    // Active 4-Slot Tactical Ability Hotbar
    this.updateAbilityButton(
      'btn-ability-napalm',
      'cd-ability-napalm',
      s.napalmCooldown,
      s.btcBalance >= 0.010
    );
    this.updateAbilityButton(
      'btn-ability-emp',
      'cd-ability-emp',
      s.empCooldown,
      s.batteryKwh >= 6 && !s.isBlackout
    );
    this.updateAbilityButton(
      'btn-ability-overclock',
      'cd-ability-overclock',
      s.overclockCooldown,
      s.batteryKwh >= 5 && !s.isBlackout,
      s.overclockActiveTimer
    );
    this.updateAbilityButton(
      'btn-ability-weld',
      'cd-ability-weld',
      s.weldCooldown,
      s.btcBalance >= 0.015 && s.bunkerHp < s.bunkerMaxHp
    );
    this.updateAbilityButton(
      'btn-ability-orbital',
      'cd-ability-orbital',
      s.orbitalCooldown,
      s.btcBalance >= 0.028 && s.batteryKwh >= 10 && !s.isBlackout
    );

    // Bastion Turret Upgrade & Evolution Inspector
    this.syncTurretInspector();

    // Pause Menu Sector Highlight
    const activeSec = s.getScenario().sectorNumber;
    document.querySelectorAll<HTMLButtonElement>('.sector-jump-btn').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.jumpSector) === activeSec);
    });

    // Drone Status Pill
    const droneStat = this.droneSystem.getStatusText();
    const dronePill = this.el('hud-drone-status');
    dronePill.textContent = droneStat.text;
    dronePill.classList.toggle('busy', droneStat.busy);

    // Shop Costs, Affordability & SHOP [B] Pulse
    let canAffordAnyUpgrade = false;
    const updateBtn = (btnId: string, costId: string, item: DropItemType, extraDis = false) => {
      const cost = s.getCost(item);
      this.el(costId).textContent = cost.toFixed(4);
      const btn = this.el<HTMLButtonElement>(btnId);
      const affordable = s.btcBalance >= cost && !extraDis;
      if (affordable) canAffordAnyUpgrade = true;
      btn.disabled = !affordable || s.isPaused;
    };

    updateBtn('buy-ammo', 'cost-ammo', 'ammo');
    const turretsMaxed = s.turretCount >= s.maxTurrets;
    updateBtn('buy-turret', 'cost-turret', 'turret', turretsMaxed);
    updateBtn('buy-turret-flame', 'cost-turret-flame', 'turret_flame', turretsMaxed);
    updateBtn('buy-turret-railgun', 'cost-turret-railgun', 'turret_railgun', turretsMaxed);
    updateBtn('buy-turret-cryo', 'cost-turret-cryo', 'turret_cryo', turretsMaxed);
    updateBtn('buy-mines', 'cost-mines', 'mines');
    updateBtn('buy-laser-fence', 'cost-laser-fence', 'laser_fence');
    if (turretsMaxed) {
      this.el('title-turret').textContent = `Max Perimeter Towers (${s.maxTurrets}/${s.maxTurrets})`;
      this.el('desc-turret').textContent = 'All 8 bastion mounts active';
    } else {
      this.el('title-turret').textContent = `Deploy Auto-Rifle Tower (${s.turretCount}/${s.maxTurrets})`;
      this.el('desc-turret').textContent = 'High-ROF ballistic bastion turret';
    }

    updateBtn('buy-rifle-upgrade', 'cost-rifle-up', 'rifleUpgrade');
    this.el('title-rifle-up').textContent = `Upgrade AI Rifles (Mk ${s.rifleTier + 1})`;

    updateBtn('buy-solar', 'cost-solar', 'solar');
    updateBtn('buy-battery', 'cost-battery', 'battery');
    updateBtn('buy-miner', 'cost-miner', 'miner');
    updateBtn('buy-repair', 'cost-repair', 'repair', s.bunkerHp >= s.bunkerMaxHp);

    shopToggleBtn.classList.toggle(
      'can-afford',
      canAffordAnyUpgrade && !s.isPaused && s.phase !== 'gameover'
    );

    // Wave Footer (Drawer + Quick Launch Pill + Mobile Dock synced)
    const nextWaveBtn = this.el<HTMLButtonElement>('btn-next-wave');
    const mobWaveBtn = this.el<HTMLButtonElement>('mob-btn-wave');
    const quickLaunchBtn = this.el<HTMLButtonElement>('hud-quick-launch');
    if (s.phase === 'prep') {
      const nextCount = s.getWaveZombieCount(s.round);
      const prepSec = Math.ceil(s.prepTimer);
      this.el('hud-zombies-remaining').textContent = `Lv.${currLvl} R${rInLvl}/3: ${nextCount} Zombies`;
      this.el('hud-prep-timer').textContent = `Night in ${prepSec}s`;
      nextWaveBtn.disabled = s.isPaused;
      nextWaveBtn.textContent = `🚨 LAUNCH ${nextCount}-ZOMBIE WAVE (+₿0.0080)`;
      mobWaveBtn.disabled = s.isPaused;
      this.el('mob-wave-title').textContent = 'LAUNCH';
      this.el('mob-wave-sub').textContent = `${nextCount}🧟 • ${prepSec}s`;

      const showQuickLaunch = !this.isShopMobileViewport() && !shopIsOpen && !s.isPaused;
      quickLaunchBtn.classList.toggle('hidden', !showQuickLaunch);
      if (showQuickLaunch) {
        quickLaunchBtn.textContent = `☀️ NIGHT IN ${prepSec}s · ${nextCount} ZOMBIES — 🚨 LAUNCH (+₿0.0080)`;
      }
    } else {
      quickLaunchBtn.classList.add('hidden');
      this.el('hud-zombies-remaining').textContent = `Hostiles Remaining: ${s.zombiesRemainingInWave}`;
      this.el('hud-prep-timer').textContent = `LV.${currLvl} R${rInLvl}/3 ACTIVE`;
      nextWaveBtn.disabled = true;
      nextWaveBtn.textContent = `⚔️ DEFENDING LV.${currLvl} ROUND ${rInLvl}/3...`;
      mobWaveBtn.disabled = true;
      this.el('mob-wave-title').textContent = 'COMBAT';
      this.el('mob-wave-sub').textContent = `${s.zombiesRemainingInWave} LEFT`;
    }

    this.el('mob-shop-sub').textContent = droneStat.busy ? 'INBOUND' : `₿${s.btcBalance.toFixed(3)}`;

    // Floating Auto-Fading Toast Feed
    for (const log of s.logs) {
      if (log.id > this.lastLogVersion) {
        this.pushToast(log.text, log.category);
        this.lastLogVersion = log.id;
      }
    }

    // Roguelite Level-Clear Commander Perk Modal
    const perkModal = this.el('perk-modal');
    if (s.pendingPerkChoice && s.phase !== 'gameover') {
      if (!this.perkModalRendered || perkModal.classList.contains('hidden')) {
        this.renderPerkModal();
      }
    } else if (this.perkModalRendered || !perkModal.classList.contains('hidden')) {
      perkModal.classList.add('hidden');
      this.perkModalRendered = false;
    }

    // Game Over Modal
    if (s.phase === 'gameover') {
      s.saveHighScores(true);
      const modal = this.el('modal-overlay');
      if (modal.classList.contains('hidden')) {
        modal.classList.remove('hidden');
        const rec = s.highScores[s.difficulty];
        this.el('modal-stats').innerHTML = `
          <div>⚙️ Difficulty Mode: <strong>${s.getDifficultyLabel()}</strong></div>
          <div>🏆 Final Score: <strong style="color:#fbbf24;">${Math.floor(s.score).toLocaleString()} pts</strong> (Best: ${rec.bestScore.toLocaleString()})</div>
          <div>🗺️ Reached: <strong style="color:#38bdf8;">Level ${currLvl} • Round ${rInLvl}/3</strong> (Global Round ${s.round})</div>
          <div>👑 Best Record (${s.difficulty.toUpperCase()}): <strong>Level ${rec.bestLevel} • Round ${rec.bestRound}</strong></div>
          <div>🧟 Zombies Eliminated: <strong>${s.zombiesKilled}</strong></div>
          <div>₿ Total Bitcoin Mined: <strong>₿ ${s.totalBtcMined.toFixed(4)}</strong></div>
        `;
      }
    }
  }
}
