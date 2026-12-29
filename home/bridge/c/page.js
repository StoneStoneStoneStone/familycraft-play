import { createBeaver } from '../beaver.js';
import { createSfx } from '../sfx.js';
import { frameTelemetry, nextJob, saveProgress } from '../v2/game.js';
import { addSticker, albumOf, dayKeyOf, markSketched, replaySearch, wageDue, wasSketched } from '../v2/page-logic.js';
import { tuning } from '../v2/rules.js';
import { createScene } from '../v2/scene.js';
import { createUI } from '../v2/ui.js';
import { buildFrom, goalsC, solutionC, starsC } from './jobs-c.js';
import { addBeam, evaluate, jointAt, jointOf, newBuild, removeBeam } from './truss.js';
import { createTrussView } from './view.js';
import { trussShow } from './show.js';

const MATERIALS = {
  th: { road: 'แผ่นถนน', wood: 'คานไม้', iron: 'คานเหล็ก', rope: 'เชือก' },
  en: { road: 'Road plank', wood: 'Wood beam', iron: 'Iron beam', rope: 'Rope' },
};
const REASON = { break: 'c-overload', wobbly: 'c-wobbly', hole: 'hi7', boat: 'hi8', hinge: 'c-hinge' };
const HIT_RADIUS = 20;
const DRAG_SLOP = 8;

function segmentDistance(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

export function startC({ job, index, daily, lang, shell, store, prevBest }) {
  const en = lang === 'en', cfg = tuning().c;
  const t0 = Date.now(), canvas = document.getElementById('c'), muted = store.getItem('fc-bridge-mute') === '1';
  const sfx = createSfx({ muted: store.getItem('fc-bridge-sfx-off') === '1' });
  sfx.play.matOf = id => build.beams.find(beam => beam.id === id)?.mat;
  sfx.music(true);
  const unlock = e => { if (e.isTrusted) sfx.unlock(); };
  for (const event of ['pointerdown', 'pointerup', 'keydown']) addEventListener(event, unlock, true);

  let toldLongest = false;
  let build = newBuild(job), mode = 'build', tickShow = null, result, pass, posted = false, hintId, selected;
  const gogglesKey = 'fc-bridge-c-goggles';
  let gogglesAvailable = store.getItem(gogglesKey) === '1';
  let tests = 0, goggles = false, capStar = !daily && wasSketched(job.id, store), liveForce = {}, lastFailure = null;
  let drag = null, previewTimer = null, previewLast = -Infinity, ready = false;
  const history = [], goals = goalsC(job);
  const scene = createScene(canvas, job.cfg, {
    band: 'c', ball: job.ball, secret: job.secret, sound: sfx.play, noPhysics: true,
    duckScale: job.hinge ? 1.55 : job.tallBoat ? 1.09 : .95,
    onTick: dt => { view.tick(dt); tickShow?.(dt); },
  });
  const view = createTrussView(scene, canvas, job);
  const telemetry = frameTelemetry();
  shell.start(index);
  const nav = (key, value) => {
    const q = new URLSearchParams(location.search);
    q.set(key, value);
    if (key === 'band') q.delete('job');
    location.search = q.toString();
  };
  const ui = createUI(document.getElementById('ui'), {
    band: 'c', lang, job, jobNo: index + 1, daily, tray: job.tray, muted, sound: sfx.play, ball: job.ball, goals,
    prices: Object.fromEntries(job.tray.map(m => [m, cfg.materials[m].price])),
    album: () => albumOf(store),
    onLever: lever, onUndo: undo, onAgain: again, onHint: hint, onTrash: trash,
    onGoggles() { goggles = !goggles; refresh(); paintForce(liveForce); },
    onMute(on) { beaver.setMuted(on); }, onSfx(off) { sfx.setMuted(off); },
    onBand(b) { post(); store.setItem('fc-band', b); nav('band', b); },
    onReplay() { const q = new URLSearchParams(replaySearch(location.search, index + 1, daily)); q.set('retry', '1'); location.search = q.toString(); },
    onNext(n) { nav('job', n); },
    onBack() { if (beaver.muted) return back(); beaver.say('e1'); setTimeout(back, 2500); },
  });
  const beaver = createBeaver({
    root: document.getElementById('bui'), lang, scene, sfx, band: 'c', safeRect: () => ui.safeRect(),
  });
  function fit() {
    ui.layout();
    scene.setSafeRect(ui.safeRect());
    beaver.relayout();
    view.showLabels(ui.safeRect(), [ui.toastRect(), beaver.anchor?.box]);
  }
  function refresh() {
    ui.setCounter(job.budget - build.coins);
    ui.setMode(mode);
    ui.setUndo(mode === 'build' && !!history.length);
    ui.setGoggles(gogglesAvailable && mode !== 'testing', goggles);
    ui.setStars({ got: mode === 'passed' && pass ? pass.reasons.map(r => r.got) : null, over: build.coins > job.par, used: build.coins, capped: capStar });
    view.setBuildMode(mode === 'build');
    fit();
  }
  function paintForce(force, tint = goggles) {
    liveForce = force;
    view.setForce(tint ? force : {}, goggles);
    view.showLabels(ui.safeRect(), [ui.toastRect(), beaver.anchor?.box]);
  }
  function schedulePreview() {
    if (previewTimer !== null) return;
    const preview = () => {
      previewTimer = null;
      if (mode !== 'build') return;
      previewLast = performance.now();
      const check = evaluate(job, build);
      paintForce(check.peak);
    };
    previewTimer = setTimeout(preview, Math.max(0, cfg.previewMs - (performance.now() - previewLast)));
  }
  function change(next, remember = true) {
    if (remember) history.push(build);
    build = next;
    selected = null;
    lastFailure = null;
    view.clear(); view.setSelection(null); view.sync(build);
    paintForce({}); refresh(); schedulePreview();
  }
  function place(a, b, mat, speak = true) {
    const added = addBeam(build, a, b, mat, job);
    if (added.error) {
      if (added.error === 'budget') { ui.shakeCounter(); if (speak) beaver.say('h5'); }
      else if (speak) ui.say(added.error === 'length' ?
        (en ? 'Try a shorter beam or a different material' : 'ลองใช้คานที่สั้นลงหรือเปลี่ยนวัสดุ') :
        (en ? 'Choose a free spot or another joint' : 'เลือกจุดว่างหรือข้อต่ออื่น'));
      sfx.play('refuse');
      return false;
    }
    sfx.play('beam-place', { m: mat });
    change(added.build);
    view.pop(added.beam.id);
    return true;
  }
  function trash() {
    if (mode !== 'build' || !selected) return false;
    const beam = build.beams.find(b => b.id === selected);
    if (!beam) return false;
    sfx.play('trash');
    change(removeBeam(build, beam));
    return true;
  }
  function undo() {
    if (mode !== 'build' || !history.length) return false;
    sfx.play('undo');
    change(history.pop(), false);
    return true;
  }
  function inspect(beam) {
    selected = beam.id;
    view.setSelection(selected);
    const use = liveForce[beam.id];
    const state = use && ({
      tension: en ? 'tension' : 'แรงดึง', compression: en ? 'compression' : 'แรงอัด',
      slack: en ? 'slack' : 'เชือกหย่อน', neutral: en ? 'bending or unloaded' : 'คานงอหรือไม่มีแรงตามแนวคาน',
    }[use.sign]);
    const force = goggles && use ? ' · ' + Math.round(use.ratio * 100) + '% · ' + state : '';
    ui.say(MATERIALS[lang][beam.mat] + ' · ' + beam.length.toFixed(2).replace(/\.?0+$/, '') + (en ? ' cells' : ' ช่อง') + ' · ' + beam.cost + (en ? ' coins' : ' เหรียญ') + force);
    view.showLabels(ui.safeRect(), [ui.toastRect(), beaver.anchor?.box]);
  }
  const screen = e => ({ x: e.clientX, y: e.clientY });
  function nearJoint(p, radius = HIT_RADIUS) {
    let nearest = null, best = radius + .001;
    for (const j of build.joints) {
      const q = view.project(j), d = Math.hypot(p.x - q.x, p.y - q.y);
      if (d < best) { best = d; nearest = j; }
    }
    return nearest;
  }
  function endPoint(p, start, mat = ui.selected) {
    const step = cfg.grid || .5;
    const nearest = nearJoint(p, Math.min(HIT_RADIUS, scene.cellPx() * step * .45));
    const max = cfg.materials[mat]?.maxLen ?? Infinity;
    const fits = q => Math.hypot(q.x - start.x, q.y - start.y) <= max + 1e-6;
    if (nearest && nearest !== start && fits(nearest)) return nearest;
    const hit = view.point(p.x, p.y);
    if (!hit) return null;
    const snap = q => ({ x: Math.round(q.x / step) * step, y: Math.round(q.y / step) * step });
    const end = snap(hit);
    if (fits(end)) return end;
    // Too long for one beam: stop at the longest grid point on the way, so the next beam starts there.
    const dx = hit.x - start.x, dy = hit.y - start.y, d = Math.hypot(dx, dy);
    for (let len = max; len > step / 2; len -= step / 4) {
      const q = snap({ x: start.x + dx / d * len, y: start.y + dy / d * len });
      if (fits(q) && (q.x !== start.x || q.y !== start.y)) return { ...(jointAt(build, q.x, q.y) || q), clamped: true };
    }
    return end;
  }
  canvas.addEventListener('pointerdown', e => {
    if (drag || !ready || ui.modalOpen() || (mode !== 'build' && mode !== 'result')) return;
    const start = screen(e);
    drag = { id: e.pointerId, a: mode === 'build' ? nearJoint(start) : null, start, moved: false, mat: ui.selected };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (!drag || drag.id !== e.pointerId) return;
    const p = screen(e);
    if (!drag.moved && drag.a && Math.hypot(p.x - drag.start.x, p.y - drag.start.y) >= DRAG_SLOP) sfx.play('drag-start');
    drag.moved ||= Math.hypot(p.x - drag.start.x, p.y - drag.start.y) >= DRAG_SLOP;
    if (drag.moved && drag.a) {
      const target = endPoint(p, drag.a, drag.mat);
      const length = target ? Math.hypot(target.x - drag.a.x, target.y - drag.a.y) : 0;
      const price = Math.ceil(cfg.materials[drag.mat].price * length - 1e-9);
      sfx.stretch(length);
      if (target?.clamped && !drag.clamped) sfx.play('clamp');
      drag.clamped = !!target?.clamped;
      const longest = target?.clamped ? (en ? ' · longest' : ' · ยาวสุดแล้ว') : '';
      const quote = length ? (en ? `${+length.toFixed(2)} cells · ${price} coins` : `${+length.toFixed(2)} ช่อง · ${price} เหรียญ`) + longest : '';
      view.preview(drag.a, target || view.point(p.x, p.y), drag.mat, quote, p);
    }
  });
  function clearDrag() { drag = null; view.preview(null); sfx.stretch(null); }
  canvas.addEventListener('pointercancel', clearDrag);
  addEventListener('orientationchange', clearDrag);
  new MutationObserver(() => { if (drag && ui.modalOpen()) clearDrag(); }).observe(document.body, { childList: true, subtree: true });
  canvas.addEventListener('lostpointercapture', clearDrag);
  canvas.addEventListener('pointerup', e => {
    if (!drag || drag.id !== e.pointerId) return;
    const { a, moved, start, mat } = drag, p = screen(e);
    clearDrag();
    if (ui.modalOpen() || (mode !== 'build' && mode !== 'result')) return;
    if (moved || Math.hypot(p.x - start.x, p.y - start.y) >= DRAG_SLOP) {
      const b = a && endPoint(p, a, mat);
      if (b && (b.x !== a.x || b.y !== a.y) && place(a, { x: b.x, y: b.y }, mat) && b.clamped && !toldLongest) {
        toldLongest = true;
        ui.say(en ? 'That is as long as this beam goes. Drag a new one from its end!' : 'คานยาวได้แค่นี้ ลากอันใหม่ต่อจากปลายคานได้เลย!');
      }
      return;
    }
    const beaverBox = scene.beaverSpot()?.rect;
    if (beaverBox && p.x >= beaverBox.l - 18 && p.x <= beaverBox.r + 18 && p.y >= beaverBox.t - 18 && p.y <= beaverBox.b + 18) {
      if (mode === 'build' && build.beams.length) lever();   // the lever on the platform tests, same as the button
      return;
    }
    let best = HIT_RADIUS, hit;
    for (const beam of build.beams) {
      const d = segmentDistance(p, view.project(jointOf(build, beam.a)), view.project(jointOf(build, beam.b)));
      if (d < best) { best = d; hit = beam; }
    }
    if (hit) {
      if (mode === 'build' && hit.id === selected) trash();
      else inspect(hit);
    } else if (mode === 'build' && scene.snailHit(p.x, p.y)) findCritter();
    else { selected = null; view.setSelection(null); }
  });

  let critterFound = false;
  function findCritter() {
    const id = scene.critterId();
    if (!id || critterFound) return;
    critterFound = true;
    const sticker = addSticker(id, store);
    scene.snailFound();
    if (sticker.added) sfx.play('sticker');
    beaver.say('s1');
    return { sticker: id, added: sticker.added };
  }
  function hint(asked = true) {
    if (mode === 'testing' || mode === 'passed') return;
    // After a failed test Beaver names the problem; an idea or the answer sketch only when the child taps the bulb.
    if (!asked) {
      hintId = REASON[result?.outcome] || job.idea;
      beaver.say(hintId, { queue: true, big: false });
      if (tests >= 2) ui.say(lang === 'en' ? 'Need an idea? Tap the light bulb.' : 'อยากได้ไอเดีย แตะหลอดไฟนะ', 4200);
      return;
    }
    const sketch = tests >= 3;
    const open = () => {
      shell.hint();
      hintId = !tests ? job.idea : tests === 1 ? REASON[result.outcome] : tests === 2 ? job.idea : 'h3';
      if (sketch) {
        capStar = true;
        if (!daily) markSketched(job.id, store);
        view.sketch(solutionC(job)); refresh();
      }
      beaver.say(hintId, { big: true });
    };
    if (sketch && !capStar) ui.confirmSketch(open);
    else open();
  }
  function post() {
    if (!pass || posted || parent === window) return;
    posted = true;
    parent.postMessage(pass.message, location.origin);
  }
  function back() {
    post(); shell.exit(); window.__fcBack();
  }
  function finish() {
    const reasons = starsC(job, build, true, capStar), n = reasons.filter(r => r.got).length;
    const out = shell.complete({ extraMet: n >= 2, secretFound: n >= 3 });
    const seconds = Math.round((Date.now() - t0) / 1000);
    const message = { type: 'fc-bridge-result', job: job.id, band: 'c', passed: true, stars: out.stars, hints: out.hints, seconds, coins: tuning().wage };
    saveProgress(shell, daily ? null : { band: 'c', job: index + 2 });
    telemetry.track('level_complete', { room: 'sg-bridge', level: index, seconds, stars: out.stars, hints: out.hints });
    return { message, reasons };
  }
  function lever() {
    if (!ready || mode !== 'build' || ui.modalOpen()) return null;
    clearDrag();
    if (previewTimer !== null) { clearTimeout(previewTimer); previewTimer = null; }
    tests++;
    if (!gogglesAvailable) {
      gogglesAvailable = true;
      store.setItem(gogglesKey, '1');
    }
    result = evaluate(job, build);
    mode = 'testing'; ui.clearToast(); view.sketch(null); view.clear(); refresh();
    const passed = result.outcome === 'pass';
    telemetry.track('bridge_test', { job: job.id, passed, broken_parts: ['break', 'wobbly'].includes(result.outcome) ? 1 : 0, ball: job.ball });
    if (passed) { shell.right({ block: 'bridge' }); pass = finish(); }
    else shell.wrong({ block: 'bridge' });
    return new Promise(resolve => {
      tickShow = trussShow({
        scene, view, result, job, sound: sfx.play, updateForce: force => paintForce(force, true),
        moment(kind) {
          if (kind === 'roll') beaver.say('g5');
          else if (kind === 'pass') beaver.say('p2');
          else if (kind === 'boat') beaver.say('k1');
          else if (REASON[kind]) beaver.say(REASON[kind], { big: false });
        },
        done() {
          tickShow = null;
          if (passed) {
            mode = 'passed'; post(); refresh();
            if (!daily) markSketched(job.id, store, false);
            if (job.ref) {
              const beams = build.beams.length, beat = build.coins < job.ref.coins || (build.coins === job.ref.coins && beams < job.ref.beams);
              const tie = build.coins === job.ref.coins && beams === job.ref.beams;
              setTimeout(() => ui.say(en ? `You: ${build.coins} coins · ${beams} beams. Uncle: ${job.ref.coins} · ${job.ref.beams}. ${beat ? 'You beat Uncle!' : tie ? 'Same as Uncle!' : 'Try to beat Uncle!'}`
                : `หนู: ${build.coins} เหรียญ · ${beams} คาน  ลุง: ${job.ref.coins} · ${job.ref.beams}  ${beat ? 'ชนะลุงแล้ว!' : tie ? 'เท่าลุงเลย!' : 'ลองชนะลุงดูนะ!'}`, 6000), 600);
            }
            try { sessionStorage.setItem('fc-bridge-retry:' + job.id, JSON.stringify({ build, missed: pass.reasons.filter(r => !r.got).map(r => r.why) })); } catch (e) {}
            const key = 'fc-bridge-daily-paid', dayKey = dayKeyOf();
            const paid = wageDue({ daily, prevBest, paidDay: store.getItem(key), dayKey });
            if (daily && paid) store.setItem(key, dayKey);
            beaver.say(pass.message.stars === 3 ? 'st3' : 'st1', {
              queue: true,
              onClose: () => ui.showResult(pass.message, { next: daily ? null : nextJob('c', index + 1), paid, reasons: pass.reasons }),
            });
          } else {
            mode = 'result';
            lastFailure = result.failure?.beam;
            view.clear();
            if (lastFailure) view.highlight(lastFailure);
            refresh();
            paintForce(result.peak, true);
            hint(false);
          }
          resolve({ passed, outcome: result.outcome });
        },
      });
    });
  }
  function again() {
    if (mode !== 'result') return false;
    beaver.stop();
    mode = 'build';
    scene.resetTruss();
    view.clear(); view.sync(build);
    if (lastFailure) view.highlight(lastFailure);
    refresh(); schedulePreview();
    return true;
  }
  let tutorialHand = null;
  // C1: the ghost hand keeps showing a bolt-to-bolt drag until the child makes the first beam.
  function tutorial() {
    if (job.id !== 'c1' || tutorialHand || build.beams.length) return;
    const a = view.project(job.anchors[0]), b = view.project(job.anchors[2]);
    const hand = document.createElement('div');
    hand.className = 'c-ghost-hand';
    hand.innerHTML = '<svg viewBox="0 0 40 44" fill="#fff2d9" stroke="#794826" stroke-width="2"><path d="M15 3c-3 0-4 2-4 5v17l-4-4c-4-3-8 1-5 5l9 12c2 3 5 4 9 4h7c6 0 10-5 10-12V19c0-4-5-5-7-2v-2c0-4-5-5-7-2v-1c0-4-5-5-7-2V7c0-3 0-4-1-4z"/></svg>';
    document.body.append(hand);
    const pose = p => 'translate(' + (p.x - 13) + 'px,' + (p.y - 4) + 'px)';
    hand.animate([{ transform: pose(a), opacity: 0 }, { transform: pose(a), opacity: .85, offset: .15 },
      { transform: pose(b), opacity: .85, offset: .7 }, { transform: pose(b), opacity: 0, offset: .85 }, { transform: pose(b), opacity: 0 }],
      { duration: 2300, iterations: Infinity });
    tutorialHand = hand;
  }
  function endTutorial() { tutorialHand?.remove(); tutorialHand = null; }
  canvas.addEventListener('pointerdown', () => { if (tutorialHand) tutorialHand.style.visibility = 'hidden'; });
  addEventListener('pointerup', () => setTimeout(() => {
    if (!tutorialHand) return;
    if (build.beams.length) endTutorial();
    else tutorialHand.style.visibility = '';
  }, 400));
  let retryNote = null;
  if (new URLSearchParams(location.search).get('retry') === '1') {
    try {
      const saved = JSON.parse(sessionStorage.getItem('fc-bridge-retry:' + job.id));
      if (saved && Array.isArray(saved.build?.joints) && Array.isArray(saved.build?.beams)) { build = saved.build; retryNote = (saved.missed || [])[0] || null; }
    } catch (e) {}
  }
  view.sync(build); refresh();
  addEventListener('resize', () => requestAnimationFrame(fit));
  document.fonts.ready.then(fit);
  scene.ready.then(() => { ready = true; fit(); });
  ui.showIntro(() => {
    fit();
    beaver.say(daily ? 'd1' : 'g2');
    if (job.id === 'c1') beaver.say('c-drag', { queue: true, onClose: tutorial });
    if (job.ref && !retryNote) setTimeout(() => { if (mode === 'build') ui.say(en ? `Uncle's best: ${job.ref.coins} coins · ${job.ref.beams} beams. Can you beat it?` : `สถิติลุง: ${job.ref.coins} เหรียญ · ${job.ref.beams} คาน ชนะลุงได้ไหม?`, 5200); }, 4500);
    if (retryNote) ui.say((en ? 'Your bridge is back. Try for: ' : 'สะพานเดิมกลับมาแล้ว ลองให้ได้: ') + (retryNote[lang] || retryNote.th).replace(/^(ยังไม่ได้: |Not yet: )/, ''), 6000);
  });

  window.__bridge = {
    band: 'c', job, index, daily, tray: job.tray, scene, ui, beaver, lever, restart: again, hint, undo, findCritter,
    solution: () => solutionC(job),
    project: (x, y) => view.project({ x, y }),
    install(layout) { if (mode === 'build') change(buildFrom(job, layout)); },
    start() { document.querySelector('#bui .bintro .bgo')?.click(); return ui.modalOpen(); },
    ctl: { starGoals: goals, get starReasons() { return pass?.reasons; } },
    state: () => ({ mode, build, hint: hintId, snapped: view.failureShown(), busy: !!tickShow, left: job.budget - build.coins,
      ballShown: job.ball, modal: ui.modalOpen(), cellPx: scene.cellPx(), safe: ui.safeRect(), hud: ui.hudBoxes() }),
  };
}
