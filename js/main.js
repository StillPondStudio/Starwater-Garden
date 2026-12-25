/* Starwater Garden: walking, looking, touching, and the controls around the edge. */
import { gl, initGL, Prog, clamp, lerp, ss, norm, sub, mad, mul, len, RAD } from './gl.js';
import { Engine } from './engine.js'; import { Animals, NAMES } from './animals.js'; import { Sound } from './sound.js';
import { laParts, laTime, skyState, phaseName } from './astro.js'; import { height, pond, floorAt, surfaceAt, streamAt, solids, BR, REACH, PLACES } from './world.js'; import { GardenMap } from './map.js';

const $ = i => document.getElementById(i), cv = $('view'), coarse = matchMedia('(pointer:coarse)').matches, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const mem = { get(k, d) { try { const v = JSON.parse(localStorage.getItem('starwater:' + k)); return v === null ? d : v; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('starwater:' + k, JSON.stringify(v)); } catch (e) { } } };
const SVG = (p, x = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}${x}</svg>`;
const TOOLS = [['hand', 'Hand', SVG('<path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11m0-1V4a1.5 1.5 0 0 1 3 0v7m0-5.500a1.500 1.500 0 0 1 3 0V13c0 5-2 8-6 8-3 0-4.500-1.500-6-4l-2.200-3.700a1.500 1.500 0 0 1 2.500-1.600L8 14"/>')], ['apple', 'Apple', SVG('<path d="M12 8c-2-2-7-1.500-7 4 0 4.500 3 8.500 5 8.500 1 0 1.200-.5 2-.5s1 .5 2 .5c2 0 5-4 5-8.500 0-5.500-5-6-7-4zM12 8c0-2 .8-4 3-5"/>')], ['berry', 'Berries', SVG('<circle cx="8.500" cy="14" r="4"/><circle cx="15.500" cy="14.500" r="4"/><path d="M8.500 10c.5-3 2-5 4.500-6M15.500 10.500c-.5-2.500-1.200-5-2.500-6.500"/>')], ['pellet', 'Fish food', SVG('<path d="M3 13c3-5 9-6 13-1.500L20 8v9l-4-3.500C12 18 6 17 3 13z"/><circle cx="7.500" cy="12" r=".6"/>')], ['pebble', 'Pebble', SVG('<path d="M5 15c-1-4 3-8 8-8 4.500 0 7 3 6.500 6.500S16 18.500 11 18.500 5.500 17 5 15z"/>')]];
const SUN = SVG('<circle cx="12" cy="12" r="4"/><path d="M12 2.500v2.500M12 19v2.500M2.500 12H5M19 12h2.500M5.300 5.300 7 7M17 17l1.700 1.700M18.700 5.300 17 7M7 17l-1.700 1.700"/>'), MOON = SVG('<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z"/>'), SON = SVG('<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4 4 0 0 1 0 6M18 6.500a7.500 7.500 0 0 1 0 11"/>'), SOFF = SVG('<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5"/>');

let lost = false, E, A, S = new Sound(), ms, to = null, flow = false, tool = 'hand', running = false, quiet = false;
const you = { x: -7, z: -12.6, y: 0, vy: 0, vx: 0, vz: 0, yaw: Math.PI - .13, pitch: .10, eye: [0, 1.6, 0], h: 1.62, speed: 0, pace: 0, crouch: false, bob: 0, ground: true, stepD: 0 };
let rate = 1, target = null, stuck = 0, trip = null, gmap = null;
const keys = {}, joy = { x: 0, y: 0, id: null };

/* ---------- days worth visiting ---------- */
function find(test, h) { const p = laParts(Date.now()); let best = null, bv = 9; for (let i = 0; i < 400; i++) { const t = laTime(p.year, p.month, p.day + i, h), q = laParts(t), v = test(skyState(t), q); if (v < bv - 1e-4) { bv = v; best = t; } } return best; }
const PRE = {
  milky: () => find((s, q) => (q.month === 7 || (q.month === 8 && q.day < 12)) ? s.lit : 9, 22.6),
  full: () => find((s, q) => s.lit > .5 ? 1 - s.lit + Math.abs(s.moonAlt - 42) / 900 + (Date.now() ? 0 : 0) : 9, 22.5),
  gold: () => { const p = laParts(ms); let h = 15; while (h < 21 && skyState(laTime(p.year, p.month, p.day, h)).sunAlt > 7) h += .05; return laTime(p.year, p.month, p.day, h); },
  now: () => Date.now()
};
function goTo(t) { E.fade = 1; const d = t - ms; if (Math.abs(d) < 26 * 36e5) to = { a: ms, b: t, k: 0, T: calm ? .6 : clamp(Math.abs(d) / 36e5 * .55, 1.2, 6) }; else to = { b: t, cut: true, k: 0, T: 1.1 }; }
function setDay(day) { const p = laParts(ms), h = day ? 10.5 : 22.6; let t = laTime(p.year, p.month, p.day, h); if (t < ms - 6e4) t = laTime(p.year, p.month, p.day + 1, h); goTo(t); }

/* ---------- places to go ---------- */
function travel(p) { pop(''); if (trip) return; trip = { p, k: 0, T: calm ? .5 : 1.5 }; target = null; cv.focus({ preventScroll: true }); }
function tripStep(dt) { trip.k += dt / trip.T; E.fade = Math.min(1, Math.abs(trip.k - .5) * 2.6 - .3 < 0 ? 0 : Math.abs(trip.k - .5) * 2.6 - .3); if (trip.k >= .5 && !trip.done) { const p = trip.p; Object.assign(you, { x: p.at[0], z: p.at[1], y: floorAt(p.at[0], p.at[1]), vx: 0, vz: 0, vy: 0, turn: 0, yaw: p.yaw * RAD, pitch: p.pitch * RAD, ground: true, crouch: false }); E.cut = trip.done = true; } if (trip.k >= 1) { hereId = trip.p.id; tip(`${trip.p.name}.`, 3); trip = null; E.fade = 1; } }
let hereId = 'pond'; const here = () => { let b = null, bd = 17; for (const p of PLACES) { const d = Math.hypot(p.at[0] - you.x, p.at[1] - you.z); if (d < bd) { bd = d; b = p; } } return b; };

/* ---------- what is under the pointer ---------- */
const level = (x, z) => { if (pond(x, z) < 0) return 0; const s = streamAt(x, z); return s && s.d < s.hw ? s.y : -9; };
function ray(px, py) { const r = cv.getBoundingClientRect(), x = (px - r.left) / r.width * 2 - 1, y = 1 - (py - r.top) / r.height * 2, m = E.cam.ivp, f = z => { const w = m[3] * x + m[7] * y + m[11] * z + m[15]; return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, (m[2] * x + m[6] * y + m[10] * z + m[14]) / w]; }; return [E.cam.eye, norm(sub(f(1), f(-1)))]; }
function surface(o, d) { let t = .2, pt = 0; const f = p => Math.max(floorAt(p[0], p[2]), level(p[0], p[2])); while (t < 60) { const p = mad(o, d, t); if (p[1] < f(p)) { for (let i = 0; i < 14; i++) { const m = (pt + t) / 2, q = mad(o, d, m); q[1] < f(q) ? t = m : pt = m; } const h = mad(o, d, t); return { p: h, t, water: level(h[0], h[2]) > floorAt(h[0], h[2]), still: pond(h[0], h[2]) < 0 }; } pt = t; t += Math.max(.05, t * .02); } return null; }

let tipT = 0; function tip(s, hold = 3.5) { const e = $('tip'); if (e.textContent !== s) e.textContent = s; e.classList.toggle('off', !s); tipT = hold; }
const mood = a => a.trust > .72 ? 'trusts you' : a.trust > .5 ? 'is getting used to you' : a.trust > .3 ? 'is curious' : 'is wary';

function use(px, py) {
  const [o, d] = ray(px, py), h = A.hit(o, d), s = surface(o, d);
  if (tool === 'hand') {
    if (h && (!s || h.t < s.t + .3)) { if (h.t > 2.3 && h.a.kind !== 'duck') { target = { a: h.a, slow: true }; stuck = 0; tip(`Walking up to ${NAMES[h.a.kind]}, gently.`); } else tip(`Hold and stroke to pet ${NAMES[h.a.kind]}.`); return; }
    if (s && s.water) { if (s.t < 3.4) { if (s.still) { E.water.poke(s.p[0], s.p[2], -.075, .15); A.scare(s.p[0], s.p[2]); } S.one('plop' + (1 + Math.random() * 3 | 0), s.p, .5, 1.1 + Math.random() * .3); } else tip('Come to the edge to touch the water.'); } else if (s) { target = { x: s.p[0], z: s.p[2] }; stuck = 0; } return;
  }
  let t = h && (!s || h.t < s.t + .3) ? null : s && s.p; const from = mad(mad(o, d, .35), [0, -1, 0], .28);
  if (h && !t) { const a = h.a, r = (a.sp.reach || .4) * a.scale * 1.02, x = a.x + Math.sin(a.yaw) * r, z = a.z + Math.cos(a.yaw) * r; t = [x, a.kind === 'duck' ? 0 : height(x, z), z]; }
  if (!t) t = mad(o, norm([d[0], 0, d[2]]), 9); const D = Math.hypot(t[0] - o[0], t[2] - o[2]); if (D > 13) { t = [o[0] + (t[0] - o[0]) * 13 / D, 0, o[2] + (t[2] - o[2]) * 13 / D]; } t[1] = pond(t[0], t[2]) < 0 && floorAt(t[0], t[2]) < 0 ? 0 : floorAt(t[0], t[2]);
  A.toss(tool, from, t); S.puff(null, 1800, .7, .12, .05); const wet = t[1] === 0;
  if (tool === 'pellet' && !wet) tip('Fish food belongs in the water.'); else if ((tool === 'apple') && !wet) tip('Stand still. The deer and rabbits can smell it.'); else if (tool === 'berry' && !wet) tip('Stand still. The fox loves berries.');
}

/* ---------- pointer: drag to look, tap to act, hold on an animal to stroke it ---------- */
const P = new Map(); let pet = null;
cv.addEventListener('pointerdown', e => { if (!running) return; cv.setPointerCapture(e.pointerId); cv.focus({ preventScroll: true }); if (!$('panel').hidden || !$('sndp').hidden || !$('mapp').hidden) pop(''); const q = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), mode: 'look' }; const r = cv.getBoundingClientRect();
  if (e.pointerType === 'touch' && joy.id === null && e.clientX < r.width * .42 && e.clientY > r.height * .42) { q.mode = 'joy'; joy.id = e.pointerId; const k = $('stick'); k.style.left = e.clientX + 'px'; k.style.top = e.clientY + 'px'; k.hidden = false; k.firstElementChild.style.transform = ''; }
  else if (tool === 'hand') { const h = A.hit(...ray(e.clientX, e.clientY)); if (h && h.t < 2.5) { q.mode = 'pet'; pet = { h, q }; mem.set('petted', ++petted); cv.classList.add('pet'); } } if (q.mode === 'look') cv.classList.add('look'); P.set(e.pointerId, q); });
cv.addEventListener('pointermove', e => { const q = P.get(e.pointerId); if (!q) { hover = [e.clientX, e.clientY]; return; } const dx = e.clientX - q.x, dy = e.clientY - q.y; q.x = e.clientX; q.y = e.clientY;
  if (q.mode === 'look') { const k = (e.pointerType === 'touch' ? .0052 : .0032); you.yaw -= dx * k * (e.pointerType === 'touch' ? 1 : 1); you.pitch = clamp(you.pitch + dy * k, -1.45, 1.5); } else if (q.mode === 'joy') { const x = q.x - q.sx, y = q.y - q.sy, l = Math.hypot(x, y), m = Math.min(l, 48), c = l ? m / l : 0; joy.x = x * c / 48; joy.y = y * c / 48; $('stick').firstElementChild.style.transform = `translate(${x * c}px,${y * c}px)`; } });
const up = e => { const q = P.get(e.pointerId); if (!q) return; P.delete(e.pointerId); if (q.mode === 'joy') { joy.id = null; joy.x = joy.y = 0; $('stick').hidden = true; if (Math.hypot(q.x - q.sx, q.y - q.sy) < 7 && performance.now() - q.t < 260 && e.type === 'pointerup') use(q.x, q.y); } if (pet && pet.q === q) { pet = null; cv.classList.remove('pet'); } cv.classList.remove('look'); if (q.mode === 'look' && e.type === 'pointerup' && Math.hypot(q.x - q.sx, q.y - q.sy) < 7 && performance.now() - q.t < 400) use(q.x, q.y); };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); let hover = null; cv.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('keydown', e => { if (!running || e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key.toLowerCase(); if (e.target.matches && e.target.matches('input') && !/^[wasd]$/.test(k)) return; if (e.target.matches && e.target.matches('button') && (k === ' ' || k === 'enter')) return; keys[k] = true; if (/^arrow| /.test(k)) e.preventDefault(); if (e.repeat) return; const n = +k; if (n >= 1 && n <= 5) pick(TOOLS[n - 1][0]); if (k === 'n') setDay(E.env.night > .5); if (k === 'h') setQuiet(!quiet); if (k === 'escape' && quiet) setQuiet(false); if (k === 'c') you.crouch = !you.crouch; if (k === 'm') openMap(); if (k === '0') mute(); if (!/^(arrow.*|[wasdeqc ]|shift)$/.test(k)) wake(); });
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; }); addEventListener('blur', () => { for (const k in keys) keys[k] = false; $('pad').querySelectorAll('.on').forEach(b => b.classList.remove('on')); });

/* ---------- walking ---------- */
function walk(dt) {
  if (trip) return;
  let f = (keys.w || keys.arrowup ? 1 : 0) - (keys.s || keys.arrowdown ? 1 : 0) - joy.y, r = (keys.d ? 1 : 0) - (keys.a ? 1 : 0) + joy.x; const tn = (keys.e || keys.arrowright ? 1 : 0) - (keys.q || keys.arrowleft ? 1 : 0); you.turn = (you.turn || 0) + (tn * 1.95 - (you.turn || 0)) * Math.min(1, dt * 14); you.yaw += you.turn * dt; const l = Math.hypot(f, r); if (l > 1) { f /= l; r /= l; } if (Math.abs(f) + Math.abs(r) < .06) f = r = 0;
  if (f || r) target = null; else if (target) { const tx = target.a ? target.a.x : target.x, tz = target.a ? target.a.z : target.z, dx = tx - you.x, dz = tz - you.z, q = Math.hypot(dx, dz), near_ = target.a ? { deer: 1.25, fox: .95, rabbit: .8 }[target.a.kind] || 1.2 : .25; stuck = you.speed < .15 ? stuck + dt : 0; if (q < near_ || stuck > .9) target = null; else { const sy = Math.sin(you.yaw), cy = Math.cos(you.yaw), k = Math.min(1, q - near_ + .25) * (target.slow ? .7 : 1); f = (dx * sy - dz * cy) / q * k; r = (dx * cy + dz * sy) / q * k; } }
  const wade = level(you.x, you.z) - floorAt(you.x, you.z) > .04, still = pond(you.x, you.z) < 0, top = (keys.shift ? 5.6 : 2.9) * rate * (you.crouch ? .5 : 1) * (wade ? .7 : 1), sy = Math.sin(you.yaw), cy = Math.cos(you.yaw), wx = (sy * f + cy * r) * top, wz = (-cy * f + sy * r) * top, k = 1 - Math.exp(-dt * (you.ground ? 16 : 2)); you.vx += (wx - you.vx) * k; you.vz += (wz - you.vz) * k;
  const fl0 = floorAt(you.x, you.z), sp0 = Math.hypot(you.vx, you.vz) || 1, ax = you.vx / sp0 * .42, az = you.vz / sp0 * .42; /* too steep to climb, or a drop */ const ok = (x, z, ux, uz) => { const q = floorAt(x, z); if (q <= -.52 || q - Math.max(fl0, you.y) >= .46 || Math.hypot(x, z) >= REACH && Math.hypot(x, z) > Math.hypot(you.x, you.z)) return false; const up_ = floorAt(x + ux, z + uz) - q; return up_ < .60 && (up_ > -.85 || floorAt(x - ux, z - uz) - q > .35); }; let nx = you.x + you.vx * dt, nz = you.z + you.vz * dt;
  for (const s of solids) { const dx = nx - s[0], dz = nz - s[1], q = Math.hypot(dx, dz), m = s[2] + .27; if (q < m && q > .001) { nx = s[0] + dx / q * m; nz = s[1] + dz / q * m; } } for (const a of A.list) { if (a.kind === 'duck') continue; const m = { deer: .52, fox: .30, rabbit: .22 }[a.kind], dx = nx - a.x, dz = nz - a.z, q = Math.hypot(dx, dz); if (q < m && q > .001) { nx = a.x + dx / q * m; nz = a.z + dz / q * m; } }
  /* the bridge has railings */ if (nz > BR.z0 + .1 && nz < BR.z1 - .1 && Math.abs(you.x - BR.x) < BR.w && you.y > floorAt(you.x, you.z) - .3) nx = clamp(nx, BR.x - BR.w + .3, BR.x + BR.w - .3);
  if (ok(nx, nz, ax, az)) { you.x = nx; you.z = nz; } else if (ok(nx, you.z, ax, 0)) { you.x = nx; you.vz = 0; } else if (ok(you.x, nz, 0, az)) { you.z = nz; you.vx = 0; } else you.vx = you.vz = 0;
  const g = floorAt(you.x, you.z), sp = you.speed = Math.hypot(you.vx, you.vz); you.pace = sp / (2 * rate); /* what the animals make of it: a walk is calm, a run is not */ if (keys[' '] && you.ground) { you.vy = 2.7; you.ground = false; } if (!you.ground) { you.vy -= 9.81 * dt; you.y += you.vy * dt; if (you.y <= g) { you.y = g; you.ground = true; you.dipV = (you.dipV || 0) + clamp(you.vy, -4, 0) * .55; S.step(surfaceAt(you.x, you.z), 1.4); if (wade && still) E.water.poke(you.x, you.z, -.12, .3); } } else { you.y += (g - you.y) * Math.min(1, dt * 14); if (you.y > g + .3) { you.ground = false; you.vy = 0; } }
  if (you.ground && sp > .15) { const L = .62 + .16 * sp, was = Math.floor(you.bob / Math.PI); you.bob += sp * dt / L * Math.PI; /* the view is lowest just as each foot lands, which is also when you hear it */ if (Math.floor(you.bob / Math.PI) !== was) { const k2 = surfaceAt(you.x, you.z); S.step(k2, clamp(sp / 1.6, .4, 1.5)); if (still && wade) E.water.poke(you.x, you.z, -.05, .2); } if (wade && still && Math.random() < dt * 8) E.water.poke(you.x, you.z, .012 * sp, .22); }
  you.h += ((you.crouch ? .92 : 1.62) - you.h) * Math.min(1, dt * 7); you.bobA = (you.bobA || 0) + ((calm || !you.ground ? 0 : Math.min(sp / 2.6, 1.3) * .013) - (you.bobA || 0)) * Math.min(1, dt * 8); const b = you.bobA; /* knees give on landing */ you.dipV = (you.dipV || 0) + (-150 * (you.dip || 0) - 19 * (you.dipV || 0)) * dt; you.dip = clamp((you.dip || 0) + you.dipV * dt, -.16, .03); you.eye = [you.x + Math.cos(you.yaw) * Math.sin(you.bob) * b * .5, you.y + you.h + (calm ? 0 : you.dip) - (.5 + .5 * Math.cos(2 * you.bob)) * b * 1.3, you.z + Math.sin(you.yaw) * Math.sin(you.bob) * b * .5];
}

/* ---------- the edge of the screen ---------- */
function pick(t) { tool = t; $('tools').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === t)); tip({ hand: 'Hold and stroke an animal to pet it.', apple: 'Tap the ground to toss apple. Deer and rabbits like it.', berry: 'Tap the ground to toss berries. Foxes and rabbits like them.', pellet: 'Tap the water to feed the koi and ducks.', pebble: 'Tap the water to toss a pebble.' }[t], 3.2); }
function mute() { S.mute(S.on); $('snd').innerHTML = S.on ? SON : SOFF; $('mute').setAttribute('aria-pressed', !S.on); $('mute').textContent = S.on ? 'Mute everything' : 'Sound is off. Turn it on'; mem.set('mute', !S.on); }
function pop(id) { for (const k of ['panel', 'sndp', 'mapp']) { const o = k === id && $(k).hidden; $(k).hidden = !o; for (const b of document.querySelectorAll(`[aria-controls=${k}]`)) b.setAttribute('aria-expanded', o); } }
function openMap() { pop('mapp'); if (!$('mapp').hidden) gmap.live(you, A.list, here()); }
function full() { if (document.fullscreenElement) { document.exitFullscreen().catch(() => { }); return; } const f = document.documentElement.requestFullscreen, no = () => tip('Full screen is not allowed here. Use the enlarge button above the garden instead.', 5); if (f) Promise.resolve(f.call(document.documentElement)).then(() => cv.focus({ preventScroll: true })).catch(no); else no(); }
function setQuiet(q) { quiet = q; $('top').hidden = $('bot').hidden = $('pad').hidden = q; $('show').hidden = !q; pop(''); wake(); cv.focus({ preventScroll: true }); }
let wakeT = 0; function wake() { wakeT = Math.max(wakeT, 4); $('show').classList.add('on'); document.body.classList.remove('rest'); } /* looking, walking and petting leave the controls resting */ addEventListener('pointermove', e => { if (!P.has(e.pointerId)) wake(); }); addEventListener('pointerdown', e => { if (quiet || e.target !== cv) wake(); });
let last = ''; function clock() { const p = laParts(ms), h = (p.hour + 11) % 12 + 1, T = `${h}:${String(p.minute).padStart(2, '0')} ${p.hour < 12 ? 'AM' : 'PM'}`; const e = E.env, st = e.S; let w; if (st.sunAlt > 8) w = 'Daylight'; else if (st.sunAlt > -1) w = p.hour < 12 ? 'Sunrise' : 'Golden light'; else if (st.sunAlt > -12) w = p.hour < 12 ? 'Dawn' : 'Dusk'; else { const g = e.star > .55; w = (st.moonAlt > 0 ? phaseName(st, skyState(ms + 36e5)) : 'Moonless') + (g ? ', Milky Way clear' : st.moonAlt > 0 && st.lit > .4 ? ', galaxy washed out' : ''); }
  const s = T + w; if (s === last) return; last = s; $('when').textContent = T; $('what').textContent = w; $('tv').textContent = T; if (document.activeElement !== $('time') || !drag) $('time').value = p.hour + p.minute / 60; $('dn').innerHTML = e.night > .5 ? SUN : MOON; $('dn').setAttribute('aria-label', e.night > .5 ? 'Turn night into day' : 'Turn day into night'); }
let drag = false;

/* ---------- keep the keyboard ---------- */
let fT = 0; function grab() { if (running && !document.hasFocus()) { try { window.focus(); cv.focus({ preventScroll: true }); } catch (e) { } } }
cv.addEventListener('pointerenter', grab); cv.addEventListener('pointermove', grab);
function focus_(dt) { if (!running || coarse) return; fT += dt; if (fT < 1) return; fT = 0; if (!document.hasFocus() && wakeT > 2) tip('Click the garden once to use the arrow keys.', 1.6); }

/* ---------- keep it smooth ---------- */
/* The steps of detail, lightest first: which detail, how many points are drawn afresh each frame, and how large the finished picture may be (both in millions).
   However few are drawn, a dozen or two frames settle into the full-size picture, so a slower machine gives up some richness, not sharpness. It steps down when frames really take
   too long, and back up when there is time to spare. A browser saving power may hold every page to 30 frames a second; drawing less does not make that any quicker, so then the detail is given back. */
const STEPS = [[0, .2, 1.3], [0, .26, 2.2], [0, .38, 2.2], [1, .48, 3], [1, .66, 3], [1, .9, 3], [2, .95, 4.6], [2, 1.3, 4.6], [2, 1.8, 4.6], [3, 2, 8.4], [3, 3.2, 8.4]], NAME = ['Low', 'Medium', 'High', 'Best'], PICK = [2, 5, 8, 10];
const perf = { auto: true, at: coarse ? 2 : 4, top: coarse ? 6 : 8, cap: 99, wait: 1.5, f: [], sum: 0, long: 0, good: 0, bad: 0, limit: 0, test: null, raised: false, known: false, again: 0, back: 40 };
let due = 0;
function size() {
  const [q, draw, show] = STEPS[perf.at], d = Math.min(devicePixelRatio || 1, 2, Math.sqrt(show * 1e6 / (innerWidth * innerHeight))), w = Math.max(2, Math.round(innerWidth * d)), h = Math.max(2, Math.round(innerHeight * d)), fresh = cv.width !== w || cv.height !== h;
  if (fresh) { cv.width = w; cv.height = h; } E.q = q; E.scale = Math.min(1, Math.sqrt(draw * 1e6 / (w * h))); E.resize(w, h); perf.f.length = perf.sum = 0; perf.wait = Math.max(perf.wait, .5); return fresh;
}
/* a canvas goes blank when its size changes, so then the view is drawn again at once */
function stepTo(i) { perf.at = clamp(i, 0, STEPS.length - 1); perf.good = perf.bad = 0; if (size() && E.cam) E.render(you, A, cv.width, cv.height); if (gl.getError() === gl.OUT_OF_MEMORY && perf.at > 0) { perf.top = perf.at - 1; stepTo(perf.at - 1); } }
function tune(dt) {
  /* loading, a trip, a change of light or a tab left in the background say nothing about the machine */
  if (document.hidden || to || due || trip) { perf.f.length = perf.sum = 0; perf.wait = Math.max(perf.wait, .4); return; }
  if (dt > .3) { if (++perf.long < 5) { perf.wait = Math.max(perf.wait, .4); return; } } else perf.long = 0; if ((perf.wait -= dt) > 0) return;
  perf.f.push(dt * 1000); perf.sum += dt; if (perf.sum < 1 || perf.f.length < 6) return;
  const L = perf.f.sort((a, b) => a - b), n = Math.max(1, Math.ceil(L.length * .88)); let m = 0; for (let i = 0; i < n; i++) m += L[i] / n; const even = L[n - 1] - L[L.length * .1 | 0] < 4; perf.f = []; perf.sum = 0;
  $('fps').textContent = `${NAME[E.q]}, ${Math.round(1000 / m)} fps`; if (!perf.auto) return; perf.again += 1; if (perf.again > perf.back) { perf.again = 0; perf.cap = 99; }
  if (perf.limit && m < perf.limit * .8) perf.limit = 0; const slow = m > Math.max(23, perf.limit * 1.18), quick = m < Math.max(19, perf.limit * 1.08);
  if (slow) {
    perf.good = 0; if (perf.raised) { /* one step too many: go back, and leave it a good while before trying again */ perf.raised = false; perf.cap = perf.at - 1; perf.again = 0; perf.back = Math.min(150, perf.back * 1.6); stepTo(perf.at - 1); return; }
    if (++perf.bad < 2 && m < 70) return; if (!perf.test) perf.test = { from: perf.at, m, low: 99 }; const t = perf.test; t.low = Math.min(t.low, perf.at);
    /* about as light as it gets, and no quicker for it: something else is holding the pace, so the detail is given back */
    if (perf.at <= 1 && t.from > 1 && m > t.m * .88 && m < 60) { perf.limit = m; perf.test = null; stepTo(t.from); return; }
    if (even && m > 30 && m < 37 && perf.at === t.from && perf.at > 1 && !perf.known) { t.leap = true; stepTo(1); } else if (perf.at > 0) stepTo(perf.at - (m > 45 ? 3 : 1)); return;
  }
  /* that helped, so it was the drawing. After a leap to the bottom, settle just below where it was slow. Any level not yet seen to be slow may be tried again */
  perf.bad = 0; if (perf.test) { const t = perf.test; perf.test = null; perf.known = true; perf.again = 0; const leap = t.leap && perf.at < t.from - 1; perf.cap = Math.min(perf.cap, Math.max(0, t.low - 1)); if (leap) { stepTo(t.from - 1); return; } }
  if (quick && ++perf.good >= 2) { if (perf.raised) perf.back = 40; perf.raised = false; const top = perf.top + (!coarse && m < 11.5 ? 2 : 0); if (perf.at < Math.min(top, perf.cap)) { stepTo(perf.at + 1); perf.raised = true; } }
}

/* the still picture dissolves into the living one once enough frames have settled behind it to match */
let readyAt = 0, seen = 0; function reveal() { const s = $('still'); cv.classList.add('on'); if (s) { s.classList.add('go'); setTimeout(() => s.remove(), 1800); } }
let prev = 0, ambT = 0;
function frame(now) {
  requestAnimationFrame(frame); if (lost) return; if (due && now > due) { due = 0; size(); } const raw = Math.min((now - prev) / 1000 || .016, .5), dt = Math.min(raw, .05); prev = now; /* on a slow machine you still walk at walking pace */ if (running) for (let r = Math.min(raw, .5) - dt; r > .002; r -= .05) walk(Math.min(r, .05)); tick(dt); tune(raw); focus_(raw); if (seen >= 0 && (++seen > 20 || now - readyAt > 1200)) { seen = -1; reveal(); }
}
function tick(dt) {
  const e = E.env; if (to) { to.k += dt / to.T; if (to.cut) { E.fade = to.k < .5 ? 1 - to.k * 2 : to.k * 2 - 1; if (to.k >= .5 && !to.done) { ms = to.b; E.cut = to.done = true; } if (to.k >= 1) { to = null; E.fade = 1; } } else { const k = clamp(to.k, 0, 1), s = k * k * (3 - 2 * k); ms = lerp(to.a, to.b, s); if (k >= 1) to = null; } } else ms += dt * 1000 * (flow ? 90 : 1);
  if (trip) tripStep(dt); e.set(ms); e.step(dt); if (running) walk(dt); else { ambT += dt; you.eye = [you.x, floorAt(you.x, you.z) + 1.62, you.z]; }
  if (pet) { const h = A.hit(...ray(pet.q.x, pet.q.y)); if (h && h.a === pet.h.a && h.t < 2.8) { const mv = sub(h.rest, pet.h.rest); A.stroke(h, mv, dt); pet.h = h; if (Math.random() < dt * 5 && len(mv) > .001) S.puff(null, 3800, .5, .16, .012); if (pet.said !== mood(h.a)) { pet.said = mood(h.a); told.add(h.a.kind + pet.said); tip(`${cap(NAMES[h.a.kind])} ${pet.said}.`, 2.4); } } }
  A.step(dt, you, E); for (const ev of A.events) { if (ev.t === 'splash') { const big = ev.k === 'apple' || ev.k === 'pebble'; if (big) S.one(ev.k === 'apple' ? 'splash1' : 'plop' + (1 + Math.random() * 3 | 0), ev.p, clamp(ev.v / 5, .25, 1), .9 + Math.random() * .25); else if (Math.random() < .35) S.one('plop2', ev.p, .10, 1.8 + Math.random() * .6); if (ev.k === 'pebble') A.scare(ev.p[0], ev.p[2]); } else if (ev.t === 'gulp') S.one('plop' + (1 + Math.random() * 3 | 0), ev.p, .30, .75 + Math.random() * .2); else if (ev.t === 'thud') { if (surfaceAt(ev.p[0], ev.p[2]) === 'water') S.one('plop' + (1 + Math.random() * 3 | 0), ev.p, .4, 1 + Math.random() * .3); else S.puff(ev.p, 260, 1.2, .10, .5); } else if (ev.t === 'ate') { if (ev.a.kind !== 'duck') { S.crunch(ev.a.headPos()); tip(`${cap(NAMES[ev.a.kind])} ${mood(ev.a)}.`); save(); } } } A.events.length = 0;
  if (Math.random() < dt * .12) { const a = Math.random() * 6.28, r = 3 + Math.random() * 11, x = you.x + Math.cos(a) * r, z = you.z + Math.sin(a) * r; if (pond(x, z) < -.8) E.water.poke(x, z, .02, .16); } E.water.pour(dt); E.water.step(dt); E.plants.float(E.water, [e.wind[0] * e.wind[2], e.wind[1] * e.wind[2]], dt);
  E.plants.shed(you.eye, E.water, e, dt); E.render(you, A, cv.width, cv.height); S.frame(you.eye, E.cam.fwd, e);
  if (running) { tipT -= dt; if (tipT < 0) near(); if (!to || !drag) clock(); if (!$('mapp').hidden && (mapT -= dt) < 0) { mapT = .08; gmap.live(you, A.list, here()); } if ((wakeT -= dt) < 0) { $('show').classList.remove('on'); document.body.classList.toggle('rest', $('panel').hidden && $('sndp').hidden && $('mapp').hidden); } }
}
let mapT = 0; const cap = s => s[0].toUpperCase() + s.slice(1); let nearT = 0;
/* a note about an animal comes up once, when you first get close or its mood changes, and then fades; how to pet is only said until you have done it */
let petted = mem.get('petted', 0); const told = new Set();
function near() {
  let b = null, bd = 9; for (const a of A.list) { const d = Math.hypot(a.x - you.x, a.z - you.z); if (d < bd) { bd = d; b = a; } } if (bd > 5) told.clear();
  if (b && bd < 2.6 && tool === 'hand') { const k = b.kind + mood(b); if (!told.has(k)) { told.add(k); tip(`${cap(NAMES[b.kind])} ${mood(b)}.${petted < 2 ? ' Hold and stroke to pet.' : ''}`, 3); return; } }
  else { const h = here(); if (h && h.id !== hereId && !trip) { hereId = h.id; tip(`${h.name}.`, 2.6); return; } } $('tip').classList.add('off');
}
const save = () => mem.set('trust', A.list.map(a => +a.trust.toFixed(2)));

/* ---------- begin ---------- */
function fail(m) { $('enter').hidden = true; $('how').textContent = m; }
async function boot() {
  if (!initGL(cv)) { fail('This browser could not start 3D graphics, so the garden cannot be drawn here. Try a recent version of Chrome, Edge, Safari or Firefox.'); return; }
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; mem.set('safe', 1); $('start').hidden = false; $('start').classList.remove('go'); $('top').hidden = $('bot').hidden = $('pad').hidden = $('show').hidden = true; pop(''); const b = $('enter'); b.hidden = false; b.disabled = false; b.textContent = 'Grow it again'; b.onclick = () => location.reload(); $('how').textContent = 'Your graphics card needed a rest. It will come back in a lighter version, and you can raise Detail again in settings.'; });
  const pause = () => new Promise(r => setTimeout(r, 20)); E = new Engine(coarse); for (const s of E.build()) { $('enter').textContent = `Growing the garden: ${s.toLowerCase()}`; await pause(); } $('enter').textContent = 'Growing the garden: animals'; await pause(); A = new Animals(E, coarse);
  const hot = window.claude && window.claude.hot && window.claude.hot.data; ms = hot && hot.ms || PRE.milky(); if (hot) { Object.assign(you, hot.you); tool = hot.tool || tool; } try { window.claude && window.claude.hot && window.claude.hot.snapshot(() => ({ ms, tool, you: { x: you.x, z: you.z, yaw: you.yaw, pitch: you.pitch } })); } catch (e) { }
  const tr = mem.get('trust', null); if (tr) A.list.forEach((a, i) => { if (tr[i]) a.trust = Math.max(a.trust, tr[i]); }); const safe = mem.get('safe', 0); if (safe) { mem.set('safe', 0); perf.top = 3; perf.at = 1; }
  E.mist = mem.get('mist', .55); E.env.windBase = mem.get('wind', .32); E.env.long = 1; S.vol = mem.get('vol', .5); S.mv = mem.get('mus', .45); you.y = floorAt(you.x, you.z); size(); addEventListener('resize', () => { due = performance.now() + 160; grab(); }); E.env.set(ms);
  $('tools').innerHTML = TOOLS.map(([k, n, s]) => `<button class="bare" type="button" data-t="${k}" aria-pressed="${k === tool}">${s}${n}</button>`).join(''); $('tools').onclick = e => { const b = e.target.closest('button'); if (b) pick(b.dataset.t); };
  $('sky').onclick = () => pop('panel'); $('panel').querySelector('.pre').onclick = e => { const b = e.target.closest('button'); if (b) { goTo(PRE[b.dataset.p]()); flow = false; $('flow').setAttribute('aria-pressed', false); } };
  $('dn').onclick = () => setDay(E.env.night > .5); $('snd').innerHTML = SON; $('mute').onclick = mute; $('snd').onclick = () => pop('sndp'); $('gear').onclick = () => pop('panel'); $('mapb').onclick = openMap; gmap = new GardenMap($('map'), travel); $('hide').onclick = () => setQuiet(true); $('full').onclick = full; $('pad').querySelectorAll('button').forEach(b => { const k = b.dataset.k, off = () => { keys[k] = false; b.classList.remove('on'); }; b.onpointerdown = e => { b.setPointerCapture(e.pointerId); keys[k] = true; b.classList.add('on'); }; b.onpointerup = b.onpointercancel = b.onlostpointercapture = off; b.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') keys[k] = true; }; b.onkeyup = off; }); $('show').onclick = () => setQuiet(false); $('flow').onclick = () => { flow = !flow; $('flow').setAttribute('aria-pressed', flow); };
  $('time').oninput = e => { drag = true; to = null; const p = laParts(ms), v = +e.target.value; ms = laTime(p.year, p.month, p.day, Math.min(v, 23.98)); }; $('time').onchange = () => { drag = false; };
  $('eye').onclick = e => { const b = e.target.closest('button'); if (!b) return; E.env.long = +b.dataset.v; $('eye').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); $('eyeN').textContent = E.env.long ? "As a camera would gather it, with the galaxy's color." : 'As your own eyes would see it: silvery, soft, nearly without color.'; };
  const bind = (id, v, f) => { $(id).value = v; $(id).oninput = e => { f(+e.target.value); mem.set(id, +e.target.value); }; }; bind('pace', rate = mem.get('pace', 1), v => rate = v); bind('mist', E.mist, v => E.mist = v); bind('wind', E.env.windBase, v => E.env.windBase = v); const wakeS = () => { if (!S.on && S.ctx) mute(); }; bind('vol', S.vol, v => { S.setVol(v); wakeS(); }); bind('mus', S.mv, v => { S.setMusic(v); wakeS(); });
  const det = v => { perf.auto = v < 0; perf.cap = 99; perf.test = null; stepTo(v < 0 ? Math.min(perf.at, perf.top) : PICK[v]); $('det').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === v)); }; det(mem.get('det', -1)); $('det').onclick = e => { const b = e.target.closest('button'); if (b) { det(+b.dataset.v); mem.set('det', +b.dataset.v); } };
  if (coarse) $('how').textContent = 'Drag on the left to walk, on the right to look. Tap to toss or touch.'; $('enter').textContent = 'Growing the garden: light'; let made = 0; E.initDepth(); for (const q of Prog.all) { if (!q.ready) { q.finish(); if (++made % 4 === 0) await pause(); } }
  /* everything is tried once out of sight, and small, so that nothing has to be prepared while you walk. A picture of this very view stands in front until the garden is ready */
  const wait = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); };
  tick(.016); wait(); { const keep = E.scale, now = ms; E.scale = .12; E.resize(cv.width, cv.height); const see = p => { E.cut = true; E.render({ eye: [p.at[0], floorAt(p.at[0], p.at[1]) + 1.62, p.at[1]], yaw: p.yaw * RAD, pitch: p.pitch * RAD }, A, cv.width, cv.height); wait(); }; for (const p of PLACES) { const t0 = performance.now(); see(p); await pause(); if (performance.now() - t0 > 700) break; } const d = laParts(ms); E.env.set(laTime(d.year, d.month, d.day, 10.5)); see(PLACES[0]); E.env.set(now); E.scale = keep; E.resize(cv.width, cv.height); E.cut = true; }
  /* a first guess at what this machine can manage, so that it starts near the right step */
  tick(.016); tick(.016); wait(); if (perf.auto) { const t0 = performance.now(); tick(.016); tick(.016); wait(); const c = (performance.now() - t0) / 2, i = [80, 50, 32, 22, 16, 12, 9].findIndex(v => c > v); stepTo(Math.min(Math.max(0, (i < 0 ? 7 : i) - (coarse ? 2 : 0)), perf.top)); }
  { const x = gl.getExtension('WEBGL_debug_renderer_info'), g = x ? String(gl.getParameter(x.UNMASKED_RENDERER_WEBGL)) : ''; if (/swiftshader|llvmpipe|basic render|software/i.test(g)) $('how').textContent = 'This browser is not using your graphics card, so the garden will move slowly. Look for "Use graphics acceleration" in its settings.'; } $('enter').textContent = 'Walk in'; $('enter').disabled = false; readyAt = performance.now();
  $('enter').onclick = () => { $('start').classList.add('go'); setTimeout(() => { $('start').hidden = true; }, calm ? 0 : 1100); $('top').hidden = $('bot').hidden = $('pad').hidden = false; running = true; cv.focus({ preventScroll: true }); S.start().then(() => { if (mem.get('mute', false)) mute(); }); tip('The map button takes you to the lake, the waterfall and more.', 6); wakeT = 12; prev = performance.now(); perf.wait = 1.2; perf.f.length = perf.sum = 0; };
  prev = performance.now(); requestAnimationFrame(frame); window.garden = { frame, fitNow: () => [E.scale, E.q, E.w, E.h], E, A, you, tick, use, ray, travel, PLACES, streamAt, floorAt, goTo, setDay, S, get ms() { return ms; }, set ms(v) { ms = v; to = null; }, set tool(t) { pick(t); }, set run(v) { running = v; } }; setInterval(save, 20000);
}
boot().catch(e => { console.error(e); fail('Something went wrong while growing the garden. Reload the page to try again.'); });
