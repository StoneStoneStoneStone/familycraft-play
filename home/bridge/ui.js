// Bridge page HUD: material tray, budget, lever (band a: bell), goggles, hint, band chip, back, job card, pass card.
// No game rules and no three.js: the page wires callbacks to the controller (game.js) and the stage (scene.js).
// createUI(root, { band, lang, job, jobNo, daily, soon, icons, muted, onPick, onLever, onGoggles, onHint, onMute, onBand, onBack, onNext, onStart, onSay })
//   -> { setTray(tray, left), say(lineId), showResult(msg, { next, paid }), setLever(enabled), setGoggles(on), toast(key), toastRect(),
//        pulseTile(material|null), safeRect(), selected }
// Modal cards (job intro, pass card) carry an empty `.bslot` beside them where Uncle Beaver's card (beaver.js) stands.
// Drawn icons only (inline SVG), no emoji. Labels are 16 css px or more. Thai and English.
import { addStyle as addChipStyle, BAND_LABEL } from '/engine/rooms/quest/band-chip.js';

const WORDS = {
  th: { job: 'งานที่', daily: 'งานประจำวัน', gap: 'กว้าง', cells: 'ช่อง', budget: 'งบ', coins: 'เหรียญ', start: 'เริ่มสร้าง', balls: 'ลูกที่จะกลิ้ง',
    straw: 'ฟาง', wood: 'ไม้', stone: 'หิน', rope: 'เชือก', iron: 'เหล็ก', lever: 'ทดสอบ', bell: 'ตีระฆัง', goggles: 'แว่นแรง', hint: 'คำใบ้',
    next: 'งานต่อไป', island: 'กลับเกาะ', pass: 'ผ่านแล้ว!', wage: 'ค่าแรง', welldone: 'เก่งมาก!', mute: 'ปิดเสียงลุงบีเวอร์', back: 'กลับ', nomoney: 'เหรียญไม่พอ ลองของที่ถูกกว่า',
    soon: 'เร็ว ๆ นี้', soonMsg: 'อายุ 10–12 เร็ว ๆ นี้', chip: 'เลือกช่วงอายุ', age: 'อายุ', left: 'เหลือ', turn: 'หมุนจอเป็นแนวนอน', turnSub: 'เกมนี้เล่นแนวนอน จะเห็นสะพานได้กว้างกว่า',
    ball_beach: 'บอลชายหาด', ball_marble: 'ลูกแก้ว', ball_wood: 'ลูกไม้', ball_stone: 'ลูกหิน', ball_iron: 'ลูกเหล็ก', ghostOnly: 'วางตรงช่องใส ๆ นะ' },
  en: { job: 'Job', daily: 'Daily job', gap: 'Gap', cells: 'cells', budget: 'Budget', coins: 'coins', start: 'Start building', balls: 'Balls',
    straw: 'Straw', wood: 'Wood', stone: 'Stone', rope: 'Rope', iron: 'Iron', lever: 'Test', bell: 'Ring', goggles: 'Goggles', hint: 'Hint',
    next: 'Next job', island: 'Back to island', pass: 'It held!', wage: 'Pay', welldone: 'Well done!', mute: 'Mute Uncle Beaver', back: 'Back', nomoney: 'Not enough coins. Try cheaper parts',
    soon: 'soon', soonMsg: 'Ages 10–12 coming soon', chip: 'Choose age band', age: 'age', left: 'left', turn: 'Turn your phone sideways', turnSub: 'This game plays in landscape so you can see the whole bridge',
    ball_beach: 'Beach ball', ball_marble: 'Marble', ball_wood: 'Wooden ball', ball_stone: 'Stone ball', ball_iron: 'Iron ball', ghostOnly: 'Put it on a see-through cell' },
};

// ---- drawn icons ----
const svg = (body, vb = '0 0 48 48') => `<svg viewBox="${vb}" aria-hidden="true">${body}</svg>`;
const ICON = {
  back: svg('<path d="M29 10L15 24l14 14" fill="none" stroke="#3A1F08" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>'),
  next: svg('<path d="M19 10l14 14-14 14" fill="none" stroke="#3A1F08" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>'),
  play: svg('<path d="M17 11l20 13-20 13z" fill="#FFF8EC" stroke="#3A1F08" stroke-width="3.5" stroke-linejoin="round"/>'),
  coin: svg('<circle cx="24" cy="24" r="18" fill="#FFC94D" stroke="#B8741A" stroke-width="3.5"/><circle cx="24" cy="24" r="11" fill="none" stroke="#E5A92E" stroke-width="3"/><path d="M20 19h8M20 29h8" stroke="#B8741A" stroke-width="3" stroke-linecap="round"/>'),
  island: svg('<path d="M4 36c6-5 14-7 20-7s14 2 20 7z" fill="#F5D67F" stroke="#3A1F08" stroke-width="3" stroke-linejoin="round"/><path d="M15 31V20l9-8 9 8v11" fill="#FFF8EC" stroke="#3A1F08" stroke-width="3" stroke-linejoin="round"/><path d="M12 21l12-11 12 11" fill="none" stroke="#E5484D" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><rect x="21" y="23" width="6" height="8" rx="1.5" fill="#B57A4E"/>'),
  goggles: svg('<path d="M4 22h40" stroke="#5A3414" stroke-width="4" stroke-linecap="round"/><circle cx="15" cy="25" r="9" fill="#A8DB8C" stroke="#3A1F08" stroke-width="3.5"/><circle cx="33" cy="25" r="9" fill="#FFC94D" stroke="#3A1F08" stroke-width="3.5"/><path d="M22 25h4" stroke="#3A1F08" stroke-width="3.5"/><path d="M11 22a5 5 0 0 1 5-3M29 22a5 5 0 0 1 5-3" stroke="#fff" stroke-width="2.5" fill="none" stroke-linecap="round"/>'),
  hint: svg('<path d="M24 6a12 12 0 0 0-7 22c1.5 1 2 2.5 2 4v2h10v-2c0-1.5.5-3 2-4A12 12 0 0 0 24 6z" fill="#FFC94D" stroke="#3A1F08" stroke-width="3.5" stroke-linejoin="round"/><rect x="19" y="36" width="10" height="5" rx="2" fill="#A9B0B8" stroke="#3A1F08" stroke-width="3"/><path d="M19 14a7 7 0 0 1 5-3" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/>'),
  star: (on) => svg(`<path d="M24 4l6 13 14 1.5-10.5 9.5 3 14L24 35l-12.5 7 3-14L4 18.5 18 17z" fill="${on ? '#FFC94D' : '#E9DCC6'}" stroke="${on ? '#B8741A' : '#B9A88E'}" stroke-width="3.5" stroke-linejoin="round"/>${on ? '<path d="M17 17l4-1" stroke="#fff" stroke-width="3" stroke-linecap="round"/>' : ''}`),
  lever: svg('<rect x="8" y="46" width="48" height="14" rx="6" fill="#B57A4E" stroke="#3A1F08" stroke-width="3.5"/><g class="stick"><path d="M32 50L44 14" stroke="#5A3414" stroke-width="7" stroke-linecap="round"/><circle cx="45" cy="12" r="8" fill="#E5484D" stroke="#3A1F08" stroke-width="3.5"/><circle cx="42.5" cy="9.5" r="2.5" fill="#fff"/></g><circle cx="32" cy="50" r="5" fill="#7A4A22" stroke="#3A1F08" stroke-width="3"/>', '0 0 64 64'),
  sound: svg('<path d="M8 19h7l10-8v26l-10-8H8z" fill="#FFC94D" stroke="#3A1F08" stroke-width="3.5" stroke-linejoin="round"/><path d="M31 17a10 10 0 0 1 0 14M36 12a17 17 0 0 1 0 24" fill="none" stroke="#3A1F08" stroke-width="3.5" stroke-linecap="round"/>'),
  soundOff: svg('<path d="M8 19h7l10-8v26l-10-8H8z" fill="#E9DCC6" stroke="#3A1F08" stroke-width="3.5" stroke-linejoin="round"/><path d="M31 18l11 12M42 18L31 30" stroke="#E5484D" stroke-width="4.5" stroke-linecap="round"/>'),
  bell: svg('<g class="stick"><path d="M32 8c-11 0-16 9-16 20v9l-6 8h44l-6-8v-9c0-11-5-20-16-20z" fill="#FFC94D" stroke="#3A1F08" stroke-width="3.5" stroke-linejoin="round"/><circle cx="32" cy="6" r="4" fill="#E5A92E" stroke="#3A1F08" stroke-width="3"/><circle cx="32" cy="52" r="6" fill="#B8741A" stroke="#3A1F08" stroke-width="3"/><path d="M22 20c1-4 4-6 7-7" stroke="#fff" stroke-width="3.5" fill="none" stroke-linecap="round"/></g>', '0 0 64 64'),
};
function ballIcon(name, size = 40) {
  const b = { beach: '<circle cx="24" cy="24" r="19" fill="#FFF8EC"/><path d="M24 5a19 19 0 0 1 0 38" fill="none"/><path d="M24 5C14 12 14 36 24 43C17 36 10 30 5.5 24C10 17 17 10 24 5z" fill="#E5484D"/><path d="M24 5c10 7 10 31 0 38c7-7 14-13 18.5-19C38 17 31 10 24 5z" fill="#4A9BD8"/><circle cx="24" cy="24" r="4" fill="#FFC94D"/>',
    marble: '<circle cx="24" cy="24" r="10" fill="#7FD3F5"/><path d="M16 26c4-6 10 2 16-4" stroke="#2FB39E" stroke-width="3" fill="none"/><circle cx="20" cy="20" r="2.5" fill="#fff"/>',
    wood: '<circle cx="24" cy="24" r="15" fill="#C98A4A"/><path d="M11 19h26M10 26h28M12 32h24" stroke="#9A6436" stroke-width="2.5"/>',
    stone: '<circle cx="24" cy="24" r="15" fill="#A9B0B8"/><path d="M16 18h4M28 27h5M19 31h4M27 15h3" stroke="#7E8690" stroke-width="3" stroke-linecap="round"/>',
    iron: '<circle cx="24" cy="24" r="15" fill="#5E6878"/><path d="M17 15a11 11 0 0 1 7-3" stroke="#B9C3D2" stroke-width="3" fill="none" stroke-linecap="round"/>' }[name] || '';
  const r = name === 'beach' ? 19 : name === 'marble' ? 10 : 15;
  return `<svg viewBox="0 0 48 48" width="${size}" height="${size}" aria-hidden="true">${b}<circle cx="24" cy="24" r="${r}" fill="none" stroke="#3A1F08" stroke-width="3"/><path d="M${24 - r * .55} ${24 - r * .35}a${r * .6} ${r * .6} 0 0 1 ${r * .4}-${r * .35}" stroke="#fff" stroke-width="2.5" fill="none" stroke-linecap="round" opacity=".8"/></svg>`;
}
// bank | water with n cells | bank (counting picture for band a, width picture for band b)
function gapIcon(n, w = 120) {
  const cw = Math.min(14, (w - 30) / n), gw = cw * n, h = 40, x0 = 14;
  let cells = '';
  for (let i = 0; i < n; i++) cells += `<rect x="${x0 + i * cw + 1}" y="9" width="${cw - 2}" height="${cw - 2}" rx="2.5" fill="#FFF8EC" stroke="#4A9BD8" stroke-width="2" stroke-dasharray="3 2"/>`;
  return `<svg viewBox="0 0 ${x0 * 2 + gw} ${h}" width="${x0 * 2 + gw}" height="${h}" aria-hidden="true">
    <rect x="1.5" y="14" width="${x0}" height="24" rx="3" fill="#CF8748" stroke="#3A1F08" stroke-width="2.5"/><rect x="1.5" y="14" width="${x0}" height="6" rx="3" fill="#62B451"/>
    <rect x="${x0 + gw - 1.5}" y="14" width="${x0}" height="24" rx="3" fill="#CF8748" stroke="#3A1F08" stroke-width="2.5"/><rect x="${x0 + gw - 1.5}" y="14" width="${x0}" height="6" rx="3" fill="#62B451"/>
    <path d="M${x0} 30q${gw / 4} -5 ${gw / 2} 0t${gw / 2} 0V38H${x0}z" fill="#4FB6E8"/>${cells}</svg>`;
}

const CSS = `
#bui{position:fixed;inset:0;pointer-events:none;font-family:var(--fc-font-body);color:var(--fc-ink);-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
#bui button{pointer-events:auto;font:inherit;color:inherit;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
#bui svg{display:block}
.bclay{border:3px solid var(--fc-ink);background:var(--fc-paper);box-shadow:0 4px 0 var(--fc-ink),0 8px 14px rgba(40,20,5,.25);border-radius:var(--fc-r-md)}
.bbtn{display:flex;align-items:center;justify-content:center;padding:0;border:3px solid var(--fc-ink);background:radial-gradient(circle at 40% 30%,#FFFDF6,#F5E6D3);box-shadow:0 4px 0 var(--fc-ink),0 7px 10px rgba(40,20,5,.25);border-radius:50%}
.bbtn:active{transform:translateY(3px);box-shadow:0 1px 0 var(--fc-ink),0 3px 6px rgba(40,20,5,.25)}
#bBack{position:absolute;left:10px;top:10px;width:52px;height:52px}#bBack svg{width:30px;height:30px}
#bJob{position:absolute;left:72px;top:10px;height:52px;display:flex;align-items:center;gap:10px;padding:0 12px;pointer-events:auto}
#bJob b{font:600 17px/1 var(--fc-font-head);white-space:nowrap}
#bJob .sep{width:2px;align-self:stretch;margin:9px 0;background:rgba(58,31,8,.18)}
#bJob .bl{display:flex;gap:2px;align-items:center}
#bJob .num{font:700 18px/1 var(--fc-font-head);white-space:nowrap}
#bCoins{position:absolute;top:10px;height:52px;display:flex;align-items:center;gap:6px;padding:0 12px 0 8px;font:700 20px/1 var(--fc-font-head);white-space:nowrap}
#bCoins svg{width:32px;height:32px}#bCoins small{font:500 16px/1 var(--fc-font-body);opacity:.75}
#bCoins.shake{animation:bShake .45s}
@keyframes bShake{20%{transform:translateX(-6px)}40%{transform:translateX(6px)}60%{transform:translateX(-4px)}80%{transform:translateX(3px)}}
#fcqChip.bchip{top:12px;right:10px;left:auto}
#bTray{position:absolute;left:10px;top:76px;display:grid;grid-auto-flow:row;gap:8px}
#bTray.two{grid-template-columns:repeat(2,auto);grid-auto-flow:row}
.btile{position:relative;width:110px;min-height:52px;display:flex;flex-direction:row;align-items:center;gap:7px;padding:4px 6px;border:3px solid var(--fc-ink);border-radius:16px;background:var(--fc-paper);box-shadow:0 4px 0 var(--fc-ink),0 7px 10px rgba(40,20,5,.22);text-align:left}
.btile .sw{flex:0 0 auto;width:38px;height:38px;border-radius:10px;border:2.5px solid var(--fc-ink);background-size:cover;image-rendering:pixelated;box-shadow:inset -4px -5px 0 rgba(0,0,0,.16),inset 3px 3px 0 rgba(255,255,255,.35)}
.btile .tx{display:flex;flex-direction:column;gap:2px;min-width:0}
.btile .nm{font:600 16px/1.1 var(--fc-font-head);white-space:nowrap}
.btile .pr{display:flex;align-items:center;gap:3px;font:700 16px/1 var(--fc-font-head)}.btile .pr svg{width:17px;height:17px}
.btile.on{background:radial-gradient(circle at 40% 30%,#FFF1B8,#FFC94D);border-color:#7A4A22;transform:translateY(-2px);box-shadow:0 0 0 3px #FFF8EC,0 6px 0 var(--fc-ink),0 10px 14px rgba(40,20,5,.3)}
.btile.off{filter:grayscale(.9);opacity:.5}
.btile:active{transform:translateY(3px)}
.band-a .btile{width:76px;min-height:0;justify-content:center;padding:6px 4px}.band-a .btile .sw{width:52px;height:52px}
#bSide{position:absolute;right:10px;top:76px;display:flex;flex-direction:column;align-items:center;gap:10px;width:84px}
#bLever{width:84px;height:96px;border-radius:22px;flex-direction:column;gap:0;background:radial-gradient(circle at 40% 30%,#C7F0C0,#6BAF5D)}
#bLever svg{width:58px;height:58px}#bLever span{font:700 16px/1 var(--fc-font-head);margin-top:-2px}
#bLever .stick{transform-origin:32px 50px;transition:transform .25s}
#bLever.pull .stick{transform:rotate(-58deg)}
.band-a #bLever .stick{transform-origin:32px 4px}
.band-a #bLever.pull .stick{transform:none;animation:bRing .5s ease-in-out 2}
@keyframes bRing{25%{transform:rotate(-14deg)}75%{transform:rotate(14deg)}}
#bLever:disabled{filter:grayscale(.85) brightness(1.04)}
#bGog,#bHint{width:56px;height:56px}#bGog svg,#bHint svg{width:38px;height:38px}
#bMute{width:48px;height:48px}#bMute svg{width:32px;height:32px}#bMute.off{background:radial-gradient(circle at 40% 30%,#FFFDF6,#E9DCC6)}
.btile.pulse{animation:bTile .8s ease-in-out infinite}
@keyframes bTile{0%,100%{box-shadow:0 0 0 3px #FFF8EC,0 0 0 6px #2FB39E,0 4px 0 var(--fc-ink)}50%{box-shadow:0 0 0 3px #FFF8EC,0 0 0 10px rgba(47,179,158,.45),0 4px 0 var(--fc-ink)}}
#bGog.on{background:radial-gradient(circle at 40% 30%,#FFF1B8,#FFC94D);box-shadow:0 0 0 3px #FFF8EC,0 4px 0 var(--fc-ink)}
#bToast{position:absolute;left:50%;top:72px;transform:translateX(-50%);max-width:min(440px,60vw);padding:10px 16px;font:600 17px/1.35 var(--fc-font-body);text-align:center;opacity:0;transition:opacity .25s;pointer-events:none}
#bToast.show{opacity:1}
.bmodal{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(58,31,8,.28);pointer-events:auto;z-index:20}
.bpair{display:flex;align-items:center;justify-content:center;gap:16px;max-width:98vw}
.bslot{flex:0 0 160px;width:160px}
.bwell b{font:700 20px/1.2 var(--fc-font-head);color:#2F7D3A}
.bcard{display:flex;flex-direction:column;align-items:center;gap:10px;padding:16px 22px 18px;max-width:min(560px,calc(100vw - 200px));box-sizing:border-box;max-height:92vh;overflow:auto;text-align:center}
.bcard h2{margin:0;font:700 24px/1.2 var(--fc-font-head)}
.bcard .row{display:flex;align-items:center;justify-content:center;gap:12px;flex-wrap:wrap;font:600 18px/1.3 var(--fc-font-body)}
.bcard .info{display:flex;flex-direction:column;align-items:center;gap:4px;padding:6px 12px;border-radius:14px;background:#FFFDF6;border:2px solid rgba(58,31,8,.15)}
.bcard .info b{font:700 18px/1.2 var(--fc-font-head)}.bcard .info small{font:500 16px/1.2 var(--fc-font-body);opacity:.8}
.bgo{display:flex;align-items:center;gap:8px;min-height:56px;padding:0 22px 0 14px;border-radius:var(--fc-r-pill);border:3px solid var(--fc-ink);background:radial-gradient(circle at 40% 30%,#7FE0CF,#2FB39E);box-shadow:0 4px 0 var(--fc-ink);font:700 20px/1 var(--fc-font-head)!important;color:var(--fc-ink)}
.bgo svg{width:36px;height:36px}.bgo:active{transform:translateY(3px);box-shadow:0 1px 0 var(--fc-ink)}
.bgo.alt{background:radial-gradient(circle at 40% 30%,#FFFDF6,#F5E6D3)}
.band-a .bgo.icononly{padding:0 22px}
.bstars{display:flex;gap:8px}.bstars svg{width:58px;height:58px}.bstars .s{animation:bPop .45s both}
@keyframes bPop{0%{transform:scale(0)}70%{transform:scale(1.2)}100%{transform:scale(1)}}
#bRotate{display:none;position:fixed;inset:0;z-index:200;background:var(--fc-paper);color:var(--fc-ink);flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;text-align:center;pointer-events:auto}
#bRotate b{font:700 26px/1.25 var(--fc-font-head)}#bRotate small{font:500 17px/1.5 var(--fc-font-body);color:#7a5a3a;max-width:21em}
#bRotate .ph{width:84px;height:140px;border:5px solid var(--fc-ink);border-radius:18px;background:var(--fc-sky);position:relative;animation:bPh 2.4s ease-in-out infinite;box-shadow:0 5px 0 var(--fc-ink)}
#bRotate .ph i{position:absolute;left:50%;bottom:8px;width:22px;height:5px;margin-left:-11px;border-radius:3px;background:var(--fc-ink)}
@keyframes bPh{0%,25%{transform:rotate(0)}55%,85%{transform:rotate(-90deg)}100%{transform:rotate(0)}}
@media (orientation:portrait){#bRotate{display:flex}}
@media (max-height:400px){#bSide{gap:8px}#bTray{gap:7px}.band-a .btile .sw{width:48px;height:48px}#bLever{height:86px}}
#bJob.tight .gi{display:none}
`;

export function createUI(root, o) {
  const L = WORDS[o.lang] || WORDS.th, A = o.band === 'a', job = o.job;
  if (!document.getElementById('buiStyle')) { const s = document.createElement('style'); s.id = 'buiStyle'; s.textContent = CSS; document.head.appendChild(s); }
  addChipStyle();
  root.id = 'bui'; root.className = A ? 'band-a' : 'band-b'; root.innerHTML = '';
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const button = (id, cls, html, label, fn) => { const b = el('button', cls, html); b.type = 'button'; if (id) b.id = id; b.setAttribute('aria-label', label); b.addEventListener('click', fn); return b; };
  const say = (lineId) => { try { o.onSay && o.onSay(lineId); } catch (e) {} };   // Task 5 plugs Uncle Beaver's voice and bubble in here

  // ---- top bar ----
  root.appendChild(button('bBack', 'bbtn', ICON.back, L.back, () => o.onBack && o.onBack()));
  const card = el('div', 'bclay'); card.id = 'bJob';
  const ballsHtml = `<span class="bl">${job.balls.map(b => ballIcon(b, 34)).join('')}</span>`;
  card.innerHTML = A ? `${gapIcon(job.gap, 110)}<span class="sep"></span>${ballsHtml}`
    : `<b>${o.daily ? L.daily : L.job + ' ' + o.jobNo}</b><span class="sep"></span><span class="gi">${gapIcon(job.gap, 84)}</span><span class="num">${job.gap} ${L.cells}</span><span class="sep"></span>${ballsHtml}`;
  card.setAttribute('aria-label', `${L.gap} ${job.gap} ${L.cells}; ${job.balls.map(b => L['ball_' + b]).join(', ')}`);
  root.appendChild(card);
  let coins = null;
  if (!A) { coins = el('div', 'bclay', ''); coins.id = 'bCoins'; root.appendChild(coins); }

  // band chip: same look as the quest rooms' chip (band-chip.js), placed by this page
  const chip = button('fcqChip', 'fcq bchip', '', L.chip, () => openMenu());
  chip.dataset.fcqPrio = '0';
  chip.innerHTML = `<span>${BAND_LABEL[o.band]}</span><svg viewBox="0 0 24 24" fill="none" stroke="#4a2a0e" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>`;
  chip.style.pointerEvents = 'auto';
  root.appendChild(chip);
  let menu = null, shade = null;
  const closeMenu = () => { if (menu) menu.remove(); if (shade) shade.remove(); menu = shade = null; };
  function openMenu() {
    if (menu) return closeMenu();
    shade = el('div'); shade.id = 'fcqShade'; shade.style.pointerEvents = 'auto'; shade.addEventListener('pointerdown', e => { e.preventDefault(); closeMenu(); });
    menu = el('div'); menu.id = 'fcqMenu'; menu.style.pointerEvents = 'auto';
    for (const b of ['a', 'b', 'c']) {
      const it = button(null, 'fcq' + (b === o.band ? ' on' : ''), `${BAND_LABEL[b]}<small>${b === 'c' ? L.soon : L.age}</small>`, BAND_LABEL[b], () => {
        closeMenu();
        if (b === 'c') return toast('soonMsg');
        if (b !== o.band) o.onBand && o.onBand(b);
      });
      if (b === 'c') it.style.opacity = '.6';
      menu.appendChild(it);
    }
    root.append(shade, menu);
    const r = chip.getBoundingClientRect();
    menu.style.top = (r.bottom + 8) + 'px'; menu.style.left = Math.max(6, Math.min(innerWidth - menu.offsetWidth - 6, r.right - menu.offsetWidth)) + 'px';
  }

  // ---- tray ----
  const tray = el('div'); tray.id = 'bTray'; root.appendChild(tray);
  let selected = (job.tray || [])[0] || null, trayList = [], left = Infinity, pulsing = null;
  function paintTray() {
    tray.innerHTML = '';
    const price = o.prices || {};
    for (const m of trayList) {
      const p = price[m] || 0, off = p > left;
      const t = button(null, 'btile' + (m === selected ? ' on' : '') + (off ? ' off' : ''), '', L[m] + (A ? '' : ` ${p} ${L.coins}`), () => {
        if (off) { say('h5'); shakeCoins(); return; }   // Uncle Beaver says it (h5); no toast on top of his card
        selected = m; if (pulsing === m) pulsing = null; paintTray(); o.onPick && o.onPick(m);
      });
      t.innerHTML = `<span class="sw" style="background-image:url(${(o.icons || {})[m] || ''})"></span>` + (A ? '' : `<span class="tx"><span class="nm">${L[m]}</span><span class="pr">${ICON.coin}${p}</span></span>`);
      t.setAttribute('aria-pressed', String(m === selected)); t.dataset.m = m;
      if (m === pulsing) t.classList.add('pulse');
      tray.appendChild(t);
    }
    if (coins) coins.innerHTML = `${ICON.coin}<span>${left}</span><small>${L.left}</small>`;
  }
  const shakeCoins = () => { if (!coins) return; coins.classList.remove('shake'); void coins.offsetWidth; coins.classList.add('shake'); };

  // ---- right side: lever / bell, goggles, hint ----
  const side = el('div'); side.id = 'bSide'; root.appendChild(side);
  const lever = button('bLever', 'bbtn', `${A ? ICON.bell : ICON.lever}<span>${A ? L.bell : L.lever}</span>`, A ? L.bell : L.lever, () => {
    if (lever.disabled) return;
    lever.classList.remove('pull'); void lever.offsetWidth; lever.classList.add('pull');
    o.onLever && o.onLever();
  });
  let gogOn = false;
  const gog = button('bGog', 'bbtn', ICON.goggles, L.goggles, () => { gogOn = !gogOn; gog.classList.toggle('on', gogOn); gog.setAttribute('aria-pressed', String(gogOn)); o.onGoggles && o.onGoggles(gogOn); });
  gog.setAttribute('aria-pressed', 'false');
  const hint = button('bHint', 'bbtn', ICON.hint, L.hint, () => o.onHint && o.onHint());
  let muted = !!o.muted;
  const mute = button('bMute', 'bbtn', '', L.mute, () => { muted = !muted; paintMute(); o.onMute && o.onMute(muted); });
  const paintMute = () => { mute.innerHTML = muted ? ICON.soundOff : ICON.sound; mute.classList.toggle('off', muted); mute.setAttribute('aria-pressed', String(muted)); };
  paintMute();
  side.append(lever, gog, hint, mute);

  // ---- toast ----
  const tst = el('div', 'bclay'); tst.id = 'bToast'; tst.setAttribute('aria-live', 'polite'); root.appendChild(tst);
  let tT = 0;
  const toastRect = () => { if (!tst.classList.contains('show')) return null; const r = tst.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
  function toast(k) { tst.textContent = L[k] || k; tst.classList.add('show'); clearTimeout(tT); tT = setTimeout(() => tst.classList.remove('show'), 2200); }

  // ---- portrait note ----
  const rot = el('div', '', `<div class="ph"><i></i></div><b>${L.turn}</b><small>${L.turnSub}</small>`); rot.id = 'bRotate'; rot.setAttribute('aria-live', 'polite'); root.appendChild(rot);

  // a modal: the card plus an empty slot on its left where Uncle Beaver's card stands (beaver.js)
  function modal() {
    const m = el('div', 'bmodal'), pair = el('div', 'bpair'), c = el('div', 'bcard bclay');
    pair.append(el('div', 'bslot'), c); m.appendChild(pair); return { m, c };
  }
  // ---- job card before building (spec §6): band b reads it, band a sees pictures ----
  function showIntro() {
    const { m, c } = modal();
    const balls = job.balls.map(b => `<span class="info">${ballIcon(b, 52)}${A ? '' : `<small>${L['ball_' + b]}</small>`}</span>`).join('');
    c.innerHTML = (A ? '' : `<h2>${o.daily ? L.daily : L.job + ' ' + o.jobNo}</h2>`) +
      `<div class="row"><span class="info">${gapIcon(job.gap, 170)}${A ? '' : `<b>${L.gap} ${job.gap} ${L.cells}</b>`}</span>${balls}` +
      (A || job.budget == null ? '' : `<span class="info">${ICON.coin.replace('<svg', '<svg width="44" height="44"')}<b>${L.budget} ${job.budget}</b></span>`) + `</div>`;
    const go = button(null, 'bgo' + (A ? ' icononly' : ''), ICON.play + (A ? '' : `<span>${L.start}</span>`), L.start, () => { m.remove(); o.onStart && o.onStart(); });
    c.appendChild(go); root.appendChild(m);
  }

  // paid: the page expects the island to pay this pass (first story pass / first daily pass today), else "well done"
  function showResult(msg, { next = null, paid = true } = {}) {
    const { m, c } = modal();
    const stars = [0, 1, 2].map(i => `<span class="s" style="animation-delay:${.25 + i * .3}s">${ICON.star(i < (msg.stars || 0))}</span>`).join('');
    c.innerHTML = `<h2>${L.pass}</h2><div class="bstars">${stars}</div>` +
      (paid ? `<div class="row bpay"><span class="info" style="flex-direction:row;gap:8px">${ICON.coin.replace('<svg', '<svg width="36" height="36"')}<b>+${msg.coins}</b>${A ? '' : `<small>${L.wage}</small>`}</span></div>`
        : `<div class="row bwell"><b>${L.welldone}</b></div>`);
    const row = el('div', 'row');
    if (next) row.appendChild(button(null, 'bgo', ICON.next + `<span>${next === 'daily' ? L.daily : L.next}</span>`, next === 'daily' ? L.daily : L.next, () => o.onNext && o.onNext(next)));
    row.appendChild(button(null, 'bgo alt', ICON.island + `<span>${L.island}</span>`, L.island, () => o.onBack && o.onBack()));
    c.appendChild(row); root.appendChild(m);
  }

  // where the stage may draw: between the tray and the side column, under the top bar
  function safeRect() {
    const r = (e) => e.getBoundingClientRect();
    const tl = r(tray), sd = r(side), top = Math.max(r(card).bottom, r(chip).bottom, coins ? r(coins).bottom : 0);
    return { l: tl.right + 6, r: sd.left - 6, t: top + 4, b: innerHeight - 6 };
  }
  function layout() {
    if (coins) { const cr = chip.getBoundingClientRect(); coins.style.right = (innerWidth - cr.left + 8) + 'px'; }
    // narrow screens: drop the gap picture from the job card (the number stays) when it would touch the coins / chip
    card.classList.remove('tight');
    const right = coins ? coins.getBoundingClientRect().left : chip.getBoundingClientRect().left;
    if (card.getBoundingClientRect().right > right - 8) card.classList.add('tight');
    // tray: one column while it fits under the top bar, else two columns (never scrolls for up to 4 tiles)
    tray.classList.remove('two');
    if (tray.getBoundingClientRect().bottom > innerHeight - 6) tray.classList.add('two');
  }
  addEventListener('resize', layout);

  const api = {
    get selected() { return selected; },
    setTray(list, l) { trayList = list || []; left = l; if (!trayList.includes(selected)) selected = trayList[0] || null; paintTray(); layout(); },
    say, toast, toastRect, showResult, showIntro, safeRect, layout, shakeCoins,
    select(m) { if (trayList.includes(m)) { selected = m; paintTray(); } },
    pulseTile(m) { pulsing = m || null; paintTray(); },
    setMuted(on) { muted = !!on; paintMute(); },
    setLever(on) { lever.disabled = !on; if (on) lever.classList.remove('pull'); },
    setGoggles(on) { gogOn = !!on; gog.classList.toggle('on', gogOn); },
  };
  return api;
}
