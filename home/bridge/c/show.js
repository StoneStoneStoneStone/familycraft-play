// The launcher track and bridge riding surfaces sit above the solver's road datum.
export const DECK_SURFACE = .035;

const blend = (a, b, t) => a + (b - a) * t;

// A fixed-step timeline shares the scene's launcher, duck, goal and splash effects.
export function trussShow({ scene, view, result, job, sound, moment, updateForce, done }) {
  const stages = [];
  const stage = (seconds, frame, enter) => stages.push({ seconds, frame, enter });
  const base = job.cfg.HL - .5 + DECK_SURFACE, r = scene.ballRadius(), { path, failure, lift } = result;
  const setBall = (x, y) => scene.moveBall(x - .5, base + y + r);
  const passed = result.outcome === 'pass';
  const blocked = result.outcome === 'boat';
  stage(.55, t => scene.stage.pull(t), () => sound('lever'));

  if (lift) stage(.72, t => view.setLift(lift, t));
  if (job.lane && (!job.hinge || lift || blocked)) stage(1.35, t => scene.moveTrussBoat(t, blocked));
  if (lift) stage(.72, t => view.setLift(lift, 1 - t));
  if (blocked || result.outcome === 'hinge') {
    stage(.35, () => {}, () => moment(result.outcome));
  } else {
    stage(.42, t => {
      const p = scene.stage.tipCup(t);
      scene.moveBall(p.x, p.y);
    });
    const slide = scene.stage.slidePath(r);
    slide.push({ x: scene.stage.footX, y: base + r }, { x: -.5, y: base + r });
    const lengths = [0];
    for (let i = 1; i < slide.length; i++) {
      lengths[i] = lengths[i - 1] + Math.hypot(slide[i].x - slide[i - 1].x, slide[i].y - slide[i - 1].y);
    }
    stage(.95, t => {
      const position = lengths.at(-1) * t;
      const i = Math.min(lengths.findLastIndex(length => length <= position), slide.length - 2);
      const a = slide[i], b = slide[i + 1], part = (position - lengths[i]) / (lengths[i + 1] - lengths[i]);
      scene.moveBall(blend(a.x, b.x, part), blend(a.y, b.y, part));
      scene.stage.tipCup(Math.max(0, 1 - t * 2));
    }, () => { sound('roll'); moment('roll'); });
    let end = { x: 0, y: 0 };
    for (const [index, { a, b, beam }] of path.entries()) {
      if (failure && index > failure.segment && result.outcome !== 'hole') break;
      const limit = failure && result.outcome !== 'hole' && index === failure.segment ? failure.t : 1;
      const samples = result.samples.filter(s => s.segment === index);
      let sampleIndex = -1;
      if (limit > 0) stage(beam.length * limit / 3.6, t => {
        const progress = t * limit;
        const next = samples.findLastIndex(s => s.t <= progress);
        if (next !== sampleIndex) { sampleIndex = next; updateForce(samples[next]?.members || {}); }
        setBall(blend(a.x, b.x, progress), blend(a.y, b.y, progress));
      });
      end = { x: blend(a.x, b.x, limit), y: blend(a.y, b.y, limit) };
    }
    if (passed) {
      const g = scene.stage.goal;
      stage(.45, t => scene.moveBall(blend(end.x - .5, g.dropX, t), base + r));
      stage(.32, t => scene.moveBall(blend(g.dropX, g.x, t), blend(base + r, g.restY(r), t * t)));
      stage(.45, () => {}, () => {
        scene.celebrate();
        moment('pass');
      });
    } else {
      const snap = result.outcome === 'break' || result.outcome === 'wobbly';
      if (snap) stage(.22, t => view.flash(t), () => {
        const sample = result.samples.at(-1);
        if (sample) updateForce(sample.members);
        view.snap(failure.beam);
      });
      stage(.48, t => {
        if (snap) view.setSag(t * t * 2.2);
        setBall(end.x + .44 * t, end.y - 2.4 * t * t);
      }, () => { if (snap) sound('snap'); moment(result.outcome); });
      stage(.36, () => {}, () => scene.splashBall(end.x - .06));
    }
  }
  let index = 0, elapsed = 0;
  return dt => {
    const current = stages[index];
    if (!current) return;
    if (!elapsed) current.enter?.();
    elapsed += dt;
    current.frame(Math.min(1, elapsed / current.seconds));
    if (elapsed < current.seconds) return;
    elapsed = 0;
    index++;
    if (index === stages.length) done();
  };
}
