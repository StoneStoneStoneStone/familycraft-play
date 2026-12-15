// Sculpted props (owner 2026-12-16: "architecture leads the set; signs and timber must be good textured wood, not crude"). Each prop is drawn
// first as a GPT design sheet (design/mine/img/props-a.png, portal-a.png, lights-a.png) and turned into 3D the proven way (tools/gen3d.py +
// paint3d.py + glb_webp.py) as models/<name>.glb. Every model faces +Z and sits on y = 0 once fitted. A missing file resolves to null, so
// callers keep their simple built stand-in until (or unless) the sculpt arrives.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const CACHE = {}, loader = new GLTFLoader();
export const loadProp = name => CACHE[name] || (CACHE[name] = new Promise(res => loader.load(new URL(`../../models/${name}.glb`, import.meta.url).href, gl => res(gl.scene), undefined, () => res(null))));

// a fresh copy, scaled so its `axis` measures `size`, centred on x/z, standing on y = 0. glow: bright paint (flames, lantern glass) glows a little
export function fitProp(src, axis, size, glow = 0){
  const m = src.clone(true), box = new THREE.Box3().setFromObject(m), s = box.getSize(new THREE.Vector3()), k = size / s[axis];
  m.scale.setScalar(k); m.position.set(-(box.min.x + s.x / 2) * k, -box.min.y * k, -(box.min.z + s.z / 2) * k);
  m.traverse(o => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; const M = o.material = o.material.clone(); M.metalness = 0; M.roughness = Math.max(.45, M.roughness ?? .7);
    if (glow && M.map){ M.emissiveMap = M.map; M.emissive = new THREE.Color('#FFB050'); M.emissiveIntensity = glow; } });
  return m;
}

// put the sculpt into `holder` when it has loaded; `stand` (the built stand-in) is then hidden. Resolves to the model, or null
export function propInto(holder, name, { axis = 'y', size = 1, glow = 0, stand = null } = {}){
  return loadProp(name).then(src => { if (!src || !holder.parent) return null; const m = fitProp(src, axis, size, glow); holder.add(m); if (stand) stand.visible = false; return m; });
}

// burnt-in letters for a sculpted sign board: text only, on a see-through plane, lit like the wood under it
export function textDecal(lines, w, h, color = '#3B2414'){
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w); const x = c.getContext('2d');
  x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle';
  const fs = Math.min(c.height / (lines.length + .6), 150); lines.forEach((t, i) => { x.font = `${i ? 600 : 800} ${Math.round(fs * (i ? .62 : 1))}px Mitr, Fredoka, Prompt, sans-serif`; x.fillText(t, c.width / 2, c.height * (i + .5 + .15 * (lines.length - 1) * (i ? 1 : -1)) / lines.length); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: .9, depthWrite: false }));
}
