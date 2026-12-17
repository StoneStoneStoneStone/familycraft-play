import { TUNING } from '../../data/tuning.js';

export const clips = {
  intro: 'Skeletons_Taunt_Longer', idle: 'Skeletons_Idle', walk: 'Skeletons_Walking',
  coil: 'Melee_2H_Attack_Spin', spin: 'Melee_2H_Attack_Spinning', bone: 'Throw', reach: 'Interact',
  crouch: 'Jump_Start', stomp: 'Jump_Land', hit: 'Hit_A', back: 'Hit_B', cheer: 'Cheering',
  down: 'Sit_Floor_Down', dizzy: 'Sit_Floor_Idle', up: 'Sit_Floor_StandUp',
  sulk: 'Sit_Floor_Down', dead: 'Skeletons_Death', fallen: 'Skeletons_Death_Pose',
  customCoil: 'BB_SpinCoil', aim: 'BB_ThrowAim', customStomp: 'BB_Stomp', dazed: 'BB_Dazed'
};

// Stock key times (seconds), sampled on the fitted rig. The hand sweeps forward
// between .6 and .7 in Throw. Spin starts turning just after the .5 coil.
const sample = (beat,time) => ({beat,time});
export function bossMotion(state,p,move,actions = {}){
  const M = TUNING.bossMotion, lead = M.spinLeadMs / 1000;
  const warning = p * 1600;
  if (state === 'telegraph' && move === 'bone')
    return actions[clips.aim] ? sample('aim',p * 1.6) : sample('bone',.6 * Math.min(1,warning / M.drawMs));
  if (state === 'telegraph' || state === 'spin'){
    if (state === 'spin') return sample('spin',lead);
    if (warning >= 1600 - M.spinLeadMs) return sample('spin',lead + (warning - 1600) / 1000);
    return actions[clips.customCoil] ? sample('customCoil',warning / 1000) :
      sample('coil',.5 * Math.min(1,warning / M.coilMs));
  }
  if (state === 'bone'){
    // BB_ThrowAim ends at Throw frame 22. The stock draw ends at frame 18.
    const t = (actions[clips.aim] ? 22/30 : .6) + p * TUNING.boss.restSec;
    if (t < 1.367) return sample('bone',t);
  }
  if (state === 'boneReturn') return sample('reach',.6 * p);
  if (state === 'summon'){
    if (actions[clips.customStomp]) return sample('customStomp',p * 2);
    const left = (1 - p) * 2000;
    return left > M.landMs ? sample('crouch',.2 * Math.min(1,p * 2000 / M.crouchMs)) :
      sample('stomp',.2 * (1 - left / M.landMs));
  }
  if (state === 'dizzy'){
    const elapsed = p * 3000, left = 3000 - elapsed, turn = 667 - M.spinLeadMs;
    if (elapsed < turn) return sample('spin',lead + elapsed / 1000);
    if (actions[clips.dazed]) return sample('dazed',((elapsed - turn) / 1000) % 1.2);
    if (elapsed < turn + M.sitMs) return sample('down',(elapsed - turn) / M.sitMs);
    if (left <= M.standMs) return sample('up',1.133 * (1 - left / M.standMs));
    return sample('dizzy',(elapsed - turn - M.sitMs) / 1000);
  }
  if (state === 'sulk') return sample('sulk',Math.min(1,p * 2));
  if (state === 'dead') return p >= 1 ? sample('fallen',0) : sample('dead',p * 2);
}
