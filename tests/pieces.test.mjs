// Build pieces (night hunters Part 2): ids, facing, solidity. Run: node tests/pieces.test.mjs
import assert from 'node:assert/strict';
import { PIECE_DEFS, pieceName, facingFor, normalOf, ROT } from '../engine/world/piece-ids.js';
let pass = 0; const t = (name, f) => { f(); pass++; console.log('ok', name); };
const byId = Object.fromEntries(PIECE_DEFS.map(d => [d.id, d]));
t('namesRoundTrip', () => { for (const d of PIECE_DEFS){ const p = d.piece; assert.equal(pieceName(p.kind, p.f, p.open, p.upper), d.id); } });
t('count', () => assert.equal(PIECE_DEFS.length, 16 + 8 + 2 + 1));
t('openNotSolid', () => { assert.equal(byId.door_lo2.solid, false); assert.equal(byId.door_uo2.solid, false); assert.equal(byId.gate_o1.solid, false); assert.equal(byId.door_lc0.solid, true); assert.equal(byId.window_1.solid, true); });
t('tallFenceAndShutGate', () => { assert.ok(byId.fence.tall); assert.ok(byId.gate_c0.tall); assert.ok(!byId.gate_o0.tall); assert.ok(!byId.door_lc0.tall); });
t('dropsTheItem', () => { assert.equal(byId.door_uc3.drop, 'door'); assert.equal(byId.gate_o2.drop, 'gate'); });
t('facesThePlayer', () => { for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2, .3, 2]){ const f = facingFor(a), n = normalOf(f); assert.ok(n[0] * Math.sin(a) + n[1] * Math.cos(a) < 0, 'a ' + a); } });
t('rotMatchesNormal', () => { for (let f = 0; f < 4; f++){ const r = ROT(f), n = normalOf(f); assert.ok(Math.abs(Math.sin(r) - n[0]) < 1e-9 && Math.abs(Math.cos(r) - n[1]) < 1e-9, 'f ' + f); } });
console.log(pass, 'passed');
