// Minimap, Ragnarok style (owner 2026-12-03): north-up map in the top-right corner with three states the player switches
// between: 'tuck' (a round map button), 'mini' (the corner map, centred on you) and 'full' (the whole room over the game).
// The land is painted one pixel per cell from the top block of each column (higher = lighter, slopes shaded) and repainted
// only after blocks change; markers (you, family, islanders, critters) are redrawn a few times a second. Numbers: TUNING.minimap.
import { BLOCKS } from '../world/voxel.js';
import { TUNING } from '../data/tuning.js';
import { i18n } from '../core/i18n.js';
import { store } from '../core/core.js';

const SEA = '#1fb0dd', SHALLOW = '#3fcdf0';
const COL = { grass: '#6cc05a', soil: '#c8935a', stone: '#a7a59c', log: '#8a5530', planks: '#e0ad6c', boat_deck: '#e0ad6c', leaves: '#3c9443', fruit_leaves: '#3c9443', sand: '#f2d98f', brick: '#c8583e',
  gold: '#e9c04a', bedrock: '#5d6a7a', bed: '#e8574a', farmland: '#93603a', farmwet: '#6a4424', iron_ore: '#b39c8a', copper_ore: '#c0896a', silver_ore: '#b9bcc4', diamond_ore: '#8fd0d0',
  packed_trail: '#c9563f', ochre_clay: '#d49a4a', moss_turf: '#4f9a3e', pebble_bed: '#8d9aa6', basalt: '#5e5650', shell_limestone: '#efe4cc', chalk_sand: '#f3e6c8', ripple_sand: '#e3c98e', coal_ore: '#2e2a27', lava: '#f47b32' };
const DUN = { rock: '#17130F', rim: '#3E362F', floor: '#5E554C', cleared: '#887D70', here: '#B9AC97', door: '#FFC94D' };   // dungeon map colours (art pass A)
const FAMILY = ['#2FB39E', '#EA7658', '#8E6BD8', '#4A9BD8', '#E5484D'];
const ICON = {
  map: '<svg viewBox="0 0 32 32"><path d="M4 8.5 11 6l10 3 7-2.5v17L21 26l-10-3-7 2.5Z" fill="#FFF8EC" stroke="#3A1F08" stroke-width="2.2" stroke-linejoin="round"/><path d="M11 6v17M21 9v17" stroke="#3A1F08" stroke-width="1.8"/><path d="M5.5 15c2-1 3.5 1 5.5 0M12.5 18c2.5-2 5 1 8-1" fill="none" stroke="#6BAF5D" stroke-width="2.4" stroke-linecap="round"/><path d="M22.5 13c1.5.5 3 .5 4-.5" fill="none" stroke="#4A9BD8" stroke-width="2.4" stroke-linecap="round"/><circle cx="16" cy="12" r="2.6" fill="#E5484D" stroke="#3A1F08" stroke-width="1.6"/></svg>',
  tuck: '<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 9v8H9" fill="none" stroke="#FFF8EC" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" fill="none" stroke="#FFF8EC" stroke-width="3.6" stroke-linecap="round"/></svg>',
  north: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#FFF8EC" stroke="#3A1F08" stroke-width="2"/><path d="M12 3.8 15.3 12H8.7Z" fill="#E5484D"/><path d="M12 20.2 15.3 12H8.7Z" fill="#B57A4E"/></svg>',
  grow: '<svg viewBox="0 0 24 24"><path d="M4.5 9.5v-5h5M19.5 14.5v5h-5M4.5 4.5l6 6M19.5 19.5l-6-6" fill="none" stroke="#FFF8EC" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>'
};
const WORDS = { th: { map: 'แผนที่', you: 'ฉัน', north: 'น' }, en: { map: 'Map', you: 'You', north: 'N' } };
const w = k => (WORDS[i18n.lang] || WORDS.th)[k];
const el = (tag, cls, html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; e.innerHTML = html; return e; };
const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16), f = v => Math.max(0, Math.min(255, Math.round(v * k))); return `rgb(${f(n >> 16)},${f(n >> 8 & 255)},${f(n & 255)})`; };

export class Minimap {
  constructor(game){
    this.g = game; document.querySelectorAll('.mm-root').forEach(e => e.remove());   // entering another room: one map only
    this.state = ['tuck', 'mini', 'full'].includes(store.get('fc-minimap')) ? store.get('fc-minimap') : 'mini'; if (this.state === 'full') this.state = 'mini';
    this.back = 'mini'; this.t = 0; this.paintT = 0; this.placeT = 0; this.dirty = true; this.faces = {};
    const root = this.root = el('div', 'mm-root');
    this.tuckBtn = el('button', 'mm-tucked', ICON.map); this.tuckBtn.setAttribute('aria-label', w('map'));
    this.mini = el('div', 'mm-mini'); this.cv = el('canvas', 'mm-cv'); this.mini.appendChild(this.cv);
    this.mini.insertAdjacentHTML('beforeend', `<button class="mm-tuck" aria-label="tuck">${ICON.tuck}</button><i class="mm-grow">${ICON.grow}</i><i class="mm-n">${ICON.north}</i>`);
    this.full = el('div', 'mm-full'); this.card = el('div', 'mm-card'); this.fcv = el('canvas', 'mm-fcv'); this.card.appendChild(this.fcv);
    this.card.insertAdjacentHTML('beforeend', `<button class="mm-close" aria-label="close">${ICON.close}</button>`); this.full.appendChild(this.card);
    root.append(this.tuckBtn, this.mini, this.full); document.body.appendChild(root);
    const keyBadge = document.getElementById('dungeon-key-slot');
    if (keyBadge){ root.classList.add('vault-map'); root.append(keyBadge); }
    this.tuckBtn.onclick = () => this.set('mini');
    this.mini.onclick = e => { if (e.target.closest('.mm-tuck')) this.set('tuck'); else this.set('full'); };
    this.full.onclick = e => { if (e.target === this.full || e.target.closest('.mm-close')) this.set(this.back); };
    for (const b of [this.tuckBtn, this.mini, this.full]) b.addEventListener('pointerdown', e => e.stopPropagation());   // a tap on the map is not a tap in the world
    this.onKey = e => { if (e.target.closest && e.target.closest('input,textarea')) return; if (e.code === 'KeyM') this.set(this.state === 'full' ? this.back : 'full'); else if (e.code === 'Escape' && this.state === 'full') this.set(this.back); };
    addEventListener('keydown', this.onKey);
    const mark = () => { this.dirty = true; }; game.bus.on('block_place', mark); game.bus.on('block_break', mark);
    this.set(this.state, false);
  }
  set(s, track = true){
    if (s === 'full' && this.state !== 'full') this.back = this.state;
    this.state = s; this.root.dataset.s = s; if (s !== 'full') store.set('fc-minimap', s);
    this.size(); this.draw(); if (track && this.g.track) this.g.track('setting_change', { key: 'minimap', value: s });
  }
  size(){
    const T = TUNING.minimap, dpr = Math.min(devicePixelRatio || 1, 2), phone = matchMedia('(pointer:coarse)').matches || innerHeight < 500;
    let m = Math.round(phone ? T.phoneSize : T.deskSize);
    // sit just under whatever the top-right row shows right now (the goal sign pushes the coins down in quest rooms), and stay above the action buttons
    const R = this.mini.parentNode ? innerWidth - parseFloat(getComputedStyle(this.tuckBtn).right || 14) : innerWidth - 14; let top = 60;
    for (const id of ['stars', 'coins', 'clock', 'gear', 'togChip']){ const e = document.getElementById(id); if (!e || e.hidden) continue; const b = e.getBoundingClientRect();
      if (b.width && b.height && b.right > R - m - 4 && b.left < R) top = Math.max(top, b.bottom + 8); }
    const act = document.getElementById('act'), low = act ? Math.min(...[...act.children].map(c => c.getBoundingClientRect()).filter(b => b.height && b.right > R - m).map(b => b.top), innerHeight) : innerHeight;
    const badgeSpace = this.root.classList.contains('vault-map') ? TUNING.dungeonUi.keyHeight + TUNING.dungeonUi.keyGap : 0;
    m = Math.max(84, Math.min(m, Math.floor(low - top - 18 - badgeSpace))); this.root.style.setProperty('--mm-top', Math.round(top) + 'px');
    this.mini.style.width = this.mini.style.height = m + 'px';
    if (badgeSpace) this.root.style.setProperty('--vault-map-size', m + 'px');
    if (this.cv.width !== Math.round(m * dpr)){ this.cv.width = this.cv.height = Math.round(m * dpr); }
    const f = Math.max(160, Math.floor(Math.min(innerHeight - 36, innerWidth - 150))); this.card.style.width = this.card.style.height = f + 'px';
    if (this.fcv.width !== Math.round(f * dpr)){ this.fcv.width = this.fcv.height = Math.round(f * dpr); }
    this.dpr = dpr;
  }
  // the land: one pixel per cell, colour of the top block, lighter when higher, darker on slopes facing away from the north-west light
  paint(){
    const W = this.g.world; if (!W) return; const N = W.N;
    if (!this.land || this.land.width !== N){ this.land = el('canvas'); this.land.width = this.land.height = N; }
    const c = this.land.getContext('2d'), tops = new Int16Array(N * N).fill(-1), ids = new Uint8Array(N * N);
    for (let x = 0; x < N; x++) for (let z = 0; z < N; z++){ const t = W.topBlock(x, z); if (t){ tops[z * N + x] = t.y; ids[z * N + x] = t.b; } }
    c.fillStyle = SEA; c.fillRect(0, 0, N, N);
    for (let x = 0; x < N; x++) for (let z = 0; z < N; z++){ const i = z * N + x, y = tops[i]; if (y < 0) continue;
      const id = (BLOCKS[ids[i]] || {}).id; let col = COL[id] || '#9a9a9a';
      if (id === 'bedrock' && y === 0){ c.fillStyle = SHALLOW; c.fillRect(x, z, 1, 1); continue; }   // a creek bed below the sea: water
      let k = .84 + .32 * (y / Math.max(1, W.H - 1)); const nw = x && z ? tops[i - N - 1] : y;
      if (nw > y) k *= .84; else if (nw < y) k *= 1.07;
      c.fillStyle = shade(col, k); c.fillRect(x, z, 1, 1); }
    const room = this.g.room;
    this.bg = SEA; this.bounds = null;
    if (room.mapFloor){   // dungeon, art direction A "Hearthstone Vault" (owner 2026-12-09): dark rock, warm stone rooms with a rim, lit current room, brass doors
      const floor = (x, z) => x >= 0 && z >= 0 && x < N && z < N && room.mapFloor(x, z);
      this.bg = DUN.rock; this.room = room.currentRoom;
      let b = [N, N, 0, 0]; for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) if (floor(x, z)) b = [Math.min(b[0], x), Math.min(b[1], z), Math.max(b[2], x + 1), Math.max(b[3], z + 1)];
      this.bounds = [b[0] - 2, b[1] - 2, b[2] + 2, b[3] + 2];   // the full map frames the dungeon, not the empty world around it
      c.fillStyle = DUN.rock; c.fillRect(0, 0, N, N);
      c.fillStyle = DUN.rim;
      for (let z = 0; z < N; z++) for (let x = 0; x < N; x++)
        if (!floor(x, z) && (floor(x - 1, z) || floor(x + 1, z) || floor(x, z - 1) || floor(x, z + 1) || floor(x - 1, z - 1) || floor(x + 1, z + 1) || floor(x - 1, z + 1) || floor(x + 1, z - 1))) c.fillRect(x, z, 1, 1);
      const shadeRoom = (box, col) => { const [x0, z0, x1, z1] = box; c.fillStyle = col;
        for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (floor(x, z)) c.fillRect(x, z, 1, 1); };
      c.fillStyle = DUN.floor;
      for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) if (floor(x, z)) c.fillRect(x, z, 1, 1);
      for (const r of room.rooms) if (r.cleared) shadeRoom(r.box, DUN.cleared);
      const here = room.rooms.find(r => r.id === room.currentRoom); if (here) shadeRoom(here.box, DUN.here);
      c.fillStyle = DUN.door;
      for (const door of Object.values(room.doors)){
        if (door.open) continue;
        for (const [x, y, z] of door.cells) if (y === door.cells[0][1]) c.fillRect(x, z, 1, 1);
      }
    }
    this.dirty = false; this.paintT = 0;
  }
  update(dt){
    if (!this.g.world || !this.g.player) return; const T = TUNING.minimap;
    if (this.vw !== innerWidth || this.vh !== innerHeight || (this.placeT -= dt) < 0){ this.vw = innerWidth; this.vh = innerHeight; this.placeT = 1; this.size(); }   /* re-place once a second: the top row changes with the goal sign */
    this.root.classList.toggle('mm-off', document.body.classList.contains('talking'));
    if ((this.paintT += dt) > T.repaintSec) this.dirty = true;
    if (this.g.room?.mapFloor && this.g.room.currentRoom !== this.room) this.dirty = true;   // the dungeon map lights the room you are in
    if ((this.t -= dt) > 0) return; this.t = 1 / Math.max(1, T.fps);
    if (this.dirty) this.paint(); this.draw();
  }
  draw(){
    if (!this.land){ if (!this.g.world) return; this.paint(); }
    if (this.state === 'mini') this.drawMini(); else if (this.state === 'full') this.drawFull();
  }
  // world position (x, z) -> cell units on the land picture (cell i spans i..i+1)
  cell(x, z){ const H = this.g.world.H0; return [x + H + .5, z + H + .5]; }
  drawMini(){
    const cv = this.cv, c = cv.getContext('2d'), S = cv.width, W = this.g.world, P = this.g.player.body;
    const r = Math.min(TUNING.minimap.radius, W.N / 2), k = S / (r * 2), [px, pz] = this.cell(P.x, P.z);
    const tf = (x, z) => [(x - px) * k + S / 2, (z - pz) * k + S / 2];
    c.imageSmoothingEnabled = false; c.fillStyle = this.bg || SEA; c.fillRect(0, 0, S, S);
    c.drawImage(this.land, (0 - px) * k + S / 2, (0 - pz) * k + S / 2, W.N * k, W.N * k);
    this.markers(c, tf, this.dpr * 1, false, S);
  }
  drawFull(){
    const cv = this.fcv, c = cv.getContext('2d'), S = cv.width, N = this.g.world.N, pad = 6 * this.dpr, [bx0, bz0, bx1, bz1] = this.bounds || [0, 0, N, N];
    const span = Math.max(bx1 - bx0, bz1 - bz0), k = (S - pad * 2) / span, ox = pad + (span - (bx1 - bx0)) * k / 2 - bx0 * k, oz = pad + (span - (bz1 - bz0)) * k / 2 - bz0 * k;
    const tf = (x, z) => [ox + x * k, oz + z * k];
    c.imageSmoothingEnabled = false; c.fillStyle = this.bg || SEA; c.fillRect(0, 0, S, S); c.drawImage(this.land, ox, oz, N * k, N * k);
    this.markers(c, tf, this.dpr * Math.max(1.25, Math.min(1.8, k / this.dpr / 3.5)), true, S);
  }
  // you, the family, islanders and critters; `big` adds names (full map)
  markers(c, tf, u, big, S){
    const g = this.g, labels = [];
    const me = g.net && g.net.on ? g.net.id : 'me', beat = 1 + .3 * Math.max(0, Math.sin(performance.now() / 180));
    if (TUNING.minimap.critters) for (const m of g.mobs ? g.mobs.list : []){ if (m.dead || !m.body || m.leaving) continue; let [x, y] = tf(...this.cell(m.body.x, m.body.z));
      if (m.hunter){ const e = 6 * u; if (!big && m.target === me){ x = Math.max(e, Math.min(S - e, x)); y = Math.max(e, Math.min(S - e, y)); }   /* a skeleton hunting you waits at the map edge on its side, and beats (night hunters 2026-12-16) */
        c.beginPath(); c.arc(x, y, 3.8 * u * beat, 0, 7); c.fillStyle = '#E5484D'; c.fill(); c.lineWidth = 1.6 * u; c.strokeStyle = '#FFF8EC'; c.stroke(); continue; }
      c.beginPath(); c.arc(x, y, 2.6 * u, 0, 7); c.fillStyle = '#E5484D'; c.fill(); c.lineWidth = 1.2 * u; c.strokeStyle = '#3A1F08'; c.stroke(); }
    for (const n of g.npcs ? g.npcs.list : []){ let [x, y] = tf(...this.cell(n.p.x, n.p.z));
      const fr = (big ? 10 : 7) * u * (n.quest?.faceScale?.(g.clock.elapsedTime) ?? 1), e = fr + 2 * u;
      if (!big){ x = Math.max(e, Math.min(S - e, x)); y = Math.max(e, Math.min(S - e, y)); }   /* an islander off the corner map waits at its edge, on their side */ this.face(c, n.def, x, y, fr);
      if (big) labels.push([n.def[i18n.lang] || n.def.th, x, y, fr, '#FFF8EC']); }
    let i = 0; for (const r of g.net && g.net.remotes ? g.net.remotes.values() : []){ if (!r.s) continue; let [x, y] = tf(...this.cell(r.pos.x, r.pos.z)); const col = FAMILY[i++ % FAMILY.length], e = 8 * u;
      if (!big){ x = Math.max(e, Math.min(S - e, x)); y = Math.max(e, Math.min(S - e, y)); }   /* family off the corner map wait at its edge too */
      const fr = (big ? 10 : 7.5) * u; this.player(c, r.av, x, y, fr, col);   /* the people playing with you show their own face (owner 2026-12-05), ringed in their family colour */
      if (big && r.s.nm) labels.push([r.s.nm, x, y, fr + 2 * u, col]); }
    for (const pin of g.downedUI?.pins() ?? []){
      const img = g.downedUI.icons[pin.kind === 'hand' ? 'pin' : 'pouch'];
      if (!img.naturalWidth) continue;
      const size = TUNING.downed.pinPx * this.dpr, pad = size/2;
      let [x,y] = tf(...this.cell(pin.x,pin.z));
      if (!big){ x = Math.max(pad, Math.min(S-pad,x)); y = Math.max(pad, Math.min(S-pad,y)); }
      c.drawImage(img,x-pad,y-pad,size,size);
    }
    if (g.room?.mapFloor) this.dungeonMarks(c, tf, u);
    const P = g.player.body, f = g.player.face, [x, y] = tf(...this.cell(P.x, P.z));
    c.save(); c.translate(x, y); c.rotate(Math.atan2(Math.cos(f), Math.sin(f)));   // facing (sin f, cos f) in x/z; +z is down on the map
    c.beginPath(); c.moveTo(8 * u, 0); c.lineTo(-5.5 * u, 6 * u); c.lineTo(-2.5 * u, 0); c.lineTo(-5.5 * u, -6 * u); c.closePath();
    c.lineJoin = 'round'; c.lineWidth = 3.6 * u; c.strokeStyle = '#3A1F08'; c.stroke(); c.fillStyle = '#FFC94D'; c.fill(); c.lineWidth = 1.2 * u; c.strokeStyle = '#FFF8EC'; c.stroke(); c.restore();
    if (big) labels.push([w('you'), x, y, 8 * u, '#FFC94D']);
    const fs = Math.round(11 * u); c.font = `600 ${fs}px Mitr, Prompt, system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'top';
    // names: below the marker if that is free, else above, right or left; never over another name or marker, never off the map
    const busy = labels.map(([, x, y, r]) => [x - r, y - r, x + r, y + r]), hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
    for (const [t, x, y, r, col] of labels){ const tw = c.measureText(t).width + 10 * u, h = fs * 1.5, gap = 2 * u;
      const spots = [[x - tw / 2, y + r + gap], [x - tw / 2, y - r - gap - h], [x + r + gap, y - h / 2], [x - r - gap - tw, y - h / 2], [x + r * .4, y + r + gap], [x - tw - r * .4, y + r + gap], [x + r * .4, y - r - gap - h], [x - tw - r * .4, y - r - gap - h]]
        .map(([bx, by]) => [Math.max(3 * u, Math.min(S - tw - 3 * u, bx)), Math.max(3 * u, Math.min(S - h - 3 * u, by))]).map(([bx, by]) => [bx, by, bx + tw, by + h]);
      const box = spots.find(b => !busy.some(o => hit(b, o))) || spots[0]; busy.push(box);
      c.fillStyle = 'rgba(58,31,8,.85)'; this.pill(c, box[0], box[1], tw, h, h / 2); c.fill();
      c.fillStyle = col; c.fillText(t, box[0] + tw / 2, box[1] + fs * .26); }
  }
  // dungeon: Bone Bud's room (a little skull) until he is beaten, and the key while it lies free (drawn icons, art pass A)
  dungeonMarks(c, tf, u){
    const room = this.g.room, B = room.boss, K = room.key;
    if (B?.center && !['won', 'done'].includes(room.fight)){ const [x, y] = tf(...this.cell(B.center.x, B.center.z)), r = 6 * u;
      c.beginPath(); c.arc(x, y - r * .1, r, 0, 7); c.rect(x - r * .55, y + r * .4, r * 1.1, r * .55); c.fillStyle = '#F5E6D3'; c.fill();
      c.lineWidth = 1.6 * u; c.strokeStyle = '#3A1F08'; c.stroke();
      c.fillStyle = '#3A1F08'; for (const s of [-1, 1]){ c.beginPath(); c.arc(x + s * r * .38, y - r * .05, r * .24, 0, 7); c.fill(); } }
    if (K && K.carrier === null && room.keyModel?.visible){ const [x, y] = tf(...this.cell(K.x, K.z));
      c.save(); c.translate(x, y); c.rotate(-.6); c.lineCap = 'round'; c.lineWidth = 4.2 * u; c.strokeStyle = '#3A1F08';
      c.beginPath(); c.moveTo(-1 * u, 0); c.lineTo(7 * u, 0); c.moveTo(5 * u, 0); c.lineTo(5 * u, 2.5 * u); c.stroke();
      c.beginPath(); c.arc(-3 * u, 0, 3 * u, 0, 7); c.stroke();
      c.lineWidth = 2 * u; c.strokeStyle = '#FFC94D'; c.beginPath(); c.moveTo(-1 * u, 0); c.lineTo(7 * u, 0); c.moveTo(5 * u, 0); c.lineTo(5 * u, 2.5 * u); c.stroke();
      c.beginPath(); c.arc(-3 * u, 0, 3 * u, 0, 7); c.stroke(); c.restore(); }
  }
  pill(c, x, y, w2, h, r){ c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w2, y, x + w2, y + h, r); c.arcTo(x + w2, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w2, y, r); c.closePath(); }
  // someone playing with you: their character's face (img/face-<id>.png, the same picture as the top-left card) in a ring of their colour
  player(c, av, x, y, r, col){
    const key = 'p-' + av; let im = this.faces[key]; if (im === undefined && av){ im = this.faces[key] = new Image(); im.src = 'img/face-' + av + '.png'; }
    c.save(); c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = col; c.fill();
    if (im && im.complete && im.naturalWidth){ c.clip(); c.drawImage(im, x - r, y - r, r * 2, r * 2); }
    c.restore(); c.beginPath(); c.arc(x, y, r, 0, 7); c.lineWidth = Math.max(2, r * .3); c.strokeStyle = col; c.stroke();
    c.beginPath(); c.arc(x, y, r + Math.max(1, r * .15), 0, 7); c.lineWidth = Math.max(1, r * .12); c.strokeStyle = '#3A1F08'; c.stroke();
  }
  // an islander: their own face in a round sun-coloured badge (a plain badge until the picture has loaded)
  face(c, def, x, y, r){
    let im = this.faces[def.id]; if (im === undefined && (def.bust || def.mapIcon || def.mapFace)){ im = this.faces[def.id] = new Image(); im.src = def.mapFace || (def.bust ? def.bust + 'smug' + (def.ext || '.png') : def.mapIcon); }
    c.save(); c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = '#FFC94D'; c.fill();
    if (im && im.complete && im.naturalWidth && !def.bust){ c.clip(); c.drawImage(im, x - r * .92, y - r * .92, r * 1.84, r * 1.84); }   /* no bust yet: the islander's drawn map face (img/ui), whole */
    else if (im && im.complete && im.naturalWidth){ c.clip(); const s = im.naturalWidth * .64, sx = im.naturalWidth * .54 - s / 2, sy = im.naturalHeight * .36 - s / 2;   /* the busts' faces sit about here */ c.drawImage(im, sx, sy, s, s, x - r, y - r, r * 2, r * 2); }
    c.restore(); c.beginPath(); c.arc(x, y, r, 0, 7); c.lineWidth = Math.max(1.5, r * .22); c.strokeStyle = '#3A1F08'; c.stroke();
  }
}
