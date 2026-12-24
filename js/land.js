/* The lie of the land: where water, paths, places and trees are. Everything else reads its maps. 256 m across; still water is y = 0; -z is north. */
import { clamp, lerp, ss, fbm2, noise2, rng } from './gl.js';

export const SIZE = 256, HALF = 128, REACH = 112;
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
/* two pools joined by a narrow channel */
function pool(x, z) {
  const w = .55 * noise2(x * .23 + 4, z * .23, 3) + .22 * noise2(x * .7, z * .7 + 9, 4), a = Math.hypot((x + 7) / 1.12, z + 1) - 7.2, b = Math.hypot(x - 7.6, (z - 1.6) / 1.05) - 5.4, t = clamp((x + 7) / 14.6, 0, 1), c = Math.hypot(x - (-7 + 14.6 * t), z - (-1 + 2.6 * t)) - 2.25;
  return smin(smin(a, c, 2.4), smin(b, c, 2.4), .5) + w;
}
/* the lake to the south, with coves and a small island */
export const ISLE = [-21, 64, 4.6];
function mere(x, z) {
  const w = 3.4 * noise2(x * .055 + 2, z * .055 + 5, 13) + 1.1 * noise2(x * .17, z * .17, 14) + .25 * noise2(x * .7, z * .7, 15), dx = (x + 6) / 41, dz = (z - 62) / 23.5, r = Math.hypot(dx, dz), d = (r - 1) * (r > .01 ? Math.hypot(x + 6, z - 62) / r : 23) * .92 + w;
  return Math.max(d, ISLE[2] - Math.hypot(x - ISLE[0], z - ISLE[1]) - .5 * noise2(x * .5, z * .5, 16));
}
/* a stream from the foot of the waterfall down to the lake: x, z, half width, water height */
export const FALL = { x: 56.2, z: -6.2, top: 6.35, pool: 1.55, w: 2.1 };
const STREAM = [[52.7, -6.2, 3.1, 1.55], [50.4, -5.4, 2.8, 1.55], [48.6, -.6, 1.25, 1.50], [48.8, 6, 1.0, 1.22], [45.4, 12, 1.15, .95], [47, 19, .95, .70], [43.4, 25.4, 1.1, .45], [38.4, 30.4, 1.25, .22], [34.4, 36.6, 1.7, .05], [30.5, 43, 2.4, -.02], [27, 49, 3.0, -.03]];
const cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
function spline(P, closed, n = 14) { const o = [], N = P.length, g = i => closed ? P[(i + N) % N] : P[clamp(i, 0, N - 1)]; for (let i = 0; i < (closed ? N : N - 1); i++) for (let s = 0; s < n; s++) { const t = s / n; o.push(P[0].map((_, k) => cr(g(i - 1)[k], g(i)[k], g(i + 1)[k], g(i + 2)[k], t))); } if (!closed) o.push(P[N - 1].slice()); return o; }
export const stream = spline(STREAM, false, 9);
for (let i = 1; i < stream.length; i++) stream[i][3] = Math.min(stream[i][3], stream[i - 1][3]);
export function streamAt(x, z) { if (x < 22 || x > 62 || z < -16 || z > 54) return null; let b = 1e9, r = null; for (let i = 0; i < stream.length - 1; i++) { const p = stream[i], q = stream[i + 1], ex = q[0] - p[0], ez = q[1] - p[1], t = clamp(((x - p[0]) * ex + (z - p[1]) * ez) / (ex * ex + ez * ez + 1e-9), 0, 1), dx = x - p[0] - ex * t, dz = z - p[1] - ez * t, d = Math.hypot(dx, dz), hw = lerp(p[2], q[2], t); if (d - hw < b) { b = d - hw; r = { d, hw, y: lerp(p[3], q[3], t) }; } } return r; }

/* ---- paths ---- */
const L_ = (...p) => p, LOOP = [[-7, -12.2], [.6, -9.4], [7, -8.6], [14.6, -4.6], [17, 3], [12.6, 10.6], [6, 10.2], [.6, 9.4], [-8, 10.6], [-16.8, 6], [-18.4, -3], [-14, -10]];
const WAYS = [
  [[.6, -9.4], [.6, -6], [.6, -3], [.6, 0], [.6, 4], [.6, 7], [.6, 9.4]], [[-7, -12.2], [-7, -10], [-7, -8]],
  /* pond to the star meadow, on to the wood */
  [[14.6, -4.6], [19, -9], [22, -15], [27, -19], [33, -21], [44, -26], [53, -33], [59, -39]], [[59, -39], [55, -50], [42, -58], [26, -62], [8, -59], [4, -57]],
  /* pond to the wood, a ring through it, then west to the bamboo */
  [[-7, -12.2], [-9, -18], [-7, -25], [-10, -33], [-6, -45], [4, -57]], [[4, -57], [0, -70], [-14, -77], [-29, -69], [-35, -56], [-27, -44], [-14, -40], [-8, -41]], [[-35, -56], [-46, -48], [-56, -36], [-61, -22], [-58, -8], [-60, 6], [-54, 17], [-45, 25]],
  /* pond to the pavilion and along the lake */
  [[-16.8, 6], [-23, 9], [-28, 14], [-34, 20], [-45, 25]], [[-45, 25], [-37, 30.5], [-22, 32], [-6, 33.5], [10, 32], [22, 32], [31, 26], [36, 14], [39, 4], [43, -3.6], [47.4, -9.8]], [[.6, 9.4], [1, 17], [-3, 26], [-6, 33.5], [-6, 38]],
  /* pond to the waterfall */
  [[17, 3], [26, 4.5], [33, 1], [43, -3.6]], [[43, -3.6], [46, -15], [50, -24], [53, -33]]
];
export const paths = [spline(LOOP, true), ...WAYS.map(w => spline(w, false, 12))]; paths[0].push(paths[0][0]);
const CELL = 8, NB = SIZE / CELL + 2, bucket = Array.from({ length: NB * NB }, () => []);
for (const P of paths) for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1], s = [a[0], a[1], b[0] - a[0], b[1] - a[1]], lo = v => clamp(Math.floor((v + HALF - 6) / CELL) + 1, 0, NB - 1), hi = v => clamp(Math.floor((v + HALF + 6) / CELL) + 1, 0, NB - 1); for (let j = lo(Math.min(a[1], b[1])); j <= hi(Math.max(a[1], b[1])); j++) for (let k = lo(Math.min(a[0], b[0])); k <= hi(Math.max(a[0], b[0])); k++) bucket[j * NB + k].push(s); }
/* true distance up to 6 m, then 9 */
export function pathDist(x, z) { const L = bucket[clamp(Math.floor((z + HALF) / CELL) + 1, 0, NB - 1) * NB + clamp(Math.floor((x + HALF) / CELL) + 1, 0, NB - 1)]; let b = 36; for (const s of L) { const t = clamp(((x - s[0]) * s[2] + (z - s[1]) * s[3]) / (s[2] * s[2] + s[3] * s[3] + 1e-9), 0, 1), dx = x - s[0] - s[2] * t, dz = z - s[1] - s[3] * t, d = dx * dx + dz * dz; if (d < b) b = d; } return b < 36 ? Math.sqrt(b) : 9; }

/* ---- things to stand on ---- */
export const BR = { x: .6, z0: -3.75, z1: 4.35, w: 1.05 }, DK = { x: -7, z0: -9.7, z1: -5.4, w: 1.15, y: .30 }, PIER = { x: -6, z0: 37.2, z1: 52.5, w: 1.15, y: .42, hw: 2.6, hz: 48.6 }, TEA = { x: -48.5, z: 30.5, r: 3.1, y: 0 };
export const deckY = z => .30 + .78 * Math.sin(Math.PI * clamp((z - BR.z0) / (BR.z1 - BR.z0), 0, 1));
export function deckAt(x, z) {
  if (Math.abs(x - BR.x) < BR.w && z > BR.z0 && z < BR.z1) return deckY(z) + .02; if (Math.abs(x - DK.x) < DK.w && z > DK.z0 && z < DK.z1) return DK.y + .03;
  if (z > PIER.z0 && z < PIER.z1 && Math.abs(x - PIER.x) < (z > PIER.hz ? PIER.hw : PIER.w)) return PIER.y + .03; if (Math.abs(x - TEA.x) < TEA.r && Math.abs(z - TEA.z) < TEA.r) return TEA.y + .02;
  if (Math.abs(x - TEA.x) < .9 && z > TEA.z - TEA.r - .45 && z <= TEA.z - TEA.r) return TEA.y - .17; return null;
}

/* ---- the ground, worked out once from first principles ---- */
function rawGround(x, z, sd) {
  const r = Math.hypot(x, z), out = ss(26, 60, r); let h = .62 + .42 * fbm2(x * .055, z * .055, 3, 21) + .10 * fbm2(x * .3, z * .3, 2, 5);
  h += out * (.55 + 1.9 * fbm2(x * .021 + 3, z * .021, 3, 61)); h += 2.1 * Math.exp(-((x - 33) ** 2 + (z + 23) ** 2) / 110) + 1.3 * Math.exp(-((x + 32) ** 2 + (z - 24) ** 2) / 90) + 2.2 * Math.exp(-((x - 60) ** 2 + (z + 40) ** 2) / 420) + .9 * Math.exp(-((x + 48.5) ** 2 + (z - 29) ** 2) / 60);
  /* a rocky shoulder of hill for the waterfall */
  const e = x + 1.3 * noise2(z * .23, 3, 71) + .5 * noise2(z * .8, x * .3, 72), cl = ss(55.2, 57.3, e) * Math.exp(-(((z + 7) / 21) ** 4)) * (1 - ss(82, 112, x)); h = lerp(h, 6.7 + .9 * fbm2(x * .12, z * .12, 3, 73) + .03 * (x - 57), cl);
  { const q = Math.abs(z - FALL.z + .06 * (x - 57)); if (x > 55 && x < 72) h -= .75 * cl * Math.exp(-q * q / 2.2) * (1 - ss(66, 71, x)); }
  if (r > REACH - 6) { const k = ss(REACH - 6, 330, r), a = Math.atan2(z, x); h += k * (26 + 24 * fbm2(Math.cos(a) * 2.2 + 5, Math.sin(a) * 2.2, 3, 44) + 9 * fbm2(x * .013, z * .013, 3, 8)); h += ss(REACH - 6, 150, r) * 1.6 * fbm2(x * .06, z * .06, 3, 17); }
  const s = streamAt(x, z); if (s) { const q = s.d / s.hw, deep = s.hw > 2.4 && x > 48 ? .95 : .30; if (q < 1) h = s.y - .05 - deep * (1 - q * q); else h = lerp(s.y - .05 + .16 * ss(0, .7, s.d - s.hw), h, ss(.1, h > s.y + 1.6 ? 1.15 : 3.4, s.d - s.hw)); }
  if (sd > 0) return lerp(.02 + .075 * Math.min(sd, 1.2) + .16 * ss(.2, 3, sd), h, ss(0, 5.5, sd));
  const dp = z > 25 ? 2.9 : 1.75; return .02 - dp * (1 - Math.exp(sd / (dp * .88))) + .05 * noise2(x * 1.3, z * 1.3, 6) * ss(0, -1, sd);
}
const rawWater = (x, z) => z < 24 ? pool(x, z) : Math.min(mere(x, z), 40);

/* ---- trees: x, z, kind, size. 0 oak, 1 blossom, 2 willow, 3 pine, 4 bamboo clump ---- */
export const TREES = [[-21.5, 9.6, 1, 1.05], [-13.2, 12.9, 1, .82], [11.4, 7.6, 2, 1.0], [21.6, 6.9, 0, 1.1], [23.5, -4, 0, .95], [9.8, -12.6, 1, .8], [3.6, -15.5, 0, 1.0], [-15.5, -17, 0, 1.12], [-24.5, -6.5, 0, 1.05], [-27, 3, 3, 1.05], [-30, -14, 3, 1.2], [17.5, 17, 3, 1.05], [27, 11, 3, 1.2], [20, -25, 0, 1.1], [36, -9, 3, 1.1], [-1.5, -29, 3, 1.05], [-20, -27, 0, 1.0], [10.5, -31, 0, 1.15],
  /* round the lake */ [-21, 64, 1, 1.1], [-27.5, 34.6, 2, 1.0], [13.5, 35.4, 1, 1.0], [20.6, 36.2, 2, .95], [-13, 30, 0, 1.0], [6.5, 27.4, 1, .9], [-40, 40.5, 3, 1.2], [-52, 50, 0, 1.2], [38, 52, 0, 1.15], [41, 66, 3, 1.3], [-50, 66, 3, 1.15], [30, 82, 0, 1.0], [-34, 90, 0, 1.1], [-53.5, 25, 1, 1.0], [-43, 34.8, 1, .85], [-54, 36, 3, 1.1],
  /* by the falls and the meadow */ [59.5, -13.6, 3, 1.15], [61, 1.4, 3, 1.25], [66, -16, 0, 1.0], [40, 9.4, 0, .95], [53, 9, 0, 1.1], [51.6, 22, 2, .9], [30, -30, 1, .95], [44, -19.6, 1, .85], [39, -36, 0, 1.0]];
(function plant() {
  const R = rng(1207), far = (x, z, d) => TREES.every(t => Math.hypot(t[0] - x, t[1] - z) > (t[2] === 4 ? Math.min(d, 1.7) : d)), dry = (x, z, m) => rawWater(x, z) > m && (!streamAt(x, z) || streamAt(x, z).d > streamAt(x, z).hw + m);
  /* the wood: old oaks and pines, close enough to meet overhead */
  for (let i = 0, g = 0; i < 46 && g < 5000; g++) { const a = R() * 6.28, r = Math.sqrt(R()), x = -14 + Math.cos(a) * r * 36, z = -61 + Math.sin(a) * r * 25; if (pathDist(x, z) < 2.3 || !far(x, z, 5.3)) continue; i++; TREES.push([x, z, R() < .3 ? 3 : 0, .95 + R() * .45]); }
  /* the bamboo: thick on both sides of the way through */
  for (let i = 0, g = 0; i < 88 && g < 9000; g++) { const z = -34 + R() * 42, x = -60 + (R() - .5) * 25, p = pathDist(x, z); if (p < 1.75 || p > 5.8 && R() < .55 || !far(x, z, 1.85)) continue; i++; TREES.push([x, z, 4, .85 + R() * .4]); }
  /* scattered trees everywhere else, leaving the meadow, the falls and the lake view open */
  for (let i = 0, g = 0; i < 46 && g < 6000; g++) { const a = R() * 6.28, r = 34 + Math.sqrt(R()) * 74, x = Math.cos(a) * r, z = Math.sin(a) * r; if (pathDist(x, z) < 3 || !dry(x, z, 3) || !far(x, z, 8.5) || Math.hypot(x - 60, z + 40) < 22 || Math.hypot(x - 49, z + 5) < 11 || Math.abs(x + 6) < 13 && z > 12 && z < 40 || z > 84 && Math.abs(x + 6) < 34 || Math.abs(x - 58) < 5 && z < 8 && z > -18) continue; i++; TREES.push([x, z, [0, 0, 3, 1][R() * 4 | 0], .85 + R() * .4]); }
})();

/* ---- maps ---- */
export const maps = { n: 0 };
let H = null, W = null, n = 0;
const look = (A, x, z) => { const u = clamp((x + HALF) / SIZE * n - .5, 0, n - 1.001), v = clamp((z + HALF) / SIZE * n - .5, 0, n - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * n + i; return (A[k] * (1 - a) + A[k + 1] * a) * (1 - b) + (A[k + n] * (1 - a) + A[k + n + 1] * a) * b; };
/* signed distance to still water, negative inside */
export const pond = (x, z) => W ? look(W, x, z) : rawWater(x, z);
export const rawHeight = (x, z) => rawGround(x, z, Math.hypot(x, z) > 104 && z < 24 ? 40 : rawWater(x, z));
export const height = (x, z) => H && Math.abs(x) < 127 && Math.abs(z) < 127 ? look(H, x, z) : rawHeight(x, z);
/* solves the maps a band at a time, so the page stays alive */
export function* chart(low) {
  n = maps.n = low ? 640 : 1024; const h = new Float32Array(n * n), w = new Float32Array(n * n), K = new Uint8Array(n * n * 4), s = SIZE / n, sh = new Float32Array(n * n);
  for (const t of TREES) { const q = (t[2] === 3 ? 2.6 : t[2] === 4 ? 1.7 : 4.6) * t[3], r = Math.ceil(q * 2.4 / s), ci = (t[0] + HALF) / s, cj = (t[1] + HALF) / s; for (let j = Math.max(0, cj - r | 0); j < Math.min(n, cj + r); j++) for (let i = Math.max(0, ci - r | 0); i < Math.min(n, ci + r); i++) { const d = Math.hypot(i + .5 - ci, j + .5 - cj) * s / q, k = j * n + i; sh[k] = 1 - (1 - sh[k]) * (1 - .8 * Math.exp(-d * d * 1.1)); } }
  TEA.y = rawHeight(TEA.x, TEA.z) + .42;
  for (let j = 0; j < n; j++) { for (let i = 0; i < n; i++) { const x = (i + .5) * s - HALF, z = (j + .5) * s - HALF, k = j * n + i, sd = rawWater(x, z), pd = pathDist(x, z), st = streamAt(x, z); w[k] = sd; h[k] = rawGround(x, z, sd); let ws = st ? Math.min(sd, st.d - st.hw + .1) : sd; const tea = Math.max(Math.abs(x - TEA.x), Math.abs(z - TEA.z)) - TEA.r;
      let mead = clamp(.5 + 1.6 * fbm2(x * .075, z * .075, 3, 31), 0, 1); mead = lerp(mead, clamp(mead + .45, 0, 1), Math.exp(-((x - 58) ** 2 + (z + 42) ** 2) / 700)) * ss(1.4, 5, pd) * ss(.8, 3, ws) * (1 - .75 * sh[k]); const ring = Math.hypot(x - 60, z + 40); if (ring < 6.4) mead *= .15;
      K[k * 4] = clamp(Math.min(pd, tea < .35 ? 1.2 : 9) / 4, 0, 1) * 255; K[k * 4 + 1] = clamp(ws / 16 + .5, 0, 1) * 255; K[k * 4 + 2] = sh[k] * 255; K[k * 4 + 3] = mead * 255; } if (j % 48 === 47) yield j / n; }
  H = maps.H = h; W = maps.W = w; maps.K = K;
}
/* where an animal's foot rests: the very top of the boards where there are boards, and the earth elsewhere */
export function tread(x, z) { const h = height(x, z), d = deckAt(x, z); return d === null ? h : Math.max(h, d - (Math.abs(x - BR.x) < BR.w && z < 9 && z > -5 ? .017 : Math.abs(z - TEA.z) < 4 && x < -40 ? .008 : .028)); }
/* woodwork that stands in or over water, as boxes a swimmer has to go around, and the posts under the bridge, which it can pass between */
export const HULLS = [[DK.x - DK.w, DK.z0, DK.x + DK.w, DK.z1], [PIER.x - PIER.w, PIER.z0, PIER.x + PIER.w, PIER.z1], [PIER.x - PIER.hw, PIER.hz, PIER.x + PIER.hw, PIER.z1], [PIER.x - 4.0, 45.5, PIER.x - 3.1, 48.9]];
export const POSTS = [[BR.x - .8, -1.5], [BR.x + .8, -1.5], [BR.x - .8, 2.1], [BR.x + .8, 2.1], [DK.x - 1.13, -7], [DK.x + 1.13, -7], [DK.x - 1.13, -5.55], [DK.x + 1.13, -5.55]];
/* what your feet stand on */
export function floorAt(x, z) { const h = height(x, z), d = deckAt(x, z); return d === null ? h : Math.max(h, d); }
export const surfaceAt = (x, z) => { if (deckAt(x, z) !== null) return 'wood'; if (pond(x, z) < .1) return 'water'; const s = streamAt(x, z); if (s && s.d < s.hw) return 'water'; return pathDist(x, z) < 1 ? 'stone' : 'grass'; };
export const lamps = [], solids = [];

/* places to go: name, where you arrive, which way you face (0 north, 90 east) and how far up you look */
export const PLACES = [
  { id: 'pond', name: 'Koi pond', at: [-7, -12.6], yaw: 173, pitch: 4 }, { id: 'lake', name: 'Lake pier', at: [-6, 45.6], yaw: 178, pitch: 6 }, { id: 'fall', name: 'Waterfall', at: [45.4, -6.8], yaw: 88, pitch: 4 }, { id: 'wood', name: 'Glowing wood', at: [-3.4, -71.8], yaw: 256, pitch: -9 },
  { id: 'bamboo', name: 'Bamboo grove', at: [-59.8, -30], yaw: 190, pitch: 7 }, { id: 'meadow', name: 'Star meadow', at: [59.4, -48.4], yaw: 176, pitch: 9 }, { id: 'tea', name: 'Tea pavilion', at: [-48.2, 23.2], yaw: 182, pitch: 2 }];
