import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { TUNING } from '../data/tuning.js';
import { i18n } from '../core/i18n.js';
import { getBand } from './quest/common.js';
import { startQuest, saveQuest } from './quest/use-shell.js';
import { DUO_LEVELS, makeDuoLevel } from './quest/duo-levels.js';
import { predictedRight, runDuoCases, starsForCases, validateDuo } from './quest/duo-logic.js';
import { countCmds, duoFrames } from './quest/code-logic.js';
import { createCodeFps } from './quest/code-fps.js';
import { bestAwards, pinchZoom } from './quest/code-feedback.js';
import { createCodeSound } from './quest/code-sound.js';
import { createCodePanel } from './quest/code-panel.js';
import { updateWorkshopPuff, workshopBoard, workshopColors, workshopContact, workshopMat, workshopPuff } from './quest/code-scene.js';

const OWNERS = ['rabbit','turtle'];
const notReady = () => ({rabbit:false,turtle:false});

const modelName = {rabbit:'robobit',turtle:'turbot'};
const seconds = band => Math.max(100,TUNING.robotFeedback['tick'+band.toUpperCase()])/1000;
const awardKey = id => 'fc-code-awards-'+id;
const readAwards = id => { try { return JSON.parse(localStorage.getItem(awardKey(id))); } catch { return null; } };
const legacyAwards = stars => ({goal:stars > 0,par:stars > 1,prediction:stars > 2});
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
  splash:line('rabbit',4,2,'อุ๊บ! ฉันตกช่องว่างเข้าแล้ว','Oops! I fell into the gap.'),
  crash:line('rabbit',4,4,'ปุ๊ก! เราจองช่องเดียวกันซะงั้น','Bop! We picked the same square!'),
  guessed:line('turtle',7,3,'ตรงช่องที่ทายเป๊ะ! ดาวมาแล้ว','Right on your guess! Here comes a star.'),
  hop:line('rabbit',8,1,'กดกระโดด ฉันข้ามบล็อกเตี้ยหรือช่องว่างได้หนึ่งช่อง!','Use Hop and I’ll jump over one low block or one gap!'),
  push:line('turtle',6,3,'ใช้ดัน ฉันเลื่อนบล็อกไปข้างหน้าหนึ่งช่อง','Use Push and I’ll move the block one square forward.')
};

function dispose(root){
  const geometries = new Set(), materials = new Set(), textures = new Set();
  root.traverse(o => {
    if (o.geometry) geometries.add(o.geometry);
    for (const m of [o.material].flat().filter(Boolean)) materials.add(m);
    o.skeleton?.dispose();
    if (o.isInstancedMesh) o.dispose();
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
    clip.tracks = clip.tracks.filter(track => !track.name.endsWith('.scale'));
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
    this.band = getBand(location.search, stored);
    this.mode = 'solo';
    this.selected = 'rabbit';
    this.quest = startQuest(game,{gameId:GAME_ID,band:this.band,
      levels:(band,index) => ({kind:'goal',target:1,level:makeDuoLevel(band,index)})});
    this.audio = createCodeSound(game.sound);
    this.panel = createCodePanel({band:this.band,audio:this.audio,
      onZoom:() => this.setZoom(!this.zoomed), onBack:() => location.assign('game.html?room=home'),
      onSkip:() => this.showWinCard(),maxLoop:() => TUNING.quest.codeMaxLoop,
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
      onPredict:on => { this.predicting = on; this.panel.showDialogue(on ? dialogue.predict : null,'puzzled'); this.syncControls(); },
      onNext:() => this.nextLevel(),
      onLayout:() => this.frameBoard(),
      onDemo:() => this.showDemo()
    });
    this.setupScene();
    this.fps = createCodeFps();
    const levels = DUO_LEVELS[this.band], unfinished = levels.findIndex((_,index) => !this.quest.progress.best(index));
    this.startLevel(unfinished < 0 ? levels.length-1 : unfinished);
    if (unfinished < 0){
      const stars = this.quest.progress.best(this.state.index);
      this.state.result = {job:this.lv.id,passed:true,stars};
      this.presentResult();
      this.showWinCard(false);
      this.frameBoard();
      this.syncControls();
    }
    this.onBoardClick = e => {
      if (!this.predicting || this.state.running || performance.now() < this.ignoreBoardClickUntil) return;
      const cell = this.cellFromPointer(e.clientX,e.clientY);
      if (!cell) return;
      this.guesses[this.selected] = cell;
      this.paintGuesses();
    };
    game.canvas.addEventListener('click',this.onBoardClick);
    this.onPinch = event => {
      if (event.touches.length !== 2 || this.state.running || this.state.result?.passed) {
        this.pinchStart = null;
        return;
      }
      event.preventDefault();
      this.ignoreBoardClickUntil = performance.now()+500;
      const [a,b] = event.touches;
      const distance = Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
      if (!this.pinchStart) this.pinchStart = {distance,zoomed:this.zoomed};
      this.setZoom(pinchZoom(this.pinchStart.distance,distance,this.pinchStart.zoomed));
    };
    for (const type of ['touchstart','touchmove','touchend','touchcancel']) game.canvas.addEventListener(type,this.onPinch,{passive:false});
    // owner 2026-12-09: drag the board area with one finger (or the mouse) to turn and tilt the view, within limits; double-tap to straighten
    this.orbit = {yaw:0,tilt:0};
    this.onOrbit = event => {
      const q = TUNING.quest;
      if (event.type === 'pointerdown'){
        if (!event.isPrimary) { this.orbitDrag = null; return; }
        this.orbitDrag = {x:event.clientX,y:event.clientY,yaw:this.orbit.yaw,tilt:this.orbit.tilt,moved:false};
        return;
      }
      const drag = this.orbitDrag;
      if (event.type !== 'pointermove'){ this.orbitDrag = null; return; }
      if (!drag || this.pinchStart || !event.buttons && event.pointerType === 'mouse') return;
      const dx = event.clientX-drag.x, dy = event.clientY-drag.y;
      if (!drag.moved && Math.hypot(dx,dy) < 8) return;
      drag.moved = true;
      this.ignoreBoardClickUntil = performance.now()+300;
      const maxTilt = q.robotPitchMax-q.robotCameraPitch, minTilt = q.robotPitchMin-q.robotCameraPitch;
      this.orbit.yaw = THREE.MathUtils.clamp(drag.yaw-dx*q.robotOrbitSpeed,-q.robotOrbitYaw,q.robotOrbitYaw);
      this.orbit.tilt = THREE.MathUtils.clamp(drag.tilt+dy*q.robotOrbitSpeed,minTilt,maxTilt);
      this.frameBoard();
    };
    this.onOrbitReset = () => { this.orbit = {yaw:0,tilt:0}; this.frameBoard(); };
    for (const type of ['pointerdown','pointermove','pointerup','pointercancel']) game.canvas.addEventListener(type,this.onOrbit);
    game.canvas.addEventListener('dblclick',this.onOrbitReset);
    i18n.onChange(() => {
      if (this.destroyed) return;
      this.panel.localizeGoal();
      if (this.state.result){
        this.presentResult();
        if (this.state.result.passed && this.winCard) this.showWinCard(false);
      }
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
    this.zoomed = false; this.panel.setZoom(false);
    this.selected = OWNERS.find(owner => !this.lv.lockedRails?.[owner]) ?? OWNERS[0];
    if (this.mat){
      this.mat.removeFromParent();
      dispose(this.mat);
    }
    this.mat = new THREE.Group();
    this.grp.add(this.mat);
    workshopMat(this.mat,this.lv.grid[0].length,this.lv.grid.length);
    this.reset(false);
    this.panel.popFace([this.lv.id === 'c2' ? 'turtle' : 'rabbit'],'ready',TUNING.robotFeedback.facePopMs);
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
    this.panel.setStars(null);
    this.panel.setStatus('');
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
      result:this.state.result?.passed,
      canRun:!this.state.result?.passed && (timeline && !timeline.finished ? timeline.mode === 'step' : enabled),
      canStep:!this.state.result?.passed && (timeline && !timeline.finished ? timeline.mode === 'step' && !this.stepBusy : enabled)});
  },
  setupScene(){
    const {game} = this, q = TUNING.quest;
    game.look.apply();
    this.waterVisible = game.water.visible;
    game.water.visible = false;
    this.bedVisible = game.seabed.visible;
    game.seabed.visible = false;
    this.colors = workshopColors();
    this.reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.previousBackground = game.scene.background;
    game.scene.background = new THREE.Color(TUNING.robotArt.matBottom);
    this.grp = new THREE.Group();
    this.board = new THREE.Group();
    this.guessLayer = new THREE.Group();
    this.grp.add(this.board,this.guessLayer); game.scene.add(this.grp);
    const art = TUNING.robotArt;
    this.previousLight = {sun:game.sun.visible,hemi:game.hemi.visible,
      tone:game.renderer.toneMapping,shadowType:game.renderer.shadowMap.type};
    game.sun.visible = game.hemi.visible = false;
    game.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    game.renderer.shadowMap.type = THREE.PCFShadowMap;
    const key = this.keyLight = new THREE.DirectionalLight('#ffe1bc',art.keyLight);
    key.shadow.radius = art.shadowRadius;
    key.shadow.normalBias = .018;
    key.shadow.bias = -.0003;
    const rim = new THREE.DirectionalLight('#fff0ca',art.rimLight);
    this.rimLight = rim;
    this.grp.add(key,key.target,rim,rim.target,new THREE.HemisphereLight('#a7d8ff','#9c7568',art.clayFillLight));
    this.robots = Object.fromEntries(OWNERS.map(owner => {
      const root = new THREE.Group(); this.grp.add(root);
      const contact = workshopContact(q.robotModelScale*1.46);
      root.add(contact);
      const body = new THREE.Group(); root.add(body);
      return [owner,{root,body,contact,clips:new Map()}];
    }));
    const loader = new GLTFLoader();
    this.modelsReady = Promise.all(OWNERS.map(async owner => {
      try {
        const gltf = await loader.loadAsync(`models/${modelName[owner]}-anim.glb`);
        if (this.destroyed){ dispose(gltf.scene); return; }
        const actor = this.robots[owner];
        actor.clips = clipsFor(gltf);
        actor.mixer = new THREE.AnimationMixer(gltf.scene);
        actor.body.add(gltf.scene);
        actor.key = gltf.scene.getObjectByName(owner === 'rabbit' ? 'wind_key' : 'key');
        const bounds = new THREE.Box3().setFromObject(gltf.scene,true).getSize(new THREE.Vector3());
        gltf.scene.scale.setScalar(q.robotModelScale / Math.max(bounds.x,bounds.z));
        gltf.scene.traverse(o => { if (o.isMesh){ o.castShadow = true; o.receiveShadow = true; } });
        this.playClip(owner,actor.clip ?? 'idle');
      } catch (error){ console.warn('Workshop model unavailable',owner,error); }
    }));
    this.cameraUpdate = game.cam.update;
    game.cam.update = () => {};
  },
  onViewportFit(){
    if (!this.view || this.destroyed) return;
    this.frameBoard();
    this.syncControls();
  },
  playClip(owner,name){
    const actor = this.robots[owner];
    actor.clip = name;
    if (actor.keyOffset){ actor.key.rotateZ(-actor.keyOffset); actor.keyOffset = 0; }
    if (!actor.mixer) return;
    const clip = actor.clips.get(name) ?? actor.clips.get('idle');
    const cycle = name === 'idle';
    if (cycle && actor.action?.getClip() === clip && actor.action.isRunning()) return;
    actor.mixer.stopAllAction();
    const action = actor.action = actor.mixer.clipAction(clip).reset();
    action.clampWhenFinished = !cycle;
    if (!cycle) action.setLoop(THREE.LoopOnce,1);
    if (!cycle && name !== 'win' && name !== 'sleep') action.setDuration(seconds(this.band));
    action.play();
    actor.mixer.update(0);
    this.renderDirty = true;
  },
  drawBoard(grid,plateHeld,fault){
    this.renderDirty = true;
    this.board.removeFromParent();
    dispose(this.board);
    this.board = new THREE.Group();
    this.grp.add(this.board);
    const initial = this.initialFrame(this.frameState.caseIndex);
    workshopBoard(this.board,this.colors,grid,initial,plateHeld,this.carrotSaved,this.lv.id);
    this.puff = fault?.error === 'splash' && fault.cell ? workshopPuff(this.board,...fault.cell) : null;
  },
  paintGuesses(){
    this.renderDirty = true;
    const layer = this.guessLayer, q = TUNING.quest;
    dispose(layer); layer.clear();
    for (const owner of OWNERS){
      const cell = this.guesses?.[owner];
      if (!cell || this.frameState?.caseIndex !== 0) continue;
      const size = q.robotMarkerSize;
      const geo = owner === 'rabbit' ? new THREE.RingGeometry(size/2,size) : new THREE.PlaneGeometry(size,size);
      const mesh = new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:owner === 'rabbit' ? this.colors['sky-dark'] : this.colors.teal,
        side:THREE.DoubleSide,transparent:true,opacity:q.robotGuessOpacity,depthWrite:false}));
      mesh.rotation.x = -quarterTurn;
      if (owner === 'turtle') mesh.rotation.z = quarterTurn/2;
      mesh.position.set(cell[0],q.robotTileGap,cell[1]); layer.add(mesh);
    }
  },
  frameBoard(){
    if (!this.lv) return;
    const q = TUNING.quest, width = this.lv.grid[0].length, rows = this.lv.grid.length;
    const art = TUNING.robotArt;
    const {controls,status,left,right,gap} = this.panel.layout(innerWidth*art.boardWidth);
    this.frameLights(width,rows);
    const top = status.bottom;
    const bottom = controls.top;
    const padding = q.robotBoardPadding;
    const {pitch,azimuth} = this.cameraAngles();
    const w = width+padding, d = rows+padding;
    const turn = Math.abs(azimuth);
    const projectedWidth = w*Math.cos(turn)+d*Math.sin(turn);
    const groundHeight = (d*Math.cos(turn)+w*Math.sin(turn))*Math.sin(pitch);
    const above = Math.max(q.robotWallHeight,q.robotBlockHeight,q.robotModelScale)*Math.cos(pitch);
    const below = q.robotBoardDepth*2*Math.cos(pitch);
    const projectedHeight = groundHeight+above+below;
    const availableWidth = Math.max(1,right-left-2*gap);
    const availableHeight = Math.max(1,bottom-top-2*gap);
    const cellPx = Math.min(availableWidth*.70/projectedWidth,availableHeight/projectedHeight);
    const maxCellPx = Math.min((availableWidth+gap)/projectedWidth,(availableHeight+gap)/projectedHeight);
    const zoom = THREE.MathUtils.clamp(TUNING.robotFeedback.zoom,0,.25);
    this.view = {cellPx,maxCellPx,zoom,x:(width-1)/2,z:(rows-1)/2,
      centerX:(left+right)/2,centerY:(top+bottom)/2,verticalOffset:(above-below)/2};
    this.placeCamera();
    this.renderDirty = true;
  },
  frameLights(width,depth){
    const {renderer,look} = this.game;
    // owner 2026-12-09: phones lost the fluffy grass at pixel ratio 1; this room redraws only on change, so phones get 2x too.
    // Only an explicit Low quality setting drops sharpness; auto on touch keeps the smaller shadow map.
    const low = look.quality() === 'low' || look.q === 'auto' && matchMedia('(pointer: coarse)').matches;
    const pixelRatio = look.q === 'low' ? 1 : Math.min(devicePixelRatio,2);
    if (renderer.getPixelRatio() !== pixelRatio) renderer.setPixelRatio(pixelRatio);
    const key = this.keyLight, shadow = key.shadow, mapSize = low ? 512 : 1024;
    if (shadow.mapSize.x !== mapSize){
      shadow.mapSize.setScalar(mapSize);
      shadow.map?.dispose();
      shadow.map = null;
    }
    key.castShadow = true;
    const x = (width-1)/2, z = (depth-1)/2;
    key.position.set(x-4,9,z-4);
    key.target.position.set(x,0,z);
    this.rimLight.position.set(x+4,4,z+2);
    this.rimLight.target.position.set(x,0,z);
    const extent = Math.hypot(width,depth)/2+.65;
    Object.assign(shadow.camera,{left:-extent,right:extent,top:extent,bottom:-extent,near:1,far:19});
    shadow.camera.updateProjectionMatrix();
  },
  setZoom(on){
    if (this.state.running || this.state.result?.passed || this.zoomed === on) return;
    this.zoomed = on; this.panel.setZoom(on); this.placeCamera(); this.renderDirty = true;
  },
  cameraAngles(){
    const q = TUNING.quest, o = this.orbit ?? {yaw:0,tilt:0};
    return {pitch:q.robotCameraPitch+o.tilt,azimuth:q.robotCameraAzimuth+o.yaw};
  },
  placeCamera(){
    if (!this.view || this.destroyed) return;
    const {camera,cam} = this.game, q = TUNING.quest, v = this.view;
    const d = q.robotCameraDistance, {pitch,azimuth} = this.cameraAngles();
    const reach = Math.cos(pitch)*d;
    const push = this.reduceMotion ? 0 : this.winTime != null ? Math.min(1,this.winTime/.64) : Math.max(0,this.anticipation ?? 0);
    const x = v.x + (this.winCell ? (this.winCell[0]-v.x)*push*.075 : 0);
    const z = v.z + (this.winCell ? (this.winCell[1]-v.z)*push*.075 : 0);
    camera.position.set(x+reach*Math.sin(azimuth),Math.sin(pitch)*d,z+reach*Math.cos(azimuth));
    camera.lookAt(x,0,z);
    cam.mode = 'third'; camera.updateMatrixWorld();
    // The orthographic projection keeps tiles the same size across the board.
    const cellPx = Math.min(v.maxCellPx,v.cellPx*(1+(this.zoomed ? v.zoom : 0)+push*.035));
    const width = innerWidth/cellPx, height = innerHeight/cellPx;
    const offsetX = (innerWidth/2-v.centerX)/cellPx;
    const offsetY = (v.centerY-innerHeight/2)/cellPx+v.verticalOffset;
    camera.projectionMatrix.makeOrthographic(-width/2+offsetX,width/2+offsetX,height/2+offsetY,-height/2+offsetY,camera.near,camera.far);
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
    const clip = step.bump && fault?.error !== 'splash' || fault?.error === 'crash' ? 'idle' :
      fault?.robot === owner && fault.error === 'splash' ? 'splash' :
      step.cmd === 'F' && owner === 'turtle' && frame.grid[step.z][step.x] === '~' ? 'swimStep' :
      step.cmd === 'F' && owner === 'turtle' && frame.plateHeld && !previous?.plateHeld ? 'platePress' :
      ({F:'walk',L:'turnL',R:'turnR',HOP:'hop',WAIT:'wait',PUSH:frame.push ? movement : 'walk',S:'interact'}[step.cmd] ??
        (step.asleep && owner === 'rabbit' ? 'sleep' : 'idle'));
    const impact = !!step.bump && fault?.error !== 'splash' || fault?.error === 'crash';
    actor.motion = {from,to:step,time:0,impact,contacts:0};
    actor.body.rotation.x = 0;
    actor.body.rotation.y = 0;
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
    this.winCard = false; this.winTime = null; this.winCell = null; this.carrotSaved = false;
    for (const {puff} of this.dust ?? []){
      puff.removeFromParent(); dispose(puff);
    }
    this.dust = [];
    this.impactFlashes = [];
    this.stepBusy = false; this.fillPending = false; this.anticipation = 0; this.idleTime = 0;
    this.panel.clearResult();
    this.state.result = null;
    this.state.awards = null;
    this.frameState = this.initialFrame(0);
    this.drawBoard(this.frameState.grid,this.frameState.plateHeld);
    this.paintGuesses();
    for (const owner of OWNERS){
      this.pose(owner,this.frameState[owner],null,this.frameState);
      this.panel.mark(owner,null);
      this.panel.trace(owner,null,null,[],true);
    }
    this.frameBoard();
  },
  prepare(mode,demoPrograms){
    if (portrait() || (!demoPrograms && !this.canStart())) return false;
    this.restoreBoard();
    this.panel.setStars(null); this.panel.showDialogue(null);
    const programs = structuredClone(demoPrograms ?? this.panel.getPrograms()), guesses = structuredClone(this.guesses);
    if (!demoPrograms && !this.quest.level) this.quest.start(this.state.index);
    const runs = runDuoCases(this.lv,programs,TUNING.quest.robotMaxBeats);
    const boards = [this.lv,...(this.lv.variants ?? [])];
    this.timeline = {mode,programs,guesses,runs,demo:!!demoPrograms,frames:runs.map((r,i) => duoFrames(boards[i],r)),
      caseIndex:0,cursor:0,elapsed:0,count:mode === 'run' ? TUNING.quest.robotCountdownBeats : 0};
    if (this.timeline.count) this.panel.setStatus(String(this.timeline.count));
    if (mode === 'run'){ this.timeline.windup = 0; this.audio.start(); }
    this.predicting = false;
    this.panel.lock(true);
    this.state.running = true;
    this.syncControls();
    return true;
  },
  startRun(){
    if (portrait() || this.state.result?.passed) return;
    if (this.timeline?.mode === 'step' && !this.timeline.finished){
      this.timeline.mode = 'run'; this.audio.start(); this.syncControls();
    } else if (!this.timeline || this.timeline.finished) this.prepare('run');
  },
  stepRun(dt){
    const t = this.timeline;
    if (portrait() || t?.mode !== 'run' || t.finished) return;
    if (t.windup != null){
      t.windup += dt;
      const ratio = Math.min(1,t.windup/.3);
      this.anticipation = Math.sin(Math.PI*ratio);
      for (const {body} of Object.values(this.robots)) body.rotation.x = this.reduceMotion ? 0 : -.16*this.anticipation;
      this.placeCamera(); this.renderDirty = true;
      if (ratio < 1) return;
      t.windup = null;
      if (!t.count){ this.advanceFrame(); return; }
    }
    t.elapsed += dt;
    const beat = seconds(this.band);
    while (t.elapsed >= beat && !t.finished && this.timeline === t){
      t.elapsed -= beat;
      if (t.count){
        t.count--;
        this.panel.setStatus(t.count ? String(t.count) : this.lv.goalText[i18n.lang]);
        if (!t.count){
          this.panel.showDialogue(dialogue.go,'greet',true);
          this.advanceFrame();
        }
      } else if (t.ending) this.finishTimeline();
      else this.advanceFrame();
    }
  },
  stepOnce(){
    if (portrait() || this.stepBusy || this.state.result?.passed || this.timeline?.mode === 'run' && !this.timeline.finished) return;
    if ((!this.timeline || this.timeline.finished) && !this.prepare('step')) return;
    this.stepBusy = true;
    this.advanceFrame();
    this.syncControls();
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
    this.audio.beginTick();
    const newCase = displayed.caseIndex !== frame.caseIndex;
    if (newCase) this.paintGuesses();
    if (displayed.caseIndex !== frame.caseIndex || displayed.plateHeld !== frame.plateHeld || frame.push || frame.fault ||
      displayed.grid.some((row,i) => row !== frame.grid[i])) this.drawBoard(frame.grid,frame.plateHeld,frame.fault);
    for (const owner of OWNERS){
      this.panel.mark(owner,null);
      if (newCase) this.panel.trace(owner,null,null,[],true);
      this.panel.trace(owner,previous[owner].at,frame[owner].at,frame.branches[owner]);
      for (const {at,taken} of frame.branches[owner]) this.panel.mark(owner,at,taken ? 'branch-yes' : 'branch-no');
      this.pose(owner,frame[owner],previous,frame);
      if (!this.robots[owner].motion.impact){
        const cue = {L:'turn',R:'turn',HOP:'hop'}[frame[owner].cmd];
        if (cue) this.audio.event(cue,owner);
      }
    }
    this.impactFlashes = [];
    if (Object.values(this.robots).some(actor => actor.motion.impact)){
      this.audio.event('bump');
      for (const owner of OWNERS){
        const {from,to,impact} = this.robots[owner].motion;
        if (!impact) continue;
        const cell = to.bump ?? frame.fault?.cell;
        if (cell) this.impactFlashes.push(this.impactEdge(from,cell));
      }
    }
    if (frame.push) this.audio.event('push');
    this.fillPending = !!frame.push?.filled;
    if (previous.plateHeld !== frame.plateHeld) this.audio.event('plate');
    if (frame.fault?.robot) this.panel.mark(frame.fault.robot,frame.fault.at,'bad');
    const extra = t.frames.length > 1 ? language('กระดาน ','Board ')+(t.caseIndex+1)+'/'+t.frames.length+' · ' : '';
    const cue = frame.fault ? this.lv.hint[i18n.lang] : frame.signal ? language('ส่งสัญญาณแล้ว','Signal sent') :
      frame.plateHeld ? language('ประตูเปิด','Gate open') : frame.push?.filled ? language('หินเติมช่องว่างแล้ว','Stone filled the gap') : this.lv.goalText[i18n.lang];
    this.panel.setStatus(extra+cue);
    t.ending = !!frame.fault || t.caseIndex === t.frames.length-1 && t.cursor >= frames.length;
  },
  finishTimeline(){
    const t = this.timeline;
    t.finished = true;
    this.audio.endTick();
    for (const owner of OWNERS) this.panel.trace(owner,this.frameState[owner].at,null);
    this.state.running = false;
    if (t.demo){ this.restoreBoard(); this.teach(); }
    else this.endRun(t.runs,t.programs,t.guesses);
    this.panel.lock(!!this.state.result?.passed);
    this.syncControls();
  },
  endRun(runs,programs,guesses){
    const stars = starsForCases(this.lv,programs,runs,guesses), passed = stars > 0;
    const prediction = passed && predictedRight(runs[0],guesses);
    const par = passed && OWNERS.reduce((sum,owner) => sum+countCmds(programs[owner]),0) <= this.lv.par;
    this.state.result = {job:this.lv.id,passed,stars};
    this.state.awards = {goal:passed,prediction,par};
    if (passed){
      const stored = readAwards(this.lv.id);
      const oldStars = this.quest.progress.best(this.state.index);
      const oldAwards = stored ?? (oldStars > stars ? legacyAwards(oldStars) : null);
      this.state.bestAwards = bestAwards(oldAwards,this.state.awards);
      try { localStorage.setItem(awardKey(this.lv.id),JSON.stringify(this.state.bestAwards)); } catch {}
      this.quest.right();
      this.quest.complete({extraMet:prediction,secretFound:par});
      saveQuest(GAME_ID,this.quest);
      this.playWin = true; this.winCard = false;
    } else this.quest.wrong();
    this.presentResult();
    this.frameBoard();
  },
  presentResult(){
    const {result,awards,index} = this.state;
    this.panel.setStars(this.state.bestAwards ?? awards ?? result.stars);
    const next = result.passed && index+1 < DUO_LEVELS[this.band].length;
    if (result.passed){
      this.panel.setStatus(next ? language('ถึงเป้าหมายแล้ว','Goal reached') : language('ครบทุกด่านแล้ว','Workshop complete'));
      this.panel.showDialogue(awards?.prediction ? dialogue.guessed : dialogue.pass,'win',true);
    } else {
      this.panel.setStatus(this.lv.hint[i18n.lang]);
      this.panel.showDialogue(dialogue[this.frameState.fault?.error] ?? dialogue.retry,'stuck');
    }
  },
  impactEdge(from,[x,z]){
    const dx = Math.sign(x-from.x), dz = Math.sign(z-from.z);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(dx ? .055 : .77,.10,dz ? .055 : .77),
      new THREE.MeshBasicMaterial({color:'#e5484d',transparent:true,depthWrite:false}));
    mesh.position.set(x-dx*.5,.06,z-dz*.5);
    this.board.add(mesh);
    return mesh;
  },
  celebrateWin(){
    this.playWin = false;
    this.winTime = 0;
    this.winCell = this.frameState.grid.flatMap((row,z) => row.includes('R') ? [[row.indexOf('R'),z]] : [])[0];
    const [x,z] = this.winCell ?? [this.view.x,this.view.z];
    const point = new THREE.Vector3(x,.3,z).project(this.game.camera);
    this.carrotSaved = true;
    this.drawBoard(this.frameState.grid,this.frameState.plateHeld);
    this.panel.celebrate((point.x+1)*innerWidth/2,(1-point.y)*innerHeight/2);
    this.panel.popFace(OWNERS,'joy');
    this.audio.event('carrot');
    this.audio.win();
    this.audio.voice('turtle','win');
    for (const owner of OWNERS) this.playClip(owner,'win');
  },
  showWinCard(animate = true){
    if (!this.state.result?.passed) return;
    this.winCard = true;
    const {index,bestAwards,result} = this.state;
    const awards = bestAwards ?? readAwards(this.lv.id) ?? legacyAwards(result.stars);
    this.panel.showResult(awards,index+1 < DUO_LEVELS[this.band].length,this.lv.par,animate);
  },
  shouldRender(){
    if (this.destroyed || !this.renderDirty) return false;
    this.renderDirty = false;
    return true;
  },
  update(game,dt){
    this.fps?.sample();
    game.player.root.visible = false;
    if (game.player.shadow) game.player.shadow.visible = false;
    if (portrait() || this.destroyed) return;
    this.audio.ambient(this.state.running || this.state.result?.passed);
    this.idleTime += dt;
    const planning = !this.state.running && !this.state.result?.passed;
    if (this.winTime != null && this.winTime < 1.2){
      this.winTime = Math.min(1.2,this.winTime+dt);
      this.placeCamera(); this.renderDirty = true;
      if (this.winTime >= 1.2 && !this.winCard) this.showWinCard();
    }
    const duration = seconds(this.band);
    for (const owner of OWNERS){
      const actor = this.robots[owner], motion = actor.motion;
      if (actor.keyOffset){ actor.key.rotateZ(-actor.keyOffset); actor.keyOffset = 0; }
      if (actor.action?.isRunning()){
        actor.mixer.update(dt);
        this.renderDirty = true;
      }
      if (planning && !this.reduceMotion && motion?.time >= duration){
        const phase = (this.idleTime + (owner === 'rabbit' ? 0 : 2.8))%6;
        const glance = phase < .9 ? Math.sin(Math.PI*phase/.9) : 0;
        const partner = this.robots[owner === 'rabbit' ? 'turtle' : 'rabbit'].root.position;
        const p = actor.root.position;
        const relative = Math.atan2(partner.x-p.x,partner.z-p.z)-actor.root.rotation.y;
        actor.body.rotation.y = Math.sin(relative)*glance*.15;
        if (actor.key){
          const offset = glance*Math.sin(phase*32)*.14;
          actor.key.rotateZ(offset);
          actor.keyOffset = offset;
        }
        this.renderDirty = true;
      }
      if (!motion || motion.time >= duration) continue;
      this.renderDirty = true;
      motion.time = Math.min(duration,motion.time+dt);
      const ratio = motion.time/duration, {from,to} = motion;
      actor.root.position.set(THREE.MathUtils.lerp(from.x,to.x,ratio),0,THREE.MathUtils.lerp(from.z,to.z,ratio));
      if (this.puff && this.frameState.fault?.robot === owner){
        updateWorkshopPuff(this.puff,this.reduceMotion ? 1 : ratio);
      }
      const angle = to.cmd === 'L' && from.dir !== to.dir ? quarterTurn : to.cmd === 'R' && from.dir !== to.dir ? -quarterTurn : 0;
      actor.root.rotation.y = yaw(from.dir)+angle*ratio;
      if (motion.impact && !this.reduceMotion) actor.body.rotation.x = .27*Math.sin(Math.PI*Math.min(1,ratio*2.5));
      if (owner === 'turtle' && this.fillPending && ratio >= .72){
        this.fillPending = false; this.audio.event('fill');
      }
      const moved = from.x !== to.x || from.z !== to.z;
      const contactAt = to.cmd === 'HOP' ? [.88] : [.37,.83];
      if (moved && ratio >= contactAt[motion.contacts]){
        motion.contacts++;
        const p = actor.root.position;
        if (this.frameState.grid[Math.round(p.z)]?.[Math.round(p.x)] !== '~'){
          this.audio.event('step',owner);
          if (!this.reduceMotion){
            const puff = workshopPuff(this.grp,p.x,p.z,3,.02);
            (this.dust ??= []).push({puff,time:0});
          }
        }
      }
      const x = Math.round(actor.root.position.x), z = Math.round(actor.root.position.z);
      actor.contact.visible = this.frameState.grid[z]?.[x] !== '~';
    }
    for (const flash of this.impactFlashes ?? []){
      if (flash.parent !== this.board || !flash.visible) continue;
      flash.material.opacity = Math.max(0,flash.material.opacity-6*dt);
      flash.visible = flash.material.opacity > 0;
    }
    this.dust = (this.dust ?? []).filter(particle => {
      particle.time += dt;
      this.renderDirty = true;
      if (particle.time < .27){ updateWorkshopPuff(particle.puff,particle.time/.27); return true; }
      particle.puff.removeFromParent(); dispose(particle.puff);
      return false;
    });
    const tickDone = OWNERS.every(owner => this.robots[owner].motion.time >= duration);
    if (this.stepBusy && tickDone){
      this.stepBusy = false;
      if (this.timeline?.ending) this.finishTimeline();
      else this.syncControls();
    }
    if (this.playWin && tickDone) this.celebrateWin();
    this.stepRun(dt);
  },
  destroy(){
    if (this.destroyed) return;
    this.destroyed = true;
    removeEventListener('pagehide',this.onPageHide);
    this.timeline = null;
    this.fps?.destroy();
    this.game.canvas.removeEventListener('click',this.onBoardClick);
    for (const type of ['touchstart','touchmove','touchend','touchcancel']) this.game.canvas.removeEventListener(type,this.onPinch);
    for (const type of ['pointerdown','pointermove','pointerup','pointercancel']) this.game.canvas.removeEventListener(type,this.onOrbit);
    this.game.canvas.removeEventListener('dblclick',this.onOrbitReset);
    this.audio.destroy();
    this.game.water.visible = this.waterVisible;
    this.game.seabed.visible = this.bedVisible;
    this.game.scene.background = this.previousBackground;
    this.game.sun.visible = this.previousLight.sun;
    this.game.hemi.visible = this.previousLight.hemi;
    this.game.renderer.toneMapping = this.previousLight.tone;
    this.game.renderer.shadowMap.type = this.previousLight.shadowType;
    this.keyLight.shadow.dispose();
    this.game.camera.updateProjectionMatrix();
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
