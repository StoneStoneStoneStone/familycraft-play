// BASE=http://127.0.0.1:8791/ node tests/downed-net.test.mjs
import assert from 'node:assert/strict';
import { checkoutURL } from './checkout-server.mjs';
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const base = await checkoutURL(process.env.BASE || 'http://127.0.0.1:8791/');
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
const run = (page, code) => page.evaluate(new Function('return (async()=>{const g=window.__g,P=g.player,B=P.body,W=g.world,I=g.inv,N=g.net,D=g.recovery;' + code + '})()'));
import { useLocalRelay } from './use-local-relay.mjs';
async function open(){
  const p = await (await b.createBrowserContext()).newPage();
  await useLocalRelay(p);
  await p.setViewport({width:844,height:390,deviceScaleFactor:1});
  await p.goto(base+'game.html?debug&fresh&skin=c&net=wifi');
  await p.waitForFunction(()=>window.__g?.player?.model);
  return p;
}
try {
  const A=await open(), Bp=await open();
  const code=await run(A,'await N.make(); return N.code');
  await run(Bp,`await N.join('${code}')`);
  for(const [p,x] of [[A,55],[Bp,56]]){
    await p.waitForFunction(()=>[...window.__g.net.remotes.values()].some(r=>r.s));
    await run(p,`P.spawn(W.wx(${x}),W.wx(65)); P.safe=99`);
  }
  await A.waitForFunction(()=>window.__g.recovery.friends().some(r=>Math.abs(r.s.x-window.__g.player.body.x)<2));
  await run(A,"P.safe=0; P.hurt(99,'test')");
  await Bp.waitForFunction(()=>!!window.__g.recovery.target());
  assert.equal(await run(Bp,'return D.press()'),true);
  await A.waitForFunction(()=>window.__g.player.down?.held>.2);
  assert.deepEqual(await run(A,`
    const f=P.down.helper, epoch=P.down.epoch;
    const stale={k:'st',f,rm:g.room.id,x:B.x,z:B.z,y:B.y,help:{...N.remotes.get(f).helping}};
    N.recv({k:'bye',f}); N.recv(stale); N.recv({k:'help',f,to:N.id,epoch,on:true,seq:99,room:g.room.id});
    D.update(0); return [P.down.held,P.down.left<=4,N.remotes.has(f)]`),[0,true,false]);
  console.log('ok staleHelp');
} finally { await b.close(); }
