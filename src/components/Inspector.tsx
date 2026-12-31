import { useState } from 'react';
import {
  ArrowRight,
  Box,
  ChevronDown,
  ChevronUp,
  BrickWall,
  Check,
  Copy,
  DoorOpen,
  FlipHorizontal2,
  FlipVertical2,
  House,
  Info,
  Layers,
  RotateCw,
  Ruler,
  Trash2,
} from 'lucide-react';
import type { Opening, OpeningType, Project, Room, Selection, ToolKey, Wall } from '../types';
import type { FurnitureItem } from '../types';
import { COLOR_PALETTE, getCatalogItem } from '../data/catalog';
import {
  FLOORING_PRODUCTS,
  FLOOR_CATEGORIES,
  getFlooringProduct,
} from '../data/products';
import { OPENING_DEFAULTS, OPENING_TYPE_LIST, uid, wallLength } from '../lib/geometry';
import { clamp, formatLengthCompact, formatNumber } from '../lib/format';
import { LengthInput } from './LengthInput';

interface InspectorProps {
  project: Project;
  selected: Selection | null;
  tool: ToolKey;
  onProjectChange: (updater: (project: Project) => Project) => void;
  onSelect: (selection: Selection | null) => void;
  onOpenFlooring: () => void;
  onOpen3D: () => void;
}

const NORTH_OPTIONS = [
  { value: 0, label: 'Top faces North (0°)' },
  { value: 45, label: 'Top faces North-East (45°)' },
  { value: 90, label: 'Top faces East (90°)' },
  { value: 135, label: 'Top faces South-East (135°)' },
  { value: 180, label: 'Top faces South (180°)' },
  { value: 225, label: 'Top faces South-West (225°)' },
  { value: 270, label: 'Top faces West (270°)' },
  { value: 315, label: 'Top faces North-West (315°)' },
];

const TOOL_HINTS: Partial<Record<ToolKey, string>> = {
  wall: 'Click points on the plan to draw connected walls. Double-click or press Enter to finish.',
  fence: 'Click points on the plan to draw a fence or railing. Double-click or press Enter to finish.',
  door: 'Click any wall to place a swing door. You can fine-tune it here after placement.',
  double: 'Click any wall to place a double door.',
  french: 'Click any wall to place a double glass door with no middle post.',
  sliding: 'Click any wall to place a sliding glass door.',
  'barn-door': 'Click any wall to place a single sliding barn door.',
  'closet-door': 'Click any wall to place sliding double closet doors.',
  'fence-door': 'Click a fence or wall to place a fence door gate.',
  opening: 'Click any wall to cut a cased opening with no door.',
  window: 'Click any wall to place a window.',
  'sliding-window': 'Click any wall to place a sliding window.',
  'vertical-window': 'Click any wall to place a vertical sliding window.',
  'fixed-window': 'Click any wall to place a fixed window that does not open.',
  'bath-window': 'Click any wall to place a long sliding bathroom window, set higher on the wall.',
  panel: 'Click any wall to place a small panel door above the floor.',
};

function ColorSwatches({
  colors,
  value,
  onChange,
}: {
  colors: { name: string; value: string }[];
  value: string;
  onChange: (color: string) => void;
}) {
  return (
    <div className="swatch-grid">
      {colors.map((color) => (
        <button
          key={color.value}
          type="button"
          className={`swatch ${value.toLowerCase() === color.value.toLowerCase() ? 'is-active' : ''}`}
          style={{ backgroundColor: color.value }}
          title={color.name}
          aria-label={color.name}
          onClick={() => onChange(color.value)}
        >
          {value.toLowerCase() === color.value.toLowerCase() && <Check size={13} strokeWidth={3} />}
        </button>
      ))}
      <label className="custom-color" title="Pick a custom color">
        <input type="color" value={value} onChange={(event) => onChange(event.target.value)} aria-label="Custom color" />
      </label>
    </div>
  );
}

function WallInspector({
  project,
  wall,
  onProjectChange,
  onSelect,
}: {
  project: Project;
  wall: Wall;
  onProjectChange: InspectorProps['onProjectChange'];
  onSelect: InspectorProps['onSelect'];
}) {
  const len = wallLength(wall);
  const units = project.units;

  const patchWall = (patch: Partial<Wall>) => {
    onProjectChange((prev) => ({
      ...prev,
      walls: prev.walls.map((w) => (w.id === wall.id ? { ...w, ...patch } : w)),
    }));
  };

  const setLength = (newLen: number) => {
    const safeLen = len || 1;
    const ux = (wall.x2 - wall.x1) / safeLen;
    const uy = (wall.y2 - wall.y1) / safeLen;
    const nx2 = Math.round((wall.x1 + ux * newLen) * 10) / 10;
    const ny2 = Math.round((wall.y1 + uy * newLen) * 10) / 10;
    const actualLen = Math.max(1, Math.hypot(nx2 - wall.x1, ny2 - wall.y1));
    onProjectChange((prev) => ({
      ...prev,
      walls: prev.walls.map((w) => (w.id === wall.id ? { ...w, x2: nx2, y2: ny2 } : w)),
      openings: prev.openings.map((o) => {
        if (o.wallId !== wall.id) return o;
        const min = Math.min(o.width / 2, actualLen / 2);
        const max = Math.max(actualLen - o.width / 2, actualLen / 2);
        return { ...o, pos: clamp(o.pos, min, max) };
      }),
    }));
  };

  const setKind = (kind: Wall['kind']) => {
    if (kind === wall.kind) return;
    if (kind === 'fence') {
      patchWall({ kind, thickness: 8, height: Math.min(110, wall.height) });
    } else {
      onProjectChange((prev) => ({
        ...prev,
        walls: prev.walls.map((w) =>
          w.id === wall.id ? { ...w, kind, thickness: Math.max(14, w.thickness), height: Math.max(240, w.height) } : w,
        ),
        // Doors and windows do not attach to fences.
        openings: prev.openings.filter((o) => o.wallId !== wall.id),
      }));
    }
  };

  const deleteWall = () => {
    onProjectChange((prev) => ({
      ...prev,
      walls: prev.walls.filter((w) => w.id !== wall.id),
      openings: prev.openings.filter((o) => o.wallId !== wall.id),
    }));
    onSelect(null);
  };

  return (
    <>
      <div className="inspector-head">
        <span className="inspector-icon"><BrickWall size={18} /></span>
        <div>
          <h2>{wall.kind === 'fence' ? 'Fence' : 'Wall'}</h2>
          <p className="inspector-sub">
            {formatLengthCompact(len, units)} long · {wall.kind === 'fence' ? 'does not form rooms' : `${project.openings.filter((o) => o.wallId === wall.id).length} opening(s)`}
          </p>
        </div>
      </div>
      <div className="inspector-body">
        <div className="segmented">
          <button type="button" className={wall.kind === 'wall' ? 'is-active' : ''} onClick={() => setKind('wall')}>
            Wall
          </button>
          <button type="button" className={wall.kind === 'fence' ? 'is-active' : ''} onClick={() => setKind('fence')}>
            Fence / railing
          </button>
        </div>

        <div className="field-row">
          <div className="field">
            <label>Length</label>
            <LengthInput valueCm={len} onChange={setLength} units={units} min={20} max={6000} ariaLabel="Wall length" />
          </div>
          <div className="field">
            <label>Thickness</label>
            <LengthInput
              valueCm={wall.thickness}
              onChange={(value) => patchWall({ thickness: clamp(value, 4, 60) })}
              units={units}
              min={4}
              max={60}
              ariaLabel="Wall thickness"
            />
          </div>
        </div>
        <div className="field">
          <label>Height</label>
          <LengthInput
            valueCm={wall.height}
            onChange={(value) => patchWall({ height: clamp(value, 40, 500) })}
            units={units}
            min={40}
            max={500}
            ariaLabel="Wall height"
          />
        </div>

        <div className="field">
          <label>Wall color</label>
          <ColorSwatches colors={COLOR_PALETTE} value={wall.color} onChange={(color) => patchWall({ color })} />
          <small className="field-hint">The same color is used in the 2D plan and the 3D walls.</small>
        </div>

        <div className="btn-row">
          <button
            type="button"
            className="btn btn-small"
            onClick={() =>
              onProjectChange((prev) => ({
                ...prev,
                walls: prev.walls.map((w) => (w.kind === 'wall' ? { ...w, color: wall.color } : w)),
              }))
            }
          >
            Apply color to all walls
          </button>
        </div>

        <div className="inspector-divider" />

        <p className="inspector-note">
          Drag the wall to move it. Drag the round end handles to stretch it. Openings stay attached and slide with the wall.
        </p>
        <button type="button" className="btn btn-danger btn-block" onClick={deleteWall}>
          <Trash2 size={15} />
          Delete wall
        </button>
      </div>
    </>
  );
}

function OpeningInspector({
  project,
  opening,
  onProjectChange,
  onSelect,
}: {
  project: Project;
  opening: Opening;
  onProjectChange: InspectorProps['onProjectChange'];
  onSelect: InspectorProps['onSelect'];
}) {
  const wall = project.walls.find((w) => w.id === opening.wallId);
  if (!wall) return null;
  const len = wallLength(wall);
  const units = project.units;
  const defaults = OPENING_DEFAULTS[opening.type];

  const patchOpening = (patch: Partial<Opening>) => {
    onProjectChange((prev) => ({
      ...prev,
      openings: prev.openings.map((o) => (o.id === opening.id ? { ...o, ...patch } : o)),
    }));
  };

  const setType = (type: OpeningType) => {
    const d = OPENING_DEFAULTS[type];
    const min = Math.min(d.width / 2, len / 2);
    const max = Math.max(len - d.width / 2, len / 2);
    patchOpening({
      type,
      width: Math.min(d.width, Math.max(20, len - 10)),
      height: d.height,
      sill: d.sill,
      pos: clamp(opening.pos, min, max),
      arched: type === 'opening' ? opening.arched === true : false,
    });
  };

  const deleteOpening = () => {
    onProjectChange((prev) => ({ ...prev, openings: prev.openings.filter((o) => o.id !== opening.id) }));
    onSelect(null);
  };

  const isSwing = opening.type === 'door' || opening.type === 'double' || opening.type === 'french' || opening.type === 'panel';
  const isSliding =
    opening.type === 'sliding' ||
    opening.type === 'sliding-window' ||
    opening.type === 'bath-window' ||
    opening.type === 'barn-door' ||
    opening.type === 'closet-door';

  return (
    <>
      <div className="inspector-head">
        <span className="inspector-icon"><DoorOpen size={18} /></span>
        <div>
          <h2>{defaults.label}</h2>
          <p className="inspector-sub">
            On wall · {formatLengthCompact(opening.pos, units)} from the start
          </p>
        </div>
      </div>
      <div className="inspector-body">
        <div className="field">
          <label>Opening type</label>
          <div className="type-grid">
            {OPENING_TYPE_LIST.map((type) => (
              <button
                key={type}
                type="button"
                className={`type-button ${opening.type === type ? 'is-active' : ''}`}
                onClick={() => setType(type)}
              >
                {OPENING_DEFAULTS[type].shortLabel}
              </button>
            ))}
          </div>
        </div>

        {opening.type === 'opening' && (
          <div className="field">
            <label>Top shape</label>
            <div className="segmented">
              <button
                type="button"
                className={!opening.arched ? 'is-active' : ''}
                onClick={() => patchOpening({ arched: false })}
              >
                Square top
              </button>
              <button
                type="button"
                className={opening.arched ? 'is-active' : ''}
                onClick={() => patchOpening({ arched: true })}
              >
                Arched top
              </button>
            </div>
            <small className="field-hint">Use an arched top for a hallway passage.</small>
          </div>
        )}

        <div className="field-row">
          <div className="field">
            <label>Width</label>
            <LengthInput
              valueCm={opening.width}
              onChange={(value) => {
                const width = clamp(value, 20, 900);
                const min = Math.min(width / 2, len / 2);
                const max = Math.max(len - width / 2, len / 2);
                patchOpening({ width, pos: clamp(opening.pos, min, max) });
              }}
              units={units}
              min={20}
              max={900}
              ariaLabel="Opening width"
            />
          </div>
          <div className="field">
            <label>Height</label>
            <LengthInput
              valueCm={opening.height}
              onChange={(value) => patchOpening({ height: clamp(value, 20, 400) })}
              units={units}
              min={20}
              max={400}
              ariaLabel="Opening height"
            />
          </div>
        </div>
        <div className="field-row">
          <div className="field">
            <label>Bottom above floor</label>
            <LengthInput
              valueCm={opening.sill}
              onChange={(value) => patchOpening({ sill: clamp(value, 0, Math.max(0, wall.height - 20)) })}
              units={units}
              min={0}
              max={300}
              ariaLabel="Bottom above floor"
            />
          </div>
          <div className="field">
            <label>Position on wall</label>
            <LengthInput
              valueCm={opening.pos}
              onChange={(value) => {
                const min = Math.min(opening.width / 2, len / 2);
                const max = Math.max(len - opening.width / 2, len / 2);
                patchOpening({ pos: clamp(value, min, max) });
              }}
              units={units}
              min={0}
              max={len}
              ariaLabel="Position on wall"
            />
          </div>
        </div>

        {isSwing && (
          <div className="field">
            <label>Swing</label>
            <div className="btn-row">
              {opening.type !== 'double' && opening.type !== 'french' && (
                <button
                  type="button"
                  className={`btn btn-small ${opening.hingeFlip ? 'is-toggled' : ''}`}
                  onClick={() => patchOpening({ hingeFlip: !opening.hingeFlip })}
                >
                  <FlipHorizontal2 size={14} />
                  {opening.hingeFlip ? 'Hinge on right' : 'Hinge on left'}
                </button>
              )}
              <button
                type="button"
                className={`btn btn-small ${opening.swingFlip ? 'is-toggled' : ''}`}
                onClick={() => patchOpening({ swingFlip: !opening.swingFlip })}
              >
                <FlipVertical2 size={14} />
                Flip swing side
              </button>
            </div>
            <small className="field-hint">Click the door in the 3D view to open or close it.</small>
          </div>
        )}

        {isSliding && (
          <div className="field">
            <label>Sliding panel</label>
            <button
              type="button"
              className={`btn btn-small ${opening.slideRight ? 'is-toggled' : ''}`}
              onClick={() => patchOpening({ slideRight: !opening.slideRight })}
            >
              <FlipHorizontal2 size={14} />
              {opening.slideRight ? 'Moves to the right' : 'Moves to the left'}
            </button>
          </div>
        )}

        <div className="inspector-divider" />
        <p className="inspector-note">Drag the opening along its wall in the plan. To move it to another wall, place a new one there.</p>
        <button type="button" className="btn btn-danger btn-block" onClick={deleteOpening}>
          <Trash2 size={15} />
          Delete opening
        </button>
      </div>
    </>
  );
}

function FurnitureInspector({
  project,
  item,
  onProjectChange,
  onSelect,
}: {
  project: Project;
  item: FurnitureItem;
  onProjectChange: InspectorProps['onProjectChange'];
  onSelect: InspectorProps['onSelect'];
}) {
  const def = getCatalogItem(item.catalogId);
  const units = project.units;
  const palette = def.palette.map((value) => ({
    name: COLOR_PALETTE.find((c) => c.value.toLowerCase() === value.toLowerCase())?.name ?? value,
    value,
  }));

  const patchItem = (patch: Partial<FurnitureItem>) => {
    onProjectChange((prev) => ({
      ...prev,
      furniture: prev.furniture.map((f) => (f.id === item.id ? { ...f, ...patch } : f)),
    }));
  };

  const duplicate = () => {
    const copy: FurnitureItem = { ...item, id: uid('f'), x: item.x + 30, y: item.y + 30 };
    onProjectChange((prev) => ({ ...prev, furniture: [...prev.furniture, copy] }));
    onSelect({ kind: 'furniture', id: copy.id });
  };

  const deleteItem = () => {
    onProjectChange((prev) => ({ ...prev, furniture: prev.furniture.filter((f) => f.id !== item.id) }));
    onSelect(null);
  };

  return (
    <>
      <div className="inspector-head">
        <span className="inspector-icon"><Box size={18} /></span>
        <div>
          <h2>{def.name}</h2>
          <p className="inspector-sub">{def.category} · {formatLengthCompact(item.width, units)} × {formatLengthCompact(item.depth, units)}</p>
        </div>
      </div>
      <div className="inspector-body">
        <div className="field-row">
          <div className="field">
            <label>Width</label>
            <LengthInput valueCm={item.width} onChange={(value) => patchItem({ width: clamp(value, 10, 1200) })} units={units} min={10} max={1200} ariaLabel="Furniture width" />
          </div>
          <div className="field">
            <label>Depth</label>
            <LengthInput valueCm={item.depth} onChange={(value) => patchItem({ depth: clamp(value, 10, 1200) })} units={units} min={10} max={1200} ariaLabel="Furniture depth" />
          </div>
        </div>
        <div className="field-row">
          <div className="field">
            <label>Height</label>
            <LengthInput valueCm={item.height} onChange={(value) => patchItem({ height: clamp(value, 1, 400) })} units={units} min={1} max={400} ariaLabel="Furniture height" />
          </div>
          <div className="field">
            <label>Rotation</label>
            <div className="rotation-row">
              <div className="rotation-field">
                <input
                  type="number"
                  className="input"
                  min={0}
                  max={360}
                  step={1}
                  value={Math.round(item.rotation)}
                  aria-label="Rotation in degrees"
                  onChange={(event) => {
                    const raw = event.target.valueAsNumber;
                    if (Number.isNaN(raw)) return;
                    patchItem({ rotation: ((raw % 360) + 360) % 360 });
                  }}
                />
                <span className="length-unit">°</span>
              </div>
              <button
                type="button"
                className="btn btn-small icon-text-button"
                onClick={() => patchItem({ rotation: (item.rotation + 90) % 360 })}
                title="Rotate 90 degrees"
              >
                <RotateCw size={14} />
                90°
              </button>
            </div>
          </div>
        </div>

        <div className="field">
          <label>Color</label>
          <ColorSwatches colors={palette} value={item.color} onChange={(color) => patchItem({ color })} />
        </div>

        <div className="inspector-divider" />

        <div className="btn-row">
          <button type="button" className="btn btn-small" onClick={duplicate}>
            <Copy size={14} />
            Duplicate
          </button>
          <button type="button" className="btn btn-small" onClick={() => patchItem({ rotation: (item.rotation + 90) % 360 })}>
            <RotateCw size={14} />
            Rotate 90°
          </button>
        </div>
        <p className="inspector-note">
          Use the round handle above the item to rotate it. Drag the square corner handle to resize it.
        </p>
        <button type="button" className="btn btn-danger btn-block" onClick={deleteItem}>
          <Trash2 size={15} />
          Delete item
        </button>
      </div>
    </>
  );
}

function RoomInspector({
  project,
  room,
  onProjectChange,
  onOpenFlooring,
}: {
  project: Project;
  room: Room;
  onProjectChange: InspectorProps['onProjectChange'];
  onOpenFlooring: () => void;
}) {
  const product = getFlooringProduct(room.flooringId);
  // Overall width and depth of the room, taken from its floor outline.
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of room.polygon) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }

  const patchRoom = (patch: Partial<Room>) => {
    onProjectChange((prev) => ({
      ...prev,
      rooms: prev.rooms.map((r) => (r.id === room.id ? { ...r, ...patch } : r)),
    }));
  };

  return (
    <>
      <div className="inspector-head">
        <span className="inspector-icon"><Layers size={18} /></span>
        <div>
          <h2>{room.name}</h2>
          <p className="inspector-sub">
            {formatNumber(room.areaM2, 1)} m² · overall {formatLengthCompact(maxX - minX, project.units)} × {formatLengthCompact(maxY - minY, project.units)}
          </p>
        </div>
      </div>
      <div className="inspector-body">
        <div className="field">
          <label htmlFor="room-name">Room name</label>
          <input
            id="room-name"
            className="input"
            value={room.name}
            maxLength={60}
            onChange={(event) => patchRoom({ name: event.target.value })}
            placeholder="e.g. Primary Bedroom"
          />
        </div>

        <div className="stat-grid">
          <div className="stat-card">
            <span>Floor area</span>
            <strong>{formatNumber(room.areaM2 * 10.7639104167, 0)} sq ft</strong>
          </div>
          <div className="stat-card">
            <span>Metric area</span>
            <strong>{formatNumber(room.areaM2, 1)} m²</strong>
          </div>
        </div>

        <div className="field">
          <label htmlFor="room-floor">Current floor</label>
          <div className="room-floor-preview">
            <span
              className="room-floor-swatch"
              style={{ background: `linear-gradient(135deg, ${product.palette[0]}, ${product.palette[2]})` }}
            />
            <div>
              <strong>{product.shortName}</strong>
              <small>{product.brand} · {product.coverageLabel}</small>
            </div>
          </div>
          <select
            id="room-floor"
            className="input"
            value={room.flooringId}
            onChange={(event) => patchRoom({ flooringId: event.target.value })}
          >
            {FLOOR_CATEGORIES.filter((c) => c.id !== 'all').map((cat) => (
              <optgroup key={cat.id} label={cat.label}>
                {FLOORING_PRODUCTS.filter((p) => p.category === cat.id).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.shortName}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>

        <button type="button" className="btn btn-primary btn-block" onClick={onOpenFlooring}>
          Open flooring takeoff
          <ArrowRight size={15} />
        </button>
        <p className="inspector-note">
          The room shape follows the closed walls. Move a wall or close a gap in the plan, and the area updates here.
        </p>
      </div>
    </>
  );
}

function Overview({
  project,
  tool,
  onProjectChange,
  onOpenFlooring,
  onOpen3D,
}: {
  project: Project;
  tool: ToolKey;
  onProjectChange: InspectorProps['onProjectChange'];
  onOpenFlooring: () => void;
  onOpen3D: () => void;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const totalArea = project.rooms.reduce((sum, room) => sum + room.areaM2, 0);
  const walls = project.walls.filter((w) => w.kind === 'wall').length;
  const fences = project.walls.filter((w) => w.kind === 'fence').length;
  const hint = TOOL_HINTS[tool];

  return (
    <>
      <div className="inspector-head">
        <span className="inspector-icon"><House size={18} /></span>
        <div>
          <h2>Project overview</h2>
          <p className="inspector-sub">Settings and totals for this remodel</p>
        </div>
        <button
          type="button"
          className="inspector-toggle"
          onClick={() => setCollapsed((v) => !v)}
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'Expand project overview' : 'Minimize project overview'}
          title={collapsed ? 'Expand' : 'Minimize'}
        >
          {collapsed ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
        </button>
      </div>
      {!collapsed && <div className="inspector-body">
        {hint && (
          <div className="tool-hint-card">
            <Info size={15} />
            <p>{hint}</p>
          </div>
        )}

        <div className="stat-grid">
          <div className="stat-card">
            <span>Floor area</span>
            <strong>
              {formatNumber(totalArea * 10.7639104167, 0)}
              <small> sq ft</small>
            </strong>
          </div>
          <div className="stat-card">
            <span>Rooms</span>
            <strong>{project.rooms.length}</strong>
          </div>
          <div className="stat-card">
            <span>Walls</span>
            <strong>{walls}</strong>
          </div>
          <div className="stat-card">
            <span>Furniture</span>
            <strong>{project.furniture.length}</strong>
          </div>
        </div>
        {fences > 0 && <p className="inspector-note">+ {fences} fence or railing segment{fences === 1 ? '' : 's'}.</p>}

        <div className="inspector-divider" />

        <div className="section-minihead">Project settings</div>
        <div className="field">
          <label htmlFor="proj-name">Project name</label>
          <input
            id="proj-name"
            className="input"
            value={project.name}
            maxLength={100}
            onChange={(event) => onProjectChange((prev) => ({ ...prev, name: event.target.value }))}
          />
        </div>
        <div className="field">
          <label htmlFor="proj-address">Address</label>
          <input
            id="proj-address"
            className="input"
            value={project.address}
            maxLength={200}
            placeholder="Optional"
            onChange={(event) => onProjectChange((prev) => ({ ...prev, address: event.target.value }))}
          />
        </div>
        <div className="field-row">
          <div className="field">
            <label htmlFor="proj-units">Wall units</label>
            <select
              id="proj-units"
              className="input"
              value={project.units}
              onChange={(event) =>
                onProjectChange((prev) => ({ ...prev, units: event.target.value === 'metric' ? 'metric' : 'imperial' }))
              }
            >
              <option value="imperial">Feet and inches</option>
              <option value="metric">Meters and cm</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="proj-area">Room area</label>
            <select
              id="proj-area"
              className="input"
              value={project.areaUnit}
              onChange={(event) =>
                onProjectChange((prev) => ({ ...prev, areaUnit: event.target.value === 'm2' ? 'm2' : 'sqft' }))
              }
            >
              <option value="sqft">Square feet</option>
              <option value="m2">Square meters</option>
            </select>
          </div>
        </div>
        <div className="field">
          <label htmlFor="proj-north">Compass</label>
          <select
            id="proj-north"
            className="input"
            value={project.north}
            onChange={(event) => onProjectChange((prev) => ({ ...prev, north: Number(event.target.value) }))}
          >
            {NORTH_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div className="info-callout">
          <Info size={15} />
          <p>
            Select any wall, door, window, piece of furniture or room to edit it. Room areas update when closed walls move.
            Nothing leaves this browser unless you save a file.
          </p>
        </div>

        <button type="button" className="btn btn-primary btn-block" onClick={onOpenFlooring}>
          Open flooring takeoff
          <ArrowRight size={15} />
        </button>
        <button type="button" className="btn btn-block" onClick={onOpen3D}>
          Open 3D view
          <ArrowRight size={15} />
        </button>
      </div>}
    </>
  );
}

export function Inspector({
  project,
  selected,
  tool,
  onProjectChange,
  onSelect,
  onOpenFlooring,
  onOpen3D,
}: InspectorProps) {
  let content: React.ReactNode = null;

  if (selected?.kind === 'wall') {
    const wall = project.walls.find((w) => w.id === selected.id);
    if (wall) content = <WallInspector project={project} wall={wall} onProjectChange={onProjectChange} onSelect={onSelect} />;
  } else if (selected?.kind === 'opening') {
    const opening = project.openings.find((o) => o.id === selected.id);
    if (opening) content = <OpeningInspector project={project} opening={opening} onProjectChange={onProjectChange} onSelect={onSelect} />;
  } else if (selected?.kind === 'furniture') {
    const item = project.furniture.find((f) => f.id === selected.id);
    if (item) content = <FurnitureInspector project={project} item={item} onProjectChange={onProjectChange} onSelect={onSelect} />;
  } else if (selected?.kind === 'room') {
    const room = project.rooms.find((r) => r.id === selected.id);
    if (room) content = <RoomInspector project={project} room={room} onProjectChange={onProjectChange} onOpenFlooring={onOpenFlooring} />;
  }

  if (!content) {
    content = <Overview project={project} tool={tool} onProjectChange={onProjectChange} onOpenFlooring={onOpenFlooring} onOpen3D={onOpen3D} />;
  }

  return (
    <aside className="inspector">
      {content}
      <div className="inspector-foot">
        <Ruler size={13} />
        <span>{project.walls.filter((w) => w.kind === 'wall').length} walls · {project.rooms.length} rooms · {project.furniture.length} items</span>
      </div>
    </aside>
  );
}
