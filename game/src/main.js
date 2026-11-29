// TIMBERFALL — main. One job: bootstrap, game loop, screens, DOM toolbar + HUD.
// Screens: title → contract picker → play (build/test/won/failed).
// Shot mode: ?shot=cover|build|flight|result renders one frozen frame for screenshots.

import { CONTRACTS, TOOLS, VIEW_W, VIEW_H, FIXED_DT } from './config.js';
import { World } from './world.js';
import { Tools } from './tools.js';
import { Render } from './render.js';
import { AudioFX } from './audio.js';
import { applyShot } from './shots.js';

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || 1);

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const render = new Render(ctx);
const audio = new AudioFX();

const $ = (id) => document.getElementById(id);
const els = {
  toolbar: $('toolbar'), hud: $('hud'), contractName: $('contract-name'),
  budget: $('budget'), state: $('state'), message: $('message'),
  title: $('title-screen'), picker: $('picker'), banner: $('banner'),
  bannerTitle: $('banner-title'), bannerSub: $('banner-sub'),
};

let screen = 'title'; // title | picker | play
let contractIndex = 0;
let world = null;
let tools = null;
let last = performance.now();
let acc = 0;
let shotDone = false;
let shotGhost = null;
let lastState = '';

function buildToolbar() {
  els.toolbar.innerHTML = '';
  for (const t of TOOLS) {
    const b = document.createElement('button');
    b.className = 'tool';
    b.dataset.tool = t.id;
    b.innerHTML = `<span class="k">${t.key}</span><span class="n">${t.name}</span>`;
    b.title = `${t.name} (${t.key})`;
    b.addEventListener('click', () => selectTool(t.id));
    els.toolbar.appendChild(b);
  }
  const sep = document.createElement('div');
  sep.className = 'tool-sep';
  els.toolbar.appendChild(sep);
  const test = document.createElement('button');
  test.className = 'tool action';
  test.id = 'btn-test';
  test.innerHTML = '<span class="n">▶ TEST IT</span>';
  test.addEventListener('click', startTest);
  els.toolbar.appendChild(test);
  const reset = document.createElement('button');
  reset.className = 'tool';
  reset.innerHTML = '<span class="n">↺ Reset</span>';
  reset.addEventListener('click', () => loadContract(contractIndex));
  els.toolbar.appendChild(reset);
  const menu = document.createElement('button');
  menu.className = 'tool';
  menu.innerHTML = '<span class="n">☰ Menu</span>';
  menu.addEventListener('click', showPicker);
  els.toolbar.appendChild(menu);
}

function selectTool(id) {
  tools.setTool(id);
  document.querySelectorAll('.tool').forEach((b) => {
    b.classList.toggle('active', b.dataset.tool === id);
  });
}

function showTitle() {
  screen = 'title';
  els.title.classList.remove('hidden');
  els.picker.classList.add('hidden');
  els.hud.classList.add('hidden');
  els.toolbar.classList.add('hidden');
}

function showPicker() {
  screen = 'picker';
  els.title.classList.add('hidden');
  els.picker.classList.remove('hidden');
  els.hud.classList.add('hidden');
  els.toolbar.classList.add('hidden');
  const list = $('contract-list');
  list.innerHTML = '';
  CONTRACTS.forEach((c, i) => {
    const d = document.createElement('button');
    d.className = 'contract';
    d.innerHTML = `<b>${c.name}</b><span>$${c.budget} budget</span><i>${c.blurb}</i>`;
    d.addEventListener('click', () => loadContract(i));
    list.appendChild(d);
  });
  const free = document.createElement('button');
  free.className = 'contract free';
  free.innerHTML = '<b>∞ Sandbox</b><span>no budget, no timer</span><i>Every tool unlocked. Build anything, break everything.</i>';
  free.addEventListener('click', () => loadContract(0, true));
  list.appendChild(free);
}

function loadContract(i, sandbox = false) {
  contractIndex = i;
  world = new World(i);
  if (sandbox) world.contract = { ...world.contract, budget: 99999, name: '∞ Sandbox' };
  tools = new Tools(world, onAction);
  buildToolbar();
  selectTool('grab');
  screen = 'play';
  els.title.classList.add('hidden');
  els.picker.classList.add('hidden');
  els.hud.classList.remove('hidden');
  els.toolbar.classList.remove('hidden');
  els.banner.classList.add('hidden');
  updateHud();
}

function onAction(kind, detail) {
  if (kind === 'place') audio.play('place');
  else if (kind === 'deny') { audio.play('deny'); flashHud(detail.reason); }
  else if (kind === 'erase') audio.play('erase');
  else if (kind === 'wreck') audio.play('thud', 0.8);
  else if (kind === 'wind') audio.play('wind');
  else if (kind === 'quake') audio.play('quake');
  else if (kind === 'bomb') audio.play('boom');
  updateHud();
}

function flashHud(text) {
  els.message.textContent = text;
  els.message.classList.remove('hidden');
  setTimeout(() => { if (world && world.state === 'build') els.message.classList.add('hidden'); }, 1800);
}

function startTest() {
  if (!world || world.state !== 'build') return;
  audio.ensure();
  world.startTest();
  $('btn-test').innerHTML = '<span class="n">… TESTING</span>';
  updateHud();
}

function updateHud() {
  if (!world) return;
  els.contractName.textContent = world.contract.name;
  els.budget.textContent = world.budgetLeft() >= 90000
    ? 'Budget: ∞'
    : `Budget: $${world.budgetLeft()} / $${world.contract.budget}`;
  const s = world.state;
  els.state.textContent = s === 'build' ? 'BUILD — drag beams between points'
    : s === 'testing' ? `TESTING… ${world.testTime.toFixed(1)}s`
    : s === 'won' ? '★ CONTRACT COMPLETE ★'
    : '✕ ' + world.message;
  if (s === 'won' || s === 'failed') {
    els.banner.classList.remove('hidden');
    els.bannerTitle.textContent = s === 'won' ? '★ CONTRACT COMPLETE ★' : '✕ CONTRACT FAILED';
    els.bannerSub.textContent = s === 'won'
      ? `${world.contract.name} — ${'★'.repeat(world.stars)} — budget left $${world.budgetLeft()}`
      : world.message;
    if (s !== lastState) {
      if (s === 'won') audio.play('win');
      else audio.play('fail');
    }
    const btn = $('btn-test');
    if (btn) btn.innerHTML = '<span class="n">▶ TEST IT</span>';
  }
  lastState = s;
}

// ---- input ----
function canvasPos(e) {
  const rect = canvas.getBoundingClientRect();
  const p = tools.toWorld(e.clientX, e.clientY, rect);
  return p;
}

canvas.addEventListener('pointerdown', (e) => {
  if (screen !== 'play') return;
  audio.ensure();
  canvas.setPointerCapture(e.pointerId);
  const p = canvasPos(e);
  tools.down(p.x, p.y);
});
canvas.addEventListener('pointermove', (e) => {
  if (screen !== 'play') return;
  const p = canvasPos(e);
  tools.move(p.x, p.y);
});
canvas.addEventListener('pointerup', (e) => {
  if (screen !== 'play') return;
  const p = canvasPos(e);
  tools.up(p.x, p.y);
  updateHud();
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('keydown', (e) => {
  if (screen !== 'play' || !tools) return;
  const t = TOOLS.find((x) => x.key.toLowerCase() === e.key.toLowerCase());
  if (t) selectTool(t.id);
  else if (e.key === ' ') { e.preventDefault(); startTest(); }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    world.undo();
    updateHud();
  } else if (e.key === 'Escape') showPicker();
});

$('btn-play').addEventListener('click', () => { audio.ensure(); showPicker(); });
$('btn-again').addEventListener('click', () => loadContract(contractIndex));
$('btn-menu').addEventListener('click', showPicker);

// ---- loop ----
function frame(now) {
  requestAnimationFrame(frame);
  if (shotDone) return;
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (screen !== 'play' || !world) {
    // Title screen: gentle ambient scene behind the panel.
    if (!world) { world = new World(0); tools = new Tools(world, onAction); }
    render.draw(world, tools, now / 1000);
    return;
  }
  acc += dt;
  while (acc >= FIXED_DT) {
    const events = world.update(FIXED_DT);
    for (const ev of events) {
      if (ev.type === 'snap') audio.play('snap', ev.power);
      else if (ev.type === 'thud' && ev.power > 0.45) audio.play('thud', ev.power);
      else if (ev.type === 'boom') audio.play('boom');
    }
    tools.update(FIXED_DT);
    acc -= FIXED_DT;
  }
  // Creaks when beams strain hard.
  if (Math.random() < 0.02) {
    const strained = world.phys.sticks.some((s) => !s.broken && (s.strain || 0) > 0.75);
    if (strained) audio.play('creak');
  }
  render.draw(world, tools, now / 1000);
  updateHud();
}

// ---- shot mode: one frozen frame ----
function runShot() {
  const map = { cover: 0, build: 1, flight: 2, result: 0 };
  const ci = map[shotName] ?? 0;
  loadContract(ci);
  const scene = applyShot(world, shotName);
  shotGhost = scene.ghost || null;
  if (shotGhost) {
    tools.dragStart = { x: shotGhost.x1, y: shotGhost.y1 };
    tools.mouse = { x: shotGhost.x2, y: shotGhost.y2, down: true };
    tools.current = 'wood';
  }
  for (let i = 0; i < scene.steps; i++) world.update(FIXED_DT);
  // Debug handle for automated checks (read-only reference, no game effect).
  window.__timberfall = { world, tools };
  // Override the ghost drawing: tools.ghostBeam reads dragStart/mouse — keep them.
  render.draw(world, tools, 12.5);
  updateHud();
  if (scene.hud.state === 'won') {
    els.banner.classList.remove('hidden');
    els.bannerTitle.textContent = '★ CONTRACT COMPLETE ★';
    els.bannerSub.textContent = `${world.contract.name} — ★★★ — budget left $${world.budgetLeft()}`;
  }
  shotDone = true;
  document.title = `TIMBERFALL shot ${shotName}`;
}

if (shotName) {
  showTitle();
  // Defer one tick so fonts/DOM settle before the frozen render.
  setTimeout(runShot, 60);
} else {
  showTitle();
  requestAnimationFrame(frame);
}
