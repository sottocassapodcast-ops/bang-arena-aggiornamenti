// Polvere, fumo, scintille e schegge su un canvas sopra il tavolo. Si ferma da solo quando non c'è nulla da disegnare.
(function () {
'use strict';
const cv = document.getElementById('fx'), g = cv.getContext('2d'), calm = matchMedia('(prefers-reduced-motion:reduce)'), R = (a, b) => a + Math.random() * (b - a), MAX = 420;
let P = [], raf = 0, last = 0, W = 0, H = 0, dpr = 1; const soft = {};
const C = {dust:'255,238,205', dark:'112,70,32', smoke:'235,228,215', black:'52,42,36', fire:'255,140,30', hot:'255,226,120', foam:'255,246,214', gold:'255,205,50', blood:'190,30,20', ghost:'160,225,255', green:'150,255,110', steam:'250,250,250'};
function sprite(c) { if (soft[c]) return soft[c]; const s = document.createElement('canvas'); s.width = s.height = 64; const x = s.getContext('2d'), d = x.createRadialGradient(32, 32, 0, 32, 32, 32); d.addColorStop(0, `rgba(${C[c]},.95)`); d.addColorStop(.45, `rgba(${C[c]},.45)`); d.addColorStop(1, `rgba(${C[c]},0)`); x.fillStyle = d; x.fillRect(0, 0, 64, 64); return soft[c] = s; }
function size() { dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; }
// tipo: s sbuffo morbido, c scheggia, k scintilla
function add(t, x, y, vx, vy, r, life, c, o = {}) { if (P.length >= MAX) P.shift(); P.push({t, x, y, vx, vy, r, life, age:-(o.wait || 0), c, g:o.g || 0, d:o.d ?? .94, gr:o.gr ?? 1.6, a:o.a ?? .85, rot:R(0, 6), vr:R(-.2, .2)}); if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } }
function tick(now) {
  const k = Math.min(3, (now - last) / 16.7); last = now; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  P = P.filter(p => { p.age += k * 16.7; if (p.age < 0) return true; const f = p.age / p.life; if (f >= 1) return false;
    const q = p.d ** k; p.vx *= q; p.vy = p.vy * q + p.g * k; p.x += p.vx * k; p.y += p.vy * k; p.rot += p.vr * k; g.globalAlpha = p.a * (f < .12 ? f / .12 : 1 - (f - .12) / .88);
    if (p.t === 's') { const r = p.r * (1 + p.gr * f); g.drawImage(sprite(p.c), p.x - r, p.y - r, r * 2, r * 2); }
    else if (p.t === 'c') { g.fillStyle = `rgb(${C[p.c]})`; g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillRect(-p.r, -p.r * .4, p.r * 2, p.r * .8); g.restore(); }
    else { g.strokeStyle = `rgb(${C[p.c]})`; g.lineWidth = p.r; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 2.5, p.y - p.vy * 2.5); g.stroke(); }
    return true; });
  g.globalAlpha = 1; if (P.length) raf = requestAnimationFrame(tick); else { raf = 0; g.clearRect(0, 0, W, H); }
}
const ring = (n, f) => { for (let i = 0; i < n; i++) f(i / n * 6.283 + R(-.2, .2), i); };
const A = {
  dust(x, y, s = 1, w = 0) { ring(11 * s + 3 | 0, a => add('s', x + Math.cos(a) * 14 * s, y + Math.sin(a) * 8 * s, Math.cos(a) * R(1.5, 4.2) * s, Math.sin(a) * R(.6, 2) * s - .4, R(13, 26) * s, R(700, 1350), Math.random() < .7 ? 'dust' : 'dark', {wait:w})); for (let i = 0; i < 5 * s; i++) add('c', x, y, R(-4, 4) * s, R(-4, -1), R(1.2, 2.6), R(400, 700), 'dark', {g:.22, d:.98, a:.9, wait:w}); },
  // fumo e lampo allo sparo, impatto di polvere e schegge sul bersaglio
  shot([x, y], [X, Y], w = 0) { const an = Math.atan2(Y - y, X - x); x += Math.cos(an) * 46; y += Math.sin(an) * 46; add('s', x, y, 0, 0, 34, 170, 'hot', {a:1, wait:w}); for (let i = 0; i < 12; i++) { const b = an + R(-.45, .45), v = R(2, 8); add('s', x, y, Math.cos(b) * v, Math.sin(b) * v - .5, R(8, 16), R(600, 1200), 'smoke', {wait:w, d:.9, gr:2.4, a:.6}); add('k', x, y, Math.cos(b) * R(8, 16), Math.sin(b) * R(8, 16), 2, R(120, 260), 'hot', {wait:w, a:1}); }
    for (let i = 1; i < 9; i++) add('s', x + (X - x) * i / 9, y + (Y - y) * i / 9, 0, -.2, 5, 500, 'smoke', {wait:w + i * 18, a:.4, gr:2}); A.impact(X, Y, w + 220); },
  impact(x, y, w = 0) { for (let i = 0; i < 14; i++) { const a = R(0, 6.28); add('k', x, y, Math.cos(a) * R(4, 11), Math.sin(a) * R(4, 11), 2, R(160, 340), 'hot', {wait:w, a:1}); add('c', x, y, R(-6, 6), R(-7, -1), R(2, 4.5), R(500, 850), 'dark', {g:.32, d:.985, a:1, wait:w}); } A.dust(x, y, 1.1, w); },
  hit(x, y) { ring(16, a => add('c', x, y, Math.cos(a) * R(2, 7), Math.sin(a) * R(2, 7) - 1, R(1.8, 3.6), R(400, 750), 'blood', {g:.25, a:.95})); A.dust(x, y, .8); },
  boom(x, y) { add('s', x, y, 0, 0, 130, 260, 'hot', {a:1}); ring(30, a => { const v = R(3, 13); add('s', x, y, Math.cos(a) * v, Math.sin(a) * v, R(16, 34), R(380, 800), 'fire', {d:.88, a:.95}); add('s', x, y, Math.cos(a) * v * .7, Math.sin(a) * v * .7 - 1, R(22, 44), R(1000, 2100), 'black', {d:.92, gr:2, a:.6, wait:120}); add('k', x, y, Math.cos(a) * R(9, 22), Math.sin(a) * R(9, 22), 3, R(300, 650), 'hot', {a:1, d:.95}); add('c', x, y, Math.cos(a) * R(4, 12), Math.sin(a) * R(4, 12) - 3, R(3, 7), R(800, 1400), 'dark', {g:.35, d:.985, a:1}); }); A.dust(x, y, 2.4, 140); },
  heal(x, y) { for (let i = 0; i < 16; i++) add('s', x + R(-34, 34), y + R(0, 34), R(-.4, .4), R(-2.8, -1), R(4, 9), R(700, 1200), i % 3 ? 'foam' : 'green', {d:.98, gr:.3, a:.9, wait:i * 25}); },
  gold(x, y) { for (let i = 0; i < 18; i++) add('c', x, y, R(-5, 5), R(-8, -3), R(2.5, 4.5), R(700, 1100), 'gold', {g:.34, d:.985, a:1, wait:i * 12}); },
  // scia di zoccoli o ruote lungo il tavolo
  gallop(y) { for (let i = 0; i < 46; i++) add('s', -20 + (W + 40) * i / 46, y + R(-12, 14), R(-1.6, .2), R(-1.3, -.1), R(18, 38), R(900, 1600), i % 3 ? 'dust' : 'dark', {wait:i * 16, gr:1.8, a:.8}); },
  arrows([x, y], t) { for (const [X, Y] of t) A.dust(X, Y, .7, 330); A.dust(x, y, .5); },
  tornado(x, y) { for (let i = 0; i < 130; i++) { const h = i / 130, a = i * .55, r = 16 + h * 120; add('s', x + Math.cos(a) * r, y + 90 - h * 230, -Math.sin(a) * 5, R(-1.2, .2), R(9, 20) * (.6 + h), R(700, 1500), i % 3 ? 'dust' : 'dark', {wait:h * 550, d:.96, a:.65}); } },
  steam() { for (let i = 0; i < 44; i++) add('s', W * .2 + W * .6 * i / 44, H * .3 + R(-10, 10), R(-1.4, -.2), R(-2.2, -.7), R(12, 28), R(900, 1700), i % 5 ? 'steam' : 'black', {wait:i * 20, gr:2, a:.5}); },
  ghost(x, y) { ring(22, a => add('s', x + Math.cos(a) * 40, y + Math.sin(a) * 30, -Math.sin(a) * 2, Math.cos(a) * 2 - 1.6, R(10, 20), R(900, 1600), 'ghost', {a:.6})); },
  star(x, y) { ring(26, a => add('k', x, y, Math.cos(a) * R(5, 12), Math.sin(a) * R(5, 12), 3, R(400, 800), 'gold', {a:1, d:.95})); },
  death(x, y) { A.dust(x, y, 2.6); for (let i = 0; i < 16; i++) add('s', x + R(-50, 50), y + R(-10, 30), R(-.5, .5), R(-1.6, -.5), R(16, 34), R(1400, 2400), 'black', {a:.4, wait:i * 30}); },
  trail(x, y) { add('s', x + R(-20, 20), y + R(10, 40), R(-.6, .6), R(-.3, .5), R(7, 13), R(400, 700), 'dust', {a:.5}); },
  ember() { add('s', R(0, W), H + 8, R(-.5, .5), R(-2.6, -1.1), R(1.8, 4.5), R(3500, 6500), Math.random() < .6 ? 'fire' : 'hot', {d:1, gr:-.4, a:.9}); },
  wind() { const y = R(H * .2, H * .7); for (let i = 0; i < 9; i++) add('s', -40 - i * 26, y + R(-30, 30), R(6, 9), R(-.3, .3), R(16, 36), R(2600, 3800), 'dust', {d:.998, a:.3, gr:1}); }
};
window.Fx = new Proxy({}, {get:(_, k) => (...a) => { if (!calm.matches && !document.hidden && A[k]) A[k](...a); }});
window.FxState = () => P.length;
addEventListener('resize', size); size();
setInterval(() => { if (!document.getElementById('home').hidden) Fx.ember(); }, 260);
// un colpo di vento ogni tanto, e una palla di fieno che rotola
setInterval(() => { if (document.getElementById('game').hidden || calm.matches || document.hidden) return; Fx.wind(); if (Math.random() < .5) { const w = document.getElementById('weed'); w.classList.remove('go'); void w.offsetWidth; w.style.top = R(38, 62) + '%'; w.classList.add('go'); } }, 9000);
})();
