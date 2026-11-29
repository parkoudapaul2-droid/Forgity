import { useEffect, useState } from 'react';
import { Code2, ImagePlus, Play, RotateCcw, Trash2 } from 'lucide-react';
import { GAME_TEMPLATES } from '../engine2d/templates';
import type {
  BehaviorType,
  BodyType,
  Entity2D,
  GameProject,
  Scene2D,
  SpriteShape,
  StudioTab,
} from '../types/engine2d';

interface InspectorPanelProps {
  activeTab: StudioTab;
  onTabChange: (tab: StudioTab) => void;
  project: GameProject;
  activeScene: Scene2D;
  selectedEntity: Entity2D | null;
  isPlaying: boolean;
  scriptError: string | null;
  onUpdateProject: (patch: Partial<GameProject>) => void;
  onUpdateScene: (patch: Partial<Scene2D>) => void;
  onUpdateEntity: (id: string, patch: Partial<Entity2D>) => void;
  onDeleteEntity: (id: string) => void;
  onLoadTemplate: (templateId: string) => void;
}

const SHAPE_OPTIONS: Array<{ value: SpriteShape; label: string }> = [
  { value: 'rectangle', label: 'Rectangle' },
  { value: 'capsule', label: 'Capsule' },
  { value: 'circle', label: 'Cercle' },
  { value: 'diamond', label: 'Losange' },
  { value: 'triangle', label: 'Triangle' },
  { value: 'star', label: 'Étoile' },
  { value: 'player_bot', label: 'Personnage' },
  { value: 'spaceship', label: 'Vaisseau' },
  { value: 'enemy_slime', label: 'Sentinelle' },
  { value: 'gem', label: 'Cristal' },
  { value: 'coin', label: 'Pièce' },
  { value: 'spring', label: 'Ressort' },
  { value: 'spike', label: 'Piques' },
  { value: 'portal', label: 'Portail' },
  { value: 'turret', label: 'Tourelle' },
  { value: 'crate', label: 'Caisse' },
  { value: 'brick', label: 'Brique' },
  { value: 'text', label: 'Texte' },
];

const BEHAVIOR_OPTIONS: Array<{ value: BehaviorType; label: string }> = [
  { value: 'none', label: 'Aucun (statique / décor)' },
  { value: 'player_platformer', label: 'Joueur Plateforme' },
  { value: 'player_topdown', label: 'Joueur Vue Dessus' },
  { value: 'patrol_horizontal', label: 'Patrouille Horizontale' },
  { value: 'patrol_vertical', label: 'Patrouille Verticale' },
  { value: 'collectible', label: 'Collectible (+Points)' },
  { value: 'bounce_pad', label: 'Ressort Propulseur' },
  { value: 'hazard', label: 'Danger / Piège' },
  { value: 'turret', label: 'Tourelle Automatique' },
  { value: 'breakable_brick', label: 'Brique Cassable' },
  { value: 'goal', label: 'Portail Victoire / Niveau' },
];

const BODY_TYPES: Array<{ value: BodyType; label: string }> = [
  { value: 'static', label: 'Statique' },
  { value: 'dynamic', label: 'Dynamique' },
  { value: 'kinematic', label: 'Cinématique' },
  { value: 'trigger', label: 'Déclencheur' },
];

const SCRIPT_SNIPPETS: Array<{ label: string; code: string }> = [
  {
    label: 'Rotation continue',
    code: 'entity.rotation += 2.4 * dt;',
  },
  {
    label: 'Flottement doux',
    code: 'entity.y = entity.spawnY + Math.sin(api.time * 3) * 14;',
  },
  {
    label: 'Suivre le joueur',
    code: `const pl = api.findPlayer();
if (pl) {
  const dx = pl.x - entity.x;
  const dy = pl.y - entity.y;
  const dist = Math.hypot(dx, dy) || 1;
  entity.x += (dx / dist) * 85 * dt;
  entity.y += (dy / dist) * 85 * dt;
}`,
  },
  {
    label: 'Saut automatique',
    code: `if (entity.isGrounded) {
  entity.vy = -480;
  api.spawnParticles(entity.x + entity.width/2, entity.y + entity.height, '#38BDF8', 6);
}`,
  },
];

export function InspectorPanel({
  activeTab,
  onTabChange,
  project,
  activeScene,
  selectedEntity,
  isPlaying,
  scriptError,
  onUpdateProject,
  onUpdateScene,
  onUpdateEntity,
  onDeleteEntity,
  onLoadTemplate,
}: InspectorPanelProps) {
  const [draftScript, setDraftScript] = useState(selectedEntity?.script ?? '');

  useEffect(() => {
    setDraftScript(selectedEntity?.script ?? '');
  }, [selectedEntity?.id, selectedEntity?.script]);

  const handleImageUpload = (file: File | undefined) => {
    if (!file || !selectedEntity) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdateEntity(selectedEntity.id, { imageDataUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <aside className="flex h-full w-80 shrink-0 flex-col border-l border-white/8 bg-[#121620]">
      {/* Segmented Inspector Sub-tabs */}
      <div className="flex border-b border-white/8 px-3 pt-2.5">
        {(
          [
            ['entities', 'Propriétés'],
            ['physics', 'Physique'],
            ['scene', 'Scène'],
            ['script', 'Script'],
          ] as Array<[StudioTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => onTabChange(id)}
            className={`px-3 pb-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === id
                ? 'border-b-2 border-sky-400 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="studio-scroll flex-1 overflow-y-auto p-4 space-y-5">
        {/* TAB: SCENE SETTINGS */}
        {activeTab === 'scene' && (
          <>
            <section className="space-y-3">
              <h3 className="text-xs font-semibold text-slate-200">Projet & Scène</h3>
              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Titre du jeu</span>
                <input
                  type="text"
                  disabled={isPlaying}
                  value={project.title}
                  onChange={(e) => onUpdateProject({ title: e.target.value })}
                  className="w-full rounded-md border border-white/10 bg-[#0D1017] px-2.5 py-1.5 text-xs text-white focus:border-sky-400 focus:outline-none disabled:opacity-50"
                />
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block space-y-1">
                  <span className="text-xs text-slate-400">Nom de scène</span>
                  <input
                    type="text"
                    disabled={isPlaying}
                    value={activeScene.name}
                    onChange={(e) => onUpdateScene({ name: e.target.value })}
                    className="w-full rounded-md border border-white/10 bg-[#0D1017] px-2.5 py-1.5 text-xs text-white focus:border-sky-400 focus:outline-none disabled:opacity-50"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs text-slate-400">Vies initiales</span>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    disabled={isPlaying}
                    value={project.initialLives}
                    onChange={(e) =>
                      onUpdateProject({ initialLives: Math.max(1, Number(e.target.value) || 3) })
                    }
                    className="font-mono-tabular w-full rounded-md border border-white/10 bg-[#0D1017] px-2.5 py-1.5 text-xs text-white focus:border-sky-400 focus:outline-none disabled:opacity-50"
                  />
                </label>
              </div>
            </section>

            <div className="h-px bg-white/8" />

            <section className="space-y-3">
              <h3 className="text-xs font-semibold text-slate-200">Monde & Atmosphère</h3>
              <div className="grid grid-cols-2 gap-2.5">
                <NumField
                  label="Largeur monde"
                  value={activeScene.worldWidth}
                  disabled={isPlaying}
                  min={480}
                  step={32}
                  onChange={(v) => onUpdateScene({ worldWidth: Math.max(480, v) })}
                />
                <NumField
                  label="Hauteur monde"
                  value={activeScene.worldHeight}
                  disabled={isPlaying}
                  min={320}
                  step={32}
                  onChange={(v) => onUpdateScene({ worldHeight: Math.max(320, v) })}
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block space-y-1">
                  <span className="text-xs text-slate-400">Ciel haut</span>
                  <div className="flex items-center gap-2 rounded-md border border-white/10 bg-[#0D1017] px-2 py-1">
                    <input
                      type="color"
                      disabled={isPlaying}
                      value={activeScene.backgroundColor}
                      onChange={(e) => onUpdateScene({ backgroundColor: e.target.value })}
                      className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                    />
                    <span className="font-mono-tabular text-xs text-slate-300">
                      {activeScene.backgroundColor}
                    </span>
                  </div>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs text-slate-400">Ciel bas</span>
                  <div className="flex items-center gap-2 rounded-md border border-white/10 bg-[#0D1017] px-2 py-1">
                    <input
                      type="color"
                      disabled={isPlaying}
                      value={activeScene.backgroundGradientTo}
                      onChange={(e) =>
                        onUpdateScene({ backgroundGradientTo: e.target.value })
                      }
                      className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                    />
                    <span className="font-mono-tabular text-xs text-slate-300">
                      {activeScene.backgroundGradientTo}
                    </span>
                  </div>
                </label>
              </div>

              <label className="flex items-center justify-between pt-1 text-xs text-slate-300 cursor-pointer">
                <span>Champ d’étoiles en arrière-plan</span>
                <input
                  type="checkbox"
                  disabled={isPlaying}
                  checked={activeScene.showStars}
                  onChange={(e) => onUpdateScene({ showStars: e.target.checked })}
                  className="h-4 w-4 accent-sky-400"
                />
              </label>
            </section>

            <div className="h-px bg-white/8" />

            <section className="space-y-3">
              <h3 className="text-xs font-semibold text-slate-200">Caméra 2D</h3>
              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Cible de suivi</span>
                <select
                  disabled={isPlaying}
                  value={activeScene.camera.followEntityId ?? ''}
                  onChange={(e) =>
                    onUpdateScene({
                      camera: {
                        ...activeScene.camera,
                        followEntityId: e.target.value || null,
                      },
                    })
                  }
                  className="w-full rounded-md border border-white/10 bg-[#0D1017] px-2.5 py-1.5 text-xs text-white focus:border-sky-400 focus:outline-none"
                >
                  <option value="">Caméra fixe (centrée)</option>
                  {activeScene.entities.map((ent) => (
                    <option key={ent.id} value={ent.id}>
                      {ent.name}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                <NumField
                  label="Zoom"
                  value={activeScene.camera.zoom}
                  disabled={isPlaying}
                  min={0.4}
                  max={2.5}
                  step={0.1}
                  onChange={(v) =>
                    onUpdateScene({
                      camera: {
                        ...activeScene.camera,
                        zoom: Math.max(0.4, Math.min(2.5, v)),
                      },
                    })
                  }
                />
                <NumField
                  label="Lissage"
                  value={activeScene.camera.smoothing}
                  disabled={isPlaying}
                  min={1}
                  max={20}
                  step={1}
                  onChange={(v) =>
                    onUpdateScene({
                      camera: {
                        ...activeScene.camera,
                        smoothing: Math.max(1, Math.min(20, v)),
                      },
                    })
                  }
                />
              </div>
            </section>

            <div className="h-px bg-white/8" />

            <section className="space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-200">Modèles prêts à jouer</h3>
              <div className="space-y-2">
                {GAME_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    disabled={isPlaying}
                    onClick={() => onLoadTemplate(tpl.id)}
                    className="w-full rounded-lg border border-white/8 bg-white/3 p-2.5 text-left transition-colors hover:border-sky-400/40 hover:bg-sky-500/8 disabled:opacity-40 cursor-pointer"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-white">{tpl.title}</span>
                      <span className="text-slate-400">{tpl.genre}</span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-400">
                      {tpl.description}
                    </p>
                  </button>
                ))}
              </div>
            </section>
          </>
        )}

        {/* TAB: ENTITIES / PROPERTIES */}
        {activeTab === 'entities' && (
          <>
            {!selectedEntity ? (
              <EmptySelectionNotice />
            ) : (
              <>
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-slate-200">Identité</h3>
                    {!isPlaying && (
                      <button
                        type="button"
                        onClick={() => onDeleteEntity(selectedEntity.id)}
                        className="flex items-center gap-1 rounded px-2 py-1 text-xs text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Supprimer</span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="block space-y-1">
                      <span className="text-xs text-slate-400">Nom</span>
                      <input
                        type="text"
                        disabled={isPlaying}
                        value={selectedEntity.name}
                        onChange={(e) =>
                          onUpdateEntity(selectedEntity.id, { name: e.target.value })
                        }
                        className="w-full rounded-md border border-white/10 bg-[#0D1017] px-2.5 py-1.5 text-xs text-white focus:border-sky-400 focus:outline-none"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs text-slate-400">Tag</span>
                      <input
                        type="text"
                        disabled={isPlaying}
                        value={selectedEntity.tag}
                        onChange={(e) =>
                          onUpdateEntity(selectedEntity.id, { tag: e.target.value })
                        }
                        className="w-full rounded-md border border-white/10 bg-[#0D1017] px-2.5 py-1.5 text-xs text-white focus:border-sky-400 focus:outline-none"
                      />
                    </label>
                  </div>
                </section>

                <div className="h-px bg-white/8" />

                <section className="space-y-3">
                  <h3 className="text-xs font-semibold text-slate-200">Transformation</h3>
                  <div className="grid grid-cols-2 gap-2.5">
                    <NumField
                      label="Position X"
                      value={Math.round(selectedEntity.x)}
                      disabled={isPlaying}
                      onChange={(v) => onUpdateEntity(selectedEntity.id, { x: v })}
                    />
                    <NumField
                      label="Position Y"
                      value={Math.round(selectedEntity.y)}
                      disabled={isPlaying}
                      onChange={(v) => onUpdateEntity(selectedEntity.id, { y: v })}
                    />
                    <NumField
                      label="Largeur"
                      value={Math.round(selectedEntity.width)}
                      min={8}
                      disabled={isPlaying}
                      onChange={(v) =>
                        onUpdateEntity(selectedEntity.id, { width: Math.max(8, v) })
                      }
                    />
                    <NumField
                      label="Hauteur"
                      value={Math.round(selectedEntity.height)}
                      min={8}
                      disabled={isPlaying}
                      onChange={(v) =>
                        onUpdateEntity(selectedEntity.id, { height: Math.max(8, v) })
                      }
                    />
                    <NumField
                      label="Rotation (°)"
                      value={Math.round((selectedEntity.rotation * 180) / Math.PI)}
                      disabled={isPlaying}
                      onChange={(deg) =>
                        onUpdateEntity(selectedEntity.id, {
                          rotation: (deg * Math.PI) / 180,
                        })
                      }
                    />
                    <NumField
                      label="Plan Z"
                      value={selectedEntity.zIndex}
                      disabled={isPlaying}
                      onChange={(v) => onUpdateEntity(selectedEntity.id, { zIndex: v })}
                    />
                  </div>
                </section>

                <div className="h-px bg-white/8" />

                <section className="space-y-3">
                  <h3 className="text-xs font-semibold text-slate-200">Sprite & Apparence</h3>
                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="block space-y-1">
                      <span className="text-xs text-slate-400">Forme</span>
                      <select
                        disabled={isPlaying}
                        value={selectedEntity.shape}
                        onChange={(e) =>
                          onUpdateEntity(selectedEntity.id, {
                            shape: e.target.value as SpriteShape,
                          })
                        }
                        className="w-full rounded-md border border-white/10 bg-[#0D1017] px-2 py-1.5 text-xs text-white focus:border-sky-400 focus:outline-none"
                      >
                        {SHAPE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block space-y-1">
                      <span className="text-xs text-slate-400">Couleur</span>
                      <div className="flex items-center gap-2 rounded-md border border-white/10 bg-[#0D1017] px-2 py-1">
                        <input
                          type="color"
                          disabled={isPlaying}
                          value={selectedEntity.color}
                          onChange={(e) =>
                            onUpdateEntity(selectedEntity.id, { color: e.target.value })
                          }
                          className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                        />
                        <span className="font-mono-tabular text-xs text-slate-300">
                          {selectedEntity.color}
                        </span>
                      </div>
                    </label>
                  </div>

                  {selectedEntity.shape === 'text' && (
                    <label className="block space-y-1">
                      <span className="text-xs text-slate-400">Texte affiché</span>
                      <input
                        type="text"
                        disabled={isPlaying}
                        value={selectedEntity.textContent ?? selectedEntity.name}
                        onChange={(e) =>
                          onUpdateEntity(selectedEntity.id, { textContent: e.target.value })
                        }
                        className="w-full rounded-md border border-white/10 bg-[#0D1017] px-2.5 py-1.5 text-xs text-white focus:border-sky-400 focus:outline-none"
                      />
                    </label>
                  )}

                  <label className="block space-y-1">
                    <div className="flex justify-between text-xs text-slate-400">
                      <span>Opacité</span>
                      <span className="font-mono-tabular">
                        {Math.round(selectedEntity.opacity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.05}
                      disabled={isPlaying}
                      value={selectedEntity.opacity}
                      onChange={(e) =>
                        onUpdateEntity(selectedEntity.id, {
                          opacity: Number(e.target.value),
                        })
                      }
                      className="studio-slider w-full"
                    />
                  </label>

                  {/* Custom Sprite Upload */}
                  <div className="flex items-center gap-2 pt-1">
                    <label className="flex flex-1 items-center justify-center gap-1.5 rounded-md border border-white/10 bg-white/4 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-white/8 cursor-pointer">
                      <ImagePlus className="h-3.5 w-3.5 text-sky-400" />
                      <span>Image Sprite (PNG/SVG)</span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={isPlaying}
                        onChange={(e) => handleImageUpload(e.target.files?.[0])}
                        className="hidden"
                      />
                    </label>
                    {selectedEntity.imageDataUrl && (
                      <button
                        type="button"
                        disabled={isPlaying}
                        onClick={() =>
                          onUpdateEntity(selectedEntity.id, { imageDataUrl: undefined })
                        }
                        title="Réinitialiser le sprite"
                        className="rounded-md border border-white/10 p-1.5 text-slate-400 hover:text-white cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </section>

                <div className="h-px bg-white/8" />

                {/* Behavior Section */}
                <section className="space-y-3">
                  <h3 className="text-xs font-semibold text-slate-200">Comportement</h3>
                  <select
                    disabled={isPlaying}
                    value={selectedEntity.behavior}
                    onChange={(e) =>
                      onUpdateEntity(selectedEntity.id, {
                        behavior: e.target.value as BehaviorType,
                      })
                    }
                    className="w-full rounded-md border border-white/10 bg-[#0D1017] px-2.5 py-1.5 text-xs text-white focus:border-sky-400 focus:outline-none"
                  >
                    {BEHAVIOR_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>

                  {(selectedEntity.behavior === 'player_platformer' ||
                    selectedEntity.behavior === 'player_topdown') && (
                    <div className="grid grid-cols-2 gap-2.5">
                      <NumField
                        label="Vitesse"
                        value={selectedEntity.behaviorConfig.speed}
                        disabled={isPlaying}
                        onChange={(v) =>
                          onUpdateEntity(selectedEntity.id, {
                            behaviorConfig: { ...selectedEntity.behaviorConfig, speed: v },
                          })
                        }
                      />
                      {selectedEntity.behavior === 'player_platformer' && (
                        <NumField
                          label="Force saut"
                          value={selectedEntity.behaviorConfig.jumpForce}
                          disabled={isPlaying}
                          onChange={(v) =>
                            onUpdateEntity(selectedEntity.id, {
                              behaviorConfig: {
                                ...selectedEntity.behaviorConfig,
                                jumpForce: v,
                              },
                            })
                          }
                        />
                      )}
                      <label className="col-span-2 flex items-center justify-between pt-1 text-xs text-slate-300 cursor-pointer">
                        <span>Tir activé (touche Espace / F)</span>
                        <input
                          type="checkbox"
                          disabled={isPlaying}
                          checked={selectedEntity.behaviorConfig.shootEnabled}
                          onChange={(e) =>
                            onUpdateEntity(selectedEntity.id, {
                              behaviorConfig: {
                                ...selectedEntity.behaviorConfig,
                                shootEnabled: e.target.checked,
                              },
                            })
                          }
                          className="h-4 w-4 accent-sky-400"
                        />
                      </label>
                    </div>
                  )}

                  {(selectedEntity.behavior === 'patrol_horizontal' ||
                    selectedEntity.behavior === 'patrol_vertical') && (
                    <div className="grid grid-cols-2 gap-2.5">
                      <NumField
                        label="Vitesse"
                        value={selectedEntity.behaviorConfig.speed}
                        disabled={isPlaying}
                        onChange={(v) =>
                          onUpdateEntity(selectedEntity.id, {
                            behaviorConfig: { ...selectedEntity.behaviorConfig, speed: v },
                          })
                        }
                      />
                      <NumField
                        label="Amplitude (px)"
                        value={selectedEntity.behaviorConfig.patrolDistance}
                        disabled={isPlaying}
                        onChange={(v) =>
                          onUpdateEntity(selectedEntity.id, {
                            behaviorConfig: {
                              ...selectedEntity.behaviorConfig,
                              patrolDistance: v,
                            },
                          })
                        }
                      />
                    </div>
                  )}

                  {selectedEntity.behavior === 'bounce_pad' && (
                    <NumField
                      label="Force propulsion"
                      value={selectedEntity.behaviorConfig.bounceForce}
                      disabled={isPlaying}
                      onChange={(v) =>
                        onUpdateEntity(selectedEntity.id, {
                          behaviorConfig: {
                            ...selectedEntity.behaviorConfig,
                            bounceForce: v,
                          },
                        })
                      }
                    />
                  )}

                  {(selectedEntity.behavior === 'collectible' ||
                    selectedEntity.behavior === 'goal' ||
                    selectedEntity.behavior === 'breakable_brick') && (
                    <NumField
                      label="Points attribués"
                      value={selectedEntity.behaviorConfig.points}
                      disabled={isPlaying}
                      onChange={(v) =>
                        onUpdateEntity(selectedEntity.id, {
                          behaviorConfig: { ...selectedEntity.behaviorConfig, points: v },
                        })
                      }
                    />
                  )}

                  {selectedEntity.behavior === 'turret' && (
                    <div className="grid grid-cols-2 gap-2.5">
                      <NumField
                        label="Cadence (s)"
                        value={selectedEntity.behaviorConfig.fireInterval}
                        step={0.1}
                        min={0.2}
                        disabled={isPlaying}
                        onChange={(v) =>
                          onUpdateEntity(selectedEntity.id, {
                            behaviorConfig: {
                              ...selectedEntity.behaviorConfig,
                              fireInterval: Math.max(0.2, v),
                            },
                          })
                        }
                      />
                      <NumField
                        label="Angle tir (°)"
                        value={selectedEntity.behaviorConfig.fireAngleDeg}
                        step={15}
                        disabled={isPlaying}
                        onChange={(v) =>
                          onUpdateEntity(selectedEntity.id, {
                            behaviorConfig: {
                              ...selectedEntity.behaviorConfig,
                              fireAngleDeg: v,
                            },
                          })
                        }
                      />
                    </div>
                  )}
                </section>
              </>
            )}
          </>
        )}

        {/* TAB: PHYSICS */}
        {activeTab === 'physics' && (
          <>
            <section className="space-y-3">
              <h3 className="text-xs font-semibold text-slate-200">
                Gravité globale de la scène
              </h3>
              <div className="grid grid-cols-2 gap-2.5">
                <NumField
                  label="Gravité X"
                  value={activeScene.gravityX}
                  step={50}
                  disabled={isPlaying}
                  onChange={(v) => onUpdateScene({ gravityX: v })}
                />
                <NumField
                  label="Gravité Y"
                  value={activeScene.gravityY}
                  step={50}
                  disabled={isPlaying}
                  onChange={(v) => onUpdateScene({ gravityY: v })}
                />
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={isPlaying}
                  onClick={() => onUpdateScene({ gravityX: 0, gravityY: 1200 })}
                  className="flex-1 rounded border border-white/8 bg-white/4 py-1 text-xs text-slate-300 hover:bg-white/8 cursor-pointer"
                >
                  Terre (1200)
                </button>
                <button
                  type="button"
                  disabled={isPlaying}
                  onClick={() => onUpdateScene({ gravityX: 0, gravityY: 420 })}
                  className="flex-1 rounded border border-white/8 bg-white/4 py-1 text-xs text-slate-300 hover:bg-white/8 cursor-pointer"
                >
                  Lune (420)
                </button>
                <button
                  type="button"
                  disabled={isPlaying}
                  onClick={() => onUpdateScene({ gravityX: 0, gravityY: 0 })}
                  className="flex-1 rounded border border-white/8 bg-white/4 py-1 text-xs text-slate-300 hover:bg-white/8 cursor-pointer"
                >
                  Zéro (0)
                </button>
              </div>
            </section>

            <div className="h-px bg-white/8" />

            {!selectedEntity ? (
              <EmptySelectionNotice />
            ) : (
              <section className="space-y-3">
                <h3 className="text-xs font-semibold text-slate-200">
                  Corps physique · {selectedEntity.name}
                </h3>
                <div className="grid grid-cols-2 gap-1.5">
                  {BODY_TYPES.map((bt) => (
                    <button
                      key={bt.value}
                      type="button"
                      disabled={isPlaying}
                      onClick={() =>
                        onUpdateEntity(selectedEntity.id, { bodyType: bt.value })
                      }
                      className={`rounded-md border px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                        selectedEntity.bodyType === bt.value
                          ? 'border-sky-400 bg-sky-500/15 text-sky-300 font-medium'
                          : 'border-white/8 bg-white/3 text-slate-400 hover:text-white'
                      }`}
                    >
                      {bt.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <NumField
                    label="Échelle gravité"
                    value={selectedEntity.gravityScale}
                    step={0.1}
                    disabled={isPlaying}
                    onChange={(v) =>
                      onUpdateEntity(selectedEntity.id, { gravityScale: v })
                    }
                  />
                  <NumField
                    label="Rebond (0–1.2)"
                    value={selectedEntity.restitution}
                    step={0.05}
                    min={0}
                    max={1.2}
                    disabled={isPlaying}
                    onChange={(v) =>
                      onUpdateEntity(selectedEntity.id, {
                        restitution: Math.max(0, Math.min(1.2, v)),
                      })
                    }
                  />
                  <NumField
                    label="Vélocité init. X"
                    value={selectedEntity.vx}
                    step={20}
                    disabled={isPlaying}
                    onChange={(v) => onUpdateEntity(selectedEntity.id, { vx: v })}
                  />
                  <NumField
                    label="Vélocité init. Y"
                    value={selectedEntity.vy}
                    step={20}
                    disabled={isPlaying}
                    onChange={(v) => onUpdateEntity(selectedEntity.id, { vy: v })}
                  />
                </div>
              </section>
            )}
          </>
        )}

        {/* TAB: SCRIPT */}
        {activeTab === 'script' && (
          <>
            {!selectedEntity ? (
              <EmptySelectionNotice />
            ) : (
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                    <Code2 className="h-3.5 w-3.5 text-sky-400" />
                    <span>Script · {selectedEntity.name}</span>
                  </h3>
                </div>
                <p className="text-xs leading-relaxed text-slate-400">
                  Exécuté à chaque image avec{' '}
                  <code className="font-mono-tabular text-sky-300">entity</code>,{' '}
                  <code className="font-mono-tabular text-sky-300">dt</code>,{' '}
                  <code className="font-mono-tabular text-sky-300">input</code> et{' '}
                  <code className="font-mono-tabular text-sky-300">api</code>.
                </p>

                <textarea
                  rows={9}
                  disabled={isPlaying}
                  value={draftScript}
                  onChange={(e) => setDraftScript(e.target.value)}
                  placeholder="Ex: entity.rotation += 2 * dt;"
                  spellCheck={false}
                  className="font-mono-tabular w-full rounded-lg border border-white/10 bg-[#0A0D12] p-2.5 text-xs leading-relaxed text-emerald-300 focus:border-sky-400 focus:outline-none disabled:opacity-50"
                />

                {scriptError && (
                  <div className="rounded-md border border-rose-500/30 bg-rose-500/10 p-2 text-xs text-rose-300">
                    {scriptError}
                  </div>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={isPlaying}
                    onClick={() =>
                      onUpdateEntity(selectedEntity.id, { script: draftScript })
                    }
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-400 disabled:opacity-40 cursor-pointer"
                  >
                    <Play className="h-3 w-3" />
                    <span>Appliquer le script</span>
                  </button>
                  <button
                    type="button"
                    disabled={isPlaying}
                    onClick={() => {
                      setDraftScript('');
                      onUpdateEntity(selectedEntity.id, { script: '' });
                    }}
                    className="rounded-md border border-white/10 px-2.5 py-1.5 text-xs text-slate-400 hover:text-white disabled:opacity-40 cursor-pointer"
                  >
                    Effacer
                  </button>
                </div>

                <div className="pt-2">
                  <div className="mb-2 text-xs font-medium text-slate-400">
                    Exemples en un clic
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {SCRIPT_SNIPPETS.map((snip) => (
                      <button
                        key={snip.label}
                        type="button"
                        disabled={isPlaying}
                        onClick={() => {
                          setDraftScript(snip.code);
                          onUpdateEntity(selectedEntity.id, { script: snip.code });
                        }}
                        className="rounded border border-white/8 bg-white/4 px-2 py-1.5 text-left text-xs text-slate-300 hover:border-sky-400/40 hover:text-white disabled:opacity-40 cursor-pointer"
                      >
                        {snip.label}
                      </button>
                    ))}
                  </div>
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </aside>
  );
}

function NumField({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  disabled,
}: {
  label: string;
  value: number;
  onChange: (val: number) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-xs text-slate-400">{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        value={Number.isFinite(value) ? value : 0}
        onChange={(e) => {
          const parsed = Number(e.target.value);
          if (!Number.isNaN(parsed)) onChange(parsed);
        }}
        className="font-mono-tabular w-full rounded-md border border-white/10 bg-[#0D1017] px-2.5 py-1.5 text-xs text-white focus:border-sky-400 focus:outline-none disabled:opacity-50"
      />
    </label>
  );
}

function EmptySelectionNotice() {
  return (
    <div className="rounded-lg border border-white/8 bg-white/2 p-4 text-center text-xs leading-relaxed text-slate-400">
      Sélectionnez une entité sur le canvas ou dans la liste de gauche pour inspecter et modifier ses propriétés.
    </div>
  );
}
