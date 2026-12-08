import * as THREE from 'three';

const materials = new Map();
const TAU = Math.PI * 2;

function randomSource(){
  let seed = 18731;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function wash(ctx, size, stops){
  const gradient = ctx.createLinearGradient(0, 0, 0, size);
  stops.forEach(([at, color]) => gradient.addColorStop(at, color));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
}

function brush(ctx, size, random){
  for (let i = 0; i < 120; i++){
    const x = random() * size, y = random() * size;
    const length = size * (.08 + random() * .42);
    const shade = i % 2 ? '#fff8ec' : '#8a5737';
    const gradient = ctx.createLinearGradient(x, y, x + length, y);
    gradient.addColorStop(0, shade + '00');
    gradient.addColorStop(.45, shade + '30');
    gradient.addColorStop(1, shade + '00');
    ctx.fillStyle = gradient;
    ctx.fillRect(x, y, length, 1 + random() * 4);
  }
}

function flecks(ctx, size, random, color, count, edgeOnly = false){
  ctx.fillStyle = color;
  for (let i = 0; i < count; i++){
    const x = random() * size, distance = random();
    const y = size * (edgeOnly ? (i % 2 ? .07 + distance * .17 : .76 + distance * .17) : distance);
    const width = 2 + random() * 7, height = 2 + random() * 4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + width * .7, y - height * .35);
    ctx.lineTo(x + width, y + height * .6);
    ctx.lineTo(x + width * .2, y + height);
    ctx.fill();
  }
}

function streak(ctx, x, y, width, length, alpha){
  const rust = ctx.createLinearGradient(x, y, x, y + length);
  rust.addColorStop(0, `rgba(174, 91, 48, ${alpha})`);
  rust.addColorStop(.30, `rgba(197, 117, 64, ${alpha * .8})`);
  rust.addColorStop(1, 'rgba(224, 168, 108, 0)');
  ctx.fillStyle = rust;
  ctx.beginPath();
  ctx.moveTo(x - width * .5, y + length * .12);
  ctx.quadraticCurveTo(x, y - length * .12, x + width * .5, y + length * .08);
  ctx.bezierCurveTo(x + width * .24, y + length * .4, x + width * .42, y + length * .75, x + width * .05, y + length);
  ctx.quadraticCurveTo(x - width * .21, y + length * .58, x - width * .5, y + length * .12);
  ctx.fill();
}

function hullU(x, z){
  return Math.atan2(x, z) / TAU + .5;
}

function paintHull(ctx, size, random, { width, height, waterline, marks }){
  const water = 1 - waterline / height;
  wash(ctx, size, [[0, '#6fd3bd'], [.3, '#2fb39e'], [water - .05, '#228a7a'], [1, '#1b6e62']]);
  wash(ctx, size, [[0, '#447b5600'], [water - .12, '#447b5600'], [water - .03, '#5a7a4f99'],
    [water + .05, '#4a6e4caa'], [water + .2, '#447b5600'], [1, '#447b5600']]);
  brush(ctx, size, random);
  flecks(ctx, size, random, '#164f45c0', 420);
  flecks(ctx, size, random, '#fff8ec80', 90);
  for (let i = 0; i < 26; i++) streak(ctx, random() * size, size * (.04 + random() * .06), 3 + random() * 5, size * (.10 + random() * .18), .35 + random() * .3);
  for (const [z, y, length, spread] of marks){
    for (const side of [-1, 1]){
      const x = hullU(side * width / 2, z) * size;
      const top = (1 - y / height) * size;
      streak(ctx, x - spread * .2, top, spread * .7, length / height * size * 1.35, .85);
      streak(ctx, x + spread * .3, top + 4, spread * .28, length / height * size * .9, .5);
    }
  }
}

function wood(ctx, size, random, boards){
  if (boards){
    const boardWidth = size / boards;
    for (let i = 0; i < boards; i++){
      ctx.fillStyle = ['#fff8ec18', '#a65f3011', '#fff8ec08', '#b2774d16'][i % 4];
      ctx.fillRect(i * boardWidth, 0, boardWidth, size);
      ctx.fillStyle = '#87533290';
      ctx.fillRect(i * boardWidth, 0, 1, size);
      ctx.fillStyle = '#fff8ec60';
      ctx.fillRect(i * boardWidth + 1, 0, 1, size);
    }
  }
  for (let i = 0; i < 170; i++){
    const x = random() * size, y = random() * size;
    const length = (random() * .55 + .14) * size, bend = (random() - .5) * 9;
    const gradient = ctx.createLinearGradient(x, y, x, y + length);
    const shade = i % 2 ? '#754021' : '#fff8ec';
    gradient.addColorStop(0, shade + '00');
    gradient.addColorStop(.35, shade + '48');
    gradient.addColorStop(1, shade + '00');
    ctx.strokeStyle = gradient;
    ctx.lineWidth = .7 + random() * 1.25;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + bend, y + length * .25, x - bend, y + length * .64, x + bend * .3, y + length);
    ctx.stroke();
  }
}

function fabric(ctx, size){
  wash(ctx, size, [[0, '#fff8ec13'], [.38, '#fff8ec34'], [1, '#fff8ec05']]);
  for (let i = 0; i < size; i += 4){
    ctx.fillStyle = '#fff8ec55';
    ctx.fillRect(i, 0, 1, size);
    ctx.fillStyle = '#91593b48';
    ctx.fillRect(0, i, size, 1);
  }
}

function paint(ctx, size, random, kind, hull){
  switch (kind){
    case 'hull':
      paintHull(ctx, size, random, hull);
      break;
    case 'trim':
      wash(ctx, size, [[0, '#fff8ec54'], [.45, '#fff8ec00'], [1, '#b57a4e35']]);
      brush(ctx, size, random);
      flecks(ctx, size, random, '#9c6a44d0', 220, true);
      for (let i = 0; i < 10; i++) streak(ctx, random() * size, size * .55, 4 + random() * 6, size * (.2 + random() * .3), .55);
      break;
    case 'deck':
      wood(ctx, size, random, 13);
      wash(ctx, size, [[0, '#fff8ec0a'], [.35, '#fff8ec26'], [.76, '#fff8ec09'], [1, '#bf7d4b10']]);
      break;
    case 'oak':
    case 'staves':
      wood(ctx, size, random, kind === 'staves' ? 10 : 0);
      break;
    case 'paint':
      wash(ctx, size, [[0, '#fff8ec50'], [.6, '#fff8ec00'], [1, '#a5683c40']]);
      brush(ctx, size, random);
      flecks(ctx, size, random, '#8a573790', 70);
      break;
    case 'fabric':
      fabric(ctx, size);
      break;
    case 'funnel':
      brush(ctx, size, random);
      wash(ctx, size, [[0, '#64564a9a'], [.21, '#8a6c555b'], [.46, '#8a6c5500'], [1, '#8a6c5500']]);
      for (const x of [.12, .37, .49, .72, .89]){
        streak(ctx, x * size, .18 * size, 4 + random() * 5, (.12 + random() * .10) * size, .55);
      }
      break;
    case 'funnelBand':
      brush(ctx, size, random);
      wash(ctx, size, [[0, '#69504288'], [.45, '#79513d36'], [1, '#79513d00']]);
      break;
  }
}

export function boatMaterial(kind, color, hull){
  const key = kind + color;
  if (materials.has(key)) return materials.get(key);

  const size = ['hull', 'trim', 'deck'].includes(kind) ? 512 : 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d'), random = randomSource();
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, size, size);
  paint(ctx, size, random, kind, hull);

  const pixels = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < pixels.data.length; i += 4){
    const grain = Math.round((random() - .5) * 7);
    pixels.data[i] += grain;
    pixels.data[i + 1] += grain;
    pixels.data[i + 2] += grain;
  }
  ctx.putImageData(pixels, 0, 0);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  if (['hull', 'trim', 'staves', 'funnel', 'funnelBand'].includes(kind)) map.wrapS = THREE.RepeatWrapping;
  const material = new THREE.MeshStandardMaterial({ map, roughness: .86 });
  materials.set(key, material);
  return material;
}

export function mapHullUV(geometry, height){
  const position = geometry.attributes.position, uv = geometry.attributes.uv;
  const sides = geometry.groups[1];
  for (let i = 0; i < sides.start; i++){
    uv.setXY(i, .5 + position.getX(i) / 5, .45 + position.getZ(i) / 14);
  }
  for (let i = sides.start; i < sides.start + sides.count; i += 3){
    const u = [0, 1, 2].map(j => hullU(position.getX(i + j), position.getZ(i + j)));
    const crossesSeam = Math.max(...u) - Math.min(...u) > .5;
    for (let j = 0; j < 3; j++){
      const x = crossesSeam && u[j] < .5 ? u[j] + 1 : u[j];
      uv.setXY(i + j, x, position.getY(i + j) / height);
    }
  }
  uv.needsUpdate = true;
  return geometry;
}

export function mapDeckUV(geometry, width, length){
  const position = geometry.attributes.position, uv = geometry.attributes.uv;
  for (let i = 0; i < position.count; i++){
    uv.setXY(i, .5 + position.getX(i) / width, .5 + position.getZ(i) / length);
  }
  uv.needsUpdate = true;
  return geometry;
}

export function mapBoxUV(geometry, width, height, depth){
  const { position, normal, uv } = geometry.attributes;
  const capCount = geometry.groups[0].count;
  for (let i = 0; i < position.count; i += 3){
    const alongZ = Math.abs(normal.getX(i)) > Math.abs(normal.getZ(i));
    for (let j = i; j < i + 3; j++){
      const x = position.getX(j) / width, y = position.getY(j) / height, z = position.getZ(j) / depth;
      if (i < capCount) uv.setXY(j, .5 + x, .5 + z);
      else uv.setXY(j, .5 + (alongZ ? z : x), .5 + y);
    }
  }
  uv.needsUpdate = true;
  return geometry;
}
