import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { TUNING } from '../../data/tuning.js';

export function workshopColors(){
  const style = getComputedStyle(document.documentElement);
  return Object.fromEntries(['sky','sky-dark','leaf','leaf-dark','leaf-light','oak','oak-dark','oak-light',
    'cream','paper','sun','berry','teal','ink'].map(name => [name,style.getPropertyValue('--fc-'+name).trim()]));
}

function random(seed){
  return () => {
    seed = (Math.imul(1664525,seed)+1013904223) >>> 0;
    return seed / 0x100000000;
  };
}

// A small stippled clay finish shared by every piece on a layer.
function clayGrain(){
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d'), rand = random(27);
  ctx.fillStyle = 'white';
  ctx.fillRect(0,0,128,128);
  for (let i = 0; i < 440; i++){
    ctx.fillStyle = 'rgba(85,62,36,.16)';
    ctx.beginPath();
    ctx.ellipse(rand()*128,rand()*128,1+rand()*2,.5+rand(),rand()*Math.PI,0,2*Math.PI);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function sculpt(group){
  const geometry = new Map(), material = new Map();
  const grain = clayGrain();
  const shape = (key,create) => {
    if (!geometry.has(key)) geometry.set(key,create());
    return geometry.get(key);
  };
  const mesh = (geo,color,x,y,z,finish = 'clay') => {
    const key = finish+(color.isColor ? color.getHexString() : color);
    if (!material.has(key)){
      const surface = finish === 'glow' ? new THREE.MeshBasicMaterial({color}) :
        new THREE.MeshStandardMaterial({color,roughness:finish === 'water' ? .32 : .87,
          map:finish === 'clay' ? grain : null});
      material.set(key,surface);
    }
    const object = new THREE.Mesh(geo,material.get(key));
    object.position.set(x,y,z);
    object.castShadow = finish === 'clay';
    object.receiveShadow = finish !== 'glow';
    group.add(object);
    return object;
  };
  const q = TUNING.robotArt;
  return {
    box(w,h,d,color,x,y,z,finish){
      const bevel = Math.min(q.bevel,w/2,h/2,d/2);
      const geo = shape([w,h,d,finish].join(),() => finish === 'water' || finish === 'glow' ?
        new THREE.BoxGeometry(w,h,d) : new RoundedBoxGeometry(w,h,d,2,bevel));
      return mesh(geo,color,x,y,z,finish);
    },
    oval(x,y,z,w,h,d,color,finish){
      const o = mesh(shape('oval',() => new THREE.SphereGeometry(1,12,8)),color,x,y,z,finish);
      o.scale.set(w,h,d);
      return o;
    },
    cylinder(x,y,z,top,bottom,h,color,finish){
      return mesh(shape([top,bottom,h,'cylinder'].join(),() => new THREE.CylinderGeometry(top,bottom,h,12)),color,x,y,z,finish);
    },
    ripple(x,y,z,color){
      const geo = shape('ripple',() => new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-.17,0,0),new THREE.Vector3(.02,0,-.09),new THREE.Vector3(.17,0,0)),9,.011,5,false));
      return mesh(geo,color,x,y,z,'glow');
    },
    ring(x,y,z,r,t,color){
      const o = mesh(shape([r,t,'ring'].join(),() => new THREE.TorusGeometry(r,t,6,24)),color,x,y,z);
      o.rotation.x = -Math.PI/2;
      return o;
    }
  };
}

function sprout({oval},c,x,y,z,scale,flower){
  const leaf = (dx,tilt) => oval(x+dx*scale,y+.075*scale,z,.055*scale,.1*scale,.033*scale,c['leaf-dark']).rotation.z = tilt;
  leaf(-.045,.7);
  leaf(.045,-.7);
  if (!flower) return;
  for (let i = 0; i < 5; i++){
    const a = i*Math.PI*2/5;
    oval(x+Math.cos(a)*.055*scale,y+.15*scale,z+Math.sin(a)*.055*scale,.043*scale,.04*scale,.043*scale,c.paper);
  }
  oval(x,y+.18*scale,z,.046*scale,.035*scale,.046*scale,c.sun);
}

export function workshopSky(c){
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createLinearGradient(0,0,0,canvas.height);
  gradient.addColorStop(0,c.sky);
  gradient.addColorStop(.7,'#daf5ff');
  ctx.fillStyle = gradient;
  ctx.fillRect(0,0,canvas.width,canvas.height);
  for (const [x,y,scale] of [[105,107,1],[309,63,.7],[715,83,1],[913,118,.84]]){
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(scale,scale*.42);
    for (const [dx,dy,radius] of [[-56,18,38],[-27,-2,46],[13,-21,57],[49,9,40],[73,20,30]]){
      const puff = ctx.createRadialGradient(dx,dy,radius*.63,dx,dy,radius);
      puff.addColorStop(0,'rgba(255,253,246,.92)');
      puff.addColorStop(1,'rgba(255,253,246,0)');
      ctx.fillStyle = puff;
      ctx.fillRect(dx-radius,dy-radius,radius*2,radius*2);
    }
    ctx.restore();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function workshopIsland(group,c,width,depth){
  const tools = sculpt(group), {box,oval,cylinder} = tools, q = TUNING.robotArt;
  const mx = (width-1)/2, mz = (depth-1)/2;
  const span = Math.max(width,depth), rand = random(12);

  // The slate sits above a toy island. Offset the hills on either side to
  // leave the board silhouette and the water lane visible from the camera.
  const lagoon = new THREE.Color(c['sky-dark']).lerp(new THREE.Color(c.sky),.32);
  const azimuth = TUNING.quest.robotCameraAzimuth;
  const sin = Math.sin(azimuth), cos = Math.cos(azimuth);
  const seaOffset = span*.94;
  const sea = box(span*q.islandSpan,.12,span*3,lagoon,mx+seaOffset*sin,-q.islandDrop*2,mz+seaOffset*cos,'glow');
  sea.rotation.y = azimuth;
  for (let i = 0; i < q.lagoonRipples; i++){
    const across = (rand()-.5)*span*q.islandSpan, ahead = span*(rand()*1.8-.47);
    if (Math.hypot(across,ahead) < span*1.09) continue;
    const x = mx+across*cos+ahead*sin, z = mz-across*sin+ahead*cos;
    const ripple = tools.ripple(x,-q.islandDrop*2+.067,z,c.sky);
    ripple.scale.set(1.3+rand()*2,1,1+rand());
  }
  oval(mx,-q.islandDrop,mz,span*.93,.73,span*.90,c.oak);
  oval(mx,-q.islandDrop+.38,mz,span*.95,.44,span*.93,c.leaf);
  for (const [side,along,back,size] of [[-1,.66,-.51,1],[1,.69,-.42,1.1],[-1,.8,.17,.76],[1,.79,.24,.82]]){
    const x = mx+side*span*along, z = mz+span*back;
    const y = -q.islandDrop+.51, scale = q.treeScale*size;
    cylinder(x,y+.29*scale,z,.12*scale,.17*scale,.72*scale,c['oak-dark']);
    oval(x,y+.86*scale,z,.54*scale,.59*scale,.49*scale,c.leaf);
    oval(x-side*.31*scale,y+.72*scale,z+.08*scale,.31*scale,.33*scale,.3*scale,c['leaf-light']);
    sprout(tools,c,x-side*.36*scale,y,z+.27*scale,1.3,true);
  }
}

export function workshopBoard(group,c,grid,plateHeld,fault){
  const q = TUNING.quest, art = TUNING.robotArt;
  const tools = sculpt(group), {box,oval,cylinder,ring} = tools;
  const width = grid[0].length, depth = grid.length;
  const mx = (width-1)/2, mz = (depth-1)/2;
  const base = q.robotBoardDepth, inset = 1-q.robotTileGap, size = q.robotPropSize;
  const rail = q.robotBoardPadding/2, rim = base+rail, yFrame = -base/2;
  const rand = random(38), ripples = [];
  const stone = '#8b9399';
  const wallStone = ['#90999f','#818b95','#969da1'];
  const sand = new THREE.Color(c.cream).lerp(new THREE.Color(c['oak-light']),.55);
  const carrot = new THREE.Color(c['oak-light']).lerp(new THREE.Color(c.berry),.28);
  const water = new THREE.Color(c['sky-dark']).lerp(new THREE.Color(c.teal),.19);
  box(width+rail,base,depth+rail,c['oak-dark'],mx,-base-base/2,mz);
  const frameX = mx+(width+rail)/2, frameZ = mz+(depth+rail)/2;
  for (const side of [-1,1]){
    const x = mx+side*(frameX-mx), z = mz+side*(frameZ-mz);
    box(width+q.robotBoardPadding,rim,rail,c.oak,mx,yFrame,z);
    box(rail,rim,depth+q.robotBoardPadding,c.oak,x,yFrame,mz);
    // Raised wood grain and brass nails follow the long edges.
    box(width,rail*.09,rail*.12,c['oak-light'],mx,yFrame+rim/2,z+rail*.18);
    box(rail*.12,rail*.09,depth,c['oak-light'],x-rail*.18,yFrame+rim/2,mz);
    for (const end of [-1,1]){
      const corner = mx+end*(frameX-mx);
      cylinder(corner,0,z,rail*.63,rail*.68,rim*1.55,c['oak-dark']);
      cylinder(corner,rim*.77,z,rail*.56,rail*.56,rail*.09,c['oak-light']);
      for (let wrap = 0; wrap < 3; wrap++) ring(corner,rail*(wrap*.16-.12),z,rail*.65,rail*.08,c.cream);
      oval(mx+end*width*.26,yFrame+rim/2,z,.038,.037,.038,c.sun);
    }
  }
  const flag = (x,z,color) => {
    cylinder(x,size*.43,z,rail*.065,rail*.065,size*.86,c['oak-dark']);
    box(size*.4,size*.24,rail*.07,color,x+size*.2,size*.71,z);
  };
  const target = (x,z) => {
    for (const edge of [-1,1]){
      for (const offset of [-.23,0,.23]){
        box(.14,.015,.034,c.paper,x+offset,.013,z+edge*.36,'glow');
        box(.034,.015,.14,c.paper,x+edge*.36,.013,z+offset,'glow');
      }
    }
  };
  grid.forEach((row,z) => [...row].forEach((cell,x) => {
    const blocked = cell === '#' || cell === 'X' || cell === 'D' && !plateHeld;
    const wet = cell === '~';
    const faulted = fault?.cell?.[0] === x && fault.cell[1] === z;
    const grass = cell === 'T' || (cell === '.' && (x+z)%3 === 0);
    const color = faulted ? c.berry : wet ? water : blocked ? stone : grass ? c.leaf : sand;
    box(wet ? 1 : inset,base,wet ? 1 : inset,color,x,-base/2-(wet ? art.waterDrop : 0),z,wet ? 'water' : 'clay');
    if (wet){
      for (let i = 0; i < art.rippleCount; i++){
        const rx = x+(rand()-.5)*.65, rz = z+(rand()-.5)*.68;
        const ripple = tools.ripple(rx,-art.waterDrop+.012,rz,i%2 ? c.sky : c.paper);
        ripple.scale.set(.45+rand()*.55,1,.45+rand()*.55);
        ripples.push({ripple,x:rx,z:rz,phase:rand()*Math.PI*2});
      }
      return;
    }
    if (blocked){
      if (cell === 'D'){
        for (let plank = -2; plank <= 2; plank++){
          box(inset*.17,q.robotWallHeight,inset*.34,c.oak,x+plank*inset*.18,q.robotWallHeight/2,z);
        }
        box(inset,q.robotWallHeight*.19,inset*.15,c['oak-dark'],x,q.robotWallHeight*.38,z+inset*.18);
      } else {
        box(inset-.035,q.robotWallHeight,inset-.035,wallStone[(x+2*z)%3],x,q.robotWallHeight/2,z);
        if (cell === 'X') flag(x,z,c.berry);
      }
      return;
    }
    if (grass && cell === '.') sprout(tools,c,x+.31,0,z-.27,1,(x+z)%2===0);
    if (cell === 'S' || cell === 'b'){
      const height = q.robotBlockHeight;
      box(height,height,height,stone,x,height/2,z);
    }
    if (cell === 'T'){
      target(x,z);
      flag(x-.18,z-.17,c.teal);
    }
    if (cell === 'R'){
      box(inset*.78,base*.35,inset*.78,c['oak-dark'],x,base*.12,z);
      cylinder(x,size*.34,z,size*.24,size*.06,size*.57,carrot);
      sprout(tools,c,x,size*.62,z,1.35,false);
      flag(x+.22,z-.25,c.sun);
    }
    if (cell === 'P'){
      box(size*1.16,base*.36,size*1.16,stone,x,base*.18,z);
      box(size,base*.3,size,plateHeld ? c.leaf : c.berry,x,base*(plateHeld ? .37 : .47),z);
      for (const dx of [-1,1]) for (const dz of [-1,1]){
        oval(x+dx*size*.36,base*.63,z+dz*size*.36,.029,.025,.029,c.cream);
      }
    }
    if (cell === 'B'){
      cylinder(x,size*.26,z,size*.12,size*.34,size*.44,c.sun);
      oval(x,size*.52,z,.085,.073,.085,c['oak-dark']);
    }
  }));
  return ripples;
}

// A pushed stone can fill a water square. Dress that existing crossing
// with a plank deck without adding a walkable tile or changing the grid.
export function workshopCrossings(group,c,grid,original){
  let tools;
  for (let z = 0; z < grid.length; z++) for (let x = 0; x < grid[z].length; x++){
    if (original[z]?.[x] !== '~' || grid[z][x] === '~') continue;
    const {box,oval} = tools ??= sculpt(group);
    const n = TUNING.robotArt.bridgePlanks;
    for (let i = 0; i < n; i++){
      const plankZ = z+(i+.5)/n-.5;
      box(.88,.07,.92/n,i%2 ? c['oak-light'] : c.oak,x,.024,plankZ);
      for (const edge of [-1,1]) oval(x+edge*.35,.06,plankZ,.025,.015,.025,c['oak-dark']);
    }
  }
}

export function animateWorkshopWater(ripples,t){
  const {rippleSpeed,rippleDrift} = TUNING.robotArt;
  for (const {ripple,x,z,phase} of ripples){
    const wave = t*rippleSpeed+phase;
    ripple.position.x = x+Math.sin(wave)*rippleDrift;
    ripple.position.z = z+Math.cos(wave)*rippleDrift;
    ripple.rotation.y = Math.sin(wave)*rippleDrift;
  }
}
