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
function surfaceGrain(finish){
  const wood = finish === 'oak';
  const strength = THREE.MathUtils.clamp(TUNING.robotArt.speckle,0,1);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d'), rand = random(27);
  ctx.fillStyle = 'white';
  ctx.fillRect(0,0,128,128);
  for (let i = 0; i < 630; i++){
    ctx.fillStyle = `rgba(85,62,36,${strength * (.4 + rand()*.6)})`;
    ctx.beginPath();
    ctx.ellipse(rand()*128,rand()*128,wood ? 6+rand()*17 : .45+rand()*1.2,wood ? .33 : .45+rand(),wood ? 0 : rand()*Math.PI,0,2*Math.PI);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function sculpt(group){
  const geometry = new Map(), material = new Map();
  const grain = new Map();
  const shape = (key,create) => {
    if (!geometry.has(key)) geometry.set(key,create());
    return geometry.get(key);
  };
  const mesh = (geo,color,x,y,z,finish = 'clay') => {
    const key = finish+(color.isColor ? color.getHexString() : color);
    if (!material.has(key)){
      const textureKind = finish === 'oak' ? 'oak' : 'clay';
      if (finish !== 'glow' && !grain.has(textureKind)) grain.set(textureKind,surfaceGrain(textureKind));
      const surface = finish === 'glow' ? new THREE.MeshBasicMaterial({color}) :
        new THREE.MeshStandardMaterial({color,roughness:finish === 'moss' ? .98 : THREE.MathUtils.clamp(TUNING.robotArt.clayRoughness,.25,1),map:grain.get(textureKind)});
      material.set(key,surface);
    }
    const object = new THREE.Mesh(geo,material.get(key));
    object.position.set(x,y,z);
    object.castShadow = finish !== 'glow' && finish !== 'moss';
    object.receiveShadow = finish !== 'glow';
    group.add(object);
    return object;
  };
  const q = TUNING.robotArt;
  return {
    box(w,h,d,color,x,y,z,finish){
      const bevel = Math.min(q.bevel,w/2,h/2,d/2);
      const geo = shape([w,h,d,finish].join(),() => finish === 'glow' ?
        new THREE.BoxGeometry(w,h,d) : new RoundedBoxGeometry(w,h,d,2,bevel));
      return mesh(geo,color,x,y,z,finish);
    },
    stone(w,h,d,color,x,y,z){
      const geo = shape(['stone',w,h,d].join(),() => {
        const stone = new RoundedBoxGeometry(w,h,d,3,Math.min(.12,h*.27));
        const pos = stone.attributes.position;
        for (let i = 0; i < pos.count; i++){
          const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
          const wave = Math.sin(px*18+pz*11)*Math.cos(pz*15-py*14);
          pos.setXYZ(i,px*(1+.045*wave),py + .038*wave*(py/h+.5),pz*(1-.045*wave));
        }
        return stone;
      });
      return mesh(geo,color,x,y,z);
    },
    oval(x,y,z,w,h,d,color,finish){
      const o = mesh(shape('oval',() => new THREE.SphereGeometry(1,12,8)),color,x,y,z,finish);
      o.scale.set(w,h,d);
      return o;
    },
    cylinder(x,y,z,top,bottom,h,color,finish){
      return mesh(shape([top,bottom,h,'cylinder'].join(),() => new THREE.CylinderGeometry(top,bottom,h,20)),color,x,y,z,finish);
    }
  };
}

// Static stitching and board markings share geometry and use one draw per batch.
function batchBoardDetails(group){
  const batches = new Map();
  for (const mesh of group.children){
    if (!mesh.material?.isMeshBasicMaterial) continue;
    const key = mesh.geometry.id + '/' + mesh.material.id;
    if (!batches.has(key)) batches.set(key,[]);
    batches.get(key).push(mesh);
  }
  for (const meshes of batches.values()){
    if (meshes.length < 2) continue;
    const {geometry,material} = meshes[0];
    const batch = new THREE.InstancedMesh(geometry,material,meshes.length);
    meshes.forEach((mesh,i) => {
      mesh.updateMatrix();
      batch.setMatrixAt(i,mesh.matrix);
    });
    group.remove(...meshes);
    group.add(batch);
  }
}

function softDecal(size,color,opacity,outline = false){
  const material = new THREE.ShaderMaterial({
    uniforms:{tint:{value:new THREE.Color(color)},strength:{value:opacity}},
    transparent:true,depthWrite:false,
    vertexShader:`
      varying vec2 point;
      void main(){
        point = uv * 2. - 1.;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 point;
      uniform vec3 tint;
      uniform float strength;
      void main(){
        vec2 edge = abs(point) - .68;
        float distance = ${outline ? 'abs(length(max(edge, 0.)) + min(max(edge.x, edge.y), 0.) - .08) * 7.' : 'length(point)'};
        gl_FragColor = vec4(tint,(1. - smoothstep(.1,1.,distance)) * strength);
        #include <colorspace_fragment>
      }`
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size,size),material);
  mesh.rotation.x = -Math.PI/2;
  return mesh;
}

export function workshopContact(size){
  const contact = softDecal(size,'#392414',TUNING.robotArt.contactOpacity);
  contact.position.y = .004;
  return contact;
}

function sprout({oval},c,x,y,z){
  oval(x-.081,y+.103,z,.068,.168,.045,'#6cae31').rotation.z = .65;
  oval(x+.079,y+.113,z,.066,.176,.046,'#93c84c').rotation.z = -.61;
}

const matY = -.48;

export function workshopMat(group,width,depth){
  const art = TUNING.robotArt;
  const material = new THREE.ShaderMaterial({
    uniforms:{
      matTop:{value:new THREE.Color(art.matTop)},
      matBottom:{value:new THREE.Color(art.matBottom)},
      matGrid:{value:new THREE.Color(art.matGrid)},
      gridSize:{value:Math.max(.05,art.matGridSize)},
      halfBoard:{value:new THREE.Vector2(width/2,depth/2)}
    },
    vertexShader:`
      varying vec2 point;
      void main(){
        point = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 point;
      uniform vec3 matTop, matBottom, matGrid;
      uniform float gridSize;
      uniform vec2 halfBoard;
      float grid(float spacing){
        vec2 pos = point / spacing;
        vec2 distanceToLine = abs(fract(pos + .5) - .5) / max(fwidth(pos), vec2(.0001));
        return 1. - smoothstep(.05,.95,min(distanceToLine.x,distanceToLine.y));
      }
      void main(){
        vec3 color = mix(matBottom,matTop,smoothstep(-7.,7.,point.y));
        color = mix(color,matGrid,.075 * grid(gridSize) + .13 * grid(gridSize*5.));
        float grain = fract(sin(dot(mod(gl_FragCoord.xy, 1024.),vec2(12.9898,78.233))) * 43758.5453);
        vec2 edge = abs(point + vec2(-.06,.09)) - halfBoard - .23;
        float outside = length(max(edge,0.));
        float shadow = (1. - smoothstep(0.,.46,outside)) * .47;
        // Open cells expose the mat and receive only a little ambient shade.
        shadow *= mix(.33,1.,smoothstep(-.56,-.25,max(edge.x,edge.y)));
        gl_FragColor = vec4(color * (1. + .045*(grain-.5) - shadow),1.);
        #include <colorspace_fragment>
      }`
  });
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(200,200),material);
  mat.rotation.x = -Math.PI/2;
  mat.position.set((width-1)/2,matY,(depth-1)/2);
  group.add(mat);
}

function stitchedRect(box,x,z,y,w,d,color,dash,thickness){
  for (const side of [-1,1]){
    for (let i = -w/2+dash; i < w/2; i += dash*1.5)
      box(dash,.009,thickness,color,x+i,y,z+side*d/2,'glow');
    for (let i = -d/2+dash; i < d/2; i += dash*1.5)
      box(thickness,.009,dash,color,x+side*w/2,y,z+i,'glow');
  }
}

function planMarks({box},c,mx,mz,w,d){
  const y = matY+.011;
  stitchedRect(box,mx,mz,y,w,d,c.sun,.14,.014);
  for (const side of [-1,1]) for (const end of [-1,1]){
    const x = mx+side*(w/2+.09), z = mz+end*(d/2+.09);
    box(.32,.012,.026,c.teal,x-side*.16,y,z,'glow');
    box(.026,.012,.32,c.teal,x,y,z-end*.16,'glow');
    box(.24,.012,.017,c.sun,x+side*.24,y,mz,'glow');
    box(.017,.012,.24,c.sun,x+side*.24,y,mz,'glow');
  }
}

export function workshopPuff(group,x,z){
  const puff = new THREE.Group();
  puff.position.set(x,matY+.06,z);
  const paper = new THREE.MeshBasicMaterial({color:'#fff1d6',transparent:true,depthWrite:false,side:THREE.DoubleSide});
  const fleck = new THREE.PlaneGeometry(.12,.09);
  for (let i = 0; i < 7; i++){
    const piece = new THREE.Mesh(fleck,paper);
    piece.rotation.set(-Math.PI/3,i*.4,i);
    puff.add(piece);
  }
  group.add(puff);
  updateWorkshopPuff(puff,0);
  return puff;
}

export function updateWorkshopPuff(puff,progress){
  const t = Math.max(0,(progress-.17)/.83);
  puff.children.forEach((piece,i) => {
    const a = i*Math.PI*2/puff.children.length;
    const spread = t*(.24 + (i%3)*.07);
    piece.position.set(Math.cos(a)*spread,.54*t-.29*t*t,Math.sin(a)*spread);
  });
  puff.children[0].material.opacity = t > 0 ? Math.sin(Math.PI*t)*.85 : 0;
}

export function workshopBoard(group,c,grid,original,plateHeld,fault){
  const q = TUNING.quest, art = TUNING.robotArt;
  const tools = sculpt(group), {box,oval,cylinder,stone:rock} = tools;
  const width = grid[0].length, depth = grid.length;
  const mx = (width-1)/2, mz = (depth-1)/2;
  const base = q.robotBoardDepth, inset = 1-q.robotTileGap, size = q.robotPropSize;
  const rail = q.robotBoardPadding/2, rim = base+rail, yFrame = -base/2;
  const stone = '#948577';
  const wallStone = ['#a09889','#998c7f','#aea091'];
  const floor = '#f4dfbb';
  const gapLine = new THREE.Color('#36dfcb').lerp(new THREE.Color('#e2fff7'),Math.min(1,art.gapGlow));
  planMarks(tools,c,mx,mz,width+.92,depth+.92);
  const frameX = mx+(width+rail)/2, frameZ = mz+(depth+rail)/2;
  for (const side of [-1,1]){
    const x = mx+side*(frameX-mx), z = mz+side*(frameZ-mz);
    box(width+q.robotBoardPadding,rim,rail,c.oak,mx,yFrame,z,'oak');
    box(rail,rim,depth+q.robotBoardPadding,c.oak,x,yFrame,mz,'oak');
    const seam = yFrame+rim/2+.009;
    for (let i = -.5; i < width-.5; i += .21) box(.13,.013,.025,c.cream,i,seam,z,'glow');
    for (let i = -.5; i < depth-.5; i += .21) box(.025,.013,.13,c.cream,x,seam,i,'glow');
    for (const end of [-1,1]){
      const corner = mx+end*(frameX-mx);
      cylinder(corner,0,z,rail*.63,rail*.68,rim*1.55,c['oak-dark']);
      cylinder(corner,rim*.77,z,rail*.56,rail*.56,rail*.09,c['oak-light'],'oak');
      for (const [sx,sz] of [[corner-end*.37,z],[x,mz+end*(frameZ-mz-.37)]]){
        cylinder(sx,seam,sz,.054,.058,.022,'#a19787');
        box(.059,.008,.012,'#675b4e',sx,seam+.013,sz,'glow').rotation.y = .35;
      }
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
  let halo, contact;
  grid.forEach((row,z) => [...row].forEach((cell,x) => {
    const blocked = cell === '#' || cell === 'X' || cell === 'D' && !plateHeld;
    const faulted = fault?.cell?.[0] === x && fault.cell[1] === z;
    if (cell === '~'){
      if (art.gapGlow > 0){
        halo ??= softDecal(1,'#49ebcd',art.gapGlow*.45,true);
        const glow = halo.clone();
        glow.position.set(x,matY+.016,z);
        group.add(glow);
      }
      stitchedRect(box,x,z,matY+.022,.76,.76,faulted ? c.berry : gapLine,.126,.036);
      return;
    }
    const filled = original[z]?.[x] === '~';
    const rand = random(27+x*677+z*5011);
    const tileShade = ((x+2*z)%5-2)*.023+(rand()-.5)*.012;
    const variation = art.tileVariation;
    const height = base * (1 + ((x+2*z)%5-4)*.025*variation);
    const color = faulted ? c.berry : filled || blocked ? stone :
      new THREE.Color(floor).multiplyScalar(1+tileShade*variation);
    // Vary the height by scaling a shared biscuit mesh around its base.
    const tile = box(inset,base,inset,color,x,-base+height/2,z);
    tile.scale.y = height/base;
    tile.castShadow = false;
    const surface = height-base;
    if (cell === '.' && (x*3+z*7)%11 === 4){
      for (const angle of [-.7,.7]) box(.092,.004,.012,'#b98f65',x+.18,surface+.003,z+.19,'glow').rotation.y = angle;
    } else if (cell === '.' && (x*5+z*3)%13 === 7){
      oval(x-.2,surface,z+.16,.023,.005,.025,'#ba9169','moss');
    }
    const grounded = span => {
      contact ??= workshopContact(1);
      const shadow = contact.clone();
      shadow.scale.setScalar(span);
      shadow.position.set(x,surface+.005,z);
      group.add(shadow);
    };
    const moss = (height,span) => {
      for (let i = 0; i < 4; i++){
        oval(x+span*(.20+rand()*.23),height+.005+rand()*.023,z+span*(-.38+rand()*.24),
          .038+rand()*.035,.026+rand()*.025,.038+rand()*.034,i%2 ? '#92a449' : '#667b3d','moss');
      }
    };
    if (blocked){
      if (cell === 'D'){
        for (let plank = -2; plank <= 2; plank++){
          box(inset*.17,q.robotWallHeight,inset*.34,c.oak,x+plank*inset*.18,q.robotWallHeight/2,z);
        }
        box(inset,q.robotWallHeight*.19,inset*.15,c['oak-dark'],x,q.robotWallHeight*.38,z+inset*.18);
      } else {
        grounded(inset*1.30);
        const height = q.robotWallHeight*(.86+rand()*.23);
        rock(inset-.055,height,inset-.055,wallStone[(x+2*z)%3],x,height/2,z).rotation.y = (rand()-.5)*.075;
        if ((x+2*z)%4 === 1) moss(height,inset);
        if (cell === 'X') flag(x,z,c.berry);
      }
      return;
    }
    if (cell === 'S' || cell === 'b'){
      const height = q.robotBlockHeight;
      grounded(height*1.75);
      rock(height,height,height,stone,x,height/2,z).rotation.y = -.06;
      moss(height,height);
    }
    if (cell === 'T'){
      target(x,z);
      flag(x-.18,z-.17,c.teal);
    }
    if (cell === 'R'){
      stitchedRect(box,x,z,.014,.78,.78,c.sun,.14,.038);
      oval(x,.045,z,.30,.087,.26,'#86512e');
      oval(x-.17,.051,z+.115,.11,.06,.095,'#a36b3b');
      oval(x+.16,.047,z-.09,.11,.067,.09,'#96582e');
      oval(x,.18,z,.145,.16,.13,'#fa8427');
      oval(x,.232,z,.15,.071,.133,'#ff9a32');
      sprout(tools,c,x,.256,z);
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
  batchBoardDetails(group);
}
