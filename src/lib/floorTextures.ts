import * as THREE from 'three';
import type { FlooringProduct } from '../data/products';

interface FloorTextureInfo {
  texture: THREE.CanvasTexture;
  tileMeters: number;
  roughness: number;
  metalness: number;
}

const cache = new Map<string, FloorTextureInfo>();

function makeRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function mix(a: string, b: string, t: number): string {
  const ca = new THREE.Color(a);
  const cb = new THREE.Color(b);
  return `#${ca.lerp(cb, t).getHexString()}`;
}

function drawWood(ctx: CanvasRenderingContext2D, p: FlooringProduct, rng: () => number, tileWood: boolean) {
  const S = 512;
  const [base, dark, light, deeper] = p.palette;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, S, S);
  const rows = tileWood ? 4 : p.pattern === 'lvp' ? 6 : 7;
  const rowH = S / rows;
  for (let r = 0; r < rows; r += 1) {
    const y0 = r * rowH;
    const offset = Math.floor(rng() * 180);
    let x = -offset;
    while (x < S) {
      const segW = 150 + rng() * 170;
      const tone = rng();
      const fill = tone < 0.34 ? mix(base, dark, 0.35 + rng() * 0.25) : tone < 0.68 ? mix(base, light, 0.25 + rng() * 0.35) : mix(base, dark, rng() * 0.18);
      ctx.fillStyle = fill;
      ctx.fillRect(x, y0 + 1.2, segW - 1.5, rowH - 2.4);
      // Grain lines
      const grains = 5 + Math.floor(rng() * 5);
      for (let g = 0; g < grains; g += 1) {
        const gy = y0 + 5 + rng() * (rowH - 10);
        ctx.strokeStyle = rng() > 0.5 ? deeper : light;
        ctx.globalAlpha = 0.08 + rng() * 0.13;
        ctx.lineWidth = 0.7 + rng() * 1.2;
        ctx.beginPath();
        ctx.moveTo(x + 4, gy);
        ctx.bezierCurveTo(x + segW * 0.3, gy + (rng() - 0.5) * 6, x + segW * 0.65, gy + (rng() - 0.5) * 7, x + segW - 4, gy + (rng() - 0.5) * 4);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // Knot
      if (rng() > 0.78) {
        const kx = x + 25 + rng() * (segW - 50);
        const ky = y0 + rowH * (0.3 + rng() * 0.4);
        ctx.strokeStyle = deeper;
        ctx.globalAlpha = 0.22;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(kx, ky, 5 + rng() * 5, 2.5 + rng() * 2.5, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      // End joint
      ctx.fillStyle = deeper;
      ctx.globalAlpha = 0.5;
      ctx.fillRect(x + segW - 1.3, y0, 1.6, rowH);
      ctx.globalAlpha = 1;
      x += segW;
    }
    ctx.fillStyle = deeper;
    ctx.globalAlpha = 0.58;
    ctx.fillRect(0, y0, S, tileWood ? 2.4 : 1.5);
    ctx.globalAlpha = 1;
    ctx.fillStyle = light;
    ctx.globalAlpha = 0.14;
    ctx.fillRect(0, y0 + 2, S, 2);
    ctx.globalAlpha = 1;
  }
  if (tileWood) {
    ctx.fillStyle = deeper;
    ctx.globalAlpha = 0.5;
    for (let r = 0; r < rows; r += 1) {
      for (let k = 0; k < 2; k += 1) {
        ctx.fillRect(128 + k * 256, r * rowH, 2.2, rowH);
      }
    }
    ctx.globalAlpha = 1;
  }
}

function drawTile(ctx: CanvasRenderingContext2D, p: FlooringProduct, rng: () => number, n: number, grout: boolean) {
  const S = 512;
  const [base, dark, light, deeper] = p.palette;
  ctx.fillStyle = grout ? mix(deeper, dark, 0.4) : base;
  ctx.fillRect(0, 0, S, S);
  const cell = S / n;
  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1) {
      const g = grout ? (p.pattern === 'sheet' ? 1 : 3) : 0;
      const tone = rng();
      ctx.fillStyle = tone < 0.4 ? mix(base, light, 0.2 + rng() * 0.25) : mix(base, dark, 0.1 + rng() * 0.22);
      ctx.fillRect(x * cell + g, y * cell + g, cell - g * 2, cell - g * 2);
      // Mottling
      for (let i = 0; i < 22; i += 1) {
        const rx = x * cell + g + rng() * (cell - g * 2);
        const ry = y * cell + g + rng() * (cell - g * 2);
        const rr = 4 + rng() * (cell * 0.16);
        ctx.fillStyle = rng() > 0.5 ? light : dark;
        ctx.globalAlpha = 0.035 + rng() * 0.055;
        ctx.beginPath();
        ctx.ellipse(rx, ry, rr, rr * (0.3 + rng() * 0.7), rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (grout) {
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(x * cell + g + 1, y * cell + g + 1, cell - g * 2 - 2, 2);
      }
    }
  }
}

function drawCarpet(ctx: CanvasRenderingContext2D, p: FlooringProduct, rng: () => number, tiles: boolean) {
  const S = 512;
  const [base, dark, light, deeper] = p.palette;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 21000; i += 1) {
    const x = rng() * S;
    const y = rng() * S;
    const len = 2 + rng() * 5;
    const ang = (rng() - 0.5) * 0.8 + (rng() > 0.5 ? 0 : Math.PI / 2);
    ctx.strokeStyle = rng() > 0.5 ? light : deeper;
    ctx.globalAlpha = 0.08 + rng() * 0.16;
    ctx.lineWidth = 0.8 + rng() * 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  if (tiles) {
    const cell = S / 2;
    for (let i = 0; i <= 2; i += 1) {
      ctx.fillStyle = darkerMix(base, dark, 0.4);
      ctx.globalAlpha = 0.45;
      ctx.fillRect(0, i * cell - 2, S, 4);
      ctx.fillRect(i * cell - 2, 0, 4, S);
    }
    ctx.globalAlpha = 1;
  }
}

function darkerMix(a: string, b: string, t: number): string {
  return mix(a, b, t);
}

function drawConcrete(ctx: CanvasRenderingContext2D, p: FlooringProduct, rng: () => number) {
  const S = 512;
  const [base, dark, light, deeper] = p.palette;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 120; i += 1) {
    const x = rng() * S;
    const y = rng() * S;
    const r = 10 + rng() * 70;
    ctx.fillStyle = rng() > 0.5 ? light : dark;
    ctx.globalAlpha = 0.025 + rng() * 0.05;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.35 + rng() * 0.7), rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 1600; i += 1) {
    ctx.fillStyle = rng() > 0.5 ? deeper : light;
    ctx.globalAlpha = 0.08 + rng() * 0.18;
    const r = 0.4 + rng() * 1.6;
    ctx.beginPath();
    ctx.arc(rng() * S, rng() * S, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = deeper;
  ctx.globalAlpha = 0.16;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(70, 90);
  ctx.bezierCurveTo(140, 120, 150, 190, 240, 225);
  ctx.bezierCurveTo(300, 250, 330, 310, 390, 342);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

export function getFloorTexture(product: FlooringProduct): FloorTextureInfo {
  const cached = cache.get(product.id);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const rng = makeRng(product.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 17));

  let tileMeters = 1.2;
  let roughness = 0.7;
  let metalness = 0.02;

  switch (product.pattern) {
    case 'oak':
      drawWood(ctx, product, rng, false);
      tileMeters = 1.25;
      roughness = 0.52;
      break;
    case 'walnut':
      drawWood(ctx, product, rng, false);
      tileMeters = 1.25;
      roughness = 0.48;
      break;
    case 'laminate':
      drawWood(ctx, product, rng, false);
      tileMeters = 1.45;
      roughness = 0.55;
      break;
    case 'lvp':
      drawWood(ctx, product, rng, false);
      tileMeters = 1.55;
      roughness = 0.5;
      break;
    case 'tile-wood':
      drawWood(ctx, product, rng, true);
      tileMeters = 1.2;
      roughness = 0.32;
      break;
    case 'tile-stone':
      drawTile(ctx, product, rng, 2, true);
      tileMeters = 1.0;
      roughness = 0.36;
      break;
    case 'sheet':
      drawTile(ctx, product, rng, 2, false);
      tileMeters = 1.6;
      roughness = 0.42;
      break;
    case 'carpet':
      drawCarpet(ctx, product, rng, false);
      tileMeters = 0.55;
      roughness = 0.98;
      metalness = 0;
      break;
    case 'carpet-tile':
      drawCarpet(ctx, product, rng, true);
      tileMeters = 0.95;
      roughness = 0.98;
      metalness = 0;
      break;
    case 'concrete':
      drawConcrete(ctx, product, rng);
      tileMeters = 1.4;
      roughness = 0.82;
      break;
    default:
      drawWood(ctx, product, rng, false);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.repeat.set(1 / tileMeters, 1 / tileMeters);
  texture.needsUpdate = true;

  const info = { texture, tileMeters, roughness, metalness };
  cache.set(product.id, info);
  return info;
}
