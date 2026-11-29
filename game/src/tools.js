// TIMBERFALL — tools + input. One job: turn mouse/keyboard into build actions.
// Tools: grab, wood/steel/rope beams, ball, wheel, erase, wrecking ball, wind, quake, bomb.

import { GRID, MATERIALS } from './config.js';
import { makeRng } from './random.js';

export class Tools {
  constructor(world, onAction) {
    this.world = world;
    this.onAction = onAction; // (kind, detail) -> audio + HUD flashes
    this.current = 'grab';
    this.mouse = { x: 0, y: 0, down: false };
    this.dragStart = null; // {x,y} beam start (snapped)
    this.grabbed = -1; // point index being dragged
    this.grabSpring = null;
    this.rng = makeRng(20261129);
    this.cooldown = 0;
  }

  setTool(id) {
    this.current = id;
    this.dragStart = null;
    this.grabbed = -1;
  }

  snap(v) {
    return Math.round(v / GRID) * GRID;
  }

  // Convert client coords to world coords (canvas is scaled to fit).
  toWorld(clientX, clientY, rect) {
    return {
      x: ((clientX - rect.left) / rect.width) * 1280,
      y: ((clientY - rect.top) / rect.height) * 720,
    };
  }

  down(x, y) {
    this.mouse.down = true;
    this.mouse.x = x; this.mouse.y = y;
    const w = this.world;
    const t = this.current;
    if (t === 'grab') {
      // Grab the nearest free point within 24 px.
      let best = -1, bd = 24;
      w.phys.points.forEach((p, i) => {
        if (p.pinned) return;
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < bd) { bd = d; best = i; }
      });
      this.grabbed = best;
      return;
    }
    if (t === 'wood' || t === 'steel' || t === 'rope') {
      this.dragStart = { x: this.snap(x), y: this.snap(y) };
      return;
    }
    if (t === 'ball' || t === 'wheel') {
      const r = w.placeCircle(this.snap(x), this.snap(y), t);
      if (r.ok) this.onAction('place', { cost: 0 });
      else this.onAction('deny', { reason: r.reason });
      return;
    }
    if (t === 'erase') {
      if (w.eraseAt(x, y)) this.onAction('erase', {});
      return;
    }
    if (t === 'wreck') {
      if (this.cooldown > 0) return;
      const c = w.contract;
      const crane = c.crane ?? { x: 640, y: 60 };
      const cost = 40;
      if (!w.canAfford(cost) && !w.wreck) { this.onAction('deny', { reason: 'Not enough budget' }); return; }
      if (!w.wreck) w.spent += cost;
      w.spawnWreck(crane.x, crane.y);
      const bp = w.phys.points[w.phys.circles[w.wreck.circleIndex].p];
      bp.x = x; bp.y = y; bp.px = x; bp.py = y;
      this.cooldown = 0.6;
      this.onAction('wreck', {});
      return;
    }
    if (t === 'wind') {
      w.phys.wind = x < 640 ? 2600 : -2600;
      this.onAction('wind', {});
      return;
    }
    if (t === 'quake') {
      if (this.cooldown > 0) return;
      w.phys.jolt(26, this.rng);
      this.cooldown = 0.8;
      this.onAction('quake', {});
      return;
    }
    if (t === 'bomb') {
      if (this.cooldown > 0) return;
      w.phys.explode(x, y, 190, 26);
      w.burst(x, y, 26, '#ff9f43');
      this.cooldown = 0.8;
      this.onAction('bomb', {});
    }
  }

  move(x, y) {
    this.mouse.x = x; this.mouse.y = y;
    if (this.grabbed >= 0) {
      const p = this.world.phys.points[this.grabbed];
      if (p) {
        // Spring the grabbed point toward the cursor.
        p.x += (x - p.x) * 0.45;
        p.y += (y - p.y) * 0.45;
      }
    }
  }

  up(x, y) {
    this.mouse.down = false;
    const w = this.world;
    if (this.grabbed >= 0) { this.grabbed = -1; return; }
    const t = this.current;
    if ((t === 'wood' || t === 'steel' || t === 'rope') && this.dragStart) {
      const sx = this.dragStart.x, sy = this.dragStart.y;
      const ex = this.snap(x), ey = this.snap(y);
      this.dragStart = null;
      if (Math.hypot(ex - sx, ey - sy) < 20) return;
      const r = w.placeBeam(sx, sy, ex, ey, t);
      if (r.ok) this.onAction('place', { cost: MATERIALS[t].cost });
      else this.onAction('deny', { reason: r.reason });
    }
  }

  update(dt) {
    if (this.cooldown > 0) this.cooldown -= dt;
  }

  // Ghost preview for the beam being dragged.
  ghostBeam() {
    if (!this.dragStart || !this.mouse.down) return null;
    const t = this.current;
    if (t !== 'wood' && t !== 'steel' && t !== 'rope') return null;
    return {
      x1: this.dragStart.x, y1: this.dragStart.y,
      x2: this.snap(this.mouse.x), y2: this.snap(this.mouse.y), mat: t,
    };
  }
}
