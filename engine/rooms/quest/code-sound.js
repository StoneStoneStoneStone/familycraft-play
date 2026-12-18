import { TUNING } from '../../data/tuning.js';
import { lineClip } from './robot-voice.js';

const contours = {
  greet:[0,.75], puzzled:[.15,.9,.25], stuck:[.65,.08], win:[.15,.55,1]
};
const tapNotes = {move:[700,940], turn:[590,750], control:[345,325], action:[280,570]};

export function createCodeSound(sound){
  const config = TUNING.robotFeedback;
  let talk = null, bed, bedGain, pendingVoice, ticking = false, remaining = 0, lastVoice = -Infinity;
  const tone = (a,b,d,type,volume,delay = 0) => {
    if (volume > 0) sound.tone(a,b,d,type,volume,delay);
  };
  const fx = (name,vol,rate = 1,duration,delay = 0) => {
    const volume = config.effectsVolume * vol;
    if (!volume) return;
    if (!sound.sample(name,{rate,vol:volume,duration,delay})) tone(440*rate,230*rate,.075,'triangle',volume*.3,delay);
  };
  function voice(owner,notes,volume){
    const c = sound.ctx;
    if (!sound.on || c?.state !== 'running' || c.currentTime < lastVoice) return;
    const high = owner === 'rabbit';
    notes.forEach((note,i) => {
      const hz = high ? 650+320*note : 240+165*note;
      tone(hz,hz*1.03,notes.length === 1 ? .035 : .076,'triangle',volume,i*.11);
      if (high) tone(hz,hz*1.025,notes.length === 1 ? .035 : .076,'sine',volume*.55,i*.11);
    });
    lastVoice = c.currentTime + (notes.length === 1 ? .045 : (notes.length-1)*.11+.08);
  }
  // owner 2026-12-09: each robot sounds like a machine of its own. Robobit = light tin feet and a quick high servo;
  // TurBot = oak-block feet and a slow low motor. Both wind their key (ratchet clicks) when a run starts.
  const mech = () => config.effectsVolume * config.mechVolume;
  const click = (at,freq,vol) => sound.noiseAt?.(at,.012,freq,vol);
  function ratchet(owner,delay){
    const c = sound.ctx;
    if (!sound.on || c?.state !== 'running' || !(mech() > 0)) return;
    const high = owner === 'rabbit', clicks = high ? 6 : 4, gap = high ? .055 : .1;
    for (let i = 0; i < clicks; i++){
      const at = c.currentTime + delay + i*gap;
      click(at,high ? 3400 : 1700,mech()*(high ? .5 : .62));
      tone(high ? 2100 : 900,high ? 1800 : 760,.018,'square',mech()*.05,delay+i*gap);
    }
    tone(high ? 1200 : 420,high ? 1700 : 560,.09,'triangle',mech()*.16,delay+clicks*gap);   // spring lets go
  }
  function servo(owner,rise){
    const high = owner === 'rabbit';
    if (high) tone(rise ? 980 : 1320,rise ? 1420 : 940,.06,'sawtooth',mech()*.035);
    else tone(rise ? 150 : 210,rise ? 205 : 140,.13,'sawtooth',mech()*.05);
  }
  return {
    ambient(duck){
      const c = sound.ctx;
      if (c?.state !== 'running') return;
      if (pendingVoice){
        const [owner,emotion] = pendingVoice;
        pendingVoice = null;
        if (!duck) voice(owner,contours[emotion],config.voiceVolume);
      }
      if (!bed && sound.on && config.ambientVolume > 0){
        bed = c.createBufferSource();
        bed.buffer = c.createBuffer(1,c.sampleRate*2,c.sampleRate);
        const data = bed.buffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random()*2-1;
        const filter = c.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 260;
        bedGain = c.createGain();
        bedGain.gain.value = 0;
        bed.loop = true;
        bed.connect(filter).connect(bedGain).connect(sound.master);
        bed.start();
      }
      if (!bedGain) return;
      const target = sound.on ? config.ambientVolume * (duck ? .18 : 1) : 0;
      if (target !== this.ambientTarget){
        this.ambientTarget = target;
        bedGain.gain.setTargetAtTime(target,c.currentTime,target ? .16 : .015);
      }
    },
    tap(color,cmd,placed){
      const [a,b] = tapNotes[color] ?? tapNotes.control;
      fx(placed ? 'place' : 'ui-pop',.23,1,.075);
      tone(a,cmd === 'L' ? a*.74 : b,.055,'sine',config.effectsVolume*.17);
    },
    remove(){ fx('ui-pop',.35,.71,.075); },
    start(){
      fx('ui-pop',.35,1,.08);
      [880,740,650,360,280].forEach((hz,i) => tone(hz,hz*.64,.045,'triangle',config.effectsVolume*.22,i*.047));
      ratchet('rabbit',.12);
      ratchet('turtle',.5);
    },
    voice(owner,emotion){
      if (sound.on && sound.ctx?.state !== 'running') pendingVoice = [owner,emotion];
      else voice(owner,contours[emotion],config.voiceVolume);
    },
    clearVoice(){ pendingVoice = null; if (talk){ talk.pause(); talk = null; } },
    // a recorded Thai line (robot-voice.js); true when one plays, so the panel skips the chirp and the typing blips
    say(owner,th){ const url = lineClip(owner,th); if (!url || !sound.on) return false; const a = talk = new Audio(url); a.volume = config.talkVolume ?? .95; a.play().catch(() => {}); return true; },
    blip(owner,index){ voice(owner,[.25+(index%5)*.12],config.voiceVolume*.3); },
    beginTick(){ ticking = true; remaining = 5; },
    endTick(){ ticking = false; },
    event(name,owner){
      if (ticking && remaining-- <= 0) return;
      const high = owner === 'rabbit';
      switch (name){
        case 'step':
          fx('step-grass',high ? .26 : .4,high ? 1.38 : .76,.13);
          if (high) fx('pickup-metal',.2*config.mechVolume,1.9,.06);   // tin foot
          else fx('step-wood',.42*config.mechVolume,.72,.1);           // oak block foot
          servo(owner,true);
          break;
        case 'turn': fx('spin',.4,high ? 1.4 : .93,.12); servo(owner,false); break;
        case 'hop': fx('jump',.48); break;
        case 'push': sound.noise(.14,480,config.effectsVolume*.28); fx('slam',.23,.89,.13,.12); break;
        case 'fill': fx('place',.38,.7); fx('ting',.28,1,.13,.075); break;
        case 'bump': fx('slam',.43,1.25,.12); break;
        case 'plate': fx('place',.29,1.1); fx('ting',.22,.93,.12,.055); break;
        case 'carrot': fx('ting',.36,1.3,.22); fx('ui-pop',.24,1,.09,.08); break;
      }
    },
    win(){ fx('levelup',.7,1,undefined,.18); },
    star(index){ const hz = [660,830,1047][index]; tone(hz,hz,.17,'sine',config.effectsVolume*.4); },
    destroy(){ bed?.stop(); bed?.disconnect(); bedGain?.disconnect(); }
  };
}
