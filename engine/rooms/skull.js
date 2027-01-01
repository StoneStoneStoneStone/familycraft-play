// Room: the skull island (owner 2026-12-05: the dungeon belongs here). A small 32 x 32 island shaped like a skull, reached by the family boat.
// The family lands on the beach under the teeth, climbs jaw, cheek and cranium, and walks into a stone arch that leads into the dungeon.
// The terrain is not saved (persist: false): the island is rebuilt the same every visit from skull-layout.js. No critters live here.
import * as THREE from 'three';
import { BLOCK } from '../world/voxel.js';
import { clay } from '../fx/materials.js';
import { store } from '../core/core.js';
import { i18n } from '../core/i18n.js';
import { TUNING } from '../data/tuning.js';
import { Voyage } from './voyage.js';
import { SEA } from '../physics/body.js';
import { HOME_SAVE } from './dungeon/rewards.js';
import { leadTravel } from './dungeon/travel.js';
import { islandSign } from './home-island.js';
import { partyRing } from './party-ring.js';
import { SKULL, skullTop, skullKind } from './skull-layout.js';

const GOT = 'fc-skull-got', ARCH_BACK = 'skull-arch-return';
const C = { stone: '#D8CDB6', stoneD: '#BFB29A', slate: '#2B3A55', cream: '#F5E6D3', teal: '#2FB39E', ink: '#3A1F08', sun: '#FFC94D', grass: '#6BAF5D' };

export default {
  id: 'skull', persist: false, size: SKULL.size, height: 12,
  rules: { build: false, harvest: false, damage: true },
  words: {
    th: { skull_back: 'ออกมาจากดันเจี้ยนแล้ว เรืออยู่ที่ท่าด้านล่าง', skull_hint: 'เดินขึ้นไปที่ประตูหินบนหัวกะโหลก', skull_coin: 'ได้เหรียญ', skull_shell: 'เจอเปลือกหอยนำโชค' },
    en: { skull_back: 'Out of the dungeon. The boat waits at the landing below', skull_hint: 'Climb up to the stone arch on the skull', skull_coin: 'Found a coin', skull_shell: 'Found a lucky shell' }
  },
  get start(){ const inv = store.get(HOME_SAVE)?.inv; return Array.isArray(inv) && inv.some(s => s && s.n > 0) ? inv : { sword: 1, pickaxe: 1 }; },   /* the family brings what they carry at home */
  spawn: [0, 0], spawnFace: Math.PI,

  build(game){
    const W = game.world, N = SKULL.size, wx = c => W.wx(c);
    const top = { rock: BLOCK.shell_limestone, tooth: BLOCK.shell_limestone, beach: BLOCK.chalk_sand, grass: BLOCK.grass };
    for (let x = 0; x < N; x++) for (let z = 0; z < N; z++){
      const t = skullTop(x, z), k = skullKind(x, z); if (t < 2) continue;   /* the sea and the eye lagoons stay open water down to the sandy bed */
      for (let y = 0; y < t; y++) W.set(x, y, z, y === t - 1 ? top[k] : k === 'beach' ? BLOCK.ripple_sand : BLOCK.shell_limestone);
    }
    this.group = new THREE.Group(); game.scene.add(this.group);
    this.tufts(game); this.lagoons(game);
    /* A short step down from the beach. Keep the rest of the old deck clear for turning. */
    const [bx, bz] = SKULL.boat, [, edge] = SKULL.landingRect;
    for (let x = edge + 1; x < bx - 1; x++) for (const z of [bz, bz + 1]) W.set(x, 0, z, BLOCK.planks);
    this.step = { x: wx(edge + 1), z: wx(bz) + 1 / 2 };
    new Voyage(game, { dock: { x: wx(bx), y: SEA, z: wx(bz) + 1 / 2 }, target: 'home' });
    this.voyage.startGate();
    /* the arch into the dungeon, backed by the brow; its ring lies just in front of the opening */
    const arrive = this.arrival = sessionStorage.getItem('fc-arrive'); sessionStorage.removeItem('fc-arrive');
    if (arrive === 'dungeon') sessionStorage.setItem(ARCH_BACK, '1');
    const [ax, az] = SKULL.arch, ay = W.top(ax, az + 1);
    this.arch = this.buildArch(wx(ax), ay, wx(az));
    this.archRing = partyRing(game, { x: wx(ax), y: ay, z: wx(az + 1), radius: TUNING.dungeonRoom.reach, returnedKey: ARCH_BACK, label: 'เข้าก่อน / Go in first', onGo: () => leadTravel(game, 'dungeon') });
    const progress = store.get(HOME_SAVE) || {}; this.caveBest = progress.bonebud_best || Number(localStorage.getItem('bonebud_best')) || 0;
    game.day.set(progress.clock ?? TUNING.clock.startHour); game.day.d = Math.max(0, progress.day | 0);
    this.showBest(this.caveBest);
    /* one-time finds on the way up */
    const got = store.get(GOT, {}); this.finds = [];
    if (!got.coin) this.finds.push(this.find(game, 'coin', SKULL.coin));
    if (!got.shell) this.finds.push(this.find(game, 'shell', SKULL.shell));
    /* spawn: on the landing, or on the forecourt when coming back out of the dungeon */
    const at = arrive === 'dungeon' ? SKULL.forecourt : SKULL.landing;
    this.spawn = [wx(at[0]), wx(at[1])]; this.spawnFace = arrive === 'dungeon' ? 0 : Math.PI;
    Object.assign(game.cam, { yaw: this.spawnFace, pitch: .38 });
    if (arrive !== 'home') game.hud.say(game.t(arrive === 'dungeon' ? 'skull_back' : 'skull_hint'), 3500);
  },
  jetty(){ return this.step; },
  afterSpawn(game){ this.voyage.arrive(this.arrival); this.arrival = null; },
  lagoons(game){   /* a clear blue sheet in each eye and the nose, at sea height, so they read as lagoons and not as dark holes */
    const W = game.world, geo = new THREE.PlaneGeometry(1, 1), m = new THREE.MeshStandardMaterial({ color: '#4CC9E6', roughness: .2, transparent: true, opacity: .78 });
    for (let x = 0; x < SKULL.size; x++) for (let z = 0; z < SKULL.size; z++){ if (skullKind(x, z) !== 'lagoon') continue;
      const q = new THREE.Mesh(geo, m); q.rotation.x = -Math.PI / 2; q.position.set(W.wx(x), SEA + .03, W.wx(z)); q.receiveShadow = true; this.group.add(q); }
  },
  tufts(game){
    const W = game.world, geo = new THREE.ConeGeometry(.07, .42, 5), m = clay(C.grass);
    for (let x = 0; x < SKULL.size; x++) for (let z = 0; z < SKULL.size; z++){
      if (skullKind(x, z) !== 'grass' || (x * 7 + z * 13) % 6) continue;   /* a tuft on one grass cell in six */
      const y = W.top(x, z); for (let i = 0; i < 3; i++){ const c = new THREE.Mesh(geo, m); c.position.set(W.wx(x) + (i - 1) * .12, y + .2, W.wx(z) + (i % 2) * .1); c.rotation.z = (i - 1) * .35 + .15; this.group.add(c); }
    }
  },
  buildArch(x, y, z){
    const g = new THREE.Group(); g.position.set(x, y, z); this.group.add(g);
    const stone = clay(C.stone), stoneD = clay(C.stoneD);
    /* two rounded boulder piers */
    [-1, 1].forEach(s => [[.62, .55], [.55, 1.45], [.48, 2.3]].forEach(([r, h], i) => { const b = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), i % 2 ? stoneD : stone); b.scale.set(1, .78, .9); b.position.set(s * 1.15, h, 0); b.castShadow = b.receiveShadow = true; g.add(b); }));
    /* a flat lintel across the top, and the dark slate face filling the opening */
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(3.3, .5, .9), stone); lintel.position.set(0, 2.95, 0); lintel.castShadow = true; g.add(lintel);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(3.5, .12, 1), stoneD); cap.position.set(0, 3.26, 0); g.add(cap);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 2.7), new THREE.MeshStandardMaterial({ color: C.slate, roughness: .9 })); face.position.set(0, 1.35, -.05); g.add(face);
    const lbl = islandSign(['ดันเจี้ยน', 'Dungeon'], 1.3, .5, 0); lbl.position.set(0, 3.2, .48); lbl.scale.setScalar(.9); g.add(lbl);
    return g;
  },
  showBest(seconds){
    if (this.bestSign){ this.bestSign.removeFromParent(); this.bestSign.children.forEach(o => { o.geometry?.dispose(); o.material?.map?.dispose(); }); }
    const s = Math.floor(seconds), time = seconds > 0 ? [Math.floor(s / 60), s % 60].map(n => String(n).padStart(2, '0')).join(':') : '—';
    const sign = this.bestSign = islandSign([i18n.one('สถิติดีที่สุด / Best time'), time], 2.35, .8, .65); sign.name = 'Cave best time'; sign.userData.time = time;
    sign.position.set(this.arch.position.x + 2.4, this.arch.position.y, this.arch.position.z + 1.2); sign.rotation.y = -.35; this.group.add(sign);
  },
  receiveBest(seconds){ this.showBest(seconds); },
  find(game, kind, [cx, cz]){
    const W = game.world, y = W.top(cx, cz), m = kind === 'coin'
      ? new THREE.Mesh(new THREE.CylinderGeometry(.3, .3, .09, 20), clay(C.sun, { emissive: '#ff9d00', emissiveIntensity: .25 }))
      : new THREE.Mesh(new THREE.SphereGeometry(.28, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), clay('#F7C6B4'));
    if (kind === 'coin') m.rotation.x = Math.PI / 2; else m.scale.set(1, .6, 1.15);
    m.position.set(W.wx(cx), y + .7, W.wx(cz)); m.castShadow = true; m.userData.kind = kind; game.scene.add(m); return m;
  },
  take(game, m){
    const kind = m.userData.kind, got = store.get(GOT, {}); got[kind] = true; store.set(GOT, got);
    game.coins.add(kind === 'coin' ? 1 : 2, 'skull_' + kind);   /* the shell is a lucky find worth two coins */
    game.particles.burst(m.position.clone(), { color: '#fff6c8', shape: 'star', n: 12, speed: 2 }); game.sound.play('star');
    game.hud.say(game.t('skull_' + kind), 2000); m.removeFromParent(); this.finds = this.finds.filter(f => f !== m);
  },
  update(game, dt, t){
    this.voyage?.update(dt, t);
    const { net } = game, P = game.player.body;
    if (net.host && net.on){ const peers = [...net.remotes.keys()].join(','); if (peers !== this.peers){ this.peers = peers; net.send({ k: 'dbest', sec: this.caveBest }); } }
    if (game.player.mode !== 'walk') return;
    this.archRing.update(dt);
    if (game.player.down) return;
    for (const m of this.finds){ m.rotation.y = t * 1.6; m.position.y += Math.sin(t * 3) * .002;
      if (Math.hypot(m.position.x - P.x, m.position.z - P.z) < .9 && Math.abs(m.position.y - P.y - .7) < 1.4) this.take(game, m); }
  }
};
