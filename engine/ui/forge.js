// Uncle Buffy's forge screen, layout A (familycraft-home/upgrade-system/FORGE-SCREEN.md section B, owner pick 2026-12-09).
// One 844 x 390 board scaled to the screen: tabs Upgrade / Refine / Repair, bag on the left, the anvil in the middle,
// chance, luck ore, cost and the Forge! button on the right. Forge! opens the stage: three deliberate taps anywhere,
// tap 3 commits (ForgeFlow), then the result. Rules live in engine/items/forge-logic.js; this file only shows and forwards taps.
import { TUNING } from '../data/tuning.js';
import { store } from '../core/core.js';
import { i18n } from '../core/i18n.js';
import { profiles } from '../data/profiles.js';
import { playerStats } from '../data/gear.js';
import { iconOf, slotIcon, lvBadge, matBg } from './hud.js';
import { LADDER, MAX_LV, levelOf, itemAt, durAt, isCracked, visualId, LEVELLED } from '../items/levels.js';
import { StageBuffy } from './forge-buffy.js';
import { ForgeFlow, gauge, quote, REFINE_IDS, needsFuel, refineNeed, refineMax, refine, repairQuote, repair } from '../items/forge-logic.js';

const LV = { th: ['ธรรมดา', 'ไม้', 'หิน', 'เหล็ก', 'ทองแดง', 'เงิน', 'ทอง', 'เพชร'], en: ['Plain', 'Wood', 'Stone', 'Iron', 'Copper', 'Silver', 'Gold', 'Diamond'] };
const UI = {
  th: { up: 'ตีเพิ่มระดับ', refine: 'แปรรูป', repair: 'ซ่อม', back: 'กลับ', forge: 'ตี!', numbers: 'ดูตัวเลข', luck: 'แร่ช่วยเฮง', have: 'มี {n}',
    bring: 'เอาเครื่องมือมาให้ลุงดูจ้ะ', reached: 'ระดับนี้ถึงแล้ว', top: 'ถึงระดับสูงสุดแล้ว', need: 'ขาดอีก {n}', cost: 'ใช้ {item} {n}', back1: 'ถ้าพลาด คืน {n}',
    free: 'ตีไม้ฟรี', light: 'จุดเตา ใช้ถ่าน 1 ก้อน', noCoal: 'ต้องใช้ถ่าน 1 ก้อน หาได้ที่ภูเขาไฟ', tapHint: 'แตะที่ไหนก็ได้ เพื่อเคาะ',
    t1: 'หนึ่ง… เบา ๆ จ้ะ', t2: 'สอง… พร้อมกันนะ', t3: 'สาม! ลุงขอดูหน่อย', win: 'ฝีมือดีนี่! ลุงภูมิใจจ้ะ', safe: 'ไม่เป็นไรจ้ะ ของยังอยู่ดี',
    pity: 'ลุงจำได้ รอบหน้าง่ายขึ้น', pityFull: 'ลุงจำเคล็ดไว้แล้ว', changed: 'ของเปลี่ยนแล้ว ลองเลือกอีกทีนะ', again: 'กลับไปเลือก', used: 'ใช้ไป', returned: 'ได้คืน',
    luckUsed: 'แร่ช่วยเฮง', stillCracked: 'ของยังร้าวอยู่ ซ่อมก่อนนะ', hello: 'มาตีของกันจ้ะ', pickItem: 'เลือกของในกระเป๋า',
    atk: 'พลังโจมตี', uses: 'ใช้ได้', dig: 'ขุดเร็ว', charge: 'ชาร์จ', chance: 'โอกาสสุดท้าย', base: 'พื้นฐาน', pityB: 'ลุงจำได้', lukB: 'โชค', cap: 'เพดาน', close: 'ปิด',
    fuelCoal: 'ใช้ถ่าน', fuelPlanks: 'ใช้ไม้แผ่น', all: 'ทั้งหมด', doRefine: 'แปรรูป', heat: 'ไฟช่วยหลอมโลหะ', cutTip: 'ลุงเจียระไนให้เพชรเป็นเหลี่ยม', stoneTip: 'ลุงตัดหินให้เป็นก้อนเรียบ',
    gets: 'ได้ {n}', cant: 'ของไม่พอ หรือกระเป๋าเต็ม', doRepair: 'ซ่อม', full: 'ยังใช้ได้เต็ม', needIron: 'ต้องใช้แท่งเหล็ก', crackedLine: 'ของแตกแล้ว ลุงซ่อมให้ ใช้แท่งเหล็กแท่งเดียว',
    repairCost: 'ใช้แท่งเหล็ก {n}', refined: 'แปรรูปแล้ว ได้ {item} {n}', repaired: 'ซ่อมแล้ว ใช้ได้อีก {n} ครั้ง', nothingToFix: 'ไม่มีของต้องซ่อมจ้ะ', counting: 'กำลังนับ',
    tapGo: 'แตะเพื่อตี', more: 'อีกที!', winHead: 'สำเร็จ!', missHead: 'พลาดไปนิด', retry: 'ตีอีก', backShort: 'กลับ', refundLine: 'ได้{item}คืน {n}', usedLine: 'ใช้ไป {item} ×{n}' },
  en: { up: 'Upgrade', refine: 'Refine', repair: 'Repair', back: 'Back', forge: 'Forge!', numbers: 'Show numbers', luck: 'Luck ore', have: 'have {n}',
    bring: 'Bring Uncle a tool', reached: 'Already reached', top: 'Highest level reached', need: 'Need {n} more', cost: '{item} ×{n}', back1: 'Miss gives back {n}',
    free: 'Free wood upgrade', light: 'Light the hearth: 1 coal', noCoal: 'Needs 1 coal from the volcano', tapHint: 'Tap anywhere to strike',
    t1: 'One… nice and easy.', t2: 'Two… together now.', t3: 'Three! Let’s have a look.', win: 'Nice work! Uncle is proud.', safe: 'It’s all right. Your item is safe.',
    pity: 'Uncle remembers. Next time gets easier.', pityFull: 'Uncle remembers the trick.', changed: 'Things changed. Pick again.', again: 'Back to selection', used: 'Used', returned: 'Back',
    luckUsed: 'Luck ore', stillCracked: 'Still cracked: repair it next', hello: 'Let’s forge something', pickItem: 'Pick from your bag',
    atk: 'Attack', uses: 'Uses', dig: 'Dig', charge: 'Charge', chance: 'Final chance', base: 'Base', pityB: 'Uncle remembers', lukB: 'Luck', cap: 'Cap', close: 'Close',
    fuelCoal: 'Coal', fuelPlanks: 'Planks', all: 'All', doRefine: 'Refine', heat: 'Heat melts metal', cutTip: 'Uncle cuts flat faces into the diamond', stoneTip: 'Uncle squares the stone',
    gets: 'makes {n}', cant: 'Not enough, or the bag is full', doRepair: 'Repair', full: 'Fully repaired', needIron: 'Need an iron ingot', crackedLine: 'It’s cracked. One iron ingot fixes it.',
    repairCost: 'Iron ingot ×{n}', refined: 'Made {item} ×{n}', repaired: 'Repaired: {n} uses', nothingToFix: 'Nothing needs fixing', counting: 'Counting',
    tapGo: 'Tap to strike', more: 'Again!', winHead: 'Done!', missHead: 'Just missed', retry: 'Try again', backShort: 'Back', refundLine: 'Got back {item} ×{n}', usedLine: 'Used {item} ×{n}' }
};
const L = () => i18n.lang === 'en' ? 'en' : 'th';
const u = (k, v) => { let s = UI[L()][k] || k; for (const a in v || {}) s = s.replace('{' + a + '}', v[a]); return s; };
const nameOf = id => { const s = i18n.t(id); return s && s !== id ? s : id; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const CHIP = lv => `img/forge/chip-${LADDER[lv]}.png`;
const S = () => TUNING.upgrade.stage;
// drawn glyphs (no emoji): hammer head for the gauge, check, empty pouch, lock, info, back arrow
const HEAD = on => `<svg viewBox="0 0 40 32"><rect x="4" y="5" width="26" height="15" rx="4" fill="${on ? '#FFC94D' : '#53504A'}" stroke="${on ? '#3A1F08' : '#F5E6D3'}" stroke-width="2.6"/><rect x="15" y="20" width="6" height="10" rx="2" fill="${on ? '#B57A4E' : '#302D2B'}" stroke="${on ? '#3A1F08' : '#F5E6D3'}" stroke-width="2"/><path d="M8 9h8" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity="${on ? .7 : .2}"/></svg>`;
const G = {
  ok: '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="7" fill="#6BCB4F" stroke="#3A1F08" stroke-width="1.6"/><path d="m4.5 8.3 2.3 2.3 4.6-5" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  pouch: '<svg viewBox="0 0 16 16"><path d="M5 4h6l-1 2c3 1 4 4 3 6-1 2-9 2-10 0-1-2 0-5 3-6Z" fill="#F5E6D3" stroke="#3A1F08" stroke-width="1.5" stroke-linejoin="round"/><path d="M6 6h4" stroke="#3A1F08" stroke-width="1.4"/></svg>',
  lock: '<svg viewBox="0 0 16 16"><rect x="3" y="7" width="10" height="8" rx="2" fill="#9AA1AA" stroke="#3A1F08" stroke-width="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="#3A1F08" stroke-width="1.6"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 5 8 12l7 7" fill="none" stroke="#3A1F08" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  mallet: '<svg viewBox="0 0 40 40"><rect x="6" y="6" width="22" height="14" rx="4" fill="#9AA1AA" stroke="#3A1F08" stroke-width="2.6"/><rect x="15" y="20" width="6" height="16" rx="2.5" fill="#B57A4E" stroke="#3A1F08" stroke-width="2.4"/></svg>',
  star: '<svg viewBox="0 0 24 24"><path d="M12 2l3 6.6 7.2.8-5.4 4.8 1.6 7.1L12 17.6l-6.4 3.7 1.6-7.1L1.8 9.4 9 8.6Z" fill="#FFC94D" stroke="#3A1F08" stroke-width="1.8" stroke-linejoin="round"/></svg>'
};

// the free first forge is claimed once per player (profile id, or the device when profiles are off)
function tutorialProfile(){ const id = (profiles.active() || {}).id || 'solo', K = 'fc-forge-tut';
  return { get forgeTutorial(){ return !!(store.get(K, {}) || {})[id]; }, set forgeTutorial(v){ const m = store.get(K, {}) || {}; m[id] = !!v; store.set(K, m); } }; }

export class Forge {
  constructor(game){
    this.g = game; this.tab = 'up'; this.flow = null; this.rId = 'cut_stone'; this.fuel = 'coal'; this.batch = 1; this.ri = -1; this.showNums = false; this.busy = false;
    if (!document.querySelector('link[href$="forge.css"]')){ const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('../../css/forge.css', import.meta.url).href; document.head.appendChild(l); }
    const el = this.el = document.createElement('div'); el.id = 'forgeP'; el.setAttribute('role', 'dialog');
    el.innerHTML = `<div class="fs"><div class="tabs"></div><p class="status"></p><button class="back" aria-label="back">${G.back}</button><div class="body"></div><div class="stage"></div></div>`;
    el.querySelector('.back').onclick = e => { e.stopPropagation(); this.back(); };
    this.fit = () => { const k = Math.min(innerWidth / 844, innerHeight / 390); el.querySelector('.fs').style.transform = `translate(-50%,-50%) scale(${k})`; };
    addEventListener('resize', this.fit); document.body.appendChild(el);
    this.keys = e => { if (!this.isOpen) return; if (e.key === 'Escape'){ e.preventDefault(); this.back(); } else if ((e.key === ' ' || e.key === 'Enter') && this.flow && this.flow.stage === 'stage' && !e.repeat){ e.preventDefault(); this.strike(); } };
    addEventListener('keydown', this.keys);
  }
  get inv(){ return this.g.inv; }
  luk(){ try { return playerStats().luk || 0; } catch (e){ return 0; } }
  open(tab = 'up'){
    this.isOpen = true; this.tab = tab; this.showNums = false; this.el.classList.add('on'); this.fit();
    this.flow = new ForgeFlow(this.inv, { profile: tutorialProfile(), luk: this.luk() });
    const held = this.inv.sel, list = this.flow.items(); this.flow.select(list.includes(held) ? held : list.length ? list[0] : -1);
    this.ri = this.repairList()[0] ?? -1; this.say(this.flow.free() ? 'light' : 'hello'); this.draw();
    this.g.track && this.g.track('forge_open', { tab });
  }
  close(){ this.isOpen = false; this.el.classList.remove('on'); if (this.sb) this.sb.stop(); this.el.querySelector('.stage').innerHTML = ''; this.el.classList.remove('staging'); }
  // Back closes the numbers panel first, then leaves the stage (nothing spent before tap 3), then the forge
  back(){ if (this.showNums){ this.showNums = false; return this.draw(); }
    const f = this.flow; if (f && f.stage === 'stage'){ f.cancel(); return this.draw(); }
    if (f && f.stage === 'result'){ f.again(); return this.draw(); }
    this.close(); }
  say(k, v){ this.line = u(k, v); const s = this.el.querySelector('.status'); if (s) s.textContent = this.line; }
  snd(id){ this.g.sound && this.g.sound.play(id); }
  saved(){ this.g.saveSoon && this.g.saveSoon(); }
  draw(){
    const f = this.flow, staging = f && f.stage !== 'pick' && this.tab === 'up';
    this.el.classList.toggle('staging', !!staging);
    this.el.querySelector('.tabs').innerHTML = ['up', 'refine', 'repair'].map(t => `<button class="tab${t === this.tab ? ' on' : ''}" data-t="${t}">${u(t)}</button>`).join('');
    this.el.querySelectorAll('.tab').forEach(b => b.onclick = () => { if (this.flow && this.flow.stage === 'stage') return; this.tab = b.dataset.t; this.showNums = false; this.draw(); });
    this.el.querySelector('.status').textContent = this.line || '';
    const body = this.el.querySelector('.body');
    if (staging) return this.drawStage();
    if (this.sb) this.sb.stop(); this.el.querySelector('.stage').innerHTML = '';
    body.innerHTML = this.tab === 'up' ? this.htmlUp() : this.tab === 'refine' ? this.htmlRefine() : this.htmlRepair();
    this.wire(body);
  }
  // ---------- upgrade ----------
  bagHtml(list, sel, extra = () => ''){
    return `<div class="bag"><div class="grid">${list.map(i => { const s = this.inv.slots[i]; return `<button class="tile${i === sel ? ' on' : ''}${isCracked(s) ? ' crk' : ''}" data-i="${i}">${slotIcon(s)}${extra(s)}</button>`; }).join('')}</div>${list.length ? '' : `<p class="empty">${u('bring')}</p>`}</div>`;
  }
  benefit(id, a, b){ const A = itemAt(id, a), B = itemAt(id, b), w = [], x = v => L() === 'th' ? v + ' เท่า' : '×' + v;
    if (A.melee && B.melee && A.melee.dmg !== B.melee.dmg) w.push(`${u('atk')} ${A.melee.dmg} → <b>${B.melee.dmg}</b>`);
    if (A.dig !== undefined && B.dig !== undefined && A.dig !== B.dig) w.push(`${u('dig')} ${x(A.dig)} → <b>${x(B.dig)}</b>`);
    if (A.dur !== B.dur) w.push(`${u('uses')} ${A.dur} → <b>${B.dur}</b>`);
    if ((B.chargeMax | 0) > (A.chargeMax | 0)) w.push(`${u('charge')} ${A.chargeMax | 0} → <b>${B.chargeMax}</b>`);
    return w.join(' · '); }
  htmlUp(){
    const f = this.flow, list = f.items(), s = this.inv.slots[f.i], q = f.quote;
    let mid = '', right = '';
    if (s){
      const from = levelOf(s), top = from >= MAX_LV, free = f.free() && f.target === 1;
      const shown = top ? from : f.target, vis = visualId(s.id, shown);
      mid = `<div class="anvil"><span class="pv now">${iconOf(visualId(s.id, from))}</span>${!top && shown !== from ? `<i class="arr"><svg viewBox="0 0 120 40"><path d="M8 20h86" stroke="#FFF8EC" stroke-width="12" stroke-linecap="round" stroke-dasharray="2 18"/><path d="M88 6l22 14-22 14Z" fill="#FFC94D" stroke="#3A1F08" stroke-width="4" stroke-linejoin="round"/></svg></i><span class="pv next">${iconOf(vis)}</span>` : ''}</div>
        <div class="name plaque"><b>${esc(nameOf(s.id))}</b> <span class="lvs">${lvBadge(from) || '<i class="lv0">Lv0</i>'}${top ? '' : ` → ${lvBadge(f.target)}`}</span></div>
        <div class="ben paper">${top ? u('top') : this.benefit(s.id, from, f.target)}${isCracked(s) ? `<br><em>${u('stillCracked')}</em>` : ''}</div>
        <div class="tray">${[1, 2, 3, 4, 5, 6, 7].map(t => { const low = t <= from, qq = low ? null : quote(this.inv, f.i, t, { luk: f.luk }), okk = free ? t === 1 : qq && qq.ok;
          return `<button class="chip${t === f.target && !top ? ' on' : ''}${low ? ' low' : okk ? ' ok' : ' short'}" data-t="${t}" aria-label="Lv${t}"><img src="${CHIP(t)}" alt=""><b class="tb">${t}</b><i class="st">${low ? G.lock : okk ? G.ok : G.pouch}</i></button>`; }).join('')}</div>`;
      const gg = q && q.chance !== undefined && !top ? gauge(q.chance) : null;
      const gaugeH = gg ? `<div class="gauge plaque tone-${gg.tone}"><span class="heads">${[0, 1, 2, 3].map(k => HEAD(k < gg.heads)).join('')}</span><b>${gg[L()]}</b></div>` : `<div class="gauge plaque off"><span class="heads">${[0, 1, 2, 3].map(() => HEAD(false)).join('')}</span></div>`;
      const luckN = this.inv.count('ore_lucky_kernel'), luckOn = !top && !free && luckN > 0;
      const luckH = `<button class="luck${f.luck ? ' on' : ''}${luckOn ? '' : ' off'}" aria-label="${u('luck')}">${f.luck ? `<img src="img/forge/chip-lucky.png" alt="">` : '<i class="dash"></i>'}</button><div class="luckL"><b>${u('luck')}</b><small>${u('have', { n: luckN })}</small></div>`;
      let costH, can = false;
      if (top) costH = u('top');
      else if (q && q.reason === 'low') costH = u('reached');
      else if (free){ costH = q.ok ? `<b>${u('free')}</b><br>${u('light')}` : `<b>${u('free')}</b><br><em>${u('noCoal')}</em>`; can = q.ok; }
      else if (q){ const it = `<span class="mi">${iconOf(q.cost.id)}</span>${esc(nameOf(q.cost.id))}`;
        costH = `${u('cost', { item: it, n: q.cost.n })} <small>(${u('have', { n: q.have })})</small>` + (q.need ? `<br><em>${u('need', { n: q.need })}</em>` : q.chance < 100 && q.refund ? `<br><small>${u('back1', { n: q.refund })}</small>` : ''); can = q.ok; }
      right = gaugeH + luckH + `<div class="cost paper">${costH}</div><button class="nums">${u('numbers')}</button><button class="go${can ? '' : ' off'}"${can ? '' : ' disabled'}>${G.mallet}<span>${free ? u('free') : u('forge')}</span></button>`;
    } else right = `<div class="cost paper">${u('bring')}</div>`;
    return this.bagHtml(list, f.i) + `<div class="mid">${mid}</div><div class="right">${right}</div>` + (this.showNums && q ? this.numsHtml(q) : '');
  }
  numsHtml(q){ const C = TUNING.upgrade.chance, base = C.basePct[q.target - 1], luckB = (q.luckOre | 0) * TUNING.upgrade.luckOre.bonusPp, lukB = Math.min(q.luk || 0, TUNING.gear.lukCap) * C.lukBonusPp, pityB = Math.min((q.fails | 0) * C.pityStepPp, C.pityCapPp);
    const r = (a, b) => `<tr><td>${a}</td><td>${b}</td></tr>`;
    return `<div class="numsP paper"><button class="x" aria-label="${u('close')}">${G.back}</button><table>${r(u('base'), base + '%')}${r(u('luck'), '+' + luckB + '%')}${r(u('lukB'), '+' + lukB + '%')}${r(u('pityB'), '+' + pityB + '%' + ((q.fails | 0) >= C.hardPityFails ? ' → 100%' : ''))}${r(u('cap'), C.capPct[q.target - 1] + '%')}<tr class="tot"><td>${u('chance')}</td><td>${q.chance}%</td></tr></table></div>`; }
  // ---------- refine ----------
  htmlRefine(){
    const id = this.rId, metal = needsFuel(id); if (metal && refineMax(this.inv, id, this.fuel) === 0 && refineMax(this.inv, id, this.fuel === 'coal' ? 'planks' : 'coal') > 0) this.fuel = this.fuel === 'coal' ? 'planks' : 'coal';
    const need = refineNeed(id, this.fuel), max = refineMax(this.inv, id, this.fuel), k = this.batch === 'all' ? max : Math.min(this.batch, max), per = id === 'cut_stone' ? TUNING.upgrade.refine.cutStone.out : id === 'cut_diamond' ? TUNING.upgrade.refine.cutDiamond.out : TUNING.upgrade.refine.ingot.out;
    const list = `<div class="bag rlist">${REFINE_IDS.map(r => `<button class="rrow${r === id ? ' on' : ''}" data-r="${r}"><span class="mi">${iconOf(r)}</span><span>${esc(nameOf(r))}</span><b>${this.inv.count(r)}</b></button>`).join('')}</div>`;
    const ins = Object.entries(need).map(([i, n]) => `<span class="fing ${this.inv.count(i) >= n ? 'have' : 'miss'}"><span class="mi">${iconOf(i)}</span><b>${n}</b><small>${esc(nameOf(i))} · ${u('have', { n: this.inv.count(i) })}</small></span>`).join('<i class="plus">+</i>');
    const tip = id === 'cut_diamond' ? u('cutTip') : id === 'cut_stone' ? u('stoneTip') : u('heat');
    const mid = `<div class="frec paper">${ins}<i class="arrow">→</i><span class="fing out"><span class="mi">${iconOf(id)}</span><b>${per}</b><small>${esc(nameOf(id))}</small></span></div><p class="tip plaque">${tip}</p>`;
    const fuels = metal ? `<button class="fuel${this.fuel === 'coal' ? ' on' : ''}" data-f="coal"><span class="mi">${iconOf('coal_ore')}</span>${u('fuelCoal')}</button><button class="fuel f2${this.fuel === 'planks' ? ' on' : ''}" data-f="planks"><span class="mi">${iconOf('planks')}</span>${u('fuelPlanks')}</button>` : '';
    const right = `<div class="sum plaque"><span class="mi">${iconOf(id)}</span><b>${u('gets', { n: k * per })}</b></div>${fuels}<div class="batches">${[1, 5, 'all'].map(b => `<button class="bt${this.batch === b ? ' on' : ''}" data-b="${b}">${b === 'all' ? u('all') : '×' + b}</button>`).join('')}</div>${k ? '' : `<div class="cost paper"><em>${u('cant')}</em></div>`}<button class="go${k ? '' : ' off'}"${k ? '' : ' disabled'}>${G.mallet}<span>${u('doRefine')}</span></button>`;
    return list + `<div class="mid">${mid}</div><div class="right">${right}</div>`;
  }
  // ---------- repair ----------
  repairList(){ return this.inv.slots.map((s, i) => ({ s, i })).filter(({ s }) => s && LEVELLED.has(s.id) && s.d !== undefined && s.d < durAt(s.id, levelOf(s))).sort((a, b) => isCracked(b.s) - isCracked(a.s)).map(x => x.i); }
  htmlRepair(){
    const list = this.repairList(); if (!list.includes(this.ri)) this.ri = list[0] ?? -1; const s = this.inv.slots[this.ri];
    if (!s) return `<div class="bag"><p class="empty">${u('nothingToFix')}</p></div><div class="mid"></div><div class="right"></div>`;
    const q = repairQuote(this.inv, this.ri), pc = v => Math.round(v / q.max * 100);
    const mid = `<div class="anvil"><span class="pv now">${slotIcon(s)}</span></div><div class="name plaque"><b>${esc(nameOf(s.id))}</b> <span class="lvs">${lvBadge(levelOf(s)) || '<i class="lv0">Lv0</i>'}</span></div>
      <div class="usebar paper"><i style="width:${pc(q.after)}%" class="after"></i><i style="width:${pc(q.d)}%" class="now"></i><b>${q.d} → ${q.after} / ${q.max}</b></div>`;
    const why = q.ok ? u('repairCost', { n: q.cost.n }) + ` <small>(${u('have', { n: this.inv.count('ingot_iron') })})</small>` : q.reason === 'full' ? u('full') : `<em>${u('needIron')}</em>`;
    const right = `<div class="sum plaque"><b>${u('uses')} ${q.d} → ${q.after}</b></div><div class="cost paper">${q.cracked ? u('crackedLine') + '<br>' : ''}${why}</div><button class="go${q.ok ? '' : ' off'}"${q.ok ? '' : ' disabled'}>${G.mallet}<span>${u('doRepair')}</span></button>`;
    return this.bagHtml(list, this.ri) + `<div class="mid">${mid}</div><div class="right">${right}</div>`;
  }
  wire(body){
    const f = this.flow, $ = q => body.querySelector(q), all = q => body.querySelectorAll(q);
    if (this.tab === 'up'){
      all('.tile').forEach(b => b.onclick = () => { f.select(+b.dataset.i); this.showNums = false; this.say(f.free() ? 'light' : 'hello'); this.snd('pop'); this.draw(); });
      all('.chip').forEach(b => b.onclick = () => { const t = +b.dataset.t; f.pickTarget(t); const q = f.quote; this.say(q && q.reason === 'low' ? 'reached' : 'hello'); this.draw(); });
      const lk = $('.luck'); if (lk) lk.onclick = () => { if (lk.classList.contains('off')) return this.snd('no'); f.setLuck(f.luck ? 0 : 1); this.snd('pop'); this.draw(); };
      const nb = $('.nums'); if (nb) nb.onclick = () => { this.showNums = !this.showNums; this.draw(); };
      const x = $('.numsP .x'); if (x) x.onclick = () => { this.showNums = false; this.draw(); };
      const go = $('.go'); if (go) go.onclick = () => { if (!f.start()) return this.snd('no'); if (f.quote.tutorial) this.snd('hearth'); this.say('tapHint'); this.showNums = false; this.draw(); };
    } else if (this.tab === 'refine'){
      all('.rrow').forEach(b => b.onclick = () => { this.rId = b.dataset.r; this.draw(); });
      all('.fuel').forEach(b => b.onclick = () => { this.fuel = b.dataset.f; this.draw(); });
      all('.bt').forEach(b => b.onclick = () => { this.batch = b.dataset.b === 'all' ? 'all' : +b.dataset.b; this.draw(); });
      const go = $('.go'); if (go) go.onclick = () => { const n = refine(this.inv, this.rId, this.fuel, this.batch); if (!n) return this.snd('no'); const per = this.rId === 'cut_stone' ? TUNING.upgrade.refine.cutStone.out : this.rId === 'cut_diamond' ? TUNING.upgrade.refine.cutDiamond.out : TUNING.upgrade.refine.ingot.out;
        this.snd('forge_clang_mid'); this.say('refined', { item: nameOf(this.rId), n: n * per }); this.saved(); this.draw(); };
    } else {
      all('.tile').forEach(b => b.onclick = () => { this.ri = +b.dataset.i; this.draw(); });
      const go = $('.go'); if (go) go.onclick = () => { if (!repair(this.inv, this.ri)) return this.snd('no'); this.snd('forge_clang_ring'); this.say('repaired', { n: this.inv.slots[this.ri].d }); this.saved(); this.draw(); };
    }
  }
  // ---------- the anvil stage: three taps, Option 2 over-the-shoulder (stage-ad/STAGE-AD.md) ----------
  // 3D Uncle Buffy on the left (engine/ui/forge-buffy.js), the workpiece on the painted anvil, a slim oak rail on the right.
  buffy(){ const st = this.el.querySelector('.stage'); let cv = st.querySelector('canvas.buffy');
    if (!this.sb){ this.sbCv = document.createElement('canvas'); this.sbCv.className = 'buffy'; this.sb = new StageBuffy(this.sbCv); }
    if (!cv){ st.prepend(this.sbCv); this.sb.start(); } return this.sb; }
  lvName(id, lv){ const n = nameOf(id), m = LV[L()][lv]; return L() === 'th' ? n + m : m + ' ' + n; }
  drawStage(){
    const f = this.flow, st = this.el.querySelector('.stage'), s = this.inv.slots[f.i], q = f.quote || {}, body = this.el.querySelector('.body');
    body.innerHTML = ''; st.className = 'stage'; this.lock = 0;
    const from = levelOf(s), target = f.target;
    const base = iconOf(visualId(s.id, f.stage === 'result' && f.result.success ? f.result.lv : q.from ?? from)), next = iconOf(visualId(s.id, target));
    st.innerHTML = `<i class="anvil3"></i><div class="piece"><span class="pv now">${base}</span><span class="pv paint">${next}</span><span class="sparks"></span></div>
      <div class="rail"><div class="tap"><div class="head"><span class="tile">${matBg(target)}${next}${lvBadge(target)}</span><p class="iname"></p></div>
        <div class="pips"><span class="pp"></span><b class="cnt"></b></div><p class="say"></p><p class="go btnimg sun"><span>${u('tapGo')}</span></p></div>
        <div class="out"><h3 class="oh"></h3><p class="o1"></p><p class="o2"></p><p class="say osay"></p><div class="obtn"></div></div></div>`;
    this.buffy().idle(); this.sb.onAnvil = this.sb.onFit = () => this.placePiece(); this.placePiece();
    { const pc = st.querySelector('.piece'); if (pc && f.stage === 'stage' && !matchMedia('(prefers-reduced-motion: reduce)').matches){ pc.style.setProperty('--ems', S().enterMs + 'ms'); pc.classList.add('enter'); setTimeout(() => pc.classList.remove('enter'), S().enterMs + 40); setTimeout(() => this.isOpen && this.snd('forge_clang_low'), S().enterMs * .7); } }   // the item flies onto the anvil
    st.onclick = e => { if (e.target.closest('.obtn')) return; this.strike(); };
    st.querySelector('.iname').innerHTML = `${esc(this.lvName(s.id, from))}<i>→</i><b>${esc(this.lvName(s.id, target))}</b>`;
    if (f.stage === 'result') return this.showResult(true);
    this.paint(f.taps, false); this.pips(f.taps);
    st.querySelector('.say').textContent = f.taps ? u('more') : (q.tutorial ? u('free') : u('hello'));
  }
  // lay the workpiece on the 3D anvil's top (projected from the 3D scene); the painted anvil layer stays only as a fallback
  placePiece(){ const st = this.el.querySelector('.stage'), pc = st && st.querySelector('.piece'); if (!pc || !this.sb) return;
    const p = this.sb.anvilTopPx(); if (!p.ok) return; const a = TUNING.upgrade.stage.buffy.anvil || {};
    st.classList.add('a3d'); pc.style.left = Math.round(this.sbCv.offsetLeft + p.x - pc.offsetWidth / 2) + 'px'; pc.style.top = Math.round(p.y - pc.offsetHeight + (a.pieceDy ?? 18)) + 'px'; }
  pips(n){ const st = this.el.querySelector('.stage'), N = TUNING.upgrade.taps; if (!st) return;
    st.querySelector('.pp').innerHTML = Array.from({ length: N }, (_, k) => `<i class="${k < n ? 'on' : ''}"></i>`).join(''); st.querySelector('.cnt').textContent = `${n}/${N}`; }
  paint(k, anim){ const p = this.el.querySelector('.stage .paint'); if (!p) return; const frac = Math.min(1, k / TUNING.upgrade.taps);
    p.style.transition = anim ? `clip-path ${S().impactMs + 120}ms ease-out` : 'none'; p.style.clipPath = `inset(0 ${(1 - frac) * 100}% 0 0)`; }
  strike(){
    const f = this.flow; if (!f || f.stage !== 'stage' || performance.now() < (this.lock || 0)) return;   // one tap per beat: wind-up, contact and recovery ignore taps
    const r = f.tap(); if (!r) return; const st = this.el.querySelector('.stage'), beat = r.beat, k = Math.min(2, beat - 1), Bf = S().buffy;
    const piece = st.querySelector('.piece'), reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.lock = performance.now() + (reduce ? 0 : Bf.windupMs[k] + Bf.hitStopMs[k] + Bf.recoverMs);
    const contact = () => { if (!this.isOpen) return; this.snd(['forge_clang_low', 'forge_clang_mid', 'forge_clang_ring'][k]);
      if (!reduce){ piece.classList.remove('hit'); void piece.offsetWidth; piece.classList.add('hit'); this.sparks(S().sparks[k] || 4); }
      this.paint(beat, !reduce); this.pips(beat); st.querySelector('.say').textContent = beat < TUNING.upgrade.taps ? u('more') : u('t3'); };
    if (reduce) contact(); else this.buffy().strike(beat, contact);
    if (r.result){
      if (!r.result.ok){ this.say('changed'); return this.draw(); }
      this.saved(); this.g.track && this.g.track('forge', { id: this.inv.slots[f.i].id, to: f.target, ok: r.result.success });
      setTimeout(() => this.isOpen && f.stage === 'result' && this.showResult(false), reduce ? 0 : Bf.windupMs[k] + Bf.hitStopMs[k] + S().beatMs[2]);
    }
  }
  sparks(n){ const box = this.el.querySelector('.stage .sparks'); if (!box) return; box.innerHTML = '<b class="fl"></b><b class="rg"></b>'; const ms = S().sparkFadeMs;
    for (let i = 0; i < n; i++){ const e = document.createElement('i'), a = -90 + (i / (n - 1 || 1) - .5) * 170 + (Math.random() - .5) * 14;   // fan up and out over the anvil face
      e.style.setProperty('--r', a + 'deg'); e.style.setProperty('--d', (70 + Math.random() * 60) + 'px'); e.style.setProperty('--len', (22 + Math.random() * 18) + 'px');
      e.style.animationDuration = ms * (.8 + Math.random() * .5) + 'ms'; box.appendChild(e); }
    for (let i = 0; i < Math.ceil(n / 2); i++){ const e = document.createElement('i'); e.className = 'em'; const sx = (Math.random() - .5) * 120;   // embers drop off the anvil
      e.style.setProperty('--dx', sx + 'px'); e.style.setProperty('--dy', (40 + Math.random() * 50) + 'px'); e.style.animationDuration = ms * 2.2 + 'ms'; box.appendChild(e); } }
  showResult(instant){
    const f = this.flow, r = f.result, st = this.el.querySelector('.stage'), q = f.quote, s = this.inv.slots[f.i]; if (!st || !r) return;
    st.classList.add('done'); st.classList.toggle('win', r.success); st.classList.toggle('miss', !r.success);
    const piece = st.querySelector('.piece'), paint = st.querySelector('.paint'), $ = c => st.querySelector(c), target = f.target, from = r.success ? target - 0 : levelOf(s);
    const back = `<button class="btnimg cream b-back"><span>${u('backShort')}</span></button>`;
    if (r.success){
      this.buffy().win();
      $('.pv.now').innerHTML = iconOf(visualId(s.id, levelOf(s))); paint.style.display = 'none';
      if (!instant){ piece.style.setProperty('--hop', -S().hopPx + 'px'); piece.style.setProperty('--ms', S().successMs + 'ms'); piece.classList.add('launch'); this.snd('star'); }
      piece.insertAdjacentHTML('beforeend', `<span class="hstar">${lvBadge(levelOf(s))}</span>`);
      const stars = document.createElement('span'); stars.className = 'stars'; for (let i = 0; i < S().stars; i++){ const e = document.createElement('i'); e.innerHTML = G.star; e.style.setProperty('--a', (i / S().stars * 360) + 'deg'); stars.appendChild(e); } piece.appendChild(stars);
      $('.oh').textContent = u('winHead');
      $('.o1').innerHTML = `${esc(this.lvName(s.id, q.from ?? levelOf(s) - 1))}<i>→</i><b>${esc(this.lvName(s.id, levelOf(s)))}</b>`;
      $('.o2').textContent = u('usedLine', { item: nameOf(q.cost.id), n: q.tutorial ? 1 : q.cost.n }) + (r.spentLuck ? ` · ${u('luckUsed')} ×${r.spentLuck}` : '');
      $('.osay').textContent = isCracked(s) ? u('stillCracked') : u('win');
      $('.obtn').innerHTML = `<button class="btnimg sun b-again wide"><span>${u('again')}</span></button>`;
    } else {
      this.buffy().miss();
      paint.style.transition = `clip-path ${S().failRecedeMs}ms ease-in, opacity ${S().failRecedeMs}ms`; paint.style.clipPath = 'inset(0 100% 0 0)'; paint.style.opacity = '0';
      if (!instant) this.snd('forge_miss');
      const fails = (s.pity && s.pity[target]) | 0, C = TUNING.upgrade.chance, grew = fails * C.pityStepPp <= C.pityCapPp;
      $('.oh').textContent = u('missHead');
      $('.o1').textContent = r.refunded ? u('refundLine', { item: nameOf(q.cost.id), n: r.refunded }) : u('safe');
      $('.o2').style.display = 'none'; $('.osay').textContent = u(grew ? 'pity' : 'pityFull');
      const nq = quote(this.inv, f.i, target, { luk: f.luk }), can = !!(nq && nq.ok);
      $('.obtn').innerHTML = back + (can ? `<button class="btnimg sun b-retry"><span>${u('retry')}</span></button>` : '');
    }
    const ag = $('.b-again'), bk = $('.b-back'), rt = $('.b-retry');
    if (ag) ag.onclick = e => { e.stopPropagation(); f.again(); this.say('hello'); this.draw(); };
    if (bk) bk.onclick = e => { e.stopPropagation(); f.again(); this.say('hello'); this.draw(); };
    if (rt) rt.onclick = e => { e.stopPropagation(); f.again(); f.pickTarget(target); if (!f.start()){ this.snd('no'); return this.draw(); } this.draw(); };
  }
}

let one = null;
export const openForge = (game, tab = 'up') => { if (!one || one.g !== game) one = new Forge(game); one.open(tab); return one; };
export const closeForge = () => one && one.close();
export const forgeOpen = () => !!(one && one.isOpen);
