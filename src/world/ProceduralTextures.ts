import * as THREE from 'three';

/**
 * Generates crisp procedural CanvasTextures for PBR materials so ZomVibe
 * has rich surface detail without external image dependencies.
 */
export class ProceduralTextures {
  public readonly ground: THREE.CanvasTexture;
  public readonly concrete: THREE.CanvasTexture;
  public readonly solarCell: THREE.CanvasTexture;
  public readonly helipad: THREE.CanvasTexture;
  public readonly container: THREE.CanvasTexture;
  public readonly hazardStripe: THREE.CanvasTexture;

  constructor() {
    this.ground = this.createWastelandGround();
    this.concrete = this.createArmoredConcrete();
    this.solarCell = this.createSolarCellTexture();
    this.helipad = this.createHelipadTexture();
    this.container = this.createContainerTexture();
    this.hazardStripe = this.createHazardStripeTexture();
  }

  private createWastelandGround(): THREE.CanvasTexture {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#141a24';
    ctx.fillRect(0, 0, size, size);

    // Subtle rocky soil speckles & grit
    for (let i = 0; i < 6500; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = Math.random() * 2.2 + 0.5;
      const shade = Math.random() > 0.5 ? 'rgba(42, 54, 72, 0.35)' : 'rgba(8, 12, 18, 0.45)';
      ctx.fillStyle = shade;
      ctx.fillRect(x, y, r, r);
    }

    // Subtle cracked earth lines
    ctx.strokeStyle = 'rgba(7, 10, 16, 0.45)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 45; i++) {
      ctx.beginPath();
      let x = Math.random() * size;
      let y = Math.random() * size;
      ctx.moveTo(x, y);
      for (let s = 0; s < 4; s++) {
        x += (Math.random() - 0.5) * 48;
        y += (Math.random() - 0.5) * 48;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(14, 14);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createArmoredConcrete(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#253143';
    ctx.fillRect(0, 0, size, size);

    // Brushed metallic/concrete noise
    for (let i = 0; i < 2400; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(x, y, 2, 2);
    }

    // Industrial panel seams
    ctx.strokeStyle = 'rgba(9, 14, 23, 0.65)';
    ctx.lineWidth = 2;
    ctx.strokeRect(4, 4, size - 8, size - 8);
    ctx.beginPath();
    ctx.moveTo(0, size / 2);
    ctx.lineTo(size, size / 2);
    ctx.moveTo(size / 2, 0);
    ctx.lineTo(size / 2, size);
    ctx.stroke();

    // Corner rivets
    ctx.fillStyle = 'rgba(148, 163, 184, 0.35)';
    const pts = [14, size / 2 - 10, size / 2 + 10, size - 14];
    for (const px of pts) {
      for (const py of pts) {
        ctx.beginPath();
        ctx.arc(px, py, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createSolarCellTexture(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    // Deep photovoltaic silicon blue gradient
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#072a54');
    grad.addColorStop(0.5, '#0c4a8a');
    grad.addColorStop(1, '#062447');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Monocrystalline cell grid (6x4)
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.45)';
    ctx.lineWidth = 2;
    const cols = 6;
    const rows = 4;
    for (let c = 1; c < cols; c++) {
      const x = (c / cols) * size;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, size);
      ctx.stroke();
    }
    for (let r = 1; r < rows; r++) {
      const y = (r / rows) * size;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }

    // Fine silver collector fingers
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.16)';
    ctx.lineWidth = 1;
    for (let y = 8; y < size; y += 8) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }

    // Metallic border frame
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

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, size, size);

    const cx = size / 2;
    const cy = size / 2;

    // Outer dashed tactical ring
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 14;
    ctx.setLineDash([28, 18]);
    ctx.beginPath();
    ctx.arc(cx, cy, 218, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Inner glowing cyan landing circle
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, 174, 0, Math.PI * 2);
    ctx.stroke();

    // Bold "H" Helipad Icon
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(cx - 72, cy - 86, 28, 172);
    ctx.fillRect(cx + 44, cy - 86, 28, 172);
    ctx.fillRect(cx - 72, cy - 14, 144, 28);

    // Subtle label
    ctx.fillStyle = 'rgba(248, 250, 252, 0.7)';
    ctx.font = 'bold 26px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('DROPSHIP PAD 01', cx, cy + 135);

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

    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, size, size);

    // Vertical corrugated steel ribs
    for (let x = 0; x < size; x += 16) {
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(x, 0, 7, size);
      ctx.fillStyle = '#0b101b';
      ctx.fillRect(x + 7, 0, 3, size);
    }

    // Amber Bitcoin Mining Stripe across upper third
    ctx.fillStyle = '#f59e0b';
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

    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 0, size, size);

    ctx.fillStyle = '#0f172a';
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
}
