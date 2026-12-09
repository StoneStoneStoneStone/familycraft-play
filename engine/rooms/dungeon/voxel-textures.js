import * as THREE from 'three';
import { tileRandom, tileShade } from '../../world/voxel.js';
import { TUNING } from '../../data/tuning.js';
import { dungeonPalette } from './palette.js';

export const grout = dungeonPalette().ground;
const stone = dungeonPalette().structure;
const size = 128;
const joint = 4;
const light = TUNING.dungeonLight;
const floorTone = -.19;
const brickTone = -.075;

function tint(original, target){
  const mix = THREE.MathUtils.clamp(light.stoneTint, 0, 1);
  return new THREE.Color(original).lerp(new THREE.Color(target), mix).getStyle();
}

function fill(ctx, color, x, y, width, height){
  ctx.fillStyle = color;
  ctx.fillRect(x, y, width, height);
}

function bevel(ctx, x, y, w, h, tone, random, { rounded = false, worn = false, cap = false } = {}){
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, rounded ? [4, 7, 3, 5] : 2);
  ctx.clip();
  const baseTone = worn ? floorTone : brickTone;
  const body = offset => tint(tileShade(stone, tone + offset), tileShade(light.stoneBody, tone - baseTone + offset));
  const upper = offset => tint(tileShade(stone, tone + offset),
    tileShade(light.stoneUpper, tone - baseTone));
  fill(ctx, body(0), x, y, w, h);
  for (let i = 0; i < w * h / 80; i++){
    const px = x + Math.floor(random() * w), py = y + Math.floor(random() * h);
    fill(ctx, body((random() - .5) * .065), px, py,
      2 + Math.floor(random() * 5), 1 + Math.floor(random() * 3));
  }
  if (worn){
    const wear = ctx.createRadialGradient(x + w / 2, y + h / 2, 0, x + w / 2, y + h / 2, Math.min(w, h) / 2);
    wear.addColorStop(0, '#F5E6D33B');
    wear.addColorStop(1, '#F5E6D300');
    fill(ctx, wear, x, y, w, h);
  }
  fill(ctx, upper(.10), x, y, w, 3);
  fill(ctx, upper(.06), x, y + 3, 3, h - 3);
  fill(ctx, body(-.035), x, y + h - 5, w, 5);
  fill(ctx, body(-.07), x, y + h - 2, w, 2);
  fill(ctx, body(-.05), x + w - 3, y + 3, 3, h - 5);
  if (cap) fill(ctx, tint('#F5E6D3', light.stoneUpper), x + 5, y + 1, w - 10, 2);
  ctx.restore();
}

function floor(ctx, random, alternate){
  const mid = alternate ? 58 : 68;
  for (let row = 0; row < 2; row++){
    const split = row === Number(alternate) ? 56 : 71;
    const y = row ? mid : 0, h = (row ? size - mid : mid) - joint;
    const edges = [0, split, size];
    for (let col = 0; col < 2; col++){
      bevel(ctx, edges[col], y, edges[col + 1] - edges[col] - joint, h,
        floorTone + random() * .045, random, { rounded: true, worn: true });
    }
  }
}

function bricks(ctx, random){
  for (let row = 0; row < 2; row++){
    const edges = row ? [0, 34, 98, size] : [0, 66, size];
    for (let i = 1; i < edges.length; i++){
      bevel(ctx, edges[i - 1], row * 64, edges[i] - edges[i - 1] - joint,
        64 - joint, brickTone + (i % 2) * .025, random);
    }
  }
}

function crack(ctx){
  ctx.beginPath();
  ctx.moveTo(75, 8);
  ctx.lineTo(81, 19);
  ctx.lineTo(78, 29);
  ctx.lineTo(91, 39);
  ctx.moveTo(78, 29);
  ctx.lineTo(71, 35);
  ctx.strokeStyle = '#72675B';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function moss(ctx){
  for (const [x, y, w, h, color] of [
    [42, 104, 15, 5, '#85836B'], [47, 100, 9, 5, '#929078'],
    [52, 109, 13, 5, '#7D7E65'], [62, 106, 6, 4, '#909077'],
    [48, 107, 3, 2, '#ADAA8C']
  ]) fill(ctx, color, x, y, w, h);
}

function tile(draw, seed, jointColor = light.stoneJoint){
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  fill(ctx, tint(grout, jointColor), 0, 0, size, size);
  draw(ctx, tileRandom(seed));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  return texture;
}

let textures;
export function dungeonTextures(){
  return textures ??= {
    floor: tile((ctx, random) => floor(ctx, random, false), 71, light.floorJoint),
    floorAlt: tile((ctx, random) => floor(ctx, random, true), 83, light.floorJoint),
    wall: tile(bricks, 97),
    crack: tile((ctx, random) => { bricks(ctx, random); crack(ctx); }, 97),
    moss: tile((ctx, random) => { bricks(ctx, random); moss(ctx); }, 97),
    cap: tile((ctx, random) => bevel(ctx, 0, 0, size - joint, size - joint, .02, random, { cap: true }), 107),
    frame: tile((ctx, random) => {
      bevel(ctx, 0, 0, size - joint, 79 - joint, -.025, random);
      bevel(ctx, 0, 79, size - joint, size - 79 - joint, -.065, random);
      fill(ctx, '#B57A4E', 21, 43, 5, 2);
    }, 113)
  };
}
