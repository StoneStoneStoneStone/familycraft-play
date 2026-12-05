import { TUNING } from '../data/tuning.js';
import { i18n } from '../core/i18n.js';
import { getBand } from './quest/common.js';
import { startQuest } from './quest/use-shell.js';
import { makeDuoLevel } from './quest/duo-levels.js';
import { validateDuo } from './quest/duo-logic.js';
import { countCmds } from './quest/code-logic.js';
import { createCodePanel } from './quest/code-panel.js';

const OWNERS = ['rabbit','turtle'];
const notReady = () => ({rabbit:false,turtle:false});

export default {
  id:'code', persist:false, size:16, height:12,
  rules:{build:false,damage:false}, start:{}, spawn:[0,0],
  build(game){
    this.game = game;
    let stored;
    try { stored = localStorage.getItem('fc-band'); } catch {}
    this.band = getBand('',stored);
    this.mode = 'solo';
    this.selected = 'rabbit';
    this.quest = startQuest(game,{gameId:'code-duo',band:this.band,
      levels:(band,index) => ({kind:'goal',target:1,level:makeDuoLevel(band,index)})});
    this.panel = createCodePanel({band:this.band,maxLoop:() => TUNING.quest.codeMaxLoop,
      onRun:() => this.startRun?.(), onStep:() => this.stepOnce?.(), onReset:() => this.reset(),
      onChange:owner => { this.ready[owner] = false; this.syncControls(); },
      onSelect:owner => { this.selected = owner; },
      onMode:mode => { this.mode = mode; this.ready = notReady(); this.syncControls(); },
      onReady:(owner,on) => { this.ready[owner] = on; this.syncControls(); },
      onPredict:on => { this.predicting = on; this.syncControls(); },
      onNext:() => this.nextLevel?.()
    });
    this.startLevel(0);
    addEventListener('pagehide',() => this.destroy(),{once:true});
  },
  startLevel(index){
    this.lv = this.quest.start(index).level;
    this.state = {index,running:false,result:null};
    this.selected = OWNERS.find(owner => !this.lv.lockedRails?.[owner]) ?? OWNERS[0];
    this.reset(false);
  },
  reset(keepPrograms = true){
    this.ready = notReady();
    this.predicting = false;
    this.state.running = false;
    this.state.result = null;
    if (!keepPrograms) this.panel.setLevel(this.lv);
    this.panel.lock(false);
    this.panel.setStatus(this.lv.id+' · '+this.lv.goalText[i18n.lang]);
    this.syncControls();
  },
  canStart(){
    const programs = this.panel.getPrograms();
    const bothEditable = OWNERS.every(owner => !this.lv.lockedRails?.[owner]);
    const ready = this.mode !== 'family' || !bothEditable || OWNERS.every(owner => this.ready[owner]);
    return ready && OWNERS.some(owner => !this.lv.lockedRails?.[owner] && countCmds(programs[owner])) &&
      validateDuo(programs,this.lv,TUNING.quest.codeMaxLoop).ok;
  },
  syncControls(){
    const enabled = this.canStart();
    this.panel.setControls({mode:this.mode,ready:this.ready,predicting:this.predicting,canRun:enabled,canStep:enabled});
  },
  destroy(){
    this.quest.exit();
    this.panel.destroy();
  }
};
