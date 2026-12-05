import { CODE, appendCmd, countCmds, listAt, removeAt, setLoopCount } from './code-logic.js';
import { validateDuo } from './duo-logic.js';
import { i18n } from '../../core/i18n.js';

const INK = '#4a2a0e';
const svg = (inner, w = 48) => `<svg class="ic" viewBox="0 0 48 48" width="${w}" height="${w}" aria-hidden="true" focusable="false">${inner}</svg>`;
const arrowTurn = flip => `<g${flip ? ' transform="translate(48 0) scale(-1 1)"' : ''}><path d="M35 43V27q0-9-9-9H19" fill="none" stroke="${INK}" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/><path d="M35 43V27q0-9-9-9H19" fill="none" stroke="#5db7e8" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><path d="M21 5 4 18l17 13Z" fill="#5db7e8" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/></g>`;
export const ICONS = {
  F: svg(`<path d="M24 4 42 25H30v19H18V25H6Z" fill="#f2b62c" stroke="${INK}" stroke-width="3.6" stroke-linejoin="round"/><path d="M24 11 33 22" stroke="#fff3c2" stroke-width="3" stroke-linecap="round" fill="none"/>`),
  L: svg(arrowTurn(false)), R: svg(arrowTurn(true)),
  LOOP: svg(`<path d="M38 26A14 14 0 1 1 28 12" fill="none" stroke="${INK}" stroke-width="12" stroke-linecap="round"/><path d="M38 26A14 14 0 1 1 28 12" fill="none" stroke="#b894f0" stroke-width="6" stroke-linecap="round"/><path d="M25 1 40 12 25 23Z" fill="#b894f0" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>`),
  IF: svg(`<rect x="8" y="26" width="32" height="19" rx="3" fill="#9aa3ab" stroke="${INK}" stroke-width="3.4"/><path d="M8 35.5h32M20 26v9.5M30 35.5V45" stroke="${INK}" stroke-width="2.6" fill="none"/><text x="24" y="21" text-anchor="middle" font-family="Baloo 2,Prompt,sans-serif" font-weight="800" font-size="25" fill="#2f8f4e" stroke="${INK}" stroke-width="1.6" paint-order="stroke">?</text>`),
  RUN: svg(`<path d="M13 6 42 24 13 42Z" fill="#3fae5a" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/><path d="M17 14 30 22" stroke="#bff0c8" stroke-width="3" stroke-linecap="round" fill="none"/>`),
  RESET: svg(`<path d="M12 24A13 13 0 1 0 17 13" fill="none" stroke="${INK}" stroke-width="11" stroke-linecap="round"/><path d="M12 24A13 13 0 1 0 17 13" fill="none" stroke="#f2b62c" stroke-width="5.5" stroke-linecap="round"/><path d="M3 4 17 3 14 19Z" fill="#f2b62c" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`)
};

const line = d => svg(`<path d="${d}" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`);
Object.assign(ICONS, {
  WAIT:line('M24 6a18 18 0 1 0 0 36 18 18 0 0 0 0-36m0 7v12l8 4'),
  HOP:line('M5 38Q22 3 40 29m-12-2 12 2 1-12M19 40h11'),
  PUSH:line('M4 23h18m-7-7 7 7-7 7m12-18h15v24H27Z'),
  S:line('M10 33h28l-4-7v-7a10 10 0 0 0-20 0v7Zm10 7h8m-4-31V5'),
  E:line('M12 15h24v18H12Zm0 0 12 11 12-11'),
  STEP:line('M8 8l22 16L8 40Zm28 0v32'),
  EYE:line('M4 24q20-26 40 0-20 26-40 0Zm20-6a6 6 0 1 0 0 12 6 6 0 0 0 0-12'),
  STAR:line('m24 4 6 13 14 2-10 10 2 14-12-7-12 7 2-14L4 19l14-2Z')
});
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
  next:['ด่านต่อไป','Next'], demo:['ดูตัวอย่าง','Demo'], goal:['ถึงเป้าหมาย','Goal'], prediction:['ทายถูก','Prediction'], par:['ใช้ไทล์ตามงบ','Par']
};
const owners = Object.keys(names);
const local = pair => pair[i18n.lang === 'en' ? 1 : 0];
const label = key => labels[key].join(' / ');
const keyFor = (owner,at) => owner+JSON.stringify(at);
const kind = tile => typeof tile === 'string' ? tile : tile.loop !== undefined ? 'loop' : tile.ifElse ? 'ifElse' : 'if';
const shape = {loop:'LOOP',if:'IF',ifElse:'IF'};
const newTile = (offer,n) => ({loop:{loop:n,body:[]},if:{if:'block',body:[]},
  ifElse:{ifElse:'block',then:[],else:[]}}[offer] ?? offer);
export const portraitPath = (robot,pose) => `img/npc/robots/${robot === 'rabbit' ? 'robobit' : 'turbot'}-${pose}.webp`;

const CSS = `
#cdWrap{position:fixed;inset:0;z-index:8;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,var(--board-width,55%)) minmax(0,1fr);grid-template-rows:minmax(0,1fr) auto;gap:.4rem;padding:.4rem;pointer-events:none;color:#3b2a1a;font:700 1rem/1.15 "Baloo 2",Prompt,sans-serif}
#cdWrap [hidden]{display:none}
.cdRail,.cdControls,.cdStatus,.cdDialogue{pointer-events:auto;background:#fff3df;border:.2rem solid #8b633c;border-radius:1rem;box-shadow:inset 0 .15rem #fffaf0,0 .25rem #51341d}
.cdRail{display:flex;flex-direction:column;gap:.35rem;min-height:0;padding:.35rem;align-self:stretch}
.cdRail[data-owner=rabbit]{grid-column:1;--rail-accent:#357cc2;background:#edf5fa}
.cdRail[data-owner=turtle]{grid-column:3;--rail-accent:#51834c;background:#f0f6e7}
.cdRail.selected{border-color:var(--rail-accent)}
.cdRail header{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:.25rem}
#cdWrap button{cursor:pointer;border:.13rem solid #9b7548;border-radius:.55rem;background:#fff8e6;color:inherit;font:inherit;padding:.3rem;touch-action:manipulation}
#cdWrap button:focus-visible{outline:.2rem solid #1569a4;outline-offset:.1rem}
#cdWrap button:disabled{cursor:default}
#cdWrap button[aria-pressed=true],#cdWrap button.target{background:#d9edfa;border-color:#357cc2}
.cdPortrait img{height:2.5rem;vertical-align:middle}
.cdPortrait span{display:inline-block;vertical-align:middle}
.cdQueue{overflow:auto;min-height:0;flex:1;background:#ead6b9;border-radius:.55rem;padding:.3rem}
.cdItems,.cdOffers{display:flex;gap:.25rem;flex-wrap:wrap;align-items:flex-start}
.cdItems .cdGroup{background:#f4e8fa;border:.12rem solid #946bae;border-radius:.5rem;padding:.2rem;max-width:100%}
.cdArm{padding:.25rem;border-left:.15rem solid #946bae}
#cdWrap .cdIcon{display:inline-grid;place-items:center;min-width:2.5rem;min-height:2.5rem;padding:.1rem}
.cdIcon[draggable=true]{touch-action:none}
.cdIcon svg{display:block;width:1.65rem;height:1.65rem;pointer-events:none}
#cdWrap .cdGap{border-style:dashed;min-width:2.5rem;min-height:2.5rem}
#cdWrap .cdTile:disabled{background:#e7ddcb}
#cdWrap .cdTile.on{outline:.2rem solid #317ebb;background:#d8edff}
#cdWrap .cdTile.bad{outline:.2rem solid #bd3830;background:#ffb8a7}
#cdWrap .cdTile.branch-yes{border-color:#51834c}
#cdWrap .cdTile.branch-no{border-color:#ae6248}
.cdControls{grid-column:1/-1;display:flex;justify-content:center;align-items:center;flex-wrap:wrap;gap:.35rem;padding:.3rem}
.cdControls button:disabled{opacity:.5}
.cdControls .cdIcon{display:inline-flex!important;gap:.25rem}
.cdDialogue{display:flex;align-items:center;gap:.25rem;padding:.25rem;background:#fffaf0}
.cdDialogue img{height:2.1rem;vertical-align:middle}
.cdDialogue [data-speaker] img{height:3rem}
.cdDialogue p{margin:0;font-size:.8rem;overflow-wrap:anywhere}
.cdStars{display:flex;align-items:center;gap:.3rem}
.cdStars span{display:inline-flex;align-items:center;gap:.15rem;color:#805332;font-size:.8rem;opacity:.55}
.cdStars span.earned{opacity:1;color:#402c1d}
.cdStars .earned svg{fill:#f2b62c}
.cdStars .ic{width:1rem;height:1rem}
.cdStatus{grid-column:2;grid-row:1;align-self:start;justify-self:center;text-align:center;padding:.35rem .65rem;pointer-events:none}
@media (orientation:portrait){#cdWrap{visibility:hidden}body:has(#cdWrap) #rotate{display:flex}}
body:has(#cdWrap) :is(#pcard,#stars,#act,#bar,#joy,#coins,#hint,#minimap){visibility:hidden}
`;

export function createCodePanel(options){
  const {band,onChange,onSelect,onMode,onReady,onPredict,onRun,onStep,onReset,onNext,onDemo} = options;
  const root = document.createElement('div'), style = document.createElement('style');
  root.id = 'cdWrap';
  style.textContent = CSS;
  document.head.append(style);
  document.body.append(root);
  const rails = {}, active = {}, marks = new Map();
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
  const icon = (cmd,action,text) => {
    const b = button('',label(cmd),action);
    b.className = 'cdIcon';
    b.innerHTML = ICONS[shape[cmd] ?? cmd];
    if (text) b.append(local(labels[cmd]));
    return b;
  };
  const fixed = (owner,at) => level.lockedRails?.[owner] !== undefined ||
    (level.lockedTiles?.[owner] ?? []).some(lock => lock.at.every((p,i) => p === at[i]));
  const focus = (owner,at) => {
    selected = owner; cursors[owner] = at; replacement = null; pendingInsert = null;
    onSelect?.(owner); render();
  };
  function commit(owner,program,cursor){
    const next = {...programs,[owner]:program};
    if (!validateDuo(next,level,limit(),{draft:true}).ok) return;
    programs = next; cursors[owner] = cursor; replacement = null; pendingInsert = null;
    selected = owner; onSelect?.(owner);
    onChange?.(owner); render();
  }
  function add(owner,offer,container){
    if (locked || fixed(owner,container) || !level.tiles[owner].includes(offer)) return;
    const tile = newTile(offer,Math.min(limit(),2));
    if (replacement?.owner === owner){
      const at = replacement.at, p = structuredClone(programs[owner]);
      listAt(p,at.slice(0,-1))[at.at(-1)] = tile;
      commit(owner,p,container);
      return;
    }
    if (pendingInsert?.owner === owner){
      if (countCmds(programs[owner]) >= level.slots[owner]) return;
      const p = structuredClone(programs[owner]);
      p.splice(pendingInsert.index,0,tile);
      commit(owner,p,[]);
      return;
    }
    const result = appendCmd({program:programs[owner],cursor:container},tile,level.slots[owner]);
    if (!result.full) commit(owner,result.program,result.cursor);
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
    commit(owner,result.program,target);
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
        commit(owner,out.program,out.cursor);
      };
      const b = icon(id,() => {
        if (locked || fixed(owner,at)) return;
        if (band === 'a'){
          selected = owner;
          replacement = {owner,at}; pendingInsert = null;
          render();
        } else takeOut();
      });
      b.classList.add('cdTile');
      Object.assign(b.dataset,{robot:owner,at:JSON.stringify(at),cmd:id});
      b.disabled = locked || fixed(owner,at);
      if (!b.disabled){
        b.setAttribute('aria-label',label(id)+' · '+label(band === 'a' ? 'replace' : 'remove'));
        b.onkeydown = e => { if (e.key === 'Delete' || e.key === 'Backspace'){ e.preventDefault(); takeOut(); } };
      }
      if (replacement?.owner === owner && keyFor(owner,replacement.at) === keyFor(owner,at)) b.classList.add('target');
      if (active[owner] === keyFor(owner,at)) b.classList.add('on');
      const mark = marks.get(keyFor(owner,at)); if (mark) b.classList.add(mark);
      draggable(b,{owner,at});
      if (typeof tile === 'string'){ el.append(b); return; }
      const group = document.createElement('div'); group.className = 'cdGroup'; group.append(b);
      if (id === 'loop'){
        const n = button('×'+tile.loop,label('loop')+' '+tile.loop,() => {
          const out = setLoopCount({program:programs[owner],cursor:cursors[owner]},at,tile.loop%limit()+1,limit());
          commit(owner,out.program,out.cursor);
        });
        n.disabled = b.disabled; group.append(n);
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
      const portrait = button('',names[owner].join(' / '),() => focus(owner,cursors[owner]));
      portrait.className = 'cdPortrait'; portrait.dataset.select = owner;
      portrait.setAttribute('aria-pressed',String(selected === owner));
      const img = document.createElement('img'); img.src = portraitPath(owner,owner === 'rabbit' ? 2 : 1); img.alt = '';
      const name = document.createElement('span'); name.textContent = local(names[owner]); portrait.append(img,name);
      header.append(portrait);
      if (fullLock) header.append(local(labels.locked));
      if (controls.mode === 'family' && !fullLock){
        const b = button(local(labels.ready),names[owner].join(' / ')+' · '+label('ready'),
          () => onReady?.(owner,!controls.ready[owner]));
        b.setAttribute('aria-pressed',String(!!controls.ready[owner])); b.dataset.ready = owner; b.disabled = locked;
        header.append(b);
      }
      const strip = document.createElement('div'); strip.className = 'cdQueue';
      strip.append(queue(owner,programs[owner],[]));
      if (!fullLock){
        const slot = button(band === 'a' ? '+' : '+ '+countCmds(programs[owner])+'/'+level.slots[owner],label('add'),() => focus(owner,[]));
        slot.disabled = locked; slot.dataset.container = '[]'; dropTarget(slot,owner,[]); strip.append(slot);
      }
      dropTarget(strip,owner,[]);
      const offerBox = document.createElement('div'); offerBox.className = 'cdOffers';
      for (const cmd of level.tiles[owner]){
        const b = icon(cmd,() => add(owner,cmd,cursors[owner]));
        b.dataset.offer = cmd; b.disabled = locked; draggable(b,{owner,offer:cmd}); offerBox.append(b);
      }
      const oldScroll = rail.querySelector('.cdQueue')?.scrollTop ?? 0;
      rail.replaceChildren(header,strip,offerBox);
      if (owner === 'turtle' && dialogue) rail.prepend(dialogue);
      strip.scrollTop = oldScroll;
    }
    for (const [control,key] of [[run,'RUN'],[step,'STEP'],[reset,'RESET']]) control.lastChild.textContent = local(labels[key]);
    demo.textContent = local(labels.demo);
    next.textContent = local(labels.next);
    mode.textContent = local(labels[controls.mode]);
    mode.disabled = locked;
    predict.disabled = locked;
    predict.setAttribute('aria-pressed',String(controls.predicting));
    demo.hidden = !['a1','a3','b3','c5'].includes(level.id);
    demo.disabled = locked;
    run.disabled = !controls.canRun;
    step.disabled = !controls.canStep;
  }
  for (const owner of owners){
    const rail = document.createElement('section');
    rail.className = 'cdRail'; rail.dataset.owner = owner; rail.setAttribute('aria-label',names[owner].join(' / '));
    rails[owner] = rail; root.append(rail);
  }
  const status = document.createElement('div'); status.className = 'cdStatus'; status.setAttribute('role','status');
  root.append(status);
  const controlsRow = document.createElement('div'); controlsRow.className = 'cdControls';
  const run = icon('RUN',onRun,true); run.id = 'cdRun';
  const step = icon('STEP',onStep,true); step.id = 'cdStep';
  const reset = icon('RESET',onReset,true); reset.id = 'cdReset';
  const predict = icon('EYE',() => onPredict?.(!controls.predicting)); predict.id = 'cdPredict';
  const mode = button('',label('solo')+' · '+label('family'),() => onMode?.(controls.mode === 'solo' ? 'family' : 'solo')); mode.id = 'cdMode';
  const next = button(local(labels.next),label('next'),onNext); next.id = 'cdNext'; next.hidden = true;
  const demo = button(local(labels.demo),label('demo'),onDemo);
  const stars = document.createElement('div'); stars.className = 'cdStars'; stars.hidden = true;
  stars.setAttribute('role','status');
  controlsRow.append(mode,predict,run,step,reset,demo,next,stars); root.append(controlsRow);

  return {
    setLevel(l){
      level = l; marks.clear();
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
    setActive(owner,at){ active[owner] = at ? keyFor(owner,at) : null; paintTrace(owner); },
    mark(owner,at,cls){
      if (!at){ for (const k of marks.keys()) if (k.startsWith(owner)) marks.delete(k); }
      else if (cls) marks.set(keyFor(owner,at),cls);
      else marks.delete(keyFor(owner,at));
      paintTrace(owner);
    },
    lock(on){ locked = on; render(); },
    setControls(value){ controls = {...controls,...value}; render(); },
    setStatus(text){ status.textContent = text; status.hidden = !text; },
    setNext(on){ next.hidden = !on; },
    setStars(awards){
      stars.replaceChildren();
      stars.hidden = !awards;
      if (!awards) return;
      if (typeof awards === 'number'){
        const total = document.createElement('span');
        total.className = 'earned';
        total.innerHTML = ICONS.STAR;
        total.append(String(awards));
        stars.append(total);
        return;
      }
      for (const key of ['goal','prediction','par']){
        const star = document.createElement('span');
        star.innerHTML = ICONS.STAR;
        star.classList.toggle('earned',!!awards[key]);
        star.setAttribute('aria-label',label(key)+': '+(awards[key] ? '1' : '0'));
        star.append(local(labels[key]));
        stars.append(star);
      }
    },
    showDialogue(line){
      dialogue?.remove();
      dialogue = null;
      if (!line) return;
      dialogue = document.createElement('div');
      dialogue.className = 'cdDialogue';
      dialogue.setAttribute('role','status');
      for (const part of ['speaker','partner']){
        const {robot,pose} = line[part];
        const wrap = document.createElement('span'); wrap.dataset[part] = robot;
        const img = document.createElement('img');
        img.src = portraitPath(robot,pose);
        img.alt = part === 'speaker' ? local(names[robot]) : '';
        wrap.append(img); dialogue.append(wrap);
      }
      const text = document.createElement('p'); text.textContent = line.text[i18n.lang];
      dialogue.append(text);
      rails.turtle.prepend(dialogue);
    },
    layout(width){ if (width != null) root.style.setProperty('--board-width',width+'px'); return {controls:controlsRow.getBoundingClientRect(),status:status.getBoundingClientRect()}; },
    destroy(){ root.remove(); style.remove(); }
  };
}
