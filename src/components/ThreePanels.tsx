import { ArrowRight, Box, Footprints, Info, Map, Orbit, RectangleHorizontal, Rotate3d } from 'lucide-react';
import type { CameraPreset } from './Scene3D';
import type { Project } from '../types';
import { getFlooringProduct } from '../data/products';
import { formatArea, formatSqft, formatNumber } from '../lib/format';
import { SQFT_PER_M2 } from '../lib/format';
import { totalRoomAreaM2 } from '../lib/rooms';
import { isWindowLike } from '../lib/geometry';

export const CAMERA_PRESETS: { id: CameraPreset; label: string; description: string; icon: React.ReactNode }[] = [
  { id: 'orbit', label: 'Orbit', description: 'Free 3D orbit around the house', icon: <Orbit size={17} /> },
  { id: 'top', label: 'Top', description: 'Straight-down floor plan view', icon: <Map size={17} /> },
  { id: 'front', label: 'Front', description: 'Eye-level view from the front', icon: <RectangleHorizontal size={17} /> },
  { id: 'corner', label: 'Corner', description: 'Three-quarter view for clients', icon: <Rotate3d size={17} /> },
  { id: 'walk', label: 'Walkthrough', description: 'First-person walk with W A S D', icon: <Footprints size={17} /> },
];

export function ThreeSidebar({
  preset,
  onPreset,
  onOpenPlan,
}: {
  preset: CameraPreset;
  onPreset: (preset: CameraPreset) => void;
  onOpenPlan: () => void;
}) {
  return (
    <aside className="sidebar three-sidebar">
      <section className="sidebar-section">
        <div className="section-head">
          <h2>Camera</h2>
          <span className="section-kicker">Views</span>
        </div>
        <div className="view-options">
          {CAMERA_PRESETS.map((option) => (
            <button
              key={option.id}
              type="button"
              className={`view-option ${preset === option.id ? 'is-active' : ''}`}
              onClick={() => onPreset(option.id)}
            >
              <span className="view-option-icon">{option.icon}</span>
              <span>
                <strong>{option.label}</strong>
                <small>{option.description}</small>
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="sidebar-section">
        <div className="section-head">
          <h2>In this view</h2>
        </div>
        <ul className="tip-list">
          <li>Drag to orbit. Right-drag to pan. Scroll to zoom.</li>
          <li>Click a door in Orbit, Top, Front or Corner to open it.</li>
          <li>Use <b>Walkthrough</b> to move room to room at eye height. Doors open for you.</li>
          <li>Floors use the finishes chosen in the takeoff tab.</li>
        </ul>
      </section>

      <section className="sidebar-section">
        <div className="sidebar-cta">
          <span className="sidebar-cta-icon"><Box size={18} /></span>
          <h3>Change the layout?</h3>
          <p>Move a wall or add a window, then come back. The 3D view follows your plan.</p>
          <button type="button" className="btn btn-block" onClick={onOpenPlan}>
            Edit in plan
            <ArrowRight size={15} />
          </button>
        </div>
      </section>
      <div className="sidebar-foot">
        <Info size={14} />
        <span>The 3D scene is built from your walls, openings and furniture in real time.</span>
      </div>
    </aside>
  );
}

export function ThreeInfoPanel({
  project,
  onOpenFlooring,
  onOpenPlan,
}: {
  project: Project;
  onOpenFlooring: () => void;
  onOpenPlan: () => void;
}) {
  const totalArea = totalRoomAreaM2(project.rooms);
  const doors = project.openings.filter((o) => o.type !== 'opening' && !isWindowLike(o.type)).length;
  const windows = project.openings.filter((o) => isWindowLike(o.type)).length;
  const sortedRooms = [...project.rooms].sort((a, b) => b.areaM2 - a.areaM2);

  return (
    <aside className="inspector three-info">
      <div className="inspector-head">
        <span className="inspector-icon"><Box size={18} /></span>
        <div>
          <h2>In this model</h2>
          <p className="inspector-sub">Live from your plan and finishes</p>
        </div>
      </div>
      <div className="inspector-body">
        <div className="stat-grid">
          <div className="stat-card">
            <span>Rooms</span>
            <strong>{project.rooms.length}</strong>
          </div>
          <div className="stat-card">
            <span>Floor area</span>
            <strong>{formatSqft(totalArea * SQFT_PER_M2, 0)}</strong>
          </div>
          <div className="stat-card">
            <span>Doors</span>
            <strong>{doors}</strong>
          </div>
          <div className="stat-card">
            <span>Windows</span>
            <strong>{windows}</strong>
          </div>
        </div>

        {sortedRooms.length > 0 && (
          <div className="model-rooms">
            <div className="section-minihead">Rooms &amp; finishes</div>
            {sortedRooms.map((room) => {
              const product = getFlooringProduct(room.flooringId);
              return (
                <div key={room.id} className="model-room-item">
                  <span
                    className="model-room-swatch"
                    style={{ background: `linear-gradient(135deg, ${product.palette[0]}, ${product.palette[2]})` }}
                  />
                  <span className="model-room-main">
                    <strong>{room.name}</strong>
                    <small>{product.shortName}</small>
                  </span>
                  <span className="model-room-area">{formatArea(room.areaM2, project.areaUnit)}</span>
                </div>
              );
            })}
          </div>
        )}

        <div className="info-callout">
          <Info size={15} />
          <p>
            {project.rooms.length > 0
              ? 'The walkthrough starts in your largest room. Walls, fences and closed doors stop you; open doors and passages let you through.'
              : 'Close walls around a space in the Plan tab to walk inside it and to get floor areas.'}
          </p>
        </div>

        <button type="button" className="btn btn-primary btn-block" onClick={onOpenFlooring}>
          Open flooring takeoff
          <ArrowRight size={16} />
        </button>
        <button type="button" className="btn btn-block" onClick={onOpenPlan}>
          Edit walls in plan
        </button>
        <p className="inspector-note">
          Furniture and fixtures are built from simple 3D shapes. They show scale and layout; they are not catalog models.
        </p>
      </div>
    </aside>
  );
}
