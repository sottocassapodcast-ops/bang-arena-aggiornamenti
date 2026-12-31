// Polvere, fumo, scintille e schegge su un canvas sopra il tavolo. Si ferma da solo quando non c'è nulla da disegnare.
(function () {
'use strict';
const cv = document.getElementById('fx'), g = cv.getContext('2d'), R = (a, b) => a + Math.random() * (b - a), MAX = 420;
let P = [], raf = 0, last = 0, W = 0, H = 0, dpr = 1; const soft = {};
const C = {dust:'255,238,205', dark:'112,70,32', smoke:'235,228,215', black:'52,42,36', fire:'255,140,30', hot:'255,226,120', foam:'255,246,214', gold:'255,205,50', cactus:'120,150,60', acqua:'150,205,235', legno:'178,116,62', blood:'190,30,20', ghost:'160,225,255', green:'150,255,110', steam:'250,250,250'};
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
    else if (p.t === 'v') { const l = Math.sign(p.vx) * p.r; g.strokeStyle = `rgb(${C[p.c]})`; g.lineWidth = 2.2; g.lineCap = 'round'; g.globalAlpha *= .6; for (const z of [1, .55]) { g.beginPath(); for (let i = 0; i <= 10; i++) { const x = p.x - l * z * i / 10, y = p.y + Math.sin(p.rot + x / 90) * 9; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); } }
    else if (p.t === 'f') { p.y += Math.sin(p.age / 170 + p.r) * 1.3 * k; g.fillStyle = `rgb(${C[p.c]})`; g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.scale(1, Math.sin(p.age / 120 + p.r)); g.beginPath(); g.ellipse(0, 0, p.r, p.r * .38, 0, 0, 6.3); g.fill(); g.restore(); }
    else { g.strokeStyle = `rgb(${C[p.c]})`; g.lineWidth = p.r; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 2.5, p.y - p.vy * 2.5); g.stroke(); }
    return true; });
  g.globalAlpha = 1; if (P.length) raf = requestAnimationFrame(tick); else { raf = 0; g.clearRect(0, 0, W, H); }
}
const ring = (n, f) => { for (let i = 0; i < n; i++) f(i / n * 6.283 + R(-.2, .2), i); };
const A = {
  // quello che c'e' in aria svanisce subito
  via() { P.forEach(p => { p.life = Math.min(p.life, Math.max(0, p.age) + 240); }); },
  dust(x, y, s = 1, w = 0) { ring(11 * s + 3 | 0, a => add('s', x + Math.cos(a) * 14 * s, y + Math.sin(a) * 8 * s, Math.cos(a) * R(1.5, 4.2) * s, Math.sin(a) * R(.6, 2) * s - .4, R(13, 26) * s, R(700, 1350), Math.random() < .7 ? 'dust' : 'dark', {wait:w})); for (let i = 0; i < 5 * s; i++) add('c', x, y, R(-4, 4) * s, R(-4, -1), R(1.2, 2.6), R(400, 700), 'dark', {g:.22, d:.98, a:.9, wait:w}); },
  // fumo e lampo allo sparo, impatto di polvere e schegge sul bersaglio
  shot([x, y], [X, Y], w = 0) { const an = Math.atan2(Y - y, X - x); x += Math.cos(an) * 46; y += Math.sin(an) * 46; add('s', x, y, 0, 0, 34, 170, 'hot', {a:1, wait:w}); for (let i = 0; i < 12; i++) { const b = an + R(-.45, .45), v = R(2, 8); add('s', x, y, Math.cos(b) * v, Math.sin(b) * v - .5, R(8, 16), R(600, 1200), 'smoke', {wait:w, d:.9, gr:2.4, a:.6}); add('k', x, y, Math.cos(b) * R(8, 16), Math.sin(b) * R(8, 16), 2, R(120, 260), 'hot', {wait:w, a:1}); }
    for (let i = 1; i < 9; i++) add('s', x + (X - x) * i / 9, y + (Y - y) * i / 9, 0, -.2, 5, 500, 'smoke', {wait:w + i * 18, a:.4, gr:2}); A.impact(X, Y, w + 220); },
  impact(x, y, w = 0) { for (let i = 0; i < 14; i++) { const a = R(0, 6.28); add('k', x, y, Math.cos(a) * R(4, 11), Math.sin(a) * R(4, 11), 2, R(160, 340), 'hot', {wait:w, a:1}); add('c', x, y, R(-6, 6), R(-7, -1), R(2, 4.5), R(500, 850), 'dark', {g:.32, d:.985, a:1, wait:w}); } A.dust(x, y, 1.1, w); },
  // colpi sugli oggetti del campo: schegge o scintille, pepite che saltano, brace del falo'
  schegge(x, y, c, n, k = 1, lucide) { for (let i = 0; i < n; i++) { const a = R(-2.9, -.25), v = R(2.5, 8) * k; lucide ? add('k', x, y, Math.cos(a) * v * 1.2, Math.sin(a) * v, 2.2, R(260, 520), c, {a:1, d:.95, g:.2}) : add('c', x, y, Math.cos(a) * v, Math.sin(a) * v, R(2, 4.6) * k, R(500, 950), c, {g:.34, d:.985, a:1}); } },
  pepite(x, y, n, k = 1) { for (let i = 0; i < n; i++) add('c', x + R(-24, 24) * k, y, R(-4, 4) * k, R(-9, -4) * k, R(3, 5.5) * k, R(650, 1050), 'gold', {g:.4, d:.99, a:1, wait:i * 16}); },
  brace(x, y, k = 1) { for (let i = 0; i < 8; i++) add('s', x + R(-10, 10) * k, y, R(-.8, .8) * k, R(-3.4, -1.4) * k, R(10, 19) * k, R(300, 620), 'fire', {d:.95, a:.8, gr:.5}); for (let i = 0; i < 16; i++) add('k', x + R(-8, 8) * k, y, R(-2.4, 2.4) * k, R(-7, -2.5) * k, 1.8, R(500, 1100), i % 3 ? 'hot' : 'fire', {d:.97, a:1, wait:i * 14}); },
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
  // raffica: lunghi fili d'aria, sabbia bassa, pagliuzze e foglie che volano nel verso d (1 verso destra, -1 verso sinistra)
  wind(d = 1, s = 1) { const X = d > 0 ? -60 : W + 60, k = Math.min(1, W / 1100); for (let i = 0; i < 15 * s; i++) add('v', X - d * R(0, 260), R(H * .06, H * .9), d * R(13, 22) * (.5 + k * .5), R(-.25, .25), R(110, 290) * (.5 + k * .5), R(1500, 2300), 'foam', {d:1, a:R(.55, 1), wait:R(0, 2100)});
    for (let i = 0; i < 26 * s; i++) add('s', X - d * R(0, 200), R(H * .24, H * .84), d * R(6, 12), R(-.35, .3), R(14, 40), R(2200, 3400), i % 4 ? 'dust' : 'dark', {d:.999, a:R(.24, .46), gr:1.1, wait:R(0, 2200)}); for (let i = 0; i < 24 * s; i++) add('k', X, R(H * .2, H * .9), d * R(10, 19), R(-.5, .5), 1.2, R(1300, 2100), 'dust', {d:1, a:.5, wait:R(0, 2300)});
    for (let i = 0; i < 13 * s; i++) add('f', X, R(H * .1, H * .8), d * R(4.5, 9.5), R(-.8, .8), R(3.5, 7), R(2800, 4200), i % 3 ? 'dark' : 'gold', {d:1, a:.9, wait:R(0, 2200)}); },
  spark(x, y, s = 1) { ring(7 * s | 0, a => add('k', x, y, Math.cos(a) * R(2, 6) * s, Math.sin(a) * R(2, 6) * s, 1.6, R(160, 320), 'hot', {a:1, d:.9})); for (let i = 0; i < 4; i++) add('s', x, y, R(-1, 1), R(-1.2, 0), R(4, 8), R(260, 460), 'dust', {a:.5}); },
  legno(x, y) { add('s', x, y, 0, 0, 15, 120, 'hot', {a:1}); for (let i = 0; i < 7; i++) add('c', x, y, R(-6, 6), R(-7, -1), R(1.6, 4), R(420, 760), i % 3 ? 'legno' : 'dark', {g:.34, d:.985, a:1}); for (let i = 0; i < 3; i++) add('k', x, y, R(-9, 9), R(-9, 4), 1.8, R(120, 240), 'hot', {a:1}); add('s', x, y, R(-.6, .6), R(-1.4, -.4), 9, 620, 'smoke', {a:.5, gr:2}); },
  schianto(x, y, w, h, s = 1) { for (let i = 0; i < 46 * s; i++) add('c', x + R(0, w), y + R(0, h), R(-7, 7), R(-8, 0), R(3, 9), R(620, 1100), i % 4 ? 'legno' : 'dark', {g:.42, d:.985, a:1}); for (let i = 0; i < 12 * s; i++) add('s', x + R(0, w), y + R(0, h), R(-2, 2), R(-1.6, 0), R(16, 30), R(600, 1100), 'dust', {a:.7}); },
  brilla(x, y, w, h, n = 16) { for (let i = 0; i < n; i++) { const l = R(0, 2 * (w + h)), X = l < w ? l : l < w + h ? w : l < 2 * w + h ? l - w - h : 0, Y = l < w ? 0 : l < w + h ? l - w : l < 2 * w + h ? h : l - 2 * w - h; add('s', x + X, y + Y, R(-.5, .5), R(-1.7, -.4), R(2, 5), R(420, 900), i % 3 ? 'gold' : 'hot', {d:.98, gr:.1, a:1, wait:n > 4 ? i * 9 : 0}); } },
  puff(x, y, s = 1) { for (let i = 0; i < 4 + 7 * s; i++) add('s', x + R(-10, 10), y, R(-2.2, 2.2) * s, R(-.9, -.1), R(6, 13) * (.6 + s * .6), R(450, 900), i % 3 ? 'dust' : 'dark', {a:.6}); for (let i = 0; i < 4 * s; i++) add('f', x, y, R(-2, 2), R(-2.6, -.8), R(2, 3.6), R(600, 1000), 'dark', {g:.09, d:.985, a:.9}); }
};
window.Fx = new Proxy({}, {get:(_, k) => (...a) => { if (!document.hidden && A[k]) A[k](...a); }});
window.FxState = () => P.length;
addEventListener('resize', size); size();
setInterval(() => { if (!document.getElementById('home').hidden) Fx.ember(); }, 260);
// il vento: raffiche a intervalli e versi diversi, che piegano il tavolo, si sentono e spesso portano il rotolacampo
let side = Math.random() < .5 ? 1 : -1;
function gust(d, s = R(.7, 1.15), roll = Math.random() < .7) { const G = document.getElementById('game'); if (G.hidden || document.hidden || d === undefined && G.classList.contains('inscena')) return; side = d || (Math.random() < .7 ? -side : side); G.style.setProperty('--vd', side); G.classList.remove('vento'); void G.offsetWidth; G.classList.add('vento'); setTimeout(() => G.classList.remove('vento'), 4200); A.wind(side, s); if (window.Snd && Snd.wind) Snd.wind(side, s); if (roll) setTimeout(() => window.Weed && Weed.roll(side), R(300, 1100)); }
window.Vento = gust; (function next() { setTimeout(() => { gust(); next(); }, R(8000, 17000)); })();
})();
