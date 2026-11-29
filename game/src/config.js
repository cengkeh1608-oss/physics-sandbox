// TIMBERFALL — config: materials, tools, contracts, constants.
// One job: every tunable number in one place.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const GRAVITY = 1400; // px / s^2
export const FIXED_DT = 1 / 60;
export const SUBSTEPS = 2;
export const ITERATIONS = 8;
export const GRID = 20; // snap grid, px

export const MATERIALS = {
  wood: {
    name: 'Wood beam', cost: 10, breakStrain: 0.09, breakCompress: 0.16,
    color: '#b07a3e', dark: '#8a5a26', light: '#d9a05b', width: 7,
  },
  steel: {
    name: 'Steel beam', cost: 25, breakStrain: 0.045, breakCompress: 0.08,
    color: '#7d8a99', dark: '#525d6b', light: '#aeb9c6', width: 6,
  },
  rope: {
    name: 'Rope', cost: 5, breakStrain: 0.22, breakCompress: 1, tensionOnly: true,
    color: '#c9a86a', dark: '#a3854f', light: '#e0c48d', width: 3,
  },
};

export const PART_COSTS = { ball: 30, wheel: 20, wreckball: 40 };

export const TOOLS = [
  { id: 'grab', name: 'Grab', key: '1' },
  { id: 'wood', name: 'Wood', key: '2' },
  { id: 'steel', name: 'Steel', key: '3' },
  { id: 'rope', name: 'Rope', key: '4' },
  { id: 'ball', name: 'Ball', key: '5' },
  { id: 'wheel', name: 'Wheel', key: '6' },
  { id: 'erase', name: 'Erase', key: '7' },
  { id: 'wreck', name: 'Wrecking ball', key: '8' },
  { id: 'wind', name: 'Wind gust', key: '9' },
  { id: 'quake', name: 'Earthquake', key: '0' },
  { id: 'bomb', name: 'Bomb', key: 'B' },
];

export const CONTRACTS = [
  {
    id: 'span', name: '1 · First Span', budget: 400,
    blurb: 'Bridge the 6 m gorge. Hold the test cart — it must roll to the far side.',
    terrain: [
      { x1: 0, y1: 640, x2: 500, y2: 640 },
      { x1: 500, y1: 640, x2: 500, y2: 720 },
      { x1: 500, y1: 720, x2: 780, y2: 720 },
      { x1: 780, y1: 720, x2: 780, y2: 640 },
      { x1: 780, y1: 640, x2: 1280, y2: 640 },
    ],
    anchors: [
      { x: 480, y: 640 }, { x: 500, y: 640 }, { x: 780, y: 640 }, { x: 800, y: 640 },
    ],
    cartStart: { x: 380, y: 618 },
    goal: 'cart',
  },
  {
    id: 'stack', name: '2 · High Stack', budget: 300,
    blurb: 'Build a tower whose top reaches the red line (8 blocks high) and holds 10 s.',
    terrain: [{ x1: 0, y1: 640, x2: 1280, y2: 640 }],
    anchors: [{ x: 560, y: 640 }, { x: 720, y: 640 }],
    goal: 'tower',
    towerLine: 320,
  },
  {
    id: 'launch', name: '3 · The Launch', budget: 350,
    blurb: 'Ramp the cart over the wall. It must land past the flag, in one piece.',
    terrain: [
      { x1: 0, y1: 640, x2: 880, y2: 640 },
      { x1: 880, y1: 640, x2: 880, y2: 440 },
      { x1: 880, y1: 440, x2: 920, y2: 440 },
      { x1: 920, y1: 440, x2: 920, y2: 640 },
      { x1: 920, y1: 640, x2: 1280, y2: 640 },
    ],
    anchors: [{ x: 300, y: 640 }, { x: 700, y: 640 }],
    cartStart: { x: 200, y: 618 },
    goal: 'launch',
  },
  {
    id: 'shelter', name: '4 · Lantern Shelter', budget: 300,
    blurb: 'The lantern must survive one wrecking-ball swing. Build it a roof — then swing.',
    terrain: [{ x1: 0, y1: 640, x2: 1280, y2: 640 }],
    anchors: [{ x: 520, y: 640 }, { x: 760, y: 640 }],
    lantern: { x: 640, y: 600 },
    crane: { x: 640, y: 60 },
    goal: 'shelter',
  },
  {
    id: 'demolish', name: '5 · Grand Demolition', budget: 150,
    blurb: 'Topple the old tower with ONE wrecking ball. Its top must fall below the red line.',
    terrain: [{ x1: 0, y1: 640, x2: 1280, y2: 640 }],
    anchors: [],
    crane: { x: 300, y: 60 },
    goal: 'demolish',
    towerLine: 500,
  },
];

export const COLORS = {
  skyTop: '#2b3a55', skyMid: '#7a6a72', skyLow: '#e8a56b',
  sun: '#ffd98a', cloud: 'rgba(255,255,255,0.16)',
  dirt: '#5a4632', dirtDark: '#453522', grass: '#5d8a3c', grassLight: '#7fb04e',
  anchor: '#3c2f22', anchorRing: '#ffd166',
  cart: '#e4572e', cartDark: '#a83a1c',
  lantern: '#ffe066', lanternGlass: '#fff3b0',
  ghost: 'rgba(255,255,255,0.45)',
};
