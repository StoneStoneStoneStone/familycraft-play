// Play checks for monster hit sounds: each critter kind has its own hit sound, and a critical hit adds its own sound on top.
// Needs the local server: node serve.mjs (port 8787). Run: node tests/hit-sounds.test.mjs
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const URL = process.env.URL || 'http://localhost:8787/game.html?debug&fresh&skin=c';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
const errs = []; const p = await b.newPage(); await p.setViewport({ width: 1180, height: 620, deviceScaleFactor: 1.5 });
p.on('pageerror', e => errs.push(String(e))); p.on('response', r => { if (r.status() >= 400 && !/favicon|audio\/bgm/.test(r.url())) errs.push(r.status() + ' ' + r.url()); });
await p.goto(URL, { waitUntil: 'networkidle0', timeout: 90000 }); await new Promise(r => setTimeout(r, 4000));
const C = {};
/* spy: every Sound.play call is recorded by name; hit(kind, crit) puts a fresh critter of that kind next to the player and lands one sword strike on it */
const run = async code => p.evaluate(new Function('return (async()=>{const g=window.__g, P=g.player, B=P.body; const TUNING=(await import("./engine/data/tuning.js")).TUNING;' +
  'const S=g.sound; if(!S.__spy){ const orig=S.play.bind(S); S.__log=[]; S.play=(n,o)=>{ S.__log.push(n); return orig(n,o); }; S.__spy=true; }' +
  'const hit=(kind,crit)=>{ const W=g.world, m=g.mobs.add(Math.round(B.x+W.H0),Math.round(B.z+W.H0),{kind,respawn:1e9,roam:0}); m.body.x=B.x+.6; m.body.z=B.z; m.body.y=B.y; S.__log=[]; S.critT=0; P.strike({type:"slash",mob:m,melee:{dmg:1,reach:1.5},crit}); return S.__log.slice(); };' + code + '})()'));
C.tuning = await run(`const H = TUNING.hitSfx; return !!H && ['bone','soft','squish','shell','leaf','moss','ice','pitchVar','critPitch','critSting','critThump','bossPitch'].every(k => typeof H[k] === 'number')`);
C.kindsDiffer = await run(`const a = hit('jelly', false), c = hit('bonelet', false), d = hit('beetle', false), e = hit('frost', false); window.__hs = { a, c, d, e };
  return a.includes('hit-squish') && c.includes('hit-bone') && d.includes('hit-shell') && e.includes('hit-ice') && !a.includes('crit')`);
C.everyKindHasSound = await run(`const { KINDS } = await import('./engine/entity/things.js'), keys = Object.keys(KINDS).map(k => g.sound.hitKey(k)); return keys.every(k => /^hit/.test(k)) && new Set(keys).size >= 5`);
C.critSound = await run(`const L = hit('spiky', true); window.__crit = L; return L.includes('hit-leaf') && L.includes('crit') && L.indexOf('hit-leaf') < L.indexOf('crit')`);
C.normalNoCrit = await run(`const L = hit('moss', false); return L.includes('hit-moss') && !L.includes('crit')`);
C.bossBone = await run(`return g.sound.hitKey('boss') === 'hit-bone'`);
C.playsWithAudio = await run(`S.on = true; S.ensure(); await S.loadSfx(); const ok = ['hit','hit-bone','hit-squish','hit-shell','hit-leaf','hit-moss','hit-ice','crit'].every(n => { try { S.critT = 0; S.play(n, { rate: 1.1 }); return true; } catch(e){ return false; } }); return ok && S.has('hit-bone') && S.has('ting') && S.has('land')`);
const detail = await p.evaluate(() => ({ normal: window.__hs, crit: window.__crit }));
const failed = Object.keys(C).filter(k => !C[k]);
console.log(JSON.stringify(C, null, 1)); console.log('logged', JSON.stringify(detail)); console.log('passed', Object.keys(C).length - failed.length, 'of', Object.keys(C).length, failed.length ? 'FAILED: ' + failed.join(', ') : ''); console.log('errors', errs);
await b.close(); process.exit(failed.length || errs.length ? 1 : 0);
