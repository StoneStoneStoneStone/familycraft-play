import { TUNING } from '../../data/tuning.js';

export function strike(sound, badge = 1, heavy, random = Math.random()){
  if (!sound.on) return;
  const T = TUNING.bossPunch;
  const rate = 1 + (badge - 1) * T.comboStep + (2 * random - 1) * T.pitchJitter;
  /* owner 2026-12-17: one loud arcade 'โช๊ะ' take; the wooden hit-bone 'ก้อก' clack is gone. Synth layers only if the takes failed to load. */
  if (sound.sample(heavy ? 'boss-crit' : 'boss-hit', { rate, vol:heavy ? T.critVol : T.hitVol })) return;
  sound.noise(T.crackSec, T.crackHz * rate, T.crackVol);
  sound.tone(T.punchHz, T.punchEndHz, T.punchSec, 'sine', heavy ? T.heavyVol : T.punchVol);
}

export function windup(sound, seconds){
  if (!sound.on) return;
  const T = TUNING.bossPunch;
  /* rising whoosh only: the repeated hit-bone rattle read as wooden knocks (owner 2026-12-17) */
  if (!sound.sample('boss-wind', { vol:T.windTakeVol })) sound.sample('swing', { rate:T.windRate, vol:T.windVol });
}

export function attack(sound, move, returning = false){
  if (!sound.on) return;
  const T = TUNING.bossPunch;
  if (move === 'spin'){
    sound.sample('spin', { vol:T.swirlVol });
    sound.sample('swing', { rate:T.windRate, vol:T.swooshVol });
    sound.sample('swing', { rate:T.returnRate, vol:T.swooshVol, delay:T.swirlDelay });
  } else if (move === 'stomp'){
    if (!sound.sample('boss-stomp', { vol:T.stompTakeVol })) sound.sample('slam', { rate:T.stompRate, vol:T.stompVol });
    sound.tone(T.boomHz, T.boomEndHz, T.boomSec, 'sine', T.boomVol);
  } else {
    sound.play('slash', { cue:returning ? 'throwReturn' : 'throwOut', rate:returning ? T.returnRate : 1, vol:T.throwVol });
    const { whistleHz:lo, whistleEndHz:hi } = T;
    sound.tone(returning ? hi : lo, returning ? lo : hi, T.whistleSec, 'sine', T.whistleVol);
  }
}

// Player.hurt already plays the recorded hurt take after dodge and guard checks.
export function hurtFeedback(sound, hp, reduced){
  const T = TUNING.bossPunch, last = hp <= 2;
  if (sound.on && !sound.sample('player-hurt', { vol:T.playerHurtVol * (last ? T.lastVol / T.thudVol : 1) }))
    sound.tone(T.thudHz, T.thudEndHz, T.thudSec, 'triangle', last ? T.lastVol : T.thudVol);
  return { ms:reduced ? 0 : T.hurtFlashMs, kick:reduced ? 0 : last ? T.lastKick : T.hurtKick };
}

// A separate output gain leaves the player's volume slider independent of speech.
export function duckVoice(sound, speaking){
  const { ctx, master } = sound;
  if (!ctx || !master) return;
  if (!sound.voiceDuck){
    if (!speaking) return;
    sound.voiceDuck = ctx.createGain();
    master.disconnect();   /* master feeds the limiter (fx.js), not the speakers directly */
    master.connect(sound.voiceDuck);
    sound.voiceDuck.connect(sound.limiter ?? ctx.destination);
  }
  const T = TUNING.bossPunch;
  sound.voiceDuck.gain.setTargetAtTime(speaking ? T.duckGain : 1, ctx.currentTime, T.duckSec);
}
