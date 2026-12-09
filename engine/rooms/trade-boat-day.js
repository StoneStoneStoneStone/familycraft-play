// The trading boat's day at the home pier (spec docs/superpowers/specs/2026-12-08-trade-boat-daily-design.md):
// it sails in from the open sea south of the pier at dawn, docks, warns at dusk, then backs out, turns and sails away.
// While it is away its deck blocks are taken out (no walking on water) and the gangplank goes with it.
// If anyone stands on the deck when it should leave, it waits until everyone has stepped off.
// Each arrival is a new trade day: the shop stock and a new family order (an unfinished order carries on) come from that number.
import { TUNING } from '../data/tuning.js';
import { BLOCK } from '../world/voxel.js';
import { TRADE_BOAT, tradeBoatCells } from './home-island.js';
import { boatPhase, newOrder } from '../world/trade-day.js';
import { i18n } from '../core/i18n.js';

const smooth = u => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };
const OUT = 26;   /* how far south (cells) the boat is when it first shows up or when it vanishes */

export class TradeBoatDay {
  constructor(game, pier, saved){
    this.g = game; this.mesh = pier.userData.trade; this.plank = pier.userData.tradePlank;
    this.day = Math.max(1, (saved && saved.day) | 0) || 1;
    this.order = saved && saved.order && saved.order.need ? saved.order : newOrder(this.day);
    this.met = !!(saved && saved.met); this.paid = (saved && saved.paid) | 0;
    this.deck = null; this.lastH = null; this.phase = null; this.leaveU = 0; this.waitT = 0;
    const W = game.world; this.home = { x: W.wx(TRADE_BOAT.cx), y: this.mesh.position.y, z: W.wx(TRADE_BOAT.cz) };
    this.setDeck(true); this.place(0, 0, true);   /* deck stays until the first update after the player has spawned, so a rider saved on deck lands on it, not in the sea */
  }
  /* raw set: the boat area is locked against digging and building, so World.set would refuse */
  setDeck(on){
    if (this.deck === on) return; this.deck = on;
    const W = this.g.world, T = TRADE_BOAT, { floor, wall } = tradeBoatCells(), put = (x, y, z) => {
      const i = W.idx(x, y, z), cur = W.cells[i];
      if (on ? cur === 0 : cur === BLOCK.boat_deck){ W.cells[i] = on ? BLOCK.boat_deck : 0; W.dirty = true; } };
    floor.forEach(([x, z]) => put(x, T.deckY - 1, z)); wall.forEach(([x, z]) => { put(x, T.deckY, z); put(x, T.deckY + 1, z); });
  }
  /* is anybody (this player or a friend) standing on the boat? */
  riders(){
    const W = this.g.world, [x0, x1, z0, z1] = TRADE_BOAT.area, on = p => { const x = p.x + W.H0, z = p.z + W.H0; return x > x0 - .5 && x < x1 + .5 && z > z0 - .5 && z < z1 + .5 && p.y > TRADE_BOAT.deckY - .6 && p.y < TRADE_BOAT.deckY + 2.5; };
    if (on(this.g.player.body)) return true;
    const net = this.g.net; if (net && net.remotes) for (const r of net.remotes.values()) if (r.s && on(r.pos)) return true;
    return false;
  }
  newDay(){
    this.day++; if (this.order.done) this.order = newOrder(this.day);
    this.g.bus.emit('trade', { day: this.day, phase: this.phase }); this.g.saveSoon && this.g.saveSoon();
    const net = this.g.net; if (net && net.on && net.host) net.send({ k: 'trade', day: this.day, order: this.order });
  }
  place(dz, yaw, visible){ const m = this.mesh; m.visible = visible; m.position.set(this.home.x, this.home.y, this.home.z + dz); m.rotation.y = yaw; if (this.plank) this.plank.visible = visible && dz === 0; }
  update(dt){
    this.loadHorn(); const T = TUNING.tradeBoat, h = this.g.day.h, last = this.lastH;
    const net = this.g.net, guest = !!(net && net.on && !net.host);   /* online, only the host counts trade days (a guest's clock is nudged back and forth by the host's) */
    if (last != null && h !== last && !guest){ const wrapped = h < last; if ((!wrapped && last < T.arrive && h >= T.arrive) || (wrapped && (h >= T.arrive || last < T.arrive))) this.newDay(); }
    this.lastH = h;
    let ph = boatPhase(h, T);
    /* leaving waits for riders; once it has left the dock it carries on even if the clock jumps */
    if (ph === 'arriving' && this.leaveU === 0 && this.deck && this.riders()) ph = 'docked';   /* stayed aboard all night: it never left */
    if ((ph === 'leaving' || ph === 'away') && this.leaveU === 0 && this.deck && this.riders()){
      ph = 'leavingSoon'; this.waitT -= dt;
      if (this.waitT <= 0){ this.waitT = 6; this.g.hud.say(i18n.lang === 'en' ? 'Waiting for everyone to step off the boat' : 'รอทุกคนลงจากเรือก่อนนะ', 3000); }
    }
    if (this.leaveU > 0 && ph === 'leavingSoon') ph = 'leaving';   /* once under way it does not come back if the clock is nudged a little earlier (a guest's clock follows the host's) */
    if (this.leaveU === 0 && ph === 'leaving') this.horn();   /* the horn as it casts off */
    if (ph === 'leaving' || (ph === 'away' && this.leaveU > 0 && this.leaveU < 1)) this.leaveU = Math.min(1, this.leaveU + (dt ? dt / T.sailSec : 1));
    else if (ph === 'arriving' || ph === 'docked') this.leaveU = 0;
    if (ph !== this.phase){ if (ph === 'arriving' && this.phase !== null) this.horn(); this.phase = ph; this.g.bus.emit('trade', { day: this.day, phase: ph }); }
    if (ph === 'docked' || ph === 'leavingSoon'){ this.setDeck(true); this.place(0, 0, true); return; }
    this.setDeck(false);
    if (ph === 'arriving'){ const u = (h - T.arrive) / (T.docked - T.arrive); this.place(OUT * (1 - smooth(u)) ** 2 + .001, 0, true); return; }
    if (this.leaveU > 0 && this.leaveU < 1){ const u = this.leaveU, s = smooth(u / .3), v = Math.max(0, (u - .3) / .7);
      this.place(4 * s + (OUT - 4) * v * v + .001, Math.PI * s, true); return; }
    this.place(OUT, Math.PI, false);
  }
  /* a soft ship horn (two low notes a third apart, warm and filtered, like a little steamer); quieter the further away you are */
  /* the real horn recording (audio/sfx/boat-horn.mp3, CC0, see audio/CREDITS.md), loaded once the sound system has started */
  loadHorn(){ const S = this.g.sound; if (TradeBoatDay.hornBuf !== undefined || !S || !S.ctx) return; TradeBoatDay.hornBuf = null;
    fetch(new URL('../../audio/sfx/boat-horn.mp3', import.meta.url)).then(r => r.arrayBuffer()).then(b => new Promise((ok, no) => S.ctx.decodeAudioData(b, ok, no))).then(buf => { TradeBoatDay.hornBuf = buf; }).catch(() => {}); }
  horn(){
    const S = this.g.sound, T = TUNING.tradeBoat; if (!S || !S.on || !S.ctx || !(T.hornVol > 0)) return;
    const P = this.g.player.body, d = Math.hypot(P.x - this.mesh.position.x, P.z - this.mesh.position.z), vol = T.hornVol * Math.max(0, 1 - d / T.hornReach); if (vol < .02) return;
    this.hornAt = performance.now();
    if (TradeBoatDay.hornBuf){ const c = S.ctx, src = c.createBufferSource(), gn = c.createGain(); src.buffer = TradeBoatDay.hornBuf; gn.gain.value = vol; src.connect(gn); gn.connect(S.master); src.start(); return; }
    /* not loaded yet: a soft made-up horn instead */
    const c = S.ctx, out = c.createGain(), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; lp.Q.value = .7; out.gain.value = vol * .5; lp.connect(out); out.connect(S.master);
    [[0, 1.5], [1.85, .7]].forEach(([at, len]) => { const t = c.currentTime + at, g = c.createGain();
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + .22); g.gain.setValueAtTime(1, t + len); g.gain.exponentialRampToValueAtTime(.001, t + len + .55); g.connect(lp);
      [110, 138.6].forEach(f => { const o = c.createOscillator(), lfo = c.createOscillator(), dep = c.createGain(); o.type = 'sawtooth'; o.frequency.value = f;
        lfo.frequency.value = 5.2; dep.gain.value = 1.2; lfo.connect(dep); dep.connect(o.frequency); o.connect(g); o.start(t); lfo.start(t); o.stop(t + len + .7); lfo.stop(t + len + .7); }); });
    this.hornAt = performance.now();
  }
  save(){ return { day: this.day, order: this.order, met: this.met, paid: this.paid }; }
}
