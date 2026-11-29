import {
  Copy,
  Eye,
  EyeOff,
  Lock,
  Plus,
  Trash2,
  Unlock,
} from 'lucide-react';
import { createEntityFromArchetype, type EntityArchetypeId } from '../engine2d/templates';
import type { Entity2D, Scene2D } from '../types/engine2d';
import { PWAInstallButton } from './PWAControls';

interface HierarchyPanelProps {
  scenes: Scene2D[];
  activeSceneIndex: number;
  selectedEntityId: string | null;
  isPlaying: boolean;
  onSelectScene: (index: number) => void;
  onAddScene: () => void;
  onDeleteScene: (index: number) => void;
  onSelectEntity: (id: string | null) => void;
  onAddEntity: (entity: Entity2D) => void;
  onToggleVisibility: (id: string) => void;
  onToggleLock: (id: string) => void;
  onDuplicateEntity: (id: string) => void;
  onDeleteEntity: (id: string) => void;
}

const ARCHETYPES: Array<{ id: EntityArchetypeId; label: string; dotColor: string }> = [
  { id: 'player', label: 'Joueur', dotColor: '#38BDF8' },
  { id: 'platform', label: 'Plateforme', dotColor: '#475569' },
  { id: 'moving_platform', label: 'Mobile', dotColor: '#0EA5E9' },
  { id: 'coin', label: 'Cristal', dotColor: '#F59E0B' },
  { id: 'enemy', label: 'Ennemi', dotColor: '#F43F5E' },
  { id: 'spring', label: 'Ressort', dotColor: '#10B981' },
  { id: 'spike', label: 'Piques', dotColor: '#EF4444' },
  { id: 'turret', label: 'Tourelle', dotColor: '#94A3B8' },
  { id: 'portal', label: 'Portail', dotColor: '#10B981' },
  { id: 'dynamic_ball', label: 'Bille', dotColor: '#E2E8F0' },
];

export function HierarchyPanel({
  scenes,
  activeSceneIndex,
  selectedEntityId,
  isPlaying,
  onSelectScene,
  onAddScene,
  onDeleteScene,
  onSelectEntity,
  onAddEntity,
  onToggleVisibility,
  onToggleLock,
  onDuplicateEntity,
  onDeleteEntity,
}: HierarchyPanelProps) {
  const activeScene = scenes[activeSceneIndex] ?? scenes[0];

  const handleSpawn = (archetype: EntityArchetypeId) => {
    const cx = Math.round(activeScene.worldWidth / 2 - 24 + (Math.random() - 0.5) * 80);
    const cy = Math.round(activeScene.worldHeight / 2 - 24 + (Math.random() - 0.5) * 60);
    onAddEntity(createEntityFromArchetype(archetype, cx, cy));
  };

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-white/8 bg-[#121620] select-none">
      {/* Scenes section */}
      <div className="border-b border-white/8 p-3">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-xs font-semibold text-slate-300">Scènes</h2>
          <button
            type="button"
            disabled={isPlaying}
            onClick={onAddScene}
            title="Ajouter une scène"
            className="flex h-6 w-6 items-center justify-center rounded text-slate-400 transition-colors hover:bg-white/8 hover:text-white disabled:opacity-40 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="space-y-1">
          {scenes.map((sc, idx) => {
            const active = idx === activeSceneIndex;
            return (
              <div
                key={sc.id}
                className={`group flex items-center justify-between rounded-md px-2.5 py-1.5 text-xs transition-colors ${
                  active
                    ? 'bg-sky-500/15 text-sky-300 font-medium'
                    : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                }`}
              >
                <button
                  type="button"
                  disabled={isPlaying}
                  onClick={() => onSelectScene(idx)}
                  className="flex-1 truncate text-left cursor-pointer disabled:cursor-default"
                >
                  {sc.name}
                </button>
                {scenes.length > 1 && !isPlaying && (
                  <button
                    type="button"
                    onClick={() => onDeleteScene(idx)}
                    title="Supprimer la scène"
                    className="ml-1 opacity-0 transition-opacity group-hover:opacity-100 text-slate-500 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Quick Add Palette */}
      <div className="border-b border-white/8 p-3">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-xs font-semibold text-slate-300">Ajouter un objet</h2>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {ARCHETYPES.map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={isPlaying}
              onClick={() => handleSpawn(item.id)}
              className="flex items-center gap-2 rounded-md border border-white/6 bg-white/3 px-2 py-1.5 text-xs text-slate-300 transition-colors hover:border-sky-400/40 hover:bg-sky-500/10 hover:text-white disabled:opacity-40 whitespace-nowrap cursor-pointer"
            >
              <span
                className="h-2 w-2 shrink-0 rounded-sm"
                style={{ backgroundColor: item.dotColor }}
              />
              <span className="truncate">{item.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Entity Hierarchy List */}
      <div className="flex min-h-0 flex-1 flex-col p-3">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-xs font-semibold text-slate-300">
            Entités ({activeScene.entities.length})
          </h2>
        </div>

        <div className="studio-scroll flex-1 space-y-0.5 overflow-y-auto pr-1">
          {activeScene.entities.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              Aucune entité dans cette scène.
              <br />
              Ajoutez un objet ci-dessus.
            </div>
          ) : (
            [...activeScene.entities]
              .sort((a, b) => b.zIndex - a.zIndex)
              .map((ent) => {
                const selected = ent.id === selectedEntityId;
                return (
                  <div
                    key={ent.id}
                    className={`group flex items-center justify-between rounded-md px-2 py-1.5 text-xs transition-colors ${
                      selected
                        ? 'bg-sky-500/15 text-white'
                        : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectEntity(ent.id)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                    >
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-sm border border-white/20"
                        style={{ backgroundColor: ent.color }}
                      />
                      <span className="truncate">{ent.name}</span>
                    </button>

                    {!isPlaying && (
                      <div className="flex items-center gap-0.5 opacity-60 group-hover:opacity-100">
                        <button
                          type="button"
                          onClick={() => onToggleVisibility(ent.id)}
                          title={ent.visible ? 'Masquer' : 'Afficher'}
                          className="rounded p-1 hover:bg-white/10 hover:text-white cursor-pointer"
                        >
                          {ent.visible ? (
                            <Eye className="h-3 w-3" />
                          ) : (
                            <EyeOff className="h-3 w-3 text-slate-600" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleLock(ent.id)}
                          title={ent.locked ? 'Déverrouiller' : 'Verrouiller'}
                          className="rounded p-1 hover:bg-white/10 hover:text-white cursor-pointer"
                        >
                          {ent.locked ? (
                            <Lock className="h-3 w-3 text-amber-400" />
                          ) : (
                            <Unlock className="h-3 w-3" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicateEntity(ent.id)}
                          title="Dupliquer"
                          className="rounded p-1 hover:bg-white/10 hover:text-white cursor-pointer"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteEntity(ent.id)}
                          title="Supprimer"
                          className="rounded p-1 hover:bg-rose-500/20 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
          )}
        </div>
      </div>

      <div className="border-t border-white/8 p-3 empty:hidden">
        <PWAInstallButton variant="compact" />
      </div>
    </aside>
  );
}
