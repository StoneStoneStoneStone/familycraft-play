// Robobit & TurBot duo runner tests. Run: node tests/duo.test.mjs
import assert from 'node:assert/strict';
let fails = 0;
const check = async (name, fn) => { try { await fn(); console.log('PASS ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ' -> ' + e.message); } };

const duo = () => import('../engine/rooms/quest/duo-logic.js');
const G5 = ['.....', '.....', '.....', '.....', '.....'];
const ST = { rabbit: { x: 0, z: 4, dir: 0 }, turtle: { x: 4, z: 4, dir: 0 } };

// ---- Task 1: lockstep ----
await check('duo: both walk in lockstep', async () => {
  const { runDuo } = await duo();
  const r = runDuo(G5, ST, { rabbit: ['F', 'F'], turtle: ['F', 'L'] });
  assert.equal(r.beats.length, 2); assert.equal(r.error, null);
  assert.deepEqual(r.end.rabbit, { x: 0, z: 2, dir: 0 }); assert.deepEqual(r.end.turtle, { x: 4, z: 3, dir: 3 });
});
await check('duo: finished robot sleeps while the other walks', async () => {
  const { runDuo } = await duo();
  const r = runDuo(G5, ST, { rabbit: ['F'], turtle: ['F', 'F', 'F'] });
  assert.equal(r.beats.length, 3); assert.equal(r.beats[2].rabbit.asleep, true); assert.equal(r.beats[2].rabbit.cmd, null);
});
await check('duo: WAIT keeps a robot in place for one beat', async () => {
  const { runDuo } = await duo();
  const r = runDuo(G5, ST, { rabbit: ['WAIT', 'F'], turtle: [] });
  assert.deepEqual([r.beats[0].rabbit.z, r.beats[1].rabbit.z], [4, 3]);
});
await check('duo: wall or edge bump stops both', async () => {
  const { runDuo } = await duo();
  const r = runDuo(G5, ST, { rabbit: ['F', 'F', 'F', 'F', 'F'], turtle: ['F'] });   // rabbit walks off the north edge on beat 5
  assert.equal(r.error, 'bump'); assert.equal(r.who, 'rabbit'); assert.deepEqual(r.beats.at(-1).rabbit.bump, [0, -1]);
  assert.equal(r.beats.length, 5);                                   // the beat that bumped is recorded, nothing after it
  const w = runDuo(['.....', '.....', '.....', '#....', '.....'], ST, { rabbit: ['F'], turtle: [] });
  assert.equal(w.error, 'bump'); assert.deepEqual(w.end.rabbit, { x: 0, z: 4, dir: 0 });
});
await check('duo: same cell or swapping cells is a crash', async () => {
  const { runDuo } = await duo();
  const s = { rabbit: { x: 1, z: 2, dir: 1 }, turtle: { x: 3, z: 2, dir: 3 } };
  assert.equal(runDuo(G5, s, { rabbit: ['F'], turtle: ['F'] }).error, 'crash');          // both into (2,2)
  const s2 = { rabbit: { x: 1, z: 2, dir: 1 }, turtle: { x: 2, z: 2, dir: 3 } };
  const r = runDuo(G5, s2, { rabbit: ['F'], turtle: ['F'] }); assert.equal(r.error, 'crash'); assert.equal(r.who, 'both');
  const s3 = { rabbit: { x: 1, z: 2, dir: 1 }, turtle: { x: 2, z: 2, dir: 0 } };          // walking into a sleeping/standing robot
  assert.equal(runDuo(G5, s3, { rabbit: ['F'], turtle: [] }).error, 'crash');
});
await check('duo: empty programs never throw', async () => {
  const { runDuo } = await duo();
  const r = runDuo(G5, ST, { rabbit: [], turtle: [] }); assert.equal(r.beats.length, 0); assert.equal(r.error, null);
  assert.deepEqual(r.end.rabbit, { x: 0, z: 4, dir: 0 });
  assert.equal(runDuo(G5, ST, {}).error, null);
});

// ---- Task 2: abilities ----
await check('duo: rabbit HOP clears one low block or water cell', async () => {
  const { runDuo } = await duo();
  const h = runDuo(['.....', '..b..', '..R..', '.....', '.....'], { rabbit: { x: 2, z: 0, dir: 2 }, turtle: { x: 0, z: 4, dir: 0 } }, { rabbit: ['HOP'], turtle: [] });
  assert.deepEqual([h.end.rabbit.x, h.end.rabbit.z], [2, 2]); assert.equal(h.reached.rabbit, true);
  assert.equal(runDuo(['.....', '..b..', '.....', '.....', '.....'], { rabbit: { x: 2, z: 0, dir: 2 }, turtle: { x: 0, z: 4, dir: 0 } }, { rabbit: ['F'], turtle: [] }).error, 'bump');
  const w = runDuo(['.....', '..~..', '.....', '.....', '.....'], { rabbit: { x: 2, z: 0, dir: 2 }, turtle: { x: 0, z: 4, dir: 0 } }, { rabbit: ['HOP'], turtle: [] });
  assert.equal(w.error, null); assert.equal(w.end.rabbit.z, 2);
  assert.equal(runDuo(G5, ST, { rabbit: ['HOP'], turtle: [] }).error, 'bump');            // nothing to hop over
});
await check('duo: rabbit into water splashes, turtle swims', async () => {
  const { runDuo } = await duo();
  const g = ['.....', '.....', '~~~~~', '.....', '.....'], s = { rabbit: { x: 0, z: 3, dir: 0 }, turtle: { x: 4, z: 3, dir: 0 } };
  assert.equal(runDuo(g, s, { rabbit: ['F'], turtle: [] }).error, 'splash');
  const t = runDuo(g, s, { rabbit: [], turtle: ['F', 'F'] }); assert.equal(t.error, null); assert.equal(t.end.turtle.z, 1);
});
await check('duo: PUSH shoves a stone; a stone into water makes a stepping stone', async () => {
  const { runDuo } = await duo();
  const g = ['.....', '..~..', '..S..', '.....', '.....'], s = { rabbit: { x: 0, z: 4, dir: 0 }, turtle: { x: 2, z: 3, dir: 0 } };
  const r = runDuo(g, s, { rabbit: [], turtle: ['PUSH'] });
  assert.equal(r.grid[1][2], '.'); assert.equal(r.grid[2][2], '.'); assert.equal(r.end.turtle.z, 2);
  assert.equal(g[1][2], '~');                                                              // input not mutated
  const m = runDuo(['.....', '.....', '..S..', '.....', '.....'], s, { rabbit: [], turtle: ['PUSH'] });
  assert.equal(m.grid[1][2], 'S'); assert.equal(m.grid[2][2], '.');                        // stone slides onto floor
  assert.equal(runDuo(['..#..', '..S..', '.....', '.....', '.....'], { rabbit: { x: 0, z: 4, dir: 0 }, turtle: { x: 2, z: 2, dir: 0 } }, { rabbit: [], turtle: ['PUSH'] }).error, 'bump');   // stone against a wall does not move
  assert.equal(runDuo(['..S..', '.....', '.....', '.....', '.....'], { rabbit: { x: 0, z: 4, dir: 0 }, turtle: { x: 2, z: 4, dir: 0 } }, { rabbit: [], turtle: ['F', 'F', 'F', 'F'] }).error, 'bump');   // plain F into a stone bumps
});
await check('duo: gate opens only while turtle stands on the plate', async () => {
  const { runDuo } = await duo();
  const g = ['..D..', '.....', '.....', '.....', 'P....'], s = { rabbit: { x: 2, z: 2, dir: 0 }, turtle: { x: 0, z: 3, dir: 2 } };
  assert.equal(runDuo(g, s, { rabbit: ['F', 'F'], turtle: [] }).error, 'bump');                 // gate shut
  const ok = runDuo(g, s, { rabbit: ['WAIT', 'F', 'F'], turtle: ['F'] });                    // turtle on plate at beat 1
  assert.equal(ok.error, null); assert.equal(ok.end.rabbit.z, 0);
  const s2 = { rabbit: { x: 0, z: 3, dir: 2 }, turtle: { x: 2, z: 2, dir: 0 } };            // rabbit on the plate does not open it
  const t = runDuo(g, s2, { rabbit: ['F'], turtle: ['F', 'F'] }); assert.equal(t.error, 'bump'); assert.equal(t.who, 'turtle');
});
await check('duo: wrong robot for a tile is a tile error, not a skip', async () => {
  const { runDuo } = await duo();
  const r = runDuo(G5, ST, { rabbit: ['PUSH'], turtle: [] }); assert.equal(r.error, 'tile'); assert.equal(r.who, 'rabbit');
  assert.equal(runDuo(G5, ST, { rabbit: [], turtle: ['HOP'] }).error, 'tile');
  assert.equal(runDuo(G5, ST, { rabbit: ['JUMP'], turtle: [] }).error, 'tile');
});
await check('duo: reached goals', async () => {
  const { runDuo } = await duo();
  const r = runDuo(['R...T', '.....', '.....', '.....', '.....'], { rabbit: { x: 0, z: 1, dir: 0 }, turtle: { x: 4, z: 1, dir: 0 } }, { rabbit: ['F'], turtle: [] });
  assert.deepEqual(r.reached, { rabbit: true, turtle: false });
});

// ---- Task 3: loops + validation ----
await check('duo: loops run their body n times as separate beats', async () => {
  const { runDuo } = await duo();
  const r = runDuo(G5, ST, { rabbit: [{ loop: 3, body: ['F'] }], turtle: [{ loop: 2, body: ['L'] }] });
  assert.equal(r.beats.length, 3); assert.equal(r.end.rabbit.z, 1); assert.equal(r.end.turtle.dir, 2);
  assert.deepEqual(r.beats[2].rabbit.at, [0, 'body', 0]);
  const n = runDuo(G5, ST, { rabbit: [{ loop: 2, body: [{ loop: 2, body: ['R'] }] }], turtle: [] });
  assert.equal(n.beats.length, 4); assert.equal(n.end.rabbit.dir, 0); assert.deepEqual(n.beats[3].rabbit.at, [0, 'body', 0, 'body', 0]);
});
await check('duo: runaway nested loops stop at maxBeats', async () => {
  const { runDuo } = await duo();
  const r = runDuo(G5, ST, { rabbit: [{ loop: 99, body: [{ loop: 99, body: ['L'] }] }], turtle: [] }, 50);
  assert.equal(r.error, 'steps'); assert.equal(r.beats.length, 50);
  assert.equal(runDuo(G5, ST, { rabbit: [{ loop: 1e9, body: [] }], turtle: [] }).error, null);   // empty body: nothing to do, no hang
});
await check('duo: validateDuo enforces tiles, robot abilities, slots and loop range', async () => {
  const { validateDuo } = await duo();
  const lv = { tiles: { rabbit: ['F', 'L', 'R', 'HOP', 'loop'], turtle: ['F', 'L', 'R', 'PUSH', 'HOP'] }, slots: { rabbit: 4, turtle: 3 } };
  assert.equal(validateDuo({ rabbit: ['F', 'HOP'], turtle: ['PUSH'] }, lv).ok, true);
  assert.equal(validateDuo({ rabbit: ['PUSH'], turtle: [] }, lv).robot, 'rabbit');
  assert.equal(validateDuo({ rabbit: [], turtle: ['HOP'] }, lv).robot, 'turtle');                     // level lists HOP for turtle by mistake: still rejected
  assert.equal(validateDuo({ rabbit: [], turtle: [{ loop: 2, body: ['F'] }] }, lv).robot, 'turtle');   // turtle has no loop tile here
  assert.equal(validateDuo({ rabbit: ['F', 'F', 'F', 'F', 'F'], turtle: [] }, lv).ok, false);         // 5 > 4 slots
  assert.equal(validateDuo({ rabbit: [{ loop: 10, body: ['F'] }], turtle: [] }, lv).ok, false);
  assert.equal(validateDuo({ rabbit: [{ loop: 0, body: ['F'] }], turtle: [] }, lv).ok, false);
  assert.equal(validateDuo({ rabbit: [{ loop: 2, body: ['F'] }], turtle: [] }, lv).ok, true);
  assert.equal(validateDuo({}, lv).ok, true);
});

// ---- Task 4: scoring ----
await check('duo: pass, prediction and stars', async () => {
  const { runDuo, duoPassed, predictedRight, starsFor } = await duo();
  const lv = { grid: ['..R..', '.....', '.....', '.....', '....T'], par: 3 };
  const s = { rabbit: { x: 2, z: 2, dir: 0 }, turtle: { x: 4, z: 3, dir: 2 } };
  const progs = { rabbit: [{ loop: 2, body: ['F'] }], turtle: ['F'] };
  const run = runDuo(lv.grid, s, progs);
  assert.equal(duoPassed(lv, run), true);
  assert.equal(predictedRight(run, { rabbit: [2, 0], turtle: [4, 4] }), true);
  assert.equal(predictedRight(run, { rabbit: [2, 0] }), false);                 // turtle moved but was not guessed
  assert.equal(predictedRight(run, null), false); assert.equal(predictedRight(run, { rabbit: [-9, 99], turtle: [4, 4] }), false);
  assert.equal(predictedRight(run, { rabbit: 'x', turtle: [4, 4] }), false);
  assert.equal(starsFor(lv, progs, run, { rabbit: [2, 0], turtle: [4, 4] }), 3);       // 3 tiles = par
  assert.equal(starsFor(lv, { rabbit: ['F', 'F'], turtle: ['F'] }, run, null), 2);      // no guess; 3 tiles = par
  assert.equal(starsFor(lv, { rabbit: ['F', 'F', 'WAIT'], turtle: ['F'] }, run, null), 1);   // over par
  assert.equal(starsFor(lv, progs, { ...run, error: 'bump' }, null), 0);
  const half = runDuo(lv.grid, s, { rabbit: [{ loop: 2, body: ['F'] }], turtle: [] });
  assert.equal(duoPassed(lv, half), false);                                     // turtle has a goal and is not on it
  assert.equal(duoPassed({ grid: ['..R..', '.....', '.....', '.....', '.....'] }, half), true);   // no turtle goal: rabbit alone passes
  assert.equal(predictedRight(half, { rabbit: [2, 0] }), true);                  // turtle never moved: no guess needed
});

// ---- Task 5: band b levels + tuning ----
await check('duo-levels: every band b level is valid, solvable at par, and needs its concept', async () => {
  const { runDuo, validateDuo, duoPassed, starsFor } = await duo();
  const { DUO_LEVELS, makeDuoLevel } = await import('../engine/rooms/quest/duo-levels.js');
  assert.equal(DUO_LEVELS.b.length, 5);
  for (const lv of DUO_LEVELS.b){
    assert.equal(validateDuo(lv.solution, lv).ok, true, lv.id + ' solution valid');
    const run = runDuo(lv.grid, lv.starts, lv.solution);
    assert.equal(duoPassed(lv, run), true, lv.id + ' solution passes');
    assert.equal(starsFor(lv, lv.solution, run, null), 2, lv.id + ' solution is at par');
    assert.ok(lv.grid.length <= 7 && lv.grid.every(r => r.length <= 7), lv.id + ' fits 7x7');
    assert.ok(lv.goalText.th && lv.goalText.en && lv.hint.th && lv.hint.en, lv.id + ' bilingual');
  }
  const [, b2, b3, b4, b5] = DUO_LEVELS.b;
  assert.equal(duoPassed(b2, runDuo(b2.grid, b2.starts, { ...b2.solution, turtle: [] })), false, 'b2 needs the push');
  const flat = p => p.flatMap(c => typeof c === 'string' ? [c] : Array(c.loop).fill(c.body).flat());
  assert.equal(validateDuo({ rabbit: flat(b3.solution.rabbit), turtle: flat(b3.solution.turtle) }, b3).ok, false, 'b3 needs a loop');
  assert.equal(validateDuo({ rabbit: flat(b4.solution.rabbit), turtle: [] }, b4).ok, false, 'b4 needs a loop');
  const noWait = p => p.filter(c => c !== 'WAIT');
  assert.equal(duoPassed(b5, runDuo(b5.grid, b5.starts, { rabbit: noWait(b5.solution.rabbit), turtle: noWait(b5.solution.turtle) })), false, 'b5 needs WAIT');
  assert.equal(makeDuoLevel('z', 99).id, 'b5');
  const copy = makeDuoLevel('b', 0); copy.grid[0] = 'xxxxx'; assert.equal(DUO_LEVELS.b[0].grid[0], 'R...T');
});
await check('tuning: robot numbers exist', async () => {
  // tuning.js imports three (via voxel.js), so node reads its source instead of importing it
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../engine/data/tuning.js', import.meta.url), 'utf8'), quest = src.slice(src.indexOf('quest: {'));
  assert.match(quest.slice(0, quest.indexOf('}')), /robotStepMs: 500,.*robotMaxBeats: 200/s);
  const admin = readFileSync(new URL('../admin.html', import.meta.url), 'utf8');
  assert.match(admin, /robotStepMs:'[^']+'/); assert.match(admin, /robotMaxBeats:'[^']+'/);
});

// ---- final review fixes ----
await check('review: zero-count inner loops cannot hang the runner', async () => {
  const { runDuo } = await duo();
  const t0 = Date.now();
  const r = runDuo(G5, ST, { rabbit: [{ loop: Infinity, body: [{ loop: 0, body: ['F'] }] }], turtle: ['F'] }, 50);
  assert.ok(Date.now() - t0 < 500, 'returned quickly'); assert.notEqual(r.error, null);
});
await check('review: malformed loops and programs are tile errors, never skips or throws', async () => {
  const { runDuo } = await duo();
  for (const bad of [{ loop: 'x', body: ['F'] }, { loop: -3, body: ['F'] }, { loop: 3 }, { loop: 3, body: 'F' }, { loop: 3, body: {} }, { loop: 2.5, body: ['F'] }]){
    const r = runDuo(G5, ST, { rabbit: [bad], turtle: [] });
    assert.equal(r.error, 'tile', JSON.stringify(bad)); assert.deepEqual(r.at, [0]);
  }
  for (const prog of ['FFL', {}, 7]){
    const r = runDuo(G5, ST, { rabbit: prog, turtle: [] });
    assert.equal(r.error, 'tile', JSON.stringify(prog)); assert.equal(r.who, 'rabbit');
  }
});
await check('review: b5 par needs WAIT (turn-turn delay loses the par star)', async () => {
  const { runDuo, starsFor } = await duo();
  const { DUO_LEVELS } = await import('../engine/rooms/quest/duo-levels.js');
  const b5 = DUO_LEVELS.b[4], p = { rabbit: ['L', 'R', { loop: 3, body: ['F'] }], turtle: [{ loop: 3, body: ['F'] }] };
  assert.equal(starsFor(b5, p, runDuo(b5.grid, b5.starts, p), null), 1);
});

await check('testRunStateReset and testPlateHold', async () => {
  const {runDuo} = await duo();
  const grid = ['RBS~', '.P.D', '....'];
  const starts = { rabbit: {x:1,z:0,dir:3}, turtle:{x:0,z:1,dir:1} };
  const p = {rabbit:['S','F'], turtle:['F','F']};
  const a = runDuo(grid, starts, p);
  assert.deepEqual(a, runDuo(grid, starts, p));
  assert.deepEqual(a.trace.map(f => f.plateHeld), [true,false]);
  assert.equal(runDuo(grid, starts, {...p,turtle:['F']}).plateHeld, true);
  assert.deepEqual(grid, ['RBS~', '.P.D', '....']);
});

await check('testConditionalHeads', async () => {
  const {runDuo} = await duo();
  const starts = {rabbit:{x:0,z:0,dir:1}, turtle:{x:3,z:1,dir:0}};
  const choice = {ifElse:'block',then:['HOP'],else:['F']};
  for (const [tile, at] of [['b',[0,'then',0]],['.',[0,'else',0]]]){
    const r = runDuo(['.'+tile+'....','......'], starts, {rabbit:[choice]});
    assert.deepEqual(r.beats[0].rabbit.at, at);
  }
  const simple = {if:'block',body:['HOP']};
  assert.deepEqual(runDuo(['......','......'],starts,{rabbit:[simple,'F']}).beats[0].rabbit.at,[1]);
  assert.deepEqual(runDuo(['.b....','......'],starts,{rabbit:[simple]}).beats[0].rabbit.at,[0,'body',0]);
  const repeated = runDuo(['.b....','......'],starts,{rabbit:[{loop:2,body:[choice]}]});
  assert.deepEqual(repeated.beats.map(b=>b.rabbit.cmd),['HOP','F']);
  const changed = runDuo(['......','.S....','......'],{rabbit:{...starts.rabbit,z:1},turtle:{x:1,z:2,dir:0}},
    {rabbit:[choice],turtle:['PUSH']});
  assert.equal(changed.beats[0].rabbit.cmd,'F');
});

await check('testBell', async () => {
  const {runDuo} = await duo();
  const grid = ['.B....','......'];
  const starts = {rabbit:{x:0,z:0,dir:1},turtle:{x:0,z:1,dir:1}};
  const r = runDuo(grid,starts,{rabbit:['F','S','S'],turtle:['E','F']});
  assert.deepEqual(r.beats.map(b=>b.turtle.cmd),[null,null,'F']);
  assert.equal(r.trace[1].signal,true);
  assert.equal(r.trace[2].signal,false);
  const miss = runDuo(grid,starts,{rabbit:['S'],turtle:['E','F']});
  assert.equal(miss.beats[0].turtle.asleep,true);
  assert.equal(miss.error,'signal');
  assert.deepEqual(miss.at,[0]);
});

await check('testProgramGuards', async () => {
  const {validateDuo,runDuo} = await duo();
  const level = {tiles:{rabbit:['F','if','ifElse','loop'],turtle:[]}, lockedRails:{turtle:['E','F']},
    lockedTiles:{rabbit:[{at:[0],cmd:'WAIT'}]},slots:{rabbit:4},repeatMax:2};
  const good = {rabbit:['WAIT',{ifElse:'block',then:['F'],else:['F']}],turtle:['E','F']};
  assert.equal(validateDuo(good,level).ok,true);
  const cycle = {loop:2,body:[]}; cycle.body.push(cycle);
  for (const rabbit of [[],['F','WAIT'],['WAIT','E'],['WAIT',{if:'wrong',body:[]}],
    ['WAIT',{ifElse:'block',then:['PUSH'],else:[]}],['WAIT',{ifElse:'block',then:[],else:['PUSH']}],
    ['WAIT',{loop:3,body:['F']}],['WAIT',cycle],['WAIT','F','F','F','F']]){
    assert.equal(validateDuo({...good,rabbit},level).ok,false);
  }
  assert.equal(validateDuo({...good,turtle:['F','E']},level).ok,false);
  assert.equal(validateDuo({turtle:['F','E']},{tiles:{turtle:['F','E']}}).ok,false);
  assert.equal(runDuo(G5,ST,{rabbit:[{loop:1e9,body:[{if:'block',body:[]}]}]},1).error,'steps');
});

await check('testCaseStars', async () => {
  const {runDuoCases,starsForCases} = await duo();
  const level = {grid:['.R.','...'],starts:{rabbit:{x:0,z:0,dir:1},turtle:{x:0,z:1,dir:1}},par:1,
    variants:[{grid:['..R','...']}]};
  const programs = {rabbit:['F']};
  assert.equal(starsForCases(level,programs,runDuoCases(level,programs),{rabbit:[1,0]}),0);
  level.variants = [{grid:['R..','...'],starts:{...level.starts,rabbit:{x:1,z:0,dir:3}}}];
  assert.equal(starsForCases(level,programs,runDuoCases(level,programs),{rabbit:[1,0]}),3);
});

console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
