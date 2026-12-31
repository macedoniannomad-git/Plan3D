import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Box,
  Calculator,
  CircleCheck,
  Download,
  FilePlus2,
  FolderOpen,
  Info,
  LayoutGrid,
  Redo2,
  Save,
  Undo2,
  Upload,
} from 'lucide-react';
import type { Project, Selection, ToastMessage, ToolKey, ViewKey } from './types';
import { buildDemoProject } from './data/demo';
import { createFurnitureItem } from './data/catalog';
import { formatDateStamp } from './lib/format';
import {
  createEmptyProject,
  downloadText,
  loadStoredProject,
  parseDesignFile,
  saveStoredProject,
  serializeDesign,
} from './lib/storage';
import { boundsOf } from './lib/geometry';
import {
  buildPdfFromJpegPages,
  capturePlanSvg,
  composeReportPages,
  downloadBlob,
} from './lib/exportPdf';
import { detectRawRooms, reconcileRooms } from './lib/rooms';
import { PlanSidebar } from './components/PlanSidebar';
import { Plan2D } from './components/Plan2D';
import { Inspector } from './components/Inspector';
import { Scene3D, type CameraPreset } from './components/Scene3D';
import { ThreeInfoPanel, ThreeSidebar } from './components/ThreePanels';
import { FlooringView } from './components/FlooringView';
import { ImportModal } from './components/ImportModal';

const VIEW_TABS: { id: ViewKey; label: string; shortLabel: string; icon: React.ReactNode }[] = [
  { id: 'plan', label: 'Plan', shortLabel: 'Plan', icon: <LayoutGrid size={15} /> },
  { id: '3d', label: '3D View', shortLabel: '3D', icon: <Box size={15} /> },
  { id: 'flooring', label: 'Flooring Takeoff', shortLabel: 'Takeoff', icon: <Calculator size={15} /> },
];

function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg viewBox="0 0 32 32" width="24" height="24">
        <path d="M6 27V12.5L16 6l10 6.5V27" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinejoin="round" strokeLinecap="round" />
        <path d="M12 27v-8h8v8" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinejoin="round" />
        <path d="M6 19.5h6M20 19.5h6" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
        <circle cx="16" cy="13.5" r="1.8" fill="currentColor" />
      </svg>
    </span>
  );
}

export default function App() {
  const [project, setProject] = useState<Project>(() => loadStoredProject() ?? buildDemoProject());
  const [view, setView] = useState<ViewKey>('plan');
  const [tool, setTool] = useState<ToolKey>('select');
  const [selected, setSelected] = useState<Selection | null>(null);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('orbit');
  const [cameraNonce, setCameraNonce] = useState(0);
  const [fitNonce, setFitNonce] = useState(0);
  const [importOpen, setImportOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const toastSequence = useRef(0);
  const projectRef = useRef(project);
  projectRef.current = project;
  const historyRef = useRef<{ stack: Project[]; index: number } | null>(null);
  if (!historyRef.current) historyRef.current = { stack: [project], index: 0 };
  const historyTimer = useRef<number | null>(null);
  const [, setHistoryVersion] = useState(0);

  const notify = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    toastSequence.current += 1;
    setToast({ id: toastSequence.current, text, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Keep the working copy in the browser. Files are the real backup.
  useEffect(() => {
    const timer = window.setTimeout(() => saveStoredProject(project), 280);
    return () => window.clearTimeout(timer);
  }, [project]);

  const updateProject = useCallback((updater: (project: Project) => Project) => {
    setProject((prev) => {
      const next = updater(prev);
      if (next === prev) return prev;
      if (next.walls !== prev.walls) {
        const rooms = reconcileRooms(prev.rooms, detectRawRooms(next.walls));
        return { ...next, rooms };
      }
      return next;
    });
  }, []);

  const commitHistory = useCallback((snapshot: Project) => {
    const history = historyRef.current!;
    if (history.stack[history.index] === snapshot) return;
    const stack = history.stack.slice(0, history.index + 1);
    stack.push(snapshot);
    if (stack.length > 60) stack.shift();
    history.stack = stack;
    history.index = stack.length - 1;
    setHistoryVersion((v) => v + 1);
  }, []);

  // Record a history step after a short pause. A drag or a burst of typing
  // becomes one undo step instead of many tiny ones.
  useEffect(() => {
    const timer = window.setTimeout(() => commitHistory(project), 420);
    return () => window.clearTimeout(timer);
  }, [project, commitHistory]);

  const stopHistoryTimer = () => {
    if (historyTimer.current !== null) {
      window.clearTimeout(historyTimer.current);
      historyTimer.current = null;
    }
  };

  const undo = useCallback(() => {
    stopHistoryTimer();
    const history = historyRef.current!;
    const current = projectRef.current;
    if (history.stack[history.index] !== current) {
      const stack = history.stack.slice(0, history.index + 1);
      stack.push(current);
      history.stack = stack;
      history.index = stack.length - 1;
    }
    if (history.index <= 0) {
      setHistoryVersion((v) => v + 1);
      return;
    }
    history.index -= 1;
    setProject(history.stack[history.index]);
    setSelected(null);
    setHistoryVersion((v) => v + 1);
  }, []);

  const redo = useCallback(() => {
    stopHistoryTimer();
    const history = historyRef.current!;
    if (history.index >= history.stack.length - 1) return;
    history.index += 1;
    setProject(history.stack[history.index]);
    setSelected(null);
    setHistoryVersion((v) => v + 1);
  }, []);

  const history = historyRef.current!;
  const canUndo = history.index > 0 || history.stack[history.index] !== project;
  const canRedo = history.index < history.stack.length - 1;

  const replaceProject = useCallback(
    (next: Project, message?: string, tone: ToastMessage['tone'] = 'success') => {
      stopHistoryTimer();
      historyRef.current = { stack: [next], index: 0 };
      setHistoryVersion((v) => v + 1);
      setProject(next);
      setSelected(null);
      setTool('select');
      setView('plan');
      setCameraPreset('orbit');
      setCameraNonce((n) => n + 1);
      setFitNonce((n) => n + 1);
      if (message) notify(message, tone);
    },
    [notify],
  );

  const changeView = useCallback((next: ViewKey) => {
    setView(next);
    if (next === 'plan') {
      setTool('select');
    } else {
      setTool((current) => (current === 'select' || current === 'pan' ? current : 'select'));
    }
  }, []);

  const selectTool = useCallback((next: ToolKey) => {
    setTool(next);
    setSelected(null);
  }, []);

  const deleteSelected = useCallback(() => {
    if (!selected || importOpen) return;
    if (selected.kind === 'room') return;
    const target = selected;
    updateProject((prev) => {
      if (target.kind === 'wall') {
        return {
          ...prev,
          walls: prev.walls.filter((w) => w.id !== target.id),
          openings: prev.openings.filter((o) => o.wallId !== target.id),
        };
      }
      if (target.kind === 'opening') {
        return { ...prev, openings: prev.openings.filter((o) => o.id !== target.id) };
      }
      if (target.kind === 'furniture') {
        return { ...prev, furniture: prev.furniture.filter((f) => f.id !== target.id) };
      }
      return prev;
    });
    setSelected(null);
  }, [selected, importOpen, updateProject]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (importOpen) return;
      const target = event.target;
      const typing =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        (target instanceof HTMLElement && target.isContentEditable);
      if (typing) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        redo();
        return;
      }
      if (event.key === 'Delete' || event.key === 'Backspace') {
        if (selected) {
          event.preventDefault();
          deleteSelected();
        }
      } else if (event.key === 'Escape') {
        setTool('select');
        setSelected(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selected, deleteSelected, importOpen, undo, redo]);

  const addFurniture = useCallback(
    (catalogId: string) => {
      const room =
        (selected?.kind === 'room' ? project.rooms.find((r) => r.id === selected.id) : undefined) ??
        [...project.rooms].sort((a, b) => b.areaM2 - a.areaM2)[0];
      let x = 500;
      let y = 400;
      if (room) {
        x = room.centroid.x;
        y = room.centroid.y;
      } else if (project.walls.length > 0) {
        const b = boundsOf(project.walls.flatMap((w) => [{ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }]));
        x = (b.minX + b.maxX) / 2;
        y = (b.minY + b.maxY) / 2;
      }
      // Nudge the new item off an existing item so it stays easy to grab.
      const taken = (px: number, py: number) => project.furniture.some((f) => Math.hypot(f.x - px, f.y - py) < 50);
      let attempts = 0;
      while (taken(x, y) && attempts < 16) {
        attempts += 1;
        x += 38 * Math.cos(attempts * 1.35);
        y += 38 * Math.sin(attempts * 1.35);
      }
      const item = createFurnitureItem(catalogId, Math.round(x / 5) * 5, Math.round(y / 5) * 5, 0);
      updateProject((prev) => ({ ...prev, furniture: [...prev.furniture, item] }));
      setSelected({ kind: 'furniture', id: item.id });
      setTool('select');
      if (view !== 'plan') setView('plan');
    },
    [project, selected, updateProject, view],
  );

  const saveDesign = useCallback(() => {
    const slug =
      project.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'remodel';
    downloadText(`${slug}-${formatDateStamp()}.plan3d.json`, serializeDesign(project));
    notify('Design file saved. Keep it as a backup or send it to your contractor.', 'success');
  }, [project, notify]);

  const exportPdf = useCallback(async () => {
    if (exporting) return;
    setExporting(true);
    setSelected(null);
    const prevView = view;
    const prevPreset = cameraPreset;
    const delay = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));
    try {
      if (view !== 'plan') {
        setView('plan');
        await delay(650);
      }
      setFitNonce((n) => n + 1);
      await delay(240);
      const svg = document.querySelector<SVGSVGElement>('svg.plan-svg');
      if (!svg) throw new Error('The 2D plan is not ready yet. Try again.');
      const planOnly = await capturePlanSvg(svg, false);
      const planWithFurniture = await capturePlanSvg(svg, true);

      setView('3d');
      await delay(1600);
      const presets: CameraPreset[] = ['orbit', 'top', 'front', 'corner'];
      const shots: Record<string, string> = {};
      for (const preset of presets) {
        setCameraPreset(preset);
        setCameraNonce((n) => n + 1);
        // The orbit controls damp the camera move, so give the view time to settle.
        await delay(1500);
        await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
        const canvas = document.querySelector<HTMLCanvasElement>('.scene-shell canvas');
        if (!canvas) throw new Error('The 3D view is not ready yet. Try again.');
        shots[preset] = canvas.toDataURL('image/jpeg', 0.93);
      }

      const pages = await composeReportPages(
        {
          planOnly,
          planWithFurniture,
          orbit: shots.orbit,
          top: shots.top,
          front: shots.front,
          corner: shots.corner,
        },
        { projectName: project.name, address: project.address, north: project.north },
      );
      const slug =
        project.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '') || 'remodel';
      downloadBlob(buildPdfFromJpegPages(pages), `${slug}-${formatDateStamp()}.pdf`);
      notify('PDF report exported with the plan and four 3D views.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'The PDF report could not be made.', 'warn');
    } finally {
      setExporting(false);
      setView(prevView);
      setCameraPreset(prevPreset);
      setCameraNonce((n) => n + 1);
    }
  }, [exporting, view, cameraPreset, project, notify]);

  const openDesignFile = useCallback(
    async (file: File | undefined | null) => {
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = parseDesignFile(text);
        if (!parsed) {
          notify('That file is not a valid Plan3D design file.', 'warn');
          return;
        }
        replaceProject(parsed, 'Design file opened.');
      } catch {
        notify('The design file could not be read.', 'warn');
      }
    },
    [replaceProject, notify],
  );

  const loadDemo = useCallback(() => {
    replaceProject(buildDemoProject(), 'Sample remodel loaded. Try dragging a wall or adding a door.');
  }, [replaceProject]);

  const startBlank = useCallback(() => {
    replaceProject(createEmptyProject(), 'Blank plan ready. Add walls or import a floor plan image.');
  }, [replaceProject]);

  const newProject = useCallback(() => {
    replaceProject(createEmptyProject(), 'New project started. Choose a floor plan or draw walls.');
    setImportOpen(true);
  }, [replaceProject]);

  const choosePreset = useCallback((preset: CameraPreset) => {
    setCameraPreset(preset);
    setCameraNonce((n) => n + 1);
  }, []);

  const exitWalk = useCallback(() => choosePreset('orbit'), [choosePreset]);

  const toastIcon = toast?.tone === 'success' ? <CircleCheck size={16} /> : <Info size={16} />;

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <BrandMark />
          <div className="brand-copy">
            <span className="brand-name">Plan3D</span>
            <span className="brand-sub">Remodel Studio</span>
          </div>
        </div>

        <div className="topbar-project">
          <label htmlFor="project-name-top">Project</label>
          <input
            id="project-name-top"
            type="text"
            value={project.name}
            maxLength={100}
            onChange={(event) => updateProject((prev) => ({ ...prev, name: event.target.value }))}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur();
            }}
            aria-label="Project name"
            title="Click to rename the project"
          />
        </div>

        <nav className="view-tabs" aria-label="Workspace views">
          {VIEW_TABS.map((tab, index) => (
            <button
              key={tab.id}
              type="button"
              className={`view-tab ${view === tab.id ? 'is-active' : ''}`}
              onClick={() => changeView(tab.id)}
              aria-current={view === tab.id ? 'page' : undefined}
            >
              {tab.icon}
              <span className="view-tab-label">{tab.label}</span>
              <span className="view-tab-short">{tab.shortLabel}</span>
              <span className="view-tab-step">{index + 1}</span>
            </button>
          ))}
        </nav>

        <div className="topbar-actions">
          <button
            type="button"
            className="btn topbar-btn topbar-icon-btn"
            onClick={undo}
            disabled={!canUndo}
            title="Undo last change (Ctrl+Z)"
            aria-label="Undo"
          >
            <Undo2 size={15} />
          </button>
          <button
            type="button"
            className="btn topbar-btn topbar-icon-btn"
            onClick={redo}
            disabled={!canRedo}
            title="Redo change (Ctrl+Y)"
            aria-label="Redo"
          >
            <Redo2 size={15} />
          </button>
          <button type="button" className="btn topbar-btn" onClick={newProject} title="Start a new project and clear the plan" aria-label="New project">
            <FilePlus2 size={15} />
            <span className="btn-label">New</span>
          </button>
          <button type="button" className="btn topbar-btn" onClick={() => setImportOpen(true)} title="Import a floor plan image" aria-label="Import floor plan">
            <Upload size={15} />
            <span className="btn-label">Import</span>
          </button>
          <button
            type="button"
            className="btn topbar-btn"
            onClick={() => void exportPdf()}
            disabled={exporting}
            title="Export a PDF report with the plan and 3D views"
            aria-label="Export PDF report"
          >
            <Download size={15} />
            <span className="btn-label">{exporting ? 'Exporting…' : 'PDF'}</span>
          </button>
          <button type="button" className="btn topbar-btn" onClick={saveDesign} title="Save the design as a file" aria-label="Save design">
            <Save size={15} />
            <span className="btn-label">Save</span>
          </button>
          <label className="btn topbar-btn" htmlFor="design-file-input" title="Open a saved design file" aria-label="Open design">
            <FolderOpen size={15} />
            <span className="btn-label">Open</span>
          </label>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.plan3d.json,application/json"
            hidden
            id="design-file-input"
            onChange={(event) => {
              void openDesignFile(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
        </div>
      </header>

      {view === 'plan' && (
        <main className="workbench plan-layout">
          <PlanSidebar
            project={project}
            tool={tool}
            onTool={selectTool}
            onOpenImport={() => setImportOpen(true)}
            onAddFurniture={addFurniture}
            onProjectChange={updateProject}
          />
          <section className="plan-panel" aria-label="2D floor plan editor">
            <Plan2D
              project={project}
              tool={tool}
              setTool={setTool}
              selected={selected}
              setSelected={setSelected}
              onProjectChange={updateProject}
              fitNonce={fitNonce}
            />
          </section>
          <Inspector
            project={project}
            selected={selected}
            tool={tool}
            onProjectChange={updateProject}
            onSelect={setSelected}
            onOpenFlooring={() => changeView('flooring')}
            onOpen3D={() => changeView('3d')}
          />
        </main>
      )}

      {view === '3d' && (
        <main className="workbench view3d-layout">
          <ThreeSidebar preset={cameraPreset} onPreset={choosePreset} onOpenPlan={() => changeView('plan')} />
          <section className="scene-column" aria-label="3D view">
            <Scene3D
              project={project}
              cameraPreset={cameraPreset}
              cameraNonce={cameraNonce}
              onExitWalk={exitWalk}
            />
          </section>
          <ThreeInfoPanel
            project={project}
            onOpenFlooring={() => changeView('flooring')}
            onOpenPlan={() => changeView('plan')}
          />
        </main>
      )}

      {view === 'flooring' && (
        <main className="workbench-flooring">
          <FlooringView
            project={project}
            onProjectChange={updateProject}
            onNotify={notify}
            onGoToPlan={() => changeView('plan')}
            onGoTo3D={() => changeView('3d')}
          />
        </main>
      )}

      {exporting && (
        <div className="export-overlay" role="status" aria-live="polite">
          <div className="export-card">
            <span className="export-spinner" aria-hidden="true" />
            <strong>Preparing PDF report…</strong>
            <span>Rendering the plan and four 3D views. This takes a few seconds.</span>
          </div>
        </div>
      )}

      {toast && (
        <div className={`toast ${toast.tone ?? 'info'}`} role="status" aria-live="polite">
          {toastIcon}
          <span>{toast.text}</span>
        </div>
      )}

      <ImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onLoadProject={(next, message) => replaceProject(next, message)}
        onLoadDemo={loadDemo}
        onStartBlank={startBlank}
      />
    </div>
  );
}
