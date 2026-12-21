import * as THREE from 'three';

function makeCanvas(w = 256, h = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  srgb = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Fast deterministic hash for repeatable procedural grain
function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

let cacheGround: THREE.CanvasTexture | null = null;
let cacheAsphalt: THREE.CanvasTexture | null = null;
let cacheWater: THREE.CanvasTexture | null = null;
let cacheSolar: THREE.CanvasTexture | null = null;
let cacheSkyscraper: THREE.CanvasTexture | null = null;
let cacheConcrete: THREE.CanvasTexture | null = null;

export function getTerrainGroundTexture(): THREE.CanvasTexture {
  if (cacheGround) return cacheGround;
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(0, 0, 256, 256);

  // Layered mineral grain & rocky strata lines (multiplied gently with vertex colors)
  for (let i = 0; i < 4200; i++) {
    const x = hash2(i, 1) * 256;
    const y = hash2(i, 2) * 256;
    const r = 1 + hash2(i, 3) * 3.5;
    const v = 185 + Math.floor(hash2(i, 4) * 65);
    ctx.fillStyle = `rgba(${v},${v - 4},${v - 10},0.22)`;
    ctx.fillRect(x, y, r, r * 0.75);
  }
  ctx.strokeStyle = 'rgba(90,78,66,0.16)';
  ctx.lineWidth = 1.5;
  for (let y = 8; y < 256; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= 256; x += 32) {
      ctx.lineTo(x, y + (hash2(x, y) - 0.5) * 6);
    }
    ctx.stroke();
  }
  cacheGround = finalizeTexture(c, 10, 7, true);
  return cacheGround;
}

export function getRoadAsphaltTexture(): THREE.CanvasTexture {
  if (cacheAsphalt) return cacheAsphalt;
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#2c313a';
  ctx.fillRect(0, 0, 256, 256);

  // Asphalt aggregate speckle
  for (let i = 0; i < 3600; i++) {
    const x = hash2(i, 9) * 256;
    const y = hash2(i, 11) * 256;
    const g = 34 + Math.floor(hash2(i, 13) * 36);
    ctx.fillStyle = `rgb(${g},${g + 2},${g + 6})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Crisp highway edge shoulder lines (V = across road width)
  ctx.fillStyle = 'rgba(226, 232, 240, 0.75)';
  ctx.fillRect(0, 14, 256, 8);
  ctx.fillRect(0, 234, 256, 8);

  // Dashed amber US highway centerline (U = along road length)
  ctx.fillStyle = '#fbbf24';
  for (let x = 0; x < 256; x += 64) {
    ctx.fillRect(x + 8, 122, 34, 12);
  }

  // Subtle weathered cracks
  ctx.strokeStyle = 'rgba(15, 18, 24, 0.55)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(40, 20);
  ctx.lineTo(54, 72);
  ctx.lineTo(48, 118);
  ctx.moveTo(190, 235);
  ctx.lineTo(176, 182);
  ctx.lineTo(188, 145);
  ctx.stroke();

  cacheAsphalt = finalizeTexture(c, 8, 1, true);
  return cacheAsphalt;
}

export function getWaterTexture(): THREE.CanvasTexture {
  if (cacheWater) return cacheWater;
  const [c, ctx] = makeCanvas(256, 256);
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#0c4a6e');
  grad.addColorStop(0.5, '#0369a1');
  grad.addColorStop(1, '#0891b2');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Shimmering current streaks
  for (let i = 0; i < 65; i++) {
    const x = hash2(i, 21) * 256;
    const y = hash2(i, 22) * 256;
    const w = 22 + hash2(i, 23) * 48;
    ctx.fillStyle = `rgba(186, 230, 253, ${0.12 + hash2(i, 24) * 0.24})`;
    ctx.beginPath();
    ctx.ellipse(x, y, w * 0.5, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  cacheWater = finalizeTexture(c, 4, 2, true);
  return cacheWater;
}

export function getSolarPanelTexture(): THREE.CanvasTexture {
  if (cacheSolar) return cacheSolar;
  const [c, ctx] = makeCanvas(256, 256);
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#0c4a6e');
  grad.addColorStop(0.5, '#0284c7');
  grad.addColorStop(1, '#075985');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Cell busbars
  ctx.strokeStyle = 'rgba(224, 242, 254, 0.72)';
  ctx.lineWidth = 3;
  for (let x = 0; x <= 256; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  for (let y = 0; y <= 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  // Thin silver micro-grid lines
  ctx.strokeStyle = 'rgba(186, 230, 253, 0.28)';
  ctx.lineWidth = 1;
  for (let y = 16; y < 256; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  cacheSolar = finalizeTexture(c, 1, 1, true);
  return cacheSolar;
}

export function getSkyscraperTexture(): THREE.CanvasTexture {
  if (cacheSkyscraper) return cacheSkyscraper;
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 256, 256);

  for (let row = 0; row < 20; row++) {
    for (let col = 0; col < 10; col++) {
      const lit = hash2(col * 3 + 1, row * 7 + 5);
      if (lit > 0.34) {
        const warm = hash2(col + 17, row + 9) > 0.55;
        ctx.fillStyle = warm ? 'rgba(254, 240, 138, 0.85)' : 'rgba(125, 211, 252, 0.82)';
      } else {
        ctx.fillStyle = 'rgba(30, 41, 59, 0.7)';
      }
      ctx.fillRect(col * 25 + 4, row * 12 + 3, 18, 7);
    }
  }
  cacheSkyscraper = finalizeTexture(c, 1, 2, true);
  return cacheSkyscraper;
}

export function getConcreteTexture(): THREE.CanvasTexture {
  if (cacheConcrete) return cacheConcrete;
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#949aa3';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 2800; i++) {
    const x = hash2(i, 31) * 256;
    const y = hash2(i, 32) * 256;
    const g = 120 + Math.floor(hash2(i, 33) * 55);
    ctx.fillStyle = `rgba(${g},${g + 2},${g + 5},0.25)`;
    ctx.fillRect(x, y, 2.5, 2.5);
  }
  // Expansion joints
  ctx.strokeStyle = 'rgba(51, 65, 85, 0.35)';
  ctx.lineWidth = 2;
  for (let x = 64; x < 256; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  for (let y = 64; y < 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  cacheConcrete = finalizeTexture(c, 4, 2, true);
  return cacheConcrete;
}
