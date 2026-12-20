// Zoomy Fox's race follows the island's language on its own screen and on the result card (owner 2026-12-20: it was Thai only,
// even with the game set to English). Question content and the fox's recorded voice stay as they are. Thai stays Thai.
import { launch, run, go, wait, finish } from './hunt2-lib.mjs';
const { b, errs, open } = await launch(); const C = {}; const thai = /[\u0E00-\u0E7F]/;
const play = async (p, lang) => {
  await run(p, `(await import('./engine/core/i18n.js')).i18n.set('${lang}'); const n = g.room.fox.npc; g.npcs.talk(n); await wait(600); g.npcs.pick = { s: 0, l: 0 }; g.npcs.openGame(n, 'math', 0)`);
  await p.waitForFunction(() => document.querySelector('iframe.npc-game')?.contentWindow?.__race, { timeout: 60000 }); await wait(6500);
  const live = await p.evaluate(() => { const d = document.querySelector('iframe.npc-game').contentDocument, t = id => d.getElementById(id)?.textContent.trim(); return { src: d.location.search, pos: t('posN'), shout: d.querySelector('#shout b').textContent, go: t('goBtn'), next: t('nextBtn'), start: d.querySelector('#start h1').textContent, pedalWords: getComputedStyle(d.querySelector('#pGas b')).display }; });
  // the race's own result card, filled the way its finish() fills it (always Thai: the island's card reads it)
  const card = await p.evaluate(async () => { const d = document.querySelector('iframe.npc-game').contentDocument;
    d.getElementById('rTitle').textContent = 'ชนะแล้ว! ที่ 1'; d.getElementById('rScore').textContent = 'เวลา 0:42.0 · ตอบถูก 5 จาก 6 · สถิติใหม่!';
    d.getElementById('rew').innerHTML = '<div><i></i>ไม้ ×5</div><div><i></i>หิน ×3</div><div><i></i>เมล็ด ×2</div><div><i></i>กล่องสุ่ม ×1</div>';
    d.getElementById('end').hidden = false; await new Promise(r => setTimeout(r, 1200));
    const c = [...d.body.children].at(-1); return c.innerText.replace(/\s+/g, ' ').trim(); });
  await run(p, `g.npcs.closeGame(); await wait(600)`);
  return { ...live, card };
};
try {
  const p = await open('game.html?debug&fresh'); await p.waitForFunction(() => window.__g.room.fox && window.__g.npcs.list.length >= 2, { timeout: 60000 });
  const en = await play(p, 'en');
  C.enPassedToTheRace = /lang=en/.test(en.src) || en.src;
  C.enPlace = /^\d(st|nd|rd|th)$/.test(en.pos) || en.pos;
  C.enScreenWords = (en.shout === 'Zoomy Fox' && en.go === 'Start race' && en.next === 'Next' && !thai.test(en.start)) || en;
  C.enResultCard = (['You won! 1st place', 'Time', 'Correct', '5 of 6', 'Place', 'Wood ×5', 'Stone ×3', 'Seeds ×2', 'Lucky box ×1', 'Race again', 'Scores'].every(w => en.card.includes(w))) || en.card;
  C.enResultCardHasNoThai = !thai.test(en.card.replace(/Best times.*$/, '')) || en.card;
  C.pedalsHaveNoWords = en.pedalWords === 'none' || en.pedalWords;
  const th = await play(p, 'th');
  C.thStaysThai = (/lang=th/.test(th.src) && /^ที่ \d$/.test(th.pos) && th.shout === 'จิ้งจอกซิ่ง' && th.go === 'เริ่มแข่ง') || th;
  C.thResultCard = (['ชนะแล้ว! ที่ 1', 'เวลา', 'ตอบถูก', '5 จาก 6', 'ไม้ ×5', 'กล่องสุ่ม ×1', 'ตารางคะแนน'].every(w => th.card.includes(w))) || th.card;
} catch (e){ C.script = String(e).slice(0, 300); }
await finish(b, errs, C);
