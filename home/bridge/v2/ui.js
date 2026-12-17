// Bridge HUD (v2 layout, v3 look 2026-12-04): back (door arrow), job chip (ball / "?"), bag / coins counter, star strip
// (star 1 the finish flag, star 2 the par number, star 3 the job's lesson goal), mute, band chip; material tray of wooden
// crates (art/bridge-v3/tray-*) with a count badge (band a: a bag badge = blocks still placeable of that material; band b:
// a coin badge = the price), the teal eraser crate (owner pick 1A: a block pops back into the bag) after a divider; right
// column: hint, undo (U-turn arrow, not the back door), hammer "เสร็จแล้ว" -> lever + edit -> "สร้างใหม่". Cards: job card
// (illustrated job, objective and three star goals), "ของใหม่!" card, pass card
// (each star got / missed with the controller's reason, +wage only when due, next / island / sticker album), sticker
// album (snail / frog / dragonfly found, later critters as "?" silhouettes). Toasts, portrait note.
// Depth recipe from familycraft-plan/bridge-v3/tokens.css (race.html: face gradient + inner top highlight + inner bottom
// shade + two-layer base + soft drop). No game rules and no three.js: bridge.html wires the callbacks.
//
// createUI(root, { band, lang, job, jobNo, daily, tray, prices, muted, ball ('?' | name | 'a+b'), goals (jobs.starGoals),
//                  album (() => [critter ids found]), onBack, onBand, onMute, onPick, onHammer, onLever, onEdit, onAgain,
//                  onHint, onUndo, onNext })
//   -> { selected ('eraser' in eraser mode), dirOf(m), setCounter(left, stockLeft), setMode(mode), setBall(shown),
//        setStars({ got, over, capped }), setUndo(can), popBack(x, y, m) (a block flies back to the bag / coins),
//        toast(html, ms), refuse(reason, limit, m), say(text, ms), showIntro(done), showNew(items, done),
//        showResult(msg, { next, paid, reasons, sticker }), showAlbum(), safeRect(), hudBoxes(), layout(), toastRect(), modalOpen() }
//   mode: 'build' (tray + hammer) | 'welded' (lever + edit) | 'testing' (nothing) | 'result' ("สร้างใหม่") | 'passed'
// Mystery jobs: no ball name anywhere in the DOM before the lever.
// Drawn icons only (GPT cut-outs + inline SVG), no emoji. Labels are 16 css px or more.
import { addStyle as addChipStyle, BAND_LABEL } from '/engine/rooms/quest/band-chip.js';
import { tileBadge, ALBUM, ALBUM_LOCKED, objectiveText } from './page-logic.js';
import { LOOK6 } from './look6.js';

const ART = (n) => new URL(`../../art/bridgelab/cut/${n}.png`, import.meta.url).href;
const V3 = (n) => new URL(`../../art/bridge-v3/${n}.webp`, import.meta.url).href;

const JOB_PIC = (n) => new URL(`../../art/${LOOK6 ? 'card-v6' : 'card-v5'}/job-${n}.webp`, import.meta.url).href;
const STAR_PIC = (n) => new URL(`../../art/stars-v5/star-${n}.webp`, import.meta.url).href;
const OAK_TILE = new URL('../../art/ui-wood/oak-tile.webp', import.meta.url).href;

const WORDS = {
  th: { job: 'งานที่', daily: 'งานประจำวัน', gap: 'กว้าง', cells: 'ช่อง', budget: 'งบ', coins: 'เหรียญ', start: 'เริ่มสร้าง', inbag: 'ของในถุง', retry: 'ลองอีกที!', replay: 'เล่นอีกครั้ง', g1: 'ถึงเส้นชัย', gBlocks: 'บล็อก', left: 'เหลือ',
    straw: 'ฟาง', wood: 'ไม้', stone: 'หิน', plank: 'คานยาว', rampS: 'ทางลาดชัน', rampL: 'ทางลาดยาว', rope: 'เชือก', eraser: 'ยางลบ: แตะบล็อกเพื่อเก็บคืน', eraserB: 'ยางลบ: แตะบล็อกเพื่อรับเหรียญคืน',
    hammer: 'ตอกให้แน่น', lever: 'ทดสอบ', edit: 'แก้ไข', again: 'แก้สะพาน', hint: 'คำใบ้', undo: 'ย้อนกลับ', mute: 'ปิดเสียงลุงบีเวอร์', back: 'กลับ',
    next: 'งานต่อไป', island: 'กลับเกาะ', pass: 'ผ่านแล้ว!', wage: 'ค่าแรง', welldone: 'เก่งมาก!', ok: 'ลองเลย',
    chip: 'เลือกช่วงอายุ', age: 'อายุ', turn: 'หมุนจอเป็นแนวนอน', turnSub: 'เกมนี้เล่นแนวนอน จะเห็นสะพานได้กว้างกว่า',
    bag: 'บล็อกในถุง', mystery: 'บอลปริศนา', mysterySub: 'อาจเป็นลูกไหนก็ได้', boat: 'เรือเป็ดต้องลอดได้', rock: 'ก้อนหินในลำธาร', newItem: 'ของใหม่!',
    ball_beach: 'บอลชายหาด', ball_marble: 'ลูกแก้ว', ball_wood: 'บอลไม้', ball_stone: 'บอลหิน', ball_iron: 'บอลเหล็ก',
    r_bag: 'บล็อกหมดถุงแล้ว', r_stock: 'หมดแล้ว', r_budget: 'เหรียญไม่พอ', r_welded: 'กด แก้ไข ก่อนนะ', r_air: 'ทางลาดต้องมีที่วางใต้ปลายต่ำ', r_empty: 'วางบล็อกก่อนนะ', r_blocked: 'วางตรงนี้ไม่ได้',
    r_loose: 'บล็อกที่มี ! ลอยอยู่ จะร่วงลงน้ำ', r_again: 'กด แก้สะพาน ก่อนนะ', flip: 'แตะอีกครั้งเพื่อกลับด้าน', r_erase: 'แตะบล็อกที่วางแล้วเพื่อเก็บคืนถุง', r_tap2: 'แตะอีกครั้งเพื่อเก็บคืน', r_tap2B: 'แตะอีกครั้งเพื่อรับเหรียญคืน', r_eraseB: 'แตะบล็อกเพื่อรับเหรียญคืน', r_undo: 'ยังไม่มีอะไรให้ย้อน',
    goals: 'เป้าหมายดาว', stars: 'ดาว', album: 'สมุดสติกเกอร์', close: 'ปิด', found: 'เจอแล้ว', notyet: 'ยังไม่เจอ', later: 'เร็ว ๆ นี้', sticker: 'ได้สติกเกอร์ใหม่!',
    got: 'ได้', missed: 'ยังไม่ได้', capped: 'ดาวดวงที่ 3 รอรอบหน้า',
    tip_stone: 'แข็งกว่าไม้ รับบอลหนักได้', tip_rampS: 'ขึ้นฝั่งที่สูงกว่า', tip_rampL: 'ลาดยาว 2 ช่อง ขึ้นง่ายกว่า', tip_plank: 'ยาว 2 ช่องในชิ้นเดียว', tip_rope: 'ถูกมาก แต่ต้องผูกสองฝั่ง',
    c_snail: 'หอยทาก', c_frog: 'กบ', c_dragonfly: 'แมลงปอ' },
  en: { job: 'Job', daily: 'Daily job', gap: 'Gap', cells: 'cells', budget: 'Budget', coins: 'coins', start: 'Start building', inbag: 'In the bag', retry: 'Try again!', replay: 'Play again', g1: 'Reach the goal', gBlocks: 'blocks', left: 'left',
    straw: 'Straw', wood: 'Wood', stone: 'Stone', plank: 'Plank', rampS: 'Steep ramp', rampL: 'Long ramp', rope: 'Rope', eraser: 'Eraser: tap a block to take it back', eraserB: 'Eraser: tap a block to get its coins back',
    hammer: 'Hammer tight', lever: 'Test', edit: 'Edit', again: 'Fix bridge', hint: 'Hint', undo: 'Undo', mute: 'Mute Uncle Beaver', back: 'Back',
    next: 'Next job', island: 'Back to island', pass: 'It held!', wage: 'Pay', welldone: 'Well done!', ok: 'Try it',
    chip: 'Choose age band', age: 'age', turn: 'Turn your phone sideways', turnSub: 'This game plays in landscape so you can see the whole bridge',
    bag: 'Blocks in the bag', mystery: 'Mystery ball', mysterySub: 'It could be any of these', boat: 'The duck boat must pass', rock: 'Creek rock', newItem: 'New!',
    ball_beach: 'Beach ball', ball_marble: 'Marble', ball_wood: 'Wood ball', ball_stone: 'Stone ball', ball_iron: 'Iron ball',
    r_bag: 'The bag is empty', r_stock: 'none left', r_budget: 'Not enough coins', r_welded: 'Press Edit first', r_air: 'A ramp needs something under its low end', r_empty: 'Place some blocks first', r_blocked: "Can't go here",
    r_loose: 'Blocks with ! are loose and will fall', r_again: 'Press Fix bridge first', flip: 'Tap again to flip it', r_erase: 'Tap a placed block to put it back in the bag', r_tap2: 'Tap again to take it back', r_tap2B: 'Tap again to get its coins back', r_eraseB: 'Tap a block to get its coins back', r_undo: 'Nothing to undo yet',
    goals: 'Star goals', stars: 'stars', album: 'Sticker album', close: 'Close', found: 'Found', notyet: 'Not found yet', later: 'Coming soon', sticker: 'New sticker!',
    got: 'Got it', missed: 'Not yet', capped: 'Star 3 next time',
    tip_stone: 'Stronger than wood, holds heavy balls', tip_rampS: 'Climbs onto a higher bank', tip_rampL: '2 cells long, a gentler climb', tip_plank: '2 cells in one piece', tip_rope: 'Very cheap, but tie both ends',
    c_snail: 'Snail', c_frog: 'Frog', c_dragonfly: 'Dragonfly' },
};

// ---- drawn icons ----
const svg = (body, vb = '0 0 48 48') => `<svg viewBox="${vb}" aria-hidden="true">${body}</svg>`;
const INK = '#3A1F08';
const S = {
  goggles: '<path d="M4 18l3 15 7 3 8-6 2-6 2 6 8 6 7-3 3-15-8-3-12 3-12-3z" fill="#A0D6F5" stroke="#4a2a0e" stroke-width="4" stroke-linejoin="round"/><path d="M10 22l6-2m14 2 6-2" stroke="white" stroke-width="3" stroke-linecap="round"/>',
  next: '<path d="M19 10l14 14-14 14" fill="none" stroke="#3A1F08" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>',
  play: '<path d="M17 11l20 13-20 13z" fill="#FFF8EC" stroke="#3A1F08" stroke-width="3.5" stroke-linejoin="round"/>',
  coin: '<circle cx="24" cy="24" r="18" fill="#FFC94D" stroke="#B8741A" stroke-width="3.5"/><circle cx="24" cy="24" r="11" fill="none" stroke="#E5A92E" stroke-width="3"/>',
  island: '<path d="M4 36c6-5 14-7 20-7s14 2 20 7z" fill="#F5D67F" stroke="#3A1F08" stroke-width="3" stroke-linejoin="round"/><path d="M15 31V20l9-8 9 8v11" fill="#FFF8EC" stroke="#3A1F08" stroke-width="3" stroke-linejoin="round"/><path d="M12 21l12-11 12 11" fill="none" stroke="#E5484D" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><rect x="21" y="23" width="6" height="8" rx="1.5" fill="#B57A4E"/>',
  hint: '<path d="M24 6a12 12 0 0 0-7 22c1.5 1 2 2.5 2 4v2h10v-2c0-1.5.5-3 2-4A12 12 0 0 0 24 6z" fill="#FFC94D" stroke="#3A1F08" stroke-width="3.5" stroke-linejoin="round"/><rect x="19" y="36" width="10" height="5" rx="2" fill="#A9B0B8" stroke="#3A1F08" stroke-width="3"/><path d="M19 14a7 7 0 0 1 5-3" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/>',
  sound: '<path d="M8 19h7l10-8v26l-10-8H8z" fill="#FFC94D" stroke="#3A1F08" stroke-width="3.5" stroke-linejoin="round"/><path d="M31 17a10 10 0 0 1 0 14M36 12a17 17 0 0 1 0 24" fill="none" stroke="#3A1F08" stroke-width="3.5" stroke-linecap="round"/>',
  soundOff: '<path d="M8 19h7l10-8v26l-10-8H8z" fill="#E9DCC6" stroke="#3A1F08" stroke-width="3.5" stroke-linejoin="round"/><path d="M31 18l11 12M42 18L31 30" stroke="#E5484D" stroke-width="4.5" stroke-linecap="round"/>',
  hammer: '<path d="M27 22L12 40" stroke="#7A4A22" stroke-width="7" stroke-linecap="round"/><path d="M27 22L12 40" stroke="#B57A4E" stroke-width="3" stroke-linecap="round"/><rect x="18" y="6" width="26" height="13" rx="3.5" transform="rotate(40 31 12.5)" fill="#8E969F" stroke="#3A1F08" stroke-width="3.2"/><path d="M27 7.5l9 7.5" stroke="#D5DAE0" stroke-width="2.5" stroke-linecap="round"/>',
  lever: '<rect x="6" y="34" width="36" height="9" rx="4" fill="#2E8F5A" stroke="#3A1F08" stroke-width="3"/><path d="M24 37L33 12" stroke="#5A3414" stroke-width="5" stroke-linecap="round"/><circle cx="34" cy="10" r="6.5" fill="#E5484D" stroke="#3A1F08" stroke-width="3"/><circle cx="32" cy="8" r="2" fill="#fff"/><circle cx="24" cy="37" r="3.5" fill="#7A4A22" stroke="#3A1F08" stroke-width="2.5"/>',
  edit: '<path d="M10 38l3-10L31 10l7 7-18 18z" fill="#FFC94D" stroke="#3A1F08" stroke-width="3.2" stroke-linejoin="round"/><path d="M27 14l7 7" stroke="#3A1F08" stroke-width="3"/><path d="M10 38l3-10 7 7z" fill="#F5E6D3" stroke="#3A1F08" stroke-width="3" stroke-linejoin="round"/>',
  again: '<path d="M36 20a13 13 0 1 0 1 9" fill="none" stroke="#3A1F08" stroke-width="5" stroke-linecap="round"/><path d="M38 9v12H26" fill="none" stroke="#3A1F08" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>',
  bag: '<path d="M17 14c-2-4 1-7 7-7s9 3 7 7" fill="#D9A866" stroke="#3A1F08" stroke-width="3" stroke-linejoin="round"/><path d="M17 15h14c8 5 11 12 9 19-1.5 5-6 7-16 7S9.5 39 8 34c-2-7 1-14 9-19z" fill="#D9A866" stroke="#3A1F08" stroke-width="3" stroke-linejoin="round"/><path d="M16 15h16" stroke="#7A4A22" stroke-width="3.5" stroke-linecap="round"/><path d="M15 25c-2 3-2 7 0 9" stroke="#F2D2A0" stroke-width="2.5" fill="none" stroke-linecap="round"/>',
  duck: '<path d="M6 30c0-5 5-8 12-8h12c2-5 0-11 6-12 4 0 6 3 5 6l4 1-4 3c-1 4-3 6-6 7 1 7-4 12-14 12S6 36 6 30z" fill="#FFC94D" stroke="#3A1F08" stroke-width="3" stroke-linejoin="round"/><circle cx="38" cy="14" r="1.8" fill="#3A1F08"/><path d="M14 30c4 3 10 3 14 0" stroke="#E5A92E" stroke-width="2.5" fill="none" stroke-linecap="round"/>',
  rock: '<path d="M7 38c-1-8 3-17 10-20 4-6 12-6 16-1 7 2 10 11 8 21z" fill="#979DA3" stroke="#3A1F08" stroke-width="3" stroke-linejoin="round"/><path d="M15 25c2-3 5-4 7-4" stroke="#C4CACE" stroke-width="2.5" fill="none" stroke-linecap="round"/><path d="M4 38h40" stroke="#4FB6E8" stroke-width="4" stroke-linecap="round"/>',
  star: (on) => `<image href="${STAR_PIC(on === true ? 'gold' : on === 'todo' ? 'gold' : 'empty')}" x="0" y="0" width="48" height="48"${on === 'todo' ? ' opacity=".5"' : ''}/>`,
  warn: '<circle cx="24" cy="24" r="19" fill="#E5484D" stroke="#3A1F08" stroke-width="3"/><path d="M24 13v14" stroke="#fff" stroke-width="5" stroke-linecap="round"/><circle cx="24" cy="34" r="3" fill="#fff"/>',
  no: '<circle cx="24" cy="24" r="19" fill="none" stroke="#E5484D" stroke-width="5"/><path d="M11 37L37 11" stroke="#E5484D" stroke-width="5" stroke-linecap="round"/>',
  tick: '<circle cx="24" cy="24" r="20" fill="#4CB85A" stroke="#3A1F08" stroke-width="3"/><path d="M14 25l7 7 14-15" fill="none" stroke="#fff" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>',
  cross: '<circle cx="24" cy="24" r="20" fill="#E5484D" stroke="#3A1F08" stroke-width="3"/><path d="M16 16l16 16M32 16L16 32" stroke="#fff" stroke-width="5.5" stroke-linecap="round"/>',
  book: '<path d="M6 11c6-3 12-3 18 1v28c-6-4-12-4-18-1z" fill="#E0A86C" stroke="#3A1F08" stroke-width="3" stroke-linejoin="round"/><path d="M42 11c-6-3-12-3-18 1v28c6-4 12-4 18-1z" fill="#FFF1D6" stroke="#3A1F08" stroke-width="3" stroke-linejoin="round"/><circle cx="33" cy="22" r="5" fill="#6BAF5D" stroke="#3A1F08" stroke-width="2.2"/><path d="M28 31h9" stroke="#C9A77A" stroke-width="2.5" stroke-linecap="round"/>',
  arrowR: '<path d="M8 24h28M26 13l11 11-11 11" fill="none" stroke="#3A1F08" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>',
  arrowL: '<path d="M40 24H12M22 13L11 24l11 11" fill="none" stroke="#3A1F08" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>',
  ferro: '<circle cx="24" cy="24" r="18" fill="#59606E" stroke="#3A1F08" stroke-width="3"/><path d="M6.5 24h35" stroke="#3A404B" stroke-width="4"/><circle cx="12" cy="24" r="1.8" fill="#B9C3D2"/><circle cx="20" cy="24" r="1.8" fill="#B9C3D2"/><circle cx="28" cy="24" r="1.8" fill="#B9C3D2"/><circle cx="36" cy="24" r="1.8" fill="#B9C3D2"/><path d="M14 14a12 12 0 0 1 9-5" stroke="#D5DCE6" stroke-width="3" fill="none" stroke-linecap="round"/>',
  mystery: '<circle cx="24" cy="24" r="19" fill="#3E4452" stroke="#3A1F08" stroke-width="3"/><path d="M14 14a11 11 0 0 1 8-5" stroke="#8A93A3" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M18 19.5a6.2 6.2 0 1 1 9 5.4c-2 1.1-3 2.4-3 4.6" fill="none" stroke="#FFF8EC" stroke-width="4.5" stroke-linecap="round"/><circle cx="24" cy="35.5" r="2.8" fill="#FFF8EC"/>',
};
const icon = (k, ...a) => svg(typeof S[k] === 'function' ? S[k](...a) : S[k]);
const dataUrl = (body) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">${body}</svg>`);
// material crate picture (art/bridge-v3/tray-*; ramps flipped by CSS for the left-rising direction)
const MAT_SRC = { straw: V3('tray-straw'), wood: V3('tray-wood'), road: V3('tray-plank'), iron: dataUrl('<path d="M5 27L36 9l7 5v11L12 43l-7-5z" fill="#626f80" stroke="#342e32" stroke-width="2"/><path d="M5 27l7 5 31-18M12 32v11" fill="none" stroke="#a9bbcd" stroke-width="2"/>'), stone: V3('tray-stone'), plank: V3('tray-plank'), rampS: V3('tray-ramp-steep'), rampL: V3('tray-ramp-long'), rope: V3('tray-rope'), eraser: V3('tray-eraser') };
const BALL_SRC = { beach: ART('ball-beach'), marble: ART('ball-marble'), wood: ART('ball-wood'), stone: ART('ball-stone'), iron: dataUrl(S.ferro) };
const isRamp = (m) => m === 'rampS' || m === 'rampL';
// band c builds with beams, not blocks: its wood and iron are a beam and a girder (GPT icons, 2026-12-05)
let beamTray = false;
const matSrc = (m) => (beamTray && (m === 'wood' || m === 'iron') ? V3('tray-beam-' + m) : MAT_SRC[m]) || MAT_SRC.wood;
function matPic(m, dir = 'R', cls = 'pic') {
  const flip = isRamp(m) && dir === 'L' ? ' flip' : '';
  return `<span class="${cls} m-${m}${flip}" style="background-image:url('${matSrc(m)}')"></span>`;
}
// a goal icon {base, badge} (jobs.js): the art plus a CSS-drawn badge, so "no pillar" and "one pillar", "straw only" and
// "no straw" never look alike. badge: 'no' = red ring + slash over the icon, 'only' = green tick, '1' / '2' = a count.
function goalPic(ic, cls = '') {
  const b = ic && ic.badge;
  const badge = b === 'no' ? `<span class="gb no">${icon('no')}</span>` : b === 'only' ? `<span class="gb only">${icon('tick')}</span>`
    : (b === '1' || b === '2') ? `<span class="gb num"><b>${b}</b></span>` : '';
  return `<span class="gi ${cls}"${b ? ` data-badge="${b}"` : ''}><img alt="" aria-hidden="true" src="${V3(ic ? ic.base : 'goal-flag')}">${badge}</span>`;
}
const ballImg = (name, size) => `<img class="bimg" alt="" aria-hidden="true" width="${size}" height="${size}" src="${BALL_SRC[name]}">`;

// tokens: familycraft-plan/bridge-v3/tokens.css (2026-12-03), wired here (the page loads only /css/brand.css)
const CSS = `
#bui{position:fixed;inset:0;pointer-events:none;font-family:var(--fc-font-body);color:var(--fc-ink);-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;
 --top:6px;--bh:44px;--tile:58px;--pic:42px;--side:78px;--big:66px;
 --face-sun:linear-gradient(#FFDA72,#FFC94D 55%,#F2AE25);--face-teal:linear-gradient(#5AD6BC,#41C8AC 50%,#2FB39E);--face-cream:linear-gradient(#FFF8EC,#FDEEDB);
 --face-off:linear-gradient(#DCCDBF,#CDBAAA);--face-sky:linear-gradient(#B9ECFF,#6CC6F0 55%,#4FB6E8);
 --rim-wood:#91471B;--rim-chip:#D3B995;--rim-teal:#20846B;--slab-wood:#6E3E18;--slab-sun:#C77B09;--slab-teal:#1E7A64;--slab-sky:#2A7FB8;--sel:#FFD443;
 --hi:inset 0 4px 0 rgba(255,240,205,.6);--shade:inset 0 -6px 0 rgba(90,45,12,.28);
 --depth-primary:var(--hi),var(--shade),0 6px 0 var(--slab-sun),0 9px 0 var(--fc-ink),0 12px 16px rgba(40,20,5,.28);
 --depth-teal:var(--hi),var(--shade),0 6px 0 var(--slab-teal),0 9px 0 var(--fc-ink),0 12px 16px rgba(40,20,5,.28);
 --depth-sky:var(--hi),var(--shade),0 6px 0 var(--slab-sky),0 9px 0 var(--fc-ink),0 12px 16px rgba(40,20,5,.28);
 --depth-secondary:inset 0 3px 0 rgba(255,231,190,.5),inset 0 -5px 0 rgba(58,31,8,.3),0 4px 0 var(--slab-wood),0 6px 0 var(--fc-ink),0 8px 10px rgba(40,20,5,.25);
 --depth-tile:inset 0 3px 0 #fff,inset 0 -4px 0 rgba(145,71,27,.18),0 3px 0 var(--rim-wood),0 5px 0 var(--fc-ink);
 --depth-chip:inset 0 2px 0 #fff,inset 0 -3px 0 rgba(145,71,27,.12),0 3px 0 var(--rim-chip),0 5px 0 var(--fc-ink),0 6px 8px rgba(40,20,5,.18);
 --depth-card:var(--hi),0 7px 0 var(--slab-wood),0 10px 0 var(--fc-ink),0 16px 24px rgba(40,20,5,.3);
 --coin-face:radial-gradient(circle at 35% 30%,#FFE58A,#FFC94D 60%,#D89A1C)}
@media (min-height:470px){#bui{--top:10px;--bh:52px;--tile:72px;--pic:54px;--side:92px;--big:84px}}
#bui button{pointer-events:auto;font:inherit;color:inherit;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
#bui svg{display:block}
#bui .pic{display:inline-block;background-position:center;background-size:contain;background-repeat:no-repeat}
.bclay{border:3px solid var(--fc-ink);background:var(--face-cream);box-shadow:var(--depth-chip);border-radius:var(--fc-r-md);box-sizing:border-box}
.bbtn{display:flex;align-items:center;justify-content:center;padding:0;border:3px solid var(--fc-ink);background:var(--face-cream);box-shadow:var(--depth-chip);border-radius:50%;box-sizing:border-box;transition:transform .08s}
.bbtn:active{transform:translateY(4px);box-shadow:inset 0 3px 0 rgba(0,0,0,.12),0 1px 0 var(--rim-chip),0 2px 0 var(--fc-ink)}
#bBack{position:absolute;left:8px;top:var(--top);width:var(--bh);height:var(--bh)}#bBack img{width:74%;height:74%;object-fit:contain;display:block}
#bJob{position:absolute;left:calc(16px + var(--bh));top:var(--top);height:var(--bh);display:flex;align-items:center;gap:8px;padding:0 12px 0 6px;border-radius:999px}
#bJob .ball{width:calc(var(--bh) - 12px);height:calc(var(--bh) - 12px);display:flex}#bJob .ball svg,#bJob .ball img{width:100%;height:100%}
#bJob .ball.two{width:calc(2 * var(--bh) - 20px)}#bJob .ball.two img{width:50%}
#bJob b{font:700 17px/1 var(--fc-font-head);white-space:nowrap}
#bCount{position:absolute;top:var(--top);height:var(--bh);display:flex;align-items:center;gap:6px;padding:0 12px 0 6px;font:700 20px/1 var(--fc-font-head);white-space:nowrap;border-radius:999px}
#bCount>svg{width:calc(var(--bh) - 12px);height:calc(var(--bh) - 12px)}#bCount small{font:500 16px/1 var(--fc-font-body);opacity:.75}
#bCount.shake{animation:bShake .45s}#bCount.bump{animation:bBump .35s}
@keyframes bShake{20%{transform:translateX(-6px)}40%{transform:translateX(6px)}60%{transform:translateX(-4px)}80%{transform:translateX(3px)}}
@keyframes bBump{40%{transform:scale(1.14)}}
#bStars{position:absolute;top:var(--top);height:var(--bh);display:flex;align-items:center;gap:4px;padding:0 8px 0 6px;border-radius:999px}
#bStars .ss{position:relative;display:flex;align-items:center;gap:1px;height:100%;padding:0 2px 0 9px}
#bStars .ss+.ss{border-left:2px dashed rgba(145,71,27,.3);margin-left:2px;padding-left:11px}
#bStars .st{position:absolute;left:0;top:1px;width:19px;height:19px;z-index:2;filter:drop-shadow(0 1px 0 rgba(58,31,8,.35))}
#bStars .ss+.ss .st{left:3px}
#bStars .st svg{width:100%;height:100%}
#bStars .gi{width:calc(var(--bh) - 14px);height:calc(var(--bh) - 14px)}
#bStars .ss b{font:700 17px/1 var(--fc-font-head);margin-left:2px;white-space:nowrap}
#bStars .ss.over b{color:#C93A3F}
#bStars .ss.capped .gi{opacity:.45;filter:grayscale(.8)}
#bStars .ss.got{animation:bPop .45s both}
.gi{position:relative;display:inline-block;flex:0 0 auto}
.gi img{width:100%;height:100%;object-fit:contain;display:block}
.gi .gb{position:absolute;display:flex;align-items:center;justify-content:center}
.gi .gb.no{inset:-6%}.gi .gb.no svg{width:100%;height:100%}
.gi .gb.only{right:-14%;bottom:-12%;width:52%;height:52%}.gi .gb.only svg{width:100%;height:100%}
.gi .gb.num{right:-18%;bottom:-14%;min-width:20px;height:20px;padding:0 2px;border-radius:999px;border:2px solid var(--fc-ink);background:#FFF8EC;box-sizing:border-box}
.gi .gb.num b{font:700 16px/1 var(--fc-font-head);color:var(--fc-ink)!important;margin:0!important}
#fcqChip.bchip{top:var(--top);right:8px;left:auto;height:var(--bh)}
#bMute{position:absolute;top:var(--top);width:var(--bh);height:var(--bh)}#bMute svg{width:62%;height:62%}#bMute.off{background:var(--face-off)}
#bTray{position:absolute;left:12px;bottom:7px;display:flex;align-items:flex-end;gap:7px;transition:opacity .2s}
#bTray::before{content:'';position:absolute;left:-7px;right:-7px;top:-3px;bottom:-7px;border-radius:16px;background:var(--fc-wood);border:2.5px solid var(--fc-ink);box-shadow:inset 0 2px 0 rgba(255,231,190,.4),0 2px 0 var(--fc-ink);z-index:-1}
#bTray.off .btile{opacity:.6;filter:grayscale(.7)}
#bTray .sep{align-self:stretch;width:4px;margin:4px 2px 2px;border-radius:2px;background:rgba(58,31,8,.35)}
.btile{position:relative;width:var(--tile);height:var(--tile);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:2px;border:3px solid var(--rim-wood);border-radius:14px;
 background:var(--face-cream);box-shadow:var(--depth-tile);box-sizing:border-box;margin-bottom:5px;transition:transform .12s}
.btile .pic{width:var(--pic);height:var(--pic);background:center/contain no-repeat;flex:0 0 auto}
.btile .pic.m-rampL{width:calc(var(--pic) * 1.12);height:calc(var(--pic) * .62)}
.btile .pic.m-plank{width:calc(var(--pic) * 1.08)}
.pic.flip{transform:scaleX(-1)}
.btile .bd{position:absolute;right:-6px;bottom:-7px;min-width:26px;height:26px;padding:0 3px;display:flex;align-items:center;justify-content:center;box-sizing:border-box;border-radius:999px;border:2px solid var(--fc-ink);z-index:2}
.btile .bd b{font:700 16px/1 var(--fc-font-head);color:var(--fc-ink)}
.btile .bd.coin{background:var(--coin-face);box-shadow:inset 0 -2px 0 rgba(140,90,10,.35)}
.btile .bd.bag{border-radius:10px 10px 12px 12px;background:radial-gradient(circle at 40% 35%,#F2D2A0,#D9A866 70%,#B88442);box-shadow:inset 0 2px 0 rgba(255,255,255,.4)}
.btile .bd.bag::before{content:'';position:absolute;left:50%;top:-6px;width:12px;height:6px;margin-left:-6px;border:2px solid var(--fc-ink);border-bottom:0;border-radius:6px 6px 0 0;background:#D9A866;box-sizing:border-box}
.btile .dir{position:absolute;right:-7px;top:-8px;width:24px;height:24px;border-radius:50%;border:2.5px solid var(--fc-ink);background:#FFF1B8;display:flex;align-items:center;justify-content:center;box-sizing:border-box;z-index:2}
.btile .dir svg{width:16px;height:16px}
.btile.on{border-color:#C98A12;transform:translateY(-6px);box-shadow:0 0 0 4px var(--sel),inset 0 3px 0 #fff,0 3px 0 var(--rim-wood),0 5px 0 var(--fc-ink),0 8px 14px rgba(200,140,10,.45);background:linear-gradient(#FFFBEF,#FFF1C8)}
.btile.empty{background:var(--face-off)}.btile.empty .pic{filter:grayscale(.9);opacity:.5}
.btile:active{transform:translateY(3px)}
.btile.er{border-color:var(--rim-teal);background:var(--face-teal);box-shadow:inset 0 3px 0 rgba(255,255,255,.45),inset 0 -4px 0 rgba(20,90,70,.3),0 3px 0 var(--slab-teal),0 5px 0 var(--fc-ink)}
.btile.er .pic{width:calc(var(--pic) * 1.08);height:calc(var(--pic) * 1.08)}
.btile.er.on{background:linear-gradient(#7FE6D0,#4AD0B4);box-shadow:0 0 0 4px var(--sel),inset 0 3px 0 rgba(255,255,255,.5),0 3px 0 var(--slab-teal),0 5px 0 var(--fc-ink),0 8px 14px rgba(20,120,100,.45)}
#bSide{position:absolute;right:8px;bottom:9px;width:var(--side);display:flex;flex-direction:column;align-items:center;gap:9px}
#bSide .row2{display:flex;gap:8px}
.bsq{width:calc(var(--bh) + 2px);height:calc(var(--bh) + 2px);border-radius:16px;background:var(--fc-wood);box-shadow:var(--depth-secondary);border-color:var(--fc-ink)}
.bsq:active{box-shadow:inset 0 3px 0 rgba(0,0,0,.15),0 1px 0 var(--slab-wood),0 2px 0 var(--fc-ink)}
#bHint svg{width:66%;height:66%}#bUndo img{width:70%;height:70%;object-fit:contain;display:block}
#bUndo.dis{background:var(--face-off);box-shadow:inset 0 2px 0 rgba(255,255,255,.4),0 3px 0 #9E8B78,0 5px 0 var(--fc-ink)}#bUndo.dis img{opacity:.45;filter:grayscale(1)}
.bbig{width:var(--side);height:var(--big);border-radius:24px;flex-direction:column;gap:1px}
.bbig svg{width:calc(var(--big) - 30px);height:calc(var(--big) - 30px)}.bbig span{font:700 16px/1.05 var(--fc-font-head);white-space:nowrap}
#bHammer{background:var(--face-sun);box-shadow:var(--depth-primary)}
#bLever{background:var(--face-teal);box-shadow:var(--depth-teal)}
#bAgain{background:var(--face-sky);box-shadow:var(--depth-sky)}
.bbig:active{transform:translateY(6px);box-shadow:inset 0 3px 0 rgba(0,0,0,.12),0 2px 0 var(--fc-ink)!important}
#bEdit{height:calc(var(--big) - 14px);background:var(--fc-wood);box-shadow:var(--depth-secondary);border-radius:18px}
#bEdit span{color:#FFF8EC;text-shadow:0 2px 0 var(--fc-ink)}
#bEdit svg{width:calc(var(--big) - 42px);height:calc(var(--big) - 42px)}
#bSide .hide{display:none}
.bbig.go{animation:bGo 1s ease-in-out 2}
@keyframes bGo{50%{transform:scale(1.08)}}
#bToast{position:absolute;left:50%;top:calc(var(--top) + var(--bh) + 12px);transform:translateX(-50%);max-width:min(460px,62vw);display:flex;align-items:center;gap:10px;padding:8px 16px;font:600 17px/1.3 var(--fc-font-body);opacity:0;transition:opacity .25s;pointer-events:none;z-index:15;border-radius:999px}
#bToast svg,#bToast .pic,#bToast .gi,#bToast .bust{width:36px;height:36px;flex:0 0 auto;background:center/contain no-repeat}
#bToast.show{opacity:1}
.bfly{position:fixed;z-index:40;width:44px;height:44px;margin:-22px 0 0 -22px;background:center/contain no-repeat;pointer-events:none;filter:drop-shadow(0 3px 2px rgba(40,20,5,.35))}
.bmodal.alb{z-index:30}
.bmodal{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(58,31,8,.3);pointer-events:auto;z-index:20}
.bpair{display:flex;align-items:center;justify-content:center;gap:16px;max-width:98vw}
.bcard{position:relative;display:flex;flex-direction:column;align-items:center;gap:8px;padding:14px 18px 16px;max-width:min(580px,calc(100vw - 190px));max-height:calc(100vh - 28px);overflow:auto;text-align:center;
 border:3px solid var(--fc-ink);border-radius:22px;background:var(--face-cream);box-shadow:var(--depth-card);outline:4px solid var(--rim-wood);outline-offset:-9px}
.bcard h2{margin:0;font:700 22px/1.2 var(--fc-font-head)}
.bcard .lesson{font:600 17px/1.35 var(--fc-font-body);max-width:30em}
.bcard .row{display:flex;align-items:stretch;justify-content:center;gap:8px;flex-wrap:wrap;font:600 17px/1.3 var(--fc-font-body)}
.bcard .info{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;padding:5px 10px;border-radius:14px;background:#FFFDF6;border:2px solid rgba(145,71,27,.25);box-shadow:inset 0 -3px 0 rgba(145,71,27,.08)}
.bcard .info b{font:700 17px/1.2 var(--fc-font-head)}.bcard .info small{font:500 16px/1.2 var(--fc-font-body);opacity:.8}
.bcard .info>svg:not(.gap){width:44px;height:44px}.bcard .info .bimg{width:46px;height:46px}
.bgoals{display:flex;justify-content:center;width:100%}
.bcard .actions{display:flex;align-items:center;justify-content:center;gap:10px;flex-wrap:wrap}
.bround{width:50px;height:50px}.bround svg{width:66%;height:66%}
@media (max-height:470px){
 .bcard{gap:6px;padding:9px 14px 11px;max-width:min(590px,calc(100vw - 150px))}
 .bcard h2{font-size:19px}.bcard .lesson{font-size:16px;line-height:1.25}
 .bcard .row{gap:6px}.bcard .info{padding:3px 8px;gap:2px}
 .bcard .info>svg:not(.gap){width:34px;height:34px}.bcard .info .bimg{width:36px;height:36px}.bcard .exr svg{width:30px;height:30px}
 .bgo{min-height:46px}.bgo svg{width:28px;height:28px}.bround{width:46px;height:46px}
 .bcard .newh{font-size:22px}.bcard .new .pic{width:38px;height:38px}
 .balbum .slot{width:74px!important;height:74px!important}
}
.bcard .news{display:grid;grid-template-columns:1fr;gap:6px;width:100%}
.bcard.wide{width:min(600px,calc(100vw - 160px))}.bcard.wide .news{grid-template-columns:1fr 1fr}
.bcard .new{flex-direction:row;justify-content:flex-start;gap:8px;text-align:left;padding:4px 10px}
.bcard .new .pic{width:46px;height:46px;flex:0 0 auto}.bcard .new .pic.m-rampL{width:54px;height:32px}
.bcard .new b{display:block;font:700 17px/1.2 var(--fc-font-head)}.bcard .new small{display:block;font:500 16px/1.25 var(--fc-font-body)}
.bcard .flipnote{display:flex;align-items:center;gap:6px;font:600 16px/1.2 var(--fc-font-body)}.bcard .flipnote svg{width:26px;height:26px}
.bcard .newh{font:800 26px/1.1 var(--fc-font-head);color:#E5484D;letter-spacing:.02em}
.bgo{display:flex;align-items:center;gap:8px;min-height:54px;padding:0 20px 0 12px;border-radius:var(--fc-r-pill);border:3px solid var(--fc-ink);background:var(--face-teal);box-shadow:var(--depth-teal);font:700 19px/1 var(--fc-font-head)!important;color:var(--fc-ink);margin-bottom:9px}
.bgo svg{width:34px;height:34px}.bgo:active{transform:translateY(6px);box-shadow:inset 0 3px 0 rgba(0,0,0,.12),0 2px 0 var(--fc-ink)}
.bgo.alt{background:var(--face-cream);box-shadow:var(--depth-chip)}
.bribbon{position:relative;margin:-2px 0 2px;padding:4px 26px 6px;font:700 22px/1.1 var(--fc-font-head);color:var(--fc-ink);background:linear-gradient(#FFE58A,#FFC94D 60%,#F2AE25);border:3px solid var(--fc-ink);border-radius:10px;box-shadow:inset 0 3px 0 rgba(255,255,255,.5),0 4px 0 var(--slab-sun),0 6px 0 var(--fc-ink)}
.bres{display:flex;gap:8px;justify-content:center;width:100%}
.bres .rs{flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:center;gap:4px;padding:6px 6px 8px;border-radius:14px;background:#FFFDF6;border:2px solid rgba(145,71,27,.25)}
.bres .rs+.rs{border-left-style:dashed}
.bres .top{position:relative;display:flex;align-items:center;gap:12px}
.bres .bs>svg{width:48px;height:48px}.bres .bs{position:relative;display:block;animation:bPop .45s both}
.bres .mk{position:absolute;right:-9px;bottom:-5px;width:24px;height:24px}.bres .mk svg{width:100%;height:100%}
.bres .gi{width:40px;height:40px}
.bres .rs.miss .gi{opacity:.5;filter:grayscale(.6)}
.bres .why{font:600 16px/1.25 var(--fc-font-body);overflow-wrap:break-word;text-wrap:balance}
.bres .rs.miss .why{color:#8A5A3A}
@keyframes bPop{0%{transform:scale(0)}70%{transform:scale(1.2)}100%{transform:scale(1)}}
.bwell b{font:700 20px/1.2 var(--fc-font-head);color:#2F7D3A}
.bpay .info{flex-direction:row!important;gap:8px}.bpay svg{width:34px!important;height:34px!important}
.balbum{display:grid;grid-template-columns:repeat(3,auto);gap:8px 12px;padding:10px 16px;border-radius:16px;background:linear-gradient(90deg,#E9D2A8,#F3E2C2 46%,#C9A777 50%,#F3E2C2 54%,#E9D2A8);border:3px solid var(--rim-wood);box-shadow:inset 0 3px 0 rgba(255,255,255,.4)}
.balbum .slot{position:relative;width:92px;height:92px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:rgba(145,71,27,.12);box-shadow:inset 0 3px 6px rgba(90,45,12,.25)}
.balbum .slot img{width:94%;height:94%;object-fit:contain}
.balbum .slot.got{background:none;box-shadow:none}.balbum .slot.got img{filter:drop-shadow(0 3px 2px rgba(40,20,5,.3))}
.balbum .slot.miss img{filter:brightness(0);opacity:.28}
.balbum .slot.lock img{opacity:.85}
.balbum .q{position:absolute;font:700 26px/1 var(--fc-font-head);color:#FFF8EC;text-shadow:0 2px 0 rgba(58,31,8,.6)}
.bcount{font:700 18px/1 var(--fc-font-head)}
#bRotate{display:none;position:fixed;inset:0;z-index:200;background:var(--fc-paper);color:var(--fc-ink);flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;text-align:center;pointer-events:auto}
#bRotate b{font:700 26px/1.25 var(--fc-font-head)}#bRotate small{font:500 17px/1.5 var(--fc-font-body);color:#7a5a3a;max-width:21em}
#bRotate .ph{width:84px;height:140px;border:5px solid var(--fc-ink);border-radius:18px;background:var(--fc-sky);position:relative;animation:bPh 2.4s ease-in-out infinite;box-shadow:0 5px 0 var(--fc-ink)}
#bRotate .ph i{position:absolute;left:50%;bottom:8px;width:22px;height:5px;margin-left:-11px;border-radius:3px;background:var(--fc-ink)}
@keyframes bPh{0%,25%{transform:rotate(0)}55%,85%{transform:rotate(-90deg)}100%{transform:rotate(0)}}
@media (orientation:portrait){#bRotate{display:flex}}
#bJob.tight b{display:none}
#bCount.tight small{display:none}
`;

// V5 job card and oak HUD surfaces. The paper tile and pill button artwork come from the v4 dialogue kit.
const KIT = (n) => new URL(`../../art/bridge-v4/kit/${n}.svg`, import.meta.url).href;
const V5_CSS = `
#bui{--oak:url("${OAK_TILE}") 0 0/384px 384px repeat #B57A4E;--oakD:#3A1F08;--paperC:#F5E6D3;
 --rivet:radial-gradient(circle,#FFE6A6 0 1.6px,#B9862F 2.2px,#6E4A1A 3.2px,transparent 3.8px);
 --ring:inset 0 2px 0 rgba(255,224,173,.85),inset 0 -3px 0 rgba(90,52,20,.35),0 4px 0 #6E3F17,0 6px 0 #3A1F08,0 8px 10px rgba(40,20,5,.28)}
#bui .bcard{border:22px solid transparent;border-image:url("${KIT('panel-v2')}") 22 / 22px / 0 stretch;outline:0;border-radius:0;
 background:var(--paperC) url("${KIT('paper-tile')}") 0 0/256px 256px repeat;background-origin:padding-box;background-clip:padding-box;
 box-shadow:none;filter:drop-shadow(0 10px 14px rgba(40,20,5,.32));padding:4px 10px 6px}
#bui .bgo{border:solid transparent;border-width:0 28px;border-image:url("${KIT('btn-primary')}") 0 28 fill / 0 28px / 0 stretch;background:none;box-shadow:none;
 min-height:56px;padding:0 6px 4px 0;border-radius:0;color:#3A1F08;filter:drop-shadow(0 3px 2px rgba(40,20,5,.25))}
#bui .bgo.alt,#bui .bgo.bcream{border-image-source:url("${KIT('btn-secondary')}");background:none;box-shadow:none}
#bui .bgo:active{transform:translateY(3px);box-shadow:none}
#bui .bgo>svg{width:30px;height:30px}
#bui .bplate{position:relative;z-index:1;display:inline-flex;align-items:center;justify-content:center;min-height:38px;
 padding:0 22px;border:6px solid transparent;border-radius:20px;outline:2px solid var(--oakD);box-shadow:0 3px 5px #3a1f0860;
 background:url("${KIT('paper-tile')}") 0 0/256px 256px padding-box,var(--oak);
 font:700 clamp(20px,3.4vh,30px)/1.25 var(--fc-font-head);color:var(--fc-ink);white-space:nowrap}
#bui .bbtn,#bui .bsq{border:3px solid var(--oakD);border-radius:50%;box-shadow:var(--ring);
 background:radial-gradient(circle closest-side,#FFF8EC 0 70%,#E9D6B8 72%,transparent 74%),var(--oak)}
#bui .bsq{width:calc(var(--bh) + 6px);height:calc(var(--bh) + 6px)}
#bui #bMute.off{background:radial-gradient(circle closest-side,#E9DCC6 0 70%,#CDBAAA 72%,transparent 74%),var(--oak)}
#bui #bUndo.dis{background:radial-gradient(circle closest-side,#E9DCC6 0 70%,#CDBAAA 72%,transparent 74%),var(--oak);box-shadow:var(--ring)}
#bui #bJob,#bui #bCount,#bui #bStars{border:3px solid var(--oakD);border-radius:14px;box-shadow:var(--ring);
 background:var(--rivet) 3px 50%/8px 8px no-repeat,var(--rivet) calc(100% - 3px) 50%/8px 8px no-repeat,var(--oak);padding-left:12px;padding-right:12px}
#bui #bJob b,#bui #bCount{color:#3A1F08}
#bui #bJob .ball,#bui #bCount>svg{background:#FFF8EC;border-radius:50%;box-shadow:inset 0 0 0 2px rgba(90,52,20,.35)}
#bui #bStars .ss{background:#FFF8EC;border-radius:10px;height:calc(100% - 10px);box-shadow:inset 0 -2px 0 rgba(90,52,20,.18);padding-right:6px}
#bui #bStars .ss+.ss{border-left:0;margin-left:5px}
#bui #bTray::before{background:var(--rivet) 4px 6px/8px 8px no-repeat,var(--rivet) calc(100% - 4px) 6px/8px 8px no-repeat,var(--oak);border:3px solid var(--oakD);border-radius:14px;box-shadow:var(--ring)}
#bui .btile{border-color:var(--oakD);box-shadow:inset 0 3px 0 #fff,inset 0 -4px 0 rgba(145,71,27,.18),0 3px 0 #6E3F17,0 5px 0 #3A1F08}
#bui .btile.er{border-color:var(--oakD)}
#bui #bHammer{border-color:var(--oakD);background:linear-gradient(#D8ECA1,#A9D77E 58%,#6BAF5D);box-shadow:inset 0 3px 0 rgba(243,255,208,.8),inset 0 -5px 0 rgba(40,90,35,.3),0 6px 0 #3F7F3A,0 9px 0 #3A1F08,0 12px 16px rgba(40,20,5,.28)}
#bui #bEdit{background:var(--oak);border-color:var(--oakD)}
#bui #bSide{width:auto;align-items:flex-end}
#bui #bSide .row2{align-self:flex-end}
#bui .bbig{width:auto;min-width:calc(var(--side) * 1.75);height:calc(var(--big) - 4px);flex-direction:row;justify-content:flex-start;gap:8px;padding:0 16px 0 7px;border-radius:16px;border:3px solid #3A1F08}
#bui .bbig svg{box-sizing:border-box;flex:none;width:calc(var(--big) - 20px);height:calc(var(--big) - 20px);padding:4px;background:#FFF8EC;border:2.5px solid #3A1F08;border-radius:12px}
#bui .bbig span{font:700 clamp(17px,2.4vh,22px)/1 var(--fc-font-head);color:#3A1F08;text-shadow:none}
#bui #bHammer,#bui #bLever,#bui #bAgain{background:linear-gradient(#FFDA72,#FFC94D 55%,#F2AE25);box-shadow:inset 0 3px 0 rgba(255,246,200,.9),inset 0 -5px 0 rgba(150,90,0,.3),0 6px 0 #C77B09,0 9px 0 #3A1F08,0 12px 16px rgba(40,20,5,.28)}
#bui #bEdit{height:calc(var(--big) - 16px);min-width:calc(var(--side) * 1.35);background:linear-gradient(#FFF8EC,#F5E6D3);border-color:#3A1F08;box-shadow:inset 0 3px 0 #fff,inset 0 -4px 0 rgba(145,71,27,.15),0 4px 0 #B57A4E,0 6px 0 #3A1F08,0 8px 10px rgba(40,20,5,.22)}
#bui #bEdit svg{width:calc(var(--big) - 34px);height:calc(var(--big) - 34px);padding:2px;background:none;border:0}
#bui #bEdit span{font-size:clamp(16px,2.1vh,19px)}
#bui .bbig:active{transform:translateY(5px);box-shadow:inset 0 3px 0 rgba(0,0,0,.1),0 1px 0 #C77B09,0 3px 0 #3A1F08!important;transition:transform 70ms}
#bui .bbig.go{animation:bGo 1s ease-in-out 2;transform-origin:100% 100%}
@media (max-height:470px){#bui .bbig{min-width:0;width:calc(var(--side) + 18px);height:calc(var(--big) + 4px);flex-direction:column;justify-content:center;gap:2px;padding:3px 2px}#bui .bbig svg{width:calc(var(--big) - 32px);height:calc(var(--big) - 32px);padding:2px;border-radius:9px}#bui .bbig span{font-size:16px}#bui #bEdit{min-width:0;height:calc(var(--big) - 6px)}#bui #bEdit svg{width:22px;height:22px}}
#bui .bmodal.bask .bcard{max-width:min(520px,calc(100vw - 40px));text-align:center}
#bui .askp{display:flex;align-items:center;gap:8px;justify-content:center;margin:6px 4px 14px;font:600 18px/1.35 var(--fc-font-body)}
#bui #bStars .ss b .par{opacity:.6}
#bui .askrow{display:flex;gap:12px;justify-content:center;flex-wrap:wrap}
#bui .bmodal.bintro{z-index:27}
#bui .bcard.bwo,#bui .bcard.bboard{border:3px solid var(--oakD);border-image:none;border-radius:24px;
 background:var(--oak);box-shadow:inset 0 3px 0 #ffe0adbf,inset 0 -4px 0 #3a1f0852,0 5px 0 #6e3f17}
#bui .bcard.bwo{box-sizing:border-box;width:min(960px,calc(100vw - 28px),calc(180vh - 32px));max-width:none;
 max-height:calc(100vh - 20px);padding:6px clamp(9px,2vw,24px) 8px;gap:0;overflow:visible}
#bui .bwo .bplate{flex:none;margin-bottom:-14px}
#bui .bnote{box-sizing:border-box;position:relative;width:100%;min-height:0;display:flex;flex-direction:column;padding:20px clamp(8px,2vw,24px) 8px;border-radius:13px;
 background:var(--paperC) url("${KIT('paper-tile')}") 0 0/256px repeat;box-shadow:0 3px 5px #3a1f085e}
#bui .bnote::before,#bui .bnote::after{content:'';position:absolute;top:8px;width:clamp(12px,2.5vh,20px);aspect-ratio:1;border-radius:50%;
 background:radial-gradient(circle at 32% 26%,#fff2bb,#edc163 35%,#ad701e 72%,#663912);box-shadow:0 2px 3px #3a1f0870}
#bui .bnote::before{left:12px}#bui .bnote::after{right:12px}
#bui .bwo .bobj{margin:0;font:700 clamp(18px,4.8vh,36px)/1.2 var(--fc-font-head);text-wrap:balance}
#bui .bjobpic{margin:2px auto 6px;width:min(100%,calc(clamp(96px,calc(35vh - 11px),334px) * 9 / 4));aspect-ratio:9/4;flex:none}
#bui .bjobpic img{display:block;width:100%;height:100%;border-radius:10px;object-fit:contain}
#bui.band-c .bjobpic img{object-fit:cover;object-position:center 55%}
#bui .bwo .bobj,#bui .bwo .bgoals{flex:none}
#bui .bwo .bgoals{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
#bui .bwo .bgoals .gl{display:grid;grid-template-rows:auto 1fr;justify-items:center;gap:2px;
 padding:4px 6px;border:1px solid #3A1F08;border-radius:8px;background:#FFF8EC;color:#3A1F08}
#bui .bgoal-line{display:flex;align-items:center;justify-content:center;gap:6px;width:100%;min-width:0}
#bui .bwo .bgoals .gl .gi{width:clamp(30px,8.8vh,44px);height:clamp(30px,8.8vh,44px);flex:none}
#bui .bwo .bgoals .gl small{display:block;font:700 clamp(18px,4.8vh,20px)/1.2 var(--fc-font-head);text-wrap:balance}
#bui .bwo .bgoals .gl small b{font:inherit}
#bui .bstep{display:inline-flex;flex:0 0 auto;gap:2px;--step-size:clamp(18px,6.4vh,32px)}
#bui .bstep .star{display:block;width:var(--step-size);height:var(--step-size)}
#bui .bstep .star svg{display:block;width:100%;height:100%}
#bui .bwo .bgo{flex:none;justify-content:center;min-width:clamp(160px,31vw,310px);min-height:clamp(44px,8.4vh,72px);margin:4px 0 0;
 font-size:clamp(20px,4.1vh,35px)!important}
#bui .bwo .bgo:focus-visible{outline:3px solid var(--fc-ink);outline-offset:2px;border-radius:999px}
#bui .bgo>span+svg{margin-left:2px}
#bui .bmodal.bdim{background:radial-gradient(ellipse at 50% 45%,rgba(40,22,6,.18),rgba(30,16,4,.55))}
#bui .bpair.bp4{position:relative;width:100%;justify-content:center}
#bui .bboard{overflow:visible;gap:8px;box-sizing:border-box;width:min(720px,calc(100vw - 32px),calc(115vh + 218px));max-width:none;max-height:none;padding:8px 16px;transform-origin:50% -60vh;animation:bDrop 1s cubic-bezier(.25,.9,.3,1) both}
@keyframes bDrop{0%{transform:translateY(-105vh) rotate(-3deg)}45%{transform:translateY(10px) rotate(2.2deg)}62%{transform:translateY(-4px) rotate(-1.3deg)}78%{transform:translateY(2px) rotate(.6deg)}90%{transform:rotate(-.2deg)}100%{transform:none}}
#bui .bboard .rope{position:absolute;bottom:100%;height:100vh;width:8px;border-radius:4px;border:2px solid #5A3414;box-sizing:border-box;
 background:repeating-linear-gradient(160deg,#E2B67A 0 5px,#A8723D 5px 9px)}
#bui .bboard .rope.l{left:16%}#bui .bboard .rope.r{right:16%}
#bui .bboard .rope::after{content:'';position:absolute;left:50%;bottom:-12px;width:16px;height:16px;margin-left:-8px;border-radius:50%;background:radial-gradient(circle at 35% 35%,#FFE6A6,#C9962F 60%,#6E4A1A);border:2px solid #3A1F08;box-sizing:border-box}
#bui .bbigs{display:flex;align-items:flex-end;justify-content:center;gap:12px;position:relative;z-index:3;height:clamp(82px,25.6vh,160px);flex:none}
#bui .bbig-star{position:relative;display:block;width:clamp(62px,18.2vh,124px);aspect-ratio:1;animation:bStarIn .55s var(--d) both}
#bui .bbig-star[data-star="2"]{width:clamp(72px,21.3vh,144px);transform:translateY(-6px)}
#bui .bbig-star svg{width:100%;height:100%;filter:drop-shadow(0 3px 0 rgba(58,31,8,.45))}
#bui .bbig-star:not(.got) svg{filter:drop-shadow(0 2px 0 rgba(58,31,8,.3))}
#bui .bbig-star.got::after{content:'';position:absolute;inset:-14px;border-radius:50%;pointer-events:none;
 background:radial-gradient(circle,#FFF6C8 0 2px,transparent 3px) 0 0/14px 14px,radial-gradient(circle,rgba(255,230,140,.75),transparent 62%);animation:bSpark .7s calc(var(--d) + .2s) both}
@keyframes bStarIn{0%{transform:translate(0,60px) scale(2.4) rotate(-40deg);opacity:0}60%{transform:scale(.88) rotate(8deg);opacity:1}80%{transform:scale(1.08)}100%{transform:none;opacity:1}}
#bui .bbig-star[data-star="2"]{animation-name:bStarIn2}
@keyframes bStarIn2{0%{transform:translate(0,60px) scale(2.4) rotate(-40deg);opacity:0}60%{transform:translateY(-6px) scale(.88);opacity:1}80%{transform:translateY(-6px) scale(1.08)}100%{transform:translateY(-6px);opacity:1}}
@keyframes bSpark{0%{opacity:0;transform:scale(.3)}40%{opacity:1}100%{opacity:0;transform:scale(1.5) rotate(30deg)}}
#bui .bbhead{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;position:relative}
#bui .bboard .bribbon{margin:0}
#bui .bboard .bpay,#bui .bboard .bwell{display:inline-flex;align-items:center;gap:4px;padding:2px 10px 2px 4px;border-radius:999px;background:#FFFDF6;border:2px solid rgba(145,71,27,.35);font:700 18px/1 var(--fc-font-head)}
#bui .bboard .bpay svg{width:28px!important;height:28px!important}
#bui .bboard .bres{display:grid;grid-auto-rows:1fr;gap:4px;width:100%;--step-size:clamp(18px,6.4vh,32px)}
#bui .bboard .bres .rs{display:grid;grid-template-columns:36px 40px calc(3 * var(--step-size) + 4px) minmax(0,1fr) 108px;align-items:center;column-gap:8px;padding:2px 8px;border-radius:12px;border:2px solid rgba(145,71,27,.22);background:var(--paperC) url("${KIT('paper-tile')}") 0 0/256px repeat;animation:bRow .3s calc(var(--rd, 1s)) both}
#bui .bboard .bres .rs+.rs{border-left-style:solid}
#bui .bboard .bres .rs:nth-child(2){--rd:1.12s}#bui .bboard .bres .rs:nth-child(3){--rd:1.24s}
@keyframes bRow{from{opacity:0;transform:translateX(-10px)}to{opacity:1;transform:none}}
#bui .bboard .bs{position:relative;flex:0 0 auto;width:28px;height:28px;border-radius:50%;border:2px solid var(--fc-ink);box-sizing:border-box;display:flex;align-items:center;justify-content:center;background:#7CC36A;animation:none}
#bui .bboard .rs.miss .bs{background:#CDBAAA}
#bui .bboard .mk{position:static;width:18px;height:18px}
#bui .bboard .bres .gi{width:40px;height:40px}
#bui .bboard .bs{justify-self:center}
#bui .bboard .bstep{--step-size:inherit}
#bui .bstep .star path:first-child{stroke:#3A1F08}
#bui .bboard .why{text-align:left;font:700 clamp(18px,4.8vh,20px)/1.15 var(--fc-font-body);text-wrap:wrap}
#bui .bboard .retry{flex:0 0 auto;cursor:pointer;color:var(--fc-ink);pointer-events:auto;min-height:32px;font:700 16px/1 var(--fc-font-head);padding:4px 10px;border-radius:999px;background:linear-gradient(#FFE58A,#FFC94D);border:2px solid var(--fc-ink);box-shadow:0 2px 0 var(--slab-sun);white-space:nowrap}
#bui .bshelf{position:relative;display:flex;align-items:center;width:min(100%,620px);box-sizing:border-box;gap:8px;margin:4px 0 0;padding:6px 10px 8px;border-radius:12px;border:3px solid var(--oakD);box-shadow:var(--ring);
 background:var(--rivet) 4px 50%/8px 8px no-repeat,var(--rivet) calc(100% - 4px) 50%/8px 8px no-repeat,var(--oak)}
#bui .bshelf .bgo{flex:1.7 1 0;min-width:0;width:auto;height:46px;min-height:0;justify-content:center;gap:6px;padding:0 10px;margin:0;box-sizing:border-box;border-width:0 16px}#bui .bshelf .bgo span{white-space:nowrap}#bui .bshelf .bgo svg{width:20px;height:20px;flex:none}
#bui .bshelf .bround{flex:1 1 0;min-width:0;width:auto;height:46px;border-radius:999px;background:linear-gradient(#FFF8EC,#E9D6B8)}
#bui .bshelf .bround svg{width:34px;height:34px}
body:has(#bui .bmodal) .c-ghost-hand{display:none}
@media (max-height:420px){
 #bui .bboard{gap:4px;padding:4px 8px 8px}
 #bui .bbigs{height:clamp(80px,23vh,96px);margin-top:-6px}
 #bui .bboard .bres .rs{padding-block:0}
 #bui .bboard .bribbon{padding-block:2px 3px}
 #bui .bboard .bres{gap:3px}
 #bui .bboard .bpay,#bui .bboard .bwell{font-size:16px;line-height:1.2}
 #bui .bshelf{margin-top:0;padding:2px 8px 4px}
}
@media (prefers-reduced-motion:reduce){#bui .bboard,#bui .bbig-star,#bui .bboard .bres .rs{animation:none}#bui .bbig-star::after{display:none}}
@media (max-height:420px){#bui .bcard{border-width:16px;border-image-width:16px;padding:2px 8px 4px}#bui .balbum{gap:4px 10px;padding:6px 12px}#bui .balbum .slot{width:68px!important;height:68px!important}}
#bui #bToast{border:3px solid var(--oakD);background:var(--paperC) url("${KIT('paper-tile')}") 0 0/256px repeat;box-shadow:var(--ring)}
`;


// v6 look (default since 2026-12-15; ?look=v5 for the old one): GPT-drawn oak + cream kit, art/ui-v6 (cut from art/scene-v6/ui-wood*.png). Thai labels stay live text.
const UI6 = (n) => new URL(`../../art/ui-v6/${n}.webp`, import.meta.url).href;
const V6_CSS = `
#bui #bBack,#bui #bMute,#bui #bHint,#bui #bUndo,#bui #bUndo.dis,#bui #bMute.off{border:0;border-radius:50%;box-shadow:none;background:center/contain no-repeat;filter:drop-shadow(0 3px 2px rgba(40,20,5,.3))}
#bui #bBack{background-image:url("${UI6('r-exit')}")}#bui #bBack img,#bui #bMute svg,#bui #bHint svg,#bui #bUndo img{display:none}
#bui #bMute{background-image:url("${UI6('r-sound')}")}#bui #bMute.off{background-image:url("${UI6('r-mute')}")}
#bui #bHint{background-image:url("${UI6('r-hint')}")}#bui #bUndo{background-image:url("${UI6('r-undo')}")}
#bui #bUndo.dis{filter:grayscale(.75) opacity(.6)}
#bui #bBack:active,#bui #bMute:active,#bui #bHint:active,#bui #bUndo:active{transform:translateY(3px) scale(.97)}
#bui #bHammer,#bui #bLever,#bui #bAgain,#bui #bEdit{border:0;border-radius:0;box-shadow:none!important;background:center/100% 100% no-repeat;
 height:var(--big);width:calc(var(--big) * 3.29);min-width:0;padding:0 6% 3% calc(var(--big) * 1.02);justify-content:center;filter:drop-shadow(0 4px 3px rgba(40,20,5,.3))}
#bui #bHammer{background-image:url("${UI6('big-hammer')}")}#bui #bLever{background-image:url("${UI6('big-lever')}")}
#bui #bAgain{background-image:url("${UI6('big-again')}")}#bui #bEdit{background-image:url("${UI6('big-edit')}");height:calc(var(--big) * .8);width:calc(var(--big) * .8 * 3.29);padding-left:calc(var(--big) * .82)}
#bui #bHammer svg,#bui #bLever svg,#bui #bAgain svg,#bui #bEdit svg{display:none}
#bui #bHammer span,#bui #bLever span,#bui #bAgain span,#bui #bEdit span{font:800 clamp(17px,2.5vh,23px)/1 var(--fc-font-head);color:#4A2A0E;text-shadow:0 1px 0 rgba(255,246,200,.8)}
#bui #bEdit span{font-size:clamp(15px,2.1vh,19px)}
#bui .bbig:active{transform:translateY(4px);box-shadow:none!important}
@media (max-height:470px){#bui #bHammer,#bui #bLever,#bui #bAgain{width:calc(var(--big) * 3.29);height:var(--big);flex-direction:row;padding:0 6% 6% calc(var(--big) * 1.02)}#bui #bEdit{flex-direction:row;padding:0 6% 6% calc(var(--big) * .82)}}
#bui #bGoggles,#bui .bisl,#bui .balb{border:0;border-radius:50%;box-shadow:none;background:center/contain no-repeat;filter:drop-shadow(0 3px 2px rgba(40,20,5,.3))}
#bui #bGoggles{background-image:url("${UI6('r-goggles')}")}#bui .bisl{background-image:url("${UI6('r-island')}")}#bui .balb{background-image:url("${UI6('r-book')}")}
#bui #bGoggles svg,#bui .bisl svg,#bui .balb svg{display:none}
#bui #bJob,#bui #bCount,#bui #bStars,#bui #bTray::before{border-color:#7A4520;box-shadow:inset 0 2px 0 rgba(255,224,173,.85),inset 0 -3px 0 rgba(90,52,20,.3),0 4px 0 #8A4E1E,0 7px 8px rgba(40,20,5,.28)}
#bui #fcqChip.bchip{border:0;border-radius:0;box-shadow:none;background:center/100% 100% no-repeat url("${UI6('plate-s')}");padding:0 30px;min-width:calc(var(--bh) * 2.6);justify-content:center;filter:drop-shadow(0 3px 2px rgba(40,20,5,.3))}
@media (max-width:700px){#bui #fcqChip.bchip{padding:0 22px;min-width:calc(var(--bh) * 2.3)}}
#bui .btile,#bui .btile.er{border:0;border-radius:0;box-shadow:none;background:center/100% 100% no-repeat url("${UI6('slot')}");filter:drop-shadow(0 3px 2px rgba(40,20,5,.28))}
#bui .btile.on{border:0;box-shadow:none;background-image:url("${UI6('slot-on')}");filter:drop-shadow(0 6px 6px rgba(200,140,10,.45))}
#bui .btile .pic{transform:scale(.86)}#bui .btile .pic.flip{transform:scale(-.86,.86)}
#bui .bshelf .bround.bisl,#bui .bshelf .bround.balb{flex:0 0 auto;width:56px;height:56px;border:0;box-shadow:none;background:center/contain no-repeat;filter:drop-shadow(0 3px 2px rgba(40,20,5,.3))}
#bui .bshelf .bround.bisl{background-image:url("${UI6('r-island')}")}#bui .bshelf .bround.balb{background-image:url("${UI6('r-book')}")}
#bui .bshelf .bround:active{transform:translateY(3px) scale(.97)}
#bui #bHammer,#bui #bLever,#bui #bAgain{padding:0 4.5% 3% calc(var(--big) * .98)}#bui #bEdit{padding:0 4.5% 3% calc(var(--big) * .78)}
#bui #bHammer span,#bui #bLever span,#bui #bAgain span{font-size:calc(var(--big) * .4);letter-spacing:-.01em;width:100%;text-align:center}
#bui #bEdit span{font-size:calc(var(--big) * .34);width:100%;text-align:center}
#bui.ben #bHammer span,#bui.ben #bAgain span{font-size:calc(var(--big) * .3);white-space:nowrap}
#bui .bmodal .bgo[class*=" b6"]{--h6:clamp(46px,8.4vh,70px);position:relative;flex:0 0 auto;box-sizing:border-box;height:var(--h6);min-height:0;width:auto;min-width:calc(var(--h6) * 3.27);
 background:none;box-shadow:none;border-radius:0;border-style:solid;border-color:transparent;border-width:0 calc(var(--h6) * .3) 0 calc(var(--h6) * 1.01);
 border-image:url("${UI6('big-blank')}") 0 9% 0 31% fill / 0 calc(var(--h6) * .3) 0 calc(var(--h6) * 1.01) / 0 stretch;
 padding:calc(var(--h6) * .07) calc(var(--h6) * .12) 0 0;justify-content:center;
 font:800 calc(var(--h6) * .42)/1 var(--fc-font-head)!important;white-space:nowrap;color:#4A2A0E;filter:drop-shadow(0 3px 2px rgba(40,20,5,.3))}
#bui.ben .bmodal .bgo[class*=" b6"]{font-size:calc(var(--h6) * .36)!important}
#bui .bmodal .bgo[class*=" b6"] svg{display:none}#bui .bmodal .bgo[class*=" b6"] span{width:100%;text-align:center}
#bui .bmodal .bgo[class*=" b6"]::before{content:'';position:absolute;left:calc(var(--h6) * -.91);top:calc(var(--h6) * .09);width:calc(var(--h6) * .76);height:calc(var(--h6) * .76);background:center/contain no-repeat}
#bui .bmodal .bgo.b6play::before{background-image:url("${UI6('r-play')}")}#bui .bmodal .bgo.b6hint::before{background-image:url("${UI6('r-hint')}")}
#bui .bmodal .bgo.b6pen{border-image-source:url("${UI6('big-edit')}");font-size:calc(var(--h6) * .36)!important}#bui .bmodal .bgo.b6pen::before{content:none}
#bui .bmodal .bgo.b6plain{min-width:calc(var(--h6) * 2.6);border-width:0 calc(var(--h6) * .5);border-image:url("${UI6('banner')}") 0 18% fill / 0 calc(var(--h6) * .5) / 0 stretch;padding:calc(var(--h6) * .07) 0 0}
#bui .bmodal .bgo.b6plain::before{content:none}
#bui .bmodal .bgo[class*=" b6"]:active{transform:translateY(3px)}
#bui .bboard .retry{background:linear-gradient(#FFDD6E,#F6B92E);border:2px solid #7A4520;color:#4A2A0E;box-shadow:0 3px 0 #7A4520}
#bui .bshelf .bgo,#bui .bshelf .bgo.bcream{position:relative;flex:0 0 auto;height:56px;width:calc(56px * 3.27);border:0;border-image:none;background:center/100% 100% no-repeat url("${UI6('big-blank')}");
 padding:0 5% 3% 54px;justify-content:center;filter:drop-shadow(0 3px 2px rgba(40,20,5,.3))}
#bui .bshelf .bgo.breplay{background-image:url("${UI6('big-blank-cream')}");padding-left:60px}
#bui .bshelf .bgo.breplay::before{content:'';position:absolute;left:0;top:0;width:56px;height:56px;background:0 0/calc(56px * 3.27) 56px no-repeat url("${UI6('big-again')}");clip-path:circle(24px at 27px 27px)}
#bui .bshelf .bgo svg{display:none}
#bui .bshelf .bgo:not(.breplay)::before{content:'';position:absolute;left:6px;top:5px;width:42px;height:42px;background:center/contain no-repeat url("${UI6('r-next')}")}
#bui .bshelf .bgo span{font:800 22px/1 var(--fc-font-head);color:#4A2A0E;width:100%;text-align:center}
#bui .bshelf .bgo:active{transform:translateY(3px)}
`;

export function createUI(root, o) {
  const C = o.band === 'c', en = o.lang === 'en';
  beamTray = C;
  const L0 = WORDS[o.lang] || WORDS.th, A = o.band === 'a', L = A ? L0 : { ...L0, eraser: L0.eraserB, r_erase: L0.r_eraseB, r_tap2: L0.r_tap2B }, job = o.job, goals = o.goals || [];
  if (C) Object.assign(L, en ? { road: 'Road plank', wood: 'Wood beam', iron: 'Iron beam', eraser: 'Remove selected beam', rope: 'Rope' } :
    { road: 'แผ่นถนน', wood: 'คานไม้', iron: 'คานเหล็ก', eraser: 'ลบคานที่เลือก', rope: 'เชือก' });
  if (!document.getElementById('bui2Style')) { const s = document.createElement('style'); s.id = 'bui2Style'; s.textContent = CSS + V5_CSS + (LOOK6 ? V6_CSS : ''); document.head.appendChild(s); }
  addChipStyle();
  root.id = 'bui'; root.className = (A ? 'band-a' : C ? 'band-c band-b' : 'band-b') + (en ? ' ben' : ''); root.innerHTML = '';
  const sound = name => o.sound?.(name);
  root.addEventListener('click', e => {
    const button = e.target.closest('button');
    if (!button || button.disabled) return;
    if (button.id === 'bHint') sound('hint-pip');
    else if (button.closest('#bTray')) sound('ui-tick');
    else if (!button.dataset.quiet) sound('ui-tap');
  }, true);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const button = (id, cls, html, label, fn) => { const b = el('button', cls, html); b.type = 'button'; if (id) b.id = id; b.setAttribute('aria-label', label); b.addEventListener('click', fn); return b; };
  const coins = (n) => `${n} ${n === 1 && o.lang === 'en' ? 'coin' : L.coins}`;
  const call = (k, ...a) => { try { return o[k] && o[k](...a); } catch (e) { console.error(e); } };
  const goalText = (g) => (g ? (g[o.lang] || g.th) : '');
  const parText = (g) => (g && g.n != null ? `≤${g.n}` : '');

  // ---- top bar: back (door arrow), job chip (ball / "?"), counter, star strip, mute, band chip ----
  root.appendChild(button('bBack', 'bbtn', `<img alt="" aria-hidden="true" src="${V3('tray-back')}">`, L.back, () => call('onBack')));
  const jobChip = el('div', 'bclay'); jobChip.id = 'bJob'; root.appendChild(jobChip);
  let ballShown = o.ball || '?';
  function paintJob() {
    const names = ballShown === '?' ? null : ballShown.split('+');
    const pic = names ? names.map(n => ballImg(n, 34)).join('') : icon('mystery');
    jobChip.innerHTML = `<span class="ball${names && names.length > 1 ? ' two' : ''}">${pic}</span>` + (A ? '' : `<b>${o.daily ? L.daily : L.job + ' ' + o.jobNo}</b>`);
    jobChip.setAttribute('aria-label', (o.daily ? L.daily : L.job + ' ' + o.jobNo) + ': ' + (names ? names.map(n => L['ball_' + n]).join(', ') : L.mystery));
    jobChip.setAttribute('role', 'img');
  }
  paintJob();
  const counter = el('div', 'bclay'); counter.id = 'bCount'; root.appendChild(counter);
  const stars = el('div', 'bclay'); stars.id = 'bStars'; stars.setAttribute('role', 'img'); if (goals.length) root.appendChild(stars);
  let starState = { got: null, over: false, capped: false };
  function paintStars() {
    stars.innerHTML = goals.map((g, i) => {
      const got = starState.got ? !!starState.got[i] : 'todo';
      const cls = 'ss' + (got === true ? ' got' : got === false ? ' miss' : '') + (i === 1 && starState.over ? ' over' : '') + (i === 2 && starState.capped ? ' capped' : '');
      return `<span class="${cls}" data-star="${g.star}"><i class="st">${icon('star', got)}</i>${goalPic(g.icon)}${i === 1 ? (starState.used != null && g.n != null ? `<b>${starState.used}<span class="par">/${g.n}</span></b>` : `<b>${parText(g)}</b>`) : ''}</span>`;
    }).join('');
    stars.setAttribute('aria-label', L.goals + ': ' + goals.map(g => goalText(g)).join(' · '));
  }
  paintStars();
  // Tap the goals strip: Beaver's paper reads every goal out in words.
  stars.style.pointerEvents = 'auto';
  stars.addEventListener('click', () => say(goals.map((g, i) => `${i + 1}. ${goalText(g)}`).join('  '), 5200));
  let muted = !!o.muted;
  const mute = button('bMute', 'bbtn', '', L.mute, () => { muted = !muted; paintMute(); call('onMute', muted); });
  const paintMute = () => { mute.innerHTML = muted ? icon('soundOff') : icon('sound'); mute.classList.toggle('off', muted); mute.setAttribute('aria-pressed', String(muted)); };
  paintMute(); root.appendChild(mute);
  const chip = button('fcqChip', 'fcq bchip', '', L.chip, () => openMenu());
  chip.dataset.fcqPrio = '0'; chip.style.pointerEvents = 'auto';
  chip.innerHTML = `<span>${BAND_LABEL[o.band]}</span><svg viewBox="0 0 24 24" fill="none" stroke="#4a2a0e" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>`;
  root.appendChild(chip);
  let menu = null, shade = null;
  const closeMenu = () => { if (menu) menu.remove(); if (shade) shade.remove(); menu = shade = null; };
  function openMenu() {
    if (menu) return closeMenu();
    shade = el('div'); shade.id = 'fcqShade'; shade.style.pointerEvents = 'auto'; shade.addEventListener('pointerdown', e => { e.preventDefault(); closeMenu(); });
    menu = el('div'); menu.id = 'fcqMenu'; menu.style.pointerEvents = 'auto';
    for (const b of ['a', 'b', 'c']) {
      const it = button(null, 'fcq' + (b === o.band ? ' on' : ''), `${BAND_LABEL[b]}<small style="font-size:16px">${L.age}</small>`, BAND_LABEL[b], () => {
        closeMenu();
        if (b !== o.band) call('onBand', b);
      });
      menu.appendChild(it);
    }
    // Grown-up setting: music and sound effects on/off (the round HUD button mutes only Beaver's voice).
    let fxOff = false;
    try { fxOff = localStorage.getItem('fc-bridge-sfx-off') === '1'; } catch (e) {}
    const en = o.lang === 'en';
    const fx = button(null, 'fcq' + (fxOff ? '' : ' on'), `${fxOff ? (en ? 'Music + sounds: off' : 'เพลงและเสียง: ปิด') : (en ? 'Music + sounds: on' : 'เพลงและเสียง: เปิด')}`, en ? 'Music and sounds' : 'เพลงและเสียง', () => {
      closeMenu();
      try { localStorage.setItem('fc-bridge-sfx-off', fxOff ? '0' : '1'); } catch (e) {}
      if (fxOff) call('onSfx', false), setTimeout(() => sound('ui-switch'), 60); else { sound('ui-switch'); setTimeout(() => call('onSfx', true), 160); }
    });
    fx.dataset.quiet = '1';
    menu.appendChild(fx);
    root.append(shade, menu);
    sound('ui-open');
    const r = chip.getBoundingClientRect();
    menu.style.top = (r.bottom + 8) + 'px'; menu.style.left = Math.max(6, Math.min(innerWidth - menu.offsetWidth - 6, r.right - menu.offsetWidth)) + 'px';
  }
  let left = Infinity, stock = {};
  function paintCounter() {
    if (A) counter.innerHTML = `${icon('bag')}<span>${left === Infinity ? '' : left}</span>`;
    else counter.innerHTML = `${icon('coin')}<span>${left === Infinity ? '' : left}</span><small>${L.left}</small>`;
    counter.setAttribute('aria-label', (A ? L.bag : L.coins) + ' ' + left);
  }
  const shakeCounter = () => { counter.classList.remove('shake'); void counter.offsetWidth; counter.classList.add('shake'); };
  const bumpCounter = () => { counter.classList.remove('bump'); void counter.offsetWidth; counter.classList.add('bump'); };

  // ---- tray: material crates | eraser ----
  const tray = el('div'); tray.id = 'bTray'; root.appendChild(tray);
  const list = (o.tray || []).slice();
  let selected = list[0] || null, mode = 'build';
  const dirs = { rampS: 'R', rampL: 'R' };
  function pick(m) {
    if (mode === 'testing' || mode === 'passed') return;
    if (mode !== 'build') return refuse(mode === 'result' ? 'again' : 'welded');
    if (m === 'eraser') { if (selected !== 'eraser') toast(`${matPic('eraser')}<span>${L.r_erase}</span>`, 1800); }
    else if (m === selected && isRamp(m)) { dirs[m] = dirs[m] === 'L' ? 'R' : 'L'; }
    else if (isRamp(m) && m !== selected) toast(`${matPic(m, dirs[m])}<span>${L.flip}</span>`, 1600);
    selected = m; paintTray(); call('onPick', m, dirs[m]);
  }
  function paintTray() {
    tray.innerHTML = '';
    tray.classList.toggle('off', mode !== 'build');
    for (const m of list) {
      const bd = tileBadge(o.band, m, { left, stock, prices: o.prices || {} });
      const p = (o.prices || {})[m] || 0;
      const label = L[m] + (A ? (bd.n != null ? ` ${bd.n}` : '') : ` ${coins(p)}`) + (C ? (en ? ' per cell' : ' ต่อช่อง') : '') + (isRamp(m) ? ' (' + (dirs[m] === 'L' ? '←' : '→') + ')' : '');
      const t = button(null, 'btile' + (m === selected ? ' on' : '') + (bd.empty ? ' empty' : ''), '', label, () => pick(m));
      t.innerHTML = matPic(m, dirs[m]) + (bd.n != null ? `<span class="bd ${bd.kind}"><b>${bd.n}</b></span>` : '') + (isRamp(m) ? `<span class="dir">${icon(dirs[m] === 'L' ? 'arrowL' : 'arrowR')}</span>` : '');
      t.setAttribute('aria-pressed', String(m === selected)); t.dataset.m = m; if (isRamp(m)) t.dataset.dir = dirs[m];
      tray.appendChild(t);
    }
    tray.appendChild(el('span', 'sep'));
    const er = button(null, 'btile er' + (selected === 'eraser' ? ' on' : ''), matPic('eraser'), L.eraser, () => C ? call('onTrash') : pick('eraser'));
    er.setAttribute('aria-pressed', String(selected === 'eraser')); er.dataset.m = 'eraser'; er.id = 'bEraser';
    tray.appendChild(er);
  }

  // ---- right column: hint + undo, edit, lever / hammer / rebuild ----
  const side = el('div'); side.id = 'bSide'; root.appendChild(side);
  const hint = button('bHint', 'bbtn bsq', icon('hint'), L.hint, () => call('onHint'));
  const undo = button('bUndo', 'bbtn bsq dis', `<img alt="" aria-hidden="true" src="${V3('tray-undo')}">`, L.undo, () => { if (mode !== 'build') return; if (!canUndo) return toast(`<img class="pic" alt="" src="${V3('tray-undo')}"><span>${L.r_undo}</span>`, 1400); call('onUndo'); });
  const edit = button('bEdit', 'bbtn bbig', icon('edit') + `<span>${L.edit}</span>`, L.edit, () => call('onEdit'));
  const lever = button('bLever', 'bbtn bbig', icon('lever') + `<span>${L.lever}</span>`, L.lever, () => call('onLever'));
  const hammer = button('bHammer', 'bbtn bbig', icon('hammer') + `<span>${L.hammer}</span>`, L.hammer, () => call('onHammer'));
  const again = button('bAgain', 'bbtn bbig', icon('again') + `<span>${L.again}</span>`, L.again, () => call('onAgain'));
  const goggles = C && button('bGoggles', 'bbtn bsq bround hide', icon('goggles'), en ? 'Force goggles' : 'แว่นดูแรง', () => call('onGoggles'));
  side.append(hint, undo);
  if (goggles) side.append(goggles);
  side.append(edit, lever, hammer, again);
  let canUndo = false;
  function setUndo(can) { canUndo = !!can; undo.classList.toggle('dis', !canUndo); undo.setAttribute('aria-disabled', String(!canUndo)); }
  function setMode(m) {
    mode = m;
    const show = { build: C ? [lever] : [hammer], welded: [edit, lever], testing: [], result: [again], passed: [] }[m] || [];
    for (const b of [edit, lever, hammer, again]) b.classList.toggle('hide', !show.includes(b));
    hint.classList.toggle('hide', m === 'testing' || m === 'passed');
    undo.classList.toggle('hide', m !== 'build');
    lever.classList.toggle('go', C ? m === 'build' : m === 'welded'); again.classList.toggle('go', m === 'result');
    paintTray();
  }

  // ---- toast ----
  const tst = el('div', 'bclay'); tst.id = 'bToast'; tst.setAttribute('aria-live', 'polite'); root.appendChild(tst);
  let tT = 0;
  const toastRect = () => { if (!tst.classList.contains('show')) return null; const r = tst.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
  const clearToast = () => { clearTimeout(tT); tst.classList.remove('show'); };
  function toast(html, ms = 2400) { tst.innerHTML = html; tst.classList.add('show'); clearTimeout(tT); tT = setTimeout(() => tst.classList.remove('show'), ms); }
  const say = (text, ms = 4200) => toast(`${icon('hint')}<span>${text}</span>`, ms);
  // a refused tap, said briefly; band a leads with the picture (the words are for the grown-up beside the child)
  function refuse(reason, limit, m) {
    if (reason !== 'loose') sound('refuse');
    if (reason === 'limit' && limit === 'bag') { shakeCounter(); return toast(`${icon('bag')}${icon('no')}<span>${L.r_bag}</span>`); }
    if (reason === 'limit' && limit === 'stock') { shakeCounter(); return toast(`${matPic(m)}${icon('no')}<span>${L[m]} ${L.r_stock}</span>`); }
    if (reason === 'limit' && limit === 'budget') { shakeCounter(); return toast(`${icon('coin')}${icon('no')}<span>${L.r_budget}</span>`); }
    if (reason === 'welded') return toast(`${icon('edit')}<span>${L.r_welded}</span>`);
    if (reason === 'again') return toast(`${icon('again')}<span>${L.r_again}</span>`);
    if (reason === 'air') return toast(`${matPic(m, dirs[m])}${icon('no')}<span>${L.r_air}</span>`, 3000);
    if (reason === 'blocked') return toast(`${matPic(m && m !== 'eraser' ? m : (list[0] || 'wood'), dirs[m])}${icon('no')}<span>${L.r_blocked}</span>`, 1600);
    if (reason === 'empty') return toast(`${matPic(list[0] || 'wood')}<span>${L.r_empty}</span>`);
    if (reason === 'loose') return toast(`${icon('warn')}<span>${L.r_loose}</span>`, 3200);
    if (reason === 'erase') return toast(`${matPic('eraser')}<span>${L.r_erase}</span>`, 1800);
    if (reason === 'tap2') return toast(`${matPic(m || 'wood', dirs[m])}${matPic('eraser')}<span>${L.r_tap2}</span>`, 2400);   // outside eraser mode: a 2nd tap takes it back
  }
  // a taken-back block flies from its cell (client x, y) into the bag / coin counter, which bumps
  function popBack(x, y, m) {
    sound('take-back');
    const f = el('div', 'bfly'); f.style.backgroundImage = `url('${matSrc(m)}')`; f.style.left = x + 'px'; f.style.top = y + 'px';
    root.appendChild(f);
    const c = counter.getBoundingClientRect(), tx = c.left + 24 - x, ty = c.top + c.height / 2 - y;
    const done = () => { f.remove(); bumpCounter(); };
    try {
      const an = f.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${tx * .5}px,${ty * .5 - 40}px) scale(.9)`, opacity: 1, offset: .45 },
        { transform: `translate(${tx}px,${ty}px) scale(.35)`, opacity: .6 }], { duration: 520, easing: 'ease-in' });
      an.onfinish = done; setTimeout(() => f.isConnected && done(), 900);
    } catch (e) { done(); }
  }

  // ---- portrait note ----
  const rot = el('div', '', `<div class="ph"><i></i></div><b>${L.turn}</b><small>${L.turnSub}</small>`); rot.id = 'bRotate'; rot.setAttribute('aria-live', 'polite'); root.appendChild(rot);

  // ---- modal cards ----
  function modal() {
    const m = el('div', 'bmodal'), pair = el('div', 'bpair'), c = el('div', 'bcard');
    pair.appendChild(c); m.appendChild(pair); return { m, c };
  }
  // Everything behind an open card is inert, so Tab or a stray tap cannot reach the board underneath.
  function openCard(card) {
    for (const n of root.children) if (n !== card && n.classList?.contains('bmodal')) n.inert = true;
    const watch = new MutationObserver(() => { if (!card.isConnected) { watch.disconnect(); for (const n of root.children) if (n.classList?.contains('bmodal')) n.inert = false; } });
    watch.observe(root, { childList: true });
    root.appendChild(card);
    sound('page');
  }
  const albumBtn = () => button(null, 'bbtn bround balb', icon('book'), L.album, () => showAlbum());
  function stepStars(count, got = true) {
    const star = `<span class="star">${icon('star', got)}</span>`;
    return `<span class="bstep" aria-hidden="true">${star.repeat(count)}</span>`;
  }
  function goalRow() {
    if (!goals.length) return '';
    return `<div class="bgoals" aria-label="${L.goals}">` + goals.map((g) => {
      const words = g.star === 1 ? (C ? goalText(g) : L.g1) : g.star === 2 ? `<b>${parText(g)}</b> ${A ? L.gBlocks : L.coins}` : goalText(g);
      return `<span class="gl" data-star="${g.star}" aria-label="${goalText(g)}">${stepStars(g.star)}<span class="bgoal-line">${goalPic(g.icon)}<small>${words}</small></span></span>`;
    }).join('') + '</div>';
  }
  function showIntro(done) {
    const { m, c } = modal();
    m.classList.add('bintro');
    c.classList.add('bwo');
    const cardId = job.template || job.id;
    const story = /^[abc][1-8]$/.test(cardId);
    const picture = story ? `${cardId[0]}-${cardId.slice(1)}` : ballShown === '?' ? 'mystery' : 'daily';
    const plate = o.daily ? L.daily : `${L.job} ${o.jobNo}`;
    c.innerHTML = `<span class="bplate">${plate}</span><div class="bnote"><h2 class="bobj">${objectiveText(job, ballShown, o.lang)}</h2>
      <div class="bjobpic"><img src="${JOB_PIC(picture)}" alt="" width="900" height="400"></div>${goalRow()}</div>`;
    c.appendChild(button(null, 'bgo b6play', L.start, L.start, () => { m.remove(); done && done(); }));
    openCard(m);
  }
  // Before the answer sketch: say plainly that it turns star 3 off, and let the child choose.
  function confirmSketch(yes) {
    const { m, c } = modal();
    m.classList.add('bask');
    const en = o.lang === 'en';
    c.innerHTML = `<div class="newh">${en ? 'Show the answer picture?' : 'ดูภาพเฉลยไหม?'}</div><p class="askp">${stepStars(1, false)}${en ? 'You can still pass, but star 3 will be off for this job.' : 'ยังผ่านด่านได้ แต่ดาวดวงที่ 3 ของด่านนี้จะหายไปนะ'}</p>`;
    const row = el('div', 'askrow');
    row.appendChild(button(null, 'bgo alt b6pen', en ? 'Try myself' : 'ลองเองก่อน', en ? 'Try myself' : 'ลองเองก่อน', () => { sound('ui-back'); m.remove(); }));
    row.appendChild(button(null, 'bgo b6hint', en ? 'Show me' : 'ดูภาพเฉลย', en ? 'Show me' : 'ดูภาพเฉลย', () => { sound('ui-confirm'); m.remove(); yes(); }));
    for (const b of row.querySelectorAll('button')) b.dataset.quiet = '1';
    c.appendChild(row); openCard(m);
  }
  // "ของใหม่!": the materials this job unlocks (first time in the band)
  function showNew(items, done) {
    const { m, c } = modal();
    if (items.length > 2) c.classList.add('wide');
    c.innerHTML = `<div class="newh">${L.newItem}</div><div class="news">` + items.map(k => `<div class="info new">${matPic(k, 'R')}<span><b>${L[k]}${A ? '' : ` · ${coins((o.prices || {})[k] || 0)}`}</b><small>${L['tip_' + k] || ''}</small></span></div>`).join('') + '</div>' +
      (items.some(isRamp) ? `<div class="flipnote">${icon('arrowL')}${icon('arrowR')}<span>${L.flip}</span></div>` : '');
    const go = button(null, 'bgo b6play', icon('play') + `<span>${L.ok}</span>`, L.ok, () => { m.remove(); done && done(); });
    c.appendChild(go); openCard(m);
  }
  // pass card: each star got / missed with its reason (ctl.starReasons), +wage only when the island will pay (wageDue),
  // next job / daily, back to the island, the sticker album
  // v4 result (pick B, 2026-12-04): a wooden signboard on two ropes drops in and swings to rest in the middle; three big
  // stars pop out above it one by one; a paper checklist row per star (tick / cross, goal picture, the reason, "Try again!"
  // on a miss); a wooden shelf of buttons: next (green), play again (cream), island and album (round).
  function showResult(msg, { next = null, paid = true, reasons = null } = {}) {
    const { m, c } = modal(); m.classList.add('bdim'); m.querySelector('.bpair').classList.add('bp4'); c.classList.add('bpass', 'bboard');
    const rs = reasons && reasons.length ? reasons : [0, 1, 2].map(i => ({ star: i + 1, got: i < (msg.stars || 0), why: null }));
    const big = rs.map((r, i) => `<span class="bbig-star${r.got ? ' got' : ''}" data-star="${r.star}" style="--d:${(.75 + i * .25).toFixed(2)}s">${icon('star', r.got)}</span>`).join('');
    const rows = rs.map((r, i) => {
      const g = goals[i];
      return `<div class="rs ${r.got ? 'got' : 'miss'}" data-star="${r.star}"><span class="bs"><span class="mk">${icon(r.got ? 'tick' : 'cross')}</span></span>${g ? goalPic(g.icon) : '<span></span>'}${stepStars(r.star, r.got)}` +
        (r.why ? `<div class="why">${(r.why[o.lang] || r.why.th).replace(/ (\d+)/g, '\u00A0$1')}</div>` : '<div class="why"></div>') +   // a number never sits alone on a line
        (r.got ? '' : `<button type="button" class="retry" aria-label="${L.retry} ${L.replay}">${L.retry}</button>`) + '</div>';
    }).join('');
    const pay = paid ? `<span class="bpay">${icon('coin')}<b>+${msg.coins}</b></span>` : `<span class="bwell">${L.welldone}</span>`;
    c.innerHTML = `<span class="rope l"></span><span class="rope r"></span><div class="bbigs">${big}</div>` +
      `<div class="bbhead"><span class="bribbon">${L.pass}</span>${pay}</div><div class="bres">${rows}</div>`;
    const shelf = el('div', 'actions bshelf');
    if (next) shelf.appendChild(button(null, 'bgo', `<span>${next === 'daily' ? L.daily : L.next}</span>` + icon('next'), next === 'daily' ? L.daily : L.next, () => call('onNext', next)));
    shelf.appendChild(button(null, 'bgo bcream breplay', icon('again') + `<span>${L.replay}</span>`, L.replay, () => call('onReplay')));
    shelf.appendChild(button(null, 'bbtn bround bisl', icon('island'), L.island, () => call('onBack')));
    shelf.appendChild(albumBtn());
    c.appendChild(shelf); openCard(m);
    o.sound?.state?.('result', (msg.stars || 0) >= 3 ? 4.8 : 3);
    let earned = 0;
    for (const star of c.querySelectorAll('.bbig-star')) {
      const delay = parseFloat(star.style.getPropertyValue('--d')) * 1000, cue = star.classList.contains('got') ? 'star-' + Math.min(3, ++earned) : null;   // earned stars ring up C5-E5-G5; missed slots stay quiet
      if (cue) setTimeout(() => { if (star.isConnected) sound(cue); }, delay);
    }
    if (paid) setTimeout(() => { if (c.isConnected) sound('coin'); }, 1250);
    // after the last big star lands: a fanfare + applause for three stars, a happy jingle for one or two
    setTimeout(() => { if (c.isConnected) sound((msg.stars || 0) >= 3 ? 'fanfare' : 'happy'); }, 1500);
    c.querySelectorAll('.retry').forEach(b => b.addEventListener('click', () => call('onReplay')));   // a missed star: play this job again
  }
  // sticker album ("creek friends"): the critters found so far, the rest as dark silhouettes; later pages locked
  function showAlbum() {
    if (root.querySelector('.bmodal.alb')) return;
    const found = (call('album') || []);
    const { m, c } = modal(); m.classList.add('alb'); c.classList.add('balbcard');
    const slots = ALBUM.map(id => { const got = found.includes(id); return `<span class="slot ${got ? 'got' : 'miss'}" data-id="${id}" aria-label="${L['c_' + id]}: ${got ? L.found : L.notyet}"><img alt="" aria-hidden="true" src="${V3('sticker-' + id)}">${got ? '' : '<span class="q">?</span>'}</span>`; }).join('')
      + ALBUM_LOCKED.map(id => `<span class="slot lock" data-id="${id}" aria-label="${L.later}"><img alt="" aria-hidden="true" src="${V3('locked-' + id)}"></span>`).join('');
    c.innerHTML = `<div class="bribbon">${L.album}</div><div class="bcount">${found.length} / ${ALBUM.length}</div><div class="balbum">${slots}</div>`;
    c.appendChild(button(null, 'bgo alt b6plain', `<span>${L.close}</span>`, L.close, () => m.remove()));
    m.addEventListener('pointerdown', e => { if (e.target === m) { sound('dialog-close'); m.remove(); } });
    openCard(m);
  }

  // where the stage may draw: under the top bar, above the tray, left of the right column
  const box = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
  const vis = (e) => e && e.isConnected && e.getClientRects().length > 0;
  const topBar = () => [root.querySelector('#bBack'), jobChip, counter, stars, mute, chip].filter(vis);
  function hudBoxes() {
    const out = {};
    for (const e of [root.querySelector('#bBack'), jobChip, counter, stars, mute, chip, tray, side]) if (vis(e)) out['#' + e.id] = box(e);
    if (LOOK6 && vis(side)) {   // v6: the side column and the wide big button are separate blocks; the corner between them is open stage
      const union = (es) => es.length ? es.map(box).reduce((a, b) => ({ l: Math.min(a.l, b.l), t: Math.min(a.t, b.t), r: Math.max(a.r, b.r), b: Math.max(a.b, b.b) })) : null;
      const kids = [...side.children].filter(vis), col = union(kids.filter(e => !e.classList.contains('bbig'))), big = union(kids.filter(e => e.classList.contains('bbig')));
      delete out['#bSide']; if (col) out['#bSide'] = col; if (big) out['#bBig'] = big;
    }
    return out;
  }
  function safeRect() {
    const top = Math.max(...topBar().map(e => box(e).b));
    const trayTop = vis(tray) && tray.children.length ? box(tray).t - 3 : innerHeight;
    if (LOOK6) {   // v6: the wide oak big button sits low like the tray, so it caps the bottom; the right edge follows the round-button column
      const big = [...side.children].filter(e => e.classList.contains('bbig') && vis(e)), col = [...side.children].filter(e => !e.classList.contains('bbig') && vis(e));
      const r = col.length ? Math.min(...col.map(e => box(e).l)) : box(side).l, bigTop = big.length ? Math.min(...big.map(e => box(e).t)) - 3 : innerHeight;
      return { l: 4, t: top + 6, r: r - 4, b: Math.min(trayTop, bigTop, innerHeight) - 6 };
    }
    const sideL = box(side).l;
    return { l: 4, t: top + 6, r: sideL - 4, b: Math.min(trayTop, innerHeight) - 6 };
  }
  function layout() {
    const cr = box(chip); mute.style.right = (innerWidth - cr.l + 8) + 'px';
    const mr = box(mute);
    if (vis(stars)) { stars.style.right = (innerWidth - mr.l + 8) + 'px'; counter.style.right = (innerWidth - box(stars).l + 8) + 'px'; }
    else counter.style.right = (innerWidth - mr.l + 8) + 'px';
    jobChip.classList.remove('tight'); counter.classList.remove('tight');
    if (box(jobChip).r > box(counter).l - 8) jobChip.classList.add('tight');
    if (box(jobChip).r > box(counter).l - 8) counter.classList.add('tight');
  }
  addEventListener('resize', layout);

  paintCounter(); setMode('build');
  return {
    get selected() { return selected; },
    dirOf: (m) => dirs[m] || 'R',
    setCounter(l, s) { left = l; stock = { ...(s || {}) }; paintCounter(); paintTray(); layout(); },
    setMode, setBall(shown) { ballShown = shown || '?'; paintJob(); layout(); },
    setStars(st) { starState = { ...starState, ...(st || {}) }; paintStars(); },
    setUndo, popBack,
    setGoggles(available, enabled) {
      if (!goggles) return;
      goggles.classList.toggle('hide', !available || mode === 'passed');
      goggles.setAttribute('aria-pressed', String(enabled));
    },
    select(m) { if (list.includes(m) || m === 'eraser') { selected = m; paintTray(); } },
    toast, say, refuse, toastRect, clearToast, showIntro, showNew, confirmSketch, showResult, showAlbum, safeRect, hudBoxes, layout, shakeCounter,
    modalOpen: () => !!root.querySelector('.bmodal'),
    setMuted(on) { muted = !!on; paintMute(); },
  };
}
