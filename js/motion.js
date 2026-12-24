/* How the four-legged animals carry themselves. Every foot is planted at a place on the ground and stays there until its turn to step, so nothing slides:
   not when they set off, stop, turn on the spot or cross a slope. Stride length and the change from walk to trot to gallop follow the rules measured
   in real animals (Alexander): both depend on speed squared over leg length times gravity. */
import { M, clamp, lerp, ss, add, sub, mul, dot, len, norm, cross } from './gl.js'; import { tread, deckAt, DK } from './world.js';
const PI = Math.PI, TAU = 2 * PI, R = Math.random, ease = (dt, k) => 1 - Math.exp(-dt * k), frac = x => x - Math.floor(x);
export const LEGS = { HL: 15, FL: 9, HR: 18, FR: 12 }, NAMES_ = Object.keys(LEGS);
const fromTo = (a, b) => { const x = cross(a, b), l = len(x), d = dot(a, b); return l < 1e-6 ? M.id() : M.rot(x, Math.atan2(l, d)); };
const about = (P, h, Rm) => M.mul(P, M.mul(M.tr(h), M.mul(Rm, M.tr(mul(h, -1)))));
const aboutS = (P, h, Rm, k) => k ? M.mul(P, M.mul(M.tr(h), M.mul(M.mul(Rm, new Float32Array([k[0], 0, 0, 0, 0, k[1], 0, 0, 0, 0, k[2], 0, 0, 0, 0, 1])), M.tr(mul(h, -1))))) : about(P, h, Rm);
export const eul = (x, y, z = 0) => { let m = M.rot([0, 1, 0], y); m = M.mul(m, M.rot([1, 0, 0], x)); return z ? M.mul(m, M.rot([0, 0, 1], z)) : m; };
/* two-bone solve in the plane of the leg; bend is +1 to fold forward, -1 to fold back */
function knee(a, c, l0, l1, bend, fwd) { let d = sub(c, a), L = len(d); const mx = (l0 + l1) * .998; if (L > mx) { d = mul(d, mx / L); L = mx; c = add(a, d); } const u = mul(d, 1 / L), x = clamp((l0 * l0 - l1 * l1 + L * L) / (2 * L), -l0, l0), h = Math.sqrt(Math.max(l0 * l0 - x * x, 0)); let p = sub(fwd, mul(u, dot(fwd, u))); p = norm(p); return [add(add(a, mul(u, x)), mul(p, h * bend)), c]; }
const segm = (h0, h1, p0, p1) => { const r = fromTo(norm(sub(h1, h0)), norm(sub(p1, p0))); return M.mul(M.tr(p0), M.mul(r, M.tr(mul(h0, -1)))); };

/* how high each lifts its feet, as a share of leg length: walking, trotting, galloping; and how far the lower leg folds */
const STEP = { deer: { lift: [.13, .20, .30], fold: [1.0, 1.35, 1.7] }, fox: { lift: [.16, .24, .32], fold: [.85, 1.2, 1.5] }, rabbit: { lift: [.22, .22, .22], fold: [0, 0, 0] } };
/* when each foot lands, as a share of the stride */
const WALK = { HL: 0, FL: .25, HR: .5, FR: .75 }, TROT = { HL: 0, FL: .5, HR: .5, FR: 1 }, GALLOP = { HL: 0, FL: .58, HR: .12, FR: .46 };

/* where a foot belongs when the animal simply stands, in its own frame */
function rest(a, n) { const f = n[0] === 'F', sd = n[1] === 'L' ? -1 : 1, r = a.sp.J[f ? 'f' : 'h'][3], g = ss(0, 1, a.graze), j = a.shift && a.shift[n] || [0, 0]; const sp = f && a.kind === 'deer' ? g : 0; return [r[0] * sd + sd * .05 * sp + j[0], r[1], r[2] + sd * .10 * sp + j[1]]; }
const world = (a, p, yaw = a.yaw, x = a.x, z = a.z) => { const c = Math.cos(yaw), s = Math.sin(yaw), q = a.scale; return [x + (p[0] * c + p[2] * s) * q, z + (-p[0] * s + p[2] * c) * q]; };
/* an animal on the dock keeps every foot on the boards, even when it turns round there */
const keep = (a, w) => { if (w[1] > DK.z0 && Math.abs(a.x - DK.x) < DK.w && a.z > DK.z0 && a.z < DK.z1) { w[0] = clamp(w[0], DK.x - DK.w + .07, DK.x + DK.w - .07); w[1] = Math.min(w[1], DK.z1 - .08); } return w; };
export function plant(a) { a.foot = {}; for (const n of NAMES_) { const w = keep(a, world(a, rest(a, n))); a.foot[n] = { x: w[0], z: w[1], s: -1, y: tread(w[0], w[1]), done: false }; } }

/* the level a moving foot is lifted from. Stepping onto boards it is raised before it meets their edge, and stepping off it clears the edge before it comes down */
function under(L) { if (L.e === undefined) return tread(L.x, L.z); if (deckAt(L.fx, L.fz) === null && deckAt(L.tx, L.tz) === null) return tread(L.x, L.z); const a = tread(L.fx, L.fz), b = tread(L.tx, L.tz), k = b > a ? ss(0, .42, L.e) : ss(.58, 1, L.e); return Math.max(lerp(a, b, k), deckAt(L.x, L.z) === null ? tread(L.x, L.z) : -9); }
/* decides which feet are on the ground, and carries the others to where the body will be when they land */
export function gait(a, dt) {
  if (!a.foot) plant(a); const h = a.sp.J.f[0][1] * a.scale, v = a.speed, av = Math.abs(v), Fr = v * v / (9.81 * h), fv = av / Math.sqrt(9.81 * h); a.tr = (a.tr || 0) + (ss(.55, .80, fv) - (a.tr || 0)) * ease(dt, 5); a.ga = (a.ga || 0) + (ss(1.30, 1.75, fv) - (a.ga || 0)) * ease(dt, 6); a.mv = (a.mv || 0) + (ss(.02, .22, fv) - (a.mv || 0)) * ease(dt, 7);
  const lam = Math.max(.62 * h, 2.3 * h * Math.pow(Fr, .3)), beta = a.beta = clamp(.50 * Math.pow(Fr + 1e-4, -.17), .36, .74) * lerp(1, .74, a.ga), rate = av / lam, going = av > .03; a.phase = frac(a.phase + rate * dt);
  const st = STEP[a.kind], slow = Math.sqrt(h / .8); let up = 0; for (const n of NAMES_) if (a.foot[n].s >= 0) up++;
  /* now and then a standing animal eases its weight and resets a foot */
  a.fid = (a.fid === undefined ? 3 + R() * 6 : a.fid) - dt; if (a.fid < 0 && !going) { a.fid = 5 + R() * 9; a.shift = a.shift || {}; a.shift[NAMES_[R() * 4 | 0]] = [(R() - .5) * .10 * h / a.scale, (R() - .5) * .26 * h / a.scale]; } if (going && a.shift) a.shift = null;
  for (const n of NAMES_) {
    const L = a.foot[n], lp = frac(a.phase - lerp(lerp(WALK[n], TROT[n], a.tr), GALLOP[n], a.ga)), N = rest(a, n), here = keep(a, world(a, N)), off = Math.hypot(L.x - here[0], L.z - here[1]); if (off > 2.2 * h && L.s < 0) { L.x = here[0]; L.z = here[1]; }
    if (lp < beta) L.done = false;
    if (L.s < 0) { const far = off > (going ? (n[0] === 'F' ? .47 : .56) : .15) * h; if (going ? (lp >= beta && !L.done) || (far && (up < 2 || fv > .5)) : far && up < 1) { L.s = 0; L.fx = L.x; L.fz = L.z; up++; } }
    if (L.s >= 0) {
      const k = Math.max(going ? rate / (1 - beta) : 0, 1 / ((going ? .50 : .40) * slow)); L.s = Math.min(1, L.s + dt * k); const left = (1 - L.s) / k, ya = a.yaw + (a.om || 0) * left, ym = a.yaw + (a.om || 0) * left * .5, lead = going ? Math.sign(v) * Math.min(lam * beta * .5, (n[0] === 'F' ? .43 : .50) * h) : 0;
      const T = keep(a, world(a, [N[0], 0, N[2] + lead / a.scale], ya, a.x + Math.sin(ym) * v * left, a.z + Math.cos(ym) * v * left)), e = L.s * L.s * (3 - 2 * L.s); L.x = lerp(L.fx, T[0], e); L.z = lerp(L.fz, T[1], e); L.tx = T[0]; L.tz = T[1]; L.e = e;
      if (L.s >= 1) { L.s = -1; L.done = true; L.up = 0; L.e = undefined; } else L.up = Math.sin(PI * Math.pow(L.s, .85)) * h * lerp(lerp(st.lift[0], st.lift[1], a.tr), st.lift[2], a.ga) * (going ? 1 : .55);
    } else L.up = 0;
    L.y = under(L) + L.up;
  }
}

/* rabbits travel in hops: a crouch, a push from the hind legs, a true ballistic arc, forefeet down first, and a give at the end */
export function hop(a, dt, clear) {
  if (!a.foot) plant(a); const h = a.sp.J.f[0][1] * a.scale; a.sq = a.sq || 0; a.sv = a.sv || 0; a.mv = 0; a.tr = a.ga = 0; a.beta = .6; a.hopPitch = a.hopPitch || 0; a.hopY = a.hopY || 0;
  const wantUp = a.standT > 0 && a.want === 0 && !a.hs; if (wantUp) a.standT -= dt; a.up = clamp((a.up || 0) + (wantUp ? 2.6 : -3.4) * dt, 0, 1);
  let crouch = 0, pt = 0; const dy = a.face === undefined ? 0 : wrap(a.face - a.yaw);
  if (!a.hs) {
    a.speed = 0; a.om *= Math.exp(-dt * 30); a.rest = (a.rest || 0) - dt; if (a.vg) { const run = a.want > 2 && a.fast; a.vg *= Math.exp(-dt * (run ? 2 : 24)); if (Math.abs(a.vg) < .02) a.vg = 0; const nx = a.x + Math.sin(a.yaw) * a.vg * dt, nz = a.z + Math.cos(a.yaw) * a.vg * dt; if (clear(nx, nz)) { a.x = nx; a.z = nz; } a.speed = a.vg; } const go = Math.abs(a.want) > .15; if ((go || Math.abs(dy) > .4) && a.rest <= 0 && a.up < .05) { const f = a.want > 2; a.hs = 1; a.ht = 0; a.fast = f; a.v0 = f ? 1.75 : go ? .95 + R() * .35 : .62; a.vx = f ? a.want * 1.1 : a.want < 0 ? -.45 : go ? 1.5 * clamp(a.want, .3, 1) : 0; a.pu = -1; a.y0 = a.yaw; a.y1 = a.yaw + clamp(dy, f ? -1.1 : -.85, f ? 1.1 : .85); }
    else if (!a.vg) gait(a, dt); else for (const n of NAMES_) { a.foot[n].up = 0; a.foot[n].s = -1; a.foot[n].y = tread(a.foot[n].x, a.foot[n].z); }
  }
  if (a.hs === 1) { /* gather, then push: the hind legs open and bring the body up to take-off speed */ const D = .017, Tc = a.fast ? .02 : .075, Tp = 2 * D / a.v0; a.ht += dt; crouch = 1; pt = -.10; if (a.ht > Tc) { if (a.pu < 0) a.pu = a.sq; const u = clamp((a.ht - Tc) / Tp, 0, 1); a.sq = lerp(Math.min(a.pu, -D * .5), 0, u * u); a.sv = 0; crouch = 0; { const nx = a.x + Math.sin(a.yaw) * a.vx * u * dt, nz = a.z + Math.cos(a.yaw) * a.vx * u * dt; if (clear(nx, nz)) { a.x = nx; a.z = nz; } } if (u >= 1) { a.hs = 2; a.ht = 0; a.vg = 0; for (const n of NAMES_) { const L = a.foot[n]; L.fx = L.x; L.fz = L.z; L.s = -1; } } } }
  else if (a.hs === 2) {
    a.ht += dt; const T = 2 * a.v0 / 9.81, k = clamp(a.ht / T, 0, 1), yw = lerp(a.y0, a.y1, ss(0, .85, k)); a.om = (yw - a.yaw) / Math.max(dt, 1e-3); a.yaw = yw; const nx = a.x + Math.sin(a.yaw) * a.vx * dt, nz = a.z + Math.cos(a.yaw) * a.vx * dt; if (clear(nx, nz)) { a.x = nx; a.z = nz; } else a.vx *= .5; a.speed = a.vx; a.hopY = Math.max(0, a.v0 * a.ht - 4.905 * a.ht * a.ht); pt = -.27 * Math.cos(PI * k);
    const left = (T - a.ht), ex = a.x + Math.sin(a.y1) * a.vx * left, ez = a.z + Math.cos(a.y1) * a.vx * left; for (const n of NAMES_) { const f = n[0] === 'F', L = a.foot[n], w = f ? clamp(k / .82, 0, 1) : clamp((k - .10) / .90, 0, 1), N = rest(a, n), G = keep(a, world(a, [N[0], 0, N[2] + ((f ? .10 : .05) * h + a.vx * (a.fast ? .03 : .034)) / a.scale], a.y1, ex, ez)), e = w * w * (3 - 2 * w); L.x = lerp(L.fx, G[0], e); L.z = lerp(L.fz, G[1], e); L.tx = G[0]; L.tz = G[1]; L.e = e; L.up = Math.max(a.hopY * (f ? .55 : .80), 0) + Math.sin(PI * w) * h * (f ? .30 : .22); if (w <= 0 || w >= 1) L.up = 0; L.y = (w <= 0 || w >= 1 ? tread(L.x, L.z) : under(L)) + L.up; }
    if (k >= 1) { a.hs = 0; a.hopY = 0; a.sv -= a.v0 * .62; a.vg = a.vx; a.rest = a.fast && a.want > 2 ? .02 : .12 + R() * .26; if (!a.vx) a.rest = .25; a.speed = a.vx; for (const n of NAMES_) { a.foot[n].up = 0; a.foot[n].e = undefined; a.foot[n].y = tread(a.foot[n].x, a.foot[n].z); } }
  }
  /* the body gives and springs back */
  if (!(a.hs === 1 && a.pu > -1)) for (let i = 0; i < 2; i++) { const d = dt / 2; a.sv += ((-.016 * crouch - a.sq) * 1150 - a.sv * 46) * d; a.sq = clamp(a.sq + a.sv * d, -.030, .012); } a.hopPitch += (pt - a.hopPitch) * ease(dt, 24);
}
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

/* the whole body for this moment */
export function pose(a, dt) {
  const s = a.sp, q = a.scale, B = a.B = a.B || [], rab = a.kind === 'rabbit', J = s.J, H = s.bones, g = ss(0, 1, a.graze), set = (i, m) => { B[i] = m; a.bones.set(m, i * 16); }; if (!a.foot) plant(a);
  const h = J.f[0][1], L_ = J.f[0][2] - J.h[0][2], mv = a.mv || 0, tr = a.tr || 0, ga = a.ga || 0, ph = a.phase, be = a.beta || .6, C = (k, o) => Math.cos(TAU * k * (ph - o)), up = rab ? ss(0, 1, a.up || 0) : 0, alert = ss(0, .5, a.alert), om = a.oms = (a.oms || 0) + ((a.om || 0) - (a.oms || 0)) * ease(dt, 9);
  a.bend = (a.bend || 0) + (clamp(om * .24, -.34, .34) * (rab ? .5 : 1) - (a.bend || 0)) * ease(dt, 6); a.bank = (a.bank || 0) + (clamp(-Math.atan(a.speed * om / 9.81) * .85, -.42, .42) * (rab ? .4 : 1) - (a.bank || 0)) * ease(dt, 7);
  a.M = M.mul(M.tr([a.x, a.y, a.z]), M.mul(M.rot([0, 1, 0], a.yaw), M.mul(M.rot([1, 0, 0], a.pitch), new Float32Array([q, 0, 0, 0, 0, q, 0, 0, 0, 0, q, 0, 0, 0, 0, 1])))); const inv = M.inv(a.M);
  /* walking vaults over each straight leg, so hips and shoulders rise in turn; trotting sinks onto a pair; a gallop rocks once a stride with the back folding and opening */
  const A = lerp(.016, -.030, tr) * (1 - ga) * mv * h * (rab ? 0 : 1), fl = lerp(lerp(WALK.FL, TROT.FL, tr), GALLOP.FL, ga), hip = A * C(2, be / 2), sho = A * C(2, fl + be / 2), G1 = ga * mv, wk = mv * (1 - ga) * (rab ? 0 : 1);
  const breath = Math.sin(a.t * lerp(1.7, 5.5, ga)) * .0022 * (h / .8), rockP = (hip - sho) / L_ + G1 * .10 * C(1, .46), fold_ = G1 * C(1, .02); let ry = breath + hip + G1 * .055 * h * C(1, .93) - (a.drop || 0) + (rab ? ((a.hopY || 0) + (a.sq || 0)) / q : 0), rp = rockP - fold_ * .11 + (rab ? a.hopPitch || 0 : 0); rp = lerp(rp, -1.05, up);
  const sway = rab ? 0 : .012 * h * wk * C(1, .85) + (1 - mv) * .012 * h * Math.sin(a.t * .31 + a.seed * 20) * (1 - g * .5), py = .055 * wk * C(1, 0) - a.bend * .45, cy = .045 * wk * C(1, .25) + a.bend * .55, rz = .030 * wk * C(1, .85);
  let base = M.tr([a.lean * .02 + sway, ry, 0]); if (a.bank) base = M.mul(M.rot([0, 0, 1], a.bank), base); if (a.shake) base = M.mul(base, M.rot([0, 0, 1], a.shake));
  const root = about(base, rab ? [0, .04, -.09] : [0, J.h[0][1], J.h[0][2]], eul(rp + (rab ? .10 : .07) * g, py, rz)); set(0, root); const cp = ({ deer: .24, fox: .20, rabbit: .08 }[a.kind] + (a.dip || 0)) * g + fold_ * (a.kind === 'fox' ? .14 : .19), chest = about(root, H[1], eul(cp, cy - py + a.headYaw * .06, -rz * 1.3)); set(1, chest);
  /* neck and head: they lead into a turn, dip a little with each forefoot, and otherwise keep the eyes level */
  const nod = wk * .030 * C(2, fl + .06) * (1 - tr * .6), lvl = -(rockP - fold_ * .11 + fold_ * .19 + (rab ? a.hopPitch || 0 : 0)) * .8 * (1 - up), sweep = (a.meal ? 0 : 1) * g * (rab ? .10 : .20) * Math.sin(a.t * .53 + a.seed * 30) * (1 - Math.min(1, a.chew > .9 ? 1 : 0)), hy = clamp(a.headYaw * (1 - .7 * g) + clamp(om * .20, -.45, .45) * (1 - g) + sweep, -1.5, 1.5), hp = a.headPitch * (1 - g), bite = g * .045 * Math.max(0, Math.sin(a.t * 4.7)) * Math.max(0, Math.sin(a.t * .9 + 1)) * (rab ? 1.6 : 1), reach = ga * .16;
  const G = { deer: [1.78, .10, -1.08], fox: [1.28, .10, -.68], rabbit: [.78, .20, -.10] }[a.kind], n1 = about(chest, H[2], eul(G[0] * g + nod + hp * .25 + lvl * .4 + reach - .35 * up, hy * .34, 0)), n2 = about(n1, H[3], eul(G[1] * g + hp * .25 + lvl * .3 - .25 * up, hy * .33, 0)), chewY = Math.sin(a.t * 11) * Math.min(1, a.chew), hd = aboutS(n2, H[4], eul(G[2] * g - nod * .8 + hp * .5 + lvl * .3 - reach * .8 + a.pet * -.10 - .3 * up - bite, hy * .33 + (a.shake || 0) * .8, a.pet * .16 * clamp((a.lean || 0) * 4, -1, 1) + (a.tilt || 0) + (a.shake || 0) * 1.3), s.headK); set(2, n1); set(3, n2); set(4, hd);
  /* a feeding animal lowers its head until the muzzle really meets the grass, whatever the slope */
  if (g > .5) { const mz = M.pt(M.mul(a.M, hd), { deer: [0, 1.338, .838], fox: [0, .418, .436], rabbit: [0, .130, .154] }[a.kind]), e = mz[1] - tread(mz[0], mz[2]) - { deer: .050, fox: .022, rabbit: .014 }[a.kind]; a.dip = clamp((a.dip || 0) + clamp(e / h * 3, -.6, .6) * dt, -.18, .24); }
  /* jaw; a rabbit's nose is never still */
  const tw_ = rab ? .055 * Math.sin(a.t * 41) * ss(-.2, .3, Math.sin(a.t * 1.3 + a.seed * 8) + .4) : 0; set(8, about(hd, H[8], eul(.10 * Math.max(chewY, 0) + (a.pant || 0) * (.10 + .05 * Math.sin(a.t * 21)) + tw_, a.kind === 'deer' ? .10 * Math.cos(a.t * 11) * Math.min(1, a.chew) : 0, 0)));
  const eb = (a.pet * -.55 + ga * -.55 + (rab ? -.25 : 0)) * (1 - alert) + (rab ? Math.max(-.25, -(a.hopY || 0) * 3) : 0); for (const [i, sd] of [[5, -1], [6, 1]]) set(i, about(hd, H[i], eul(eb + a.ear[i - 5] * .15, a.ear[i - 5] * .55, sd * a.pet * -.25)));
  const fox = a.kind === 'fox', flick = a.kind === 'deer' ? Math.sin(a.t * 19) * .5 * ss(.80, .95, Math.sin(a.t * .7 + a.seed * 9)) : 0, tw = fox ? wk * .16 * C(1, .3) + Math.sin(a.t * .9) * .12 * (1 - ga) + a.pet * Math.sin(a.t * 7) * .35 - a.bend * .9 : flick + (a.shake || 0) * 2, t1 = about(root, H[7], eul(fox ? .10 + ga * .42 + tr * .14 + G1 * .06 * C(1, .2) : a.kind === 'deer' ? -ga * 1.9 - alert * .5 : 0, tw, 0)); set(7, t1);
  if (fox) { const t2 = about(t1, H[21], eul(.05 + ga * .10 + G1 * .07 * C(1, .32), wk * .16 * C(1, .42) + Math.sin(a.t * .9 - .6) * .10 - a.bend * .6, 0)); set(21, t2); set(22, about(t2, H[22], eul(.02 + G1 * .08 * C(1, .44), wk * .18 * C(1, .55) + Math.sin(a.t * .9 - 1.2) * .16, 0))); } else { set(21, t1); set(22, t1); }
  /* legs reach for their planted feet */
  let need = -1; const st = STEP[a.kind];
  for (const n of NAMES_) {
    const f = n[0] === 'F', sd = n[1] === 'L' ? -1 : 1, r = J[f ? 'f' : 'h'].map(p => [p[0] * sd, p[1], p[2]]), b0 = LEGS[n], L = a.foot[n], body = f ? chest : root, N = rest(a, n); let F = M.pt(inv, [L.x, L.y, L.z]); F[1] += r[3][1]; if (f && up) { const P = add(M.pt(body, r[3]), [0, .012, -.012]); F = F.map((v, i) => lerp(v, P[i], up)); }
    const back = (F[2] - N[2]) / h, w = L.s >= 0 ? Math.sin(PI * L.s) : 0, fold = (rab ? (a.hs === 2 ? (f ? -.5 : 1.0) * Math.sin(PI * clamp(a.ht / (2 * a.v0 / 9.81), 0, 1)) : 0) : clamp(-.80 * back, -.42, .60) + w * lerp(lerp(st.fold[0], st.fold[1], tr), st.fold[2], ga) * (f ? 1 : .78) * (mv > .3 ? 1 : .6)) + (f ? .5 * up : 0);
    const S = add(M.pt(body, r[0]), [0, 0, clamp(back * h * (f ? .15 : .06), -.055 * h, .055 * h)]), m = M.dir(eul(fold, 0, 0), sub(r[2], r[3])), hock = add(F, m), l0 = len(sub(r[1], r[0])), l1 = len(sub(r[2], r[1]));
    if (a.dbg) a.dbg[n] = [S, hock, l0, l1, fold, back];
    if (L.s < 0 && !a.hs) { const mx = (l0 + l1) * .985, hz = Math.hypot(hock[0] - S[0], hock[2] - S[2]); if (hz < mx) need = Math.max(need, S[1] - hock[1] - Math.sqrt(mx * mx - hz * hz)); else need = Math.max(need, .1 * h); }
    const K = knee(S, hock, l0, l1, f ? -1 : 1, [0, 0, 1]), hk = K[1], foot = sub(hk, m); set(b0, segm(r[0], r[1], S, K[0])); set(b0 + 1, segm(r[1], r[2], K[0], hk)); set(b0 + 2, segm(r[2], r[3], hk, foot));
  }
  /* sink just enough for every standing leg to reach the ground */
  { const goal = clamp((a.drop || 0) + clamp(need, -.05 * h, .08 * h), 0, .20 * h), w = 15; a.dv = (a.dv || 0) + (w * w * (goal - (a.drop || 0)) - 2 * w * (a.dv || 0)) * Math.min(dt, .034); a.drop = clamp((a.drop || 0) + a.dv * dt, 0, .22 * h); }
}
