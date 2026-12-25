/* Small WebGL2 toolkit: matrices, programs, meshes, render targets. Units are metres; +x east, +y up, -z north. */
export const RAD = Math.PI / 180;
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* vectors are plain arrays */
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const mad = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = a => Math.hypot(a[0], a[1], a[2]);
export const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/* column-major 4x4 */
export const M = {
  id: () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; },
  persp(fy, asp, n, f) { const t = 1 / Math.tan(fy / 2), o = new Float32Array(16); o[0] = t / asp; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f); return o; },
  ortho(l, r, b, t, n, f) { const o = M.id(); o[0] = 2 / (r - l); o[5] = 2 / (t - b); o[10] = -2 / (f - n); o[12] = -(r + l) / (r - l); o[13] = -(t + b) / (t - b); o[14] = -(f + n) / (f - n); return o; },
  look(eye, fwd, up) { const z = norm(mul(fwd, -1)), x = norm(cross(up, z)), y = cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]); },
  /* rigid transform from position and basis columns */
  basis(p, x, y, z) { return new Float32Array([x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, p[0], p[1], p[2], 1]); },
  trs(p, ry, s, rx = 0, rz = 0) { const cy = Math.cos(ry), sy = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx), cz = Math.cos(rz), sz = Math.sin(rz), S = Array.isArray(s) ? s : [s, s, s];
    const x = [cy * cz + sy * sx * sz, cx * sz, -sy * cz + cy * sx * sz], y = [-cy * sz + sy * sx * cz, cx * cz, sy * sz + cy * sx * cz], z = [sy * cx, -sx, cy * cx]; return M.basis(p, mul(x, S[0]), mul(y, S[1]), mul(z, S[2])); },
  rot(axis, a) { const [x, y, z] = norm(axis), c = Math.cos(a), s = Math.sin(a), t = 1 - c; return new Float32Array([t * x * x + c, t * x * y + s * z, t * x * z - s * y, 0, t * x * y - s * z, t * y * y + c, t * y * z + s * x, 0, t * x * z + s * y, t * y * z - s * x, t * z * z + c, 0, 0, 0, 0, 1]); },
  tr(p) { const o = M.id(); o[12] = p[0]; o[13] = p[1]; o[14] = p[2]; return o; },
  pt(m, p) { return [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]]; },
  dir(m, p) { return [m[0] * p[0] + m[4] * p[1] + m[8] * p[2], m[1] * p[0] + m[5] * p[1] + m[9] * p[2], m[2] * p[0] + m[6] * p[1] + m[10] * p[2]]; },
  inv(m) { const o = new Float32Array(16), a = m, b00 = a[0] * a[5] - a[1] * a[4], b01 = a[0] * a[6] - a[2] * a[4], b02 = a[0] * a[7] - a[3] * a[4], b03 = a[1] * a[6] - a[2] * a[5], b04 = a[1] * a[7] - a[3] * a[5], b05 = a[2] * a[7] - a[3] * a[6], b06 = a[8] * a[13] - a[9] * a[12], b07 = a[8] * a[14] - a[10] * a[12], b08 = a[8] * a[15] - a[11] * a[12], b09 = a[9] * a[14] - a[10] * a[13], b10 = a[9] * a[15] - a[11] * a[13], b11 = a[10] * a[15] - a[11] * a[14];
    const d = 1 / (b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06);
    o[0] = (a[5] * b11 - a[6] * b10 + a[7] * b09) * d; o[1] = (a[2] * b10 - a[1] * b11 - a[3] * b09) * d; o[2] = (a[13] * b05 - a[14] * b04 + a[15] * b03) * d; o[3] = (a[10] * b04 - a[9] * b05 - a[11] * b03) * d;
    o[4] = (a[6] * b08 - a[4] * b11 - a[7] * b07) * d; o[5] = (a[0] * b11 - a[2] * b08 + a[3] * b07) * d; o[6] = (a[14] * b02 - a[12] * b05 - a[15] * b01) * d; o[7] = (a[8] * b05 - a[10] * b02 + a[11] * b01) * d;
    o[8] = (a[4] * b10 - a[5] * b08 + a[7] * b06) * d; o[9] = (a[1] * b08 - a[0] * b10 - a[3] * b06) * d; o[10] = (a[12] * b04 - a[13] * b02 + a[15] * b00) * d; o[11] = (a[9] * b02 - a[8] * b04 - a[11] * b00) * d;
    o[12] = (a[5] * b07 - a[4] * b09 - a[6] * b06) * d; o[13] = (a[0] * b09 - a[1] * b07 + a[2] * b06) * d; o[14] = (a[13] * b01 - a[12] * b03 - a[14] * b00) * d; o[15] = (a[8] * b03 - a[9] * b01 + a[10] * b00) * d; return o; }
};

export let gl = null;
export function initGL(canvas) {
  gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null;
  gl.getExtension('OES_texture_float_linear');
  return gl;
}

/* 64 x 64 x 64 random numbers, kept on their own texture unit for every shader that needs noise */
export function noiseBlock() {
  const pcg = v => { const s = Math.imul(v, 747796405) + 2891336453 >>> 0, w = Math.imul((s >>> ((s >>> 28) + 4)) ^ s, 277803737) >>> 0; return ((w >>> 22) ^ w) >>> 0; }, n = 64, d = new Float32Array(n * n * n); let k = 0;
  for (let z = 0; z < n; z++) { const a = pcg(z); for (let y = 0; y < n; y++) { const b = pcg(y + a >>> 0); for (let x = 0; x < n; x++) d[k++] = pcg(x + b >>> 0) / 4294967295; } }
  const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_3D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texImage3D(gl.TEXTURE_3D, 0, gl.R16F, n, n, n, 0, gl.RED, gl.FLOAT, d); for (const [p, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT], [gl.TEXTURE_WRAP_R, gl.REPEAT]]) gl.texParameteri(gl.TEXTURE_3D, p, v); gl.activeTexture(gl.TEXTURE0);
}
export class Prog {
  static all = [];
  constructor(name, vs, fs) {
    this.name = name; Prog.all.push(this); const p = this.p = gl.createProgram(), H = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;precision highp sampler2DShadow;precision highp sampler3D;\n';
    this.sh = [[gl.VERTEX_SHADER, H + vs], [gl.FRAGMENT_SHADER, H + fs]].map(([t, src]) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); return [s, src]; });
    ['aPos', 'aNor', 'aA', 'aB', 'iA', 'iB', 'iC', 'iD', 'aBone', 'aWgt'].forEach((n, i) => gl.bindAttribLocation(p, i, n));
    gl.linkProgram(p); this.ready = false; this.loc = {}; this.tu = {};
  }
  finish() {
    if (this.ready) return; this.ready = true;
    if (!gl.getProgramParameter(this.p, gl.LINK_STATUS)) { let msg = this.name + ': ' + gl.getProgramInfoLog(this.p); for (const [s, src] of this.sh) if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { const log = gl.getShaderInfoLog(s), ln = +((/ERROR: \d+:(\d+)/.exec(log) || [])[1] || 0), L = src.split('\n'); msg += '\n' + log + '\n>> ' + L.slice(Math.max(0, ln - 2), ln + 1).join('\n>> '); } throw new Error(msg); }
    const n = gl.getProgramParameter(this.p, gl.ACTIVE_UNIFORMS); let t = 0; gl.useProgram(this.p);
    for (let i = 0; i < n; i++) { const u = gl.getActiveUniform(this.p, i), nm = u.name.replace('[0]', ''), l = gl.getUniformLocation(this.p, u.name); this.loc[nm] = { l, t: u.type, n: u.size };
      if (u.type === gl.SAMPLER_2D || u.type === gl.SAMPLER_2D_SHADOW) { this.tu[nm] = t; gl.uniform1i(l, t++); } else if (u.type === gl.SAMPLER_3D) gl.uniform1i(l, 15); }
  }
  use(u) { this.finish(); gl.useProgram(this.p); if (u) this.set(u); return this; }
  set(u) {
    for (const k in u) { const o = this.loc[k]; if (!o) continue; const v = u[k];
      switch (o.t) {
        case gl.FLOAT: o.n > 1 ? gl.uniform1fv(o.l, v) : gl.uniform1f(o.l, v); break;
        case gl.INT: case gl.BOOL: gl.uniform1i(o.l, v); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(o.l, v); break; case gl.FLOAT_VEC3: gl.uniform3fv(o.l, v); break; case gl.FLOAT_VEC4: gl.uniform4fv(o.l, v); break;
        case gl.FLOAT_MAT3: gl.uniformMatrix3fv(o.l, false, v); break; case gl.FLOAT_MAT4: gl.uniformMatrix4fv(o.l, false, v); break;
        case gl.SAMPLER_2D: case gl.SAMPLER_2D_SHADOW: gl.activeTexture(gl.TEXTURE0 + this.tu[k]); gl.bindTexture(gl.TEXTURE_2D, v); break;
      } }
    return this;
  }
}

export function tex(w, h, fmt, o = {}) {
  const F = { rgba16f: [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], rgba8: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], rg16f: [gl.RG16F, gl.RG, gl.HALF_FLOAT], rg16: [gl.RG16F, gl.RG, gl.FLOAT], r32f: [gl.R32F, gl.RED, gl.FLOAT], r16f: [gl.R16F, gl.RED, gl.FLOAT], rgba32f: [gl.RGBA32F, gl.RGBA, gl.FLOAT], depth: [gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT], r11: [gl.R11F_G11F_B10F, gl.RGB, gl.HALF_FLOAT] }[fmt];
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  if (o.img) gl.texImage2D(gl.TEXTURE_2D, 0, F[0], F[1], F[2], o.img); else gl.texImage2D(gl.TEXTURE_2D, 0, F[0], w, h, 0, F[1], F[2], o.data || null);
  const f = o.nearest ? gl.NEAREST : gl.LINEAR;
  if (o.mip) gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, o.mip ? gl.LINEAR_MIPMAP_LINEAR : f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, o.wrapS || (o.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE)); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, o.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  if (o.cmp) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); }
  const an = o.mip && o.aniso && gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  return t;
}
/* a drawing surface that borrows the depth of another */
export function overlay(w, h, fmt, depth) { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); const c = tex(w, h, fmt, { nearest: true }); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, c, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0); return { f, w, h, c, rb: [] }; }
export function target(w, h, o = {}) {
  const f = gl.createFramebuffer(), r = { f, w, h, rb: [] }; gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  const rb = (fmt, at) => { const b = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, b); o.ms ? gl.renderbufferStorageMultisample(gl.RENDERBUFFER, o.ms, fmt, w, h) : gl.renderbufferStorage(gl.RENDERBUFFER, fmt, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, b); r.rb.push(b); };
  if (o.color !== false) { if (o.ms) rb(gl.RGBA16F, gl.COLOR_ATTACHMENT0); else { r.c = o.colorTex || tex(w, h, o.color || 'rgba16f', o); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, r.c, 0); } } else { gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); }
  if (o.depthTex) { r.d = tex(w, h, 'depth', { nearest: !o.cmp, cmp: o.cmp }); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, r.d, 0); } else if (o.depth) rb(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT);
  return r;
}
export function freeTarget(t) { if (!t) return; if (t.c) gl.deleteTexture(t.c); if (t.d) gl.deleteTexture(t.d); t.rb.forEach(b => gl.deleteRenderbuffer(b)); gl.deleteFramebuffer(t.f); }
export function bindTarget(t, w, h) { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.f : null); gl.viewport(0, 0, t ? t.w : w, t ? t.h : h); }

/* attribute slots: 0 pos, 1 normal, 2 aA (vec4), 3 aB (vec4), 4-7 per-instance vec4, 8 bones, 9 weights */
export class Mesh {
  constructor(o) {
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao); this.mode = o.mode === undefined ? gl.TRIANGLES : o.mode;
    const at = (slot, n, data) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data instanceof Float32Array ? data : new Float32Array(data), gl.STATIC_DRAW); gl.enableVertexAttribArray(slot); gl.vertexAttribPointer(slot, n, gl.FLOAT, false, 0, 0); };
    at(0, 3, o.pos); if (o.nor) at(1, 3, o.nor); if (o.a) at(2, 4, o.a); if (o.b) at(3, 4, o.b); if (o.bone) at(8, 4, o.bone); if (o.wgt) at(9, 4, o.wgt);
    this.n = o.pos.length / 3; this.inst = 0; this.ib = {};
    if (o.idx) { const big = this.n > 65535, ix = big ? new Uint32Array(o.idx) : new Uint16Array(o.idx), b = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); this.it = big ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT; this.n = ix.length; this.indexed = true; }
    gl.bindVertexArray(null);
  }
  /* data: {iA:Float32Array, ...} vec4 per instance */
  instances(data, count, dyn) {
    gl.bindVertexArray(this.vao); this.inst = count;
    for (const k in data) { const slot = { iA: 4, iB: 5, iC: 6, iD: 7 }[k]; let b = this.ib[k]; if (!b) { b = this.ib[k] = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(slot); gl.vertexAttribPointer(slot, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(slot, 1); } else gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data[k], dyn ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW); }
    gl.bindVertexArray(null); return this;
  }
  draw(count, n) {
    gl.bindVertexArray(this.vao); const c = count === undefined ? this.inst : count, m = n || this.n;
    if (this.indexed) c ? gl.drawElementsInstanced(this.mode, m, this.it, 0, c) : gl.drawElements(this.mode, m, this.it, 0);
    else c ? gl.drawArraysInstanced(this.mode, 0, m, c) : gl.drawArrays(this.mode, 0, m);
  }
}

/* geometry collector: positions, normals and two vec4 channels */
export class Geo {
  constructor() { this.pos = []; this.nor = []; this.a = []; this.b = []; this.idx = []; }
  v(p, n, a, b) { this.pos.push(p[0], p[1], p[2]); this.nor.push(n[0], n[1], n[2]); this.a.push(a[0], a[1], a[2], a[3]); if (b) this.b.push(b[0], b[1], b[2], b[3]); return this.pos.length / 3 - 1; }
/* the same shape in square tiles, each with a middle and a radius for view tests */
  tiles(size) {
    const T = new Map(), P = this.pos, I = this.idx; for (let k = 0; k < I.length; k += 3) { const x = (P[I[k] * 3] + P[I[k + 1] * 3] + P[I[k + 2] * 3]) / 3, z = (P[I[k] * 3 + 2] + P[I[k + 1] * 3 + 2] + P[I[k + 2] * 3 + 2]) / 3, key = Math.floor(x / size) + '_' + Math.floor(z / size); let t = T.get(key); if (!t) T.set(key, t = { g: new Geo(), m: new Map(), lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] }); for (let j = 0; j < 3; j++) { const v = I[k + j]; let w = t.m.get(v); if (w === undefined) { const g = t.g; w = g.pos.length / 3; t.m.set(v, w); for (let q = 0; q < 3; q++) { const c = P[v * 3 + q]; g.pos.push(c); g.nor.push(this.nor[v * 3 + q]); t.lo[q] = Math.min(t.lo[q], c); t.hi[q] = Math.max(t.hi[q], c); } for (let q = 0; q < 4; q++) { g.a.push(this.a[v * 4 + q]); if (this.b.length) g.b.push(this.b[v * 4 + q]); } } t.g.idx.push(w); } }
    return [...T.values()].map(t => ({ m: t.g.mesh(), c: t.lo.map((v, q) => (v + t.hi[q]) / 2), r: Math.hypot(...t.lo.map((v, q) => t.hi[q] - v)) / 2 }));
  }
  tri(a, b, c) { this.idx.push(a, b, c); }
  quad(a, b, c, d) { this.idx.push(a, b, c, a, c, d); }
  /* box with its own axes, a = material channel; soft bevel through normals */
  box(m, sx, sy, sz, a) { const h = [sx / 2, sy / 2, sz / 2]; for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) { const n = [0, 0, 0]; n[ax] = s; const u = (ax + 1) % 3, v = (ax + 2) % 3, q = []; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = [0, 0, 0]; p[ax] = s * h[ax]; p[u] = i * h[u]; p[v] = j * h[v]; const nn = norm([n[0] + p[0] / h[0] * .12, n[1] + p[1] / h[1] * .12, n[2] + p[2] / h[2] * .12]); q.push(this.v(M.pt(m, p), norm(M.dir(m, nn)), a, [p[0], p[1], p[2], 0])); } s > 0 ? this.quad(...q) : this.quad(q[3], q[2], q[1], q[0]); } }
  /* surface of revolution with n sides; prof = [[r,y],...] ; hard = flat-shaded sides */
  lathe(m, prof, n, a, hard) {
    for (let k = 0; k < prof.length - 1; k++) { const [r0, y0] = prof[k], [r1, y1] = prof[k + 1], sl = norm([y1 - y0, r0 - r1, 0]);
      for (let i = 0; i < n; i++) { const t0 = i / n * Math.PI * 2, t1 = (i + 1) / n * Math.PI * 2, tm = (t0 + t1) / 2, P = (r, y, t) => M.pt(m, [r * Math.sin(t), y, r * Math.cos(t)]), N = t => norm(M.dir(m, [sl[0] * Math.sin(hard ? tm : t), sl[1], sl[0] * Math.cos(hard ? tm : t)]));
        const q = [[r0, y0, t0], [r0, y0, t1], [r1, y1, t1], [r1, y1, t0]].map(([r, y, t]) => this.v(P(r, y, t), N(t), a, [r * Math.sin(t), y, r * Math.cos(t), 0])); this.quad(...q); } }
  }
  /* tapered tube through points with radii */
  tube(pts, rad, sides, a, bf) {
    let ref = Math.abs(norm(sub(pts[1], pts[0]))[1]) > .9 ? [1, 0, 0] : [0, 1, 0], prev = null, L = 0;
    for (let i = 0; i < pts.length; i++) { const d = norm(sub(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)])); let x = norm(cross(ref, d)); ref = cross(d, x); const y = ref; if (i) L += len(sub(pts[i], pts[i - 1]));
      const ring = []; for (let s = 0; s <= sides; s++) { const t = s / sides * Math.PI * 2, n = add(mul(x, Math.cos(t)), mul(y, Math.sin(t))); ring.push(this.v(mad(pts[i], n, rad[i]), n, a, bf ? bf(i, s / sides, L, rad[i]) : [s / sides, L, rad[i], 0])); }
      if (prev) for (let s = 0; s < sides; s++) this.quad(prev[s], prev[s + 1], ring[s + 1], ring[s]); prev = ring; }
  }
  mesh() { return new Mesh({ pos: this.pos, nor: this.nor, a: this.a, b: this.b.length ? this.b : null, idx: this.idx }); }
}
export function icosphere(sub_) {
  const t = (1 + Math.sqrt(5)) / 2; let v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(norm);
  let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let s = 0; s < sub_; s++) { const c = {}, g = [], mid = (a, b) => { const k = a < b ? a + '_' + b : b + '_' + a; if (c[k] === undefined) { c[k] = v.length; v.push(norm(add(v[a], v[b]))); } return c[k]; }; for (const [a, b, d] of f) { const x = mid(a, b), y = mid(b, d), z = mid(d, a); g.push([a, x, z], [b, y, x], [d, z, y], [x, y, z]); } f = g; }
  return { v, f };
}

/* value noise for layout work on the CPU */
const hsh = (x, y, s) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
export function noise2(x, y, s = 0) { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10); return lerp(lerp(hsh(i, j, s), hsh(i + 1, j, s), u), lerp(hsh(i, j + 1, s), hsh(i + 1, j + 1, s), u), v) * 2 - 1; }
export function fbm2(x, y, o = 4, s = 0) { let a = .5, r = 0; for (let i = 0; i < o; i++) { r += a * noise2(x, y, s + i); x = x * 2.03 + 11.3; y = y * 2.03 + 7.1; a *= .5; } return r; }
export function noise3(x, y, z, s = 0) { const k = Math.floor(z); let w = z - k; w = w * w * (3 - 2 * w); return lerp(noise2(x, y, s + k * 57), noise2(x, y, s + (k + 1) * 57), w); }
