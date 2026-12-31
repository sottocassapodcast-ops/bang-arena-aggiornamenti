// Suoni veri e musica. Partono dopo il primo tocco, come chiedono i browser.
(function () {
'use strict';
const get = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : +v; } catch { return d; } }, put = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
const vol = {m:get('volm', .45), s:get('vols', .9)}, buf = {}, web = location.protocol.startsWith('http');
let ac, gm, gs, el, list = [], mode = null, ready = false;
// quale file suona per ogni carta o effetto
const MAP = {spara:'spara', sventagliata:'mitraglia', mitraglia:'mitraglia', howitzer:'cannone', duello:'duello', agguato:'frecce', freccia:'frecce', squaw:'frecce', bottega:'emporio', giro:'saloon', dinamite:'miccia', bomba:'miccia', gattabuia:'prigione', c_prisoner:'prigione', cavallo:'cavallo', bandidos:'cavallo', pony:'cavallo', conestoga:'diligenza',
  carovana:'diligenza', carovana2:'diligenza', cassaforte:'monete', poker:'monete', taglia:'monete', sacco:'monete', forziere:'monete', barile:'barile', scippo:'panico', sgambetto:'frusta', frusta:'frusta', cancan:'piano', ragtime:'piano', pugno:'pugno', rissa:'pugno', springfield:'fucile', caccia:'fucile', bigfifty:'arma', tomahawk:'coltello', pugnale:'coltello', tornado:'tornado',
  fantasma:'fantasma', c_ghost:'fantasma', serpente:'serpente', placca:'metallo', campanile:'evento', prossima:'treno', vapore:'treno', serbatoio:'treno', colpo:'spara', knife:'spara', flintlock:'spara', derringer:'spara', pepperbox:'spara', rapina:'spara', mira:'fucile', ricarica:'arma', binocolo:'arma', binodc:'arma'};
for (const k of ['birra', 'whisky', 'tequila', 'cicchetto', 'fusto', 'borraccia', 'ultimogiro', 'birragold']) MAP[k] = 'birra';
const NAMES = 'arma barile birra carta cavallo colpito diligenza duello emporio esplosione frecce frusta miccia mitraglia monete morte panico prigione saloon schivata sconfitta spara turno vittoria treno pugno fantasma serpente cannone fucile coltello tornado evento pepita piano metallo vinci perdi'.split(' ');
const load = n => buf[n] = buf[n] || fetch(`audio/${n}.mp3`).then(r => r.arrayBuffer()).then(b => ac.decodeAudioData(b)).then(b => buf[n] = b).catch(() => { buf[n] = null; });
function play(n, v = 1) {
  if (!ready || !vol.s) return; const b = buf[n];
  if (b && b.getChannelData) { const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; g.gain.value = v; s.connect(g).connect(gs); s.start(); return s; }
  else if (!web || b === null) { const a = new Audio(`audio/${n}.mp3`); a.volume = Math.min(1, vol.s * v); a.play().catch(() => {}); }
  else load(n).then(() => buf[n] && play(n, v));
}
// colpi e gesti con un suono tutto loro (stanno in tocca.js); se manca si torna a quello di prima
const GESTI = {pugno:'cazzotto', rissa:'rissa', pugnale:'lama', knife:'lama', tomahawk:'ascia', freccia:'freccia', fuga:'passi', grimaldello:'lucchetto', forziere:'lucchetto', mappa:'pagina', bibbia:'pagina', rimborso:'pagina', mostwanted:'pagina', scambio:'pagina', giu:'tuffo', schiva:'tuffo', salvo:'tuffo', cespuglio:'tuffo', cappello:'tuffo', sombrero:'tuffo', cactus:'cactus'};
Object.assign(MAP, {ruggine:'metallo', ritorno:'spara', doppia:'fucile', pelo:'schivata', cassa:'barile'});
const gesto = c => { const n = GESTI[c]; if (!n || !(window.TOCCHI || {})[n]) return false; tocco(n, .85, .95 + Math.random() * .1); return true; };
const card = c => gesto(c) || play(MAP[c] || (Grilletto.CARDS[c] ? Grilletto.CARDS[c].w ? 'arma' : Grilletto.CARDS[c].b === 'w' ? 'treno' : 'carta' : 'carta'));
// fine partita: la musica si abbassa e lascia il posto alla fanfara o alla pernacchia
let last = null; // chi muore e perde subito dopo sente la pernacchia una volta sola
function finale(win) {
  const n = win ? 'vinci' : 'perdi', old = win ? 'vittoria' : 'sconfitta', now = Date.now(); if (last && last.n === n && now - last.t < 5000) return; if (last && last.s) try { last.s.stop(); } catch {} const me = last = {n, t:now};
  if (!ready || !ac || !web) return play(old); const low = on => { if (gm) gm.gain.setTargetAtTime(vol.m * (on ? .08 : 1), ac.currentTime, on ? .08 : .6); };
  Promise.resolve(load(n)).then(() => { if (last !== me) return; const b = buf[n]; if (!b || !b.getChannelData) return play(old); low(true); me.s = play(n); setTimeout(() => last === me && low(false), b.duration * 1000 + 150); });
}
const setVol = () => { if (gm) gm.gain.value = vol.m; else if (el) el.volume = vol.m; if (gs) gs.gain.value = vol.s; };
function next() { if (!list.length) list = mode === 'menu' ? ['menu'] : ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7'].map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]); el.src = `audio/${list.pop()}.mp3`; if (vol.m) el.play().catch(() => {}); }
function music(m) { if (mode === m) return; mode = m; list = []; if (ready) next(); }
function wake() {
  if (ready) { if (ac && ac.state === 'suspended') ac.resume(); if (vol.m && el.paused && el.src) el.play().catch(() => {}); return; }
  ready = true; el = new Audio(); el.onended = next;
  try { ac = new AudioContext(); gs = ac.createGain(); gs.connect(ac.destination); if (web) { gm = ac.createGain(); gm.connect(ac.destination); ac.createMediaElementSource(el).connect(gm); NAMES.forEach((n, i) => setTimeout(load, i * 40, n)); } } catch {}
  setVol(); next(); setTimeout(() => scalda(), 1500);
}
addEventListener('pointerdown', wake); addEventListener('pointerup', wake); addEventListener('keydown', wake);
addEventListener('visibilitychange', () => { if (!ready) return; if (document.hidden) el.pause(); else if (vol.m) el.play().catch(() => {}); });
// dove il browser lo permette (per esempio nel programma) l'audio parte senza aspettare un tocco
try { const t = new AudioContext(); if (t.state === 'running') wake(); t.close(); } catch {}
// fruscio del vento, fatto al momento: rumore filtrato che cresce, passa da un lato all'altro e si spegne
let hiss; function wind(d, s) { if (!ready || !ac || !vol.s || ac.state !== 'running') return; if (!hiss) { hiss = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate); const x = hiss.getChannelData(0); let l = 0; for (let i = 0; i < x.length; i++) { l = l * .97 + (Math.random() * 2 - 1) * .03; x[i] = l * 9; } }
  const t = ac.currentTime, n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner(); n.buffer = hiss; n.loop = true; f.type = 'bandpass'; f.Q.value = 1.5; f.frequency.setValueAtTime(260, t); f.frequency.linearRampToValueAtTime(720 * s, t + 1.5); f.frequency.linearRampToValueAtTime(430, t + 2.5); f.frequency.linearRampToValueAtTime(640, t + 3.2); f.frequency.linearRampToValueAtTime(240, t + 4.8); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.34 * s, t + 1.4); g.gain.linearRampToValueAtTime(.2 * s, t + 2.6); g.gain.linearRampToValueAtTime(0, t + 4.8); p.pan.setValueAtTime(-.7 * d, t); p.pan.linearRampToValueAtTime(.7 * d, t + 4.5); n.connect(f).connect(g).connect(p).connect(gs); n.start(); n.stop(t + 4.9); }
// colpi sugli oggetti del campo: suoni brevi dentro tocca.js, ogni volta un po' piu' acuti o piu' gravi
const TOC = {}; function tocco(n, v = 1, r = 1) { const d = (window.TOCCHI || {})[n]; if (!d || !ready || !ac || !vol.s) return; const go = b => { if (!b) return; const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; s.playbackRate.value = r; g.gain.value = v; s.connect(g).connect(gs); s.start(); };
  pronto(n).then(go); }
function pronto(n) { return TOC[n] = TOC[n] || ac.decodeAudioData(Uint8Array.from(atob(TOCCHI[n]), c => c.charCodeAt(0)).buffer).catch(() => null); }
const scalda = () => { if (ready && ac && window.TOCCHI) Object.keys(TOCCHI).forEach((n, i) => setTimeout(pronto, i * 40, n)); };
window.Snd = {play, finale, wind, tocco, gesto, warm:n => ready && ac ? Promise.race([Promise.resolve(load(n)), new Promise(r => setTimeout(r, 1500))]) : Promise.resolve(), card, music, vol, set(k, v) { vol[k] = v; put('vol' + k, v); setVol(); if (k === 'm' && ready) v ? el.play().catch(() => {}) : el.pause(); }, get state() { return {ready, mode, src:el && el.src, paused:el && el.paused, buf:Object.values(buf).filter(b => b && b.getChannelData).length}; }};
})();
