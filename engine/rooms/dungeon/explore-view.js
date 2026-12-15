import { vaultIcon } from './vault-ui.js';
import { i18n } from '../../core/i18n.js';
import { EXPLORE } from './explore-data.js';
import { SIZE } from './layout.js';
import { romanTable } from './puzzles/clue-code.js';

const door = EXPLORE.secretDoors[0];
export const tr = label => label[i18n.lang] || label.en;
export const words = (th, en) => tr({ th, en });
const rooms = [
  { th: 'ห้องมอนสเตอร์ 1', en: 'Monster room 1' },
  { th: 'ห้องมอนสเตอร์ 2', en: 'Monster room 2' },
  { th: 'ห้องคันโยก', en: 'Lever room' }
];
const clueName = () => words('เบาะแส', 'Clue');
const mark = i => (i + 1) + ' ' + '·'.repeat(i + 1);
const node = (tag, text = '', cls = '') => {
  const el = document.createElement(tag);
  el.className = cls;
  el.textContent = text;
  return el;
};
function button(text, action, cls = '', key = ''){
  const b = node('button', text, cls);
  b.type = 'button';
  b.onclick = action;
  if (key) b.dataset.focus = key;
  return b;
}
const drawings = {
  sparkle: 'M16 2 19 12 30 16 19 20 16 30 12 20 2 16 12 12Z',
  banner: 'M6 6H26 M8 6V28L16 23 24 28V6Z M12 14H20 M16 10V18',
  carving: 'M5 6 16 3 27 6V15Q27 23 16 29Q5 23 5 15Z M16 9 21 15 16 21 11 15Z',
  note: 'M7 4H20L26 10V28H7Z M20 4V10H26 M11 15H21 M11 20H21 M11 24H17',
  lever: 'M3 27H22V22H3Z M11 22 18 9 M15 7A3 3 0 1 0 21 7A3 3 0 1 0 15 7 M24 13H29V25H25 M26 17H27',
  circle: 'M16 4A12 12 0 1 0 16 28A12 12 0 1 0 16 4Z',
  square: 'M5 5H27V27H5Z',
  triangle: 'M16 4 29 27H3Z',
  star: 'M16 2 20 11 30 13 23 20 25 30 16 25 7 30 9 20 2 13 12 11Z'
};
function drawing(kind, color = '#FFC94D'){
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 32 32');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'explore-shape');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', drawings[kind]);
  path.setAttribute('fill', color);
  svg.append(path);
  return svg;
}
function optionContent(el, option){
  if (option.color && drawings[option.id]) el.append(drawing(option.id, option.color));
  else if (option.glyph && (!option.label || option.glyph !== tr(option.label))){
    const glyph = node('span', option.glyph);
    if (option.label) glyph.setAttribute('aria-hidden', 'true');
    el.append(glyph);
  }
  if (option.label) el.append(node('span', tr(option.label)));
}

export class ExploreView {
  constructor(explore){
    this.explore = explore;
    this.target = button('', () => explore.activate(explore.target), 'explore-target');
    this.target.hidden = true;
    this.hud = button('', () => { if (!explore.blocked()) this.show('clues'); }, 'explore-hud');
    this.dialog = node('dialog', '', 'explore-dialog');
    this.hud.classList.add('vault-frame');
    this.dialog.classList.add('vault-frame');
    this.dialog.setAttribute('aria-labelledby', 'explore-title');
    this.dialog.addEventListener('cancel', e => { e.preventDefault(); explore.close(); });
    this.dialog.addEventListener('close', () => { if (!this.dialog.open && this.mode) explore.close(); });
    this.dialog.addEventListener('pointerdown', e => e.stopPropagation());
    this.target.addEventListener('pointerdown', e => e.stopPropagation());
    this.hud.addEventListener('pointerdown', e => e.stopPropagation());
    document.body.append(this.target, this.hud, this.dialog);
  }
  show(mode, spot){
    this.mode = mode;
    this.spot = spot;
    this.map = null;
    this.input = [];
    this.feedback = '';
    this.render();
    if (!this.dialog.open){
      const game = this.explore.game;
      this.wasTalking = game.talking;
      this.dialog.showModal();
      game.talking = true;
      game.player.chg = null;
      if (game.player.action?.type === 'charge') game.player.action = null;
      game.player.mineUp();
      this.dialog.querySelector('[data-focus="close"]').focus();
    }
  }
  hide(){
    if (!this.mode) return;
    this.mode = null;
    this.explore.game.talking = this.wasTalking;
    this.dialog.close();
    if (globalThis.SpeechSynthesisUtterance) globalThis.speechSynthesis?.cancel();
  }
  updateHud(){
    const found = this.explore.snapshot?.found || [];
    const clues = this.explore.door?.clues || [];
    const count = found.length + '/' + EXPLORE.interactables.length;
    const compass = node('span', '', 'vault-compass');
    compass.innerHTML = vaultIcon('compass');
    const progress = node('span', '', 'vault-progress');
    progress.append(node('span', words('สำรวจแล้ว ', 'Explored ')), node('b', count, 'vault-count'));
    const sockets = node('span', '', 'vault-sockets');
    sockets.setAttribute('aria-hidden', 'true');
    sockets.append(...door.clues.map((_, i) => {
      const socket = node('span', String(i + 1), 'vault-socket');
      if (clues[i]){
        socket.classList.add('vault-found');
        socket.insertAdjacentHTML('beforeend', vaultIcon('check'));
      }
      return socket;
    }));
    this.hud.replaceChildren(compass, progress, sockets);
    this.hud.setAttribute('aria-label', words('สำรวจแล้ว ', 'Explored ') + count + ' · ' + words('ดูเบาะแส', 'View clues'));
  }
  render(){
    this.updateHud();
    if (!this.mode) return;
    const focus = document.activeElement?.dataset.focus;
    const isCode = this.mode === 'code', spot = this.spot;
    this.dialog.classList.toggle('vault-code', isCode && this.map === null);
    const title = node('h2', spot ? tr(spot.name) : isCode ? tr(door.name) : words('เบาะแสของครอบครัว', 'Family clues'));
    title.id = 'explore-title';
    const header = node('header');
    if (spot) title.prepend(drawing('sparkle'));
    header.append(title);
    if (isCode && this.map === null) this.renderBands(header);
    header.append(button(words('ปิด', 'Close'), () => this.explore.close(), 'explore-round', 'close'));
    const content = node('div', '', 'explore-content');
    let body = content;
    if (spot) body = this.renderSpot(content, spot);
    else if (this.map !== null) this.renderMap(content);
    else {
      this.renderClues(content);
      if (isCode) this.renderCode(content);
      else if (this.explore.lease !== null) content.append(button(words('กลับไปกรอกรหัส', 'Back to the code'), () => {
        this.mode = 'code';
        this.render();
      }, '', 'code'));
      else if (this.explore.door?.solver) content.append(node('p', words('ครอบครัวกำลังไขรหัส', 'Your family is solving the code.')));
    }
    this.dialog.replaceChildren(header, body);
    if (focus) (this.dialog.querySelector('[data-focus="' + focus + '"]:not(:disabled)') ||
      this.dialog.querySelector('[data-focus="close"]'))?.focus({ preventScroll: true });
  }
  renderSpot(content, spot){
    const scene = node('div', '', 'explore-spot');
    const picture = node('div', '', 'explore-picture');
    picture.append(drawing(spot.id === 'lever-note' ? 'lever' : spot.kind));
    scene.append(picture, content);
    let text = tr(spot.text);
    const count = this.explore.snapshot?.found.length || 0;
    content.append(node('p', words('พบแล้ว ', 'Explored ') + count + '/' + EXPLORE.interactables.length, 'vault-spot-progress'),
      node('p', text));
    const slot = spot.gives?.clue.slot;
    const clue = this.explore.door?.clues[slot - 1];
    if (clue){
      const tag = node('p', clueName() + ' ' + mark(slot - 1), 'explore-fragment');
      optionContent(tag, clue);
      content.append(tag);
      text += ' ' + clueName() + ' ' + slot + ' ' + (clue.label ? tr(clue.label) : clue.glyph);
    }
    if (globalThis.SpeechSynthesisUtterance && globalThis.speechSynthesis){
      content.append(button(words('อ่านให้ฟัง', 'Read aloud'), () => {
        const speech = new SpeechSynthesisUtterance(text);
        speech.lang = i18n.lang === 'th' ? 'th-TH' : 'en-US';
        speechSynthesis.cancel();
        speechSynthesis.speak(speech);
      }, 'explore-round', 'read'));
    }
    return scene;
  }
  renderBands(content){
    const bands = node('div', '', 'explore-bands');
    bands.setAttribute('role', 'group');
    bands.setAttribute('aria-label', words('อายุ', 'Ages'));
    for (const [band, ages] of Object.entries({ a: '4-6', b: '7-9', c: '10-12' })){
      const b = button(ages, () => this.explore.puzzle('band', { band }), '', 'band-' + band);
      b.setAttribute('aria-pressed', String(band === this.explore.door.band));
      b.disabled = this.explore.puzzlePending;
      bands.append(b);
    }
    content.append(bands);
  }
  renderClues(content){
    const clues = this.explore.door?.clues || [];
    const strip = node('ol', '', 'explore-clues');
    for (let i = 0; i < door.clues.length; i++){
      const clue = clues[i];
      const item = node('li', '', clue ? 'explore-fragment' : 'explore-fragment explore-missing');
      const label = node('b', clueName() + ' ' + mark(i));
      item.append(label);
      if (clue) optionContent(item, clue);
      else item.append(button(words('ไปดูที่', 'Go to ') + tr(rooms[i]), () => {
        this.map = i;
        this.render();
      }, '', 'map-' + i));
      strip.append(item);
    }
    content.append(strip);
    if (clues.every(Boolean) && clues.length && this.mode !== 'code'){
      content.append(button(words('กลับไปประตูรหัสในห้องมอนสเตอร์ 1', 'Back to the code door in Monster room 1'), () => {
        this.map = door.clues.length;
        this.render();
      }, '', 'return'));
    }
  }
  renderMap(content){
    const destination = this.map === door.clues.length;
    const spot = destination ? door : EXPLORE.interactables.find(s => s.id === door.clues[this.map]);
    const [x, z] = spot.accessAt || spot.at;
    const game = this.explore.game, ctxSize = SIZE * 6;
    const map = node('canvas', '', 'explore-map');
    map.width = map.height = ctxSize;
    map.setAttribute('role', 'img');
    map.setAttribute('aria-label', tr(spot.name));
    const ctx = map.getContext('2d'), paint = (x, z, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(x * 6, z * 6, 6, 6);
    };
    for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++){
      if (game.room.mapFloor(x, z)) paint(x, z, '#B57A4E');
    }
    const p = game.player.body;
    const [px, , pz] = game.world.cellOf(p.x, p.y, p.z);
    ctx.font = 'bold 22px system-ui';
    ctx.strokeStyle = '#3A1F08';
    ctx.lineWidth = 4;
    for (const [cx, cz, label, color] of [[px, pz, '●', '#F5E6D3'], [x, z, '✦', '#FFC94D']]){
      ctx.strokeText(label, cx * 6 - 8, cz * 6 + 8);
      ctx.fillStyle = color;
      ctx.fillText(label, cx * 6 - 8, cz * 6 + 8);
    }
    content.append(node('p', '✦ ' + tr(destination ? door.name : rooms[this.map]) + '  ·  ● ' + words('ฉัน', 'You')), map,
      button(words('กลับไปดูเบาะแส', 'Back to clues'), () => { this.map = null; this.render(); }, '', 'back'));
  }
  renderCode(content){
    const s = this.explore.door;
    const together = button(words('ดูด้วยกัน', 'View together'), () => {
      this.mode = 'clues';
      this.render();
    }, '', 'together');
    content.append(node('p', s.band === 'c' ?
      words('มี 3 เบาะแสและ 2 ช่องกรอก', 'There are 3 clues and 2 answer slots.') :
      s.band === 'b' ? words('เลือกเลขที่ตรงกับเลขโรมันตามลำดับ', 'Match the Roman numerals in order.') :
        words('เลือกรูปให้ตรงกับลำดับเบาะแส', 'Match the shapes in clue order.')));
    const complete = s.clues.every(Boolean), pending = this.explore.puzzlePending;
    const slots = node('ol', '', 'explore-row explore-answer');
    for (let i = 0; i < s.slots; i++){
      const filled = s.options.find(o => o.id === this.input[i]);
      const label = clueName() + ' ' + mark(i) + (filled ? ' · ' + tr(filled.label) : ' · □');
      const item = node('li');
      const b = button('', () => { this.input.length = i; this.render(); }, '', 'slot-' + i);
      b.setAttribute('aria-label', label);
      b.append(node('b', String(i + 1)));
      if (filled?.color) b.append(drawing(filled.id, filled.color));
      else if (filled) optionContent(b, filled);
      else b.append(node('span', '', 'explore-empty'));
      b.disabled = pending || !filled;
      item.append(b);
      slots.append(item);
    }
    const choices = node('div', '', 'explore-row explore-choices');
    for (const option of s.options){
      const b = button('', () => { this.input.push(option.id); this.feedback = ''; this.render(); }, 'explore-option', 'opt-' + option.id);
      optionContent(b, option);
      b.disabled = pending || !complete || this.input.length >= s.slots;
      choices.append(b);
    }
    const status = node('p', this.feedback, 'explore-feedback');
    status.setAttribute('role', 'status');
    const entry = node('div', '', 'explore-entry');
    entry.append(slots, choices);
    content.append(entry, status);
    if (s.hint){
      const hints = [
        words('ช่อง 1 อยู่ที่ตราข้างโล่ มองหารูปเดียวกัน จับคู่ช่อง 2 กับ 3 แบบเดียวกัน',
          'Slot 1 comes from the shield crest. Match its shape, then do the same for slots 2 and 3.'),
        romanTable.join('  ·  '),
        words('ช่อง 1 เอาผลลัพธ์ลบตัวที่บวก ช่อง 2 เอาผลลัพธ์บวกตัวที่ลบ',
          'Slot 1: subtract the added number from the result. Slot 2: add back the subtracted number.')
      ];
      content.append(node('p', hints[['a', 'b', 'c'].indexOf(s.band)], 'explore-hint'));
    }
    const actions = node('div', '', 'explore-row explore-actions');
    const submit = button(words('ตรวจรหัส', 'Check code'), () => this.explore.puzzle('submit', { input: this.input.slice() }), 'explore-submit', 'submit');
    submit.disabled = pending || !complete || this.input.length !== s.slots;
    actions.append(submit);
    if (s.hint >= 2){
      const assist = button(words('ช่วยใส่ทีละช่อง', 'Help me fill it in'), () => {
        this.explore.puzzle('help', { input: s.assisted });
      }, '', 'assist');
      assist.disabled = pending || !complete || s.assisted >= s.slots;
      actions.append(assist);
    }
    actions.append(together);
    content.append(actions);
  }
}
