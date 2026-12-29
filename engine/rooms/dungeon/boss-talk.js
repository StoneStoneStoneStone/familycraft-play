import { i18n } from '../../core/i18n.js';
import { playYear } from '../../core/school-year.js';
import { TUNING } from '../../data/tuning.js';
import { boneBudIcon } from '../../ui/bonebud-icons.js';
import { showLectern, attachSpeaker } from '../../ui/bonebud-lectern.js';
import { canSpeak, factBag, pictureQuiz, quizOutcome } from './boss-talk-logic.js';

export const BONE_BUD = {
  id: 'bonebud', th: 'Bone Bud', en: 'Bone Bud',
  bust: 'img/npc/bonebud/', ext: '.webp', voice: 'music/voice/bonebud/',
  clips: [],
  words: {
    th: { next: 'ต่อไป', close: 'ตกลง', later: 'ไว้ทีหลัง' },
    en: { next: 'Next', close: 'OK', later: 'Later' }
  }
};
const line = (face, th, en) => ({ face, th, en });
const COMBAT_LINES = {
  '01': line('ouch', "ข้าไม่เจ็บหรอก ข้ามีแต่กระดูก!", "Can’t hurt me! I’m all bones!"),
  '02': line('shock', "เดี๋ยว! ข้านับไม่ทัน!", "Wait! I lost count!"),
  '03': line('panic', "เคาะข้าจนเป็นเพลงแล้ว!", "You’re playing a tune on my ribs!"),
  '04': line('shock', "ใครเคาะประตูหลังข้า?", "Who’s knocking on my back door?"),
  '05': line('ouch', "อ๊ะ! ข้าลืมใส่ตาหลัง!", "Oops! Forgot my spare eyes!"),
  '06': line('brag', "ข้าเอาจริงแล้วนะ… มั้ง!", "Time to get serious… I think!"),
  '07': line('tease', "ข้าเรียกเพื่อนมาช่วยนับซี่โครง!", "Pals! Help me count my ribs!"),
  '08': line('panic', "ใครเห็นเข่าข้าบ้าง?", "Has anyone seen my knees?"),
  '09': line('defeat', "แฮ่ก… ข้าไม่มีปอดซะหน่อย!", "Puff… I don’t even have lungs!"),
  '10': line('laugh', "ต๊ะเอ๋! คราวนี้ข้าไวกว่า!", "Peekaboo! I was quicker that time!")
};
const INTRO = [
  { id: 'intro-1', ...line('brag', 'โบนบัดเอง! รู้ทุกอย่าง… เกือบทุกอย่าง!', "I'm Bone Bud! I know everything… almost!") },
  { id: 'intro-name', ...line('tease', 'จะเรียกข้าว่า โบนบัด ก็ได้นะ… แต่ข้าชอบ โบนบั๊ด มากกว่า ฟังดูตลกดี ฮ่าๆๆ!', 'You can call me Bone Bud… but I like Bone Buuud better. Sounds funnier! Ha-ha!') },
  { id: 'intro-2',...line('quiz', 'มาสู้ด้วย มาตอบคำถามด้วย!', "Here to fight? I've got questions too!") }
];
const LAUGH = { id: 'laugh', ...line('laugh', 'ฮ่า! เกือบแล้ว!', 'Ha! Almost!') };
const WIN = { id: 'win', ...line('defeat', 'ถูก! ข้าแค่… เบื่อแล้ว ใช่ เบื่อ!', "Right! I'm just… bored. Yes, bored!") };
const COLLAPSE = { id: 'collapse', ...line('defeat', 'ข้ายังไม่แพ้! พื้นเรียกให้นอน!', "I didn't lose! The floor asked me to lie down!") };
const localized = entry => ({ face: entry.face, text: entry[i18n.lang],
  id: entry.id });
const voiceReady = fetch(new URL('../../data/bonebud-voice.json', import.meta.url))
  .then(response => response.json()).then(stems => {
    if (Array.isArray(stems)) BONE_BUD.clips = stems;
  }).catch(() => {});
const teach = (fact, face = 'brag') => ({ id: fact.id, ...line(face, fact.say_th, fact.say_en) });
const factUrl = new URL('../../data/bonebud-facts.json', import.meta.url);

export class BossTalk {
  constructor(boss){
    this.boss = boss;
    this.game = boss.g;
    this.npc = { def: BONE_BUD, fixedDialogue: true, showCard: showLectern, p: boss.center };
    this.seq = 0;
    this.springs = 0;
    this.next = 0;
    this.nextHit = 0;
    this.pending = -Infinity;
    this.taught = new Set();
    this.quizzed = new Set();
    this.ready = Promise.all([voiceReady, fetch(factUrl).then(response => {
      if (!response.ok) throw new Error('Fact bank unavailable');
      return response.json();
    })]).then(([, facts]) => {
      this.facts = new Map(facts.map(fact => [fact.id, fact]));
    }).catch(() => {});
  }
  get paused(){ return !!this.quizPending || (!!this.scene && this.scene.kind !== 'line'); }

  async start(){
    await Promise.all([this.ready, this.game.ensureSchoolYear?.()]);
    const boss = this.boss;
    if (this.game.room !== boss.room || boss.room.fight !== 'intro') return;
    if (!this.facts?.size){ boss.finishIntro(this.game.clock.elapsedTime); return; }
    this.year = playYear(this.game);
    this.bag = factBag([...this.facts.values()], this.year, localStorage);
    this.open('intro', this.bag.peek()?.id);
  }

  open(kind, fact, extra){
    this.set({ seq: ++this.seq, kind, fact, ...extra });
  }

  set(scene){
    if (!scene && this.scene && !this.game.net.guest) this.seq++;
    if (this.scene?.seq === scene?.seq) return;
    const npcs = this.game.npcs;
    if (npcs.talking === this.npc) npcs.end();
    this.stopShort?.();
    this.stopShort = null;
    this.lineVoice = null;
    this.short?.remove();
    this.short = null;
    this.pendingAnswer = null;
    const wasPaused = this.paused;
    this.scene = scene;
    if (!this.game.net.guest && this.boss.room.fight === 'on'){
      const now = this.game.clock.elapsedTime;
      if (!wasPaused && this.paused) this.pauseAt = now;
      if (wasPaused && !this.paused && this.pauseAt !== undefined){
        this.boss.startedAt += now - this.pauseAt;
        this.pauseAt = undefined;
      }
    }
    this.shown = false;
    this.render();
  }

  receive(scene){
    if (scene && (!Number.isSafeInteger(scene.seq) || scene.seq < this.seq)) return;
    if (scene?.seq > this.seq) this.seq = scene.seq;
    this.set(scene?.kind === 'none' ? null : scene);
  }

  mark(id){
    if (!id) return;
    this.taught.add(id);
    this.bag.consume(id);
  }

  render(){
    const state = this.scene, npcs = this.game.npcs;
    if (!state || this.shown || npcs.talking) return;
    if (state.kind === 'line' && state.joke){
      const entry = COMBAT_LINES[state.joke];
      if (!entry) return;
      const d = this.short = document.createElement('div');
      d.className = 'bonebud-short combat-joke';
      d.innerHTML = '<img alt=""><p role="status" class="line"></p>';
      d.firstChild.src = BONE_BUD.bust + entry.face + BONE_BUD.ext;
      d.lastChild.textContent = entry[i18n.lang];
      const anchor = () => d.style.setProperty('--bar-end', this.boss.ui.bar.getBoundingClientRect().bottom + 'px');
      anchor();
      document.body.append(d);
      window.addEventListener('resize', anchor);
      this.combatVoice(state.joke);
      this.stopShort = () => window.removeEventListener('resize', anchor);
      this.shortUntil = this.game.clock.elapsedTime + TUNING.combatFx.jokeMs / 1000;
      this.shown = true;
      return;
    }
    if (!this.facts) return;
    const fact = this.facts.get(state.fact);
    const english = i18n.lang === 'en';
    const guest = this.game.net.guest;
    if (state.kind === 'line'){
      if (!fact) return;
      const d = this.short = document.createElement('div');
      d.className = 'bonebud-short';
      d.innerHTML = '<img alt=""><p role="status" class="line"></p><button class="npc-replay listen"></button>';
      d.firstChild.src = BONE_BUD.bust + state.face + BONE_BUD.ext;
      const text = fact[i18n.lang];
      d.querySelector('.line').textContent = (state.face === 'ouch' ? (english ? 'Ow! ' : 'โอ๊ย! ') : (english ? 'Did you know? ' : 'รู้ไหม… ')) + text;
      const anchor = () => d.style.setProperty('--bar-end', this.boss.ui.bar.getBoundingClientRect().bottom + 'px');
      anchor();
      document.body.append(d);
      const stop = attachSpeaker(d, this.game, BONE_BUD, fact.id, d.querySelector('.line').textContent);
      this.lineVoice = stop;
      window.addEventListener('resize', anchor);
      this.stopShort = () => { stop(); window.removeEventListener('resize', anchor); };
      this.shortUntil = this.game.clock.elapsedTime + TUNING.bossTalk.lineSec;
      this.shown = true;
      return;
    }
    const pictures = state.pictures ?? pictureQuiz(this.year ?? playYear(this.game));
    const option = index => ({
      label: fact.choices[index][i18n.lang],
      icon: pictures ? boneBudIcon(fact.choices[index].icon) : ''
    });
    let cards;
    const done = () => {
      if (!guest) queueMicrotask(() => {
        if (this.scene === state) this.finish(state);
      });
    };
    if (state.kind === 'intro'){
      cards = [...INTRO, ...(fact ? [teach(fact)] : [])].map(localized);
    } else if (state.kind === 'quiz' && fact){
      cards = state.teach ? [localized(teach(fact, 'tease'))] : [];
      cards.push({
        face: 'quiz', text: fact['q_' + i18n.lang], id: fact.id + '-question',
        choices: state.order.map(index => ({
          ...option(index),
          choose: () => {
            if (guest){
              if (this.pendingAnswer) return;
              this.pendingAnswer = { seq: state.seq, choice: index };
              this.game.net.send({ k: 'bquiz', ...this.pendingAnswer });
              npcs.dlg?.querySelectorAll('.opt').forEach(button => { button.disabled = true; });
            } else this.answer(state.seq, index);
          }
        }))
      });
    } else if ((state.kind === 'spring' || state.kind === 'defeat') && fact && state.order){
      const reveal = {
        face: state.kind === 'spring' ? 'laugh' : 'defeat',
        text: fact['q_' + i18n.lang], id: fact.id + '-question',
        choices: state.order.map(index => ({
          ...option(index),
          picked: index === state.choice,
          result: index === fact.answer ? 'right' : index === state.choice ? 'wrong' : ''
        }))
      };
      cards = state.kind === 'spring' ? [reveal, localized(LAUGH)] : [reveal, localized(WIN)];
    } else if (state.kind === 'defeat'){
      cards = [localized(state.collapse ? COLLAPSE : WIN)];
    }
    if (!cards?.length) return;
    if (state.kind !== 'quiz') cards.at(-1).onOk = done;
    this.shown = true;
    this.boss.ui.intro.hidden = true;
    npcs.talk(this.npc, cards);
  }

  finish(state){
    const boss = this.boss;
    this.set(null);
    if (state.kind === 'intro'){
      this.mark(state.fact);
      boss.finishIntro(this.game.clock.elapsedTime);
      this.next = this.game.clock.elapsedTime + TUNING.bossTalk.speechCooldown;
    } else if (state.kind === 'spring'){
      boss.brain.hp = state.hp;
      boss.brain.rest();
      boss.updateHp();
    }
  }

  zero(){
    // Freeze the sulk timer while the final lesson is still playing.
    if (this.scene?.kind === 'line' && this.scene.fact){
      this.quizPending = true;
      return;
    }
    this.stopCombat?.();
    this.cancelLine();
    const tuning = TUNING.bossTalk;
    if (this.springs >= tuning.maxSprings){
      this.open('defeat', null, { collapse: true });
      return;
    }
    const candidates = [...this.taught].filter(id => !this.quizzed.has(id));
    const taught = candidates[Math.floor(Math.random() * candidates.length)];
    const fallback = this.bag.peek(this.taught) || this.bag.peek(this.quizzed) || this.bag.peek();
    const id = taught || fallback?.id;
    const fact = this.facts.get(id);
    if (!fact) return;
    const order = fact.choices.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--){
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    this.open('quiz', id, { order, teach: !taught, pictures: pictureQuiz(this.year) });
  }

  answer(seq, choice){
    const state = this.scene, tuning = TUNING.bossTalk;
    if (state?.kind !== 'quiz' || state.seq !== seq || !state.order.includes(choice)) return;
    const fact = this.facts.get(state.fact);
    if (state.teach) this.mark(fact.id);
    this.quizzed.add(fact.id);
    const result = quizOutcome(this.springs, choice === fact.answer, this.boss.brain.maxHp, tuning);
    if (result.kind === 'spring'){
      this.springs++;
      this.open('spring', fact.id, { hp: result.hp, order: state.order, pictures: state.pictures, choice });
    } else {
      if (result.bonus) this.boss.room.quizCoins = tuning.coinBonus;
      this.open('defeat', fact.id, { order: state.order, pictures: state.pictures, choice });
    }
  }

  combatVoice(id){
    if (this.paused || this.game.npcs.talking || !this.game.sound.on) return;
    const stop = attachSpeaker(null, this.game, BONE_BUD, 'combat-' + id);
    if (stop) this.stopCombat = stop;
  }

  joke(id, t){
    this.lineEnd = t + TUNING.combatFx.jokeMs / 1000;
    this.open('line', null, { joke: id });
  }

  factDue(t){
    const tuning = TUNING.bossTalk, boss = this.boss;
    return !!this.bag && !boss.minions.some(minion => !minion.dead) && canSpeak({
      state: boss.brain.state, remaining: boss.brain.remaining, now: t, next: this.next, lineSec: tuning.lineSec
    });
  }

  hit(t){ this.pending = t + TUNING.bossTalk.pendingSec; }

  reset(){
    this.quizPending = false;
    this.stopCombat?.();
    this.set(null);
    this.pending = -Infinity;
    this.springs = 0;
    this.taught.clear();
    this.quizzed.clear();
    this.boss.room.quizCoins = 0;
  }

  cancelLine(){
    if (this.scene?.kind === 'line') this.set(null);
    this.pending = -Infinity;
  }

  tick(t){
    if (!this.game.sound.on) this.stopCombat?.();
    this.render();
    if (this.game.net.guest){
      if (this.short && t >= this.shortUntil && !(this.lineVoice?.busy?.() && t < this.shortUntil + TUNING.bossTalk.voiceMaxSec)){ this.stopShort?.(); this.stopShort = null; this.short.remove(); this.short = null; }
      return;
    }
    const tuning = TUNING.bossTalk, boss = this.boss;
    if (this.scene?.kind === 'line'){
      // a fact line stays until Bone Bud finishes saying it (capped), so hits never cut the lesson short
      const speaking = !this.scene.joke && this.lineVoice?.busy?.() && t < this.lineEnd + tuning.voiceMaxSec;
      if (!speaking && (t >= this.lineEnd || (this.scene.joke && this.factDue(t)))){
        if (!this.scene.joke) this.next = Math.max(this.next, t + tuning.afterVoiceSec);
        if (this.shown) this.mark(this.scene.fact);
        this.set(null);
        if (this.quizPending){
          this.quizPending = false;
          return this.zero();
        }
      } else return;
    }
    if (this.paused || boss.room.fight !== 'on' || !this.bag || boss.reentry || boss.brain.hp <= 0 || this.game.talking) return;
    const hit = t <= this.pending && t >= this.nextHit;
    const { state, remaining } = boss.brain;
    if (boss.minions.some(minion => !minion.dead)) return;
    if (!canSpeak({ state, next: this.next, now: t, remaining, lineSec: tuning.lineSec })) return;
    const fact = this.bag.peek(this.taught);
    if (!fact) return;
    this.next = t + tuning.speechCooldown;
    this.lineEnd = t + tuning.lineSec;
    if (hit){
      this.pending = -Infinity;
      this.nextHit = t + tuning.hitCooldown;
    }
    this.open('line', fact.id, { face: hit ? 'ouch' : 'tease' });
  }
}
