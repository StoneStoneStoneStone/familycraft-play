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

// Enumerate every ordered AST of a given counted size, including empty arms.
function programGenerator(offers, cap){
  const memo = new Map([[0,[[]]]]);
  function programs(cost){
    if (memo.has(cost)) return memo.get(cost);
    const out = [];
    for (const offer of offers){
      for (let headCost = 1; headCost <= cost; headCost++){
        const inner = headCost - 1;
        let heads;
        if (offer === 'loop') heads = programs(inner).flatMap(body =>
          Array.from({length:cap}, (_,i) => ({loop:i+1,body})));
        else if (offer === 'if') heads = programs(inner).map(body => ({if:'block',body}));
        else if (offer === 'ifElse'){
          heads = [];
          for (let n = 0; n <= inner; n++) for (const then of programs(n))
            for (const otherwise of programs(inner-n)) heads.push({ifElse:'block',then,else:otherwise});
        } else heads = inner ? [] : [offer];
        for (const head of heads) for (const rest of programs(cost-headCost)) out.push([head,...rest]);
      }
    }
    memo.set(cost,out);
    return out;
  }
  return programs;
}

await check('testFixtureMatrix and exhaustive tight par', async () => {
  const {runDuo,runDuoCases,starsForCases,validateDuo} = await duo();
  const {DUO_LEVELS,makeDuoLevel} = await import('../engine/rooms/quest/duo-levels.js');
  const {CODE,countCmds} = await import('../engine/rooms/quest/code-logic.js');
  const expected = {
    a:[[3,3,'F','',1],[4,3,'F','',2],[3,3,'F R','',3],[3,3,'F L R','',3],[4,3,'F L R','',4]],
    b:[[4,4,'F L R','',6],[5,5,'F L R','',8],[5,5,'','PUSH F R',12],[5,5,'F L R','',8],[5,4,'F loop','',4]],
    c:[[5,5,'F L WAIT HOP','PUSH R F',13],[5,5,'F WAIT loop','F L R WAIT',7],
       [5,5,'if F HOP','',6],[6,5,'F HOP ifElse loop','',8],[5,5,'F S WAIT','',7]]
  };
  for (const [band, rows] of Object.entries(expected)){
    assert.deepEqual(DUO_LEVELS[band]?.map(l=>l.id),rows.map((_,i)=>band+(i+1)));
    for (const [i,[width,height,r,t,par]] of rows.entries()){
      const level = makeDuoLevel(band,i);
      assert.equal(level.grid.length,height);
      assert.ok(level.grid.every(row=>row.length===width));
      assert.deepEqual(level.tiles,{rabbit:r?r.split(' '):[],turtle:t?t.split(' '):[]});
      assert.equal(level.par,par);
      assert.equal(validateDuo(level.solution,level).ok,true,level.id);
      assert.equal(countCmds(level.solution.rabbit)+countCmds(level.solution.turtle),par,level.id);
      assert.equal(starsForCases(level,level.solution,runDuoCases(level,level.solution)),2,level.id);
      assert.ok(level.goalText.th && level.goalText.en && level.hint.th && level.hint.en);
      const builders = {};
      for (const robot of ['rabbit','turtle']){
        const generate = programGenerator(level.tiles[robot],level.repeatMax??CODE.maxLoop);
        const rail = level.lockedRails?.[robot];
        const prefix = (level.lockedTiles?.[robot]??[]).map(({cmd})=>cmd);
        const candidates = new Map();
        builders[robot] = cost => {
          if (rail) return countCmds(rail)===cost?[rail]:[];
          const budget = cost-countCmds(prefix);
          if (budget<0 || cost>level.slots[robot]) return [];
          if (!candidates.has(cost)){
            let lists = generate(budget).map(p=>[...prefix,...p]);
            // Without Receive, Robobit can only obstruct TurBot. Remove that
            // obstruction to prove which TurBot queues cannot possibly pass.
            if (robot==='turtle' && !level.tiles.turtle.includes('E')){
              lists = lists.filter(turtle=>[level,...(level.variants??[])].every(c=>{
                const starts={...(c.starts??level.starts),rabbit:{x:-1,z:-1,dir:0}};
                const run=runDuo(c.grid,starts,{turtle});
                return !run.error && (!c.grid.some(row=>row.includes('T')) || run.reached.turtle)
                  && (!level.requirePlateHeld || run.plateHeld);
              }));
            }
            candidates.set(cost,lists);
          }
          return candidates.get(cost);
        };
      }
      for (let cost=0; cost<par; cost++) for(let rCost=0;rCost<=cost;rCost++){
        const turtles = builders.turtle(cost-rCost);
        if (!turtles.length) continue;
        for (const rabbit of builders.rabbit(rCost)) for(const turtle of turtles){
          const p = {rabbit,turtle};
          if (validateDuo(p,level).ok)
            assert.equal(starsForCases(level,p,runDuoCases(level,p)),0,level.id+' '+JSON.stringify(p));
        }
      }
    }
  }
  const {a,b,c}=DUO_LEVELS;
  assert.deepEqual(a[4].starter.rabbit,['F','R','F','F']);
  assert.deepEqual(b[2].lockedRails.rabbit,['F','F','L','F','F','HOP']);
  assert.equal(b[4].slots.rabbit,2);
  assert.deepEqual(c[0].lockedTiles.rabbit,[{at:[0],cmd:'WAIT'}]);
  assert.equal(c[3].repeatMax,2);
  assert.deepEqual(c[4].lockedRails.turtle,['E','F','F']);
  const detour={...b[1].solution,rabbit:['R','F','L','F','F','R','F']};
  assert.equal(starsForCases(b[1],detour,runDuoCases(b[1],detour)),1);
  assert.equal(runDuoCases(b[3],b[3].starter)[0].error,'bump');
  for(const level of [b[2],b[4],c[2],c[3]]){
    const tile={b3:'PUSH',b5:'loop',c3:'if',c4:'ifElse'}[level.id];
    const robot=level.id==='b3'?'turtle':'rabbit';
    const strip = list => list.filter(c=>c!==tile && !Object.hasOwn(Object(c),tile))
      .map(c=>c?.loop ? {...c,body:strip(c.body)}:c);
    const p={...level.solution,[robot]:strip(level.solution[robot])};
    assert.equal(starsForCases(level,p,runDuoCases(level,p)),0);
  }
  const copy=makeDuoLevel('c',3);
  copy.variants[0].grid[0]='changed';
  assert.notEqual(c[3].variants[0].grid[0],'changed');
});

await check('duoFrames preserves per-beat board changes and fault ownership', async () => {
  const {runDuoCases,runDuo} = await duo();
  const {duoFrames} = await import('../engine/rooms/quest/code-logic.js');
  const {DUO_LEVELS} = await import('../engine/rooms/quest/duo-levels.js');
  const bridge=DUO_LEVELS.b[2], push=duoFrames(bridge,runDuoCases(bridge,bridge.solution)[0])[0];
  assert.equal(push.grid[2][2],'.');
  assert.deepEqual(push.push,{from:[2,3],to:[2,2],filled:true});
  const c2=DUO_LEVELS.c[1];
  const walkOff=runDuoCases(c2,{rabbit:[],turtle:['F','L','F','F']})[0];
  assert.deepEqual(duoFrames(c2,walkOff).map(f=>f.plateHeld),[false,false,true,false]);
  const crash=runDuo(['..#','...'],{rabbit:{x:1,z:0,dir:1},turtle:{x:0,z:1,dir:1}},
    {rabbit:[{loop:1,body:['F']}],turtle:['F']});
  assert.deepEqual(duoFrames({grid:['..#','...']},crash)[0].fault,{error:'bump',robot:'rabbit',at:[0,'body',0],cell:[2,0]});
});

await check('case stars preserve goal and par when guesses are skipped or incomplete', async () => {
  const {starsForCases,runDuoCases}=await duo();
  const {DUO_LEVELS}=await import('../engine/rooms/quest/duo-levels.js');
  const l=DUO_LEVELS.b[1], p=l.solution, cases=runDuoCases(l,p);
  for (const guesses of [undefined,{}, {rabbit:[2,3]}, {rabbit:[-1,3],turtle:[3,3]}])
    assert.equal(starsForCases(l,p,cases,guesses),2);
  assert.equal(starsForCases(l,p,cases,{rabbit:[2,3],turtle:[3,3]}),3);
});

console.log(fails ? `\n${fails} FAILED` : '\nall passed');
await check('feedback: active repeats and branches update rail completion', async () => {
  const { railTrace } = await import('../engine/rooms/quest/code-feedback.js');
  const nested = [0,'body',0], branch = {at:[0]};
  const first = railTrace(new Set(),null,nested,[branch]);
  assert.deepEqual([...first],['[0]']);
  const second = railTrace(first,nested,[1]);
  assert.ok(second.has(JSON.stringify(nested)));
  const repeat = railTrace(second,[1],nested);
  assert.ok(!repeat.has(JSON.stringify(nested)));
  assert.ok(repeat.has('[1]'));
  assert.ok(railTrace(repeat,nested,null).has(JSON.stringify(nested)));
});
await check('feedback: preserves the best run without combining separate bonus awards', async () => {
  const { bestAwards } = await import('../engine/rooms/quest/code-feedback.js');
  const par = {goal:true,par:true,prediction:false};
  const prediction = {goal:true,par:false,prediction:true};
  const perfect = {...par,prediction:true};
  assert.deepEqual(bestAwards(par,prediction),prediction);
  assert.deepEqual(bestAwards(perfect,par),perfect);
  assert.deepEqual(bestAwards(null,par),par);
});
await check('feedback: pinch uses two stable zoom levels with a dead zone', async () => {
  const { pinchZoom } = await import('../engine/rooms/quest/code-feedback.js');
  assert.equal(pinchZoom(100,109,false),false);
  assert.equal(pinchZoom(100,125,false),true);
  assert.equal(pinchZoom(100,93,true),true);
  assert.equal(pinchZoom(100,80,true),false);
});

process.exit(fails ? 1 : 0);
