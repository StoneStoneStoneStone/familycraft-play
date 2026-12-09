// Overhead chop for the pickaxe and axe (GPT design 2026-12-09, owner: "seen from above, it must chop straight down in front, not out
// to the side"). The KayKit/FC clips keep the legs and the clock; on top of them the right arm is posed by code every frame so the
// tool's working point (pick point, axe edge) follows one path: lifted beside the right of the head, swept forward over to the middle
// while still high, then straight down onto the aim point at the contact moment, a small rebound, and back to the clip.
// Our chibi arms reach about 0.28 blocks, so the lift goes beside the head rather than above the crown (the design's .20 above the
// crown is out of reach): the tool is centred on the way down, before it reaches block height.
import * as THREE from 'three';
import { TUNING } from '../data/tuning.js';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const v = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(V), q = [0, 1, 2, 3].map(Q), UP = new THREE.Vector3(0, 1, 0);
const smooth = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };

/* turn a bone by a world-space rotation */
function turnWorld(bone, qw){ const bw = bone.getWorldQuaternion(q[2]), pi = bone.parent.getWorldQuaternion(q[3]).invert(); bone.quaternion.copy(pi.multiply(qw.clone().multiply(bw))); bone.updateWorldMatrix(false, true); }

/* the head as a ball: centre in the head bone's own space and radius, measured once from the head meshes (hair included) */
export function headBall(m, B, U){
  if (!U.chopHead){ m.updateWorldMatrix(true, true); const box = new THREE.Box3(), hb = new THREE.Box3();
    m.traverse(o => { if (o.isMesh && /_?Head/i.test(o.name + ' ' + (o.parent ? o.parent.name : ''))){ hb.setFromObject(o); box.union(hb); } });
    if (box.isEmpty()) return null; const c = box.getCenter(V()), sz = box.getSize(V()), sc = m.getWorldScale(V()).y;
    U.chopHead = { c: B.head.b.worldToLocal(c.clone()), e: sz.multiplyScalar(.5 / sc) }; }   /* e: half sizes (an egg, not a ball: the hair is wider than the head is tall) */
  const H = U.chopHead, sc = m.getWorldScale(v[9]).y, e = V().copy(H.e).multiplyScalar(sc), c = B.head.b.localToWorld(V().copy(H.c));
  /* how far a point is outside the head (negative = inside), measured along the line to its centre */
  return { c, r: Math.max(e.x, e.z), e, out(p){ const d = V().subVectors(p, c), k = Math.hypot(d.x / e.x, d.y / e.y, d.z / e.z); return k > 1e-6 ? d.length() * (1 - 1 / k) : -Math.min(e.x, e.y, e.z); } }; }

/* which pickaxe/axe swing this frame poses, 0-1 weight, and the tool path keys; null = leave the clip alone */
export function chopWeight(anim, A, it0, SW, ground, dt){
  const C = TUNING.swing?.chop || {}, chopTool = it0.tool === 'pickaxe' || it0.tool === 'axe';
  if (SW && A.pose === 'tool' && (A.tool === 'pickaxe' || A.tool === 'axe') && A.aimPt){
    const u = A.phase ?? 0, cp = A.contactPhase, strike = A.type === 'strike';
    if (A.cw0 === undefined) A.cw0 = strike ? (anim.chopW || 0) : 0;   /* a strike starts from the raised pose the charge held */
    const ua = strike ? 0 : Math.min(cp * .8, (C.raiseSec ?? .17) / A.dur), back = Math.max(.02, (strike ? .07 : .05) / A.dur);
    let w; if (u <= cp) w = strike ? A.cw0 + (1 - A.cw0) * smooth(u / Math.max(.02, cp * .35)) : smooth(u / Math.max(.02, ua * .25));
    else w = 1 - smooth((u - cp - back) / Math.max(.02, 1 - cp - back));
    anim.chopW = w; return { w, u, cp, ua, back, strike }; }
  if (A && A.type === 'charge' && chopTool && ground && it0.farm !== 'water'){ anim.chopW = (anim.chopW || 0) + (1 - (anim.chopW || 0)) * Math.min(1, dt * 5); return { w: anim.chopW, charge: true }; }
  anim.chopW = 0; return null; }

/* pose the right arm (and turn the tool in the fist) so the working point sits on the path */
/* the KayKit clips do not move every bone (the hand): whatever the chop turns there would stay turned after it ends, so the
   hand's own value is kept while no chop runs, put back at the start of each chop frame and once when the chop ends */
export function chopHand(anim, B, U, K){ const h = B.handR && B.handR.b; if (!h) return;
  if (K && K.w > .001){ if (U.handQ0) h.quaternion.copy(U.handQ0); anim.chopOn = true; return; }
  if (anim.chopOn && U.handQ0){ h.quaternion.copy(U.handQ0); h.updateWorldMatrix(false, true); } anim.chopOn = false; U.handQ0 = h.quaternion.clone(); }

export function chopPose(anim, m, B, U, A, K, it, holdId){
  const C = TUNING.swing?.chop || {}; if (!B.armR || !B.foreR || !B.handR || !B.slotR || !B.head) return;
  const face = A.face ?? 0, f = v[0].set(Math.sin(face), 0, Math.cos(face)), r = v[1].set(-f.z, 0, f.x);   /* forward; the player's right */
  /* 0 at the apex, 1 at contact */
  const s = K.charge || K.u <= K.ua ? 0 : K.u <= K.cp ? Math.pow((K.u - K.ua) / Math.max(1e-4, K.cp - K.ua), 1.6) : 1;
  /* the upper body stands as at rest (the clips twist and lean him into the tool), pitched a little: back at a charged apex, forward at contact; the head pitches back to keep looking at the block */
  if (U.idleUp && B.chest){ const deg = Math.PI / 180, pitch = ((K.strike || K.charge ? -5 : 0) * (1 - s) + (C.chestFwd ?? 5) * s) * deg * K.w;
    B.chest.b.quaternion.slerp(U.idleUp[0], K.w); B.head.b.quaternion.slerp(U.idleUp[1], K.w); B.chest.b.updateWorldMatrix(true, true);
    turnWorld(B.chest.b, q[0].setFromAxisAngle(r, -pitch)); turnWorld(B.head.b, q[0].setFromAxisAngle(r, pitch * .8)); }
  m.updateWorldMatrix(true, true); const ball = headBall(m, B, U); if (!ball) return;
  const at = (out, base, x, y, z) => out.copy(base).addScaledVector(r, x).addScaledVector(UP, y).addScaledVector(f, z);
  const G0 = anim.swingGeometry(holdId); if (!G0) return; const L = G0.tip.distanceTo(G0.fist);
  /* the path: apex beside the right of the head, a forward gather still high, then down onto the aim point */
  const lift = K.strike || K.charge ? .06 : 0;
  const P0 = at(V(), ball.c, ball.e.x + (C.apexSide ?? .15), (C.apexUp ?? .25) + lift, -.05);
  const tip = V(), S = B.armR.b.getWorldPosition(V());
  if (K.charge) tip.copy(P0);
  else { const aim = V().fromArray(A.aimPt), u = K.u;
    /* M: centred, in front of the face and still high; the tip arcs round the front of the head from the apex to M, then drops straight onto the aim */
    const fr = f.dot(V().subVectors(aim, ball.c)), M = at(V(), ball.c, 0, (C.frontUp ?? .22) + lift, Math.max(ball.e.z + (C.frontGap ?? .1), fr - .05));
    if (A.aimN){ const n = V().fromArray(A.aimN), out = V().subVectors(M, aim).dot(n); if (out < .06) M.addScaledVector(n, .06 - out); }   /* M stays outside the face it is aimed at, so the drop crosses it on contact */
    if (!A.tip0){ const G = anim.swingGeometry(holdId); A.tip0 = G ? G.tip.toArray() : P0.toArray(); }
    if (K.ua > 0 && u <= K.ua){ const k = smooth(u / Math.max(1e-4, K.ua)), T0 = V().fromArray(A.tip0); tip.lerpVectors(T0, P0, k).addScaledVector(r, Math.sin(Math.PI * k) * .1); }   /* the lift bows a little outward, away from the face */
    else if (u <= K.cp){ const sp = .55;
      if (s < sp){ const k = s / sp, d0 = V().subVectors(P0, ball.c), d1 = V().subVectors(M, ball.c);   /* round the head: angle and distance about its centre, seen from above */
        const a0 = Math.atan2(d0.dot(r), d0.dot(f)), a1 = Math.atan2(d1.dot(r), d1.dot(f)), h0 = Math.hypot(d0.dot(r), d0.dot(f)), h1 = Math.hypot(d1.dot(r), d1.dot(f)), ak = a0 + (a1 - a0) * k, hk = h0 + (h1 - h0) * k;
        at(tip, ball.c, Math.sin(ak) * hk, d0.y + (d1.y - d0.y) * k + Math.sin(Math.PI * k) * .04, Math.cos(ak) * hk); }
      else tip.lerpVectors(M, aim, (s - sp) / (1 - sp)); }
    else { const k = Math.min(1, (u - K.cp) / K.back), e = 1 - Math.pow(1 - k, 3), rb = K.strike ? C.reboundStrike ?? .12 : C.rebound ?? .08; tip.copy(aim).addScaledVector(UP, rb * e).addScaledVector(f, -rb * e * .3); } }   /* bounces up off the block (only a little back: the face is close) */
  /* where the fist goes: on the tool-length ball round the tip, as near as it can be to a comfortable spot by the right shoulder;
     if the handle would pass through the head (hair included) the fist moves forward and out until it clears by C.clear */
  const Qa = at(V(), S, .14, .2, 0), Qc = at(V(), S, 0, -.05, .26), Qp = V().lerpVectors(Qa, Qc, smooth(Math.min(1, s * 1.6)));
  const F = V(), seg = V(), clr = C.clear ?? .04;
  for (let k = 0; k < 12; k++){ F.copy(Qp).sub(tip).normalize().multiplyScalar(L).add(tip); let mn = 9; for (let i = 1; i < 8; i++) mn = Math.min(mn, ball.out(seg.lerpVectors(F, tip, i / 8)));
    if (mn >= clr) break; Qp.addScaledVector(f, .03).addScaledVector(r, .015); }
  const save = [B.armR.b.quaternion.clone(), B.foreR.b.quaternion.clone(), B.handR.b.quaternion.clone(), it.quaternion.clone(), it.position.clone()];
  const pole = V().copy(r).multiplyScalar(1).addScaledVector(f, .6).addScaledVector(UP, -.3).normalize();
  for (let pass = 0; pass < 3; pass++){
    /* two-bone reach: upper arm and forearm (hand and fist ride the forearm) bring the fist slot to F */
    const Sw = B.armR.b.getWorldPosition(v[2]), E = B.foreR.b.getWorldPosition(v[3]), Wp = B.slotR.b.getWorldPosition(v[4]);
    const a = Sw.distanceTo(E), b = E.distanceTo(Wp), d = v[5].copy(F).sub(Sw), dl = Math.max(Math.abs(a - b) + 1e-4, Math.min(a + b - 1e-4, d.length())); d.normalize();
    const ca = (a * a + dl * dl - b * b) / (2 * a * dl), sa = Math.sqrt(Math.max(0, 1 - ca * ca)), perp = v[6].copy(pole).addScaledVector(d, -pole.dot(d)).normalize();
    const Ew = v[7].copy(Sw).addScaledVector(d, a * ca).addScaledVector(perp, a * sa);
    turnWorld(B.armR.b, q[0].setFromUnitVectors(V().subVectors(E, Sw).normalize(), V().subVectors(Ew, Sw).normalize()));
    const E2 = B.foreR.b.getWorldPosition(V()), W2 = B.slotR.b.getWorldPosition(V());
    turnWorld(B.foreR.b, q[0].setFromUnitVectors(W2.sub(E2).normalize(), V().subVectors(F, E2).normalize()));
    /* the wrist turns the tool so it points from the fist at the tip target, its head in the swing plane with the working point leading */
    const G = anim.swingGeometry(holdId); if (!G) break; const want = V().subVectors(tip, G.fist).normalize();
    turnWorld(B.handR.b, q[0].setFromUnitVectors(V().subVectors(G.tip, G.fist).normalize(), want));
    /* roll about `want` so the handle trails the travel: then the working point at its far end leads into the block */
    const mv = V().addScaledVector(UP, -1).addScaledVector(f, .3), sp = shaftDir(it), tgt = mv.addScaledVector(want, -mv.dot(want)).negate();
    sp.addScaledVector(want, -sp.dot(want)); if (sp.lengthSq() > 1e-6 && tgt.lengthSq() > 1e-6){ sp.normalize(); tgt.normalize(); turnWorld(B.handR.b, q[0].setFromAxisAngle(want, Math.atan2(V().crossVectors(sp, tgt).dot(want), sp.dot(tgt)))); } }
  /* last few millimetres: turn the tool in the fist so the working point sits exactly on the path (the grip stays in the hand) */
  { const G = anim.swingGeometry(holdId); if (G){ const slot = B.slotR.b, qw = q[0].setFromUnitVectors(V().subVectors(G.tip, G.fist).normalize(), V().subVectors(tip, G.fist).normalize());
      const pq = slot.getWorldQuaternion(q[1]), ql = q[2].copy(pq).invert().multiply(qw).multiply(pq); it.quaternion.premultiply(ql); it.position.applyQuaternion(ql);
      /* and slide it a little along the handle if the fist stopped short (arm at full reach) */
      const sl = Math.max(-.1, Math.min(.1, tip.distanceTo(G.fist) - G.tip.distanceTo(G.fist))); if (Math.abs(sl) > 1e-4){ const dl = V().subVectors(tip, G.fist).normalize().multiplyScalar(sl).applyQuaternion(q[3].copy(pq).invert()).divideScalar(slot.getWorldScale(V()).x); it.position.add(dl); } } }
  /* blend with the clip */
  const w = K.w; if (w < .999){ const pairs = [[B.armR.b, 0], [B.foreR.b, 1], [B.handR.b, 2]];
    for (const [bn, i] of pairs) bn.quaternion.copy(save[i].slerp(bn.quaternion, w)); it.quaternion.copy(save[3].slerp(it.quaternion, w)); it.position.lerpVectors(save[4], it.position, w); B.armR.b.updateWorldMatrix(false, true); }
  /* how far the tool and fist stay outside the head ball (tests and calibration read it) */
  { const G = anim.swingGeometry(holdId); if (G){ let mn = 9; for (let i = 0; i <= 8; i++){ const p = V().lerpVectors(G.fist, G.tip, i / 8); mn = Math.min(mn, ball.out(p)); } anim.chopClr = mn; anim.chopHeadC = ball.c.toArray(); } }
  anim.chopTip = tip; anim.chopFist = F; }

/* the tool's handle direction in the world: its longest box side, pointing from the grip toward the head */
function shaftDir(it){ if (!it.userData.shaft){ const box = new THREE.Box3(), inv = it.matrixWorld.clone().invert(); const p = V();
    it.traverse(o => { if (!o.isMesh) return; const pa = o.geometry.attributes.position, M = inv.clone().multiply(o.matrixWorld); for (let i = 0; i < pa.count; i += 3) box.expandByPoint(p.fromBufferAttribute(pa, i).applyMatrix4(M)); });
    const sz = box.getSize(V()), ax = sz.x >= sz.y && sz.x >= sz.z ? 0 : sz.y >= sz.z ? 1 : 2, c = box.getCenter(V()).getComponent(ax);
    it.userData.shaft = V().setComponent(ax, c >= 0 ? 1 : -1); }
  return it.userData.shaft.clone().transformDirection(it.matrixWorld); }
