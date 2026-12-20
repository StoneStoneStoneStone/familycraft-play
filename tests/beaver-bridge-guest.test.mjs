// Uncle Beaver's real bridge belongs to the island you stand on. A guest who built it at home does not bring it to a host island
// that has none (bug hunt 2: the guest walked a bridge the host could not see), and sees the host's bridge when the host has one.
// The "real bridge is built" card and the wage line wait until Beaver's game page is closed (they were hidden under it).
import { launch, run, go, ready, wait, finish, BASE } from './hunt2-lib.mjs';
const { b, errs, open } = await launch(); const C = {};
const bridge = `const q = g.room.beaver, [x0, x1, z] = q.bridgeAt; let y = 1; for (const x of [x0 - 1, x1 + 1]) y = Math.max(y, W.top(x, z) || 1);
  const V = await import('./engine/world/voxel.js'); let planks = 0; for (let x = x0; x <= x1; x++) if (W.get(x, y - 1, z) === V.BLOCK.planks) planks++;
  return { planks, span: x1 - x0 + 1, rails: !!(q.rails && q.rails.visible), built: q.s.bridgeBuilt === true };`;
const hasBeaver = p => p.waitForFunction(() => window.__g.room.beaver, { timeout: 60000 });
const join = async (G, code) => { await G.goto(new URL('game.html?debug&net=wifi&join=' + code, BASE).href, { waitUntil: 'domcontentloaded' }); await ready(G); await hasBeaver(G); await wait(3000); };
try {
  // host without a bridge, guest with one
  const A = await open('game.html?debug&fresh&net=wifi', 'host'); await hasBeaver(A); await run(A, 'await N.make()'); const code = await run(A, 'return N.code');
  const G = await open('game.html?debug&fresh&net=wifi', 'guest'); await hasBeaver(G);
  // the guest earns the bridge at home: the card waits for the game page to close
  await run(G, `const q = g.room.beaver; g.npcs.frameEl = document.createElement('i'); q.paid({ passed: true, job: 'a1' }); await wait(2600); window.__early = !!g.npcs.talking`);
  const own = await run(G, bridge); C.guestBuiltItsOwnAtHome = (own.planks === own.span && own.rails && own.built) || own;
  C.cardWaitsForTheGamePage = await run(G, `const early = window.__early; g.npcs.frameEl = null; await wait(5000); const txt = document.querySelector('.npc-dlg')?.textContent || ''; const after = !!g.npcs.talking && /bridge|สะพาน/i.test(txt); g.npcs.end(); return (!early && after) || { early, after, txt }`);
  await run(G, 'g.save()');
  await join(G, code);
  C.guestIn = await run(G, `return N.status === 'together' || N.status`);
  const onHost = await run(G, bridge); C.noGuestBridgeOnHostIsland = (onHost.planks === 0 && !onHost.rails) || onHost;
  C.guestKeepsItsOwnProgress = onHost.built === true || onHost;
  // the host builds the bridge; a guest who joins then sees it
  await run(A, `g.room.beaver.paid({ passed: true, job: 'a1' }); await wait(300)`); const host = await run(A, bridge);
  C.hostBridgeBuilt = (host.planks === host.span && host.rails) || host;
  await wait(1500); const live = await run(G, bridge); C.guestAlreadyThereGetsIt = (live.planks === live.span && live.rails) || live;   // GPT review 3: only later joiners saw it
  const G2 = await open('game.html?debug&fresh&net=wifi', 'guest2'); await hasBeaver(G2); await join(G2, code);
  const seen = await run(G2, bridge); C.newGuestSeesHostBridge = (seen.planks === seen.span && seen.rails && !seen.built) || seen;
} catch (e){ C.script = String(e).slice(0, 300); }
await finish(b, errs, C);
