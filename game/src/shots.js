// TIMBERFALL — deterministic screenshot scenes. One job: build the four staged scenes
// the screenshots show, so every screenshot is reproducible from a ?shot= URL.
// Each scene builds with the same world API the player uses, then runs the sim a fixed
// number of steps so motion (sag, swing, flight) is frozen mid-action.
// Rule: nothing is teleported after creation — carts and wrecking balls are created
// exactly where they stand, so no stick starts stretched and nothing explodes.

// A proper Warren truss across the gorge: steel bottom chord anchored to the two
// pinned anchor points, wood top chord + diagonals. Returns the cost in dollars.
function buildBridge(w) {
  const P = w.phys;
  const deck = [w.anchorPoints[1]];
  for (const x of [560, 620, 680, 720]) deck.push(P.addPoint(x, 640, { mass: 0.7, r: 3 }));
  deck.push(w.anchorPoints[2]);
  const top = [];
  for (const [x, y] of [[530, 592], [590, 584], [650, 584], [710, 592], [750, 600]]) {
    top.push(P.addPoint(x, y, { mass: 0.7, r: 3 }));
  }
  let brokenDiagonal = -1;
  for (let i = 0; i < 5; i++) P.addStick(deck[i], deck[i + 1], 'steel');
  for (let i = 0; i < 4; i++) P.addStick(top[i], top[i + 1], 'wood');
  for (let i = 0; i < 5; i++) {
    P.addStick(deck[i], top[Math.min(i, 4)], 'wood');
    const d = P.addStick(deck[i + 1], top[Math.min(i, 4)], 'wood');
    if (i === 2) brokenDiagonal = d; // one diagonal, mid-span, for the cover shot
  }
  return { cost: 5 * 25 + 14 * 10, brokenDiagonal };
}

export function applyShot(world, name) {
  const w = world;
  const P = w.phys;
  if (name === 'cover') {
    // Contract 1: steel-deck truss sagging mid-span, one diagonal snapped, cart
    // rolling onto it, wrecking ball swinging in from the left.
    const bridge = buildBridge(w);
    P.sticks[bridge.brokenDiagonal].broken = true;
    w.burst(620, 600, 10, '#d9a05b');
    w.spawnCartAt(640, 618, 6, 0);
    w.spawnWreckAt(300, 60, 470, 300);
    w.spent = bridge.cost;
    return { steps: 30, hud: { state: 'build', msg: '' } };
  }

  if (name === 'build') {
    // Contract 2: a tower half-built, ghost beam previewing the next piece.
    const bx = 600, bw = 100, bh = 44;
    const grid = [];
    for (let r = 0; r <= 4; r++) {
      grid[r] = [];
      for (let k = 0; k < 2; k++) grid[r][k] = P.addPoint(bx + k * bw, 640 - r * bh, { mass: 1, r: 3 });
    }
    for (let r = 0; r < 4; r++) {
      P.addStick(grid[r][0], grid[r + 1][0], 'wood');
      P.addStick(grid[r][1], grid[r + 1][1], 'wood');
      P.addStick(grid[r][0], grid[r + 1][1], 'wood');
      P.addStick(grid[r][1], grid[r + 1][0], 'wood');
      P.addStick(grid[r][0], grid[r][1], 'wood');
    }
    P.addStick(grid[4][0], grid[4][1], 'steel');
    w.placeCircle(650, 420, 'ball');
    w.spent = 190;
    return {
      steps: 40,
      hud: { state: 'build', msg: '' },
      ghost: { x1: 700, y1: 464, x2: 760, y2: 420, mat: 'wood' },
    };
  }

  if (name === 'flight') {
    // Contract 3: steel-chord ramp, cart frozen mid-air just over the wall.
    const ramp = [w.anchorPoints[0]];
    for (const [x, y] of [[420, 616], [540, 580], [660, 520], [780, 470]]) {
      ramp.push(P.addPoint(x, y, { mass: 0.8, r: 3 }));
    }
    P.addStick(w.anchorPoints[1], ramp[2], 'wood');
    for (let i = 0; i < 4; i++) P.addStick(ramp[i], ramp[i + 1], 'steel');
    P.addStick(ramp[0], ramp[2], 'rope');
    const leg1 = P.addPoint(540, 640, { mass: 1, r: 3 });
    const leg2 = P.addPoint(660, 640, { mass: 1, r: 3 });
    const leg3 = P.addPoint(780, 640, { mass: 1, r: 3 });
    P.addStick(ramp[2], leg1, 'wood');
    P.addStick(ramp[3], leg2, 'wood');
    P.addStick(ramp[4], leg3, 'wood');
    P.addStick(leg1, leg3, 'wood');
    w.spawnCartAt(800, 430, 18, -8);
    w.spent = 210;
    return { steps: 4, hud: { state: 'testing', msg: '' } };
  }

  if (name === 'result') {
    // Contract 1: bridge complete and holding, cart parked on the far side, banner up.
    const bridge = buildBridge(w);
    w.spawnCartAt(900, 618, 0, 0);
    w.spent = bridge.cost;
    w.state = 'won';
    w.stars = 3;
    w.message = 'CONTRACT COMPLETE';
    return { steps: 20, hud: { state: 'won', msg: 'CONTRACT COMPLETE' } };
  }

  return { steps: 0, hud: { state: 'build', msg: '' } };
}
