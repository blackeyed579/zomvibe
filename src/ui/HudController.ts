import {
  DifficultyMode,
  DropItemType,
  FiringDoctrine,
  GameState,
  LEVEL_NAMES,
} from '../state/GameState';
import { DroneSystem } from '../world/DroneSystem';
import { ZombieSystem } from '../world/ZombieSystem';
import { SceneManager } from '../world/SceneManager';
import { SoundFX } from '../audio/SoundFX';
import { AuthService, UserProfile } from '../services/AuthService';

export class HudController {
  private state: GameState;
  private droneSystem: DroneSystem;
  private zombieSystem: ZombieSystem;
  private sceneManager: SceneManager;
  private sfx: SoundFX;
  private auth: AuthService;

  private lastLogVersion = -1;
  private authMode: 'login' | 'register' = 'login';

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
    void this.initAuthUI();
  }

  private el<T extends HTMLElement>(id: string): T {
    return document.getElementById(id) as T;
  }

  private bindEvents(): void {
    // ASIC Miner Power Throttle Sliders (Desktop + Mobile synced)
    const syncThrottle = (pct: number) => {
      this.state.minerThrottle = pct / 100;
      this.el<HTMLInputElement>('miner-throttle').value = String(pct);
      this.el('miner-throttle-val').textContent = `${pct}%`;
      this.el<HTMLInputElement>('mob-miner-throttle').value = String(pct);
      this.el('mob-miner-throttle-val').textContent = `${pct}%`;
      this.el('mob-grid-sub').textContent = `${pct}% ASIC`;
    };

    this.el<HTMLInputElement>('miner-throttle').addEventListener('input', (e) => {
      syncThrottle(Number((e.target as HTMLInputElement).value));
    });
    this.el<HTMLInputElement>('mob-miner-throttle').addEventListener('input', (e) => {
      syncThrottle(Number((e.target as HTMLInputElement).value));
    });

    // AI Firing Doctrine Buttons (Desktop + Mobile synced)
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
      });
    });

    // Difficulty Mode Buttons (Normal / Hard / Ultra Hard — Desktop + Mobile synced)
    const diffBtns = document.querySelectorAll<HTMLButtonElement>('.diff-btn');
    diffBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const chosen = (btn.dataset.diff as DifficultyMode) || 'normal';
        diffBtns.forEach((b) => b.classList.toggle('active', b.dataset.diff === chosen));
        this.state.difficulty = chosen;
        const nextCount = this.state.getWaveZombieCount(this.state.round);
        this.state.addLog(
          `${this.state.getDifficultyLabel()} Mode engaged — Round ${this.state.round} swarm: ${nextCount} zombies!`,
          'warn'
        );
      });
    });

    // Drone Shop Buttons
    this.el('buy-ammo').addEventListener('click', () => this.orderDrop('ammo'));
    this.el('buy-turret').addEventListener('click', () => this.orderDrop('turret'));
    this.el('buy-rifle-upgrade').addEventListener('click', () => this.orderDrop('rifleUpgrade'));
    this.el('buy-solar').addEventListener('click', () => this.orderDrop('solar'));
    this.el('buy-battery').addEventListener('click', () => this.orderDrop('battery'));
    this.el('buy-miner').addEventListener('click', () => this.orderDrop('miner'));
    this.el('buy-repair').addEventListener('click', () => this.orderDrop('repair'));

    // Launch Wave Early Button
    this.el('btn-next-wave').addEventListener('click', () => {
      if (this.state.phase === 'prep' && !this.state.isPaused) {
        const earlyBonus = 0.0080;
        this.state.btcBalance += earlyBonus;
        this.state.totalBtcMined += earlyBonus;
        this.state.addScore(150);
        this.state.addLog(`⚡ Early Wave Launch bonus: +₿${earlyBonus.toFixed(4)}`, 'btc');
        this.zombieSystem.startWave(this.state);
      }
    });

    // Pause / Command Menu Controls
    this.el('btn-open-menu').addEventListener('click', () => this.togglePauseMenu());
    this.el('btn-pause-quick').addEventListener('click', () => this.togglePauseMenu());
    this.el('btn-menu-resume').addEventListener('click', () => this.setPaused(false));

    // Keyboard shortcut Esc or P to toggle Pause & High Score Menu (ignore when typing in inputs)
    window.addEventListener('keydown', (e) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (!this.el('auth-overlay').classList.contains('hidden')) return;
      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        if (this.state.phase !== 'gameover') {
          this.togglePauseMenu();
        }
      }
    });

    // Switch Account / Logout button inside Pause Menu
    this.el('btn-menu-logout').addEventListener('click', () => {
      this.state.saveHighScores();
      this.auth.logout();
      this.el('pause-menu-modal').classList.add('hidden');
      this.state.isPaused = true;
      this.showAuthFormMode();
      this.el('auth-overlay').classList.remove('hidden');
    });

    // Restart Buttons
    this.el('btn-restart-quick').addEventListener('click', () => this.restartGame());
    this.el('btn-menu-restart').addEventListener('click', () => this.restartGame());
    this.el('btn-restart').addEventListener('click', () => this.restartGame());

    // Camera & Audio Utility Controls
    this.el('btn-cam-reset').addEventListener('click', () => {
      this.sceneManager.resetCamera();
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

    const toggleShopBtn = this.el('btn-toggle-shop');
    const shopEl = this.el('drone-shop');
    toggleShopBtn.addEventListener('click', () => {
      const collapsed = shopEl.classList.toggle('collapsed');
      toggleShopBtn.textContent = collapsed ? 'SHOW SHOP' : 'HIDE SHOP';
    });

    // Mobile Bottom Dock & Popover Controls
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

    this.el('btn-close-shop-mobile').addEventListener('click', closeMobileDrawers);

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
      closeMobileDrawers();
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
    this.state.applyUserProfile(user.username, user.isGuest, user.highScores);
    this.el('auth-overlay').classList.add('hidden');
    this.state.isPaused = false;
    this.state.addLog(
      user.isGuest
        ? 'Entered as Guest Commander. Sign up anytime to save high scores!'
        : `Welcome Commander ${user.username}! High scores will auto-save.`,
      'info'
    );
  }

  public togglePauseMenu(): void {
    this.setPaused(!this.state.isPaused);
  }

  private setPaused(paused: boolean): void {
    if (this.state.phase === 'gameover') return;
    this.state.isPaused = paused;
    this.state.saveHighScores();

    const modal = this.el('pause-menu-modal');
    const quickBtn = this.el('btn-pause-quick');
    const topBtn = this.el('btn-open-menu');

    if (paused) {
      this.renderPauseMenuContent();
      modal.classList.remove('hidden');
      quickBtn.textContent = 'RESUME';
      topBtn.textContent = 'RESUME';
    } else {
      modal.classList.add('hidden');
      quickBtn.textContent = 'PAUSE';
      topBtn.textContent = 'MENU';
    }
  }

  private restartGame(): void {
    this.state.saveHighScores();
    this.zombieSystem.clearAll();
    this.state.reset();
    this.el('modal-overlay').classList.add('hidden');
    this.el('pause-menu-modal').classList.add('hidden');
    this.el('btn-pause-quick').textContent = 'PAUSE';
    this.el('btn-open-menu').textContent = 'MENU';

    const slider = this.el<HTMLInputElement>('miner-throttle');
    slider.value = '100';
    this.el('miner-throttle-val').textContent = '100%';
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

  private orderDrop(item: DropItemType): void {
    if (this.state.phase === 'gameover' || this.state.isPaused) return;
    if (item === 'turret' && this.state.turretCount >= this.state.maxTurrets) return;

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
        this.state.addLog('🛸 Drone dispatched with new AI Rifle Tower...', 'drone');
        this.droneSystem.enqueueDelivery('turret', 'AI Tower', () => {
          this.state.turretCount = Math.min(this.state.maxTurrets, this.state.turretCount + 1);
          this.state.addLog(
            `🤖 AI Rifle Tower #${this.state.turretCount} deployed on bastion!`,
            'drone'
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
  }

  public update(): void {
    const s = this.state;
    const currLvl = s.getCurrentLevel();
    const rInLvl = s.getRoundInLevel();

    // Level & Round-in-Level Header
    const waveBadge = this.el('hud-wave-badge');
    if (s.phase === 'prep') {
      waveBadge.textContent = `LV.${currLvl} • R${rInLvl}/3 • PREP`;
      waveBadge.classList.remove('combat');
      this.el('hud-time-icon').textContent = '☀️';
      this.el('hud-time-label').textContent = `Solar ${(s.sunFactor * 100).toFixed(0)}% • Global R${s.round}`;
    } else {
      waveBadge.textContent = `LV.${currLvl} • R${rInLvl}/3 • ASSAULT`;
      waveBadge.classList.add('combat');
      this.el('hud-time-icon').textContent = '🌙';
      this.el('hud-time-label').textContent = `Night (${(s.sunFactor * 100).toFixed(0)}% Solar) • R${s.round}`;
    }

    // Round Pips (R1, R2, R3 within current Level)
    const pipsBox = this.el('hud-round-pips');
    pipsBox.innerHTML = [1, 2, 3]
      .map((idx) => {
        const cls = idx < rInLvl ? 'done' : idx === rInLvl ? 'active' : '';
        return `<span class="pip ${cls}">R${idx}</span>`;
      })
      .join('');

    // Live Score, Best High Score & Logged-in Username
    this.el('hud-score').textContent = Math.floor(s.score).toLocaleString();
    const modeBest = Math.max(Math.floor(s.score), s.highScores[s.difficulty].bestScore);
    this.el('hud-best-score').textContent = modeBest.toLocaleString();
    this.el('hud-username').textContent = s.isGuest ? 'Guest' : s.currentUsername;

    // 1. ENERGY PILLAR
    const netBadge = this.el('hud-net-kw');
    const sign = s.netKw >= 0 ? '+' : '';
    netBadge.textContent = `${sign}${s.netKw.toFixed(1)} kW NET`;
    netBadge.classList.toggle('negative', s.netKw < 0);

    this.el('hud-battery-kwh').textContent = s.batteryKwh.toFixed(1);
    this.el('hud-battery-max').textContent = s.batteryMaxKwh.toFixed(0);
    const pct = Math.max(0, Math.min(100, (s.batteryKwh / s.batteryMaxKwh) * 100));
    const bar = this.el('hud-battery-bar');
    bar.style.width = `${pct}%`;
    bar.style.background =
      pct < 20 ? '#ef4444' : pct < 45 ? '#f59e0b' : 'linear-gradient(90deg, #059669, #34d399)';

    this.el('hud-solar-kw').textContent = `${s.currentSolarKw.toFixed(1)} kW`;
    this.el('hud-solar-lvl').textContent = String(s.solarLevel);
    this.el('hud-load-kw').textContent = `${s.currentLoadKw.toFixed(1)} kW`;

    // 2. BITCOIN PILLAR
    this.el('hud-hashrate').textContent = `${s.effectiveHashrateTHs} TH/s`;
    this.el('hud-btc-balance').textContent = s.btcBalance.toFixed(4);
    this.el('hud-miner-lvl').textContent = String(s.minerLevel);
    const actualMinerKw = s.isBlackout ? 0 : s.minerMaxKw * s.minerThrottle;
    this.el('hud-miner-kw').textContent = `${actualMinerKw.toFixed(1)} kW`;
    this.el('hud-btc-rate').textContent = `+${s.btcPerSecond.toFixed(4)} ₿/s`;

    // 3. AMMO & AI TOWERS PILLAR
    this.el('hud-turret-count').textContent = `${s.turretCount} / ${s.maxTurrets} Towers`;
    this.el('hud-ammo-count').textContent = String(s.ammo);
    this.el('hud-turret-lvl').textContent = `Mk ${s.rifleTier}`;
    this.el('hud-bunker-hp').textContent = `${Math.ceil(s.bunkerHp)} / ${s.bunkerMaxHp}`;

    // Bottom-Center Perimeter Integrity Bar + Mobile Dock HP Strip
    const hpPct = Math.max(0, Math.min(100, (s.bunkerHp / s.bunkerMaxHp) * 100));
    this.el('hud-bunker-hp-pct').textContent = `${Math.round(hpPct)}%`;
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

    // Drone Status Pill
    const droneStat = this.droneSystem.getStatusText();
    const dronePill = this.el('hud-drone-status');
    dronePill.textContent = droneStat.text;
    dronePill.classList.toggle('busy', droneStat.busy);

    // Shop Costs & Affordability
    const updateBtn = (btnId: string, costId: string, item: DropItemType, extraDis = false) => {
      const cost = s.getCost(item);
      this.el(costId).textContent = cost.toFixed(4);
      const btn = this.el<HTMLButtonElement>(btnId);
      btn.disabled = s.btcBalance < cost || extraDis || s.isPaused;
    };

    updateBtn('buy-ammo', 'cost-ammo', 'ammo');
    updateBtn('buy-turret', 'cost-turret', 'turret', s.turretCount >= s.maxTurrets);
    if (s.turretCount >= s.maxTurrets) {
      this.el('title-turret').textContent = 'Max Perimeter Towers (8/8)';
    } else {
      this.el('title-turret').textContent = `Deploy AI Rifle Tower (${s.turretCount}/${s.maxTurrets})`;
    }

    updateBtn('buy-rifle-upgrade', 'cost-rifle-up', 'rifleUpgrade');
    this.el('title-rifle-up').textContent = `Upgrade AI Rifles (Mk ${s.rifleTier + 1})`;

    updateBtn('buy-solar', 'cost-solar', 'solar');
    updateBtn('buy-battery', 'cost-battery', 'battery');
    updateBtn('buy-miner', 'cost-miner', 'miner');
    updateBtn('buy-repair', 'cost-repair', 'repair', s.bunkerHp >= s.bunkerMaxHp);

    // Wave Footer (Desktop + Mobile Dock synced)
    const nextWaveBtn = this.el<HTMLButtonElement>('btn-next-wave');
    const mobWaveBtn = this.el<HTMLButtonElement>('mob-btn-wave');
    if (s.phase === 'prep') {
      const nextCount = s.getWaveZombieCount(s.round);
      this.el('hud-zombies-remaining').textContent = `Lv.${currLvl} R${rInLvl}/3: ${nextCount} Zombies`;
      this.el('hud-prep-timer').textContent = `Night in ${Math.ceil(s.prepTimer)}s`;
      nextWaveBtn.disabled = s.isPaused;
      nextWaveBtn.textContent = `🚨 LAUNCH ${nextCount}-ZOMBIE WAVE (+₿0.0080)`;
      mobWaveBtn.disabled = s.isPaused;
      this.el('mob-wave-title').textContent = 'LAUNCH';
      this.el('mob-wave-sub').textContent = `${nextCount}🧟 • ${Math.ceil(s.prepTimer)}s`;
    } else {
      this.el('hud-zombies-remaining').textContent = `Hostiles Remaining: ${s.zombiesRemainingInWave}`;
      this.el('hud-prep-timer').textContent = `LV.${currLvl} R${rInLvl}/3 ACTIVE`;
      nextWaveBtn.disabled = true;
      nextWaveBtn.textContent = `⚔️ DEFENDING LV.${currLvl} ROUND ${rInLvl}/3...`;
      mobWaveBtn.disabled = true;
      this.el('mob-wave-title').textContent = 'COMBAT';
      this.el('mob-wave-sub').textContent = `${s.zombiesRemainingInWave} LEFT`;
    }

    this.el('mob-shop-sub').textContent = droneStat.busy ? 'INBOUND' : `₿${s.btcBalance.toFixed(3)}`;

    // Event Log
    const latestId = s.logs.length > 0 ? s.logs[s.logs.length - 1].id : 0;
    if (latestId !== this.lastLogVersion) {
      this.lastLogVersion = latestId;
      const logBox = this.el('event-log');
      logBox.innerHTML = s.logs
        .map((l) => `<div class="log-entry ${l.category}">• ${l.text}</div>`)
        .join('');
    }

    // Game Over Modal
    if (s.phase === 'gameover') {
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
