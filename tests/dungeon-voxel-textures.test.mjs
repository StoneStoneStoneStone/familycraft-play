import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';

const base = process.env.BASE || 'http://localhost:8787/';
const preview = new URL('design/dungeon/round3/textures.html', base);
const response = await fetch(preview);
assert.ok(response.ok, 'voxelTexturesFamily: texture preview must be served');
const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu']
});
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1180, height: 620 });
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  await page.goto(preview.href);
  const result = await page.evaluate(async () => {
    const { dungeonTextures, grout } = await import('../../../engine/rooms/dungeon/voxel-textures.js');
    const THREE = await import('three');
    const { TUNING: { dungeonLight: light } } = await import('../../../engine/data/tuning.js');
    const tiles = dungeonTextures();
    const reference = document.createElement('canvas').getContext('2d');
    function rgba(joint){
      reference.fillStyle = new THREE.Color(grout).lerp(new THREE.Color(joint),
        THREE.MathUtils.clamp(light.stoneTint, 0, 1)).getStyle();
      reference.fillRect(0, 0, 1, 1);
      return String(reference.getImageData(0, 0, 1, 1).data);
    }
    return {
      names: Object.keys(tiles),
      family: Object.entries(tiles).every(([name, texture]) => {
        const canvas = texture.image;
        const pixels = canvas.getContext('2d');
        return canvas.width === 128 && canvas.height === 128 &&
          String(pixels.getImageData(64, 127, 1, 1).data) === rgba(name.startsWith('floor') ? light.floorJoint : light.stoneJoint) &&
          texture.magFilter === THREE.LinearFilter && texture.minFilter === THREE.LinearMipmapLinearFilter &&
          texture.colorSpace === THREE.SRGBColorSpace && texture.anisotropy === 8;
      }),
      sheet: document.querySelector('canvas').toDataURL().split(',')[1]
    };
  });
  assert.deepEqual(result.names, ['floor', 'floorAlt', 'wall', 'crack', 'moss', 'cap', 'frame']);
  assert.ok(result.family, 'voxelTexturesFamily: every tile must match outside filtering and use the wall or floor grout');
  assert.deepEqual(errors, []);
  await writeFile(new URL('../design/dungeon/round3/textures.png', import.meta.url), Buffer.from(result.sheet, 'base64'));
  console.log('voxelTexturesFamily passed');
} finally { await browser.close(); }
