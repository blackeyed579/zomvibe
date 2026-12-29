import * as THREE from 'three';

function makeCanvas(w = 512, h = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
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
  tex.anisotropy = 4;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Tileable 2D value noise & FBM for organic rock, earth, asphalt, and water detail
function hash2i(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function tileNoise(u: number, v: number, period: number, seed: number): number {
  const x = u * period;
  const y = v * period;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const ix0 = ((x0 % period) + period) % period;
  const iy0 = ((y0 % period) + period) % period;
  const ix1 = (ix0 + 1) % period;
  const iy1 = (iy0 + 1) % period;
  const a = hash2i(ix0, iy0, seed);
  const b = hash2i(ix1, iy0, seed);
  const c = hash2i(ix0, iy1, seed);
  const d = hash2i(ix1, iy1, seed);
  return (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy;
}

function fbmTile(u: number, v: number, seed: number): number {
  return (
    tileNoise(u, v, 8, seed) * 0.45 +
    tileNoise(u, v, 16, seed + 17) * 0.28 +
    tileNoise(u, v, 32, seed + 41) * 0.17 +
    tileNoise(u, v, 64, seed + 79) * 0.1
  );
}

// Sobel height-field to tangent-space NormalMap generator (gives AAA relief under SpotLights & Sun!)
function buildNormalFromHeight(
  height: Float32Array,
  w: number,
  h: number,
  strength: number,
  repeatX: number,
  repeatY: number
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;
  const idx = (x: number, y: number) => (((y + h) % h) * w + ((x + w) % w));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = height[idx(x - 1, y - 1)];
      const t = height[idx(x, y - 1)];
      const tr = height[idx(x + 1, y - 1)];
      const l = height[idx(x - 1, y)];
      const r = height[idx(x + 1, y)];
      const bl = height[idx(x - 1, y + 1)];
      const b = height[idx(x, y + 1)];
      const br = height[idx(x + 1, y + 1)];
      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz) || 1;
      const p = (y * w + x) * 4;
      data[p + 0] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      data[p + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      data[p + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      data[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finalizeTexture(c, repeatX, repeatY, false);
}

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
}

let cacheGround: PbrTextureSet | null = null;
let cacheAsphalt: PbrTextureSet | null = null;
let cacheWater: PbrTextureSet | null = null;
let cacheConcrete: PbrTextureSet | null = null;
let cacheMetal: PbrTextureSet | null = null;
let cacheSolar: THREE.CanvasTexture | null = null;
let cacheSkyscraper: THREE.CanvasTexture | null = null;
let cacheSkyDay: THREE.CanvasTexture | null = null;
let cacheSkyNight: THREE.CanvasTexture | null = null;
let cacheSoftGlow: THREE.CanvasTexture | null = null;

export function getTerrainGroundPbr(): PbrTextureSet {
  if (cacheGround) return cacheGround;
  const w = 256;
  const h = 256;
  const [c, ctx] = makeCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const height = new Float32Array(w * h);

  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const base = fbmTile(u, v, 11);
      // Geological strata ridges + scattered grit pebbles
      const strata = Math.sin(v * Math.PI * 16 + base * 5.0) * 0.5 + 0.5;
      const grit = tileNoise(u, v, 64, 99);
      const val = base * 0.62 + strata * 0.22 + grit * 0.16;
      height[y * w + x] = val;

      // Neutral high-contrast tonal base so terrain vertex colors stay vivid & tactile
      const lum = Math.round(158 + val * 92);
      const p = (y * w + x) * 4;
      img.data[p + 0] = Math.min(255, lum + 5);
      img.data[p + 1] = Math.min(255, lum);
      img.data[p + 2] = Math.max(0, lum - 7);
      img.data[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  cacheGround = {
    map: finalizeTexture(c, 12, 8, true),
    normalMap: buildNormalFromHeight(height, w, h, 3.2, 12, 8),
  };
  return cacheGround;
}

export function getTerrainGroundTexture(): THREE.CanvasTexture {
  return getTerrainGroundPbr().map;
}

export function getRoadAsphaltPbr(): PbrTextureSet {
  if (cacheAsphalt) return cacheAsphalt;
  const w = 256;
  const h = 256;
  const [c, ctx] = makeCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const height = new Float32Array(w * h);

  for (let y = 0; y < h; y++) {
    const v = y / h;
    // Darker tire wear tracks along lane centers
    const tireWear =
      Math.exp(-Math.pow((v - 0.3) / 0.1, 2)) + Math.exp(-Math.pow((v - 0.7) / 0.1, 2));
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const coarse = fbmTile(u, v, 37);
      const fine = tileNoise(u, v, 64, 53);
      const crackVal = Math.abs(fbmTile(u * 1.0, v * 1.0, 123) - 0.5);
      const isCrack = crackVal < 0.016 ? 1 : 0;
      const elev = coarse * 0.45 + fine * 0.55 - isCrack * 0.65;
      height[y * w + x] = elev;

      const base = 36 + coarse * 26 + fine * 14 - tireWear * 9 - isCrack * 24;
      const p = (y * w + x) * 4;
      img.data[p + 0] = Math.max(12, Math.min(255, Math.round(base)));
      img.data[p + 1] = Math.max(14, Math.min(255, Math.round(base + 2)));
      img.data[p + 2] = Math.max(18, Math.min(255, Math.round(base + 5)));
      img.data[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Weathered shoulder white lines
  ctx.fillStyle = 'rgba(226, 232, 240, 0.58)';
  ctx.fillRect(0, 15, 256, 7);
  ctx.fillRect(0, 234, 256, 7);

  // Weathered amber dashed highway centerline
  ctx.fillStyle = 'rgba(245, 158, 11, 0.85)';
  for (let x = 0; x < 256; x += 64) {
    ctx.fillRect(x + 8, 123, 34, 10);
  }
  // Subtle grime patches over paint
  for (let i = 0; i < 180; i++) {
    const px = hash2i(i, 3, 71) * 256;
    const py = hash2i(i, 7, 71) * 256;
    ctx.fillStyle = 'rgba(20, 24, 30, 0.28)';
    ctx.fillRect(px, py, 5, 3);
  }

  cacheAsphalt = {
    map: finalizeTexture(c, 8, 1, true),
    normalMap: buildNormalFromHeight(height, w, h, 2.8, 8, 1),
  };
  return cacheAsphalt;
}

export function getRoadAsphaltTexture(): THREE.CanvasTexture {
  return getRoadAsphaltPbr().map;
}

export function getWaterPbr(): PbrTextureSet {
  if (cacheWater) return cacheWater;
  const w = 256;
  const h = 256;
  const [c, ctx] = makeCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const height = new Float32Array(w * h);

  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const n1 = tileNoise(u, v, 8, 201);
      const n2 = tileNoise(u, v, 24, 211);
      const wave = Math.sin(u * Math.PI * 10 + n1 * 4.0) * 0.5 + 0.5;
      const val = wave * 0.55 + n2 * 0.45;
      height[y * w + x] = val;

      const p = (y * w + x) * 4;
      img.data[p + 0] = Math.round(14 + val * 42);
      img.data[p + 1] = Math.round(88 + val * 92);
      img.data[p + 2] = Math.round(126 + val * 98);
      img.data[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  cacheWater = {
    map: finalizeTexture(c, 5, 2, true),
    normalMap: buildNormalFromHeight(height, w, h, 2.4, 5, 2),
  };
  return cacheWater;
}

export function getWaterTexture(): THREE.CanvasTexture {
  return getWaterPbr().map;
}

export function getConcretePbr(): PbrTextureSet {
  if (cacheConcrete) return cacheConcrete;
  const w = 256;
  const h = 256;
  const [c, ctx] = makeCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const height = new Float32Array(w * h);

  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const n = fbmTile(u, v, 307);
      const seam = x % 64 < 2 || y % 64 < 2 ? 0.5 : 0;
      const val = n - seam;
      height[y * w + x] = val;
      const lum = Math.max(55, Math.min(220, Math.round(122 + val * 62)));
      const p = (y * w + x) * 4;
      img.data[p + 0] = lum;
      img.data[p + 1] = lum + 2;
      img.data[p + 2] = lum + 5;
      img.data[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  cacheConcrete = {
    map: finalizeTexture(c, 5, 3, true),
    normalMap: buildNormalFromHeight(height, w, h, 2.2, 5, 3),
  };
  return cacheConcrete;
}

export function getConcreteTexture(): THREE.CanvasTexture {
  return getConcretePbr().map;
}

export function getMetalArmorPbr(): PbrTextureSet {
  if (cacheMetal) return cacheMetal;
  const w = 256;
  const h = 256;
  const [c, ctx] = makeCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const height = new Float32Array(w * h);

  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const brush = tileNoise(u * 0.25, v, 32, 401);
      const grime = fbmTile(u, v, 419);
      const panel = x % 128 < 2 || y % 128 < 2 ? -0.45 : 0;
      // Corner rivets
      const rx = (x % 128) - 10;
      const ry = (y % 128) - 10;
      const rivet = rx * rx + ry * ry < 9 ? 0.55 : 0;
      const val = brush * 0.35 + grime * 0.4 + panel + rivet;
      height[y * w + x] = val;
      const lum = Math.max(45, Math.min(210, Math.round(115 + val * 56)));
      const rust = grime > 0.66 ? 18 : 0;
      const p = (y * w + x) * 4;
      img.data[p + 0] = Math.min(255, lum + rust);
      img.data[p + 1] = lum;
      img.data[p + 2] = Math.max(30, lum - rust * 0.6);
      img.data[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  cacheMetal = {
    map: finalizeTexture(c, 2, 2, true),
    normalMap: buildNormalFromHeight(height, w, h, 2.5, 2, 2),
  };
  return cacheMetal;
}

export function getSolarPanelTexture(): THREE.CanvasTexture {
  if (cacheSolar) return cacheSolar;
  const [c, ctx] = makeCanvas(256, 256);
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#09243d');
  grad.addColorStop(0.5, '#0b4a78');
  grad.addColorStop(1, '#083358');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(224, 242, 254, 0.78)';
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
  ctx.strokeStyle = 'rgba(186, 230, 253, 0.25)';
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
  ctx.fillStyle = '#0c1322';
  ctx.fillRect(0, 0, 256, 256);

  for (let row = 0; row < 20; row++) {
    for (let col = 0; col < 10; col++) {
      const lit = hash2i(col * 3 + 1, row * 7 + 5, 555);
      if (lit > 0.38) {
        const warm = hash2i(col + 17, row + 9, 557) > 0.48;
        ctx.fillStyle = warm ? 'rgba(253, 224, 71, 0.88)' : 'rgba(125, 211, 252, 0.82)';
      } else {
        ctx.fillStyle = 'rgba(30, 41, 59, 0.72)';
      }
      ctx.fillRect(col * 25 + 4, row * 12 + 3, 17, 6);
    }
  }
  cacheSkyscraper = finalizeTexture(c, 1, 2, true);
  return cacheSkyscraper;
}

export function getSkyDomeTexture(night: boolean): THREE.CanvasTexture {
  if (!night && cacheSkyDay) return cacheSkyDay;
  if (night && cacheSkyNight) return cacheSkyNight;
  const [c, ctx] = makeCanvas(512, 256);
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  if (night) {
    g.addColorStop(0.0, '#040814');
    g.addColorStop(0.42, '#0b162d');
    g.addColorStop(0.54, '#1b2b4a');
    g.addColorStop(0.62, '#3a2c38'); // distant urban LA horizon glow
    g.addColorStop(1.0, '#090c14');
  } else {
    g.addColorStop(0.0, '#1e4a7a');
    g.addColorStop(0.36, '#4f86b8');
    g.addColorStop(0.52, '#d8a679'); // California golden-hour desert horizon!
    g.addColorStop(0.62, '#b07b56');
    g.addColorStop(1.0, '#2c2520');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);

  if (night) {
    // Crisp starfield in upper sky hemisphere
    for (let i = 0; i < 240; i++) {
      const x = hash2i(i, 1, 901) * 512;
      const y = hash2i(i, 2, 901) * 112;
      const a = 0.35 + hash2i(i, 3, 901) * 0.65;
      const r = hash2i(i, 4, 901) > 0.85 ? 1.5 : 0.9;
      ctx.fillStyle = `rgba(226, 232, 240, ${a.toFixed(2)})`;
      ctx.fillRect(x, y, r, r);
    }
    // Warm glowing moon halo
    const mg = ctx.createRadialGradient(380, 62, 3, 380, 62, 36);
    mg.addColorStop(0, 'rgba(241, 245, 249, 0.95)');
    mg.addColorStop(0.22, 'rgba(186, 230, 253, 0.45)');
    mg.addColorStop(1, 'rgba(186, 230, 253, 0)');
    ctx.fillStyle = mg;
    ctx.fillRect(340, 22, 80, 80);
  } else {
    // High desert sun glow
    const sg = ctx.createRadialGradient(130, 96, 4, 130, 96, 62);
    sg.addColorStop(0, 'rgba(255, 251, 235, 0.95)');
    sg.addColorStop(0.25, 'rgba(253, 224, 71, 0.45)');
    sg.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = sg;
    ctx.fillRect(64, 30, 132, 132);
  }

  const tex = finalizeTexture(c, 1, 1, true);
  if (night) cacheSkyNight = tex;
  else cacheSkyDay = tex;
  return tex;
}

export function getSoftGlowTexture(): THREE.CanvasTexture {
  if (cacheSoftGlow) return cacheSoftGlow;
  const [c, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  g.addColorStop(0.35, 'rgba(255, 244, 200, 0.55)');
  g.addColorStop(0.7, 'rgba(255, 210, 120, 0.16)');
  g.addColorStop(1, 'rgba(255, 200, 100, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  cacheSoftGlow = finalizeTexture(c, 1, 1, true);
  return cacheSoftGlow;
}
