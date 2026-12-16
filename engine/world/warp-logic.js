// Warp cube rules with no three.js, so node tests can check them (tests/warp-cube.test.mjs)

/* how strongly the cube answers the player: 0 at the edge of the glow radius, 1 at touching distance, eased (smoothstep) */
export function glowNear(dist, T){
  const a = T.interactRadiusBlocks, b = T.glowRadiusBlocks, u = Math.min(1, Math.max(0, (b - dist) / Math.max(1e-6, b - a)));
  return u * u * (3 - 2 * u);
}

/* where a new player starts and where a fainted player wakes (island cells): beside the cube, or the old pier start when the admin turns it off */
export function respawnCell(L, opts){ return opts.startAtCube ? [...L.warpCube.spawn] : [...L.spawn]; }
