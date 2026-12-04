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
C.toolIcons = await run(`const M = await import("./engine/items/items.js"), ids = Object.keys(M.ITEMS).filter(id => M.ITEMS[id].tool && M.ITEMS[id].mat !== 'stone'); const ok = await Promise.all(ids.map(id => fetch('img/items/' + id + '.png').then(r => r.ok))); return ids.length === 24 && ok.every(Boolean)`);
const failed = Object.keys(C).filter(k => !C[k]);
console.log(JSON.stringify(C, null, 1)); console.log('passed', Object.keys(C).length - failed.length, 'of', Object.keys(C).length, failed.length ? 'FAILED: ' + failed.join(', ') : ''); console.log('errors', errs);
await b.close(); process.exit(failed.length || errs.length ? 1 : 0);
