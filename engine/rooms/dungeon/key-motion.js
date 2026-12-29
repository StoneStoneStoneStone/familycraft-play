export function keyIdle(time, height, bob, period, spin){
  const lift = period > 0 ? bob * Math.sin(time * 2 * Math.PI / period) : 0;
  return { y: height + lift, yaw: time * spin };
}

export function keyFlight(elapsed, duration, arc, from, to){
  const p = duration > 0 ? Math.min(1, elapsed / duration) : 1;
  if (p === 1) return { x: to.x, y: to.y, z: to.z, scale: 0, done: true };
  return {
    x: from.x + (to.x - from.x) * p,
    y: from.y + (to.y - from.y) * p + arc * 4 * p * (1 - p),
    z: from.z + (to.z - from.z) * p,
    scale: 1 - p,
    done: false
  };
}

export function slotNdc(slot, canvas){
  return {
    x: (2 * (slot.left - canvas.left) + slot.width) / canvas.width - 1,
    y: 1 - (2 * (slot.top - canvas.top) + slot.height) / canvas.height
  };
}
