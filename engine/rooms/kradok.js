// The Fishy Cat (เหมียวฟิชชี่ / Fishy Cat, renamed by the owner 2026-12-10; code name kradok: file, ids, save keys and telemetry ids stay).
// Kradok: his basket stall stands at one of the 5 fishing stops. Twice an island day (at dawn and at TUNING.fishing.catMoveHour2, never at night)
//   he shuts the shop, packs the stall into the basket on his back and walks the island's paths to the next stop (fishy-stop.js moveAt/findRoute/walkPlan);
//   stop = (2 x day + half) % 5, from the shared clock, so host and guests agree. A long walk skips its middle only while no player can see him.
//   At a stop, his stall and his rest spot stand right at the water edge beside the fishing post, in the order stall - cat - post - child,
//   with the lane behind them clear (fishy-stop.js planStop, design/fishing/ad/stall-spots.png). A stop with no fitting water edge is skipped.
//   He rests beside the post and now and then steps past his basket and back; he never steps on water, the pier, berth, trade boat or the stall.
// KradokShop: his talk cards (the first talk gives one free wood rod, once per player) and his panel (Shop C "tackle chest", design/fishing/shop2/shop-C.png + shop2.md, owner pick 2026-12-10):
//   one label per thing in the player's language (Thai first; no second-language line), big pictures, big coins, chunky clay buttons.
//   Premium look (owner pick "A mixed with B", 2026-12-10, design/fishing/premium/option-A.png): the oak frame, the cream inset, cream item cards with the
//   painted clay icon big on a water wash, the count chip and the painted coin (img/fishing, engine/ui/fish-icons.js); the clay buttons and tabs stay Shop C.
//   Buy bait: 3 cards (the bait icon on the water wash, name, a harder-fish icon row, how many you own, Buy with the price).
//   Sell (ขายของ, fish and odd finds): 3 cards per page (icon, xN chip, name, a Sell-one button with the price per fish), page arrows past 3 kinds, one Sell-all button for every page.
//   The panel counts as an open panel for fishing (fishing.js panelOpen), so a line in the water reels in for free.
//   Trading is for a player on their own island: a guest's bag is never saved, so for guests the buttons are off (with a line) and there is no free rod.
import * as THREE from 'three';
import { pickBait } from '../ui/bait-row.js';
import { TUNING } from '../data/tuning.js';
import { ITEMS } from '../items/items.js';
import { i18n } from '../core/i18n.js';
import { FISH, BAIT, JUNK } from './fishing-rules.js';
/* everything the cat buys, in book order: the twelve animals, then the odd finds (junk_<id>, 1 coin each; design/fishing/junk/junk.md) */
const SELLS = [...FISH, ...JUNK], itemOf = f => (f.junk ? 'junk_' : 'fish_') + f.id;
import { LAYOUT, isWater, isPath, topAt } from './island-layout.js';
import { kradokModel, basketStall, backBasket } from './fishing-look.js';
import { moveAt, findRoute, walkPlan } from './fishy-stop.js';
/* islanders' plots and buildings he walks round (a walkway through one is fine) */
const PLOTS = [...Object.values(LAYOUT.hosts).flatMap(h => [h.plot, h.floor]), ...Object.values(LAYOUT.sites), LAYOUT.rabbitTurtle.plot, LAYOUT.yard.slip];
import { iconUrl, coinImg } from '../ui/fish-icons.js';
import { npcSay, voiced } from '../entity/npc.js';

const WORDS = {
  th: { kr_title: 'ร้านเหมียวฟิชชี่', kr_bait: 'ซื้อเหยื่อ', kr_sell: 'ขายของ', kr_x: 'ปิด', kr_buy: 'ซื้อ', kr_have: 'มี {n}', kr_hard: 'ปลาตัวยาก', kr_one: 'ขาย', kr_each: '/ ตัว', kr_each_junk: '/ ชิ้น', kr_all: 'ขายหมด',
    kr_prev: 'หน้าก่อน', kr_next: 'หน้าถัดไป', kr_none: 'ยังไม่มีปลาเลยเหรอ', kr_none2: 'ไปตกมาเร็ว ท้องฉันร้องแล้ว เมี้ยวว', kr_short: 'เหรียญไม่พอ ขาดอีก {n} เหรียญ ไปขายปลาก่อนสิ', kr_full: 'กระเป๋าเต็มแล้ว เมี้ยว~ เคลียร์สักช่องก่อนนะ',
    kr_got: 'ได้ {x} แล้ว! ไปจับตัวโตๆ มานะ', kr_guest: 'ซื้อขายได้ที่เกาะของตัวเองนะ เมี้ยว', kr_sold: 'ขายแล้ว ได้ {n} เหรียญ อร่อย... เอ้ย ขอบใจนะ', bait_worm: 'ไส้เดือน', bait_shrimp: 'กุ้งฝอย', bait_glow: 'เหยื่อเรืองแสง',
    kr_hi: 'เมี้ยว~ หวัดดี ฉันเหมียวฟิชชี่ แมวตกปลาประจำเกาะ เช้ากับบ่ายฉันหาบร้านตามกลิ่นปลาไป', kr_away: 'กำลังหาบร้านไปจุดใหม่', kr_awayTalk: 'เมี้ยว ร้านปิดก่อนนะ ฉันกำลังหาบร้านไปจุดตกปลาถัดไป ตามไปเจอกันที่นั่นนะ', kr_rod: 'นี่ คันเบ็ดไม้ ให้ฟรี! ถือไว้ ไปยืนที่เสาตกปลา แล้วกดปุ่มเหวี่ยงสาย ได้ตัวโตแบ่งฉันด้วยนะ เมี้ยว', kr_rodNote: '+1 คันเบ็ดไม้',
    kr_rodFull: 'ฉันมีคันเบ็ดให้ฟรีนะ แต่กระเป๋าเต็มซะแล้ว เคลียร์สักช่องแล้วกลับมา ฉันรอได้... ถ้ามีปลาให้แทะ', kr_back: 'อ้าว มาอีกแล้วเหรอ คิดถึงฉันล่ะสิ เมี้ยว~ วันนี้ปลากินเหยื่อดีนะ', kr_shopLine: 'เหยื่อดีได้ปลาตัวยากนะ ปลาที่จับได้ขายให้ฉันได้เลย ไม่ต้องห่วง ฉันไม่แอบกินหรอก... มั้ง เมี้ยว~' },
  en: { kr_title: "Fishy Cat's Shop", kr_bait: 'Buy bait', kr_sell: 'Sell', kr_x: 'Close', kr_buy: 'Buy', kr_have: 'Own {n}', kr_hard: 'Harder fish', kr_one: 'Sell', kr_each: '/ fish', kr_each_junk: '/ each', kr_all: 'Sell all',
    kr_prev: 'Previous page', kr_next: 'Next page', kr_none: 'No fish yet?', kr_none2: "Go catch some quick, my tummy's rumbling. Meow!", kr_short: 'Not enough coins: {n} more. Go sell some fish!', kr_full: "Bag's full, meow~ Free up a slot first",
    kr_got: 'Got {x}! Go catch a big one', kr_guest: 'Trade on your own island, meow', kr_sold: 'Sold for {n} coins. Yum... I mean, thanks!', bait_worm: 'Worm', bait_shrimp: 'Shrimp', bait_glow: 'Glow lure',
    kr_hi: "Meow~ Hi, I'm Fishy Cat, the island's fishing cat. Mornings and afternoons I carry my stall wherever the fish smell best.", kr_away: 'On my way to the next spot', kr_awayTalk: "Meow, shop's shut! I'm carrying my stall to the next fishing spot. Come find me there!", kr_rod: 'Here, a wood rod, free! Hold it, stand at a fishing post and press the button to cast. Catch a big one? Share it with me. Meow.', kr_rodNote: '+1 wood rod',
    kr_rodFull: "I have a free rod for you, but your bag is full. Free up a slot and come back. I can wait... if there's a fish to nibble.", kr_back: "Back again? You missed me, didn't you. Meow~ The fish are biting today.", kr_shopLine: "Good bait catches the harder fish. Sell me what you catch. Don't worry, I won't eat it... probably. Meow~" },
};
// KRADOK: his islander def, added to NPCS by home.js (registerNpc). He carries his basket stall to the next fishing stop at each dawn,
// gives each player one wood rod (once), sells bait and buys fish (below). His talk is cards from KradokShop.script().
// ready:true since Task 10: models/npc-kradok.glb (local Hunyuan3D-2mv from design/fishing/kradok3d views -> paint3d -> rig3, like Uncle Beaver); set ready:false to fall back to the low-poly stand-in (standIn) without fetching a file.
// Busts (owner approved all 8, 2026-12-16; design/npc/kradok-busts, line -> face in lines.md): img/npc/kradok/<face>.webp, one per talk line like Boss Otter's
//   (greet, smug, cheeky, give, point, proud, shock, sorry); a picture that fails to load is hidden, never shown broken (npc.js showCard).
// The shop header keeps face (his head baked once from the 3D model, headPic, tools/bake-kradok-face.mjs): a round head reads better in the small ring than a cropped bust.
// bustScale: the busts are sized by height (css/npc.css --bustH x bustScale) so every islander's head reads the same size on the talk card.
export const KRADOK = {
  id: 'kradok', color: '#2FB39E', file: 'models/npc-kradok.glb', ready: true, standIn: kradokModel, size: 1.45, th: 'เหมียวฟิชชี่', en: 'Fishy Cat', bust: 'img/npc/kradok/', ext: '.webp', bustScale: .95, face: 'img/npc/kradok/face.png', mapIcon: 'img/ui/fishy-cat-face.svg', voice: 'music/voice/kradok/', voiceLangs: ['th'],   /* Thai recordings only (ElevenLabs, owner 2026-12-16): music/voice/kradok/<key>-th.mp3 */
  prop: 'basketStall', propR: .85, subjects: [], levels: [],
  lines: { th: () => [['greet', null, 'เมี้ยว~ หวัดดี ฉันเหมียวฟิชชี่ แมวตกปลา']], en: () => [['greet', null, "Meow~ Hi, I'm Fishy Cat, the fishing cat."]] },
  words: { th: { talk: 'คุยกับ', next: 'ต่อไป', later: 'ไว้ก่อน', close: 'ปิด', closer: 'เดินเข้าไปใกล้เหมียวฟิชชี่อีกนิดนะ', shop: 'ร้าน / Shop' },
           en: { talk: 'Talk to', next: 'Next', later: 'Not now', close: 'Close', closer: 'Walk a little closer to Fishy Cat', shop: 'Shop / ร้าน' } }
};
export const KRADOK_PROPS = { basketStall };
const KINDS = ['worm', 'shrimp', 'glow'];
const COIN = coinImg();   /* the painted Sun coin (premium A, img/fishing/fishing_coin.png) */
/* the "harder fish" row: 4 small drawn fish, filled = round(chance x 5) (worm .30 = 2, shrimp .55 = 3, glow .80 = 4); no text label (Shop C) */
const FISH_ICON = 'M0 5c2.4-4 9.4-4.8 12.8 0C9.4 9.8 2.4 9 0 5zM12.4 5 17 1.2v7.6z';
const meter = chance => { const on = Math.max(0, Math.min(4, Math.round(chance * 5 + 1e-9))); let s = '<svg class="kMeter" viewBox="0 0 88 12" aria-hidden="true">';
  for (let i = 0; i < 4; i++) s += `<path class="${i < on ? 'on' : 'off'}" transform="translate(${1.5 + i * 22} 1)" d="${FISH_ICON}" fill="${i < on ? '#FFC94D' : '#F5E6D3'}" stroke="#3A1F08" stroke-width="1.5" stroke-linejoin="round"/>`; return s + '</svg>'; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/* his head for the shop header: the picture baked from his 3D model (img/npc/kradok/face.png, tools/bake-kradok-face.mjs;
   fix6, final review 2 M6: no second copy of the 1.5 MB model is loaded for it any more). The talk-card busts are half-body pictures, too small cropped into the ring */
export function headPic(){ return Promise.resolve(KRADOK.face); }

/* the walk between stops: a timer per phase (seconds) and how far away a player still counts as watching him (world units) */
const PACK = 1.4, SEEN = 30;
export class Kradok {
  constructor(game, npc, room){ this.g = game; this.npc = npc; this.room = room; this.pauseSec = 3; this.speed = 1.1; this.hold = 0;   /* hold: seconds he stands still (only the tests set it, to keep him in a photo) */ this.pad = -1; this.wait = 0; this.trip = null; this.away = false;
    npc.prop.name = 'basket stall';
    /* the waterside plan of every fishing stop, from the layout only (home.js buildFishSpots, stop-ring.js), so host and guests always agree (fix6).
       Stop 1 is the beach jetty, laid out by hand (LAYOUT.jetty): stall - cat - post - child along its south edge, facing the lane to the north.
       Stops with no fitting water edge are left out of the round. plans[k] is the first plan; plan(i) takes a fallback where an older save's block sits on it. */
    this.plans = (room.fishSpots || []).map(s => (s.plans && s.plans[0]) || null);
    this.stops = this.plans.map((p, i) => p ? (room.fishSpots[i].i) : -1).filter(i => i >= 0);
    /* the basket he carries on his back between stops (the stall packs away into it) */
    this.basket = backBasket(); this.basket.visible = false; this.wearBasket();
    const s = this.sched(); this.m = s.m; this.place(this.stopOf(s.m)); this.lockRoutes(); }   /* a load or a join: he is at the stop for the current time (his place on a walk is not saved) */
  /* the schedule (fishy-stop.js moveAt): the last move and the seconds since it started, from the island day and hour (a guest takes both from the host) */
  sched(day = this.g.day.d, hour = this.g.day.h, own = false){ const T = TUNING.fishing; let r = moveAt(day, hour, { hour2: T.catMoveHour2, nightFrom: T.nightFrom, dawn: Number.isFinite(T.nightTo) ? T.nightTo : 5 });
    /* a guest follows the host's own move (net 'st'/'snap' mv), never its own clock: between host messages, with the host's tab hidden or the host in a talk,
       a guest's clock can run past dawn or the afternoon move on its own, and he must not walk off (or back to yesterday's stop) (final review 2, I2) */
    const hm = this.g.day.hostMv; if (!own && this.g.guest && Number.isInteger(hm) && hm !== r.m) r = { ...r, m: hm, ago: 0 };
    return { ...r, sec: r.ago * Math.max(1, TUNING.clock.dayMinutes) * 60 / 24 }; }
  stopOf(m){ const S = this.stops.length ? this.stops : LAYOUT.catPads.map((_, i) => i); return S[((m % S.length) + S.length) % S.length]; }
  /* the stop for an island day and hour: (2 x day + half) over the round, half 1 after the afternoon move (host and guests work it out the same) */
  stopFor(day, hour = this.g.day.h){ return this.stopOf(this.sched(day, hour, true).m); }
  /* the plan in use at stop i: the first of its layout plans (stop-ring.js, a fixed order) whose stall and rest cells are free (no player's block or hole
     from an older save; nobody can build there anew), else the first plan. The same on every machine with the same world */
  plan(i){ const k = (this.room.fishSpots || []).findIndex(s => s.i === i); if (k < 0) return null; const L = this.room.fishSpots[k].plans || [this.plans[k]], W = this.g.world, R = this.room;
    const free = c => !R.stopCellFree || R.stopCellFree(W, c[0], c[1]);
    return L.find(P => P && free(P.stall) && free(P.rest)) || this.plans[k]; }
  /* the cell tests the stop plans use (stop-ring.js layoutEnv: the layout's water, dry land, heights, walkways, trees and the deck props) */
  env(){ return this.room.stopEnv; }
  /* a cell he may cross on his walk between stops: the island's own dry ground (no water, no player's build or hole, no islander's plot or building
     unless a walkway runs through it, not the pier, berth, boat or boardwalk), the fishing jetty, and Uncle Beaver's bridge once it is built */
  walkable(x, z){
    const W = this.g.world, r = rc => x >= rc[0] && x <= rc[1] && z >= rc[2] && z <= rc[3]; if (!W.inside(x, 1, z)) return false;
    if (r(LAYOUT.jetty.deck)) return W.solid(x, 0, z) && !W.solid(x, 1, z) && !W.solid(x, 2, z);   /* the deck, not a player's block left on it (an older save) */ if (r(LAYOUT.bridge.span)) return W.top(x, z) > 2;
    if (isWater(x, z) || this.room.fishBlocked(x, z)) return false;
    if (!isPath(x, z) && PLOTS.some(r)) return false;
    const t = topAt(x, z); return W.solid(x, t - 1, z) && !W.solid(x, t, z) && !W.solid(x, t + 1, z);   /* the ground as laid, two clear blocks above it (a tree's high leaves are fine) */
  }
  /* the ground he stands on at a cell: the island's laid top (never a tree's trunk or leaves over the path, owner 2026-12-16: he walked up a tree), the jetty deck, the built bridge */
  gy(x, z){ const W = this.g.world, r = rc => x >= rc[0] && x <= rc[1] && z >= rc[2] && z <= rc[3]; if (r(LAYOUT.jetty.deck)) return 1; if (r(LAYOUT.bridge.span)) return Math.max(W.top(x, z), 1); return Math.max(topAt(x, z), 1); }
  /* his walk between stops is locked (owner 2026-12-16: "the path he walks must be blocks kids can't break"): the ground under it cannot be dug,
     and nothing can be built in the two blocks above it. The cells are every route of the round, worked out when he arrives (and each trip's own route) */
  lockRoutes(){ const W = this.g.world, S = this.stops, env = this.walkEnv(); this.routeCells = this.routeCells || new Set();
    for (let k = 0; k < S.length && S.length > 1; k++){ const a = this.plan(S[k]), b = this.plan(S[(k + 1) % S.length]); if (!a || !b) continue; const r = findRoute(a.rest, b.rest, env, W.N); if (r) this.lockCells(r); } }
  lockCells(route){ for (const [x, z] of route) this.routeCells.add(x + ',' + z); }
  routeLocked(x, z, y){ if (!this.routeCells || !this.routeCells.has(x + ',' + z) || !this.walkable(x, z)) return false; if (y == null) return true;   /* only while the cell is still clear ground: a player's own block or hole from an older save stays free to undo */ const t = this.gy(x, z); return y < t + 2; }
  walkEnv(){ const W = this.g.world, r = rc => (x, z) => x >= rc[0] && x <= rc[1] && z >= rc[2] && z <= rc[3], jet = r(LAYOUT.jetty.deck), span = r(LAYOUT.bridge.span);
    return { walk: (x, z) => this.walkable(x, z), top: (x, z) => jet(x, z) ? 1 : span(x, z) ? W.top(x, z) : topAt(x, z), path: isPath, offPath: TUNING.fishing.catOffPath ?? 6 }; }
  /* a cell he may stand on: dry land at the stop's height, not the pier, berth, trade boat or boardwalk, never the stall's own cell or the child's casting cells */
  ok(x, z){ const W = this.g.world, s = this.planned ? this.spot : null, half = s && s.stand[0] === s.pad[0] && s.stand[1] === s.pad[1] ? 1 : 0;
    return W.inside(x, 1, z) && !isWater(x, z) && !this.room.fishBlocked(x, z) && !(this.stall && x === this.stall[0] && z === this.stall[1])
      && !(s && Math.max(Math.abs(x - s.stand[0]), Math.abs(z - s.stand[1])) <= half) && !(s && x === s.post[0] && z === s.post[1]); }
  /* the shortest walk from a to b in side-by-side steps over good cells, each step at most one block up or down (a step never cuts a corner), within 6 cells of the stop; null if there is none */
  walk(a, b){ const W = this.g.world, [cx, cz] = this.centre, key = c => c[0] + ',' + c[1], from = new Map([[key(a), null]]), q = [a];
    while (q.length){ const c = q.shift(); if (c[0] === b[0] && c[1] === b[1]){ const out = []; for (let k = key(c); k; k = from.get(k)) out.unshift(k.split(',').map(Number)); return out.slice(1); }
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const n = [c[0] + dx, c[1] + dz]; if (from.has(key(n)) || Math.max(Math.abs(n[0] - cx), Math.abs(n[1] - cz)) > 6 || !this.ok(n[0], n[1]) || Math.abs(this.gy(n[0], n[1]) - this.gy(c[0], c[1])) > 1.01) continue; from.set(key(n), key(c)); q.push(n); } }
    return null; }
  place(i){
    const W = this.g.world, n = this.npc, k = n.prop, spot = (this.room.fishSpots || []).find(s => s.i === i) || null, P = this.plan(i);
    this.pad = i; this.stall = null; this.spot = spot; this.planned = !!P; this.trip = null; this.setAway(false);
    k.visible = true; k.scale.setScalar(1); this.basket.visible = false;
    if (P){   /* at the water edge: stall - cat - post - child (fishy-stop.js) */
      this.centre = spot.stand; this.stall = P.stall;
      k.position.set(W.wx(P.stall[0]), this.gy(...P.stall), W.wx(P.stall[1])); k.rotation.y = P.stallFace;
      this.loop = [P.rest]; if (P.stroll && this.walk(P.rest, P.stroll) && this.walk(P.stroll, P.rest)) this.loop.push(P.stroll);
      this.restFace = P.restFace;
    } else {   /* no plan (no spot data): the old way, the stall on the pad cell farthest from the cast water, a short loop round the pad */
      const [cx, cz] = LAYOUT.catPads[i], cast = spot ? spot.cast : [cx, cz + 3], top = this.gy(cx, cz); this.centre = [cx, cz];
      let best = null; for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++){ const x = cx + dx, z = cz + dz, d = Math.hypot(x - cast[0], z - cast[1]); if ((dx || dz) && this.ok(x, z) && Math.abs(this.gy(x, z) - top) <= 1.01 && (!best || d > best.d)) best = { x, z, d }; }
      this.stall = best ? [best.x, best.z] : [cx, cz - 1];
      k.position.set(W.wx(this.stall[0]), this.gy(...this.stall), W.wx(this.stall[1])); k.rotation.y = Math.atan2(cx - this.stall[0], cz - this.stall[1]);
      const ring = r => { const out = []; for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) if (Math.max(Math.abs(dx), Math.abs(dz)) === r && this.ok(cx + dx, cz + dz) && Math.abs(this.gy(cx + dx, cz + dz) - top) <= 1.01) out.push([cx + dx, cz + dz]); return out; };
      const c = ring(2).find(c => this.walk(c, [cx, cz])); this.loop = c ? [c] : []; this.restFace = null;
    }
    /* the route: every step of every walk (stop to stop, wrapping round); the stops are where he rests */
    this.route = []; this.loop.forEach((c, j) => { const prev = this.loop[(j + this.loop.length - 1) % this.loop.length], w = this.loop.length > 1 ? this.walk(prev, c) || [c] : [c]; w.forEach((s, m) => this.route.push({ at: s, stop: m === w.length - 1 })); });
    if (!this.route.length) this.route.push({ at: this.centre, stop: true });   /* nowhere to walk: he stands at the stop */
    this.k = this.route.findIndex(r => r.stop); this.wait = this.pauseSec * 2; this.moveTo(this.route[this.k].at); n.walking = false;
    n.home = this.restFace ?? Math.atan2(k.position.x - n.p.x, k.position.z - n.p.z);
  }
  moveTo([x, z]){ const W = this.g.world, n = this.npc; n.p.set(W.wx(x), this.gy(x, z), W.wx(z)); this.sync(); }
  /* put the model where he is. The bone animator keeps a rigged model at the base spot it saw first (character.js Animator U.baseX/Y/Z):
     move that base too, or the model stays at the old stop while only his name tag walks (found 2026-12-10) */
  sync(){ const n = this.npc, U = n.m.userData; n.m.position.copy(n.p); if (U && U.baseX !== undefined){ U.baseX = n.p.x; U.baseY = n.p.y; U.baseZ = n.p.z; } }
  /* the basket rides on his chest bone, behind him (a stand-in without bones carries it on the model) */
  wearBasket(){ const m = this.npc.m, bone = m.getObjectByName('chest') || m, h = this.npc.def.size || 1.45; m.updateMatrixWorld(true);
    const q = new THREE.Quaternion(), at = new THREE.Vector3(); m.getWorldQuaternion(q); (bone === m ? at.copy(m.position).setY(m.position.y + h * .42) : bone.getWorldPosition(at));
    at.add(new THREE.Vector3(0, .05, -.3).applyQuaternion(q)); this.basket.position.copy(at); this.basket.quaternion.copy(q); this.g.scene.add(this.basket); this.basket.updateMatrixWorld(true); bone.attach(this.basket); }
  setAway(on){ this.away = on; const n = this.npc; n.travel = on; n.note = on ? this.g.t('kr_away') : ''; if (on && this.onMove) this.onMove(); }
  /* is any player (here or playing with us) close enough to see him at world point p? */
  seen(p){ const P = this.g.player.body; if (Math.hypot(P.x - p.x, P.z - p.z) < SEEN) return true;
    for (const r of (this.g.net && this.g.net.remotes ? this.g.net.remotes.values() : [])) if (r.pos && Math.hypot(r.pos.x - p.x, r.pos.z - p.z) < SEEN) return true; return false; }
  /* a move: shut the shop, pack the stall into the basket, walk the route, set the stall down at the new stop */
  startTrip(to, sec){
    const W = this.g.world, n = this.npc, from = [Math.round(n.p.x + W.H0), Math.round(n.p.z + W.H0)], P = this.plan(to), goal = P ? P.rest : LAYOUT.catPads[to];
    const route = findRoute(from, goal, this.walkEnv(), W.N);
    if (!route || route.length < 2){ if (this.onMove) this.onMove(); this.place(to); return; }   /* no way there (players walled him in): he is simply at the new stop, and a shop or talk open at the old one closes */
    this.lockCells(route); const pts = route.map(([x, z]) => new THREE.Vector3(W.wx(x), this.gy(x, z), W.wx(z))), cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]) );
    const v = Math.max(.3, TUNING.fishing.catWalkSpeed || 1.6), L = cum[cum.length - 1];
    this.trip = { to, route, pts, cum, L, v, plan: walkPlan(L, v), p: 0, unpack: -1, from: this.pad, stallFrom: n.prop.position.clone() }; this.setAway(true);
    if (sec > PACK + this.trip.plan.dur + PACK + 5) this.place(to);   /* the move happened long ago (a jump in time): no walk to show */
  }
  /* the point d cells along the route, and the way it heads */
  along(d){ const T = this.trip, c = T.cum; let i = 1; while (i < c.length - 1 && c[i] < d) i++; const a = T.pts[i - 1], b = T.pts[i], f = Math.max(0, Math.min(1, (d - c[i - 1]) / ((c[i] - c[i - 1]) || 1)));
    const p = a.clone().lerp(b, f), h = b.y - a.y;
    if (Math.abs(h) > .3){ const k = Math.max(0, Math.min(1, (f - .3) / .4)); p.y = a.y + h * k * k * (3 - 2 * k) + Math.sin(Math.PI * k) * (TUNING.fishing.catHop ?? .45); }   /* a step up or down: he hops it at the cell edge, never slides up a slope (owner 2026-12-16) */
    return { p, yaw: Math.atan2(b.x - a.x, b.z - a.z) }; }
  updateTrip(dt, sec){
    const T = this.trip, n = this.npc, k = n.prop, W = this.g.world;
    if (sec < PACK){ const f = sec / PACK; k.scale.setScalar(Math.max(.02, 1 - f)); k.position.y = T.stallFrom.y + f * .5; this.basket.visible = f > .5; n.walking = false; return; }   /* packing: the stall shrinks into the basket */
    k.visible = false; this.basket.visible = true;
    if (T.p < T.L){
      const want = T.plan.at(sec - PACK), step = T.v * dt;
      if (want - T.p <= step * 1.5) T.p = Math.max(T.p, Math.min(T.L, want));
      else if (this.seen(n.p) || this.seen(this.along(want).p)) T.p = Math.min(T.L, T.p + step);   /* someone can see him: he walks, he never jumps */
      else T.p = want;                                                                               /* nobody can: the middle of a long walk is skipped */
      const a = this.along(T.p); n.p.copy(a.p); n.home = n.face = a.yaw; n.walking = true; n.speed = T.v; this.sync(); return;
    }
    /* arrived: set the stall down at the new stop, then open */
    const P = this.plan(T.to); n.walking = false; if (T.unpack < 0){ T.unpack = 0; if (P){ k.position.set(W.wx(P.stall[0]), this.gy(...P.stall), W.wx(P.stall[1])); k.rotation.y = P.stallFace; n.home = P.restFace ?? n.home; } }
    T.unpack += dt; const f = Math.min(1, T.unpack / PACK); k.visible = true; k.scale.setScalar(Math.max(.02, f)); this.basket.visible = f < .5;
    if (f >= 1) this.place(T.to);
  }
  /* he meows when a player walks up to him (owner fix7): once per approach (out past range + 1 cell to re-arm), never sooner than meowCooldown,
     quieter the farther away. Each player hears their own (local sound, no net message) */
  meowNear(dt){
    const g = this.g, T = TUNING.fishing, P = g.player && g.player.body, n = this.npc; this.meowT = Math.max(0, (this.meowT || 0) - dt); if (!P || !n.p) return;
    const d = Math.hypot(P.x - n.p.x, P.z - n.p.z), R = T.meowRange;
    if (d > R + 1) this.meowIn = false;
    else if (d <= R && !this.meowIn){ this.meowIn = true; if (this.meowT <= 0 && !(g.npcs && g.npcs.talking === n)){ this.meowT = T.meowCooldown; g.sound.meow && g.sound.meow(T.meowVolume * (1 - .6 * d / R)); } }
  }
  update(dt){
    this.meowNear(dt);
    const g = this.g, n = this.npc, W = g.world, s = this.sched();
    if (s.m !== this.m && !(g.guest && s.m < this.m && this.m - s.m <= 2)){ const was = this.m, to = this.stopOf(s.m); this.m = s.m;   /* a move (dawn or the afternoon move; a guest's comes from the host). A guest never steps back one or two moves (an older host sends no mv) */
      if (to !== (this.trip ? this.trip.to : this.pad)){ if (this.trip) this.trip = null; if (Math.abs(s.m - was) > 2){ if (this.onMove) this.onMove(); this.place(to); } else this.startTrip(to, s.sec); } }
    if (this.trip){ this.updateTrip(dt, s.sec); return; }
    if (this.hold > 0){ this.hold -= dt; return; }
    const P = g.player.body, near = Math.hypot(P.x - n.p.x, P.z - n.p.z) < TUNING.npc.talkRange + 1.5;
    if (g.npcs.talking === n || near){ n.walking = false; return; }   /* he stops for a customer */
    if (this.wait > 0){ this.wait -= dt; n.walking = false; return; }
    const r = this.route[(this.k + 1) % this.route.length], tx = W.wx(r.at[0]), tz = W.wx(r.at[1]), dx = tx - n.p.x, dz = tz - n.p.z, d = Math.hypot(dx, dz), step = this.speed * dt;
    n.walking = d > 1e-6; n.speed = this.speed; if (n.walking) n.home = Math.atan2(dx, dz);
    if (d <= step){ this.k = (this.k + 1) % this.route.length; n.p.x = tx; n.p.z = tz; if (r.stop){ const atRest = this.loop[0] && r.at[0] === this.loop[0][0] && r.at[1] === this.loop[0][1]; this.wait = this.pauseSec * (atRest ? 2 : 1); if (this.restFace != null) n.home = this.restFace; } }   /* he rests longer beside the post, facing the lane */
    else { n.p.x += dx / d * step; n.p.z += dz / d * step; }
    n.p.y = this.gy(Math.round(n.p.x + W.H0), Math.round(n.p.z + W.H0)); this.sync();
  }
  /* tests: finish the walk at once (as if it had been watched to the end) */
  finish(){ if (this.trip) this.place(this.trip.to); }
}

export class KradokShop {
  constructor(game, npc, fishing){
    this.g = game; this.npc = npc; this.F = fishing; this.cur = 'bait'; this.page = 0; i18n.add(WORDS);
    /* one source of truth for the free rod: Fishing.freeRod, saved in the room's optional `fishing` key */
    const el = this.el = document.createElement('div'); el.id = 'kradokP';
    el.innerHTML = '<div class="kCard"><div class="kHead"><span class="kFaceBox"><img class="kFace" alt="" draggable="false" hidden></span><h2></h2>'
      + '<div class="kTabs"><button type="button" data-tab="bait"><img src="img/ui/shop-bait.svg" alt="" draggable="false"><span></span></button><button type="button" data-tab="sell"><img src="img/ui/shop-fish.svg" alt="" draggable="false"><span></span></button></div>'
      + '<span class="kPurse"></span><button class="kX" type="button"><img src="img/ui/shop-close.svg" alt="" draggable="false"></button></div>'
      + '<div class="kList"></div><div class="kFoot"></div><span class="kMsg" aria-live="polite"></span></div>';
    document.body.append(el); this.list = el.querySelector('.kList'); this.foot = el.querySelector('.kFoot');
    const face = el.querySelector('.kFace'); face.onerror = () => { face.hidden = true; }; this.face = face;
    el.querySelector('.kX').onclick = () => this.close(); el.addEventListener('pointerdown', e => { if (e.target === el) this.close(); });
    el.querySelectorAll('.kTabs button').forEach(b => b.onclick = () => { this.g.sound.play('pop'); this.tab(b.dataset.tab); });
    /* a pressed look that also shows on touch screens (where :active is unreliable): the button sinks 3 px and loses its lip */
    const down = e => { const b = e.target.closest && e.target.closest('.kBtn, .kFish'); if (!b || !el.contains(b)) return; const t = b.classList.contains('kFish') ? b.querySelector('.kOne') : b; t && t.classList.add('down'); };
    const up = () => el.querySelectorAll('.down').forEach(b => b.classList.remove('down'));
    el.addEventListener('pointerdown', down); addEventListener('pointerup', up); addEventListener('pointercancel', up);
    /* a swipe over the fish cards turns the page (and is not a tap on a card) */
    this.list.addEventListener('pointerdown', e => { this.sx = e.clientX; this.swiped = false; });
    this.list.addEventListener('pointerup', e => { const dx = e.clientX - (this.sx ?? e.clientX); if (this.cur === 'sell' && Math.abs(dx) > 40){ this.swiped = true; up(); this.turn(dx < 0 ? 1 : -1); } });
    addEventListener('keydown', e => { if (e.code === 'Escape' && this.isOpen) this.close(); });
    game.bus.on('coins', () => this.isOpen && !this.busy && this.draw()); game.bus.on('inv', () => this.isOpen && !this.busy && this.draw());
    i18n.onChange(() => this.isOpen && this.draw());
  }
  t(k, v){ return this.g.t(k, v); }
  get isOpen(){ return this.el.classList.contains('on'); }
  /* a guest's bag is never saved (game.save stops for guests) while coins are, so a guest cannot trade and gets no free rod: it would vanish, or fish could be sold twice */
  get guest(){ return !!this.g.guest; }
  /* the free rod: once per player, on their own island */
  given(){ return this.F.freeRod; }
  giveRod(){ if (this.given()) return 'had'; if (!this.F.giveFreeRod()) return 'full'; this.g.sound.play('star'); this.g.track('kradok_free_rod', {}); return 'given'; }
  /* talk cards (Npcs.talk uses n.quest.script()); the last one opens the shop */
  script(){
    /* each line has its face (design/npc/kradok-busts/lines.md) */
    if (this.g.room.kradok && this.g.room.kradok.away) return [{ face: 'sorry', text: this.t('kr_awayTalk'), voice: 'awayTalk' }];   /* on his way to the next stop: the shop is shut */
    const rod = this.guest || this.given() ? 'had' : this.giveRod(), cards = [];
    if (rod === 'had') cards.push({ face: 'cheeky', text: this.t('kr_back'), voice: 'back' });
    else { cards.push({ face: 'greet', text: this.t('kr_hi'), voice: 'hi' }); cards.push(rod === 'given' ? { face: 'give', text: this.t('kr_rod'), note: this.t('kr_rodNote'), voice: 'rod' } : { face: 'sorry', text: this.t('kr_rodFull'), voice: 'rodFull' }); }
    cards.push({ face: 'point', text: this.t('kr_shopLine'), voice: 'shopLine', ok: this.npc.def.words[i18n.lang].shop, later: this.npc.def.words[i18n.lang].later, onOk: () => { this.open(); } });
    return cards;
  }
  /* a meow with each talk line (npc.js showCard): the first is his hello, the rest soft and short (TUNING.fishing.meowTalkVolume) */
  onCard(i){ if (i && voiced(KRADOK)) return;   /* his recorded voice speaks the later lines: only the hello meow stays */ const T = TUNING.fishing; this.g.sound.meow && this.g.sound.meow(i ? T.meowTalkVolume * .7 : T.meowTalkVolume, i > 0); }
  open(tab = 'bait'){ if (this.g.room.kradok && this.g.room.kradok.away) return; this.g.sound.meow && this.g.sound.meow(TUNING.fishing.meowTalkVolume); this.g.hud.bag && this.g.hud.bag(false); this.F.state !== 'idle' && this.F.reelIn(); this.el.classList.add('on'); this.noneSaid = false; this.tab(tab);
    headPic().then(u => { if (u){ this.face.src = u; this.face.hidden = false; } }); }
  close(){ this.el.classList.remove('on'); npcSay(null, null, null); }
  tab(t){ this.cur = t; this.page = 0; this.say(this.guest ? this.t('kr_guest') : '', null, this.guest && 'guest'); this.draw(); }
  /* the fish kinds in the bag (book order) and the pages of 3 */
  kinds(){ return SELLS.filter(f => this.g.inv.count(itemOf(f)) > 0); }
  pages(){ return Math.max(1, Math.ceil(this.kinds().length / 3)); }
  turn(d){ const p = Math.max(0, Math.min(this.pages() - 1, this.page + d)); if (p === this.page) return; this.page = p; this.g.sound.play('pop'); this.draw(); }
  say(s, item, clip){ if (clip) npcSay(this.g, KRADOK, clip); const m = this.el.querySelector('.kMsg'); m.textContent = s || ''; if (s && item) m.insertAdjacentHTML('afterbegin', `<img class="kMsgIc" src="${iconUrl(item)}" alt="" draggable="false">`); m.classList.toggle('on', !!s); clearTimeout(this.sayT); if (s && !this.guest) this.sayT = setTimeout(() => m.classList.remove('on'), 2600); }   /* a pill over the bottom edge that fades; the guest line stays */
  purse(){ this.el.querySelector('.kPurse').innerHTML = COIN + '<b>' + this.g.coins.get() + '</b>'; }
  pop(e, at){ const q = typeof at === 'string' ? this.el.querySelector(at) : at; if (!q) return; q.classList.remove(e); void q.offsetWidth; q.classList.add(e); }
  draw(){
    const el = this.el, I = this.g.inv, coins = this.g.coins.get(); el.querySelector('h2').textContent = this.t('kr_title');
    const X = el.querySelector('.kX'); X.title = X.ariaLabel = this.t('kr_x'); this.purse();
    el.querySelectorAll('.kTabs button').forEach(b => { b.querySelector('span').textContent = this.t('kr_' + b.dataset.tab); b.classList.toggle('on', b.dataset.tab === this.cur); });
    this.list.innerHTML = ''; this.list.className = 'kList ' + this.cur; this.foot.innerHTML = ''; el.querySelector('.kCard').dataset.tab = this.cur;
    const btn = (host, cls, html, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'kBtn ' + cls; b.innerHTML = html; b.onclick = fn; b.disabled = this.guest; host.append(b); return b; };
    const pic = item => { const i = document.createElement('img'); i.className = 'kPic'; i.alt = ''; i.draggable = false; i.src = iconUrl(item); return i; };   /* the clay icon, cut to its visible box: contain fills the stage */
    const stage = (host, img) => { const s = document.createElement('div'); s.className = 'kStage'; s.append(img); host.append(s); return s; };
    if (this.cur === 'bait'){   /* three cards: the bait icon on the water wash, its name, the harder-fish row and how many you own, Buy with the price (grey with no lip when coins are short) */
      KINDS.forEach(k => { const B = BAIT[k], price = Math.max(0, Math.round(TUNING.fishing[B.priceKey] || 0)), e = document.createElement('div'); e.className = 'kItem kBait'; e.dataset.id = k;
        stage(e, pic(B.item));
        e.insertAdjacentHTML('beforeend', `<b class="kName${this.t('bait_' + k).length > 13 ? ' long' : ''}">${esc(this.t('bait_' + k))}</b><div class="kInfo" title="${esc(this.t('kr_hard'))}">${meter(TUNING.fishing[B.chanceKey])}<i class="kHave">${esc(this.t('kr_have', { n: I.count(B.item) }))}</i></div>`);
        const b = btn(e, 'kBuy', `<span class="kLbl">${esc(this.t('kr_buy'))}</span>${COIN}<span class="kNum">${price}</span>`, () => { if (b.classList.contains('poor')) this.pop('kNo', b); this.buy(k); });
        b.classList.toggle('poor', !this.guest && coins < price); b.setAttribute('aria-disabled', String(this.guest || coins < price)); this.list.append(e); });
      return;
    }
    const all = this.kinds(), pages = this.pages(); this.page = Math.max(0, Math.min(pages - 1, this.page));
    if (!all.length){   /* nothing to sell: the cat says so, no empty grid */
      const e = document.createElement('div'); e.className = 'kEmpty'; e.innerHTML = `<span class="kEmptyFace"></span><p><b>${esc(this.t('kr_none'))}</b><span>${esc(this.t('kr_none2'))}</span></p>`;
      const f = this.face.cloneNode(); f.hidden = false; f.className = 'kPic'; f.onerror = () => { f.src = KRADOK.mapIcon; }; f.src = this.face.hidden || !this.face.src ? KRADOK.mapIcon : this.face.src; e.firstChild.append(f);
      this.list.append(e); this.list.classList.add('none'); if (!this.noneSaid){ this.noneSaid = true; npcSay(this.g, KRADOK, 'none'); } return; }
    all.slice(this.page * 3, this.page * 3 + 3).forEach(f => { const c = I.count(itemOf(f)), e = document.createElement('div'); e.className = 'kItem kFish' + (f.junk ? ' kJunk' : ''); e.dataset.id = f.id;
      stage(e, pic(itemOf(f))).insertAdjacentHTML('beforeend', `<i class="kQty">×${c}</i>`);
      e.insertAdjacentHTML('beforeend', `<b class="kName${(i18n.lang === 'th' ? f.th : f.en).length > 13 ? ' long' : ''}">${esc(i18n.lang === 'th' ? f.th : f.en)}</b>`);
      btn(e, 'kOne', `<span class="kLbl">${esc(this.t('kr_one'))}</span>${COIN}<span class="kNum">${f.sell}</span><span class="kEach">${esc(this.t(f.junk ? 'kr_each_junk' : 'kr_each'))}</span>`, ev => { ev.stopPropagation(); if (!this.swiped) this.sell(f.id, 1); });
      e.onclick = () => { if (!this.swiped) this.sell(f.id, 1); };   /* the whole card sells one too */
      this.list.append(e); });
    const sum = all.reduce((a, f) => a + I.count(itemOf(f)) * f.sell, 0);
    if (pages > 1){ const pg = document.createElement('div'); pg.className = 'kPager';
      const arrow = (d, cls, label) => { const b = btn(pg, 'kArrow ' + cls, '<img src="img/ui/shop-arrow.svg" alt="" draggable="false">', () => this.turn(d)); b.disabled = d < 0 ? this.page === 0 : this.page === pages - 1; b.title = b.ariaLabel = label; return b; };
      arrow(-1, 'kPrev', this.t('kr_prev')); pg.insertAdjacentHTML('beforeend', `<b class="kPage">${this.page + 1} / ${pages}</b>`); arrow(1, 'kNext', this.t('kr_next')); this.foot.append(pg); }
    btn(this.foot, 'kSellAll', `<span class="kLbl">${esc(this.t('kr_all'))}</span>${COIN}<span class="kNum kTotal">${sum}</span>`, () => this.sellAll());
  }
  /* one piece of bait: room in the bag first, then the coins; refused (nothing changes) when short or full */
  buy(kind){
    const B = BAIT[kind]; if (!B || !B.item || this.guest) return false; const g = this.g, I = g.inv, price = Math.max(0, Math.round(TUNING.fishing[B.priceKey] || 0)), max = ITEMS[B.item].stack || 1;
    if (!I.slots.some(s => !s || (s.id === B.item && s.n < max))){ this.say(this.t('kr_full'), null, 'full'); g.sound.play('no'); return false; }
    this.busy = true; const paid = price <= 0 || g.coins.spend(price, 'kradok_' + kind); this.busy = false;   /* no redraw from the coins event: the shaking button stays */
    if (!paid){ this.say(this.t('kr_short', { n: price - g.coins.get() }), null, 'short'); g.sound.play('no'); this.pop('short', '.kPurse'); return false; }
    this.busy = true; I.add(B.item, 1); this.busy = false; pickBait(kind); g.sound.play('pop');   /* buying a bait puts it on the hook (bait row, owner pick B 2026-12-20) */ g.track('kradok_buy', { bait: kind, price, coins: g.coins.get() });
    if (this.isOpen){ this.draw(); this.say(this.t('kr_got', { x: this.t('bait_' + kind) }), B.item, 'got'); } return true;
  }
  /* sell n of a fish or an odd find (id 'squid', 'fish_squid', 'boot' or 'junk_boot'): never more than the bag holds; returns how many were sold */
  sell(id, n = 1){
    id = String(id).replace(/^(fish|junk)_/, ''); const f = SELLS.find(x => x.id === id), g = this.g, I = g.inv; if (!f || this.guest) return 0;
    n = Math.min(Math.floor(n) || 0, I.count(itemOf(f))); if (n <= 0) return 0;
    const coins = n * f.sell; this.busy = true; I.remove(itemOf(f), n); g.bus.emit('inv', { gained: -n, slot: -1 }); if (coins > 0) g.coins.add(coins, 'kradok_sell'); this.busy = false;
    g.sound.play('star'); g.track('kradok_sell', { fish: id, n, coins, junk: !!f.junk }); g.saveSoon();
    if (this.isOpen){ this.draw(); this.say(this.t('kr_sold', { n: coins }), itemOf(f), 'sold'); this.pop('pop', '.kPurse'); } return n;
  }
  /* sell every fish in the bag (all pages) in one go: one coin payout, one telemetry line per kind; returns the coins */
  sellAll(){
    if (this.guest) return 0; const g = this.g, I = g.inv; let total = 0, n = 0; this.busy = true;
    for (const f of this.kinds()){ const c = I.count(itemOf(f)); I.remove(itemOf(f), c); total += c * f.sell; n += c; g.track('kradok_sell', { fish: f.id, n: c, coins: c * f.sell, junk: !!f.junk }); }
    if (n) g.bus.emit('inv', { gained: -n, slot: -1 }); if (total > 0) g.coins.add(total, 'kradok_sell'); this.busy = false; if (!n) return 0;
    g.sound.play('star'); g.saveSoon(); if (this.isOpen){ this.page = 0; this.draw(); this.say(this.t('kr_sold', { n: total }), null, 'sold'); this.pop('pop', '.kPurse'); } return total;
  }
}
