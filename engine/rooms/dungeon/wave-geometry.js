export function lineTo(body, target, range, box){
  const dx = target.x - body.x, dz = target.z - body.z;
  const angle = dx || dz ? Math.atan2(dx, dz) : target.face;
  const x = Math.sin(angle), z = Math.cos(angle);
  const [x0, z0, x1, z1] = box;
  // A ray stops at the first room edge, including across the open entrance.
  const wallX = x > 0 ? x1 : x0, wallZ = z > 0 ? z1 : z0;
  const len = Math.max(0, Math.min(range,
    x ? (wallX - body.x) / x : Infinity,
    z ? (wallZ - body.z) / z : Infinity));
  return [body.x, body.z, body.x + x * len, body.z + z * len, angle];
}

export function pointOnRun(target, ax, az, bx, bz, radius){
  const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz;
  const t = len2 ? Math.max(0, Math.min(1, ((target.x - ax) * dx + (target.z - az) * dz) / len2)) : 0;
  return Math.hypot(target.x - (ax + t * dx), target.z - (az + t * dz)) <= radius;
}
