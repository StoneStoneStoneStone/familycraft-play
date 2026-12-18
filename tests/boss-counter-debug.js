// Loaded only from the debug entry point. Use the live talk, quiz and balloon paths.
import Balloons from '../engine/rooms/dungeon/balloon.js';
import { i18n } from '../engine/core/i18n.js';

export function installCounterDebug(game){
  const update = Balloons.update;
  window.bossTest = async (state, lang = i18n.lang, factId) => {
    if (game.net.on) throw new Error('Use an offline dungeon for the preview.');
    const { room, player } = game, boss = room.boss, talk = boss.talk;
    await talk.ready;
    Balloons.update = update;
    room.resetBalloon();
    talk.reset();
    i18n.set(lang);
    player.spawn(boss.center.x, boss.center.z);
    boss.gate(false);
    room.fight = 'intro';
    boss.finishIntro(game.clock.elapsedTime);
    if (state === 'talk') return boss.startIntro(game.clock.elapsedTime);
    if (state === 'ko' || state === 'ko-coop'){
      if (state === 'ko-coop'){
        // Supply a standing helper only to the rescue simulation, without opening a network room.
        const helper = { pos: { ...boss.center, z: room.doors.bigDoor.z + 1 } };
        Balloons.update = function(g, dt){
          if (!player.balloon) Balloons.update = update;
          return update.call(this, g, dt, player.balloon ? [player, helper] : [player]);
        };
      }
      room.balloon(game, player);
      return;
    }
    const pictures = state === 'quizPic' || state === 'revealPic';
    const fact = talk.facts.get(factId || (pictures ? 'curr-r-01' : 'curr-y2-01'));
    const order = fact.choices.map((_, index) => index);
    boss.brain.hp = 0;
    boss.brain.state = 'sulk';
    talk.open('quiz', fact.id, { pictures, order });
    if (state.startsWith('reveal'))
      talk.answer(talk.scene.seq, state === 'revealRight' ? fact.answer : order.find(i => i !== fact.answer));
  };
}
