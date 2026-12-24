/* Puts one frame together: shadows, the mirrored world for the pond, the scene, the water, the air. */
import { gl, M, noiseBlock, target, freeTarget, bindTarget, norm, cross, add, mul } from './gl.js';
import { Sky } from './sky.js'; import { World, lamps } from './world.js'; import { Plants } from './plants.js'; import { Water } from './water.js'; import { Post } from './post.js'; import { Env } from './env.js';

export class Engine {
  constructor(low) { this.low = low; this.q = low ? 0 : 1; this.fc = 0; this.scale = 1; this.fov = 64 * Math.PI / 180; this.mist = .55; }
  /* built in steps so the page can show progress */
  *build() {
    yield 'Sky'; noiseBlock(); this.env = new Env(); this.sky = new Sky(this.low);
    this.world = new World(this.low); for (const m of this.world.build()) yield m;
    yield 'Trees and flowers'; this.plants = new Plants(this.world, this.low);
    yield 'Water'; this.water = new Water(this.low); this.post = new Post();
    this.shadow = target(this.low ? 1024 : 2048, this.low ? 1024 : 2048, { color: false, depthTex: true, cmp: true });
    yield 'Milky Way'; this.sky.bake();
  }
  resize(w, h) {
    w = Math.max(64, Math.round(w * this.scale)); h = Math.max(64, Math.round(h * this.scale)); const smp = Math.min(this.q < 2 ? 2 : 4, gl.getParameter(gl.MAX_SAMPLES)); if (w === this.w && h === this.h && smp === this.smp) return; this.w = w; this.h = h; this.smp = smp; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, null);[this.ms, this.A, this.B, this.mir].forEach(freeTarget);
    this.ms = target(w, h, { ms: smp, depth: true }); this.A = target(w, h, { depthTex: true }); this.B = target(w, h, { depthTex: true });
    const k = [.42, .5, .6, .66][this.q]; this.mir = target(Math.round(w * k), Math.round(h * k), { mip: true, depth: true }); this.post.resize(w, h);
  }
  frustum(vp) { const p = []; for (const [i, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) { const a = [0, 1, 2, 3].map(c => vp[c * 4 + 3] + s * vp[c * 4 + i]), l = Math.hypot(a[0], a[1], a[2]); p.push(a.map(v => v / l)); } return (c, r) => p.every(a => a[0] * c[0] + a[1] * c[1] + a[2] * c[2] + a[3] > -r); }
  /* the fourteen nearest lanterns light the scene; the farthest of them fades out before another takes its place */
  lampVec(eye) { const e = this.env, o = new Float32Array(56), L = this.lampL = this.lampL || lamps.map((l, i) => ({ l, i, d: 0 })); for (const q of L) q.d = Math.hypot(q.l[0] - eye[0], q.l[2] - eye[2]); L.sort((a, b) => a.d - b.d); const far = L[14] ? L[14].d : 1e9; for (let k = 0; k < 14 && k < L.length; k++) { const { l, i, d } = L[k], f = Math.min(1, Math.max(0, (far - d) / (far * .22))); o.set([l[0], l[1], l[2], (l[3] || 1) * e.lampLit * f * (1 + .05 * Math.sin(e.t * 6.1 + i * 2) * Math.sin(e.t * 2.3 + i))], k * 4); } return o; }
  render(P, animals, cw, ch) {
    const e = this.env, q = Math.min(this.q, 3), eye = P.eye, f = [Math.sin(P.yaw) * Math.cos(P.pitch), Math.sin(P.pitch), -Math.cos(P.yaw) * Math.cos(P.pitch)];
    const asp = this.w / this.h, fov = asp < 1 ? 2 * Math.atan(Math.tan(this.fov / 2) * Math.min(1.35, .78 / asp + .25)) : this.fov, proj = M.persp(fov, asp, .07, 1400), view = M.look(eye, f, [0, 1, 0]), vp = M.mul(proj, view), ivp = M.inv(vp), cam = { eye, fwd: f, vp, ivp, fov }; this.cam = cam;
    this.sky.update(e);
    const LC = [1, .49, .165].map(v => v * e.lampBase), lv = this.lampVec(eye);
    const F = { uCam: eye, uLd: e.Ld, uLc: e.Lc, uStarAmb: e.starAmb, uT: e.t, uSky: this.sky.lut.c, uShadow: this.shadow.d, uLamp: lv, uLampC: LC, uClip: -99, uWind: e.wind, uVP: vp, uNightF: e.night, uFlick: e.flick, uCaus: e.useSun ? e.day : .4, uA2C: true, uMdl: ID };
    /* shadows from whichever of the sun or moon is up; every other frame on modest machines */
    this.fc++; this.plants.q = q; if (q < 2 && this.fc % 2 && this.sm) F.uSM = this.sm; else { const S = this.low ? 26 : 34, c = [eye[0] + f[0] * S * .45, 2, eye[2] + f[2] * S * .45], up = Math.abs(e.Ld[1]) > .98 ? [0, 0, -1] : [0, 1, 0]; let v = M.look(add(c, mul(e.Ld, 70)), mul(e.Ld, -1), up); const tx = 2 * S / this.shadow.w; v[12] = Math.round(v[12] / tx) * tx; v[13] = Math.round(v[13] / tx) * tx; const sm = M.mul(M.ortho(-S, S, -S, S, 5, 140), v); F.uSM = this.sm = sm;
      bindTarget(this.shadow); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LESS); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT);
      if (e.lightOn) { gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.6, 3); gl.disable(gl.CULL_FACE); const G = { ...F, uVP: sm, uShadow: null }; this.plants.drawTrees(G, this.plants.sort(cam, this.frustum(sm), 'shadow'), 'shadow'); if (!this.pDepth) this.initDepth(); this.pDepth.use(G); { const fs = this.frustum(sm); this.world.drawBuilt(fs); this.world.drawRocks(fs); } this.pDepth.set({ uMdl: this.boatM() }); this.world.boatMesh.draw(); animals && animals.drawShadow(G); gl.disable(gl.POLYGON_OFFSET_FILL); } }
    /* the world upside down, for the pond */
    const fr = this.frustum(vp), seesPond = fr([-1, 0, 0], 17) && Math.hypot(eye[0], eye[2]) < 70 || fr([-6, 0, 62], 47) && Math.hypot(eye[0] + 6, eye[2] - 62) < 105, nearFall = Math.hypot(eye[0] - 52, eye[2] + 6) < 75; this.water.follow(eye[0], eye[2]);
    if (seesPond) { const R = M.id(); R[5] = -1; const mv = M.mul(view, R), mvp = M.mul(proj, mv), me = [eye[0], -eye[1], eye[2]], mc = { eye: me, fwd: [f[0], -f[1], f[2]], vp: mvp, ivp: M.inv(mvp), fov }, G = { ...F, uVP: mvp, uClip: .0, uA2C: false };
      bindTarget(this.mir); gl.clearColor(0, 0, 0, 1); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); this.opaque(G, mc, animals, true); this.sky.draw(e, mc, this.mir.h * 1.0); gl.bindTexture(gl.TEXTURE_2D, this.mir.c); gl.generateMipmap(gl.TEXTURE_2D); }
    bindTarget(this.ms); gl.clearColor(0, 0, 0, 1); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); this.opaque(F, cam, animals, false); this.sky.draw(e, cam, this.h); animals && animals.drawFur(F, cam);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.A.f); gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.A.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.B.f); gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    bindTarget(this.B); gl.enable(gl.DEPTH_TEST);
    if (seesPond) this.water.draw(F, { uRefl: this.mir.c, uScene: this.A.c, uDepth: this.A.d, uHt: this.world.hTex, uRes: [this.w, this.h], uIVP: ivp });
    { const sf = fr([42, 1, 16], 36); if (sf && Math.hypot(eye[0] - 44, eye[2] - 14) < 90) { const o = { uScene: this.A.c, uDepth: this.A.d, uRes: [this.w, this.h], uIVP: ivp }; this.water.drawFalls(F, o, nearFall); } } this.water.drawJet(F); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); if (e.night > .02) { this.plants.pFly.use({ uVP: vp, uT: e.t, uNight: e.night, uHpx: this.h, uCam: eye }); this.plants.flyMesh.draw(); if (Math.hypot(eye[0] + 14, eye[2] + 61) < 84) { this.plants.pHalo.use({ uVP: vp, uT: e.t, uNight: e.night, uHpx: this.h, uCam: eye }); this.plants.haloMesh.draw(); } } gl.disable(gl.BLEND); gl.depthMask(true);
    this.post.shade(this.B.d, cam, ivp, asp, e.Ld, e.lightOn);
    const b = this.post.bloom(this.B.c, this.w, this.h); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cw, ch); gl.disable(gl.DEPTH_TEST);
    this.post.pFinal.use({ uTex: this.B.c, uDepth: this.B.d, uBloom: b, uAO: this.post.ao.c, uRay: this.post.ray.c, uATx: [1 / this.post.ao.w, 1 / this.post.ao.h], uSky: this.sky.lut.c, uIVP: ivp, uCam: eye, uLd: e.Ld, uLc: e.Lc, uStarAmb: e.starAmb, uLampC: LC, uLamp: lv, uWind: e.wind, uT: e.t, uMist: this.mist * (.35 + .65 * Math.max(e.night, 1 - e.day)), uScot: e.scot, uLong: e.long, uAsp: asp, uFade: this.fade === undefined ? 1 : this.fade, uSeed: (e.t * 60 | 0) % 4096 });
    import_fsq();
  }
  opaque(F, cam, animals, mirror) {
    const w = this.world, L = this.plants.sort(cam, this.frustum(cam.vp), mirror ? 'mirror' : 'main'); gl.disable(gl.CULL_FACE);
    const fr = this.frustum(cam.vp); w.pSolid.use(F); w.drawBuilt(fr, cam.eye, mirror ? 60 : 130); w.drawRocks(fr, cam.eye, mirror ? 45 : 130); w.pSolid.set({ uMdl: this.boatM() }); w.boatMesh.draw(); this.plants.drawTrees(F, L, mirror ? 'mirror' : 'main'); w.pGround.use(F).set({ uMap: w.map, uPush: this.push || new Float32Array(40) }); w.drawGround(cam.eye, fr, mirror ? Math.max(0, this.q - 1) : this.q); if (!mirror) this.plants.drawGrass(F, cam, this.q, this.push || new Float32Array(40)); this.plants.drawSmall(F, mirror); animals && animals.drawBody(F, cam, mirror);
  }
  /* the boat rides the simulated water: height from the middle, tilt from bow, stern and sides */
  boatM() { const b = this.world.boat, W = this.water, c = Math.cos(b.yaw), s = Math.sin(b.yaw), h = (u, v) => W.at(b.at[0] + u * c + v * s, b.at[1] - u * s + v * c), t = this.env.t; const f = h(0, 1.2), k = h(0, -1.2), l = h(-.45, 0), r = h(.45, 0); b.p = b.p || [0, 0, 0]; const w = [(f + k + l + r) / 4 + .012 * Math.sin(t * .9), (k - f) / 2.4 + .010 * Math.sin(t * .7 + 1), (r - l) / .9 + .018 * Math.sin(t * 1.1)]; if (b.t !== t) { const k = 1 - Math.exp(-Math.min(.1, Math.max(0, t - (b.t || 0))) * 6); b.t = t; b.p = b.p.map((v, i) => v + (w[i] - v) * k); } return M.trs([b.at[0] + .06 * Math.sin(t * .23), b.p[0] - .02, b.at[1] + .05 * Math.sin(t * .31)], b.yaw + .03 * Math.sin(t * .19), 1, b.p[1], b.p[2]); }
  initDepth() { this.pDepth = new DepthProg(); }
}
import { Prog } from './gl.js'; import { fsq } from './sky.js';
const import_fsq = () => fsq(), ID = M.id();
class DepthProg extends Prog { constructor() { super('depth', 'in vec3 aPos;uniform mat4 uVP,uMdl;void main(){gl_Position=uVP*uMdl*vec4(aPos,1.);}', 'void main(){}'); } }
