// Traffic saver for the paid carrier (Supabase Realtime bills 1 message sent + 1 per device that receives it).
// It sits between Net (net.js) and the Supabase channel. The game still produces its state 10 times a second:
//   1. alone in the room: state is not sent (one small 'st' every aloneSec, so a late friend is still found)
//   2. everything produced in one frame travels as one 'batch' message, in the order it was produced
//   3. a state that did not change is not repeated (once every idleSec as a safety net)
//   4. direct link: state goes device to device (WebRTC), free of charge. One-off events travel both ways and are
//      used once, so a lost link never loses a block or an item. No link, or a silent one: back to the paid carrier.
// Older clients (no `nv` in their messages) get plain single messages, exactly as before.
// Every number is in TUNING.netSave; on: 0 passes every message straight through, p2p: 0 turns off only the direct link.
import { rtcLink, canRtc } from './direct.js';

const STATE = new Set(['st', 'mobs', 'boss', 'dWaves']);      // only the newest one matters
const PRESENCE = new Set(['hello', 'snap', 'st', 'batch']);   // proof that a device plays in this room
const VERSION = 2, GONE_MS = 12000, KEEP_FRAMES = 600, MAX_BATCH = 2048;

/* what makes a state 'the same': the clock runs on by itself on the guest, so the hour alone is no news. null = always send */
function signature(m){
  if (m.k === 'st'){ if (m.bq) return null; const { hr, f, ...rest } = m; return JSON.stringify(rest); }
  if (m.k === 'boss' && m.st !== 'wait' && m.st !== 'won') return null;
  return JSON.stringify(m);
}

export function netSaver({ id, raw, onMsg, opts, now = () => performance.now(), defer = queueMicrotask, link = rtcLink, rtc = canRtc(), epoch = Date.now() }){
  const peers = new Map(), sent = new Map(), stats = { paid: 0, heard: 0, direct: 0, skipped: 0 };
  let queue = [], waiting = false, seq = epoch, wasDirect = false, aloneAt = -Infinity, closed = false;
  const p2p = () => rtc && !!opts.p2p;

  const pay = m => { stats.paid++; return raw(m); };
  const stamp = m => ({ ...m, f: id, nv: VERSION, ...(p2p() && { rtc: 1 }) });

  function drop(pid){ const p = peers.get(pid); if (!p) return; peers.delete(pid); p.link?.close(); }
  function learn(m){
    let p = peers.get(m.f);
    if (!p){ if (!PRESENCE.has(m.k) && m.k !== 'rtc') return null; p = { id: m.f, nv: 0, rtc: false, rx: 0, seen: new Set(), stateQ: 0, link: null, tries: 0, tryAt: 0 }; peers.set(m.f, p); sent.clear(); }
    p.rx = now(); if (m.k === 'hello') sent.clear();   /* a newcomer gets every state at once */
    if (PRESENCE.has(m.k) || m.k === 'rtc'){ p.nv = Number(m.nv) || 0; p.rtc = m.rtc === 1; }
    return p;
  }

  /* ---------- the direct link ---------- */
  function openLink(p, offer){
    p.link?.close(); const t = now();
    const L = p.link = link({ offer,
      signal: (type, sdp) => { if (!closed && p.link === L) pay(stamp({ k: 'rtc', to: p.id, t: type, sdp })); },
      onOpen: () => { L.rx = now(); L.openAt = now(); },
      onData: text => { let m; try { m = JSON.parse(text); } catch (e) { return; } L.rx = p.rx = now(); if (m && m.k === 'batch' && m.f === p.id) unpack(m, p); },
      onClose: () => { if (p.link !== L) return; if (L.openAt && now() - L.openAt > 30000) p.tries = 0; p.link = null; p.tryAt = now() + 5000 * 2 ** p.tries; } });
    L.born = t; L.rx = t; L.tx = t;
  }
  const alive = L => !!L && L.ready() && now() - L.rx < opts.stallSec * 1000;
  function direct(){ if (!p2p() || !peers.size) return false; for (const p of peers.values()) if (p.nv < VERSION || !alive(p.link)) return false; return true; }

  function tick(){   /* runs with every 'st' the game makes (10 a second) */
    const t = now();
    for (const p of peers.values()){
      if (t - p.rx > GONE_MS){ drop(p.id); continue; }
      const L = p.link;
      if (L){
        if (L.ready()){ if (t - L.tx > 800){ L.tx = t; L.send('{"k":"p"}'); }   /* keeps the other side sure of the link while my state goes the paid way */
          if (t - L.rx > 15000) L.fail(); }
        else if (t - L.born > 15000) L.fail();
      } else if (p2p() && p.rtc && p.nv >= VERSION && id > p.id && p.tries < 3 && t >= p.tryAt){ p.tries++; openLink(p, null); }   /* one side offers: the larger id */
    }
    const d = direct(); if (d !== wasDirect){ wasDirect = d; sent.clear(); }   /* after a change of road the newest state goes again */
    return d;
  }

  /* ---------- out ---------- */
  function flush(){
    waiting = false; const list = queue; queue = []; if (!list.length || closed) return;
    let modern = peers.size > 0; for (const p of peers.values()) if (p.nv < VERSION) modern = false;
    if (!modern){ for (const m of list) pay(stamp(m)); return; }
    const q = ++seq, head = { k: 'batch', f: id, q };
    if (direct()){
      const text = JSON.stringify({ ...head, messages: list }); let ok = true;
      for (const p of peers.values()){ p.link.tx = now(); if (!p.link.send(text)) ok = false; }
      if (ok){ stats.direct++; const events = list.filter(m => !STATE.has(m.k)); if (events.length) pay(stamp({ ...head, messages: events })); return; }
    }
    pay(list.length === 1 && !STATE.has(list[0].k) ? stamp(list[0]) : stamp({ ...head, messages: list }));
  }
  function send(m){
    if (!opts.on) return pay(m);
    if (STATE.has(m.k)){
      const d = m.k === 'st' ? tick() : direct(), t = now();
      if (!peers.size){ if (m.k !== 'st' || t - aloneAt < opts.aloneSec * 1000){ stats.skipped++; return; } aloneAt = t; }
      else if (!d){ const s = signature(m), o = sent.get(m.k); if (s !== null && o && o.s === s && t - o.t < opts.idleSec * 1000){ stats.skipped++; return; } sent.set(m.k, { s, t }); }
    }
    if (m.k === 'snap' || m.k === 'bye'){ flush(); return pay(stamp(m)); }   /* the whole island is big, and 'bye' must leave before the page does */
    queue.push(m); if (!waiting){ waiting = true; defer(flush); }
  }

  /* ---------- in ---------- */
  function unpack(m, p){
    if (!Array.isArray(m.messages) || m.messages.length > MAX_BATCH || !Number.isSafeInteger(m.q)) return;
    const heard = p.seen.has(m.q), old = m.q <= p.stateQ;   /* the same events come by both roads; an older state never overwrites a newer one */
    if (!heard){ p.seen.add(m.q); if (p.seen.size > KEEP_FRAMES) p.seen.delete(p.seen.values().next().value); }
    if (!old && m.messages.some(x => x && STATE.has(x.k))) p.stateQ = m.q;
    for (const x of m.messages){
      if (!x || typeof x.k !== 'string' || x.k === 'batch' || x.k === 'rtc' || (STATE.has(x.k) ? old : heard)) continue;
      try { onMsg({ ...x, f: m.f }); } catch (e) { console.error(e); }
    }
  }
  function receive(m){
    stats.heard++;
    if (closed || !m || typeof m !== 'object' || typeof m.f !== 'string' || m.f === id) return;
    const p = learn(m);
    if (m.k === 'rtc'){ if (m.to === id && p2p() && typeof m.sdp === 'string' && m.sdp.length < 20000){ if (m.t === 'offer' && id < m.f) openLink(p, m.sdp); else if (m.t === 'answer') p.link?.answer(m.sdp); } return; }
    if (m.k === 'batch') return unpack(m, p);
    onMsg(m); if (m.k === 'bye') drop(m.f);
  }
  return { send, receive, stats, get direct(){ return direct(); }, peers, close(){ flush(); closed = true; for (const pid of [...peers.keys()]) drop(pid); } };
}
