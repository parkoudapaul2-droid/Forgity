import { useEffect, useRef, useState } from 'react';
import {
  BoxSelect,
  Gamepad2,
  Grid,
  Hand,
  MousePointer2,
  Pause,
  Play,
  RotateCcw,
  Square,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { soundEngine } from '../engine2d/audio';
import { getResizeHandles, renderScene2D } from '../engine2d/renderer';
import { GameRuntime2D } from '../engine2d/runtime';
import { defaultBehaviorConfig } from '../engine2d/templates';
import type {
  EditorTool,
  EngineHUDState,
  Entity2D,
  GameProject,
  PlayStatus,
} from '../types/engine2d';

interface Viewport2DProps {
  project: GameProject;
  selectedEntityId: string | null;
  playStatus: PlayStatus;
  onPlayStatusChange: (status: PlayStatus) => void;
  onSelectEntity: (id: string | null) => void;
  onUpdateEntity: (id: string, patch: Partial<Entity2D>) => void;
  onAddEntity: (entity: Entity2D) => void;
  onHudUpdate: (hud: EngineHUDState) => void;
}

type DragMode =
  | { kind: 'none' }
  | { kind: 'pan'; startClientX: number; startClientY: number; origCamX: number; origCamY: number }
  | { kind: 'move'; entityId: string; offsetX: number; offsetY: number }
  | {
      kind: 'resize';
      entityId: string;
      handle: string;
      origX: number;
      origY: number;
      origW: number;
      origH: number;
    }
  | { kind: 'rotate'; entityId: string; cx: number; cy: number }
  | { kind: 'draw_block'; startX: number; startY: number; currX: number; currY: number };

export function Viewport2D({
  project,
  selectedEntityId,
  playStatus,
  onPlayStatusChange,
  onSelectEntity,
  onUpdateEntity,
  onAddEntity,
  onHudUpdate,
}: Viewport2DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const runtimeRef = useRef<GameRuntime2D | null>(null);

  const [tool, setTool] = useState<EditorTool>('select');
  const [snapToGrid, setSnapToGrid] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [showColliders, setShowColliders] = useState(false);
  const [muted, setMuted] = useState(false);
  const [showTouchPad, setShowTouchPad] = useState(false);
  const [editorZoom, setEditorZoom] = useState(0.85);
  const [editorCam, setEditorCam] = useState<{ x: number; y: number }>({
    x: project.scenes[project.activeSceneIndex]?.worldWidth / 2 || 640,
    y: project.scenes[project.activeSceneIndex]?.worldHeight / 2 || 360,
  });

  const [hud, setHud] = useState<EngineHUDState>(() => {
    const rt = new GameRuntime2D(project);
    runtimeRef.current = rt;
    return rt.getHUDState(60);
  });

  const dragRef = useRef<DragMode>({ kind: 'none' });
  const [drawPreview, setDrawPreview] = useState<{
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);

  // Latest props ref for RAF loop
  const stateRef = useRef({
    project,
    selectedEntityId,
    playStatus,
    showGrid,
    showColliders,
    editorZoom,
    editorCam,
    drawPreview,
  });
  stateRef.current = {
    project,
    selectedEntityId,
    playStatus,
    showGrid,
    showColliders,
    editorZoom,
    editorCam,
    drawPreview,
  };

  // Sync project updates into runtime when editing
  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt) return;
    rt.syncFromProject(project, playStatus === 'EDITING');
    if (playStatus === 'EDITING') {
      const sc = project.scenes[project.activeSceneIndex] ?? project.scenes[0];
      setEditorCam({ x: sc.worldWidth / 2, y: sc.worldHeight / 2 });
    }
  }, [project, playStatus]);

  // Keyboard listener for gameplay
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }

      if (stateRef.current.playStatus === 'PLAYING') {
        if (
          ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(
            e.code
          )
        ) {
          e.preventDefault();
        }
        runtimeRef.current?.setKey(e.code, true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      runtimeRef.current?.setKey(e.code, false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Main Animation & Render Loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let fpsFrames = 0;
    let fpsLastCheck = performance.now();
    let currentFps = 60;
    let lastHudPush = 0;

    const frame = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;
      fpsFrames++;
      if (now - fpsLastCheck >= 500) {
        currentFps = Math.round((fpsFrames * 1000) / (now - fpsLastCheck));
        fpsFrames = 0;
        fpsLastCheck = now;
      }

      const canvas = canvasRef.current;
      const container = containerRef.current;
      const rt = runtimeRef.current;

      if (canvas && container && rt) {
        const rect = container.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.max(320, Math.floor(rect.width));
        const h = Math.max(240, Math.floor(rect.height));

        if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
          canvas.width = Math.floor(w * dpr);
          canvas.height = Math.floor(h * dpr);
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

          const st = stateRef.current;
          const isSimActive = st.playStatus !== 'EDITING';

          if (st.playStatus === 'PLAYING') {
            rt.step(dt, w, h);
            if (rt.status !== 'PLAYING') {
              onPlayStatusChange(rt.status);
            }
          }

          const activeScene = isSimActive
            ? rt.activeScene
            : st.project.scenes[st.project.activeSceneIndex] ?? st.project.scenes[0];

          const entitiesToDraw = isSimActive ? rt.entities : activeScene.entities;
          const camX = isSimActive ? rt.cameraX : st.editorCam.x;
          const camY = isSimActive ? rt.cameraY : st.editorCam.y;
          const zoom = isSimActive ? activeScene.camera.zoom : st.editorZoom;

          const shakeX =
            rt.shakeTimer > 0 ? (Math.random() - 0.5) * 2 * rt.shakeIntensity : 0;
          const shakeY =
            rt.shakeTimer > 0 ? (Math.random() - 0.5) * 2 * rt.shakeIntensity : 0;

          renderScene2D(
            ctx,
            w,
            h,
            activeScene,
            entitiesToDraw,
            isSimActive ? rt.particles : [],
            isSimActive ? rt.projectiles : [],
            {
              cameraX: camX,
              cameraY: camY,
              zoom,
              shakeOffsetX: shakeX,
              shakeOffsetY: shakeY,
              showGrid: st.showGrid,
              gridSize: 32,
              showColliders: st.showColliders,
              selectedEntityId: st.selectedEntityId,
              isPlaying: isSimActive,
              drawPreviewRect: st.drawPreview,
            }
          );

          if (now - lastHudPush > 90) {
            lastHudPush = now;
            const nextHud = rt.getHUDState(currentFps);
            setHud(nextHud);
            onHudUpdate(nextHud);
          }
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [onHudUpdate, onPlayStatusChange]);

  // Convert client mouse coords -> 2D World coords
  const clientToWorld = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const wx = (sx - rect.width / 2) / editorZoom + editorCam.x;
    const wy = (sy - rect.height / 2) / editorZoom + editorCam.y;
    return { x: wx, y: wy };
  };

  const snap = (val: number) => (snapToGrid ? Math.round(val / 16) * 16 : Math.round(val));

  const activeScene =
    project.scenes[project.activeSceneIndex] ?? project.scenes[0];

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (playStatus !== 'EDITING') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);

    // Middle click or Pan tool -> Pan viewport
    if (e.button === 1 || tool === 'pan' || e.altKey) {
      dragRef.current = {
        kind: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        origCamX: editorCam.x,
        origCamY: editorCam.y,
      };
      return;
    }

    const world = clientToWorld(e.clientX, e.clientY);

    if (tool === 'draw_block') {
      const sx = snap(world.x);
      const sy = snap(world.y);
      dragRef.current = {
        kind: 'draw_block',
        startX: sx,
        startY: sy,
        currX: sx,
        currY: sy,
      };
      setDrawPreview({ x: sx, y: sy, w: 16, h: 16 });
      return;
    }

    // Check resize/rotate handles on currently selected entity first
    if (selectedEntityId) {
      const sel = activeScene.entities.find((ent) => ent.id === selectedEntityId);
      if (sel && !sel.locked) {
        const hitTol = 10 / editorZoom;
        const rotKnobX = sel.x + sel.width / 2;
        const rotKnobY = sel.y - 22 / editorZoom;
        if (Math.hypot(world.x - rotKnobX, world.y - rotKnobY) <= hitTol) {
          dragRef.current = {
            kind: 'rotate',
            entityId: sel.id,
            cx: sel.x + sel.width / 2,
            cy: sel.y + sel.height / 2,
          };
          return;
        }

        const handles = getResizeHandles(sel);
        for (const h of handles) {
          if (Math.abs(world.x - h.x) <= hitTol && Math.abs(world.y - h.y) <= hitTol) {
            dragRef.current = {
              kind: 'resize',
              entityId: sel.id,
              handle: h.id,
              origX: sel.x,
              origY: sel.y,
              origW: sel.width,
              origH: sel.height,
            };
            return;
          }
        }
      }
    }

    // Hit-test entities from top zIndex to bottom
    const sorted = [...activeScene.entities].sort((a, b) => b.zIndex - a.zIndex);
    const hit = sorted.find(
      (ent) =>
        ent.visible &&
        world.x >= ent.x &&
        world.x <= ent.x + ent.width &&
        world.y >= ent.y &&
        world.y <= ent.y + ent.height
    );

    if (hit) {
      onSelectEntity(hit.id);
      if (!hit.locked) {
        dragRef.current = {
          kind: 'move',
          entityId: hit.id,
          offsetX: world.x - hit.x,
          offsetY: world.y - hit.y,
        };
      }
    } else {
      onSelectEntity(null);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (drag.kind === 'none') return;

    if (drag.kind === 'pan') {
      const dx = (e.clientX - drag.startClientX) / editorZoom;
      const dy = (e.clientY - drag.startClientY) / editorZoom;
      setEditorCam({ x: drag.origCamX - dx, y: drag.origCamY - dy });
      return;
    }

    const world = clientToWorld(e.clientX, e.clientY);

    if (drag.kind === 'move') {
      onUpdateEntity(drag.entityId, {
        x: snap(world.x - drag.offsetX),
        y: snap(world.y - drag.offsetY),
      });
    } else if (drag.kind === 'rotate') {
      const angle = Math.atan2(world.y - drag.cy, world.x - drag.cx) + Math.PI / 2;
      onUpdateEntity(drag.entityId, { rotation: angle });
    } else if (drag.kind === 'resize') {
      let { origX: x, origY: y, origW: w, origH: h } = drag;
      const wx = snap(world.x);
      const wy = snap(world.y);
      const right = x + w;
      const bottom = y + h;

      if (drag.handle.includes('e')) {
        w = Math.max(16, wx - x);
      }
      if (drag.handle.includes('s')) {
        h = Math.max(16, wy - y);
      }
      if (drag.handle.includes('w')) {
        const nx = Math.min(right - 16, wx);
        w = right - nx;
        x = nx;
      }
      if (drag.handle.includes('n')) {
        const ny = Math.min(bottom - 16, wy);
        h = bottom - ny;
        y = ny;
      }

      onUpdateEntity(drag.entityId, { x, y, width: w, height: h });
    } else if (drag.kind === 'draw_block') {
      const cx = snap(world.x);
      const cy = snap(world.y);
      drag.currX = cx;
      drag.currY = cy;
      const rx = Math.min(drag.startX, cx);
      const ry = Math.min(drag.startY, cy);
      const rw = Math.max(16, Math.abs(cx - drag.startX));
      const rh = Math.max(16, Math.abs(cy - drag.startY));
      setDrawPreview({ x: rx, y: ry, w: rw, h: rh });
    }
  };

  const handlePointerUp = () => {
    const drag = dragRef.current;
    if (drag.kind === 'draw_block' && drawPreview) {
      if (drawPreview.w >= 16 && drawPreview.h >= 16) {
        const newBlock: Entity2D = {
          id: `block_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
          name: 'Plateforme',
          visible: true,
          locked: false,
          x: drawPreview.x,
          y: drawPreview.y,
          width: drawPreview.w,
          height: drawPreview.h,
          rotation: 0,
          zIndex: 1,
          shape: 'rectangle',
          color: '#334155',
          strokeColor: 'rgba(148,163,184,0.28)',
          opacity: 1,
          bodyType: 'static',
          mass: 1,
          gravityScale: 1,
          restitution: 0,
          friction: 0.4,
          vx: 0,
          vy: 0,
          behavior: 'none',
          behaviorConfig: defaultBehaviorConfig(),
          script: '',
          tag: 'ground',
        };
        onAddEntity(newBlock);
      }
      setDrawPreview(null);
      setTool('select');
    }
    dragRef.current = { kind: 'none' };
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (playStatus !== 'EDITING') return;
    const factor = e.deltaY < 0 ? 1.09 : 0.92;
    setEditorZoom((z) => Math.max(0.35, Math.min(2.4, Number((z * factor).toFixed(2)))));
  };

  const handlePlay = () => {
    const rt = runtimeRef.current;
    if (!rt) return;
    if (playStatus === 'PAUSED') {
      rt.togglePause();
      onPlayStatusChange('PLAYING');
    } else {
      rt.startGame();
      onPlayStatusChange('PLAYING');
    }
  };

  const handlePause = () => {
    const rt = runtimeRef.current;
    if (!rt) return;
    rt.togglePause();
    onPlayStatusChange(rt.status);
  };

  const handleStop = () => {
    const rt = runtimeRef.current;
    if (!rt) return;
    rt.stopToEditor();
    onPlayStatusChange('EDITING');
  };

  const handleRestartPlay = () => {
    const rt = runtimeRef.current;
    if (!rt) return;
    rt.startGame();
    onPlayStatusChange('PLAYING');
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundEngine.setMuted(next);
  };

  const isPlaying = playStatus !== 'EDITING';

  return (
    <div className="relative flex flex-1 flex-col overflow-hidden bg-[#0D1017]">
      {/* Viewport Toolbar */}
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-white/8 bg-[#121620] px-4">
        {/* Left: Editor Tools */}
        <div className="flex items-center gap-1">
          <ToolButton
            active={tool === 'select'}
            disabled={isPlaying}
            onClick={() => setTool('select')}
            title="Sélectionner & déplacer"
            icon={<MousePointer2 className="h-3.5 w-3.5" />}
            label="Sélection"
          />
          <ToolButton
            active={tool === 'draw_block'}
            disabled={isPlaying}
            onClick={() => setTool('draw_block')}
            title="Tracer une plateforme sur le canvas"
            icon={<BoxSelect className="h-3.5 w-3.5" />}
            label="Dessiner bloc"
          />
          <ToolButton
            active={tool === 'pan'}
            disabled={isPlaying}
            onClick={() => setTool('pan')}
            title="Déplacer la vue (ou Alt + Glisser)"
            icon={<Hand className="h-3.5 w-3.5" />}
            label="Vue"
          />

          <div className="mx-2 h-4 w-px bg-white/10" />

          <button
            type="button"
            disabled={isPlaying}
            onClick={() => setShowGrid((g) => !g)}
            title="Afficher la grille"
            className={`flex items-center gap-1.5 rounded px-2 py-1 text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 ${
              showGrid
                ? 'bg-white/10 text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Grid className="h-3.5 w-3.5" />
            <span>Grille</span>
          </button>

          <button
            type="button"
            disabled={isPlaying}
            onClick={() => setSnapToGrid((s) => !s)}
            title="Aligner sur la grille (16px)"
            className={`rounded px-2 py-1 text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 ${
              snapToGrid
                ? 'bg-sky-500/15 text-sky-300'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Magnétique
          </button>

          <button
            type="button"
            onClick={() => setShowColliders((c) => !c)}
            title="Afficher les boîtes de collision"
            className={`rounded px-2 py-1 text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showColliders
                ? 'bg-amber-500/15 text-amber-300'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Colliders
          </button>
        </div>

        {/* Center: Play / Pause / Stop Simulation Controls */}
        <div className="flex items-center gap-1.5">
          {playStatus !== 'PLAYING' ? (
            <button
              type="button"
              onClick={handlePlay}
              className="flex items-center gap-1.5 rounded-md bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-emerald-400 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>{playStatus === 'PAUSED' ? 'Reprendre' : 'Jouer'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handlePause}
              className="flex items-center gap-1.5 rounded-md bg-amber-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Pause className="h-3.5 w-3.5 fill-current" />
              <span>Pause</span>
            </button>
          )}

          {isPlaying && (
            <>
              <button
                type="button"
                onClick={handleRestartPlay}
                title="Recommencer le niveau"
                className="flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-white/10 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Rejouer</span>
              </button>
              <button
                type="button"
                onClick={handleStop}
                title="Arrêter et revenir à l'éditeur"
                className="flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-rose-300 hover:bg-rose-500/15 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Square className="h-3 w-3 fill-current" />
                <span>Éditeur</span>
              </button>
            </>
          )}
        </div>

        {/* Right: Zoom & Audio */}
        <div className="flex items-center gap-1">
          {!isPlaying ? (
            <>
              <button
                type="button"
                onClick={() =>
                  setEditorZoom((z) => Math.max(0.35, Number((z - 0.1).toFixed(2))))
                }
                title="Dézoomer"
                className="rounded p-1.5 text-slate-400 hover:bg-white/8 hover:text-white cursor-pointer"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditorZoom(0.85);
                  setEditorCam({
                    x: activeScene.worldWidth / 2,
                    y: activeScene.worldHeight / 2,
                  });
                }}
                title="Réinitialiser la vue"
                className="font-mono-tabular px-1.5 py-1 text-xs text-slate-300 hover:text-white cursor-pointer"
              >
                {Math.round(editorZoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() =>
                  setEditorZoom((z) => Math.min(2.4, Number((z + 0.1).toFixed(2))))
                }
                title="Zoomer"
                className="rounded p-1.5 text-slate-400 hover:bg-white/8 hover:text-white cursor-pointer"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setShowTouchPad((t) => !t)}
              title="Contrôles à l'écran"
              className={`flex items-center gap-1 rounded px-2 py-1 text-xs cursor-pointer ${
                showTouchPad
                  ? 'bg-sky-500/15 text-sky-300'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Gamepad2 className="h-3.5 w-3.5" />
              <span>Manette</span>
            </button>
          )}

          <button
            type="button"
            onClick={toggleMute}
            title={muted ? 'Activer le son' : 'Couper le son'}
            className="ml-1 rounded p-1.5 text-slate-400 hover:bg-white/8 hover:text-white cursor-pointer"
          >
            {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Main 2D Canvas Stage */}
      <div ref={containerRef} className="relative flex-1 overflow-hidden">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={handleWheel}
          className={`block h-full w-full ${
            playStatus === 'EDITING'
              ? tool === 'pan'
                ? 'cursor-grab active:cursor-grabbing'
                : tool === 'draw_block'
                ? 'cursor-crosshair'
                : 'cursor-default'
              : 'cursor-default'
          }`}
        />

        {/* Unobtrusive Top-Left Play Mode HUD */}
        {isPlaying && (
          <div className="pointer-events-none absolute left-4 top-4 flex items-center gap-3 rounded-lg bg-[#0D1017]/80 px-3.5 py-2 text-xs text-slate-200 backdrop-blur-sm border border-white/10">
            <span className="font-semibold text-white">{hud.sceneName}</span>
            <span aria-hidden="true" className="text-slate-500">·</span>
            <span className="font-mono-tabular">Score : {hud.score}</span>
            <span aria-hidden="true" className="text-slate-500">·</span>
            <span className="font-mono-tabular">Vies : {hud.lives}</span>
            <span aria-hidden="true" className="text-slate-500">·</span>
            <span className="font-mono-tabular">{hud.elapsedSeconds.toFixed(1)}s</span>
          </div>
        )}

        {/* Controls hint in play mode */}
        {playStatus === 'PLAYING' && (
          <div className="pointer-events-none absolute bottom-3 left-4 rounded bg-[#0D1017]/70 px-2.5 py-1 text-xs text-slate-300">
            Flèches / ZQSD pour bouger · Haut / Espace pour sauter ou tirer
          </div>
        )}

        {/* Optional Virtual Touch Pad for Play Mode */}
        {isPlaying && showTouchPad && (
          <div className="absolute bottom-4 right-4 flex items-center gap-4 select-none">
            <div className="flex items-center gap-1.5">
              <PadButton
                label="←"
                onState={(v) => runtimeRef.current?.setVirtualButton('left', v)}
              />
              <PadButton
                label="↑"
                onState={(v) => runtimeRef.current?.setVirtualButton('up', v)}
              />
              <PadButton
                label="↓"
                onState={(v) => runtimeRef.current?.setVirtualButton('down', v)}
              />
              <PadButton
                label="→"
                onState={(v) => runtimeRef.current?.setVirtualButton('right', v)}
              />
            </div>
            <div className="flex items-center gap-1.5">
              <PadButton
                label="Saut"
                wide
                onState={(v) => runtimeRef.current?.setVirtualButton('jump', v)}
              />
              <PadButton
                label="Action"
                wide
                onState={(v) => runtimeRef.current?.setVirtualButton('action', v)}
              />
            </div>
          </div>
        )}

        {/* Victory / Game Over / Paused Overlay */}
        {(playStatus === 'VICTORY' ||
          playStatus === 'GAME_OVER' ||
          playStatus === 'PAUSED') && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#0D1017]/75 backdrop-blur-sm">
            <div className="w-80 rounded-xl border border-white/12 bg-[#141923] p-6 text-center shadow-2xl">
              <h2 className="font-display text-xl font-bold text-white">
                {playStatus === 'VICTORY'
                  ? 'Victoire !'
                  : playStatus === 'GAME_OVER'
                  ? 'Partie terminée'
                  : 'Jeu en pause'}
              </h2>
              <p className="font-mono-tabular mt-2 text-xs text-slate-300">
                Score : {hud.score} · Temps : {hud.elapsedSeconds.toFixed(1)}s
              </p>

              <div className="mt-5 flex items-center justify-center gap-2.5">
                {playStatus === 'PAUSED' ? (
                  <button
                    type="button"
                    onClick={handlePlay}
                    className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                  >
                    Reprendre
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleRestartPlay}
                    className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                  >
                    Rejouer
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleStop}
                  className="rounded-lg border border-white/12 bg-white/5 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-white/10 cursor-pointer"
                >
                  Retour éditeur
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ToolButton({
  active,
  disabled,
  onClick,
  title,
  icon,
  label,
}: {
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
  title: string;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      title={title}
      className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 ${
        active
          ? 'bg-sky-500/18 text-sky-300'
          : 'text-slate-400 hover:bg-white/6 hover:text-white'
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

function PadButton({
  label,
  wide,
  onState,
}: {
  label: string;
  wide?: boolean;
  onState: (down: boolean) => void;
}) {
  return (
    <button
      type="button"
      onPointerDown={() => onState(true)}
      onPointerUp={() => onState(false)}
      onPointerLeave={() => onState(false)}
      onPointerCancel={() => onState(false)}
      className={`flex h-10 items-center justify-center rounded-lg border border-white/15 bg-[#141923]/90 text-xs font-semibold text-white active:bg-sky-500 active:text-slate-950 cursor-pointer ${
        wide ? 'px-3.5' : 'w-10'
      }`}
    >
      {label}
    </button>
  );
}
