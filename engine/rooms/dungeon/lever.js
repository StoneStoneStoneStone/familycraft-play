import { FLOOR } from './layout.js';

export const near = (p, q, radius) => Math.abs(p.y - FLOOR) < 1.5 && Math.hypot(p.x - q.x, p.z - q.z) < radius;

export function leverInReach(lever, p, reach){
  return !!p && !lever.on && near(p, lever, reach * 2);
}

export function pullAction(explore){
  if (explore.blocked() || !explore.allowedLever(explore.game.player.body)) return false;
  explore.send({ k: 'dExplore', id: 'lever' });
  return true;
}

export function leverAngle(elapsed, duration){
  const remaining = duration > 0 ? Math.max(0, 1 - elapsed / duration) : 0;
  return .55 * (2 * remaining ** 2 - 1);
}
