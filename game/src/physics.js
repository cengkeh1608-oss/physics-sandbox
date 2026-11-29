// TIMBERFALL — verlet physics engine. One job: points, sticks, circles, collisions.
// No library: plain verlet integration with breakable distance constraints.
// Events out: { type: 'snap'|'thud'|'land', x, y, power } for audio + particles.

import { GRAVITY, FIXED_DT, SUBSTEPS, ITERATIONS, MATERIALS } from './config.js';

export class Physics {
  constructor() {
    this.points = [];   // {x,y,px,py,mass,pinned,r}
    this.sticks = [];   // {a,b,rest,mat,broken,strain}
    this.circles = [];  // {p, r, kind} — p is a point index
    this.events = [];
    this.wind = 0;      // current wind acceleration, px/s^2 (decays)
    this.shake = 0;     // screen shake magnitude
    this.time = 0;
  }

  addPoint(x, y, opts = {}) {
    const p = {
      x, y, px: x, py: y,
      mass: opts.mass ?? 1, pinned: !!opts.pinned, r: opts.r ?? 3,
    };
    this.points.push(p);
    return this.points.length - 1;
  }

  addStick(a, b, matId) {
    const pa = this.points[a], pb = this.points[b];
    const rest = Math.hypot(pb.x - pa.x, pb.y - pa.y);
    if (rest < 8) return -1;
    const s = { a, b, rest, mat: matId, broken: false, strain: 0 };
    this.sticks.push(s);
    return this.sticks.length - 1;
  }

  addCircle(px, py, r, kind) {
    const p = this.addPoint(px, py, { mass: r / 8, r });
    this.circles.push({ p, r, kind });
    return this.circles.length - 1;
  }

  clear() {
    this.points = []; this.sticks = []; this.circles = [];
    this.events = []; this.wind = 0; this.shake = 0;
  }

  // One fixed step; called SUBSTEPS times per frame.
  step(dt, terrain) {
    this.time += dt;
    const g = GRAVITY * dt * dt;
    const w = this.wind * dt * dt;
    for (const p of this.points) {
      if (p.pinned) { p.px = p.x; p.py = p.y; continue; }
      const vx = (p.x - p.px) * 0.999;
      const vy = (p.y - p.py) * 0.999;
      p.px = p.x; p.py = p.y;
      p.x += vx + w;
      p.y += vy + g;
    }
    if (Math.abs(this.wind) > 1) this.wind *= 0.94;
    else this.wind = 0;

    for (let it = 0; it < ITERATIONS; it++) {
      for (const s of this.sticks) {
        if (s.broken) continue;
        const pa = this.points[s.a], pb = this.points[s.b];
        let dx = pb.x - pa.x, dy = pb.y - pa.y;
        const d = Math.hypot(dx, dy) || 0.0001;
        const mat = MATERIALS[s.mat];
        if (mat.tensionOnly && d <= s.rest) continue; // rope: slack, no push
        const diff = (d - s.rest) / d;
        const wa = pa.pinned ? 0 : 1 / pa.mass;
        const wb = pb.pinned ? 0 : 1 / pb.mass;
        const sum = wa + wb;
        if (sum === 0) continue;
        const ox = dx * diff, oy = dy * diff;
        pa.x += ox * (wa / sum); pa.y += oy * (wa / sum);
        pb.x -= ox * (wb / sum); pb.y -= oy * (wb / sum);
      }
      this.collideTerrain(terrain);
      this.collideSticks();
      this.collideCircles();
    }

    // Strain + break check (after constraints settle).
    for (const s of this.sticks) {
      if (s.broken) continue;
      if (s.unbreakable) { s.strain = 0; continue; }
      const pa = this.points[s.a], pb = this.points[s.b];
      const d = Math.hypot(pb.x - pa.x, pb.y - pa.y);
      const mat = MATERIALS[s.mat];
      const stretch = (d - s.rest) / s.rest;
      const squeeze = (s.rest - d) / s.rest;
      s.strain = Math.max(stretch / mat.breakStrain, squeeze / mat.breakCompress);
      const limit = s.weak ? 0.45 : 1;
      if (s.strain >= limit) {
        s.broken = true;
        const mx = (pa.x + pb.x) / 2, my = (pa.y + pb.y) / 2;
        this.events.push({ type: 'snap', x: mx, y: my, power: 1 });
        this.shake = Math.max(this.shake, 4);
      }
    }
    if (this.shake > 0.2) this.shake *= 0.88; else this.shake = 0;
  }

  collideTerrain(terrain) {
    for (const p of this.points) {
      if (p.pinned) continue;
      for (const seg of terrain) {
        const nx = this.closestOnSegment(p, seg);
        if (!nx) continue;
        const dx = p.x - nx.x, dy = p.y - nx.y;
        const d = Math.hypot(dx, dy);
        if (d < p.r && d > 0.0001) {
          const push = (p.r - d) / d;
          p.x += dx * push; p.y += dy * push;
          // Friction: damp tangential motion by nudging prev position.
          const vx = p.x - p.px, vy = p.y - p.py;
          const nxu = dx / d, nyu = dy / d;
          const vn = vx * nxu + vy * nyu;
          if (vn < -2.5) this.events.push({ type: 'thud', x: p.x, y: p.y, power: Math.min(1, -vn / 14) });
          const tx = -nyu, ty = nxu;
          const vt = vx * tx + vy * ty;
          p.px = p.x - (vn * nxu + vt * 0.82 * tx);
          p.py = p.y - (vn * nyu + vt * 0.82 * ty);
        }
      }
    }
  }

  closestOnSegment(p, seg) {
    const dx = seg.x2 - seg.x1, dy = seg.y2 - seg.y1;
    const len2 = dx * dx + dy * dy;
    if (len2 === 0) return { x: seg.x1, y: seg.y1 };
    let t = ((p.x - seg.x1) * dx + (p.y - seg.y1) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    return { x: seg.x1 + t * dx, y: seg.y1 + t * dy };
  }

  // Circles (cart, balls, wrecking ball) rest on beams, not just on terrain:
  // without this a cart falls straight through a bridge deck. Sticks attached to
  // the circle's own point are skipped, or a wheel would be pushed off its axle.
  collideSticks() {
    // A circle never collides with a stick that belongs to a circle assembly:
    // the cart's body rests on its own axle bar, and pushing it off would pump
    // energy into the cart until it explodes off-screen.
    const circlePoints = new Set(this.circles.map((c) => c.p));
    for (const c of this.circles) {
      const p = this.points[c.p];
      if (p.pinned) continue;
      for (const s of this.sticks) {
        if (s.broken) continue;
        if (circlePoints.has(s.a) || circlePoints.has(s.b)) continue;
        const pa = this.points[s.a], pb = this.points[s.b];
        const nx = this.closestOnSegment(p, { x1: pa.x, y1: pa.y, x2: pb.x, y2: pb.y });
        if (!nx) continue;
        const dx = p.x - nx.x, dy = p.y - nx.y;
        const d = Math.hypot(dx, dy);
        if (d < c.r && d > 0.0001) {
          const push = (c.r - d) / d;
          p.x += dx * push * 0.7;
          p.y += dy * push * 0.7;
          const ox = -dx * push * 0.15, oy = -dy * push * 0.15;
          if (!pa.pinned) { pa.x += ox; pa.y += oy; }
          if (!pb.pinned) { pb.x += ox; pb.y += oy; }
        }
      }
    }
  }

  collideCircles() {
    const cs = this.circles;
    for (let i = 0; i < cs.length; i++) {
      for (let j = i + 1; j < cs.length; j++) {
        const a = this.points[cs[i].p], b = this.points[cs[j].p];
        const r = cs[i].r + cs[j].r;
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d < r && d > 0.0001) {
          const push = (r - d) / d / 2;
          if (!a.pinned) { a.x -= dx * push; a.y -= dy * push; }
          if (!b.pinned) { b.x += dx * push; b.y += dy * push; }
        }
      }
    }
  }

  // Radial explosion: fling every point away from (x, y).
  explode(x, y, radius, power) {
    for (const p of this.points) {
      if (p.pinned) continue;
      const dx = p.x - x, dy = p.y - y;
      const d = Math.hypot(dx, dy) || 1;
      if (d > radius) continue;
      const f = (1 - d / radius) * power;
      p.x += (dx / d) * f;
      p.y += (dy / d) * f - f * 0.4;
    }
    this.events.push({ type: 'boom', x, y, power: 1 });
    this.shake = 14;
  }

  // Jolt every free point (earthquake).
  jolt(power, rng) {
    for (const p of this.points) {
      if (p.pinned) continue;
      p.x += (rng() - 0.5) * power;
      p.y -= rng() * power * 0.4;
    }
    this.shake = 10;
  }

  update(dt, terrain) {
    for (let s = 0; s < SUBSTEPS; s++) this.step(dt / SUBSTEPS, terrain);
  }

  drainEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }
}
