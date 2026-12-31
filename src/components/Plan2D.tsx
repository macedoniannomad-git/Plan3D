import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Minus, Plus } from 'lucide-react';
import type {
  FurnitureItem,
  Opening,
  OpeningType,
  Point,
  Project,
  Room,
  Selection,
  ToolKey,
  Wall,
} from '../types';
import {
  FLOORING_PRODUCTS,
  getFlooringProduct,
  type FlooringProduct,
} from '../data/products';
import { getCatalogItem } from '../data/catalog';
import {
  OPENING_DEFAULTS,
  boundsOf,
  dist,
  isOpeningTool,
  wallAngle,
  wallExtension,
  wallLength,
  pointOnWall,
  makeOpening,
  solidIntervals,
  uid,
} from '../lib/geometry';
import { clamp, formatLengthCompact } from '../lib/format';
import { Compass } from './Compass';

interface Plan2DProps {
  project: Project;
  tool: ToolKey;
  setTool: (tool: ToolKey) => void;
  selected: Selection | null;
  setSelected: (selection: Selection | null) => void;
  onProjectChange: (updater: (project: Project) => Project) => void;
  fitNonce: number;
}

type DragState =
  | { kind: 'pan'; startX: number; startY: number; tx: number; ty: number; moved: boolean }
  | { kind: 'move-furniture'; id: string; offX: number; offY: number; moved: boolean }
  | {
      kind: 'rotate-furniture';
      id: string;
      center: Point;
      startAngle: number;
      startRotation: number;
      moved: boolean;
    }
  | { kind: 'resize-furniture'; id: string; moved: boolean }
  | { kind: 'move-opening'; id: string; wallId: string; moved: boolean }
  | {
      kind: 'move-wall';
      id: string;
      start: Point;
      original: { x1: number; y1: number; x2: number; y2: number };
      moved: boolean;
    }
  | { kind: 'move-wall-end'; id: string; which: 'start' | 'end'; moved: boolean };

interface ViewState {
  scale: number;
  tx: number;
  ty: number;
}

function contentBounds(project: Project) {
  const points: Point[] = [];
  for (const w of project.walls) points.push({ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 });
  if (project.plan) points.push({ x: 0, y: 0 }, { x: project.plan.widthCm, y: project.plan.heightCm });
  for (const f of project.furniture) {
    const r = Math.hypot(f.width, f.depth) / 2;
    points.push({ x: f.x - r, y: f.y - r }, { x: f.x + r, y: f.y + r });
  }
  if (points.length === 0) return { minX: -600, minY: -400, maxX: 600, maxY: 400 };
  const b = boundsOf(points);
  return {
    minX: b.minX - 50,
    minY: b.minY - 50,
    maxX: b.maxX + 50,
    maxY: b.maxY + 50,
  };
}

function snapGrid(value: number, step = 10): number {
  return Math.round(value / step) * step;
}

function snapPoint(p: Point, walls: Wall[], last?: Point | null): Point {
  let best: Point | null = null;
  let bestDist = 15;
  for (const w of walls) {
    for (const c of [{ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }]) {
      const d = dist(p, c);
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
  }
  if (best) return { ...best };
  let x = snapGrid(p.x);
  let y = snapGrid(p.y);
  if (last) {
    if (Math.abs(x - last.x) <= 16) x = last.x;
    if (Math.abs(y - last.y) <= 16) y = last.y;
  }
  return { x, y };
}

function snapWallPoint(p: Point, walls: Wall[], ignoreId: string): Point {
  let best: Point | null = null;
  let bestDist = 14;
  for (const w of walls) {
    if (w.id === ignoreId) continue;
    for (const c of [{ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }]) {
      const d = dist(p, c);
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
  }
  if (best) return { ...best };
  return { x: snapGrid(p.x), y: snapGrid(p.y) };
}

function norm360(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

function floorPatternId(productId: string): string {
  return `floor-pattern-${productId}`;
}

function FloorPatternDefs({ products }: { products: FlooringProduct[] }) {
  return (
    <defs>
      {products.map((p) => {
        const [base, dark, light, deeper] = p.palette;
        const id = floorPatternId(p.id);
        if (p.pattern === 'oak' || p.pattern === 'walnut' || p.pattern === 'laminate' || p.pattern === 'lvp') {
          const w = p.pattern === 'laminate' ? 112 : 120;
          const h = p.pattern === 'lvp' ? 20 : p.pattern === 'walnut' ? 18 : 16;
          return (
            <pattern key={id} id={id} width={w} height={h * 2} patternUnits="userSpaceOnUse">
              <rect width={w} height={h * 2} fill={base} />
              <rect x="0" y="0" width={w} height={h} fill={light} opacity="0.28" />
              <rect x="0" y={h} width={w} height={h} fill={dark} opacity="0.2" />
              <path d={`M0 ${h} H${w} M0 ${h * 2} H${w}`} stroke={deeper} strokeWidth="1.1" opacity="0.55" />
              <path d={`M${w * 0.36} 0 V${h} M${w * 0.78} ${h} V${h * 2}`} stroke={deeper} strokeWidth="0.9" opacity="0.45" />
              <path d={`M0 ${h * 0.45} H${w} M0 ${h * 1.4} H${w}`} stroke={light} strokeWidth="0.7" opacity="0.4" />
            </pattern>
          );
        }
        if (p.pattern === 'tile-wood') {
          return (
            <pattern key={id} id={id} width="92" height="30" patternUnits="userSpaceOnUse">
              <rect width="92" height="30" fill={base} />
              <rect x="2" y="2" width="42" height="26" fill={light} opacity="0.3" />
              <rect x="48" y="2" width="42" height="26" fill={dark} opacity="0.25" />
              <path d="M0 0 H92 M0 15 H92 M0 30 H92 M0 0 V30 M46 0 V30 M92 0 V30" stroke={deeper} strokeWidth="1.25" opacity="0.48" />
            </pattern>
          );
        }
        if (p.pattern === 'tile-stone' || p.pattern === 'sheet') {
          const size = p.pattern === 'sheet' ? 42 : 36;
          return (
            <pattern key={id} id={id} width={size} height={size} patternUnits="userSpaceOnUse">
              <rect width={size} height={size} fill={base} />
              <rect x="1" y="1" width={size - 2} height={size - 2} fill={light} opacity="0.26" />
              <path d={`M0 0 H${size} M0 0 V${size}`} stroke={deeper} strokeWidth="1.2" opacity="0.45" />
              <circle cx={size * 0.7} cy={size * 0.3} r="1.1" fill={deeper} opacity="0.2" />
              <circle cx={size * 0.3} cy={size * 0.75} r="0.9" fill={light} opacity="0.5" />
            </pattern>
          );
        }
        if (p.pattern === 'carpet-tile') {
          return (
            <pattern key={id} id={id} width="24" height="24" patternUnits="userSpaceOnUse">
              <rect width="24" height="24" fill={base} />
              <rect x="1" y="1" width="22" height="22" fill={light} opacity="0.22" />
              <path d="M0 0 H24 M0 0 V24" stroke={deeper} strokeWidth="1" opacity="0.35" />
              <path d="M4 7 H18 M6 12 H20 M3 17 H16" stroke={light} strokeWidth="0.7" opacity="0.4" />
            </pattern>
          );
        }
        if (p.pattern === 'carpet') {
          return (
            <pattern key={id} id={id} width="11" height="11" patternUnits="userSpaceOnUse">
              <rect width="11" height="11" fill={base} />
              <rect x="0" y="0" width="11" height="11" fill={light} opacity="0.2" />
              <circle cx="2.5" cy="2.5" r="0.8" fill={light} opacity="0.65" />
              <circle cx="7.5" cy="8" r="0.8" fill={deeper} opacity="0.35" />
              <path d="M0 5.5 H11" stroke={light} strokeWidth="0.5" opacity="0.3" />
            </pattern>
          );
        }
        // concrete
        return (
          <pattern key={id} id={id} width="38" height="38" patternUnits="userSpaceOnUse">
            <rect width="38" height="38" fill={base} />
            <circle cx="7" cy="9" r="1.1" fill={light} opacity="0.65" />
            <circle cx="25" cy="6" r="0.8" fill={deeper} opacity="0.35" />
            <circle cx="17" cy="21" r="1.3" fill={light} opacity="0.45" />
            <circle cx="31" cy="28" r="1" fill={deeper} opacity="0.3" />
            <circle cx="8" cy="31" r="0.8" fill={light} opacity="0.55" />
            <path d="M2 18 Q12 14 20 19 T36 17" stroke={light} strokeWidth="0.6" fill="none" opacity="0.3" />
          </pattern>
        );
      })}
    </defs>
  );
}

function OpeningGlyph({
  wall,
  opening,
  selected,
  px,
  onPointerDown,
}: {
  wall: Wall;
  opening: Opening;
  selected: boolean;
  px: number;
  onPointerDown: (event: React.PointerEvent<SVGGElement>, opening: Opening) => void;
}) {
  const center = pointOnWall(wall, opening.pos);
  const angle = (wallAngle(wall) * 180) / Math.PI;
  const w = opening.width;
  const t = wall.thickness;
  const hitH = Math.max(t + 18 * px, 28 * px);
  const sw = 1.55 * px;
  const type = opening.type;
  const z = opening.swingFlip ? -1 : 1;
  const hingeLeft = !opening.hingeFlip;
  const leafColor = '#303b39';
  const arcColor = '#70807b';
  const windowStroke = '#3e7e8a';

  const singleDoor = (hinge: number, other: number, leafW: number, sweep: number) => (
    <>
      <path d={`M ${other} 0 A ${leafW} ${leafW} 0 0 ${sweep} ${hinge} ${z * leafW}`} fill="none" stroke={arcColor} strokeWidth={1.25 * px} strokeDasharray={`${4 * px} ${3 * px}`} />
      <line x1={hinge} y1="0" x2={hinge} y2={z * leafW} stroke={leafColor} strokeWidth={2.1 * px} strokeLinecap="round" />
      <circle cx={hinge} cy="0" r={2.2 * px} fill={leafColor} />
    </>
  );

  let glyph: React.ReactNode = null;
  if (type === 'door') {
    const hx = hingeLeft ? -w / 2 : w / 2;
    const other = -hx;
    const sweep = z * (hingeLeft ? 1 : -1) > 0 ? 1 : 0;
    glyph = singleDoor(hx, other, w, sweep);
  } else if (type === 'double') {
    const leafW = w / 2;
    const leftSweep = z > 0 ? 1 : 0;
    const rightSweep = z > 0 ? 0 : 1;
    glyph = (
      <>
        <path d={`M 0 0 A ${leafW} ${leafW} 0 0 ${leftSweep} ${-leafW} ${z * leafW}`} fill="none" stroke={arcColor} strokeWidth={1.25 * px} strokeDasharray={`${4 * px} ${3 * px}`} />
        <line x1={-w / 2} y1="0" x2={-w / 2} y2={z * leafW} stroke={leafColor} strokeWidth={2 * px} strokeLinecap="round" />
        <path d={`M 0 0 A ${leafW} ${leafW} 0 0 ${rightSweep} ${leafW} ${z * leafW}`} fill="none" stroke={arcColor} strokeWidth={1.25 * px} strokeDasharray={`${4 * px} ${3 * px}`} />
        <line x1={w / 2} y1="0" x2={w / 2} y2={z * leafW} stroke={leafColor} strokeWidth={2 * px} strokeLinecap="round" />
        <circle cx={-w / 2} cy="0" r={2.2 * px} fill={leafColor} />
        <circle cx={w / 2} cy="0" r={2.2 * px} fill={leafColor} />
      </>
    );
  } else if (type === 'french') {
    const leafW = w / 2;
    const leftSweep = z > 0 ? 1 : 0;
    const rightSweep = z > 0 ? 0 : 1;
    glyph = (
      <>
        <path d={`M 0 0 A ${leafW} ${leafW} 0 0 ${leftSweep} ${-leafW} ${z * leafW}`} fill="none" stroke={arcColor} strokeWidth={1.25 * px} strokeDasharray={`${4 * px} ${3 * px}`} />
        <path d={`M 0 0 A ${leafW} ${leafW} 0 0 ${rightSweep} ${leafW} ${z * leafW}`} fill="none" stroke={arcColor} strokeWidth={1.25 * px} strokeDasharray={`${4 * px} ${3 * px}`} />
        <rect x={-w / 2 - 2 * px} y={-1.6 * px} width={3.2 * px} height={leafW} fill="#E8F1F2" stroke={windowStroke} strokeWidth={1.3 * px} transform={`rotate(90 ${-w / 2} ${leafW / 2})`} />
        <rect x={w / 2 - 1.6 * px} y={-leafW} width={3.2 * px} height={leafW} fill="#E8F1F2" stroke={windowStroke} strokeWidth={1.3 * px} />
        <line x1={-w / 2} y1="0" x2={-w / 2} y2={z * leafW} stroke={windowStroke} strokeWidth={2 * px} strokeLinecap="round" />
        <line x1={w / 2} y1="0" x2={w / 2} y2={z * leafW} stroke={windowStroke} strokeWidth={2 * px} strokeLinecap="round" />
      </>
    );
  } else if (type === 'barn-door') {
    glyph = (
      <>
        <line x1={-w * 0.62} y1={-t * 0.62} x2={w * 0.62} y2={-t * 0.62} stroke={leafColor} strokeWidth={1.8 * px} />
        <line x1={-w / 2 - 8 * px} y1={-t * 0.62} x2={-w / 2 - 8 * px} y2={-t * 0.62 - 4 * px} stroke={leafColor} strokeWidth={1.4 * px} />
        <line x1={w / 2 + 8 * px} y1={-t * 0.62} x2={w / 2 + 8 * px} y2={-t * 0.62 - 4 * px} stroke={leafColor} strokeWidth={1.4 * px} />
        <rect x={-w / 2 - 9 * px} y={-t * 0.55} width={w + 18 * px} height={t * 0.18 + 3 * px} fill="#8B6A4E" stroke={leafColor} strokeWidth={sw} />
        <line x1={-w / 2} y1={-t * 0.46} x2={w / 2} y2={-t * 0.46} stroke="#F8F4EC" strokeWidth={0.7 * px} opacity="0.6" />
        <polyline points={`${w * 0.3 - 4 * px},${-t * 0.46 - 3 * px} ${w * 0.42},${-t * 0.46} ${w * 0.3 - 4 * px},${-t * 0.46 + 3 * px}`} fill="none" stroke="#F8F4EC" strokeWidth={1.1 * px} />
      </>
    );
  } else if (type === 'closet-door') {
    const off = 3.5 * px;
    glyph = (
      <>
        <rect x={-w / 2} y={-off - 1.6 * px} width={w * 0.56} height={3.2 * px} fill="#EFEAE0" stroke={leafColor} strokeWidth={sw} />
        <rect x={-w * 0.06} y={off - 1.6 * px} width={w * 0.56} height={3.2 * px} fill="#EFEAE0" stroke={leafColor} strokeWidth={sw} />
        <line x1={-w * 0.18} y1={-off - 0.4 * px} x2={-w * 0.18} y2={-off + 0.4 * px} stroke={leafColor} strokeWidth={1.2 * px} />
        <line x1={w * 0.24} y1={off - 0.4 * px} x2={w * 0.24} y2={off + 0.4 * px} stroke={leafColor} strokeWidth={1.2 * px} />
      </>
    );
  } else if (type === 'fence-door') {
    const hx = hingeLeft ? -w / 2 : w / 2;
    const other = -hx;
    const sweep = z * (hingeLeft ? 1 : -1) > 0 ? 1 : 0;
    glyph = (
      <g>
        {singleDoor(hx, other, w, sweep)}
        <line x1={-w / 2} y1={0} x2={w / 2} y2={0} stroke="#7B8F82" strokeWidth={1.1 * px} strokeDasharray={`${3 * px} ${3 * px}`} />
      </g>
    );
  } else if (type === 'sliding') {
    const off = 4 * px;
    glyph = (
      <>
        <rect x={-w / 2} y={-off - 1.5 * px} width={w * 0.62} height={3 * px} rx={0.8 * px} fill="#E8F1F2" stroke={windowStroke} strokeWidth={sw} />
        <rect x={-w * 0.12} y={off - 1.5 * px} width={w * 0.62} height={3 * px} rx={0.8 * px} fill="#E8F1F2" stroke={windowStroke} strokeWidth={sw} />
        <line x1={-w * 0.35} y1={-off - 8 * px} x2={w * 0.35} y2={-off - 8 * px} stroke={windowStroke} strokeWidth={1.2 * px} />
        <polyline points={`${w * 0.35 - 5 * px},${-off - 8 * px - 3 * px} ${w * 0.35},${-off - 8 * px} ${w * 0.35 - 5 * px},${-off - 8 * px + 3 * px}`} fill="none" stroke={windowStroke} strokeWidth={1.2 * px} />
      </>
    );
  } else if (type === 'panel') {
    glyph = (
      <>
        <rect x={-w / 2} y={-t * 0.42} width={w} height={t * 0.84} fill="#EFEAE0" stroke={leafColor} strokeWidth={sw} />
        <line x1={w * 0.18} y1={-t * 0.18} x2={w * 0.18} y2={t * 0.18} stroke={leafColor} strokeWidth={1.6 * px} />
        <line x1={-w / 2} y1={-t * 0.42} x2={w / 2} y2={-t * 0.42} stroke="#B9ADA0" strokeWidth={0.8 * px} />
      </>
    );
  } else if (type === 'opening') {
    glyph = (
      <>
        <line x1={-w / 2} y1="0" x2={w / 2} y2="0" stroke="#71877b" strokeWidth={1.3 * px} strokeDasharray={`${5 * px} ${4 * px}`} />
        <line x1={-w / 2} y1={-t / 2} x2={-w / 2} y2={t / 2} stroke="#71877b" strokeWidth={1.6 * px} />
        <line x1={w / 2} y1={-t / 2} x2={w / 2} y2={t / 2} stroke="#71877b" strokeWidth={1.6 * px} />
        {opening.arched && (
          <path
            d={`M ${-w / 2} ${-t * 0.25} Q 0 ${-t * 1.6} ${w / 2} ${-t * 0.25}`}
            fill="none"
            stroke="#71877b"
            strokeWidth={1.2 * px}
          />
        )}
      </>
    );
  } else {
    // window family: standard, sliding, vertical sliding, fixed and bath window
    const h = Math.min(t, 18);
    const isSliding = type === 'sliding-window' || type === 'bath-window';
    const isVertical = type === 'vertical-window';
    const isFixed = type === 'fixed-window';
    glyph = (
      <>
        <rect x={-w / 2} y={-h / 2} width={w} height={h} fill="#E7F2F3" stroke={windowStroke} strokeWidth={sw} />
        {!isFixed && !isVertical && (
          <line x1={0} y1={-h / 2} x2={0} y2={h / 2} stroke={windowStroke} strokeWidth={sw} />
        )}
        {!isFixed && !isSliding && (
          <line x1={-w / 2} y1="0" x2={w / 2} y2="0" stroke={windowStroke} strokeWidth={1.25 * px} />
        )}
        {isSliding && !isFixed && (
          <line x1={w * 0.08} y1={-h * 0.22} x2={w * 0.42} y2={-h * 0.22} stroke={windowStroke} strokeWidth={0.9 * px} />
        )}
        {isVertical && (
          <>
            <line x1={0} y1={-h * 0.12} x2={0} y2={-h * 0.42} stroke={windowStroke} strokeWidth={1.1 * px} />
            <polyline points={`${-3 * px},${-h * 0.34} 0,${-h * 0.44} ${3 * px},${-h * 0.34}`} fill="none" stroke={windowStroke} strokeWidth={1.1 * px} />
          </>
        )}
        {isFixed && (
          <>
            <line x1={-w / 2 + 3 * px} y1={-h / 2 + 2 * px} x2={w / 2 - 3 * px} y2={-h / 2 + 2 * px} stroke={windowStroke} strokeWidth={0.8 * px} />
            <line x1={-w / 2 + 3 * px} y1={h / 2 - 2 * px} x2={w / 2 - 3 * px} y2={h / 2 - 2 * px} stroke={windowStroke} strokeWidth={0.8 * px} />
          </>
        )}
        <line x1={-w / 2} y1={-h / 2} x2={-w / 2} y2={h / 2} stroke={windowStroke} strokeWidth={sw * 1.4} />
        <line x1={w / 2} y1={-h / 2} x2={w / 2} y2={h / 2} stroke={windowStroke} strokeWidth={sw * 1.4} />
      </>
    );
  }

  return (
    <g transform={`translate(${center.x} ${center.y}) rotate(${angle})`}>
      {selected && (
        <rect
          x={-w / 2 - 5 * px}
          y={-hitH / 2 - 3 * px}
          width={w + 10 * px}
          height={hitH + 6 * px}
          rx={4 * px}
          fill="none"
          stroke="var(--accent)"
          strokeWidth={1.8 * px}
          strokeDasharray={`${5 * px} ${3 * px}`}
          pointerEvents="none"
        />
      )}
      {glyph}
      <rect
        x={-w / 2 - 3 * px}
        y={-hitH / 2}
        width={w + 6 * px}
        height={hitH}
        fill="transparent"
        style={{ cursor: 'grab', pointerEvents: 'all' }}
        onPointerDown={(event) => onPointerDown(event, opening)}
      />
    </g>
  );
}

function FurnitureGlyph({
  item,
  selected,
  px,
  interactive,
  onPointerDown,
  onRotateDown,
  onResizeDown,
}: {
  item: FurnitureItem;
  selected: boolean;
  px: number;
  interactive: boolean;
  onPointerDown: (event: React.PointerEvent<SVGGElement>, item: FurnitureItem) => void;
  onRotateDown: (event: React.PointerEvent<SVGCircleElement>, item: FurnitureItem) => void;
  onResizeDown: (event: React.PointerEvent<SVGRectElement>, item: FurnitureItem) => void;
}) {
  const def = getCatalogItem(item.catalogId);
  const w = item.width;
  const d = item.depth;
  const model = def.model;
  const x0 = -w / 2;
  const y0 = -d / 2;
  // Detail padding unit. It follows zoom, but never grows past 2.5% of the
  // item size, so small furniture and zoomed-out plans keep valid geometry.
  const q = Math.min(px, w * 0.025, d * 0.025);
  const sw = 1.3 * px;
  const stroke = 'rgba(38, 48, 46, 0.58)';
  const soft = 'rgba(255, 255, 255, 0.25)';

  let shape: React.ReactNode;
  switch (model) {
    case 'sofa':
    case 'armchair': {
      const arm = Math.min(w * 0.1, 16);
      shape = (
        <>
          <rect x={x0} y={y0} width={w} height={d} rx={9 * px} fill={item.color} stroke={stroke} strokeWidth={sw} />
          <rect x={x0 + arm} y={y0 + 3 * px} width={w - arm * 2} height={d * 0.3} rx={6 * px} fill={soft} />
          <rect x={x0} y={y0} width={arm} height={d} rx={6 * px} fill="rgba(0,0,0,0.06)" />
          <rect x={x0 + w - arm} y={y0} width={arm} height={d} rx={6 * px} fill="rgba(0,0,0,0.06)" />
          <line x1={0} y1={y0 + d * 0.34} x2={0} y2={y0 + d - 2 * px} stroke="rgba(255,255,255,0.35)" strokeWidth={1.2 * px} />
        </>
      );
      break;
    }
    case 'sectional': {
      const mainD = d * 0.56;
      const returnW = w * 0.42;
      shape = (
        <>
          <rect x={x0} y={y0} width={w} height={mainD} rx={8 * q} fill={item.color} stroke={stroke} strokeWidth={sw} />
          <rect x={x0} y={y0 + mainD - 2} width={returnW} height={d - mainD + 2} rx={8 * q} fill={item.color} stroke={stroke} strokeWidth={sw} />
          <rect x={x0 + 8 * q} y={y0 + 4 * q} width={w - 16 * q} height={mainD * 0.3} rx={5 * q} fill={soft} />
          <rect x={x0 + w - returnW + 8 * q} y={y0 + 4 * q} width={returnW - 16 * q} height={d - 28 * q} rx={5 * q} fill={soft} opacity="0.6" />
        </>
      );
      break;
    }
    case 'coffee-table':
    case 'dining-table':
    case 'desk':
    case 'sideboard':
    case 'dresser':
    case 'nightstand':
    case 'media-console': {
      shape = (
        <>
          <rect x={x0} y={y0} width={w} height={d} rx={3 * px} fill={item.color} stroke={stroke} strokeWidth={sw} />
          <rect x={x0 + 4 * px} y={y0 + 4 * px} width={w - 8 * px} height={d - 8 * px} rx={2 * px} fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth={0.8 * px} />
          {model === 'media-console' && (
            <>
              <rect x={-w * 0.36} y={y0 + 5 * px} width={w * 0.72} height={4 * px} rx={1 * px} fill="#354043" />
              <line x1={0} y1={y0 + 9 * px} x2={0} y2={y0 + 17 * px} stroke="#354043" strokeWidth={1.5 * px} />
            </>
          )}
          {model === 'nightstand' && <line x1={x0 + 4 * px} y1={0} x2={x0 + w - 4 * px} y2={0} stroke={stroke} strokeWidth={0.8 * px} />}
          {model === 'dresser' && (
            <>
              <line x1={-w / 3} y1={y0 + 3 * px} x2={-w / 3} y2={-y0 - 3 * px} stroke={stroke} strokeWidth={0.8 * px} />
              <line x1={w / 3} y1={y0 + 3 * px} x2={w / 3} y2={-y0 - 3 * px} stroke={stroke} strokeWidth={0.8 * px} />
              <line x1={x0 + 5 * px} y1={0} x2={-x0 - 5 * px} y2={0} stroke={stroke} strokeWidth={0.8 * px} />
            </>
          )}
          {model === 'sideboard' && (
            <>
              <line x1={-w / 4} y1={y0 + 4 * px} x2={-w / 4} y2={-y0 - 4 * px} stroke={stroke} strokeWidth={0.8 * px} />
              <line x1={w / 4} y1={y0 + 4 * px} x2={w / 4} y2={-y0 - 4 * px} stroke={stroke} strokeWidth={0.8 * px} />
            </>
          )}
          {model === 'desk' && <rect x={x0 + w * 0.62} y={y0 + 5 * px} width={w * 0.3} height={d * 0.3} rx={1.5 * px} fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth={0.8 * px} />}
        </>
      );
      break;
    }
    case 'coffee-table-round': {
      shape = (
        <>
          <circle cx="0" cy="0" r={Math.min(w, d) / 2} fill={item.color} stroke={stroke} strokeWidth={sw} />
          <circle cx="0" cy="0" r={Math.min(w, d) / 2 - 6 * px} fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth={0.8 * px} />
        </>
      );
      break;
    }
    case 'bed': {
      const pillowInset = 8 * q;
      const pillowW = w / 2 - 12 * q;
      const pillowY = y0 + 5 * q;
      const pillowH = 14 * q;
      shape = (
        <>
          <rect x={x0} y={y0} width={w} height={d} rx={4 * q} fill={item.color} stroke={stroke} strokeWidth={sw} />
          <rect x={x0 + 5 * q} y={y0 + 18 * q} width={w - 10 * q} height={d - 23 * q} rx={4 * q} fill="#F8F4EC" stroke="rgba(60,70,66,0.22)" strokeWidth={0.8 * px} />
          <rect x={x0 + pillowInset} y={pillowY} width={pillowW} height={pillowH} rx={4 * q} fill="#FDFBF7" stroke="rgba(60,70,66,0.2)" strokeWidth={0.7 * px} />
          <rect x={4 * q} y={pillowY} width={pillowW} height={pillowH} rx={4 * q} fill="#FDFBF7" stroke="rgba(60,70,66,0.2)" strokeWidth={0.7 * px} />
          <rect x={x0 + 5 * q} y={y0 + d * 0.52} width={w - 10 * q} height={d * 0.36} rx={3 * q} fill={item.color} opacity="0.78" />
          <line x1={x0 + pillowInset} y1={y0 + d * 0.52} x2={-x0 - pillowInset} y2={y0 + d * 0.52} stroke="rgba(255,255,255,0.55)" strokeWidth={1.2 * px} />
        </>
      );
      break;
    }
    case 'kitchen-run':
    case 'kitchen-island': {
      shape = (
        <>
          <rect x={x0} y={y0} width={w} height={d} rx={2 * px} fill={item.color} stroke={stroke} strokeWidth={sw} />
          <rect x={x0} y={y0} width={w} height={d * 0.24} rx={2 * px} fill="#EEE9DF" stroke={stroke} strokeWidth={0.8 * px} />
          <rect x={-w * 0.18} y={-d * 0.1} width={w * 0.36} height={d * 0.28} rx={4 * px} fill="#D9E4E5" stroke="#778B8F" strokeWidth={0.9 * px} />
          <circle cx="0" cy={d * 0.13} r={2.2 * px} fill="#5F7275" />
          <line x1={x0 + w * 0.12} y1={y0 + d * 0.32} x2={x0 + w * 0.12} y2={y0 + d * 0.92} stroke="rgba(0,0,0,0.18)" strokeWidth={0.8 * px} />
          <line x1={w * 0.12} y1={y0 + d * 0.32} x2={w * 0.12} y2={y0 + d * 0.92} stroke="rgba(0,0,0,0.18)" strokeWidth={0.8 * px} />
          {model === 'kitchen-run' && <line x1={x0 + w * 0.76} y1={y0 + d * 0.36} x2={x0 + w * 0.76} y2={-y0 - 5 * px} stroke="rgba(0,0,0,0.2)" strokeWidth={0.8 * px} />}
        </>
      );
      break;
    }
    case 'fridge': {
      shape = (
        <>
          <rect x={x0} y={y0} width={w} height={d} rx={3 * px} fill={item.color} stroke={stroke} strokeWidth={sw} />
          <line x1={0} y1={y0 + 3 * px} x2={0} y2={-y0 - 3 * px} stroke="rgba(40,50,50,0.35)" strokeWidth={1 * px} />
          <line x1={w * 0.12} y1={y0 + d * 0.52} x2={w * 0.34} y2={y0 + d * 0.52} stroke="rgba(40,50,50,0.45)" strokeWidth={1.2 * px} />
          <line x1={-w * 0.34} y1={y0 + d * 0.52} x2={-w * 0.12} y2={y0 + d * 0.52} stroke="rgba(40,50,50,0.45)" strokeWidth={1.2 * px} />
        </>
      );
      break;
    }
    case 'range': {
      shape = (
        <>
          <rect x={x0} y={y0} width={w} height={d} rx={3 * px} fill={item.color} stroke={stroke} strokeWidth={sw} />
          {[-1, 1].map((sx) =>
            [-1, 1].map((sy) => (
              <circle key={`${sx}${sy}`} cx={sx * w * 0.23} cy={sy * d * 0.22} r={Math.min(w, d) * 0.1} fill="#F5F3EF" stroke="rgba(40,50,50,0.4)" strokeWidth={0.8 * px} />
            )),
          )}
          <line x1={x0 + 5 * px} y1={y0 + d * 0.88} x2={-x0 - 5 * px} y2={y0 + d * 0.88} stroke="rgba(40,50,50,0.4)" strokeWidth={1.5 * px} />
        </>
      );
      break;
    }
    case 'vanity': {
      shape = (
        <>
          <rect x={x0} y={y0} width={w} height={d} rx={3 * px} fill={item.color} stroke={stroke} strokeWidth={sw} />
          <rect x={x0} y={y0} width={w} height={d * 0.2} fill="#F1ECE3" stroke="rgba(40,50,50,0.25)" strokeWidth={0.7 * px} />
          <ellipse cx="0" cy={-d * 0.12} rx={w * 0.24} ry={d * 0.22} fill="#FDFBF7" stroke="#7E9296" strokeWidth={0.9 * px} />
          <circle cx="0" cy={-d * 0.32} r={2.2 * px} fill="#7A8D90" />
          <line x1={-w * 0.33} y1={y0 + d * 0.34} x2={-w * 0.33} y2={-y0 - 4 * px} stroke="rgba(0,0,0,0.17)" strokeWidth={0.8 * px} />
          <line x1={w * 0.33} y1={y0 + d * 0.34} x2={w * 0.33} y2={-y0 - 4 * px} stroke="rgba(0,0,0,0.17)" strokeWidth={0.8 * px} />
        </>
      );
      break;
    }
    case 'toilet': {
      shape = (
        <>
          <rect x={x0 + 3 * q} y={y0} width={w - 6 * q} height={d * 0.3} rx={3 * q} fill="#FBF9F5" stroke={stroke} strokeWidth={sw} />
          <ellipse cx="0" cy={d * 0.13} rx={w * 0.5} ry={d * 0.37} fill="#FBF9F5" stroke={stroke} strokeWidth={sw} />
          <ellipse cx="0" cy={d * 0.13} rx={w * 0.31} ry={d * 0.23} fill="#E9F2F3" stroke="rgba(70,100,105,0.4)" strokeWidth={0.8 * px} />
        </>
      );
      break;
    }
    case 'bathtub': {
      shape = (
        <>
          <rect x={x0} y={y0} width={w} height={d} rx={10 * q} fill="#FBF9F5" stroke={stroke} strokeWidth={sw} />
          <rect x={x0 + 9 * q} y={y0 + 8 * q} width={w - 18 * q} height={d - 16 * q} rx={12 * q} fill="#DDEBED" stroke="rgba(70,100,105,0.4)" strokeWidth={0.9 * px} />
          <circle cx={x0 + w * 0.84} cy="0" r={2.6 * px} fill="#6D8387" />
        </>
      );
      break;
    }
    case 'shower': {
      shape = (
        <>
          <rect x={x0} y={y0} width={w} height={d} rx={3 * q} fill="#E4EEEE" stroke={stroke} strokeWidth={sw} />
          <rect x={x0 + 5 * q} y={y0 + 5 * q} width={w - 10 * q} height={d - 10 * q} rx={2 * q} fill="none" stroke="rgba(70,110,120,0.4)" strokeWidth={0.9 * px} />
          <line x1={x0 + 8 * q} y1={-y0 - 8 * q} x2={-x0 - 8 * q} y2={y0 + 8 * q} stroke="rgba(70,110,120,0.28)" strokeWidth={0.9 * px} />
          <line x1={x0 + w * 0.35} y1={-y0 - 8 * q} x2={-x0 - 8 * q} y2={y0 + d * 0.35} stroke="rgba(70,110,120,0.28)" strokeWidth={0.9 * px} />
          <circle cx={0} cy="0" r={3 * px} fill="#F9F8F5" stroke="#6D8387" strokeWidth={0.8 * px} />
        </>
      );
      break;
    }
    case 'dining-chair':
    case 'office-chair': {
      const rx = model === 'office-chair' ? w * 0.42 : w * 0.3;
      shape = (
        <>
          <rect x={x0} y={y0} width={w} height={d} rx={model === 'office-chair' ? 12 * q : 8 * q} fill={item.color} stroke={stroke} strokeWidth={sw} />
          <rect x={x0 + 3 * q} y={y0 + 2 * q} width={w - 6 * q} height={d * 0.28} rx={model === 'office-chair' ? 9 * q : 6 * q} fill="rgba(0,0,0,0.12)" />
          <rect x={x0 + w * 0.12} y={-y0 - d * 0.38} width={w * 0.76} height={d * 0.3} rx={rx} fill="rgba(255,255,255,0.14)" />
        </>
      );
      break;
    }
    case 'bookshelf': {
      shape = (
        <>
          <rect x={x0} y={y0} width={w} height={d} rx={2 * px} fill={item.color} stroke={stroke} strokeWidth={sw} />
          {[0.25, 0.5, 0.75].map((f) => (
            <line key={f} x1={x0 + 4 * px} y1={y0 + d * f} x2={-x0 - 4 * px} y2={y0 + d * f} stroke="rgba(0,0,0,0.25)" strokeWidth={0.8 * px} />
          ))}
          <rect x={x0 + 6 * px} y={y0 + 4 * px} width={w * 0.23} height={d - 8 * px} fill="rgba(255,255,255,0.22)" />
        </>
      );
      break;
    }
    case 'fireplace': {
      shape = (
        <>
          <rect x={x0} y={y0} width={w} height={d} rx={2 * px} fill={item.color} stroke={stroke} strokeWidth={sw} />
          <rect x={-w * 0.3} y={y0 + d * 0.25} width={w * 0.6} height={d * 0.55} rx={2 * px} fill="#3A4445" />
          <path d={`M${-w * 0.12} ${d * 0.52} Q0 ${d * 0.2} ${w * 0.1} ${d * 0.52} Q0 ${d * 0.8} ${-w * 0.12} ${d * 0.52}Z`} fill="#E6A15C" opacity="0.85" />
        </>
      );
      break;
    }
    case 'builtin-fireplace': {
      const rowGap = Math.max(5 * q, 4);
      const brickRows = Math.max(2, Math.floor(w / rowGap / 2));
      shape = (
        <>
          <rect x={x0} y={y0} width={w} height={d} rx={1.5 * px} fill={item.color} stroke={stroke} strokeWidth={sw} />
          {Array.from({ length: brickRows }).map((_, i) => (
            <line
              key={i}
              x1={x0 + 2 * px}
              y1={y0 + (d * (i + 1)) / (brickRows + 1)}
              x2={-x0 - 2 * px}
              y2={y0 + (d * (i + 1)) / (brickRows + 1)}
              stroke="rgba(255,235,220,0.42)"
              strokeWidth={0.7 * px}
            />
          ))}
          <rect x={-w * 0.24} y={y0 - 4 * px} width={w * 0.48} height={d * 0.2} rx={1.5 * px} fill="#EFE4D4" stroke="rgba(60,50,40,0.4)" strokeWidth={0.8 * px} />
          <rect x={-w * 0.26} y={y0 + d * 0.58} width={w * 0.52} height={d * 0.28} rx={1.5 * px} fill="#2E3637" />
          <path d={`M${-w * 0.1} ${y0 + d * 0.78} Q0 ${y0 + d * 0.62} ${w * 0.08} ${y0 + d * 0.78} Q0 ${y0 + d * 0.86} ${-w * 0.1} ${y0 + d * 0.78}Z`} fill="#E6A15C" opacity="0.9" />
        </>
      );
      break;
    }
    case 'plant': {
      const r = Math.min(w, d) * 0.42;
      shape = (
        <>
          <circle cx="0" cy="0" r={r} fill="rgba(113, 135, 107, 0.16)" />
          <circle cx={-r * 0.35} cy={-r * 0.25} r={r * 0.46} fill={item.color} opacity="0.9" />
          <circle cx={r * 0.34} cy={-r * 0.18} r={r * 0.4} fill={item.color} opacity="0.75" />
          <circle cx={0} cy={r * 0.32} r={r * 0.42} fill={item.color} opacity="0.85" />
          <circle cx={r * 0.05} cy={-r * 0.42} r={r * 0.28} fill="#A7BE9A" opacity="0.75" />
          <circle cx="0" cy="0" r={Math.min(w, d) * 0.13} fill="#CBB79B" />
        </>
      );
      break;
    }
    case 'floor-lamp': {
      shape = (
        <>
          <circle cx="0" cy="0" r={Math.min(w, d) / 2} fill="#F4E8CD" stroke={stroke} strokeWidth={sw} />
          <circle cx="0" cy="0" r={Math.min(w, d) * 0.22} fill="none" stroke="#B99D6B" strokeWidth={0.9 * px} />
          <circle cx="0" cy="0" r={Math.min(w, d) * 0.06} fill="#8D7957" />
        </>
      );
      break;
    }
    case 'rug': {
      shape = (
        <>
          <rect x={x0} y={y0} width={w} height={d} rx={2 * px} fill={item.color} opacity="0.8" stroke="rgba(60,50,40,0.35)" strokeWidth={sw} />
          <rect x={x0 + 8 * px} y={y0 + 8 * px} width={w - 16 * px} height={d - 16 * px} rx={1 * px} fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth={0.9 * px} />
          <path
            d={`M${x0 + 12 * px} ${y0 + d * 0.35} H${-x0 - 12 * px} M${x0 + 12 * px} ${y0 + d * 0.65} H${-x0 - 12 * px}`}
            stroke="rgba(255,255,255,0.35)"
            strokeWidth={0.8 * px}
            strokeDasharray={`${5 * px} ${5 * px}`}
          />
        </>
      );
      break;
    }
    case 'wardrobe': {
      shape = (
        <>
          <rect x={x0} y={y0} width={w} height={d} rx={2 * px} fill={item.color} stroke={stroke} strokeWidth={sw} />
          <line x1={-w / 6} y1={y0 + 3 * px} x2={-w / 6} y2={-y0 - 3 * px} stroke="rgba(0,0,0,0.22)" strokeWidth={0.9 * px} />
          <line x1={w / 6} y1={y0 + 3 * px} x2={w / 6} y2={-y0 - 3 * px} stroke="rgba(0,0,0,0.22)" strokeWidth={0.9 * px} />
          <circle cx={-w / 6 + 6 * px} cy="0" r={1.6 * px} fill="rgba(40,45,45,0.5)" />
          <circle cx={w / 6 - 6 * px} cy="0" r={1.6 * px} fill="rgba(40,45,45,0.5)" />
        </>
      );
      break;
    }
    case 'washer-dryer': {
      shape = (
        <>
          <rect x={x0} y={y0} width={w} height={d} rx={4 * px} fill={item.color} stroke={stroke} strokeWidth={sw} />
          <circle cx="0" cy={d * 0.06} r={Math.min(w, d) * 0.27} fill="#E7EEF0" stroke="rgba(40,50,50,0.35)" strokeWidth={1 * px} />
          <line x1={x0 + 6 * px} y1={y0 + 6 * px} x2={-x0 - 6 * px} y2={y0 + 6 * px} stroke="rgba(40,50,50,0.3)" strokeWidth={1 * px} />
        </>
      );
      break;
    }
    case 'water-heater': {
      shape = (
        <>
          <circle cx="0" cy="0" r={Math.min(w, d) / 2} fill={item.color} stroke={stroke} strokeWidth={sw} />
          <circle cx="0" cy="0" r={Math.min(w, d) * 0.3} fill="none" stroke="rgba(40,50,50,0.3)" strokeWidth={0.9 * px} />
          <circle cx={-Math.min(w, d) * 0.18} cy={-Math.min(w, d) * 0.14} r={Math.min(w, d) * 0.08} fill="#8E9899" />
        </>
      );
      break;
    }
    default:
      shape = <rect x={x0} y={y0} width={w} height={d} rx={3 * px} fill={item.color} stroke={stroke} strokeWidth={sw} />;
  }

  const handleR = 8 * px;
  return (
    <g transform={`translate(${item.x} ${item.y}) rotate(${item.rotation})`} data-layer="furniture">
      {shape}
      {selected && interactive && (
        <>
          <rect
            x={x0 - 5 * px}
            y={y0 - 5 * px}
            width={w + 10 * px}
            height={d + 10 * px}
            rx={4 * px}
            fill="none"
            stroke="var(--accent)"
            strokeWidth={1.5 * px}
            strokeDasharray={`${5 * px} ${3 * px}`}
            pointerEvents="none"
          />
          <line x1={0} y1={y0} x2={0} y2={y0 - 26 * px} stroke="var(--accent)" strokeWidth={1.4 * px} pointerEvents="none" />
          <circle
            cx={0}
            cy={y0 - 28 * px}
            r={handleR}
            fill="#fffaf3"
            stroke="var(--accent)"
            strokeWidth={2 * px}
            style={{ cursor: 'grab', pointerEvents: 'all' }}
            onPointerDown={(event) => onRotateDown(event, item)}
          />
          <path
            d={`M ${-3.2 * px} ${y0 - 28 * px} A ${3.2 * px} ${3.2 * px} 0 1 1 ${2.2 * px} ${y0 - 27 * px}`}
            fill="none"
            stroke="var(--accent)"
            strokeWidth={1.3 * px}
            pointerEvents="none"
          />
          <rect
            x={w / 2 - 6 * px}
            y={d / 2 - 6 * px}
            width={12 * px}
            height={12 * px}
            rx={2 * px}
            fill="#fffaf3"
            stroke="var(--accent)"
            strokeWidth={2 * px}
            style={{ cursor: 'nwse-resize', pointerEvents: 'all' }}
            onPointerDown={(event) => onResizeDown(event, item)}
          />
        </>
      )}
      <rect
        x={x0 - 3 * px}
        y={y0 - 3 * px}
        width={w + 6 * px}
        height={d + 6 * px}
        fill="transparent"
        style={{ cursor: interactive ? 'grab' : 'default', pointerEvents: interactive ? 'all' : 'none' }}
        onPointerDown={(event) => onPointerDown(event, item)}
      />
    </g>
  );
}

export function Plan2D({
  project,
  tool,
  setTool,
  selected,
  setSelected,
  onProjectChange,
  fitNonce,
}: Plan2DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setViewState] = useState<ViewState>({ scale: 0.5, tx: 0, ty: 0 });
  const [draft, setDraft] = useState<Point[]>([]);
  const [cursorWorld, setCursorWorld] = useState<Point | null>(null);
  const [hoverWallId, setHoverWallId] = useState<string | null>(null);
  const [isPanning, setIsPanning] = useState(false);

  const viewRef = useRef(view);
  const projectRef = useRef(project);
  const toolRef = useRef(tool);
  const dragRef = useRef<DragState | null>(null);
  const fitScaleRef = useRef(0.5);
  const spaceRef = useRef(false);
  const onProjectChangeRef = useRef(onProjectChange);
  const setToolRef = useRef(setTool);
  const setSelectedRef = useRef(setSelected);
  const selectedRef = useRef(selected);
  projectRef.current = project;
  toolRef.current = tool;
  onProjectChangeRef.current = onProjectChange;
  setToolRef.current = setTool;
  setSelectedRef.current = setSelected;
  selectedRef.current = selected;

  const setView = useCallback((next: ViewState | ((prev: ViewState) => ViewState)) => {
    setViewState((prev) => {
      const value = typeof next === 'function' ? next(prev) : next;
      viewRef.current = value;
      return value;
    });
  }, []);

  const fitView = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const w = el.clientWidth;
    const h = el.clientHeight;
    if (w < 20 || h < 20) return;
    const b = contentBounds(projectRef.current);
    const bw = Math.max(200, b.maxX - b.minX);
    const bh = Math.max(200, b.maxY - b.minY);
    const pad = 60;
    const scale = clamp(Math.min((w - pad * 2) / bw, (h - pad * 2) / bh), 0.08, 1.6);
    fitScaleRef.current = scale;
    setView({
      scale,
      tx: w / 2 - ((b.minX + b.maxX) / 2) * scale,
      ty: h / 2 - ((b.minY + b.maxY) / 2) * scale,
    });
  }, [setView]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    fitView();
  }, [fitNonce, project.id, size.w, size.h, fitView]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = el.getBoundingClientRect();
      const sx = event.clientX - rect.left;
      const sy = event.clientY - rect.top;
      const factor = event.deltaY < 0 ? 1.1 : 1 / 1.1;
      setView((prev) => {
        const nextScale = clamp(prev.scale * factor, 0.08, 3);
        const wx = (sx - prev.tx) / prev.scale;
        const wy = (sy - prev.ty) / prev.scale;
        return { scale: nextScale, tx: sx - wx * nextScale, ty: sy - wy * nextScale };
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [setView]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'Space' && !(event.target instanceof HTMLInputElement) && !(event.target instanceof HTMLTextAreaElement)) {
        spaceRef.current = true;
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === 'Space') spaceRef.current = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const toWorld = useCallback((clientX: number, clientY: number): Point => {
    const el = containerRef.current;
    const v = viewRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    return { x: (clientX - rect.left - v.tx) / v.scale, y: (clientY - rect.top - v.ty) / v.scale };
  }, []);

  const addOpeningOnWall = useCallback((wall: Wall, point: Point, type: OpeningType) => {
    const p = projectRef.current;
    const len = wallLength(wall);
    const defaults = OPENING_DEFAULTS[type];
    // Project the click directly, then keep the opening inside the wall.
    const ux = (wall.x2 - wall.x1) / (len || 1);
    const uy = (wall.y2 - wall.y1) / (len || 1);
    const raw = (point.x - wall.x1) * ux + (point.y - wall.y1) * uy;
    const pos = clamp(snapGrid(raw, 5), Math.min(defaults.width / 2, len / 2), Math.max(len - defaults.width / 2, len / 2));
    const newOpening = makeOpening(wall.id, type, pos, { swingFlip: false, hingeFlip: false, slideRight: false });
    onProjectChangeRef.current((prev) => ({ ...prev, openings: [...prev.openings, newOpening] }));
    setSelectedRef.current({ kind: 'opening', id: newOpening.id });
    setToolRef.current('select');
  }, []);

  const finishDraft = useCallback(() => {
    const pts = draft;
    if (pts.length < 2) {
      setDraft([]);
      setCursorWorld(null);
      return;
    }
    const kind = toolRef.current === 'fence' ? 'fence' : 'wall';
    const newWalls: Wall[] = [];
    for (let i = 0; i < pts.length - 1; i += 1) {
      const a = pts[i];
      const b = pts[i + 1];
      if (dist(a, b) < 8) continue;
      newWalls.push({
        id: uid('wall'),
        x1: a.x,
        y1: a.y,
        x2: b.x,
        y2: b.y,
        thickness: kind === 'fence' ? 8 : 14,
        height: kind === 'fence' ? 105 : 270,
        color: '#EFE9DE',
        kind,
      });
    }
    if (newWalls.length > 0) {
      onProjectChangeRef.current((prev) => ({ ...prev, walls: [...prev.walls, ...newWalls] }));
      setSelectedRef.current({ kind: 'wall', id: newWalls[newWalls.length - 1].id });
    }
    setDraft([]);
    setCursorWorld(null);
    setToolRef.current('select');
  }, [draft]);

  const cancelDraft = useCallback(() => {
    setDraft([]);
    setCursorWorld(null);
    setToolRef.current('select');
  }, []);

  // Window-level drag handlers. They read refs, so they stay valid for every pointer session.
  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const p = toWorld(event.clientX, event.clientY);
      const p0 = dragRef.current;
      if (d.kind === 'pan') {
        const dx = event.clientX - d.startX;
        const dy = event.clientY - d.startY;
        if (Math.abs(dx) + Math.abs(dy) > 2) d.moved = true;
        setView({ scale: viewRef.current.scale, tx: d.tx + dx, ty: d.ty + dy });
        return;
      }
      if (!p0) return;
      if (d.kind === 'move-furniture') {
        d.moved = true;
        const nx = snapGrid(p.x - d.offX, 5);
        const ny = snapGrid(p.y - d.offY, 5);
        onProjectChangeRef.current((prev) => ({
          ...prev,
          furniture: prev.furniture.map((f) => (f.id === d.id ? { ...f, x: nx, y: ny } : f)),
        }));
      } else if (d.kind === 'rotate-furniture') {
        d.moved = true;
        const angle = (Math.atan2(p.y - d.center.y, p.x - d.center.x) * 180) / Math.PI;
        let next = d.startRotation + (angle - d.startAngle);
        const step = event.shiftKey ? 1 : 15;
        next = Math.round(next / step) * step;
        next = norm360(next);
        onProjectChangeRef.current((prev) => ({
          ...prev,
          furniture: prev.furniture.map((f) => (f.id === d.id ? { ...f, rotation: next } : f)),
        }));
      } else if (d.kind === 'resize-furniture') {
        d.moved = true;
        const f = projectRef.current.furniture.find((item) => item.id === d.id);
        if (!f) return;
        const rad = (f.rotation * Math.PI) / 180;
        const dx = p.x - f.x;
        const dy = p.y - f.y;
        const lx = dx * Math.cos(rad) + dy * Math.sin(rad);
        const ly = -dx * Math.sin(rad) + dy * Math.cos(rad);
        const nw = clamp(snapGrid(lx * 2, 5), 20, 1200);
        const nd = clamp(snapGrid(ly * 2, 5), 20, 1200);
        onProjectChangeRef.current((prev) => ({
          ...prev,
          furniture: prev.furniture.map((item) => (item.id === d.id ? { ...item, width: nw, depth: nd } : item)),
        }));
      } else if (d.kind === 'move-opening') {
        d.moved = true;
        const w = projectRef.current.walls.find((item) => item.id === d.wallId);
        const o = projectRef.current.openings.find((item) => item.id === d.id);
        if (!w || !o) return;
        const len = wallLength(w);
        const ux = (w.x2 - w.x1) / (len || 1);
        const uy = (w.y2 - w.y1) / (len || 1);
        const raw = (p.x - w.x1) * ux + (p.y - w.y1) * uy;
        const pos = clamp(snapGrid(raw, 5), Math.min(o.width / 2, len / 2), Math.max(len - o.width / 2, len / 2));
        onProjectChangeRef.current((prev) => ({
          ...prev,
          openings: prev.openings.map((item) => (item.id === d.id ? { ...item, pos } : item)),
        }));
      } else if (d.kind === 'move-wall') {
        const dx = event.clientX - d.start.x;
        const dy = event.clientY - d.start.y;
        if (Math.abs(dx) + Math.abs(dy) < 2 && !d.moved) return;
        d.moved = true;
        const wx = (event.clientX - toWorld(d.start.x, d.start.y).x) as number;
        void wx;
        const origin = {
          x: viewRef.current.tx,
          y: viewRef.current.ty,
        };
        const worldDx = snapGrid(dx / viewRef.current.scale, 5);
        const worldDy = snapGrid(dy / viewRef.current.scale, 5);
        void origin;
        onProjectChangeRef.current((prev) => ({
          ...prev,
          walls: prev.walls.map((w) =>
            w.id === d.id
              ? {
                  ...w,
                  x1: d.original.x1 + worldDx,
                  y1: d.original.y1 + worldDy,
                  x2: d.original.x2 + worldDx,
                  y2: d.original.y2 + worldDy,
                }
              : w,
          ),
        }));
      } else if (d.kind === 'move-wall-end') {
        d.moved = true;
        const w = projectRef.current.walls.find((item) => item.id === d.id);
        if (!w) return;
        const other = d.which === 'start' ? { x: w.x2, y: w.y2 } : { x: w.x1, y: w.y1 };
        let target = { x: snapGrid(p.x), y: snapGrid(p.y) };
        if (Math.abs(target.x - other.x) <= 12) target.x = other.x;
        if (Math.abs(target.y - other.y) <= 12) target.y = other.y;
        target = snapWallPoint(target, projectRef.current.walls, d.id);
        if (dist(target, other) < 20) return;
        onProjectChangeRef.current((prev) => ({
          ...prev,
          walls: prev.walls.map((item) =>
            item.id === d.id
              ? d.which === 'start'
                ? { ...item, x1: target.x, y1: target.y }
                : { ...item, x2: target.x, y2: target.y }
              : item,
          ),
        }));
      }
    };
    const onUp = () => {
      const d = dragRef.current;
      if (d) {
        if (d.kind === 'pan') setIsPanning(false);
        dragRef.current = null;
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [setView, toWorld]);

  const beginDrag = (state: DragState) => {
    dragRef.current = state;
    if (state.kind === 'pan') setIsPanning(true);
  };

  const handleBackgroundPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    if (event.button === 1 || event.button === 2 || toolRef.current === 'pan' || spaceRef.current) {
      event.preventDefault();
      const tx = viewRef.current.tx;
      const ty = viewRef.current.ty;
      beginDrag({ kind: 'pan', startX: event.clientX, startY: event.clientY, tx, ty, moved: false });
      return;
    }
    if (event.button !== 0) return;
    if (toolRef.current === 'wall' || toolRef.current === 'fence') {
      const p = snapPoint(toWorld(event.clientX, event.clientY), projectRef.current.walls, draft[draft.length - 1] ?? null);
      setDraft((prev) => {
        const last = prev[prev.length - 1];
        if (last && dist(last, p) < 2) return prev;
        return [...prev, p];
      });
      setCursorWorld(p);
      return;
    }
    if (toolRef.current === 'select') {
      setSelectedRef.current(null);
    }
  };

  const handleBackgroundPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (toolRef.current !== 'wall' && toolRef.current !== 'fence') return;
    const raw = toWorld(event.clientX, event.clientY);
    setCursorWorld(snapPoint(raw, projectRef.current.walls, draft[draft.length - 1] ?? null));
  };

  const handleBackgroundDoubleClick = (event: React.MouseEvent<SVGSVGElement>) => {
    if (toolRef.current === 'wall' || toolRef.current === 'fence') {
      event.preventDefault();
      finishDraft();
    }
  };

  const handleWallPointerDown = (event: React.PointerEvent<SVGElement>, wall: Wall) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    const currentTool = toolRef.current;
    const p = toWorld(event.clientX, event.clientY);
    if (isOpeningTool(currentTool)) {
      addOpeningOnWall(wall, p, currentTool);
      return;
    }
    if (currentTool === 'wall' || currentTool === 'fence') {
      const snapped = snapPoint(p, projectRef.current.walls, draft[draft.length - 1] ?? null);
      setDraft((prev) => {
        const last = prev[prev.length - 1];
        if (last && dist(last, snapped) < 2) return prev;
        return [...prev, snapped];
      });
      return;
    }
    if (currentTool === 'select') {
      setSelectedRef.current({ kind: 'wall', id: wall.id });
      const selectedNow = selectedRef.current;
      if (selectedNow?.kind === 'wall' && selectedNow.id === wall.id) {
        // A plain click selects; dragging starts on the first move. We still set up the drag.
      }
      beginDrag({
        kind: 'move-wall',
        id: wall.id,
        start: { x: event.clientX, y: event.clientY },
        original: { x1: wall.x1, y1: wall.y1, x2: wall.x2, y2: wall.y2 },
        moved: false,
      });
    }
  };

  const handleOpeningPointerDown = (event: React.PointerEvent<SVGGElement>, opening: Opening) => {
    if (event.button !== 0) return;
    if (toolRef.current !== 'select') return;
    event.stopPropagation();
    setSelectedRef.current({ kind: 'opening', id: opening.id });
    beginDrag({ kind: 'move-opening', id: opening.id, wallId: opening.wallId, moved: false });
  };

  const handleFurniturePointerDown = (event: React.PointerEvent<SVGGElement>, item: FurnitureItem) => {
    if (event.button !== 0 || toolRef.current !== 'select') return;
    event.stopPropagation();
    setSelectedRef.current({ kind: 'furniture', id: item.id });
    const p = toWorld(event.clientX, event.clientY);
    beginDrag({ kind: 'move-furniture', id: item.id, offX: p.x - item.x, offY: p.y - item.y, moved: false });
  };

  const handleRotateDown = (event: React.PointerEvent<SVGCircleElement>, item: FurnitureItem) => {
    event.stopPropagation();
    const p = toWorld(event.clientX, event.clientY);
    const startAngle = (Math.atan2(p.y - item.y, p.x - item.x) * 180) / Math.PI;
    setSelectedRef.current({ kind: 'furniture', id: item.id });
    beginDrag({
      kind: 'rotate-furniture',
      id: item.id,
      center: { x: item.x, y: item.y },
      startAngle,
      startRotation: item.rotation,
      moved: false,
    });
  };

  const handleResizeDown = (event: React.PointerEvent<SVGRectElement>, item: FurnitureItem) => {
    event.stopPropagation();
    setSelectedRef.current({ kind: 'furniture', id: item.id });
    beginDrag({ kind: 'resize-furniture', id: item.id, moved: false });
  };

  const handleRoomPointerDown = (event: React.PointerEvent<SVGPathElement>, room: Room) => {
    if (event.button !== 0 || toolRef.current !== 'select') return;
    event.stopPropagation();
    setSelectedRef.current({ kind: 'room', id: room.id });
  };

  const handleWallEndDown = (event: React.PointerEvent<SVGCircleElement>, wall: Wall, which: 'start' | 'end') => {
    if (event.button !== 0) return;
    event.stopPropagation();
    setSelectedRef.current({ kind: 'wall', id: wall.id });
    beginDrag({ kind: 'move-wall-end', id: wall.id, which, moved: false });
  };

  const openingsByWall = useMemo(() => {
    const map = new Map<string, Opening[]>();
    for (const o of project.openings) {
      const list = map.get(o.wallId);
      if (list) list.push(o);
      else map.set(o.wallId, [o]);
    }
    return map;
  }, [project.openings]);

  const usedProducts = useMemo(() => {
    const ids = new Set(project.rooms.map((r) => r.flooringId));
    const list = FLOORING_PRODUCTS.filter((p) => ids.has(p.id));
    return list.length > 0 ? list : [getFlooringProduct(undefined)];
  }, [project.rooms]);

  const px = 1 / view.scale;
  const zoomPercent = fitScaleRef.current > 0 ? Math.round((view.scale / fitScaleRef.current) * 100) : 100;
  const selectedWall = selected?.kind === 'wall' ? project.walls.find((w) => w.id === selected.id) : null;
  const selectedFurniture = selected?.kind === 'furniture' ? project.furniture.find((f) => f.id === selected.id) : null;
  const draftLength = draft.length > 0 && cursorWorld ? dist(draft[draft.length - 1], cursorWorld) : 0;
  const showDraftHint = tool === 'wall' || tool === 'fence';
  const openingTool = isOpeningTool(tool) ? tool : null;

  let hintText = '';
  if (tool === 'select') hintText = 'Click to select · drag to move · wheel to zoom · space + drag to pan';
  else if (tool === 'pan') hintText = 'Drag to move around the plan';
  else if (tool === 'wall') hintText = draft.length === 0 ? 'Click to start a wall. Corners snap to 10 cm.' : 'Click to add the next corner. Double-click or press Enter to finish.';
  else if (tool === 'fence') hintText = 'Click to draw a fence or railing. Double-click or press Enter to finish.';
  else if (openingTool) hintText = `Click a wall to place: ${OPENING_DEFAULTS[openingTool].label}`;

  // Enter finishes a draft. Escape is handled by the app to clear tools.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Enter' && (toolRef.current === 'wall' || toolRef.current === 'fence')) {
        event.preventDefault();
        finishDraft();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [finishDraft]);

  // If the user changes tools while drawing, drop the unfinished draft.
  useEffect(() => {
    if (tool !== 'wall' && tool !== 'fence') {
      setDraft([]);
      setCursorWorld(null);
    }
  }, [tool]);

  return (
    <div
      ref={containerRef}
      className={`plan-stage ${isPanning ? 'is-panning' : ''} ${tool === 'pan' ? 'pan-tool' : ''} ${showDraftHint ? 'crosshair' : ''}`}
      style={{
        backgroundPosition: `${view.tx}px ${view.ty}px`,
        backgroundSize: `${100 * view.scale}px ${100 * view.scale}px, ${100 * view.scale}px ${100 * view.scale}px, ${20 * view.scale}px ${20 * view.scale}px, ${20 * view.scale}px ${20 * view.scale}px`,
      }}
    >
      <svg
        ref={svgRef}
        className="plan-svg"
        width={size.w || 800}
        height={size.h || 600}
        onPointerDown={handleBackgroundPointerDown}
        onPointerMove={handleBackgroundPointerMove}
        onPointerLeave={() => setCursorWorld(null)}
        onDoubleClick={handleBackgroundDoubleClick}
        onContextMenu={(event) => event.preventDefault()}
      >
        <FloorPatternDefs products={usedProducts} />
        <g transform={`translate(${view.tx} ${view.ty}) scale(${view.scale})`}>
          {project.plan && project.plan.visible && (
            <g pointerEvents="none">
              <rect
                x="0"
                y="0"
                width={project.plan.widthCm}
                height={project.plan.heightCm}
                fill="#ffffff"
                opacity="0.55"
              />
              <image
                href={project.plan.src}
                x="0"
                y="0"
                width={project.plan.widthCm}
                height={project.plan.heightCm}
                opacity={project.plan.opacity}
                preserveAspectRatio="none"
              />
              <rect
                x="0"
                y="0"
                width={project.plan.widthCm}
                height={project.plan.heightCm}
                fill="none"
                stroke="rgba(70,85,80,0.3)"
                strokeWidth={1.2 * px}
                strokeDasharray={`${6 * px} ${4 * px}`}
              />
            </g>
          )}

          {/* Room floors: always under walls and furniture. */}
          {project.rooms.map((room) => {
            const product = getFlooringProduct(room.flooringId);
            const isSelected = selected?.kind === 'room' && selected.id === room.id;
            const path = room.polygon.map((p, index) => `${index === 0 ? 'M' : 'L'}${p.x} ${p.y}`).join(' ') + ' Z';
            return (
              <path
                key={room.id}
                d={path}
                fill={`url(#${floorPatternId(product.id)})`}
                fillRule="evenodd"
                stroke={isSelected ? 'var(--accent)' : 'rgba(70,84,80,0.26)'}
                strokeWidth={isSelected ? 2.6 * px : 1.1 * px}
                strokeLinejoin="round"
                style={{ cursor: tool === 'select' ? 'pointer' : 'default', pointerEvents: tool === 'select' ? 'auto' : 'none' }}
                onPointerDown={(event) => handleRoomPointerDown(event, room)}
              />
            );
          })}

          {/* Walls and fences, split around openings. */}
          {project.walls.map((wall) => {
            const ext = wallExtension(wall, project.walls);
            const len = wallLength(wall);
            const intervals = solidIntervals(wall, openingsByWall.get(wall.id) ?? []);
            const isSelected = selected?.kind === 'wall' && selected.id === wall.id;
            const isHover = hoverWallId === wall.id && openingTool !== null;
            const allSegments: { a: number; b: number }[] =
              intervals.length > 0 ? intervals.map(([a, b]) => ({ a, b })) : [];
            if (allSegments.length === 0 && !project.openings.some((o) => o.wallId === wall.id)) {
              allSegments.push({ a: 0, b: len });
            }
            return (
              <g key={wall.id}>
                {allSegments.map(({ a, b }, index) => {
                  const start = a - (a <= 0.01 ? ext.start : 0);
                  const end = b + (b >= len - 0.01 ? ext.end : 0);
                  const p1 = pointOnWall(wall, start);
                  const p2 = pointOnWall(wall, end);
                  const hitWidth = Math.max(wall.thickness + 8, 24 * px);
                  return (
                    <g key={`${wall.id}-${index}`}>
                      <line
                        x1={p1.x}
                        y1={p1.y}
                        x2={p2.x}
                        y2={p2.y}
                        stroke="transparent"
                        strokeWidth={hitWidth}
                        strokeLinecap="butt"
                        style={{ cursor: openingTool ? 'crosshair' : 'move', pointerEvents: 'stroke' }}
                        onPointerDown={(event) => handleWallPointerDown(event, wall)}
                        onPointerEnter={() => setHoverWallId(wall.id)}
                        onPointerLeave={() => setHoverWallId((prev) => (prev === wall.id ? null : prev))}
                      />
                      {isSelected && wall.kind === 'wall' && (
                        <line
                          x1={p1.x}
                          y1={p1.y}
                          x2={p2.x}
                          y2={p2.y}
                          stroke="var(--accent)"
                          strokeWidth={wall.thickness + 5 * px}
                          strokeLinecap="butt"
                          pointerEvents="none"
                        />
                      )}
                      {isHover && wall.kind === 'wall' && (
                        <line
                          x1={p1.x}
                          y1={p1.y}
                          x2={p2.x}
                          y2={p2.y}
                          stroke="#E9A27E"
                          strokeWidth={wall.thickness + 4 * px}
                          strokeLinecap="butt"
                          pointerEvents="none"
                        />
                      )}
                      <line
                        x1={p1.x}
                        y1={p1.y}
                        x2={p2.x}
                        y2={p2.y}
                        stroke={wall.kind === 'fence' ? '#7B8F82' : isSelected ? '#34403E' : '#2A3433'}
                        strokeWidth={wall.kind === 'fence' ? 2.2 * px : wall.thickness}
                        strokeLinecap="butt"
                        strokeDasharray={wall.kind === 'fence' ? `${8 * px} ${5 * px}` : undefined}
                        pointerEvents="none"
                      />
                    </g>
                  );
                })}
              </g>
            );
          })}

          {/* Opening symbols */}
          {project.openings.map((opening) => {
            const wall = project.walls.find((w) => w.id === opening.wallId);
            if (!wall) return null;
            return (
              <OpeningGlyph
                key={opening.id}
                wall={wall}
                opening={opening}
                selected={selected?.kind === 'opening' && selected.id === opening.id}
                px={px}
                onPointerDown={handleOpeningPointerDown}
              />
            );
          })}

          {/* Furniture */}
          {project.furniture.map((item) => (
            <FurnitureGlyph
              key={item.id}
              item={item}
              selected={selected?.kind === 'furniture' && selected.id === item.id}
              px={px}
              interactive={tool === 'select'}
              onPointerDown={handleFurniturePointerDown}
              onRotateDown={handleRotateDown}
              onResizeDown={handleResizeDown}
            />
          ))}

          {/* Room labels stay readable at every zoom level: they shrink to fit,
              and small rooms drop the detail line (or the label) instead of
              spilling across walls and neighboring rooms. */}
          {project.rooms.map((room) => {
            const product = getFlooringProduct(room.flooringId);
            const xs = room.polygon.map((p) => p.x);
            const ys = room.polygon.map((p) => p.y);
            const roomW = (Math.max(...xs) - Math.min(...xs)) * view.scale;
            const roomH = (Math.max(...ys) - Math.min(...ys)) * view.scale;
            const nameFit = Math.min(1, (roomW * 1.14) / Math.max(1, room.name.length * 0.53 * 12.5));
            if (nameFit < 0.62) return null;
            const nameSize = 12.5 * px * nameFit;
            const areaText = `${room.areaM2 > 0 ? room.areaM2.toFixed(1) : ''} m² · ${product.shortName}`;
            const areaFit = Math.min(1, (roomW * 1.08) / Math.max(1, areaText.length * 0.46 * 10.5));
            const showArea = (room.areaM2 > 2.2 || view.scale > 0.32) && roomH > 58 && areaFit >= 0.8;
            const areaSize = 10.5 * px * areaFit;
            return (
              <g key={`label-${room.id}`} transform={`translate(${room.centroid.x} ${room.centroid.y})`} pointerEvents="none">
                <text
                  textAnchor="middle"
                  y={showArea ? -3 * px : 4.5 * px * nameFit}
                  fontSize={nameSize}
                  fontWeight={700}
                  fill="#273330"
                  stroke="rgba(252,250,246,0.92)"
                  strokeWidth={4.5 * px}
                  paintOrder="stroke"
                  style={{ letterSpacing: '0.01em' }}
                >
                  {room.name}
                </text>
                {showArea && (
                  <text
                    textAnchor="middle"
                    y={12.5 * px}
                    fontSize={areaSize}
                    fontWeight={600}
                    fill="#4B5A56"
                    stroke="rgba(252,250,246,0.92)"
                    strokeWidth={4 * px}
                    paintOrder="stroke"
                  >
                    {areaText}
                  </text>
                )}
              </g>
            );
          })}

          {/* Selected wall handles and length */}
          {selectedWall && (
            <g>
              {[selectedWall.x1, selectedWall.x2].map((x, index) => {
                const y = index === 0 ? selectedWall.y1 : selectedWall.y2;
                return (
                  <circle
                    key={index}
                    cx={x}
                    cy={y}
                    r={7.5 * px}
                    fill="#FFF9F2"
                    stroke="var(--accent)"
                    strokeWidth={2.2 * px}
                    style={{ cursor: 'grab', pointerEvents: 'all' }}
                    onPointerDown={(event) => handleWallEndDown(event, selectedWall, index === 0 ? 'start' : 'end')}
                  />
                );
              })}
              {(() => {
                const len = wallLength(selectedWall);
                const mid = pointOnWall(selectedWall, len / 2, -16 * px);
                return (
                  <g transform={`translate(${mid.x} ${mid.y})`} pointerEvents="none">
                    <rect x={-30 * px} y={-11 * px} width={60 * px} height={21 * px} rx={10 * px} fill="#273330" opacity="0.92" />
                    <text textAnchor="middle" y={3.7 * px} fontSize={11 * px} fontWeight={700} fill="#FFF9F2">
                      {formatLengthCompact(len, project.units)}
                    </text>
                  </g>
                );
              })()}
            </g>
          )}

          {/* Draft wall preview */}
          {showDraftHint && draft.length > 0 && (
            <g pointerEvents="none">
              <polyline
                points={draft.map((p) => `${p.x},${p.y}`).join(' ')}
                fill="none"
                stroke="var(--accent)"
                strokeWidth={2.4 * px}
                strokeDasharray={`${7 * px} ${5 * px}`}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {draft.map((p, index) => (
                <circle key={index} cx={p.x} cy={p.y} r={4 * px} fill="#FFF9F2" stroke="var(--accent)" strokeWidth={2 * px} />
              ))}
              {cursorWorld && (
                <>
                  <line
                    x1={draft[draft.length - 1].x}
                    y1={draft[draft.length - 1].y}
                    x2={cursorWorld.x}
                    y2={cursorWorld.y}
                    stroke="var(--accent)"
                    strokeWidth={2.2 * px}
                    strokeDasharray={`${7 * px} ${5 * px}`}
                  />
                  {[Math.abs(cursorWorld.x - draft[draft.length - 1].x), Math.abs(cursorWorld.y - draft[draft.length - 1].y)].some((d) => d > 1) && (
                    <g transform={`translate(${(draft[draft.length - 1].x + cursorWorld.x) / 2} ${(draft[draft.length - 1].y + cursorWorld.y) / 2})`}>
                      <rect x={-34 * px} y={-12 * px} width={68 * px} height={22 * px} rx={11 * px} fill="#273330" opacity="0.94" />
                      <text textAnchor="middle" y={3.5 * px} fontSize={11 * px} fontWeight={700} fill="#FFF9F2">
                        {formatLengthCompact(draftLength, project.units)}
                      </text>
                    </g>
                  )}
                </>
              )}
            </g>
          )}
        </g>
      </svg>

      {/* Overlays */}
      <div className="plan-hint">
        <span className={`plan-hint-dot ${showDraftHint || openingTool ? 'active' : ''}`} />
        <span>{hintText}</span>
      </div>

      {showDraftHint && draft.length > 0 && (
        <div className="draft-actions">
          <span>{draft.length} point{draft.length === 1 ? '' : 's'}</span>
          <button type="button" className="btn btn-small btn-primary" onClick={finishDraft} disabled={draft.length < 2}>
            Finish
          </button>
          <button type="button" className="btn btn-small" onClick={cancelDraft}>
            Cancel
          </button>
        </div>
      )}

      <div className="plan-corner plan-corner-left">
        <Compass rotationDeg={-project.north} size={60} title={`Top of plan faces ${project.north}°`} />
        <div className="scale-chip">
          <span className="scale-chip-title">Plan north</span>
          <span className="scale-chip-value">{project.north}° clockwise</span>
        </div>
      </div>

      <div className="plan-corner plan-corner-right">
        <div className="zoom-cluster" role="group" aria-label="Plan zoom">
          <button type="button" className="icon-button" onClick={() => setView((v) => ({ ...v, scale: clamp(v.scale / 1.18, 0.08, 3) }))} aria-label="Zoom out">
            <Minus size={16} />
          </button>
          <span className="zoom-value">{zoomPercent}%</span>
          <button type="button" className="icon-button" onClick={() => setView((v) => ({ ...v, scale: clamp(v.scale * 1.18, 0.08, 3) }))} aria-label="Zoom in">
            <Plus size={16} />
          </button>
          <span className="zoom-divider" />
          <button type="button" className="icon-button" onClick={fitView} aria-label="Fit plan to screen" title="Fit to screen">
            <Maximize2 size={15} />
          </button>
        </div>
      </div>
    </div>
  );
}
