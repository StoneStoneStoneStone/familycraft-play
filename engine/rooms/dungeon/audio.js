import { TUNING } from '../../data/tuning.js';
import { store } from '../../core/core.js';

const CUES = {
  entry: [['pickup', 1.15, .55]],
  ready: [['pickup', 1.25, .45]],
  ring: [[null, 145, 185, .28, .09]],
  intro: [['boss-stomp', .9, .5], [null, 180, 330, .3, .1]],   /* no wooden hit-bone / place knocks in the boss fight (owner 2026-12-17) */
  lever: [['place', 1.24, .65]],
  keyDoor: [['slam', 1.12, .35, .14]],
  key: [['pickup', 1.22, .75], ['star', 1.12, .42, .08]],
  bigDoor: [['slam', .7, .65]],
  locked: [['no', .9, .62]],
  chest: [['place', .84, .65], ['pickup', 1, .65, .14]],
  rewardBurst: [['star', 1, .75]],
  rewardItem: [['pickup', 1, .55, .18]],
  rewardConfirm: [['pop', 1, .65]],
  throwWarn: [['boss-wind', 1.15, .7]],
  throwOut: [['slash', .87, .72]],
  returnWarn: [[null, 265, 515, .32, .13]],
  throwReturn: [['slash', 1.3, .7]],
  spinWarn: [['boss-wind', .95, .75]],
  spin: [['spin', 1, .76]],
  dizzy: [['slam', .81, .38], ['pickup', 1.4, .36, .17]],
  back: [[null, 1240, 1840, .09, .15]],
  summon: [['boss-stomp', 1.1, .55]],
  minion: [['pop', .92, .5]],
  cheer: [['pop', 1.1, .5], ['pop', 1.35, .45, .14]],
  sulk: [[null, 370, 155, .29, .13]],
  defeat: [['boss-crit', .8, .7], ['slam', .78, .42, .17], ['star', 1, .65, .55]],
  balloon: [['pop', .77, .48]],
  revive: [['pickup', 1.1, .7]],
  fightRoom: [['slam', .88, .4]],
  wave: [['place', 1.08, .68]],
  clear: [['pickup', 1.13, .63]],
  scrape: [['place', .62, .75]],
  redWarn: [['hit-shell', 1.05, .54], ['hit-shell', 1.05, .48, .13]],
  charge: [['slash', .92, .52]],
  bump: [['slam', .95, .42], [null, 220, 125, .16, .06, .16]],
  jellyWarn: [['pop', 1.12, .54]],
  spikyWarn: [['hit-leaf', 1.13, .46]]
};

export function cue(game, id, step = 0){
  const { sound } = game;
  if (id === 'rewardTap') return sound.play('place', { cue: id, rate: .85 + step * .19, vol: .7 });
  if (id === 'ready' || id === 'minion'){
    const [[name, rate, vol]] = CUES[id];
    return sound.play(name, { cue: id, rate: rate + step * .06, vol, delay: step * .12 });
  }
  for (const [name, rate, vol, delay, gain, offset] of CUES[id]){
    if (name) sound.play(name, { cue: id, rate, vol, delay });
    else sound.tone(rate, vol, delay, 'sine', gain, offset);
  }
}

const settings = () => TUNING.dungeonFx;
export function vibrate(game, duration){
  const now = performance.now();
  if (!navigator.vibrate || !store.get('fc-vibration', true) || now < (game.vibrateAt ?? 0) ||
      navigator.userActivation?.hasBeenActive === false) return;
  game.vibrateAt = now + settings().vibrateGapMs;
  navigator.vibrate(duration);
}

export class DungeonAudio {
  constructor(room){
    this.room = room;
    this.drip = 0;
    this.mobAt = 0;
    this.entered = false;
  }

  mob(id){
    const now = performance.now();
    if (now < this.mobAt) return;
    this.mobAt = now + settings().mobSoundGapMs;
    cue(this.room.game, id);
  }

  nextDrip(){
    const { dripMinSec, dripMaxSec } = settings();
    return dripMinSec + Math.random() * (dripMaxSec - dripMinSec);
  }

  start(ctx, master){
    const out = ctx.createGain();
    out.gain.value = 0;
    out.connect(master);
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const layer = (type, hz) => {
      const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
      source.buffer = buffer;
      source.loop = true;
      filter.type = type;
      filter.frequency.value = hz;
      gain.gain.value = 0;
      source.connect(filter).connect(gain).connect(out);
      source.start(ctx.currentTime, Math.random());
      return { source, gain };
    };
    this.bed = { ctx, out, cave: layer('lowpass', 135), fire: layer('bandpass', 840), wind: layer('bandpass', 260) };
    this.drip = this.nextDrip();
  }

  water(){
    const { ctx, out } = this.bed;
    const pan = ctx.createStereoPanner(), hz = 620 + Math.random() * 320;
    pan.pan.value = Math.random() * 1.5 - .75;
    pan.connect(out);
    for (const [delay, level] of [[0, 1], [.16, .22]]){
      const at = ctx.currentTime + delay, osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.frequency.setValueAtTime(hz, at);
      osc.frequency.exponentialRampToValueAtTime(hz * .72, at + .13);
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(settings().dripVolume * level, at + .012);
      gain.gain.linearRampToValueAtTime(0, at + .13);
      osc.connect(gain).connect(pan);
      osc.start(at);
      osc.stop(at + .14);
      if (delay) osc.onended = () => pan.disconnect();
    }
  }

  update(dt){
    const { room } = this, { game } = room, { sound } = game;
    if (game.room !== room || game.net.traveling){ this.stop(); return; }
    const { ctx } = sound;
    if (ctx?.state !== 'running' || !sound.master) return;
    if (!this.bed) this.start(ctx, sound.master);
    if (!this.entered && sound.on){ this.entered = true; cue(game, 'entry'); }
    const { out, cave, fire, wind } = this.bed, T = settings(), now = ctx.currentTime;
    const at = game.player.body, distance = room.ambience?.fireDistance(at) ?? Infinity;
    const smooth = (node, value) => node.gain.setTargetAtTime(value, now, T.ambientFadeSec);
    if (sound.on) smooth(out, room.fight === 'intro' ? T.introAmbient : 1);
    else { out.gain.cancelScheduledValues(now); out.gain.setValueAtTime(0, now); }
    smooth(cave.gain, T.caveVolume);
    const crackle = Math.random() ** 4;
    smooth(fire.gain, T.fireVolume * Math.max(0, 1 - distance / T.fireLightRange) * (.2 + crackle));
    smooth(wind.gain, room.boss?.inRoom?.(at) ? T.windVolume : 0);
    if (sound.on && (this.drip -= dt) <= 0){
      this.water();
      this.drip = this.nextDrip();
    }
  }

  stop(){
    if (!this.bed) return;
    const { ctx, out, cave, fire, wind } = this.bed;
    this.bed = null;
    const end = ctx.currentTime + settings().ambientFadeSec;
    out.gain.cancelScheduledValues(ctx.currentTime);
    out.gain.setValueAtTime(out.gain.value, ctx.currentTime);
    out.gain.linearRampToValueAtTime(0, end);
    for (const layer of [cave, fire, wind]) layer.source.stop(end);
    wind.source.onended = () => out.disconnect();
  }
}
