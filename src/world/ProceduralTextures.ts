import * as THREE from 'three';

/**
 * Generates procedural PBR CanvasTextures (diffuse + bump + soft radial light)
 * using fast direct ImageData pixel buffers (< 10ms on Safari WebKit).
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

  private createPrng(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  private clampByte(v: number): number {
    return v < 0 ? 0 : v > 255 ? 255 : v | 0;
  }

  private createWastelandGround(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const img = ctx.createImageData(size, size);
    const data = img.data;
    const rand = this.createPrng(101);

    // Precompute smooth coarse mottle grid (16x16) for fast bilinear organic blotches
    const grid = 16;
    const mottle = new Float32Array(grid * grid);
    for (let i = 0; i < mottle.length; i++) {
      mottle[i] = rand();
    }

    for (let y = 0; y < size; y++) {
      const gy = (y / size) * grid;
      const y0 = Math.floor(gy) % grid;
      const y1 = (y0 + 1) % grid;
      const fy = gy - Math.floor(gy);
      for (let x = 0; x < size; x++) {
        const gx = (x / size) * grid;
        const x0 = Math.floor(gx) % grid;
        const x1 = (x0 + 1) % grid;
        const fx = gx - Math.floor(gx);

        const m00 = mottle[y0 * grid + x0];
        const m10 = mottle[y0 * grid + x1];
        const m01 = mottle[y1 * grid + x0];
        const m11 = mottle[y1 * grid + x1];
        const m =
          (m00 * (1 - fx) + m10 * fx) * (1 - fy) +
          (m01 * (1 - fx) + m11 * fx) * fy;

        const grit = (rand() - 0.5) * 26;
        let r = 36 + (m - 0.5) * 14 + grit;
        let g = 42 + (m - 0.5) * 18 + grit;
        let b = 51 + (0.5 - m) * 12 + grit;

        if (m > 0.65) {
          g += 6;
        } else if (m < 0.35) {
          r -= 6;
          g -= 6;
          b -= 6;
        }

        const idx = (y * size + x) * 4;
        data[idx] = this.clampByte(r);
        data[idx + 1] = this.clampByte(g);
        data[idx + 2] = this.clampByte(b);
        data[idx + 3] = 255;
      }
    }

    ctx.putImageData(img, 0, 0);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(18, 18);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createAsphaltTexture(isBump: boolean): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const img = ctx.createImageData(size, size);
    const data = img.data;
    const rand = this.createPrng(202);

    const grid = 12;
    const mottle = new Float32Array(grid * grid);
    for (let i = 0; i < mottle.length; i++) {
      mottle[i] = rand();
    }

    for (let y = 0; y < size; y++) {
      const gy = (y / size) * grid;
      const y0 = Math.floor(gy) % grid;
      const y1 = (y0 + 1) % grid;
      const fy = gy - Math.floor(gy);
      for (let x = 0; x < size; x++) {
        const gx = (x / size) * grid;
        const x0 = Math.floor(gx) % grid;
        const x1 = (x0 + 1) % grid;
        const fx = gx - Math.floor(gx);

        const m =
          (mottle[y0 * grid + x0] * (1 - fx) + mottle[y0 * grid + x1] * fx) * (1 - fy) +
          (mottle[y1 * grid + x0] * (1 - fx) + mottle[y1 * grid + x1] * fx) * fy;

        const speckle = rand();
        const idx = (y * size + x) * 4;

        if (isBump) {
          const base = 126 + (m - 0.5) * 40 + (speckle - 0.5) * 68;
          const v = this.clampByte(base);
          data[idx] = v;
          data[idx + 1] = v;
          data[idx + 2] = v;
          data[idx + 3] = 255;
        } else {
          const coarse = (speckle - 0.5) * 30;
          let r = 31 + (m > 0.65 ? 14 : m < 0.32 ? -10 : 0) + coarse;
          let g = 35 + (m > 0.65 ? 10 : m < 0.32 ? -10 : 0) + coarse;
          let b = 42 + (m > 0.65 ? 4 : m < 0.32 ? -10 : 0) + coarse;
          data[idx] = this.clampByte(r);
          data[idx + 1] = this.clampByte(g);
          data[idx + 2] = this.clampByte(b);
          data[idx + 3] = 255;
        }
      }
    }

    ctx.putImageData(img, 0, 0);

    // Jagged deep road fracture cracks & spiderweb fissures
    ctx.strokeStyle = isBump ? '#151515' : 'rgba(5, 7, 10, 0.85)';
    for (let i = 0; i < 16; i++) {
      ctx.lineWidth = 1.0 + rand() * 1.3;
      ctx.beginPath();
      let x = rand() * size;
      let y = rand() * size;
      ctx.moveTo(x, y);
      for (let s = 0; s < 5; s++) {
        x += (rand() - 0.5) * 38;
        y += (rand() - 0.5) * 38;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Damaged asphalt potholes (dark rough sunken craters with gravel rim)
    for (let p = 0; p < 6; p++) {
      const px = 24 + rand() * (size - 48);
      const py = 24 + rand() * (size - 48);
      const pr = 7 + rand() * 10;
      ctx.fillStyle = isBump ? '#202020' : '#0d1015';
      ctx.beginPath();
      ctx.ellipse(px, py, pr, pr * 0.72, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = isBump ? '#b0b0b0' : 'rgba(95, 90, 82, 0.55)';
      ctx.lineWidth = 1.4;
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
    const img = ctx.createImageData(size, size);
    const data = img.data;
    const rand = this.createPrng(303);

    for (let i = 0; i < data.length; i += 4) {
      const n = (rand() - 0.5) * 22;
      if (isBump) {
        const v = this.clampByte(128 + n);
        data[i] = v;
        data[i + 1] = v;
        data[i + 2] = v;
      } else {
        data[i] = this.clampByte(58 + n);
        data[i + 1] = this.clampByte(67 + n);
        data[i + 2] = this.clampByte(80 + n);
      }
      data[i + 3] = 255;
    }

    ctx.putImageData(img, 0, 0);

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
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const img = ctx.createImageData(size, size);
    const data = img.data;
    const rand = this.createPrng(404);

    for (let i = 0; i < data.length; i += 4) {
      const n = (rand() - 0.5) * 16;
      data[i] = this.clampByte(29 + n);
      data[i + 1] = this.clampByte(36 + n);
      data[i + 2] = this.clampByte(48 + n);
      data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);

    const cx = size / 2;
    const cy = size / 2;

    ctx.strokeStyle = 'rgba(245, 158, 11, 0.85)';
    ctx.lineWidth = 7;
    ctx.setLineDash([14, 9]);
    ctx.beginPath();
    ctx.arc(cx, cy, 109, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = 'rgba(226, 232, 240, 0.8)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, 87, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
    ctx.fillRect(cx - 36, cy - 43, 14, 86);
    ctx.fillRect(cx + 22, cy - 43, 14, 86);
    ctx.fillRect(cx - 36, cy - 7, 72, 14);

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
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const img = ctx.createImageData(size, size);
    const data = img.data;
    const rand = this.createPrng(505);

    const grid = 10;
    const mottleA = new Float32Array(grid * grid);
    const mottleB = new Float32Array(grid * grid);
    for (let i = 0; i < mottleA.length; i++) {
      mottleA[i] = rand();
      mottleB[i] = rand();
    }

    for (let y = 0; y < size; y++) {
      const gy = (y / size) * grid;
      const y0 = Math.floor(gy) % grid;
      const y1 = (y0 + 1) % grid;
      const fy = gy - Math.floor(gy);
      for (let x = 0; x < size; x++) {
        const gx = (x / size) * grid;
        const x0 = Math.floor(gx) % grid;
        const x1 = (x0 + 1) % grid;
        const fx = gx - Math.floor(gx);

        const ma =
          (mottleA[y0 * grid + x0] * (1 - fx) + mottleA[y0 * grid + x1] * fx) * (1 - fy) +
          (mottleA[y1 * grid + x0] * (1 - fx) + mottleA[y1 * grid + x1] * fx) * fy;
        const mb =
          (mottleB[y0 * grid + x0] * (1 - fx) + mottleB[y0 * grid + x1] * fx) * (1 - fy) +
          (mottleB[y1 * grid + x0] * (1 - fx) + mottleB[y1 * grid + x1] * fx) * fy;

        const grain = (rand() - 0.5) * 18;
        const idx = (y * size + x) * 4;

        if (isBump) {
          const v = this.clampByte(128 + (ma - 0.5) * 70 + grain);
          data[idx] = v;
          data[idx + 1] = v;
          data[idx + 2] = v;
        } else {
          let r = 139 + (ma - 0.5) * 32 + grain;
          let g = 149 + (ma - 0.5) * 28 + grain;
          let b = 124 + (ma - 0.5) * 22 + grain;
          if (mb > 0.72) {
            // Dried blood / bruise patch
            r = 118 + grain * 0.5;
            g = 42 + grain * 0.5;
            b = 42 + grain * 0.5;
          } else if (ma < 0.34) {
            r -= 28;
            g -= 22;
            b -= 20;
          }
          data[idx] = this.clampByte(r);
          data[idx + 1] = this.clampByte(g);
          data[idx + 2] = this.clampByte(b);
        }
        data[idx + 3] = 255;
      }
    }

    ctx.putImageData(img, 0, 0);

    // Subtle dark veins
    ctx.strokeStyle = isBump ? 'rgba(40,40,40,0.5)' : 'rgba(42, 26, 36, 0.42)';
    ctx.lineWidth = 1.0;
    for (let i = 0; i < 14; i++) {
      ctx.beginPath();
      let x = rand() * size;
      let y = rand() * size;
      ctx.moveTo(x, y);
      for (let s = 0; s < 3; s++) {
        x += (rand() - 0.5) * 24;
        y += (rand() - 0.5) * 24;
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
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const img = ctx.createImageData(size, size);
    const data = img.data;
    const rand = this.createPrng(606);

    const grid = 8;
    const stains = new Float32Array(grid * grid);
    for (let i = 0; i < stains.length; i++) {
      stains[i] = rand();
    }

    for (let y = 0; y < size; y++) {
      const gy = (y / size) * grid;
      const y0 = Math.floor(gy) % grid;
      const y1 = (y0 + 1) % grid;
      const fy = gy - Math.floor(gy);
      const weave = y % 4 === 0 ? 6 : y % 2 === 0 ? -7 : 0;

      for (let x = 0; x < size; x++) {
        const gx = (x / size) * grid;
        const x0 = Math.floor(gx) % grid;
        const x1 = (x0 + 1) % grid;
        const fx = gx - Math.floor(gx);

        const s =
          (stains[y0 * grid + x0] * (1 - fx) + stains[y0 * grid + x1] * fx) * (1 - fy) +
          (stains[y1 * grid + x0] * (1 - fx) + stains[y1 * grid + x1] * fx) * fy;

        const grain = (rand() - 0.5) * 14 + weave;
        let r = 75 + grain;
        let g = 85 + grain;
        let b = 99 + grain;
        if (s > 0.7) {
          r = 98 + grain * 0.5;
          g = 24 + grain * 0.5;
          b = 24 + grain * 0.5;
        } else if (s < 0.34) {
          r -= 24;
          g -= 24;
          b -= 24;
        }

        const idx = (y * size + x) * 4;
        data[idx] = this.clampByte(r);
        data[idx + 1] = this.clampByte(g);
        data[idx + 2] = this.clampByte(b);
        data[idx + 3] = 255;
      }
    }

    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
}
