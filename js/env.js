/* Light through the day: how bright the sun, moon and stars really are, and how the eye adapts between them. */
import { RAD, clamp, lerp, ss, rng, norm, cross } from './gl.js';
import { skyState } from './astro.js';
/* outdoor light in lux by sun height, from full day to the end of twilight (log10) */
const LUX = [[-18, -3.1], [-15, -2.6], [-12, -2.0], [-9, -.7], [-6, .53], [-3, 1.75], [0, 2.75], [3, 3.45], [6, 3.85], [10, 4.15], [20, 4.55], [30, 4.75], [50, 4.97], [90, 5.1]];
const lux = a => { if (a <= -18) return 6e-4; for (let i = 1; i < LUX.length; i++) if (a <= LUX[i][0]) return 10 ** lerp(LUX[i - 1][1], LUX[i][1], (a - LUX[i - 1][0]) / (LUX[i][0] - LUX[i - 1][0])); return 1.2e5; };
/* what the atmosphere leaves of direct light, by the same air as the sky shader */
export function transmit(dirY) {
  const RE = 6371e3, RA = 6471e3, s = dirY, o = RE + 400; const b = o * s, c = o * o - RA * RA, L = -b + Math.sqrt(b * b - c), g = b * b - (o * o - RE * RE); if (s < 0 && g > 0) { const k = clamp(1 + s / .02, 0, 1); if (k <= 0) return [0, 0, 0]; }
  let t = 0, r = 0, m = 0, z = 0; for (let i = 0; i < 40; i++) { const t1 = L * ((i + 1) / 40) ** 2, tm = (t + t1) / 2, h = Math.max(Math.sqrt(o * o + tm * tm + 2 * o * tm * s) - RE, 0), d = t1 - t; r += Math.exp(-h / 8000) * d; m += Math.exp(-h / 1200) * d; z += Math.max(0, 1 - Math.abs(h - 25000) / 15000) * d; t = t1; }
  const k = s < 0 ? clamp(1 + s / .02, 0, 1) : 1; return [[5.802e-6, .65e-6], [13.558e-6, 1.881e-6], [33.1e-6, .085e-6]].map(([a, oz]) => Math.exp(-(a * r + 3.4e-6 * m + oz * z)) * k);
}
const R = rng(33);
export class Env {
  constructor() { this.t = 0; this.long = 1; this.met = [0, 1, 0, 0]; this.metD = [1, 0, 0]; this.nextMet = 9; this.wind = [1, 0, .3, 0]; this.windBase = .32; this.flick = 1; }
  set(ms) {
    if (this.ms !== undefined && Math.abs(ms - this.ms) < 400) return; this.ms = ms;
    const S = skyState(ms); this.S = S; this.R = S.R; this.sun = S.sun; this.moon = S.moon; const sa = S.sunAlt;
    const pa = 180 - S.elong, mPhase = 10 ** (-.4 * (.026 * pa + 4e-9 * pa ** 4)), moonUp = ss(-1.5, 2, S.moonAlt), moonLux = .32 * mPhase * moonUp;
    const day = lux(sa), Tm = transmit(S.moon[1]), Ts = transmit(S.sun[1]);
    /* eye adaptation: brightness seen rises only slowly with real brightness */
    const night = .05, seen = day + moonLux * Math.max(S.moon[1], .05) * 1.0 + night, ex = this.ex = 1.28 / seen ** .88 * (1 + 1.05 * ss(-6, 8, sa)); const exN = 1.28 / night ** .88;
    this.exRel = ex / exN; this.day = ss(-8, 4, sa); this.night = ss(-3, -12, sa);
    const SE = 128000 * ex, ME = moonLux * ex;
    this.sunE = [SE, SE * .97, SE * .92]; this.moonE = [ME, ME * .95, ME * .86];
    const sunC = Ts.map((v, i) => v * this.sunE[i]), moonC = Tm.map((v, i) => v * this.moonE[i] * 1.25);
    const useSun = sa > -.9; const sm = ss(-.9, .8, sa); this.useSun = useSun;
    this.Ld = useSun ? S.sun : S.moon; if (this.Ld[1] < .035) this.Ld = norm([this.Ld[0], .035, this.Ld[2]]);
    this.Lc = useSun ? sunC.map(v => v * sm) : moonC; this.lightOn = Math.max(...this.Lc) > .002;
    const skyE = day * ex * (sa > 0 ? .16 : .8); const gE = [0, 1, 2].map(i => sunC[i] * Math.max(S.sun[1], 0) + moonC[i] * Math.max(S.moon[1], 0) + skyE + .02 * ex); this.gnd = [gE[0] * .085 / Math.PI, gE[1] * .10 / Math.PI, gE[2] * .055 / Math.PI];
    /* starlight and air glow, as a long exposure would gather them */
    const st = .080 * ex; this.starAmb = [st * .74, st * .96, st * 1.30]; this.star = clamp(1.05 * this.exRel, 0, 1.05) * ss(-4, -13, sa); this.glow = [.0013, .0026, .0046].map(v => v * this.exRel * ss(-6, -14, sa) * 3.6);
    const cap = (v, m) => v.map(x => Math.min(x, m)); this.sunRad = cap(sunC.map(v => v * 14000), 420); this.moonRad = cap(moonC.map(v => v / 1.25 / Math.max(Tm[1], .02) * 9000 / Math.max(moonUp, .05) * .5), 7.5).map((v, i) => v * [1, .97, .9][i]);
    this.lampBase = Math.min(.80 * ex, 14.5); this.cirrus = .55 * this.day; this.lampLit = ss(4, -3, sa);
    this.scot = this.night * (1 - .35 * ss(.05, .3, moonLux));
  }
  step(dt) {
    this.t += dt; const t = this.t, g = .62 + .38 * Math.sin(t * .11 + 1.3 * Math.sin(t * .037)); const a = .7 + .5 * Math.sin(t * .021); this.wind = [Math.cos(a), Math.sin(a), this.windBase * g * 1.5, t];
    this.flick = 1 + .05 * Math.sin(t * 7.3) * Math.sin(t * 3.1) + .03 * Math.sin(t * 17.1);
    if (this.met[3] > 0) { this.metT += dt; const k = this.metT / this.metL; if (k > 1.25) this.met = [0, 1, 0, 0]; else { const an = this.metS * k * this.metL; const m = norm([0, 1, 2].map(i => this.metP[i] * Math.cos(an) + this.metD0[i] * Math.sin(an))); this.metD = norm([0, 1, 2].map(i => this.metD0[i] * Math.cos(an) - this.metP[i] * Math.sin(an))); this.met = [...m, .16 * Math.sin(Math.min(k / 1.25, 1) * Math.PI) + .001]; } }
    else if (t > this.nextMet && this.star > .3) this.meteor();
  }
  meteor(dir) { const a = dir ? Math.atan2(dir[0], dir[2]) + (R() - .5) * .8 : R() * 6.28, el = (dir ? 28 : 30 + R() * 35) * RAD; const p = [Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el)], q = norm(cross(p, norm([R() - .5, .4 + R(), R() - .5]))); this.metP = p; this.metD0 = q[1] > 0 ? q.map(v => -v) : q; this.metS = .5 + R() * .5; this.metL = .5 + R() * .7; this.metT = 0; this.met = [...p, .002]; this.nextMet = this.t + 25 + R() * 60; }
}
