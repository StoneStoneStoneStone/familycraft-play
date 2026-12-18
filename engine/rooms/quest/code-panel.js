import { createResultCard } from '../../ui/result-card.js';
import { railTrace } from './code-feedback.js';
import { CODE, appendCmd, countCmds, listAt, removeAt, setLoopCount } from './code-logic.js';
import { validateDuo } from './duo-logic.js';
import { i18n } from '../../core/i18n.js';

const INK = 'var(--fc-ink)';
const svg = (inner, w = 48) => `<svg class="ic" viewBox="0 0 48 48" width="${w}" height="${w}" aria-hidden="true" focusable="false">${inner}</svg>`;
const arrowTurn = flip => `<g${flip ? ' transform="translate(48 0) scale(-1 1)"' : ''}><path d="M35 43V27q0-9-9-9H19" fill="none" stroke="${INK}" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/><path d="M35 43V27q0-9-9-9H19" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><path d="M21 5 4 18l17 13Z" fill="currentColor" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/></g>`;
export const ICONS = {
  F: svg(`<path d="M24 4 42 25H30v19H18V25H6Z" fill="currentColor" stroke="${INK}" stroke-width="3.6" stroke-linejoin="round"/><path d="M24 11 33 22" stroke="var(--fc-paper)" stroke-width="3" stroke-linecap="round" fill="none"/>`),
  L: svg(arrowTurn(false)), R: svg(arrowTurn(true)),
  LOOP: svg(`<path d="M38 26A14 14 0 1 1 28 12" fill="none" stroke="${INK}" stroke-width="12" stroke-linecap="round"/><path d="M38 26A14 14 0 1 1 28 12" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round"/><path d="M25 1 40 12 25 23Z" fill="currentColor" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>`),
  IF: svg(`<rect x="8" y="26" width="32" height="19" rx="3" fill="currentColor" stroke="${INK}" stroke-width="3.4"/><path d="M8 35.5h32M20 26v9.5M30 35.5V45" stroke="${INK}" stroke-width="2.6" fill="none"/><text x="24" y="21" text-anchor="middle" font-family="Baloo 2,Prompt,sans-serif" font-weight="800" font-size="25" fill="currentColor" stroke="${INK}" stroke-width="1.6" paint-order="stroke">?</text>`),
  RUN: svg(`<path d="M13 6 42 24 13 42Z" fill="var(--fc-cream)" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/><path d="M17 14 30 22" stroke="var(--fc-paper)" stroke-width="3" stroke-linecap="round" fill="none"/>`),
  RESET: svg(`<path d="M12 24A13 13 0 1 0 17 13" fill="none" stroke="${INK}" stroke-width="11" stroke-linecap="round"/><path d="M12 24A13 13 0 1 0 17 13" fill="none" stroke="currentColor" stroke-width="5.5" stroke-linecap="round"/><path d="M3 4 17 3 14 19Z" fill="currentColor" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`)
};

const line = d => svg(`<path d="${d}" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`);
Object.assign(ICONS, {
  WAIT:line('M24 6a18 18 0 1 0 0 36 18 18 0 0 0 0-36m0 7v12l8 4'),
  HOP:line('M5 38Q22 3 40 29m-12-2 12 2 1-12M19 40h11'),
  PUSH:line('M4 23h18m-7-7 7 7-7 7m12-18h15v24H27Z'),
  S:line('M10 33h28l-4-7v-7a10 10 0 0 0-20 0v7Zm10 7h8m-4-31V5'),
  E:line('M12 15h24v18H12Zm0 0 12 11 12-11'),
  TILE:line('M5 16 24 7l19 9-19 10Zm0 0v12l19 11 19-11V16M24 26v13'),
  STEP:line('M8 8l22 16L8 40Zm28 0v32'),
  EYE:line('M4 24q20-26 40 0-20 26-40 0Zm20-6a6 6 0 1 0 0 12 6 6 0 0 0 0-12'),
  LOCK:line('M11 22h26v20H11Zm5 0v-7a8 8 0 0 1 16 0v7m-8 8v4'),
  solo:line('M16 29q8-5 16 0l3 11H13Zm8-22a7 7 0 1 0 0 14 7 7 0 0 0 0-14'),
  family:line('M4 39v-5a8 8 0 0 1 8-8h4m28 13v-5a8 8 0 0 0-8-8h-4M17 40v-6a7 7 0 0 1 14 0v6Zm7-22a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM13 9a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm22 0a5 5 0 1 0 0 10 5 5 0 0 0 0-10'),
  demo:line('M8 7h32v28H8Zm11 7 12 7-12 7Zm5 21v7m-9 0h18'),
  ZOOM:line('M30 30l12 12M34 20a14 14 0 1 1-28 0 14 14 0 0 1 28 0ZM14 20h12m-6-6v12'),
  STAR:line('m24 4 6 13 14 2-10 10 2 14-12-7-12 7 2-14L4 19l14-2Z')
});
// owner 2026-12-09: game pictures are clay 3D (GPT art, design/npc-coder/clay-icons.png), not flat vectors
const clay = name => `<img class="clayIcon" src="img/ui/clay/${name}.webp" alt="" draggable="false">`;
const goalPictures = {
  carrot: clay('carrot'),
  stone: svg('<path fill="#878075" d="M7 36 6 16q1-8 9-9l18 1q8 1 9 9l-1 20q-2 6-10 6l-17-1Z"/><path fill="#82a34a" d="M20 10q1-6 6-3 2-8 8-4l5 7-10 4Z"/><path d="m12 23 6-3m15 14 3-5" stroke="#b5ac9d" stroke-width="2" stroke-linecap="round"/>'),
  gap: svg('<rect x="5" y="5" width="38" height="38" rx="8" fill="#d5ede8" stroke="#24877c" stroke-width="4" stroke-dasharray="7 4"/>'),
  plate: svg('<path fill="#815737" d="m4 27 20-10 20 10v9L24 45 4 36Z"/><path fill="#79af56" d="m4 27 20-10 20 10-20 10Z"/>'),
  gate: svg('<path d="M10 42V8h28v34M18 11v29m12-29v29M8 27h32" stroke="#986238" stroke-width="5" stroke-linecap="round" fill="none"/>')
};
function goalStory(level){
  const robot = owner => `<img src="${portraitPath(owner,owner === 'rabbit' ? 2 : 1)}" alt="">`;
  const route = (from,to) => from + line('M8 24h30M27 13l11 11-11 11') + to;
  const cells = level.grid.join('');
  if (cells.includes('~') && cells.includes('S')) return route(goalPictures.stone,goalPictures.gap);
  if (cells.includes('P') && cells.includes('D')) return route(goalPictures.plate,goalPictures.gate);
  if (cells.includes('B')) return route(ICONS.S,robot('turtle'));
  return route(robot('rabbit'),goalPictures.carrot);
}

const names = {rabbit:['โรโบบิท','Robobit'],turtle:['เทอร์บอท','TurBot']};
const labels = {
  F:['เดินหน้า','Forward'], L:['เลี้ยวซ้าย','Turn left'], R:['เลี้ยวขวา','Turn right'],
  WAIT:['รอ','Wait'], HOP:['กระโดด','Hop'], PUSH:['ดัน','Push'], loop:['ทำซ้ำ','Repeat'],
  if:['ถ้ามีสิ่งกีดขวาง','If blocked'], ifElse:['ถ้า… มิฉะนั้น…','If / else'],
  S:['ส่งสัญญาณ','Send'], E:['รับสัญญาณ','Receive'],
  RUN:['เริ่ม','Run'], STEP:['ทีละจังหวะ','Step'], RESET:['เริ่มใหม่','Reset'],
  EYE:['ทาย','Predict'], solo:['เล่นคนเดียว','Solo'], family:['เล่นกับครอบครัว','Family'],
  ready:['พร้อม','Ready'], locked:['คิวล็อก','Locked queue'], remove:['เอาออก','Remove'],
  replace:['เลือกเปลี่ยน','Select to replace'], add:['เพิ่มตรงนี้','Add here'],
  body:['คำสั่งด้านใน','Body'], then:['ถ้าจริง','Then'], else:['มิฉะนั้น','Else'],
  ZOOM:['ซูมกระดาน','Zoom board'],
  demo:['ดูตัวอย่าง','Demo'], goal:['ถึงเป้าหมาย','Goal'], prediction:['ทายถูก','Prediction'], par:['ใช้ไทล์ตามงบ','Par']
};
const owners = Object.keys(names);
const local = pair => pair[i18n.lang === 'en' ? 1 : 0];
const label = key => labels[key].join(' / ');
const keyFor = (owner,at) => owner+JSON.stringify(at);
const kind = tile => typeof tile === 'string' ? tile : tile.loop !== undefined ? 'loop' : tile.ifElse ? 'ifElse' : 'if';
const commandColor = {
  F:'move', L:'turn', R:'turn',
  HOP:'action', PUSH:'action', PLACE:'action', DIG:'action', PLATE:'action',
  WAIT:'control', loop:'control', if:'control', ifElse:'control', S:'control', E:'control'
};
const shape = {loop:'LOOP',if:'IF',ifElse:'IF'};
const newTile = (offer,n) => ({loop:{loop:n,body:[]},if:{if:'block',body:[]},
  ifElse:{ifElse:'block',then:[],else:[]}}[offer] ?? offer);
export const facePath = (robot,mood) => `img/npc/robots/${robot === 'rabbit' ? 'robobit' : 'turbot'}-face-${mood}.webp`;
export const portraitPath = (robot,pose) => `img/npc/robots/${robot === 'rabbit' ? 'robobit' : 'turbot'}-${pose}.webp`;

export function createCodePanel(options){
  const {band,onChange,onSelect,onMode,onReady,onPredict,onRun,onStep,onReset,onNext,onDemo} = options;
  const root = document.createElement('div');
  root.id = 'cdWrap';
  document.body.append(root);
  const rails = {}, active = {}, done = {rabbit:new Set(),turtle:new Set()}, marks = new Map();
  let speechTimer;
  let level, programs, cursors, selected, replacement, pendingInsert, drag, locked = false;
  let dialogue = null;
  let controls = {mode:'solo',ready:{},predicting:false};
  const limit = () => Math.min(options.maxLoop?.() ?? CODE.maxLoop, level.repeatMax ?? Infinity);
  const button = (text, aria, action) => {
    const el = document.createElement('button');
    el.type = 'button'; el.textContent = text; el.setAttribute('aria-label',aria);
    if (action) el.onclick = action;
    return el;
  };
  const icon = (cmd,action) => {
    const b = button('',label(cmd),action);
    b.className = 'cdIcon';
    if (commandColor[cmd]) b.dataset.color = commandColor[cmd];
    b.innerHTML = ICONS[shape[cmd] ?? cmd];
    b.title = local(labels[cmd]);
    return b;
  };
  const fixed = (owner,at) => level.lockedRails?.[owner] !== undefined ||
    (level.lockedTiles?.[owner] ?? []).some(lock => lock.at.every((p,i) => p === at[i]));
  const focus = (owner,at) => {
    selected = owner; cursors[owner] = at; replacement = null; pendingInsert = null;
    onSelect?.(owner); render();
  };
  function commit(owner,program,cursor,sound){
    const next = {...programs,[owner]:program};
    if (!validateDuo(next,level,limit(),{draft:true}).ok) return;
    programs = next; cursors[owner] = cursor; replacement = null; pendingInsert = null;
    selected = owner; onSelect?.(owner);
    sound?.(); onChange?.(owner); render();
  }
  function add(owner,offer,container){
    if (locked || fixed(owner,container) || !level.tiles[owner].includes(offer)) return;
    const tile = newTile(offer,Math.min(limit(),2));
    const place = () => options.audio.tap(commandColor[offer],offer,true);
    if (replacement?.owner === owner){
      const at = replacement.at, p = structuredClone(programs[owner]);
      listAt(p,at.slice(0,-1))[at.at(-1)] = tile;
      commit(owner,p,container,place);
      return;
    }
    if (pendingInsert?.owner === owner){
      if (countCmds(programs[owner]) >= level.slots[owner]) return;
      const p = structuredClone(programs[owner]);
      p.splice(pendingInsert.index,0,tile);
      commit(owner,p,[],place);
      return;
    }
    const result = appendCmd({program:programs[owner],cursor:container},tile,level.slots[owner]);
    if (!result.full) commit(owner,result.program,result.cursor,place);
    else options.audio.tap(commandColor[offer],offer,false);
  }
  function drop(owner,container,payload){
    if (locked || fixed(owner,container) || payload?.owner !== owner) return;
    if (payload.offer){ add(owner,payload.offer,container); return; }
    if (fixed(owner,payload.at) || payload.at.every((p,i) => p === container[i])) return;
    const source = payload.at;
    const target = [...container];
    const sameList = source.slice(0,-1).every((p,i) => p === target[i]);
    if (sameList && target[source.length-1] > source.at(-1)) target[source.length-1]--;
    const tile = listAt(programs[owner],source.slice(0,-1))[source.at(-1)];
    const result = removeAt({program:programs[owner],cursor:[]},source);
    const list = listAt(result.program,target);
    if (!list) return;
    list.push(tile);
    commit(owner,result.program,target,() => options.audio.tap(commandColor[kind(tile)],kind(tile),true));
  }
  function dropTarget(el,owner,container){
    el.dataset.dropOwner = owner;
    el.dataset.dropContainer = JSON.stringify(container);
    el.ondragover = e => { if (drag?.owner === owner && !locked) e.preventDefault(); };
    el.ondrop = e => {
      e.preventDefault();
      e.stopPropagation();
      drop(owner,container,drag);
    };
  }
  function draggable(el,data){
    if (band === 'a' || locked || el.disabled) return;
    el.draggable = true;
    el.ondragstart = e => { drag = data; e.dataTransfer.setData('text/plain',data.offer ?? JSON.stringify(data.at)); };
    el.ondragend = () => { drag = null; };
    let touchId = null, suppressClick = false;
    el.onpointerdown = e => {
      suppressClick = false;
      if (e.pointerType !== 'touch') return;
      touchId = e.pointerId;
      el.setPointerCapture(touchId);
    };
    el.onpointercancel = () => { touchId = null; };
    el.onpointerup = e => {
      if (e.pointerId !== touchId) return;
      touchId = null;
      const hit = document.elementFromPoint(e.clientX,e.clientY);
      if (!hit || el.contains(hit)) return;
      suppressClick = true;
      e.stopPropagation();
      const target = hit.closest('[data-drop-owner]');
      if (target) drop(target.dataset.dropOwner,JSON.parse(target.dataset.dropContainer),data);
    };
    el.addEventListener('click',e => {
      if (suppressClick && e.detail){ e.preventDefault(); e.stopImmediatePropagation(); }
    },{capture:true});
  }

  function queue(owner,program,container){
    const el = document.createElement('div');
    el.className = 'cdItems';
    program.forEach((tile,i) => {
      const at = [...container,i], id = kind(tile);
      if (container.length === 0 && pendingInsert?.owner === owner && pendingInsert.index === i){
        const gap = button('+',label('add'),() => { selected = owner; });
        gap.className = 'cdGap';
        gap.disabled = locked;
        el.append(gap);
      }
      const takeOut = () => {
        if (locked || fixed(owner,at)) return;
        const out = removeAt({program:programs[owner],cursor:cursors[owner]},at);
        commit(owner,out.program,out.cursor,() => options.audio.remove());
      };
      const b = icon(id,() => {
        if (locked || fixed(owner,at)) return;
        if (band === 'a'){
          selected = owner;
          replacement = {owner,at}; pendingInsert = null;
          options.audio.tap(commandColor[id],id,false);
          render();
        } else takeOut();
      });
      b.classList.add('cdTile');
      Object.assign(b.dataset,{robot:owner,at:JSON.stringify(at),cmd:id});
      const fixedTile = fixed(owner,at);
      b.disabled = locked || fixedTile;
      if (fixedTile && !fixed(owner,[])){
        const lock = document.createElement('span');
        lock.className = 'cdLock cdTileLock';
        lock.innerHTML = ICONS.LOCK;
        b.append(lock);
        b.setAttribute('aria-label',label(id)+' · '+label('locked'));
      }
      if (!b.disabled){
        b.setAttribute('aria-label',label(id)+' · '+label(band === 'a' ? 'replace' : 'remove'));
        b.onkeydown = e => { if (e.key === 'Delete' || e.key === 'Backspace'){ e.preventDefault(); takeOut(); } };
      }
      if (replacement?.owner === owner && keyFor(owner,replacement.at) === keyFor(owner,at)) b.classList.add('target');
      if (active[owner] === keyFor(owner,at)) b.classList.add('on');
      if (done[owner].has(JSON.stringify(at))) b.classList.add('done');
      const mark = marks.get(keyFor(owner,at)); if (mark) b.classList.add(mark);
      draggable(b,{owner,at});
      if (typeof tile === 'string'){ el.append(b); return; }
      const group = document.createElement('div'); group.className = 'cdGroup'; group.append(b);
      if (id === 'loop'){
        const n = button('×'+tile.loop,label('loop')+' '+tile.loop,() => {
          const out = setLoopCount({program:programs[owner],cursor:cursors[owner]},at,tile.loop%limit()+1,limit());
          commit(owner,out.program,out.cursor);
        });
        group.classList.add('cdRepeat');
        n.className = 'cdRepeatCount'; n.disabled = b.disabled; group.append(n);
      }
      for (const arm of id === 'ifElse' ? ['then','else'] : ['body']){
        const part = document.createElement('div'); part.className = 'cdArm';
        const path = [...at,arm];
        const slot = button(local(labels[arm]),label(arm),() => focus(owner,path));
        slot.dataset.container = JSON.stringify(path);
        slot.disabled = b.disabled;
        if (keyFor(owner,cursors[owner]) === keyFor(owner,path)) slot.classList.add('target');
        dropTarget(slot,owner,path);
        part.append(slot,queue(owner,tile[arm],path)); group.append(part);
      }
      el.append(group);
    });
    return el;
  }
  function paintTrace(owner){
    for (const tile of rails[owner].querySelectorAll('.cdTile')){
      const key = owner+tile.dataset.at;
      tile.classList.toggle('on',active[owner] === key);
      tile.classList.toggle('done',done[owner].has(tile.dataset.at));
      if (active[owner] === key){
        const viewport = rails[owner].querySelector('.cdQueue');
        const tileBox = tile.getBoundingClientRect(), box = viewport.getBoundingClientRect();
        if (tileBox.bottom > box.bottom - 5) viewport.scrollTop += tileBox.bottom - box.bottom + 5;
        if (tileBox.top < box.top + 5) viewport.scrollTop -= box.top + 5 - tileBox.top;
      }
      for (const cls of ['bad','branch-yes','branch-no']) tile.classList.toggle(cls,marks.get(key) === cls);
    }
  }
  function render(){
    if (!level) return;
    for (const owner of owners){
      const rail = rails[owner];
      rail.classList.toggle('selected',selected === owner);
      const fullLock = fixed(owner,[]);
      const header = document.createElement('header');
      const portrait = button('',names[owner].join(' / ')+(fullLock ? ' · '+label('locked') : ''),() => focus(owner,cursors[owner]));
      portrait.className = 'cdPortrait'; portrait.dataset.select = owner;
      portrait.setAttribute('aria-pressed',String(selected === owner));
      const img = document.createElement('img'); img.src = portraitPath(owner,owner === 'rabbit' ? 2 : 1); img.alt = '';
      const picture = document.createElement('span'); picture.className = 'cdPortraitPicture'; picture.append(img);
      const name = document.createElement('span'); name.textContent = local(names[owner]); portrait.append(picture,name);
      header.append(portrait);
      if (fullLock){
        const lock = document.createElement('span');
        lock.className = 'cdLock'; lock.title = local(labels.locked);
        lock.setAttribute('aria-hidden','true');
        lock.innerHTML = ICONS.LOCK;
        picture.append(lock);
      }
      if (controls.mode === 'family' && !fullLock){
        const b = button(local(labels.ready),names[owner].join(' / ')+' · '+label('ready'),
          () => onReady?.(owner,!controls.ready[owner]));
        b.setAttribute('aria-pressed',String(!!controls.ready[owner])); b.dataset.ready = owner; b.disabled = locked;
        header.append(b);
      }
      const strip = document.createElement('div'); strip.className = 'cdQueue';
      const items = queue(owner,programs[owner],[]);
      strip.append(items);
      if (!fullLock){
        const count = countCmds(programs[owner])+'/'+level.slots[owner];
        const slot = button('',label('add')+' · '+count,() => focus(owner,[]));
        slot.className = 'cdSlotCount';
        slot.innerHTML = ICONS.TILE;
        slot.append(count);
        slot.disabled = locked; slot.dataset.container = '[]'; dropTarget(slot,owner,[]); items.append(slot);
      }
      const empty = document.createElement('div'); empty.className = 'cdItems';
      empty.setAttribute('aria-hidden','true');
      const remaining = fullLock ? Number(!programs[owner].length) : level.slots[owner] - countCmds(programs[owner]);
      for (let i = 0; i < remaining; i++){
        const stone = document.createElement('span'); stone.className = 'cdEmpty';
        empty.append(stone);
      }
      strip.append(empty);
      dropTarget(strip,owner,[]);
      const offerBox = document.createElement('div'); offerBox.className = 'cdOffers';
      offerBox.dataset.owner = owner; offerBox.hidden = !level.tiles[owner].length;
      for (const cmd of level.tiles[owner]){
        const b = icon(cmd,() => add(owner,cmd,cursors[owner]));
        b.dataset.offer = cmd; b.disabled = locked; draggable(b,{owner,offer:cmd}); offerBox.append(b);
      }
      const oldScroll = rail.querySelector('.cdQueue')?.scrollTop ?? 0;
      rail.replaceChildren(header,strip);
      if (owner === dialogue?.dataset.owner) header.after(dialogue);
      offerTrays[owner].replaceWith(offerBox); offerTrays[owner] = offerBox;
      strip.scrollTop = oldScroll;
    }
    mode.innerHTML = ICONS[controls.mode];
    mode.title = local(labels[controls.mode]);
    mode.setAttribute('aria-label',label(controls.mode));
    mode.disabled = locked;
    predict.disabled = locked;
    predict.setAttribute('aria-pressed',String(controls.predicting));
    demo.hidden = !['a1','a3','b3','c5'].includes(level.id);
    demo.disabled = locked;
    zoom.disabled = locked || !!controls.result;
    run.disabled = !controls.canRun;
    step.disabled = !controls.canStep;
  }
  for (const owner of owners){
    const rail = document.createElement('section');
    rail.className = 'cdRail'; rail.dataset.owner = owner; rail.setAttribute('aria-label',names[owner].join(' / '));
    rails[owner] = rail; root.append(rail);
  }
  const status = document.createElement('div'); status.className = 'cdStatus'; status.setAttribute('role','status');
  const heading = document.createElement('div'); heading.className = 'cdHeading';
  const goal = document.createElement('div'); goal.className = 'cdGoal';
  const story = document.createElement('div'); story.className = 'cdStory'; story.setAttribute('aria-hidden','true');
  const title = document.createElement('div'); title.className = 'cdTitle';
  goal.append(story,title); heading.append(goal,status); root.append(heading);
  const controlsRow = document.createElement('div'); controlsRow.className = 'cdControls';
  const palette = document.createElement('div'); palette.className = 'cdPalette';
  const offerTrays = Object.fromEntries(owners.map(owner => [owner,palette.appendChild(document.createElement('div'))]));
  const run = icon('RUN',onRun); run.id = 'cdRun';
  const step = icon('STEP',onStep); step.id = 'cdStep';
  const reset = icon('RESET',onReset); reset.id = 'cdReset';
  const predict = icon('EYE',() => onPredict?.(!controls.predicting)); predict.id = 'cdPredict';
  const mode = icon('solo',() => onMode?.(controls.mode === 'solo' ? 'family' : 'solo')); mode.id = 'cdMode';
  const demo = icon('demo',onDemo); demo.id = 'cdDemo';
  const stars = document.createElement('div'); stars.className = 'cdStars'; stars.hidden = false;
  stars.setAttribute('role','status');
  const top = document.createElement('div'); top.className = 'cdTop';
  const originalGear = document.getElementById('gear');
  const gear = document.createElement('button'); gear.type = 'button'; gear.className = 'cdIcon cdGem cdGear';
  gear.innerHTML = originalGear.innerHTML;
  gear.onclick = () => originalGear.click();
  const zoom = icon('ZOOM',options.onZoom);
  zoom.classList.add('cdGem','cdZoom');
  top.append(zoom,stars,gear); heading.prepend(top);
  for (const button of [mode,demo,step,reset,run,predict]) button.classList.add('cdGem');
  controlsRow.append(palette,mode,demo,step,reset,run,predict); root.append(controlsRow);
  const celebration = button('', '', () => options.onSkip?.());
  celebration.className = 'cdCelebration'; celebration.hidden = true;
  celebration.innerHTML = goalPictures.carrot;
  root.append(celebration);
  let pop = null, popTimer = 0;
  const clearPop = () => { clearTimeout(popTimer); pop?.remove(); pop = null; };
  const result = createResultCard(document.body);
  const sizeObserver = new ResizeObserver(() => options.onLayout?.());
  sizeObserver.observe(heading);
  sizeObserver.observe(controlsRow);
  for (const rail of Object.values(rails)) sizeObserver.observe(rail);

  return {
    setLevel(l){
      level = l; marks.clear();
      root.classList.toggle('compact',band !== 'c' && Math.max(...Object.values(l.slots)) <= 6);
      story.innerHTML = `<span class="cdLevelNumber">${Number(l.id.slice(1))}</span>` + goalStory(l);
      this.localizeGoal();
      programs = Object.fromEntries(owners.map(owner => {
        active[owner] = null;
        const p = structuredClone(l.lockedRails?.[owner] ?? l.starter?.[owner] ?? []);
        for (const {at,cmd} of l.lockedTiles?.[owner] ?? []) listAt(p,at.slice(0,-1))[at.at(-1)] = structuredClone(cmd);
        return [owner,p];
      }));
      selected = owners.find(owner => !fixed(owner,[])) ?? owners[0];
      cursors = Object.fromEntries(owners.map(owner => [owner,level.id === 'b5' ? [0,'body'] : []]));
      replacement = null;
      pendingInsert = l.starterInsert?.[selected] !== undefined ? {owner:selected,index:l.starterInsert[selected]} : null;
      render();
    },
    getPrograms: () => structuredClone(programs),
    trace(owner,previous,at,branches,reset = false){
      done[owner] = reset ? new Set() : railTrace(done[owner],previous,at,branches);
      active[owner] = at ? keyFor(owner,at) : null;
      paintTrace(owner);
    },
    mark(owner,at,cls){
      if (!at){ for (const k of marks.keys()) if (k.startsWith(owner)) marks.delete(k); }
      else if (cls) marks.set(keyFor(owner,at),cls);
      else marks.delete(keyFor(owner,at));
      paintTrace(owner);
    },
    lock(on){ locked = on; render(); },
    setControls(value){ controls = {...controls,...value}; render(); },
    localizeGoal(){
      title.textContent = level.goalText[i18n.lang] ?? level.goalText.th;
      gear.setAttribute('aria-label',local(['ตั้งค่า','Settings']));
    },
    setStatus(text){
      if (text === title.textContent) text = '';
      status.textContent = text;
      status.hidden = !text;
    },
    setStars(awards){
      stars.replaceChildren();
      stars.removeAttribute('aria-label');
      const known = typeof awards !== 'number';
      if (!known) stars.setAttribute('aria-label',awards+' / 3');
      for (const [index,key] of ['goal','par','prediction'].entries()){
        const earned = known ? !!awards?.[key] : index < awards;
        const star = document.createElement('span');
        star.innerHTML = clay(earned ? 'star-on' : 'star-off');
        star.classList.toggle('earned',earned);
        if (known){
          star.setAttribute('role','img');
          star.setAttribute('aria-label',label(key)+': '+(earned ? '1' : '0'));
          star.title = local(labels[key]);
        }
        stars.append(star);
      }
    },
    showDialogue(line,emotion = 'greet',quiet = false){
      clearTimeout(speechTimer);
      options.audio.clearVoice();
      dialogue?.remove();
      dialogue = null;
      if (!line) return;
      const {robot,pose} = line.speaker;
      const full = line.text[i18n.lang] ?? line.text.th;
      dialogue = document.createElement('div');
      dialogue.className = 'cdDialogue';
      dialogue.dataset.owner = robot;
      const img = document.createElement('img');
      img.src = portraitPath(robot,pose);
      img.alt = '';
      const text = button('',local(names[robot])+'. '+full,() => {
        clearTimeout(speechTimer);
        text.textContent = full;
      });
      dialogue.append(img,text);
      rails[robot].querySelector('header').after(dialogue);
      const spoke = i18n.lang === 'th' && options.audio.say?.(robot,line.text.th);   /* recorded Thai line (owner 2026-12-18); English keeps the chirps */
      if (!quiet && !spoke) options.audio.voice(robot,emotion);
      if (matchMedia('(prefers-reduced-motion: reduce)').matches){ text.textContent = full; return; }
      const graphemes = Array.from(new Intl.Segmenter(i18n.lang).segment(full),part => part.segment);
      let index = 0;
      const type = () => {
        text.textContent += graphemes[index++];
        if (!quiet && !spoke && index%5 === 1) options.audio.blip(robot,index);
        if (index < graphemes.length) speechTimer = setTimeout(type,26);
      };
      type();
    },
    setZoom(on){ zoom.setAttribute('aria-pressed',String(on)); },
    celebrate(x,y){
      celebration.style.setProperty('--carrot-x',x+'px');
      celebration.style.setProperty('--carrot-y',y+'px');
      celebration.setAttribute('aria-label',local(['ดูผลภารกิจ','Show result']));
      celebration.hidden = false;
    },
    // owner 2026-12-09: the 7-face sheets (design/npc-coder/faces-*-v2.png) pop up beside the board at level start and on a win
    popFace(robots,mood,hold = 0){
      clearPop();
      pop = document.createElement('div');
      pop.className = 'cdPop'; pop.dataset.mood = mood;
      pop.setAttribute('aria-hidden','true');
      for (const robot of robots){
        const img = document.createElement('img');
        img.src = facePath(robot,mood); img.alt = ''; img.dataset.owner = robot;
        // stay in the free corner under this robot's rail (graphics QC: no overlaps)
        img.style.maxHeight = Math.max(72,innerHeight-rails[robot].getBoundingClientRect().bottom-4)+'px';
        pop.append(img);
      }
      root.append(pop);
      if (!hold) return;
      // count the hold from the first painted frame, not from creation: the room's first load stalls the main thread
      const mine = pop;
      Promise.all([...pop.querySelectorAll('img')].map(img => img.decode().catch(() => {})))
        .then(() => requestAnimationFrame(() => requestAnimationFrame(() => {
          if (pop !== mine) return;
          popTimer = setTimeout(() => {
            pop?.classList.add('leaving');
            popTimer = setTimeout(clearPop,320);
          },hold);
        })));
    },
    clearPop,
    clearResult(){
      clearPop();
      celebration.hidden = true;
      result.close();
    },
    showResult(awards,hasNext,budget,animate){
      this.clearResult();
      const carrot = goalPictures.carrot;
      const back = {label:local(['กลับเกาะ','Back to island']),run:options.onBack};
      result.show({
        lang:i18n.lang,
        title:local(['เก็บเสบียงให้เกาะแล้ว!','Supplies saved for the island!']),
        stars:[
          {earned:awards.goal,label:local(['ผ่านภารกิจ','Finished'])},
          {earned:awards.par,label:local(['ไม่เกิน '+budget+' คำสั่ง','Within '+budget+' commands'])},
          {earned:awards.prediction,label:local(['ทายถูกก่อนเริ่ม','Correct prediction'])}
        ],
        reward:{label:local(['แครอท +1','Carrot +1']),icon:carrot},
        primary:hasNext ? {label:local(['ด่านถัดไป','Next level']),run:onNext} : back,
        back:hasNext ? back : null,
        extra:[{label:local(['เล่นอีกครั้ง','Replay']),run:onReset}],
        animate,
        onStar:index => options.audio.star(index)
      });
    },
    layout(width){
      if (root.classList.contains('compact')) width = Math.max(width,innerWidth*.64);
      root.style.setProperty('--board-width',width+'px');
      const status = heading.getBoundingClientRect();
      return {controls:controlsRow.getBoundingClientRect(),status,
        left:rails.rabbit.getBoundingClientRect().right,right:rails.turtle.getBoundingClientRect().left,
        gap:parseFloat(getComputedStyle(root).columnGap)};
    },
    destroy(){ result.destroy(); clearTimeout(speechTimer); sizeObserver.disconnect(); root.remove(); }
  };
}
