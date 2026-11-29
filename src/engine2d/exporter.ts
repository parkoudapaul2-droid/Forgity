import type { GameProject } from '../types/engine2d';

export function exportProjectJSON(project: GameProject) {
  const json = JSON.stringify(project, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slugify(project.title)}.forge2d.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportStandaloneHTML5(project: GameProject) {
  const safeData = JSON.stringify(project).replace(/<\/script>/gi, '<\\/script>');
  const titleSafe = project.title.replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const html = `<!doctype html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${titleSafe} — Jeu 2D HTML5</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: #0b0f17;
      color: #f1f5f9;
      font-family: system-ui, -apple-system, sans-serif;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      overflow: hidden;
    }
    .bar {
      width: min(100vw, 1120px);
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 12px 16px;
      font-size: 14px;
      font-variant-numeric: tabular-nums;
    }
    .stage {
      position: relative;
      width: min(100vw - 24px, 1120px);
      aspect-ratio: 16 / 9;
      border-radius: 10px;
      overflow: hidden;
      border: 1px solid rgba(255,255,255,0.12);
      background: #0f172a;
    }
    canvas { width: 100%; height: 100%; display: block; }
    .overlay {
      position: absolute; inset: 0;
      display: none; align-items: center; justify-content: center;
      flex-direction: column; gap: 12px;
      background: rgba(11, 15, 23, 0.8);
      backdrop-filter: blur(4px);
    }
    .overlay.open { display: flex; }
    button {
      background: #10b981; color: #052e16; border: 0; border-radius: 8px;
      padding: 10px 20px; font-weight: 700; cursor: pointer; font-size: 14px;
    }
    button:hover { background: #34d399; }
  </style>
</head>
<body>
  <div class="bar">
    <strong>${titleSafe}</strong>
    <div id="hud">Score : 0 · Vies : 3</div>
  </div>
  <div class="stage">
    <canvas id="game" width="1280" height="720"></canvas>
    <div id="overlay" class="overlay">
      <h2 id="ov-title">Victoire !</h2>
      <p id="ov-sub">Score final : 0</p>
      <button onclick="restartGame()">Rejouer</button>
    </div>
  </div>
  <script>
    const PROJECT = ${safeData};
    const canvas = document.getElementById('game');
    const ctx = canvas.getContext('2d');
    const hudEl = document.getElementById('hud');
    const ovEl = document.getElementById('overlay');
    const ovTitle = document.getElementById('ov-title');
    const ovSub = document.getElementById('ov-sub');

    const keys = new Set();
    let prevJump = false, prevAction = false;
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault();
      keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => keys.delete(e.code));

    let sceneIdx = PROJECT.activeSceneIndex || 0;
    let score = 0, lives = PROJECT.initialLives || 3, elapsed = 0;
    let status = 'PLAYING';
    let entities = [], particles = [], projectiles = [];
    let camX = 640, camY = 360;

    function loadScene(idx, resetAll) {
      sceneIdx = Math.max(0, Math.min(idx, PROJECT.scenes.length - 1));
      const sc = PROJECT.scenes[sceneIdx];
      if (resetAll) { score = 0; lives = PROJECT.initialLives || 3; elapsed = 0; }
      particles = []; projectiles = [];
      entities = sc.entities.map(e => ({
        ...e,
        behaviorConfig: { ...(e.behaviorConfig || {}) },
        spawnX: e.x, spawnY: e.y, prevX: e.x, prevY: e.y,
        isGrounded: false, coyoteTimer: 0, facing: 1,
        patrolOriginX: e.x, patrolOriginY: e.y, patrolPhase: 0,
        fireCooldown: 0.4, invulnTimer: 0, collected: false, destroyed: false, animTime: 0
      }));
      camX = sc.worldWidth / 2; camY = sc.worldHeight / 2;
      ovEl.classList.remove('open');
      status = 'PLAYING';
    }

    function restartGame() { loadScene(0, true); }

    function overlaps(a, b) {
      return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
    }

    function burst(x, y, color, count) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 60 + Math.random() * 140;
        particles.push({ x, y, vx: Math.cos(a)*sp, vy: Math.sin(a)*sp - 40, color, size: 4, life: 0.4, maxLife: 0.4 });
      }
    }

    function damagePlayer(pl) {
      if (pl.invulnTimer > 0) return;
      lives--;
      burst(pl.x + pl.width/2, pl.y + pl.height/2, '#f43f5e', 18);
      if (lives <= 0) {
        status = 'GAME_OVER';
        ovTitle.textContent = 'Partie terminée';
        ovSub.textContent = 'Score : ' + score;
        ovEl.classList.add('open');
      } else {
        pl.x = pl.spawnX; pl.y = pl.spawnY; pl.vx = 0; pl.vy = 0; pl.invulnTimer = 1.4;
      }
    }

    function step(dt) {
      if (status !== 'PLAYING') return;
      const sc = PROJECT.scenes[sceneIdx];
      elapsed += dt;
      const left = keys.has('ArrowLeft') || keys.has('KeyA') || keys.has('KeyQ');
      const right = keys.has('ArrowRight') || keys.has('KeyD');
      const up = keys.has('ArrowUp') || keys.has('KeyW') || keys.has('KeyZ');
      const down = keys.has('ArrowDown') || keys.has('KeyS');
      const jump = up || keys.has('Space');
      const action = keys.has('Space') || keys.has('KeyF');
      const jumpPressed = jump && !prevJump;
      const actionPressed = action && !prevAction;
      prevJump = jump; prevAction = action;

      for (const e of entities) {
        if (e.destroyed || e.collected) continue;
        e.prevX = e.x; e.prevY = e.y; e.animTime += dt;
        if (e.invulnTimer > 0) e.invulnTimer = Math.max(0, e.invulnTimer - dt);
        if (e.coyoteTimer > 0) e.coyoteTimer = Math.max(0, e.coyoteTimer - dt);
        const cfg = e.behaviorConfig || {};
        if (e.behavior === 'player_platformer') {
          const dir = (right ? 1 : 0) - (left ? 1 : 0);
          if (dir !== 0) { e.facing = dir; e.vx = dir * (cfg.speed || 270); }
          else { e.vx *= 0.82; if (Math.abs(e.vx) < 4) e.vx = 0; }
          if (jumpPressed && (e.isGrounded || e.coyoteTimer > 0)) {
            e.vy = -(cfg.jumpForce || 550); e.isGrounded = false; e.coyoteTimer = 0;
          }
          if (cfg.shootEnabled && actionPressed && e.fireCooldown <= 0) {
            e.fireCooldown = 0.25;
            projectiles.push({ x: e.x + e.width/2, y: e.y + e.height/2, vx: e.facing * 520, vy: 0, r: 5, color: '#38bdf8', fromPlayer: true, life: 1.5 });
          }
          if (e.fireCooldown > 0) e.fireCooldown -= dt;
        } else if (e.behavior === 'player_topdown') {
          let dx = (right?1:0)-(left?1:0), dy = (down?1:0)-(up?1:0);
          if (dx || dy) { const l = Math.hypot(dx, dy); e.vx = (dx/l)*(cfg.speed||300); e.vy = (dy/l)*(cfg.speed||300); e.rotation = Math.atan2(dy, dx); }
          else { e.vx *= 0.85; e.vy *= 0.85; }
          if (e.fireCooldown > 0) e.fireCooldown -= dt;
          if (action && e.fireCooldown <= 0) {
            e.fireCooldown = cfg.fireInterval || 0.22;
            projectiles.push({ x: e.x+e.width/2, y: e.y+e.height/2, vx: Math.cos(e.rotation)*600, vy: Math.sin(e.rotation)*600, r: 5, color: '#38bdf8', fromPlayer: true, life: 1.5 });
          }
        } else if (e.behavior === 'patrol_horizontal') {
          const sp = cfg.speed || 90, d = cfg.patrolDistance || 140;
          e.patrolPhase += (sp / Math.max(20, d)) * dt * Math.PI;
          e.x = e.patrolOriginX + (Math.sin(e.patrolPhase)*0.5 + 0.5) * d;
        } else if (e.behavior === 'patrol_vertical') {
          const sp = cfg.speed || 90, d = cfg.patrolDistance || 140;
          e.patrolPhase += (sp / Math.max(20, d)) * dt * Math.PI;
          e.y = e.patrolOriginY + (Math.sin(e.patrolPhase)*0.5 + 0.5) * d;
        } else if (e.behavior === 'turret') {
          e.fireCooldown -= dt;
          if (e.fireCooldown <= 0) {
            e.fireCooldown = cfg.fireInterval || 1.8;
            const rad = ((cfg.fireAngleDeg || 180) * Math.PI) / 180;
            projectiles.push({ x: e.x+e.width/2, y: e.y+e.height/2, vx: Math.cos(rad)*(cfg.projectileSpeed||320), vy: Math.sin(rad)*(cfg.projectileSpeed||320), r: 5, color: '#f43f5e', fromPlayer: false, life: 2.5 });
          }
        }
      }

      const solids = entities.filter(e => !e.destroyed && !e.collected && e.visible && (e.bodyType === 'static' || e.bodyType === 'dynamic' || e.bodyType === 'kinematic'));
      for (const m of entities) {
        if (m.destroyed || m.collected || m.bodyType !== 'dynamic') continue;
        m.vx += sc.gravityX * m.gravityScale * dt;
        m.vy += sc.gravityY * m.gravityScale * dt;
        m.x += m.vx * dt;
        for (const s of solids) {
          if (s.id === m.id || !overlaps(m, s)) continue;
          if (m.vx > 0) { m.x = s.x - m.width; m.vx = m.restitution > 0.15 ? -m.vx * m.restitution : 0; }
          else if (m.vx < 0) { m.x = s.x + s.width; m.vx = m.restitution > 0.15 ? -m.vx * m.restitution : 0; }
        }
        const wasG = m.isGrounded;
        m.isGrounded = false;
        m.y += m.vy * dt;
        for (const s of solids) {
          if (s.id === m.id || !overlaps(m, s)) continue;
          if (m.vy > 0) {
            m.y = s.y - m.height; m.isGrounded = true;
            if (s.bodyType === 'kinematic') m.x += s.x - s.prevX;
            const b = Math.max(m.restitution, s.restitution);
            m.vy = (b > 0.15 && Math.abs(m.vy) > 85) ? -m.vy * b : 0;
          } else if (m.vy < 0) {
            m.y = s.y + s.height;
            const b = Math.max(m.restitution, s.restitution);
            m.vy = b > 0.15 ? -m.vy * b : 0;
          }
        }
        if (wasG && !m.isGrounded && m.vy >= 0) m.coyoteTimer = 0.1;
        if (m.x < 0) { m.x = 0; m.vx = 0; }
        if (m.x + m.width > sc.worldWidth) { m.x = sc.worldWidth - m.width; m.vx = 0; }
        if (m.y > sc.worldHeight + 100 && (m.behavior === 'player_platformer' || m.behavior === 'player_topdown')) damagePlayer(m);
      }

      const players = entities.filter(e => !e.destroyed && (e.behavior === 'player_platformer' || e.behavior === 'player_topdown'));
      for (const pl of players) {
        for (const o of entities) {
          if (o.id === pl.id || o.destroyed || o.collected || !overlaps(pl, o)) continue;
          if (o.behavior === 'collectible') { o.collected = true; score += (o.behaviorConfig.points || 20); burst(o.x+o.width/2, o.y+o.height/2, o.color, 12); }
          else if (o.behavior === 'bounce_pad') { pl.vy = -(o.behaviorConfig.bounceForce || 680); pl.isGrounded = false; }
          else if (o.behavior === 'hazard' || o.behavior === 'patrol_horizontal' || o.behavior === 'patrol_vertical') { damagePlayer(pl); }
          else if (o.behavior === 'goal') {
            score += (o.behaviorConfig.points || 100);
            if (sceneIdx + 1 < PROJECT.scenes.length) { loadScene(sceneIdx + 1, false); return; }
            status = 'VICTORY'; ovTitle.textContent = 'Victoire !'; ovSub.textContent = 'Score final : ' + score; ovEl.classList.add('open'); return;
          }
        }
      }

      for (let i = projectiles.length - 1; i >= 0; i--) {
        const p = projectiles[i];
        p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
        if (p.life <= 0) { projectiles.splice(i, 1); continue; }
        for (const e of entities) {
          if (e.destroyed || e.collected) continue;
          if (p.x > e.x && p.x < e.x + e.width && p.y > e.y && p.y < e.y + e.height) {
            if (p.fromPlayer && (e.behavior === 'patrol_horizontal' || e.behavior === 'patrol_vertical' || e.behavior === 'turret' || e.behavior === 'breakable_brick')) {
              e.destroyed = true; score += 25; burst(e.x+e.width/2, e.y+e.height/2, e.color, 12); projectiles.splice(i, 1); break;
            } else if (!p.fromPlayer && (e.behavior === 'player_platformer' || e.behavior === 'player_topdown')) {
              damagePlayer(e); projectiles.splice(i, 1); break;
            }
          }
        }
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i]; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.life -= dt;
        if (pt.life <= 0) particles.splice(i, 1);
      }

      const target = players[0];
      if (target) {
        camX += ((target.x + target.width/2) - camX) * 0.14;
        camY += ((target.y + target.height/2) - camY) * 0.14;
        camX = Math.max(canvas.width/2, Math.min(sc.worldWidth - canvas.width/2, camX));
        camY = Math.max(canvas.height/2, Math.min(sc.worldHeight - canvas.height/2, camY));
      }
      hudEl.textContent = sc.name + ' · Score : ' + score + ' · Vies : ' + lives;
    }

    function draw() {
      const sc = PROJECT.scenes[sceneIdx];
      const g = ctx.createLinearGradient(0, 0, 0, canvas.height);
      g.addColorStop(0, sc.backgroundColor);
      g.addColorStop(1, sc.backgroundGradientTo || sc.backgroundColor);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.save();
      ctx.translate(canvas.width/2 - camX, canvas.height/2 - camY);
      for (const e of entities) {
        if (!e.visible || e.collected || e.destroyed) continue;
        ctx.save();
        ctx.translate(e.x + e.width/2, e.y + e.height/2);
        ctx.rotate(e.rotation || 0);
        ctx.fillStyle = e.color;
        if (e.shape === 'circle' || e.shape === 'coin' || e.shape === 'portal') {
          ctx.beginPath(); ctx.ellipse(0, 0, e.width/2, e.height/2, 0, 0, Math.PI*2); ctx.fill();
        } else {
          ctx.fillRect(-e.width/2, -e.height/2, e.width, e.height);
        }
        ctx.restore();
      }
      for (const p of projectiles) {
        ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI*2); ctx.fill();
      }
      for (const pt of particles) {
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color; ctx.fillRect(pt.x - 2, pt.y - 2, pt.size, pt.size);
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    }

    let last = performance.now();
    function loop(now) {
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      step(dt);
      draw();
      requestAnimationFrame(loop);
    }
    loadScene(0, true);
    requestAnimationFrame(loop);
  </script>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slugify(project.title)}.html`;
  a.click();
  URL.revokeObjectURL(url);
}

function slugify(str: string): string {
  return (
    str
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'jeu-forge-2d'
  );
}
