// Robobit & TurBot duo logic (pure: no three, no engine, runs in plain node). Two robots run their own programs in lockstep on one
// grid: every beat each robot does one primitive; TurBot (turtle) resolves first, then Robobit (rabbit), then collisions.
// Spec: docs/superpowers/specs/2026-12-02-coding-robots-design.md · Plan: docs/superpowers/plans/2026-12-03-robots-duo-logic.md
// Grid = array of rows (z = 0 is the north row), one char per cell:
//   '.' floor   '#' wall   '~' water (TurBot swims, Robobit splashes)   'b' low block (Robobit HOPs over it)
//   'S' stone (TurBot PUSHes it one cell; into water it fills the water: a stepping stone)
//   'P' plate (held only while TurBot stands on it)   'D' gate (open only while the plate is held)
//   'R' Robobit's goal (carrot)   'T' TurBot's goal (flag)   (goals and the plate are floor)
// dir 0 = north, 1 = east, 2 = south, 3 = west. Cmd = 'F' | 'L' | 'R' | 'WAIT' | 'HOP' (rabbit) | 'PUSH' (turtle).
// A tile's address is its index path in the program, as in code-logic.js.
import { DIRS, countCmds } from './code-logic.js';

export const ROBOTS = ['turtle', 'rabbit'];                 // resolve order inside a beat

const inBoard = (rows, x, z) => z >= 0 && z < rows.length && x >= 0 && x < rows[z].length;
const cellAt = (rows, x, z) => inBoard(rows, x, z) ? rows[z][x] : null;
const FLOOR = new Set(['.', 'R', 'T', 'P']);
const walkable = (c, robot, plateHeld) => FLOOR.has(c) || (c === 'D' && plateHeld) || (c === '~' && robot === 'turtle');
const setCell = (rows, x, z, ch) => { rows[z] = rows[z].slice(0, x) + ch + rows[z].slice(x + 1); };   // rows is the runner's own copy
const ONLY = { HOP: 'rabbit', PUSH: 'turtle' }, PRIMS = new Set(['F', 'L', 'R', 'WAIT', 'HOP', 'PUSH']);

// a loop the runner can run: a whole count >= 1 and a list body; anything else is a bad tile
const goodLoop = c => !!c && c.loop !== undefined && Number.isInteger(c.loop) && c.loop >= 1 && Array.isArray(c.body);
// will this list ever yield something? (a loop of nothing is skipped, so it can never hang the page; a bad tile yields '?')
const yields = list => list.some(c => !goodLoop(c) || yields(c.body));
// one primitive at a time, as { cmd, at }; loops expand lazily, so a huge loop costs nothing until it is stepped.
// Anything that is not a string or a good loop comes out as a bad tile (cmd '?'), never a silent skip; so does a program
// that is not a list (address []).
function* flatten(list, at){
  if (list === undefined || list === null) return;
  if (!Array.isArray(list)){ yield { cmd: '?', at }; return; }
  for (let i = 0; i < list.length; i++){
    const c = list[i], a = [...at, i];
    if (typeof c === 'string') yield { cmd: c, at: a };
    else if (goodLoop(c)){
      if (!yields(c.body)) continue;
      for (let k = 0; k < c.loop; k++) yield* flatten(c.body, [...a, 'body']);
    } else yield { cmd: '?', at: a };
  }
}

// ---- program checks ----
// { ok, robot, reason }: every tile must be in level.tiles[robot] ('loop' allows loops), HOP only for the rabbit and PUSH only for
// the turtle (even if the level lists them wrongly), loop counts 1..maxLoop, and countCmds(program) <= level.slots[robot].
export function validateDuo(programs, level, maxLoop = 9){
  for (const robot of ['rabbit', 'turtle']){
    const allowed = new Set((level.tiles || {})[robot] || []), prog = (programs || {})[robot] || [];
    const bad = list => {
      if (!Array.isArray(list)) return 'not a list';
      for (const c of list){
        if (typeof c === 'string'){
          if (!PRIMS.has(c) || !allowed.has(c)) return 'tile ' + c + ' is not offered';
          if (ONLY[c] && ONLY[c] !== robot) return c + ' is not a ' + robot + ' tile';
          continue;
        }
        if (c && c.loop !== undefined){
          if (!allowed.has('loop')) return 'loop is not offered';
          if (!Number.isInteger(c.loop) || c.loop < 1 || c.loop > maxLoop) return 'bad loop count';
          const r = bad(c.body); if (r) return r; continue;
        }
        return 'unknown tile';
      }
      return null;
    };
    const reason = bad(prog); if (reason) return { ok: false, robot, reason };
    const cap = (level.slots || {})[robot]; if (cap !== undefined && countCmds(prog) > cap) return { ok: false, robot, reason: 'too many tiles' };
  }
  return { ok: true, robot: null, reason: null };
}

// Runs both programs: { beats, grid, end, error, who, at }. Every beat records both robots' Step
// { x, z, dir, cmd, at, asleep?, bump? }. Any bump or crash stops both robots after recording that beat.
export function runDuo(grid, starts, programs = {}, maxBeats = 200){
  const rows = grid.slice();
  const pos = { rabbit: { ...starts.rabbit, dir: starts.rabbit.dir | 0 }, turtle: { ...starts.turtle, dir: starts.turtle.dir | 0 } };
  const gens = { rabbit: flatten(programs.rabbit, []), turtle: flatten(programs.turtle, []) };
  const beats = []; let error = null, who = null, at = null;
  while (!error){
    const items = {}; for (const r of ROBOTS){ const n = gens[r].next(); items[r] = n.done ? null : n.value; }
    if (!items.rabbit && !items.turtle) break;
    if (beats.length >= maxBeats){ error = 'steps'; break; }
    const beat = {};
    for (const r of ROBOTS){
      const p = pos[r], it = items[r], other = pos[r === 'rabbit' ? 'turtle' : 'rabbit'];
      if (error){ beat[r] = { ...p, cmd: null, at: null }; continue; }          // the other robot already stopped this beat
      if (!it){ beat[r] = { ...p, cmd: null, at: null, asleep: true }; continue; }
      const step = { ...p, cmd: it.cmd, at: it.at };
      const fail = (e, cell) => { error = e; who = e === 'crash' ? 'both' : r; at = it.at; if (cell) step.bump = cell; };
      const held = cellAt(rows, pos.turtle.x, pos.turtle.z) === 'P';
      const fx = p.x + DIRS[p.dir][0], fz = p.z + DIRS[p.dir][1], ahead = cellAt(rows, fx, fz);
      const moveTo = (x, z) => { p.x = step.x = x; p.z = step.z = z; };
      const isOther = (x, z) => other.x === x && other.z === z;
      if (!PRIMS.has(it.cmd) || (ONLY[it.cmd] && ONLY[it.cmd] !== r)) fail('tile');
      else if (it.cmd === 'L') p.dir = step.dir = (p.dir + 3) % 4;
      else if (it.cmd === 'R') p.dir = step.dir = (p.dir + 1) % 4;
      else if (it.cmd === 'F' || (it.cmd === 'PUSH' && ahead !== 'S')){
        if (isOther(fx, fz)) fail('crash', [fx, fz]);
        else if (r === 'rabbit' && ahead === '~') fail('splash', [fx, fz]);
        else if (!walkable(ahead, r, held)) fail('bump', [fx, fz]);
        else moveTo(fx, fz);
      } else if (it.cmd === 'PUSH'){                                            // a stone is ahead
        const bx = fx + DIRS[p.dir][0], bz = fz + DIRS[p.dir][1], beyond = cellAt(rows, bx, bz);
        if (isOther(bx, bz) || (beyond !== '.' && beyond !== '~')) fail('bump', [fx, fz]);
        else { setCell(rows, fx, fz, '.'); setCell(rows, bx, bz, beyond === '~' ? '.' : 'S'); moveTo(fx, fz); }
      } else if (it.cmd === 'HOP'){
        const lx = fx + DIRS[p.dir][0], lz = fz + DIRS[p.dir][1];
        if (ahead !== 'b' && ahead !== '~') fail('bump', [fx, fz]);
        else if (isOther(lx, lz)) fail('crash', [lx, lz]);
        else if (!walkable(cellAt(rows, lx, lz), r, held)) fail(cellAt(rows, lx, lz) === '~' ? 'splash' : 'bump', [lx, lz]);
        else moveTo(lx, lz);
      }
      beat[r] = step;
    }
    beats.push(beat);
  }
  const reached = { rabbit: cellAt(rows, pos.rabbit.x, pos.rabbit.z) === 'R', turtle: cellAt(rows, pos.turtle.x, pos.turtle.z) === 'T' };
  return { beats, grid: rows, end: { rabbit: { ...pos.rabbit }, turtle: { ...pos.turtle } }, reached, error, who, at };
}

// ---- scoring ----
// a pass: no error, and every robot that has a goal on the level's grid ends on it
export function duoPassed(level, run){
  if (!run || run.error) return false;
  const has = ch => (level.grid || []).some(r => r.includes(ch));
  return (!has('R') || run.reached.rabbit) && (!has('T') || run.reached.turtle);
}
// the prediction star: a guess [x, z] for every robot that ran at least one tile, each equal to that robot's end cell.
// Missing, malformed or off-board guesses are simply wrong; this never throws.
export function predictedRight(run, guesses){
  if (!run || !guesses || typeof guesses !== 'object') return false;
  const ran = r => run.beats.some(b => b[r] && b[r].cmd);
  const same = (g, e) => Array.isArray(g) && g.length === 2 && g[0] === e.x && g[1] === e.z;
  const active = ['rabbit', 'turtle'].filter(ran);
  return active.length > 0 && active.every(r => same(guesses[r], run.end[r]));
}
// 0 if not passed; else 1, +1 for a right prediction, +1 for a program at or under par (both robots' tiles together)
export function starsFor(level, programs, run, guesses){
  if (!duoPassed(level, run)) return 0;
  const tiles = countCmds((programs || {}).rabbit || []) + countCmds((programs || {}).turtle || []);
  return 1 + (predictedRight(run, guesses) ? 1 : 0) + (level.par !== undefined && tiles <= level.par ? 1 : 0);
}
