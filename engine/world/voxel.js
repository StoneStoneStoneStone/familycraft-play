// Block world: a box of cells (x, y, z), one byte per cell, drawn as textured cubes (one InstancedMesh per
// block type, only blocks with an open face). Textures are small pixel tiles made in code, so the world
// reads like a block game while keeping our warm colours. Physics, targeting and the camera read it.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { PIECE_DEFS } from './piece-ids.js';

// Block registry. tool: which tool digs it fast; needs: tool required for it to drop anything;
// hard: seconds to dig by hand; drop: item id (or a function for random drops).
export const BLOCKS = [
  { id: 'air' },
  { id: 'grass',  solid: true, tool: 'shovel',  hard: .9,  drop: 'soil',   tex: ['grass_side', 'grass_side', 'grass_top', 'soil', 'grass_side', 'grass_side'] },
  { id: 'soil',   solid: true, tool: 'shovel',  hard: .75, drop: 'soil',   tex: 'soil' },
  { id: 'stone',  solid: true, tool: 'pickaxe', hard: 5,   drop: 'stone', needs: 'pickaxe', tex: 'stone' },
  { id: 'log',    solid: true, tool: 'axe',     hard: 3,   drop: 'log',    tex: ['log_side', 'log_side', 'log_top', 'log_top', 'log_side', 'log_side'] },
  { id: 'planks', solid: true, tool: 'axe',     hard: 2.5, drop: 'planks', tex: 'planks' },
  { id: 'leaves', solid: true, tool: 'any',     hard: .3,  drop: () => Math.random() < .2 ? 'apple' : null, tex: 'leaves' },
  { id: 'sand',   solid: true, tool: 'shovel',  hard: .75, drop: 'sand',   tex: 'sand' },
  { id: 'brick',  solid: true, tool: 'pickaxe', hard: 4,   drop: 'brick', needs: 'pickaxe', tex: 'brick' },
  { id: 'gold',   solid: true, tool: 'pickaxe', hard: 6,   drop: 'gold',  needs: 'pickaxe', tex: 'gold' },
  { id: 'bedrock', solid: true, tool: 'none',   hard: Infinity, tex: 'bedrock' },
  { id: 'bed',    solid: true, tool: 'axe',     hard: 1,   drop: 'bed',    tex: ['bed_side', 'bed_side', 'bed_top', 'planks', 'bed_side', 'bed_side'], short: true },
  { id: 'farmland', solid: true, tool: 'shovel', hard: .75, drop: 'soil', tex: ['soil', 'soil', 'farm_dry', 'soil', 'soil', 'soil'], farm: true },
  { id: 'farmwet',  solid: true, tool: 'shovel', hard: .75, drop: 'soil', tex: ['soil_wet', 'soil_wet', 'farm_wet', 'soil', 'soil_wet', 'soil_wet'], farm: true, wet: true },
  // ores (owner 2026-11-27): stone with coloured nuggets; a pickaxe digs out the material for better swords
  { id: 'iron_ore',    solid: true, tool: 'pickaxe', hard: 6, drop: 'iron',    needs: 'pickaxe', tex: 'iron_ore' },
  { id: 'copper_ore',  solid: true, tool: 'pickaxe', hard: 6, drop: 'copper',  needs: 'pickaxe', tex: 'copper_ore' },
  { id: 'silver_ore',  solid: true, tool: 'pickaxe', hard: 7, drop: 'silver',  needs: 'pickaxe', tex: 'silver_ore' },
  { id: 'diamond_ore', solid: true, tool: 'pickaxe', hard: 9, drop: 'diamond', needs: 'pickaxe', tex: 'diamond_ore' },
  // island v5 terrain (ids 18-25, appended so old saves keep their blocks); terrain: true = big ground kind, gets a full-size mesh
  { id: 'packed_trail',    solid: true, tool: 'none',    hard: Infinity, drop: null,        tex: ['path_brick_side', 'path_brick_side', 'path_brick_top', 'soil', 'path_brick_side', 'path_brick_side'], terrain: true },   /* walking paths: warm red brick that cannot be dug or broken (owner 2026-12-08, pick A1) */
  { id: 'ochre_clay',      solid: true, tool: 'shovel',  hard: .75, drop: 'ochre_clay',      tex: 'ochre_clay',      terrain: true },
  { id: 'moss_turf',       solid: true, tool: 'shovel',  hard: .75, drop: 'moss_turf',       tex: 'moss_turf',       terrain: true },
  { id: 'pebble_bed',      solid: true, tool: 'shovel',  hard: .75, drop: 'pebble_bed',      tex: 'pebble_bed',      terrain: true },
  { id: 'basalt',          solid: true, tool: 'pickaxe', hard: 5,   drop: 'basalt',          needs: 'pickaxe', tex: 'basalt',          terrain: true },
  { id: 'shell_limestone', solid: true, tool: 'pickaxe', hard: 5,   drop: 'shell_limestone', needs: 'pickaxe', tex: 'shell_limestone', terrain: true },
  { id: 'chalk_sand',      solid: true, tool: 'shovel',  hard: .75, drop: 'chalk_sand',      tex: 'chalk_sand',      terrain: true },
  { id: 'ripple_sand',     solid: true, tool: 'shovel',  hard: .75, drop: 'ripple_sand',     tex: 'ripple_sand',     terrain: true },
  // the trading boat's floor and walls (owner 2026-12-05): solid but never drawn (no tex), cannot be dug; the boat mesh is what you see
  { id: 'boat_deck', solid: true, tool: 'none', hard: Infinity },
  // the volcano (island v6, owner 2026-12-09, design/zones): coal in the black rock (a pickaxe digs it out, it builds like any block) and lava, which glows,
  // cannot be dug and never hurts: stepping on it gives a hot puff and a hop back (home.js)
  { id: 'coal_ore', solid: true, tool: 'pickaxe', hard: 5, drop: 'coal_ore', needs: 'pickaxe', tex: 'coal_ore', terrain: true },
  { id: 'lava',     solid: true, tool: 'none',    hard: Infinity, drop: null, terrain: true },
  // a hay bale (owner 2026-12-09): crafted from the straw the scarecrow sheds; a block to build with, sit on (tap it), or two side by side make a bed
  { id: 'hay',      solid: true, tool: 'any',     hard: .6, drop: 'hay', tex: ['hay_side', 'hay_side', 'hay_top', 'hay_top', 'hay_side', 'hay_side'] }   /* no picture: an unseen floor you stand on; the flowing liquid on it is drawn by engine/world/lava.js */,
  // placeable lights (owner 2026-12-15): not solid (walk through them), never drawn as a cube (engine/world/lights.js draws them and their glow),
  // but the aim ray still finds them so a tap picks them back up
  { id: 'torch',    solid: false, light: true, tool: 'any', hard: .15, drop: 'torch' },
  { id: 'lantern',  solid: false, light: true, tool: 'any', hard: .3,  drop: 'lantern' },
  { id: 'campfire', solid: false, light: true, tool: 'any', hard: .5,  drop: 'campfire' },
  { id: 'candle',   solid: false, light: true, tool: 'any', hard: .15, drop: 'candle' },
  // the mine's dig zone A (owner 2026-12-16): hard rock and the cave floor never dig; rubble plugs in front of side rooms dig once and stay open
  { id: 'mine_rock',  solid: true, tool: 'none',    hard: Infinity, tex: 'mine_rock' },
  { id: 'mine_floor', solid: true, tool: 'none',    hard: Infinity, tex: 'mine_floor' },
  { id: 'rubble',     solid: true, tool: 'pickaxe', hard: 1.5, drop: 'stone', needs: 'pickaxe', tex: 'rubble' },
  ...PIECE_DEFS,   /* door, window, fence, gate (night hunters Part 2, piece-ids.js): no tex, engine/world/pieces.js draws them */
  // an apple tree's crown (crop harvest Task 4, 2026-12-17): leaves with a chunky red apple cube; digs and drops like leaves; shaking the trunk turns it back to leaves (engine/world/fruit-trees.js). Appended last so every live block id stays put.
  { id: 'fruit_leaves', solid: true, tool: 'any', hard: .3, drop: null, tex: 'fruit_leaves' }
];
export const BLOCK = Object.fromEntries(BLOCKS.map((b, i) => [b.id, i]));
BLOCKS[BLOCK.fruit_leaves].drop = BLOCKS[BLOCK.leaves].drop;   /* the very same drop as leaves (20% apple) */
const LEAFY = new Set([BLOCK.leaves, BLOCK.fruit_leaves]);
export const isLeafy = b => LEAFY.has(b);   /* leaves or fruit_leaves: drawn square and open like leaves */

// ---- 16x16 pixel tiles, drawn once ----
function tile(draw){ const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d'); draw(g);
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; return t; }
function rnd(seed){ let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function noise(g, base, vary, seed, alpha = 1){ const r = rnd(seed); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++){ const k = (r() - .5) * vary; g.fillStyle = shade(base, k); g.globalAlpha = alpha; g.fillRect(x, y, 1, 1); } g.globalAlpha = 1; }
function shade(hex, k){ const n = parseInt(hex.slice(1), 16), f = v => Math.max(0, Math.min(255, Math.round(v + k * 255))); return `rgb(${f(n >> 16)},${f(n >> 8 & 255)},${f(n & 255)})`; }
function edge(g, k = -.06){ g.fillStyle = k < 0 ? `rgba(0,0,0,${-k})` : `rgba(255,255,255,${k})`; g.fillRect(0, 15, 16, 1); g.fillRect(15, 0, 1, 16); g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(0, 0, 16, 1); g.fillRect(0, 0, 1, 16); }
// Look E (owner approved 2026-11-26, reference familycraft-plan/look-study.html): chunky 2-3 px clumps instead of per-pixel noise,
// CI colours, grass that hangs over the side as paint, and four variants of each ground kind so neighbours differ.
function clumps(g, r, n, cols, min = 2, max = 3){ for (let i = 0; i < n; i++){ g.fillStyle = cols[i % cols.length]; const w = min + (r() * (max - min + 1) | 0), h = min + (r() * (max - min + 1) | 0), x = r() * 16 | 0, y = r() * 16 | 0;
  g.fillRect(x, y, w, h); if (r() < .5) g.fillRect(x + 1, y + h, Math.max(1, w - 1), 1); } }
const VARIANTS = 4, V = make => { const a = []; for (let v = 0; v < VARIANTS; v++) a.push(make(v + 1)); return a; };   // a tile with variants is an array
const T = {
  grass_top: V(s => tile(g => { const r = rnd(s * 7 + 3); g.fillStyle = '#62B451'; g.fillRect(0, 0, 16, 16); const n = [2, 5, 0, 3][s % 4]; clumps(g, r, n, ['#6EBD5A', '#58A94A', '#69B957'], 1, 4); if (s % 4 === 1 && r() < .7){ const x = 2 + r() * 11 | 0, y = 2 + r() * 11 | 0; g.fillStyle = '#FFFFFF'; g.fillRect(x, y, 1, 1); g.fillRect(x + 1, y + 1, 1, 1); g.fillStyle = '#FFC94D'; g.fillRect(x + 1, y, 1, 1); } })),
  grass_side: V(s => tile(g => { const r = rnd(s * 13 + 5); g.fillStyle = '#CF8748'; g.fillRect(0, 0, 16, 16); clumps(g, r, [2, 4, 1, 3][s % 4], ['#BC7640', '#DB9858'], 1, 4); g.fillStyle = '#62B451'; g.fillRect(0, 0, 16, 3); for (let x = 0; x < 16; x += 2){ const d = 3 + (r() * 4 | 0); g.fillStyle = r() < .5 ? '#62B451' : '#5A9C4D'; g.fillRect(x, 0, 2, d); } })),
  soil: V(s => tile(g => { const r = rnd(s * 11 + 9); g.fillStyle = '#CF8748'; g.fillRect(0, 0, 16, 16); clumps(g, r, [3, 6, 1, 5][s % 4], ['#BC7640', '#DB9858', '#C47E46'], 1, 4); })),
  stone: V(s => tile(g => { const r = rnd(s * 11 + 4); g.fillStyle = '#A9B0B8'; g.fillRect(0, 0, 16, 16); clumps(g, r, [2, 4, 1, 3][s % 4], ['#B4BBC2', '#A0A7AF'], 1, 4); g.fillStyle = '#8A929B'; g.fillRect(0, 7, 16, 1); g.fillRect(0, 15, 16, 1); const o = r() * 6 | 0; g.fillRect(4 + o, 0, 1, 7); g.fillRect((10 + o) % 16, 8, 1, 7); g.fillStyle = '#C6CCD2'; g.fillRect(0, 0, 16, 1); g.fillRect(0, 8, 16, 1); })),
  log_side:   tile(g => { for (let x = 0; x < 16; x++){ g.fillStyle = shade('#8a5530', (x % 4 === 0 ? -.08 : 0) + (Math.sin(x * 2.1) * .03)); g.fillRect(x, 0, 1, 16); } const r = rnd(2); g.fillStyle = 'rgba(40,20,5,.3)'; for (let i = 0; i < 5; i++) g.fillRect(r() * 16 | 0, r() * 13 | 0, 1, 3); edge(g); }),
  log_top:    tile(g => { g.fillStyle = '#8a5530'; g.fillRect(0, 0, 16, 16); g.fillStyle = '#d9a86a'; g.fillRect(1, 1, 14, 14); g.strokeStyle = '#b8844a'; g.lineWidth = 1; g.strokeRect(3.5, 3.5, 9, 9); g.strokeRect(6.5, 6.5, 3, 3); }),
  planks: tile(g => { const r = rnd(17); g.fillStyle = '#D9A066'; g.fillRect(0, 0, 16, 16); clumps(g, r, 5, ['#E4B27A', '#C98E55']); g.fillStyle = '#9A6436'; [3, 7, 11, 15].forEach(y => g.fillRect(0, y, 16, 1)); [[5, 0], [12, 4], [3, 8], [10, 12]].forEach(([x, y]) => g.fillRect(x, y, 1, 3)); }),
  leaves: V(s => tile(g => { const r = rnd(s * 5 + 19); g.fillStyle = '#4FAD47'; g.fillRect(0, 0, 16, 16); clumps(g, r, 6, ['#63C056', '#439A3E']); })),
  /* the leaves tile with one chunky apple cube (7 x 7: red body, light top-left, darker bottom-right, brown stem, one leaf), placed per variant */
  fruit_leaves: V(s => tile(g => { const r = rnd(s * 5 + 19); g.fillStyle = '#4FAD47'; g.fillRect(0, 0, 16, 16); clumps(g, r, 6, ['#63C056', '#439A3E']);
    const [x, y] = [[4, 5], [6, 4], [3, 6], [6, 6]][(s - 1) % 4];
    g.fillStyle = 'rgba(30,60,20,.35)'; g.fillRect(x + 1, y + 7, 7, 1); g.fillRect(x + 7, y + 1, 1, 7);
    g.fillStyle = '#D93A30'; g.fillRect(x, y + 1, 7, 5); g.fillRect(x + 1, y, 5, 7);
    g.fillStyle = '#B02A24'; g.fillRect(x + 4, y + 4, 2, 2); g.fillRect(x + 1, y + 6, 5, 1); g.fillRect(x + 6, y + 2, 1, 4);
    g.fillStyle = '#F2675A'; g.fillRect(x + 1, y + 1, 3, 2); g.fillRect(x + 1, y + 3, 1, 1); g.fillStyle = '#FFE1D6'; g.fillRect(x + 2, y + 1, 1, 1);
    g.fillStyle = '#7A4A26'; g.fillRect(x + 3, y - 2, 1, 2); g.fillStyle = '#7CD05E'; g.fillRect(x + 4, y - 2, 2, 1); g.fillRect(x + 4, y - 1, 1, 1); })),
  sand: V(s => tile(g => { const r = rnd(s * 11 + 23); g.fillStyle = '#F5D67F'; g.fillRect(0, 0, 16, 16); for (let i = 0; i < 4; i++){ const y = r() * 14 | 0, x = r() * 8 | 0; g.fillStyle = i % 2 ? '#E2C276' : '#F8E3A8'; g.fillRect(x, y, 5 + (r() * 5 | 0), 1); g.fillRect(x + 3, y + 1, 4, 1); } })),
  // island v5 terrain tiles, same clump look as soil/sand
  packed_trail: V(s => tile(g => { const r = rnd(s * 11 + 31); g.fillStyle = '#D9A466'; g.fillRect(0, 0, 16, 16); clumps(g, r, [3, 6, 2, 5][s % 4], ['#E4B67C', '#C99256', '#D09C5E'], 1, 4); g.fillStyle = '#B9803E'; for (let i = 0; i < 3; i++) g.fillRect(r() * 14 | 0, 2 + i * 5, 2, 1); })),
  path_brick_top: tile(g => { g.fillStyle = '#EBC9A0'; g.fillRect(0, 0, 16, 16); [0, 4, 8, 12].forEach((y, r) => { const o = r % 2 ? -4 : 0; for (let i = -1; i < 3; i++){ g.fillStyle = (i + r) % 2 ? '#D9654D' : '#C9563F'; g.fillRect(o + i * 8 + 1, y + 1, 7, 3); g.fillStyle = '#F28B68'; g.fillRect(o + i * 8 + 2, y + 1, 3, 1); } }); }),
  path_brick_side: tile(g => { g.fillStyle = '#DDB88E'; g.fillRect(0, 0, 16, 16); [0, 4, 8, 12].forEach((y, r) => { const o = r % 2 ? -4 : 0; for (let i = -1; i < 3; i++){ g.fillStyle = (i + r) % 2 ? '#BE513C' : '#AE4734'; g.fillRect(o + i * 8 + 1, y + 1, 7, 3); } }); }),
  ochre_clay: V(s => tile(g => { const r = rnd(s * 11 + 37); g.fillStyle = '#D49A4A'; g.fillRect(0, 0, 16, 16); g.fillStyle = '#B97E34'; [3, 8, 13].forEach(y => g.fillRect(0, y + (s % 2), 16, 2)); clumps(g, r, [2, 4, 1, 3][s % 4], ['#E2AE62', '#C48A3C'], 1, 3); g.fillStyle = '#EDBF78'; g.fillRect(0, 0, 16, 1); })),
  moss_turf: V(s => tile(g => { const r = rnd(s * 7 + 41); g.fillStyle = '#4F9A3E'; g.fillRect(0, 0, 16, 16); clumps(g, r, 4, ['#418B34', '#5AA546'], 1, 3); for (let i = 0; i < 5; i++){ const x = 1 + (r() * 12 | 0), y = 1 + (r() * 12 | 0); g.fillStyle = '#2F6E2C'; g.fillRect(x, y, 3, 2); g.fillRect(x + 1, y + 2, 1, 1); g.fillStyle = '#8AD070'; g.fillRect(x + 1, y - 1, 1, 1); g.fillRect(x + 3, y, 1, 1); } })),
  pebble_bed: V(s => tile(g => { const r = rnd(s * 11 + 43); g.fillStyle = '#8D9AA6'; g.fillRect(0, 0, 16, 16); clumps(g, r, [3, 5, 2, 4][s % 4], ['#7C8995', '#9AA7B2'], 1, 3); for (let i = 0; i < 7; i++){ const x = r() * 13 | 0, y = r() * 13 | 0, w = 2 + (r() * 2 | 0); g.fillStyle = '#6F7C88'; g.fillRect(x, y + 1, w + 1, 2); g.fillStyle = i % 2 ? '#DDE4EA' : '#C9D3DB'; g.fillRect(x, y, w, 2); } })),
  basalt: V(s => tile(g => { const r = rnd(s * 11 + 47); g.fillStyle = '#5E5650'; g.fillRect(0, 0, 16, 16); clumps(g, r, [3, 5, 2, 4][s % 4], ['#6A625B', '#524B46'], 1, 4); g.fillStyle = '#453F3B'; const o = r() * 5 | 0; g.fillRect(3 + o, 0, 1, 16); g.fillRect(10 + o, 0, 1, 16); g.fillStyle = '#7A716A'; g.fillRect(0, 0, 16, 1); g.fillRect(4 + o, 4, 1, 1); g.fillRect(11 + o, 10, 1, 1); })),
  shell_limestone: V(s => tile(g => { const r = rnd(s * 11 + 53); g.fillStyle = '#EFE4CC'; g.fillRect(0, 0, 16, 16); clumps(g, r, [3, 5, 2, 4][s % 4], ['#E6D9BC', '#F5EDDA'], 1, 4);
    const fan = [[2, 2], [1, 4], [0, 6], [0, 6]], draw = (x, y, c) => fan.forEach(([o, w], k) => g.fillRect(x + o, y + k, w, 1));   // a chunky little fan shell, 6 x 4, with a 1px darker rim
    const spots = [[[1, 2], [8, 1], [5, 9], [11, 11]], [[9, 3], [2, 8], [10, 10]], [[3, 1], [10, 6], [1, 11], [8, 12]], [[6, 2], [1, 7], [9, 9]]][s % 4];
    spots.forEach(([x, y], k) => { const peach = (k + s) % 2 === 0; g.fillStyle = peach ? '#C99876' : '#A9A59A'; [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([dx, dy]) => draw(x + dx, y + dy)); g.fillStyle = peach ? '#F2C9A8' : '#D9D8D2'; draw(x, y); g.fillStyle = peach ? '#E3AE8A' : '#C4C2BA'; g.fillRect(x + 1, y + 2, 1, 2); g.fillRect(x + 3, y + 1, 1, 3); g.fillRect(x + 5, y + 2, 1, 2); }); })),
  chalk_sand: V(s => tile(g => { const r = rnd(s * 11 + 59); g.fillStyle = '#F3E6C8'; g.fillRect(0, 0, 16, 16); for (let i = 0; i < 5; i++){ g.fillStyle = i % 2 ? '#E8D9B6' : '#FBF2DC'; g.fillRect(r() * 13 | 0, r() * 15 | 0, 2 + (r() * 3 | 0), 1); } g.fillStyle = '#DCCBA2'; for (let i = 0; i < 4; i++) g.fillRect(r() * 15 | 0, r() * 15 | 0, 1, 1); })),
  ripple_sand: V(s => tile(g => { g.fillStyle = '#E3C98E'; g.fillRect(0, 0, 16, 16); for (let y = 1; y < 16; y += 4){ for (let x = 0; x < 16; x++){ const yy = y + ((x + s * 2) % 8 < 4 ? 0 : 1); g.fillStyle = '#C9AB6C'; g.fillRect(x, yy, 1, 1); g.fillStyle = '#F0DDAA'; g.fillRect(x, yy - 1 < 0 ? 0 : yy - 1, 1, 1); } } })),
  brick:      tile(g => { g.fillStyle = '#d8d0c4'; g.fillRect(0, 0, 16, 16); const r = rnd(8); for (let row = 0; row < 4; row++) for (let i = -1; i < 3; i++){ const x = i * 8 + (row % 2 ? 4 : 0); g.fillStyle = shade('#d4553a', (r() - .5) * .12); g.fillRect(x + 1, row * 4 + 1, 7, 3); } }),
  gold: tile(g => { const r = rnd(29); g.fillStyle = '#A9B0B8'; g.fillRect(0, 0, 16, 16); clumps(g, r, 4, ['#B9C0C7', '#98A0A8']); for (let i = 0; i < 6; i++){ g.fillStyle = i % 2 ? '#FFC94D' : '#F5A623'; const x = r() * 13 | 0, y = r() * 13 | 0; g.fillRect(x, y, 2 + (r() * 2 | 0), 2); } }),
  // ore tiles: the stone look with chunky nuggets, each with a dark edge and a light glint so they read at a distance
  ...Object.fromEntries([['iron_ore', '#7A8799', '#3E4756', 61], ['copper_ore', '#F08A4B', '#C25A2C', 67], ['silver_ore', '#F4F8FF', '#B8C6D8', 71], ['diamond_ore', '#7FF0F5', '#2FB3C6', 73]].map(([k, a, d, sd]) => [k, tile(g => {
    const r = rnd(sd); g.fillStyle = '#A9B0B8'; g.fillRect(0, 0, 16, 16); clumps(g, r, 3, ['#B4BBC2', '#A0A7AF'], 1, 3);
    [[2, 2], [9, 3], [4, 9], [11, 10], [7, 13]].forEach(([x, y], i) => { if (k === 'diamond_ore' && i > 3) return; const w = 2 + (r() * 2 | 0); g.fillStyle = '#6E757D'; g.fillRect(x, y + 1, w + 1, 2); g.fillStyle = d; g.fillRect(x, y, w, 2); g.fillStyle = a; g.fillRect(x, y, w - 1, 1); g.fillStyle = '#FFFFFF'; g.fillRect(x, y, 1, 1); });
  })])),
  coal_ore: V(s => tile(g => { const r = rnd(s * 11 + 79); g.fillStyle = '#5E5650'; g.fillRect(0, 0, 16, 16); clumps(g, r, 3, ['#6A625B', '#524B46'], 1, 3);
    [[2, 2], [9, 4], [4, 10], [11, 11]].forEach(([x, y], i) => { if (i === 3 && s % 2) return; const w = 3 + (r() * 2 | 0); g.fillStyle = '#2E2A27'; g.fillRect(x, y + 1, w + 1, 3); g.fillStyle = '#141211'; g.fillRect(x, y, w, 3); g.fillStyle = '#6F6A66'; g.fillRect(x, y, 1, 1); }); })),
  mine_rock:  tile(g => { const r = rnd(61); g.fillStyle = '#5E534A'; g.fillRect(0, 0, 16, 16); clumps(g, r, 8, ['#6B5F55', '#4C433C']); }),
  mine_floor: tile(g => { const r = rnd(67); g.fillStyle = '#7A6E62'; g.fillRect(0, 0, 16, 16); clumps(g, r, 4, ['#6C6157', '#887B6E'], 1, 3); }),
  rubble:     tile(g => { const r = rnd(71); g.fillStyle = '#B9A58C'; g.fillRect(0, 0, 16, 16); clumps(g, r, 5, ['#A8937A', '#C8B59C'], 2, 4); g.fillStyle = '#7E6B57'; for (let i = 0; i < 4; i++) g.fillRect(r() * 14 | 0, r() * 14 | 0, 3, 1); }),
  bedrock: tile(g => { const r = rnd(31); g.fillStyle = '#55565E'; g.fillRect(0, 0, 16, 16); clumps(g, r, 8, ['#63646D', '#45464D']); }),
  farm_dry:   tile(g => { noise(g, '#b47a46', .12, 43); g.fillStyle = 'rgba(70,35,10,.45)'; [2, 6, 10, 14].forEach(y => g.fillRect(0, y, 16, 1)); g.fillStyle = 'rgba(255,220,170,.18)'; [1, 5, 9, 13].forEach(y => g.fillRect(0, y, 16, 1)); edge(g); }),
  farm_wet:   tile(g => { noise(g, '#6e4424', .12, 47); g.fillStyle = 'rgba(30,12,0,.5)'; [2, 6, 10, 14].forEach(y => g.fillRect(0, y, 16, 1)); g.fillStyle = 'rgba(160,200,255,.18)'; [1, 5, 9, 13].forEach(y => g.fillRect(0, y, 16, 1)); edge(g); }),
  soil_wet: tile(g => { const r = rnd(53); g.fillStyle = '#8A5A34'; g.fillRect(0, 0, 16, 16); clumps(g, r, 8, ['#7A4C2A', '#9A6A40']); }),
  // hay bale: golden straw lying one way, two oak-brown cords round it
  hay_top:  tile(g => { const r = rnd(53); g.fillStyle = '#F2C14E'; g.fillRect(0, 0, 16, 16); for (let i = 0; i < 22; i++){ g.fillStyle = ['#E0A83C', '#FFD877', '#D99A34'][i % 3]; g.fillRect(r() * 14 | 0, r() * 16 | 0, 2 + (r() * 3 | 0), 1); }
    g.fillStyle = '#B57A4E'; g.fillRect(4, 0, 1, 16); g.fillRect(11, 0, 1, 16); g.fillStyle = 'rgba(0,0,0,.10)'; g.fillRect(0, 15, 16, 1); g.fillRect(15, 0, 1, 16); }),
  hay_side: tile(g => { const r = rnd(59); g.fillStyle = '#EDB947'; g.fillRect(0, 0, 16, 16); for (let i = 0; i < 22; i++){ g.fillStyle = ['#D99A34', '#FFD877', '#E0A83C'][i % 3]; g.fillRect(r() * 16 | 0, r() * 14 | 0, 1, 2 + (r() * 3 | 0)); }
    g.fillStyle = '#B57A4E'; g.fillRect(4, 0, 1, 16); g.fillRect(11, 0, 1, 16); g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(0, 15, 16, 1); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(0, 0, 16, 1); }),
  bed_top:    tile(g => { g.fillStyle = '#e8574a'; g.fillRect(0, 0, 16, 16); noise(g, '#e8574a', .08, 37, .6); g.fillStyle = '#fff6e8'; g.fillRect(1, 1, 14, 5); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, 6, 16, 1); g.fillStyle = 'rgba(255,255,255,.25)'; for (let x = 2; x < 16; x += 4) g.fillRect(x, 9, 2, 5); }),
  bed_side:   tile(g => { noise(g, '#d29a5c', .1, 41); g.fillStyle = '#e8574a'; g.fillRect(0, 2, 16, 6); g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(0, 8, 16, 1); g.fillStyle = '#8a5530'; g.fillRect(0, 12, 2, 4); g.fillRect(14, 12, 2, 4); })
};
// KayKit look (owner 2026-11-27: "make it look like theirs"): KayKit Block Bits blocks baked into top/side pictures (img/kayblocks,
// design/island-v3/bake.html) dressed on our fast blocks. On by default; ?look=ours or localStorage fc-look="ours" shows our own tiles.
export const KAYLOOK = (() => { try{ const q = new URLSearchParams(location.search).get('look'); if (q) return q !== 'ours'; return JSON.parse(localStorage.getItem('fc-look') || '"kay"') !== 'ours'; }catch(e){ return true; } })();
if (KAYLOOK && typeof document !== 'undefined'){
  const L = new THREE.TextureLoader(), img = n => { const u = new URL(`../../img/kayblocks/${n}.png`, import.meta.url).href, t = L.load(u); t.userData.url = u; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.minFilter = THREE.LinearMipmapLinearFilter; return t; };
  const K = { grass_top: 'dirt_with_grass_top', grass_side: 'dirt_with_grass_side', soil: 'dirt_side', stone: 'stone_side', sand: 'sand_A_side', log_side: 'wood_side', log_top: 'wood_top',
    brick: 'bricks_B_side', gold: 'stone_with_gold_side', copper_ore: 'stone_with_copper_side', silver_ore: 'stone_with_silver_side', bedrock: 'stone_dark_side',
    path_brick_top: 'fc_path_brick_top', path_brick_side: 'fc_path_brick_side', ochre_clay: 'bricks_B_top', moss_turf: 'grass_top', pebble_bed: 'gravel_side', basalt: 'stone_dark_side', shell_limestone: 'stone_top', chalk_sand: 'sand_B_top', ripple_sand: 'sand_A_side', mine_rock: 'fc_mine_rock_side', mine_floor: 'fc_mine_floor_top', rubble: 'fc_rubble_side' };
  for (const [k, n] of Object.entries(K)) if (T[k]) T[k] = img(n);
}
const tex = (k, v = 0) => Array.isArray(T[k]) ? T[k][v % VARIANTS] : T[k];
const faces = b => Array.isArray(b.tex) ? b.tex : Array(6).fill(b.tex);
export const blockMaterials = BLOCKS.map(b => { if (!b.tex) return null; const cache = {}; return faces(b).map(k => cache[k] || (cache[k] = new THREE.MeshStandardMaterial({ map: tex(k), roughness: .92, metalness: 0 }))); });
// world materials: vertex colours carry the top-to-bottom shading of look E; leaves stay matte
const variantsOf = b => faces(b).some(k => Array.isArray(T[k])) ? VARIANTS : 1;
const worldMaterials = (b, v) => { const cache = {}; return faces(b).map(k => cache[k] || (cache[k] = new THREE.MeshStandardMaterial({ map: tex(k, v), vertexColors: true, roughness: b.id === 'leaves' || b.id === 'fruit_leaves' ? 1 : .88, metalness: 0,
  }))); };
export function blockIcon(id){ const b = BLOCKS[BLOCK[id]]; if (!b || !b.tex) return ''; const f = Array.isArray(b.tex) ? b.tex : Array(6).fill(b.tex); return [tex(f[2]), tex(f[0])].map(t => t.image && t.image.toDataURL ? t.image.toDataURL() : t.userData && t.userData.url || ''); }   // KayKit-look tiles are pictures: hand back their URL

const LOCKED = new THREE.Color(.80, .77, .72), FREE = new THREE.Color(1, 1, 1), TINT = new THREE.Color();
// grey light factor per vertex: top faces 1, sides from .98 at the top edge down to .74 at the foot (flat = no gradient, for leaves)
function shadeGeo(geo, grad){ const pos = geo.attributes.position, nrm = geo.attributes.normal, n = pos.count, c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++){ const k = !grad || nrm.getY(i) > .6 ? 1 : .74 + .24 * (pos.getY(i) + .5); c.set([k, k, k], i * 3); } geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); return geo; }
const hash = (x, y, z) => { let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return (h ^ (h >>> 16)) >>> 0; };
export { rnd as tileRandom, shade as tileShade };
const LEAF_BAND = [1.16, 1.04, .93, .83];   // a crown is painted in bands: brightest on top, darker toward its base   // cells nobody may dig or build on read a little darker and warmer
const CH = 16;
const instanceList = colors => ({ count: 0, matrix: new Float32Array(0), color: colors ? new Float32Array(0) : null });
function appendInstance(list, matrix, color){
  const i = list.count++; if (i * 16 === list.matrix.length){
    const cap = Math.max(16, i * 2), m = new Float32Array(cap * 16); m.set(list.matrix); list.matrix = m;
    if (color){ const c = new Float32Array(cap * 3); c.set(list.color); list.color = c; }
  }
  matrix.toArray(list.matrix, i * 16); if (color) color.toArray(list.color, i * 3);
}
export class VoxelWorld {
  constructor(scene, { size = 32, height = 16 } = {}){
    this.N = size; this.H = height; this.H0 = (size - 1) / 2; this.cells = new Uint8Array(size * size * height);
    this.scene = scene; this.dirty = true; this.meshes = {};
    this.chunkSide = Math.ceil(size / CH); this.dirtyChunks = new Set();
    this.chunks = Array.from({ length: this.chunkSide ** 2 }, () => ({ meshes: {}, core: instanceList(false), coreKeys: [] }));
    // look E: softly rounded clay blocks, lighter on top and darker toward the foot (vertex colours). Phones get a lighter bevel.
    const seg = matchMedia('(pointer:coarse)').matches ? 1 : 2, round = KAYLOOK ? shadeGeo(new THREE.BoxGeometry(1, 1, 1), true) : shadeGeo(new RoundedBoxGeometry(1, 1, 1, seg, .045), true), square = shadeGeo(new THREE.BoxGeometry(1, 1, 1), false);
    this.nv = {}; this.geos = { round, square }; this.hiddenIdx = -1; this.proxyMats = {};
    this.core = new THREE.InstancedMesh(new THREE.BoxGeometry(.97, .97, .97), new THREE.MeshStandardMaterial({ color: KAYLOOK ? '#5f6b3a' : '#3B2A1E', roughness: 1 }), size * size * 3); this.core.count = 0; this.core.frustumCulled = false; this.core.receiveShadow = true; scene.add(this.core);
    BLOCKS.forEach((b, i) => { if (!b.tex) return; const nv = this.nv[i] = variantsOf(b), big = b.terrain || i === BLOCK.soil || i === BLOCK.stone || i === BLOCK.grass || i === BLOCK.sand;   // terrain kinds can fill whole islands, so they get the full-size cap (rebuild skips anything over its cap)
      for (let v = 0; v < nv; v++){ const im = new THREE.InstancedMesh(isLeafy(i) ? square : round, worldMaterials(b, v), big ? size * size * 2 : 6000);   // leaves stay square so a crown reads as one painted shape
        im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.setColorAt(0, FREE); im.count = 0; scene.add(im); this.meshes[i + '_' + v] = im; } });
  }
  idx(x, y, z){ return (y * this.N + z) * this.N + x; }
  inside(x, y, z){ return x >= 0 && z >= 0 && y >= 0 && x < this.N && z < this.N && y < this.H; }
  get(x, y, z){ return this.inside(x, y, z) ? this.cells[this.idx(x, y, z)] : 0; }
  // lock(x, z): cells nobody may change once the room is built (islanders' plots, the pier); a room sets it after laying its terrain
  set(x, y, z, b){ if (!this.inside(x, y, z) || (this.lock && this.lock(x, z, y))) return false; const i0 = this.idx(x, y, z); if (this.pieceEdits && (BLOCKS[b]?.piece || BLOCKS[this.cells[i0]]?.piece)) this.pieceEdits.add(i0);   /* pieces.js redraws door/window/fence/gate cells */
    this.cells[i0] = b; this.markChunk(x, z);
    // An edit can expose a face across a chunk boundary.
    if (x % CH === 0) this.markChunk(x - 1, z); if (x % CH === CH - 1) this.markChunk(x + 1, z);
    if (z % CH === 0) this.markChunk(x, z - 1); if (z % CH === CH - 1) this.markChunk(x, z + 1);
    if (b && this.get(x, y - 1, z) === BLOCK.grass) this.cells[this.idx(x, y - 1, z)] = BLOCK.soil;      // grass under a block turns to soil
    return true; }
  markChunk(x, z){ if (x >= 0 && z >= 0 && x < this.N && z < this.N) this.dirtyChunks.add(Math.floor(z / CH) * this.chunkSide + Math.floor(x / CH)); }
  markFocus(x, z){
    const x0 = Math.max(0, Math.ceil(x - 2)), z0 = Math.max(0, Math.ceil(z - 2)), x1 = Math.min(this.N - 1, Math.floor(x + 2)), z1 = Math.min(this.N - 1, Math.floor(z + 2));
    if (x0 > x1 || z0 > z1) return;
    for (let cz = Math.floor(z0 / CH); cz <= Math.floor(z1 / CH); cz++) for (let cx = Math.floor(x0 / CH); cx <= Math.floor(x1 / CH); cx++) this.dirtyChunks.add(cz * this.chunkSide + cx);
  }
  setFocus(cx, cz){ if (cx === this.px && cz === this.pz) return;
    this.markFocus(this.px, this.pz); this.px = cx; this.pz = cz; this.markFocus(cx, cz); }
  // digging juice: the block being dug is hidden and drawn by a stand-in copy that can wobble and flash (player.js dig)
  hide(x, y, z){ const i = x === undefined ? -1 : this.idx(x, y, z); if (i !== this.hiddenIdx){
    for (const j of [this.hiddenIdx, i]) if (j >= 0 && j < this.cells.length) this.markChunk(j % this.N, Math.floor(j / this.N) % this.N);
    this.hiddenIdx = i; } }
  proxy(x, y, z){ const b = this.get(x, y, z); if (!b || !this.nv[b] || BLOCKS[b].short) return null;
    const key = b + '_' + (this.nv[b] > 1 ? hash(x, y, z) & 3 : 0), src = this.meshes[key]; if (!src) return null;
    const mats = this.proxyMats[key] || (this.proxyMats[key] = src.material.map(m => { const c = m.clone(); c.emissive = new THREE.Color('#fff2d6'); c.emissiveIntensity = 0; return c; }));
    const m = new THREE.Mesh(isLeafy(b) ? this.geos.square : this.geos.round, mats); m.castShadow = m.receiveShadow = true; m.position.copy(this.center(x, y, z)); return m; }
  solid(x, y, z){ return !!(BLOCKS[this.get(x, y, z)] || {}).solid; }
  lit(x, y, z){ return !!(BLOCKS[this.get(x, y, z)] || {}).light; }   /* a placed light (torch, lantern...) */
  cellOf(px, py, pz){ return [Math.round(px + this.H0), Math.floor(py), Math.round(pz + this.H0)]; }
  wx(i){ return i - this.H0; }
  center(x, y, z){ return new THREE.Vector3(this.wx(x), y + .5, this.wx(z)); }
  top(x, z){ for (let y = this.H - 1; y >= 0; y--) if (this.solid(x, y, z)) return y + 1; return 0; }
  topBlock(x, z){ for (let y = this.H - 1; y >= 0; y--){ const b = this.get(x, y, z); if (b) return { y, b }; } return null; }
  boxHits(x0, y0, z0, x1, y1, z1){
    const H = this.H0;
    for (let x = Math.round(x0 + H); x <= Math.round(x1 + H); x++)
      for (let z = Math.round(z0 + H); z <= Math.round(z1 + H); z++)
        for (let y = Math.floor(y0); y <= Math.floor(y1 - 1e-6); y++) if (this.solid(x, y, z) || (BLOCKS[this.get(x, y - 1, z)] || {}).tall) return true;   /* a fence or shut gate is 1.5 tall: the cell above it blocks walking too */
    return false;
  }
  lineHit(a, b, step = .12){
    const d = b.clone().sub(a), L = d.length(); d.normalize();
    for (let t = 0; t < L; t += step){ const p = a.clone().addScaledVector(d, t); const [x, y, z] = this.cellOf(p.x, p.y, p.z); if (this.solid(x, y, z)) return t; }
    return null;
  }
  // voxel ray walk (Amanatides & Woo). Returns the first solid cell and the face we came through.
  raycast(origin, dir, maxDist = 6){
    const o = { x: origin.x + this.H0 + .5, y: origin.y, z: origin.z + this.H0 + .5 }, d = dir.clone().normalize();
    let x = Math.floor(o.x), y = Math.floor(o.y), z = Math.floor(o.z);
    const sx = Math.sign(d.x), sy = Math.sign(d.y), sz = Math.sign(d.z);
    const tdx = sx ? Math.abs(1 / d.x) : Infinity, tdy = sy ? Math.abs(1 / d.y) : Infinity, tdz = sz ? Math.abs(1 / d.z) : Infinity;
    let tx = sx > 0 ? (x + 1 - o.x) * tdx : sx < 0 ? (o.x - x) * tdx : Infinity, ty = sy > 0 ? (y + 1 - o.y) * tdy : sy < 0 ? (o.y - y) * tdy : Infinity, tz = sz > 0 ? (z + 1 - o.z) * tdz : sz < 0 ? (o.z - z) * tdz : Infinity;
    let n = [0, 0, 0], t = 0;
    for (let i = 0; i < 64 && t <= maxDist; i++){
      if (this.solid(x, y, z) || this.lit(x, y, z) || (BLOCKS[this.get(x, y, z)] || {}).piece) return { x, y, z, n, t };   /* an open door or gate can still be aimed at (to shut it) */
      if (tx < ty && tx < tz){ x += sx; t = tx; tx += tdx; n = [-sx, 0, 0]; } else if (ty < tz){ y += sy; t = ty; ty += tdy; n = [0, -sy, 0]; } else { z += sz; t = tz; tz += tdz; n = [0, 0, -sz]; }
    }
    return null;
  }
  scanChunk(id, M){
    const { meshes, core, coreKeys } = this.chunks[id], N = this.N, H = this.H;
    for (const k in meshes) meshes[k].count = 0; core.count = 0; coreKeys.length = 0;
    const x0 = id % this.chunkSide * CH, z0 = Math.floor(id / this.chunkSide) * CH, x1 = Math.min(x0 + CH, N), z1 = Math.min(z0 + CH, N);
    const renderBlock = this.renderBlock || ((x, y, z) => this.get(x, y, z));   /* a room can draw its cells differently (the dungeon's stone style) */
    const leafy = b2 => !b2 || isLeafy(b2) || b2 === BLOCK.lava || BLOCKS[b2].light || !!BLOCKS[b2].see;   // lava is drawn as a liquid, so the rock round it must show; lights and see-through pieces too
    for (let y = 0; y < H; y++) for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++){
      const i = this.idx(x, y, z), b = this.renderBlock ? renderBlock(x, y, z) : this.cells[i]; if (!b || !this.nv[b] || i === this.hiddenIdx) continue;
      const open = leafy(renderBlock(x + 1, y, z)) || leafy(renderBlock(x - 1, y, z)) || leafy(renderBlock(x, y + 1, z)) || leafy(renderBlock(x, y, z + 1)) || leafy(renderBlock(x, y, z - 1)) || (y > 0 && leafy(renderBlock(x, y - 1, z)));
      if (!open) continue;
      const h = hash(x, y, z), key = this.renderBatch?.(x, y, z, h) || b + '_' + (this.nv[b] > 1 ? h & 3 : 0), list = meshes[key] || (meshes[key] = instanceList(true));
      // A capped mesh cannot contribute any more blocks to the core.
      if (list.count >= this.meshes[key].instanceMatrix.count) continue;
      // per-block tint: a small random lightness so no two blocks match, a darker warm tone on protected ground, bands on tree crowns
      let k = 1 + ((h >>> 8 & 255) / 255 - .5) * .035;
      if (isLeafy(b)){ let up = 0; while (up < 3 && isLeafy(this.get(x, y + up + 1, z))) up++; k *= LEAF_BAND[up]; }
      TINT.copy(this.renderTint ? this.renderTint(x, y, z, b) : this.lock && this.px !== undefined && Math.abs(x - this.px) <= 2 && Math.abs(z - this.pz) <= 2 && this.lock(x, z, y) ? LOCKED : FREE).multiplyScalar(k);
      if (BLOCKS[b].short){ M.makeScale(1, .56, 1); M.setPosition(this.wx(x), y + .28, this.wx(z)); }
      else { M.makeTranslation(this.wx(x), y + .5, this.wx(z)); if (!isLeafy(b)){ coreKeys.push(key); appendInstance(core, M); } }
      appendInstance(list, M, TINT);
    }
  }
  rebuildFull(){ this.dirty = true; this.rebuild(); }
  rebuild(){
    if (!this.dirty && !this.dirtyChunks.size) return;
    const M = new THREE.Matrix4();
    if (this.dirty){ for (let i = 0; i < this.chunks.length; i++) this.scanChunk(i, M); }
    else for (const i of this.dirtyChunks) this.scanChunk(i, M);
    for (const k in this.meshes) this.meshes[k].count = 0;
    const core = this.core, coreArray = core.instanceMatrix.array; core.count = 0;
    for (const chunk of this.chunks){
      let clipped;
      for (const k in chunk.meshes){
        const list = chunk.meshes[k], m = this.meshes[k], n = Math.min(list.count, m.instanceMatrix.count - m.count);
        if (n < list.count) (clipped || (clipped = {}))[k] = n;
        if (!n) continue;
        if (!m.instanceColor) m.setColorAt(0, FREE);   /* meshes a room adds later (the dungeon's stone batches) get their colour buffer here */
        m.instanceMatrix.array.set(list.matrix.subarray(0, n * 16), m.count * 16);
        m.instanceColor.array.set(list.color.subarray(0, n * 3), m.count * 3); m.count += n;
      }
      const cap = core.instanceMatrix.count, matrices = chunk.core.matrix;
      if (!clipped){
        const n = Math.min(chunk.core.count, cap - core.count);
        if (n) coreArray.set(matrices.subarray(0, n * 16), core.count * 16); core.count += n;
      } else {
        // Skip core entries whose block mesh ran out of space.
        for (let i = 0; i < chunk.core.count && core.count < cap; i++){
          const k = chunk.coreKeys[i]; if (k in clipped && clipped[k]-- <= 0) continue;
          coreArray.set(matrices.subarray(i * 16, (i + 1) * 16), core.count++ * 16);
        }
      }
    }
    core.instanceMatrix.needsUpdate = true;
    for (const k in this.meshes){ const m = this.meshes[k]; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    this.dirty = false; this.dirtyChunks.clear();
  }
  save(){ const out = []; let last = -1, run = 0; for (const v of this.cells){ if (v === last && run < 65535) run++; else { if (run) out.push(last, run); last = v; run = 1; } } out.push(last, run); return out; }
  load(rle){ this.loadCount = (this.loadCount || 0) + 1; let i = 0; for (let k = 0; k < rle.length; k += 2){ this.cells.fill(rle[k], i, i + rle[k + 1]); i += rle[k + 1]; } this.dirty = true; }
}
