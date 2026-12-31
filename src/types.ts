export type Units = 'imperial' | 'metric';
export type AreaUnit = 'sqft' | 'm2';
export type ViewKey = 'plan' | '3d' | 'flooring';

export type WallKind = 'wall' | 'fence';

export type OpeningType =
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

export type ToolKey =
  | 'select'
  | 'wall'
  | 'fence'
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
  | 'panel'
  | 'pan';

export interface Point {
  x: number;
  y: number;
}

/** All coordinates and sizes are stored in centimeters. */
export interface Wall {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thickness: number;
  height: number;
  color: string;
  kind: WallKind;
}

export interface Opening {
  id: string;
  wallId: string;
  /** Distance in cm from the start of the wall to the center of the opening. */
  pos: number;
  width: number;
  height: number;
  sill: number;
  type: OpeningType;
  hingeFlip?: boolean;
  swingFlip?: boolean;
  slideRight?: boolean;
  /** Arched top for an open passage. */
  arched?: boolean;
}

export interface FurnitureItem {
  id: string;
  catalogId: string;
  x: number;
  y: number;
  /** Clockwise rotation in degrees in plan view. 0 means the front faces down. */
  rotation: number;
  width: number;
  depth: number;
  height: number;
  color: string;
}

export interface Room {
  id: string;
  name: string;
  polygon: Point[];
  areaM2: number;
  centroid: Point;
  flooringId: string;
}

export interface PlanImage {
  src: string;
  widthCm: number;
  heightCm: number;
  opacity: number;
  visible: boolean;
}

export interface Project {
  id: string;
  name: string;
  address: string;
  units: Units;
  areaUnit: AreaUnit;
  /** Which compass direction the top of the plan faces, in degrees. 0 = north. */
  north: number;
  plan: PlanImage | null;
  walls: Wall[];
  openings: Opening[];
  furniture: FurnitureItem[];
  rooms: Room[];
}

export type SelectionKind = 'wall' | 'opening' | 'furniture' | 'room';

export interface Selection {
  kind: SelectionKind;
  id: string;
}

export interface ToastMessage {
  id: number;
  text: string;
  tone?: 'info' | 'success' | 'warn';
}
