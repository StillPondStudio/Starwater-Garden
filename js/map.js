/* The garden map: drawn once from the land itself, with you and the animals moving on top. North is up. */
import { clamp, RAD } from './gl.js';
import { height, pond, pathDist, streamAt, TREES, PLACES, REACH, BR, DK, PIER, TEA, FALL, stream } from './land.js';
const N = 640, K = N / (REACH * 2), px = v => (v + REACH) * K;
export class GardenMap {
  constructor(el, go) {
    this.el = el; this.base = document.createElement('canvas'); this.top = document.createElement('canvas'); for (const c of [this.base, this.top]) { c.width = c.height = N; c.setAttribute('aria-hidden', 'true'); el.append(c); } this.top.style.zIndex = 1;
    for (const p of PLACES) { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = '<i></i>'; b.append(p.name); b.setAttribute('aria-label', `Go to the ${p.name.replace(/^The /, '')}`); b.style.left = px(p.dot ? p.dot[0] : p.at[0]) / N * 100 + '%'; b.style.top = px(p.dot ? p.dot[1] : p.at[1]) / N * 100 + '%'; b.onclick = () => go(p); el.append(b); p.b = b; }
  }
  draw() {
    this.done = true; const g = this.base.getContext('2d'), im = g.createImageData(N, N), D = im.data, H = new Float32Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) H[j * N + i] = height((i + .5) / K - REACH, (j + .5) / K - REACH);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = (i + .5) / K - REACH, z = (j + .5) / K - REACH, r = Math.hypot(x, z), k = j * N + i, a = clamp((REACH - r) * K * .5, 0, 1); if (!a) continue; const gx = (H[k + (i < N - 1)] - H[k - (i > 0)]) * K * .5, gz = (H[Math.min(N * N - 1, k + N)] - H[Math.max(0, k - N)]) * K * .5, sh = clamp(1 - gx * .85 - gz * .85, .45, 1.7), cliff = clamp(Math.hypot(gx, gz) - .8, 0, 1), sd = pond(x, z), st = streamAt(x, z), wet = Math.max(clamp(.5 - sd * 2, 0, 1), st ? clamp(.5 - (st.d - st.hw) * 2, 0, 1) : 0), pd = clamp(1.5 - pathDist(x, z), 0, 1);
      let c = [34 + H[k] * 1.6, 50 + H[k] * 1.8, 40 + H[k] * 1.1].map(v => v * sh); c = c.map((v, q) => v + ([124, 116, 102][q] * sh * .8 - v) * cliff); c = c.map((v, q) => v + ([176, 160, 130][q] - v) * pd * .85); const dp = clamp(-sd / 7, 0, 1); c = c.map((v, q) => v + ([58 - 24 * dp, 104 - 40 * dp, 132 - 40 * dp][q] - v) * wet); D[k * 4] = c[0]; D[k * 4 + 1] = c[1]; D[k * 4 + 2] = c[2]; D[k * 4 + 3] = a * 255;
    }
    g.putImageData(im, 0, 0); const dot = (x, z, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(px(x), px(z), r, 0, 7); g.fill(); };
    for (const t of [...TREES].sort((a, b) => a[1] - b[1])) { if (Math.hypot(t[0], t[1]) > REACH - 2) continue; const r = [4.0, 3.2, 3.8, 2.5, 1.5][t[2]] * t[3] * K * .86; dot(t[0] + .5, t[1] + .7, r, 'rgba(6,10,12,.35)'); dot(t[0], t[1], r, ['#3f5c38', '#a9688a', '#5d7848', '#274535', '#7d9443'][t[2]]); dot(t[0] - .5, t[1] - .5, r * .55, ['#527446', '#c98aa8', '#759255', '#33573f', '#9db35a'][t[2]]); }
    g.strokeStyle = '#d9b78a'; g.lineWidth = 5; g.lineCap = 'butt'; const line = (x, a, b, w = 5) => { g.lineWidth = w; g.beginPath(); g.moveTo(px(x), px(a)); g.lineTo(px(x), px(b)); g.stroke(); }; line(BR.x, BR.z0, BR.z1, 6); line(DK.x, DK.z0, DK.z1, 6); line(PIER.x, PIER.z0, PIER.z1, 6); line(PIER.x, PIER.hz, PIER.z1, 14); g.fillStyle = '#8d5a3c'; g.fillRect(px(TEA.x - 3.6), px(TEA.z - 3.6), 7.2 * K, 7.2 * K); g.fillStyle = '#b57a50'; g.fillRect(px(TEA.x - 3.6), px(TEA.z - 3.6), 7.2 * K, 3.6 * K);
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28; dot(60 + Math.cos(a) * 5.6, -40 + Math.sin(a) * 5.6, 2.4, '#c9c6bb'); } g.strokeStyle = '#eef6fa'; g.lineWidth = 5; g.beginPath(); g.moveTo(px(FALL.x), px(FALL.z - 1.6)); g.lineTo(px(FALL.x), px(FALL.z + 1.6)); g.stroke();
    { let s = 5; const R = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 70; i++) { const a = R() * 6.28, r = Math.sqrt(R()); dot(-14 + Math.cos(a) * 34 * r, -61 + Math.sin(a) * 23 * r, 1.5, 'rgba(120,255,190,.75)'); } for (let i = 0; i < 90; i++) { const a = R() * 6.28, r = 8 + R() * 15; dot(60 + Math.cos(a) * r, -40 + Math.sin(a) * r * .85, 1.4, ['#efe9da', '#e8b45c', '#9a86d6'][i % 3]); } }
    g.strokeStyle = 'rgba(238,240,244,.28)'; g.lineWidth = 2; g.beginPath(); g.arc(N / 2, N / 2, N / 2 - 1.5, 0, 7); g.stroke();
  }
  live(you, list, here) {
    if (!this.done) this.draw(); const g = this.top.getContext('2d'); g.clearRect(0, 0, N, N); for (const a of list) { g.fillStyle = 'rgba(8,10,14,.6)'; g.beginPath(); g.arc(px(a.x), px(a.z), 6.2, 0, 7); g.fill(); g.fillStyle = '#fff3dc'; g.beginPath(); g.arc(px(a.x), px(a.z), 4, 0, 7); g.fill(); }
    g.save(); g.translate(px(you.x), px(you.z)); g.rotate(you.yaw); const v = g.createRadialGradient(0, 0, 0, 0, 0, 64); v.addColorStop(0, 'rgba(255,201,135,.55)'); v.addColorStop(1, 'rgba(255,201,135,0)'); g.fillStyle = v; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 64, -Math.PI / 2 - .56, -Math.PI / 2 + .56); g.fill(); g.fillStyle = '#ffc987'; g.strokeStyle = '#22170a'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -17); g.lineTo(11, 12); g.lineTo(0, 6); g.lineTo(-11, 12); g.closePath(); g.stroke(); g.fill(); g.restore();
    for (const p of PLACES) p.b.toggleAttribute('data-here', p === here);
  }
}
