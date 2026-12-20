// The Wi-Fi relay says who a message is from (economy fix review, 2026-12-20): each device gets a secret key when it joins a room;
// a post without a key is refused, a post with a key is sent on as that device whatever "f" it claims, and a name already in the room cannot be taken.
// Needs the local server: BASE (default http://127.0.0.1:8901/). Plain node, no browser.
const BASE = process.env.BASE || 'http://127.0.0.1:8901/', code = 'QZQZ', C = {};
const wait = ms => new Promise(r => setTimeout(r, ms));
function join(id, key = 'k' + id){ const ac = new AbortController(), got = []; let tok = null, status = 0;
  const ready = fetch(BASE + 'fc/room/' + code + '?id=' + id + (key ? '&key=' + key : ''), { signal: ac.signal }).then(async r => { status = r.status; if (!r.ok) return;
    const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
    (async () => { try { for (;;){ const { value, done } = await rd.read(); if (done) break; buf += dec.decode(value);
      let k; while ((k = buf.indexOf('\n\n')) >= 0){ const ev = buf.slice(0, k); buf = buf.slice(k + 2);
        const name = (ev.match(/^event: (.*)$/m) || [])[1], data = (ev.match(/^data: (.*)$/m) || [])[1];
        if (name === 'tok') tok = data; else if (data) got.push(JSON.parse(data)); } } } catch {} })(); }).catch(() => {});
  return { ready, got, get tok(){ return tok; }, get status(){ return status; }, close: () => ac.abort() }; }
const post = (body, tok) => fetch(BASE + 'fc/room/' + code, { method: 'POST', body: JSON.stringify(body), headers: tok ? { 'x-fc-tok': tok } : {} }).then(r => r.status);
try {
  const A = join('HOSTAAAA'), B = join('GUESTBBB'); await A.ready; await B.ready; await wait(300);
  C.eachGetsAKey = (typeof A.tok === 'string' && A.tok.length >= 16 && B.tok && A.tok !== B.tok) || { a: A.tok, b: B.tok };
  C.noKeyRefused = (await post({ k: 'coins', f: 'HOSTAAAA', to: 'GUESTBBB', n: 5 })) === 403;
  C.wrongKeyRefused = (await post({ k: 'coins', f: 'HOSTAAAA' }, 'nope')) === 403;
  await wait(200); C.refusedNotDelivered = B.got.length === 0 || B.got;
  C.keyedPostAccepted = (await post({ k: 'coins', f: 'HOSTAAAA', to: 'GUESTBBB', n: 5 }, B.tok)) === 204;
  await wait(300); const m = A.got.find(x => x.k === 'coins');
  C.senderIsTheKeyOwner = (m && m.f === 'GUESTBBB') || A.got;
  C.senderDoesNotHearItself = !B.got.some(x => x.k === 'coins') || B.got;
  const A2 = join('HOSTAAAA', 'otherpage'); await A2.ready; await wait(200); C.nameCannotBeTaken = A2.status === 409 || A2.status; A2.close();
  const A3 = join('HOSTAAAA', null); await A3.ready; await wait(200); C.noKeyCannotJoin = A3.status === 409 || A3.status; A3.close();
  C.batchSenderStamped = await (async () => { await post({ k: 'batch', f: 'HOSTAAAA', messages: [{ k: 'st' }] }, B.tok); await wait(300); const b = A.got.find(x => x.k === 'batch'); return (b && b.f === 'GUESTBBB') || A.got; })();
  // the same page reconnecting (same key) takes its line back with a new token; nobody hears a goodbye
  const B2 = join('GUESTBBB'); await B2.ready; await wait(400);
  C.reconnectAllowed = (B2.status === 200 && B2.tok && B2.tok !== B.tok) || { s: B2.status };
  C.oldTokenDead = (await post({ k: 'x' }, B.tok)) === 403;
  C.newTokenWorks = (await post({ k: 'y' }, B2.tok)) === 204;
  C.noByeOnReconnect = !A.got.some(x => x.k === 'bye') || A.got.filter(x => x.k === 'bye');
  A.close(); B.close(); B2.close();
} catch (e){ C.ran = String(e).slice(0, 300); }
let bad = 0; for (const [k, v] of Object.entries(C)){ console.log((v === true ? 'PASS ' : 'FAIL ') + k + (v === true ? '' : '  -> ' + JSON.stringify(v))); if (v !== true) bad++; }
console.log(bad ? bad + ' FAILED' : 'ALL PASS'); process.exit(bad ? 1 : 0);
