import { TUNING } from '../../data/tuning.js';

const distanceSquared = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
const faceToward = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);

export function bossHp(T, players) {
  return Math.ceil(T.hp + T.hp * T.hpPerExtra * Math.max(0, players - 1));
}

export function isBackHit(boss, from, deg = TUNING.boss.backDeg) {
  if (distanceSquared(boss, from) === 0) return false;
  const angle = faceToward(boss, from) - boss.face;
  const offset = Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
  return offset >= Math.PI - deg * Math.PI / 360;
}

export function hitDamage(T, dmg, back, weaponBackBonus = 1, state) {
  const capped = Math.min(dmg, T.hitDamageCap);
  return back && state === 'dizzy' ? capped * T.backMult * weaponBackBonus : capped;
}

export function pickTarget(boss, players, lastHitBy, rand = () => 0) {
  const alive = players.filter((p) => !p.balloon && p.alive !== false);
  if (alive.some((p) => p.id === lastHitBy)) return lastHitBy;

  let nearest = [];
  let best = Infinity;
  for (const p of alive) {
    const distance = distanceSquared(boss, p);
    if (distance < best) {
      best = distance;
      nearest = [p.id];
    } else if (distance === best) {
      nearest.push(p.id);
    }
  }
  if (nearest.length === 0) return null;
  return nearest.length === 1 ? nearest[0] : nearest[Math.floor(rand() * nearest.length)];
}

export function inArea(area, p) {
  if (area.r !== undefined) return distanceSquared(area, p) <= area.r ** 2;
  const dx = p.x - area.x;
  const dz = p.z - area.z;
  const sin = Math.sin(area.face);
  const cos = Math.cos(area.face);
  const along = dx * sin + dz * cos;
  const across = dx * cos - dz * sin;
  const tolerance = Number.EPSILON * Math.max(area.len, area.w);
  return along >= -tolerance && along <= area.len + tolerance && Math.abs(across) <= area.w / 2 + tolerance;
}

export class BossBrain {
  constructor(T, rand = Math.random, players) {
    this.T = T;
    this.rand = rand;
    this.state = 'intro';
    this.hp = this.maxHp = bossHp(T, players ?? 1);
    this.partyInitialized = players !== undefined;
    this.remaining = 0;
    this.summoned = false;
    this.boneCycles = 0;
    this.move = null;
    this.area = null;
    this.balloons = new Set();
  }

  get speed() {
    return this.T.speed * (this.summoned ? this.T.phase2SpeedMult : 1);
  }

  step(dt, { boss, players, lastHitBy, minionsAlive = false }) {
    const { T } = this;
    if (this.state === 'dead') return [];
    this.remaining = Math.max(0, this.remaining - dt);
    if (this.state === 'sulk') {
      if (this.remaining > 0) return [];
      this.state = 'dead';
      return [{ type: 'dead' }];
    }
    if (this.state === 'intro') {
      if (!this.partyInitialized) {
        this.hp = this.maxHp = bossHp(T, players.length);
        this.partyInitialized = true;
      }
      this.state = 'chase';
    }

    const balloons = new Set(players.filter((p) => p.balloon).map((p) => p.id));
    const events = [...balloons].some((id) => !this.balloons.has(id)) ? [{ type: 'cheer' }] : [];
    this.balloons = balloons;
    const targetId = pickTarget(boss, players, lastHitBy, this.rand);

    if (['telegraph', 'bone', 'boneReturn', 'spin'].includes(this.state)) {
      if (targetId === null) {
        this.rest();
      } else if (this.remaining === 0) {
        if (this.state === 'spin') {
          events.push({ type: 'attack', move: 'spin', area: this.area }, { type: 'dizzy' });
          this.state = 'dizzy';
          this.remaining = T.dizzySec;
        } else if (this.state === 'boneReturn') {
          events.push({ type: 'attack', move: 'bone', area: this.area, pass: 2 });
          this.boneCycles++;
          this.rest();
        } else if (this.state === 'bone') {
          this.state = 'boneReturn';
          this.remaining = T.returnWarnSec;
          const { w, ...decal } = this.area;
          events.push({ type: 'tele', move: 'bone', ...decal, pass: 2 });
        } else if (this.move === 'bone') {
          this.state = 'bone';
          // Delay before the boomerang's return pass.
          this.remaining = T.restSec;
          events.push({ type: 'attack', move: 'bone', area: this.area, pass: 1 });
        } else {
          this.state = 'spin';
        }
      }
      return events;
    }

    if (this.state === 'summon') {
      if (this.remaining > 0) return events;
      this.summoned = true;
      this.state = 'hold';
      events.push({ type: 'summon', n: T.minions });
      return events;
    }
    if (this.state === 'hold' && minionsAlive) return events;
    if (this.state === 'dizzy') {
      if (this.remaining > 0) return events;
      this.rest();
    }
    if (!this.summoned && this.hp <= this.maxHp * T.phase2Hp) {
      this.state = 'summon';
      this.remaining = T.phase2PauseSec;
      events.push({ type: 'stomp' });
      return events;
    }
    if (this.remaining > 0) return events;
    this.state = 'chase';
    if (targetId === null) return events;

    const target = players.find((p) => p.id === targetId);
    const distance = distanceSquared(boss, target);
    const { x, z } = boss;
    const face = distance === 0 ? boss.face : faceToward(boss, target);
    if (distance <= T.spinRange ** 2) {
      this.move = 'spin';
      this.boneCycles = 0;
      this.area = { x, z, r: T.spinRange };
    } else if (distance <= T.boneRange ** 2 && this.boneCycles < T.spinAfterBoneCycles) {
      this.move = 'bone';
      this.area = { x, z, face, len: T.boneRange, w: T.boneWidth };
    } else {
      return events;
    }
    const { w, ...decal } = this.area;
    events.push({ type: 'tele', move: this.move, ...decal, face });
    this.state = 'telegraph';
    this.remaining = T.telegraph;
    return events;
  }

  hurt(dmg) {
    if (this.hp === 0 || !(dmg > 0)) return [];
    this.partyInitialized = true;
    this.hp = Math.max(0, this.hp - dmg);
    if (this.hp === 0) {
      this.state = 'sulk';
      this.remaining = Math.min(this.T.restSec, 2);
      return [{ type: 'sulk' }];
    }
    return [];
  }

  rest() {
    this.state = 'chase';
    this.remaining = this.T.restSec;
  }
}
