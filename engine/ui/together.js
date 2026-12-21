// "Play together" panel: make a room (shows the code, a link and a QR for the other device) or type a
// code to join. A small chip at the top shows the room and whether the partner is here.
import { i18n } from '../core/i18n.js';

i18n.add({
  th: { tog: 'เล่นด้วยกัน', togMake: 'สร้างห้อง', togJoin: 'เข้าห้อง', togCode: 'รหัส 4 ตัว', togLeave: 'ออกจากห้อง', togCopy: 'คัดลอกลิงก์', togCopied: 'คัดลอกแล้ว',
        st_off: '', st_connecting: 'กำลังเชื่อมต่อ…', st_waiting: 'รอคนเข้าห้อง {code}', st_joining: 'กำลังเข้าห้อง {code}…', st_together: 'เล่นด้วยกันในห้อง {code}', st_nohost: 'ไม่พบเจ้าของห้อง {code}', st_full: 'ห้อง {code} เต็มแล้ว', st_fail: 'เชื่อมต่อไม่ได้',
        via_supabase: 'ผ่านอินเทอร์เน็ต เล่นจากที่ไหนก็ได้', via_wifi: 'ผ่าน Wi-Fi บ้าน อีกเครื่องต้องอยู่ Wi-Fi เดียวกัน', via_window: 'ทดลองในเครื่องนี้: เปิดลิงก์ในอีกหน้าต่าง', together_in: 'เข้ามาบนเกาะของเพื่อนแล้ว',
        togFamL: 'ครอบครัว · ใช้ได้ตลอด', togFriL: 'เพื่อน · เปลี่ยนทุกรอบ', togNewFam: 'เปลี่ยนรหัสครอบครัว', togNewFamQ: 'เปลี่ยนรหัสครอบครัวไหม? เครื่องในบ้านต้องพิมพ์รหัสใหม่', togFamGo: 'เข้าเกาะบ้าน · FAMILY {code}', togAsFam: 'เข้าเกาะในฐานะ ครอบครัว', togAsFri: 'เข้าเกาะในฐานะ เพื่อน', togMore: 'พิมพ์ต่ออีก 4 ตัว', togBad: 'ลองพิมพ์ FAMILY หรือ FRIEND แล้วตามด้วยรหัส 4 ตัว', st_knocking: 'กำลังเรียกเกาะบ้าน FAMILY {code}…', st_nofamily: 'เกาะบ้าน FAMILY {code} ยังไม่เปิดห้อง' },
  en: { tog: 'Play together', togMake: 'Make a room', togJoin: 'Join', togCode: '4-letter code', togLeave: 'Leave room', togCopy: 'Copy link', togCopied: 'Copied',
        st_off: '', st_connecting: 'Connecting…', st_waiting: 'Waiting in room {code}', st_joining: 'Joining room {code}…', st_together: 'Playing together in {code}', st_nohost: 'No one is hosting {code}', st_full: 'Room {code} is full', st_fail: 'Could not connect',
        via_supabase: 'Over the internet. Play from anywhere.', via_wifi: 'Over home Wi-Fi. The other device must be on the same Wi-Fi.', via_window: 'Try-out on this device: open the link in another window.', together_in: 'You are on your partner\'s island',
        togFamL: 'Family · always the same', togFriL: 'Friend · new every time', togNewFam: 'Change family code', togNewFamQ: 'Change the family code? Devices at home must type the new one', togFamGo: 'Go to home island · FAMILY {code}', togAsFam: 'Join as family', togAsFri: 'Join as a friend', togMore: 'Type 4 more letters', togBad: 'Type FAMILY or FRIEND, then the 4 letters', st_knocking: 'Calling home island FAMILY {code}…', st_nofamily: 'Home island FAMILY {code} has no room open' }
});
const $ = id => document.getElementById(id);

export function mountTogether(game){
  const net = game.net, box = $('togBox'), chip = $('togChip');
  const show = () => {
    const s = net.status, on = net.on; $('togIdle').hidden = on; $('togRoom').hidden = !on;
    $('togState').textContent = i18n.t('st_' + s, { code: net.code }); $('togVia').textContent = on ? i18n.t('via_' + net.via) : '';
    const host = on && net.host; $('togCodes').hidden = !host; $('togNewFam').hidden = !host; $('togCodeBig').hidden = host;
    $('togCodeBig').textContent = net.role === 'family' && net.fam ? 'FAMILY ' + net.fam : net.code;
    if (host){ $('togFamCode').textContent = net.fam || ''; $('togFriCode').textContent = net.code; }
    let fj = ''; try{ fj = localStorage.getItem('fc-family-join') || ''; }catch(e){} const fb = $('togFamBtn'); fb.hidden = on || !/^[A-Z]{4}$/.test(fj); fb.dataset.code = fj; fb.textContent = i18n.t('togFamGo', { code: fj });
    if (!on) hint(); chip.hidden = !on; chip.className = 'hud clay ' + (s === 'together' ? 'on' : 'wait');
    $('togChipTxt').textContent = s === 'together' ? [...net.remotes.values()].map(r => r.s && r.s.nm).filter(Boolean).join(', ') || net.code : net.code;
    if (on && net.host) qr(net.joinUrl()); else $('togQr').innerHTML = '';
  };
  net.onStatus(show); i18n.onChange(show);
  $('togMake').onclick = async () => { await net.make(); show(); };
  const hint = () => { const p = parseCode($('togInput').value), h = $('togHint');
    h.textContent = ['knocking', 'nofamily'].includes(net.status) ? i18n.t('st_' + net.status, { code: net.code }) : p.ready ? i18n.t(p.role === 'family' ? 'togAsFam' : 'togAsFri') : p.more ? i18n.t('togMore') : p.bad ? i18n.t('togBad') : ''; };
  const go = async p => { if (p.role === 'family') await net.joinFamily(p.code); else await net.join(p.code, true); show(); };
  $('togJoinBtn').onclick = () => { const p = parseCode($('togInput').value); if (p.ready) go(p); };
  $('togFamBtn').onclick = () => { const c = $('togFamBtn').dataset.code; if (/^[A-Z]{4}$/.test(c || '')) go({ role: 'family', code: c, ready: true }); };
  $('togNewFam').onclick = () => { if (confirm(i18n.t('togNewFamQ'))){ net.newFamCode(); show(); } };
  $('togInput').oninput = e => { e.target.value = parseCode(e.target.value).text; hint(); };
  $('togLeaveBtn').onclick = () => { net.leave(); show(); };
  $('togCopyBtn').onclick = () => { navigator.clipboard && navigator.clipboard.writeText(net.joinUrl()).then(() => { $('togCopyBtn').textContent = i18n.t('togCopied'); setTimeout(() => $('togCopyBtn').textContent = i18n.t('togCopy'), 1500); }); };
  chip.onclick = () => $('set').classList.add('on');
  setInterval(() => { if (net.status === 'together') show(); }, 2000);
  show();
}

/* what the child typed: FAMILY + 4 letters, FRIEND + 4 letters, or a bare 4-letter room code (an old link, or a friend's code typed alone)
   (owner 2026-12-21). Room codes never hold I or O, so FAMI and FRIE are only ever the start of a word. */
export function parseCode(v){ const L = String(v || '').toUpperCase().replace(/[^A-Z]/g, '');
  for (const [w, role] of [['FAMILY', 'family'], ['FRIEND', 'friend']]){
    if (L.startsWith(w)){ const code = L.slice(w.length, w.length + 4); return { role, code, ready: code.length === 4, more: code.length < 4, text: code ? w + ' ' + code : w }; }   /* no space after a bare word, or Backspace could never get past it */
    if (L.length >= 3 && w.startsWith(L)) return { role, code: '', ready: false, more: true, text: L }; }
  if (L.length > 4) return { role: '', code: '', ready: false, bad: true, text: L.slice(0, 10) };   /* FAMLY ABCD: a misspelt word, never a room code (codes are 4 letters) */
  return { role: 'friend', code: L, ready: L.length === 4, more: false, text: L }; }

let qrFor = '';
async function qr(url){
  if (url === qrFor) return; qrFor = url; const el = $('togQr');
  if (!window.qrcode){ try{ await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }catch(e){ return; } }
  try{ const q = window.qrcode(0, 'M'); q.addData(url); q.make(); el.innerHTML = ''; const im = new Image(); im.src = q.createDataURL(5, 2); im.alt = 'QR'; el.appendChild(im); }catch(e){}
}
