import * as THREE from 'three';

/**
 * Generates realistic procedural PBR CanvasTextures (diffuse + bump + soft radial light)
 * so surfaces look gritty, weathered, and organic rather than flat/vectorish.
 */
export class ProceduralTextures {
  public readonly ground: THREE.CanvasTexture;
  public readonly asphalt: THREE.CanvasTexture;
  public readonly asphaltBump: THREE.CanvasTexture;
  public readonly concrete: THREE.CanvasTexture;
  public readonly concreteBump: THREE.CanvasTexture;
  public readonly solarCell: THREE.CanvasTexture;
  public readonly helipad: THREE.CanvasTexture;
  public readonly container: THREE.CanvasTexture;
  public readonly hazardStripe: THREE.CanvasTexture;
  public readonly softLightPool: THREE.CanvasTexture;
  public readonly zombieSkin: THREE.CanvasTexture;
  public readonly zombieSkinBump: THREE.CanvasTexture;
  public readonly zombieCloth: THREE.CanvasTexture;

  constructor() {
    this.ground = this.createWastelandGround();
    this.asphalt = this.createAsphaltTexture(false);
    this.asphaltBump = this.createAsphaltTexture(true);
    this.concrete = this.createArmoredConcrete(false);
    this.concreteBump = this.createArmoredConcrete(true);
    this.solarCell = this.createSolarCellTexture();
    this.helipad = this.createHelipadTexture();
    this.container = this.createContainerTexture();
    this.hazardStripe = this.createHazardStripeTexture();
    this.softLightPool = this.createSoftLightPoolTexture();
    this.zombieSkin = this.createZombieSkinTexture(false);
    this.zombieSkinBump = this.createZombieSkinTexture(true);
    this.zombieCloth = this.createZombieClothTexture();
  }

  private createWastelandGround(): THREE.CanvasTexture {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#242a33';
    ctx.fillRect(0, 0, size, size);

    // Organic dirt/grass/gravel mottling
    for (let i = 0; i < 900; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = Math.random() * 18 + 4;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      const col =
        Math.random() > 0.6
          ? 'rgba(32, 44, 34, 0.25)'
          : Math.random() > 0.5
          ? 'rgba(52, 48, 44, 0.24)'
          : 'rgba(14, 18, 24, 0.3)';
      g.addColorStop(0, col);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fine mineral grit
    for (let i = 0; i < 8000; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      ctx.fillStyle =
        Math.random() > 0.5 ? 'rgba(140, 148, 160, 0.14)' : 'rgba(6, 9, 14, 0.35)';
      ctx.fillRect(x, y, 1.5, 1.5);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(16, 16);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createAsphaltTexture(isBump: boolean): THREE.CanvasTexture {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = isBump ? '#808080' : '#1f232a';
    ctx.fillRect(0, 0, size, size);

    // Dirt & gravel drift along road edges + weathered dark oil stains
    for (let i = 0; i < 110; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = Math.random() * 28 + 8;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      if (isBump) {
        g.addColorStop(0, Math.random() > 0.5 ? 'rgba(40,40,40,0.45)' : 'rgba(170,170,170,0.25)');
      } else {
        const roll = Math.random();
        const col =
          roll > 0.65
            ? 'rgba(58, 52, 44, 0.36)' // dirt & dried mud drift
            : roll > 0.3
            ? 'rgba(8, 10, 14, 0.52)' // dark oil/tar patch
            : 'rgba(65, 70, 78, 0.25)'; // worn aggregate
        g.addColorStop(0, col);
      }
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Coarse stone aggregate speckle
    for (let i = 0; i < 18000; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const v = Math.random();
      if (isBump) {
        const g = Math.floor(82 + v * 105);
        ctx.fillStyle = `rgb(${g},${g},${g})`;
      } else {
        ctx.fillStyle = v > 0.5 ? 'rgba(92, 98, 108, 0.26)' : 'rgba(8, 10, 14, 0.45)';
      }
      ctx.fillRect(x, y, 1.8, 1.8);
    }

    // Jagged deep road fracture cracks & spiderweb fissures
    ctx.strokeStyle = isBump ? '#151515' : 'rgba(5, 7, 10, 0.85)';
    for (let i = 0; i < 34; i++) {
      ctx.lineWidth = 1.4 + Math.random() * 1.8;
      ctx.beginPath();
      let x = Math.random() * size;
      let y = Math.random() * size;
      ctx.moveTo(x, y);
      for (let s = 0; s < 6; s++) {
        x += (Math.random() - 0.5) * 68;
        y += (Math.random() - 0.5) * 68;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Damaged asphalt potholes (dark rough sunken craters with gravel rim)
    for (let p = 0; p < 9; p++) {
      const px = 40 + Math.random() * (size - 80);
      const py = 40 + Math.random() * (size - 80);
      const pr = 12 + Math.random() * 18;
      ctx.fillStyle = isBump ? '#202020' : '#0d1015';
      ctx.beginPath();
      ctx.ellipse(px, py, pr, pr * 0.72, Math.random() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = isBump ? '#b0b0b0' : 'rgba(95, 90, 82, 0.55)';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 14);
    if (!isBump) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createArmoredConcrete(isBump: boolean): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = isBump ? '#808080' : '#3a4350';
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 3800; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      ctx.fillStyle =
        Math.random() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.14)';
      ctx.fillRect(x, y, 2, 2);
    }

    // Weathered concrete seam lines & grime
    ctx.strokeStyle = isBump ? '#303030' : 'rgba(12, 16, 22, 0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(3, 3, size - 6, size - 6);
    ctx.beginPath();
    ctx.moveTo(0, size / 2);
    ctx.lineTo(size, size / 2);
    ctx.moveTo(size / 2, 0);
    ctx.lineTo(size / 2, size);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    if (!isBump) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createSolarCellTexture(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#072244');
    grad.addColorStop(0.5, '#0e4278');
    grad.addColorStop(1, '#061c38');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(186, 230, 253, 0.42)';
    ctx.lineWidth = 2;
    for (let c = 1; c < 6; c++) {
      const x = (c / 6) * size;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, size);
      ctx.stroke();
    }
    for (let r = 1; r < 4; r++) {
      const y = (r / 4) * size;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }

    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, size - 8, size - 8);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createHelipadTexture(): THREE.CanvasTexture {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#1d2430';
    ctx.fillRect(0, 0, size, size);

    // Worn concrete speckle
    for (let i = 0; i < 4000; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.12)';
      ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
    }

    const cx = size / 2;
    const cy = size / 2;

    ctx.strokeStyle = 'rgba(245, 158, 11, 0.85)';
    ctx.lineWidth = 14;
    ctx.setLineDash([28, 18]);
    ctx.beginPath();
    ctx.arc(cx, cy, 218, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = 'rgba(226, 232, 240, 0.8)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, 174, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
    ctx.fillRect(cx - 72, cy - 86, 28, 172);
    ctx.fillRect(cx + 44, cy - 86, 28, 172);
    ctx.fillRect(cx - 72, cy - 14, 144, 28);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createContainerTexture(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#1b222c';
    ctx.fillRect(0, 0, size, size);

    for (let x = 0; x < size; x += 16) {
      ctx.fillStyle = '#27313f';
      ctx.fillRect(x, 0, 7, size);
      ctx.fillStyle = '#11161e';
      ctx.fillRect(x + 7, 0, 3, size);
    }

    ctx.fillStyle = '#d97706';
    ctx.fillRect(0, 36, size, 24);
    ctx.fillStyle = '#090d16';
    ctx.font = 'bold 16px monospace';
    ctx.fillText('₿ ASIC HYDRO-MINER', 18, 54);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createHazardStripeTexture(): THREE.CanvasTexture {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#ca8a04';
    ctx.fillRect(0, 0, size, size);

    ctx.fillStyle = '#18181b';
    for (let i = -size; i < size * 2; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 16, 0);
      ctx.lineTo(i - size + 16, size);
      ctx.lineTo(i - size, size);
      ctx.closePath();
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 1);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /** Smooth radial light falloff texture so streetlamp ground pools look realistically soft */
  private createSoftLightPoolTexture(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255, 241, 185, 0.92)');
    grad.addColorStop(0.32, 'rgba(253, 214, 118, 0.45)');
    grad.addColorStop(0.68, 'rgba(245, 178, 72, 0.14)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /** Mottled decaying flesh & bruised veins texture for realistic organic zombies */
  private createZombieSkinTexture(isBump: boolean): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = isBump ? '#808080' : '#8b957c';
    ctx.fillRect(0, 0, size, size);

    // Mottled pallor, bruising & wound patches
    for (let i = 0; i < 320; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = Math.random() * 18 + 5;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      if (isBump) {
        const shade = Math.random() > 0.5 ? 'rgba(200,200,200,0.35)' : 'rgba(50,50,50,0.4)';
        g.addColorStop(0, shade);
      } else {
        const roll = Math.random();
        const col =
          roll > 0.82
            ? 'rgba(110, 22, 22, 0.48)' // dried blood / laceration
            : roll > 0.45
            ? 'rgba(72, 82, 68, 0.35)' // necrotic pallor
            : 'rgba(148, 154, 128, 0.28)';
        g.addColorStop(0, col);
      }
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle dark veins
    ctx.strokeStyle = isBump ? 'rgba(40,40,40,0.5)' : 'rgba(42, 26, 36, 0.42)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 24; i++) {
      ctx.beginPath();
      let x = Math.random() * size;
      let y = Math.random() * size;
      ctx.moveTo(x, y);
      for (let s = 0; s < 4; s++) {
        x += (Math.random() - 0.5) * 32;
        y += (Math.random() - 0.5) * 32;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    if (!isBump) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /** Grimy tattered fabric with blood splatters for zombie clothing */
  private createZombieClothTexture(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#4b5563';
    ctx.fillRect(0, 0, size, size);

    // Woven fabric grain
    for (let y = 0; y < size; y += 3) {
      ctx.fillStyle = y % 6 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(0, y, size, 1);
    }

    // Grime & dried bloodstains
    for (let i = 0; i < 95; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = Math.random() * 20 + 6;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(
        0,
        Math.random() > 0.65 ? 'rgba(98, 16, 16, 0.55)' : 'rgba(20, 22, 26, 0.45)'
      );
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
}
