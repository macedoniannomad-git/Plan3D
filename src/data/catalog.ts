import type { FurnitureItem } from '../types';
import { uid } from '../lib/geometry';

export type FurnitureCategory = 'Living' | 'Dining' | 'Kitchen' | 'Bedroom' | 'Bath' | 'Office' | 'Utility' | 'Decor';

export type FurnitureModel =
  | 'sofa'
  | 'sectional'
  | 'armchair'
  | 'coffee-table'
  | 'coffee-table-round'
  | 'media-console'
  | 'bookshelf'
  | 'fireplace'
  | 'builtin-fireplace'
  | 'plant'
  | 'floor-lamp'
  | 'rug'
  | 'dining-table'
  | 'dining-chair'
  | 'sideboard'
  | 'kitchen-run'
  | 'kitchen-island'
  | 'fridge'
  | 'range'
  | 'vanity'
  | 'toilet'
  | 'bathtub'
  | 'shower'
  | 'bed'
  | 'nightstand'
  | 'wardrobe'
  | 'dresser'
  | 'desk'
  | 'office-chair'
  | 'washer-dryer'
  | 'water-heater';

export interface CatalogItem {
  id: string;
  name: string;
  category: FurnitureCategory;
  model: FurnitureModel;
  width: number;
  depth: number;
  height: number;
  color: string;
  palette: string[];
}

export const FURNITURE_CATEGORIES: (FurnitureCategory | 'All')[] = [
  'All',
  'Living',
  'Dining',
  'Kitchen',
  'Bedroom',
  'Bath',
  'Office',
  'Utility',
  'Decor',
];

export const COLOR_PALETTE: { name: string; value: string }[] = [
  { name: 'Chalk', value: '#F3EFE7' },
  { name: 'Oatmeal', value: '#E4D7C3' },
  { name: 'Warm sand', value: '#C9B79C' },
  { name: 'Pale sage', value: '#B7C4B6' },
  { name: 'Eucalyptus', value: '#8B9A8E' },
  { name: 'Blue gray', value: '#8FA6B2' },
  { name: 'Slate blue', value: '#5E7F8C' },
  { name: 'Terracotta', value: '#D98A63' },
  { name: 'Clay', value: '#B86545' },
  { name: 'Walnut', value: '#8B6A4E' },
  { name: 'Oak', value: '#B58A5E' },
  { name: 'Graphite', value: '#5B6465' },
];

const NEUTRALS = ['#F3EFE7', '#E4D7C3', '#C9B79C', '#B7C4B6', '#8B9A8E', '#8FA6B2', '#5E7F8C', '#D98A63'];
const UPHOLSTERY = ['#E4D7C3', '#B7C4B6', '#8B9A8E', '#8FA6B2', '#5E7F8C', '#D98A63', '#B86545', '#5B6465'];
const WOODS = ['#D9CBB8', '#B58A5E', '#8B6A4E', '#A9825E', '#E4D7C3', '#B7C4B6', '#8FA6B2', '#5B6465'];
const CABINETS = ['#F3EFE7', '#E4D7C3', '#B7C4B6', '#8B9A8E', '#8FA6B2', '#5E7F8C', '#B58A5E', '#5B6465'];
const FIXTURES = ['#F7F5F0', '#E4D7C3', '#C9B79C', '#B7C4B6', '#8FA6B2', '#C9CDD0'];

export const FURNITURE_CATALOG: CatalogItem[] = [
  // Living
  { id: 'sofa-3seat', name: '3-seat sofa', category: 'Living', model: 'sofa', width: 220, depth: 92, height: 82, color: '#8B9A8E', palette: UPHOLSTERY },
  { id: 'sectional', name: 'L-shaped sectional', category: 'Living', model: 'sectional', width: 280, depth: 190, height: 84, color: '#C9B79C', palette: UPHOLSTERY },
  { id: 'armchair', name: 'Lounge chair', category: 'Living', model: 'armchair', width: 88, depth: 88, height: 82, color: '#D98A63', palette: UPHOLSTERY },
  { id: 'coffee-table-round', name: 'Round coffee table', category: 'Living', model: 'coffee-table-round', width: 90, depth: 90, height: 38, color: '#B58A5E', palette: WOODS },
  { id: 'coffee-table', name: 'Coffee table', category: 'Living', model: 'coffee-table', width: 120, depth: 65, height: 40, color: '#A9825E', palette: WOODS },
  { id: 'media-console', name: 'TV console + 65" TV', category: 'Living', model: 'media-console', width: 180, depth: 45, height: 175, color: '#8B6A4E', palette: WOODS },
  { id: 'bookshelf', name: 'Bookshelf', category: 'Living', model: 'bookshelf', width: 100, depth: 34, height: 200, color: '#B58A5E', palette: WOODS },
  { id: 'fireplace', name: 'Fireplace', category: 'Living', model: 'fireplace', width: 150, depth: 38, height: 115, color: '#E4D7C3', palette: NEUTRALS },
  { id: 'builtin-fireplace', name: 'Built-in brick fireplace', category: 'Living', model: 'builtin-fireplace', width: 160, depth: 42, height: 240, color: '#A85B43', palette: ['#A85B43', '#8E4A36', '#C47A5A', '#6E3A2C', '#B06548', '#EFE9DE'] },
  // Dining
  { id: 'dining-table', name: 'Dining table (6 seats)', category: 'Dining', model: 'dining-table', width: 190, depth: 95, height: 76, color: '#A9825E', palette: WOODS },
  { id: 'dining-chair', name: 'Dining chair', category: 'Dining', model: 'dining-chair', width: 48, depth: 52, height: 88, color: '#8B6A4E', palette: WOODS },
  { id: 'sideboard', name: 'Sideboard', category: 'Dining', model: 'sideboard', width: 160, depth: 45, height: 80, color: '#A9825E', palette: WOODS },
  // Kitchen
  { id: 'kitchen-run', name: 'Sink counter run', category: 'Kitchen', model: 'kitchen-run', width: 240, depth: 65, height: 92, color: '#8B9A8E', palette: CABINETS },
  { id: 'kitchen-island', name: 'Kitchen island', category: 'Kitchen', model: 'kitchen-island', width: 200, depth: 95, height: 92, color: '#5E7F8C', palette: CABINETS },
  { id: 'fridge', name: 'French-door fridge', category: 'Kitchen', model: 'fridge', width: 92, depth: 72, height: 180, color: '#C9CDD0', palette: FIXTURES },
  { id: 'range', name: 'Slide-in range', category: 'Kitchen', model: 'range', width: 76, depth: 68, height: 92, color: '#C9CDD0', palette: FIXTURES },
  // Bedroom
  { id: 'bed-queen', name: 'Queen bed', category: 'Bedroom', model: 'bed', width: 160, depth: 210, height: 105, color: '#E4D7C3', palette: UPHOLSTERY },
  { id: 'bed-king', name: 'King bed', category: 'Bedroom', model: 'bed', width: 200, depth: 210, height: 105, color: '#8B9A8E', palette: UPHOLSTERY },
  { id: 'bed-twin', name: 'Twin bed', category: 'Bedroom', model: 'bed', width: 100, depth: 200, height: 98, color: '#8FA6B2', palette: UPHOLSTERY },
  { id: 'nightstand', name: 'Nightstand', category: 'Bedroom', model: 'nightstand', width: 50, depth: 42, height: 55, color: '#A9825E', palette: WOODS },
  { id: 'wardrobe', name: 'Wardrobe', category: 'Bedroom', model: 'wardrobe', width: 180, depth: 60, height: 220, color: '#E4D7C3', palette: CABINETS },
  { id: 'dresser', name: 'Dresser', category: 'Bedroom', model: 'dresser', width: 140, depth: 48, height: 82, color: '#A9825E', palette: WOODS },
  // Bath
  { id: 'vanity', name: 'Bath vanity', category: 'Bath', model: 'vanity', width: 90, depth: 55, height: 88, color: '#E4D7C3', palette: CABINETS },
  { id: 'toilet', name: 'Toilet', category: 'Bath', model: 'toilet', width: 42, depth: 68, height: 78, color: '#F7F5F0', palette: FIXTURES },
  { id: 'bathtub', name: 'Bathtub', category: 'Bath', model: 'bathtub', width: 170, depth: 76, height: 58, color: '#F7F5F0', palette: FIXTURES },
  { id: 'shower', name: 'Walk-in shower', category: 'Bath', model: 'shower', width: 100, depth: 100, height: 210, color: '#E4D7C3', palette: NEUTRALS },
  // Office
  { id: 'desk', name: 'Desk', category: 'Office', model: 'desk', width: 140, depth: 70, height: 75, color: '#A9825E', palette: WOODS },
  { id: 'office-chair', name: 'Office chair', category: 'Office', model: 'office-chair', width: 62, depth: 62, height: 100, color: '#5B6465', palette: UPHOLSTERY },
  // Utility
  { id: 'washer-dryer', name: 'Stacked washer + dryer', category: 'Utility', model: 'washer-dryer', width: 70, depth: 75, height: 190, color: '#C9CDD0', palette: FIXTURES },
  { id: 'water-heater', name: 'Water heater', category: 'Utility', model: 'water-heater', width: 58, depth: 58, height: 150, color: '#C9CDD0', palette: FIXTURES },
  // Decor
  { id: 'plant-large', name: 'Fiddle-leaf fig', category: 'Decor', model: 'plant', width: 55, depth: 55, height: 160, color: '#6E8F6B', palette: ['#6E8F6B', '#8B9A8E', '#557A5A', '#B7C4B6'] },
  { id: 'plant-small', name: 'Snake plant', category: 'Decor', model: 'plant', width: 36, depth: 36, height: 75, color: '#557A5A', palette: ['#6E8F6B', '#8B9A8E', '#557A5A', '#B7C4B6'] },
  { id: 'floor-lamp', name: 'Floor lamp', category: 'Decor', model: 'floor-lamp', width: 42, depth: 42, height: 165, color: '#E4D7C3', palette: NEUTRALS },
  { id: 'rug', name: 'Woven area rug', category: 'Decor', model: 'rug', width: 240, depth: 160, height: 2, color: '#C9B79C', palette: ['#E4D7C3', '#C9B79C', '#B7C4B6', '#8FA6B2', '#D98A63', '#8B6A4E'] },
  { id: 'runner', name: 'Hall runner', category: 'Decor', model: 'rug', width: 280, depth: 75, height: 2, color: '#B86545', palette: ['#B86545', '#8B9A8E', '#8FA6B2', '#C9B79C', '#8B6A4E'] },
];

export function getCatalogItem(id: string): CatalogItem {
  return FURNITURE_CATALOG.find((item) => item.id === id) ?? FURNITURE_CATALOG[0];
}

export function createFurnitureItem(
  catalogId: string,
  x: number,
  y: number,
  rotation = 0,
  overrides: Partial<FurnitureItem> = {},
): FurnitureItem {
  const def = getCatalogItem(catalogId);
  return {
    id: uid('f'),
    catalogId: def.id,
    x,
    y,
    rotation,
    width: def.width,
    depth: def.depth,
    height: def.height,
    color: def.color,
    ...overrides,
  };
}
