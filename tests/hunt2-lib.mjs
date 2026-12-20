// Shared helper for the bug-hunt group 2 tests (2026-12-20). Needs the local server: PORT=8901 HOST=127.0.0.1 node serve.mjs
// (or BASE=http://host:port/). Each test: node tests/<name>.test.mjs, prints PASS/FAIL lines and exits non-zero on a failure.
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
export const BASE = process.env.BASE || 'http://127.0.0.1:8901/';
export const wait = ms => new Promise(r => setTimeout(r, ms));
export async function launch(){
  const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
  const errs = [];
  // every page gets its own profile unless ctx is passed (two players = two profiles, a reload = the same profile)
  async function open(url, tag = 'page', ctx){ ctx = ctx || await b.createBrowserContext(); const p = await ctx.newPage(); await p.setViewport({ width: 844, height: 390, deviceScaleFactor: 1 }); p.ctx = ctx;
    p.on('pageerror', e => errs.push(tag + ': ' + String(e)));
    await go(p, url); return p; }
  return { b, errs, open };
}
export async function go(p, url){ await p.goto(url.startsWith('http') ? url : BASE + url, { waitUntil: 'domcontentloaded', timeout: 90000 }); await ready(p); }
export async function ready(p){ await p.waitForFunction(() => window.__g?.player?.model && window.__g.room && !document.getElementById('load'), { timeout: 90000, polling: 250 }); await wait(1200); }
// run code in the page with the usual short names: g, P (player), B (body), W (world), I (bag), N (net)
export const run = (p, code) => p.evaluate(new Function('return (async()=>{const g=window.__g, P=g.player, B=P.body, W=g.world, I=g.inv, N=g.net; const wait=ms=>new Promise(r=>setTimeout(r,ms)); const stand=(x,z)=>{ B.x=W.wx(x); B.z=W.wx(z); B.y=W.top(x,z)+.01; B.vy=0; }; ' + code + '})()'));
export async function finish(b, errs, checks){
  let bad = 0; for (const [k, v] of Object.entries(checks)){ console.log((v === true ? 'PASS ' : 'FAIL ') + k + (v === true ? '' : '  -> ' + JSON.stringify(v))); if (v !== true) bad++; }
  if (errs.length){ console.log('FAIL page errors', errs.slice(0, 5)); bad++; }
  await Promise.race([b.close(), wait(4000)]); console.log(bad ? bad + ' FAILED' : 'ALL PASS'); process.exit(bad ? 1 : 0);
}
