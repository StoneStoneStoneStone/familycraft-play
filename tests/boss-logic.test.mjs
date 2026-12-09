import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';

// Tuning imports browser rendering modules for snapshot and apply.
const tuningUrl = new URL('../engine/data/tuning.js', import.meta.url).href;
const browserModules = {
  '../core/core.js': 'export const store = {};',
  '../entity/things.js': 'export const KINDS = {};',
};
const itemsUrl = new URL('../engine/items/items.js', import.meta.url).href;
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if ((context.parentURL === tuningUrl || context.parentURL === itemsUrl) && specifier === '../world/voxel.js') {
      return { url: 'data:text/javascript,export const BLOCKS = []; export const BLOCK = {};', shortCircuit: true };
    }
    if (context.parentURL === tuningUrl && Object.hasOwn(browserModules, specifier)) {
      return { url: 'data:text/javascript,' + encodeURIComponent(browserModules[specifier]), shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
const { TUNING, apply } = await import(tuningUrl).finally(() => hooks.deregister());

const expected = {
  dungeon: { ringSec: 10, goFirstSec: 20, repeatCoins: 15, chestCoins: 5, critters: 3, firstWinBones: 3, firstWinApples: 3, firstWinCoins: 20, repeatBonesMin: 1, repeatBonesMax: 2 },
  boss: { scale: 2.2, hp: 96, guestDamageCap: 9, hpPerExtra: .5, hitDamageCap: 6, backMult: 1.5, backDeg: 160, telegraph: 1.6, dizzySec: 3, reviveSec: 2, soloReturnSec: 4, touchDmg: 0, boneDmg: 1, spinDmg: 1, minionHp: 1, minions: 3, speed: 1.6, boneRange: 7, boneWidth: 1, spinRange: 3.2, restSec: 2, phase2Hp: .5, phase2PauseSec: 2, returnWarnSec: 1.2, spinAfterBoneCycles: 1, phase2SpeedMult: 1.15 },
};

test('dungeon and boss tuning match the defaults', () => {
  for (const [group, defaults] of Object.entries(expected)) {
    assert.deepEqual(TUNING[group], defaults);
  }
});

test('admin TUNE_TH labels every dungeon and boss setting', () => {
  const admin = readFileSync(new URL('../admin.html', import.meta.url), 'utf8');
  const labels = admin.match(/^const TUNE_TH = \{[\s\S]*?\};(?:\r?\nObject\.assign\(TUNE_TH, \{[^\n]*\}\);)*/m)?.[0] ?? '';
  for (const [group, defaults] of Object.entries(expected)) {
    for (const key of [group, ...Object.keys(defaults)].filter(key => key !== "scale")) {
      assert.match(labels, new RegExp(`\\b${key}:'`), `Missing Thai tuning label for ${group}.${key}`);
    }
  }
});

test('boss scale has a group-specific Thai tuning label', () => {
  const admin = readFileSync(new URL('../admin.html', import.meta.url), 'utf8');
  assert.match(admin, /TUNE_TH\.bossFields[^\n]*scale:'ขนาดบอส \(เท่า\)'/u);
});

const { BossBrain, bossHp, hitDamage, inArea, isBackHit, pickTarget } = await import('../engine/rooms/dungeon/boss-logic.js');

const T = TUNING.boss;
const boss = { x: 0, z: 0, face: 0 };
const player = (id, z, balloon = false) => ({ id, x: 0, z, balloon });
const context = (players) => ({ boss, players, lastHitBy: null });
const chase = () => {
  const brain = new BossBrain(T, () => 0);
  brain.state = 'chase';
  return brain;
};

test('hpScales', () => {
  assert.equal(bossHp(T, 1), 96);
  assert.equal(bossHp(T, 4), 240);
  assert.equal(bossHp({ ...T, hp: 41 }, 2), 62);
});

test('backZone', () => {
  const fromAngle = (deg) => ({ x: Math.sin(deg * Math.PI / 180), z: Math.cos(deg * Math.PI / 180) });
  assert.equal(isBackHit(boss, { x: 0, z: -2 }, 200), true);
  assert.equal(isBackHit(boss, { x: 0, z: 2 }, 200), false);
  assert.equal(isBackHit(boss, fromAngle(85), 200), true);
  assert.equal(isBackHit(boss, fromAngle(75), 200), false);
});

test('backZoneDefaultsToTuning', () => {
  const from = { x: 0, z: -2 };
  assert.equal(isBackHit(boss, from), true);
  assert.equal(isBackHit(boss, { x: 0, z: 2 }), false);
});

test('backDamage', () => {
  assert.equal(hitDamage(T, 20, true, 1.25, 'chase'), 6);
  assert.equal(hitDamage(T, 20, true, 1.25, 'dizzy'), 11.25);
  assert.equal(hitDamage(T, 3, true, 1.25, 'dizzy'), 5.625);
  assert.equal(hitDamage(T, 3, false, 1.25, 'dizzy'), 3);
});

test('aggro', () => {
  const near = player('near', 2);
  const far = player('far', 5);
  assert.equal(pickTarget(boss, [near, far], 'far'), 'far');
  assert.equal(pickTarget(boss, [near, { ...far, balloon: true }], 'far'), 'near');
  assert.equal(pickTarget(boss, [{ ...near, balloon: true }]), null);
});

test('telegraphFirst', () => {
  const brain = chase();
  const ctx = context([player('target', T.boneRange)]);
  const events = brain.step(0, ctx);
  assert.deepEqual(events.map(({ type, move }) => [type, move]), [['tele', 'bone']]);
  assert.deepEqual(brain.step(T.telegraph * .75, ctx), []);
  const [attack] = brain.step(T.telegraph * .25, ctx);
  assert.equal(attack.type, 'attack');
  assert.equal(attack.move, 'bone');
  assert.equal(attack.area.len, T.boneRange);
  assert.equal(attack.pass, 1);
  assert.deepEqual(brain.step(T.restSec, ctx), [
    { type: 'tele', move: 'bone', x: 0, z: 0, face: 0, len: T.boneRange, pass: 2 },
  ]);
  assert.deepEqual(brain.step(T.returnWarnSec / 2, ctx), []);
  const [returnAttack] = brain.step(T.returnWarnSec / 2, ctx);
  assert.deepEqual(returnAttack, { ...attack, pass: 2 });
  assert.deepEqual(brain.step(T.restSec * .5, ctx), []);
  assert.deepEqual(brain.step(T.restSec * .5, ctx), []);
  ctx.players[0].z = T.spinRange;
  assert.equal(brain.step(0, ctx)[0].move, 'spin');
});

test('spinThenDizzy', () => {
  const brain = chase();
  const ctx = context([player('target', T.spinRange)]);
  assert.equal(brain.step(0, ctx)[0].move, 'spin');
  assert.deepEqual(brain.step(T.telegraph, ctx), []);
  assert.equal(brain.state, 'spin');
  assert.deepEqual(brain.step(0, ctx), [
    { type: 'attack', move: 'spin', area: { x: 0, z: 0, r: T.spinRange } },
    { type: 'dizzy' },
  ]);
  assert.equal(brain.state, 'dizzy');
  assert.deepEqual(brain.step(T.dizzySec * .75, ctx), []);
  assert.equal(brain.state, 'dizzy');
  brain.step(T.dizzySec * .25, ctx);
  assert.notEqual(brain.state, 'dizzy');
});

test('boneUsesTunedWidth', () => {
  const brain = new BossBrain({ ...T, boneWidth: 2.5 });
  const ctx = context([player('target', T.boneRange)]);
  brain.step(0, ctx);
  assert.equal(brain.step(T.telegraph, ctx)[0].area.w, 2.5);
});

test('partyHpBeforeFirstStep', () => {
  const brain = new BossBrain(T, undefined, 4);
  assert.equal(brain.maxHp, 240);
  assert.deepEqual(brain.hurt(40), []);
  assert.equal(brain.hp, 200);
  brain.step(0, context([player('first', 8)]));
  assert.equal(brain.hp, 200);
  assert.equal(brain.maxHp, 240);
});

test('phase 2 finishes the current action, stomps, and holds while minions live', () => {
  const brain = new BossBrain(T);
  const ctx = context([player('first', 2), player('second', 9)]);
  assert.equal(brain.step(0, ctx)[0].move, 'spin');
  assert.equal(brain.maxHp, bossHp(T, 2));
  assert.deepEqual(brain.hurt(brain.maxHp * T.phase2Hp), []);
  brain.step(T.telegraph, ctx);
  assert.equal(brain.step(0, ctx)[0].move, 'spin');
  assert.deepEqual(brain.step(T.dizzySec, ctx), [{ type: 'stomp' }]);
  assert.deepEqual(brain.step(T.phase2PauseSec / 2, ctx), []);
  assert.deepEqual(brain.hurt(1), []);
  assert.deepEqual(brain.step(T.phase2PauseSec / 2, ctx), [{ type: 'summon', n: T.minions }]);
  assert.deepEqual(brain.step(20, { ...ctx, minionsAlive: true }), []);
  assert.deepEqual(brain.hurt(1), []);
  assert.equal(brain.step(0, ctx)[0].move, 'spin');
  assert.equal(brain.speed, T.speed * T.phase2SpeedMult);
});

test('crossing below the threshold during chase starts the stomp before another attack', () => {
  const brain = new BossBrain(T, undefined, 1);
  const ctx = context([player('first', 2)]);
  brain.hurt(brain.maxHp * T.phase2Hp - 1);
  brain.hurt(2);
  assert.deepEqual(brain.step(0, ctx), [{ type: 'stomp' }]);
});

test('sulkThenDead', () => {
  const brain = new BossBrain(T);
  assert.deepEqual(brain.hurt(brain.hp), [{ type: 'sulk' }]);
  assert.equal(brain.state, 'sulk');
  assert.deepEqual(brain.step(2, context([])), [{ type: 'dead' }]);
  assert.equal(brain.state, 'dead');
  assert.deepEqual(brain.step(2, context([])), []);
});

test('idleWhenNoTarget', () => {
  const brain = chase();
  const ctx = context([player('target', 2)]);
  brain.step(0, ctx);
  ctx.players[0].balloon = true;
  assert.equal(brain.step(T.telegraph, ctx).some(({ type }) => type === 'attack'), false);
  assert.equal(brain.step(T.restSec, ctx).some(({ type }) => type === 'attack'), false);
});

test('attackAreas', () => {
  const circle = { x: 0, z: 0, r: 2 };
  assert.equal(inArea(circle, { x: 2, z: 0 }), true);
  assert.equal(inArea(circle, { x: 2, z: 1 }), false);
  const line = { x: 1, z: 1, face: Math.PI / 2, len: 4, w: 2 };
  assert.equal(inArea(line, { x: 5, z: 2 }), true);
  assert.equal(inArea(line, { x: 5, z: 2.1 }), false);
  assert.equal(inArea(line, { x: 0, z: 1 }), false);
});

test('aggroTieUsesInjectedRandomness', () => {
  const brain = new BossBrain(T, () => .99);
  const ctx = context([player('north', 2), player('south', -2)]);
  brain.state = 'chase';
  assert.equal(brain.step(0, ctx)[0].face, Math.PI);
});

const { ITEMS, RECIPES, Inventory } = await import(itemsUrl);
test('Bone Sword has the card-gated recipe and back-hit bonus', () => {
  const sword = ITEMS.sword_bone;
  assert.equal(sword?.melee.dmg, 3);
  assert.equal(sword.dur, 140);
  assert.deepEqual(RECIPES.find(r => r.out === 'sword_bone'), {
    out: 'sword_bone', n: 1, need: { bone_bud_bone: 6, planks: 1 }, needsCard: 'bonebud',
  });
  assert.equal(hitDamage(TUNING.boss, sword.melee.dmg, true, sword.backBonus, 'dizzy'), 5.625);
});


test('legacy tuning data keeps the gated recipe and updates the back bonus', () => {
  const oldRecipes = [...RECIPES];
  const oldBonus = TUNING.items.swordBoneBackBonus;
  try {
    for (const recipes of [
      [{ out: 'planks', n: 4, need: { log: 1 } }],
      [{ out: 'sword_bone', n: 1, need: { bone_bud_bone: 6, planks: 1 } }],
    ]) {
      apply({ recipes, tuning: { items: { swordBoneBackBonus: 1.5 } } });
      assert.equal(RECIPES.find(r => r.out === 'sword_bone')?.needsCard, 'bonebud');
      assert.equal(ITEMS.sword_bone.backBonus, 1.5);
    }
  } finally {
    RECIPES.splice(0, RECIPES.length, ...oldRecipes);
    TUNING.items.swordBoneBackBonus = oldBonus;
  }
});

test('owning Bone Bud persists once, tracks the unlock, and enables crafting', async () => {
  const { cards, setCardTracker } = await import('../engine/data/cards.js');
  const storage = new Map();
  const events = [];
  const oldStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
  });
  setCardTracker((type, data) => events.push([type, data]));
  try {
    const inv = new Inventory({ emit(){} }, { bone_bud_bone: 6, planks: 1 });
    const recipe = RECIPES.find(r => r.out === 'sword_bone');
    assert.equal(inv.craft(recipe), false);
    assert.equal(inv.count('bone_bud_bone'), 6);
    cards.own('bonebud');
    cards.own('bonebud');
    assert.deepEqual(cards.list(), ['bonebud']);
    assert.equal(storage.get('fc-cards'), '["bonebud"]');
    assert.deepEqual(events, [['card_get', { id: 'bonebud' }]]);
    assert.equal(inv.craft(recipe), true);
    assert.equal(inv.count('sword_bone'), 1);
  } finally {
    setCardTracker(undefined);
    if (oldStorage) Object.defineProperty(globalThis, 'localStorage', oldStorage);
    else delete globalThis.localStorage;
  }
});

test('Hearthstone Vault uses the selected lighting values', () => {
  const light = TUNING.dungeonLight;
  assert.ok(light);
  assert.deepEqual([light.ambientScale, light.hemiScale, light.hemiSky, light.hemiGround, light.fogColor],
    [.42, .5, '#A7C0C5', '#574436', '#292E2D']);
  assert.deepEqual([light.torchColor, light.torchIntensity, light.torchDistance, light.torchDecay, light.torchFlicker],
    ['#FFB66B', 12, 4.5, 2, .05]);
  assert.deepEqual([light.brazierIntensity, light.stoneTint, light.heroFill, light.heroFillDistance, light.heroFillToCamera],
    [6, 1, .8, 3, 1.2]);
  assert.deepEqual([light.stoneUpper, light.stoneBody, light.stoneJoint, light.floorJoint],
    ['#777069', '#625B53', '#4A443E', '#4E5254']);
  assert.deepEqual([light.goldColor, light.goldGlow, light.runeColor, light.runeGlow],
    ['#FFC94D', .22, '#FFD47A', .55]);
});
