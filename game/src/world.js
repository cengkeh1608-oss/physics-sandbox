// TIMBERFALL — world: contracts, terrain, goals. One job: what the level is and when it is won.
// The world owns the physics instance, the player's built parts, the budget, and the
// contract's test state (cart, lantern, wrecking ball, prebuilt tower).

import { CONTRACTS, MATERIALS, PART_COSTS, VIEW_W } from './config.js';
import { Physics } from './physics.js';

export class World {
  constructor(contractIndex) {
    this.contract = CONTRACTS[contractIndex];
    this.phys = new Physics();
    this.spent = 0;
    this.state = 'build'; // build | testing | won | failed
    this.testTime = 0;
    this.message = '';
    this.stars = 0;
    this.built = []; // {kind:'stick'|'circle', index, cost} — player parts, for erase/undo
    this.history = []; // undo stack of built entries
    this.cart = null; // {circleIndex, startX}
    this.lantern = null; // {circleIndex, alive}
    this.wreck = null; // {circleIndex, ropeIndex, crane}
    this.tower = null; // prebuilt tower parts (demolish contract)
    this.ghost = null; // {x1,y1,x2,y2,mat} preview beam
    this.particles = [];
    this.reset();
  }

  reset() {
    this.phys.clear();
    this.spent = 0;
    this.state = 'build';
    this.testTime = 0;
    this.message = '';
    this.stars = 0;
    this.built = [];
    this.history = [];
    this.cart = null;
    this.lantern = null;
    this.wreck = null;
    this.tower = null;
    this.particles = [];
    const c = this.contract;
    // Anchor mounts are pinned points the player can build from.
    this.anchorPoints = c.anchors.map((a) => this.phys.addPoint(a.x, a.y, { pinned: true, r: 5 }));
    if (c.goal === 'shelter') {
      const lp = this.phys.addPoint(c.lantern.x, c.lantern.y, { mass: 0.6, r: 12 });
      const ci = this.phys.circles.length;
      this.phys.circles.push({ p: lp, r: 12, kind: 'lantern' });
      this.lantern = { circleIndex: ci, alive: true };
      // Pedestal under the lantern.
      const b1 = this.phys.addPoint(c.lantern.x - 14, 640, { pinned: true, r: 3 });
      const b2 = this.phys.addPoint(c.lantern.x + 14, 640, { pinned: true, r: 3 });
      this.phys.addStick(b1, lp, 'steel');
      this.phys.addStick(b2, lp, 'steel');
      this.phys.sticks[this.phys.sticks.length - 1].unbreakable = true;
      this.phys.sticks[this.phys.sticks.length - 2].unbreakable = true;
    }
    if (c.goal === 'demolish') this.buildOldTower();
  }

  buildOldTower() {
    // A rickety old tower of weak wood, standing on the right side.
    const baseX = 980, baseY = 640, w = 90, h = 46, rows = 6;
    const grid = [];
    for (let r = 0; r <= rows; r++) {
      grid[r] = [];
      for (let k = 0; k < 2; k++) {
        const p = this.phys.addPoint(baseX + k * w, baseY - r * h, { mass: 1.2, r: 4 });
        grid[r][k] = p;
      }
    }
    const weak = 'wood';
    for (let r = 0; r < rows; r++) {
      for (let k = 0; k < 2; k++) {
        this.phys.addStick(grid[r][k], grid[r + 1][k], weak);
      }
      this.phys.addStick(grid[r][0], grid[r + 1][1], weak);
      this.phys.addStick(grid[r][1], grid[r + 1][0], weak);
      this.phys.addStick(grid[r][0], grid[r][1], weak);
      this.phys.addStick(grid[r + 1][0], grid[r + 1][1], weak);
    }
    // Weaken every other diagonal so one good hit brings it down.
    for (let i = 0; i < this.phys.sticks.length; i += 3) {
      this.phys.sticks[i].weak = true;
    }
    this.tower = { topPoint: grid[rows][0], baseX };
  }

  budgetLeft() {
    return this.contract.budget - this.spent;
  }

  canAfford(cost) {
    return this.budgetLeft() >= cost;
  }

  // Find a point near (x,y) the player can build from (anchor or beam end), else -1.
  findSnap(x, y, maxDist = 36) {
    let best = -1, bd = maxDist;
    for (let i = 0; i < this.phys.points.length; i++) {
      const p = this.phys.points[i];
      if (p.pinned && this.anchorPoints.includes(i)) {
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < bd) { bd = d; best = i; }
        continue;
      }
      // Beam ends of player sticks.
      const onStick = this.phys.sticks.some((s) => !s.broken && (s.a === i || s.b === i));
      if (!onStick) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  // Create a free point at (x,y) (a new joint floating in air is allowed — it just falls).
  newJoint(x, y) {
    return this.phys.addPoint(x, y, { mass: 1, r: 3 });
  }

  placeBeam(x1, y1, x2, y2, matId) {
    const mat = MATERIALS[matId];
    if (!this.canAfford(mat.cost)) return { ok: false, reason: 'Not enough budget' };
    let a = this.findSnap(x1, y1);
    let b = this.findSnap(x2, y2);
    if (a === -1) a = this.newJoint(x1, y1);
    if (b === -1) b = this.newJoint(x2, y2);
    if (a === b) return { ok: false, reason: 'Too short' };
    const idx = this.phys.addStick(a, b, matId);
    if (idx === -1) return { ok: false, reason: 'Too short' };
    this.spent += mat.cost;
    const entry = { kind: 'stick', index: idx, cost: mat.cost };
    this.built.push(entry);
    this.history.push(entry);
    return { ok: true };
  }

  placeCircle(x, y, kind) {
    const cost = PART_COSTS[kind];
    if (!this.canAfford(cost)) return { ok: false, reason: 'Not enough budget' };
    const r = kind === 'ball' ? 16 : 14;
    const ci = this.phys.addCircle(x, y, r, kind);
    this.spent += cost;
    const entry = { kind: 'circle', index: ci, cost };
    this.built.push(entry);
    this.history.push(entry);
    return { ok: true };
  }

  eraseAt(x, y) {
    // Nearest unbroken stick within 14 px, else nearest player circle within its radius.
    let best = -1, bd = 14, kind = 'stick';
    this.phys.sticks.forEach((s, i) => {
      if (s.broken) return;
      const pa = this.phys.points[s.a], pb = this.phys.points[s.b];
      const mx = (pa.x + pb.x) / 2, my = (pa.y + pb.y) / 2;
      const d = Math.hypot(mx - x, my - y);
      if (d < bd) { bd = d; best = i; kind = 'stick'; }
    });
    if (best === -1) {
      this.phys.circles.forEach((c, i) => {
        if (c.kind === 'lantern') return;
        const p = this.phys.points[c.p];
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < c.r + 6 && d < bd + 20) { bd = d; best = i; kind = 'circle'; }
      });
    }
    if (best === -1) return false;
    if (kind === 'stick') {
      const s = this.phys.sticks[best];
      s.broken = true; // erase = remove from the world (marked broken, skipped everywhere)
      s.erased = true;
      const e = this.built.find((b) => b.kind === 'stick' && b.index === best);
      if (e) { this.spent -= Math.floor(e.cost / 2); this.built.splice(this.built.indexOf(e), 1); }
    } else {
      const c = this.phys.circles[best];
      const p = this.phys.points[c.p];
      p.pinned = true; p.x = -9999; p.y = -9999; p.px = -9999; p.py = -9999;
      const e = this.built.find((b) => b.kind === 'circle' && b.index === best);
      if (e) { this.spent -= Math.floor(e.cost / 2); this.built.splice(this.built.indexOf(e), 1); }
    }
    return true;
  }

  undo() {
    const e = this.history.pop();
    if (!e) return;
    if (e.kind === 'stick') {
      const s = this.phys.sticks[e.index];
      if (s) { s.broken = true; s.erased = true; }
    } else {
      const c = this.phys.circles[e.index];
      if (c) {
        const p = this.phys.points[c.p];
        p.pinned = true; p.x = -9999; p.y = -9999; p.px = -9999; p.py = -9999;
      }
    }
    this.spent -= e.cost;
    const i = this.built.indexOf(e);
    if (i >= 0) this.built.splice(i, 1);
  }

  spawnCart() {
    const c = this.contract;
    if (!c.cartStart) return;
    this.spawnCartAt(c.cartStart.x, c.cartStart.y, 6, 0);
  }

  // Build a cart (body + two wheels) at an exact spot, with an exact velocity.
  // No teleporting: every part is created where it will be, so no stick starts stretched.
  spawnCartAt(x, y, vx, vy) {
    const ci = this.phys.addCircle(x, y, 15, 'cart');
    // Wheels sit 20 px out and 12 down: 23.3 px from the body centre, just clear
    // of the body's 15 px radius + the wheel's 8 px, so nothing starts overlapped.
    const w1 = this.phys.addPoint(x - 20, y + 12, { mass: 1, r: 8 });
    const w2 = this.phys.addPoint(x + 20, y + 12, { mass: 1, r: 8 });
    this.phys.circles.push({ p: w1, r: 8, kind: 'wheel' });
    this.phys.circles.push({ p: w2, r: 8, kind: 'wheel' });
    const s1 = this.phys.addStick(this.phys.circles[ci].p, w1, 'steel');
    const s2 = this.phys.addStick(this.phys.circles[ci].p, w2, 'steel');
    const s3 = this.phys.addStick(w1, w2, 'steel');
    // Axles must never snap: a 1 px jolt on a steel stick's 4.5% limit would
    // otherwise tear the cart apart the moment its wheels touch a beam.
    this.phys.sticks[s1].unbreakable = true;
    this.phys.sticks[s2].unbreakable = true;
    this.phys.sticks[s3].unbreakable = true;
    const cp = this.phys.points[this.phys.circles[ci].p];
    const wp1 = this.phys.points[w1];
    const wp2 = this.phys.points[w2];
    cp.px = cp.x - vx; cp.py = cp.y - vy;
    wp1.px = wp1.x - vx; wp1.py = wp1.y - vy;
    wp2.px = wp2.x - vx; wp2.py = wp2.y - vy;
    this.cart = { circleIndex: ci, startX: x };
  }

  spawnWreck(craneX, craneY) {
    return this.spawnWreckAt(craneX, craneY, craneX + 120, craneY + 220);
  }

  // Wrecking ball created at an exact spot: the rope's rest length is measured from
  // the real positions, so the ball starts hanging, not stretched or slack.
  spawnWreckAt(craneX, craneY, ballX, ballY) {
    if (this.wreck) return this.wreck;
    const anchor = this.phys.addPoint(craneX, craneY, { pinned: true, r: 4 });
    const ball = this.phys.addPoint(ballX, ballY, { mass: 6, r: 26 });
    const rope = this.phys.addStick(anchor, ball, 'rope');
    this.phys.sticks[rope].unbreakable = true;
    const ci = this.phys.circles.length;
    this.phys.circles.push({ p: ball, r: 26, kind: 'wreckball' });
    this.wreck = { circleIndex: ci, ropeIndex: rope, crane: { x: craneX, y: craneY } };
    return this.wreck;
  }

  startTest() {
    if (this.state !== 'build') return;
    const c = this.contract;
    if (c.goal === 'cart' || c.goal === 'launch') this.spawnCart();
    if (c.goal === 'shelter') {
      this.spawnWreck(c.crane.x, c.crane.y);
      // Pull the ball up to the side so the swing is dramatic.
      const bp = this.phys.points[this.phys.circles[this.wreck.circleIndex].p];
      bp.x = c.crane.x - 260; bp.y = c.crane.y + 120; bp.px = bp.x; bp.py = bp.y;
    }
    if (c.goal === 'demolish') {
      this.spawnWreck(c.crane.x, c.crane.y);
      const bp = this.phys.points[this.phys.circles[this.wreck.circleIndex].p];
      bp.x = c.crane.x - 240; bp.y = c.crane.y + 100; bp.px = bp.x; bp.py = bp.y;
    }
    this.state = 'testing';
    this.testTime = 0;
  }

  // Per-frame update: physics + goal checks + particles.
  update(dt) {
    this.phys.update(dt, this.contract.terrain);
    const events = this.phys.drainEvents();
    for (const e of events) {
      if (e.type === 'snap') this.burst(e.x, e.y, 10, '#d9a05b');
      if (e.type === 'boom') this.burst(e.x, e.y, 26, '#ff9f43');
    }
    // Particles.
    for (const pt of this.particles) {
      pt.life -= dt;
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 900 * dt;
    }
    this.particles = this.particles.filter((pt) => pt.life > 0);

    if (this.state !== 'testing') return events;
    this.testTime += dt;
    const c = this.contract;
    if (c.goal === 'cart' && this.cart) {
      const p = this.phys.points[this.phys.circles[this.cart.circleIndex].p];
      // Win needs the cart ON the far side at ground level, with a bridge still
      // standing — a cart flung over the gorge in the air does not count.
      const bridgeStanding = this.built.filter((b) => b.kind === 'stick' && !this.phys.sticks[b.index].broken).length;
      if (p.x > 820 && p.y > 610 && p.y < 665 && bridgeStanding >= 3) return this.win(3);
      if (p.y > 700 || this.testTime > 12) return this.fail('The cart fell in the gorge.');
    }
    if (c.goal === 'launch' && this.cart) {
      const p = this.phys.points[this.phys.circles[this.cart.circleIndex].p];
      if (p.x > 980 && p.y > 620) return this.win(3);
      if (p.y > 700 || this.testTime > 12) return this.fail('The cart did not make it over.');
    }
    if (c.goal === 'tower') {
      let top = 640;
      for (const p of this.phys.points) if (!p.pinned && p.y < top) top = p.y;
      if (top <= c.towerLine) {
        if (this.holdTime === undefined) this.holdTime = 0;
        this.holdTime += dt;
        if (this.holdTime >= 10) return this.win(3);
      } else this.holdTime = 0;
      if (this.testTime > 30) return this.fail('The tower never reached the line.');
    }
    if (c.goal === 'shelter' && this.lantern) {
      const lp = this.phys.points[this.phys.circles[this.lantern.circleIndex].p];
      const broken = this.phys.sticks.some((s) => s.broken && !s.erased && this.stickNearLantern(s));
      if (lp.y > 700 || broken) return this.fail('The lantern shattered.');
      if (this.testTime > 8) return this.win(3);
    }
    if (c.goal === 'demolish' && this.tower) {
      const tp = this.phys.points[this.tower.topPoint];
      if (tp.y > c.towerLine) return this.win(3);
      if (this.testTime > 15) return this.fail('The old tower still stands.');
    }
    return events;
  }

  stickNearLantern(s) {
    if (!this.lantern) return false;
    const lp = this.phys.points[this.phys.circles[this.lantern.circleIndex].p];
    const pa = this.phys.points[s.a], pb = this.phys.points[s.b];
    return Math.hypot((pa.x + pb.x) / 2 - lp.x, (pa.y + pb.y) / 2 - lp.y) < 60;
  }

  win(stars) {
    this.state = 'won';
    this.stars = stars;
    this.message = 'CONTRACT COMPLETE';
    this.burst(640, 300, 40, '#ffd166');
    return [];
  }

  fail(reason) {
    this.state = 'failed';
    this.message = reason;
    return [];
  }

  burst(x, y, n, color) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 60 + Math.random() * 220;
      this.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80,
        life: 0.5 + Math.random() * 0.5, color, size: 2 + Math.random() * 4,
      });
    }
  }

  // How many whole player sticks are still intact (for the HUD).
  intactSticks() {
    return this.phys.sticks.filter((s) => !s.broken).length;
  }
}
