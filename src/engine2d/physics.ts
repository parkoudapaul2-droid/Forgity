import type { RuntimeEntityState } from '../types/engine2d';

export interface AABB {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function overlapsAABB(a: AABB, b: AABB): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function isSolidBody(entity: RuntimeEntityState): boolean {
  return (
    !entity.destroyed &&
    !entity.collected &&
    entity.visible &&
    (entity.bodyType === 'static' ||
      entity.bodyType === 'dynamic' ||
      entity.bodyType === 'kinematic')
  );
}

export function resolveDynamicVsSolidsX(
  mover: RuntimeEntityState,
  solids: RuntimeEntityState[],
  onHitEntity: (other: RuntimeEntityState) => void
) {
  for (const solid of solids) {
    if (solid.id === mover.id || !isSolidBody(solid)) continue;
    // Dynamic vs dynamic only softly pushes if both dynamic, or collides solidly against static/kinematic
    if (
      overlapsAABB(
        { x: mover.x, y: mover.y, w: mover.width, h: mover.height },
        { x: solid.x, y: solid.y, w: solid.width, h: solid.height }
      )
    ) {
      onHitEntity(solid);
      if (mover.vx > 0) {
        mover.x = solid.x - mover.width;
        if (mover.restitution > 0.15) {
          mover.vx = -mover.vx * mover.restitution;
        } else {
          mover.vx = 0;
        }
      } else if (mover.vx < 0) {
        mover.x = solid.x + solid.width;
        if (mover.restitution > 0.15) {
          mover.vx = -mover.vx * mover.restitution;
        } else {
          mover.vx = 0;
        }
      }
    }
  }
}

export function resolveDynamicVsSolidsY(
  mover: RuntimeEntityState,
  solids: RuntimeEntityState[],
  onHitEntity: (other: RuntimeEntityState, side: 'top' | 'bottom') => void
) {
  for (const solid of solids) {
    if (solid.id === mover.id || !isSolidBody(solid)) continue;
    if (
      overlapsAABB(
        { x: mover.x, y: mover.y, w: mover.width, h: mover.height },
        { x: solid.x, y: solid.y, w: solid.width, h: solid.height }
      )
    ) {
      if (mover.vy > 0) {
        mover.y = solid.y - mover.height;
        mover.isGrounded = true;
        onHitEntity(solid, 'bottom');

        // Carry along kinematic moving platforms
        if (solid.bodyType === 'kinematic') {
          mover.x += solid.x - solid.prevX;
        }

        const bounce = Math.max(mover.restitution, solid.restitution);
        if (bounce > 0.15 && Math.abs(mover.vy) > 85) {
          mover.vy = -mover.vy * bounce;
        } else {
          mover.vy = 0;
        }
      } else if (mover.vy < 0) {
        mover.y = solid.y + solid.height;
        onHitEntity(solid, 'top');
        const bounce = Math.max(mover.restitution, solid.restitution);
        if (bounce > 0.15) {
          mover.vy = -mover.vy * bounce;
        } else {
          mover.vy = 0;
        }
      }
    }
  }
}
