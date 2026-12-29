// Bakes the Fishy Cat's face picture (img/npc/kradok/face.png) from his 3D model, once, offline (fix6, final review 2 M6):
// the shop header and the minimap show this PNG instead of loading a second copy of models/npc-kradok.glb in the game.
// How: headless Chrome opens the game (same three.js build, same GLB, same studio lights as the shop's fish and bait renders:
// engine/ui/fishbook.js setup), renders his head at 512 x 512 on a clear background, a friendly 3/4 front view with both ears
// inside the frame, then scales it down to 256 x 256. Run with the worktree's server up:
//   BASE=http://192.168.1.179:8790/ node tools/bake-kradok-face.mjs [out.png] [yaw] [pitch] [headFrac] [fit] [lift]
// (yaw/pitch: his turn in radians; headFrac: the top share of his height that is head and hat; fit: margin; lift: moves the head up the frame)
import { writeFileSync } from 'node:fs';
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const BASE = process.env.BASE || 'http://192.168.1.179:8790/';
const out = process.argv[2] || new URL('../img/npc/kradok/face.png', import.meta.url).pathname;
const [yaw, pitch, headFrac, fit, lift] = [process.argv[3] ?? .42, process.argv[4] ?? .08, process.argv[5] ?? .54, process.argv[6] ?? 1, process.argv[7] ?? .06].map(Number);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal'] });
try {
  const p = await b.newPage(); await p.goto(BASE + 'game.html?debug&fresh', { waitUntil: 'networkidle0', timeout: 90000 });
  await p.waitForFunction(() => window.__g && window.__g.room, { timeout: 60000 });
  const data = await p.evaluate(async (yaw, pitch, headFrac, fit, lift) => {
    const THREE = await import('three'), { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'), { studio } = await import(new URL('engine/ui/fishbook.js', location.href).href);
    const gl = await new GLTFLoader().loadAsync(new URL('models/npc-kradok.glb', location.href).href), m = gl.scene, S = studio(), N = 512;
    S.r.setSize(N, N, false); S.cam.aspect = 1; S.cam.updateProjectionMatrix();
    m.rotation.set(pitch, yaw, 0); S.scene.add(m); m.updateMatrixWorld(true);
    /* the head: the top headFrac of the mesh's own points (a skinned model's object box is not reliable), whole width so both ears fit */
    const all = new THREE.Box3(), v = new THREE.Vector3(), pts = [];
    m.traverse(o => { if (!o.isMesh) return; const P = o.geometry.attributes.position; for (let i = 0; i < P.count; i += 3){ v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); pts.push(v.clone()); all.expandByPoint(v); } });
    const cut = all.max.y - (all.max.y - all.min.y) * headFrac, box = new THREE.Box3(); for (const q of pts) if (q.y >= cut) box.expandByPoint(q);
    const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3()), t = Math.tan(S.cam.fov * Math.PI / 360);
    const dist = Math.max(size.y, size.x) / (2 * t) * fit + size.z / 2; mid.y -= Math.max(size.y, size.x) * fit * lift; S.cam.position.set(mid.x, mid.y, mid.z + dist); S.cam.lookAt(mid);
    S.r.render(S.scene, S.cam); S.scene.remove(m);
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(S.r.domElement, 0, 0, N, N, 0, 0, 256, 256);
    /* the frame must not cut the hat or the ears: the top, left and right edges stay clear (the shoulders may run off the bottom, like a bust) */
    const px = x.getImageData(0, 0, 256, 256).data; let edge = 0; for (let i = 0; i < 256; i++) for (const [a, b2] of [[i, 0], [0, i], [255, i]]) if (b2 < 200 && px[(b2 * 256 + a) * 4 + 3] > 8) edge++;
    return { url: c.toDataURL('image/png'), edge };
  }, yaw, pitch, headFrac, fit, lift);
  writeFileSync(out, Buffer.from(data.url.split(',')[1], 'base64')); console.log('wrote', out, 'edge px touching the frame:', data.edge);
} finally { await b.close(); }
