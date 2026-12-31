import type { Opening, OpeningType, Project, Wall } from '../types';
import { createFurnitureItem } from './catalog';
import { makeOpening } from '../lib/geometry';
import { detectRawRooms } from '../lib/rooms';

function wall(
  id: string,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  options: Partial<Wall> = {},
): Wall {
  return {
    id,
    x1,
    y1,
    x2,
    y2,
    thickness: 20,
    height: 270,
    color: '#EFE9DE',
    kind: 'wall',
    ...options,
  };
}

function opening(
  wallId: string,
  type: OpeningType,
  pos: number,
  overrides: Partial<Opening> = {},
): Opening {
  return makeOpening(wallId, type, pos, overrides);
}

function f(
  id: string,
  catalogId: string,
  x: number,
  y: number,
  rotation = 0,
  extra: { width?: number; depth?: number; height?: number; color?: string } = {},
) {
  return createFurnitureItem(catalogId, x, y, rotation, { id, ...extra });
}

export const DEMO_PROJECT_ID = 'demo-maple-street';

export function buildDemoProject(): Project {
  const walls: Wall[] = [
    // Outer shell
    wall('w-top', 0, 0, 1500, 0),
    wall('w-right', 1500, 0, 1500, 1000),
    wall('w-bottom', 1500, 1000, 0, 1000),
    wall('w-left', 0, 1000, 0, 0),
    // Interior partitions
    wall('w-mid-h', 0, 560, 900, 560, { thickness: 14, color: '#D6E0D7' }),
    wall('w-mid-v', 900, 0, 900, 1000, { thickness: 14 }),
    wall('w-hall-v', 1080, 0, 1080, 1000, { thickness: 14 }),
    wall('w-bath-top', 1080, 500, 1500, 500, { thickness: 14 }),
    wall('w-bath-bottom', 1080, 750, 1500, 750, { thickness: 14 }),
  ];

  const openings: Opening[] = [
    // Top exterior wall: living and primary bedroom windows
    opening('w-top', 'window', 250, { width: 160, height: 135, sill: 85 }),
    opening('w-top', 'window', 650, { width: 140, height: 135, sill: 85 }),
    opening('w-top', 'window', 1300, { width: 150, height: 135, sill: 85 }),
    // Right exterior wall
    opening('w-right', 'window', 250, { width: 180, height: 135, sill: 85 }),
    opening('w-right', 'window', 640, { width: 90, height: 80, sill: 120 }),
    // Bottom exterior wall (runs right to left)
    opening('w-bottom', 'window', 200, { width: 140, height: 125, sill: 95 }),
    opening('w-bottom', 'window', 1000, { width: 180, height: 125, sill: 95 }),
    // Left exterior wall (runs bottom to top)
    opening('w-left', 'window', 240, { width: 140, height: 125, sill: 90 }),
    opening('w-left', 'door', 720, { width: 100, height: 215, hingeFlip: false, swingFlip: false }),
    // Living / kitchen and dining wide cased opening
    opening('w-mid-h', 'opening', 450, { width: 220, height: 235 }),
    // Hall to living and kitchen
    opening('w-mid-v', 'opening', 280, { width: 150, height: 235 }),
    opening('w-mid-v', 'door', 780, { width: 90, height: 210, swingFlip: false }),
    // Hall to bedrooms and bath
    opening('w-hall-v', 'door', 230, { width: 90, height: 210, hingeFlip: true, swingFlip: true }),
    opening('w-hall-v', 'door', 620, { width: 80, height: 210, hingeFlip: false, swingFlip: true }),
    opening('w-hall-v', 'door', 870, { width: 85, height: 210, hingeFlip: true, swingFlip: true }),
  ];

  const furniture = [
    // Living room
    f('f-rug-living', 'rug', 300, 292, 0, { width: 320, depth: 230, color: '#D8C8B6' }),
    f('f-sofa', 'sofa-3seat', 210, 150, 0, { color: '#8B9A8E' }),
    f('f-coffee-table', 'coffee-table-round', 280, 290, 0, { color: '#B58A5E' }),
    f('f-armchair', 'armchair', 84, 345, 90, { color: '#D98A63' }),
    f('f-tv-console', 'media-console', 680, 506, 180, { color: '#8B6A4E' }),
    f('f-plant-living', 'plant-large', 834, 92, 0),
    f('f-floor-lamp', 'floor-lamp', 388, 110, 0),
    // Kitchen and dining
    f('f-counter', 'kitchen-run', 500, 950, 180, { color: '#8B9A8E' }),
    f('f-fridge', 'fridge', 800, 935, 180, { color: '#C9CDD0' }),
    f('f-island', 'kitchen-island', 480, 780, 0, { color: '#5E7F8C' }),
    f('f-sideboard', 'sideboard', 720, 598, 0, { color: '#A9825E' }),
    f('f-dining-table', 'dining-table', 180, 760, 0, { color: '#A9825E' }),
    f('f-chair-n1', 'dining-chair', 135, 658, 0, { color: '#8B6A4E' }),
    f('f-chair-n2', 'dining-chair', 225, 658, 0, { color: '#8B6A4E' }),
    f('f-chair-s1', 'dining-chair', 135, 862, 180, { color: '#8B6A4E' }),
    f('f-chair-s2', 'dining-chair', 225, 862, 180, { color: '#8B6A4E' }),
    f('f-chair-w', 'dining-chair', 46, 760, 90, { color: '#8B6A4E' }),
    f('f-chair-e', 'dining-chair', 314, 760, 270, { color: '#8B6A4E' }),
    f('f-plant-kitchen', 'plant-small', 852, 604, 0),
    // Hallway
    f('f-runner', 'runner', 990, 520, 90, { color: '#B86545' }),
    f('f-plant-hall', 'plant-small', 952, 72, 0),
    // Primary bedroom
    f('f-bed-primary', 'bed-queen', 1290, 140, 0, { color: '#E4D7C3' }),
    f('f-nightstand-l', 'nightstand', 1160, 58, 0, { color: '#A9825E' }),
    f('f-nightstand-r', 'nightstand', 1422, 58, 0, { color: '#A9825E' }),
    f('f-dresser', 'dresser', 1462, 365, 90, { color: '#A9825E' }),
    f('f-plant-primary', 'plant-small', 1128, 440, 0),
    // Bathroom
    f('f-vanity', 'vanity', 1150, 540, 0, { color: '#E4D7C3' }),
    f('f-shower', 'shower', 1248, 557, 0, { color: '#E4D7C3' }),
    f('f-toilet', 'toilet', 1140, 700, 180, { color: '#F7F5F0' }),
    f('f-bathtub', 'bathtub', 1368, 700, 0, { color: '#F7F5F0' }),
    // Guest bedroom
    f('f-bed-guest', 'bed-twin', 1260, 875, 0, { color: '#8FA6B2' }),
    f('f-nightstand-guest', 'nightstand', 1360, 790, 0, { color: '#A9825E' }),
  ];

  const rawRooms = detectRawRooms(walls);
  const targets: { at: { x: number; y: number }; name: string; flooringId: string; id: string }[] = [
    { at: { x: 450, y: 280 }, name: 'Living Room', flooringId: 'hardwood-oak-natural', id: 'room-living' },
    { at: { x: 450, y: 780 }, name: 'Kitchen & Dining', flooringId: 'tile-wood-look', id: 'room-kitchen' },
    { at: { x: 990, y: 500 }, name: 'Hallway', flooringId: 'tile-wood-look', id: 'room-hall' },
    { at: { x: 1290, y: 250 }, name: 'Primary Bedroom', flooringId: 'carpet-soft-taupe', id: 'room-primary' },
    { at: { x: 1290, y: 625 }, name: 'Bathroom', flooringId: 'tile-castle-gray', id: 'room-bath' },
    { at: { x: 1290, y: 875 }, name: 'Guest Bedroom', flooringId: 'carpet-tile-greige', id: 'room-guest' },
  ];

  const rooms = rawRooms.map((raw) => {
    let best = targets[0];
    let bestDist = Infinity;
    for (const t of targets) {
      const d = Math.hypot(raw.centroid.x - t.at.x, raw.centroid.y - t.at.y);
      if (d < bestDist) {
        bestDist = d;
        best = t;
      }
    }
    return {
      ...raw,
      id: best.id,
      name: best.name,
      flooringId: best.flooringId,
    };
  });

  return {
    id: DEMO_PROJECT_ID,
    name: 'Maple Street Remodel',
    address: '418 Maple Street, Brookfield',
    units: 'imperial',
    areaUnit: 'sqft',
    north: 0,
    plan: null,
    walls,
    openings,
    furniture,
    rooms,
  };
}
