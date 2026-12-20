// A solo knock-out in the dungeon brings the player back on the FLOOR at the last door (bug hunt 2: a door column has a lintel,
// so the "top of the column" was the roof; the child stood on the ceiling, walked over every wall and could not leave).
// Also: a timed line on the mission card ends without a page error (it called a function that does not exist).
import { launch, run, go, wait, finish } from './hunt2-lib.mjs';
const { b, errs, open } = await launch(); const C = {};
try {
  const p = await open('game.html?debug&fresh'); await run(p, 'g.save()');
  await go(p, 'game.html?debug&room=dungeon'); await run(p, 'await g.room.ready');
  const L = await run(p, `const M = await import('./engine/rooms/dungeon/layout.js'); return { FLOOR: M.FLOOR, ROOF: M.ROOF }`);
  // walk into monster room 1 (teleport as setup): the game records the door between the mouth and m1 as the place to come back to
  const door = await run(p, `const M = await import('./engine/rooms/dungeon/layout.js'); const r = M.ROOMS.find(r => r.id === 'm1').box; const cx = (r[0] + r[2]) >> 1, cz = r[1] + 1;
    B.x = W.wx(cx); B.z = W.wx(cz); B.y = M.FLOOR + .01; B.vy = 0; await wait(300); const d = g.room.lastDoor(B); const [dx, , dz] = W.cellOf(d.x, 0, d.z); return { x: d.x, z: d.z, top: W.top(dx, dz), cur: g.room.currentRoom }`);
  C.cameThroughADoor = door.cur === 'm1' || door;
  C.columnTopIsNotTheFloor = door.top > L.FLOOR + 1 || door;   // the reason the fix is needed; if the map changes this check goes
  await run(p, `const { TUNING } = await import('./engine/data/tuning.js'); window.__sec = TUNING.boss.soloReturnSec; g.mobs.list.forEach(m => { m.dead = true; }); P.hurt(99, 'test')`);
  C.goesDown = await run(p, 'await wait(300); return !!P.balloon');
  const sec = await run(p, 'return window.__sec'); await wait(sec * 1000 + 2500);
  const up = await run(p, 'return { x: B.x, y: B.y, z: B.z, balloon: !!P.balloon, hp: P.hp }');
  C.backOnTheFloor = (!up.balloon && Math.abs(up.y - L.FLOOR) < .2) || up;
  C.atTheDoor = (Math.abs(up.x - door.x) < 1.5 && Math.abs(up.z - door.z) < 1.5) || { up, door };
  // the timed line
  await run(p, `g.hud.say('test line', 300)`); const shown = await run(p, `return g.room.journal.hint`); await wait(700);
  C.timedLineShown = shown === 'test line' || shown; C.timedLineEnds = await run(p, `return g.room.journal.hint === '' || g.room.journal.hint`);
  // a newer line is not wiped by an older timer
  await run(p, `g.hud.say('old', 300); g.hud.say('new')`); await wait(600); C.newerLineStays = await run(p, `return g.room.journal.hint === 'new' || g.room.journal.hint`);
} catch (e){ C.script = String(e).slice(0, 300); }
await finish(b, errs, C);
