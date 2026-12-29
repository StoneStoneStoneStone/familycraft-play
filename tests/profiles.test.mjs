// Profile store checks (engine/data/profiles.js): migration from old keys, bad data, names, saving. Run: node tests/profiles.test.mjs
const mem = new Map();
globalThis.localStorage = { getItem: k => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k), clear: () => mem.clear() };
globalThis.location = { search: '?fam=A' };
// the catalogue pulls in the whole game (tuning -> world -> three); stand in for it with the same three hats, owned = fc-owned
import { registerHooks } from 'node:module';
const profUrl = new URL('../engine/data/profiles.js', import.meta.url).href;
const WARD = "export const WARDROBE = ['explorer','explorer_fern','explorer_sky'].map(id => ({ id, slot: 'hat' })); export const owned = () => new Set(JSON.parse(localStorage.getItem('fc-owned') || '[]'));";
const hooks = registerHooks({ resolve(spec, ctx, next){ if (ctx.parentURL === profUrl && spec === './wardrobe.js') return { url: 'data:text/javascript,' + encodeURIComponent(WARD), shortCircuit: true }; return next(spec, ctx); } });
const { profiles, load, migrate, clean, cleanName, KEY, profilesOn, ROLES } = await import(profUrl).finally(() => hooks.deregister());
const C = {}, reset = (o = {}) => { mem.clear(); for (const [k, v] of Object.entries(o)) mem.set(k, JSON.stringify(v)); };

reset(); C.freshDeviceHasNoProfiles = load().profiles.length === 0;
reset({ 'fc-avatar': 'man' }); C.legacyDadMigrates = (() => { const d = load(); return d.profiles.length === 1 && d.profiles[0].role === 'dad' && d.profiles[0].name === '' && !d.profiles[0].wear.hat; })();
reset({ 'fc-avatar': 'girl3', 'fc-wear': 'explorer_fern', 'fc-owned': ['explorer_fern'] }); C.legacyKidWithFernHat = (() => { const p = load().profiles[0]; return p.role === 'daughter' && p.wear.hat === 'explorer_fern'; })();
reset({ 'fc-avatar': 'boy', 'fc-wear': 'explorer_sky' }); C.unownedLegacyHatDropped = !load().profiles[0].wear.hat;
reset({ 'fc-wear': 'explorer_fern', 'fc-owned': ['explorer_fern'] }); C.hatOnlyDeviceGetsSon = load().profiles[0].role === 'son';
reset(); mem.set(KEY, '{not json'); C.corruptStorageIsEmpty = load().profiles.length === 0;
C.badEntriesDropped = clean({ version: 1, activeId: 'x', profiles: [{ role: 'wizard' }, null, { id: 'a', role: 'mum', wear: { hat: 'crown' } }] }).profiles.length === 1;
C.unknownHatRemoved = !clean({ version: 1, profiles: [{ id: 'a', role: 'mum', wear: { hat: 'crown' } }] }).profiles[0].wear.hat;
C.nameTrimmed = cleanName('  น้อง   ภูมิ  ') === 'น้อง ภูมิ';
C.thaiNameCutByLetters = (() => { const n = cleanName('ก้'.repeat(30)); return [...new Intl.Segmenter('th', { granularity: 'grapheme' }).segment(n)].length === 20 && n.endsWith('ก้'); })();
reset(); const a = profiles.make('son'); a.name = 'Phum'; profiles.put(a); const b = profiles.make('son'); b.name = 'Phum'; profiles.put(b);
C.schoolYearRoundTrip = (() => {
  const saved = profiles.put({ ...a, year: 'Y3' }, false);
  return saved.year === 'Y3' && profiles.get(a.id).year === 'Y3' && profiles.active().id === b.id &&
    !profiles.put({ ...a, year: 'Y8' }, false).year && !clean({ version: 1, profiles: [{ role: 'dad', year: 'R' }] }).profiles[0].year;
})();
C.sameNameTwoKids = profiles.all().length === 2 && profiles.active().id === b.id;
C.legacyKeysWritten = JSON.parse(mem.get('fc-avatar')) === 'boy' && JSON.parse(mem.get('fc-wear')) === null;
const d = profiles.make('daughter'); d.wear = { hat: 'explorer_sky' }; profiles.put(d); C.daughterIsNewFamilyGirl = ROLES.daughter.base() === 'girl' && JSON.parse(mem.get('fc-wear')) === 'explorer_sky';
profiles.markUnseen(a.id, 'explorer_fern'); C.badgeAdded = profiles.unseen(a.id).includes('explorer_fern'); profiles.seen(a.id, 'explorer_fern'); C.badgeCleared = profiles.unseen(a.id).length === 0;
C.blockedStorageReportsFailure = (() => { const s = localStorage.setItem; localStorage.setItem = () => { throw new Error('quota'); }; const r = profiles.put(profiles.make('mum')); localStorage.setItem = s; return r === false; })();
C.onWithFamA = profilesOn(); location.search = '?fam=A&profiles=0'; C.offSwitch = !profilesOn(); location.search = ''; C.offByDefault = !profilesOn();
void migrate;
const bad = Object.entries(C).filter(([, v]) => !v); console.log(JSON.stringify(C, null, 1)); console.log(`passed ${Object.keys(C).length - bad.length} of ${Object.keys(C).length}`); process.exit(bad.length ? 1 : 0);
