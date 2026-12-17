// Player profiles (start-screen PLAN-dressing-room.md, phase 1): who is playing on this device, their name and outfit.
// One versioned document in localStorage 'fc-profiles'. Coins and owned items stay shared by the whole device (owner pick A),
// so a profile only keeps its own look, what it wears and its new-item badges. Old keys fc-avatar / fc-wear stay written for the
// rest of the game and for recovery.
import { isSchoolYear } from '../core/school-year.js';
import { store } from '../core/core.js';
import { WARDROBE, owned } from './wardrobe.js';

export const KEY = 'fc-profiles';
const famA = () => typeof location !== 'undefined' && new URLSearchParams(location.search).get('fam') === 'A';
// role -> the character the game loads; with ?fam=A that is the current in-game family (design/family-v4, owner pick B)
export const ROLES = {
  dad:      { th: 'พ่อ',     en: 'Dad',      base: () => 'man',   pic: 'img/profiles/p-dad.jpg' },
  mum:      { th: 'แม่',     en: 'Mum',      base: () => 'woman', pic: 'img/profiles/p-mum.jpg' },
  son:      { th: 'ลูกชาย',  en: 'Son',      base: () => 'boy',   pic: 'img/profiles/p-son.jpg' },
  daughter: { th: 'ลูกสาว', en: 'Daughter', base: () => famA() ? 'girl' : 'girl4', pic: 'img/profiles/p-daughter.jpg' }
};
// legacy fc-avatar id -> role, for the one-time move of an old device into a profile
const AVATAR_ROLE = { man: 'dad', woman: 'mum', boy: 'son', stark: 'son', boy2: 'son', boy3: 'son', girl: 'daughter', girl2: 'daughter', girl3: 'daughter', girl4: 'daughter' };
export const NAME_MAX = 20;

const uid = () => (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const hatIds = () => new Set(WARDROBE.filter(w => w.slot === 'hat').map(w => w.id));
// trim, squash spaces and cut at NAME_MAX letters (graphemes, so Thai vowel and tone marks stay with their letter)
export function cleanName(s){
  const t = String(s ?? '').replace(/\s+/g, ' ').trim(); if (!t) return '';
  if (typeof Intl !== 'undefined' && Intl.Segmenter){ const g = [...new Intl.Segmenter('th', { granularity: 'grapheme' }).segment(t)].map(x => x.segment); return g.slice(0, NAME_MAX).join(''); }
  return [...t].slice(0, NAME_MAX).join('');
}
function cleanProfile(p){
  if (!p || typeof p !== 'object' || !ROLES[p.role]) return null;
  const hats = hatIds(), wear = {}; if (p.wear && hats.has(p.wear.hat)) wear.hat = p.wear.hat;
  if (p.wear && WARDROBE.some(w => w.slot === 'top' && w.id === p.wear.top)) wear.top = p.wear.top;   /* outfit (leaf set), owner 2026-12-18 */
  return { id: typeof p.id === 'string' && p.id ? p.id : uid(), role: p.role, name: cleanName(p.name), ...((p.role === 'son' || p.role === 'daughter') && isSchoolYear(p.year) ? { year: p.year } : {}), look: { baseId: ROLES[p.role].base() }, wear, voice: null, created: typeof p.created === 'string' ? p.created : new Date().toISOString() };
}
export function clean(doc){
  const out = { version: 1, activeId: null, profiles: [], unseenByProfile: {} };
  if (!doc || typeof doc !== 'object' || doc.version !== 1) return out;
  const seen = new Set(); for (const p of Array.isArray(doc.profiles) ? doc.profiles : []){ const c = cleanProfile(p); if (c && !seen.has(c.id)){ seen.add(c.id); out.profiles.push(c); } }
  out.activeId = seen.has(doc.activeId) ? doc.activeId : null;
  const u = doc.unseenByProfile || {}; for (const id of seen) if (Array.isArray(u[id])) out.unseenByProfile[id] = u[id].filter(x => typeof x === 'string');
  return out;
}
// first run on a device that played before profiles: keep their character and hat as one unnamed profile
export function migrate(get = k => store.get(k)){
  const av = get('fc-avatar'), hat = get('fc-wear'), doc = clean(null);
  const role = AVATAR_ROLE[av] || (hat ? 'son' : null); if (!role) return doc;
  const p = cleanProfile({ role, name: '', wear: hat && owned().has(hat) ? { hat } : {} }); doc.profiles.push(p); return doc;
}
export function load(){
  const raw = store.get(KEY, null); if (raw === null){ const d = migrate(); save(d); return d; }
  return clean(raw);
}
export function save(doc){ try{ localStorage.setItem(KEY, JSON.stringify(doc)); return true; }catch(e){ return false; } }

export const profiles = {
  all(){ return load().profiles; },
  get(id){ return load().profiles.find(p => p.id === id) || null; },
  active(){ const d = load(); return d.profiles.find(p => p.id === d.activeId) || null; },
  make(role){ return cleanProfile({ role, name: '' }); },
  // save one profile (new or edited) and make it the one playing; re-reads the latest document first (another tab may have saved)
  put(p, makeActive = true){ const d = load(), c = cleanProfile(p); if (!c) return false; const i = d.profiles.findIndex(x => x.id === c.id);
    if (i >= 0) d.profiles[i] = c; else d.profiles.push(c); if (makeActive) d.activeId = c.id; if (!save(d)) return false; if (makeActive) this.applyLegacy(c); return c; },
  setActive(id){ const d = load(); if (!d.profiles.some(p => p.id === id)) return false; d.activeId = id; save(d); this.applyLegacy(this.get(id)); return true; },
  // the rest of the game still reads the old keys
  applyLegacy(p){ if (!p) return; store.set('fc-avatar', ROLES[p.role].base()); store.set('fc-wear', p.wear.hat || null); store.set('fc-top', p.wear.top || null); store.set('fc-profile', p.role); },
  unseen(id){ return load().unseenByProfile[id] || []; },
  markUnseen(id, itemId){ const d = load(); const l = d.unseenByProfile[id] || (d.unseenByProfile[id] = []); if (!l.includes(itemId)) l.push(itemId); save(d); },
  seen(id, itemId){ const d = load(), l = d.unseenByProfile[id]; if (!l) return; d.unseenByProfile[id] = l.filter(x => x !== itemId); save(d); },
  label(p, lang){ return p.name || ROLES[p.role][lang] || ROLES[p.role].th; }
};
// feature switch: the start screen and dressing room are on with the new family (?fam=A) or ?profiles; ?profiles=0 turns them off
export const profilesOn = () => { if (typeof location === 'undefined') return false; const q = new URLSearchParams(location.search); if (q.get('profiles') === '0') return false; return famA() || q.has('profiles'); };
