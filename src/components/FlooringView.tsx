import { useEffect, useId, useMemo, useState } from 'react';
import {
  ArrowRight,
  Calculator,
  Check,
  CheckSquare2,
  ExternalLink,
  Info,
  Layers,
  Ruler,
  Search,
  Square,
} from 'lucide-react';
import type { Project } from '../types';
import {
  FLOORING_PRODUCTS,
  FLOOR_CATEGORIES,
  flooringCategoryLabel,
  getFlooringProduct,
  quantityUnitLabel,
  takeoffFor,
  type FloorCategory,
  type FlooringProduct,
} from '../data/products';
import { SQFT_PER_M2, clamp, formatArea, formatCurrency, formatNumber, formatSqft } from '../lib/format';

interface FlooringViewProps {
  project: Project;
  onProjectChange: (updater: (project: Project) => Project) => void;
  onNotify: (text: string, tone?: 'info' | 'success' | 'warn') => void;
  onGoToPlan: () => void;
  onGoTo3D: () => void;
}

interface PreviewProps {
  product: FlooringProduct;
  className?: string;
}

/** An in-app preview of the finish. No remote image is loaded. */
export function FloorPreview({ product, className = '' }: PreviewProps) {
  const uid = useId().replace(/:/g, '');
  const [base, dark, light, deeper] = product.palette;
  const pattern = product.pattern;

  if (pattern === 'oak' || pattern === 'walnut' || pattern === 'laminate' || pattern === 'lvp' || pattern === 'tile-wood') {
    const rows = 6;
    const cols = pattern === 'tile-wood' ? 4 : 3;
    return (
      <svg className={`floor-preview ${className}`} viewBox="0 0 320 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id={`g-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0.22" />
            <stop offset="0.55" stopColor="#ffffff" stopOpacity="0" />
            <stop offset="1" stopColor="#000000" stopOpacity="0.12" />
          </linearGradient>
        </defs>
        <rect width="320" height="120" fill={base} />
        {Array.from({ length: rows }).map((_, r) => {
          const rh = 120 / rows;
          const y = r * rh;
          const offset = (r % 2) * (320 / cols / 2);
          return (
            <g key={r}>
              <rect x="0" y={y} width="320" height={rh} fill={r % 2 === 0 ? light : dark} opacity={r % 3 === 0 ? 0.28 : 0.15} />
              {Array.from({ length: cols + 1 }).map((__, c) => (
                <line
                  key={c}
                  x1={offset + (c * 320) / cols}
                  y1={y}
                  x2={offset + (c * 320) / cols}
                  y2={y + rh}
                  stroke={deeper}
                  strokeWidth={pattern === 'tile-wood' ? 2 : 1}
                  opacity={pattern === 'tile-wood' ? 0.55 : 0.4}
                />
              ))}
              <line x1="0" y1={y} x2="320" y2={y} stroke={deeper} strokeWidth={pattern === 'tile-wood' ? 2 : 1.3} opacity="0.55" />
              <line x1="8" y1={y + rh * 0.42} x2="250" y2={y + rh * 0.48} stroke={light} strokeWidth="0.8" opacity="0.45" />
              <line x1="50" y1={y + rh * 0.68} x2="306" y2={y + rh * 0.64} stroke={deeper} strokeWidth="0.7" opacity="0.25" />
            </g>
          );
        })}
        <rect width="320" height="120" fill={`url(#g-${uid})`} />
      </svg>
    );
  }

  if (pattern === 'tile-stone' || pattern === 'sheet') {
    const cols = pattern === 'sheet' ? 2 : 3;
    const rows = pattern === 'sheet' ? 2 : 2;
    return (
      <svg className={`floor-preview ${className}`} viewBox="0 0 320 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id={`g-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0.22" />
            <stop offset="1" stopColor="#000000" stopOpacity="0.12" />
          </linearGradient>
        </defs>
        <rect width="320" height="120" fill={pattern === 'sheet' ? base : deeper} />
        {Array.from({ length: rows * cols }).map((_, i) => {
          const c = i % cols;
          const r = Math.floor(i / cols);
          const cw = 320 / cols;
          const ch = 120 / rows;
          return (
            <g key={i}>
              <rect x={c * cw + 1.8} y={r * ch + 1.8} width={cw - 3.6} height={ch - 3.6} fill={i % 3 === 0 ? dark : i % 3 === 1 ? base : light} />
              <ellipse cx={c * cw + cw * 0.35} cy={r * ch + ch * 0.4} rx={cw * 0.25} ry={ch * 0.16} fill={light} opacity="0.25" />
              <ellipse cx={c * cw + cw * 0.7} cy={r * ch + ch * 0.68} rx={cw * 0.2} ry={ch * 0.14} fill={deeper} opacity="0.16" />
              <path d={`M${c * cw + 8} ${r * ch + ch - 4} Q${c * cw + cw * 0.5} ${r * ch + ch * 0.72} ${(c + 1) * cw - 8} ${r * ch + ch * 0.55}`} fill="none" stroke={light} strokeWidth="0.8" opacity="0.3" />
            </g>
          );
        })}
        <rect width="320" height="120" fill={`url(#g-${uid})`} />
      </svg>
    );
  }

  if (pattern === 'carpet' || pattern === 'carpet-tile') {
    return (
      <svg className={`floor-preview ${className}`} viewBox="0 0 320 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <pattern id={`p-${uid}`} width="14" height="14" patternUnits="userSpaceOnUse">
            <rect width="14" height="14" fill={base} />
            <rect width="14" height="14" fill={light} opacity="0.25" />
            <path d="M1 3l3 -1 M8 2l2 1 M4 8l2 1 M10 7l3 -1 M2 12l3 0 M9 12l3 -1 M5 5l1 2 M12 4l1 2" stroke={light} strokeWidth="0.9" opacity="0.65" />
            <path d="M3 6l2 1 M10 10l2 -1 M6 2l1 2" stroke={deeper} strokeWidth="0.7" opacity="0.32" />
          </pattern>
          <linearGradient id={`g-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0.16" />
            <stop offset="1" stopColor="#000000" stopOpacity="0.16" />
          </linearGradient>
        </defs>
        <rect width="320" height="120" fill={`url(#p-${uid})`} />
        {pattern === 'carpet-tile' && (
          <>
            <line x1="0" y1="60" x2="320" y2="60" stroke={deeper} strokeWidth="2" opacity="0.4" />
            <line x1="80" y1="0" x2="80" y2="120" stroke={deeper} strokeWidth="2" opacity="0.4" />
            <line x1="240" y1="0" x2="240" y2="120" stroke={deeper} strokeWidth="2" opacity="0.4" />
          </>
        )}
        <rect width="320" height="120" fill={`url(#g-${uid})`} />
      </svg>
    );
  }

  // concrete
  return (
    <svg className={`floor-preview ${className}`} viewBox="0 0 320 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id={`g-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.2" />
          <stop offset="1" stopColor="#000000" stopOpacity="0.16" />
        </linearGradient>
        <filter id={`blur-${uid}`}>
          <feGaussianBlur stdDeviation="8" />
        </filter>
      </defs>
      <rect width="320" height="120" fill={base} />
      <g filter={`url(#blur-${uid})`} opacity="0.55">
        <ellipse cx="70" cy="36" rx="58" ry="26" fill={light} />
        <ellipse cx="220" cy="78" rx="76" ry="34" fill={dark} />
        <ellipse cx="290" cy="24" rx="44" ry="20" fill={light} />
        <ellipse cx="120" cy="100" rx="56" ry="22" fill={deeper} opacity="0.45" />
      </g>
      <path d="M42 22 Q80 54 132 56 T226 92 M196 18 Q210 40 252 46 T304 68" fill="none" stroke={deeper} strokeWidth="1.2" opacity="0.28" />
      <rect width="320" height="120" fill={`url(#g-${uid})`} />
    </svg>
  );
}

function ProductCard({
  product,
  selected,
  onSelect,
}: {
  product: FlooringProduct;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <article
      className={`floor-card ${selected ? 'is-selected' : ''}`}
      onClick={onSelect}
      role="radio"
      aria-checked={selected}
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect();
        }
      }}
    >
      <div className="floor-card-preview">
        <FloorPreview product={product} />
        {product.badge && <span className="floor-card-badge">{product.badge}</span>}
        <span className="floor-card-check" aria-hidden="true">
          {selected ? <Check size={14} strokeWidth={3} /> : null}
        </span>
      </div>
      <div className="floor-card-body">
        <div className="floor-card-brand">{product.brand}</div>
        <h3>{product.name}</h3>
        <p className="floor-card-dims">
          <Ruler size={13} />
          {product.dimensions}
        </p>
        <div className="floor-card-meta">
          <span>{product.coverageLabel}</span>
          <strong>
            {formatCurrency(product.price)}
            <small> est. / {product.saleUnit}</small>
          </strong>
        </div>
        <a
          className="floor-card-link"
          href={product.link}
          target="_blank"
          rel="noreferrer noopener"
          onClick={(event) => event.stopPropagation()}
        >
          Search on Home Depot
          <ExternalLink size={13} />
        </a>
      </div>
    </article>
  );
}

export function FlooringView({ project, onProjectChange, onNotify, onGoToPlan, onGoTo3D }: FlooringViewProps) {
  const [selectedRoomIds, setSelectedRoomIds] = useState<Set<string>>(() => {
    const carpetRooms = project.rooms.filter((room) => {
      const category = getFlooringProduct(room.flooringId).category;
      return category === 'carpet';
    });
    const initial = carpetRooms.length > 0 ? carpetRooms : project.rooms;
    return new Set(initial.map((room) => room.id));
  });
  const [selectedProductId, setSelectedProductId] = useState('hardwood-oak-natural');
  const [wastePct, setWastePct] = useState(10);
  const [category, setCategory] = useState<FloorCategory | 'all'>('all');
  const [query, setQuery] = useState('');

  const product = getFlooringProduct(selectedProductId);
  const validRoomIds = useMemo(() => new Set(project.rooms.map((r) => r.id)), [project.rooms]);
  const activeRooms = useMemo(
    () => project.rooms.filter((room) => selectedRoomIds.has(room.id) && validRoomIds.has(room.id)),
    [project.rooms, selectedRoomIds, validRoomIds],
  );

  // Drop room ids that no longer exist after the wall layout changes.
  useEffect(() => {
    setSelectedRoomIds((prev) => {
      const next = new Set([...prev].filter((id) => validRoomIds.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [validRoomIds]);

  const totalAreaM2 = activeRooms.reduce((sum, room) => sum + room.areaM2, 0);
  const areaSqft = totalAreaM2 * SQFT_PER_M2;
  const takeoff = takeoffFor(areaSqft, wastePct, product);
  const alreadyApplied =
    activeRooms.length > 0 && activeRooms.every((room) => room.flooringId === product.id);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FLOORING_PRODUCTS.filter((p) => {
      if (category !== 'all' && p.category !== category) return false;
      if (!q) return true;
      return `${p.brand} ${p.name} ${p.description} ${p.dimensions}`.toLowerCase().includes(q);
    });
  }, [category, query]);

  const categoryMeta = FLOOR_CATEGORIES.find((c) => c.id === category)!;

  const toggleRoom = (id: string) => {
    setSelectedRoomIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => setSelectedRoomIds(new Set(project.rooms.map((r) => r.id)));
  const clearAll = () => setSelectedRoomIds(new Set());

  const chooseProduct = (p: FlooringProduct) => {
    setSelectedProductId(p.id);
    setWastePct(p.recommendedWaste);
  };

  const applyProduct = () => {
    if (activeRooms.length === 0) return;
    const ids = new Set(activeRooms.map((r) => r.id));
    onProjectChange((prev) => ({
      ...prev,
      rooms: prev.rooms.map((room) => (ids.has(room.id) ? { ...room, flooringId: product.id } : room)),
    }));
    onNotify(
      `${product.shortName} applied to ${activeRooms.length} room${activeRooms.length === 1 ? '' : 's'}. Open the 3D view to see it.`,
      'success',
    );
  };

  const roomsSorted = useMemo(() => [...project.rooms].sort((a, b) => b.areaM2 - a.areaM2), [project.rooms]);

  return (
    <div className="flooring-view">
      {/* Left column: room scope */}
      <aside className="flooring-rooms panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Step 1</p>
            <h2>Rooms to cover</h2>
          </div>
          <span className="count-pill">{activeRooms.length}/{project.rooms.length}</span>
        </div>
        <p className="panel-copy">
          Select the rooms that get the new floor. Areas come from the inside faces of the walls in your plan.
        </p>

        {project.rooms.length === 0 ? (
          <div className="empty-card">
            <Layers size={22} />
            <h3>No closed rooms yet</h3>
            <p>Close the walls around a space in the Plan tab. The room will show up here with its area.</p>
            <button type="button" className="btn btn-primary btn-block" onClick={onGoToPlan}>
              Open the plan
              <ArrowRight size={15} />
            </button>
          </div>
        ) : (
          <>
            <div className="room-scope-actions">
              <button type="button" className="text-button" onClick={selectAll}>
                Select all
              </button>
              <span>·</span>
              <button type="button" className="text-button" onClick={clearAll}>
                Clear
              </button>
            </div>
            <div className="room-scope-list">
              {roomsSorted.map((room) => {
                const checked = selectedRoomIds.has(room.id);
                const current = getFlooringProduct(room.flooringId);
                return (
                  <button
                    key={room.id}
                    type="button"
                    className={`room-scope-item ${checked ? 'is-checked' : ''}`}
                    onClick={() => toggleRoom(room.id)}
                    aria-pressed={checked}
                  >
                    <span className="room-check">{checked ? <Check size={13} strokeWidth={3} /> : null}</span>
                    <span className="room-scope-main">
                      <span className="room-scope-name">{room.name}</span>
                      <span className="room-scope-floor">
                        <span className="mini-swatch" style={{ background: `linear-gradient(135deg, ${current.palette[0]}, ${current.palette[2]})` }} />
                        Now: {current.shortName}
                      </span>
                    </span>
                    <span className="room-scope-area">{formatArea(room.areaM2, project.areaUnit)}</span>
                  </button>
                );
              })}
            </div>
            <div className="scope-total">
              <span>Selected floor area</span>
              <strong>{formatSqft(areaSqft, 1)}</strong>
              <small>{formatNumber(totalAreaM2, 1)} m² · {activeRooms.length} room{activeRooms.length === 1 ? '' : 's'}</small>
            </div>
          </>
        )}
      </aside>

      {/* Center column: product catalog */}
      <section className="flooring-catalog">
        <div className="flooring-hero">
          <div>
            <p className="eyebrow">Flooring takeoff</p>
            <h1>Turn room sizes into an order.</h1>
            <p>
              Choose a finish, add a waste allowance, and round up to full cases. The shopping list is ready for the store.
            </p>
          </div>
          <div className="flooring-steps" aria-label="Steps">
            <span className="is-done"><b>1</b> Rooms</span>
            <span className="is-active"><b>2</b> Floor</span>
            <span><b>3</b> Order</span>
          </div>
        </div>

        <div className="catalog-toolbar">
          <div className="category-tabs" role="tablist" aria-label="Floor categories">
            {FLOOR_CATEGORIES.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={category === item.id}
                className={`category-tab ${category === item.id ? 'is-active' : ''}`}
                onClick={() => setCategory(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <label className="search-field catalog-search">
            <Search size={15} />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search oak, tile, carpet…"
              aria-label="Search flooring"
            />
          </label>
        </div>
        <p className="catalog-blurb">{categoryMeta.blurb}. Prices shown are planning estimates, not live store quotes.</p>

        {filtered.length === 0 ? (
          <div className="empty-card catalog-empty">
            <Search size={22} />
            <h3>No floors match that search</h3>
            <p>Try a different word or choose “All floors”.</p>
            <button type="button" className="btn" onClick={() => { setQuery(''); setCategory('all'); }}>
              Clear filters
            </button>
          </div>
        ) : (
          <div className="floor-grid" role="radiogroup" aria-label="Flooring products">
            {filtered.map((p) => (
              <ProductCard key={p.id} product={p} selected={p.id === product.id} onSelect={() => chooseProduct(p)} />
            ))}
          </div>
        )}
      </section>

      {/* Right column: takeoff summary */}
      <aside className="flooring-quote panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Step 3</p>
            <h2>Your takeoff</h2>
          </div>
          <span className="quote-icon"><Calculator size={17} /></span>
        </div>

        <div className="quote-product">
          <div className="quote-product-preview">
            <FloorPreview product={product} />
          </div>
          <div>
            <span className="quote-brand">{product.brand}</span>
            <strong>{product.name}</strong>
            <span className="quote-category">{flooringCategoryLabel(product.category)}</span>
          </div>
        </div>

        <div className="quote-field">
          <div className="quote-label-row">
            <label htmlFor="waste-slider">Waste allowance</label>
            <span className="waste-value">{wastePct}%</span>
          </div>
          <input
            id="waste-slider"
            type="range"
            min={0}
            max={25}
            step={1}
            value={wastePct}
            onChange={(event) => setWastePct(clamp(Number(event.target.value), 0, 25))}
          />
          <div className="range-ends">
            <span>0%</span>
            <span>Recommended for this floor: {product.recommendedWaste}%</span>
            <span>25%</span>
          </div>
        </div>

        {activeRooms.length === 0 ? (
          <div className="quote-empty">
            <Layers size={24} />
            <h3>Pick at least one room</h3>
            <p>Select rooms on the left to calculate the square footage and the number of cases to buy.</p>
          </div>
        ) : (
          <>
            <div className="takeoff-equation" aria-live="polite">
              <div className="takeoff-area">
                <span>Floor area</span>
                <strong>{formatSqft(areaSqft, 1)}</strong>
              </div>
              <span className="takeoff-op">+</span>
              <div className="takeoff-area">
                <span>{wastePct}% waste</span>
                <strong>{formatSqft(takeoff.wasteSqft, 1)}</strong>
              </div>
              <span className="takeoff-op">=</span>
              <div className="takeoff-area takeoff-area-total">
                <span>Order area</span>
                <strong>{formatSqft(takeoff.requiredSqft, 1)}</strong>
              </div>
            </div>

            <div className="takeoff-result">
              <div className="takeoff-result-top">
                <span>Buy this much</span>
                <span className="estimate-flag">planning estimate</span>
              </div>
              <div className="takeoff-number">
                <strong>{formatNumber(takeoff.quantity)}</strong>
                <span>{quantityUnitLabel(product, takeoff.quantity)}</span>
              </div>
              <div className="takeoff-result-row">
                <span>Estimated material cost</span>
                <strong>{formatCurrency(takeoff.cost)}</strong>
              </div>
              <div className="takeoff-result-row">
                <span>Coverage per {product.saleUnit}</span>
                <span>{product.coverageLabel}</span>
              </div>
              <div className="takeoff-result-row">
                <span>Coverage you buy</span>
                <span>{formatSqft(takeoff.purchasedSqft, 1)}</span>
              </div>
              <div className="takeoff-result-row muted">
                <span>Left over after the waste allowance</span>
                <span>{formatSqft(Math.max(0, takeoff.leftoverSqft), 1)}</span>
              </div>
            </div>

            <div className="takeoff-note">
              <Info size={15} />
              <p>
                {product.note ??
                  'This is a material estimate. Check site measurements, plank direction, cuts and threshold transitions before you order.'}
              </p>
            </div>
          </>
        )}

        <div className="quote-actions">
          <button
            type="button"
            className="btn btn-primary btn-block btn-large"
            onClick={applyProduct}
            disabled={activeRooms.length === 0 || alreadyApplied}
          >
            {alreadyApplied ? (
              <>
                <Check size={17} />
                Already applied to these rooms
              </>
            ) : (
              <>
                Apply {product.shortName}
                <ArrowRight size={17} />
              </>
            )}
          </button>
          <button type="button" className="btn btn-block" onClick={onGoTo3D}>
            See it in 3D
            <ArrowRight size={15} />
          </button>
        </div>

        <a className="quote-store-link" href={product.link} target="_blank" rel="noreferrer noopener">
          <span>
            <ExternalLink size={15} />
            View {product.brand} at Home Depot
          </span>
          <ArrowRight size={15} />
        </a>

        <p className="quote-disclaimer">
          Prices, coverage and stock are estimates and can change. Confirm the exact SKU, dye lot and return policy at
          Home Depot before you buy.
        </p>
      </aside>
    </div>
  );
}
