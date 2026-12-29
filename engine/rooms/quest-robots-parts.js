// Robobit and TurBot are rigid pieces on bones (models/robobit-anim.glb, models/turbot-anim.glb), so the unlock quest
// (spec docs/superpowers/specs/2026-12-02-coding-robots-design.md §4) can show each robot as three parts: head, body, legs.
// Pure: no three.js, so tests can run it on the mesh names straight from the GLB.
const RULES = {
  rabbit: { legs: /^rb_(ankle|boot)/, head: /^rb_(head|face|eye|ear|antenna|tooth|fframe)/ },
  turtle: { legs: /^(ankle|wood_foot)/, head: /^(head_case|eye_socket|led_eye|neck_)/ }
};
export const PARTS = ['head', 'body', 'legs'];
// TurBot is found in pieces: his head, his shell and each of his four feet on its own (owner 2026-12-17: the feet lie apart round the island)
export const TPARTS = ['head', 'body', 'leg1', 'leg2', 'leg3', 'leg4'];
// which foot a leg mesh is, from where it sits in TurBot's own frame: back-left, back-right, front-left, front-right
export const legCorner = (x, z) => 'leg' + (1 + (x > 0 ? 1 : 0) + (z > 0 ? 2 : 0));
export function partOf(robot, name){
  const r = RULES[robot]; if (!r) throw new Error('unknown robot ' + robot);
  return r.legs.test(name) ? 'legs' : r.head.test(name) ? 'head' : 'body';
}
// the one screen eye that blinks while a robot is still a pile (spec §4 "Before the quest")
export const BLINK_EYE = { rabbit: /^rb_eye_l$/, turtle: /^led_eye$/ };
