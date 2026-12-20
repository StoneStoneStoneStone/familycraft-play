// Crafting with no room for the product is refused and takes nothing (bug hunt 2: it took the materials and gave nothing).
import { launch, run, wait, finish } from './hunt2-lib.mjs';
const { b, errs, open } = await launch(); const C = {};
try {
  const p = await open('game.html?debug&fresh');
  const pre = `const M = await import('./engine/items/items.js'); const r = M.RECIPES.find(r => r.out === 'planks'); const need = Object.entries(r.need);
    const fill = keep => { const ids = Object.keys(M.ITEMS).filter(id => !M.ITEMS[id].dur && !r.need[id] && id !== r.out && (M.ITEMS[id].stack || 64) > 1); for (let i = 0; i < I.slots.length; i++) I.slots[i] = { id: ids[i % ids.length], n: M.ITEMS[ids[i % ids.length]].stack || 64 };
      need.forEach(([id, n], k) => { I.slots[k] = { id, n: keep ? n * 3 : n }; }); };`;
  // every slot used and full, the materials have plenty left after the craft: nowhere for the planks
  C.refusedWhenFull = await run(p, pre + `fill(true); const before = JSON.stringify(I.save()); const ok = I.craft(r); return ok === false && JSON.stringify(I.save()) === before && I.canCraft(r) || { ok, same: JSON.stringify(I.save()) === before }`);
  // the craft uses the materials up, so their slot is free for the product: allowed
  C.allowedWhenASlotFrees = await run(p, pre + `fill(false); const ok = I.craft(r); return ok === true && I.count(r.out) === r.n && need.every(([id]) => I.count(id) === 0) || { ok, out: I.count(r.out) }`);
  // the real button: the row shakes and the panel says why, in the chosen language
  const say = async lang => { await run(p, `(await import('./engine/core/i18n.js')).i18n.set?.('${lang}')`); return run(p, pre + `fill(true); g.hud.craft(true); const row = [...document.querySelectorAll('#craftList .recipe.ok')][0]; const n0 = I.count(r.out); row.click(); await wait(200); const t = document.querySelector('#craftP small').textContent; g.hud.craft(false); return { t, same: I.count(r.out) === n0, want: g.t('bag_full') }`); };
  const th = await say('th'); C.panelSaysBagFull = (th.t === th.want && th.same && /กระเป๋าเต็ม|Bag is full/.test(th.t)) || th;
  await wait(2700); C.lineGoesBack = await run(p, `return document.querySelector('#craftP small').textContent === g.t('craftHint')`);
  C.bothLanguages = await run(p, `const { WORDS } = await import('./engine/core/i18n.js').then(m => m).catch(() => ({})); const src = await (await fetch('engine/core/i18n.js')).text(); return /WORDS\\.th, \\{ bag_full:/.test(src) && /WORDS\\.en, \\{ bag_full:/.test(src)`);
} catch (e){ C.script = String(e).slice(0, 300); }
await finish(b, errs, C);
