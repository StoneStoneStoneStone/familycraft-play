import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { TUNING } from '../data/tuning.js';
import { i18n } from '../core/i18n.js';
import { getBand } from './quest/common.js';
import { startQuest, saveQuest } from './quest/use-shell.js';
import { DUO_LEVELS, makeDuoLevel } from './quest/duo-levels.js';
import { predictedRight, runDuoCases, starsForCases, validateDuo } from './quest/duo-logic.js';
import { countCmds, duoFrames } from './quest/code-logic.js';
import { createCodePanel } from './quest/code-panel.js';

const OWNERS = ['rabbit','turtle'];
const notReady = () => ({rabbit:false,turtle:false});

const panels = {
  '.':'#d9b580', '#':'#886958', '~':'#5fa9c3', b:'#b58862', S:'#ac9b82',
  R:'#ed9b47', T:'#7ba85a', P:'#dba341', D:'#766289', B:'#e2b64c', X:'#b0664c'
};
const modelName = {rabbit:'robobit',turtle:'turbot'};
const seconds = () => TUNING.quest.robotStepMs / 1000;
const portrait = () => innerHeight > innerWidth;
const quarterTurn = Math.PI / 2;
const yaw = dir => Math.PI - dir * quarterTurn;
const language = (th,en) => i18n.lang === 'en' ? en : th;

const GAME_ID = 'code-duo';
const line = (robot,pose,partnerPose,th,en) => ({
  speaker:{robot,pose},
  partner:{robot:robot === 'rabbit' ? 'turtle' : 'rabbit',pose:partnerPose},
  text:{th,en}
});
const dialogue = {
  intro:line('rabbit',2,1,'โรโบบิทพร้อมซิ่ง! เรียงลูกศรให้ฉันหน่อย ฮิฮิ','Robobit is ready to race! Line up my arrows. Hee-hee!'),
  predict:line('turtle',1,2,'เทอร์บอทขอทายก่อน ทั้งคู่จะหยุดช่องไหน?','TurBot says guess first. Where will each of us stop?'),
  ready:line('rabbit',7,3,'ฉันไปไว เขาช่วยเปิดทาง ถึงด้วยกันมีของดี!','I go fast, he clears the way. Get us both there for a treat!'),
  go:line('rabbit',8,3,'ไปเลย! เทอร์บอท ไปด้วยกันนะ!','Go! Come on, TurBot. Let’s go together!'),
  pass:line('turtle',3,3,'ถึงทั้งคู่! พอช่วยกัน ทางก็เปิดเอง','We both made it! Look what we can do together.'),
  retry:line('rabbit',7,8,'ลองขยับคำสั่งสักอัน แล้วไปกันใหม่!','Let’s change one move and give it another go!'),
  bump:line('turtle',4,4,'อืม กำแพงอยู่ที่เดิมเป๊ะ','Hmm. The wall is exactly where it was.'),
  splash:line('rabbit',4,2,'จ๋อม! เท้าเปียกก่อนถึงเส้นชัยซะอีก','Splash! My feet got a head start on bath time.'),
  crash:line('rabbit',4,4,'ปุ๊ก! เราจองช่องเดียวกันซะงั้น','Bop! We picked the same square!'),
  guessed:line('turtle',7,3,'ตรงช่องที่ทายเป๊ะ! ดาวมาแล้ว','Right on your guess! Here comes a star.'),
  hop:line('rabbit',8,1,'กดกระโดด ฉันข้ามบล็อกเตี้ยหรือน้ำได้หนึ่งช่อง!','Use Hop and I’ll jump over one low block or one water square!'),
  push:line('turtle',6,3,'ใช้ดัน ฉันเลื่อนบล็อกไปข้างหน้าหนึ่งช่อง','Use Push and I’ll move the block one square forward.')
};

function dispose(root){
  const geometries = new Set(), materials = new Set(), textures = new Set();
  root.traverse(o => {
    if (o.geometry) geometries.add(o.geometry);
    for (const m of [o.material].flat().filter(Boolean)) materials.add(m);
    o.skeleton?.dispose();
  });
  for (const m of materials){
    for (const value of Object.values(m)) if (value?.isTexture) textures.add(value);
    m.dispose();
  }
  geometries.forEach(g => g.dispose());
  textures.forEach(t => t.dispose());
}

function clipsFor(gltf){
  const model = gltf.scene, joint = model.getObjectByName('root');
  model.updateMatrixWorld(true);
  // glTF root tracks use the joint parent's basis. Convert horizontal root
  // motion to model coordinates first, including TurBot's rotated rig.
  const rotation = joint.parent.getWorldQuaternion(new THREE.Quaternion());
  const inverse = rotation.clone().invert();
  return new Map(gltf.animations.map(source => {
    const clip = source.clone();
    for (const track of clip.tracks){
      if (track.name === 'root.position'){
        const v = new THREE.Vector3(), start = new THREE.Vector3().fromArray(track.values).applyQuaternion(rotation);
        for (let i=0; i<track.values.length; i+=3){
          v.fromArray(track.values,i).applyQuaternion(rotation);
          if (['walk','hop','pushIntoWater','swimStep'].includes(clip.name)){ v.x = start.x; v.z = start.z; }
          v.applyQuaternion(inverse).toArray(track.values,i);
        }
      }
      if (track.name === 'root.quaternion' && ['turnL','turnR'].includes(clip.name)){
        const initial = track.values.slice(0,4);
        for (let i=0; i<track.values.length; i+=initial.length) track.values.set(initial,i);
      }
    }
    return [clip.name,clip];
  }));
}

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
    this.quest = startQuest(game,{gameId:GAME_ID,band:this.band,
      levels:(band,index) => ({kind:'goal',target:1,level:makeDuoLevel(band,index)})});
    this.panel = createCodePanel({band:this.band,maxLoop:() => TUNING.quest.codeMaxLoop,
      onRun:() => this.startRun(), onStep:() => this.stepOnce(), onReset:() => this.reset(),
      onChange:owner => {
        this.ready[owner] = false;
        if (this.state.result || this.timeline?.finished){
          this.restoreBoard(); this.teach();
        }
        this.syncControls();
      },
      onSelect:owner => { this.selected = owner; },
      onMode:mode => { this.mode = mode; this.ready = notReady(); this.syncControls(); },
      onReady:(owner,on) => { this.ready[owner] = on; this.syncControls(); },
      onPredict:on => { this.predicting = on; this.panel.showDialogue(on ? dialogue.predict : null); this.syncControls(); },
      onNext:() => this.nextLevel(),
      onDemo:() => this.showDemo()
    });
    this.setupScene();
    const levels = DUO_LEVELS[this.band], unfinished = levels.findIndex((_,index) => !this.quest.progress.best(index));
    this.startLevel(unfinished < 0 ? levels.length-1 : unfinished);
    if (unfinished < 0){
      const stars = this.quest.progress.best(this.state.index);
      this.state.result = {job:this.lv.id,passed:true,stars};
      this.presentResult();
      this.frameBoard();
      this.syncControls();
    }
    this.onBoardClick = e => {
      if (!this.predicting || this.state.running) return;
      const cell = this.cellFromPointer(e.clientX,e.clientY);
      if (!cell) return;
      this.guesses[this.selected] = cell;
      this.paintGuesses();
    };
    game.canvas.addEventListener('click',this.onBoardClick);
    i18n.onChange(() => {
      if (this.destroyed) return;
      if (this.state.result) this.presentResult();
      else if (!this.state.running) this.teach();
      this.localizeRotate();
      this.frameBoard();
      this.syncControls();
    });
    this.localizeRotate();
    this.onPageHide = event => { if (!event.persisted) this.destroy(); };
    addEventListener('pagehide',this.onPageHide);
  },
  localizeRotate(){
    for (const el of document.querySelectorAll('#rotate [data-th]')) el.textContent = el.dataset[i18n.lang] ?? el.dataset.th;
  },
  startLevel(index){
    this.lv = this.quest.start(index).level;
    this.state = {index,running:false,result:null};
    this.selected = OWNERS.find(owner => !this.lv.lockedRails?.[owner]) ?? OWNERS[0];
    this.reset(false);
  },
  reset(keepPrograms = true){
    this.guesses = {};
    this.restoreBoard();
    this.ready = notReady();
    this.predicting = false;
    this.state.running = false;
    this.state.result = null;
    if (!keepPrograms) this.panel.setLevel(this.lv);
    this.panel.lock(false);
    this.teach();
    this.syncControls();
  },
  teach(){
    this.panel.setNext(false);
    this.panel.setStars(null);
    this.panel.setStatus(this.lv.id+' · '+this.lv.goalText[i18n.lang]);
    this.panel.showDialogue({a1:dialogue.intro,b3:dialogue.hop,c1:dialogue.ready}[this.lv.id] ??
      line(this.lv.id === 'c2' ? 'turtle' : 'rabbit',this.lv.id === 'c2' ? 1 : 2,
        this.lv.id === 'c2' ? 2 : 1,this.lv.hint.th,this.lv.hint.en));
    this.frameBoard();
  },
  nextLevel(){
    const index = this.state.index+1;
    if (this.state.result?.passed && index < DUO_LEVELS[this.band].length) this.startLevel(index);
  },
  showDemo(){
    if (this.state.running || portrait()) return;
    if (this.lv.id === 'b3'){
      this.panel.showDialogue(dialogue.push);
      this.playClip('rabbit','hop');
      this.playClip('turtle','push');
    } else this.prepare('run',this.lv.solution);
  },
  canStart(){
    const programs = this.panel.getPrograms();
    const bothEditable = OWNERS.every(owner => !this.lv.lockedRails?.[owner]);
    const ready = this.mode !== 'family' || !bothEditable || OWNERS.every(owner => this.ready[owner]);
    return ready && OWNERS.some(owner => !this.lv.lockedRails?.[owner] && countCmds(programs[owner])) &&
      validateDuo(programs,this.lv,TUNING.quest.codeMaxLoop).ok;
  },
  syncControls(){
    const enabled = !portrait() && this.canStart();
    const timeline = this.timeline;
    this.panel.setControls({mode:this.mode,ready:this.ready,predicting:this.predicting,
      canRun:timeline && !timeline.finished ? timeline.mode === 'step' : enabled,
      canStep:timeline && !timeline.finished ? timeline.mode === 'step' : enabled});
  },
  setupScene(){
    const {game} = this, q = TUNING.quest;
    this.waterVisible = game.water.visible;
    game.water.visible = false;
    this.grp = new THREE.Group();
    this.board = new THREE.Group();
    this.guessLayer = new THREE.Group();
    this.grp.add(this.board,this.guessLayer); game.scene.add(this.grp);
    this.robots = Object.fromEntries(OWNERS.map(owner => {
      const root = new THREE.Group(); this.grp.add(root);
      return [owner,{root,clips:new Map()}];
    }));
    const loader = new GLTFLoader();
    this.modelsReady = Promise.all(OWNERS.map(async owner => {
      try {
        const gltf = await loader.loadAsync(`models/${modelName[owner]}-anim.glb`);
        if (this.destroyed){ dispose(gltf.scene); return; }
        const actor = this.robots[owner];
        actor.clips = clipsFor(gltf);
        actor.mixer = new THREE.AnimationMixer(gltf.scene);
        actor.root.add(gltf.scene);
        gltf.scene.scale.setScalar(q.robotModelScale / q.robotAnimationCell);
        gltf.scene.traverse(o => { if (o.isMesh){ o.castShadow = true; o.receiveShadow = true; } });
        this.playClip(owner,actor.clip ?? 'idle');
      } catch (error){ console.warn('Workshop model unavailable',owner,error); }
    }));
    this.cameraUpdate = game.cam.update;
    game.cam.update = () => this.placeCamera();
    this.onResize = () => { this.frameBoard(); this.syncControls(); };
    addEventListener('resize',this.onResize);
  },
  playClip(owner,name){
    const actor = this.robots[owner];
    actor.clip = name;
    if (!actor.mixer) return;
    const clip = actor.clips.get(name) ?? actor.clips.get('idle');
    const cycle = name === 'idle';
    if (cycle && actor.action?.getClip() === clip && actor.action.isRunning()) return;
    actor.mixer.stopAllAction();
    const action = actor.action = actor.mixer.clipAction(clip).reset();
    action.clampWhenFinished = !cycle;
    if (!cycle) action.setLoop(THREE.LoopOnce,1);
    if (!cycle && name !== 'win' && name !== 'sleep') action.setDuration(seconds());
    action.play();
    actor.mixer.update(0);
  },
  drawBoard(grid,plateHeld,fault){
    const q = TUNING.quest, width = grid[0].length, depth = grid.length;
    const old = this.board;
    this.board = new THREE.Group(); this.grp.add(this.board); old.removeFromParent(); dispose(old);
    const box = (w,h,d,color,x,y,z) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshStandardMaterial({color,roughness:1}));
      mesh.position.set(x,y,z); mesh.receiveShadow = true; mesh.castShadow = true;
      this.board.add(mesh); return mesh;
    };
    const marker = (geo,color,x,y,z) => {
      const mesh = new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color,roughness:1}));
      mesh.position.set(x,y,z); mesh.castShadow = true; this.board.add(mesh); return mesh;
    };
    const inset = 1-q.robotTileGap, base = q.robotBoardDepth, size = q.robotPropSize;
    box(width+q.robotBoardPadding,base,depth+q.robotBoardPadding,'#815237',(width-1)/2,-base-base/2,(depth-1)/2);
    grid.forEach((row,z) => [...row].forEach((cell,x) => {
      const color = panels[cell] ?? panels['.'];
      const surface = fault?.cell?.[0] === x && fault.cell[1] === z ? '#ed7662' :
        cell === 'P' && plateHeld ? '#80bd56' : color;
      box(inset,base,inset,surface,x,-base/2,z);
      if (cell === '#' || cell === 'X' || cell === 'D' && !plateHeld){
        box(inset,q.robotWallHeight,inset,color,x,q.robotWallHeight/2,z);
        if (cell === 'X') box(size,base,size,'#e8c3a0',x,q.robotWallHeight,z);
      }
      if (cell === 'b' || cell === 'S') box(size,q.robotBlockHeight,size,color,x,q.robotBlockHeight/2,z);
      if (cell === 'T'){
        box(q.robotTileGap,size,q.robotTileGap,'#635338',x,size/2,z);
        box(q.robotMarkerSize,base,q.robotTileGap,'#e8e770',x+q.robotMarkerSize/2,size,z);
      }
      if (cell === 'R'){
        marker(new THREE.ConeGeometry(q.robotMarkerSize/2,size), '#e96b28',x,size/2,z).rotation.z = Math.PI;
        marker(new THREE.ConeGeometry(q.robotMarkerSize/2,base), '#539850',x,size,z);
      }
      if (cell === 'P') box(size,base/2,size,plateHeld ? '#659d46' : '#bc5b3d',x,base/4,z);
      if (cell === 'B') marker(new THREE.ConeGeometry(size/2,q.robotBlockHeight), '#f4cb61',x,q.robotBlockHeight/2,z);
    }));
  },
  paintGuesses(){
    const layer = this.guessLayer, q = TUNING.quest;
    dispose(layer); layer.clear();
    for (const owner of OWNERS){
      const cell = this.guesses?.[owner];
      if (!cell || this.frameState?.caseIndex !== 0) continue;
      const size = q.robotMarkerSize;
      const geo = owner === 'rabbit' ? new THREE.RingGeometry(size/2,size) : new THREE.PlaneGeometry(size,size);
      const mesh = new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:owner === 'rabbit' ? '#347bcc' : '#236b42',
        side:THREE.DoubleSide,transparent:true,opacity:q.robotGuessOpacity,depthWrite:false}));
      mesh.rotation.x = -quarterTurn;
      if (owner === 'turtle') mesh.rotation.z = quarterTurn/2;
      mesh.position.set(cell[0],q.robotTileGap,cell[1]); layer.add(mesh);
    }
  },
  frameBoard(){
    if (!this.lv) return;
    const q = TUNING.quest, width = this.lv.grid[0].length, rows = this.lv.grid.length;
    const cssWidth = Math.max(width*q.robotMinCellPx, innerWidth/2);
    const {controls,status} = this.panel.layout(cssWidth);
    const top = status.height ? status.bottom : 0;
    const bottom = controls.top;
    const padding = q.robotBoardPadding;
    const available = Math.max(q.robotMinCellPx,bottom-top);
    const height = (rows+padding)*Math.sin(q.robotCameraPitch)+padding;
    const cellPx = Math.max(q.robotMinCellPx/Math.sin(q.robotCameraPitch),Math.min(cssWidth/(width+padding),available/height));
    this.view = {cellPx,x:(width-1)/2,z:(rows-1)/2,center:(top+bottom)/2};
    this.placeCamera();
  },
  placeCamera(){
    if (!this.view || this.destroyed) return;
    const {camera,cam} = this.game, q = TUNING.quest, v = this.view;
    const d = q.robotCameraDistance, pitch = q.robotCameraPitch;
    camera.position.set(v.x,Math.sin(pitch)*d,v.z+Math.cos(pitch)*d);
    camera.lookAt(v.x,0,v.z);
    cam.mode = 'third'; camera.updateMatrixWorld();
    // The orthographic projection keeps each row the same size, including the far edge.
    const width = innerWidth/v.cellPx, height = innerHeight/v.cellPx;
    const offset = (v.center-innerHeight/2)/v.cellPx;
    camera.projectionMatrix.makeOrthographic(-width/2,width/2,height/2+offset,-height/2+offset,camera.near,camera.far);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  },
  cellFromPointer(clientX,clientY){
    if (portrait() || !this.view) return null;
    const r = this.game.canvas.getBoundingClientRect();
    if (clientX < r.left || clientX >= r.right || clientY < r.top || clientY >= r.bottom) return null;
    const u = (clientX-r.left)/r.width*2-1, v = 1-(clientY-r.top)/r.height*2;
    const cam = this.game.camera;
    const near = new THREE.Vector3(u,v,-1).unproject(cam), far = new THREE.Vector3(u,v,1).unproject(cam);
    const hit = near.lerp(far,-near.y/(far.y-near.y));
    const x = Math.round(hit.x), z = Math.round(hit.z);
    return this.lv.grid[z]?.[x] ? [x,z] : null;
  },
  pose(owner,step,previous,frame){
    const actor = this.robots[owner], from = previous?.[owner] ?? step;
    const fault = frame.fault;
    const movement = frame.push?.filled ? 'pushIntoWater' : 'push';
    const clip = fault?.error === 'crash' || fault?.robot === owner && ['bump','splash'].includes(fault.error) ? fault.error :
      step.cmd === 'F' && owner === 'turtle' && frame.grid[step.z][step.x] === '~' ? 'swimStep' :
      step.cmd === 'F' && owner === 'turtle' && frame.plateHeld && !previous?.plateHeld ? 'platePress' :
      ({F:'walk',L:'turnL',R:'turnR',HOP:'hop',WAIT:'wait',PUSH:frame.push ? movement : 'walk',S:'interact'}[step.cmd] ??
        (step.asleep && owner === 'rabbit' ? 'sleep' : 'idle'));
    actor.motion = {from,to:step,time:0};
    actor.root.position.set(from.x,0,from.z);
    actor.root.rotation.y = yaw(from.dir);
    if (!(clip === 'sleep' && actor.clip === 'sleep')) this.playClip(owner,clip);
  },
  initialFrame(index){
    const level = index === 0 ? this.lv : this.lv.variants[index-1];
    const starts = level.starts ?? this.lv.starts;
    return {grid:level.grid,plateHeld:level.grid[starts.turtle.z][starts.turtle.x] === 'P',
      signal:false,...starts,caseIndex:index};
  },
  restoreBoard(){
    this.timeline = null;
    this.playWin = false;
    this.state.result = null;
    this.state.awards = null;
    this.frameState = this.initialFrame(0);
    this.drawBoard(this.frameState.grid,this.frameState.plateHeld);
    this.paintGuesses();
    for (const owner of OWNERS){
      this.pose(owner,this.frameState[owner],null,this.frameState);
      this.panel.mark(owner,null);
      this.panel.setActive(owner,null);
    }
    this.frameBoard();
  },
  prepare(mode,demoPrograms){
    if (portrait() || (!demoPrograms && !this.canStart())) return false;
    this.restoreBoard();
    this.panel.setNext(false); this.panel.setStars(null); this.panel.showDialogue(null);
    const programs = structuredClone(demoPrograms ?? this.panel.getPrograms()), guesses = structuredClone(this.guesses);
    if (!demoPrograms && !this.quest.level) this.quest.start(this.state.index);
    const runs = runDuoCases(this.lv,programs,TUNING.quest.robotMaxBeats);
    const boards = [this.lv,...(this.lv.variants ?? [])];
    this.timeline = {mode,programs,guesses,runs,demo:!!demoPrograms,frames:runs.map((r,i) => duoFrames(boards[i],r)),
      caseIndex:0,cursor:0,elapsed:0,count:mode === 'run' ? TUNING.quest.robotCountdownBeats : 0};
    if (this.timeline.count) this.panel.setStatus(String(this.timeline.count));
    this.predicting = false;
    this.panel.lock(true);
    this.state.running = true;
    this.syncControls();
    return true;
  },
  startRun(){
    if (portrait()) return;
    if (this.timeline?.mode === 'step' && !this.timeline.finished){
      this.timeline.mode = 'run'; this.syncControls();
    } else if (!this.timeline || this.timeline.finished) this.prepare('run');
  },
  stepRun(dt){
    const t = this.timeline;
    if (portrait() || t?.mode !== 'run' || t.finished) return;
    t.elapsed += dt;
    const beat = seconds();
    while (t.elapsed >= beat && !t.finished && this.timeline === t){
      t.elapsed -= beat;
      if (t.count){
        t.count--;
        this.panel.setStatus(t.count ? String(t.count) : this.lv.goalText[i18n.lang]);
        if (!t.count) this.panel.showDialogue(dialogue.go);
      } else if (t.ending) this.finishTimeline();
      else this.advanceFrame();
    }
  },
  stepOnce(){
    if (portrait() || this.timeline?.mode === 'run' && !this.timeline.finished) return;
    if ((!this.timeline || this.timeline.finished) && !this.prepare('step')) return;
    this.advanceFrame();
    if (this.timeline?.ending) this.finishTimeline();
  },
  advanceFrame(){
    const t = this.timeline;
    const displayed = this.frameState;
    let previous = displayed, frames = t.frames[t.caseIndex];
    while (t.cursor >= frames.length){
      if (t.caseIndex === t.frames.length-1){ t.ending = true; return; }
      t.caseIndex++; t.cursor = 0; frames = t.frames[t.caseIndex];
      previous = this.initialFrame(t.caseIndex);
    }
    const frame = this.frameState = {...frames[t.cursor++],caseIndex:t.caseIndex};
    if (displayed.caseIndex !== frame.caseIndex) this.paintGuesses();
    if (displayed.caseIndex !== frame.caseIndex || displayed.plateHeld !== frame.plateHeld || frame.push || frame.fault ||
      displayed.grid.some((row,i) => row !== frame.grid[i])) this.drawBoard(frame.grid,frame.plateHeld,frame.fault);
    for (const owner of OWNERS){
      this.panel.mark(owner,null);
      this.panel.setActive(owner,frame[owner].at);
      for (const {at,taken} of frame.branches[owner]) this.panel.mark(owner,at,taken ? 'branch-yes' : 'branch-no');
      this.pose(owner,frame[owner],previous,frame);
    }
    if (frame.fault?.robot) this.panel.mark(frame.fault.robot,frame.fault.at,'bad');
    const extra = t.frames.length > 1 ? language('กระดาน ','Board ')+(t.caseIndex+1)+'/'+t.frames.length+' · ' : '';
    const cue = frame.fault ? this.lv.hint[i18n.lang] : frame.signal ? language('ส่งสัญญาณแล้ว','Signal sent') :
      frame.plateHeld ? language('ประตูเปิด','Gate open') : frame.push?.filled ? language('หินถมน้ำแล้ว','Stone filled the water') : this.lv.goalText[i18n.lang];
    this.panel.setStatus(extra+cue);
    t.ending = !!frame.fault || t.caseIndex === t.frames.length-1 && t.cursor >= frames.length;
  },
  finishTimeline(){
    const t = this.timeline;
    t.finished = true;
    this.state.running = false;
    this.panel.lock(false);
    if (t.demo){ this.restoreBoard(); this.teach(); }
    else this.endRun(t.runs,t.programs,t.guesses);
    this.syncControls();
  },
  endRun(runs,programs,guesses){
    const stars = starsForCases(this.lv,programs,runs,guesses), passed = stars > 0;
    const prediction = passed && predictedRight(runs[0],guesses);
    const par = passed && OWNERS.reduce((sum,owner) => sum+countCmds(programs[owner]),0) <= this.lv.par;
    this.state.result = {job:this.lv.id,passed,stars};
    this.state.awards = {goal:passed,prediction,par};
    if (passed){
      this.quest.right();
      this.quest.complete({extraMet:prediction,secretFound:par});
      saveQuest(GAME_ID,this.quest);
      this.playWin = true;
    } else this.quest.wrong();
    this.presentResult();
    this.frameBoard();
  },
  presentResult(){
    const {result,awards,index} = this.state;
    this.panel.setStars(awards ?? result.stars);
    const next = result.passed && index+1 < DUO_LEVELS[this.band].length;
    this.panel.setNext(next);
    if (result.passed){
      this.panel.setStatus(next ? language('ถึงเป้าหมายแล้ว','Goal reached') : language('ครบทุกด่านแล้ว','Workshop complete'));
      this.panel.showDialogue(awards?.prediction ? dialogue.guessed : dialogue.pass);
    } else {
      this.panel.setStatus(this.lv.hint[i18n.lang]);
      this.panel.showDialogue(dialogue[this.frameState.fault?.error] ?? dialogue.retry);
    }
  },
  update(game,dt){
    game.player.root.visible = false;
    if (game.player.shadow) game.player.shadow.visible = false;
    if (portrait() || this.destroyed) return;
    this.stepRun(dt);
    for (const owner of OWNERS){
      const actor = this.robots[owner], motion = actor.motion;
      actor.mixer?.update(dt);
      if (!motion) continue;
      motion.time = Math.min(seconds(),motion.time+dt);
      const ratio = motion.time/seconds(), {from,to} = motion;
      actor.root.position.set(THREE.MathUtils.lerp(from.x,to.x,ratio),0,THREE.MathUtils.lerp(from.z,to.z,ratio));
      const angle = to.cmd === 'L' && from.dir !== to.dir ? quarterTurn : to.cmd === 'R' && from.dir !== to.dir ? -quarterTurn : 0;
      actor.root.rotation.y = yaw(from.dir)+angle*ratio;
    }
    if (this.playWin && OWNERS.every(owner => this.robots[owner].motion.time >= seconds())){
      this.playWin = false;
      for (const owner of OWNERS) this.playClip(owner,'win');
    }
  },
  destroy(){
    if (this.destroyed) return;
    this.destroyed = true;
    removeEventListener('pagehide',this.onPageHide);
    this.timeline = null;
    removeEventListener('resize',this.onResize);
    this.game.canvas.removeEventListener('click',this.onBoardClick);
    this.game.water.visible = this.waterVisible;
    this.game.cam.update = this.cameraUpdate;
    for (const actor of Object.values(this.robots)){
      actor.mixer?.stopAllAction();
      if (actor.mixer) actor.mixer.uncacheRoot(actor.mixer.getRoot());
    }
    this.grp.removeFromParent(); dispose(this.grp);
    this.quest.exit();
    this.panel.destroy();
  }
};
