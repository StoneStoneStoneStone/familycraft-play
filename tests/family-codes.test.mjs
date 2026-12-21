// FAMILY and FRIEND codes (owner 2026-12-21, mockup option B). The host sees two codes: FAMILY + 4 letters (always the same) and
// FRIEND + 4 letters (the room, new every time). A device that types the FAMILY code joins as family, one that types the FRIEND code
// joins as a friend. Family devices on the island get the Fox apples even without fitting a part; a friend gets them only by helping.
// A family device stays family when it reloads into the same room, and remembers the code for a one-tap join next time.
// Needs the local server (BASE, default http://127.0.0.1:8901/).
import { launch, run, wait, finish, go } from './hunt2-lib.mjs';
const { b, errs, open } = await launch(); const C = {};
try {
  const A = await open('game.html?debug&fresh&net=wifi', 'host');
  // the code box: what a child types
  C.parse = await run(A, `const { parseCode } = await import('./engine/ui/together.js'); const t = v => { const p = parseCode(v); return [p.role, p.code, p.ready, p.text].join(); };
    const want = { 'family kptw': 'family,KPTW,true,FAMILY KPTW', 'FRIEND RJMA': 'friend,RJMA,true,FRIEND RJMA', 'rjma': 'friend,RJMA,true,RJMA', 'FAMI': 'family,,false,FAMI', 'FAMILYKP': 'family,KP,false,FAMILY KP', 'FAMB': 'friend,FAMB,true,FAMB', 'FAMILY': 'family,,false,FAMILY', 'FAMLYABCD': ',,false,FAMLYABCD' };
    const bad = Object.entries(want).filter(([v, w]) => t(v) !== w).map(([v]) => v + ' -> ' + t(v)); return !bad.length || bad`);
  await run(A, 'await N.make(); await wait(1500)'); const code = await run(A, 'return N.code'), fam = await run(A, 'return N.fam');
  await run(A, `for (let i = 0; i < 100 && !g.room.fox; i++) await wait(100)`);
  C.twoCodes = /^[A-Z]{4}$/.test(fam) && fam !== code || { fam, code };
  C.hostPanelShowsBoth = await run(A, `const $ = id => document.getElementById(id); return (!$('togCodes').hidden && $('togFamCode').textContent === '${fam}' && $('togFriCode').textContent === '${code}' && $('togCodeBig').hidden) || [$('togCodes').hidden, $('togFamCode').textContent, $('togFriCode').textContent]`);
  C.familyCodeKept = await run(A, `return localStorage.getItem('fc-family-code') === '${fam}' || localStorage.getItem('fc-family-code')`);
  await A.evaluate(() => document.getElementById('set').classList.add('on')); await wait(400); await A.screenshot({ path: process.env.SHOT_DIR ? process.env.SHOT_DIR + '/host-panel.png' : '/dev/null' }).catch(() => {});
  await A.evaluate(() => document.getElementById('set').classList.remove('on'));
  // a family device types FAMILY xxxx into the box and taps Join
  const F = await open('game.html?debug&fresh&net=wifi', 'family');
  await F.evaluate(() => document.getElementById('set').classList.add('on'));
  await F.type('#togInput', 'family ' + fam.toLowerCase()); await wait(300);
  C.hintSaysFamily = await run(F, `const t = document.getElementById('togHint').textContent; return /ครอบครัว|family/i.test(t) || t`);
  C.boxShowsWords = await run(F, `return document.getElementById('togInput').value === 'FAMILY ${fam}' || document.getElementById('togInput').value`);
  if (SHOT()) await F.screenshot({ path: process.env.SHOT_DIR + '/join-family.png' });
  await F.click('#togJoinBtn');
  await F.waitForFunction(() => window.__g?.net?.shared, { timeout: 30000 }).catch(() => {}); await wait(1500);
  const fid = await run(F, 'return N.id');
  C.familyJoined = await run(F, `return (N.shared && N.role === 'family' && N.code === '${code}') || [N.shared, N.role, N.code, N.status]`);
  C.hostCountsFamily = await run(A, `return N.roleOf('${fid}') === 'family' || N.roleOf('${fid}')`);
  C.familyRemembersCode = await run(F, `return localStorage.getItem('fc-family-join') === '${fam}' || localStorage.getItem('fc-family-join')`);
  // a friend uses the FRIEND (room) code
  const R = await open('game.html?debug&fresh&net=wifi&join=' + code, 'friend'); await wait(3500);
  const rid = await run(R, 'return N.id');
  C.friendJoined = await run(R, `return (N.shared && N.role === 'friend') || [N.shared, N.role, N.status]`);
  C.hostCountsFriend = await run(A, `return N.roleOf('${rid}') === 'friend' || N.roleOf('${rid}')`);
  // the family device's hello is seen by everyone in the room: a friend who copies its proof (or makes one up) is still a friend
  const proof = await run(F, `return N.hello().fp`);
  C.helloHidesPass = await run(F, `return (!!N.hello().fp && !JSON.stringify(N.hello()).includes(N.famTok)) || N.hello()`);
  await run(R, `N.send({ k: 'hello', fp: '${proof}', nm: 'x' }); N.send({ k: 'hello', fp: 'abc', tk: 'ABCDEFGHIJ', nm: 'x' }); await wait(800)`);
  C.copiedProofStaysFriend = await run(A, `return N.roleOf('${rid}') === 'friend' || N.roleOf('${rid}')`);
  // a family device whose movement reaches the host before its hello is still family (the host decides from the hello, not from 'peer')
  C.lateHelloStillFamily = await run(A, `const id = 'LATEHELLO'; N.recv({ k: 'st', f: id, x: 0, y: 0, z: 0 }); const PS = N.passes(); const { famProof } = await import('./engine/net/net.js');
    N.recv({ k: 'hello', f: id, fp: famProof(PS[PS.length - 1], id) }); const r = N.roleOf(id); N.recv({ k: 'bye', f: id }); return r === 'family' || r`);
  // the lamps come on: the host and the family device get the apples, the friend who fitted nothing does not
  const aF = await run(F, `return I.count('apple')`), aR = await run(R, `return I.count('apple')`);
  await run(A, `const f = g.room.fox; f.s.batReq = true; f.s.apples = false; f.light(true); await wait(2500); g.talking = false`);
  const n = await run(A, `const { TUNING } = await import('./engine/data/tuning.js'); return TUNING.fox.rewardApples`);
  C.familyGetsApples = (await run(F, `return I.count('apple')`)) - aF === n || { before: aF, after: await run(F, `return I.count('apple')`), n };
  C.friendWhoDidNotHelpGetsNone = (await run(R, `return I.count('apple')`)) === aR || { before: aR, after: await run(R, `return I.count('apple')`) };
  // the family device reloads into the same room (as when it follows the host to another room): still family
  await go(F, 'game.html?debug&net=wifi&join=' + code); await F.waitForFunction(() => window.__g?.net?.shared, { timeout: 30000 }).catch(() => {}); await wait(2000);
  const fid2 = await run(F, 'return N.id');
  C.reloadStaysFamily = await run(A, `return N.roleOf('${fid2}') === 'family' || N.roleOf('${fid2}')`);
  // a wrong FAMILY code: told no room is open, and back to playing on its own island
  const X = await open('game.html?debug&fresh&net=wifi', 'stranger');
  await run(X, `await N.joinFamily('${fam === 'ZZZZ' ? 'YYYY' : 'ZZZZ'}')`);
  C.wrongFamilyCode = await run(X, `return (N.status === 'nofamily' && !N.on && !g.guest) || [N.status, N.on, g.guest]`);
  // the owner changes the family code: the panel shows the new one and the old one no longer opens the door
  const fam2 = await run(A, `N.newFamCode(); await wait(1500); return N.fam`);
  C.newFamilyCode = fam2 !== fam && await run(A, `return document.getElementById('togFamCode').textContent === '${fam2}' || document.getElementById('togFamCode').textContent`) || { fam, fam2 };
  await run(X, `await N.joinFamily('${fam}')`);
  C.oldCodeClosed = await run(X, `return (N.status === 'nofamily' && !g.guest) || N.status`);
  // a remembered family code gives a one-tap button on the next visit (the same idle device, once it has a remembered code)
  const Y = X; await run(Y, `localStorage.setItem('fc-family-join', '${fam2}'); document.getElementById('set').classList.add('on'); N.setStatus('off'); await wait(300)`);
  C.oneTapButton = await run(Y, `const e = document.getElementById('togFamBtn'); return (!e.hidden && e.textContent.includes('FAMILY ${fam2}')) || [e.hidden, e.textContent]`);
  await Y.click('#togFamBtn'); await Y.waitForFunction(() => window.__g?.net?.shared, { timeout: 30000 }).catch(() => {}); await wait(1500);
  const yid = await run(Y, 'return N.id');
  C.oneTapJoinsAsFamily = await run(A, `return N.roleOf('${yid}') === 'family' || N.roleOf('${yid}')`);
} catch (e) { C.crash = String(e && e.stack || e); }
function SHOT(){ return !!process.env.SHOT_DIR; }
await finish(b, errs, C);
