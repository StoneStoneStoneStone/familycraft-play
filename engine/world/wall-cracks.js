// Cracks on house blocks a night skeleton has been hitting (owner 2026-12-17 "show the house cracking like a sword on a block").
// One see-through box per damaged block, drawn with the same 5 crack pictures as the player's digging (player.crackTex), so a
// wall looks just like a block being mined. Pieces (doors, windows, fences) get no box: they rock and shed dust instead.
// Host and friends alike: the host decides the stage (hunters.js hurtBlock), friends get it in 'bash' / 'knock' messages.
// A block that changed (broken, replaced by the player) loses its crack; at daytime every crack is gone.
import * as THREE from 'three';
import { BLOCKS } from './voxel.js';

export class WallCracks {
  constructor(g){ this.g = g; this.root = new THREE.Group(); this.root.name = 'wall-cracks'; g.scene.add(this.root); this.map = new Map(); this.geo = new THREE.BoxGeometry(1.012, 1.012, 1.012); this.mats = null; this.t = 0; }
  mat(st){ if (!this.mats){ const tex = this.g.player && this.g.player.crackTex; if (!tex) return null;
      this.mats = tex.map(map => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); }
    return this.mats[st]; }
  /* stage -1 removes the crack, 0..4 shows that picture */
  set(x, y, z, st){ const W = this.world = this.g.world, i = W.idx(x, y, z), id = W.get(x, y, z), old = this.map.get(i);
    if (st < 0 || !id || (BLOCKS[id] || {}).piece){ if (old){ this.root.remove(old.m); this.map.delete(i); } return; }
    const mt = this.mat(Math.min(4, st)); if (!mt) return;
    if (old){ old.m.material = mt; old.id = id; return; }
    const m = new THREE.Mesh(this.geo, mt); m.position.copy(W.center(x, y, z)); m.renderOrder = 2; this.root.add(m); this.map.set(i, { m, id }); }
  clear(){ for (const e of this.map.values()) this.root.remove(e.m); this.map.clear(); }
  /* twice a second: drop cracks on blocks that changed; all gone when the night is over */
  update(dt, night){ if (!this.map.size) return; this.t -= dt; if (this.t > 0) return; this.t = .5;
    const W = this.g.world; if (!night || W !== this.world){ this.world = W; return this.clear(); }
    for (const [i, e] of this.map) if (W.cells[i] !== e.id){ this.root.remove(e.m); this.map.delete(i); } }
}
