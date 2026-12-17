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
import { CODE, DIRS, countCmds, tileAt } from './code-logic.js';

export const ROBOTS = ['turtle', 'rabbit'];                 // resolve order inside a beat

const inBoard = (rows, x, z) => z >= 0 && z < rows.length && x >= 0 && x < rows[z].length;
const cellAt = (rows, x, z) => inBoard(rows, x, z) ? rows[z][x] : null;
const FLOOR = new Set(['.', 'R', 'T', 'P', 'B']);
const walkable = (c, robot, plateHeld) => FLOOR.has(c) || (c === 'D' && plateHeld) || (c === '~' && robot === 'turtle');
const setCell = (rows, x, z, ch) => { rows[z] = rows[z].slice(0, x) + ch + rows[z].slice(x + 1); };   // rows is the runner's own copy
const ONLY = { HOP: 'rabbit', PUSH: 'turtle', S: 'rabbit', E: 'turtle' };
const PRIMS = new Set(['F', 'L', 'R', 'WAIT', 'HOP', 'PUSH', 'S', 'E']);

function head(c){
  if (!c || typeof c !== 'object') return null;
  const keys = Object.keys(c);
  if (keys.length === 2 && Array.isArray(c.body)){
    if (Number.isInteger(c.loop) && c.loop >= 1) return 'loop';
    if (c.if === 'block') return 'if';
  }
  if (keys.length === 3 && c.ifElse === 'block' && Array.isArray(c.then) && Array.isArray(c.else)) return 'ifElse';
  return null;
}

function* instructions(list, at, sense, tick, seen = new Set()){
  if (list == null) return;
  if (!Array.isArray(list) || seen.has(list)){ yield {cmd:'?', at}; return; }
  seen.add(list);
  for (const [index, c] of list.entries()){
    const address = [...at, index];
    if (!tick()) { yield {cmd:'?', at:address, limit:true}; return; }
    const kind = head(c);
    if (typeof c === 'string') yield {cmd:c, at:address};
    else if (kind === 'loop'){
      if (!c.body.length) continue;
      for (let k = 0; k < c.loop; k++){
        if (!tick()) { yield {cmd:'?', at:address, limit:true}; return; }
        yield* instructions(c.body, [...address, 'body'], sense, tick, seen);
      }
    } else if (kind){
      const taken = sense(address);
      const key = kind === 'if' ? 'body' : taken ? 'then' : 'else';
      if (kind !== 'if' || taken) yield* instructions(c[key], [...address, key], sense, tick, seen);
    } else yield {cmd:'?', at:address};
  }
  seen.delete(list);
}

function same(a,b){
  if (a === b) return true;
  return !!a && !!b && typeof a === 'object' && typeof b === 'object' &&
    Object.keys(a).length === Object.keys(b).length && Object.keys(b).every(k => same(a[k], b[k]));
}

export function validateDuo(programs, level, maxLoop = CODE.maxLoop, {draft = false} = {}){
  const repeatMax = Math.min(maxLoop, level.repeatMax ?? maxLoop);
  for (const robot of ['rabbit','turtle']){
    const allowed = new Set(level.tiles?.[robot]), prog = programs?.[robot] ?? [];
    const fixed = level.lockedRails?.[robot], locks = level.lockedTiles?.[robot] ?? [];
    const seen = new Set();
    let count = 0;
    const bad = (list, path, locked) => {
      if (!Array.isArray(list) || seen.has(list)) return 'invalid or cyclic list';
      seen.add(list);
      for (const [i,c] of list.entries()){
        if (++count > (level.slots?.[robot] ?? Infinity)) return 'too many tiles';
        const at = [...path,i], kind = head(c);
        const accepted = locked || locks.some(lock => same(at,lock.at));
        if (typeof c === 'string'){
          if (!PRIMS.has(c) || (!accepted && !allowed.has(c))) return 'tile ' + c + ' is not offered';
          if (ONLY[c] && ONLY[c] !== robot) return 'wrong robot for ' + c;
          if (c === 'E' && (path.length || i)) return 'receive must be first';
        } else {
          if (!kind || (!accepted && !allowed.has(kind))) return 'unknown or unoffered head';
          if (kind === 'ifElse' && !draft && (!c.then.length || !c.else.length)) return 'fill both branches';
          if (kind === 'loop' && c.loop > repeatMax) return 'bad loop count';
          for (const key of kind === 'ifElse' ? ['then','else'] : ['body']){
            const reason = bad(c[key], [...at,key], accepted);
            if (reason) return reason;
          }
        }
      }
      seen.delete(list);
      return null;
    };
    const reason = bad(prog, [], fixed !== undefined) ||
      (fixed !== undefined && !same(prog,fixed) ? 'locked rail' : null) ||
      (locks.some(({at,cmd}) => !same(tileAt(prog,at),cmd)) ? 'locked tile' : null);
    if (reason) return {ok:false,robot,reason};
  }
  return {ok:true,robot:null,reason:null};
}

// Runs both programs: { beats, grid, end, error, who, at }. Every beat records both robots' Step
// { x, z, dir, cmd, at, asleep?, bump? }. Any bump or crash stops both robots after recording that beat.
export function runDuo(grid, starts, programs = {}, maxBeats = 200){
  const rows = grid.slice();
  const pos = { rabbit: { ...starts.rabbit, dir: starts.rabbit.dir | 0 }, turtle: { ...starts.turtle, dir: starts.turtle.dir | 0 } };
  const held = () => cellAt(rows, pos.turtle.x, pos.turtle.z) === 'P';
  const front = p => [p.x + DIRS[p.dir][0], p.z + DIRS[p.dir][1]];
  const beats = [], trace = [], gens = {}, items = {};
  const controlLimit = Math.max(maxBeats * CODE.maxLoop, CODE.maxLoop ** 2);
  let work = 0, error = null, who = null, at = null, signal = false, sent = false;
  let branches, push, attempt;
  for (const r of ROBOTS){
    gens[r] = instructions(programs[r], [], address => {
      const taken = !walkable(cellAt(rows, ...front(pos[r])), r, held());
      branches[r].push({at:address, taken});
      return taken;
    }, () => ++work <= controlLimit);
  }
  while (!error){
    branches = {rabbit:[], turtle:[]}; push = null;
    const beat = {};
    let acted = false, sleeping = false;
    const visible = signal;
    for (const r of ROBOTS){
      const p = pos[r], other = pos[r === 'rabbit' ? 'turtle' : 'rabbit'];
      if (error){ beat[r] = {...p, cmd:null, at:null}; continue; }
      let it = items[r] ?? (items[r] = gens[r].next().value);
      if (it?.cmd === 'E' && r === 'turtle' && it.at.length === 1 && it.at[0] === 0){
        if (!visible){ sleeping = true; beat[r] = {...p,cmd:null,at:it.at,asleep:true}; continue; }
        signal = false;
        it = items[r] = gens[r].next().value;
      }
      if (!it){ beat[r] = {...p,cmd:null,at:null,asleep:true}; continue; }
      if (it.limit || beats.length >= maxBeats){ error = 'steps'; who = r; at = it.at; break; }
      acted = true; items[r] = null;
      const step = { ...p, cmd: it.cmd, at: it.at };
      const fail = (e, cell) => { error = e; who = e === 'crash' ? 'both' : r; at = it.at; if (cell) step.bump = cell; };
      const plateHeld = held();
      const fx = p.x + DIRS[p.dir][0], fz = p.z + DIRS[p.dir][1], ahead = cellAt(rows, fx, fz);
      const moveTo = (x, z) => { p.x = step.x = x; p.z = step.z = z; };
      const isOther = (x, z) => other.x === x && other.z === z;
      if (it.cmd === 'E' || !PRIMS.has(it.cmd) || (ONLY[it.cmd] && ONLY[it.cmd] !== r)) fail('tile');
      else if (it.cmd === 'S'){
        attempt = it.at;
        if (!sent && cellAt(rows,p.x,p.z) === 'B') signal = sent = true;
      } else if (it.cmd === 'L') p.dir = step.dir = (p.dir + 3) % 4;
      else if (it.cmd === 'R') p.dir = step.dir = (p.dir + 1) % 4;
      else if (it.cmd === 'F' || (it.cmd === 'PUSH' && ahead !== 'S')){
        if (isOther(fx, fz)) fail('crash', [fx, fz]);
        else if (r === 'rabbit' && ahead === '~') fail('splash', [fx, fz]);
        else if (!walkable(ahead, r, plateHeld)) fail('bump', [fx, fz]);
        else moveTo(fx, fz);
      } else if (it.cmd === 'PUSH'){                                            // a stone is ahead
        const bx = fx + DIRS[p.dir][0], bz = fz + DIRS[p.dir][1], beyond = cellAt(rows, bx, bz);
        if (isOther(bx, bz) || (beyond !== '.' && beyond !== '~')) fail('bump', [fx, fz]);
        else { push = {from:[fx,fz],to:[bx,bz],filled:beyond === '~'}; setCell(rows, fx, fz, '.'); setCell(rows, bx, bz, beyond === '~' ? '.' : 'S'); moveTo(fx, fz); }
      } else if (it.cmd === 'HOP'){
        const lx = fx + DIRS[p.dir][0], lz = fz + DIRS[p.dir][1];
        if (ahead !== 'b' && ahead !== '~') fail('bump', [fx, fz]);
        else if (isOther(lx, lz)) fail('crash', [lx, lz]);
        else if (!walkable(cellAt(rows, lx, lz), r, plateHeld)) fail(cellAt(rows, lx, lz) === '~' ? 'splash' : 'bump', [lx, lz]);
        else moveTo(lx, lz);
      }
      beat[r] = step;
    }
    if (error === 'steps') break;
    if (!acted){
      if (sleeping){ error = 'signal'; who = attempt ? 'rabbit' : 'turtle'; at = attempt ?? items.turtle.at; }
      break;
    }
    beats.push(beat);
    trace.push({grid:rows.slice(), plateHeld:held(), signal, branches, push});
  }
  const reached = { rabbit: cellAt(rows, pos.rabbit.x, pos.rabbit.z) === 'R', turtle: cellAt(rows, pos.turtle.x, pos.turtle.z) === 'T' };
  return { beats, trace, plateHeld:held(), signal, grid: rows, end: { rabbit: { ...pos.rabbit }, turtle: { ...pos.turtle } }, reached, error, who, at };
}

// ---- scoring ----
// a pass: no error, and every robot that has a goal on the level's grid ends on it
export function duoPassed(level, run){
  if (!run || run.error || (level.requirePlateHeld && !run.plateHeld)) return false;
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


export function runDuoCases(level, programs, maxBeats){
  return [level, ...(level.variants ?? [])].map(c => runDuo(c.grid, c.starts ?? level.starts, programs, maxBeats));
}

export function starsForCases(level, programs, runs, guesses){
  const cases = [level, ...(level.variants ?? [])];
  if (runs.length !== cases.length || !cases.every((c,i) => duoPassed({...level, ...c},runs[i]))) return 0;
  return starsFor(level, programs, runs[0], guesses);
}
