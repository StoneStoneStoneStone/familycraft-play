// The tug is the player. Only the toy bobs, and letting go of the stick must never start a voyage.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const URL = process.env.URL || 'http://127.0.0.1:8901/game.html?debug&fresh';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
try {
  const p = await b.newPage(), errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.setViewport({ width: 844, height: 390, deviceScaleFactor: 1 });
  await p.goto(URL, { waitUntil: 'networkidle0', timeout: 90000 });
  await p.waitForFunction(() => window.__g?.player?.model, { timeout: 60000 });
  const r = await p.evaluate(async () => {
    const { buildPocketTug, tugColour } = await import('/engine/world/pocket-tug.js');
    const { Voyage } = await import('/engine/rooms/voyage.js'), { SEA } = await import('/engine/physics/body.js');
    const { TUNING } = await import('/engine/data/tuning.js'), { OLD_AVATAR } = await import('/engine/entity/character.js');
    const g = window.__g, R = g.room, P = g.player, W = g.world, B = P.body, H = TUNING.harbour;
    const out = { H, sea: SEA, colours: {}, forbidden: [], aliases: [], hp: P.hp };
    for (const [old, id] of Object.entries(OLD_AVATAR)) if (tugColour(old) !== tugColour(id)) out.aliases.push(old);
    function inspect(m){
      m.traverse(o => { if (o.isSkinnedMesh || /driver|flag|pennant|wheel|helm/i.test(o.name)) out.forbidden.push(o.name || o.type); });
      for (const k of ['driver','flag','wheel','helm']) if (k in m.userData) out.forbidden.push(k);
      return m.userData.hull.material.color.getHex();
    }
    for (const id of ['boy','girl4','man','woman']) out.colours[id] = inspect(buildPocketTug(tugColour(id)));
    // A puff grows then resets once per cycle. Check the running model as well as the knobs.
    const smoke = buildPocketTug().userData, puff = smoke.body.children.find(o => o.geometry?.type === 'IcosahedronGeometry');
    out.cycles = [[0,0,.3], [0,1,1.4], [1,0,.6]].map(([speed, boost, rate]) => {
      const size = phase => { smoke.update(phase / rate, speed, boost); return puff.scale.x; };
      const start = size(.1); return size(.6) > start && Math.abs(size(1.1) - start) < 1e-6;
    });

    // The straight east beach below the fox has open sea all the way past the last voxel.
    const dock = { x: W.wx(95), y: SEA, z: W.wx(66) - .5 }, shore = W.wx(79) + .5;
    out.beach = W.solid(79, 0, 66) && !W.boxHits(shore, SEA, dock.z - 2, W.H0, SEA + 1, dock.z + 2);
    g.inv.slots[0] = { id: 'sword', n: 1, d: 6 }; g.inv.select(0); out.before = g.holding();
    Object.assign(B, dock); P.face = Math.PI / 2;
    const V = R.voyage = new Voyage(g, { dock, target: 'skull' });
    out.board = V.board(); V.board();
    const tugs = []; g.scene.traverse(o => { if (o.userData.hull && o.userData.update) tugs.push(o); });
    out.count = tugs.length; out.mode = P.mode; out.hidden = !P.root.visible; out.held = g.holding();
    if (!tugs.length) return out;
    out.paint = inspect(tugs[0]); out.avatar = P.avatar.id;
    const dt = 1 / 60, stick = g.input.move; let t = 0, turn = 0, rise = 0, clearance = Infinity;
    function drive(x, frames){
      stick.x = x; stick.y = 0;
      for (let i = 0; i < frames; i++){
        const face = P.face; g.cam.yaw = 0; P.update(dt, t += dt);
        const a = P.face - face; turn = Math.max(turn, Math.abs(Math.atan2(Math.sin(a), Math.cos(a))));
        rise = Math.max(rise, Math.abs(B.y - SEA));
        const [cx,,cz] = W.cellOf(B.x, SEA, B.z), n = Math.ceil(H.hullRadius + .5);
        for (let x = cx - n; x <= cx + n; x++) for (let z = cz - n; z <= cz + n; z++) if (W.solid(x, 0, z))
          clearance = Math.min(clearance, Math.hypot(Math.max(0, Math.abs(B.x - W.wx(x)) - .5), Math.max(0, Math.abs(B.z - W.wx(z)) - .5)));
      }
    }
    const dist = (x, z) => Math.hypot(B.x - x, B.z - z);
    const start = [B.x, B.z]; drive(0, 120); out.idle = dist(...start);
    drive(-1, 240); out.forward = B.x - start[0]; out.beyond = B.x - W.H0; out.ashore = V.ashore();
    drive(0, 120); const stopped = [B.x, B.z]; drive(0, 120); out.coast = dist(...stopped);
    drive(1, 720);
    Object.assign(out, { turn, rise, bodyY: B.y, hpAfter: P.hp, modeAfter: P.mode,
      clearance, gap: B.x - shore, radius: H.hullRadius, maxTurn: H.boatTurn * dt });
    return out;
  });
  assert.deepEqual(r.colours, { boy: 0xffc94d, girl4: 0xe8513f, man: 0x3b8fe0, woman: 0x4dba5a });
  assert.deepEqual(r.aliases, []); assert.deepEqual(r.forbidden, []); assert.ok(r.beach, 'clear test berth and solid beach');
  assert.equal(r.board, true); assert.equal(r.count, 1); assert.equal(r.paint, r.colours[r.avatar]);
  assert.equal(r.mode, 'boat'); assert.equal(r.hidden, true); assert.equal(r.before, 'sword'); assert.equal(r.held, 'hand');
  assert.equal(r.bodyY, r.sea); assert.equal(r.rise, 0); assert.ok(r.idle < .001 && r.coast < .01, 'stop on release');
  assert.ok(r.forward > 10 && r.beyond > 3, 'sail east past the walking limit'); assert.equal(r.ashore, false);
  assert.ok(r.turn > 0 && r.turn <= r.maxTurn + 1e-6, 'bounded turn back towards land');
  assert.ok(r.clearance >= r.radius - 1e-6 && Math.abs(r.gap - r.radius) < .5, 'reach shore without crossing it');
  assert.deepEqual(r.cycles, [true,true,true]);
  assert.equal(r.hpAfter, r.hp); assert.equal(r.modeAfter, 'boat');
  assert.ok(Math.abs(r.H.smokeBase - .3) < 1e-6 && Math.abs(r.H.smokeBase + r.H.boostSmokeRate - 1.4) < 1e-6);
  const admin = readFileSync('admin.html', 'utf8'), fields = admin.match(/\bharbourFields\s*:\s*\{([^}]*)\}/)?.[1];
  assert.match(admin, /\bharbour\s*:\s*['"]ท่าเรือผจญภัย['"]/); assert.ok(fields, 'TUNE_TH.harbourFields');
  for (const [key, v] of Object.entries({ ...r.H, ...r.H.camp })) if (typeof v === 'number')
    assert.match(fields, new RegExp(`(?:^|,)\\s*['"]?${key}['"]?\\s*:\\s*['"][^'"]*[ก-๙]`), 'Thai label for harbour.' + key);
  assert.deepEqual(errs, []); console.log('PASS drive a family Pocket Tug out to sea and back');
} finally { await b.close(); }
