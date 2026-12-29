export function railTrace(done, previous, current, branches = []){
  const next = new Set(done);
  if (previous) next.add(JSON.stringify(previous));
  for (const {at} of branches) next.add(JSON.stringify(at));
  if (current) next.delete(JSON.stringify(current));
  return next;
}

export function bestAwards(previous, current){
  const total = awards => Number(awards.goal) + Number(awards.par) + Number(awards.prediction);
  return previous && total(previous) > total(current) ? previous : current;
}

export function pinchZoom(start, end, zoomed){
  if (end >= start * 1.15) return true;
  if (end <= start / 1.15) return false;
  return zoomed;
}
