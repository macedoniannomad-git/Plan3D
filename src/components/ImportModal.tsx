import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, FileImage, Info, ScanLine, Upload, X } from 'lucide-react';
import type { AreaUnit, Project, Units } from '../types';
import { preparePlanImage, detectWallsFromImage, loadImage } from '../lib/detect';
import { isDoorLike, isWindowLike, uid } from '../lib/geometry';
import { detectRawRooms, reconcileRooms } from '../lib/rooms';
import { clamp } from '../lib/format';
import { LengthInput } from './LengthInput';

interface ImportModalProps {
  open: boolean;
  onClose: () => void;
  onLoadProject: (project: Project, message: string) => void;
  onLoadDemo: () => void;
  onStartBlank: () => void;
}

const NORTH_OPTIONS = [
  { value: 0, label: 'Top is North' },
  { value: 45, label: 'Top is North-East' },
  { value: 90, label: 'Top is East' },
  { value: 135, label: 'Top is South-East' },
  { value: 180, label: 'Top is South' },
  { value: 225, label: 'Top is South-West' },
  { value: 270, label: 'Top is West' },
  { value: 315, label: 'Top is North-West' },
];

function PlanDoodle() {
  return (
    <svg viewBox="0 0 300 160" width="100%" height="100%" aria-hidden="true">
      <rect x="0" y="0" width="300" height="160" fill="#fbfaf7" />
      <g stroke="#e7e2d8" strokeWidth="1">
        {Array.from({ length: 11 }).map((_, i) => (
          <line key={`v${i}`} x1={20 + i * 26} y1="0" x2={20 + i * 26} y2="160" />
        ))}
        {Array.from({ length: 6 }).map((_, i) => (
          <line key={`h${i}`} x1="0" y1={16 + i * 26} x2="300" y2={16 + i * 26} />
        ))}
      </g>
      {/* outer shell */}
      <g fill="none" stroke="#2b3634" strokeLinecap="square">
        <rect x="62" y="34" width="176" height="94" strokeWidth="6" />
        <line x1="160" y1="34" x2="160" y2="128" strokeWidth="4" />
        <line x1="62" y1="82" x2="160" y2="82" strokeWidth="4" />
        <line x1="160" y1="82" x2="238" y2="82" strokeWidth="4" />
      </g>
      {/* window + door marks */}
      <g stroke="#4d8a96" strokeWidth="3" fill="#fbfaf7">
        <line x1="86" y1="34" x2="118" y2="34" strokeWidth="8" />
        <line x1="196" y1="34" x2="220" y2="34" strokeWidth="8" />
        <line x1="238" y1="98" x2="238" y2="118" strokeWidth="8" />
      </g>
      <g fill="none" stroke="#8b6a4e" strokeWidth="2">
        <path d="M98 128 L98 104 A14 14 0 0 1 112 118" />
        <line x1="98" y1="128" x2="112" y2="128" />
        <path d="M184 82 L184 104 A14 14 0 0 1 198 90" />
      </g>
      {/* mini furniture blocks */}
      <g fill="#e6dfd3" stroke="#c9c0b0" strokeWidth="1">
        <rect x="76" y="52" width="42" height="20" rx="4" />
        <rect x="88" y="92" width="28" height="24" rx="4" />
        <rect x="180" y="48" width="46" height="24" rx="4" />
        <rect x="178" y="94" width="36" height="24" rx="4" />
      </g>
      {/* detection markers */}
      <g fill="#e36a3a">
        <circle cx="102" cy="34" r="4" />
        <circle cx="208" cy="34" r="4" />
        <circle cx="238" cy="108" r="4" />
        <circle cx="191" cy="82" r="4" />
      </g>
    </svg>
  );
}

export function ImportModal({ open, onClose, onLoadProject, onLoadDemo, onStartBlank }: ImportModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewSize, setPreviewSize] = useState<{ w: number; h: number } | null>(null);
  const [projectName, setProjectName] = useState('My remodel');
  const [units, setUnits] = useState<Units>('imperial');
  const [areaUnit, setAreaUnit] = useState<AreaUnit>('sqft');
  const [widthCm, setWidthCm] = useState(1219.2);
  const [north, setNorth] = useState(0);
  const [address, setAddress] = useState('');
  const [threshold, setThreshold] = useState(115);
  const [detect, setDetect] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const reset = useCallback(() => {
    setFile(null);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setPreviewSize(null);
    setProjectName('My remodel');
    setUnits('imperial');
    setAreaUnit('sqft');
    setWidthCm(1219.2);
    setNorth(0);
    setAddress('');
    setThreshold(115);
    setDetect(true);
    setBusy(false);
    setError('');
    setDragging(false);
  }, []);

  useEffect(() => {
    if (open) {
      // Always start at the onboarding step with a fresh file picker.
      reset();
      return;
    }
    const t = window.setTimeout(reset, 200);
    return () => window.clearTimeout(t);
  }, [open, reset]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, busy, onClose]);

  const acceptFile = (next: File | undefined | null) => {
    if (!next) return;
    const name = next.name || '';
    const type = (next.type || '').toLowerCase();
    if (type === 'application/pdf' || /\.pdf$/i.test(name)) {
      setError('PDF files cannot be used here. Save the plan page as a PNG or JPG image, then choose it.');
      return;
    }
    if (type === 'image/heic' || type === 'image/heif' || /\.(heic|heif)$/i.test(name)) {
      setError('HEIC photos are not supported in this browser. Export the photo as JPG or PNG, then choose it.');
      return;
    }
    const imageExtension = /\.(png|jpe?g|webp|gif|bmp|avif|svg)$/i.test(name);
    if (!type.startsWith('image/') && !imageExtension) {
      setError('Choose an image file: PNG, JPG or WebP.');
      return;
    }
    if (next.size > 25 * 1024 * 1024) {
      setError('That image is over 25 MB. Choose a smaller file.');
      return;
    }
    setError('');
    setFile(next);
    const url = URL.createObjectURL(next);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return url;
    });
    const base = next.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
    setProjectName(base.length >= 2 ? base.slice(0, 80) : 'My remodel');
    const img = new Image();
    img.onload = () => setPreviewSize({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => {
      setFile(null);
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setPreviewSize(null);
      setError('This file could not be opened as an image. Use PNG, JPG or WebP.');
    };
    img.src = url;
  };

  const handleConfirm = async (overrideDetect?: boolean) => {
    if (!file || busy) return;
    const shouldDetect = overrideDetect ?? detect;
    setBusy(true);
    setError('');
    try {
      const prepared = await preparePlanImage(file);
      const img = await loadImage(prepared.dataUrl);
      const aspect = img.naturalHeight / Math.max(1, img.naturalWidth);
      let walls: Project['walls'] = [];
      let openings: Project['openings'] = [];
      if (shouldDetect) {
        const found = detectWallsFromImage(img, widthCm, threshold);
        walls = found.walls;
        openings = found.openings;
      }
      const rawRooms = detectRawRooms(walls);
      const rooms = reconcileRooms([], rawRooms);
      const project: Project = {
        id: uid('project'),
        name: projectName.trim() || 'My remodel',
        address: address.trim().slice(0, 200),
        units,
        areaUnit,
        north,
        plan: {
          src: prepared.dataUrl,
          widthCm,
          heightCm: widthCm * aspect,
          opacity: 0.62,
          visible: true,
        },
        walls,
        openings,
        furniture: [],
        rooms,
      };
      let message: string;
      if (shouldDetect && walls.length > 0) {
        const doors = openings.filter((o) => isDoorLike(o.type)).length;
        const windows = openings.filter((o) => isWindowLike(o.type)).length;
        const passages = openings.length - doors - windows;
        message = `Plan imported. Found ${walls.length} wall segment${walls.length === 1 ? '' : 's'} and ${openings.length} gap${openings.length === 1 ? '' : 's'} (${doors} door${doors === 1 ? '' : 's'}, ${windows} window${windows === 1 ? '' : 's'}, ${passages} passage${passages === 1 ? '' : 's'}). Review and adjust each gap.`;
      } else if (shouldDetect) {
        message = 'The plan is loaded as a tracing underlay. Automatic walls were not clear enough, so use Wall to trace over it.';
      } else {
        message = 'The plan is loaded as a tracing underlay. Use Wall, Door and Window tools to draw over it.';
      }
      onLoadProject(project, message);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The plan could not be imported. Try a different image.');
      setBusy(false);
    }
  };

  if (!open) return null;

  const aspectHeightCm = widthCm * (previewSize ? previewSize.h / Math.max(1, previewSize.w) : 0.7);

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="import-title">
        <header className="modal-head">
          <div>
            <p className="eyebrow">Floor plan import</p>
            <h2 id="import-title">Start from a plan you already have.</h2>
            <p>
              Drop in a builder plan, a listing image or a sketch. The picture stays in this browser. Nothing is uploaded.
            </p>
          </div>
          <button type="button" className="icon-button modal-close" onClick={onClose} disabled={busy} aria-label="Close import">
            <X size={18} />
          </button>
        </header>

        <div className="modal-body">
          <div className="import-left">
            <div className="modal-alt">
              <span>No plan handy?</span>
              <button
                type="button"
                className="link-button"
                onClick={() => {
                  onLoadDemo();
                  onClose();
                }}
                disabled={busy}
              >
                Load the sample remodel
              </button>
              <span>or</span>
              <button
                type="button"
                className="link-button"
                onClick={() => {
                  onStartBlank();
                  onClose();
                }}
                disabled={busy}
              >
                start with a blank plan
              </button>
            </div>

            {!previewUrl ? (
              <div
                className={`drop-zone ${dragging ? 'is-drag' : ''}`}
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(event) => {
                  event.preventDefault();
                  setDragging(false);
                  acceptFile(event.dataTransfer.files?.[0]);
                }}
              >
                <div className="drop-art">
                  <PlanDoodle />
                </div>
                <h3>Drop a floor plan here</h3>
                <p>PNG, JPG or WebP, up to 25 MB. A clean plan with dark walls works best.</p>
                <div className="drop-actions">
                  <label className="btn btn-primary" htmlFor="plan-file-input">
                    <Upload size={15} />
                    Choose image
                  </label>
                </div>
                {error && (
                  <div className="import-error import-error-inline" role="alert">
                    {error}
                  </div>
                )}
                <input
                  ref={inputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/*"
                  hidden
                    id="plan-file-input"
                    onChange={(event) => {
                    acceptFile(event.target.files?.[0]);
                    event.target.value = '';
                  }}
                />
              </div>
            ) : (
              <div className="import-preview">
                <img src={previewUrl} alt="Selected floor plan preview" />
                <div className="import-preview-meta">
                  <strong>
                    <FileImage size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
                    {file?.name}
                  </strong>
                  <label className="text-button" htmlFor="plan-file-input">
                    Replace image
                  </label>
                </div>
                {error && (
                  <div className="import-error import-error-inline" role="alert">
                    {error}
                  </div>
                )}
                <input
                  ref={inputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/*"
                  hidden
                    id="plan-file-input"
                    onChange={(event) => {
                    acceptFile(event.target.files?.[0]);
                    event.target.value = '';
                  }}
                />
              </div>
            )}

          </div>

          <div className={`import-settings ${file ? '' : 'is-idle'}`}>
            <div className="settings-title">
              <ScanLine size={15} />
              Setup questions
            </div>
            <p className="settings-blurb">
              These answers set the scale for every wall, room and floor quantity. {file ? 'Change them before you import.' : 'Choose an image first, then fill these in.'}
            </p>

            <div className="settings-grid">
              <div className="field field-span-2">
                <label htmlFor="import-name">Project name</label>
                <input
                  id="import-name"
                  className="input"
                  value={projectName}
                  disabled={!file || busy}
                  maxLength={100}
                  onChange={(event) => setProjectName(event.target.value)}
                  placeholder="e.g. Maple Street kitchen remodel"
                />
              </div>
              <div className="field">
                <label htmlFor="import-units">Wall units</label>
                <select id="import-units" className="input" value={units} disabled={!file || busy} onChange={(event) => setUnits(event.target.value as Units)}>
                  <option value="imperial">Feet and inches</option>
                  <option value="metric">Meters and cm</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="import-area">Room area</label>
                <select id="import-area" className="input" value={areaUnit} disabled={!file || busy} onChange={(event) => setAreaUnit(event.target.value as AreaUnit)}>
                  <option value="sqft">Square feet</option>
                  <option value="m2">Square meters</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="import-width">Real width of the plan</label>
                <LengthInput id="import-width" valueCm={widthCm} onChange={setWidthCm} units={units} min={100} max={20000} />
                <small className="field-hint">
                  {file ? `Roughly ${Math.round(aspectHeightCm / 2.54)} in. tall` : 'Measure the full width of the picture.'}
                </small>
              </div>
              <div className="field">
                <label htmlFor="import-north">Top of the plan faces</label>
                <select id="import-north" className="input" value={north} disabled={!file || busy} onChange={(event) => setNorth(Number(event.target.value))}>
                  {NORTH_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field field-span-2">
                <label htmlFor="import-address">Address (optional)</label>
                <input
                  id="import-address"
                  className="input"
                  value={address}
                  disabled={!file || busy}
                  maxLength={200}
                  onChange={(event) => setAddress(event.target.value)}
                  placeholder="Saved with the project; shown on reports"
                />
              </div>
            </div>

            <div className="detect-box">
              <label className="check-row">
                <input type="checkbox" checked={detect} disabled={!file || busy} onChange={(event) => setDetect(event.target.checked)} />
                <span>
                  <strong>Detect walls automatically</strong>
                  <small>Finds thick dark wall lines and turns short gaps into open passages. This is a draft you can edit.</small>
                </span>
              </label>
              {detect && (
                <div className="darkness-field">
                  <div className="quote-label-row">
                    <label htmlFor="import-darkness">Wall darkness</label>
                    <span className="darkness-value">{threshold}</span>
                  </div>
                  <input
                    id="import-darkness"
                    type="range"
                    min={60}
                    max={180}
                    step={5}
                    value={threshold}
                    disabled={!file || busy}
                    onChange={(event) => setThreshold(clamp(Number(event.target.value), 60, 180))}
                  />
                  <div className="range-ends">
                    <span>Fainter walls</span>
                    <span>Only very dark walls</span>
                  </div>
                </div>
              )}
            </div>

            <div className="import-tip">
              <Info size={14} />
              <p>
                No detection is perfect. After import, change any gap to a door, window or wall, or delete lines that are not
                walls. If your picture has no clear dark walls, load it as an underlay and trace over it.
              </p>
            </div>

          </div>
        </div>

        <footer className="modal-foot">
          <button type="button" className="btn" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          {file && (
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={() => void handleConfirm(false)}
            >
              Use as underlay only
            </button>
          )}
          <button type="button" className="btn btn-primary" onClick={() => void handleConfirm()} disabled={!file || busy}>
            {busy ? 'Reading plan…' : detect ? 'Import & detect walls' : 'Import floor plan'}
            {!busy && <Check size={15} />}
          </button>
        </footer>
      </section>
    </div>
  );
}
