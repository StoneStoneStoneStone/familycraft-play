// A reload at the seaward end of the arrival pier keeps the player on the pier (bug hunt 2: any saved z past 50.5 was treated as
// "out at sea" and the child woke up at the boatyard jetty across the island, with the wake-up point moved there too).
import { launch, run, go, wait, finish } from './hunt2-lib.mjs';
const { b, errs, open } = await launch(); const C = {};
try {
  const p = await open('game.html?debug&fresh');
  const sp = await run(p, 'return g.room.spawn.slice(0, 2)');
  await run(p, `B.x = ${sp[0]}; B.z = ${sp[1]} + 1.6; B.y = W.top(...W.cellOf(B.x, 0, Math.min(B.z, W.H0)).filter((_, i) => i !== 1)) + .01; B.vy = 0; await wait(600); g.save()`);
  const before = await run(p, 'return [B.x, B.y, B.z, B.ground]');
  C.standsOnPierEnd = (before[3] && before[2] > sp[1] + 1) || before;
  await go(p, 'game.html?debug'); const after = await run(p, 'return [B.x, B.y, B.z, g.room.spawn.slice(0, 2)]');
  C.backOnThePier = (Math.abs(after[0] - before[0]) < .6 && Math.abs(after[2] - before[2]) < .6) || { before, after };
  C.wakeUpPointUnchanged = (after[3][0] === sp[0] && after[3][1] === sp[1]) || after[3];
  // every spot within half a step past a world edge that has ground comes back standing, dry and unhurt (GPT review 2: 52.3 to 52.99 dropped in the sea)
  const edge = await run(p, `const out = []; for (const dz of [.3, .4, .49]){ let cx = -1; for (let x = 10; x < W.N - 10; x++) if (W.top(x, W.N - 1) > 1){ cx = x; break; } if (cx < 0) return 'no ground on the last row';
    const hp = P.hp; P.spawn(W.wx(cx), W.wx(W.N - 1) + .5 + dz, W.top(cx, W.N - 1)); await wait(900); out.push([dz, B.ground, +(B.y - W.top(cx, W.N - 1)).toFixed(2), P.hp === hp]); } return out`);
  C.halfStepPastAnEdgeStands = (Array.isArray(edge) && edge.every(e => e[1] && Math.abs(e[2]) < .1 && e[3])) || edge;
  // a save really out at sea (no ground under it) still goes to the jetty
  await run(p, `const s = JSON.parse(localStorage.getItem('fc-save2-home')); s.player.x = W.H0 - .2; s.player.z = 0; let z = 0; while (W.top(W.N - 1, Math.round(z + W.H0)) && z > -40) z -= 1; s.player.z = z; window.__sea = !W.top(W.N - 1, Math.round(z + W.H0)); localStorage.setItem('fc-save2-home', JSON.stringify(s)); g.save = () => {}`);
  const sea = await run(p, 'return window.__sea'); await go(p, 'game.html?debug');
  const j = await run(p, 'const J = g.room.jetty(g); return [B.x, B.z, J.x, J.z]');
  C.foundASeaCellAtTheEdge = sea === true || sea;
  C.seaSaveStillRescued = (Math.abs(j[0] - j[2]) < .6 && Math.abs(j[1] - j[3]) < .6) || j;
  // two steps past the end of the pier there is nothing to stand on: rescued, not left to drop in the sea
  await p.evaluate(sp => { const s = JSON.parse(localStorage.getItem('fc-save2-home')); s.player.x = sp[0]; s.player.z = sp[1] + 3.5; localStorage.setItem('fc-save2-home', JSON.stringify(s)); window.__g.save = () => {}; }, sp);
  await go(p, 'game.html?debug'); const far = await run(p, 'const J = g.room.jetty(g); return [B.x, B.z, J.x, J.z]');
  C.pastThePierEndIsRescued = (Math.abs(far[0] - far[2]) < .6 && Math.abs(far[1] - far[3]) < .6) || far;
} catch (e){ C.script = String(e).slice(0, 300); }
await finish(b, errs, C);
