import {
  FX_BARREL_BLAST,
  FX_BREAKER_TRIP,
  FX_BTC_POPUP,
  FX_CABLE_SPARK,
  FX_DRONE_DROP,
  FX_EMP_ROAR,
  FX_EXPLOSION,
  FX_LASER_BEAM,
  FX_MINE_BLAST,
  FX_MUZZLE,
  FX_OVERDRIVE,
  FX_SNIPER_SHOT,
  FX_SURGE_HORN,
  FX_TESLA_ARC,
  FX_VAN_HIT,
  FX_ZOMBIE_DEATH,
  GS_DAY,
  GS_NIGHT,
} from '../sim/SpecData';

/**
 * AAA Procedural Web Audio Engine (filtered noise gunfire, layered explosions,
 * sniper rail crack, horde surge horn, overdrive synth fanfare, adaptive dark-synthwave drums).
 */
export class ConvoyAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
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
  private lastDeathMs = 0;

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
        comp.threshold.value = -14;
        comp.ratio.value = 6;
        master.connect(comp);
        comp.connect(this.ctx.destination);
        this.masterGain = master;
        this.noiseBuf = this.buildNoiseBuffer(this.ctx);
        this.startMusicLoop();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    } catch {
      // Ignore autoplay blocks until gesture
    }
  }

  private buildNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * 0.6);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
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
    const nightBass = [82.41, 82.41, 98.0, 82.41, 73.42, 73.42, 92.5, 82.41];

    this.musicTimer = window.setInterval(() => {
      if (!this.enabled || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
      if (this.currentPhase !== GS_DAY && this.currentPhase !== GS_NIGHT) return;
      const step = this.stepIdx++;
      if (this.currentPhase === GS_DAY) {
        if (step % 2 === 0) {
          this.tone(dayNotes[(step >> 1) % dayNotes.length], dayNotes[(step >> 1) % dayNotes.length], 0.34, 'sine', 0.026, 1100);
        }
      } else {
        // Driving tactical dark-synthwave night combat pulse (kick + sub bass + tight hi-hat)
        const freq = nightBass[step % nightBass.length] * (this.bossPhase >= 3 ? 1.12 : 1.0);
        this.tone(freq, freq * 0.98, 0.16, this.bossPhase >= 3 ? 'sawtooth' : 'triangle', 0.048, 460);
        if (step % 2 === 0) this.tone(115, 36, 0.11, 'sine', 0.075, 220); // punchy kick
        else this.noiseBurst(0.035, 6500, 'highpass', 0.018); // crisp hi-hat tick
      }
    }, 185);
  }

  public handleFxEvent(type: number): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const nowMs = performance.now();

    if (type === FX_MUZZLE) {
      if (nowMs - this.lastShotMs < 75) return;
      this.lastShotMs = nowMs;
      this.noiseBurst(0.05, 1600, 'bandpass', 0.07);
      this.tone(175, 65, 0.045, 'triangle', 0.055, 600);
    } else if (type === FX_SNIPER_SHOT) {
      // Punchy heavy marksman rail-rifle crack + metallic ring!
      this.noiseBurst(0.11, 2200, 'bandpass', 0.16);
      this.tone(360, 72, 0.14, 'sawtooth', 0.12, 1800);
      this.tone(1280, 780, 0.09, 'sine', 0.05, 3200);
    } else if (type === FX_TESLA_ARC) {
      if (nowMs - this.lastTeslaMs < 110) return;
      this.lastTeslaMs = nowMs;
      this.tone(820, 210, 0.11, 'sawtooth', 0.055, 2200);
      this.noiseBurst(0.07, 4200, 'highpass', 0.035);
    } else if (type === FX_LASER_BEAM) {
      if (nowMs - this.lastLaserMs < 180) return;
      this.lastLaserMs = nowMs;
      this.tone(520, 640, 0.13, 'sine', 0.03, 1600);
    } else if (type === FX_EXPLOSION || type === FX_BARREL_BLAST || type === FX_MINE_BLAST) {
      const big = type === FX_BARREL_BLAST || type === FX_MINE_BLAST;
      this.tone(big ? 115 : 135, 26, big ? 0.45 : 0.28, 'sawtooth', big ? 0.2 : 0.12, 340);
      this.noiseBurst(big ? 0.42 : 0.22, big ? 650 : 950, 'lowpass', big ? 0.2 : 0.11);
    } else if (type === FX_SURGE_HORN) {
      // Deep ominous war-horn brass pulse!
      this.tone(146.8, 138.6, 0.72, 'sawtooth', 0.14, 480);
      this.tone(220.0, 207.6, 0.65, 'sawtooth', 0.09, 640);
    } else if (type === FX_OVERDRIVE) {
      // Rising energy ignition chord
      this.tone(330, 660, 0.28, 'triangle', 0.1, 2400);
      this.tone(440, 880, 0.34, 'sine', 0.08, 3200);
    } else if (type === FX_VAN_HIT) {
      this.tone(120, 42, 0.18, 'square', 0.12, 420);
      this.noiseBurst(0.12, 900, 'bandpass', 0.11);
    } else if (type === FX_ZOMBIE_DEATH) {
      if (nowMs - this.lastDeathMs < 130) return;
      this.lastDeathMs = nowMs;
      this.tone(210, 92, 0.08, 'triangle', 0.045, 520);
    } else if (type === FX_BREAKER_TRIP || type === FX_EMP_ROAR) {
      this.tone(260, 44, 0.56, 'sawtooth', 0.17, 650);
    } else if (type === FX_BTC_POPUP) {
      if (nowMs - this.lastBtcMs < 180) return;
      this.lastBtcMs = nowMs;
      this.tone(920, 1280, 0.08, 'sine', 0.036, 3000);
    } else if (type === FX_DRONE_DROP) {
      this.tone(440, 660, 0.16, 'triangle', 0.08, 1800);
    } else if (type === FX_CABLE_SPARK) {
      this.noiseBurst(0.06, 3800, 'highpass', 0.05);
    }
  }

  public playUiClick(): void {
    this.tone(560, 740, 0.055, 'triangle', 0.055, 2200);
  }

  private noiseBurst(dur: number, freq: number, filterType: BiquadFilterType, vol: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = filterType;
    flt.frequency.setValueAtTime(freq, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + dur + 0.01);
  }

  private tone(
    f0: number, f1: number, dur: number, type: OscillatorType, vol: number, lpFreq = 1800
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(lpFreq, now);
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), now + dur);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(flt);
    flt.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }
}
