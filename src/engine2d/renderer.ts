import type {
  Entity2D,
  RuntimeEntityState,
  RuntimeParticle,
  RuntimeProjectile,
  Scene2D,
} from '../types/engine2d';

const imageCache = new Map<string, HTMLImageElement>();

function getCachedImage(dataUrl: string): HTMLImageElement | null {
  if (!dataUrl) return null;
  let img = imageCache.get(dataUrl);
  if (!img) {
    img = new Image();
    img.src = dataUrl;
    imageCache.set(dataUrl, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

export interface RenderViewportOptions {
  cameraX: number;
  cameraY: number;
  zoom: number;
  shakeOffsetX: number;
  shakeOffsetY: number;
  showGrid: boolean;
  gridSize: number;
  showColliders: boolean;
  selectedEntityId: string | null;
  isPlaying: boolean;
  drawPreviewRect: { x: number; y: number; w: number; h: number } | null;
}

export function renderScene2D(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  scene: Scene2D,
  entities: Array<Entity2D | RuntimeEntityState>,
  particles: RuntimeParticle[],
  projectiles: RuntimeProjectile[],
  opts: RenderViewportOptions
) {
  ctx.save();

  // 1. Background sky gradient
  const grad = ctx.createLinearGradient(0, 0, 0, canvasHeight);
  grad.addColorStop(0, scene.backgroundColor);
  grad.addColorStop(1, scene.backgroundGradientTo || scene.backgroundColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);

  // Subtle decorative starfield if enabled
  if (scene.showStars) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    for (let i = 0; i < 42; i++) {
      const sx = ((i * 197 + 53 - opts.cameraX * 0.12) % canvasWidth + canvasWidth) % canvasWidth;
      const sy = ((i * 131 + 29 - opts.cameraY * 0.08) % canvasHeight + canvasHeight) % canvasHeight;
      const r = i % 5 === 0 ? 1.8 : 1.1;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 2. Apply Camera Transform
  ctx.translate(
    canvasWidth / 2 + opts.shakeOffsetX,
    canvasHeight / 2 + opts.shakeOffsetY
  );
  ctx.scale(opts.zoom, opts.zoom);
  ctx.translate(-opts.cameraX, -opts.cameraY);

  // 3. World Bounds Frame
  ctx.save();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.lineWidth = 1.5 / opts.zoom;
  ctx.setLineDash([8 / opts.zoom, 6 / opts.zoom]);
  ctx.strokeRect(0, 0, scene.worldWidth, scene.worldHeight);
  ctx.restore();

  // 4. Editor Grid
  if (opts.showGrid && !opts.isPlaying) {
    const step = opts.gridSize;
    ctx.save();
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.055)';
    ctx.lineWidth = 1 / opts.zoom;
    for (let gx = 0; gx <= scene.worldWidth; gx += step) {
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, scene.worldHeight);
    }
    for (let gy = 0; gy <= scene.worldHeight; gy += step) {
      ctx.moveTo(0, gy);
      ctx.lineTo(scene.worldWidth, gy);
    }
    ctx.stroke();

    // Major grid lines every 4 cells
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.11)';
    const major = step * 4;
    for (let gx = 0; gx <= scene.worldWidth; gx += major) {
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, scene.worldHeight);
    }
    for (let gy = 0; gy <= scene.worldHeight; gy += major) {
      ctx.moveTo(0, gy);
      ctx.lineTo(scene.worldWidth, gy);
    }
    ctx.stroke();
    ctx.restore();
  }

  // 5. Sort and Render Entities
  const sorted = [...entities].sort((a, b) => a.zIndex - b.zIndex);
  for (const ent of sorted) {
    const runtime = ent as RuntimeEntityState;
    if (!ent.visible || runtime.collected || runtime.destroyed) continue;
    drawEntity(ctx, ent, runtime);

    if (opts.showColliders) {
      drawColliderOverlay(ctx, ent, opts.zoom);
    }
  }

  // 6. Render Projectiles
  for (const p of projectiles) {
    ctx.save();
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 7. Render Particles
  for (const pt of particles) {
    const alpha = Math.max(0, pt.life / pt.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    ctx.restore();
  }

  // 8. Draw-block tool preview
  if (opts.drawPreviewRect && !opts.isPlaying) {
    const r = opts.drawPreviewRect;
    ctx.save();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2 / opts.zoom;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeRect(r.x, r.y, r.w, r.h);
    ctx.restore();
  }

  // 9. Selection Gizmo in Editor Mode
  if (opts.selectedEntityId && !opts.isPlaying) {
    const sel = sorted.find((e) => e.id === opts.selectedEntityId);
    if (sel) {
      drawSelectionGizmo(ctx, sel, opts.zoom);
    }
  }

  ctx.restore();
}

function drawEntity(
  ctx: CanvasRenderingContext2D,
  ent: Entity2D,
  runtime: RuntimeEntityState
) {
  ctx.save();
  const cx = ent.x + ent.width / 2;
  const cy = ent.y + ent.height / 2;
  ctx.translate(cx, cy);
  if (ent.rotation !== 0) {
    ctx.rotate(ent.rotation);
  }
  const facing = runtime.facing ?? 1;
  if (facing === -1 && (ent.shape === 'player_bot' || ent.shape === 'enemy_slime')) {
    ctx.scale(-1, 1);
  }

  let alpha = ent.opacity;
  if (runtime.invulnTimer > 0 && Math.floor(runtime.invulnTimer * 18) % 2 === 0) {
    alpha *= 0.35;
  }
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

  const w = ent.width;
  const h = ent.height;
  const hw = w / 2;
  const hh = h / 2;

  // Custom uploaded sprite image if provided
  if (ent.imageDataUrl) {
    const img = getCachedImage(ent.imageDataUrl);
    if (img) {
      ctx.drawImage(img, -hw, -hh, w, h);
      ctx.restore();
      return;
    }
  }

  const fill = runtime.flashTimer > 0 ? '#FFFFFF' : ent.color;
  ctx.fillStyle = fill;
  ctx.strokeStyle = ent.strokeColor || 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1.5;

  switch (ent.shape) {
    case 'rectangle': {
      roundRect(ctx, -hw, -hh, w, h, Math.min(6, w * 0.15, h * 0.15));
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'brick': {
      roundRect(ctx, -hw, -hh, w, h, 4);
      ctx.fill();
      ctx.stroke();
      // Subtle highlight bevel
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(-hw + 3, -hh + 3, Math.max(0, w - 6), Math.min(4, h * 0.25));
      break;
    }
    case 'crate': {
      roundRect(ctx, -hw, -hh, w, h, 3);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-hw + 4, -hh + 4);
      ctx.lineTo(hw - 4, hh - 4);
      ctx.moveTo(hw - 4, -hh + 4);
      ctx.lineTo(-hw + 4, hh - 4);
      ctx.stroke();
      break;
    }
    case 'circle': {
      const rx = hw;
      const ry = hh;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Specular highlight
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.ellipse(-rx * 0.28, -ry * 0.28, rx * 0.26, ry * 0.18, -0.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'capsule': {
      const r = Math.min(hw, hh);
      roundRect(ctx, -hw, -hh, w, h, r);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'diamond': {
      ctx.beginPath();
      ctx.moveTo(0, -hh);
      ctx.lineTo(hw, 0);
      ctx.lineTo(0, hh);
      ctx.lineTo(-hw, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'triangle': {
      ctx.beginPath();
      ctx.moveTo(0, -hh);
      ctx.lineTo(hw, hh);
      ctx.lineTo(-hw, hh);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'star': {
      drawStar(ctx, 0, 0, 5, Math.min(hw, hh), Math.min(hw, hh) * 0.45);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'gem': {
      const bob = runtime.animTime ? Math.sin(runtime.animTime * 4) * 3 : 0;
      ctx.translate(0, bob);
      ctx.beginPath();
      ctx.moveTo(0, -hh);
      ctx.lineTo(hw * 0.85, -hh * 0.2);
      ctx.lineTo(hw * 0.6, hh * 0.65);
      ctx.lineTo(0, hh);
      ctx.lineTo(-hw * 0.6, hh * 0.65);
      ctx.lineTo(-hw * 0.85, -hh * 0.2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // Facet shine
      ctx.fillStyle = 'rgba(255,255,255,0.32)';
      ctx.beginPath();
      ctx.moveTo(0, -hh);
      ctx.lineTo(hw * 0.4, -hh * 0.15);
      ctx.lineTo(0, hh * 0.2);
      ctx.lineTo(-hw * 0.4, -hh * 0.15);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'coin': {
      const bob = runtime.animTime ? Math.sin(runtime.animTime * 4.5) * 2.5 : 0;
      ctx.translate(0, bob);
      const r = Math.min(hw, hh);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(-r * 0.14, -r * 0.45, r * 0.28, r * 0.9);
      break;
    }
    case 'spike': {
      const count = Math.max(1, Math.round(w / 18));
      const sw = w / count;
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const sx = -hw + i * sw;
        ctx.moveTo(sx, hh);
        ctx.lineTo(sx + sw / 2, -hh);
        ctx.lineTo(sx + sw, hh);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.3)';
      ctx.stroke();
      break;
    }
    case 'spring': {
      // Base plate
      ctx.fillStyle = '#475569';
      ctx.fillRect(-hw, hh - 6, w, 6);
      // Coils
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-hw * 0.55, hh - 6);
      ctx.lineTo(hw * 0.55, 0);
      ctx.lineTo(-hw * 0.55, -hh + 8);
      ctx.stroke();
      // Top pad
      ctx.fillStyle = fill;
      roundRect(ctx, -hw, -hh, w, 9, 3);
      ctx.fill();
      break;
    }
    case 'portal': {
      const pulse = runtime.animTime ? Math.sin(runtime.animTime * 4) * 0.08 + 1 : 1;
      ctx.scale(pulse, pulse);
      ctx.beginPath();
      ctx.ellipse(0, 0, hw, hh, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
      ctx.fill();
      ctx.strokeStyle = fill;
      ctx.lineWidth = 3.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(0, 0, hw * 0.62, hh * 0.62, 0, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.globalAlpha *= 0.7;
      ctx.fill();
      break;
    }
    case 'player_bot': {
      // Legs / feet
      const walk =
        runtime.animTime && Math.abs(runtime.vx || 0) > 15
          ? Math.sin(runtime.animTime * 16) * 4
          : 0;
      ctx.fillStyle = '#1E293B';
      roundRect(ctx, -hw * 0.6, hh - 9 + walk * 0.4, w * 0.34, 9, 3);
      ctx.fill();
      roundRect(ctx, hw * 0.22, hh - 9 - walk * 0.4, w * 0.34, 9, 3);
      ctx.fill();

      // Main torso/head
      ctx.fillStyle = fill;
      roundRect(ctx, -hw, -hh, w, h - 6, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Visor
      ctx.fillStyle = '#0F172A';
      roundRect(ctx, -hw * 0.4, -hh * 0.6, w * 0.72, h * 0.32, 4);
      ctx.fill();

      // Glowing eyes
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(-hw * 0.1, -hh * 0.45, 5, 6);
      ctx.fillRect(hw * 0.32, -hh * 0.45, 5, 6);
      break;
    }
    case 'spaceship': {
      ctx.beginPath();
      ctx.moveTo(hw, 0);
      ctx.lineTo(-hw * 0.7, -hh);
      ctx.lineTo(-hw * 0.35, 0);
      ctx.lineTo(-hw * 0.7, hh);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // Cockpit
      ctx.fillStyle = '#E0F2FE';
      ctx.beginPath();
      ctx.ellipse(hw * 0.15, 0, hw * 0.28, hh * 0.25, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'enemy_slime': {
      // Body dome
      ctx.beginPath();
      ctx.moveTo(-hw, hh);
      ctx.quadraticCurveTo(-hw, -hh, 0, -hh);
      ctx.quadraticCurveTo(hw, -hh, hw, hh);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.stroke();

      // Angry eyes
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(-hw * 0.25, 0, Math.max(3, w * 0.11), 0, Math.PI * 2);
      ctx.arc(hw * 0.35, 0, Math.max(3, w * 0.11), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(-hw * 0.2, 0, Math.max(1.8, w * 0.06), 0, Math.PI * 2);
      ctx.arc(hw * 0.4, 0, Math.max(1.8, w * 0.06), 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'turret': {
      // Base
      roundRect(ctx, -hw, -hh, w, h, 6);
      ctx.fill();
      ctx.stroke();
      // Barrel
      ctx.fillStyle = '#94A3B8';
      const angle = ((ent.behaviorConfig?.fireAngleDeg ?? 180) * Math.PI) / 180;
      ctx.rotate(angle);
      roundRect(ctx, 0, -4, hw + 10, 8, 2);
      ctx.fill();
      break;
    }
    case 'text': {
      ctx.fillStyle = fill;
      ctx.font = `600 ${Math.max(12, Math.round(h * 0.68))}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ent.textContent || ent.name, 0, 0);
      break;
    }
  }

  ctx.restore();
}

function drawColliderOverlay(
  ctx: CanvasRenderingContext2D,
  ent: Entity2D,
  zoom: number
) {
  ctx.save();
  ctx.strokeStyle =
    ent.bodyType === 'trigger'
      ? '#F59E0B'
      : ent.bodyType === 'dynamic'
      ? '#10B981'
      : ent.bodyType === 'kinematic'
      ? '#38BDF8'
      : 'rgba(148, 163, 184, 0.75)';
  ctx.lineWidth = 1.5 / zoom;
  ctx.setLineDash([4 / zoom, 3 / zoom]);
  ctx.strokeRect(ent.x, ent.y, ent.width, ent.height);
  ctx.restore();
}

function drawSelectionGizmo(
  ctx: CanvasRenderingContext2D,
  ent: Entity2D,
  zoom: number
) {
  ctx.save();
  const invZ = 1 / zoom;
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 1.75 * invZ;
  ctx.strokeRect(ent.x, ent.y, ent.width, ent.height);

  const handleSize = 7 * invZ;
  const points = getResizeHandles(ent);
  ctx.fillStyle = '#0D1017';
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 1.5 * invZ;

  for (const pt of points) {
    ctx.fillRect(
      pt.x - handleSize / 2,
      pt.y - handleSize / 2,
      handleSize,
      handleSize
    );
    ctx.strokeRect(
      pt.x - handleSize / 2,
      pt.y - handleSize / 2,
      handleSize,
      handleSize
    );
  }

  // Rotation knob above top-center
  const rotY = ent.y - 22 * invZ;
  const cx = ent.x + ent.width / 2;
  ctx.beginPath();
  ctx.moveTo(cx, ent.y);
  ctx.lineTo(cx, rotY);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, rotY, 4.5 * invZ, 0, Math.PI * 2);
  ctx.fillStyle = '#38BDF8';
  ctx.fill();

  ctx.restore();
}

export interface HandlePoint {
  id: 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
  x: number;
  y: number;
}

export function getResizeHandles(ent: Entity2D): HandlePoint[] {
  const { x, y, width: w, height: h } = ent;
  return [
    { id: 'nw', x, y },
    { id: 'n', x: x + w / 2, y },
    { id: 'ne', x: x + w, y },
    { id: 'e', x: x + w, y: y + h / 2 },
    { id: 'se', x: x + w, y: y + h },
    { id: 's', x: x + w / 2, y: y + h },
    { id: 'sw', x, y: y + h },
    { id: 'w', x, y: y + h / 2 },
  ];
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  spikes: number,
  outerRadius: number,
  innerRadius: number
) {
  let rot = (Math.PI / 2) * 3;
  const step = Math.PI / spikes;
  ctx.beginPath();
  ctx.moveTo(cx, cy - outerRadius);
  for (let i = 0; i < spikes; i++) {
    ctx.lineTo(cx + Math.cos(rot) * outerRadius, cy + Math.sin(rot) * outerRadius);
    rot += step;
    ctx.lineTo(cx + Math.cos(rot) * innerRadius, cy + Math.sin(rot) * innerRadius);
    rot += step;
  }
  ctx.lineTo(cx, cy - outerRadius);
  ctx.closePath();
}
