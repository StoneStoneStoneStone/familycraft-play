// Band c defaults also serve the stand-alone page. Island overrides merge through bridge/v2/rules.js.
export const TRUSS_DEFAULTS = {
  materials: {
    road: { maxLen: 2, price: 3, w: .16, EA: 2000, T: 12, C: 12, M: 5.5 },
    wood: { maxLen: 2, price: 2, w: .12, EA: 1000, T: 4, C: 6 },
    iron: { maxLen: 3, price: 6, w: .36, EA: 3000, T: 12, C: 12 },
    rope: { maxLen: 4, price: 1, w: .03, EA: 1500, T: 3, C: 0 },
  },
  grid: .5, samplesPerRoad: 4, maxBeams: 36, previewMs: 100, dailyMs: 300, liftAngle: 60,
  stage: { bankHeight: 2, rows: 5, buildDepth: 1.5, buildHeight: 1.5, rockDepth: 1 },
  jobs: {
    c1: { gap: 2, par: 6, budget: 16, beamGoal: 1 },
    c2: { gap: 3, par: 18, budget: 32, beamGoal: 3 },
    c3: { gap: 4, par: 29, budget: 46, beamGoal: 7 },
    c4: { gap: 3, laneLeft: 1, laneRight: 2, par: 24, budget: 44, beamGoal: 5 },
    c5: { gap: 4, anchorDepth: 1.5, par: 39, budget: 64, beamGoal: 4 },
    c6: { gap: 6, towers: 2, par: 34, budget: 56, beamGoal: 8 },
    c7: { gap: 4, towers: 1.5, laneLeft: .5, laneRight: 3.5, par: 38, budget: 48, beamGoal: 6 },
    c8: { gap: 3, towers: 2, laneLeft: .5, laneRight: 1.5, hingeSpan: 1.5, hingeClearance: .45, par: 24, budget: 40, beamGoal: 4 },
  },
};
