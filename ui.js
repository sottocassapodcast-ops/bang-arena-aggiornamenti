{
'use strict';
const {CARDS, DECKS, CHARS, LEG, ROLES, EXP, EVENTS, EQUIP, FEATS, STATIONS, LOCO, SUITS, Game, botAnswer} = Grilletto, {I} = Art;
const $ = i => document.getElementById(i), wait = ms => new Promise(r => setTimeout(r, ms));
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const store = (k, v, s = sessionStorage) => { try { if (v === undefined) return JSON.parse(s.getItem(k)); v === null ? s.removeItem(k) : s.setItem(k, JSON.stringify(v)); } catch { return null; } };
const BOTS = ['Gino', 'Pina', 'Tano', 'Rosy', 'Ciccio', 'Mirella', 'Ugo', 'Nando', 'Carmela'];
const opt = Object.assign({n:5, exp:[], fast:0, name:'', lv:1, b:3, t:10, pg:0, io:''}, store('opzioni', undefined, localStorage) || {}), save = () => store('opzioni', opt, localStorage);
let V = null, answer = null, sel = [], cur = null, quit = null, gen = 0, info = '';   // V: ultima vista ricevuta, cur: opzione scelta

// --- finestre
const VERSIONE = 23; // la scrive prepara.py a ogni aggiornamento
function modal(html, close) { hide(); $('modal').innerHTML = html ? `<div class="modal" role="dialog" aria-modal="true"><div class="frame"><div class="panel">${html}${close && close !== 1 ? `<button class="btn" data-x>${close}</button>` : ''}</div>${close === 1 ? '<button class="xx" data-x aria-label="Chiudi"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>' : ''}</div></div>` : ''; const x = $('modal').querySelector('[data-x]'); if (x) { x.onclick = () => { modal(); if (V) paint(); }; x.focus({preventScroll:true}); } }
const tap = (root, q, f) => root.querySelectorAll(q).forEach(e => { e.onclick = () => f(e); e.onkeydown = k => { if (k.key === 'Enter' || k.key === ' ') { k.preventDefault(); e.click(); } }; });
addEventListener('keydown', e => { if (e.key === 'Escape') { const x = $('modal').querySelector('[data-x]'); if (x) x.click(); else if (V && (sel.length || cur)) { sel = []; cur = null; paint(); } } });
const def = (img, t, d) => `<div>${img}<p><b>${t}</b><br>${d}</p></div>`;
const cardOf = (k, e) => { const l = e && DECKS[e][k] ? DECKS[e][k].split(' ')[0] : null; return Art.card({k, c:l ? l[0] : 'x', v:l ? +l.slice(1) : 0}, '', 1); };
// che cosa cambia ogni espansione
const EXI = k => Art.im({dodge:'a_howitzer', noon:'a_ev_mezzogiorno', fist:'a_ev_pugnodi', wild:'a_ev_wildwest', gold:'a_eq_setaccio', shadow:'a_fantasma', valley:'a_bandidos', armed:'a_bandoliera', train:'a_vapore', legends:'a_L_macigno', wanted:'a_claus'}[k]);
const CAMBIA = {
  dodge:'Entrano 40 carte e 15 personaggi e si può giocare in 8. Le carte con il bordo verde si mettono davanti a te e si usano solo dal turno dopo. Alcune carte, per funzionare, chiedono di scartarne un\'altra.',
  noon:'Dal secondo giro, all\'inizio del turno dello Sceriffo si scopre un evento: la sua regola vale per tutti fino all\'evento successivo. L\'ultimo, Mezzogiorno di Fuoco, resta fino alla fine e toglie 1 vita a ogni turno.',
  fist:'Altri 15 eventi, con le stesse regole di Mezzogiorno di Fuoco: uno nuovo a ogni giro. Se scegli tutte e due le espansioni gli eventi si mescolano insieme.',
  wild:'10 eventi folli e 8 personaggi. L\'evento non cambia a ogni giro: ne arriva uno nuovo quando qualcuno gioca una Diligenza o una Wells Fargo.',
  gold:'Ogni vita che togli agli altri vale 1 pepita d\'oro. Le pepite si spendono nella Bottega dell\'oro, dove ci sono sempre 3 equipaggiamenti scoperti. Ci sono anche 8 personaggi.',
  shadow:'Variante di Gold Rush: chi viene eliminato non resta a guardare, torna come ombra nel proprio turno.',
  valley:'16 carte nuove e 8 personaggi. Alcune carte si giocano fuori dal tuo turno, per salvare un altro giocatore o per evitare un effetto; altre si mettono davanti a un avversario e lo tormentano.',
  armed:'Arrivano le carte arancioni, più forti ma a cariche, e 8 personaggi.',
  train:'Accanto al tavolo passa un treno. Avanza di stazione in stazione e, quando arriva al capolinea, la locomotiva ha un effetto su tutti. I vagoni si prendono e restano davanti a te come carte blu.',
  legends:'Si usano solo i 16 personaggi del gioco base, ma ognuno ha un secondo lato: la Leggenda. Ci arrivi compiendo Imprese.',
  wanted:'5 personaggi speciali. I suoi 2 eventi entrano solo se giochi anche Mezzogiorno di Fuoco o Per un Pugno di Carte.'
};
function RULES(exp) {
  const X = e => { const cs = Object.keys(DECKS[e] || {}).filter(k => e === 'base' || CARDS[k].x === e), ch = Object.keys(CHARS).filter(k => (CHARS[k].x || 'base') === e), ev = Object.keys(EVENTS).filter(k => EVENTS[k].x === e), out = CAMBIA[e] ? [`<p><b>${CAMBIA[e]}</b></p>`] : [];
    if (cs.length) out.push('<h3>Carte</h3><div class="defs">' + cs.map(k => def(cardOf(k, e), `${CARDS[k].n} ×${DECKS[e][k].split(' ').length}`, CARDS[k].d)).join('') + '</div>');
    if (e === 'train') out.push('<h3>Vagoni</h3><div class="defs">' + Object.keys(CARDS).filter(k => CARDS[k].b === 'w').map(k => def(cardOf(k), CARDS[k].n, CARDS[k].d)).join('') + '</div><h3>Stazioni e locomotive</h3><p>Nel tuo turno puoi far avanzare il treno di 1 stazione e prendere un vagone pagando la stazione a cui è accoppiato. ' + Object.values(LOCO).map(l => `<b>${l.n}:</b> ${l.d}`).join(' ') + '</p><p>' + Object.values(STATIONS).map(s => `<b>${s.n}:</b> ${s.d}.`).join(' ') + '</p>');
    if (e === 'gold') out.push('<h3>Equipaggiamenti</h3><p>Prendi 1 pepita per ogni vita che togli agli altri. Nel tuo turno compri gli equipaggiamenti scoperti, o fai scartare quelli degli altri pagando il costo più 1. Una Birra può valere 1 pepita.</p><div class="defs">' + Object.keys(EQUIP).map(k => def(Art.plain('eq_' + k), `${EQUIP[k].n}, ${EQUIP[k].c} pepite`, EQUIP[k].d)).join('') + '</div>');
    if (e === 'legends') out.push('<h3>Imprese</h3><p>Hai 5 segnalini Fama. Una volta a turno puoi compiere un\'Impresa (2 segnalini) o, a fine turno, vantarne una (1 segnalino). Quando li finisci diventi una Leggenda con un\'abilità più forte: da lì ogni Impresa toglie 1 vita a un\'altra Leggenda.</p><div class="defs">' + Object.keys(FEATS).map(k => def(`<img class="wide" loading="lazy" src="img/f_${k}.webp" alt="">`, FEATS[k].n, FEATS[k].d)).join('') + '</div><h3>Abilità leggendarie</h3><div class="defs">' + Object.keys(LEG).map(k => def(Art.plain('L_' + k), CHARS[k].n, LEG[k].d)).join('') + '</div>');
    if (e === 'armed') out.push('<p>Le carte arancioni entrano con 3 cariche: le spendi per usarle, a zero si scartano. Guadagni 1 carica quando giochi una carta blu e per ogni carta scartata a fine turno. Massimo 4 per carta e per personaggio.</p>');
    if (ev.length) out.push('<h3>Eventi</h3><div class="defs">' + ev.map(k => def(Art.plain('ev_' + k), EVENTS[k].n, EVENTS[k].d)).join('') + '</div>');
    if (ch.length) out.push('<h3>Personaggi</h3><div class="defs">' + ch.map(k => def(Art.plain(k), `${CHARS[k].n}, ${CHARS[k].hp} vite`, CHARS[k].d)).join('') + '</div>');
    if (e === 'shadow') out.push('<p>Chi viene eliminato torna in gioco solo nel proprio turno, senza vite: pesca 2 carte, gioca e poi esce di nuovo. Il Rinnegato ombra gioca con la squadra più debole.</p>');
    return out.join(''); };
  const det = l => l.map(e => `<details data-e="${e}"><summary>${e === 'base' ? 'Gioco base' : EXP[e].n}</summary><div></div></details>`).join('') + (setTimeout(() => $('modal').querySelectorAll('details').forEach(d => d.ontoggle = () => { const b = d.lastElementChild; if (d.open && !b.innerHTML) b.innerHTML = X(d.dataset.e) || '<p>Nessuna carta in più.</p>'; })), '');
  if (exp) return `<h2>Le espansioni</h2><p>Ognuna aggiunge carte, personaggi o regole. Si possono unire, ma per cominciare ne basta una.</p>${Object.keys(EXP).map(e => `<div class="exd">${EXI(e)}<div><b>${EXP[e].n}</b><p>${CAMBIA[e]}</p></div></div>`).join('')}<h3>Tutte le carte, espansione per espansione</h3>${det(Object.keys(EXP))}`;
  return `<h2>Come si gioca</h2><p>Ognuno ha un ruolo segreto. Solo lo Sceriffo gioca a carte scoperte, con 1 vita in più.</p>
<div class="defs">${Object.keys(ROLES).map(k => def(Art.plain(k), ROLES[k].n, ROLES[k].g)).join('')}</div>
<h3>Il tuo turno</h3><p>Peschi 2 carte, giochi quante ne vuoi (ma un solo Bang!), poi scarti fino ad avere tante carte quante sono le tue vite. Per giocare una carta toccala e premi Gioca, oppure trascinala sul campo o sul bersaglio.</p>
<h3>Distanza e tiro</h3><p>Chi ti siede accanto è a distanza 1, il successivo a 2, contando dal lato più corto e solo i vivi. Senza arma tiri a 1.</p><p class="dds"><span>${OCC} <span>A che distanza vedi un giocatore: gli spari se il tuo tiro ci arriva.</span></span> <span class="bk">${OCC} <span>A che distanza ti vede: ti spara se il suo tiro ci arriva.</span></span></p><p>Le due distanze possono essere diverse: carte come Mirino e Mustang, e alcuni personaggi, le cambiano.</p>
<h3>Estrarre!</h3><p>Barile, Prigione e Dinamite fanno girare la prima carta del mazzo: contano il seme e il valore nell'angolo.</p>
<h3>Taglie</h3><p>Chi elimina un Fuorilegge pesca 3 carte. Lo Sceriffo che elimina un Vice perde tutte le sue. In 3 i ruoli sono scoperti: il Vice caccia il Rinnegato, il Rinnegato il Fuorilegge, il Fuorilegge il Vice.</p><h3>I bot</h3><p>Non vedono né i ruoli segreti né le carte degli altri: capiscono chi sei da quello che fai. In Facile si distraggono e sbagliano, in Normale ragionano sulle azioni di tutti, in Difficile pesano ogni gesto e scelgono meglio i colpi.</p><h3>Modelli 3D</h3><p>"Western Revolver" di Giroo e "Thompson submachine gun" di Artem Goyko, "Saloon" di Andrew_Fox, "Cowboy Hat" di Pieter Ferreira, "Mexican Sombrero" di JuiceV2, "Boot" di denj666, "Stylized Beer Mug" di Kačaran3D, "Whiskey and Wine Low-Poly Bottles" di Helyeouka, "Dynamite" di MaX3Dd, "Barrels" di RipeR, "Title Midnight – Rigged & Animated Western Horse" di Hoodbooger420, "Low-Poly Prison Cage  Free Game Asset" di BuntyS, "Antique Iron Safe" di pixelgrapher, "Blizulki the Steam Engine (WIP)" di TWISTED Y, "Tomahawk" di leha_pu, "Cactus | Pack" di YadroGames, "Cannon" di Lyskilde, "Bell near Udzo Monastery" di Nik, "Leather Book" di Smoggybeard, "Bow and arrows" di alixor22, "Bowie knife" di Redpool, "boxing gloves" di ayumi ikeda, "Low Poly Poker Chips & Cards" di Designed By Jonathan, "Military Canteen" di FrieDev, "Bag of Money" di Glowbox 3D, "Stylized Crates" di David DeTogni, "CC0 - Spyglass" di plaggy, "Skull" di DJMaesen, "Gold Nugget" di rivetech, "Stylized Cowboy Cart" di mRiot, "Animated Drunken Twin Cowboys" di LasquetiSpice, "Drunk Walk" di zachz04, da sketchfab.com, licenza CC BY 4.0, alleggeriti per il gioco.</p>
<h3>Tutte le carte, espansione per espansione</h3>${det(['base', ...Object.keys(EXP)])}`;
}

// --- disegno della partita
const screen_ = window.screen, phone = () => innerWidth < 900 || innerHeight < 520;
const chOf = p => p.grey ? p.grey : p.copy ? [p.copy] : [p.ch];
const abil = p => p.leg ? LEG[p.ch].d : p.grey ? p.grey.map(k => `<b>${CHARS[k].n}:</b> ${CHARS[k].d}`).join(' ') : p.copy ? `Copia <b>${CHARS[p.copy].n}</b>: ${CHARS[p.copy].d}` : CHARS[p.ch].d;
function tile(c, p) {
  const eq = !c.c, D = eq ? EQUIP[c.k] : CARDS[c.k], wait1 = D.b === 'v' && c.t >= V.tn;
  return `<span class="tile t${eq ? 'n' : D.b} ${wait1 ? 'wait' : ''}" data-${eq ? 'q' : 't'}="${eq ? c.k : c.id}" role="button" tabindex="0" aria-label="${esc(D.n + ': ' + D.d)}">${Art.thumb((eq ? 'eq_' : '') + c.k)}<span><b class="${(m => m > 10 ? 'l11' : m > 8 ? 'l9' : m > 6 ? 'l8' : '')(Math.max(...D.n.split(' ').map(w => w.length)))}">${D.n}</b><i>${wait1 ? 'tra 1 turno' : (D.w ? `tiro ${D.w}${D.s ? ', ' : ''}` : '') + (D.s || '')}</i></span>${c.chg ? `<em>${I.chg}${c.chg}</em>` : ''}</span>`;
}
const DIS = {fantasma:1}, team = p => p.team ? (p.team === 'vice' ? 'Vice ombra' : 'Fuorilegge ombra') : ROLES[p.role].n;
// l'occhio con la freccia: chiara = a che distanza vedo, rossa e girata = a che distanza mi vedono
const OCC = '<svg class="occ" viewBox="0 0 36 24" aria-hidden="true"><path d="M1.500 12Q12-1 22.500 12 12 25 1.500 12Z" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/><circle cx="12" cy="12" r="3.800" fill="currentColor"/><path d="M27 5.500 35 12l-8 6.500Z" fill="currentColor"/></svg>';
const SG = n => n > 0 ? '+' + n : '−' + -n;
function seat(p, cls = '') {
  const many = p.table.length + p.eq.length, big = V.seats.length < 6 ? 6 : 4, aim = aims().includes(p.id);
  return `<div class="seat ${cls} ${p.id === V.turn && !V.over ? 'on' : ''} ${p.alive ? '' : 'dead'} ${p.ghost ? 'ghost' : ''} ${aim ? 'aim' : ''} ${p.id === V.waiting && p.id !== V.turn ? 'think' : ''}" data-p="${p.id}" role="button" tabindex="0" aria-label="${esc(p.name)}, ${CHARS[p.ch].n}, ${p.hp} vite, ${p.n} carte${p.alive ? '' : ', morto'}">
  <div class="plate"><b>${esc(p.name)}</b>${p.role ? `<span class="role ${p.team || p.role}">${team(p)}</span>` : '<span class="role hid">?</span>'}</div>
  <div class="in"><div class="av">${Art.thumb((p.leg ? 'L_' : '') + p.ch)}${p.alive ? p.ghost ? '' : `<em class="vite" aria-hidden="true">${p.hp}</em>` : Art.tomb}${p.dist ? `<em class="dd" aria-hidden="true"><u>${p.dist}</u>${p.back ? `<u>${p.back}</u>` : ''}</em>` : ''}</div><div class="abl"><b>${CHARS[p.ch].n}</b><p>${p.alive ? abil(p) : 'Eliminato'}</p></div></div>
  <div class="st">${p.alive ? `<span class="hp" title="${p.hp} vite">${p.ghost ? '<u>fantasma</u>' : Array.from({length:p.max}, (_, i) => `<i class="${i < p.hp ? '' : 'o'}"></i>`).join('')}</span><span class="n cnt" title="Carte in mano">${I.hand}${p.n}</span>${p.dist ? `<span class="n dst" title="Vedi questo giocatore a distanza ${p.dist}">${OCC}${p.dist}</span>${p.back ? `<span class="n dst bk" title="Ti vede a distanza ${p.back}">${OCC}${p.back}</span>` : ''}` : p.id === V.me ? `<span class="n" title="Il tuo tiro">${I.dist}tiro ${V.range}</span>${V.near ? `<span class="n dst" title="Vedi tutti a distanza ${SG(V.near)}">${OCC}${SG(V.near)}</span>` : ''}${V.far ? `<span class="n dst bk" title="Tutti ti vedono a distanza ${SG(V.far)}">${OCC}${SG(V.far)}</span>` : ''}` : ''}` : ''}${V.shop ? `<span class="n ex" title="Pepite">${I.gold}${p.gold}</span>` : ''}${V.exp.includes('armed') && p.alive ? `<span class="n ex" title="Cariche del personaggio">${I.chg}${p.chg}</span>` : ''}${V.feats && p.alive ? `<span class="n ex" title="Segnalini Fama">${I.fame}${p.leg ? 'Leggenda' : p.fame}</span>` : ''}</div>
  <div class="eqs ${many > big ? 'tiny' : ''}">${p.table.map(c => tile(c, p)).join('')}${p.eq.map(e => tile(e, p)).join('')}</div></div>`;
}
const req = () => V && V.req, optsOf = id => { const r = req(); return r && r.type === 'play' ? r.opts.filter(o => o.id === id) : []; };
function aims() { const r = req(); if (!r) return []; if (r.type === 'play') return cur ? cur.t || [] : sel.length ? [...new Set(optsOf(sel[0]).flatMap(o => o.t || []))] : []; return r.type === 'choice' && r.opts.some(o => o.ch) ? r.opts.filter(o => o.ch && typeof o.v === 'number').map(o => o.v) : []; }
const SPOTS = {2:[0, 2, 0], 3:[1, 1, 1], 4:[1, 2, 1], 5:[1, 3, 1], 6:[2, 2, 2], 7:[2, 3, 2]};
const CELLS = {2:[[0, 0], [1, 0]], 3:[[0, 0], [1, 0], [2, 0]], 4:[[0, 1], [0, 0], [1, 0], [1, 1]], 5:[[0, 1], [0, 0], [1, 0], [2, 0], [2, 1]], 6:[[0, 1], [0, 0], [1, 0], [2, 0], [2, 1], [1, 1]], 7:[[0, 2], [0, 1], [0, 0], [1, 0], [2, 0], [2, 1], [2, 2]]};
function place(n) { // posizioni in senso orario da sinistra, poi il centro nello spazio che resta
  Lingua.flush();
  const W = innerWidth, H = innerHeight, S = [...$('seats').children], meTop = $('me').getBoundingClientRect().top, ph = phone(); $('ask').style.bottom = ph && W < H ? 236 + ($('me').querySelector('.eqs').offsetHeight || 0) + 'px' : ''; let L = 6, R = W - 6, top = 6;
  if (!ph) {
    const [l, t] = SPOTS[n], w = S[0].offsetWidth, g = 8, area = meTop - 10, r = n - l - t, inn = l && t * w + (t + 1) * 6 <= W - 2 * (w + 2 * g), low = l === 1 && !inn ? Math.max(...S.slice(1, 1 + t).map(e => e.offsetHeight)) + 2 * g : g, sideY = h => Math.max(low, Math.min(area - h, (area - h) * .55));
    S.forEach((e, i) => { let x, y; const h = e.offsetHeight;
      if (i < l) { x = g; y = l === 1 ? sideY(h) : i === 0 ? Math.max(area / 2 + 2, area - h) : g; if (l === 2 && i === 0) y = Math.min(area / 2 + 4, area - h); }
      else if (i < l + t) { const j = i - l, a = inn ? w + g * 2 : g, b = W - a, gap = (b - a - t * w) / (t + 1); x = a + gap * (j + 1) + w * j; y = g; top = Math.max(top, y + h + 6); }
      else { x = W - w - g; y = r === 1 ? sideY(h) : i === l + t ? g : Math.min(area / 2 + 4, area - h); }
      e.style.left = x + 'px'; e.style.top = y + 'px'; });
    if (l) { L = w + 2 * g; R = W - L; }
  } else {
    const land = W > H, C = land ? S.map((_, i) => [i, 0]) : CELLS[n], cols = land ? n : Math.max(...C.map(c => c[0])) + 1, w = Math.min(land ? 216 : W, (W - 4 * (cols + 1)) / cols), sp = land ? (W - w * cols) / (cols + 1) : 4, hs = [];
    S.forEach((e, i) => { e.style.width = w + 'px'; e.style.left = sp + C[i][0] * (w + sp) + 'px'; }); S.forEach((e, i) => { hs[C[i][1]] = Math.max(hs[C[i][1]] || 0, e.offsetHeight); });
    S.forEach((e, i) => { e.style.top = 4 + hs.slice(0, C[i][1]).reduce((a, b) => a + b + 4, 0) + 'px'; });
    const full = n === 5 || n === 7 ? !land : false; top = 8 + (full ? hs[0] : hs.reduce((a, b) => a + b + 4, 0)); if (full) { L = w + 8; R = W - L; const all = 8 + hs.reduce((a, b) => a + b + 4, 0), room = $('ask').getBoundingClientRect().top - all; if (room > 120) { L = 6; R = W - 6; top = all; } }
  }
  const m = $('mid'), f = $('fit'), ab = $('ask').getBoundingClientRect().bottom, bot = ab - Math.max(ph ? 40 : 62, $('ask').offsetHeight) - 10; m.style.cssText = `left:${L}px;top:${top}px;width:${R - L}px;height:${Math.max(60, bot - top)}px`;
  f.style.transform = ''; const k = Math.min(1.15, (R - L) / f.offsetWidth, Math.max(60, bot - top) / f.offsetHeight); f.style.transform = `translate(-50%,-50%) scale(${k})`;
}
// --- movimento: ogni carta, segnalino e giocatore scivola dalla posizione precedente a quella nuova
const EASE = 'cubic-bezier(.2,.9,.25,1)', SPRING = 'cubic-bezier(.3,1.5,.5,1)';
let from = null; // da dove arriva la prossima carta in mano: null = dal mazzo
const keyOf = e => e.dataset.c ? 'c' + e.dataset.c : e.dataset.t ? 't' + e.dataset.t : 'p' + e.dataset.p, movers = () => $('game').querySelectorAll('#hand [data-c],.seat,.seat [data-t]');
const midOf = e => { const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; };
// titoli su una riga: se non ci stanno si rimpiccioliscono, mai tagliati coi puntini
const fitted = new Map();
function fit() {
  const L = [...document.querySelectorAll('.exps b,.plate b,.stz b,.stz span')]; L.forEach(e => { e.style.fontSize = ''; }); L.map(e => [e, e.clientWidth / e.scrollWidth, parseFloat(getComputedStyle(e).fontSize)]).forEach(([e, k, f]) => { if (k < 1) e.style.fontSize = Math.max(f * .55, Math.floor(f * k * 10) / 10 - .2) + 'px'; });
  // carte in tavola: nome ed effetto interi dentro il riquadro; la misura trovata si ricorda
  const T = [...document.querySelectorAll('.tile')].map(t => [t, t.children[1], t.clientWidth, t.clientHeight]).filter(x => x[1] && x[1].clientWidth);
  for (const [t, s, w, h] of T) { const id = s.textContent + w + 'x' + h; let k = fitted.get(id); if (!k) { for (k = 1; k > .5; k -= .06) { s.style.fontSize = k + 'em'; if (s.offsetHeight <= h && [...s.children].every(e => e.scrollWidth <= e.clientWidth)) break; } if (document.fonts && document.fonts.status === 'loaded') fitted.set(id, k); } s.style.fontSize = k + 'em'; }
}
function paint() {
  if (!V) return;
  const old = new Map(); movers().forEach(e => old.set(keyOf(e), midOf(e))); draw(); fit(); const deck = from || pos('deck'); let fresh = 0;
  const now = [...movers()].map(e => [e, keyOf(e), midOf(e)]); // prima si legge tutto, poi si anima
  const seatD = {}; for (const [e, k, m] of now) if (k[0] === 'p' && old.has(k)) { const o = old.get(k); seatD[k] = [o[0] - m[0], o[1] - m[1]]; }
  for (const [e, k, m] of now) {
    const o = old.get(k);
    if (o) { let dx = o[0] - m[0], dy = o[1] - m[1]; if (k[0] === 't') { const s = seatD['p' + e.closest('.seat').dataset.p]; if (s) { dx -= s[0]; dy -= s[1]; } } if (Math.abs(dx) + Math.abs(dy) > 2) e.animate([{transform:`translate(${dx}px,${dy}px)`}, {transform:'none'}], {duration:k[0] === 't' ? 420 : 300, easing:EASE}); }
    else if (k[0] === 'c') e.animate([{transform:`translate(${deck[0] - m[0]}px,${deck[1] - m[1]}px) scale(.62) rotateY(170deg) rotate(-25deg)`, filter:'brightness(.6)'}, {transform:`translate(${(deck[0] - m[0]) * .35}px,${(deck[1] - m[1]) * .5 - 30}px) scale(1.12) rotateY(60deg) rotate(6deg)`, filter:'brightness(1.1)', offset:.55}, {transform:'none', filter:'none'}], {duration:560, delay:fresh++ * 95, easing:EASE, fill:'backwards'});
    else if (k[0] === 't') e.animate([{transform:'scale(1.7) rotate(-7deg)', opacity:0}, {transform:'scale(.94)', opacity:1, offset:.6}, {transform:'none'}], {duration:360, delay:old.size ? 330 : 0, easing:'ease-out', fill:'backwards'});
    else e.animate([{transform:'translateY(-40px) scale(.9)', opacity:0}, {transform:'none', opacity:1}], {duration:520, delay:120 + fresh++ * 70, easing:SPRING, fill:'backwards'});
  }
  keepTip();
}
// cosa è cambiato per ogni giocatore: proiettili persi, vite prese, carte contate
function react(old) {
  if (!old) return;
  for (const p of V.ps) { const o = old.ps[p.id], s = document.querySelector(`.seat[data-p="${p.id}"]`); if (!o || !s) continue; const hp = s.querySelectorAll('.hp i'), nv = s.querySelector('.vite'); if (nv && p.hp !== o.hp) nv.animate([{scale:1}, {scale:1.75, backgroundColor:p.hp < o.hp ? '#ff5a3c' : '#2f9e3a', offset:.3}, {scale:1}], {duration:620, easing:'ease-out'});
    for (let i = p.hp; i < o.hp && hp[i]; i++) hp[i].animate([{backgroundImage:'var(--b-colpo)', transform:'none'}, {backgroundImage:'var(--b-colpo)', transform:'translateY(-7px) scale(1.4)', offset:.25}, {backgroundImage:'var(--b-colpo)', transform:'translate(20px,-36px) rotate(300deg)', opacity:0, offset:.96}, {backgroundImage:'var(--b-vuoto)', transform:'none', opacity:0, offset:.97}, {backgroundImage:'var(--b-vuoto)', opacity:1}], {duration:720, easing:'ease-out'});
    for (let i = o.hp; i < p.hp && hp[i]; i++) hp[i].animate([{transform:'translateY(-18px) scale(0)'}, {transform:'scale(1.5)', offset:.6}, {transform:'none'}], {duration:460, easing:'ease-out'});
    if (o.n !== p.n) { const n = s.querySelector('.st .n'); n && n.animate([{transform:'scale(1.55)', color:p.n > o.n ? '#a8ff7a' : '#ffb08a'}, {transform:'none', color:'#fff'}], {duration:420, easing:EASE}); }
    if (o.alive && !p.alive) s.animate([{transform:'none', filter:'none'}, {transform:'rotate(-5deg) translateY(10px)', filter:'brightness(2) saturate(0)', offset:.25}, {transform:'rotate(2deg) translateY(4px)', offset:.6}, {transform:'none'}], {duration:900, easing:'ease-out'});
    if (V.turn === p.id && old.turn !== p.id) s.animate([{transform:'none'}, {transform:'scale(1.07)', offset:.4}, {transform:'none'}], {duration:480, easing:'ease-out'}); }
}
function draw() {
  if (!V) return; const n = V.seats.length, W = innerWidth, H = innerHeight, ph = phone(), at = V.seats.indexOf(V.me), me = V.ps[V.me], opp = []; for (let i = 1; i < n; i++) opp.push(V.ps[V.seats[(at + i) % n]]);
  document.documentElement.style.setProperty('--u', ph ? 1 : Math.max(.82, Math.min(1.7, W / 1280, H / 720))); document.documentElement.style.setProperty('--k', ph ? 1 : n < 6 ? 1.18 : n < 7 ? 1.06 : 1); $('game').className = (ph ? 'ph' : 'dk') + (ph && (W > H ? (W - 4 * n) / (n - 1) < 150 : n > 5) ? ' few' : '') + (ph && W > H ? ' oriz' : '') + (req() ? req().type === 'play' || req().type === 'draft' ? ' tu' : ' tu risp' : ''); titolo(); document.body.classList.toggle('orz', ph && W > H);
  $('seats').innerHTML = opp.map(p => seat(p)).join('');
  // centro: mazzo, scarti, eventi, equipaggiamenti, treno, imprese
  const ev = [['event', 'Evento'], ['wws', 'Wild West Show']].filter(([k]) => V[k]).map(([k, t]) => `<div class="evc" data-z="ev_${V[k]}" role="button" tabindex="0">${Art.plain('ev_' + V[k])}<span>${EVENTS[V[k]].n}</span></div>`).join('') + (V.left && !V.event ? '<div class="evc soon"><span>Gli eventi partono dal secondo giro</span></div>' : '');
  const T = V.train, train = T ? `<div class="train" role="button" tabindex="0" data-g="car">${T.st.map((s, i) => { const ci = T.pos - 1 - i, c = T.cars[ci], lo = i === T.pos; return `<div class="stz ${lo ? 'lo' : ''}">${lo ? Art.im('a_' + T.loco) : c ? Art.im('a_' + c.k) : '<i></i>'}<b>${lo ? LOCO[T.loco].n : c ? CARDS[c.k].n : ''}</b><span>${STATIONS[s].n}</span></div>`; }).join('')}</div>` : '';
  const shop = V.shop ? `<div class="shop"><span class="lbl">Bottega dell'oro</span><div>${V.shop.map((e, i) => `<div data-g="buy" data-i="${i}" role="button" tabindex="0">${Art.plain('eq_' + e.k)}<em>${I.gold}${e.c}</em></div>`).join('')}</div></div>` : '';
  const feats = V.feats ? `<div class="feats">${V.feats.map(f => `<div data-g="feat" data-z="f_${f.k}" role="button" tabindex="0">${Art.im('f_' + f.k)}<span>${Object.keys(f.by).map(i => `<u title="${esc(V.ps[i].name)}">${esc(V.ps[i].name.slice(0, 2))}${f.by[i] > 1 ? '×2' : ''}</u>`).join('')}</span></div>`).join('')}</div>` : '';
  const rev = V.event === 'corsa';
  $('fit').innerHTML = `${train}<div class="core">${ev}<div class="stack"><svg class="dir ${rev ? 'rev' : ''}" viewBox="0 0 100 40" aria-label="${rev ? 'Si gioca in senso antiorario' : 'Si gioca in senso orario'}"><path d="M14 30Q50 2 84 26" /><path class="hd" d="M91 32L77 30L88 18z"/></svg><div id="deck">${V.deck ? Art.back() : ''}<span>${V.deck}</span></div><div id="pile">${V.pile.map((c, i) => Art.card(c, `data-z="${c.k}" style="transform:rotate(${(c.id * 37 % 30) - 15}deg)" ${i === V.pile.length - 1 && V.land === c.id ? 'data-l' : ''}`)).join('')}</div></div>${shop}</div>${feats}${T || V.feats ? '' : '<div id="mosse"></div>'}`; mosse();
  $('pile').querySelectorAll('[data-l]').forEach(e => e.classList.add('land')); V.land = 0;
  // la mia zona
  const r = req(), can = r ? (r.type === 'play' ? r.opts.map(x => x.id) : r.type === 'cards' ? r.ids : []) : [], hand = (me.hand || []).slice().sort((a, b) => 'rygb'.indexOf(a.c) - 'rygb'.indexOf(b.c) || a.v - b.v);
  $('me').className = r ? 'ask' : ''; $('me').innerHTML = seat(me, 'mine') + `<div id="hand">${hand.map(c => Art.card(c, `data-c="${c.id}" role="button" tabindex="0"`)).join('')}</div>`;
  const h = $('hand'), cw = h.firstElementChild ? h.firstElementChild.offsetWidth : 0, ov = hand.length > 1 ? Math.min(ph ? cw + 3 : cw - 12, (h.clientWidth - cw - 4) / (hand.length - 1)) : 0;
  [...h.children].forEach((e, i) => { const id = +e.dataset.c; if (i) e.style.marginLeft = ov - cw + 'px'; const q = i - (hand.length - 1) / 2, f = ph ? .55 : 1; e.style.setProperty('--r', Math.max(-13, Math.min(13, q * 3.2)) * f + 'deg'); e.style.setProperty('--y', Math.min(20, q * q * 1.7) * f + 'px'); if (sel.includes(id)) e.classList.add('sel'); else if (r && !can.includes(id)) e.classList.add('off'); else if (r && can.includes(id)) e.classList.add('can'); });
  $('me').querySelectorAll('[data-t]').forEach(e => { const id = +e.dataset.t; if (can.includes(id)) e.classList.add('can'); if (sel.includes(id)) e.classList.add('sel'); });
  if (r && r.type === 'play') for (const g of ['buy', 'car', 'feat']) if (r.opts.some(o => o.x === g)) $('fit').querySelectorAll(`[data-g="${g}"]`).forEach(e => { if (g === 'buy' ? r.opts.some(o => o.x === 'buy' && o.i === +e.dataset.i) : g !== 'feat' || r.opts.some(o => o.x === 'feat' && 'f_' + o.k === e.dataset.z)) e.classList.add('can'); });
  const E = $('end'), mine = r && r.type === 'play'; E.disabled = !mine || !!r.must; E.classList.toggle('done', !!mine && !r.must && !r.opts.some(o => o.id && me.hand.some(c => c.id === o.id))); E.textContent = mine ? 'Fine turno' : V.over ? 'Finita' : V.turn === V.me ? 'Un attimo…' : 'Tocca a ' + V.ps[V.turn].name;
  $('chatin').placeholder = zitto() ? 'Bavaglio: parlare costa 1 vita' : 'Messaggio'; paintAsk(); place(n - 1);
}
const send = a => { const f = answer; answer = null; sel = []; cur = null; info = ''; if (V) V.req = null; modal(); if (V) paint(); if (f) f(a); };
const doOpt = (o, target, pick) => { const a = {o:o.o}; if (target != null) a.target = target; if (pick) a.pick = pick; send(a); };
// scelta di un'opzione: senza bersaglio si gioca subito, altrimenti si aspetta il tocco su un giocatore
function choose(o) { if (!o.t) return doOpt(o); cur = o; info = ''; chiudi(); modal(); paint(); if (o.t.length === 1 && o.t[0] === V.me) target(V.me); }
const GROUPS = {ab:'Abilità', ev:'Evento', buy:'Compra', junk:'Fai scartare', car:'Treno', feat:'Imprese'};
function optList(l, title) { modal(`<h2>${title}</h2><div class="list">${l.map((o, i) => `<button data-o="${i}">${Art.thumb(o.img)}<span><b>${esc(o.l)}</b><small>${esc(o.d)}</small></span></button>`).join('')}</div>`, 1); tap($('modal'), '[data-o]', e => choose(l[e.dataset.o])); }
// bottega dell'oro: si sceglie la carta, poi come usarla e su chi, tutto nella stessa finestra
const MODI = {bottiglia:['spara', 'scippo', 'birra'], complice:['duello', 'sgambetto', 'bottega']}, PEP = n => n === 1 ? '1 pepita' : n + ' pepite';
function bottega(i, z) {
  const r = req(), play = r && r.type === 'play', me = V.ps[V.me], O = j => play ? r.opts.filter(o => o.x === 'buy' && o.i === j) : [], e = V.shop[i], borsa = `<p class="borsa">${I.gold}<b>${PEP(me.gold)}</b></p>`;
  const no = (x, l) => l.length ? '' : !play ? 'Si compra nel proprio turno' : me.gold < x.c ? (x.c - me.gold === 1 ? 'Ti manca ' : 'Ti mancano ') + PEP(x.c - me.gold) : 'Ora non serve', dura_ = k => `<i class="tag">${EQUIP[k].b === 'n' ? 'Resta in gioco' : 'Si usa subito'}</i>`;
  if (!e) {
    modal(`<div class="bott"><div class="testa"><h2>Bottega dell'oro</h2>${borsa}</div><div class="merce">${V.shop.map((x, j) => { const l = O(j), n = no(x, l); return `<div class="${n ? 'no' : ''}">${Art.plain('eq_' + x.k)}<h3>${EQUIP[x.k].n}</h3>${dura_(x.k)}<p>${EQUIP[x.k].d}</p><button class="btn" data-j="${j}" ${n ? 'disabled' : ''}>${n || (l.length > 1 ? 'Scegli come usarla' : l[0].t ? 'Scegli su chi' : 'Compra per ' + PEP(x.c))}</button></div>`; }).join('')}</div></div>`, 1);
    return tap($('modal'), '[data-j]', b => { const l = O(+b.dataset.j); l.length > 1 || l[0].t ? bottega(+b.dataset.j) : doOpt(l[0]); });
  }
  const l = O(i), n = no(e, l), M = MODI[e.k], perche = q => q === 'birra' ? me.hp >= me.max ? 'Hai già tutte le vite' : 'Ora la Birra non ha effetto' : q === 'spara' ? 'Nessuno a tiro' : 'Nessun bersaglio'; if (!z && l.length === 1) z = l[0].k; const o = l.find(x => x.k === z);
  const chi = o && o.t ? `<h3>Su chi?</h3><div class="chi2">${V.ps.filter(p => p.alive && (p.id !== V.me || o.t.includes(p.id))).map(p => { const si = o.t.includes(p.id); return `<button data-p2="${p.id}" ${si ? '' : 'disabled'}>${Art.thumb(p.ch)}<b>${p.id === V.me ? 'Te stesso' : esc(p.name)}</b><small>${si ? p.hp === 1 ? '1 vita' : p.hp + ' vite' : (z === 'spara' || z === 'scippo') && p.dist > 1 ? 'Troppo lontano' : z === 'bicchierino' && p.hp >= p.max ? 'Ha tutte le vite' : 'Non puoi sceglierlo'}</small></button>`; }).join('')}</div>` : '';
  modal(`<div class="bott uno"><div class="sx">${Art.plain('eq_' + e.k)}${borsa}</div><div class="dx"><h2>${EQUIP[e.k].n}</h2><p>${dura_(e.k)} <b class="costo">Costa ${PEP(e.c)}</b></p><p>${EQUIP[e.k].d}</p>
    ${M ? `<h3>Come la usi?</h3><div class="modi">${M.map(k => { const x = l.find(y => y.k === k); return `<button data-z2="${k}" class="${k === z && x ? 'on' : ''}" aria-pressed="${k === z && !!x}" ${x ? '' : 'disabled'}>${Art.thumb(k)}<span><b>${CARDS[k].n}</b><small>${!x && !n ? perche(k) : k === 'spara' ? 'Un giocatore a tiro perde 1 vita se non risponde. Non conta nel limite di un Bang! a turno.' : CARDS[k].d}</small></span></button>`; }).join('')}</div>` : ''}${chi}
    ${n ? `<p class="avv2">${n}</p>` : ''}<div class="row"><button class="btn" data-tutte>Vedi tutta la bottega</button>${o && !o.t ? `<button class="btn go" data-ok>${M ? 'Compra e usa come ' + CARDS[z].n : 'Compra per ' + PEP(e.c)}</button>` : ''}</div></div></div>`, 1);
  const m = $('modal'), dx = m.querySelector('.chi2,[data-ok]'); if (dx && z) dx.scrollIntoView({block:'nearest'});
  tap(m, '[data-tutte]', () => bottega()); tap(m, '[data-z2]', b => { Snd.play('carta', .5); bottega(i, b.dataset.z2); }); tap(m, '[data-ok]', () => doOpt(o)); tap(m, '[data-p2]', b => target(+b.dataset.p2, [o]));
}
// l'ultima cosa successa resta scritta al centro finche' non ne succede un'altra: si capisce chi ha fatto cosa
let detta = null; const dici = (v, old) => { const t = v.lines[v.lines.length - 1]; if (!old || !t) detta = null; else if (t !== old.lines[old.lines.length - 1]) detta = {t, k:v.turn + '.' + v.tn}; };
// il tempo che resta per la mossa: sta nella finestra aperta, o accanto alla domanda
// se la finestra e' dietro ad altre lo dice il titolo
const TIT = document.title; function titolo() { const t = req() && !document.hasFocus() ? '▶ ' + Lingua.tr('Tocca a te') + '! ' + TIT : TIT; if (document.title !== t) document.title = t; } addEventListener('focus', titolo); addEventListener('blur', titolo);
let ultimo = 0; const TEMPO = document.createElement('span'); TEMPO.id = 'tempo'; TEMPO.dataset.raw = ''; TEMPO.setAttribute('role', 'timer');
function tempo() {
  const r = req(), ms = r && V.timed ? V.timed === true ? 60000 : Math.min(120000, +V.timed || 60000) : 0; if (!ms) return TEMPO.remove();
  const at = $('modal').querySelector('h2') || document.querySelector('#ruoli h2,#emporio h2') || $('ask').querySelector('p'), left = Math.max(0, ms - (Date.now() - V.reqAt)), s = Math.ceil(left / 1000); if (!at) return TEMPO.remove();
  if (at.firstChild !== TEMPO) at.prepend(TEMPO); TEMPO.style.setProperty('--f', left / ms); if (TEMPO.textContent !== '' + s) { TEMPO.textContent = s; TEMPO.classList.toggle('poco', s < 4); if (s < 4 && s > 0 && ultimo !== r.n + '.' + s) { ultimo = r.n + '.' + s; Snd.play('arma', .35); } }
}
setInterval(tempo, 100);
const colon = n => n.replace(/([^!])$/, '$1:');
function paintAsk() {
  const r = req(), A = $('ask'); if (!V) return; const turn = V.ps[V.turn], w = V.waiting != null && V.ps[V.waiting]; let h = '', b = [], big = '';
  if (V.over || V.draft) h = ''; else if (!r && V.look && V.letto) h = 'Aspetto che gli altri finiscano di leggere'; else if (!r && detta && detta.k === V.turn + '.' + V.tn && detta.t !== rigaU) { h = esc(detta.t); big = ' class="dice"'; } else if (!r) h = !V.ps[V.me].alive ? 'Sei fuori: guarda come va a finire' : V.turn === V.me ? '' : w && w !== turn ? `${esc(w.name)} sta rispondendo` : '';
  else if (r.type === 'play') {
    const l = sel.length ? optsOf(sel[0]) : [];
    if (cur) { h = `<b>${esc(colon(cur.l))}</b> scegli il bersaglio`; b.push(['Annulla', () => { cur = null; sel = []; paint(); }, 1, '']); }
    else if (l.length) { h = l.length === 1 ? mouse ? `<b>${esc(l[0].t ? colon(l[0].l) : l[0].l)}</b>${l[0].t ? ' clicca o trascina sul bersaglio' : ''}` : `<b>${esc(colon(l[0].l))}</b> ${esc(l[0].d)}${l[0].t ? phone() ? ' <b>Scegli il bersaglio.</b>' : ' <b>Tocca o trascina sul bersaglio.</b>' : ''}` : 'Come la usi?'; for (const o of l) if (l.length > 1 || !o.t) b.push([l.length > 1 ? o.l : 'Gioca', () => choose(o), 1, 'go', l.length > 1 ? o.img : '']); }
    else { h = info || (r.must ? 'Legge del West: devi giocare la carta mostrata' : r.gag ? 'Bavaglio: ogni altra carta ti costa 1 vita' : 'Gioca una carta o finisci il turno');
      for (const g in GROUPS) { const x = r.opts.filter(o => o.x === g); if (!x.length) continue; if ((g === 'ab' || g === 'ev') && x.length < 4) x.forEach(o => b.push([o.l, () => choose(o), 1, 'blue', o.img])); else if (g === 'buy') b.push([`Compra (${new Set(x.map(o => o.i)).size})`, () => bottega(), 1, 'gold']); else b.push([`${GROUPS[g]} (${x.length})`, () => optList(x, GROUPS[g]), 1, 'gold']); } }
  } else if (r.type === 'cards') { const k = r.upto ? sel.length > 0 : sel.length === r.k; h = esc(r.title) + (r.k > 1 && !r.upto && r.why !== 'discard' ? ` (${sel.length}/${r.k})` : ''); b = [[r.why === 'discard' || r.upto ? 'Scarta' : 'Gioca', () => send({ids:sel.slice()}), k, 'go']]; if (r.pass) b.push([r.pass, () => send({}), 1, 'red']); }
  else if (r.type === 'choice') { h = esc(r.title); if (r.opts.length > 6) { if (!$('modal').innerHTML) { modal(`<h2>${h}</h2><div class="list">${r.opts.map((o, i) => `<button data-o="${i}">${o.k ? Art.thumb(o.k) : o.ch ? Art.thumb(o.ch) : ''}<span><b>${esc(o.l)}</b></span></button>`).join('')}</div>`); tap($('modal'), '[data-o]', e => send({v:r.opts[e.dataset.o].v})); } } else b = r.opts.map((o, i) => [o.l, () => send({v:o.v}), 1, o.v === 0 || o.v === 'no' ? 'red' : 'blue', o.k || o.ch]); }
  else if (r.type === 'pick' && V.emp) h = ''; else if (r.type === 'pick') { h = esc(r.title); if (!$('modal').innerHTML) { modal(`<h2>${h}</h2><div class="cards">${r.cards.map(c => `<div class="pk" data-k="${c.id}" role="button" tabindex="0">${Art.card(c)}<p><b>${CARDS[c.k].n}</b> <span class="ds">${CARDS[c.k].d}</span></p></div>`).join('')}</div>${r.pass ? `<button class="btn red" data-n>${esc(r.pass)}</button>` : ''}`); tap($('modal'), '[data-k]', e => send({id:+e.dataset.k})); tap($('modal'), '[data-n]', () => send({})); } }
  A.innerHTML = h ? `${r ? `<b class="tu">${r.type === 'play' ? 'Tocca a te' : 'Devi scegliere'}</b>` : ''}<p${big}>${h}</p>${b.length ? `<div class="row">${b.map((x, i) => `<button class="btn ${x[3]}" data-b="${i}" ${x[2] ? '' : 'disabled'}>${x[4] ? Art.thumb(x[4]) : ''}${esc(x[0])}</button>`).join('')}</div>` : ''}` : V.train || V.feats ? '<div id="mosse"></div>' : ''; if (!h) mosse(); tempo();
  A.querySelectorAll('[data-b]').forEach(e => e.onclick = b[e.dataset.b][1]);
}
const dataOf = k => { const p = k.split('_')[0]; return p === 'ev' ? EVENTS[k.slice(3)] : p === 'f' ? FEATS[k.slice(2)] : p === 'eq' ? EQUIP[k.slice(3)] : CARDS[k]; };
// col mouse la descrizione esce passando sopra la carta, senza cliccare; col dito resta il tocco
let mouse = matchMedia('(hover:hover)').matches, hint = null, hintT; const kind = e => { const m = e.pointerType === 'mouse'; if (e.pointerType && m !== mouse) { mouse = m; hide(); } document.body.classList.toggle('mouse', mouse); };
document.body.classList.toggle('mouse', mouse); for (const t of ['pointerdown', 'pointermove']) addEventListener(t, kind, true);
const tipBox = document.createElement('div'); tipBox.id = 'tip'; tipBox.setAttribute('role', 'tooltip'); tipBox.hidden = true; document.body.append(tipBox);
function hide() { clearTimeout(hintT); hint = null; tipBox.hidden = true; }
const TIPS = '#hand [data-c],#modal .pk[data-k],#game [data-t],#game [data-q],#game [data-g="buy"],#game [data-z],#game.dk #seats .seat';
function tipKey(e) { const d = e.dataset; if (d.q) return 'eq_' + d.q; if (d.g === 'buy') return 'eq_' + V.shop[d.i].k; if (d.z) return d.z; const id = +(d.c || d.t || d.k), c = [...V.ps.flatMap(p => [...(Array.isArray(p.hand) ? p.hand : []), ...p.table]), ...((req() || {}).cards || [])].find(x => x.id === id); return c && c.k; }
function showTip() {
  const e = hint && (hint.isConnected ? hint : null), chi = e && V && e.dataset.p !== undefined && V.ps[e.dataset.p], k = e && V && !chi && tipKey(e), i = chi ? {n:CHARS[chi.ch].n, d:abil(chi) + (chi.dist && chi.back ? `<br><small>Lo vedi a distanza ${chi.dist}, ti vede a distanza ${chi.back}</small>` : '')} : k && dataOf(k); if (!i || (D && D.g)) return hide();
  tipBox.innerHTML = `<b>${i.n}</b>${i.w ? `<i>tiro ${i.w}</i>` : ''}<p>${i.d}</p>`; tipBox.hidden = false; const b = e.getBoundingClientRect(), w = tipBox.offsetWidth, h = tipBox.offsetHeight, x = Math.max(8, Math.min(innerWidth - w - 8, b.left + b.width / 2 - w / 2)); let y = b.top - h - 10;
  if (e.dataset.c) for (const q of $('ask').querySelectorAll('p,.row,.t')) { const a = q.getBoundingClientRect(); if (a.height && a.left < x + w && a.right > x) y = Math.min(y, a.top - h - 8); } // mai sopra la domanda e i suoi pulsanti
  if (y < 6) y = b.bottom + 10; tipBox.style.left = x + 'px'; tipBox.style.top = Math.max(6, Math.min(innerHeight - h - 6, y)) + 'px';
}
// il tavolo si ridisegna spesso: la descrizione resta attaccata alla stessa carta
function keepTip() { if (!hint || hint.isConnected) return hint && !tipBox.hidden && showTip(); const d = hint.dataset, a = ['c', 't', 'q', 'z', 'p'].find(x => d[x]), n = a && document.querySelector(`#game [data-${a}="${d[a]}"]`); if (!n || tipBox.hidden) return hide(); hint = n; showTip(); }
document.addEventListener('pointerover', e => { if (e.pointerType !== 'mouse' || e.buttons) return; const t = V && e.target.closest && e.target.closest(TIPS); if (t === hint) return; if (!t) return hide(); const open = !tipBox.hidden; clearTimeout(hintT); hint = t; if (open) showTip(); else hintT = setTimeout(showTip, 110); });
document.addEventListener('focusin', e => { const t = V && e.target.closest(TIPS); if (t && t.matches(':focus-visible')) { hint = t; showTip(); } }); document.addEventListener('focusout', hide); document.documentElement.addEventListener('pointerleave', hide);
function zoom(k) { // carta, evento, impresa o equipaggiamento in grande
  if (mouse) return; const p = k.split('_')[0], D = dataOf(k);
  modal(`<h2>${D.n}</h2><div class="cards">${p === 'f' ? `<img class="wide big1" src="img/${k}.webp" alt="">` : Art.plain(k)}</div><p>${D.d}</p>`, 1);
}
function tapCard(id) {
  const r = req(), me = V.ps[V.me], c = me.hand.find(x => x.id === id) || me.table.find(x => x.id === id); info = ''; if (!c) return;
  if (r && r.type === 'cards') { if (!r.ids.includes(id)) return; sel = sel.includes(id) ? sel.filter(x => x !== id) : [...sel, id].slice(-r.k); }
  else if (optsOf(id).length) { sel = sel[0] === id && !cur ? [] : [id]; cur = null; }
  else { sel = []; cur = null; if (r && r.type === 'play' && me.hand.includes(c)) info = mouse ? `<b>${colon(CARDS[c.k].n)}</b> ora non puoi giocarla` : `<b>${colon(CARDS[c.k].n)}</b> ${CARDS[c.k].d} <b>Ora non puoi giocarla.</b>`; else return zoom(c.k); }
  paint(); cartaSu(id);
}
function target(id, list) { // bersaglio toccato o carta lasciata sopra un giocatore
  const l = (list || (cur ? [cur] : sel.length ? optsOf(sel[0]) : [])).filter(o => o.t && o.t.includes(id)); if (!l.length) return false; const p = V.ps[id];
  if (l.length > 1) { modal(`<h2>Come la usi su ${esc(p.name)}?</h2><div class="list">${l.map((o, i) => `<button data-o="${i}">${Art.thumb(o.img)}<span><b>${esc(o.l)}</b><small>${esc(o.d)}</small></span></button>`).join('')}</div>`, 1); tap($('modal'), '[data-o]', e => { modal(); target(id, [l[e.dataset.o]]); }); return true; }
  const o = l[0]; if (!o.pick) { doOpt(o, id); return true; } if (o.pick !== 't' && !p.table.length) { doOpt(o, id, 'hand'); return true; }
  modal(`<h2>Quale carta di ${esc(p.name)}?</h2><div class="cards">${p.n && o.pick !== 't' ? `<div class="pk" data-h role="button" tabindex="0">${Art.back()}<p><b>A caso dalla mano</b> (${p.n})</p></div>` : ''}${p.table.map(c => `<div class="pk" data-k="${c.id}" role="button" tabindex="0">${Art.card(c)}<p><b>${CARDS[c.k].n}</b> ${CARDS[c.k].s || ''}</p></div>`).join('')}</div>`, 'Annulla');
  tap($('modal'), '[data-k],[data-h]', e => doOpt(o, id, e.dataset.k ? +e.dataset.k : 'hand')); return true;
}
function tapSeat(id) {
  const r = req(); if (r && r.type === 'choice' && aims().includes(id)) return send({v:id}); if (aims().includes(id) && target(id)) return; const p = V.ps[id];
  modal(`<div class="who">${Art.plain((p.leg ? 'L_' : '') + p.ch)}<div><h2>${CHARS[p.ch].n}</h2><p>${esc(p.name)}${p.bot ? ' (bot)' : ''}, ${p.alive ? p.ghost ? 'fantasma' : p.hp + ' vite su ' + p.max : 'eliminato'}, ${p.n} carte in mano</p>${p.dist ? `<p class="dds"><span>${OCC} <span>Vedi questo giocatore a distanza ${p.dist}</span></span>${p.back ? ` <span class="bk">${OCC} <span>Ti vede a distanza ${p.back}</span></span>` : ''}</p>` : ''}<p class="bigab">${abil(p)}</p>${p.role ? `<p><b>${team(p)}.</b> ${ROLES[p.team || p.role].g}</p>` : '<p>Ruolo segreto.</p>'}${p.ch2 ? `<p>Seconda identità: <b>${CHARS[p.ch2].n}</b>, ${CHARS[p.ch2].d}</p>` : ''}</div></div>${p.table.length + p.eq.length ? `<h3>In gioco</h3><div class="defs">${p.table.map(c => def(Art.card(c), CARDS[c.k].n + (c.chg ? `, ${c.chg} cariche` : ''), CARDS[c.k].d)).join('')}${p.eq.map(e => def(Art.plain('eq_' + e.k), EQUIP[e.k].n, EQUIP[e.k].d)).join('')}</div>` : ''}${p.hand && id !== V.me && p.hand.length ? `<h3>Mano scoperta</h3><div class="defs">${p.hand.map(c => def(Art.card(c), CARDS[c.k].n, CARDS[c.k].d)).join('')}</div>` : ''}`, 1);
}
let dragged = 0;
// se il tavolo si ridisegna mentre il dito e' premuto la carta sotto viene sostituita: il tocco vale lo stesso
// su un dispositivo lento il clic puo' arrivare dopo che il tocco e' gia' stato contato: non va contato due volte
let contato = 0; addEventListener('pointerdown', () => { contato = 0; }, true);
let press = null; const tapLost = id => { press = null; if (V && V.ps[V.me].hand.some && V.ps[V.me].hand.some(c => c.id === id)) tapCard(id); };
$('game').addEventListener('click', e => { const held = press; press = null; if (contato) { contato = 0; return; } if (!V || Date.now() - dragged < 250) return; const q = s => e.target.closest(s), c = q('[data-c]'); if (held && !c) return tapLost(held); const t = q('[data-t]'), eq = q('[data-q]'), s = q('[data-p]'), g = q('[data-g]'), z = q('[data-z]');
  if (c) return tapCard(+c.dataset.c); if (s && aims().includes(+s.dataset.p)) return tapSeat(+s.dataset.p);
  if (t) { const id = +t.dataset.t; if (V.ps[V.me].table.some(x => x.id === id)) return tapCard(id); const x = V.ps.flatMap(p => p.table).find(y => y.id === id); return x && zoom(x.k); }
  if (eq) return zoom('eq_' + eq.dataset.q); if (s) return tapSeat(+s.dataset.p);
  if (g && g.dataset.g === 'buy') return bottega(+g.dataset.i);
  if (g) { const r = req(), l = r && r.type === 'play' ? r.opts.filter(o => o.x === g.dataset.g && (o.x !== 'buy' || o.i === +g.dataset.i) && (o.x !== 'feat' || 'f_' + o.k === g.dataset.z)) : []; if (l.length) return optList(l, GROUPS[g.dataset.g]); if (g.dataset.g === 'feat') return zoom(g.dataset.z);
    const T = V.train; return modal(`<h2>Il treno</h2><p><b>${LOCO[T.loco].n}.</b> ${LOCO[T.loco].d}</p><div class="defs">${T.cars.map((c, i) => def(Art.plain(c.k), CARDS[c.k].n, CARDS[c.k].d + (T.st[T.pos - 1 - i] ? ` <b>${STATIONS[T.st[T.pos - 1 - i]].n}:</b> ${STATIONS[T.st[T.pos - 1 - i]].d}.` : ' Non ancora in stazione.'))).join('')}</div><h3>Stazioni</h3><p>${T.st.map(s2 => `<b>${STATIONS[s2].n}:</b> ${STATIONS[s2].d}.`).join('<br>')}</p>`, 1); }
  if (z) return zoom(z.dataset.z); if (!e.target.closest('button,#ask,#me') && !(window.Tocca && Date.now() - Tocca.ultimo < 500)) Fx.dust(e.clientX, e.clientY, .7); if (e.target.closest('button,#ask')) return; // i pulsanti fanno da soli: scegliere come usare una carta non deve annullarla
  if (sel.length || cur) { if (req() && req().type === 'play') { sel = []; cur = null; paint(); } } });
$('game').addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role=button]')) { e.preventDefault(); e.target.click(); } });
// trascinamento: sul campo gioca la carta, su un giocatore la gioca contro di lui
let D = null;
$('game').addEventListener('pointerdown', e => { const c = e.target.closest('#hand [data-c]'), r = req(); if (!c || !r || e.button) return; const id = +c.dataset.c; if (r.type === 'play' ? !optsOf(id).length : r.type !== 'cards' || !r.ids.includes(id)) return; D = {id, x:e.clientX, y:e.clientY, el:c, pid:e.pointerId}; });
addEventListener('pointermove', e => {
  if (!D || e.pointerId !== D.pid) return;
  if (!D.g) { if (Math.hypot(e.clientX - D.x, e.clientY - D.y) < 10) return; const r = req(); if (!r) return D = null; if (r.type === 'play') { sel = [D.id]; cur = null; paint(); } const el = $('hand').querySelector(`[data-c="${D.id}"]`), b = el.getBoundingClientRect(); D.from = [b.left + b.width / 2, b.top]; hide(); D.g = el.cloneNode(true); D.g.className = 'card drag'; D.g.style.cssText = `--w:${b.width}px`; $('game').append(D.g); el.classList.add('lift'); D.tg = r.type === 'play' && optsOf(D.id).every(o => o.t); }
  const x = e.clientX, y = e.clientY; D.g.style.transform = `translate(${x}px,${y}px) translate(-50%,-60%) rotate(${Math.max(-12, Math.min(12, (x - (D.lx || x)) * 1.2))}deg) scale(${D.tg ? .7 : 1})`; D.lx = x; if (Math.random() < .5) Fx.trail(x, y);
  const s = document.elementsFromPoint(x, y).map(t => t.closest && t.closest('[data-p]')).find(Boolean), over = s && aims().includes(+s.dataset.p) ? s : null; if (D.over !== over) { D.over && D.over.classList.remove('hot'); over && over.classList.add('hot'); D.over = over; }
  const ar = $('arrow'); ar.toggleAttribute('hidden', !D.tg); if (D.tg) { const [a, b] = D.from, mx = (a + x) / 2, my = Math.min(b, y) - 60, an = Math.atan2(y - my, x - mx) * 180 / Math.PI; ar.children[0].setAttribute('d', `M${a} ${b}Q${mx} ${my} ${x} ${y}`); ar.children[1].setAttribute('d', 'M0 0L-18 -10L-14 0L-18 10z'); ar.children[1].setAttribute('transform', `translate(${x} ${y}) rotate(${an})`); }
});
function drop(e, ok) {
  if (!D || e.pointerId !== D.pid) return; const d = D; D = null; if (!d.g) { if (ok) { press = d.id; setTimeout(() => { if (press !== d.id) return; contato = 1; tapLost(d.id); }, 30); } return; } dragged = Date.now(); d.g.remove(); $('arrow').setAttribute('hidden', ''); const r = req(), over = d.over && +d.over.dataset.p, up = e.clientY < $('hand').getBoundingClientRect().top - 6;
  if (!r || !ok) { sel = []; return paint(); }
  if (r.type === 'cards') { if (up) { if (!sel.includes(d.id)) sel = [...sel, d.id].slice(-r.k); if (sel.length === r.k && !r.upto) return send({ids:sel.slice()}); } return paint(); }
  const l = optsOf(d.id), free = l.filter(o => !o.t); if (d.over && target(over, l)) return; if (up && l.length === 1 && free.length) return doOpt(free[0]); if (!up) sel = []; paint();
}
addEventListener('pointerup', e => drop(e, true)); addEventListener('pointercancel', e => drop(e, false));

// --- effetti
const mid = p => { const e = document.querySelector(`[data-p="${p}"] .av`) || $('deck'), b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; };
const pos = id => { const e = $(id); if (!e) return [innerWidth / 2, innerHeight / 2]; const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; };
function fly(html, a, b, delay) { const d = document.createElement('div'); d.className = 'fly'; d.innerHTML = html; $('game').append(d); const at = ([x, y], s, r) => `translate(${x - 50}px,${y - 78}px) scale(${s}) rotate(${r}deg)`;
  const top = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 46]; d.animate([{transform:at(a, .55, -24), easing:'cubic-bezier(.3,.1,.5,1)'}, {transform:at(top, 1.3, -6), offset:.52, easing:'cubic-bezier(.5,0,.8,.6)'}, {transform:at(b, .84, 7)}], {duration:430, delay:delay || 0, fill:'both'}).onfinish = () => d.remove(); }
function shout(t, o, cls = '') { const d = document.createElement('div'); let n = 0; d.className = 'big ' + cls; d.style.setProperty('--o', o || '#5a2c0c'); d.setAttribute('aria-label', t); d.innerHTML = t.split(' ').map(w => `<span class="w">${[...w].map(c => `<span style="animation-delay:${n++ * 28}ms">${esc(c)}</span>`).join('')}</span>`).join(' '); $('shout').replaceChildren(d); setTimeout(() => d.remove(), 1250); }
// ogni sparo ha il suo proiettile: fischia mentre vola, poi si sente dove finisce (a segno o di rimbalzo)
let ULT = ''; const fischio = (ms = 0) => { ULT = 'sparo'; setTimeout(() => Snd.tocco('fischio', .6, .88 + Math.random() * .3), ms); };
function pop(p, t, c) { const [x, y] = mid(p), d = document.createElement('div'); d.className = 'pop'; d.textContent = t; d.style.cssText = `left:${x}px;top:${y - 20}px;color:${c}`; $('game').append(d); setTimeout(() => d.remove(), 1500); }
function bullet(a, b, delay = 260) { const [x, y] = Array.isArray(a) ? a : mid(a), [X, Y] = mid(b), d = document.createElement('i'); d.className = 'bul'; $('game').append(d); const an = Math.atan2(Y - y, X - x) * 180 / Math.PI; d.animate([{transform:`translate(${x}px,${y}px) rotate(${an}deg)`}, {transform:`translate(${X}px,${Y}px) rotate(${an}deg)`}], {duration:190, delay, fill:'both'}).onfinish = () => d.remove(); }
// effetti di polvere legati a ogni carta
const HOOF = /^(cavallo|bandidos|pony|carovana|carovana2|cassaforte|conestoga|scippo)$/, GUN = /^(spara|colpo|flintlock|knife|sventagliata|caccia|springfield|derringer|pepperbox|mira|rapina)$/, ALLGUN = /^(mitraglia|howitzer)$/;
function dustFor(ev, v, gun) {
  const k = ev.s || ev.card.k, at = ev.to !== undefined && !ev.big ? mid(ev.to) : pos('pile'), rest = () => v.ps.filter(p => p.alive && p.id !== ev.p).map(p => mid(p.id)); setTimeout(() => { if (V === v || V) Fx.dust(at[0], at[1] + 30, .75); }, 360);
  if (HOOF.test(k)) SC || Fx.gallop(pos('mid')[1] + 40); else if (ALLGUN.test(k)) gun || rest().forEach((t, i) => setTimeout(() => { Fx.shot(mid(ev.p), t); fischio(40); }, 200 + i * 130)); else if (k === 'agguato' || k === 'freccia') Fx.arrows(mid(ev.p), k === 'freccia' ? [mid(ev.to)] : rest());
  else if (k === 'tornado') Fx.tornado(...pos('mid')); else if (/^(prossima|vapore|serbatoio|c_)/.test(k)) Fx.steam(); else if (k === 'fantasma') Fx.ghost(...at); else if (/^(pugno|rissa|sgambetto|frusta|duello)$/.test(k) && ev.to !== undefined) setTimeout(() => Fx.dust(...mid(ev.to), 1.3), 420);
}
// il palco: l'oggetto 3D prende il posto della carta nella scena, senza coprire titolo e facce. Chi attraversa il tavolo passa dietro
let PAL = null; const PS = .82;
function palco(k, y0, corre) {
  const g = $('gun'); if (!g) return null; if (!PAL) { PAL = document.createElement('div'); PAL.id = 'palco'; const v = g.previousElementSibling; if (v && !v.id) v.style.display = 'none'; PAL.append(g); $('game').append(PAL); }
  const m = !corre && SC && SC.el.querySelector('.mez'); let t = [0, 0], q = 1; PAL.classList.toggle('dietro', !!corre);
  if (m) { const b = m.getBoundingClientRect(); q = Math.min(PS, Math.max(.34, b.height * 1.5 / 281)); t = [b.left + b.width / 2 - q * innerWidth / 2, b.top + b.height / 2 - q * innerHeight * y0]; const e = SC.el; e.classList.add('ogg'); clearTimeout(e.og); e.og = setTimeout(() => e.classList.remove('ogg'), k); }
  PAL.style.transform = `translate(${t[0]}px,${t[1]}px) scale(${q})`; return {da:p => [(p[0] - t[0]) / q, (p[1] - t[1]) / q], a:p => [p[0] * q + t[0], p[1] * q + t[1]]};
}
const shake = p => document.querySelector(`[data-p="${p}"]`)?.classList.add('shake');
// Solo BANG! e Gatling hanno un'arma 3D che spara. BANG!: il revolver esce dal tiratore, punta e spara. Falso se il 3D non c'e': resta lo sparo semplice
function pistol(ev) {
  if (!window.Gun || ev.to === undefined || ev.to === ev.p) return false; const b = mid(ev.to), W = palco(1250, .44); if (!W) return false; let m = Gun.fire(W.da(mid(ev.p)), W.da(b)); if (!m) { SC && SC.el.classList.remove('ogg'); return false; } m = W.a(m); const T = Gun.HIT, d = Math.hypot(b[0] - m[0], b[1] - m[1]) || 1;
  Snd.play('arma', .5); bullet(m, ev.to, T); Fx.shot(m.map((q, i) => q - (b[i] - m[i]) / d * 46), b, T); setTimeout(() => { Snd.play('spara'); fischio(60); }, T - 20); setTimeout(() => shake(ev.to), T + 170); return true;
}
// Gatling: il Thompson 3D fa una raffica che passa su tutti
function tommy(ev, v) {
  if (!window.Gun) return false; const W = palco(2300, .44); if (!W) return false; const l = v.ps.filter(p => p.alive && p.id !== ev.p), to = l.map(p => mid(p.id)), T = Gun.burst(W.da(mid(ev.p)), to.map(W.da), (i, m) => { m = W.a(m); const b = to[i], d = Math.hypot(b[0] - m[0], b[1] - m[1]) || 1; bullet(m, l[i].id, 0); fischio(40); Fx.shot(m.map((q, j) => q - (b[j] - m[j]) / d * 46), b); setTimeout(() => shake(l[i].id), 170); });
  if (T === false) { SC && SC.el.classList.remove('ogg'); return false; } Snd.play('arma', .5); setTimeout(() => Snd.card('mitraglia'), T - 20); return true;
}
// oggetto 3D di ogni carta: ce l'ha solo chi ha un modello che c'entra davvero
const OBJ = {birra:'birra', whisky:'whisky', tequila:'whisky', cicchetto:'whisky', borraccia:'borraccia', fusto:'barile', barile:'barile', giro:'saloon', carovana:'carro', carovana2:'carro', conestoga:'carro', cassaforte:'cassaforte', forziere:'cassaforte', bottega:'cassa', cassa:'cassa', dinamite:'dinamite', bomba:'dinamite', gattabuia:'cella', cavallo:'cavallo', pony:'cavallo', binocolo:'cannocchiale', binodc:'cannocchiale', pugno:'guanto', rissa:'guanto', tomahawk:'tomahawk', freccia:'arco', agguato:'arco', pugnale:'pugnale', knife:'pugnale', bibbia:'libro', cappello:'cappello', sombrero:'sombrero', poker:'carte', assomanica:'carte', sacco:'sacco', taglia:'sacco', campanile:'campana', howitzer:'cannone', cactus:'cactus', fantasma:'teschio', vapore:'treno', prossima:'treno', rapina:'treno'},
  OBJ_EQ = {bicchierino:'whisky', bottiglia:'whisky', rum:'whisky', corsaoro:'pepita', setaccio:'pepita', stivali:'stivale', union:'treno'};
let hold = 0; // il cavallo attraversa tutto il tavolo: la mossa dopo lo aspetta
const CORRE = /^(cavallo|carro|treno)$/, prop = (k, p, to) => { if (!k || !window.Gun) return false; const W = palco(1250, .42, CORRE.test(k)), ok = !!W && Gun.prop(k, W.da(mid(p)), to === undefined || to === p ? null : W.da(mid(to))); if (!ok && SC) SC.el.classList.remove('ogg'); if (ok && k === 'cavallo') hold = Date.now() + 2200; return ok; };
// --- la scena: ogni azione si legge al centro del tavolo. Chi la fa, con quale carta, su chi; poi parte il colpo e arriva l'esito
// frase con bersaglio: [per tutti, per chi la subisce]; ◊1 chi gioca, ◊2 il bersaglio
const FRASE = {sparo:['◊1 spara a ◊2', '◊1 ti spara!'], pugno:['◊1 tira un pugno a ◊2', '◊1 ti tira un pugno!'], tomahawk:['◊1 lancia il Tomahawk a ◊2', '◊1 ti lancia il Tomahawk!'], pugnale:['◊1 lancia il Pugnale a ◊2', '◊1 ti lancia il Pugnale!'], freccia:['◊1 scaglia una freccia contro ◊2', '◊1 ti scaglia una freccia!'], duello:['◊1 sfida a duello ◊2', '◊1 ti sfida a duello!'], ruba:['◊1 ruba una carta a ◊2', '◊1 ti ruba una carta!'], scarta:['◊1 fa scartare una carta a ◊2', '◊1 ti fa scartare una carta!'], gattabuia:['◊1 mette in prigione ◊2', '◊1 ti mette in prigione!'], taglia:['◊1 mette una taglia su ◊2', '◊1 ti mette addosso una taglia!'], serpente:['◊1 lascia un serpente davanti a ◊2', '◊1 ti lascia davanti un serpente!'], bomba:['◊1 dà la Bomba a ◊2', '◊1 ti dà la Bomba!'], tequila:['◊1 offre una Tequila a ◊2', '◊1 ti offre una Tequila!'], fantasma:['◊1 riporta in gioco ◊2', '◊1 ti riporta in gioco!'], altro:['◊1 gioca ◊3 su ◊2', '◊1 gioca ◊3 su di te']},
  SOLA = {mitraglia:'◊1 spara a tutti!', howitzer:'◊1 spara a tutti!', agguato:'◊1 scatena gli Indiani contro tutti!', giro:'◊1 offre da bere a tutti', bottega:'◊1 apre l’Emporio', dinamite:'◊1 accende la Dinamite', birra:'◊1 beve una Birra', altro:'◊1 gioca ◊3'},
  TIPO = {scippo:'ruba', ragtime:'ruba', conestoga:'ruba', grimaldello:'ruba', c_passenger:'ruba', sgambetto:'scarta', cancan:'scarta', squaw:'scarta', frusta:'scarta'}, TUTTI = /^(mitraglia|howitzer|agguato|rissa|bandidos|poker|tornado|mostwanted|giro|ruggine|c_circus)$/, AMICO = /^(tequila|fantasma|giro|birra|bottega)$/;
const LENTO = !window.TEST || !!TEST.lento; // le prove automatiche vanno al passo di prima
let SC = null, SCT, rigaU = '', veloce = 0, storia = []; const dico = (f, a, b, c) => f.replace('◊1', a).replace('◊2', b).replace('◊3', c), vite = n => n === 1 ? '1 vita' : n + ' vite', ritmo = () => veloce ? .5 : 1;
const faccia = (p, c) => { const P = V.ps[p]; return `<div class="chi ${c}${p === V.me ? ' io' : ''}" data-s="${p}"><div class="av">${Art.thumb((P.leg ? 'L_' : '') + P.ch)}</div><b>${p === V.me ? 'Tu' : esc(P.name)}</b></div>`; };
function chiudi() { clearTimeout(SCT); if (!SC) return; const e = SC.el; SC = null; segna(); if (V && !req()) paintAsk(); e.classList.add('via'); setTimeout(() => e.remove(), 260); }
function dura(ms) { clearTimeout(SCT); const s = SC; SCT = setTimeout(() => { if (SC !== s || !V) return; const w = V.req ? V.req.type !== 'play' : V.waiting != null && V.waiting !== V.turn; if (w && !V.over) dura(500); else chiudi(); }, ms * ritmo()); }
// a: chi agisce (null se nessuno), to: bersagli, art: la carta da mostrare
function scena(a, to, t, d, art, cls = '') {
  const vecchia = SC; clearTimeout(SCT); hide(); const e = document.createElement('div'); e.className = 'scena ' + cls; e.style.setProperty('--n', to.length);
  e.innerHTML = `<h2>${esc(t)}</h2>${d ? `<p class="che">${esc(d)}</p>` : ''}<div class="riga">${a === null ? '' : faccia(a, 'fa')}${art ? `<div class="mez">${art}</div>` : ''}${to.length && a !== null ? '<i class="va" aria-hidden="true"></i>' : ''}${to.length ? `<div class="su">${to.map(p => faccia(p, 'sub')).join('')}</div>` : ''}</div><p class="esito" aria-live="polite"></p>`;
  if (vecchia) vecchia.el.remove(); $('game').append(e); SC = {el:e, a, to:to.slice(), cls}; segna(); const m = e.querySelector('.mez');
  if (m && a !== null) { const b = m.getBoundingClientRect(), [x, y] = mid(a); m.animate([{transform:`translate(${x - b.left - b.width / 2}px,${y - b.top - b.height / 2}px) scale(.3) rotate(-20deg)`, opacity:.4}, {transform:'scale(1.12) rotate(2deg)', opacity:1, offset:.7}, {transform:'none'}], {duration:420, easing:EASE}); }
  dura(LENTO ? 5200 : 3800); return SC;
}
// dopo ogni ridisegno: si illumina chi c'entra, si spengono gli altri, le frecce vanno da chi agisce a chi subisce
function segna() {
  const G = $('game'), S = SC; G.classList.toggle('inscena', !!S && !/turno/.test(S.cls)); G.classList.toggle('zitto', !!S && !req()); G.classList.toggle('molti', !!S && S.to.length > 1); G.classList.toggle('male', !!S && /male/.test(S.cls));
  document.querySelectorAll('.seat').forEach(e => { const p = +e.dataset.p; e.classList.toggle('fa', !!S && S.a === p); e.classList.toggle('sub', !!S && S.to.includes(p) && S.a !== p); }); if (!S) return;
  { const q = S.el.querySelector('.esito'), w = V.waiting; S.el.querySelectorAll('.chi').forEach(c => c.classList.toggle('ora', w != null && +c.dataset.s === w && c.classList.contains('sub'))); if (q && (!q.textContent || q.dataset.w)) { const x = w != null && w !== V.turn && w !== V.me && V.ps[w] ? V.ps[w].name + ' sta rispondendo' : ''; if (q.textContent !== x) q.textContent = x; if (x) q.dataset.w = 1; else delete q.dataset.w; } }
  // sta fra i pannelli in alto e la mano (o la domanda): si misura lo spazio vero
  const W = innerWidth, me = $('me').getBoundingClientRect(), A = $('ask').getBoundingClientRect(), h = $('hand').getBoundingClientRect(); let top = 0, bot = Math.min(h.height ? h.top : me.top, req() && A.height ? A.top : 1e9);
  document.querySelectorAll('#seats .seat').forEach(e => { const b = e.getBoundingClientRect(); if (b.right > W * .36 && b.left < W * .64 && b.top < innerHeight * .4) top = Math.max(top, b.bottom); }); top += 6; bot -= 6; const H = Math.max(120, bot - top), f = Math.max(9.5, Math.min(19, H / 17.5, W / 36));
  S.el.style.cssText += `;top:${top + H / 2}px;font-size:${f}px`;
  { // e fra i pannelli ai lati, se ce ne sono alla stessa altezza
    let l = 4, r = W - 4; const y0 = top + 20, y1 = bot - 20; document.querySelectorAll('#seats .seat').forEach(e => { const b = e.getBoundingClientRect(); if (b.bottom < y0 || b.top > y1) return; if (b.right < W * .4) l = Math.max(l, b.right + 4); else if (b.left > W * .6) r = Math.min(r, b.left - 4); });
    const e = S.el, k = Math.min(1, H / e.offsetHeight, 2 * Math.min(W / 2 - l, r - W / 2) / (e.offsetWidth + f * 1.8)); if (k < 1) e.style.fontSize = Math.max(8, f * k) + 'px'; }
}
// timbro su una faccia della scena; chi non c'era ancora si aggiunge
function timbro(p, t, c, frase) {
  if (!SC || /turno/.test(SC.cls)) return false; let e = SC.el.querySelector(`[data-s="${p}"].sub`) || SC.el.querySelector(`[data-s="${p}"]`); if (!e) { let s = SC.el.querySelector('.su'); if (!s) { s = document.createElement('div'); s.className = 'su'; SC.el.querySelector('.riga').append(s); } s.insertAdjacentHTML('beforeend', faccia(p, 'sub')); e = s.lastElementChild; SC.to.push(p); segna(); }
  if (t) { e.querySelector('.tim')?.remove(); const u = document.createElement('u'); u.className = 'tim ' + c; u.textContent = t; e.append(u); e.classList.remove('colpo'); if (c === 'ko') { void e.offsetWidth; e.classList.add('colpo'); } }
  if (frase) { const m = storia[0]; if (m && m.S === SC) { if (m.es.length < 9) m.es.push(frase); if (c === 'ko' || c === 'ok') { m.c = c; m.u = t; if (c === 'ko') m.n = (m.n || 0) + 1; } mosse(); } const q = SC.el.querySelector('.esito'); delete q.dataset.w; q.textContent = frase; q.className = 'esito ' + c; q.animate([{transform:'scale(.7)', opacity:0}, {transform:'scale(1.08)', opacity:1, offset:.6}, {transform:'none'}], {duration:260}); }
  dura(V.req && V.req.type === 'play' ? 1500 : LENTO ? 3600 : 2600); return true;
}
// le ultime mosse restano in mezzo al tavolo: chi, con cosa, su chi, com'e' finita
function mosse() {
  const M = $('mosse'); if (!M) return; const l = storia.filter(m => V.ps[m.a]).slice(0, phone() ? 0 : 3);
  M.innerHTML = l.map((m, i) => { const uno = m.to.length === 1, f = p => `<span class="f">${Art.thumb((V.ps[p].leg ? 'L_' : '') + V.ps[p].ch)}</span>`, u = !uno && m.n && m.to.length ? m.n === 1 ? '1 colpito' : m.n + ' colpiti' : m.u; return `<div class="mo ${i ? '' : 'ora'}" title="${esc(m.t)}">${f(m.a)}<span class="k">${Art.thumb(m.k)}</span>${m.to.length ? `<i class="va"></i>${uno ? f(m.to[0]) : '<b>Tutti</b>'}` : ''}${u ? `<u class="${m.c}">${esc(u)}</u>` : ''}</div>`; }).join('');
}
// una carta giocata: prima si legge, dopo un attimo parte l'effetto. Torna quanto aspettare
function azione(ev, v, name) {
  const k = ev.s || ev.card.k, C = CARDS[ev.card.k], to = ev.to !== undefined && (ev.to !== ev.p) ? [ev.to] : TUTTI.test(k) ? v.ps.filter(p => p.alive && p.id !== ev.p).map(p => p.id) : [], uno = to.length === 1 && ev.to !== undefined, own = (o, x) => Object.hasOwn(o, x) ? o[x] : null, ty = own(TIPO, k) || (GUN.test(k) && k !== 'rapina' ? k === 'pugnale' ? k : 'sparo' : k), f = uno ? (own(FRASE, ty) || FRASE.altro)[+(ev.to === v.me)] : own(SOLA, k) || SOLA.altro, B = uno ? v.ps[ev.to].name : '';
  const oro = ev.big === 'Birra per l\'oro', d = oro ? 'Giochi la Birra per prendere 1 pepita d\'oro.' : k !== ev.card.k && CARDS[k] ? CARDS[k].d : C.d, t = dico(oro ? '◊1 cambia una Birra con 1 pepita' : f, name, B, typeof ev.big === 'string' ? ev.big : C.n), basta = uno && own(FRASE, ty); scena(ev.p, to, t, basta ? '' : d, Art.card(ev.card), to.length && !AMICO.test(k) ? to.includes(v.me) ? 'male mio' : 'male' : ''); storia.unshift({a:ev.p, k:ev.card.k, to, t, es:[], S:SC}); storia.length = Math.min(storia.length, 12); mosse(); return (ev.p === v.me ? 550 : LENTO ? 1400 : 950) * ritmo();
}
// l'effetto vero e proprio, come un attacco: chi agisce si alza e scatta verso il bersaglio, poi arma, oggetto 3D, colpi e suoni
function effetto(ev, v) {
  const k = ev.s || ev.card.k, at = ev.to !== undefined && ev.to !== ev.p; if (at && !AMICO.test(k)) scatto(ev.p, ev.to, /^(pugno|duello|rissa|scippo|sgambetto|ragtime|frusta)$/.test(k) ? .55 : .16);
  const gun = k === 'spara' ? pistol(ev) : k === 'mitraglia' && tommy(ev, v); if (!gun && ev.s) prop(OBJ[ev.s], ev.p, ev.to); dustFor(ev, v, gun); ULT = GUN.test(k) || ALLGUN.test(k) ? 'sparo' : k;
  // il suono cade quando il colpo arriva: il pugno a fine scatto, lo sparo insieme alla vampata
  if (gun) Snd.play('carta', .6); else if (at && k === 'pugno') { Snd.play('carta', .6); setTimeout(() => Snd.card(k), 230 * ritmo()); } else if (at && GUN.test(k)) { Snd.play('arma', .5); if (k === 'knife') Snd.gesto(k); setTimeout(() => { k === 'knife' ? Snd.play('spara') : Snd.card(k); fischio(60); }, 230); } else Snd.card(k);
  if (at && !gun) { if (GUN.test(k)) { bullet(ev.p, ev.to); Fx.shot(mid(ev.p), mid(ev.to), 240); } setTimeout(() => shake(ev.to), 420); }
}
const sedia = p => document.querySelector(`.seat[data-p="${p}"]`);
function scatto(a, b, q) {
  const e = sedia(a); if (!e || !sedia(b)) return; const [x, y] = mid(a), [X, Y] = mid(b), d = Math.hypot(X - x, Y - y) || 1, l = Math.min(d * q, phone() ? 90 : 260), ux = (X - x) / d, uy = (Y - y) / d; e.style.zIndex = 8;
  e.animate([{translate:'0 0', scale:1}, {translate:`${-ux * 14}px ${-uy * 14 - 8}px`, scale:1.07, offset:.34, easing:'cubic-bezier(.7,0,1,.6)'}, {translate:`${ux * l}px ${uy * l}px`, scale:1.04, offset:.52, easing:'ease-out'}, {translate:'0 0', scale:1}], {duration:620 * ritmo()}).onfinish = () => { e.style.zIndex = ''; };
}
// scoppio col numero sopra chi perde o recupera vite, e contraccolpo del suo pannello
function scoppio(p, t, bene) {
  const [x, y] = mid(p), d = document.createElement('div'); d.className = 'scop' + (bene ? ' bene' : ''); d.innerHTML = `<i></i><b>${t}</b>`; d.style.left = x + 'px'; d.style.top = y + 'px'; $('game').append(d); setTimeout(() => d.remove(), 1500); if (bene) return;
  const e = sedia(p), a = SC && SC.a !== null && SC.a !== p ? mid(SC.a) : [x, y - 100], D = Math.hypot(x - a[0], y - a[1]) || 1, u = (x - a[0]) / D * 22, w = (y - a[1]) / D * 22; if (e) e.animate([{translate:'0 0', rotate:'0deg'}, {translate:`${u}px ${w}px`, rotate:'2.5deg', offset:.16}, {translate:`${-u * .3}px ${-w * .3}px`, rotate:'-1deg', offset:.45}, {translate:'0 0', rotate:'0deg'}], {duration:520, easing:'ease-out'});
}
const rigaNuova = v => { const t = v.lines[v.lines.length - 1]; if (!t || t === rigaU) return ''; rigaU = t; return t; };
// --- Emporio: carte scoperte davanti a tutti, con sotto il nome di chi le ha prese
function emporio() {
  let R = $('emporio'); const E = V.emp; if (!E || !Array.isArray(E.cards) || !Array.isArray(E.who)) { if (R) { R.id = ''; R.classList.add('via'); setTimeout(() => R.remove(), 450); } return; }
  const l = E.cards.filter(c => c && CARDS[c.k]).slice(0, 8), key = l.map(c => +c.id).join(), r = req(), mine = r && r.type === 'pick' ? r.cards.map(c => c.id) : null;
  if (R && R.dataset.k !== key) { R.remove(); R = null; }
  if (!R) { hide(); R = document.createElement('div'); R.id = 'emporio'; R.dataset.k = key; R.style.setProperty('--n', l.length); R.innerHTML = `<h2><span class="tx"></span></h2><div class="rcs">${l.map(c => `<div class="ec" data-id="${+c.id}" role="button" tabindex="0">${Art.card(c)}<p><b>${CARDS[c.k].n}</b> <span class="ds">${CARDS[c.k].d}</span></p></div>`).join('')}</div>`; $('game').append(R);
    tap(R, '.ec', e => { const q = req(), id = +e.dataset.id; if (q && q.type === 'pick' && q.cards.some(c => c.id === id)) send({id}); }); R.querySelectorAll('.ec').forEach((e, i) => e.animate([{transform:'translateY(-60px) rotateY(180deg) scale(.5)', opacity:0}, {transform:'none', opacity:1}], {duration:460, delay:i * 90, easing:EASE, fill:'backwards'})); }
  R.classList.toggle('mia', !!mine);
  R.querySelectorAll('.ec').forEach((e, i) => { const w = E.who[E.cards.findIndex(c => c && c.id === l[i].id)], P = V.ps[w]; e.classList.toggle('puoi', !!mine && mine.includes(l[i].id)); if (P && !e.classList.contains('presa')) { e.classList.add('presa'); const u = document.createElement('u'); u.textContent = P.id === V.me ? 'Presa da te' : P.name; e.append(u); } });
  const P = V.ps[E.now], t = mine ? 'Emporio: scegli una carta' : P ? `${P.name} sceglie una carta` : 'Emporio: ecco chi ha preso cosa', T = R.querySelector('.tx'); if (T.dataset.t !== t) { T.dataset.t = t; T.textContent = t; } tempo();
}
// --- i ruoli si pescano da carte coperte: chi e' di turno ne sceglie una, la vede solo lui
function ruoli(ev) {
  let R = $('ruoli'); const d = V.draft; if (!d || !Array.isArray(d.cards)) { if (R) { R.id = ''; R.classList.add('via'); setTimeout(() => R.remove(), 450); } return; }
  const n = Math.min(8, d.cards.length), r = req(), mine = r && r.type === 'draft', P = V.ps[V.turn];
  if (!R) { hide(); R = document.createElement('div'); R.id = 'ruoli'; R.style.setProperty('--n', n); R.style.setProperty('--m', Math.ceil(n / 2)); R.innerHTML = `<h2><span class="tx"></span></h2><div class="rcs">${Array.from({length:n}, (_, i) => `<button class="rc" data-i="${i}" aria-label="Carta coperta ${i + 1}">${Art.back()}</button>`).join('')}</div>`; $('game').append(R);
    tap(R, '.rc', e => { const q = req(), i = +e.dataset.i; if (q && q.type === 'draft' && q.free.includes(i)) send({i}); });
    // mescolate al centro, poi distribuite in fila
    R.querySelectorAll('.rc').forEach((e, i) => { const [x, y] = midOf(e), dx = innerWidth / 2 - x, dy = innerHeight * .44 - y, k = i % 2 ? 1 : -1; setTimeout(() => Snd.play('carta', .5), 520 + i * 90);
      e.animate([{transform:`translate(${dx}px,${dy}px) scale(.2)`, opacity:0}, {transform:`translate(${dx}px,${dy}px) rotate(${i * 7 - 20}deg)`, opacity:1, offset:.2}, {transform:`translate(${dx + k * 90}px,${dy}px) rotate(${k * 14}deg)`, offset:.36}, {transform:`translate(${dx - k * 60}px,${dy}px) rotate(${-k * 9}deg)`, offset:.5}, {transform:`translate(${dx}px,${dy}px)`, offset:.6}, {transform:'none'}], {duration:900 + i * 90, easing:'ease-in-out', fill:'backwards'}); }); }
  R.classList.toggle('mia', !!mine); R.querySelectorAll('.rc').forEach((e, i) => { const mio = ev && ev.t === 'card' && ev.i === i; if (mio) volaRuolo(e, ev.p); e.classList.toggle('presa', d.cards[i] !== null); e.disabled = !(mine && r.free.includes(i)); });
  const all = d.cards.every(x => x !== null), t = mine ? 'Tocca a te: scegli il tuo ruolo' : all ? 'Tutti hanno un ruolo' : P ? `${P.name} sceglie una carta` : ''; const T = R.querySelector('.tx'); if (T.textContent !== t && !(Lingua.now === 'en' && T.dataset.t === t)) { T.dataset.t = t; T.textContent = t; }
  if (mine && !R.dataset.su) { R.dataset.su = 1; squillo('squillo'); } tempo();
}
function volaRuolo(e, p) {
  const io = p === V.me, role = V.ps[p].role, b = e.getBoundingClientRect(), d = document.createElement('div'), [X, Y] = mid(p); Snd.play('carta');
  if (!io) { d.className = 'rvola'; d.innerHTML = Art.back(); d.style.cssText = `left:${b.left}px;top:${b.top}px;--w:${b.width}px`; $('game').append(d); d.animate([{transform:'none'}, {transform:'translateY(-26px) scale(1.12)', offset:.3}, {transform:`translate(${X - b.left - b.width / 2}px,${Y - b.top - b.height / 2}px) scale(.28) rotate(12deg)`}], {duration:700, easing:'cubic-bezier(.4,0,.3,1)', fill:'forwards'}).onfinish = () => { d.remove(); Fx.dust(X, Y, .8); }; return; }
  // la mia: viene avanti, si gira e la vedo solo io
  if (!ROLES[role]) return; d.className = 'rmio'; d.innerHTML = `<div class="gira"><div>${Art.back()}</div><div>${Art.plain(role)}</div></div><h3>Sei ${ROLES[role].n}</h3><p>${ROLES[role].g}</p>`; $('game').append(d);
  const c = d.firstElementChild, a = c.getBoundingClientRect(); c.animate([{transform:`translate(${b.left + b.width / 2 - a.left - a.width / 2}px,${b.top + b.height / 2 - a.top - a.height / 2}px) scale(${b.width / a.width})`}, {transform:'scale(1.08)', offset:.42}, {transform:'scale(1.12) rotateY(90deg)', offset:.62}, {transform:'rotateY(180deg)'}], {duration:1000, easing:'ease-in-out', fill:'forwards'});
  setTimeout(() => { Snd.play('evento', .7); Fx.star(a.left + a.width / 2, a.top + a.height / 2); }, 620);
  setTimeout(() => { const [x, y] = mid(p); d.animate([{transform:'none', opacity:1}, {transform:`translate(${x - a.left - a.width / 2}px,${y - a.top - a.height / 2}px) scale(.12)`, opacity:.3}], {duration:420, easing:'ease-in', fill:'forwards'}).onfinish = () => d.remove(); }, 3100);
}
// tutti hanno scelto: lo Sceriffo si scopre (in tre si scoprono tutti)
function svela(v) {
  const l = v.ps.filter(p => p.role && ROLES[p.role] && (v.solo || p.role === 'sceriffo')); if (!l.length) return; Snd.play('evento'); const S = l[0];
  poster(`<div class="evp"><div class="cards sv">${l.map((p, i) => `<div class="rgira" style="--i:${i}"><div class="gira"><div>${Art.back()}</div><div>${Art.plain(p.role)}</div></div>${v.solo ? `<b>${esc(p.name)}</b>` : ''}</div>`).join('')}</div>${v.solo ? '<h2>Ruoli scoperti!</h2>' : `<h2>${S.id === v.me ? 'Lo Sceriffo sei tu!' : 'Ecco lo Sceriffo: ' + esc(S.name)}</h2>`}</div>`, 3000, 'soft');
  setTimeout(() => l.forEach(p => Fx.star(...mid(p.id))), 900);
}
// carte da leggere: restano finche' non premi Avanti (o scade il tempo); con gli amici si riparte quando hanno letto tutti
let visto = null; function leggi(html, v) {
  if (!v.look) return poster(html, 3500, 'soft'); const n = v.look.n; hide(); poster(`${html.replace(/<\/div>$/, '')}<div class="avv"><button class="btn go" data-av>Avanti</button><i style="animation-duration:${Math.min(30000, +v.look.ms || 6000)}ms"></i></div></div>`, Math.min(30000, +v.look.ms || 6000), 'leggi');
  const P = $('poster').firstElementChild, f = () => { if (!P.isConnected || P.dataset.ok) return; P.dataset.ok = 1; clearTimeout(PT); $('poster').innerHTML = ''; Snd.play('carta', .5); if (visto) visto(n); if (V.ps.some(p => !p.bot && p.id !== V.me)) setTimeout(() => { if (V && V.look && V.look.n === n) { V.letto = 1; paint(); } }, 700); };
  // si va avanti solo dal pulsante: un tocco dato per sbaglio non deve far sparire la carta
  const A = P.querySelector('[data-av]'), t0 = Date.now(); A.onclick = () => { if (window.TEST || Date.now() - t0 > 350) f(); }; P.dataset.n = n; if (!document.activeElement || document.activeElement.id !== 'chatin') A.focus({preventScroll:true});
}
let PT; function poster(html, ms, cls = '') { clearTimeout(PT); $('poster').innerHTML = `<div class="post ${cls}">${html}</div>`; if (ms) PT = setTimeout(() => { $('poster').innerHTML = ''; }, ms); }
// pa-ra-RAAA quando tocca a te, pa-RAA quando devi reagire. Mai uno sopra l'altro
let suonato = 0; const squillo = n => { const t = Date.now(); if (t - suonato < 900) return n === 'squillo' ? 0 : Snd.play('arma', .7); suonato = t; window.TOCCHI && Snd.tocco ? Snd.tocco(n, n === 'squillo' ? .5 : .55) : Snd.play('turno'); };
function show(v, ev) { if (v.guest) veloce = 0; Lingua.names.clear(); for (const p of v.ps) Lingua.names.add(p.name);
  const old = V; if (old && old.req && v.req && old.req.n === v.req.n) v.reqAt = old.reqAt; else { sel = []; cur = null; info = ''; v.reqAt = Date.now(); if (old && old.req) modal(); if (D && D.g) D.g.remove(); D = null; $('arrow').setAttribute('hidden', ''); }
  if (!v.look) $('poster').querySelector('.leggi') && (clearTimeout(PT), $('poster').innerHTML = ''); dici(v, old); V = v; if (ev && ev.t === 'play' && (ev.to === undefined || ev.big)) v.land = ev.card.id;
  from = ev && ev.t === 'steal' && ev.p === v.me ? mid(ev.from) : null; paint(); from = null; ruoli(ev); emporio(); if ($('modal').querySelector('.bott') && v.req && !(old && old.req)) v.req.type === 'play' && v.shop ? bottega() : modal(); if (v.emp || v.draft || v.over || v.look) chiudi(); else { segna(); if (SC && v.req && v.req.type === 'play' && !(old && old.req)) dura(1000); } react(old); if (v.req && !(old && old.req && old.req.n === v.req.n) && (v.req.type !== 'play' || !old || !old.mio)) { if (v.req.type !== 'play') v.turn !== v.me || v.req.from != null && v.req.from !== v.me || ['miss', 'spara'].includes(v.req.why) ? squillo('allerta') : Snd.play('arma', .7); try { touch.matches && navigator.vibrate && navigator.vibrate(v.req.type === 'play' ? [90, 60, 90] : 140); } catch {} } v.mio = v.req ? v.req.type === 'play' : v.turn === v.me && !!(old && old.mio); if (!ev) return; const P = v.ps[ev.p], name = P && P.name;
  switch (ev.t) {
    case 'turn': ULT = ''; $('poster').innerHTML = ''; chiudi(); rigaNuova(v); if (ev.p === v.me) { squillo('squillo'); shout('Tocca a te!', '#a34a00', 'band'); } else { Snd.play('carta', .5); scena(ev.p, [], 'Turno di ' + name, '', '', 'turno'); dura(1250); } break;
    case 'draw': Snd.play('carta', .8); if (ev.p !== v.me) for (let i = 0; i < Math.min(ev.k, 4); i++) fly(Art.back(), pos('deck'), mid(ev.p), i * 90); { const n = ev.k === 1 ? '1 carta' : ev.k + ' carte'; if (!timbro(ev.p, '+' + n, 'ok', ev.p === v.me ? 'Peschi ' + n : name + ' pesca ' + n)) pop(ev.p, '+' + n, '#ffe9b0'); } break;
    case 'took': { Snd.play('carta', .8); const e = document.querySelector(`#emporio [data-id="${+ev.card.id}"]`); if (e && CARDS[ev.card.k]) fly(Art.card(ev.card), midOf(e), mid(ev.p)); break; }
    case 'steal': Snd.play('panico', .6); if (ev.p !== v.me) fly(Art.back(), mid(ev.from), mid(ev.p)); { const Q = v.ps[ev.from]; timbro(ev.from, '−1 carta', 'ko', ev.from === v.me ? name + ' ti prende una carta' : ev.p === v.me ? 'Prendi una carta a ' + Q.name : name + ' prende una carta a ' + Q.name) || pop(ev.from, '−1 carta', '#ffb19c'); } break;
    case 'play': {
      // una risposta o uno scarto: dentro la scena si timbra sulla faccia di chi la gioca
      if (!ev.big && !ev.s) { const n = CARDS[ev.card.k].n, spara = ev.card.k === 'spara' && SC && (SC.to.includes(ev.p) || SC.a === ev.p) && /^(duello|agguato|squaw|ragtime|rissa)$/.test(ULT); Snd.play('carta'); if (spara) { setTimeout(() => Snd.play('spara', .9), 120); const u = ULT; fischio(180); ULT = u; } fly(Art.card(ev.card), mid(ev.p), pos('pile')); if (SC && (SC.to.includes(ev.p) || SC.a === ev.p && SC.cls && !SC.el.querySelector('.tim.ko')) && ev.p !== undefined) timbro(ev.p, n, 'gi', ev.p === v.me ? 'Giochi ' + n : name + ' gioca ' + n); else pop(ev.p, 'Scarta ' + n, '#ffe9b0'); break; }
      const ms = azione(ev, v, name), S = SC, tipo = ev.s || ev.card.k; rigaNuova(v); hold = Date.now() + ms + (tipo === 'spara' || tipo === 'mitraglia' ? 1250 : OBJ[ev.s] === 'cavallo' ? 2200 : OBJ[ev.s] ? 1300 : 600) * ritmo(); setTimeout(() => { if (SC === S && V) effetto(ev, V); }, ms); break; }
    case 'shot': { scena(ev.p, ev.p === ev.to ? [] : [ev.to], ev.p === ev.to ? name + ' si spara!' : dico(FRASE.sparo[+(ev.to === v.me)], name, v.ps[ev.to].name), rigaNuova(v), Art.plain((P.leg ? 'L_' : '') + P.ch), 'male' + (ev.to === v.me ? ' mio' : '')); const S = SC, ms = (LENTO ? 1200 : 700) * ritmo(); hold = Date.now() + ms + 600 * ritmo();
      setTimeout(() => { if (SC !== S || !V) return; Snd.play('spara'); if (ev.p !== ev.to) { fischio(260); scatto(ev.p, ev.to, .16); bullet(ev.p, ev.to); Fx.shot(mid(ev.p), mid(ev.to), 240); setTimeout(() => shake(ev.to), 420); } else Fx.impact(...mid(ev.p)); }, ms); break; }
    case 'hit': { const io = ev.p === v.me, n = +ev.k, r = rigaNuova(v), T = v.ps[ev.p].hp; if (!SC || /turno/.test(SC.cls) || !(SC.to.includes(ev.p) || SC.a === ev.p)) scena(null, [ev.p], ev.why === 'noon' ? 'Mezzogiorno di Fuoco' : ev.why === 'snake' ? 'Il serpente morde!' : r && r.length < 70 ? r : io ? 'Vieni colpito!' : name + ' viene colpito!', '', '', 'male' + (io ? ' mio' : ''));
      timbro(ev.p, '−' + vite(n), 'ko', (io ? `Perdi ${vite(n)}` : `${name} perde ${vite(n)}`) + (T > 0 ? T === 1 ? ': ne resta 1' : `: ne restano ${T}` : ': colpo mortale!')); Snd.play(ev.why === 'snake' ? 'serpente' : 'colpito'); if (!ev.why) { if (ULT === 'duello') Snd.play('spara', .8); if (ULT === 'sparo' || ULT === 'duello') Snd.tocco('impatto', .9, .92 + Math.random() * .16); if (/^(agguato|squaw)$/.test(ULT)) Snd.tocco('freccia', .8, .9 + Math.random() * .2); } Fx.hit(...mid(ev.p)); scoppio(ev.p, '−' + n); if (io) { $('game').classList.add('hurt'); setTimeout(() => $('game').classList.remove('hurt'), 700); } break; }
    case 'heal': Fx.heal(...mid(ev.p)); Snd.play('birra', .5); scoppio(ev.p, '+1', 1); timbro(ev.p, '+1 vita', 'ok', ev.p === v.me ? 'Recuperi 1 vita' : name + ' recupera 1 vita'); break;
    case 'miss': { const r = rigaNuova(v); Fx.dust(...mid(ev.p), 1.2); Snd.play('schivata', ULT === 'sparo' ? .5 : 1); if (ULT === 'sparo') Snd.tocco('rimbalzo', .65, .9 + Math.random() * .25); timbro(ev.p, 'Schivato!', 'ok', ev.p === v.me ? 'Schivi il colpo!' : r && r.length < 80 ? r : name + ' schiva il colpo') || pop(ev.p, 'Schivato!', '#fff'); break; }
    case 'boom': Fx.boom(...mid(ev.p)); Snd.play('esplosione'); shout('Boom!', '#c44700'); document.body.classList.add('quake'); setTimeout(() => document.body.classList.remove('quake'), 700); break;
    case 'gold': Fx.gold(...mid(ev.p)); Snd.play('pepita'); pop(ev.p, '+1 pepita', '#ffd23e'); break;
    case 'buy': Fx.gold(...mid(ev.p)); Snd.play('monete'); {
      const U = MODI[EQUIP[ev.k] && ev.k] && CARDS[ev.z], T = Number.isInteger(ev.to) && v.ps[ev.to];
      leggi(`<div class="evp">${Art.plain('eq_' + ev.k)}<div><p class="chi1">${Art.thumb(P.ch)}<b>${esc(name)} compra</b></p><h2>${EQUIP[ev.k].n}</h2><p>${EQUIP[ev.k].d}</p>${U && U.n || T ? `<p class="usa">${U && U.n ? `<span>La usa come</span><span class="cp">${Art.thumb(ev.z)}<b>${U.n}</b></span>` : ''}${T ? `<span>su</span><span class="cp">${Art.thumb(T.ch)}<b>${esc(T.name)}</b></span>` : ''}</p>` : ''}</div></div>`, v); break; }
    case 'junk': { const T = v.ps[ev.to]; Snd.play('monete'); leggi(`<div class="evp">${Art.plain('eq_' + ev.k)}<div><p class="chi1">${Art.thumb(P.ch)}<b>${esc(name)} fa scartare</b></p><h2>${EQUIP[ev.k].n}</h2><p class="usa"><span>a</span>${Art.thumb(T.ch)}<b>${esc(T.name)}</b></p></div></div>`, v); break; }
    case 'train': Fx.steam(); Snd.play('treno', .8); break; case 'car': Snd.play('treno', .5); fly(Art.card(ev.card), pos('mid'), mid(ev.p)); break;
    case 'jail': Fx.dust(...mid(ev.p), 1.4); Snd.play('prigione'); pop(ev.p, 'In prigione!', '#fff'); break; case 'note': pop(ev.p, ev.x, '#ffe9b0'); break;
    case 'cast': svela(v); break;
    case 'roles': Snd.play('carta'); shout('Ruoli rimescolati!'); if (v.ps[v.me].alive) setTimeout(() => shout(`Ora sei ${ROLES[v.ps[v.me].role].n}`), 1200); break;
    case 'feat': Snd.play('piano'); leggi(`<div class="evp"><img class="wide big1" src="img/f_${ev.k}.webp" alt=""><h2>${esc(name)}: Impresa!</h2><p>${FEATS[ev.k].d}</p></div>`, v); break;
    case 'legend': Fx.star(...mid(ev.p)); Snd.play('vittoria', .8); leggi(`<div class="evp">${Art.plain('L_' + P.ch)}<div><h2>Nuova Leggenda: ${esc(name)}</h2><p>${LEG[P.ch].d}</p></div></div>`, v); break;
    case 'event': Snd.play('evento'); leggi(`<div class="evp">${Art.plain('ev_' + ev.k)}<div><h2>${EVENTS[ev.k].n}</h2><p>${EVENTS[ev.k].d}</p></div></div>`, v); break;
    case 'show': poster(`<div class="evp"><div class="cards">${ev.cards.map(c => Art.card(c)).join('')}</div><h2>La mano di ${esc(name)}</h2></div>`, 2400, 'soft'); break;
    case 'back': Fx.ghost(...mid(ev.p)); Snd.play('fantasma'); shout(name + ' è tornato!', '#23424d'); break;
    case 'dead': chiudi(); Fx.death(...mid(ev.p)); if (ev.p === v.me) Snd.finale(false); else Snd.play('morte'); if (ev.p !== v.me) setTimeout(() => Snd.play('evento', .7), 500); poster(`<div class="wanted"><small>Eliminato</small><div class="pic">${Art.thumb((P.leg ? 'L_' : '') + P.ch)}<b>MORTO</b></div><h2>${esc(name)}</h2><p>${CHARS[P.ch].n}</p><span class="role ${P.role}">Era ${ROLES[P.role].n}</span></div>`, 2700, 'death'); break;
    case 'flip': { Snd.play('carta'); if (!SC || /turno/.test(SC.cls)) { const S = scena(ev.p, [], ev.why + ': ' + name, '', Art.card(ev.card)); dura(2300); setTimeout(() => { if (SC === S && V) { timbro(ev.p, ev.ok ? 'Va bene!' : 'Va male', ev.ok ? 'ok' : 'ko'); dura(1500); } }, 600 * ritmo()); break; } const d = document.createElement('div'); d.className = 'flip'; d.innerHTML = `<span>${esc(ev.why)}: ${esc(name)}</span>${Art.card(ev.card)}<span class="${ev.ok ? 'ok' : 'ko'}">${ev.ok ? 'Va bene!' : 'Va male'}</span>`; { const m = SC && SC.el.querySelector('.mez'); if (m) { const b = m.getBoundingClientRect(); d.style.left = b.left + b.width / 2 + 'px'; d.style.top = b.top + b.height / 2 + 'px'; } if (SC) dura(3000); } $('game').append(d); setTimeout(() => d.remove(), 1700 * ritmo()); break; }
    case 'over': setTimeout(() => { if (V === v) end(); }, 900);
  }
}
const names = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1];
function end() {
  const W = V.ps.filter(p => p.won), mine = V.ps[V.me].won, team1 = V.over[0] === 'p' ? 'Ultimo rimasto in piedi' : {legge:'Vince la legge', fuori:'Vincono i Fuorilegge', rinnegato:'Vince il Rinnegato', nessuno:'Non è rimasto nessuno'}[V.over]; Snd.finale(mine);
  poster(`${W.length ? Array.from({length:44}, (_, i) => `<i class="conf" style="left:${i * 37 % 100}%;animation-delay:${i * 83 % 1900}ms;--c:${['#ffd23e', '#e8a20c', '#fff3c4', '#d9361c'][i % 4]}"></i>`).join('') : ''}<div class="win"><h2>${W.length ? `${W.length > 1 ? 'Avete' : 'Hai'} spaccato, ${esc(names(W.map(p => p.name)))}!` : 'Pareggio di piombo!'}</h2><p>${team1}. ${mine ? 'Hai vinto!' : 'Stavolta hai perso.'}</p><div class="heroes">${W.map(p => `<div><div class="av">${Art.thumb((p.leg ? 'L_' : '') + p.ch)}</div><b>${esc(p.name)}</b><span class="role ${p.team || p.role}">${team(p)}</span></div>`).join('')}</div>${V.ps.length > W.length ? `<div class="losers">${V.ps.filter(p => !p.won).map(p => `<div><div class="av">${Art.thumb(p.ch)}</div><b>${esc(p.name)}</b><span class="role ${p.team || p.role}">${team(p)}</span></div>`).join('')}</div>` : ''}<div class="row">${V.guest ? '' : '<button class="btn go" id="again">Rivincita</button><button class="btn" id="crea">Crea partita</button>'}<button class="btn" id="tohome">Torna al menu</button></div>${V.guest ? '<p>Resta qui per la prossima: decide chi ha creato la stanza.</p>' : ''}</div>`, 0, 'final');
  const cr = $('crea'); if (cr) cr.onclick = () => via(() => { if (quit && quit.crea) quit.crea(); else { goHome(); menu('solo'); } });
  const a = $('again'); if (a) a.onclick = () => via(() => { $('poster').innerHTML = ''; if (quit) quit.again(); }); $('tohome').onclick = () => via(goHome);
}
// --- passaggi: due ante di legno si chiudono, dietro cambia la scena, si riaprono
let ante = 0;
async function sipario() {
  const S = $('ante'); if (S.classList.contains('chiuse')) return; const id = ++ante; S.classList.remove('apri'); S.classList.add('chiuse'); Snd.play('barile', .55); await wait(330); if (id !== ante) return;
  Fx.dust(innerWidth / 2, innerHeight * .3, 1.3); Fx.dust(innerWidth / 2, innerHeight * .75, 1.6); await wait(110); setTimeout(() => { if (id === ante) apri(); }, 1600);
}
function apri() { const S = $('ante'); if (!S.classList.contains('chiuse')) return false; ante++; S.classList.remove('chiuse'); S.classList.add('apri'); const id = ante; setTimeout(() => { if (id === ante) S.classList.remove('apri'); }, 900); return true; }
const via = async f => { await sipario(); f(); setTimeout(apri, 60); };
// una raffica riempie il pulsante di buchi
async function raffica(b) {
  const n = 11, W = b.offsetWidth, H = b.offsetHeight; b.classList.add('colpito');
  for (let i = 0; i < n; i++) { const x = W * (.07 + .86 * ((i * 7) % n) / (n - 1)) + (Math.random() - .5) * W * .04, y = H * (.24 + .5 * Math.random()), h = document.createElement('i'), r = b.getBoundingClientRect(); h.className = 'buco'; h.style.cssText = `left:${x}px;top:${y}px;--r:${Math.random() * 360 | 0}deg`; b.append(h); if (i % 2 === 0) Snd.play('spara', .5); Fx.legno(r.left + x, r.top + y);
    b.animate([{transform:`translate(${i % 2 ? 4 : -4}px,${i % 3 - 1}px) rotate(${i % 2 ? .7 : -.7}deg)`}, {transform:'none'}], 70); await wait(i < 3 ? 95 : 50); }
  await wait(150); const r = b.getBoundingClientRect(); Fx.schianto(r.left, r.top, r.width, r.height); Snd.play('colpito', .5); b.style.visibility = 'hidden'; await wait(120);
}
const nuovo = (q, r = $('menu')) => { const e = r.querySelector(q); if (e) { e.classList.add('fresco'); e.focus({preventScroll:true}); } };
// il menu di prima esce, poi entra quello nuovo
async function vai(k, b) {
  const M = $('menu'); if (M.classList.contains('via')) return; M.classList.add('via');
  if (b && b.classList.contains('go') && page === 'title') await raffica(b);
  { const l = [...M.children], P = l.length === 1 && l[0].classList.contains('panel'); l.forEach((e, i) => e.animate(P ? [{transform:'none', opacity:1}, {transform:'translateY(18px) scale(.93)', opacity:0}] : [{transform:'none', opacity:1}, {transform:'translateX(12px)', offset:.25}, {transform:`translateX(${i % 2 ? 60 : -60}vw) rotate(${i % 2 ? 5 : -5}deg)`, opacity:0}], {duration:P ? 150 : 230, delay:P ? 0 : i * 28, easing:'ease-in', fill:'forwards'})); await wait(P ? 140 : 210 + l.length * 28); }
  M.classList.remove('via'); menu(k); const r = $('logo').getBoundingClientRect(); if (r.width) Fx.dust(r.left + r.width / 2, r.bottom, .8);
}
// ogni pulsante risponde al tocco con una spinta e due scintille
document.addEventListener('pointerdown', e => { const b = e.target.closest && e.target.closest('button,.ck,.aim'); if (!b || b.disabled) return; if (!b.closest('.aim')) b.animate([{scale:1}, {scale:.94, offset:.35}, {scale:1.035, offset:.7}, {scale:1}], {duration:210, easing:'ease-out'}); Fx.spark(e.clientX, e.clientY, b.closest('.aim') ? 1.8 : 1); }, true);
// la carta scelta salta e brilla
const cartaSu = id => { const c = $('hand').querySelector(`[data-c="${id}"]`); if (!c) return; const su = c.classList.contains('sel'), r = c.getBoundingClientRect();
  c.animate(su ? [{scale:.95}, {scale:1.13, offset:.4}, {scale:.99, offset:.72}, {scale:1}] : [{scale:1.04}, {scale:.97, offset:.5}, {scale:1}], {duration:su ? 320 : 180, easing:'ease-out'}); if (su) { Fx.brilla(r.left, r.top, r.width, r.height); const i = document.createElement('i'); i.className = 'lampo'; c.append(i); setTimeout(() => i.remove(), 520); } };
setInterval(() => { if (!V || $('game').hidden || document.hidden || !sel.length) return; const c = $('hand').querySelector('.sel'); if (c) { const r = c.getBoundingClientRect(); Fx.brilla(r.left, r.top, r.width, r.height, 2); } }, 380);
const screen = s => { if (s !== 'lobby') via_(); if ($(s).hidden && !apri()) { const i = $('iris'); i.classList.remove('open'); void i.offsetWidth; i.classList.add('open'); } for (const x of ['home', 'lobby', 'game']) $(x).hidden = x !== s; if (s !== 'home') vetrina(); Snd.music(s === 'game' ? 'gioco' : 'menu'); };
let diretto = 0, stanza = null; // stanza in cui si sta: {code, mia}
function goHome(msg) { stanza = null; aperta = 0; diretto = 0; if (invite && Net.mode !== 'claude') { invite = ''; try { history.replaceState(null, '', location.pathname); } catch {} } if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); setTalk(null); const q = quit; quit = null; gen++; if (q) q.stop(); V = null; answer = null; sel = []; cur = null; modal(); $('poster').innerHTML = ''; store('partita', null); screen('home'); menu(typeof msg === 'string' ? 'err' : 'modes', msg); }
const myName = () => opt.name || 'Pistolero';

// --- una partita ospitata qui. seats:[{name,bot,net}], net = giocatore remoto
// o:{t: secondi per mossa (0 = libero), draft: ruoli scelti dalle carte coperte}
const chiave = n => '_' + n.toLowerCase(), ruoliAvuti = () => { const R = store('ruoli', undefined, localStorage); return R && typeof R === 'object' && !Array.isArray(R) ? R : {}; };
async function hostGame(seats, seed, log, again, exp, o = {}) {
  $('ruoli')?.remove(); $('emporio')?.remove(); const my = ++gen, solo = !seats.some(s => s.net), T_ = window.TEST && !TEST.tempo ? 0 : o.t ?? 10, LIM = [10, 15, 20, 30].includes(T_) ? T_ * 1000 : 0, draft = o.draft !== false && !(window.TEST && !TEST.ruoli), stopped = new Promise(() => {}); screen('game'); V = null; chiudi(); storia = []; $('poster').innerHTML = '';
  const me = seats.findIndex(s => !s.bot && !s.net), sp = () => (veloce = solo && opt.fast ? 1 : 0) ? .5 : 1, bot = () => !opt.fast || !solo ? g.ps[g.turn] && g.ps[g.turn].bot && !g.draft ? LENTO ? 2.15 : 1.5 : LENTO ? 1.3 : 1.1 : 1;
  const live = () => my === gen, out = (i, ev) => { const v = g.view(i); v.timed = LIM; if (i === me) show(v, ev); else { v.guest = true; const c = seats[i].net.conn; if (c && c.open) c.send({v, ev}); } };
  // chi ospita ricorda gli ultimi ruoli di ogni persona, per non ridare sempre lo stesso
  if (!log) { const R = ruoliAvuti(); for (const s of seats) if (!s.bot) s.prima = R[chiave(s.name)] || []; }
  const g = new Game(seats, seed, {
    view: ev => { if (ev && ev.t === 'cast') { const R = ruoliAvuti(); g.ps.forEach((p, i) => { if (!seats[i].bot) { const k = chiave(p.name), l = [p.role, ...R[k] || []].slice(0, 3); delete R[k]; R[k] = l; } }); store('ruoli', Object.fromEntries(Object.entries(R).slice(-40)), localStorage); } if (live()) seats.forEach((s, i) => { if (!s.bot) out(i, ev); }); },
    pause: async ms => { await wait(Math.max(ms * sp() * bot(), Math.min(4600, hold - Date.now()))); if (!live()) await stopped; },
    // tutti quelli collegati devono aver premuto Avanti
    look: (ms, n) => new Promise(res => { const ok = new Set(), T = setTimeout(end_, ms), I = setInterval(() => { if (!live()) end_(); chk(); }, 400); function end_() { clearTimeout(T); clearInterval(I); if (live()) { visto = null; seats.forEach(s => { if (s.net) s.net.saw = null; }); res(); } } const chk = () => { if (seats.every((s, i) => s.bot || ok.has(i) || s.net && !(s.net.conn && s.net.conn.open))) end_(); };
      seats.forEach((s, i) => { if (s.net) s.net.saw = x => { if (x === n) { ok.add(i); chk(); } }; }); visto = x => { if (x === n) { ok.add(me); chk(); } }; }),
    ask: async (p, r) => {
      const s = seats[p]; let a;
      if (s.bot) { if (r.type === 'play' && g.ev('bavaglio') && g.ps[p].hp > 1 && Math.random() < .13) dice(p, {emo:Math.random() * EMO.length | 0}); await wait(r.type === 'draft' ? 700 : (400 + Math.random() * 400) * sp() * (opt.fast && solo ? 1 : (r.type === 'play' ? 2 : 1.6) * (LENTO ? 1.6 : 1))); a = botAnswer(g, p, r); }
      else a = await new Promise(res => { let T; const fin = x => { clearInterval(T); if (s.net) s.net.got = null; res(x); };
        if (p === me) answer = fin; else s.net.got = (n, x) => { if (n === r.n) fin(x); };
        // scaduto il tempo: nel proprio turno si passa, se c'e' da rispondere sceglie il gioco. Da soli il tempo si ferma mentre leggi le regole o cambi finestra
        if (LIM || !solo) { let t0 = Date.now(), off = 0; T = setInterval(() => { off = s.net && !(s.net.conn && s.net.conn.open) ? off + .25 : 0; if (solo && (document.hidden || $('modal').querySelector('.xx'))) { t0 += 250; if (V) V.reqAt += 250; } const late = LIM && Date.now() - t0 > LIM + (s.net ? 1200 : 200);
          if (late || off > 5) { if (p === me) { answer = null; sel = []; cur = null; } if (late) g.note(g.ps[p], 'Tempo scaduto'); fin(late && r.type === 'play' && !r.must ? {end:1} : botAnswer(g, p, r)); } }, 250); } });
      if (!live()) await stopped;
      if (solo) setTimeout(() => live() && !g.winner && store('partita', {v:VERSIONE, seats, seed, exp, log:g.log, t:T_, draft}));
      return a;
    }
  }, log, exp, draft);
  // col Bavaglio chi parla paga: vale per tutti, anche per i bot che ogni tanto si lasciano scappare qualcosa
  const dice = (i, m) => { const o = {...m, p:i}; bubble(o); seats.forEach(s => { const c = s.net && s.net.conn; if (c && c.open) c.send({chat:o}); }); g.talk(i); };
  quit = {stop() {}, ...quit, again, resend:i => out(i), dice, muto:i => g.muto(i)};
  // contro i bot la chat resta sul tavolo: ogni tanto uno risponde con una emote
  if (solo) setTalk(m => { const c0 = clean(m); if (!c0) return; dice(me, c0); const l = seats.map((x, i) => i).filter(i => seats[i].bot && g.ps[i] && g.ps[i].alive); if (l.length && Math.random() < .7) setTimeout(() => live() && !g.ev('bavaglio') && dice(l[Math.random() * l.length | 0], {emo:Math.random() * EMO.length | 0}), 900 + Math.random() * 1200); });
  if (log && log.length) g.say('Partita ripresa.');
  await g.run(); store('partita', null);
}
const shuffled = a => a.map(x => [crypto.getRandomValues(new Uint32Array(1))[0], x]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
const withBots = (l, n) => { const free = shuffled(BOTS.filter(b => !l.some(s => s.name === b))); while (l.length < n) l.push({name:free.pop(), bot:true, lv:[0, 1, 2].includes(opt.lv) ? opt.lv : 1}); return shuffled(l); };
const seedNew = () => crypto.getRandomValues(new Uint32Array(1))[0] >>> 1;
function solo() { quit = null; setTalk(null); hostGame(withBots([{name:myName(), ch:mioPg()}], opt.n), seedNew(), null, solo, opt.exp.slice(), {t:opt.t}).catch(oops); }
function oops(e) { console.error(e); goHome('Qualcosa si è rotto e la partita si è interrotta. Riprova.'); }

// --- online: chi crea la stanza tiene la partita, gli altri ricevono solo ciò che possono vedere
const msg = t => { const e = $('msg'); if (e) e.textContent = t; }, WHY = {perm:'Chi ha condiviso il gioco ti ha dato solo la visione: puoi entrare in una stanza, non crearla.', noroom:'Il collegamento di Claude non risponde. Controlla di aver fatto l’accesso e che il gioco sia stato condiviso con te per nome.'}, why = (e, t) => msg(WHY[e && e.type] || t);
// chi c'è al tavolo: in 3 lo Sceriffo non esiste, e chi non lo sa pensa a un errore
const COMP = n => `<p class="comp">${n === 3 ? 'Ruoli in 3: un Vice, un Fuorilegge e un Rinnegato, senza Sceriffo' : `Ruoli in ${n}: 1 Sceriffo, ${[['vice', 'Vice', 'Vice'], ['fuori', 'Fuorilegge', 'Fuorilegge'], ['rinnegato', 'Rinnegato', 'Rinnegati']].map(([k, a, b]) => { const q = BangData.ROLESET[n].split(k).length - 1; return q ? q + ' ' + (q > 1 ? b : a) : ''; }).filter(Boolean).join(', ')}`}</p>`;
const POSTI = u => { const max = opt.exp.includes('dodge') ? 8 : 7; return Math.min(max, Math.max(3, u + (Number.isInteger(opt.b) ? opt.b : 3))); };
// la stanza: prima si invita, poi chi l'ha creata decide bot, espansioni e tempo; gli altri vedono le scelte mentre cambiano. c:{exp, lv, t}, di: ridisegna (solo per chi ospita)
// stanza pubblica: sta nell'elenco e chiunque entra finche' ci sono posti. Si sceglie ogni volta, cosi' nessuno la apre a tutti per sbaglio
let aperta = 0; const MAXP = () => opt.exp.includes('dodge') ? 8 : 7, CERCO = u => Math.max(2, u, Math.min(MAXP(), [2, 3, 4, 5, 6, 7, 8].includes(opt.p) ? opt.p : 5));
const CHI = () => SEG('pub', 'Chi può entrare', [[0, 'Su invito'], [1, 'Tutti']], aperta);
let passo = 1; // chi ospita: 1 invita, 2 sceglie la partita
function lobby(code, names, n, host, c, di) {
  const W = c.pg ? c.who || [] : null; PG = c;
  const H = $('lobby'), u = names.length; Lingua.names.clear(); names.forEach(x => Lingua.names.add(x)); if (H.hidden) { passo = 1; screen('lobby'); if (!diretto) broll(); diretto = 0; } const p = host ? passo : 0; H.className = 'p' + p; $('code').textContent = code; if (!host) $('llink').hidden = true;
  $('avanti').hidden = p !== 1; $('start').hidden = $('indietro').hidden = p !== 2; $('leave').hidden = p === 2; for (const [k, v] of [['avanti', 2], ['indietro', 1]]) $(k).onclick = () => { passo = v; Snd.play('carta', .6); di(); H.querySelector('.panel').scrollTop = 0; v === 2 ? nuovo('.seg .on', $('lset')) : $('avanti').focus({preventScroll:true}); };
  $('ltit').textContent = ['Stanza', c.pubbliche && aperta ? 'Stanza pubblica' : 'Invita gli amici', 'Scegli la partita'][p];
  $('lmsg').textContent = p === 2 ? `Stanza ${code}: gli amici possono ancora entrare.` : host ? (host === 'lan' ? 'Senza internet si gioca solo in casa: gli amici sulla tua stessa rete aprono il link qui sotto.' : Net.mode !== 'claude' ? c.pubbliche && aperta ? 'La stanza è nell’elenco: chiunque abbia il gioco vede il tuo nome e può entrare.' : 'Manda il link agli amici, oppure il codice.' : 'Dai questo codice agli amici.') + ' Tieni aperta questa pagina: se la chiudi la partita finisce.' : 'Sei dentro. Aspetta che chi ha creato la stanza dia il via.';
  const LI = (x, i) => `<li>${esc(x)}${nomePg(W, i)}${c.via && i ? `<button class="via" data-via="${i}" aria-label="Togli dalla stanza" title="Togli dalla stanza">✕</button>` : ''}</li>`, pubb = c.pubbliche && aperta;
  $('who').innerHTML = p === 1 ? names.map(LI).join('') + (pubb ? '<li class="bot libero"><i>Posto libero</i></li>'.repeat(Math.max(0, CERCO(u) - u)) : u < 8 ? '<li class="bot"><i>Aspetto gli amici…</i></li>' : '') : Array.from({length:n}, (_, i) => names[i] ? LI(names[i], i) : '<li class="bot"><i>Bot</i></li>').join(''); tap($('who'), '[data-via]', e => c.via(+e.dataset.via));
  const A = $('lpub'); A.hidden = p !== 1 || !c.pubbliche; if (!A.hidden) { A.innerHTML = `<div class="row">${CHI()}${aperta ? SEG('p', 'Quanti giocatori', [2, 3, 4, 5, 6, 7, 8].map(x => [x, x]), CERCO(u), x => x < u ? 'Siete già di più' : x > MAXP() ? 'Serve Dodge City' : '') : ''}</div>`; tap(A, '[data-pub]', e => { aperta = +e.dataset.pub; Snd.play('carta', .6); di(); nuovo('[data-pub].on', $('lpub')); }); tap(A, '[data-p]', e => { opt.p = +e.dataset.p; save(); Snd.play('carta', .6); di(); nuovo('[data-p].on', $('lpub')); }); }
  $('lpg').hidden = !W; $('lpg').innerHTML = W ? BPG(W[c.io]) : ''; tap($('lpg'), '[data-io]', () => scegliPg()); if ($('modal').querySelector('.pgs')) W ? segnaPg() : modal();
  const L = $('lset'), top = L.scrollTop;
  if (host) { L.innerHTML = `<h3>${n} giocatori al tavolo</h3><div class="row">${SEG('b', 'Quanti bot', [0, 1, 2, 3, 4, 5, 6, 7].map(b => [b, b]), n - u, b => u + b < 3 ? 'Si gioca almeno in 3' : u + b > 8 ? 'Al massimo 8 al tavolo' : u + b > 7 && !opt.exp.includes('dodge') ? 'Serve Dodge City' : '')}${FORZA()}${TIMER()}${SCELTA()}</div>${COMP(n)}${ESPANSIONI()}`; scelte(L, di); if (u > 7) L.querySelectorAll('[data-e="dodge"],[data-all]').forEach(e => { e.disabled = true; }); }
  else L.innerHTML = `<h3>Come si gioca</h3><p class="come">${c.max ? `<span>Stanza pubblica: ${u} su ${c.max}</span>` : ''}<span>${n - u === 1 ? '1 bot' : n - u + ' bot'}</span>${c.lv !== undefined && n > u ? `<span>${LIV[c.lv]}</span>` : ''}${c.t !== undefined ? `<span>${c.t ? c.t + ' secondi per mossa' : 'Senza limite di tempo'}</span>` : ''}</p><h3>Espansioni</h3>${c.exp.length ? `<div class="exps">${c.exp.map(k => `<div><b>${EXP[k].n}</b>${EXI(k)}</div>`).join('')}</div>` : '<p>Gioco base, senza espansioni</p>'}<p><button class="link" data-cos>Cosa cambiano?</button></p>`, scelte(L, () => {});
  L.scrollTop = top; L.classList.add('still'); fit();
}
// --- stacco tra il menu e la stanza: primi piani sul logo, uno sparo per lettera, poi si attraversa il fumo
let film = 0; const via_ = () => { film++; const E = $('broll'); if (E) E.remove(); document.body.classList.remove('film'); };
async function broll() {
  via_(); if (window.TEST && !TEST.broll) return; const id = film, W = innerWidth, H = innerHeight, E = document.createElement('div'), lw = Math.min(W * .7, H * 1.25), lh = lw * 1090 / 2000, ox = (W - lw) / 2, oy = (H - lh) / 2;
  E.id = 'broll'; E.innerHTML = `<div class="bg"></div><div class="cam"><div class="bl" style="left:${ox}px;top:${oy}px;width:${lw}px;height:${lh}px"></div></div><i></i><i></i><b></b>`; const B = E.querySelector('.bl'), cam = E.querySelector('.cam'), bg = E.querySelector('.bg'), fl = E.querySelector('b');
  letters.forEach(l => { const x = l.cloneNode(); x.className = 'l'; B.append(x); }); document.body.append(E); document.body.classList.add('film'); const L = [...B.children]; E.onpointerdown = () => { if (id === film) fine(140); };
  const ok = () => id === film && E.isConnected, C = i => [ox + L[i].offsetLeft + L[i].offsetWidth / 2, oy + L[i].offsetTop + L[i].offsetHeight / 2];
  // inquadratura: punto al centro, ingrandimento, inclinazione; durante la ripresa la camera scivola un po'
  const shot = (x, y, s, r, dx, ms) => { const at = (k, d) => `translate(${W / 2}px,${H / 2}px) rotate(${r}deg) scale(${s * k}) translate(${-x + d}px,${-y}px)`; cam.animate([{transform:at(1, -dx)}, {transform:at(1.1, dx)}], {duration:ms, fill:'forwards', easing:'linear'}); const p = 1.15 + s * .13; bg.style.filter = s > 1.5 ? 'blur(5px) brightness(.62)' : 'brightness(.8)'; bg.animate([{transform:`scale(${p}) translate(${(W / 2 - x) * .16 - dx}px,${(H / 2 - y) * .16}px) rotate(${r * .5}deg)`}, {transform:`scale(${p * 1.03}) translate(${(W / 2 - x) * .16 + dx}px,${(H / 2 - y) * .16}px) rotate(${r * .5}deg)`}], {duration:ms, fill:'forwards'}); };
  const hit = (i, big) => { const l = L[i], h = document.createElement('u'), r = l.getBoundingClientRect(); h.style.left = l.offsetLeft + l.offsetWidth / 2 + 'px'; h.style.top = l.offsetTop + l.offsetHeight * .45 + 'px'; B.append(h); l.classList.add('su'); Snd.play('spara', .85); Fx.impact(r.left + r.width / 2, r.top + r.height * .45); fl.animate([{opacity:.32}, {opacity:0}], 150); E.animate([{translate:'0 0'}, {translate:`${i % 2 ? 12 : -12}px 7px`}, {translate:'-4px -3px'}, {translate:'0 0'}], 190); };
  const fine = ms => { if (!ok()) return; film++; E.style.pointerEvents = 'none'; Fx.via(); const P = document.querySelector('#lobby .panel'); E.animate([{opacity:1, scale:1}, {opacity:0, scale:1.5}], {duration:ms, easing:'ease-in', fill:'forwards'}).onfinish = () => { E.remove(); if (!$('broll')) document.body.classList.remove('film'); }; if (P) P.animate([{transform:'scale(.9)'}, {transform:'scale(1.02)', offset:.7}, {transform:'none'}], {duration:ms + 220, easing:'ease-out'}); };
  E.animate([{opacity:0}, {opacity:1}], 90); Snd.play('arma', .7);
  for (const [i, s, r, d, a, b] of [[0, 3.3, -7, 14, 430, 330], [2, 3.7, 8, -14, 210, 270], [4, 3.1, -5, 12, 190, 270]]) { const [x, y] = C(i); shot(x, y, s, r, d, a + b + 60); await wait(a); if (!ok()) return; hit(i); await wait(b); if (!ok()) return; }
  shot(W / 2, H / 2, 1, 0, 0, 1700); await wait(180); if (!ok()) return; hit(1, 1); await wait(140); if (!ok()) return; hit(3, 1); await wait(260); if (!ok()) return;
  Snd.play('esplosione', .9); Fx.boom(W / 2, H / 2); Fx.dust(W / 2, H * .62, 2.4); fl.animate([{opacity:.6}, {opacity:0}], 320); B.animate([{transform:'scale(1.3)'}, {transform:'scale(.95)', offset:.55}, {transform:'none'}], {duration:420, easing:'ease-out'}); await wait(760); if (ok()) fine(380);
}
// --- chat ed emote: passano da chi ospita, non si salvano e spariscono dopo 10 secondi
const EMO = ['🤠', '😂', '😡', '😱', '😭', '👏', '🍺', '🤫'], CHAT_MS = 10000; let talk = null, chatT = 0;
const clean = m => m && Number.isInteger(m.emo) && EMO[m.emo] ? {emo:m.emo} : m && typeof m.say === 'string' && m.say.replace(/[\p{C}\s]+/gu, ' ').trim() ? {say:m.say.replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 80)} : null;
function setTalk(f) { talk = f; $('chat').hidden = !f; $('chat').classList.remove('open'); $('bubbles').innerHTML = ''; }
function bubble(m) {
  const o = clean(m); if (!o || !Number.isInteger(m.p) || $('home').hidden === false) return; const at = $('game').hidden ? $('who').children[m.p] : document.querySelector(`.seat[data-p="${m.p}"]`); if (!at) return;
  // chi scrive piu' volte di fila non cancella il messaggio di prima: gli ultimi 3 restano uno sotto l'altro, ognuno per i suoi 10 secondi
  const L = $('bubbles'), b = at.getBoundingClientRect(), up = b.top > innerHeight * .55, emo = 'emo' in o; let d = L.querySelector(`[data-b="${m.p}"]`); if (d && (emo || d.classList.contains('emo'))) { d.remove(); d = null; }
  if (!d) { d = document.createElement('div'); d.dataset.b = m.p; d.className = 'bub' + (up ? ' up' : '') + (emo ? ' emo' : ''); L.append(d); }
  const r = document.createElement('p'); r.textContent = emo ? EMO[o.emo] : o.say; d.append(r); while (d.children.length > 3) d.firstChild.remove();
  const put = () => { const w = d.offsetWidth, x = Math.max(8, Math.min(innerWidth - w - 8, b.left + b.width / 2 - w / 2)); d.style.left = x + 'px'; d.style.top = Math.max(6, up ? b.top - d.offsetHeight - 8 : b.top + Math.min(b.height, 74) + 4) + 'px'; d.style.setProperty('--tip', b.left + b.width / 2 - x + 'px'); }; put(); Snd.play('carta', .5);
  setTimeout(() => { r.remove(); if (d.children.length) put(); else d.remove(); }, CHAT_MS);
}
const zitto = () => V && !V.over && V.wws === 'bavaglio' && $('home').hidden && V.ps[V.me].alive;
function sendTalk(m) { if (!talk || Date.now() - chatT < 700) return false; if (zitto() && V.ps[V.me].hp < 2) { pop(V.me, 'Hai il bavaglio!', '#ffb19c'); return false; } chatT = Date.now(); talk(m); return true; }
$('emos').innerHTML = EMO.map((e, i) => `<button type="button" data-i="${i}" aria-label="Emote ${e}">${e}</button>`).join(''); tap($('emos'), '[data-i]', e => { if (sendTalk({emo:+e.dataset.i})) $('chat').classList.remove('open'); });
$('bchat').onclick = () => { if ($('chat').classList.toggle('open') && matchMedia('(hover:hover)').matches) $('chatin').focus(); };
$('chatf').onsubmit = e => { e.preventDefault(); const i = $('chatin'), m = clean({say:i.value}); if (m && sendTalk(m)) i.value = ''; };
// via tutto quello che resta sul tavolo di una partita finita
function sgombra() { chiudi(); V = null; answer = null; sel = []; cur = null; modal(); hide(); $('poster').innerHTML = ''; $('ruoli')?.remove(); $('emporio')?.remove(); $('bubbles').innerHTML = ''; }
async function host() {
  const code = Array.from({length:5}, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[crypto.getRandomValues(new Uint32Array(1))[0] % 24]).join(''), name = myName(), guests = []; msg('Apro la stanza…'); let my = ++gen;
  let peer; try { peer = await Net.host(code); } catch (e) { return why(e, 'Non riesco ad aprire la stanza. Controlla la connessione e riprova.'); }
  if (my !== gen) return peer.stop();
  stanza = {code, mia:1}; let seats = null; const stop = () => peer.stop();
  // i personaggi scelti, nell'ordine della lista: uno solo per persona e solo fra quelli delle espansioni in gioco
  const scelti = () => { const P = opt.pg ? POOL(opt.exp) : [], W = []; for (const k of [opt.io, ...guests.map(g => g.pg)]) W.push(P.includes(k) && !W.includes(k) ? k : ''); return W; };
  // l'elenco pubblico: la scheda segue le scelte e sparisce quando si comincia
  const pubb = () => !!peer.pub && !!aperta, cap = () => pubb() ? CERCO(guests.length + 1) : MAXP(), esponi = () => peer.pub && peer.pub(pubb() && !seats ? {nome:name, u:guests.length + 1, max:cap(), b:Math.max(0, posti() - guests.length - 1), exp:opt.exp, lv:opt.lv, t:opt.t | 0, pg:opt.pg ? 1 : 0} : null);
  const fuori = new Set(), caccia = i => { const g = guests[i - 1]; if (!g || seats) return; modal(`<h2>Togli dalla stanza?</h2><p data-raw>${esc(g.name)}</p><p>Non potrà rientrare in questa stanza.</p><div class="row"><button class="btn go" id="yes">Togli</button><button class="btn" data-x>Annulla</button></div>`); $('modal').querySelector('[data-x]').onclick = () => modal(); $('yes').onclick = () => { modal(); const k = guests.indexOf(g); if (k < 0 || seats) return; fuori.add(g.token); guests.splice(k, 1); if (g.conn.open) { g.conn.send({no:'Chi ha creato la stanza ti ha tolto.'}); setTimeout(() => g.conn.close(), 400); } list(); }; };
  const posti = () => POSTI(guests.length + 1), list = q => { if (seats || my !== gen) return; const names = [name, ...guests.map(g => g.name)], n = posti(), exp = opt.exp.slice(), pg = opt.pg ? 1 : 0, who = scelti(); lobby(code, names, n, peer.lan ? 'lan' : true, {exp, pg, who, io:0, pubbliche:!!peer.pub, via:caccia, prendi:k => { if (k && scelti().indexOf(k) > 0) return; opt.io = k; save(); list('[data-pg].on'); }}, list); esponi(); if (q) nuovo(q, $('lset')); guests.forEach((g, i) => g.conn.open && g.conn.send({lobby:names, code, n, exp, lv:opt.lv, t:opt.t, pg, who, io:i + 1, ...pubb() ? {max:CERCO(names.length)} : {}})); };
  const link = d => { if (my !== gen || !d) return; const L = $('llink'); L.hidden = false; L.innerHTML = d.link ? `<input readonly aria-label="Link per gli amici" value="${esc(d.link)}"><button class="btn blue">Copia il link</button>` : `<p>${d.link === null ? 'Questo PC non è collegato a nessuna rete: collegalo al Wi-Fi e crea di nuovo la stanza.' : 'Preparo il link per gli amici…'}</p>`; const B = L.querySelector('button'); if (B) B.onclick = () => { L.querySelector('input').select(); (navigator.clipboard ? navigator.clipboard.writeText(d.link) : Promise.reject()).then(() => { B.textContent = 'Copiato'; }, () => { document.execCommand('copy'); B.textContent = 'Copiato'; }); }; };
  // i posti a tavola sono mescolati: prima dell'inizio vale l'ordine della lista
  const spread = (who, m) => { const o = clean(m), p = seats ? seats.findIndex(s => who ? s.net === who : !s.net && !s.bot) : who ? guests.indexOf(who) + 1 : 0; if (!o || p < 0) return; if (seats && quit && quit.dice) { if (!quit.muto(p)) quit.dice(p, o); return; } o.p = p; bubble(o); guests.forEach(g => g.conn.open && g.conn.send({chat:o})); };
  peer.on('link', link);
  peer.on('connection', c => { let me = null;
    c.on('data', m => { if (!m || typeof m !== 'object') return;
      if (m.join && !me && typeof m.token === 'string') {
        if (fuori.has(m.token.slice(0, 80))) return c.send({no:'Chi ha creato la stanza ti ha tolto.'}); me = guests.find(g => g.token === m.token.slice(0, 80));
        if (me) { me.conn = c; }
        else if (seats || guests.length + 1 >= cap()) return c.send({no:seats ? 'La partita è già cominciata.' : 'La stanza è piena.'});
        else guests.push(me = {name:String(m.join).replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 15) || 'Ospite', token:m.token.slice(0, 80), conn:c}), Snd.play('saloon', .5);
        if (seats) { const i = seats.findIndex(s => s.net === me); if (i >= 0) quit.resend(i); } else list();
      } else if (me && 'pg' in m) { if (!seats && typeof m.pg === 'string' && opt.pg && (!m.pg || POOL(opt.exp).includes(m.pg) && !scelti().includes(m.pg))) me.pg = m.pg; if (!seats) list(); } else if (me && 'saw' in m) { if (me.saw) me.saw(m.saw); } else if (me && 'a' in m) { if (me.got) me.got(m.n, m.a); } else if (me && ('say' in m || 'emo' in m)) { if (Date.now() - (me.said || 0) > 500) { me.said = Date.now(); spread(me, m); } } });
    c.on('close', () => { const k = guests.indexOf(me); if (!seats && k >= 0 && me.conn === c) { guests.splice(k, 1); list(); } }); });
  // finita la partita si torna a scegliere come giocare: la stanza e gli amici restano
  const crea = () => { my = ++gen; seats = null; quit = {stop}; for (const g of guests.slice()) { g.got = g.saw = null; if (!(g.conn && g.conn.open)) guests.splice(guests.indexOf(g), 1); } sgombra(); passo = 2; screen('lobby'); list(); };
  const go = () => { const W = scelti(); seats = withBots([{name, ch:W[0]}, ...guests.map((g, i) => ({name:g.name, net:g, ch:W[i + 1]}))], posti()); quit = {stop, crea}; esponi(); hostGame(seats, seedNew(), null, go, opt.exp.slice(), {t:opt.t}).catch(oops); };
  quit = {stop}; $('start').onclick = go; msg(''); list(); setTalk(m => spread(null, m)); if (Net.mode !== 'claude') link(peer.link || {});
}
// chi entra non si fida di chi ospita: dai testi che arrivano spariscono i caratteri con cui si costruisce una pagina
const safe = (x, k = 0) => typeof x === 'string' ? x.slice(0, 600).replace(/[<>"`]/g, c => ({'<':'‹', '>':'›', '"':'”', '`':'’'})[c]) : Array.isArray(x) ? k > 9 ? [] : x.slice(0, 400).map(y => safe(y, k + 1)) : x && typeof x === 'object' ? k > 9 ? null : Object.fromEntries(Object.entries(x).slice(0, 200).map(([a, y]) => [safe(a), safe(y, k + 1)])) : x;
const rnd = n => [...crypto.getRandomValues(new Uint8Array(n))].map(x => x.toString(16).padStart(2, '0')).join('');
async function join() {
  const code = daLink($('codein').value) || $('codein').value.trim().toUpperCase(); if (code.length !== 5) return msg('Il codice ha 5 lettere.');
  const name = myName(), token = store('token') || rnd(16); store('token', token); msg('Entro nella stanza…'); const my = ++gen;
  let peer, line, tries = 0, inn = false; try { peer = await Net.join(code); } catch (e) { return why(e, 'Connessione non riuscita. Riprova.'); }
  if (my !== gen) return peer.stop();
  quit = {stop:() => peer.stop()}; stanza = {code};
  const lost = () => { if (my !== gen) return; if (++tries > (inn && peer.patient ? 45 : 6)) goHome(inn ? 'La stanza è stata chiusa.' : 'Stanza non trovata: controlla il codice.'); else setTimeout(connect, 1500); };
  function connect() { if (my !== gen) return; const c = line = peer.connect(); let done = 0; const fail = () => { if (!done++) lost(); };
    c.on('open', () => { tries = 0; c.send({join:name, token}); });
    c.on('data', m => { m = safe(m); if (my !== gen || !m || typeof m !== 'object') return; if (m.chat) return bubble(m.chat); if (!inn) setTalk(x => line.send(x)); inn = true; if (m.no) return goHome(String(m.no)); if (Array.isArray(m.lobby)) { if (!$('game').hidden) { sgombra(); screen('lobby'); } return lobby(code, m.lobby.filter(x => typeof x === 'string').slice(0, 8), Math.min(8, Math.max(1, m.n | 0)), false, {exp:Array.isArray(m.exp) ? m.exp.filter(k => Object.hasOwn(EXP, k)) : [], lv:[0, 1, 2].includes(m.lv) ? m.lv : undefined, t:TEMPI.includes(m.t) ? m.t : undefined, max:Number.isInteger(m.max) && m.max > 1 && m.max < 9 ? m.max : 0, pg:m.pg === 1 && Array.isArray(m.who) ? 1 : 0, who:Array.isArray(m.who) ? m.who.slice(0, 8).map(k => typeof k === 'string' && Object.hasOwn(CHARS, k) ? k : '') : [], io:m.io | 0, prendi:k => line.send({pg:k})}); }
      if (m.v) { visto = n => c.send({saw:n}); if ($('game').hidden) { if ($('modal').querySelector('.pgs')) modal(); screen('game'); } if (V && V.over && !m.v.over) { modal(); $('poster').innerHTML = ''; } if (m.v.req) { const n = m.v.req.n; answer = a => c.send({a, n}); } show(m.v, m.ev); } });
    c.on('close', fail); c.on('error', () => { if (!inn) tries = 9; fail(); }); }
  connect();
}

// --- avviso: la prima volta su ogni dispositivo, poi sempre leggibile in fondo al menu
const AVVISO = () => `<div class="avv">${LANG}<h2>Prima di giocare</h2>
<p>È un progetto amatoriale e gratuito, fatto per giocare tra amici: niente pubblicità, niente acquisti. <b>Non è un prodotto ufficiale</b> e non è gestito da dV Giochi.</p>
<h3>Diritti</h3><p>BANG! è un gioco di Emiliano Sciarra. Nome, marchio, carte e illustrazioni sono di dV Giochi e dei rispettivi autori. Anche musiche, suoni e modelli 3D restano dei loro autori: i modelli sono elencati in “Regole e carte”.</p>
<h3>Contenuti</h3><p>Ci sono armi, alcol e umorismo grossolano, in stile fumetto. Sotto i 14 anni gioca insieme a un adulto. <b>Lampi e luci intermittenti:</b> se soffri di epilessia fotosensibile, evita di giocare.</p>
<h3>I tuoi dati</h3><p>Niente registrazione, niente pubblicità, niente statistiche. Sul sito un solo cookie ricorda che hai messo la password. Nome, opzioni e partita in corso restano sul tuo dispositivo. ${Net.mode === 'claude' ? 'Online, nome, mosse e chat passano cifrati dal cloud di Claude fino a chi ospita la stanza.' : 'Online, nome, mosse e chat passano da Cloudflare, che per farlo vede il tuo indirizzo IP, e arrivano a chi ospita la stanza: il gioco non li salva.'}${Net.mode === 'exe' ? ' All’avvio il programma scarica gli aggiornamenti da GitHub, che vede il tuo indirizzo IP.' : ''} Gli altri vedono il nome che scrivi: usa un soprannome e non scrivere dati personali. Se apri una stanza pubblica, il nome si vede nell’elenco finché aspetti i giocatori.</p>
<h3>Garanzie</h3><p>Il gioco è fornito così com’è, senza garanzie, nei limiti previsti dalla legge.</p>
<h3>Chat</h3><p><b>La chat non è moderata.</b> Nessuno controlla i messaggi: di quello che si scrive risponde chi lo scrive. Dai il codice della stanza solo a chi conosci: nelle stanze pubbliche può entrare chiunque abbia il gioco.</p>
<div class="row"><button class="btn go" data-ok>Ho capito</button></div></div>`;
const avviso = () => new Promise(ok => { modal(AVVISO()); const b = $('modal').querySelector('[data-ok]'); b.focus({preventScroll:true}); b.onclick = () => { store('avviso', 1, localStorage); modal(); ok(); }; });
// --- menu
const LANG = '<div class="lang" data-raw role="group" aria-label="Lingua / Language"><button data-lang="it">Italiano</button><button data-lang="en">English</button></div>';
addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-lang]'); if (b) { Snd.play('carta', .5); Lingua.set(b.dataset.lang); } }); addEventListener('lingua', () => { if (V && !$('game').hidden) draw(); });
const options = () => `<div class="sl"><span>Lingua</span>${LANG}</div><label class="sl">Musica<input type="range" id="vm" min="0" max="1" step="0.050" value="${Snd.vol.m}" style="--v:${Snd.vol.m * 100}%"></label><label class="sl">Effetti<input type="range" id="vs" min="0" max="1" step="0.050" value="${Snd.vol.s}" style="--v:${Snd.vol.s * 100}%"></label><label class="ck"><input type="checkbox" id="fast" ${opt.fast ? 'checked' : ''}><span>Partite veloci contro i bot</span></label><small>Versione ${VERSIONE}</small>`;
addEventListener('input', e => { if (e.target.type === 'range') e.target.style.setProperty('--v', e.target.value * 100 + '%'); });
const bindOpt = () => { $('vm').oninput = e => Snd.set('m', +e.target.value); $('vs').onchange = e => { Snd.set('s', +e.target.value); Snd.play('spara'); }; $('fast').onchange = e => { opt.fast = +e.target.checked; save(); }; };
// --- personaggi: a caso, oppure ognuno sceglie il suo prima di cominciare. PG: com'e' la stanza adesso {pg, who, io, prendi}
let PG = null; const POOL = X => Object.keys(CHARS).filter(k => X.includes('legends') ? !CHARS[k].x : !CHARS[k].x || X.includes(CHARS[k].x)), mioPg = () => opt.pg && POOL(opt.exp).includes(opt.io) ? opt.io : '';
const nomePg = (W, i) => W ? `<small>${W[i] ? CHARS[W[i]].n : 'A caso'}</small>` : '', SCELTA = () => SEG('pg', 'Personaggi', [[0, 'A caso'], [1, 'A scelta']], opt.pg ? 1 : 0);
const BPG = k => `<button class="btn pgb" data-io>${k ? Art.thumb(k) : '<i>?</i>'}<span><small>Il tuo personaggio</small><b>${k ? CHARS[k].n : 'A caso'}</b></span><u>${k ? 'Cambia' : 'Scegli'}</u></button>`;
const segnaPg = () => $('modal').querySelectorAll('.pgs [data-k]').forEach(e => { const k = e.dataset.k, i = PG && PG.who ? PG.who.indexOf(k) : -1, preso = k && i >= 0 && i !== PG.io; e.classList.toggle('preso', !!preso); e.setAttribute('aria-disabled', !!preso); });
function scegliPg(di) { // di: si gioca da soli, basta ridisegnare il menu
  if (di) PG = null; const X = PG ? PG.exp : opt.exp, ora = di ? mioPg() : PG.who[PG.io] || '', L = POOL(X), G = {}; for (const k of L) (G[CHARS[k].x || ''] ??= []).push(k);
  modal(`<div class="pgs"><h2>Scegli il tuo personaggio</h2><div class="row"><button class="btn ${ora ? '' : 'go'}" data-k="">A caso</button></div>${Object.entries(G).map(([x, l]) => `${x ? `<h3>${EXP[x].n}</h3>` : ''}<div class="cards">${l.map(k => `<div class="pk ${k === ora ? 'mio' : ''}" data-k="${k}" role="button" tabindex="0">${Art.plain(X.includes('legends') ? 'L_' + k : k)}<p><b>${CHARS[k].n}</b> <span>${CHARS[k].d}</span></p></div>`).join('')}</div>`).join('')}</div>`, 1);
  segnaPg(); tap($('modal'), '[data-k]', e => { if (e.classList.contains('preso')) return; Snd.play('carta'); const k = e.dataset.k; modal(); if (di) { opt.io = k; save(); di('[data-io]'); } else if (PG) PG.prendi(k); });
}
// --- impostazioni della partita: le stesse per chi gioca da solo e per la stanza
const SEG = (k, t, l, on, no = () => '') => `<div class="lab">${t}<div class="seg">${l.map(([v, x]) => `<button data-${k}="${v}" class="${v === on ? 'on' : ''}" ${no(v) ? `disabled title="${no(v)}"` : ''}>${x}</button>`).join('')}</div></div>`;
const LIV = ['Facile', 'Normale', 'Difficile'], FORZA = () => SEG('l', 'Forza dei bot', LIV.map((t, i) => [i, t]), opt.lv), TEMPI = [0, 10, 15, 20, 30], TIMER = () => SEG('t', 'Secondi per mossa', TEMPI.map(v => [v, v || 'No']), opt.t);
const ESPANSIONI = () => { const X = opt.exp; return `<div class="hd"><h3>Espansioni</h3><button class="link" data-cos>Cosa cambiano?</button><button class="link" data-all>${X.length ? 'Solo gioco base' : 'Scegli tutte'}</button></div>
  <div class="exps">${Object.keys(EXP).map(k => `<button data-e="${k}" class="${X.includes(k) ? 'on' : ''}" aria-pressed="${X.includes(k)}"><b>${EXP[k].n}</b>${EXI(k)}<small>${EXP[k].d}</small></button>`).join('')}</div>${X.length > 5 ? '<p>Con tante espansioni insieme il tavolo si riempie: consiglio 2 o 3 alla volta.</p>' : ''}`; };
// di(q): ridisegna e fa risaltare la scelta appena fatta
function scelte(root, di) {
  for (const [a, k] of [['n', 'n'], ['l', 'lv'], ['t', 't'], ['b', 'b'], ['pg', 'pg']]) tap(root, `[data-${a}]`, e => { opt[k] = +e.dataset[a]; save(); di(`[data-${a}="${opt[k]}"]`); });
  tap(root, '[data-e]', e => { const k = e.dataset.e; opt.exp = opt.exp.includes(k) ? opt.exp.filter(x => x !== k) : [...opt.exp, k]; save(); Snd.play('carta'); di(`[data-e="${k}"]`); });
  if (root === $('menu')) tap(root, '[data-io]', () => scegliPg(di)); tap(root, '[data-cos]', () => modal(RULES(1), 1)); tap(root, '[data-all]', () => { opt.exp = opt.exp.length ? [] : Object.keys(EXP); save(); di('[data-all]'); });
}
function setup() {
  const max = opt.exp.includes('dodge') ? 8 : 7; opt.n = Math.min(opt.n, max);
  return `<div class="panel setup"><h2>Giocatore singolo</h2><div class="row"><label class="lab">Il tuo nome<input id="name" maxlength="15" autocomplete="nickname" placeholder="Pistolero" value="${esc(opt.name)}"></label>
  ${SEG('n', 'Giocatori al tavolo', [3, 4, 5, 6, 7, 8].map(n => [n, n]), opt.n, n => n > max ? 'Serve Dodge City' : '')}${FORZA()}${TIMER()}</div>
  <div class="row pgr">${SCELTA()}${opt.pg ? BPG(mioPg()) : ''}${COMP(opt.n)}</div>
  ${ESPANSIONI()}<p id="msg" role="status"></p><div class="row"><button class="btn go" data-go>Inizia la partita</button><button class="btn" data-m="modes">Indietro</button></div></div>`;
}
const daLink = t => (/^\s*(?:\S*#)?([A-Za-z]{5})\s*$/.exec(t) || [])[1]?.toUpperCase() || ''; // dal link d'invito, o dal codice
let invite = Net.mode !== 'claude' && /^#[A-Za-z]{5}$/.test(location.hash) ? location.hash.slice(1).toUpperCase() : '', page = '';
// "Metti sul desktop": dentro Claude installa il gioco come app
async function deskBtn() {
  const E = window.BANG_EXE, show = (t, f) => { const b = $('desk'); if (!b) return; b.hidden = false; b.disabled = false; b.textContent = t; b.onclick = () => { Snd.play('arma', .5); f(b); }; };
  if (E) return; // nel programma il collegamento lo crea l'installazione
  const d = await Net.desk; if (!d || !d.install) return; const st = await d.install.state().catch(() => ''); if (st === 'available') show('Metti sul desktop', () => d.install.request().then(x => { if (x === 'installed' && $('desk')) $('desk').hidden = true; }, () => {}));
}
async function installer() { const d = await Net.desk, b = $('inst'); if (!d || !d.install || !b) return; const st = await d.install.state().catch(() => ''); if (!$('inst') || !(st === 'available' || st === 'installed' && d.install.open)) return; const B = $('inst'); B.hidden = false; B.textContent = st === 'available' ? 'Installa sul PC' : 'Apri il programma'; B.onclick = () => d.install[st === 'available' ? 'request' : 'open']().then(installer, () => {}); }
// l'elenco delle stanze pubbliche si aggiorna da solo finche' si guarda questo menu
let VE = null, vista; function vetrina() {
  const su = page === 'multi' && !$('home').hidden && Net.pubbliche; if (!su) { if (VE) VE.stop(); VE = null; vista = undefined; return; }
  if (!VE) VE = Net.stanze(l => { if (page !== 'multi' || $('home').hidden) return vetrina(); vista = l && safe(l).filter(x => x && /^[A-Z]{5}$/.test(x.code) && typeof x.nome === 'string' && x.u > 0 && x.max > 1).slice(0, 60); mostraStanze(); }); mostraStanze();
}
function mostraStanze() {
  const E = $('stanze'); if (!E) return; const f = document.activeElement && E.contains(document.activeElement) ? document.activeElement.dataset.entra : '';
  E.innerHTML = vista === undefined ? '<p>Cerco le stanze…</p>' : !vista ? '<p>L’elenco non risponde. Riprovo da solo tra poco.</p>' : !vista.length ? '<p>Nessuna stanza pubblica adesso. Creane una con “Tutti”: gli altri la vedono qui.</p>' :
    vista.map(x => { const X = (Array.isArray(x.exp) ? x.exp : []).filter(k => Object.hasOwn(EXP, k)), piena = x.u >= x.max; return `<div class="rm ${piena ? 'piena' : ''}"><b data-raw>${esc(x.nome)}</b><span class="nu"><strong>${x.u | 0}/${x.max | 0}</strong> giocatori</span><span class="cn"><span>${x.b ? (x.b === 1 ? '1 bot' : (x.b | 0) + ' bot') : 'Senza bot'}</span><span>${TEMPI.includes(x.t) && x.t ? x.t + ' secondi per mossa' : 'Senza limite di tempo'}</span><span class="ex">${X.length ? X.map(k => `<i title="${EXP[k].n}">${EXI(k)}</i>`).join('') : 'Gioco base'}</span></span><button class="btn ${piena ? '' : 'go'}" data-entra="${x.code}" ${piena ? 'disabled' : ''}>${piena ? 'Piena' : 'Entra'}</button></div>`; }).join('');
  tap(E, '[data-entra]', e => { Snd.play('arma', .5); largo(); invitato(e.dataset.entra); }); if (f) E.querySelector(`[data-entra="${f}"]`)?.focus({preventScroll:true});
}
function menu(p, m) {
  const M = $('menu'), back = '<button class="btn" data-m="modes">Indietro</button>', B = (id, t, c = '') => `<button class="btn mn ${c}" data-m="${id}">${t}</button>`; const top = M.querySelector('.setup')?.scrollTop || 0, same = page === p, scritto = same && $('codein') ? $('codein').value : ''; page = p; $('home').className = p + ($('home').classList.contains('intro') ? ' intro' : ''); 
  M.innerHTML = {title:B('modes', 'Gioca', 'go') + B('bye', 'Esci'), modes:B('solo', 'Giocatore singolo', 'go') + B('multi', 'Multigiocatore') + B('opt', 'Opzioni') + B('rules', 'Regole e carte') + '<button class="btn mn" id="desk" hidden></button>' + B('bye', 'Esci'),
    solo:setup(), err:`<div class="panel"><p>${esc(m || '')}</p>${back}</div>`, opt:`<div class="panel"><h2>Opzioni</h2>${options()}${back}</div>`,
    multi:`<div class="panel"><h2>Multigiocatore</h2><label class="lab">Il tuo nome<input id="name" maxlength="15" placeholder="Pistolero" value="${esc(opt.name)}"></label>${Net.guest ? '' : `<div class="row crea">${Net.pubbliche ? CHI() : ''}${SCELTA()}<button class="btn go" data-m="host">Crea una stanza</button></div>`}${Net.pubbliche ? '<div class="pubb"><h3>Stanze pubbliche</h3><div id="stanze" aria-live="polite"></div></div>' : ''}<div class="row"><label class="lab">Codice della stanza<input id="codein" maxlength="200" autocomplete="off" autocapitalize="characters" placeholder="ABCDE" value="${esc(invite)}"></label><button class="btn blue" id="join">Entra</button>${Net.mode !== 'claude' && navigator.clipboard && navigator.clipboard.readText ? '<button class="btn" id="incolla">Incolla link ed entra</button>' : ''}</div><p id="msg" role="status"></p>${Net.mode === 'claude' ? '<p>La partita gira sul computer di chi crea la stanza e passa cifrata dal cloud di Claude. Gli amici devono avere un account Claude ed essere invitati per nome su questo gioco.</p><button class="btn" id="inst" hidden></button>' : ''}${back}</div>`,
    bye:'<div class="panel"><h2>Alla prossima, pistolero!</h2><p>Puoi chiudere questa scheda.</p><button class="btn go" data-m="title">Torna al gioco</button></div>'}[p];
  const S = M.querySelector('.setup'); if (S && same) { S.scrollTop = top; S.classList.add('still'); } else if (same && M.querySelector('.panel')) M.querySelector('.panel').classList.add('still'); if (scritto) $('codein').value = scritto;
  tap(M, '[data-m]', e => { Snd.play('arma', .5); const k = e.dataset.m; if (k === 'rules') return modal(RULES(), 1); if (k === 'host') { if (e.disabled) return; e.disabled = true; largo(); return host().finally(() => { e.disabled = false; }); } if (k === 'bye') try { window.close(); } catch {} vai(k, e); });
  tap(M, '[data-pub]', e => { aperta = +e.dataset.pub; Snd.play('carta', .6); menu(p); nuovo('[data-pub].on'); }); vetrina(); scelte(M, q => { menu(p); nuovo(q); }); tap(M, '[data-go]', e => { if (M.classList.contains('via')) return; M.classList.add('via'); Snd.play('arma', .6); const b = e.getBoundingClientRect(); Fx.schianto(b.left, b.top, b.width, b.height, .5); largo(); sipario().then(() => { M.classList.remove('via'); solo(); }); });
  if ($('name')) $('name').oninput = e => { opt.name = e.target.value.trim().slice(0, 15); save(); }; if ($('join')) { $('join').onclick = () => { largo(); join(); }; $('codein').onkeydown = e => { if (e.key === 'Enter') join(); }; $('codein').oninput = e => { const c = e.target.value.length > 5 && daLink(e.target.value); if (c) e.target.value = c; }; if ($('incolla')) $('incolla').onclick = () => navigator.clipboard.readText().then(t => { const c = daLink(t); c ? invitato(c) : msg('Prima copia il link che ti ha mandato il tuo amico.'); }, () => msg('Il browser non mi fa leggere il link copiato: incollalo nel riquadro del codice.')); } if ($('vm')) bindOpt(); if ($('inst')) installer(); if ($('desk')) deskBtn();
}

// inclinazione delle carte e parallasse del titolo, solo col mouse
if (matchMedia('(hover:hover)').matches) { $('game').addEventListener('pointermove', e => { const c = e.target.closest('#hand .card'); if (!c || D) return; const b = c.getBoundingClientRect(), x = (e.clientX - b.left) / b.width - .5, y = (e.clientY - b.top) / b.height - .5; c.style.setProperty('--tx', x * 16 + 'deg'); c.style.setProperty('--ty', -y * 12 + 'deg'); c.style.setProperty('--gx', x * 100 + 50 + '%'); c.style.setProperty('--gy', y * 100 + 50 + '%'); });
  $('home').addEventListener('pointermove', e => { $('home').style.setProperty('--mx', (e.clientX / innerWidth - .5) * -26 + 'px'); $('home').style.setProperty('--my', (e.clientY / innerHeight - .5) * -16 + 'px'); }); }
// --- avvio
menu(invite ? 'multi' : 'title'); Snd.music('menu');
// il link d'invito porta dritto nella stanza, senza sigla ne' menu. Se il gioco e' gia' aperto in un'altra scheda, quella passa il posto a questa
const io = rnd(12), canale = Net.mode !== 'claude' && window.BroadcastChannel ? new BroadcastChannel('bang-arena') : null; let risposta = null;
if (canale) canale.onmessage = ({data:m}) => {
  if (!m || typeof m !== 'object' || m.da === io) return; if (m.a === io) return risposta && risposta(m); if (typeof m.entra !== 'string') return;
  const qui = stanza && stanza.code === m.entra; if (qui && stanza.mia) return canale.postMessage({a:m.da, mia:1});
  if (!qui && (stanza && stanza.mia || !$('game').hidden && V && !V.over)) return; // sta giocando altro: non si tocca
  const token = qui ? store('token') : null; goHome(); Snd.music(''); canale.postMessage({a:m.da, token}); try { window.close(); } catch {}
  modal('<h2>Il gioco continua nell’altra scheda</h2><p>Sei entrato nella stanza da lì. Questa la puoi chiudere.</p><button class="btn" id="quiu">Torna a giocare qui</button>'); $('quiu').onclick = () => { modal(); Snd.music('menu'); };
};
async function invitato(code) {
  if (stanza && stanza.code === code) return; if (!$('game').hidden && V && !V.over || stanza && stanza.mia) {
    modal(`<h2>Entri nella stanza ${code}?</h2><p>La partita in corso andrà persa.</p><div class="row"><button class="btn go" id="yes">Entra</button><button class="btn" data-x>Resta</button></div>`); $('modal').querySelector('[data-x]').onclick = () => { modal(); if (V) paint(); }; $('yes').onclick = () => { goHome(); invitato(code); }; return; }
  if (stanza || V) goHome(); modal(); endIntro(); invite = code; if ($('home').hidden) screen('home'); menu('multi'); $('codein').value = code;
  if (canale) { const m = await new Promise(ok => { risposta = ok; canale.postMessage({da:io, entra:code}); setTimeout(ok, 250); }); risposta = null; if (m && m.mia) return msg('Questa stanza l’hai creata tu: è già aperta in un’altra scheda.'); if (m && typeof m.token === 'string') store('token', m.token); }
  if (page !== 'multi' || !$('codein')) return; if (!opt.name) { msg('Scrivi il tuo nome e premi Entra.'); return $('name').focus({preventScroll:true}); }
  diretto = 1; join();
}
addEventListener('hashchange', () => { const c = Net.mode !== 'claude' && /^#[A-Za-z]{5}$/.test(location.hash) && location.hash.slice(1).toUpperCase(); if (c) invitato(c); });
// link incollato con Ctrl+V in qualsiasi punto del menu
addEventListener('paste', e => { if ($('home').hidden || e.target.closest && e.target.closest('input') || Net.mode === 'claude') return; const t = (e.clipboardData || {getData:() => ''}).getData('text'), c = /#/.test(t) && daLink(t); if (c) invitato(c); });
// i proiettili fanno uscire il logo una lettera alla volta
let intro = 0; const letters = [...document.querySelectorAll('.lt')];
function endIntro() { intro++; $('home').classList.remove('intro'); }
async function playIntro() {
  if ($('home').hidden) return endIntro(); const id = ++intro, C = () => { const L = $('logo').getBoundingClientRect(); return [L, L.left + L.width / 2, L.top + L.height / 2]; };
  document.querySelectorAll('.logo .hole').forEach(h => h.remove()); letters.forEach(l => l.classList.remove('in')); $('home').classList.add('intro'); await Promise.all([...letters.map(l => l.decode().catch(() => {})), Snd.warm('spara'), wait(350)]);
  for (let i = 0; i < letters.length; i++) { if (id !== intro) return; const l = letters[i], [L] = C(), cx = l.offsetLeft + l.offsetWidth / 2, cy = l.offsetTop + l.offsetHeight * (i % 2 ? .62 : .38), h = document.createElement('i'); h.className = 'hole'; h.style.left = cx / $('logo').offsetWidth * 100 + '%'; h.style.top = cy / $('logo').offsetHeight * 100 + '%'; $('logo').append(h);
    Snd.play('spara', .8); Fx.impact(L.left + cx, L.top + cy); $('logo').animate([{transform:'none'}, {transform:`translate(${i % 2 ? 7 : -7}px,-5px) rotate(${i % 2 ? 1.6 : -1.6}deg)`}, {transform:'none'}], 150); await wait(60); if (id !== intro) return; l.classList.add('in'); h.classList.add('out'); await wait(i === 3 ? 330 : 170); }
  if (id !== intro) return; const [, x, y] = C(); Snd.play('esplosione', .9); Fx.boom(x, y); Fx.dust(x, y, 2.6); endIntro();
  document.querySelector('.sky').animate([{transform:'scale(1.35)', filter:'brightness(3.5)'}, {transform:'none', filter:'none'}], {duration:900, easing:EASE}); $('logo').animate([{transform:'scale(1.45)'}, {transform:'scale(.95)', offset:.5}, {transform:'none'}], {duration:520, easing:'ease-out'});
}
setTimeout(() => window.Gun && Gun.warm(), 2600);
$('legal').onclick = avviso;
const via1 = () => invite ? invitato(invite) : playIntro();
if (window.TEST ? TEST.avviso : !store('avviso', undefined, localStorage)) { if (invite) endIntro(); avviso().then(via1); } else if (window.TEST && !TEST.intro && !TEST.link) endIntro(); else via1();
$('home').addEventListener('pointerdown', () => { if ($('home').classList.contains('intro')) endIntro(); });
if (Net.mode === 'claude') Net.desk.then(d => { if (!d || !d.app) return; const c = document.createElement('canvas'), i = new Image(); c.width = c.height = 256; i.onload = () => { c.getContext('2d').drawImage(i, 0, 0, 256, 256); d.app.dock.setIcon(c.toDataURL('image/png')).catch(() => {}); }; i.src = 'img/icona.webp'; });
$('logo').onclick = () => { if (page === 'title') return playIntro(); Snd.play('spara'); $('logo').classList.remove('bang'); void $('logo').offsetWidth; $('logo').classList.add('bang'); };
$('end').onclick = () => { const r = req(); if (r && r.type === 'play' && !r.must) send({end:1}); };
$('bhelp').onclick = () => modal(RULES(), 1); $('bsnd').onclick = () => { modal(`<h2>Opzioni</h2>${options()}`, 1); bindOpt(); };
// telefono: un pulsante solo al posto di quattro
$('bmenu').onclick = () => { modal(`<h2>Menu</h2><div class="mm">${[['blog', 'Cronaca'], ['bhelp', 'Regole e carte'], ['bsnd', 'Audio e opzioni'], ['bquit', 'Esci']].map(([k, t]) => `<button class="btn" data-k2="${k}">${t}</button>`).join('')}</div>`, 1); tap($('modal'), '[data-k2]', e => $(e.dataset.k2).click()); };
// si gioca in orizzontale: dove si puo' (Android) lo schermo si gira da solo, altrove lo si chiede
const touch = matchMedia('(pointer:coarse)');
function largo() { if (!touch.matches || Math.min(screen_.width, screen_.height) > 600 || Net.mode === 'claude' || !document.documentElement.requestFullscreen) return; document.documentElement.requestFullscreen({navigationUI:'hide'}).then(() => screen_.orientation && screen_.orientation.lock && screen_.orientation.lock('landscape')).catch(() => {}); }
$('vert').onclick = () => { $('gira').hidden = true; store('verticale', 1); }; $('gira').hidden = !!store('verticale');
$('blog').onclick = () => { if (V) modal(`<h2>Cronaca</h2>${storia.length ? `<div class="storia">${storia.map(m => `<div>${[m.a].map(p => faccia(p, 'fa')).join('')}${Art.thumb(m.k)}${m.to.length === 1 ? faccia(m.to[0], 'sub') : ''}<p><b>${esc(m.t)}</b>${m.es.map(x => `<span>${esc(x)}</span>`).join('')}</p></div>`).join('')}</div><h3>Tutto quello che è successo</h3>` : ''}<ul class="log">${V.lines.slice().reverse().map(l => `<li>${esc(l)}</li>`).join('')}</ul>`, 1); };
// --- e' uscita una versione nuova mentre il gioco e' aperto: lo dice appena non si sta giocando
let nuovaV = 0, dettaV = VERSIONE, chiestoV = 0;
const novita = async () => { if (Date.now() - chiestoV < 60000 || window.TEST && !TEST.novita) return; chiestoV = Date.now(); nuovaV = Math.max(nuovaV, await Net.latest()); avvisaV(); };
function avvisaV() {
  if (nuovaV <= dettaV || !$('game').hidden || $('modal').innerHTML || $('poster').innerHTML || $('home').classList.contains('intro') || $('ante').className || $('menu').classList.contains('via')) return; dettaV = nuovaV; const pc = Net.mode === 'exe';
  modal(`<h2>Nuova versione disponibile!</h2><p>${pc ? 'Chiudi il gioco, aspetta dieci secondi e riaprilo: si aggiorna da solo.' : 'Tocca Aggiorna ora: la pagina si ricarica con la versione nuova.'}</p><p>Per giocare online conviene avere tutti la stessa versione.</p><div class="row"><button class="btn go" id="agg">${pc ? 'Chiudi il gioco' : 'Aggiorna ora'}</button><button class="btn" data-x>Più tardi</button></div>`); Snd.play('arma', .5);
  $('agg').focus({preventScroll:true}); $('agg').onclick = () => { if (!pc) return location.reload(); try { window.close(); } catch {} modal('<h2>Ora chiudi la finestra</h2><p>Aspetta dieci secondi e riapri BANG!: si aggiorna da solo.</p>'); };
}
setTimeout(novita, window.TEST ? 300 : 5000); setInterval(novita, 600000); setInterval(avvisaV, 1500); document.addEventListener('visibilitychange', () => { if (!document.hidden) novita(); });
$('leave').onclick = () => via(goHome);
$('bquit').onclick = () => { modal('<h2>Lasci la partita?</h2><p>La partita in corso andrà persa.</p><div class="row"><button class="btn red" id="yes">Esci</button><button class="btn" data-x>Resta</button></div>'); $('modal').querySelector('[data-x]').onclick = () => { modal(); paint(); }; $('yes').onclick = () => via(goHome); };
addEventListener('resize', () => V && paint());
document.fonts && document.fonts.ready.then(() => fit()); new MutationObserver(fit).observe($('menu'), {childList:true}); addEventListener('resize', () => fit());
const old = store('partita'); if (old && old.v === VERSIONE && !invite && old.log && old.log.length) hostGame(old.seats, old.seed, old.log, solo, old.exp || [], {t:old.t ?? 0, draft:!!old.draft}).catch(oops), endIntro();
if (window.TEST) window.T = {get V() { return V; }, send, get sel() { return sel; }, paint, end, show, fermo() { gen++; chiudi(); }};
}
