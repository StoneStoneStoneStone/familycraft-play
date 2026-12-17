import assert from 'node:assert/strict';
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';

const base = process.env.BASE || 'http://localhost:8787/';
const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new',
  args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows']
});

let guestBrowser;
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1180, height: 620 });
  function stubSpeech(){
    window.spoken = [];
    speechSynthesis.speak = utterance => window.spoken.push(utterance.text);
    window.played = [];   /* recorded Bone Bud clips: note the file instead of playing it */
    HTMLMediaElement.prototype.play = function(){ window.played.push(this.src); return Promise.resolve(); };
  }
  await page.evaluateOnNewDocument(stubSpeech);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.evaluateOnNewDocument(() => {
    if (localStorage.getItem('fc-profiles')) return;
    localStorage.setItem('fc-profiles', JSON.stringify({
      version: 1, activeId: 'kid', profiles: [{ id: 'kid', role: 'son', name: 'มีโล' }]
    }));
  });
  await page.goto(base + 'game.html?room=dungeon&debug&fresh&profiles', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.school-year-badge', { visible: true });
  await page.click('.dr-pf.add');
  await page.click('.dr-modal [data-id="daughter"]');
  await page.waitForSelector('.school-year-card', { visible: true });
  await page.setViewport({ width: 844, height: 390 });
  const tiles = await page.$$eval('[data-year]', buttons => buttons.map(button => {
    const { width, height, y } = button.getBoundingClientRect();
    return { width, height, y };
  }));
  assert.equal(tiles.length, 8);
  assert.equal(new Set(tiles.map(tile => tile.y)).size, 2);
  assert.ok(tiles.every(tile => tile.width >= 56 && tile.height >= 56));
  await page.click('[data-year-back]');
  await page.click('.school-year-badge');
  await page.click('[data-year="R"]');
  await page.click('[data-year-save]');
  assert.equal(await page.$eval('.school-year-badge', badge => badge.textContent), 'Reception');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('fc-profiles')).profiles[0].year), 'R');

  await page.evaluate(() => {
    const doc = JSON.parse(localStorage.getItem('fc-profiles'));
    delete doc.profiles[0].year;
    localStorage.setItem('fc-profiles', JSON.stringify(doc));
  });
  await page.setViewport({ width: 1180, height: 620 });
  await page.goto(base + 'game.html?room=dungeon&debug&fresh', { waitUntil: 'networkidle0', timeout: 90000 });
  await page.waitForSelector('.school-year-card', { visible: true });
  await page.click('[data-year=R]');
  await page.click('[data-year-save]');
  await page.waitForFunction(() => !document.getElementById('load') && !__g.dressing);
  await page.evaluate(() => {
    const { room, player } = window.__g;
    room.open('bigDoor');
    Object.assign(player.body, { ...room.boss.center, y: 2.01, vy: 0 });
  });
  const dialogue = '.bonebud-dialogue';
  await page.waitForSelector(dialogue, { visible: true });
  async function inspect(target, screen){
    for (const [width,height] of [[1180,620],[844,390]]){
      await target.setViewport({width,height});
      await target.waitForFunction(() => !__g.npcs.tw);
      await target.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.querySelectorAll('.bonebud-dialogue img')].map(img => img.decode()));
      });
      const problem = await target.evaluate(screen => {
        const root = document.querySelector('.bonebud-dialogue');
        const all = selector => [...root.querySelectorAll(selector)];
        const quiz = screen !== 'intro';
        if (!root.querySelector('.npc-replay')) return 'missing speaker';
        if (quiz && (!root.querySelector('.plank') || all('.opt').length !== 3)) return 'missing quiz';
        for (const id of ['joy','bossHp','bar','coins','act'])
          if (getComputedStyle(document.getElementById(id)).visibility !== 'hidden') return 'HUD visible ' + id;
        if (quiz && screen !== 'quizText'){
          const pics = all('.opt img');
          if (pics.length !== 3 || pics.some(i => !i.naturalWidth || !/img\/quiz\/.*\.webp$/.test(i.src))) return 'bad pictures';
        }
        if (screen === 'reveal'){
          if (/คำตอบคือ|the answer is/i.test(root.textContent)) return 'answer line';
          if (all('.mark').length !== 2 || !root.querySelector('[data-result=wrong]') || !root.querySelector('[data-result=right]')) return 'missing feedback';
          for (const mark of all('.mark')){
            const r = mark.getBoundingClientRect();
            if (r.width < 44 || r.height < 44 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) return 'badge bounds';
          }
        }
        if (!root.querySelector('.bust') || !root.querySelector('.who') || !root.querySelector('.question-row')) return 'missing portrait or line';
        const boxes = [];
        for (const el of all('.plank,.question-row,.opt,.bust,.who,.next')){
          const r = el.getBoundingClientRect();
          if (!r.width || !r.height) return 'empty ' + el.className;
          if (r.top < 0 || r.left < 0 || r.bottom > innerHeight || r.right > innerWidth) return 'clipped ' + el.className;
          for (const b of boxes)
            if (r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top) return 'overlap ' + el.className;
          boxes.push(r);
        }
        return null;
      }, screen);
      assert.equal(problem, null, screen + width + ': ' + problem);
      if (screen !== 'reveal'){
        const spoken = await target.evaluate(() => {
          __g.sound.on = true;
          const before = window.spoken.length, clips = window.played.length;
          document.querySelector('.bonebud-dialogue .npc-replay').click();
          /* a recorded clip plays when one exists; otherwise the browser voice reads the line */
          return window.played.length === clips + 1 ? /music\/voice\/bonebud\/.+-(th|en)\.mp3$/.test(window.played.at(-1))
            : window.spoken.length === before + 1 && window.spoken.at(-1) === document.querySelector('.bonebud-dialogue .line').textContent;
        });
        assert.ok(spoken);
      }
      await target.screenshot({path: 'design/dungeon/boss-talk/ui-v2/game-' + screen + '-' + width + '.png'});
    }
    await target.setViewport({width:1180,height:620});
  }
  assert.deepEqual(await page.evaluate(() => window.spoken), []);
  await inspect(page, 'intro');
  const nextUntil = async predicate => page.waitForFunction(predicate, { timeout: 15000, polling: 300 });
  await nextUntil(() => {
    document.querySelector('.bonebud-dialogue .next')?.click();
    return __g.room.fight === 'on';
  });

  assert.equal(await page.$eval('#bossbar', bar => getComputedStyle(bar).visibility), 'visible');
  await page.evaluate(() => {
    const boss = __g.room.boss;
    boss.talk.next = 0;
    boss.brain.state = 'dizzy';
    boss.brain.remaining = boss.T.dizzySec;
    boss.hitFrom(1, __g.player.body, 'me');
  });
  await page.waitForSelector('.bonebud-short', { visible: true });
  assert.equal(await page.evaluate(() => document.body.classList.contains('talking')), false);
  await page.waitForSelector('.bonebud-short', { hidden: true });

  const strike = async () => page.evaluate(() => {
    const boss = __g.room.boss;
    boss.brain.hp = 1;
    boss.hitFrom(5, __g.player.body, 'me');
  });
  for (let springs = 1; springs <= 2; springs++){
    await strike();
    await page.waitForFunction(() => {
      if (document.querySelector('.npc-answer-required')) return true;
      document.querySelector('.bonebud-dialogue .next')?.click();
      return false;
    }, { polling: 300 });
    if (springs === 1) await inspect(page, 'quizPic');
    assert.ok(await page.evaluate(() => document.body.classList.contains('talking') && __g.room.boss.brain.hp === 0));
    const wrong = await page.evaluate(() => {
      const talk = __g.room.boss.talk;
      return talk.scene.order.findIndex(index => index !== talk.facts.get(talk.scene.fact).answer);
    });
    await page.click('.npc-answer-required .opt:nth-child(' + (wrong + 1) + ')');
    if (springs === 1){
      await page.waitForSelector('.bonebud-dialogue .mark');
      await page.evaluate(() => Promise.all(document.querySelector('.bonebud-dialogue').getAnimations({subtree:true}).map(a => a.finished)));
      await inspect(page, 'reveal');
    }
    await page.waitForFunction(springs => {
      document.querySelector('.bonebud-dialogue .next')?.click();
      const boss = __g.room.boss;
      return boss.talk.springs === springs && boss.brain.hp === Math.ceil(boss.brain.maxHp * .25);
    }, { polling: 300 }, springs);
  }
  await strike();
  await page.waitForSelector(dialogue, { visible: true });
  assert.equal(await page.$$('.npc-answer-required .opt').then(choices => choices.length), 0);
  await nextUntil(() => {
    document.querySelector('.bonebud-dialogue .next')?.click();
    return __g.room.fight === 'won';
  });
  /* After the reload into co-op, puppeteer's waitForFunction stops re-checking, so these waits poll by hand. */
  const until = async (target, predicate, arg, ms = 90000) => {
    for (const end = Date.now() + ms; Date.now() < end; await new Promise(resolve => setTimeout(resolve, 300)))
      if (await target.evaluate(predicate, arg).catch(() => false)) return;
    throw new Error('Timed out: ' + predicate);
  };
  await page.goto(base + 'game.html?room=dungeon&debug&fresh&net=wifi', { waitUntil: 'domcontentloaded' });
  for (let tries = 0; !await page.evaluate(() => !!window.__g?.room?.boss && !document.querySelector('#load')).catch(() => false); tries++){
    if (tries > 300) throw new Error('Co-op host page did not load');   /* a manual poll: waitForFunction stalls after this reload */
    await new Promise(resolve => setTimeout(resolve, 300));
  }
  const code = await page.evaluate(async () => {
    __g.profile = { role: 'dad' };
    if (!await __g.net.make()) throw new Error('Could not create co-op room');
    return __g.net.code;
  });
  /* The guest runs in its own browser (as in dungeon-together): a second tab would be hidden and its game loop paused. */
  guestBrowser = await puppeteer.launch({
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: 'new',
    args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu']
  });
  const guest = await guestBrowser.newPage();
  guest.on('pageerror', error => errors.push(error.message));
  await guest.setViewport({ width: 1180, height: 620 });
  await guest.evaluateOnNewDocument(stubSpeech);
  await guest.goto(base + 'game.html?room=dungeon&debug&net=wifi&join=' + code, { waitUntil: 'domcontentloaded' });
  await until(guest, () => window.__g?.room.boss && __g.net.hostId && !document.querySelector('#load'));
  await guest.evaluate(() => {
    __g.profile = { role: 'son', year: 'Y2' };
    __g.player.spawn(__g.room.boss.center.x, __g.room.boss.center.z);
  });
  await until(page, () => [...__g.net.remotes.values()].some(peer => peer.s?.year === 'Y2'));
  await page.evaluate(() => {
    const { room, player } = __g;
    room.open('bigDoor');
    player.spawn(room.boss.center.x, room.boss.center.z);
  });
  await until(page, () => {
    document.querySelector('.bonebud-dialogue .next')?.click();
    return __g.room.fight === 'on';
  });
  assert.equal(await page.evaluate(() => __g.room.boss.talk.year), 'Y2');
  await strike();
  await until(guest, () => !!document.querySelector('.npc-answer-required .opt'));
  await inspect(guest, 'quizText');
  assert.equal(await guest.$$eval('.npc-answer-required .opt img', icons => icons.length), 0);
  const correct = await page.evaluate(() => {
    const talk = __g.room.boss.talk;
    return talk.scene.order.indexOf(talk.facts.get(talk.scene.fact).answer);
  });
  await guest.click('.npc-answer-required .opt:nth-child(' + (correct + 1) + ')');
  await until(page, () => {
    document.querySelector('.bonebud-dialogue .next')?.click();
    return __g.room.fight === 'won';
  });
  await until(guest, () => __g.room.fight === 'won' && __g.room.quizCoins === 5);
  assert.equal(await page.evaluate(() => __g.room.quizCoins), 5);
  assert.deepEqual(errors, []);
  console.log('School-year tiles and saved badge, Bone Bud intro, picture quiz, two springs, collapse, and co-op text quiz and bonus passed.');
} finally {
  await guestBrowser?.close();
  await browser.close();
}
