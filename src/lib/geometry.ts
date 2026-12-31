import type { Opening, OpeningType, Point, Wall } from '../types';
import { clamp } from './format';

let sequence = 0;

export function uid(prefix: string): string {
  sequence += 1;
  return `${prefix}-${Date.now().toString(36)}-${sequence.toString(36)}`;
}

export function dist(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function wallStart(w: Wall): Point {
  return { x: w.x1, y: w.y1 };
}

export function wallEnd(w: Wall): Point {
  return { x: w.x2, y: w.y2 };
}

export function wallLength(w: Wall): number {
  return Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
}

export function wallAngle(w: Wall): number {
  return Math.atan2(w.y2 - w.y1, w.x2 - w.x1);
}

export function pointOnWall(w: Wall, pos: number, offset = 0): Point {
  const len = wallLength(w) || 1;
  const ux = (w.x2 - w.x1) / len;
  const uy = (w.y2 - w.y1) / len;
  return {
    x: w.x1 + ux * pos - uy * offset,
    y: w.y1 + uy * pos + ux * offset,
  };
}

export function projectOnWall(w: Wall, p: Point): { pos: number; distance: number } {
  const len = wallLength(w) || 1;
  const ux = (w.x2 - w.x1) / len;
  const uy = (w.y2 - w.y1) / len;
  const raw = (p.x - w.x1) * ux + (p.y - w.y1) * uy;
  const pos = clamp(raw, 0, len);
  const q = { x: w.x1 + ux * pos, y: w.y1 + uy * pos };
  return { pos, distance: dist(p, q) };
}

export function distToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return dist(p, a);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
  t = clamp(t, 0, 1);
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export interface OpeningDefaults {
  width: number;
  height: number;
  sill: number;
  label: string;
  shortLabel: string;
}

export const OPENING_DEFAULTS: Record<OpeningType, OpeningDefaults> = {
  door: { width: 90, height: 210, sill: 0, label: 'Swing door', shortLabel: 'Door' },
  double: { width: 160, height: 210, sill: 0, label: 'Double door', shortLabel: 'Double door' },
  sliding: { width: 180, height: 220, sill: 0, label: 'Sliding glass door', shortLabel: 'Sliding door' },
  opening: { width: 150, height: 230, sill: 0, label: 'Open passage', shortLabel: 'Open passage' },
  window: { width: 120, height: 120, sill: 90, label: 'Window', shortLabel: 'Window' },
  'sliding-window': {
    width: 160,
    height: 120,
    sill: 90,
    label: 'Sliding window',
    shortLabel: 'Sliding window',
  },
  'vertical-window': {
    width: 90,
    height: 130,
    sill: 90,
    label: 'Vertical sliding window',
    shortLabel: 'Vertical slider',
  },
  'fixed-window': {
    width: 140,
    height: 120,
    sill: 90,
    label: 'Fixed window',
    shortLabel: 'Fixed window',
  },
  'bath-window': {
    width: 150,
    height: 45,
    sill: 160,
    label: 'Long sliding bathroom window',
    shortLabel: 'Bath window',
  },
  'fence-door': {
    width: 100,
    height: 105,
    sill: 0,
    label: 'Fence door',
    shortLabel: 'Fence door',
  },
  french: {
    width: 180,
    height: 210,
    sill: 0,
    label: 'Double glass door',
    shortLabel: 'Double glass',
  },
  'closet-door': {
    width: 150,
    height: 210,
    sill: 0,
    label: 'Sliding closet door',
    shortLabel: 'Closet door',
  },
  'barn-door': {
    width: 100,
    height: 210,
    sill: 0,
    label: 'Barn door',
    shortLabel: 'Barn door',
  },
  panel: { width: 60, height: 90, sill: 30, label: 'Panel door', shortLabel: 'Panel door' },
};

export const WINDOW_TYPES: OpeningType[] = [
  'window',
  'sliding-window',
  'vertical-window',
  'fixed-window',
  'bath-window',
];

export const OPENING_TYPE_LIST: OpeningType[] = [
  'door',
  'double',
  'french',
  'sliding',
  'barn-door',
  'closet-door',
  'fence-door',
  'opening',
  'window',
  'sliding-window',
  'vertical-window',
  'fixed-window',
  'bath-window',
  'panel',
];

export function isDoorLike(type: OpeningType): boolean {
  return (
    type === 'door' ||
    type === 'double' ||
    type === 'french' ||
    type === 'sliding' ||
    type === 'barn-door' ||
    type === 'closet-door' ||
    type === 'fence-door' ||
    type === 'panel'
  );
}

export function isWindowLike(type: OpeningType): boolean {
  return WINDOW_TYPES.includes(type);
}

export function isOpeningTool(tool: string): tool is OpeningType {
  return OPENING_TYPE_LIST.includes(tool as OpeningType);
}

/** Solid wall spans as [start, end] pairs, with openings removed. */
export function solidIntervals(w: Wall, openings: Opening[]): [number, number][] {
  const len = wallLength(w);
  const spans = openings
    .filter((o) => o.wallId === w.id)
    .map((o) => [clamp(o.pos - o.width / 2, 0, len), clamp(o.pos + o.width / 2, 0, len)] as [number, number])
    .filter(([a, b]) => b > a)
    .sort((a, b) => a[0] - b[0]);

  const solid: [number, number][] = [];
  let cursor = 0;
  for (const [a, b] of spans) {
    if (a > cursor + 0.01) solid.push([cursor, Math.min(a, len)]);
    cursor = Math.max(cursor, b);
  }
  if (cursor < len - 0.01) solid.push([cursor, len]);
  return solid.filter(([a, b]) => b - a > 0.01);
}

/**
 * In 3D and 2D, walls that meet at their ends are extended by half a wall
 * thickness so corners close cleanly. T-joints and openings are untouched.
 */
export function wallExtension(w: Wall, walls: Wall[]): { start: number; end: number } {
  if (w.kind !== 'wall') return { start: 0, end: 0 };
  const s = wallStart(w);
  const e = wallEnd(w);
  const threshold = Math.max(10, w.thickness * 0.85);
  const hasNeighbour = (p: Point) =>
    walls.some(
      (o) =>
        o.id !== w.id &&
        o.kind === 'wall' &&
        (dist({ x: o.x1, y: o.y1 }, p) <= threshold || dist({ x: o.x2, y: o.y2 }, p) <= threshold),
    );
  const ext = w.thickness / 2;
  return {
    start: hasNeighbour(s) ? ext : 0,
    end: hasNeighbour(e) ? ext : 0,
  };
}

export function openingPoint(w: Wall, o: Opening): Point {
  return pointOnWall(w, o.pos);
}

export function boundsOf(points: Point[]): { minX: number; minY: number; maxX: number; maxY: number } {
  if (points.length === 0) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY };
}

export function roomBBox(walls: Wall[], furniture?: { x: number; y: number; width: number; depth: number }[]): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  const points: Point[] = [];
  for (const w of walls) {
    points.push({ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 });
  }
  if (points.length === 0 && furniture) {
    for (const f of furniture) {
      const r = Math.hypot(f.width, f.depth) / 2;
      points.push({ x: f.x - r, y: f.y - r }, { x: f.x + r, y: f.y + r });
    }
  }
  return boundsOf(points);
}

export function polygonArea(points: Point[]): number {
  if (points.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

export function polygonCentroid(points: Point[]): Point {
  if (points.length === 0) return { x: 0, y: 0 };
  let area = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const cross = a.x * b.y - b.x * a.y;
    area += cross;
    cx += (a.x + b.x) * cross;
    cy += (a.y + b.y) * cross;
  }
  if (Math.abs(area) < 1e-6) {
    const avg = points.reduce((acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }), { x: 0, y: 0 });
    return { x: avg.x / points.length, y: avg.y / points.length };
  }
  return { x: cx / (3 * area), y: cy / (3 * area) };
}

export function pointInPolygon(p: Point, polygon: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const a = polygon[i];
    const b = polygon[j];
    const crosses = a.y > p.y !== b.y > p.y;
    if (crosses && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

export function nextOpeningId(): string {
  return uid('op');
}

export function makeOpening(wallId: string, type: OpeningType, pos: number, overrides: Partial<Opening> = {}): Opening {
  const d = OPENING_DEFAULTS[type];
  return {
    id: uid('op'),
    wallId,
    pos,
    width: d.width,
    height: d.height,
    sill: d.sill,
    type,
    hingeFlip: false,
    swingFlip: false,
    slideRight: false,
    ...overrides,
  };
}

export function pointFromPolar(center: Point, radius: number, angleRad: number): Point {
  return { x: center.x + Math.cos(angleRad) * radius, y: center.y + Math.sin(angleRad) * radius };
}
