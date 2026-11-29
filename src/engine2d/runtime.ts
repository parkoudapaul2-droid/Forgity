import type {
  EngineHUDState,
  Entity2D,
  GameProject,
  PlayStatus,
  RuntimeEntityState,
  RuntimeParticle,
  RuntimeProjectile,
  Scene2D,
} from '../types/engine2d';
import { soundEngine } from './audio';
import {
  isSolidBody,
  overlapsAABB,
  resolveDynamicVsSolidsX,
  resolveDynamicVsSolidsY,
} from './physics';

export interface InputSnapshot {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jump: boolean;
  jumpPressed: boolean;
  action: boolean;
  actionPressed: boolean;
}

type CompiledScriptFn = (
  entity: RuntimeEntityState,
  dt: number,
  input: InputSnapshot,
  api: {
    spawnParticles: (x: number, y: number, color: string, count?: number) => void;
    shake: (amount: number) => void;
    addScore: (pts: number) => void;
    findByTag: (tag: string) => RuntimeEntityState | undefined;
    findPlayer: () => RuntimeEntityState | undefined;
    time: number;
  }
) => void;

export class GameRuntime2D {
  public project: GameProject;
  public currentSceneIndex = 0;
  public entities: RuntimeEntityState[] = [];
  public particles: RuntimeParticle[] = [];
  public projectiles: RuntimeProjectile[] = [];
  public status: PlayStatus = 'EDITING';

  public score = 0;
  public lives = 3;
  public elapsedSeconds = 0;
  public scriptError: string | null = null;

  public cameraX = 640;
  public cameraY = 360;
  public shakeTimer = 0;
  public shakeIntensity = 0;

  private keysDown = new Set<string>();
  private virtualInput = {
    left: false,
    right: false,
    up: false,
    down: false,
    jump: false,
    action: false,
  };
  private prevJump = false;
  private prevAction = false;
  private compiledScripts = new Map<string, CompiledScriptFn>();

  constructor(project: GameProject) {
    this.project = project;
    this.loadScene(project.activeSceneIndex ?? 0, true);
  }

  public get activeScene(): Scene2D {
    return this.project.scenes[this.currentSceneIndex] ?? this.project.scenes[0];
  }

  public setKey(code: string, pressed: boolean) {
    if (pressed) {
      this.keysDown.add(code);
    } else {
      this.keysDown.delete(code);
    }
  }

  public setVirtualButton(
    btn: keyof typeof this.virtualInput,
    pressed: boolean
  ) {
    this.virtualInput[btn] = pressed;
  }

  public clearInputs() {
    this.keysDown.clear();
    this.virtualInput = {
      left: false,
      right: false,
      up: false,
      down: false,
      jump: false,
      action: false,
    };
    this.prevJump = false;
    this.prevAction = false;
  }

  public getInputSnapshot(): InputSnapshot {
    const left =
      this.keysDown.has('ArrowLeft') ||
      this.keysDown.has('KeyA') ||
      this.keysDown.has('KeyQ') ||
      this.virtualInput.left;
    const right =
      this.keysDown.has('ArrowRight') ||
      this.keysDown.has('KeyD') ||
      this.virtualInput.right;
    const up =
      this.keysDown.has('ArrowUp') ||
      this.keysDown.has('KeyW') ||
      this.keysDown.has('KeyZ') ||
      this.virtualInput.up;
    const down =
      this.keysDown.has('ArrowDown') ||
      this.keysDown.has('KeyS') ||
      this.virtualInput.down;
    const jump =
      up || this.keysDown.has('Space') || this.virtualInput.jump;
    const action =
      this.keysDown.has('Space') ||
      this.keysDown.has('KeyF') ||
      this.keysDown.has('Enter') ||
      this.virtualInput.action;

    const jumpPressed = jump && !this.prevJump;
    const actionPressed = action && !this.prevAction;
    this.prevJump = jump;
    this.prevAction = action;

    return { left, right, up, down, jump, jumpPressed, action, actionPressed };
  }

  public syncFromProject(project: GameProject, resetRuntime = false) {
    this.project = project;
    if (resetRuntime || this.status === 'EDITING') {
      this.loadScene(project.activeSceneIndex ?? 0, true);
    }
  }

  public loadScene(sceneIndex: number, resetScoreAndLives = false) {
    const idx = Math.max(0, Math.min(sceneIndex, this.project.scenes.length - 1));
    this.currentSceneIndex = idx;
    const scene = this.activeScene;
    if (resetScoreAndLives) {
      this.score = 0;
      this.lives = this.project.initialLives ?? 3;
      this.elapsedSeconds = 0;
    }
    this.particles = [];
    this.projectiles = [];
    this.scriptError = null;
    this.compiledScripts.clear();

    this.entities = scene.entities.map((e) => this.toRuntimeEntity(e));

    // Compile custom scripts safely
    for (const ent of this.entities) {
      if (ent.script && ent.script.trim().length > 0) {
        try {
          const fn = new Function(
            'entity',
            'dt',
            'input',
            'api',
            ent.script
          ) as CompiledScriptFn;
          this.compiledScripts.set(ent.id, fn);
        } catch (err) {
          this.scriptError = `Script « ${ent.name} » : ${
            err instanceof Error ? err.message : String(err)
          }`;
        }
      }
    }

    // Center camera initially
    const follow = scene.camera.followEntityId
      ? this.entities.find((e) => e.id === scene.camera.followEntityId)
      : undefined;
    if (follow) {
      this.cameraX = follow.x + follow.width / 2;
      this.cameraY = follow.y + follow.height / 2;
    } else {
      this.cameraX = scene.worldWidth / 2;
      this.cameraY = scene.worldHeight / 2;
    }
  }

  private toRuntimeEntity(e: Entity2D): RuntimeEntityState {
    return {
      ...e,
      behaviorConfig: { ...e.behaviorConfig },
      spawnX: e.x,
      spawnY: e.y,
      isGrounded: false,
      coyoteTimer: 0,
      facing: 1,
      patrolOriginX: e.x,
      patrolOriginY: e.y,
      patrolPhase: 0,
      fireCooldown: 0.4,
      invulnTimer: 0,
      collected: false,
      destroyed: false,
      flashTimer: 0,
      animTime: 0,
      prevX: e.x,
      prevY: e.y,
    };
  }

  public startGame() {
    this.clearInputs();
    this.loadScene(this.project.activeSceneIndex ?? 0, true);
    this.status = 'PLAYING';
  }

  public togglePause() {
    if (this.status === 'PLAYING') {
      this.status = 'PAUSED';
    } else if (this.status === 'PAUSED') {
      this.status = 'PLAYING';
    }
  }

  public stopToEditor() {
    this.clearInputs();
    this.status = 'EDITING';
    this.loadScene(this.project.activeSceneIndex ?? 0, true);
  }

  public spawnParticles(
    x: number,
    y: number,
    color: string,
    count = 12,
    speed = 180,
    gravity = 240
  ) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const mag = speed * (0.35 + Math.random() * 0.75);
      const maxLife = 0.28 + Math.random() * 0.35;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * mag,
        vy: Math.sin(angle) * mag - 40,
        size: 3 + Math.random() * 4,
        color,
        life: maxLife,
        maxLife,
        gravity,
      });
    }
  }

  public triggerShake(intensity: number, duration = 0.2) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  public step(dtRaw: number, viewportWidth: number, viewportHeight: number) {
    if (this.status !== 'PLAYING') return;

    const dt = Math.min(dtRaw, 0.033);
    this.elapsedSeconds += dt;
    const scene = this.activeScene;
    const input = this.getInputSnapshot();

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      if (this.shakeTimer === 0) this.shakeIntensity = 0;
    }

    // 1. Update timers, behaviors & scripts
    for (const ent of this.entities) {
      if (ent.destroyed || ent.collected) continue;
      ent.prevX = ent.x;
      ent.prevY = ent.y;
      ent.animTime += dt;
      if (ent.invulnTimer > 0) ent.invulnTimer = Math.max(0, ent.invulnTimer - dt);
      if (ent.flashTimer > 0) ent.flashTimer = Math.max(0, ent.flashTimer - dt);
      if (ent.coyoteTimer > 0) ent.coyoteTimer = Math.max(0, ent.coyoteTimer - dt);

      this.runEntityBehavior(ent, dt, input);

      // Run custom user script if present
      const fn = this.compiledScripts.get(ent.id);
      if (fn) {
        try {
          fn(ent, dt, input, {
            spawnParticles: (x, y, color, count = 10) =>
              this.spawnParticles(x, y, color, count),
            shake: (amount) => this.triggerShake(amount),
            addScore: (pts) => {
              this.score += pts;
            },
            findByTag: (tag) =>
              this.entities.find((o) => !o.destroyed && o.tag === tag),
            findPlayer: () =>
              this.entities.find(
                (o) =>
                  !o.destroyed &&
                  (o.behavior === 'player_platformer' ||
                    o.behavior === 'player_topdown')
              ),
            time: this.elapsedSeconds,
          });
        } catch (err) {
          this.scriptError = `Erreur script (${ent.name}) : ${
            err instanceof Error ? err.message : String(err)
          }`;
          this.compiledScripts.delete(ent.id);
        }
      }
    }

    // 2. Integrate physics for dynamic bodies
    const solids = this.entities.filter((e) => isSolidBody(e));

    for (const ent of this.entities) {
      if (ent.destroyed || ent.collected || ent.bodyType !== 'dynamic') continue;

      ent.vx += scene.gravityX * ent.gravityScale * dt;
      ent.vy += scene.gravityY * ent.gravityScale * dt;

      // Apply damping/friction when grounded or in topdown
      if (ent.behavior === 'player_topdown') {
        const drag = Math.pow(1 - Math.min(0.95, ent.friction * 0.22), dt * 60);
        ent.vx *= drag;
        ent.vy *= drag;
      }

      // Move X
      ent.x += ent.vx * dt;
      resolveDynamicVsSolidsX(ent, solids, (hit) =>
        this.onSolidCollision(ent, hit, 'side')
      );

      // Move Y
      const wasGrounded = ent.isGrounded;
      ent.isGrounded = false;
      ent.y += ent.vy * dt;
      resolveDynamicVsSolidsY(ent, solids, (hit, side) =>
        this.onSolidCollision(ent, hit, side)
      );
      if (wasGrounded && !ent.isGrounded && ent.vy >= 0) {
        ent.coyoteTimer = 0.1;
      }

      // World boundaries
      if (ent.x < 0) {
        ent.x = 0;
        ent.vx = ent.restitution > 0.15 ? Math.abs(ent.vx) * ent.restitution : 0;
      } else if (ent.x + ent.width > scene.worldWidth) {
        ent.x = scene.worldWidth - ent.width;
        ent.vx = ent.restitution > 0.15 ? -Math.abs(ent.vx) * ent.restitution : 0;
      }

      if (ent.y < 0) {
        ent.y = 0;
        ent.vy = ent.restitution > 0.15 ? Math.abs(ent.vy) * ent.restitution : 0;
      } else if (ent.y > scene.worldHeight + 120) {
        // Fell out of world bounds
        if (
          ent.behavior === 'player_platformer' ||
          ent.behavior === 'player_topdown'
        ) {
          this.damagePlayer(ent);
        } else if (ent.restitution > 0.3) {
          ent.y = scene.worldHeight - ent.height;
          ent.vy = -Math.abs(ent.vy) * ent.restitution;
        }
      }
    }

    // 3. Evaluate trigger/overlap interactions (collectibles, hazards, goals, enemies)
    const players = this.entities.filter(
      (e) =>
        !e.destroyed &&
        (e.behavior === 'player_platformer' || e.behavior === 'player_topdown')
    );

    for (const player of players) {
      const pBox = {
        x: player.x,
        y: player.y,
        w: player.width,
        h: player.height,
      };

      for (const other of this.entities) {
        if (other.id === player.id || other.destroyed || other.collected || !other.visible) {
          continue;
        }
        const oBox = {
          x: other.x,
          y: other.y,
          w: other.width,
          h: other.height,
        };
        if (!overlapsAABB(pBox, oBox)) continue;

        if (other.behavior === 'collectible') {
          other.collected = true;
          this.score += other.behaviorConfig.points || 10;
          soundEngine.playCoin();
          this.spawnParticles(
            other.x + other.width / 2,
            other.y + other.height / 2,
            other.color,
            14
          );
        } else if (other.behavior === 'bounce_pad') {
          const force = other.behaviorConfig.bounceForce || 640;
          player.vy = -Math.abs(force);
          player.isGrounded = false;
          other.flashTimer = 0.12;
          soundEngine.playBounce();
          this.spawnParticles(
            other.x + other.width / 2,
            other.y,
            other.color,
            10,
            140
          );
        } else if (
          other.behavior === 'hazard' ||
          other.behavior === 'patrol_horizontal' ||
          other.behavior === 'patrol_vertical'
        ) {
          // Stomp enemy from above in platformer mode!
          const isStomp =
            player.behavior === 'player_platformer' &&
            (other.behavior === 'patrol_horizontal' ||
              other.behavior === 'patrol_vertical') &&
            player.vy > 40 &&
            player.y + player.height - player.vy * dt <= other.y + other.height * 0.45;

          if (isStomp) {
            other.destroyed = true;
            player.vy = -Math.max(360, player.behaviorConfig.jumpForce * 0.72);
            this.score += other.behaviorConfig.points || 25;
            soundEngine.playBreak();
            this.spawnParticles(
              other.x + other.width / 2,
              other.y + other.height / 2,
              other.color,
              18
            );
            this.triggerShake(4, 0.12);
          } else {
            this.damagePlayer(player);
          }
        } else if (other.behavior === 'goal') {
          this.score += other.behaviorConfig.points || 100;
          soundEngine.playVictory();
          this.spawnParticles(
            other.x + other.width / 2,
            other.y + other.height / 2,
            other.color,
            26,
            240
          );
          if (this.currentSceneIndex + 1 < this.project.scenes.length) {
            this.loadScene(this.currentSceneIndex + 1, false);
          } else {
            this.status = 'VICTORY';
          }
          return;
        }
      }
    }

    // 4. Update projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      proj.x += proj.vx * dt;
      proj.y += proj.vy * dt;
      proj.life -= dt;

      if (
        proj.life <= 0 ||
        proj.x < -50 ||
        proj.y < -50 ||
        proj.x > scene.worldWidth + 50 ||
        proj.y > scene.worldHeight + 50
      ) {
        this.projectiles.splice(i, 1);
        continue;
      }

      const projBox = {
        x: proj.x - proj.radius,
        y: proj.y - proj.radius,
        w: proj.radius * 2,
        h: proj.radius * 2,
      };

      let hitSomething = false;
      for (const ent of this.entities) {
        if (ent.destroyed || ent.collected || !ent.visible) continue;
        if (
          !overlapsAABB(projBox, {
            x: ent.x,
            y: ent.y,
            w: ent.width,
            h: ent.height,
          })
        ) {
          continue;
        }

        if (proj.fromPlayer) {
          if (
            ent.behavior === 'patrol_horizontal' ||
            ent.behavior === 'patrol_vertical' ||
            ent.behavior === 'turret' ||
            ent.behavior === 'breakable_brick'
          ) {
            ent.destroyed = true;
            this.score += ent.behaviorConfig.points || 20;
            soundEngine.playBreak();
            this.spawnParticles(
              ent.x + ent.width / 2,
              ent.y + ent.height / 2,
              ent.color,
              16
            );
            hitSomething = true;
            break;
          } else if (
            ent.bodyType === 'static' &&
            ent.behavior !== 'player_platformer' &&
            ent.behavior !== 'player_topdown'
          ) {
            this.spawnParticles(proj.x, proj.y, proj.color, 6, 90);
            hitSomething = true;
            break;
          }
        } else {
          if (
            ent.behavior === 'player_platformer' ||
            ent.behavior === 'player_topdown'
          ) {
            this.damagePlayer(ent);
            hitSomething = true;
            break;
          } else if (ent.bodyType === 'static') {
            this.spawnParticles(proj.x, proj.y, proj.color, 5, 80);
            hitSomething = true;
            break;
          }
        }
      }

      if (hitSomething) {
        this.projectiles.splice(i, 1);
      }
    }

    // 5. Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.vy += pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
      }
    }

    // 6. Camera follow & smoothing
    const followId = scene.camera.followEntityId;
    const target = followId
      ? this.entities.find((e) => e.id === followId && !e.destroyed)
      : players[0];

    if (target) {
      const tx = target.x + target.width / 2;
      const ty = target.y + target.height / 2;
      const lerp = 1 - Math.exp(-Math.max(1, scene.camera.smoothing) * dt);
      this.cameraX += (tx - this.cameraX) * lerp;
      this.cameraY += (ty - this.cameraY) * lerp;

      if (scene.camera.boundsClamp) {
        const halfW = viewportWidth / (2 * scene.camera.zoom);
        const halfH = viewportHeight / (2 * scene.camera.zoom);
        if (scene.worldWidth > halfW * 2) {
          this.cameraX = Math.max(halfW, Math.min(scene.worldWidth - halfW, this.cameraX));
        } else {
          this.cameraX = scene.worldWidth / 2;
        }
        if (scene.worldHeight > halfH * 2) {
          this.cameraY = Math.max(halfH, Math.min(scene.worldHeight - halfH, this.cameraY));
        } else {
          this.cameraY = scene.worldHeight / 2;
        }
      }
    }
  }

  private onSolidCollision(
    mover: RuntimeEntityState,
    hit: RuntimeEntityState,
    side: 'side' | 'top' | 'bottom'
  ) {
    if (hit.behavior === 'breakable_brick' && mover.restitution > 0.4) {
      hit.destroyed = true;
      this.score += hit.behaviorConfig.points || 15;
      soundEngine.playBreak();
      this.spawnParticles(
        hit.x + hit.width / 2,
        hit.y + hit.height / 2,
        hit.color,
        14
      );
      return;
    }

    if (hit.behavior === 'bounce_pad' && side === 'bottom') {
      const force = hit.behaviorConfig.bounceForce || 640;
      mover.vy = -Math.abs(force);
      mover.isGrounded = false;
      hit.flashTimer = 0.12;
      soundEngine.playBounce();
      this.spawnParticles(
        hit.x + hit.width / 2,
        hit.y,
        hit.color,
        10,
        140
      );
    }

    if (
      hit.behavior === 'hazard' &&
      (mover.behavior === 'player_platformer' ||
        mover.behavior === 'player_topdown')
    ) {
      this.damagePlayer(mover);
    }
  }

  private runEntityBehavior(
    ent: RuntimeEntityState,
    dt: number,
    input: InputSnapshot
  ) {
    const cfg = ent.behaviorConfig;

    switch (ent.behavior) {
      case 'player_platformer': {
        const speed = cfg.speed || 260;
        const jumpForce = cfg.jumpForce || 540;
        let moveDir = 0;
        if (input.left) moveDir -= 1;
        if (input.right) moveDir += 1;

        if (moveDir !== 0) {
          ent.facing = moveDir > 0 ? 1 : -1;
          ent.vx = moveDir * speed;
        } else {
          ent.vx *= Math.pow(0.08, dt * 10);
          if (Math.abs(ent.vx) < 4) ent.vx = 0;
        }

        if (input.jumpPressed && (ent.isGrounded || ent.coyoteTimer > 0)) {
          ent.vy = -jumpForce;
          ent.isGrounded = false;
          ent.coyoteTimer = 0;
          soundEngine.playJump();
          this.spawnParticles(
            ent.x + ent.width / 2,
            ent.y + ent.height,
            '#94A3B8',
            6,
            90,
            180
          );
        }

        if (cfg.shootEnabled && input.actionPressed && ent.fireCooldown <= 0) {
          ent.fireCooldown = 0.25;
          soundEngine.playShoot();
          this.projectiles.push({
            id: `p_${Date.now()}_${Math.random()}`,
            x: ent.x + ent.width / 2 + ent.facing * (ent.width / 2 + 6),
            y: ent.y + ent.height / 2,
            vx: ent.facing * (cfg.projectileSpeed || 520),
            vy: 0,
            radius: 5,
            color: '#38BDF8',
            fromPlayer: true,
            life: 1.4,
          });
        }
        if (ent.fireCooldown > 0) ent.fireCooldown -= dt;
        break;
      }

      case 'player_topdown': {
        const speed = cfg.speed || 280;
        let dx = 0;
        let dy = 0;
        if (input.left) dx -= 1;
        if (input.right) dx += 1;
        if (input.up) dy -= 1;
        if (input.down) dy += 1;

        if (dx !== 0 || dy !== 0) {
          const len = Math.hypot(dx, dy);
          dx /= len;
          dy /= len;
          ent.vx = dx * speed;
          ent.vy = dy * speed;
          ent.rotation = Math.atan2(dy, dx);
        }

        if (ent.fireCooldown > 0) ent.fireCooldown -= dt;
        if ((cfg.shootEnabled ?? true) && input.action && ent.fireCooldown <= 0) {
          ent.fireCooldown = cfg.fireInterval || 0.22;
          const ang = ent.rotation;
          const pSpeed = cfg.projectileSpeed || 580;
          soundEngine.playShoot();
          this.projectiles.push({
            id: `p_${Date.now()}_${Math.random()}`,
            x: ent.x + ent.width / 2 + Math.cos(ang) * (ent.width * 0.6),
            y: ent.y + ent.height / 2 + Math.sin(ang) * (ent.height * 0.6),
            vx: Math.cos(ang) * pSpeed,
            vy: Math.sin(ang) * pSpeed,
            radius: 5,
            color: '#38BDF8',
            fromPlayer: true,
            life: 1.5,
          });
        }
        break;
      }

      case 'patrol_horizontal': {
        const speed = cfg.speed || 90;
        const dist = cfg.patrolDistance || 140;
        ent.patrolPhase += (speed / Math.max(20, dist)) * dt * Math.PI;
        const nextX =
          ent.patrolOriginX + (Math.sin(ent.patrolPhase) * 0.5 + 0.5) * dist;
        ent.facing = nextX >= ent.x ? 1 : -1;
        ent.x = nextX;
        break;
      }

      case 'patrol_vertical': {
        const speed = cfg.speed || 90;
        const dist = cfg.patrolDistance || 120;
        ent.patrolPhase += (speed / Math.max(20, dist)) * dt * Math.PI;
        ent.y = ent.patrolOriginY + (Math.sin(ent.patrolPhase) * 0.5 + 0.5) * dist;
        break;
      }

      case 'turret': {
        ent.fireCooldown -= dt;
        if (ent.fireCooldown <= 0) {
          ent.fireCooldown = Math.max(0.3, cfg.fireInterval || 1.8);
          const rad = ((cfg.fireAngleDeg ?? 180) * Math.PI) / 180;
          const pSpeed = cfg.projectileSpeed || 320;
          this.projectiles.push({
            id: `t_${Date.now()}_${Math.random()}`,
            x: ent.x + ent.width / 2 + Math.cos(rad) * (ent.width * 0.6),
            y: ent.y + ent.height / 2 + Math.sin(rad) * (ent.height * 0.6),
            vx: Math.cos(rad) * pSpeed,
            vy: Math.sin(rad) * pSpeed,
            radius: 5.5,
            color: '#F43F5E',
            fromPlayer: false,
            life: 2.6,
          });
        }
        break;
      }

      default:
        break;
    }
  }

  private damagePlayer(player: RuntimeEntityState) {
    if (player.invulnTimer > 0 || this.status !== 'PLAYING') return;
    this.lives -= 1;
    soundEngine.playHit();
    this.triggerShake(9, 0.28);
    this.spawnParticles(
      player.x + player.width / 2,
      player.y + player.height / 2,
      '#F43F5E',
      22,
      240
    );

    if (this.lives <= 0) {
      this.lives = 0;
      this.status = 'GAME_OVER';
      soundEngine.playGameOver();
    } else {
      player.x = player.spawnX;
      player.y = player.spawnY;
      player.vx = 0;
      player.vy = 0;
      player.invulnTimer = 1.4;
    }
  }

  public getHUDState(fps: number): EngineHUDState {
    return {
      status: this.status,
      score: this.score,
      lives: this.lives,
      elapsedSeconds: this.elapsedSeconds,
      fps,
      entityCount: this.entities.filter((e) => !e.destroyed && !e.collected).length,
      particleCount: this.particles.length,
      sceneName: this.activeScene.name,
      sceneIndex: this.currentSceneIndex,
      totalScenes: this.project.scenes.length,
      scriptError: this.scriptError,
    };
  }
}
