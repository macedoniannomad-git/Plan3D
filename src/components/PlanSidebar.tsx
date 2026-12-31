import { useMemo, useState } from 'react';
import {
  Armchair,
  Bath,
  BedDouble,
  BrickWall,
  Columns2,
  CookingPot,
  DoorClosed,
  DoorOpen,
  Fence,
  Frame,
  Hand,
  Image as ImageIcon,
  Info,
  Lamp,
  Monitor,
  MousePointer2,
  PanelsTopLeft,
  Plus,
  RectangleHorizontal,
  Search,
  SquareDashed,
  UtensilsCrossed,
  WashingMachine,
} from 'lucide-react';
import type { FurnitureCategory } from '../data/catalog';
import { FURNITURE_CATALOG, FURNITURE_CATEGORIES } from '../data/catalog';
import type { Project, ToolKey } from '../types';
import { formatLengthCompact } from '../lib/format';

interface PlanSidebarProps {
  project: Project;
  tool: ToolKey;
  onTool: (tool: ToolKey) => void;
  onOpenImport: () => void;
  onAddFurniture: (catalogId: string) => void;
  onProjectChange: (updater: (project: Project) => Project) => void;
}

const DRAW_TOOLS: { id: ToolKey; label: string; icon: React.ReactNode; title: string }[] = [
  { id: 'select', label: 'Select', icon: <MousePointer2 size={15} />, title: 'Select and move items' },
  { id: 'pan', label: 'Pan', icon: <Hand size={15} />, title: 'Move around the plan' },
  { id: 'wall', label: 'Wall', icon: <BrickWall size={15} />, title: 'Draw connected walls' },
  { id: 'fence', label: 'Fence', icon: <Fence size={15} />, title: 'Draw a fence or railing' },
];

const OPENING_TOOLS: { id: ToolKey; label: string; icon: React.ReactNode; title: string }[] = [
  { id: 'door', label: 'Door', icon: <DoorOpen size={15} />, title: 'Swing door' },
  { id: 'double', label: 'Double door', icon: <DoorClosed size={15} />, title: 'Double swing door' },
  { id: 'french', label: 'Double glass', icon: <DoorOpen size={15} />, title: 'Double glass door for a backyard or balcony' },
  { id: 'sliding', label: 'Sliding door', icon: <Columns2 size={15} />, title: 'Sliding glass door' },
  { id: 'barn-door', label: 'Barn door', icon: <PanelsTopLeft size={15} />, title: 'Single sliding barn door' },
  { id: 'closet-door', label: 'Closet door', icon: <Columns2 size={15} />, title: 'Sliding double closet doors' },
  { id: 'opening', label: 'Open passage', icon: <SquareDashed size={15} />, title: 'Open passage, square or arched' },
  { id: 'window', label: 'Window', icon: <Frame size={15} />, title: 'Standard window' },
  { id: 'sliding-window', label: 'Sliding window', icon: <PanelsTopLeft size={15} />, title: 'Horizontal sliding window' },
  { id: 'vertical-window', label: 'Vertical slider', icon: <PanelsTopLeft size={15} style={{ transform: 'rotate(90deg)' }} />, title: 'Vertical sliding window' },
  { id: 'fixed-window', label: 'Fixed window', icon: <Frame size={15} />, title: 'Fixed window that does not open' },
  { id: 'bath-window', label: 'Bath window', icon: <RectangleHorizontal size={15} />, title: 'Long sliding bathroom window, set higher on the wall' },
  { id: 'fence-door', label: 'Fence door', icon: <Fence size={15} />, title: 'Fence gate that matches the fence' },
  { id: 'panel', label: 'Panel door', icon: <RectangleHorizontal size={15} />, title: 'Small panel door above the floor' },
];

const CATEGORY_ICONS: Record<FurnitureCategory, React.ReactNode> = {
  Living: <Armchair size={17} />,
  Dining: <UtensilsCrossed size={17} />,
  Kitchen: <CookingPot size={17} />,
  Bedroom: <BedDouble size={17} />,
  Bath: <Bath size={17} />,
  Office: <Monitor size={17} />,
  Utility: <WashingMachine size={17} />,
  Decor: <Lamp size={17} />,
};

export function PlanSidebar({
  project,
  tool,
  onTool,
  onOpenImport,
  onAddFurniture,
  onProjectChange,
}: PlanSidebarProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<FurnitureCategory | 'All'>('All');

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FURNITURE_CATALOG.filter((item) => {
      if (category !== 'All' && item.category !== category) return false;
      if (!q) return true;
      return `${item.name} ${item.category} ${item.model}`.toLowerCase().includes(q);
    });
  }, [category, query]);

  const plan = project.plan;

  return (
    <aside className="sidebar">
      <section className="sidebar-section">
        <div className="section-head">
          <h2>Draw</h2>
          <span className="section-kicker">Tools</span>
        </div>
        <div className="tool-grid">
          {DRAW_TOOLS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`tool-button ${tool === t.id ? 'is-active' : ''}`}
              onClick={() => onTool(t.id)}
              title={t.title}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>
        <div className="tool-group-label">Openings · click a wall to place</div>
        <div className="tool-grid">
          {OPENING_TOOLS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`tool-button ${tool === t.id ? 'is-active' : ''}`}
              onClick={() => onTool(t.id)}
              title={t.title}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="sidebar-section">
        <div className="section-head">
          <h2>Floor plan</h2>
          <span className="section-kicker">{plan ? 'Underlay' : 'Add image'}</span>
        </div>
        {plan ? (
          <div className="underlay-card">
            <div className="underlay-thumb">
              <img src={plan.src} alt="Imported floor plan underlay" />
            </div>
            <div className="underlay-controls">
              <div className="underlay-row">
                <span>Image opacity</span>
                <strong>{Math.round(plan.opacity * 100)}%</strong>
              </div>
              <input
                type="range"
                min={10}
                max={100}
                step={1}
                value={Math.round(plan.opacity * 100)}
                aria-label="Floor plan underlay opacity"
                onChange={(event) =>
                  onProjectChange((prev) =>
                    prev.plan ? { ...prev, plan: { ...prev.plan, opacity: Number(event.target.value) / 100 } } : prev,
                  )
                }
              />
              <div className="underlay-actions">
                <button
                  type="button"
                  className="btn btn-small"
                  onClick={() =>
                    onProjectChange((prev) => (prev.plan ? { ...prev, plan: { ...prev.plan, visible: !prev.plan.visible } } : prev))
                  }
                >
                  {plan.visible ? 'Hide' : 'Show'}
                </button>
                <button type="button" className="btn btn-small" onClick={onOpenImport}>
                  Replace
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="underlay-empty">
            <span className="underlay-empty-icon"><ImageIcon size={20} /></span>
            <p>Have a plan picture? Put it under your drawing, then trace or auto-detect the walls.</p>
            <button type="button" className="btn btn-small btn-primary" onClick={onOpenImport}>
              Import floor plan
            </button>
          </div>
        )}
      </section>

      <section className="sidebar-section library-section">
        <div className="section-head">
          <h2>Furniture</h2>
          <span className="section-kicker">{filteredItems.length} items</span>
        </div>
        <label className="search-field">
          <Search size={15} />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search sofa, bed, fridge…"
            aria-label="Search furniture"
          />
        </label>
        <div className="category-chips">
          {FURNITURE_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`chip ${category === cat ? 'is-active' : ''}`}
              onClick={() => setCategory(cat)}
            >
              {cat}
            </button>
          ))}
        </div>
        <div className="library-list">
          {filteredItems.length === 0 ? (
            <p className="library-empty">No furniture matches that search.</p>
          ) : (
            filteredItems.map((item) => (
              <button
                key={item.id}
                type="button"
                className="library-item"
                onClick={() => onAddFurniture(item.id)}
                title={`Add ${item.name} to the plan`}
              >
                <span
                  className="library-thumb"
                  style={{ background: `color-mix(in srgb, ${item.color} 24%, #fffdf9)` }}
                >
                  {CATEGORY_ICONS[item.category]}
                </span>
                <span className="library-item-info">
                  <span className="library-item-name">{item.name}</span>
                  <span className="library-item-meta">
                    {formatLengthCompact(item.width, project.units)} × {formatLengthCompact(item.depth, project.units)}
                  </span>
                </span>
                <Plus size={14} className="library-add" />
              </button>
            ))
          )}
        </div>
      </section>

      <div className="sidebar-foot">
        <Info size={14} />
        <span>Click a furniture item to add it. Your plan stays in this browser.</span>
      </div>
    </aside>
  );
}
