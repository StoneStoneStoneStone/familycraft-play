import * as THREE from 'three';
import { i18n } from '../../core/i18n.js';
import { BOSS_RADIUS, FLOOR } from './layout.js';

const skull = `<path fill="#F5E6D3" stroke="#3A1F08" stroke-width="2" stroke-linejoin="round"
  d="M14 25C6 21 5 11 12 6c0 5 3 8 8 9a30 30 0 0 1 24 0c5-1 8-4 8-9 7 5 6 15-2 19 3 11-3 20-10 22v6h-5v-4h-6v4h-5v-6c-7-2-13-11-10-22Z"/>
  <g fill="#3A1F08"><ellipse cx="24" cy="33" rx="6" ry="7"/><ellipse cx="40" cy="33" rx="6" ry="7"/>
  <path d="m32 38 4 6h-8Z"/></g>
  <g fill="#FFC94D"><circle cx="25" cy="34" r="2.5"/><circle cx="39" cy="34" r="2.5"/></g>`;

const fightSkull = `<svg class="boss-skull" viewBox="5 5 54 50" aria-hidden="true">${skull}</svg>`;
const introShield = `<svg class="vault-icon" viewBox="0 0 72 72" aria-hidden="true">
  <path fill="#A96D32" stroke="#3A1F08" stroke-width="2" d="M36 2 68 13 65 35Q63 58 36 70 9 58 7 35L4 13Z"/>
  <path fill="#E5484D" stroke="#FFC94D" stroke-width="1.5" d="M36 7 63 17 60 35Q58 55 36 65 14 55 12 35L9 17Z"/>
  <g transform="translate(7.2 11) scale(.9)">${skull}</g>
</svg>`;

export function bossUI(skip){
  const bar = document.createElement('section');
  bar.id = 'bossbar';
  bar.hidden = true;
  bar.className = 'vault-frame';
  bar.innerHTML = `<label for="bossHp">${fightSkull}Bone Bud</label><span class="vault-hp-track"><progress id="bossHp"></progress></span>`;
  const hp = bar.querySelector('progress');
  const intro = document.createElement('button');
  intro.id = 'bossIntro';
  intro.type = 'button';
  intro.hidden = true;
  intro.setAttribute('aria-label', i18n.one('ข้ามฉากเปิดตัว / Skip intro'));
  intro.innerHTML = `<span class="boss-card vault-frame">${introShield}<strong>Bone Bud</strong><small data-t="bossSubtitle"></small></span>`;
  intro.addEventListener('click', skip);
  document.body.append(bar, intro);
  i18n.apply(intro);
  return { bar, hp, intro };
}

export function arenaCamera(camera, boss, player, yaw, fraction, t){
  const { V, center } = boss;
  const push = THREE.MathUtils.smoothstep(fraction, 0, 1);
  const dx = boss.x - player.x, dz = boss.z - player.z;
  const heading = dx || dz ? Math.atan2(dx, dz) : yaw;
  const aimWeight = THREE.MathUtils.lerp(V.cameraAim, 1, push);
  const x = player.x + dx * aimWeight, z = player.z + dz * aimWeight;
  const angle = heading - V.cameraSide;
  const frame = boss.cameraFrame ??= { x, z, angle, t };
  const blend = 1 - Math.exp(-V.cameraFollow * Math.max(0, t - frame.t));
  frame.x = THREE.MathUtils.lerp(frame.x, x, blend);
  frame.z = THREE.MathUtils.lerp(frame.z, z, blend);
  const turn = angle - frame.angle;
  frame.angle += Math.atan2(Math.sin(turn), Math.cos(turn)) * blend;
  frame.t = t;

  const sx = -Math.sin(frame.angle), sz = -Math.cos(frame.angle);
  const wall = BOSS_RADIUS - V.runeWidth;
  const anchorScale = Math.min(1, (wall - V.runeWidth) / Math.hypot(frame.x - center.x, frame.z - center.z));
  const ox = (frame.x - center.x) * anchorScale, oz = (frame.z - center.z) * anchorScale;
  const ax = center.x + ox, az = center.z + oz;
  const dot = ox * sx + oz * sz;
  const edge = Math.sqrt(Math.max(0, dot * dot + wall * wall - ox * ox - oz * oz)) - dot;
  const slope = V.cameraHeight / V.cameraRadius;
  const travel = Math.hypot(1, slope);
  const aimY = FLOOR + player.h + V.cameraLift;
  const origin = new THREE.Vector3(ax, aimY, az);
  const wallHit = boss.g.world.raycast?.(origin, new THREE.Vector3(sx, slope, sz), edge * travel);
  const clearance = wallHit ? wallHit.t / travel - V.runeWidth : edge;
  const radius = Math.max(0, Math.min(clearance, V.cameraRadius) - V.cameraPush * push);
  camera.position.set(ax + sx * radius, aimY + slope * radius,
    az + sz * radius);
  camera.lookAt(origin);
}
