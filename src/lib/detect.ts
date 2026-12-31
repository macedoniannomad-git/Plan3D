import type { Opening, Wall } from '../types';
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

function findBands(mask: (x: number, y: number) => boolean, primary: number, secondary: number, minLen: number, maxThick: number): PixelSegment[] {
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
        if (overlap > bestOverlap && overlap >= minLength * 0.55) {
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

type OpeningTypeLike =
  | 'door'
  | 'double'
  | 'french'
  | 'sliding'
  | 'barn-door'
  | 'closet-door'
  | 'fence-door'
  | 'opening'
  | 'window'
  | 'sliding-window'
  | 'vertical-window'
  | 'fixed-window'
  | 'bath-window'
  | 'panel';

function classifyGap(
  dark: Uint8Array,
  cw: number,
  ch: number,
  orientation: 'h' | 'v',
  line: MergedSegment,
  gap: { a: number; b: number },
  cmPerPx: number,
): OpeningTypeLike {
  const gapWidthPx = gap.b - gap.a;
  const gapCm = gapWidthPx * cmPerPx;
  let windowInk = 0;
  let doorInk = 0;
  if (orientation === 'h') {
    windowInk = regionInk(dark, cw, ch, gap.a + 1, line.c - 8, gap.b - 1, line.c + 8);
    const depth = Math.min(gapWidthPx + 20, 180);
    doorInk = Math.max(
      regionInk(dark, cw, ch, gap.a - 4, line.c + 2, gap.b + 4, line.c + 2 + depth),
      regionInk(dark, cw, ch, gap.a - 4, line.c - 2 - depth, gap.b + 4, line.c - 2),
    );
  } else {
    windowInk = regionInk(dark, cw, ch, line.c - 8, gap.a + 1, line.c + 8, gap.b - 1);
    const depth = Math.min(gapWidthPx + 20, 180);
    doorInk = Math.max(
      regionInk(dark, cw, ch, line.c + 2, gap.a - 4, line.c + 2 + depth, gap.b + 4),
      regionInk(dark, cw, ch, line.c - 2 - depth, gap.a - 4, line.c - 2, gap.b + 4),
    );
  }


  // Window symbol present -> window.
  if (windowInk >= 0.04 && windowInk <= 0.6 && doorInk < 0.12) {
    return gapCm >= 160 ? 'sliding-window' : 'window';
  }
  // Door swing present -> door.
  if (doorInk >= 0.05) {
    return gapCm >= 160 ? 'sliding' : 'door';
  }
  // Width-based fallback heuristic.
  if (gapCm < 110) return 'door';
  if (gapCm >= 110 && gapCm < 190) return 'opening';
  return 'opening';
}

export function detectWallsFromImage(
  image: HTMLImageElement,
  widthCm: number,
  threshold = 115,
): { walls: Wall[]; openings: Opening[] } {
  const maxSide = 1000;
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
  const minLen = Math.max(24, Math.round(Math.max(cw, ch) * 0.055));
  const maxThick = Math.max(8, Math.round(Math.max(cw, ch) * 0.024));

  const horiz = joinCollinear(
    findBands(horizontal, ch, cw, minLen, maxThick),
    Math.max(4, maxThick * 0.55),
    Math.round(155 / cmPerPx),
    Math.round(30 / cmPerPx),
  );
  const vert = joinCollinear(
    findBands(vertical, cw, ch, minLen, maxThick),
    Math.max(4, maxThick * 0.55),
    Math.round(155 / cmPerPx),
    Math.round(30 / cmPerPx),
  );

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
      if (Math.abs(k.line.c - c.line.c) > Math.max(5, Math.min(k.line.thick, c.line.thick) * 0.9)) return false;
      const overlap = Math.min(k.line.b, c.line.b) - Math.max(k.line.a, c.line.a);
      const minLength = Math.min(k.line.b - k.line.a, c.line.b - c.line.a);
      return overlap > minLength * 0.65;
    });
    if (!duplicate) kept.push(c);
    if (kept.length >= 80) break;
  }

  function rescanGaps(orientation: 'h' | 'v', line: MergedSegment): { a: number; b: number }[] {
    const minGapPx = Math.max(2, Math.round(28 / cmPerPx));
    const maxGapPx = Math.round(300 / cmPerPx);
    const out: { a: number; b: number }[] = [];
    let gapStart: number | null = null;
    const center = Math.round(line.c);
    const thickThreshold = 4; // thin marks (<=3px) are treated as empty
    for (let i = line.a; i <= line.b + 1; i += 1) {
      let wallPixels = 0;
      if (i <= line.b) {
        if (orientation === 'h') {
          const y0 = Math.max(0, center - 2);
          const y1 = Math.min(ch - 1, center + 2);
          for (let y = y0; y <= y1; y += 1) {
            if (dark[y * cw + i] === 1) wallPixels += 1;
          }
        } else {
          const x0 = Math.max(0, center - 2);
          const x1 = Math.min(cw - 1, center + 2);
          for (let x = x0; x <= x1; x += 1) {
            if (i >= 0 && i < ch && dark[i * cw + x] === 1) wallPixels += 1;
          }
        }
      }
      const hasWall = wallPixels >= thickThreshold;
      if (i <= line.b && !hasWall) {
        if (gapStart === null) gapStart = i;
      } else {
        if (gapStart !== null) {
          const gEnd = i;
          const gLen = gEnd - gapStart;
          if (gLen >= minGapPx && gLen <= maxGapPx) {
            out.push({ a: gapStart, b: gEnd });
          }
          gapStart = null;
        }
      }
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
    const finalGaps = gapsToUse.length > 0 ? gapsToUse : line.gaps;
    for (const gap of finalGaps) {
      const gapStart = gap.a * cmPerPx;
      const gapEnd = gap.b * cmPerPx;
      const width = clamp(snap(gapEnd - gapStart), 35, Math.min(160, len - 10));
      const pos = clamp(snap((gapStart + gapEnd) / 2 - start), width / 2, len - width / 2);
      if (len - width >= 20) {
        const type = classifyGap(dark, cw, ch, orientation, line, gap, cmPerPx);
        openings.push(
          makeOpening(wallId, type as any, pos, {
            width,
            height: type === 'window' || type === 'sliding-window' ? 120 : 210,
            sill: type === 'window' || type === 'sliding-window' ? 90 : 0,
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
