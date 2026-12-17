// Play checks for the charge swing (hold to wind up, release to strike hard).
// Needs the local server: node serve.mjs (port 8787). Run: node tests/charge.test.mjs
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const URL = process.env.URL || 'http://localhost:8787/game.html?debug&fresh&skin=c';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
const errs = []; const p = await b.newPage(); await p.setViewport({ width: 1180, height: 620, deviceScaleFactor: 1.5 });
p.on('pageerror', e => errs.push(String(e))); p.on('response', r => { if (r.status() >= 400 && !/favicon|audio\/bgm/.test(r.url())) errs.push(r.status() + ' ' + r.url()); });
await p.goto(URL, { waitUntil: 'networkidle0', timeout: 90000 }); await new Promise(r => setTimeout(r, 4000));
const C = {};
const run = async code => p.evaluate(new Function('return (async()=>{const g=window.__g, P=g.player, B=P.body, W=g.world, I=g.inv; const wait=ms=>new Promise(r=>setTimeout(r,ms)); const TUNING=(await import("./engine/data/tuning.js")).TUNING; ' + code + '})()'));
// Task 1: the charge numbers live in tuning
C.tuningCharge = await run(`return !!TUNING.charge && TUNING.charge.l3===1.8 && TUNING.charge.tierMax.iron===2`);
// Task 2: tool tiers (bare ids are stone; <tool>_<mat> for the rest)
C.toolTiers = await run(`const M = await import("./engine/items/items.js"), X = M.ITEMS; return X.pickaxe_iron?.mat === 'iron' && X.pickaxe.mat === 'stone' && X.hoe_wood?.farm === 'till' && X.pickaxe.tier === 1 && X.axe_diamond?.tier === 6 && X.shovel_gold?.dig === 6.5 && X.pickaxe_wood?.dig === 3 && X.axe.dig === 4 && M.toolTier(X.shovel_copper) === 'copper' && M.toolTier(X.hand) === 'wood' && ['pickaxe','axe','shovel','hoe'].every(t => ['wood','copper','iron','silver','gold','diamond'].every(m => X[t + '_' + m]?.tool === t && X[t + '_' + m].icon === t + '_' + m))`);
C.oldSaveKeepsTools = await run(`const M = await import("./engine/items/items.js"), inv = new M.Inventory({ emit(){} }, [{ id: 'axe', n: 1 }]); return inv.item.id === 'axe' && inv.item.mat === 'stone' && inv.slots[0].d === M.ITEMS.axe.dur`);
C.woodRecipe = await run(`const M = await import("./engine/items/items.js"), inv = new M.Inventory({ emit(){} }, { planks: 3 }), r = M.RECIPES.find(r => r.out === 'pickaxe_wood'); return !!r && r.need.planks === 3 && Object.keys(r.need).length === 1 && inv.craft(r) && inv.count('pickaxe_wood') === 1 && inv.count('planks') === 0 && M.RECIPES.find(r => r.out === 'shovel_iron')?.need.iron === 1 && M.RECIPES.find(r => r.out === 'axe_silver')?.need.silver === 2`);
C.toolIcons = /* every tool item (not the stone ones) has its picture; no fixed count, so new tools like the sickles fit */ await run(`const M = await import("./engine/items/items.js"), ids = Object.keys(M.ITEMS).filter(id => M.ITEMS[id].tool && M.ITEMS[id].mat !== 'stone'); const ok = await Promise.all(ids.map(id => fetch('img/items/' + id + '.png').then(r => r.ok))); return ids.length > 0 && ok.every(Boolean)`);
C.canTiers = await run(`const { ITEMS: X, TOOL_TIERS } = await import('./engine/items/items.js'); return X.can.mat === 'wood' && X.can.dur === 90 && X.can_stone?.dur === 150 && !X.can_wood && X.can_diamond?.dur === 750 &&
  Object.keys(TOOL_TIERS).every(mat => { const it = X[mat === 'wood' ? 'can' : 'can_' + mat]; return it?.mat === mat && it.line === 'can' && it.farm === 'water' && !('tool' in it); })`);
C.canRecipes = await run(`const { RECIPES: R } = await import('./engine/items/items.js'), wood = R.findIndex(r => r.out === 'can'), stone = R.findIndex(r => r.out === 'can_stone');
  return wood >= 0 && stone === wood + 1 && R[wood].need.planks === 3 && Object.keys(R[wood].need).length === 1 &&
    R[stone].need.planks === 2 && R[stone].need.stone === 2 && Object.keys(R[stone].need).length === 2`);
C.canWoodAlias = await run(`const M = await import('./engine/items/items.js'), inv = new M.Inventory({ emit(){} }, [{ id: 'can_wood', n: 1, d: 40 }]); return inv.slots[0]?.id === 'can' && inv.slots[0].d === 40 && inv.item.mat === 'wood'`);   // saves from 2026-12-05..08 (owner 2026-12-08: the first can is wood)
C.canCharge = await run(`const { ITEMS: X } = await import('./engine/items/items.js'), { maxLevelFor } = await import('./engine/entity/charge.js');
  return maxLevelFor(X.can) === 1 && maxLevelFor(X.can_iron) === 2 && maxLevelFor(X.can_silver) === 3`);
C.canWideWater = await run(`if (!P.waterStrike) return false; const { BLOCK: BL } = await import('./engine/world/voxel.js'), { cellsFor } = await import('./engine/entity/charge.js'), F = g.farm;
  const t = { x: 15, y: 2, z: 16, n: [0, 1, 0] }; B.x = W.wx(15); B.z = W.wx(15); B.y = 3.01; P.face = 0;
  const cells = cellsFor(t, P.face, 3);
  for (const { x, y, z } of cells){ W.set(x, y, z, BL.grass); W.set(x, y + 1, z, 0); if (!F.till(x, y, z)) return false; }
  I.add('can_diamond', 1, true); const slot = I.slots.findIndex(s => s?.id === 'can_diamond'); I.swap(slot, 0); I.select(0);
  P.target = t; const d = I.slots[0].d; P.waterStrike(3);
  return cells.length === 9 && cells.every(({ x, y, z }) => W.get(x, y, z) === BL.farmwet) && I.slots[0].d === d - 1 && P.action?.type === 'water'`);
C.canIcons = await run(`const { ITEMS } = await import('./engine/items/items.js'), ids = Object.keys(ITEMS).filter(id => ITEMS[id].farm === 'water');
  const ok = await Promise.all(ids.map(id => fetch('img/items/' + id + '.png').then(r => r.status === 200))); return ids.length === 7 && ok.every(Boolean)`);
const failed = Object.keys(C).filter(k => !C[k]);
console.log(JSON.stringify(C, null, 1)); console.log('passed', Object.keys(C).length - failed.length, 'of', Object.keys(C).length, failed.length ? 'FAILED: ' + failed.join(', ') : ''); console.log('errors', errs);
await b.close(); process.exit(failed.length || errs.length ? 1 : 0);
