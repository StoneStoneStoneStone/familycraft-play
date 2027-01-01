// Party ring: a gold circle on the ground where the family gathers before going somewhere together (the dungeon arch, the boat).
// When every player in the room stands inside, onGo runs. A player alone inside for TUNING.dungeon.goFirstSec gets a "go first" button.
// Guests never start a trip (the host leads), and a player who just came back through this ring must step out once before it works again.
import { cue } from './dungeon/audio.js';
import * as THREE from 'three';
import { TUNING } from '../data/tuning.js';
import { i18n } from '../core/i18n.js';

export function partyRing(game, { x, y, z, radius, returnedKey = null, label = 'ไปก่อน / Go first', onGo, ring = true, eligible = () => true }){
  let mesh = null;
  if (ring){
    mesh = new THREE.Mesh(new THREE.RingGeometry(radius - .12, radius, 48), new THREE.MeshBasicMaterial({ color: '#FFC94D', toneMapped: false }));
    mesh.rotation.x = -Math.PI / 2; mesh.position.set(x, y + .025, z); game.scene.add(mesh);
  }
  const first = document.createElement('button');
  first.className = 'hud clay wide'; first.type = 'button'; first.hidden = true; first.textContent = i18n.one(label); i18n.onChange(() => { first.textContent = i18n.one(label); });   /* one language, follows Settings */
  Object.assign(first.style, { position: 'fixed', left: '50%', bottom: '22%', transform: 'translateX(-50%)' });
  document.body.append(first);
  const query = new URLSearchParams(location.search);
  const R = {
    x, y, z, radius, first, mesh, elapsed: 0, onGo,   /* onGo is read from here each time, so a room or test can swap it */
    awaitParty: ['host', 'join'].some(role => /^[A-Za-z]{4}$/.test(query.get(role) || '')),
    returned: !!returnedKey && sessionStorage.getItem(returnedKey) === '1',
    inside(p, mode){
      return !!p && Number.isFinite(p.x) && Number.isFinite(p.z) && Math.abs(p.y - R.y) < 1 &&
        Math.hypot(p.x - R.x, p.z - R.z) <= R.radius && eligible(p, mode);
    },
    canLead(){
      const { net } = game;
      return !game.player.down && !R.returned && !net.guest && net.status !== 'connecting' && (!R.awaitParty || net.on) && !net.traveling && !net.leavingRoom;
    },
    update(dt){
      if (mesh) mesh.visible = !game.player.down;
      if (game.player.down){ R.elapsed = 0; first.hidden = true; return; }
      const { net, player } = game, local = R.inside(player.body, player.mode);
      if (returnedKey){
        if (!R.returned && local){
          let ready = 1;
          for (const r of net.remotes.values()) if (R.inside(r.s, r.s?.mode)) ready++;
          if (!R.wasInside) cue(game, 'ring');
          const added = ready - (R.readyCount ?? 0);
          for (let i = 0; i < added; i++) cue(game, 'ready', i + Number(!R.wasInside));
          R.wasInside = true;
          R.readyCount = ready;
        } else { R.wasInside = false; R.readyCount = 0; }
      }
      if (!local && R.returned){ R.returned = false; if (returnedKey) sessionStorage.removeItem(returnedKey); }
      if (!local || !R.canLead()){
        R.elapsed = 0; first.hidden = true; return;
      }
      if ([...net.remotes.values()].every(r => R.inside(r.s, r.s?.mode))) R.onGo();
      else { R.elapsed += dt; first.hidden = R.elapsed < TUNING.dungeon.goFirstSec; }
    },
    dispose(){ first.remove(); if (mesh){ mesh.removeFromParent(); mesh.geometry.dispose(); mesh.material.dispose(); } }
  };
  first.onclick = () => {
    // Steering and room membership can change between the last frame and the tap.
    if (!first.hidden && R.canLead() && R.inside(game.player.body, game.player.mode)) R.onGo();
  };
  return R;
}
