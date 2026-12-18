// Procedural Web Audio API Sound Effects for ZomVibe
export class SoundFX {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterFilter: BiquadFilterNode | null = null;

  public enabled = true;
  private volume = 0.55;

  // Pre-generated noise buffers (4 short shot/whoosh buffers + 3 utility buffers)
  private shotNoiseBuffers: AudioBuffer[] = [];
  private blastNoiseBuffer: AudioBuffer | null = null;
  private crackleNoiseBuffer: AudioBuffer | null = null;
  private sizzleNoiseBuffer: AudioBuffer | null = null;
  private shotBufferIdx = 0;

  // Rate-limiting & rapid-fire ducking state
  private lastShotMs = 0;
  private shotDensity = 0;
  private lastKillMs = 0;
  private lastFlameMs = 0;
  private lastRailMs = 0;
  private lastExplosionMs = 0;
  private lastComboMs = 0;
  private lastCryoMs = 0;
  private lastNecroMs = 0;

  public unlock(): void {
    try {
      this.ensureContext();
    } catch {
      // Ignore Safari/WebKit audio restriction errors until next gesture
    }
  }

  private ensureContext(): { ctx: AudioContext; out: AudioNode } | null {
    if (!this.enabled) return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;

        const ctx = new AudioCtx();
        this.ctx = ctx;

        // Master bus: masterGain -> DynamicsCompressorNode -> 5200Hz Lowpass -> destination
        const masterGain = ctx.createGain();
        masterGain.gain.setValueAtTime(this.volume, ctx.currentTime);

        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-18, ctx.currentTime);
        compressor.knee.setValueAtTime(16, ctx.currentTime);
        compressor.ratio.setValueAtTime(8, ctx.currentTime);
        compressor.attack.setValueAtTime(0.004, ctx.currentTime);
        compressor.release.setValueAtTime(0.14, ctx.currentTime);

        const masterFilter = ctx.createBiquadFilter();
        masterFilter.type = 'lowpass';
        masterFilter.frequency.setValueAtTime(5200, ctx.currentTime);
        masterFilter.Q.setValueAtTime(0.7, ctx.currentTime);

        masterGain.connect(compressor);
        compressor.connect(masterFilter);
        masterFilter.connect(ctx.destination);

        this.masterGain = masterGain;
        this.compressor = compressor;
        this.masterFilter = masterFilter;

        this.initNoiseBuffers(ctx);
      }

      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (!this.masterGain) return null;
      return { ctx: this.ctx, out: this.masterGain };
    } catch {
      return null;
    }
  }

  private initNoiseBuffers(ctx: AudioContext): void {
    // Pre-generate 4 short noise buffers once (zero per-shot createBuffer allocations)
    this.shotNoiseBuffers = [];
    const shotLen = Math.floor(ctx.sampleRate * 0.14);
    for (let b = 0; b < 4; b++) {
      const buf = ctx.createBuffer(1, shotLen, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < shotLen; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (shotLen * 0.42));
      }
      this.shotNoiseBuffers.push(buf);
    }

    // Blast noise buffer (0.65s)
    const blastLen = Math.floor(ctx.sampleRate * 0.65);
    const blastBuf = ctx.createBuffer(1, blastLen, ctx.sampleRate);
    const blastData = blastBuf.getChannelData(0);
    for (let i = 0; i < blastLen; i++) {
      blastData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (blastLen * 0.32));
    }
    this.blastNoiseBuffer = blastBuf;

    // Electric crackle buffer (0.25s)
    const crackleLen = Math.floor(ctx.sampleRate * 0.25);
    const crackleBuf = ctx.createBuffer(1, crackleLen, ctx.sampleRate);
    const crackleData = crackleBuf.getChannelData(0);
    for (let i = 0; i < crackleLen; i++) {
      crackleData[i] =
        (Math.random() > 0.72 ? Math.random() * 2 - 1 : 0) *
        Math.exp(-i / (crackleLen * 0.45));
    }
    this.crackleNoiseBuffer = crackleBuf;

    // Arc-weld sizzle buffer (0.30s)
    const sizzleLen = Math.floor(ctx.sampleRate * 0.3);
    const sizzleBuf = ctx.createBuffer(1, sizzleLen, ctx.sampleRate);
    const sizzleData = sizzleBuf.getChannelData(0);
    for (let i = 0; i < sizzleLen; i++) {
      const pulse = 0.55 + 0.45 * Math.sin((i / ctx.sampleRate) * 140);
      sizzleData[i] = (Math.random() * 2 - 1) * pulse * Math.exp(-i / (sizzleLen * 0.7));
    }
    this.sizzleNoiseBuffer = sizzleBuf;
  }

  public setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
  }

  public playRifleShot(tier = 1): void {
    const nowMs = performance.now();
    if (nowMs - this.lastShotMs < 75) return;

    const audio = this.ensureContext();
    if (!audio || this.shotNoiseBuffers.length === 0) return;
    const { ctx, out } = audio;

    // Update smoothed shot density for rapid-fire ducking
    const elapsedSec = this.lastShotMs > 0 ? Math.max(0, (nowMs - this.lastShotMs) / 1000) : 1.0;
    this.shotDensity = Math.min(1, this.shotDensity * Math.exp(-elapsedSec * 2.4) + 0.22);
    this.lastShotMs = nowMs;

    // Duck high-end harshness and gain during sustained multi-turret bursts
    const duckT = Math.min(1, Math.max(0, (this.shotDensity - 0.25) / 0.75));
    const noiseLevel = 0.11 - 0.055 * duckT; // 0.11 -> 0.055
    const centerFreq = 1150 - 370 * duckT + (tier - 1) * 110; // 1150Hz -> 780Hz
    const oscLevel = 0.13 - 0.05 * duckT;

    const now = ctx.currentTime;
    const pitch = 0.92 + Math.random() * 0.16;

    const noise = ctx.createBufferSource();
    noise.buffer = this.shotNoiseBuffers[this.shotBufferIdx++ & 3];
    noise.playbackRate.setValueAtTime(pitch, now);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(centerFreq * pitch, now);
    filter.Q.setValueAtTime(1.15, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(noiseLevel, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.062);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    noise.start(now);
    noise.stop(now + 0.065);

    // Warm low punch oscillator
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime((165 + tier * 14) * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(46 * pitch, now + 0.052);
    oscGain.gain.setValueAtTime(oscLevel, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(oscGain);
    oscGain.connect(out);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public playFlameWhoosh(): void {
    const nowMs = performance.now();
    if (nowMs - this.lastFlameMs < 150) return;

    const audio = this.ensureContext();
    if (!audio || this.shotNoiseBuffers.length === 0) return;
    this.lastFlameMs = nowMs;

    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = this.shotNoiseBuffers[this.shotBufferIdx++ & 3];
    noise.playbackRate.setValueAtTime(0.62 + Math.random() * 0.14, now);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(640, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + 0.19);
    filter.Q.setValueAtTime(1.4, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.004, now);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    noise.start(now);
    noise.stop(now + 0.22);
  }

  public playRailgunCrack(): void {
    const nowMs = performance.now();
    if (nowMs - this.lastRailMs < 180) return;

    const audio = this.ensureContext();
    if (!audio || this.shotNoiseBuffers.length === 0) return;
    this.lastRailMs = nowMs;

    const { ctx, out } = audio;
    const now = ctx.currentTime;

    // Bass-charged rail snap
    const bass = ctx.createOscillator();
    const bassGain = ctx.createGain();
    bass.type = 'triangle';
    bass.frequency.setValueAtTime(340, now);
    bass.frequency.exponentialRampToValueAtTime(54, now + 0.16);
    bassGain.gain.setValueAtTime(0.18, now);
    bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    bass.connect(bassGain);
    bassGain.connect(out);
    bass.start(now);
    bass.stop(now + 0.18);

    // High-energy electromagnetic crack transient
    const noise = ctx.createBufferSource();
    noise.buffer = this.shotNoiseBuffers[this.shotBufferIdx++ & 3];
    noise.playbackRate.setValueAtTime(1.15, now);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1950, now);
    bp.frequency.exponentialRampToValueAtTime(580, now + 0.14);
    bp.Q.setValueAtTime(2.0, now);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.14, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(out);
    noise.start(now);
    noise.stop(now + 0.15);

    // Subtle sci-fi harmonic overtone
    const ping = ctx.createOscillator();
    const pGain = ctx.createGain();
    ping.type = 'sine';
    ping.frequency.setValueAtTime(1320, now);
    ping.frequency.exponentialRampToValueAtTime(660, now + 0.13);
    pGain.gain.setValueAtTime(0.06, now);
    pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    ping.connect(pGain);
    pGain.connect(out);
    ping.start(now);
    ping.stop(now + 0.15);
  }

  public playCratePickup(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const notes = [659.25, 880, 1318.51];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.045;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.1, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.23);
    });
  }

  public playDryClick(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(760, now);
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.022);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.025);
  }

  public playDroneDispatch(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.14);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playCrateLand(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const freqs = [587.33, 880, 1174.66];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.05);
      gain.gain.setValueAtTime(0.1, now + idx * 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.05 + 0.24);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now + idx * 0.05);
      osc.stop(now + idx * 0.05 + 0.25);
    });
  }

  public playWaveHorn(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.linearRampToValueAtTime(105, now + 0.58);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.64);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.65);
  }

  public playZombieKill(): void {
    const nowMs = performance.now();
    if (nowMs - this.lastKillMs < 135) return;

    const audio = this.ensureContext();
    if (!audio) return;
    this.lastKillMs = nowMs;

    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(46, now + 0.085);
    gain.gain.setValueAtTime(0.042, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  public playExplosion(): void {
    const nowMs = performance.now();
    if (nowMs - this.lastExplosionMs < 120) return;
    const audio = this.ensureContext();
    if (!audio || !this.blastNoiseBuffer) return;
    this.lastExplosionMs = nowMs;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    // Deep sub-bass boom
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(115, now);
    sub.frequency.exponentialRampToValueAtTime(24, now + 0.55);
    subGain.gain.setValueAtTime(0.26, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    sub.connect(subGain);
    subGain.connect(out);
    sub.start(now);
    sub.stop(now + 0.6);

    // Filtered blast noise roar
    const noise = ctx.createBufferSource();
    noise.buffer = this.blastNoiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(920, now);
    filter.frequency.exponentialRampToValueAtTime(140, now + 0.6);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.22, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.64);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(out);
    noise.start(now);
  }

  public playEmpPulse(): void {
    const audio = this.ensureContext();
    if (!audio || !this.crackleNoiseBuffer) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    // Resonant electromagnetic downward sweep
    const sweep = ctx.createOscillator();
    const sweepGain = ctx.createGain();
    sweep.type = 'sawtooth';
    sweep.frequency.setValueAtTime(1320, now);
    sweep.frequency.exponentialRampToValueAtTime(85, now + 0.44);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1500, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + 0.44);
    filter.Q.setValueAtTime(3.0, now);

    sweepGain.gain.setValueAtTime(0.16, now);
    sweepGain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
    sweep.connect(filter);
    filter.connect(sweepGain);
    sweepGain.connect(out);
    sweep.start(now);
    sweep.stop(now + 0.48);

    // High-voltage electric crackle burst
    const crackle = ctx.createBufferSource();
    crackle.buffer = this.crackleNoiseBuffer;
    const cGain = ctx.createGain();
    cGain.gain.setValueAtTime(0.14, now);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    crackle.connect(cGain);
    cGain.connect(out);
    crackle.start(now);
  }

  public playOverclock(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const notes = [392, 523.25, 659.25, 1046.5];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.12, t + 0.14);
      gain.gain.setValueAtTime(0.1, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.19);
    });
  }

  public playComboChime(combo: number): void {
    const nowMs = performance.now();
    if (nowMs - this.lastComboMs < 300) return;
    const audio = this.ensureContext();
    if (!audio) return;
    this.lastComboMs = nowMs;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const semitones = Math.min(18, Math.max(0, combo - 1));
    const baseFreq = 440 * Math.pow(1.05946, semitones);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.25, now + 0.12);
    gain.gain.setValueAtTime(0.075, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playPing(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1280, now);
    osc.frequency.setValueAtTime(1760, now + 0.055);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playWallWeld(): void {
    const audio = this.ensureContext();
    if (!audio || !this.sizzleNoiseBuffer) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    // Arc-welding sizzle
    const sizzle = ctx.createBufferSource();
    sizzle.buffer = this.sizzleNoiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3000, now);
    bp.Q.setValueAtTime(2.0, now);

    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.11, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.29);
    sizzle.connect(bp);
    bp.connect(sGain);
    sGain.connect(out);
    sizzle.start(now);

    // Hydraulic/structural lock-in chime
    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.24);
    oGain.gain.setValueAtTime(0.1, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(oGain);
    oGain.connect(out);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public playCryoArc(): void {
    const nowMs = performance.now();
    if (nowMs - this.lastCryoMs < 110) return;
    const audio = this.ensureContext();
    if (!audio) return;
    this.lastCryoMs = nowMs;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1450, now);
    osc.frequency.exponentialRampToValueAtTime(720, now + 0.09);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playOrbitalBeam(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.72);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.78);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.8);

    const hi = ctx.createOscillator();
    const hiGain = ctx.createGain();
    hi.type = 'sine';
    hi.frequency.setValueAtTime(860, now);
    hi.frequency.exponentialRampToValueAtTime(320, now + 0.55);
    hiGain.gain.setValueAtTime(0.1, now);
    hiGain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    hi.connect(hiGain);
    hiGain.connect(out);
    hi.start(now);
    hi.stop(now + 0.62);
  }

  public playSapperBlast(): void {
    const audio = this.ensureContext();
    if (!audio || !this.blastNoiseBuffer) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.blastNoiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(620, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.19, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    src.connect(lp);
    lp.connect(gain);
    gain.connect(out);
    src.start(now);
  }

  public playNecroChant(): void {
    const nowMs = performance.now();
    if (nowMs - this.lastNecroMs < 800) return;
    const audio = this.ensureContext();
    if (!audio) return;
    this.lastNecroMs = nowMs;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.linearRampToValueAtTime(125, now + 0.45);
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.52);
  }

  public playTurretEvolve(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const notes = [440, 554.37, 659.25];
    notes.forEach((freq, i) => {
      const t = now + i * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.1, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.17);
    });
  }

  public playShotgun(): void {
    const audio = this.ensureContext();
    if (!audio || !this.blastNoiseBuffer) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = this.blastNoiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'lowpass';
    bp.frequency.setValueAtTime(1400, now);
    bp.frequency.exponentialRampToValueAtTime(220, now + 0.18);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.22, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    noise.connect(bp);
    bp.connect(ng);
    ng.connect(out);
    noise.start(now);
    noise.stop(now + 0.2);

    const thump = ctx.createOscillator();
    const tg = ctx.createGain();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(140, now);
    thump.frequency.exponentialRampToValueAtTime(42, now + 0.14);
    tg.gain.setValueAtTime(0.2, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    thump.connect(tg);
    tg.connect(out);
    thump.start(now);
    thump.stop(now + 0.16);
  }

  public playDash(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.16);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playBuildPlace(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.setValueAtTime(330, now + 0.045);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.15);
  }
}
