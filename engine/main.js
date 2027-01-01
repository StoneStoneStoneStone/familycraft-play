// Entry point: pick the room from the address (?room=home) and start.
import { Game } from './game.js';
import { i18n } from './core/i18n.js';
import home from './rooms/home.js';
import tower from './rooms/tower.js';
import blueprint from './rooms/blueprint.js';
import dig from './rooms/dig.js';
import escape from './rooms/escape.js';
import obby from './rooms/obby.js';
import code from './rooms/code.js';
import dungeon from './rooms/dungeon.js';
import skull from './rooms/skull.js';
import mine from './rooms/mine.js';
import { mountTogether } from './ui/together.js';
import { loadData } from './data/tuning.js';
import { boot } from './core/boot.js';
import { profilesOn } from './data/profiles.js';
import { mountSchoolYear, mountStart } from './ui/dressing-room.js';
boot.progress(.35, 'island');

const ROOMS = { home, tower, blueprint, dig, escape, code, obby, dungeon, skull, mine };
const id = (location.search.match(/room=(\w+)/) || [])[1] || 'home';
i18n.apply();
// links from the Family Journey app: ?player=strong|stark|dad|mom (or a character id) picks who plays,
// ?back=<url> adds a "back to Family Journey" button (only familyjourney.io or this computer)
const QS = new URLSearchParams(location.search), WHO = { strong: 'boy', stark: 'boy', dad: 'man', mom: 'woman', girl: 'girl4', daughter: 'girl4', son: 'boy' };
const pl = (QS.get('player') || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16);
if (QS.has('baglv')){ try{ localStorage.setItem('fc-bag-lv', JSON.stringify(Math.max(0, Math.min(6, parseInt(QS.get('baglv'), 10) || 0)))); }catch(e){} }
const wr = (QS.get('wear') || '').toLowerCase().replace(/[^a-z]/g, '').slice(0, 16); if (QS.has('wear')){ try{ localStorage.setItem('fc-wear', JSON.stringify(wr || null)); }catch(e){} }
if (pl){ try{ localStorage.setItem('fc-avatar', JSON.stringify(WHO[pl] || pl)); localStorage.setItem('fc-profile', JSON.stringify(pl)); }catch(e){} }
const back = QS.get('back'); let backOk = false; try{ const u = new URL(back); backOk = (u.protocol === 'https:' && /(^|\.)familyjourney\.io$/.test(u.hostname)) || /^(localhost|127\.0\.0\.1)$/.test(u.hostname); }catch(e){}
if (backOk){ const a = document.getElementById('backFJ'); a.href = back; a.hidden = false; }
const game = new Game(document.getElementById('c'));
mountSchoolYear(game);
// start screen (who is playing) + dressing room; the island keeps loading behind it (start-screen PLAN-dressing-room.md)
let ready = () => {}; const readyP = new Promise(r => { ready = r; }); if (profilesOn()) mountStart(game, readyP);
if (/[?&]debug/.test(location.search)) window.__g = game;
if (/[?&]fresh/.test(location.search)) for (const k of ['fc-save-', 'fc-save2-']) localStorage.removeItem(k + id);   // fc-save2- is the live key (game.js SAVE); ?fresh used to miss it (bug 2026-12-17)
loadData().then(() => { boot.progress(.45, 'island'); return game.enter(ROOMS[id] || home); }).then(async () => {
  const l = document.getElementById('load'); l.style.opacity = 0; setTimeout(() => l.remove(), 700);
  mountTogether(game); i18n.apply();
  ready();
  if (id === 'dungeon' && !profilesOn()) await game.ensureSchoolYear();
  const join = (location.search.match(/[?&]join=([A-Za-z]{4})(?:&|$)/) || [])[1]; if (join) game.net.join(join);   // exactly 4 letters: ?join=ABCDE no longer joins ABCD
  const host = QS.get('host'); if (!join && /^[A-Za-z]{4}$/.test(host || '')) game.net.start(host.toUpperCase(), true);
});

// Landscape only (owner, 2026-11-26). On phones the first touch asks the browser to go full screen and hold landscape;
// Android does it, iPhone Safari does not allow it, so the #rotate screen (css/npc.css) asks the player to turn the phone.
if (matchMedia('(pointer:coarse)').matches){
  const lang = () => { const el = document.getElementById('rotate'); if (el) el.querySelectorAll('[data-th]').forEach(e => { e.textContent = e.dataset[i18n.lang] || e.dataset.th; }); };
  lang(); i18n.onChange(lang);
  const lock = () => { const d = document.documentElement, o = screen.orientation; if (!o || !o.lock) return; const go = () => o.lock('landscape').catch(() => {});
    if (document.fullscreenElement) go(); else if (d.requestFullscreen) d.requestFullscreen({ navigationUI: 'hide' }).then(go).catch(() => {}); };
  addEventListener('pointerup', lock, { once: true });
}

// Debug-only, harmless swings for paused third-person screenshots.
if (window.__g === game) window.__slashPeak = (kind = 'slash') => {
  const g = game, p = g.player, inv = g.inv;
  if (!inv.count('sword')) inv.add('sword', 1, true);
  const slot = inv.slots.findIndex(s => s?.id === 'sword');
  if (slot < 0) throw Error(i18n.one('Free one inventory slot / กรุณาเว้นช่องเก็บของหนึ่งช่อง'));
  if (slot) inv.swap(slot, 0);
  inv.select(0);
  p.cutN = kind === 'slash2' ? 1 : 0;
  const a = p.beginSwing(kind === 'charged' ? { type:'strike', kind:'strike', level:1 } : { type:'slash' });
  g.dressing = false;
  requestAnimationFrame(function check(){
    if (p.action !== a) return;
    const trail = g.anim.trail;
    if (trail?.action === a && a.hit && kind === 'back') trail.impact(true, g.camera);
    if (trail?.action === a && trail.arc.visible && trail.arcMs >= trail.cfg.wipeMs*(trail.calm ? trail.cfg.calmScale : 1)/2){
      g.dressing = true;
    } else requestAnimationFrame(check);
  });
};
