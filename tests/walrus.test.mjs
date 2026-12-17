// Captain Walrus stays beside the boat frame, with a portrait on both maps and in dialogue.
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const URL = process.env.URL || 'http://127.0.0.1:8901/game.html?debug&fresh';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
try {
  const p = await b.newPage(), errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.setViewport({ width: 844, height: 390, deviceScaleFactor: 1 });
  await p.goto(URL, { waitUntil: 'networkidle0', timeout: 90000 });
  await p.waitForFunction(() => window.__g?.player?.model, { timeout: 60000 });
  // Helpers arrive one at a time. Report the missing islander by name even on a timeout.
  await p.waitForFunction(() => {
    const g = window.__g;
    return g.room.beaver && g.room.fox && g.npcs.list.some(n => n.def.id === 'walrus' && n.act);
  }, { timeout: 30000 }).catch(e => { if (e.name !== 'TimeoutError') throw e; });
  const ready = await p.evaluate(() => {
    const g = window.__g;
    return { beaver: !!g.room.beaver, fox: !!g.room.fox, count: g.npcs.list.filter(n => n.def.id === 'walrus').length };
  });
  assert.ok(ready.beaver && ready.fox, 'Beaver and Fox loaded');
  assert.equal(ready.count, 1, 'expected exactly one walrus at the boatyard');

  const r = await p.evaluate(async () => {
    const g = window.__g, R = g.room, W = g.world, map = g.minimap, n = g.npcs.list.find(n => n.def.id === 'walrus');
    const { TUNING } = await import('./engine/data/tuning.js'), { LAYOUT } = await import('./engine/rooms/island-layout.js'), { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    // loadCharacter keeps only the scene. Read the original NLA names before any mixer filtering.
    const gl = await new GLTFLoader().loadAsync(n.def.file), clips = gl.animations.map(c => c.name).sort();
    const feet = n.p.toArray(), [cx, cz] = [LAYOUT.yard.frame[0] + TUNING.harbour.captainDx, LAYOUT.yard.frame[1] + TUNING.harbour.captainDz], water = R.waterHeight(cx, cz), idle = n.act, t = idle?.time;
    await new Promise(resolve => setTimeout(resolve, 500));
    const advanced = idle?.getClip().name === 'Idle' && idle.isRunning() && idle.time !== t;
    const fixed = n.m.position.equals(n.p) && n.p.toArray().every((v, i) => v === feet[i]);
    const face = map.face, state = map.state, draws = [];
    map.face = function(c, def, ...args){ if (def.id === 'walrus') draws.push(this.state); return face.call(this, c, def, ...args); };
    try { map.set('mini', false); map.set('full', false); }
    finally { map.face = face; map.set(state, false); }
    const icon = map.faces.walrus; await icon?.decode();
    g.npcs.talk(n);
    const busts = [...g.npcs.dlg.querySelectorAll('img.bust')];
    await Promise.all(busts.map(im => im.decode()));
    const portraits = busts.filter(im => im.naturalWidth > 0).map(im => im.getAttribute('src'));
    g.npcs.end();
    const camp = g.scene.getObjectByName('captain camp'); let triangles = 0;
    camp?.traverse(o => { if (o.isMesh) triangles += (o.geometry.index || o.geometry.attributes.position).count / 3 * (o.isInstancedMesh ? o.count : 1); });
    return { children: camp?.children.length, triangles, clips, advanced, fixed, feet, expected: [W.wx(cx), W.top(cx, cz) + TUNING.harbour.crateH, W.wx(cz)], onYard: W.top(cx, cz) >= 3, dry: water == null || feet[1] >= water,
      draws, width: icon?.naturalWidth, portraits, harbour: TUNING.harbour };
  });
  assert.deepEqual(r.feet, r.expected); assert.ok(r.dry, 'feet above water on the slip'); assert.ok(r.onYard, 'captain stands up on the yard, not down on the beach');
  assert.ok(r.children >= 8 && r.triangles > 0 && r.triangles < 8000, 'captain camp with KayKit props under budget');
  assert.deepEqual(r.clips, ['Fuss','Idle','Talk','Waddle']);
  assert.ok(r.advanced, 'Idle advances'); assert.ok(r.fixed, 'the captain stays in place');
  assert.deepEqual(r.draws, ['mini','full']); assert.ok(r.width > 0, 'decoded map face');
  assert.equal(r.portraits.length, 1); assert.match(r.portraits[0], /^img\/npc\/walrus\/(fuss|talk|point|worry|cheer|wink)\.webp$/);
  const admin = readFileSync('admin.html', 'utf8'), fields = admin.match(/\bharbourFields\s*:\s*\{([^}]*)\}/)?.[1];
  assert.match(admin, /\bharbour\s*:\s*['"]ท่าเรือผจญภัย['"]/); assert.ok(fields, 'TUNE_TH.harbourFields');
  for (const [key, v] of Object.entries({ ...r.harbour, ...r.harbour.camp })) if (typeof v === 'number')
    assert.match(fields, new RegExp(`(?:^|,)\\s*['"]?${key}['"]?\\s*:\\s*['"][^'"]*[ก-๙]`), 'Thai label for harbour.' + key);
  assert.deepEqual(errs, []); console.log('PASS Captain Walrus at the boatyard and on both maps');
} finally { await b.close(); }
