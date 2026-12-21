import {
  FX_BARREL_BLAST,
  FX_BREAKER_TRIP,
  FX_BTC_POPUP,
  FX_CABLE_SPARK,
  FX_DRONE_DROP,
  FX_EMP_ROAR,
  FX_EXPLOSION,
  FX_LASER_BEAM,
  FX_MUZZLE,
  FX_TESLA_ARC,
  GS_DAY,
  GS_NIGHT,
} from '../sim/SpecData';

/**
 * Procedural Web Audio SFX & Adaptive Day/Night Synth Soundtrack
 * for ZOMVIBE: SOLAR CONVOY (zero external audio dependencies).
 */
export class ConvoyAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private stepIdx = 0;

  public enabled = true;
  private volume = 0.5;
  private currentPhase = GS_DAY;
  private bossPhase = 0;
  private lastShotMs = 0;
  private lastTeslaMs = 0;
  private lastLaserMs = 0;
  private lastBtcMs = 0;

  public unlock(): void {
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        const master = this.ctx.createGain();
        master.gain.value = this.volume;
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -16;
        comp.ratio.value = 6;
        master.connect(comp);
        comp.connect(this.ctx.destination);
        this.masterGain = master;
        this.startMusicLoop();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    } catch {
      // Ignore WebKit autoplay restrictions until next gesture
    }
  }

  public setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(this.volume, this.ctx.currentTime);
    }
  }

  public setPhaseMood(gameState: number, bossPhase: number): void {
    this.currentPhase = gameState;
    this.bossPhase = bossPhase;
  }

  private startMusicLoop(): void {
    if (this.musicTimer !== null) return;
    const dayNotes = [220, 261.63, 329.63, 392.0, 329.63, 261.63, 293.66, 392.0];
    const nightBass = [110, 110, 130.81, 110, 98.0, 98.0, 123.47, 110];

    this.musicTimer = window.setInterval(() => {
      if (!this.enabled || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
      if (this.currentPhase !== GS_DAY && this.currentPhase !== GS_NIGHT) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      if (this.currentPhase === GS_DAY) {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(dayNotes[this.stepIdx % dayNotes.length], now);
        gain.gain.setValueAtTime(0.032, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      } else {
        osc.type = this.bossPhase >= 3 ? 'sawtooth' : 'triangle';
        const freq = nightBass[this.stepIdx % nightBass.length] * (this.bossPhase >= 3 ? 1.12 : 1.0);
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.042, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      }

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(this.currentPhase === GS_DAY ? 1200 : 520, now);
      osc.connect(lp);
      lp.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.36);
      this.stepIdx++;
    }, 320);
  }

  public handleFxEvent(type: number): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const nowMs = performance.now();
    const now = this.ctx.currentTime;

    if (type === FX_MUZZLE) {
      if (nowMs - this.lastShotMs < 75) return;
      this.lastShotMs = nowMs;
      this.tone(190, 70, 0.055, 'triangle', 0.08);
    } else if (type === FX_TESLA_ARC) {
      if (nowMs - this.lastTeslaMs < 110) return;
      this.lastTeslaMs = nowMs;
      this.tone(720, 240, 0.11, 'sawtooth', 0.06);
    } else if (type === FX_LASER_BEAM) {
      if (nowMs - this.lastLaserMs < 180) return;
      this.lastLaserMs = nowMs;
      this.tone(540, 620, 0.14, 'sine', 0.035);
    } else if (type === FX_EXPLOSION || type === FX_BARREL_BLAST) {
      this.tone(110, 32, 0.34, 'sawtooth', type === FX_BARREL_BLAST ? 0.18 : 0.12);
    } else if (type === FX_BREAKER_TRIP || type === FX_EMP_ROAR) {
      this.tone(240, 48, 0.55, 'sawtooth', 0.16);
    } else if (type === FX_BTC_POPUP) {
      if (nowMs - this.lastBtcMs < 180) return;
      this.lastBtcMs = nowMs;
      this.tone(880, 1180, 0.09, 'sine', 0.04);
    } else if (type === FX_DRONE_DROP) {
      this.tone(440, 660, 0.16, 'triangle', 0.09);
    } else if (type === FX_CABLE_SPARK) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(1400, now);
      osc.frequency.exponentialRampToValueAtTime(320, now + 0.06);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.08);
    }
  }

  public playUiClick(): void {
    this.tone(520, 680, 0.06, 'triangle', 0.06);
  }

  private tone(
    f0: number,
    f1: number,
    dur: number,
    type: OscillatorType,
    vol: number
  ): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), now + dur);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }
}
