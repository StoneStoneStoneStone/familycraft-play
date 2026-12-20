// A second guest joining must not send the first guest back to the pier (bug hunt 2: the host sends a full snapshot on every hello,
// and a guest who was already in applied it and was respawned at the start).
import { launch, run, wait, finish } from './hunt2-lib.mjs';
const { b, errs, open } = await launch(); const C = {};
try {
  const A = await open('game.html?debug&fresh&net=wifi', 'host'); await run(A, 'await N.make()'); const code = await run(A, 'return N.code');
  const G = await open('game.html?debug&fresh&net=wifi&join=' + code, 'guest1'); await wait(3000);
  C.firstGuestIn = await run(G, `return N.status === 'together' || N.status`);
  await run(G, `stand(30, 30); await wait(400); window.__snaps = 0; const o = g.applySnapshot.bind(g); g.applySnapshot = m => { window.__snaps++; return o(m); }`);
  const before = await run(G, 'return [B.x, B.z]');
  const H = await open('game.html?debug&fresh&net=wifi&join=' + code, 'guest2'); await wait(3500);
  C.secondGuestIn = await run(H, `return N.status === 'together' || N.status`);
  const after = await run(G, 'return [B.x, B.z, window.__snaps, g.room.spawn.slice(0, 2)]');
  C.repeatSnapshotCame = after[2] >= 1 || after;   // if the host stops re-sending, this check goes
  C.firstGuestStaysPut = (Math.abs(after[0] - before[0]) < .6 && Math.abs(after[1] - before[1]) < .6) || { before, after };
  C.secondGuestStartsAtThePier = await run(H, `return (Math.abs(B.x - g.room.spawn[0]) < 1.5 && Math.abs(B.z - g.room.spawn[1]) < 1.5) || [B.x, B.z]`);
} catch (e){ C.script = String(e).slice(0, 300); }
await finish(b, errs, C);
