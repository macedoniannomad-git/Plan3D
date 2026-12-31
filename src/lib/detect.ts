import type { Opening, OpeningType, Wall } from '../types';
import { clamp } from './format';
import { isDoorLike, isWindowLike, makeOpening, uid } from './geometry';

interface PixelSegment {
  a: number;
  b: number;
  c: number;
  thick: number;
}

interface Band {
  start: number;
  end: number;
  minPos: number;
  maxPos: number;
  rows: number;
  centerSum: number;
  lastRow: number;
}

interface MergedSegment {
  a: number;
  b: number;
  c: number;
  thick: number;
  gaps: { a: number; b: number }[];
}

function findBands(
  mask: (x: number, y: number) => boolean,
  primary: number,
  secondary: number,
  minLen: number,
  maxThick: number,
): PixelSegment[] {
  let active: Band[] = [];
  const finished: Band[] = [];

  for (let run = 0; run < primary; run += 1) {
    const runs: { start: number; end: number }[] = [];
    let start = -1;
    let lastTrue = -1;
    for (let pos = 0; pos <= secondary; pos += 1) {
      const on = pos < secondary && mask(run, pos);
      if (on) {
        if (start === -1) start = pos;
        lastTrue = pos;
      } else if (start !== -1 && (pos - lastTrue > 2 || pos === secondary)) {
        runs.push({ start, end: lastTrue + 1 });
        start = -1;
      }
    }

    const nextActive: Band[] = [];
    for (const r of runs) {
      if (r.end - r.start < minLen) continue;
      let match: Band | null = null;
      let bestOverlap = 0;
      for (const band of active) {
        if (band.lastRow < run - 1) continue;
        const overlap = Math.min(r.end, band.end) - Math.max(r.start, band.start);
        const minLength = Math.min(r.end - r.start, band.end - band.start);
        const maxLength = Math.max(r.end - r.start, band.end - band.start);
        // The run must cover a fair part of the band. This stops a band from turning a corner
        // onto a perpendicular wall, which would make it look too thick.
        if (overlap > bestOverlap && overlap >= minLength * 0.55 && overlap >= maxLength * 0.25) {
          bestOverlap = overlap;
          match = band;
        }
      }
      if (match) {
        match.start = Math.min(match.start, r.start);
        match.end = Math.max(match.end, r.end);
        match.minPos = Math.min(match.minPos, run);
        match.maxPos = Math.max(match.maxPos, run);
        match.rows += 1;
        match.centerSum += run;
        match.lastRow = run;
        if (!nextActive.includes(match)) nextActive.push(match);
      } else {
        const band: Band = {
          start: r.start,
          end: r.end,
          minPos: run,
          maxPos: run,
          rows: 1,
          centerSum: run,
          lastRow: run,
        };
        active.push(band);
        nextActive.push(band);
      }
    }
    for (const band of active) {
      if (!nextActive.includes(band)) finished.push(band);
    }
    active = nextActive;
  }
  finished.push(...active);

  return finished
    .filter((b) => b.rows >= 2 && b.maxPos - b.minPos + 1 <= maxThick && b.end - b.start >= minLen)
    .map((b) => ({
      a: b.start,
      b: b.end,
      c: b.centerSum / b.rows,
      thick: b.maxPos - b.minPos + 1,
    }));
}

/**
 * Bands that lie on top of each other along the line are pieces of one wall
 * (symbol lines can split a wall into several thin bands). Join them into one
 * line and measure the full thickness from the outer edges.
 */
function mergeOverlapping(segments: PixelSegment[]): PixelSegment[] {
  type Group = { a: number; b: number; lo: number; hi: number };
  const groups: Group[] = [];
  const sorted = [...segments].sort((x, y) => x.a - y.a || y.b - x.b);
  for (const seg of sorted) {
    const lo = seg.c - (seg.thick - 1) / 2;
    const hi = seg.c + (seg.thick - 1) / 2;
    let merged: Group | null = null;
    for (const g of groups) {
      const overlap = Math.min(seg.b, g.b) - Math.max(seg.a, g.a);
      const minLength = Math.min(seg.b - seg.a, g.b - g.a);
      const posGap = Math.max(lo, g.lo) - Math.min(hi, g.hi);
      if (overlap >= minLength * 0.6 && posGap <= 2.5) {
        merged = g;
        break;
      }
    }
    if (merged) {
      merged.a = Math.min(merged.a, seg.a);
      merged.b = Math.max(merged.b, seg.b);
      merged.lo = Math.min(merged.lo, lo);
      merged.hi = Math.max(merged.hi, hi);
    } else {
      groups.push({ a: seg.a, b: seg.b, lo, hi });
    }
  }
  // A merge can make two groups compatible; repeat until nothing changes.
  let changed = true;
  while (changed) {
    changed = false;
    outer: for (let i = 0; i < groups.length; i += 1) {
      for (let j = i + 1; j < groups.length; j += 1) {
        const g = groups[i];
        const h = groups[j];
        const overlap = Math.min(g.b, h.b) - Math.max(g.a, h.a);
        const minLength = Math.min(g.b - g.a, h.b - h.a);
        const posGap = Math.max(g.lo, h.lo) - Math.min(g.hi, h.hi);
        if (overlap >= minLength * 0.6 && posGap <= 2.5) {
          g.a = Math.min(g.a, h.a);
          g.b = Math.max(g.b, h.b);
          g.lo = Math.min(g.lo, h.lo);
          g.hi = Math.max(g.hi, h.hi);
          groups.splice(j, 1);
          changed = true;
          break outer;
        }
      }
    }
  }
  return groups.map((g) => ({ a: g.a, b: g.b, c: (g.lo + g.hi) / 2, thick: g.hi - g.lo + 1 }));
}

function joinCollinear(segments: PixelSegment[], tolerance: number, maxGap: number, minGap: number): MergedSegment[] {
  const sorted = [...segments].sort((x, y) => x.c - y.c || x.a - y.a);
  const groups: PixelSegment[][] = [];
  for (const seg of sorted) {
    const last = groups[groups.length - 1];
    if (last && Math.abs(last[0].c - seg.c) <= tolerance) last.push(seg);
    else groups.push([seg]);
  }

  const merged: MergedSegment[] = [];
  for (const group of groups) {
    group.sort((x, y) => x.a - y.a);
    let current: MergedSegment | null = null;
    for (const seg of group) {
      if (!current) {
        current = { a: seg.a, b: seg.b, c: seg.c, thick: seg.thick, gaps: [] };
        continue;
      }
      const gap = seg.a - current.b;
      if (gap <= minGap) {
        current.b = Math.max(current.b, seg.b);
        current.c = (current.c + seg.c) / 2;
        current.thick = Math.max(current.thick, seg.thick);
      } else if (gap <= maxGap) {
        current.gaps.push({ a: current.b, b: seg.a });
        current.b = Math.max(current.b, seg.b);
        current.c = (current.c + seg.c) / 2;
        current.thick = Math.max(current.thick, seg.thick);
      } else {
        merged.push(current);
        current = { a: seg.a, b: seg.b, c: seg.c, thick: seg.thick, gaps: [] };
      }
    }
    if (current) merged.push(current);
  }
  return merged;
}

function regionInk(mask: Uint8Array, w: number, h: number, x0: number, y0: number, x1: number, y1: number): number {
  const ix0 = Math.max(0, Math.min(w, Math.floor(x0)));
  const iy0 = Math.max(0, Math.min(h, Math.floor(y0)));
  const ix1 = Math.max(0, Math.min(w, Math.ceil(x1)));
  const iy1 = Math.max(0, Math.min(h, Math.ceil(y1)));
  if (ix1 <= ix0 || iy1 <= iy0) return 0;
  let count = 0;
  let total = 0;
  for (let y = iy0; y < iy1; y += 1) {
    for (let x = ix0; x < ix1; x += 1) {
      total += 1;
      if (mask[y * w + x] === 1) count += 1;
    }
  }
  return total > 0 ? count / total : 0;
}

function inkNear(dark: Uint8Array, cw: number, ch: number, x: number, y: number): boolean {
  const ix = Math.round(x);
  const iy = Math.round(y);
  for (let dy = -1; dy <= 1; dy += 1) {
    const py = iy + dy;
    if (py < 0 || py >= ch) continue;
    for (let dx = -1; dx <= 1; dx += 1) {
      const px = ix + dx;
      if (px < 0 || px >= cw) continue;
      if (dark[py * cw + px] === 1) return true;
    }
  }
  return false;
}

/**
 * Looks for a door swing symbol (a quarter-circle arc and/or a door leaf line)
 * next to a gap. Returns the best arc coverage and leaf coverage, 0..1.
 */
function swingEvidence(
  dark: Uint8Array,
  cw: number,
  ch: number,
  orientation: 'h' | 'v',
  line: MergedSegment,
  gap: { a: number; b: number },
): { arc: number; leaf: number } {
  const width = gap.b - gap.a;
  if (width < 10) return { arc: 0, leaf: 0 };
  const isH = orientation === 'h';
  const arcRadii = [0.45, 0.5, 0.55, 0.75, 0.85, 0.95, 1.02];
  const arcSamples = 18;
  const leafSamples = 12;
  let bestArc = 0;
  let bestLeaf = 0;

  for (const hingeAtStart of [true, false]) {
    const hinge = hingeAtStart ? gap.a : gap.b;
    const dir = hingeAtStart ? 1 : -1;
    for (const side of [-1, 1]) {
      // Door leaf: straight line from the hinge into the room.
      let leafHits = 0;
      for (let k = 0; k < leafSamples; k += 1) {
        const t = width * (0.15 + (0.35 * k) / (leafSamples - 1));
        const perp = side * t;
        const x = isH ? hinge : line.c + perp;
        const y = isH ? line.c + perp : hinge;
        if (inkNear(dark, cw, ch, x, y)) leafHits += 1;
      }
      bestLeaf = Math.max(bestLeaf, leafHits / leafSamples);

      // Door swing arc: quarter circle centered on the hinge.
      for (const rf of arcRadii) {
        const r = width * rf;
        let hits = 0;
        for (let k = 0; k < arcSamples; k += 1) {
          const theta = ((10 + (76 * k) / (arcSamples - 1)) * Math.PI) / 180;
          const along = hinge + dir * Math.cos(theta) * r;
          const perp = line.c + side * Math.sin(theta) * r;
          const x = isH ? along : perp;
          const y = isH ? perp : along;
          if (inkNear(dark, cw, ch, x, y)) hits += 1;
        }
        bestArc = Math.max(bestArc, hits / arcSamples);
      }
    }
  }
  return { arc: bestArc, leaf: bestLeaf };
}

function classifyGap(
  dark: Uint8Array,
  cw: number,
  ch: number,
  orientation: 'h' | 'v',
  line: MergedSegment,
  gap: { a: number; b: number },
  cmPerPx: number,
): OpeningType {
  const gapWidthPx = gap.b - gap.a;
  const gapCm = gapWidthPx * cmPerPx;
  const half = line.thick / 2 + 1;
  // Ink inside the wall band across the gap: a window has parallel glass lines, a door opening is empty.
  const bandInk =
    orientation === 'h'
      ? regionInk(dark, cw, ch, gap.a + 1, line.c - half, gap.b - 1, line.c + half)
      : regionInk(dark, cw, ch, line.c - half, gap.a + 1, line.c + half, gap.b - 1);

  const { arc, leaf } = swingEvidence(dark, cw, ch, orientation, line, gap);
  const hinged = arc >= 0.5 || (leaf >= 0.6 && arc >= 0.2);
  if (hinged) {
    if (gapCm >= 130 && arc >= 0.5) return 'double';
    return gapCm >= 160 ? 'sliding' : 'door';
  }
  if (bandInk >= 0.16 && gapCm >= 40) {
    return gapCm >= 160 ? 'sliding-window' : 'window';
  }
  // Width-based fallback heuristic.
  if (gapCm < 110) return 'door';
  return 'opening';
}

export function detectWallsFromImage(
  image: HTMLImageElement,
  widthCm: number,
  threshold = 115,
): { walls: Wall[]; openings: Opening[] } {
  const maxSide = 1600;
  const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
  const cw = Math.max(1, Math.round(image.naturalWidth * scale));
  const ch = Math.max(1, Math.round(image.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { walls: [], openings: [] };
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, cw, ch);
  ctx.drawImage(image, 0, 0, cw, ch);
  const { data } = ctx.getImageData(0, 0, cw, ch);

  const dark = new Uint8Array(cw * ch);
  for (let i = 0; i < cw * ch; i += 1) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    const a = data[i * 4 + 3];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    const blueInk = b > r + 25 && b > g + 5 && lum < 190;
    dark[i] = a > 40 && (lum < threshold || blueInk) ? 1 : 0;
  }

  const horizontal = (run: number, pos: number) => dark[run * cw + pos] === 1;
  const vertical = (run: number, pos: number) => dark[pos * cw + run] === 1;

  const cmPerPx = widthCm / cw;
  const base = Math.max(cw, ch);
  // Short walls count: keep runs from about 25 cm on. A thickness gate keeps text and symbols out.
  const minLen = Math.max(12, Math.round(base * 0.014));
  const maxThick = Math.max(10, Math.round(base * 0.03));
  const minThick = Math.max(2, Math.round(base * 0.0027));
  const centerTol = Math.max(3, Math.round(base * 0.004));

  const maxGapPx = Math.round(240 / cmPerPx);
  const minGapPx = Math.round(30 / cmPerPx);
  // Join band fragments into full wall thickness first, drop lines that are still too thin
  // (text, door leaves, glass lines), then join wall pieces across openings.
  const solid = (segments: PixelSegment[]) => mergeOverlapping(segments).filter((line) => line.thick >= minThick);
  const horiz = joinCollinear(solid(findBands(horizontal, ch, cw, minLen, maxThick)), centerTol, maxGapPx, minGapPx);
  const vert = joinCollinear(solid(findBands(vertical, cw, ch, minLen, maxThick)), centerTol, maxGapPx, minGapPx);

  type Candidate = {
    orientation: 'h' | 'v';
    line: MergedSegment;
    score: number;
  };
  const candidates: Candidate[] = [
    ...horiz.map((line) => ({ orientation: 'h' as const, line, score: (line.b - line.a) * Math.min(line.thick, 8) })),
    ...vert.map((line) => ({ orientation: 'v' as const, line, score: (line.b - line.a) * Math.min(line.thick, 8) })),
  ].sort((a, b) => b.score - a.score);

  const kept: Candidate[] = [];
  for (const c of candidates) {
    const duplicate = kept.some((k) => {
      if (k.orientation !== c.orientation) return false;
      if (Math.abs(k.line.c - c.line.c) > Math.max(6, Math.min(k.line.thick, c.line.thick) * 0.9)) return false;
      const overlap = Math.min(k.line.b, c.line.b) - Math.max(k.line.a, c.line.a);
      const minLength = Math.min(k.line.b - k.line.a, c.line.b - c.line.a);
      return overlap > minLength * 0.65;
    });
    if (!duplicate) kept.push(c);
    if (kept.length >= 140) break;
  }

  function rescanGaps(orientation: 'h' | 'v', line: MergedSegment): { a: number; b: number }[] {
    const gapMinPx = Math.max(2, Math.round(28 / cmPerPx));
    const gapMaxPx = Math.round(340 / cmPerPx);
    const raw: { a: number; b: number }[] = [];
    let gapStart: number | null = null;
    const center = Math.round(line.c);
    const half = Math.max(1, Math.floor((line.thick - 1) / 2));
    for (let i = line.a; i <= line.b + 1; i += 1) {
      let inked = 0;
      let total = 0;
      if (i <= line.b) {
        for (let d = -half - 1; d <= half + 1; d += 1) {
          const c = center + d;
          if (orientation === 'h') {
            if (c < 0 || c >= ch) continue;
            total += 1;
            if (dark[c * cw + i] === 1) inked += 1;
          } else {
            if (c < 0 || c >= cw) continue;
            total += 1;
            if (dark[i * cw + c] === 1) inked += 1;
          }
        }
      }
      // A solid wall fills most of its cross-section. Window glass lines and door openings do not.
      const hasWall = total > 0 && inked / total >= 0.74;
      if (i <= line.b && !hasWall) {
        if (gapStart === null) gapStart = i;
      } else {
        if (gapStart !== null) {
          const gEnd = Math.min(i, line.b);
          const gLen = gEnd - gapStart;
          if (gLen >= gapMinPx && gLen <= gapMaxPx) {
            raw.push({ a: gapStart, b: gEnd });
          }
          gapStart = null;
        }
      }
    }
    // Merge gaps split by a very thin island (for example where a double-door arc touches the wall).
    const thinIsland = Math.max(2, Math.round(18 / cmPerPx));
    const out: { a: number; b: number }[] = [];
    for (const g of raw) {
      const prev = out[out.length - 1];
      if (prev && g.a - prev.b <= thinIsland && g.b - prev.a <= gapMaxPx) prev.b = g.b;
      else out.push({ ...g });
    }
    return out;
  }

  const snap = (value: number) => Math.round(value / 5) * 5;
  const walls: Wall[] = [];
  const openings: Opening[] = [];

  for (const { orientation, line } of kept) {
    const thickness = snap(clamp(line.thick * cmPerPx, 8, 24));
    const center = snap(line.c * cmPerPx);
    const start = snap(line.a * cmPerPx);
    const end = snap(line.b * cmPerPx);
    if (end - start < 25) continue;
    const wallId = uid('wall');
    const wall: Wall = {
      id: wallId,
      x1: orientation === 'h' ? start : center,
      y1: orientation === 'h' ? center : start,
      x2: orientation === 'h' ? end : center,
      y2: orientation === 'h' ? center : end,
      thickness,
      height: 270,
      color: '#EFE9DE',
      kind: 'wall',
    };
    walls.push(wall);
    const len = end - start;
    const gapsToUse = rescanGaps(orientation, line);
    for (const gap of gapsToUse) {
      const gapStart = gap.a * cmPerPx;
      const gapEnd = gap.b * cmPerPx;
      const width = clamp(snap(gapEnd - gapStart), 35, Math.min(240, len - 10));
      const pos = clamp(snap((gapStart + gapEnd) / 2 - start), width / 2, len - width / 2);
      if (len - width >= 20) {
        const type = classifyGap(dark, cw, ch, orientation, line, gap, cmPerPx);
        const isWindow = isWindowLike(type);
        openings.push(
          makeOpening(wallId, type, pos, {
            width,
            height: isWindow ? 120 : 210,
            sill: isWindow ? 90 : 0,
          }),
        );
      }
    }
  }

  return { walls, openings };
}

export function preparePlanImage(file: File, maxWidth = 1500): Promise<{ dataUrl: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('This file is not a supported image.'));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.naturalWidth);
        const w = Math.max(1, Math.round(img.naturalWidth * scale));
        const h = Math.max(1, Math.round(img.naturalHeight * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Your browser could not prepare the image.'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve({ dataUrl: canvas.toDataURL('image/jpeg', 0.86), width: w, height: h });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not open the image.'));
    img.src = src;
  });
}

export function countOpeningTypes(openings: Opening[]): { doors: number; windows: number; passages: number } {
  let doors = 0;
  let windows = 0;
  let passages = 0;
  for (const o of openings) {
    if (isDoorLike(o.type)) doors += 1;
    else if (isWindowLike(o.type)) windows += 1;
    else passages += 1;
  }
  return { doors, windows, passages };
}
