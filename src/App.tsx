import { useCallback, useEffect, useState } from 'react';
import { Check, Download } from 'lucide-react';
import { ExportModal } from './components/ExportModal';
import { HierarchyPanel } from './components/HierarchyPanel';
import { InspectorPanel } from './components/InspectorPanel';
import { OfflineIndicator } from './components/PWAControls';
import { Viewport2D } from './components/Viewport2D';
import { GAME_TEMPLATES, createBlankScene } from './engine2d/templates';
import type {
  EngineHUDState,
  Entity2D,
  GameProject,
  PlayStatus,
  Scene2D,
  StudioTab,
} from './types/engine2d';

const STORAGE_KEY = 'forge2d_project_v1';

function loadInitialProject(): GameProject {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as GameProject;
      if (parsed && Array.isArray(parsed.scenes) && parsed.scenes.length > 0) {
        return parsed;
      }
    }
  } catch {
    // fallback to default template
  }
  return GAME_TEMPLATES[0].build();
}

export default function App() {
  const [project, setProject] = useState<GameProject>(loadInitialProject);
  const [history, setHistory] = useState<GameProject[]>([]);
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(
    () => loadInitialProject().scenes[0]?.entities[0]?.id ?? null
  );
  const [activeTab, setActiveTab] = useState<StudioTab>('entities');
  const [playStatus, setPlayStatus] = useState<PlayStatus>('EDITING');
  const [exportOpen, setExportOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [hud, setHud] = useState<EngineHUDState | null>(null);

  const activeScene =
    project.scenes[project.activeSceneIndex] ?? project.scenes[0];
  const selectedEntity =
    activeScene.entities.find((e) => e.id === selectedEntityId) ?? null;

  // Persist edits automatically to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
    } catch {
      // ignore quota errors
    }
  }, [project]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2800);
  }, []);

  const commitProject = useCallback(
    (updater: (prev: GameProject) => GameProject, recordHistory = true) => {
      setProject((prev) => {
        if (recordHistory) {
          setHistory((h) => [...h.slice(-24), prev]);
        }
        return updater(prev);
      });
    },
    []
  );

  const handleUpdateProject = useCallback(
    (patch: Partial<GameProject>) => {
      commitProject((prev) => ({ ...prev, ...patch }));
    },
    [commitProject]
  );

  const handleUpdateScene = useCallback(
    (patch: Partial<Scene2D>) => {
      commitProject((prev) => ({
        ...prev,
        scenes: prev.scenes.map((sc, idx) =>
          idx === prev.activeSceneIndex ? { ...sc, ...patch } : sc
        ),
      }));
    },
    [commitProject]
  );

  const handleUpdateEntity = useCallback(
    (id: string, patch: Partial<Entity2D>) => {
      setProject((prev) => ({
        ...prev,
        scenes: prev.scenes.map((sc, idx) =>
          idx === prev.activeSceneIndex
            ? {
                ...sc,
                entities: sc.entities.map((ent) =>
                  ent.id === id ? { ...ent, ...patch } : ent
                ),
              }
            : sc
        ),
      }));
    },
    []
  );

  const handleAddEntity = useCallback(
    (entity: Entity2D) => {
      commitProject((prev) => ({
        ...prev,
        scenes: prev.scenes.map((sc, idx) =>
          idx === prev.activeSceneIndex
            ? { ...sc, entities: [...sc.entities, entity] }
            : sc
        ),
      }));
      setSelectedEntityId(entity.id);
    },
    [commitProject]
  );

  const handleDeleteEntity = useCallback(
    (id: string) => {
      commitProject((prev) => ({
        ...prev,
        scenes: prev.scenes.map((sc, idx) =>
          idx === prev.activeSceneIndex
            ? { ...sc, entities: sc.entities.filter((e) => e.id !== id) }
            : sc
        ),
      }));
      setSelectedEntityId((curr) => (curr === id ? null : curr));
    },
    [commitProject]
  );

  const handleDuplicateEntity = useCallback(
    (id: string) => {
      const source = activeScene.entities.find((e) => e.id === id);
      if (!source) return;
      const clone: Entity2D = {
        ...source,
        behaviorConfig: { ...source.behaviorConfig },
        id: `ent_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
        name: `${source.name} (copie)`,
        x: source.x + 24,
        y: source.y + 24,
      };
      handleAddEntity(clone);
    },
    [activeScene.entities, handleAddEntity]
  );

  const handleToggleVisibility = useCallback(
    (id: string) => {
      const target = activeScene.entities.find((e) => e.id === id);
      if (target) handleUpdateEntity(id, { visible: !target.visible });
    },
    [activeScene.entities, handleUpdateEntity]
  );

  const handleToggleLock = useCallback(
    (id: string) => {
      const target = activeScene.entities.find((e) => e.id === id);
      if (target) handleUpdateEntity(id, { locked: !target.locked });
    },
    [activeScene.entities, handleUpdateEntity]
  );

  const handleSelectScene = (index: number) => {
    setProject((prev) => ({ ...prev, activeSceneIndex: index }));
    const nextScene = project.scenes[index];
    setSelectedEntityId(nextScene?.entities[0]?.id ?? null);
  };

  const handleAddScene = () => {
    const newScene = createBlankScene(project.scenes.length + 1);
    commitProject((prev) => ({
      ...prev,
      activeSceneIndex: prev.scenes.length,
      scenes: [...prev.scenes, newScene],
    }));
    setSelectedEntityId(newScene.entities[1]?.id ?? null);
    showToast(`Scène « ${newScene.name} » créée`);
  };

  const handleDeleteScene = (index: number) => {
    if (project.scenes.length <= 1) return;
    commitProject((prev) => {
      const nextScenes = prev.scenes.filter((_, i) => i !== index);
      const nextIndex = Math.min(prev.activeSceneIndex, nextScenes.length - 1);
      return {
        ...prev,
        activeSceneIndex: nextIndex,
        scenes: nextScenes,
      };
    });
    setSelectedEntityId(null);
  };

  const handleLoadTemplate = (templateId: string) => {
    const tpl = GAME_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    const built = tpl.build();
    commitProject(() => built);
    setSelectedEntityId(built.scenes[0]?.entities[0]?.id ?? null);
    showToast(`Modèle « ${tpl.title} » chargé`);
  };

  // Global keyboard shortcuts for Editor (Undo, Duplicate, Delete)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (playStatus !== 'EDITING') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        setHistory((h) => {
          if (h.length === 0) return h;
          const prev = h[h.length - 1];
          setProject(prev);
          return h.slice(0, -1);
        });
      } else if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === 'd' &&
        selectedEntityId
      ) {
        e.preventDefault();
        handleDuplicateEntity(selectedEntityId);
      } else if (
        (e.key === 'Delete' || e.key === 'Backspace') &&
        selectedEntityId
      ) {
        e.preventDefault();
        handleDeleteEntity(selectedEntityId);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    playStatus,
    selectedEntityId,
    handleDuplicateEntity,
    handleDeleteEntity,
  ]);

  const isPlaying = playStatus !== 'EDITING';

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#0D1017] text-[#E2E8F0]">
      {/* Strict 3-Zone Top Bar */}
      <header className="z-30 flex h-14 shrink-0 items-center justify-between gap-8 border-b border-white/8 bg-[#0D1017] px-6">
        {/* Zone 1: Single-element Brand Wordmark */}
        <a
          href="#top"
          onClick={(e) => e.preventDefault()}
          className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          Forge 2D
        </a>

        {/* Zone 2: 4 Single-line Navigation Links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-400">
          {(
            [
              ['scene', 'Scène'],
              ['entities', 'Entités'],
              ['physics', 'Physique'],
              ['script', 'Script'],
            ] as Array<[StudioTab, string]>
          ).map(([tabId, label]) => (
            <button
              key={tabId}
              type="button"
              onClick={() => setActiveTab(tabId)}
              className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === tabId
                  ? 'text-white underline decoration-sky-400 underline-offset-8'
                  : 'hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        {/* Zone 3: 1 Primary CTA */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => setExportOpen(true)}
            className="flex items-center gap-2 rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-400 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Exporter le jeu</span>
          </button>
        </div>
      </header>

      {/* Main 3-Column Studio Workspace */}
      <main className="relative flex min-h-0 flex-1 overflow-hidden">
        <HierarchyPanel
          scenes={project.scenes}
          activeSceneIndex={project.activeSceneIndex}
          selectedEntityId={selectedEntityId}
          isPlaying={isPlaying}
          onSelectScene={handleSelectScene}
          onAddScene={handleAddScene}
          onDeleteScene={handleDeleteScene}
          onSelectEntity={setSelectedEntityId}
          onAddEntity={handleAddEntity}
          onToggleVisibility={handleToggleVisibility}
          onToggleLock={handleToggleLock}
          onDuplicateEntity={handleDuplicateEntity}
          onDeleteEntity={handleDeleteEntity}
        />

        <Viewport2D
          project={project}
          selectedEntityId={selectedEntityId}
          playStatus={playStatus}
          onPlayStatusChange={setPlayStatus}
          onSelectEntity={setSelectedEntityId}
          onUpdateEntity={handleUpdateEntity}
          onAddEntity={handleAddEntity}
          onHudUpdate={setHud}
        />

        <InspectorPanel
          activeTab={activeTab}
          onTabChange={setActiveTab}
          project={project}
          activeScene={activeScene}
          selectedEntity={selectedEntity}
          isPlaying={isPlaying}
          scriptError={hud?.scriptError ?? null}
          onUpdateProject={handleUpdateProject}
          onUpdateScene={handleUpdateScene}
          onUpdateEntity={handleUpdateEntity}
          onDeleteEntity={handleDeleteEntity}
          onLoadTemplate={handleLoadTemplate}
        />

        {/* Subtle Toast Notification */}
        {toast && (
          <div className="pointer-events-none absolute right-84 top-14 z-40 flex items-center gap-2 rounded-lg border border-white/12 bg-[#141923] px-3.5 py-2 text-xs font-medium text-slate-100 shadow-lg">
            <Check className="h-3.5 w-3.5 text-emerald-400" />
            <span>{toast}</span>
          </div>
        )}
      </main>

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        project={project}
        onImportProject={(imported) => {
          commitProject(() => imported);
          setSelectedEntityId(imported.scenes[0]?.entities[0]?.id ?? null);
        }}
        onNotify={showToast}
      />

      <OfflineIndicator />
    </div>
  );
}
