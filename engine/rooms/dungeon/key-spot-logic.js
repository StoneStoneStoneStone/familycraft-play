export class KeySpotState {
  constructor(tuning){
    this.tuning = tuning;
    this.elapsed = null;
  }

  get duration(){
    const { pressSec, splitSec, riseSec, glideSec } = this.tuning;
    return pressSec + splitSec + riseSec + glideSec;
  }

  get ready(){ return this.elapsed !== null && this.elapsed >= this.duration; }

  press(){
    if (this.elapsed !== null) return false;
    this.elapsed = 0;
    return true;
  }

  advance(dt){
    if (this.elapsed !== null && !this.ready) this.receive(this.elapsed + dt);
  }

  receive(elapsed){
    if (!Number.isFinite(elapsed) || elapsed < 0) return;
    this.elapsed = Math.min(this.duration, Math.max(this.elapsed ?? 0, elapsed));
  }
}

export function revealPose(state){
  const { pressSec, splitSec, riseSec, glideSec } = state.tuning;
  if (state.ready) return { press: 1, split: 1, rise: 1, glide: 1 };
  if (state.elapsed === null) return { press: 0, split: 0, rise: 0, glide: 0 };
  const elapsed = state.elapsed;
  const phase = (start, seconds) => {
    const p = seconds > 0 ? Math.max(0, Math.min(1, (elapsed - start) / seconds)) : Number(elapsed >= start);
    return p * p * (3 - 2 * p);
  };
  return {
    press: phase(0, pressSec),
    split: phase(pressSec, splitSec),
    rise: phase(pressSec + splitSec, riseSec),
    glide: phase(pressSec + splitSec + riseSec, glideSec)
  };
}

export function plateGlow(open, elapsed, time, period){
  if (!open || elapsed !== null) return 0;
  return period > 0 ? (2 + Math.sin(time * 2 * Math.PI / period)) / 3 : 1;
}
