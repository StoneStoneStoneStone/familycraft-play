import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const p = await b.newPage(); await p.setViewport({ width: 900, height: 560 });
const reqs = []; const t0 = Date.now();
p.on('request', r => reqs.push([Date.now() - t0, r.url().replace('http://127.0.0.1:8823/', '')]));
p.on('requestfailed', r => console.log('FAILED', r.url(), r.failure()?.errorText));
p.on('response', r => { if (r.status() >= 400) console.log('HTTP', r.status(), r.url()); });
p.on('pageerror', e => console.log('PAGEERR', String(e)));
await p.goto('http://127.0.0.1:8823/game.html?debug', { waitUntil: 'load', timeout: 90000 });
console.log('loaded at', Date.now() - t0);
await new Promise(r => setTimeout(r, 15000));
const late = reqs.filter(([t]) => t > Date.now() - t0 - 12000);
console.log('total', reqs.length, 'late', late.length); console.log(JSON.stringify(late.slice(-12)));
// second load like the test
const t1 = Date.now(); try { await p.goto('http://127.0.0.1:8823/game.html?debug', { waitUntil: 'networkidle0', timeout: 60000 }); console.log('reload idle in', Date.now() - t1); } catch (e) { console.log('reload', String(e).slice(0, 80)); console.log(JSON.stringify(reqs.filter(([t]) => t > t1 - t0 + 20000).slice(-12))); }
await b.close();
