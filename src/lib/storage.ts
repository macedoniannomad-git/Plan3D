import type {
  AreaUnit,
  FurnitureItem,
  Opening,
  OpeningType,
  PlanImage,
  Point,
  Project,
  Room,
  Units,
  Wall,
} from '../types';
import { FLOORING_PRODUCTS, DEFAULT_FLOORING_ID } from '../data/products';
import { FURNITURE_CATALOG } from '../data/catalog';
import { OPENING_TYPE_LIST, uid, wallLength } from './geometry';
import { clamp } from './format';
import { detectRawRooms, reconcileRooms } from './rooms';

const STORAGE_KEY = 'plan3d.remodel-studio.project.v1';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function num(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function text(value: unknown, fallback: string, maxLength: number): string {
  if (typeof value !== 'string') return fallback;
  return value.slice(0, maxLength);
}

function color(value: unknown, fallback: string): string {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value) ? value : fallback;
}

function shortId(value: unknown, prefix: string): string {
  return typeof value === 'string' && value.length > 0 && value.length <= 80 ? value : uid(prefix);
}

function normalizeWall(raw: unknown): Wall | null {
  if (!isRecord(raw)) return null;
  const x1 = clamp(num(raw.x1, NaN), -200000, 200000);
  const y1 = clamp(num(raw.y1, NaN), -200000, 200000);
  const x2 = clamp(num(raw.x2, NaN), -200000, 200000);
  const y2 = clamp(num(raw.y2, NaN), -200000, 200000);
  if (![x1, y1, x2, y2].every(Number.isFinite)) return null;
  if (Math.hypot(x2 - x1, y2 - y1) < 1) return null;
  return {
    id: shortId(raw.id, 'wall'),
    x1,
    y1,
    x2,
    y2,
    thickness: clamp(num(raw.thickness, 16), 4, 60),
    height: clamp(num(raw.height, 270), 40, 500),
    color: color(raw.color, '#EFE9DE'),
    kind: raw.kind === 'fence' ? 'fence' : 'wall',
  };
}

function normalizeOpening(raw: unknown, wallIds: Set<string>): Opening | null {
  if (!isRecord(raw)) return null;
  const wallId = typeof raw.wallId === 'string' ? raw.wallId : '';
  if (!wallIds.has(wallId)) return null;
  const type = OPENING_TYPE_LIST.includes(raw.type as OpeningType) ? (raw.type as OpeningType) : 'door';
  return {
    id: shortId(raw.id, 'op'),
    wallId,
    pos: clamp(num(raw.pos, 0), 0, 200000),
    width: clamp(num(raw.width, 90), 20, 900),
    height: clamp(num(raw.height, 210), 20, 400),
    sill: clamp(num(raw.sill, 0), 0, 300),
    type,
    hingeFlip: raw.hingeFlip === true,
    swingFlip: raw.swingFlip === true,
    slideRight: raw.slideRight === true,
    arched: raw.arched === true,
  };
}

function normalizeFurniture(raw: unknown): FurnitureItem | null {
  if (!isRecord(raw)) return null;
  const catalogId = typeof raw.catalogId === 'string' ? raw.catalogId : '';
  if (!FURNITURE_CATALOG.some((c) => c.id === catalogId)) return null;
  const def = FURNITURE_CATALOG.find((c) => c.id === catalogId)!;
  return {
    id: shortId(raw.id, 'f'),
    catalogId,
    x: clamp(num(raw.x, 0), -200000, 200000),
    y: clamp(num(raw.y, 0), -200000, 200000),
    rotation: ((num(raw.rotation, 0) % 360) + 360) % 360,
    width: clamp(num(raw.width, def.width), 5, 1200),
    depth: clamp(num(raw.depth, def.depth), 5, 1200),
    height: clamp(num(raw.height, def.height), 1, 400),
    color: color(raw.color, def.color),
  };
}

function normalizeRoom(raw: unknown, validFloorIds: Set<string>): Room | null {
  if (!isRecord(raw)) return null;
  if (!Array.isArray(raw.polygon) || raw.polygon.length < 3 || raw.polygon.length > 300) return null;
  const polygon: Point[] = [];
  for (const p of raw.polygon) {
    if (!isRecord(p)) return null;
    const x = num(p.x, NaN);
    const y = num(p.y, NaN);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    polygon.push({ x, y });
  }
  const areaM2 = clamp(num(raw.areaM2, 0), 0, 100000);
  if (areaM2 <= 0) return null;
  const centroidRaw = isRecord(raw.centroid) ? raw.centroid : {};
  return {
    id: shortId(raw.id, 'room'),
    name: text(raw.name, 'Room', 60),
    polygon,
    areaM2,
    centroid: { x: num(centroidRaw.x, 0), y: num(centroidRaw.y, 0) },
    flooringId: typeof raw.flooringId === 'string' && validFloorIds.has(raw.flooringId) ? raw.flooringId : DEFAULT_FLOORING_ID,
  };
}

function normalizePlanImage(raw: unknown): PlanImage | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.src !== 'string' || !raw.src.startsWith('data:image/')) return null;
  if (raw.src.length > 8_000_000) return null;
  return {
    src: raw.src,
    widthCm: clamp(num(raw.widthCm, 1000), 100, 20000),
    heightCm: clamp(num(raw.heightCm, 700), 100, 20000),
    opacity: clamp(num(raw.opacity, 0.6), 0.05, 1),
    visible: raw.visible !== false,
  };
}

export function normalizeProject(raw: unknown): Project | null {
  if (!isRecord(raw)) return null;
  const units: Units = raw.units === 'metric' ? 'metric' : 'imperial';
  const areaUnit: AreaUnit = raw.areaUnit === 'm2' ? 'm2' : 'sqft';
  const walls = (Array.isArray(raw.walls) ? raw.walls.slice(0, 600) : [])
    .map(normalizeWall)
    .filter((w): w is Wall => w !== null);
  if (walls.length === 0) return null;
  const wallIds = new Set(walls.map((w) => w.id));
  const openings = (Array.isArray(raw.openings) ? raw.openings.slice(0, 600) : [])
    .map((o) => normalizeOpening(o, wallIds))
    .filter((o): o is Opening => o !== null);
  const wallById = new Map(walls.map((w) => [w.id, w]));
  for (const o of openings) {
    const w = wallById.get(o.wallId)!;
    const len = wallLength(w);
    o.pos = clamp(o.pos, Math.min(o.width / 2, len / 2), Math.max(len - o.width / 2, len / 2));
  }
  const furniture = (Array.isArray(raw.furniture) ? raw.furniture.slice(0, 1500) : [])
    .map(normalizeFurniture)
    .filter((f): f is FurnitureItem => f !== null);

  const validFloorIds = new Set(FLOORING_PRODUCTS.map((p) => p.id));
  const storedRooms = (Array.isArray(raw.rooms) ? raw.rooms.slice(0, 300) : [])
    .map((r) => normalizeRoom(r, validFloorIds))
    .filter((r): r is Room => r !== null);
  const rooms = reconcileRooms(storedRooms, detectRawRooms(walls));

  const north = ((num(raw.north, 0) % 360) + 360) % 360;

  return {
    id: shortId(raw.id, 'project'),
    name: text(raw.name, 'Untitled remodel', 120),
    address: text(raw.address, '', 300),
    units,
    areaUnit,
    north,
    plan: normalizePlanImage(raw.plan),
    walls,
    openings,
    furniture,
    rooms,
  };
}

export function createEmptyProject(name = 'Untitled remodel'): Project {
  return {
    id: uid('project'),
    name,
    address: '',
    units: 'imperial',
    areaUnit: 'sqft',
    north: 0,
    plan: null,
    walls: [],
    openings: [],
    furniture: [],
    rooms: [],
  };
}

export function loadStoredProject(): Project | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return normalizeProject(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveStoredProject(project: Project): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
  } catch {
    // Browser storage can be full or blocked. The file export still works.
  }
}

export function serializeDesign(project: Project): string {
  return JSON.stringify(
    {
      format: 'plan3d',
      version: 1,
      app: 'Plan3D Remodel Studio',
      saved: new Date().toISOString(),
      project,
    },
    null,
    2,
  );
}

export function parseDesignFile(rawText: string): Project | null {
  try {
    const data: unknown = JSON.parse(rawText);
    if (!isRecord(data) || data.format !== 'plan3d') return null;
    return normalizeProject(data.project);
  } catch {
    return null;
  }
}

export function downloadText(filename: string, content: string, mime = 'application/json'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
