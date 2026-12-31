// Motore di gioco: nessun accesso alla pagina, gira anche in Node. Le carte stanno in data.js.
(function (root) {
'use strict';
const {CARDS, STATIONS, LOCO, DECKS, CHARS, LEG, EVENTS, EQUIP, FEATS, EXP, ROLES, ROLESET} = root.BangData;
// prima: gli ultimi ruoli avuti, dal piu' recente. Appena uscito pesa 0.4, due di fila 0.1, tre di fila quasi mai
const PESO = (prima, r) => prima[0] !== r ? 1 : prima[1] !== r ? .4 : prima[2] !== r ? .1 : .02;
const rngOf = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const OVER = Symbol('over'), B = c => CARDS[c.k].b, W = c => CARDS[c.k].w, U = c => CARDS[c.k].u, blue = c => 'bow'.includes(B(c));
const BASE = Object.keys(CHARS).filter(k => !CHARS[k].x), PREY = {vice:'rinnegato', rinnegato:'fuori', fuori:'vice'};
const SUITS = {r:'cuori', y:'quadri', g:'fiori', b:'picche'}, VAL = v => ({11:'J', 12:'Q', 13:'K', 14:'A'})[v] || v;
const MISS = ['schivata', 'schiva', 'ritorno', 'giu', 'cactus', 'pelo'], GMISS = ['bibbia', 'cappello', 'placca', 'sombrero'];
// bersagli degli effetti: r a tiro, 1/2 distanza, a chiunque altro, w ferito qualsiasi (anche sé). p = serve scegliere una carta (t solo dal tavolo, h solo dalla mano)
const FX = {spara:'r', scippo:'1p', sgambetto:'ap', duello:'a', pugno:'1', ragtime:'ap', springfield:'a', tequila:'w', sventagliata:'r', tomahawk:'2', colpo:'r', flintlock:'r', freccia:'a', squaw:'at', knife:'r', rapina:'rt', mira:'r',
  cancan:'ap', conestoga:'ap', derringer:'1', caccia:'a', pepperbox:'r', pugnale:'1', frusta:'at', grimaldello:'ah', c_passenger:'ap', bicchierino:'w'};
const LIMIT = ['spara', 'sventagliata', 'knife', 'rapina', 'mira'], COST = ['ragtime', 'rissa', 'springfield', 'tequila', 'whisky'];
const PESI = ['gattabuia', 'dinamite', 'serpente', 'bomba', 'taglia', 'c_lumber']; // carte che pesano su chi le ha davanti
const HOSTILE = new Set('spara scippo sgambetto duello pugno ragtime springfield sventagliata tomahawk colpo flintlock freccia squaw knife rapina mira cancan conestoga derringer caccia pepperbox pugnale frusta grimaldello c_passenger gattabuia serpente bomba c_lumber'.split(' '));

// quanto è credibile che un ruolo faccia del male, o del bene, a un altro
const HARM = {vice:{sceriffo:.04, vice:.3, fuori:.9, rinnegato:.65}, fuori:{sceriffo:1, vice:.6, fuori:.22, rinnegato:.45}, rinnegato:{sceriffo:.2, vice:.5, fuori:.75, rinnegato:.6}};
const HELP = {vice:{sceriffo:1, vice:.8, fuori:.15, rinnegato:.3}, fuori:{sceriffo:.06, vice:.2, fuori:1, rinnegato:.4}, rinnegato:{sceriffo:.5, vice:.4, fuori:.4, rinnegato:.4}};

class Game {
  // names:[{name,bot}], hooks:{ask(pid,req), view(ev), pause(ms)}, log: risposte già date (ripresa), exp: espansioni scelte, draft: i ruoli si pescano da carte coperte, uno alla volta
  constructor(names, seed, hooks, log, exp, draft) {
    const X = this.exp = new Set(exp || []), n = names.length;
    this.rng = rngOf(seed); this.hooks = hooks; this.log = log || []; this.li = 0; this.lines = []; this.reqN = 0; this.acts = []; this.idea = new Map();
    this.deck = []; this.pile = []; this.centre = null; this.ids = 0; this.tn = 0;
    for (const e in DECKS) if (e === 'base' || X.has(e)) for (const k in DECKS[e]) for (const s of DECKS[e][k].split(' ')) this.deck.push({id:++this.ids, k, c:s[0], v:+s.slice(1)});
    this.total = this.deck.length; this.shuffle(this.deck);
    const roles = this.shuffle(ROLESET[n].split(' ')), mazzo = this.shuffle(Object.keys(CHARS).filter(k => X.has('legends') ? !CHARS[k].x : !CHARS[k].x || X.has(CHARS[k].x)));
    // chi ha scelto il personaggio lo tiene, se c'e' in questa partita e non l'ha gia' preso un altro; gli altri lo pescano
    const presi = names.map((x, i) => mazzo.includes(x.ch) && names.findIndex(y => y.ch === x.ch) === i ? x.ch : null), resto = mazzo.filter(k => !presi.includes(k)), chars = [...presi.map(k => k || resto.shift()), ...resto];
    this.solo = n === 3; this.free = chars.slice(n);
    this.ps = names.map((x, i) => { const max = CHARS[chars[i]].hp;
      return {id:i, name:x.name, bot:!!x.bot, prima:Array.isArray(x.prima) ? x.prima.slice(0, 3) : [], role:null, ch:chars[i], hp:max, max, hand:[], table:[], alive:true, lv:x.bot ? x.lv ?? 1 : 1, mood:null, eq:[], gold:0, chg:X.has('armed') ? (chars[i] === 'ringo' ? 4 : 1) : 0, fame:X.has('legends') ? 5 : 0, known:false}; });
    this.seats = this.ps.map(p => p.id); this.sheriff = null; this.first = this.turn = 0; this.draft = draft ? {roles, cards:roles.map(() => null)} : null; if (!draft) this.cast(roles);
    // mazzi delle espansioni
    const evs = x => Object.keys(EVENTS).filter(k => EVENTS[k].x === x), cut = l => this.shuffle(l.filter(k => !EVENTS[k].last));
    this.events = []; this.event = null; this.wws = null; this.wild = []; this.gags = [];
    if (X.has('noon') || X.has('fist')) { const l = [...X.has('noon') ? evs('noon') : [], ...X.has('fist') ? evs('fist') : []], m = cut([...l, ...X.has('wanted') ? evs('wanted') : []]).slice(0, 12); this.events = [this.shuffle(l.filter(k => EVENTS[k].last))[0], ...m];
      if (m.includes('identita')) for (const p of this.ps) p.ch2 = this.free.pop() || null; }
    if (X.has('wild')) this.wild = [evs('wild').find(k => EVENTS[k].last), ...cut(evs('wild'))];
    if (X.has('gold')) { this.eqDeck = []; for (const k in EQUIP) for (let i = 0; i < EQUIP[k].x; i++) this.eqDeck.push({id:++this.ids, k}); this.shuffle(this.eqDeck); this.eqPile = []; this.shop = []; this.stock(); }
    if (X.has('train')) { this.cars = Object.keys(CARDS).filter(k => CARDS[k].b === 'w').map(k => ({id:++this.ids, k, c:'x', v:0})); this.newTrain(this.rng() < .5 ? 'l_iron' : 'l_leland'); }
    if (X.has('legends')) { this.featDeck = this.shuffle(Object.keys(FEATS)); this.featOut = []; this.feats = []; this.newFeat(); }
    this.reset();
  }
  // ruoli assegnati: lo Sceriffo si scopre e ha una vita in piu'. In tre sono tutti scoperti
  cast(roles) {
    this.ps.forEach((p, i) => { p.role = roles[i]; p.known = this.solo || p.role === 'sceriffo'; if (p.role === 'sceriffo') { p.max++; p.hp++; } });
    this.sheriff = this.ps.find(p => p.role === 'sceriffo') || null; this.first = (this.sheriff || this.ps.find(p => p.role === 'vice')).id; this.turn = this.first;
  }
  // la carta coperta si decide quando la si sceglie: fra quelle rimaste tutte valgono uguale, ma i ruoli che quella persona ha appena avuto escono meno
  sorte(p, i, free) { const R = this.draft.roles, w = free.map(j => PESO(p.prima, R[j])); let x = this.rng() * w.reduce((a, b) => a + b, 0), n = 0; while (n < free.length - 1 && (x -= w[n]) >= 0) n++; const j = free[n]; [R[i], R[j]] = [R[j], R[i]]; }
  async pickRoles() {
    const d = this.draft; this.emit({t:'cards'}); await this.pause(1500);
    for (const p of this.ps) {
      const free = d.cards.flatMap((x, i) => x === null ? [i] : []); this.turn = p.id;
      const i = free.length === 1 && p.bot ? free[0] : (await this.ask(p, {type:'draft', free}, () => ({i:free[Math.random() * free.length | 0]}))).i;
      this.sorte(p, i, free); d.cards[i] = p.id; p.role = d.roles[i]; this.emit({t:'card', p:p.id, i}); await this.pause(p.bot ? 900 : 1300);
    }
    await this.pause(2200); this.draft = null; this.cast(this.ps.map(p => p.role)); this.emit({t:'cast'}); await this.pause(3200);
  }
  reset() { this.shots = 0; this.used = {}; this.played = 0; this.did = new Set(); this.featDone = false; this.hits = new Set(); this.bell = null; this.suitOnly = null; this.must = null; this.lastK = null; this.brown = null; this.healed = false; this.dodging = null; }
  shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = this.rng() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }
  get replaying() { return this.li < this.log.length; }
  get alive() { return this.seats.map(i => this.ps[i]).filter(p => p.alive); }
  get real() { return this.ps.filter(p => p.alive && !p.ghost); }
  emit(ev) { if (!this.replaying) this.hooks.view(ev || null); }
  async pause(ms) { if (!this.replaying) await this.hooks.pause(ms); }
  // una carta da leggere: si va avanti quando tutti hanno premuto Avanti, o scaduto il tempo
  async look(ev, ms) { if (this.replaying) return; this.looking = {n:this.lookN = (this.lookN || 0) + 1, ms}; this.emit(ev); await (this.hooks.look ? this.hooks.look(ms, this.lookN) : this.hooks.pause(ms)); this.looking = null; }
  say(t) { this.lines.push(t); if (this.lines.length > 60) this.lines.shift(); }
  note(p, t) { this.emit({t:'note', p:p.id, x:t}); }
  // hint: risposta suggerita, la usano i bot e chi lascia scadere il tempo
  async ask(p, req, hint) { const a = await this.ask_(p, req, hint); for (const i of a.zitti || []) await this.gag(this.ps[i]); return a; }
  // Bavaglio: chi ha parlato (chat, emote) paga alla prima risposta registrata, cosi' una partita ripresa torna identica
  muto(i) { const p = this.ps[i]; return this.ev('bavaglio') && p && p.alive && !p.ghost && p.hp < 2; }
  talk(i) { const p = this.ps[i]; if (this.ev('bavaglio') && p && p.alive && !p.ghost && p.hp > 1 && !this.gags.includes(i)) this.gags.push(i); }
  async gag(p) { if (!this.ev('bavaglio') || !p.alive || p.ghost || p.hp < 2) return; this.say(`${p.name} ha parlato! Il Bavaglio costa 1 vita.`); p.hp--; this.emit({t:'hit', p:p.id, k:1}); await this.pause(1150); }
  async ask_(p, req, hint) {
    if (this.replaying) return this.log[this.li++];
    this.waiting = p.id; this.req = req; this.hint = hint; req.n = ++this.reqN; this.emit();
    let a = await this.hooks.ask(p.id, req);
    if (!valid(req, a, this)) a = botAnswer(this, p.id, req);
    if (!valid(req, a, this)) a = fallback(req);
    a = {...a}; delete a.zitti; if (this.gags.length) a.zitti = this.gags.splice(0);
    this.log.push(a); this.li++; this.waiting = null; this.req = null; this.hint = null; return a;
  }
  async choose(p, title, opts, hint) { return opts.length === 1 ? opts[0].v : (await this.ask(p, {type:'choice', title, opts}, hint && (() => ({v:hint()})))).v; }
  async may(p, title, yes, hint, k) { return !!await this.choose(p, title, [{v:1, l:yes}, {v:0, l:'No'}].map(o => ({...o, k})), () => hint() ? 1 : 0); }
  async cards(p, title, ids, k, o = {}) { if (ids.length < k) return null; if (!o.pass && ids.length === k) return ids.slice(); return (await this.ask(p, {type:'cards', title, ids, k, pass:o.pass, why:o.why, from:o.from}, o.hint)).ids || null; }
  async who(p, title, l, o = {}) { if (!l.length) return null; const f = o.good ? q => -this.foe(p, q) : q => this.foe(p, q);
    const v = await this.choose(p, title, [...l.map(q => ({v:q.id, l:q === p ? 'Te stesso' : q.name, ch:q.ch})), ...o.pass ? [{v:'no', l:o.pass}] : []], () => { const b = l.slice().sort((a, c) => f(c) - f(a))[0]; return o.pass && f(b) <= (o.min || 0) ? 'no' : b.id; });
    return v === 'no' ? null : this.ps[v]; }
  async pick(p, title, cards, o = {}) { if (cards.length === 1 && !o.pass) return cards[0]; const a = await this.ask(p, {type:'pick', title, cards:cards.slice(), back:o.back, pass:o.pass}, o.hint); return cards.find(c => c.id === a.id) || null; }

  // --- eventi, abilità, carte attive
  ev(k) { return this.event === k || this.wws === k; }
  kit(p) { return p.copy ? [p.copy] : p.grey || [p.ch]; }
  ab(p, k) { return this.kit(p).includes(k) && !this.ev('sbornia') && this.dodging !== p; }
  L(p, k) { return !!p.leg && this.ab(p, k); }
  act(p) { if (this.ev('lazo') || this.dodging === p) return false; const t = this.ps[this.turn]; return !(t !== p && t.alive && this.ab(t, 'belle')); }
  on(p, k) { return this.act(p) && p.table.find(c => c.k === k); }
  got(p, k) { return p.eq.some(e => e.k === k); }
  weapon(p) { return this.act(p) ? p.table.find(W) : null; }
  suit(c) { return this.ev('benedizione') ? 'r' : this.ev('maledizione') ? 'b' : c.c; }
  red(c) { return 'ry'.includes(this.suit(c)); }
  // --- vicini, distanza, tiro
  after(p, d = 1) { const n = this.seats.length, i = this.seats.indexOf(p.id); for (let j = 1; j < n; j++) { const q = this.ps[this.seats[(i + d * j + n * n) % n]]; if (q.alive) return q; } return p; }
  others(p) { const n = this.seats.length, i = this.seats.indexOf(p.id), r = []; for (let j = 1; j < n; j++) { const q = this.ps[this.seats[(i + j) % n]]; if (q.alive) r.push(q); } return r; }
  has(p, k) { return p.table.some(c => c.k === k); }
  dist(a, b) {
    if (this.bell === a.id || this.L(a, 'lince')) return 1;
    const l = this.alive, d = Math.abs(l.indexOf(a) - l.indexOf(b)), amb = this.ev('agguati');
    return Math.max(1, (amb ? 1 : Math.min(d, l.length - d)) + this.far(b) + this.near(a));
  }
  // quanto cambia la distanza: near = a cui p vede gli altri, far = a cui gli altri vedono p
  near(p) { const N = k => +!!this.on(p, k); return N('c_lumber') - N('binocolo') - N('binodc') - N('c_observation') - (this.ev('agguati') ? 0 : this.ab(p, 'lince')); }
  far(p) { const N = k => +!!this.on(p, k); return N('cavallo') + N('riparo') + N('c_observation') + (this.ev('agguati') ? 0 : +this.ab(p, 'ombra')); }
  range(p) { const w = this.weapon(p); return w ? W(w) : 1; }
  // --- carte
  top() { if (this.mine && this.pile.length) return this.pile.pop();
    if (!this.deck.length) { this.deck = this.shuffle(this.pile); this.pile = []; if (this.deck.length) this.say('Mazzo finito: si rimescolano gli scarti.'); } return this.deck.pop(); }
  draw(p, n) { if (!p.alive) return 0; let k = 0; for (; k < n; k++) { const c = this.top(); if (!c) break; p.hand.push(c); } if (k) this.emit({t:'draw', p:p.id, k}); return k; }
  own(p, id) { return p.hand.find(c => c.id === id) || p.table.find(c => c.id === id); }
  take(p, id) { for (const z of [p.hand, p.table]) { const i = z.findIndex(c => c.id === id); if (i >= 0) return z.splice(i, 1)[0]; } }
  drop(c) { delete c.chg; delete c.t; if (B(c) === 'w') { if (this.train.cars.length < 3) this.train.cars.push(c); else this.cars.unshift(c); } else this.pile.push(c); }
  gain(p, c) { delete c.chg; delete c.t; if (B(c) !== 'w') p.hand.push(c); else if (this.has(p, c.k)) this.drop(c); else p.table.push(c); }
  toss(p, id) { const c = this.take(p, id); if (c) { if (p.id === this.turn && W(c)) this.did.add('pistole'); this.drop(c); } return c; }
  back(p, c) { const i = this.pile.lastIndexOf(c); if (i < 0) return false; this.pile.splice(i, 1); p.hand.push(c); this.emit({t:'draw', p:p.id, k:1}); return true; }
  random(q) { return q.hand[this.rng() * q.hand.length | 0]; }
  // p prende (o fa scartare) una carta di q
  async strip(p, q, id, take, show) {
    const c = id && id !== 'hand' ? this.own(q, id) : this.random(q); if (!c) return null;
    const ref = c.k !== 'rimborso' && this.on(q, 'rimborso'), tab = q.table.includes(c); this.take(q, c.id);
    if (p.id === this.turn) { if (W(c)) this.did.add('pistole'); if (tab && blue(c)) this.did.add('eroe'); }
    if (take) { this.gain(p, c); this.emit({t:'steal', p:p.id, from:q.id}); } else { this.drop(c); this.emit({t:'play', p:q.id, card:c}); }
    if (ref && p !== q) this.draw(q, 1);
    if (p !== q && this.ab(q, 'henry') && p.alive) { await this.pause(500); this.note(q, 'Henry Block'); await this.shoot(q, p); }
    return c;
  }
  async settle() { for (const p of this.alive) {
    if (p.ghost === 'card' && !this.has(p, 'fantasma') || p.ghost === 'car' && !this.has(p, 'c_ghost')) { this.say(`${p.name} esce di nuovo dal gioco.`); this.leave(p); continue; }
    if (this.ab(p, 'lia')) { const n = (p.leg ? 2 : 1) - p.hand.length; if (n > 0) this.draw(p, n); } } }
  clear(p) { for (const c of [...p.hand, ...p.table]) this.drop(c); p.hand = []; p.table = []; if (this.eqPile) { this.eqPile.push(...p.eq); p.eq = []; } }
  leave(p) { this.clear(p); p.alive = false; p.ghost = null; this.emit({t:'gone', p:p.id}); }
  // estrarre! good(c) = esito buono per p
  async flip(p, why, good, byCard = true) {
    const lk = byCard && this.alive.find(q => this.L(q, 'quadri'));
    for (;;) {
      const cs = []; for (let i = lk ? 2 : 1 + (this.ab(p, 'quadri') && !p.leg) + this.got(p, 'ferro'); i--;) { const c = this.top(); if (c) cs.push(c); }
      if (!cs.length) return false;
      let c = cs.find(good) || cs[0];
      if (lk && lk !== p && cs.length > 1) c = await this.pick(lk, `${why} di ${p.name}: quale carta vale?`, cs, {hint:() => ({id:(cs.find(x => good(x) === this.foe(lk, p) < 0) || cs[0]).id})});
      const ok = good(c); this.pile.push(...cs.filter(x => x !== c), c);
      if (p.id === this.turn || lk && lk.id === this.turn) this.did.add('yooma');
      this.emit({t:'flip', p:p.id, card:c, ok, why}); await this.pause(1500);
      let again = false;
      for (const q of this.alive) { const t = this.on(q, 'cespuglio'); if (t && t.chg >= 2 && await this.may(q, `${why}: ${p.name} ha estratto ${VAL(c.v)} di ${SUITS[c.c]}, ${ok ? 'va bene' : 'va male'}. Fai ripetere?`, 'Ripeti (2 cariche)', () => (this.foe(q, p) < 0 || q === p) !== ok, 'cespuglio')) { this.spend(q, t, 2); again = true; break; } }
      if (again) continue;
      const jp = this.alive.find(q => this.ab(q, 'pain') && q.hand.length < 6);
      if (lk && lk.id === this.turn) this.back(lk, c); else if (jp) { for (const x of cs) this.back(jp, x); }
      return ok;
    }
  }
  // --- cariche (Armed & Dangerous)
  spend(p, c, n) { c.chg -= n; if (c.chg <= 0) { this.toss(p, c.id); this.say(`${CARDS[c.k].n} di ${p.name} è scarica.`); if (c.k === 'bomba') return true; } }
  charges(p) { return p.chg + p.table.reduce((s, c) => s + (c.k === 'bomba' ? 0 : c.chg || 0), 0); }
  payChg(p, n) { while (n-- > 0) { if (p.chg) p.chg--; else { const c = p.table.filter(x => x.chg && x.k !== 'bomba').sort((a, b) => b.chg - a.chg)[0]; this.spend(p, c, 1); } } }
  async charge(p, n) { if (!this.exp.has('armed')) return; while (n-- > 0) { const o = [...p.table.filter(c => c.chg && c.chg < 4).map(c => ({v:c.id, l:CARDS[c.k].n, k:c.k})), ...p.chg < 4 ? [{v:'ch', l:'Personaggio', ch:p.ch}] : []]; if (!o.length) return;
    const v = await this.choose(p, 'Dove metti la carica?', o, () => { const t = p.table.filter(c => c.chg && c.chg < 4 && c.k !== 'bomba').sort((a, b) => a.chg - b.chg)[0]; return t && t.chg < 3 || p.chg >= 4 ? (t || {id:o[0].v}).id : 'ch'; });
    if (v === 'ch') p.chg++; else this.own(p, v).chg++; } this.emit(); }

  // --- vite
  async hurt(p, n, src, how = {}) {
    if (!p.alive || p.ghost) return;
    if (this.exp.has('valley')) for (const q of this.others(p)) { const s = q.hand.filter(c => c.k === 'salvo'); if (!s.length || n < 1) continue;
      const a = await this.cards(q, `${p.name} sta per perdere ${n > 1 ? n + ' vite' : '1 vita'}. Giochi Salvo!?`, s.map(c => c.id), 1, {pass:'No', hint:() => this.foe(q, p) < 0 ? {ids:[s[0].id]} : {}});
      if (a) { this.emit({t:'play', p:q.id, card:this.toss(q, a[0]), big:'Salvo!'}); await this.pause(900); this.molly(q); n--;
        for (let i = 0; i < 2; i++) { const v = p.hand.length ? await this.choose(q, 'Salvo!: da dove peschi?', [{v:'deck', l:'Dal mazzo'}, {v:'hand', l:'Dalla mano di ' + p.name}], () => 'deck') : 'deck'; if (v === 'deck') this.draw(q, 1); else await this.strip(q, p, 'hand', true); } } }
    if (n < 1) return;
    const full = p.hp >= p.max, t = this.ps[this.turn];
    p.hp -= n; this.emit({t:'hit', p:p.id, k:n, why:how.why}); await this.pause(1150);
    if (src && src !== p) { if (this.exp.has('gold')) { src.gold += n; } if (src === t) { this.hits.add(p.id); if (this.hits.size > 1) this.did.add('gang'); if (how.bang && full) this.did.add('veloce'); } }
    while (p.hp <= 0) {
      const beer = this.real.length > 2 && !this.ev('reverendo') ? p.hand.filter(c => c.k === 'birra') : [], doc = this.ab(p, 'cerotto') && p.hand.length > 1, bag = this.got(p, 'zaino') && p.gold >= 2;
      const o = [...beer.length ? [{v:'b', l:'Bevi una Birra', k:'birra'}] : [], ...doc ? [{v:'d', l:'Scarta 2 carte', ch:p.ch}] : [], ...bag ? [{v:'z', l:'Zaino: 2 pepite', k:'eq_zaino'}] : []];
      if (!o.length) break;
      const v = await this.choose(p, 'Colpo mortale! Ti salvi?', [...o, {v:'no', l:'Lascia perdere'}], () => o[o.length - 1].v === 'z' ? 'z' : o[0].v); if (v === 'no') break;
      if (v === 'b') { this.emit({t:'play', p:p.id, card:this.toss(p, beer[0].id), big:'Birra'}); p.hp += this.ab(p, 'joe') ? 2 : 1; p.hp = Math.min(p.hp, p.max); this.molly(p); await this.beerBy(p); }
      else if (v === 'd') { (await this.cards(p, 'Scarta 2 carte', p.hand.map(c => c.id), 2)).forEach(i => this.toss(p, i)); p.hp++; }
      else { p.gold -= 2; p.hp++; }
      this.say(`${p.name} si rimette in piedi.`); this.emit({t:'heal', p:p.id}); await this.pause(700);
    }
    if (p.hp <= 0 && this.ab(p, 'teren') && await this.flip(p, 'Teren Kill', c => this.suit(c) !== 'b', false)) { p.hp = 1; this.draw(p, 1); this.say(`${p.name} non ne vuole sapere di morire.`); }
    if (p.hp <= 0) return this.die(p, src);
    if (this.ab(p, 'cicatrice')) this.draw(p, p.leg ? 2 : n);
    if (this.got(p, 'stivali')) this.draw(p, n);
    if (this.got(p, 'talismano')) p.gold += n;
    if (this.ab(p, 'simeon') && this.exp.has('gold')) p.gold += n;
    if (!src || src === p) return;
    if (this.ab(p, 'rancore')) { if (p.leg) { if (src.hand.length) await this.strip(p, src, 'hand', true); if (how.card) this.back(p, how.card); } else for (let i = 0; i < n && src.hand.length; i++) await this.strip(p, src, 'hand', true); }
    if (this.ab(p, 'julie') && src.alive && await this.flip(p, 'Julie Cutter', c => this.red(c), false)) await this.shoot(p, src);
  }
  molly(p) { if (p.id !== this.turn && this.ab(p, 'molly')) this.draw(p, 1); }
  async beerBy(p) {
    for (const q of this.alive) { if (this.ab(q, 'yto')) this.draw(q, 1);
      if (q !== p && this.ab(q, 'lemonade') && q.hp < q.max && !q.ghost && q.hand.length) { const a = await this.cards(q, `${p.name} beve: scarti una carta per 1 vita?`, q.hand.map(c => c.id), 1, {pass:'No'}); if (a) { this.toss(q, a[0]); this.heal(q); } } }
  }
  async die(p, src) {
    if (this.L(p, 'becchino')) { p.leg = false; p.fame = 0; p.dead1 = true; p.hp = 4; this.say(`${p.name} torna dall'aldilà con 4 vite.`); this.emit({t:'heal', p:p.id}); return; }
    p.hp = 0; p.known = true; if (this.firstDead == null) this.firstDead = p.id;
    this.say(`${p.name} è fuori gioco: era ${ROLES[p.role].n}.`); if (p.copy) p.copy = null;
    const rich = p.eq.filter(e => e.k === 'ricercato').length;
    if (this.has(p, 'c_ghost')) { p.ghost = 'car'; this.say(`${p.name} resta sul Ghost Car.`); this.emit({t:'dead', p:p.id}); }
    else {
      p.alive = false; const all = [...p.hand, ...p.table]; p.hand = []; p.table = []; if (this.eqPile) { this.eqPile.push(...p.eq); p.eq = []; }
      const s = this.alive.find(q => this.ab(q, 'becchino')); for (const c of all) s ? this.gain(s, c) : this.drop(c);
      this.emit({t:'dead', p:p.id});
    }
    if (p.role === 'rinnegato' && this.exp.has('shadow') && !this.solo) p.team = 'fuori';
    await this.pause(1600);
    if (this.solo && src && src !== p && PREY[src.role] === p.role && !this.ev('wildwest')) { this.winner = 'p' + src.id; throw OVER; }
    this.checkWin();
    for (const q of this.alive) if (q !== p) { if (this.ab(q, 'greg')) { this.heal(q); this.heal(q); } if (this.ab(q, 'herb')) this.draw(q, 2); }
    if (src && src.alive && src !== p) {
      if (rich) { this.draw(src, 2 * rich); src.gold += rich; }
      if (p.role === 'fuori' || this.solo) { this.say(`${src.name} incassa la taglia: 3 carte.`); this.draw(src, 3); }
      else if (p.role === 'vice' && src.role === 'sceriffo') { const e = src.eq; src.eq = []; this.clear(src); src.eq = e; this.say('Lo Sceriffo ha eliminato il suo Vice: perde tutte le carte.'); this.emit(); }
    }
  }
  checkWin() {
    const l = this.real; let w = null;
    if (this.solo || this.ev('wildwest')) { if (l.length < 2) w = l.length ? 'p' + l[0].id : 'nessuno'; }
    else if (!this.sheriff.alive || this.sheriff.ghost) w = l.length === 1 && l[0].role === 'rinnegato' ? 'rinnegato' : 'fuori';
    else if (!l.some(p => p.role === 'fuori' || p.role === 'rinnegato')) w = 'legge';
    if (w) { this.winner = w; throw OVER; }
  }
  heal(p, n = 1) { if (p.ghost || !p.alive) return; while (n-- > 0 && p.hp < p.max) { p.hp++; if (p.id === this.turn) this.healed = true; this.emit({t:'heal', p:p.id}); } }
  // --- che idea si fanno i bot. Nessuno legge i ruoli coperti: contano le carte ruolo del tavolo, quelle scoperte, la propria e ciò che ognuno ha fatto agli altri
  // k > 0 azione ostile, k < 0 aiuto; far: poteva colpire anche lo Sceriffo e non l'ha fatto
  blame(p, q, k = 1, far) { if (!this.sheriff || p === q) return; this.acts.push({a:p.id, q:q.id, k, far:!!far, back:this.acts.some(x => x.k > 0 && x.a === q.id && x.q === p.id)}); this.idea.clear(); }
  forget(l) { this.acts = l ? this.acts.filter(x => !l.includes(x.a) && !l.includes(x.q)) : []; this.idea.clear(); for (const p of this.ps) p.mood = null; }
  // probabilità dei ruoli coperti secondo p: prova tutte le distribuzioni possibili e pesa ognuna con le azioni viste
  guess(p) {
    const key = p.id + ':' + this.ps.map(q => q.known ? 1 : 0).join(''), old = this.idea.get(key); if (old) return old;
    const hid = this.ps.filter(q => q !== p && !q.known).map(q => q.id), left = {vice:0, fuori:0, rinnegato:0}, seen = {}, out = {}, lv = p.lv;
    for (const r of ROLESET[this.ps.length].split(' ')) if (r in left) left[r]++;
    for (const q of this.ps) if (q === p || q.known) { seen[q.id] = q.role; if (q.role in left) left[q.role]--; }
    for (const i of hid) out[i] = {vice:0, fuori:0, rinnegato:0};
    // il principiante ricorda poco e capisce solo i gesti evidenti
    let acts = this.acts.filter(x => !(x.a in seen)); if (!lv) acts = acts.filter(x => x.q in seen && x.q !== p.id).slice(-4);
    const pow = [.5, 1, 1][lv]; let tot = 0;
    const go = i => {
      if (i === hid.length) { let w = 1; for (const x of acts) { let l = (x.k > 0 ? HARM : HELP)[seen[x.a]][seen[x.q]]; if (lv && x.far && seen[x.a] === 'fuori') l *= .55; w *= l ** (pow * (lv && x.back ? .5 : 1)); } tot += w; for (const h of hid) out[h][seen[h]] += w; return; }
      for (const r in left) if (left[r] > 0) { left[r]--; seen[hid[i]] = r; go(i + 1); left[r]++; }
      delete seen[hid[i]];
    };
    go(0); for (const h of hid) for (const r in left) out[h][r] /= tot || 1;
    this.idea.set(key, out); return out;
  }
  // quanto vale una carta per chi la tiene: una Birra in due, un'arma più corta o un doppione non servono
  val(p, c) {
    const k = c.k, H = p.hand.filter(x => x !== c); let v = U(c); if (!p.lv) return v; const mine = p.table.includes(c);
    if (k === 'birra') return this.real.length < 3 ? (this.exp.has('gold') ? 2 : .5) : v + (p.hp < p.max ? 2 : 0);
    if (!mine && W(c)) { const w = this.weapon(p); if (w && W(w) >= W(c) && k !== 'raffica') return 1; }
    if (!mine && blue(c) && !W(c) && p.table.some(x => x.k === k)) return 1;
    if (MISS.includes(k) && !H.some(x => MISS.includes(x.k))) v += 2;
    if (k === 'spara' && !this.on(p, 'raffica') && H.filter(x => x.k === 'spara').length > 1) v -= 2;
    return v;
  }
  // quanto è probabile che un colpo di p vada a segno su q, da quello che si vede sul tavolo
  aim(p, q, need = 1) {
    if (this.ab(p, 'macigno')) need = 2; const one = this.ab(q, 'elena') || this.L(q, 'zia') ? .95 : this.ab(q, 'zia') || this.ev('regolamento') ? .42 : .17, n = q.hand.length + q.table.filter(c => GMISS.includes(c.k) && c.t < this.tn || c.k === 'cassa' && c.chg >= 2).length * 4;
    let no = 0; for (let i = need; i <= n; i++) { let b = 1; for (let j = 0; j < i; j++) b *= (n - j) / (j + 1); no += b * one ** i * (1 - one) ** (n - i); }
    return (1 - no) * (this.on(q, 'barile') ? .75 : 1) * (this.ab(q, 'botte') ? .75 : 1);
  }
  // il carattere cambia da bot a bot e da partita a partita: chi è prudente, chi spara subito, chi all'inizio si nasconde
  mood(p) { return p.mood || (p.mood = {b:p.lv ? Math.random() * .24 - .16 : Math.random() * .4 - .16, hide:p.lv && Math.random() < .35 ? this.tn + this.ps.length * (1 + Math.random()) : 0}); }
  foe(p, q) { // >0 nemico, <0 amico
    if (p === q) return -4;
    if (this.ev('wildwest')) return 1.2;
    if (this.solo) { const prey = this.ps.find(x => x.role === PREY[p.role]); return prey.alive ? (q === prey ? 2 : .5) : 2; }
    const s = this.sheriff, me = p.team || p.role, law = me === 'sceriffo' || me === 'vice', m = this.mood(p), hide = m.hide > this.tn && s.hp > 2 && p.hp > 1;
    if (q === s) return law ? -5 : me === 'fuori' ? hide ? .2 : 2.2 : this.real.length === 2 ? 3 : hide && s.hp > 3 ? .5 : -1;
    const r = q.team || q.role, P = q.known ? {vice:+(r === 'vice'), fuori:+(r === 'fuori'), rinnegato:+(r === 'rinnegato')} : this.guess(p)[q.id], b = q.known ? 0 : m.b;
    if (law) return P.fuori * 1.5 + P.rinnegato * 1.3 - P.vice * 2 + b;
    if (me === 'fuori') return P.vice * 1.3 + P.rinnegato * .9 - P.fuori * 1.5 + b;
    if (p.lv > 1) { // il Rinnegato esperto tiene in equilibrio le due parti
      let F = 0, L = 1; for (const x of this.real) if (x !== p && x !== s) { const y = x.team || x.role, G = x.known ? null : this.guess(p)[x.id]; F += G ? G.fuori : +(y === 'fuori'); L += G ? G.vice : +(y === 'vice'); }
      return F >= L ? P.fuori * 1.4 + P.vice * .3 + P.rinnegato * .8 : P.fuori * .5 + P.vice * 1.4 + P.rinnegato * .8;
    }
    return .8 + b;
  }

  // --- colpi e difese
  bangs(p) { const any = this.L(p, 'zia') || this.ab(p, 'annie') || this.ev('regolamento') || p.id === this.turn && this.on(p, 'lemat'); return p.hand.filter(c => any || c.k === 'spara' || c.k === 'schivata' && this.ab(p, 'zia')); }
  misses(p) {
    const any = this.L(p, 'zia') || this.ab(p, 'elena'), z = this.ab(p, 'zia') || this.ev('regolamento'), sp = this.ab(p, 'spencer');
    const r = p.hand.filter(c => any || MISS.includes(c.k) && !(sp && c.k === 'schivata') || c.k === 'spara' && z);
    if (this.act(p)) r.push(...p.table.filter(c => GMISS.includes(c.k) && c.t < this.tn || c.k === 'cassa' && c.chg >= 2 || c.k === 'c_baggage' || c.k === 'c_caboose' && p.table.some(x => x !== c && blue(x))));
    return r;
  }
  immune(q, c, p) { return p !== q && c.c !== 'x' && this.suit(c) === 'y' && (this.ab(q, 'apache') || this.got(q, 'calumet')); }
  missed(q, t) { this.say(t); this.emit({t:'miss', p:q.id}); return this.pause(1050); }
  // difese generali contro una carta marrone. true = evitata
  async shield(q, c, p, solo, bang) {
    if (!c || p === q) return false;
    if (this.immune(q, c, p)) { await this.missed(q, `${q.name} ignora la carta di quadri.`); return true; }
    if (B(c) !== 'm' && !bang) return false; // con Lemat o Annie Versary anche una carta blu e' un Bang!
    if (solo && this.ab(q, 'abigail') && c.v >= 11) { await this.missed(q, `${q.name} ignora la figura.`); return true; }
    if (this.L(q, 'botte') && await this.flip(q, 'Jourdonnais', x => x.v >= 11, false)) { await this.missed(q, `${q.name} ignora la carta.`); return true; }
    if (bang) return false;
    const ids = q.hand.filter(x => x.k === 'fuga' || x.k === 'schivata' && this.ab(q, 'mick')).map(x => x.id); if (!ids.length) return false;
    const a = await this.cards(q, `${p.name} gioca ${CARDS[c.k].n}: la eviti?`, ids, 1, {pass:'Subisci', from:p.id, hint:() => ['bottega', 'tornado', 'giro'].includes(c.k) ? {} : {ids:[ids[0]]}}); if (!a) return false;
    this.emit({t:'play', p:q.id, card:this.toss(q, a[0])}); this.molly(q); await this.missed(q, `${q.name} evita ${CARDS[c.k].n}.`); return true;
  }
  // un Bang! (o equivalente) da p a q. Ritorna true se colpisce
  async shoot(p, q, o = {}) {
    if (!q || !q.alive) return false;
    const c = o.card || null, nm = p ? p.name : 'Il destino'; let need = o.need || 1, sure = !!o.sure, bunt = null; const cancelled = [];
    try {
      if (c && await this.shield(q, c, p, o.solo, true)) return false;
      if (o.bang && p) {
        if (this.ab(p, 'macigno')) { if (p.leg) sure = true; else need = 2; }
        const w = this.weapon(p);
        if (w && w.chg) {
          const T = {bigfifty:'annullare abilità e carte del bersaglio', doppia:'rendere il colpo inevitabile', thunderer:'riprendere il Bang!', buntline:'far scartare se schiva'}[w.k];
          if (T && (w.k !== 'doppia' || this.suit(c) === 'y') && await this.may(p, `${CARDS[w.k].n}: paghi 1 carica per ${T}?`, 'Paga 1 carica', () => w.k !== 'buntline' || w.chg > 1, w.k)) {
            this.spend(p, w, 1); if (w.k === 'bigfifty') this.dodging = q; if (w.k === 'doppia') sure = true; if (w.k === 'thunderer') this.back(p, c); if (w.k === 'buntline') bunt = 1; }
        }
        if (this.ab(p, 'colorado') && await this.flip(p, 'Colorado Bill', x => this.suit(x) === 'b', false)) sure = true;
        if (this.ab(q, 'evan') && this.alive.length > 2 && !o.div) {
          const ids = q.hand.filter(x => this.suit(x) === this.suit(c)).map(x => x.id), l = this.others(q).filter(x => x !== p && this.dist(q, x) <= 1);
          const a = ids.length && l.length && await this.cards(q, `${nm} ti spara: devii il colpo con una carta di ${SUITS[this.suit(c)]}?`, ids, 1, {pass:'No', from:p.id});
          if (a) { this.toss(q, a[0]); this.molly(q); const x = await this.who(q, 'A chi devii il colpo?', l); this.say(`${q.name} devia il colpo su ${x.name}.`); this.dodging = null; return this.shoot(p, x, {...o, solo:1, div:1}); }
        }
      }
      if (!sure) {
        if (this.on(q, 'barile') && await this.flip(q, 'Barile', x => this.suit(x) === 'r')) need--;
        if (need > 0 && this.ab(q, 'botte') && !q.leg && await this.flip(q, 'Jourdonnais', x => this.suit(x) === 'r', false)) need--;
        const ids = need > 0 ? this.misses(q).map(x => x.id) : [];
        if (need > 0 && ids.length >= need) {
          const a = await this.cards(q, `${nm} ti spara!`, ids, need, {pass:'Incassa il colpo', why:'miss', from:p ? p.id : null, hint:() => ({ids:this.low(q, ids).slice(0, need)})});
          if (a) { need = 0; for (const i of a) cancelled.push(await this.useMiss(q, i, c, a)); }
        }
      }
    } finally { this.dodging = null; }
    if (!sure && need <= 0) {
      await this.missed(q, `${q.name} schiva il colpo di ${nm}.`);
      if (p && p.alive) {
        if (p.id === this.turn && o.bang) this.did.add('orgoglio');
        if (this.ab(p, 'mary')) this.draw(p, 1);
        if (bunt && q.hand.length) { const a = await this.cards(q, 'Buntline Special: scarta una carta', q.hand.map(x => x.id), 1); this.toss(q, a[0]); this.emit(); }
        if (o.bang && this.ab(q, 'emiliano')) this.back(q, c); if (o.bang && this.ab(p, 'emiliano')) for (const x of cancelled) if (x) this.back(p, x);
        if (cancelled.some(x => x && x.k === 'ritorno')) { this.say(`Ritorno di Fiamma su ${p.name}!`); await this.shoot(q, p); }
      }
      return false;
    }
    if (this.on(q, 'taglia') && o.bang && p) this.draw(p, 1);
    this.say(`${q.name} viene colpito da ${nm}.`); const w = p && this.weapon(p);
    await this.hurt(q, o.dmg || 1, p, {card:c, bang:o.bang});
    if (w && w.k === 'shotgun' && q.alive && q.hand.length && p !== q) { const a = await this.cards(q, 'Shotgun: scarta una carta', q.hand.map(x => x.id), 1); this.toss(q, a[0]); this.emit(); }
    return true;
  }
  async useMiss(q, id, shot, all = []) {
    const c = this.own(q, id);
    if (q.table.includes(c)) {
      if (c.k === 'cassa') { this.spend(q, c, 2); return null; }
      if (c.k === 'c_caboose') { let l = q.table.filter(t => t !== c && blue(t)); const o = l.filter(t => !all.includes(t.id)); if (o.length) l = o; else return this.emit({t:'play', p:q.id, card:this.toss(q, id)}), null; const x = await this.pick(q, 'Caboose: quale carta blu scarti?', l, {hint:() => ({id:l.slice().sort((a, b) => U(a) - U(b))[0].id})}); this.emit({t:'play', p:q.id, card:this.toss(q, x.id)}); return null; }
      this.emit({t:'play', p:q.id, card:this.toss(q, id)}); if (c.k === 'bibbia') this.draw(q, 1); return null;
    }
    this.toss(q, id); this.emit({t:'play', p:q.id, card:c}); await this.pause(500); this.molly(q);
    if (c.k === 'schiva') this.draw(q, 1);
    if (c.k === 'giu' && this.charges(q) >= 2 && await this.may(q, 'Giù la Testa!: paghi 2 cariche per riprenderla?', 'Riprendila', () => q.chg >= 2, 'giu')) { this.payChg(q, 2); this.back(q, c); }
    if (c.k === 'cactus' && await this.flip(q, 'Cactus', x => this.red(x))) this.heal(q);
    if (c.k === 'pelo' && shot) this.back(q, shot);
    return c;
  }
  async giveShot(p, title, from) {
    const o = this.bangs(p); if (!o.length) return false;
    const a = await this.cards(p, title, o.map(c => c.id), 1, {pass:'Perdi 1 vita', why:'spara', from}); if (!a) return false;
    this.emit({t:'play', p:p.id, card:this.toss(p, a[0])}); this.molly(p); await this.pause(700); return true;
  }
  low(p, ids) { return ids.slice().sort((a, b) => this.val(p, this.own(p, a)) - this.val(p, this.own(p, b))); }
  async shed(p, title, why) { if (!p.hand.length) return null; const a = await this.cards(p, title, p.hand.map(c => c.id), 1, {why}); const c = this.toss(p, a[0]); this.emit({t:'play', p:p.id, card:c}); return c; }

  // --- opzioni del turno. Ogni opzione: o (chiave), id carta, k effetto, t bersagli, pick, x tipo di azione, l etichetta
  reach(p, k) { // null = senza bersaglio
    const f = FX[k]; if (!f) return null; let l = this.others(p);
    if (f[0] === 'w') return [p, ...l].filter(q => q.hp < q.max && !q.ghost);
    if (f[0] === 'r') l = l.filter(q => this.dist(p, q) <= this.range(p)); if (+f[0]) l = l.filter(q => this.dist(p, q) <= +f[0]);
    if (f[1] === 'p') l = l.filter(q => q.hand.length + q.table.length); if (f[1] === 't') l = l.filter(q => q.table.length); if (f[1] === 'h') l = l.filter(q => q.hand.length);
    if (k === 'duello') l = l.filter(q => !this.on(q, 'c_prisoner'));
    if (k === 'spara' || k === 'mira') l = l.filter(q => !(this.on(q, 'c_private') && !q.hand.length) && !(this.L(q, 'ombra') && p.hand.length < 2));
    return l;
  }
  limit(p) { return this.ab(p, 'dito') || this.on(p, 'raffica') ? 99 : 1 + this.ev('sparatoria') + !!this.on(p, 'dragoon'); }
  canPut(p, c) { return !this.ev('giudice'); }
  options(p) {
    const out = [], o = this.others(p), add = (x, id, k, e = {}) => { const t = 't' in e ? e.t : this.reach(p, k); if (t && !t.length) return; const f = FX[k];
      out.push({o:x + ':' + (id || '') + ':' + k + (e.z || ''), x, id:id || null, k, t:t && t.map(q => q.id), pick:'pick' in e ? e.pick : f && t ? {p:1, t:'t'}[f[1]] || 0 : 0, l:e.l || (CARDS[k] || {}).n || k, d:e.d || (CARDS[k] || {}).d || '', img:e.img || k, i:e.i}); };
    const lim = this.shots < this.limit(p), serm = this.ev('sermone'), band = this.on(p, 'bandoliera'), extra = !lim && band && !this.used.band, bangs = this.bangs(p);
    const hand = p.hand.filter(c => !this.suitOnly || this.suit(c) === this.suitOnly);
    for (const c of hand) {
      const k = c.k, b = B(c), D = CARDS[k];
      if (!serm && bangs.includes(c) && (lim || extra)) add('bang', c.id, 'spara', {l:k === 'spara' ? 'Bang!' : 'Usa come Bang!', d:CARDS.spara.d + (extra ? ' Paghi 1 carica della Bandoliera.' : '')});
      if (k === 'spara' && !serm) {
        if (this.ab(p, 'derspot') && !this.used.spot) add('spot', c.id, 'mitraglia', {l:'Usa come Gatling', d:CARDS.mitraglia.d});
        if (this.ev('cecchino') && lim && p.hand.filter(x => x.k === 'spara').length > 1) add('dbl', c.id, 'spara', {l:'Cecchino: 2 Bang!', d:'Scarti 2 Bang! insieme: il bersaglio ha bisogno di 2 Mancato!'});
        if (this.ev('rimbalzo') && lim) add('rimb', c.id, 'spara', {t:o.filter(q => q.table.length && this.dist(p, q) <= this.range(p)), pick:'t', l:'Rimbalzo', d:'Colpisci una carta in gioco: viene scartata se il proprietario non gioca un Mancato!'});
      }
      if (this.ab(p, 'lee') && (k === 'spara' || this.ev('regolamento')) && this.brown && !this.used.lee) add('lee', c.id, this.brown, {l:'Ripeti ' + CARDS[this.brown].n, d:'Scarti questa carta e ripeti l\'effetto di ' + CARDS[this.brown].n + '.'});
      if (this.ab(p, 'flower') && !this.used.flower && this.suit(c) === 'g' && !serm) add('flower', c.id, 'spara', {l:'Fiori: Bang! extra', d:CHARS.flower.d});
      if (this.ab(p, 'will') && !this.used.will) add('will', c.id, 'bottega', {l:'Usa come Emporio', d:CARDS.bottega.d});
      if (this.L(p, 'lince') && blue(c) && !this.used.rose) add('rose', c.id, 'scippo', {l:'Usa come Panico!', d:CARDS.scippo.d});
      if (this.ab(p, 'jose') && blue(c) && (this.used.jose || 0) < 2) add('jose', c.id, 'jose', {l:'Scarta: pesca 2', d:CHARS.jose.d});
      if (k === 'spara' || k === 'schivata' || k === 'fuga' || k === 'salvo' || MISS.includes(k)) continue;
      if (b !== 'm') {
        if (this.ev('giudice')) continue; let t = null;
        if (k === 'gattabuia') t = o.filter(q => q.role !== 'sceriffo' && !this.has(q, k)); else if (k === 'fantasma') t = this.ps.filter(q => !q.alive);
        else if (k === 'serpente' || k === 'taglia' || k === 'bomba') t = [...o, p].filter(q => !this.has(q, k)); else if (this.has(p, k)) continue;
        add('put', c.id, k, {t, pick:0}); continue;
      }
      if (k === 'birra') { if (this.ev('reverendo')) continue; if (p.hp < p.max && !p.ghost && this.real.length > 2) add('card', c.id, k, {l:'Bevi: +1 vita'}); if (this.exp.has('gold')) add('gold', c.id, 'birragold', {l:'Prendi 1 pepita', d:'Giochi la Birra per prendere 1 pepita d\'oro.', img:'birra'}); continue; }
      if (LIMIT.includes(k) && (!lim || serm && k === 'mira')) continue;
      if (COST.includes(k) && p.hand.length < 2) continue;
      if (k === 'mira' && !p.hand.some(x => x !== c && bangs.includes(x))) continue;
      if ((k === 'ultimogiro' || k === 'cicchetto' || k === 'whisky') && (p.hp >= p.max || p.ghost)) continue;
      if (k === 'sacco') { const t = this.pile[this.pile.length - 1]; if (!t || B(t) !== 'm' || ['sacco', 'mira', 'fuga', 'salvo', ...MISS].includes(t.k) || LIMIT.includes(t.k) && (!lim || serm && t.k === 'spara') || t.k === 'birra' && (this.real.length < 3 || this.ev('reverendo') || p.hp >= p.max) || COST.includes(t.k) && p.hand.length < 2) continue; add('sacco', c.id, t.k, {l:'Copia ' + CARDS[t.k].n}); continue; }
      if (k === 'scambio' && !(p.table.length && o.some(q => q.table.length))) continue;
      if (k === 'ricarica' && p.chg >= 4 && !p.table.some(x => x.chg && x.chg < 4)) continue;
      add('card', c.id, k);
    }
    if (this.act(p)) for (const c of p.table) { const k = c.k, D = CARDS[k];
      if (D.b === 'v' && c.t < this.tn && !GMISS.includes(k) && !(k === 'borraccia' && (p.hp >= p.max || p.ghost))) add('use', c.id, k);
      if (D.b === 'o' && ['assomanica', 'campanile', 'frusta', 'fusto', 'grimaldello'].includes(k) && c.chg >= D.q && !(k === 'fusto' && (p.hp >= p.max || p.ghost)) && !(k === 'campanile' && this.bell === p.id)) add('use', c.id, k);
      if (D.b !== 'w') continue;
      if (k === 'c_baggage') { for (const [z, l] of [['scippo', 'come Panico!'], ['sgambetto', 'come Cat Balou'], ['spara', 'come Bang! extra']]) add('bag', c.id, z, {l:'Baggage Car ' + l, img:k}); }
      if (['c_cattle', 'c_circus', 'c_coal', 'c_lounge', 'c_mail', 'c_passenger'].includes(k) && !(k === 'c_cattle' && !this.pile.length)) add('use', c.id, k);
      if (k === 'c_express' && !this.extraTurn) add('use', c.id, k);
      if (k === 'c_sleeper' && !this.used.sleeper && !serm && p.table.some(x => x !== c && blue(x))) add('use', c.id, k, {t:this.reach(p, 'spara')});
    }
    const A = (k, e = {}) => add('ab', null, k, {l:e.l || CHARS[k].n, d:e.d || CHARS[k].d, img:e.img || p.ch, t:e.t || null, pick:e.pick || 0, i:e.i, z:e.z}), sp = this.reach(p, 'spara');
    if (this.ab(p, 'cerotto') && p.hp < p.max && !p.ghost && p.hand.length > 1) A('cerotto', {l:'Scarta 2 carte: +1 vita'});
    if (this.L(p, 'cerotto') && this.healed && !this.used.sid) A('sid', {l:'Bang! gratis', d:LEG.cerotto.d, t:sp});
    if (this.ab(p, 'wengam') && p.hp > 1) A('wengam', {l:'Perdi 1 vita: pesca 2'});
    if (this.ab(p, 'doc') && !this.used.doc && p.hand.length > 1) A('doc', {l:'Scarta 2 carte: Bang!', t:sp});
    if (this.ab(p, 'flint') && !this.used.flint && p.hand.length) A('flint', {l:'Scambia 1 carta con 2', t:o.filter(q => q.hand.length)});
    if (this.ab(p, 'greygory') && 0) A('greygory');
    if (this.exp.has('armed')) {
      if (this.ab(p, 'mexicali') && !this.used.mex && this.charges(p) >= 2) A('mexicali', {l:'2 cariche: Bang! extra', t:sp});
      if (this.ab(p, 'bass') && !this.used.bass && p.hand.length) A('bass', {l:'Scarta 1: +2 cariche'});
      if (this.ab(p, 'frankie') && !this.used.fra && p.chg < 4 && this.alive.some(q => q !== p && q.chg || q.table.some(c => c.chg))) A('frankie', {l:'Prendi 1 carica'});
      if (this.ab(p, 'ringo') && !this.used.ringo && p.chg && p.table.some(c => c.chg && c.chg < 4)) A('ringo', {l:'Sposta 2 cariche'});
    }
    if (this.shop) {
      if (this.ab(p, 'jacky') && p.gold >= 2) A('jacky', {l:'2 pepite: Bang! extra', t:sp});
      if (this.ab(p, 'josh') && p.gold >= 2) A('josh', {l:'2 pepite: equipaggiamento a sorpresa'});
      if (this.ab(p, 'raddie') && p.gold && (this.used.raddie || 0) < 2) A('raddie', {l:'1 pepita: pesca 1'});
      if (this.got(p, 'setaccio') && p.gold && (this.used.seta || 0) < 2) A('setaccio', {l:'Setaccio: pesca 1', d:EQUIP.setaccio.d, img:'eq_setaccio'});
      if (this.got(p, 'zaino') && p.gold >= 2 && p.hp < p.max && !p.ghost) A('zaino', {l:'Zaino: +1 vita', d:EQUIP.zaino.d, img:'eq_zaino'});
      this.shop.forEach((e, i) => { const E = EQUIP[e.k], c = this.price(p, e); if (p.gold < c) return; this.uses(p, e.k).forEach(([z, l, t, pick]) => add('buy', null, z, {l:l || E.n, d:E.d, img:'eq_' + e.k, t, pick, i, z:'#' + e.id})); });
      for (const q of o) for (const e of q.eq) if (p.gold > EQUIP[e.k].c) add('junk', null, e.k, {l:`Fai scartare ${EQUIP[e.k].n} a ${q.name}`, d:`Paghi ${EQUIP[e.k].c + 1} pepite.`, img:'eq_' + e.k, t:null, pick:0, i:q.id, z:'#' + e.id});
    }
    if (this.train && !this.ev('giudice')) {
      const free = !this.used.car || this.ab(p, 'benny');
      for (const mv of this.used.move ? [0] : [0, 1]) if (free) this.train.cars.forEach((c, i) => { const s = this.train.st[this.train.pos + mv - 1 - i]; if (!s || this.has(p, c.k) && c.k !== 'c_lumber' && c.k !== 'c_ghost' || !this.payable(p, s)) return;
        add('car', null, c.k, {l:`${mv ? 'Avanza e prendi' : 'Prendi'} ${CARDS[c.k].n}`, d:`${STATIONS[s].n}: ${STATIONS[s].d}. ${CARDS[c.k].d}`, i:mv * 10 + i, z:'#' + mv, t:null, pick:0}); });
      if (this.ab(p, 'sancho') && !this.used.sancho && !this.used.car && this.train.cars.length) A('sancho', {l:'Prendi un vagone gratis'});
      if (this.ab(p, 'zippy') && !this.used.zippy) A('zippy', {l:'Fai avanzare il treno'});
    }
    if (this.feats && !this.featDone && !p.dead1) for (const f of this.feats) if (this.canFeat(p, f)) add('feat', null, f.k, {l:'Impresa: ' + FEATS[f.k].n, d:FEATS[f.k].d, img:'f_' + f.k, t:null, pick:0});
    if (this.ev('dorothy') && !this.used.dor) add('ev', null, 'dorothy', {l:'Dorothy Rage: obbliga', d:EVENTS.dorothy.d, img:'ev_dorothy', t:o, pick:0});
    if (this.ev('rosa') && !this.used.rosa && o.length > 1) add('ev', null, 'rosa', {l:'Scambia posto a destra', d:EVENTS.rosa.d, img:'ev_rosa', t:null, pick:0});
    return out;
  }
  // --- azioni
  async act1(p, a) {
    const o = this.options(p).find(x => x.o === a.o), q = a.target == null ? null : this.ps[a.target], c = o.id ? this.own(p, o.id) : null, k = o.k;
    if (GIOCATE.includes(o.x)) this.played++;
    const free = q && a.pick && q.table.some(x => x.id === a.pick && PESI.includes(x.k)), fire = q ? q !== p && HOSTILE.has(k) || o.x === 'rimb' : false; if (free) this.blame(p, q, -1); else if (q && (fire || k === 'spara')) this.blame(p, q, 1, this.sheriff && q !== this.sheriff && o.t.includes(this.sheriff.id)); else if (q && q !== p && ['tequila', 'bicchierino', 'fantasma'].includes(k)) this.blame(p, q, -1);
    if (c && c.id === this.must) this.must = null;
    const bell = this.bell; const lay = async big => { this.toss(p, c.id); this.lastK = c.k; this.say(`${p.name}: ${big || o.l}${q ? ' su ' + (q === p ? 'se stesso' : q.name) : ''}.`); this.emit({t:'play', p:p.id, card:c, to:q ? q.id : undefined, big:big || CARDS[k].n, s:k}); await this.pause(1000); };
    switch (o.x) {
      case 'put': await this.put(p, c, q); break;
      case 'bang': case 'flower': if (o.x === 'flower') this.used.flower = 1; else if (this.shots >= this.limit(p)) { this.used.band = 1; this.spend(p, this.on(p, 'bandoliera'), 1); } else this.shots++;
        if (this.dist(p, q) >= 2) this.did.add('wilhelm'); await lay('Bang!'); this.brown = 'spara'; await this.toll(p, q); await this.shoot(p, q, {card:c, bang:1, solo:1}); break;
      case 'dbl': { this.shots++; const x = p.hand.find(z => z.k === 'spara' && z !== c); this.toss(p, x.id); await lay('Doppio Bang!'); await this.shoot(p, q, {card:c, bang:1, solo:1, need:2}); break; }
      case 'rimb': { this.shots++; const t = this.own(q, a.pick); await lay('Rimbalzo!'); const ids = this.misses(q).filter(z => z !== t).map(z => z.id), m = ids.length && await this.cards(q, `${p.name} mira a ${CARDS[t.k].n}: la proteggi?`, ids, 1, {pass:'Lasciala', hint:() => U(t) > 5 ? {ids:[this.low(q, ids)[0]]} : {}}); if (m) await this.useMiss(q, m[0], c); else await this.strip(p, q, t.id); break; }
      case 'spot': this.used.spot = 1; await lay('Gatling!'); await this.fx(p, 'mitraglia', null, 0, c); break;
      case 'will': this.used.will = 1; await lay('Emporio'); await this.fx(p, 'bottega', null, 0, null); break;
      case 'rose': this.used.rose = 1; await lay('Panico!'); await this.fx(p, 'scippo', q, a.pick, null); break;
      case 'jose': this.used.jose = (this.used.jose || 0) + 1; this.toss(p, c.id); this.emit({t:'play', p:p.id, card:c}); this.draw(p, 2); break;
      case 'gold': await lay('Birra per l\'oro'); p.gold++; this.emit({t:'gold', p:p.id}); await this.beerBy(p); break;
      case 'lee': this.used.lee = 1; await lay(CARDS[k].n + ' bis!'); if (k === 'spara') await this.shoot(p, q, {solo:1}); else await this.fx(p, k, q, a.pick, null, 1); break;
      case 'sacco': if (LIMIT.includes(k)) this.shots++; await lay(CARDS[k].n); if (k === 'spara') await this.shoot(p, q, {card:c, solo:1}); else await this.fx(p, k, q, a.pick, c); break;
      case 'card': if (LIMIT.includes(k)) this.shots++; await lay(); this.brown = this.used.lee ? this.brown : k; await this.fx(p, k, q, a.pick, c); break;
      case 'bag': this.toss(p, c.id); this.say(`${p.name}: ${o.l}.`); this.emit({t:'play', p:p.id, card:c, to:q.id, big:CARDS[k].n, s:k}); await this.pause(900); if (k === 'spara') await this.shoot(p, q); else await this.fx(p, k, q, a.pick, null); break;
      case 'use': await this.use(p, c, q, a.pick); break;
      case 'ab': await this.ability(p, k, q, a.pick); break;
      case 'buy': { const e = this.shop.splice(o.i, 1)[0], pr = this.price(p, e); if (pr < EQUIP[e.k].c) this.used.luz = 1; p.gold -= pr; this.stock(); this.say(`${p.name} compra ${EQUIP[e.k].n}.`); await this.look({t:'buy', p:p.id, k:e.k, z:k, to:q ? q.id : undefined}, 20000); await this.equip(p, e, k, q, a.pick); break; }
      case 'junk': { const v = this.ps[o.i], i = v.eq.findIndex(e => '#' + e.id === o.o.slice(o.o.lastIndexOf('#'))), e = v.eq.splice(i, 1)[0]; p.gold -= EQUIP[e.k].c + 1; this.eqPile.push(e); this.blame(p, v); this.say(`${p.name} fa scartare ${EQUIP[e.k].n} a ${v.name}.`); await this.look({t:'junk', p:p.id, to:v.id, k:e.k}, 20000); break; }
      case 'car': { const mv = o.i >= 10, i = o.i % 10, s = this.train.st[this.train.pos + mv - 1 - i]; this.used.car = 1; const car = this.train.cars[i]; let end = false; if (mv) { this.used.move = 1; end = await this.moveTrain(p, 1); }
        await this.payStation(p, s); if (p.alive) await this.takeCar(p, car); if (end) await this.lastStop(p, 1); break; }
      case 'feat': await this.doFeat(p, k); break;
      case 'ev': if (k === 'rosa') { this.used.rosa = 1; const r = this.after(p, -1), S = this.seats, i = S.indexOf(p.id), j = S.indexOf(r.id); [S[i], S[j]] = [S[j], S[i]]; r.skip = true; this.say(`${p.name} cambia posto con ${r.name}, che salterà il turno.`); this.emit({t:'note', p:r.id, x:'Salta il turno'}); await this.pause(900); }
        else { this.used.dor = 1; await this.dorothy(p, q); } break;
    }
    if (bell != null && ['card', 'bang', 'use', 'put'].includes(o.x) && !(c && c.k === 'campanile')) this.bell = null;
    await this.pause(400);
  }
  async toll(p, q) { if (this.L(q, 'ombra') && p.hand.length) { const a = await this.cards(p, 'Paul Regret: scarta una carta in più', p.hand.map(c => c.id), 1); this.toss(p, a[0]); this.emit(); } }
  async put(p, c, q) {
    const D = CARDS[c.k], who = q || p; this.take(p, c.id); this.lastK = c.k; this.say(`${p.name}: ${D.n}${q ? ' su ' + (q === p ? 'se stesso' : q.name) : ''}.`);
    if (c.k === 'fantasma') { who.alive = true; who.ghost = 'card'; who.hp = 0; }
    if (D.w) { const w = who.table.find(W); if (w) this.toss(who, w.id); }
    if (D.b === 'v') c.t = this.tn; if (D.b === 'o') c.chg = 3; who.table.push(c);
    this.emit({t:'play', p:p.id, card:c, to:who.id, s:c.k}); await this.pause(800);
    if (this.ab(p, 'kisch')) for (const x of this.alive) for (const t of x.table.filter(t => t.k === c.k && t !== c)) this.toss(x, t.id);
    if (D.b === 'b') await this.charge(p, 1);
    if (D.b !== 'v') for (const x of this.others(p)) if (this.ab(x, 'preacher') && this.charges(x) >= 2 && await this.may(x, 'Paghi 2 cariche per pescare una carta?', 'Pesca', () => 1)) { this.payChg(x, 2); this.draw(x, 1); }
  }
  async mass(p, title) { const l = this.others(p); if (this.ab(p, 'blaze') && p.id === this.turn && l.length > 1) { const x = await this.who(p, `${title}: chi escludi?`, l, {good:1, pass:'Nessuno', min:0}); return l.filter(q => q !== x); } return l; }
  // effetti. c = carta marrone fisica che li produce (null se viene da un'abilità)
  async fx(p, k, q, pick, c, rep) {
    const n = CARDS[k] ? CARDS[k].n : k;
    if (q && c && k !== 'mira' && k !== 'sventagliata' && !['colpo', 'flintlock', 'pugno', 'springfield', 'tomahawk', 'knife'].includes(k) && q !== p && await this.shield(q, c, p, true)) return;
    const cost = async () => { if (!p.hand.length) return; const a = await this.cards(p, `${n}: scarta anche un'altra carta`, p.hand.map(x => x.id), 1); this.toss(p, a[0]); this.emit(); };
    if (COST.includes(k)) await cost();
    const S = {card:c, solo:1};
    switch (k) {
      case 'birra': this.heal(p, this.ab(p, 'joe') ? 2 : 1); await this.beerBy(p); break;
      case 'giro': for (const x of this.alive) this.heal(x); break;
      case 'carovana': case 'cassaforte': this.draw(p, k === 'carovana' ? 2 : 3); if (!rep) await this.nextWild(p); break;
      case 'scippo': case 'conestoga': case 'ragtime': case 'c_passenger': await this.strip(p, q, pick, true); break;
      case 'sgambetto': case 'cancan': await this.strip(p, q, pick, false); break;
      case 'mitraglia': case 'howitzer': if (k === 'mitraglia') await this.pause(700); for (const x of await this.mass(p, n)) if (x.alive && !(c && k === 'mitraglia' && await this.shield(x, c, p))) await this.shoot(p, x); break;
      case 'agguato': for (const x of await this.mass(p, n)) if (x.alive && !this.on(x, 'c_prisoner') && !(c && await this.shield(x, c, p)) && !await this.giveShot(x, 'Indiani! Scarta un Bang!', p.id)) await this.hurt(x, 1, p, {card:c}); break;
      case 'duello': { let x = q, y = p; while (await this.giveShot(x, `Duello con ${y.name}: rispondi con un Bang!`, y.id)) [x, y] = [y, x];
        this.say(`${x.name} perde il duello.`); if (x.id === this.turn) this.did.add('ballata'); await this.hurt(x, 1, x === p ? null : p, {card:c}); break; }
      case 'bottega': { this.centre = []; const l = [p, ...await this.mass(p, n)]; for (const _ of l) { const t = this.top(); if (t) this.centre.push(t); }
        // scoperte per tutti: si vede chi prende cosa
        const E = this.emp = {cards:this.centre.map(t => ({id:t.id, k:t.k, c:t.c, v:t.v})), who:this.centre.map(() => null), now:p.id}; this.emit(); await this.pause(900);
        for (const x of l) { if (!this.centre.length) break; E.now = x.id; this.emit(); const t = await this.pick(x, 'Emporio: scegli una carta', this.centre); this.centre.splice(this.centre.indexOf(t), 1); x.hand.push(t); this.say(`${x.name} prende ${CARDS[t.k].n}.`); E.who[E.cards.findIndex(y => y.id === t.id)] = x.id; this.emit({t:'took', p:x.id, card:t}); await this.pause(900); }
        E.now = null; this.emit(); await this.pause(2000); this.pile.push(...this.centre); this.centre = null; this.emp = null; this.emit(); break; }
      case 'pugno': case 'springfield': case 'tomahawk': case 'colpo': case 'flintlock': {
        let l = [q]; if (k === 'colpo') while (this.charges(p) >= 1) { const r = this.reach(p, 'spara').filter(x => !l.includes(x)); const x = r.length && await this.who(p, 'Paghi 1 carica per un altro bersaglio?', r, {pass:'Basta così', min:.3}); if (!x) break; this.payChg(p, 1); this.blame(p, x); l.push(x); }
        for (const x of l) { const hit = await this.shoot(p, x, {card:c, solo:l.length < 2}); if (k === 'flintlock' && !hit && p.alive && c && this.charges(p) >= 2 && await this.may(p, 'Flintlock: paghi 2 cariche per riprenderla?', 'Riprendila', () => 1, k)) { this.payChg(p, 2); this.back(p, c); } } break; }
      case 'knife': await this.shoot(p, q, S); if (p.alive && await this.flip(p, 'Knife Revolver', x => x.v >= 11) && c) this.back(p, c); break;
      case 'rissa': for (const x of await this.mass(p, n)) if (x.hand.length + x.table.length && !(c && await this.shield(x, c, p))) { const o = [...x.hand.length ? [{v:'hand', l:'Dalla mano'}] : [], ...x.table.map(t => ({v:t.id, l:CARDS[t.k].n, k:t.k}))]; await this.strip(p, x, await this.choose(p, `Rissa: cosa scarta ${x.name}?`, o, () => this.best(p, x)), false); } break;
      case 'tequila': case 'bicchierino': this.heal(q); break;
      case 'whisky': this.heal(p, 2); break;
      case 'bandidos': for (const x of await this.mass(p, n)) { if (c && await this.shield(x, c, p)) continue; const m = Math.min(2, x.hand.length); if (m) { const a = await this.cards(x, `Bandidos: scarta ${m} cart${m > 1 ? 'e' : 'a'} o perdi 1 vita`, x.hand.map(t => t.id), m, {pass:'Perdi 1 vita', hint:() => x.hp > 2 && x.hand.length < 4 ? {} : {ids:this.low(x, x.hand.map(t => t.id)).slice(0, m)}}); if (a) { a.forEach(i => this.toss(x, i)); this.emit(); continue; } } await this.hurt(x, 1, p, {card:c}); } break;
      case 'mira': { const b = this.bangs(p), a = await this.cards(p, 'Mira: con quale Bang! spari?', b.map(x => x.id), 1); const t = a && this.own(p, a[0]); if (!t) break; this.toss(p, t.id); this.emit({t:'play', p:p.id, card:t, to:q.id, s:'spara'}); await this.pause(600); if (this.dist(p, q) >= 2) this.did.add('wilhelm'); await this.toll(p, q); await this.shoot(p, q, {card:t, bang:1, solo:1, dmg:2}); break; }
      case 'poker': { const got = []; for (const x of await this.mass(p, n)) if (x.hand.length && !(c && await this.shield(x, c, p))) { const t = await this.shed(x, 'Poker: scarta una carta', 'poker'); got.push(t); await this.pause(300); }
        if (got.length && !got.some(t => t.v === 14)) for (let i = 0; i < 2 && got.length; i++) { const t = await this.pick(p, 'Poker: quale carta prendi?', got, {pass:'Basta'}); if (!t) break; got.splice(got.indexOf(t), 1); this.back(p, t); } else if (got.length) this.say('C\'è un Asso: niente bottino.'); break; }
      case 'sventagliata': { if (!(await this.shield(q, c, p, false))) await this.shoot(p, q); const l = this.others(q).filter(x => x !== p && this.dist(q, x) <= 1), x = q.alive ? await this.who(p, 'Sventagliata: chi colpisci anche?', l) : null; if (x) { this.blame(p, x); await this.shoot(p, x); } break; }
      case 'tornado': for (const x of [p, ...await this.mass(p, n)]) { if (x !== p && c && await this.shield(x, c, p)) continue; await this.shed(x, 'Tornado: scarta una carta'); this.draw(x, 2); } break;
      case 'ultimogiro': this.heal(p); break;
      case 'carovana2': this.draw(p, 2); if (this.charges(p) >= 2 && await this.may(p, 'Paghi 2 cariche per pescarne un\'altra?', 'Paga', () => 1, k)) { this.payChg(p, 2); this.draw(p, 1); } break;
      case 'cicchetto': this.heal(p); while (p.hp < p.max && this.charges(p) >= 3 && await this.may(p, 'Paghi 3 cariche per un\'altra vita?', 'Paga', () => 1, k)) { this.payChg(p, 3); this.heal(p); } break;
      case 'freccia': { const l = [q]; while (this.charges(p) >= 1) { const x = await this.who(p, 'Paghi 1 carica per un altro bersaglio?', this.others(p).filter(y => !l.includes(y)), {pass:'Basta così', min:.3}); if (!x) break; this.payChg(p, 1); this.blame(p, x); l.push(x); }
        for (const x of l) if (x.alive && !(x !== q && await this.shield(x, c, p)) && !await this.giveShot(x, 'Freccia: scarta un Bang!', p.id)) await this.hurt(x, 1, p, {card:c}); break; }
      case 'ricarica': await this.charge(p, 3); break;
      case 'ruggine': { let m = 0; for (const x of this.others(p)) { if (c && await this.shield(x, c, p)) continue; if (x.chg) { x.chg--; m++; } for (const t of x.table.filter(y => y.chg)) { m++; if (this.spend(x, t, 1)) { this.emit({t:'boom', p:x.id}); await this.hurt(x, 2, null); } } } p.chg = Math.min(4, p.chg + m); break; }
      case 'squaw': { const t = await this.strip(p, q, pick, false); if (t && this.charges(p) >= 2 && await this.may(p, 'Paghi 2 cariche per prenderla in mano?', 'Prendila', () => U(t) > 5, t.k)) { this.payChg(p, 2); this.back(p, t); } break; }
      case 'mostwanted': this.draw(p, 1); { const l = []; for (const x of [p, ...await this.mass(p, n)]) if (!(x !== p && c && await this.shield(x, c, p)) && !await this.flip(x, n, y => this.suit(y) !== 'b')) l.push(x); for (const x of l) await this.hurt(x, 1, p, {card:c}); } break;
      case 'prossima': this.draw(p, 1); if (this.train && await this.moveTrain(p, 1)) await this.lastStop(p, 1); break;
      case 'vapore': if (this.train) { while (!await this.moveTrain(p, 1)); await this.lastStop(p, await this.choose(p, `${LOCO[this.train.loco].n}: raddoppi o annulli l'effetto?`, [{v:2, l:'Raddoppia'}, {v:0, l:'Annulla'}], () => this.train.loco === 'l_leland' ? 2 : p.hp > 2 ? 2 : 0)); } break;
      case 'rapina': for (const t of q.table.slice()) { if (!q.alive) break; if (!q.table.includes(t)) continue; const v = await this.choose(q, `Rapina: scarti ${CARDS[t.k].n} o ti spara?`, [{v:'x', l:'Scarto ' + CARDS[t.k].n, k:t.k}, {v:'b', l:'Mi prendo il Bang!'}], () => this.misses(q).length || U(t) > 6 && q.hp > 2 ? 'b' : 'x'); if (v === 'x') { this.toss(q, t.id); this.emit({t:'play', p:q.id, card:t}); await this.pause(400); } else await this.shoot(p, q); } break;
      case 'scambio': { const mine = p.table.slice(), l = this.others(p).filter(x => x.table.length); if (!mine.length || !l.length) break; const m = await this.pick(p, 'Scambio: quale tua carta dai?', mine, {hint:() => ({id:mine.sort((a, b) => U(a) - U(b))[0].id})}), x = await this.who(p, 'Con chi scambi?', l), t = await this.pick(p, `Quale carta di ${x.name} prendi?`, x.table, {}); this.blame(p, x);
        if (p === this.sheriff && t.k === 'gattabuia' || x === this.sheriff && m.k === 'gattabuia') { this.say('Lo Sceriffo non può finire in Prigione.'); break; }
        this.take(p, m.id); this.take(x, t.id); for (const [w, y] of [[p, t], [x, m]]) { if (W(y)) { const old = w.table.find(W); if (old) this.toss(w, old.id); } if (this.has(w, y.k)) this.drop(y); else w.table.push(y); } this.emit({t:'steal', p:p.id, from:x.id}); break; }
      case 'serbatoio': if (this.train && this.train.cars.length) { const t = await this.pick(p, 'Serbatoio: quale vagone prendi?', this.train.cars); await this.takeCar(p, t); } break;
    }
  }
  best(p, q) { const t = q.table.filter(c => !PESI.includes(c.k)).sort((a, b) => U(b) - U(a))[0]; return t && (U(t) > 5 || !q.hand.length) ? t.id : q.hand.length ? 'hand' : (t || q.table[0]).id; }
  async use(p, c, q, pick) {
    const k = c.k, D = CARDS[k]; this.say(`${p.name} usa ${D.n}${q ? ' su ' + q.name : ''}.`);
    if (D.b === 'o') this.spend(p, c, D.q); else if (k !== 'c_sleeper') this.toss(p, c.id);
    this.emit({t:'play', p:p.id, card:c, to:q ? q.id : undefined, big:D.n, s:k}); await this.pause(1000);
    switch (k) {
      case 'borraccia': case 'fusto': this.heal(p); break; case 'pony': this.draw(p, 3); break; case 'assomanica': this.draw(p, 1); break;
      case 'derringer': await this.shoot(p, q); this.draw(p, 1); break; case 'caccia': case 'pepperbox': case 'pugnale': await this.shoot(p, q); break;
      case 'campanile': this.bell = p.id; break; case 'frusta': await this.strip(p, q, pick, false); break; case 'grimaldello': await this.strip(p, q, 'hand', true); break;
      case 'c_cattle': { const t = await this.pick(p, 'Quale carta riprendi dagli scarti?', this.pile.slice(-3)); if (t) this.back(p, t); break; }
      case 'c_circus': for (const x of await this.mass(p, D.n)) if (x.table.length) { const t = await this.pick(x, 'Circus Wagon: scarta una carta in gioco', x.table, {hint:() => ({id:x.table.slice().sort((a, b) => U(a) - U(b))[0].id})}); this.emit({t:'play', p:x.id, card:this.toss(x, t.id)}); await this.pause(300); } break;
      case 'c_coal': { this.draw(p, 1); const l = this.alive.filter(x => x.table.some(t => B(t) === 'w')); const x = await this.who(p, 'A chi scarti un vagone?', l); if (x) await this.strip(p, x, (await this.pick(p, 'Quale vagone?', x.table.filter(t => B(t) === 'w'))).id, false); break; }
      case 'c_express': this.extra = 'express'; for (const t of p.hand.slice()) this.toss(p, t.id); this.ended = true; break;
      case 'c_lounge': { const l = [this.cars.pop(), this.cars.pop()].filter(Boolean); if (!l.length) break; const m = p === this.sheriff && l.some(t => t.k === 'c_ghost') ? l.find(t => t.k !== 'c_ghost') : await this.pick(p, 'Quale vagone tieni?', l); if (m) await this.takeCar(p, m, 1); const r = l.find(t => t !== m); if (r) { const l2 = this.others(p).filter(x => !this.has(x, r.k) && !(r.k === 'c_ghost' && x === this.sheriff)), x = await this.who(p, `A chi dai ${CARDS[r.k].n}?`, l2, {good:r.k !== 'c_lumber'}); if (x) x.table.push(r); else this.drop(r); } this.emit(); break; }
      case 'c_mail': { this.draw(p, 3); const a = await this.cards(p, 'Mail Car: quale carta dai via?', p.hand.map(x => x.id), 1); if (!a) break; const x = await this.who(p, 'A chi la dai?', this.others(p), {good:1}); if (x) { x.hand.push(this.take(p, a[0])); this.emit({t:'steal', p:x.id, from:p.id}); } break; }
      case 'c_sleeper': { this.used.sleeper = 1; const l = p.table.filter(x => x !== c && blue(x)), t = await this.pick(p, 'Quale carta blu scarti come Bang!?', l, {hint:() => ({id:l.sort((a, b) => U(a) - U(b))[0].id})}); this.toss(p, t.id); await this.shoot(p, q); break; }
      default: await this.fx(p, k, q, pick, null);
    }
  }
  async ability(p, k, q) {
    const u = this.used, two = async () => (await this.cards(p, 'Scarta 2 carte', p.hand.map(c => c.id), 2)).forEach(i => this.toss(p, i)), name = k === 'sid' ? 'Sid Ketchum' : (CHARS[k] || EQUIP[k]).n;
    this.say(`${p.name} usa ${name}.`); const gun = async () => { this.emit({t:'shot', p:p.id, to:q.id}); await this.pause(700); await this.shoot(p, q); };
    switch (k) {
      case 'cerotto': await two(); this.heal(p); break; case 'sid': u.sid = 1; await gun(); break;
      case 'wengam': await this.hurt(p, 1, null); this.draw(p, 2); break; case 'doc': u.doc = 1; await two(); await gun(); break;
      case 'flint': { u.flint = 1; const a = await this.cards(p, `Quale carta dai a ${q.name}?`, p.hand.map(c => c.id), 1), c = this.take(p, a[0]); for (let i = 0; i < 2 && q.hand.length; i++) await this.strip(p, q, 'hand', true); q.hand.push(c); this.blame(p, q); break; }
      case 'mexicali': u.mex = 1; this.payChg(p, 2); await gun(); break; case 'jacky': p.gold -= 2; await gun(); break;
      case 'bass': { u.bass = 1; const a = await this.cards(p, 'Scarta 1 carta', p.hand.map(c => c.id), 1); this.toss(p, a[0]); await this.charge(p, 2); break; }
      case 'frankie': { u.fra = 1; const o = []; for (const x of this.alive) { if (x !== p && x.chg) o.push({v:'c' + x.id, l:x.name, ch:x.ch, f:this.foe(p, x)}); for (const c of x.table) if (c.chg) o.push({v:c.id, l:`${CARDS[c.k].n} (${x.name})`, k:c.k, f:this.foe(p, x)}); }
        const v = await this.choose(p, 'Da dove prendi la carica?', o, () => o.slice().sort((a, b) => b.f - a.f)[0].v); p.chg++; if (v[0] === 'c') this.ps[+v.slice(1)].chg--; else { const x = this.alive.find(y => this.own(y, v)); if (this.spend(x, this.own(x, v), 1)) await this.hurt(x, 2, null); } break; }
      case 'ringo': u.ringo = 1; for (let i = 0; i < 2 && p.chg; i++) { const l = p.table.filter(c => c.chg && c.chg < 4); if (!l.length) break; const c = await this.pick(p, 'Su quale carta sposti la carica?', l, {pass:'Basta'}); if (!c) break; c.chg++; p.chg--; } break;
      case 'josh': { p.gold -= 2; const e = this.eqTop(); if (!e) break; await this.look({t:'buy', p:p.id, k:e.k}, 20000); const m = this.uses(p, e.k); if (!m.length) { this.eqPile.push(e); break; }
        const v = await this.choose(p, EQUIP[e.k].n + ': come lo usi?', m.map((x, i) => ({v:i, l:x[1] || EQUIP[e.k].n, k:CARDS[x[0]] && x[0] !== e.k ? x[0] : 'eq_' + e.k})), () => 0), [z, , t, pk] = m[v]; const x = t ? await this.who(p, 'Su chi?', t, {good:z === 'bicchierino'}) : null; await this.equip(p, e, z, x, x && pk ? this.best(p, x) : 0); break; }
      case 'raddie': u.raddie = (u.raddie || 0) + 1; p.gold--; this.draw(p, 1); break; case 'setaccio': u.seta = (u.seta || 0) + 1; p.gold--; this.draw(p, 1); break; case 'zaino': p.gold -= 2; this.heal(p); break;
      case 'sancho': { u.sancho = u.car = 1; const l = this.train.cars.filter(c => !this.has(p, c.k)); if (l.length) await this.takeCar(p, await this.pick(p, 'Quale vagone prendi?', l)); break; }
      case 'zippy': u.zippy = 1; if (await this.moveTrain(p, 1)) await this.lastStop(p, 1); break;
    }
  }

  // --- Gold Rush
  eqTop() { if (!this.eqDeck.length) { this.eqDeck = this.shuffle(this.eqPile); this.eqPile = []; } return this.eqDeck.pop(); }
  stock() { while (this.shop.length < 3) { const e = this.eqTop(); if (!e) break; this.shop.push(e); } }
  price(p, e) { return Math.max(0, EQUIP[e.k].c - (this.ab(p, 'luzena') && !this.used.luz)); }
  uses(p, k) { // modi di usare un equipaggiamento: [effetto, etichetta, bersagli, pick]
    const R = z => this.reach(p, z);
    if (k === 'bottiglia') return [['scippo', 'Bottiglia: Panico!', R('scippo'), 1], ...p.hp < p.max && !p.ghost && this.real.length > 2 && !this.ev('reverendo') ? [['birra', 'Bottiglia: +1 vita', null]] : [], ['spara', 'Bottiglia: Bang!', R('spara')]].filter(x => !x[2] || x[2].length);
    if (k === 'complice') return [['bottega', 'Complice: Emporio', null], ['duello', 'Complice: Duello', R('duello')], ['sgambetto', 'Complice: Cat Balou', R('sgambetto'), 1]].filter(x => !x[2] || x[2].length);
    if (k === 'bicchierino') { const t = R(k); return t.length ? [[k, '', t]] : []; }
    if (k === 'ricercato') return [[k, '', this.alive.filter(q => !this.got(q, k))]];
    if (EQUIP[k].b === 'n' && this.got(p, k)) return []; return [[k, '', null]];
  }
  async equip(p, e, k, q, pick) {
    if (EQUIP[e.k].b === 'n') { (q || p).eq.push(e); this.emit(); return; }
    this.eqPile.push(e);
    if (k === 'spara') return this.shoot(p, q); if (k === 'birra') return this.heal(p);
    if (k === 'corsaoro') { this.heal(p, 9); this.extra = 'oro'; this.ended = true; return; }
    if (k === 'union') return this.draw(p, 4);
    if (k === 'rum') { const s = new Set(); for (let i = 0; i < 4; i++) { const c = this.top(); if (!c) break; s.add(this.suit(c)); this.pile.push(c); this.emit({t:'flip', p:p.id, card:c, ok:true, why:'Rum'}); await this.pause(1100); } this.did.add('yooma'); return this.heal(p, s.size); }
    return this.fx(p, k, q, pick, null);
  }

  // --- treno. Il vagone i è accoppiato alla stazione pos-1-i
  newTrain(loco) { this.shuffle(this.cars); const cars = []; while (cars.length < 3 && this.cars.length) cars.push(this.cars.pop()); this.train = {loco, pos:0, st:this.shuffle(Object.keys(STATIONS)).slice(0, this.ps.length), cars}; }
  async moveTrain(p) { // true = capolinea
    this.train.pos++; this.emit({t:'train'}); await this.pause(900); const end = this.train.pos >= this.train.st.length;
    for (const q of this.others(p)) if (this.ab(q, 'shade') && q.id !== this.turn && q.hand.length) { const a = await this.cards(q, 'Il treno avanza: cambi una carta?', q.hand.map(c => c.id), 1, {pass:'No', hint:() => { const i = this.low(q, q.hand.map(c => c.id))[0]; return U(this.own(q, i)) < 6 ? {ids:[i]} : {}; }}); if (a) { this.toss(q, a[0]); this.draw(q, 1); } }
    if (end) for (const q of this.alive) if (this.ab(q, 'manuelita')) this.draw(q, 2);
    return end;
  }
  async lastStop(p, times) {
    const l = this.train.loco; if (times) { this.say(`Capolinea! ${LOCO[l].n}.`); this.emit({t:'note', p:p.id, x:'Capolinea!'}); await this.pause(800); }
    for (let i = 0; i < times; i++) { if (l === 'l_leland') { if (p.alive) await this.fx(p, 'bottega', null, 0, null); } else for (const q of [p, ...await this.mass(p, 'Ironhorse')]) await this.shoot(null, q); }
    this.cars.push(...this.train.cars); this.newTrain(l === 'l_iron' ? 'l_leland' : 'l_iron'); this.emit({t:'train'}); await this.pause(500);
  }
  payFor(p, s) { const all = [...p.hand, ...p.table], f = {s_boom:c => c.k === 'spara', s_catico:c => c.k === 'sgambetto' || c.k === 'scippo', s_creepy:c => c.c !== 'x' && this.suit(c) === 'b', s_crown:c => c.k === 'birra', s_death:blue, s_dodge:c => c.k === 'schivata', s_fort:c => c.v >= 10, s_frisco:c => c.c !== 'x' && this.suit(c) === 'g', s_miner:c => c.c !== 'x' && this.suit(c) === 'y', s_tafe:c => c.c !== 'x' && this.suit(c) === 'r', s_virginia:() => 1, s_yooma:c => c.v >= 2 && c.v <= 9}[s]; return all.filter(f || (() => 0)); }
  payable(p, s) { return s === 's_tomb' ? p.hp > 1 : this.payFor(p, s).length >= (s === 's_virginia' ? 2 : 1); }
  async payStation(p, s) { if (s === 's_tomb') return this.hurt(p, 1, null); const k = s === 's_virginia' ? 2 : 1, ids = this.payFor(p, s).map(c => c.id), a = await this.cards(p, `${STATIONS[s].n}: ${STATIONS[s].d}`, ids, k); (a || []).forEach(i => this.toss(p, i)); this.emit(); }
  async takeCar(p, c, free) { const T = this.train, i = T.cars.indexOf(c); if (i >= 0) { T.cars.splice(i, 1); if (this.cars.length) T.cars.push(this.cars.pop()); } else if (!free) { this.gain(p, c); return; }
    let who = p; if (c.k === 'c_ghost' || c.k === 'c_lumber') { const l = this.alive.filter(q => !this.has(q, c.k) && !(c.k === 'c_ghost' && q === this.sheriff)); who = await this.who(p, `${CARDS[c.k].n}: davanti a chi?`, l, {good:c.k === 'c_ghost'}); if (!who) return this.drop(c); }
    this.say(`${p.name} prende ${CARDS[c.k].n}.`); if (this.has(who, c.k)) this.drop(c); else who.table.push(c); this.emit({t:'car', p:who.id, card:c}); await this.pause(700); }

  // --- Legends
  newFeat() { if (!this.featDeck.length) { this.featDeck = this.shuffle(this.featOut); this.featOut = []; } const k = this.featDeck.pop(); if (k) this.feats.push({k, by:{}}); return k; }
  canFeat(p, f) {
    if (p.leg ? !this.prey(p).length && !this.L(p, 'dito') : f.by[p.id] || p.fame < 1) return false; const H = k => p.hand.some(c => c.k === k);
    if (this.did.has(f.k)) return true;
    return {bottiglia:() => H('birra'), mulino:() => H('spara'), compagnia:() => this.lastK && H(this.lastK), eroe:() => p.table.some(blue), uomo:() => p.hp > 1 && !p.ghost, frontiera:() => true, mille:() => p.hand.some(m => m.k === 'schivata' && p.hand.some(c => c !== m && c.c === m.c))}[f.k]?.() || false;
  }
  prey(p) { return this.others(p).filter(q => q.leg && (q.hp > 1 || this.L(p, 'macigno'))); }
  async doFeat(p, k) {
    if (!this.did.has(k)) { const D = k2 => this.emit({t:'play', p:p.id, card:this.toss(p, p.hand.find(c => c.k === k2).id)});
      if (k === 'bottiglia') D('birra'); if (k === 'mulino') D('spara'); if (k === 'compagnia') D(this.lastK); if (k === 'uomo') { await this.hurt(p, 1, null); if (!p.alive) return; }
      if (k === 'frontiera') { for (const c of p.hand.slice()) this.toss(p, c.id); this.emit(); }
      if (k === 'eroe') { const l = p.table.filter(blue), c = await this.pick(p, 'Quale carta blu scarti?', l, {hint:() => ({id:l.sort((a, b) => U(a) - U(b))[0].id})}); this.toss(p, c.id); this.emit(); } }
    await this.featWon(p, k);
  }
  async featWon(p, k) {
    const f = this.feats.find(x => x.k === k); this.featDone = true; this.say(`${p.name} compie l'Impresa ${FEATS[k].n}.`); await this.look({t:'feat', p:p.id, k}, 7000);
    if (!p.leg) return this.fame(p, f, 2);
    const l = this.prey(p), o = [...l.map(q => ({v:q.id, l:q.name, ch:q.ch})), ...this.L(p, 'dito') && this.reach(p, 'spara').length ? [{v:'b', l:'Bang! gratis'}] : []];
    this.feats.splice(this.feats.indexOf(f), 1); this.featOut.push(k); this.newFeat(); if (!o.length) return;
    const v = await this.choose(p, 'A quale Leggenda togli 1 vita?', o, () => o.filter(x => x.v !== 'b').sort((a, b) => this.foe(p, this.ps[b.v]) - this.foe(p, this.ps[a.v])).map(x => x.v)[0] ?? 'b');
    if (v === 'b') return this.shoot(p, await this.who(p, 'A chi spari?', this.reach(p, 'spara'))); this.blame(p, this.ps[v]); await this.hurt(this.ps[v], 1, p, {feat:1});
  }
  async fame(p, f, n) { n = Math.min(n, p.fame); f.by[p.id] = n; p.fame -= n; if (!p.fame) { p.leg = true; if (p.hp < 3 && !p.ghost) p.hp = 3; this.say(`${p.name} diventa una Leggenda!`); await this.look({t:'legend', p:p.id}, 7000); } else this.emit(); }
  async boast(p) {
    if (!this.feats || this.featDone || p.leg || p.fame < 1 || p.ghost) return; this.newFeat();
    if (this.feats.length > 4) { const s = f => Object.values(f.by).reduce((a, b) => a + b, 0), m = Math.max(...this.feats.map(s)), l = this.feats.filter(f => s(f) === m), k = await this.choose(p, 'Troppe Imprese: quale scarti?', l.map(f => ({v:f.k, l:FEATS[f.k].n, k:'f_' + f.k})), () => l[0].k); this.feats.splice(this.feats.findIndex(f => f.k === k), 1); this.featOut.push(k); }
    const l = this.feats.filter(f => !f.by[p.id]); if (!l.length) return; const k = await this.choose(p, 'Fine turno: quale Impresa vanti?', l.map(f => ({v:f.k, l:FEATS[f.k].n, k:'f_' + f.k})), () => l[0].k); this.say(`${p.name} si vanta: ${FEATS[k].n}.`); await this.fame(p, this.feats.find(f => f.k === k), 1);
  }

  // --- eventi
  async nextEvent() {
    if (!this.events.length) return; this.event = this.events.pop(); const E = EVENTS[this.event]; this.say(`Evento: ${E.n}. ${E.d}`); await this.look({t:'event', k:this.event}, 12000);
    if (this.event === 'dalton') for (const p of this.alive) { const l = p.table.filter(blue); if (l.length) { const c = await this.pick(p, 'I Dalton: quale carta blu scarti?', l, {hint:() => ({id:l.slice().sort((a, b) => U(a) - U(b))[0].id})}); this.emit({t:'play', p:p.id, card:this.toss(p, c.id)}); await this.pause(400); } }
    if (this.event === 'dottore') { const m = Math.min(...this.real.map(p => p.hp)); for (const p of this.real.filter(q => q.hp === m)) this.heal(p); await this.pause(500); }
    if (this.event === 'roulette') { const s = this.ps[this.first], l = s.alive ? [s, ...this.others(s)] : this.others(s); for (let i = 0; i < 40; i++) { const p = l[i % l.length], ids = p.hand.filter(c => c.k === 'schivata' || c.k === 'spara' && this.ab(p, 'zia')).map(c => c.id), a = ids.length && await this.cards(p, 'Roulette Russa: scarti un Mancato!?', ids, 1, {pass:'Perdi 2 vite'}); if (!a) { this.emit({t:'shot', p:p.id, to:p.id}); await this.hurt(p, 2, null); break; } this.emit({t:'play', p:p.id, card:this.toss(p, a[0])}); await this.pause(400); } }
    await this.settle();
  }
  async nextWild(p) {
    if (!this.wild.length) return; this.wws = this.wild.pop(); const E = EVENTS[this.wws]; this.say(`Wild West Show: ${E.n}. ${E.d}`); await this.look({t:'event', k:this.wws}, 12000);
    if (this.wws === 'helena' && await this.flip(p, 'Helena Zontero', c => this.red(c))) { const l = this.real.filter(q => q !== this.sheriff), r = this.shuffle(l.map(q => q.role)); l.forEach((q, i) => { q.role = r[i]; q.known = this.solo; }); this.forget(); this.say('I ruoli sono stati rimescolati.'); this.emit({t:'roles'}); await this.pause(1200); }
    if (this.wws === 'wildwest') this.checkWin();
  }
  async dorothy(p, q) {
    const ks = [...new Set([...this.deck, ...this.pile, ...this.ps.flatMap(x => x.hand)].map(c => c.k))].filter(k => !MISS.includes(k) && !['fuga', 'salvo'].includes(k)).sort((a, b) => CARDS[a].n < CARDS[b].n ? -1 : 1);
    const k = await this.choose(p, `Quale carta deve giocare ${q.name}?`, ks.map(x => ({v:x, l:CARDS[x].n, k:x})), () => 'spara'); this.say(`${p.name} ordina a ${q.name}: ${CARDS[k].n}!`);
    const c = q.hand.find(x => x.k === k); if (!c) { this.say(`${q.name} non ce l'ha e mostra la mano.`); this.emit({t:'show', p:q.id, cards:q.hand.slice()}); return this.pause(2400); }
    const save = [this.turn, this.shots, this.used, this.brown, this.lastK, this.must, this.suitOnly]; this.turn = q.id; this.shots = 0; this.used = {}; this.must = null; this.suitOnly = null;
    const o = this.options(q).find(x => x.id === c.id && x.k === k && ['bang', 'put', 'card'].includes(x.x));
    if (o) { const l = o.t && o.t.map(i => this.ps[i]), t = l && await this.who(p, `${CARDS[k].n}: su chi?`, l), a = {o:o.o}; if (t) { a.target = t.id; if (o.pick) a.pick = o.pick === 't' ? t.table[0].id : this.best(p, t); } await this.act1(q, a); } else { this.say('Ma non può giocarla.'); this.note(q, 'Non può'); }
    [this.turn, this.shots, this.used, this.brown, this.lastK, this.must, this.suitOnly] = save;
  }

  // --- turno
  async drawPhase(p) {
    if (this.ev('liquore') && p.hp < p.max && !p.ghost && await this.may(p, 'Liquore Forte: rinunci a pescare per 1 vita?', 'Bevi', () => p.hp < 2, 'ev_liquore')) return this.heal(p);
    if (this.ev('peyote')) { for (let i = 0; i < 30; i++) { const r = await this.choose(p, 'Peyote: la prossima carta è rossa o nera?', [{v:1, l:'Rossa'}, {v:0, l:'Nera'}], () => Math.random() < .5 ? 1 : 0), c = this.top(); if (!c) return; const ok = this.red(c) === !!r; this.emit({t:'flip', p:p.id, card:c, ok, why:'Peyote'}); await this.pause(1100); if (!ok) { this.pile.push(c); return; } p.hand.push(c); } return; }
    let n = this.ab(p, 'noface') ? 1 + Math.max(0, p.max - p.hp) : this.ab(p, 'pixie') ? 3 : p.ghost === 'temp' && this.ev('citta') ? 3 : 2;
    if (this.ab(p, 'tuco') && !p.table.some(blue)) n += 2; if (this.got(p, 'piccone')) n++; if (this.ev('sete')) n = 1; const plus = this.ev('treno') ? 1 : 0;
    const A = k => this.ab(p, k), f = this.feats && !this.featDone && !p.leg && p.fame && this.feats.find(x => x.k === 'pista' && !x.by[p.id]); let skip = false;
    if (f && await this.may(p, 'La pista dell\'Oregon: rinunci alla prima carta per l\'Impresa?', 'Rinuncia', () => p.hand.length > 2, 'f_pista')) { await this.featWon(p, 'pista'); skip = true; n--; }
    this.mine = this.ev('miniera');
    try {
      if (A('pat') && !skip) { const l = this.others(p).filter(q => q.table.length); if (l.length && await this.may(p, 'Prendi una carta in gioco invece di pescare?', 'Prendi dal tavolo', () => Math.random() < .75 && l.some(q => this.foe(p, q) > .3 && q.table.some(c => U(c) > 6)))) { const q = await this.who(p, 'Da chi?', l), c = await this.pick(p, 'Quale carta?', q.table); await this.strip(p, q, c.id, true); if (plus) this.draw(p, plus); return; } }
      if (A('evelyn')) { const hit = []; while (n > 0) { const l = this.reach(p, 'spara').filter(q => !hit.includes(q)), q = l.length && await this.who(p, `Rinunci a una carta (${n} rimaste) per un Bang!?`, l, {pass:'No, pesco', min:.9}); if (!q) break; hit.push(q); n--; this.blame(p, q); this.emit({t:'shot', p:p.id, to:q.id}); await this.pause(600); await this.shoot(p, q); if (!p.alive) return; } }
      const look = m => { const l = []; while (m-- > 0) { const c = this.top(); if (c) l.push(c); } return l; };
      if (A('claus') && n > 1) { const cs = look(this.alive.length + 1), keep = Math.min(2, n); const got = []; while (got.length < keep && cs.length) { const c = await this.pick(p, 'Claus: quale carta tieni?', cs); cs.splice(cs.indexOf(c), 1); got.push(c); } p.hand.push(...got); for (const q of this.others(p)) { if (!cs.length) break; const c = await this.pick(p, `Quale carta dai a ${q.name}?`, cs, {hint:() => ({id:cs.slice().sort((a, b) => (U(b) - U(a)) * (this.foe(p, q) > 0 ? -1 : 1))[0].id})}); cs.splice(cs.indexOf(c), 1); q.hand.push(c); this.emit({t:'draw', p:q.id, k:1}); } this.pile.push(...cs); this.emit({t:'draw', p:p.id, k:2}); n -= 2; }
      else if (A('tina') && n > 1) { if (p.leg) { this.draw(p, 3); n -= 2; const a = await this.cards(p, 'Vuoi dare una carta a qualcuno?', p.hand.map(c => c.id), 1, {pass:'No', hint:() => ({})}); if (a) { const q = await this.who(p, 'A chi?', this.others(p), {good:1}); q.hand.push(this.take(p, a[0])); this.emit({t:'steal', p:q.id, from:p.id}); } }
        else { const cs = look(3); if (cs.length === 3) { const c = await this.pick(p, 'Quale carta rimetti sul mazzo?', cs, {back:1}); cs.splice(cs.indexOf(c), 1); this.deck.push(c); } p.hand.push(...cs); this.emit({t:'draw', p:p.id, k:cs.length}); n -= 2; } }
      else if (A('asso') && p.leg) { let s = 0; for (let i = 0; i < 21 && s <= 21; i++) { const c = this.top(); if (!c) break; s += c.v === 14 ? 11 : Math.min(10, c.v); p.hand.push(c); this.emit({t:'flip', p:p.id, card:c, ok:true, why:`Black Jack: ${s}`}); await this.pause(800); } n = 0; }
      else if (A('lesta') && p.leg) { const q = await this.who(p, 'Di chi guardi la mano?', this.others(p).filter(x => x.hand.length)); if (q) { const c = await this.pick(p, `Mano di ${q.name}: quale prendi?`, q.hand); await this.strip(p, q, c.id, true); n--; } }
      else {
        if (!skip && A('remo') && this.pile.length) { const t = this.pile[this.pile.length - 1]; if (p.leg) { this.back(p, t); this.say(`${p.name} pesca anche dagli scarti.`); }
          else if (await this.may(p, `Prima carta: prendi ${CARDS[t.k].n} dagli scarti?`, 'Dagli scarti', () => U(t) >= 7, t.k)) { this.back(p, t); this.say(`${p.name} pesca dagli scarti.`); n--; } }
        if (!skip && A('lesta')) { const q = await this.who(p, 'Prima carta: dal mazzo o dalla mano di qualcuno?', this.others(p).filter(x => x.hand.length), {pass:'Dal mazzo', min:.5}); if (q) { await this.strip(p, q, 'hand', true); this.say(`${p.name} pesca dalla mano di ${q.name}.`); n--; } }
      }
      if (!p.alive) return;
      const before = p.hand.length; if (n > 0) this.draw(p, n); const sec = p.hand[before + (skip ? 0 : 1)];
      if (A('asso') && !p.leg && sec) { const ok = this.red(sec); this.emit({t:'flip', p:p.id, card:sec, ok, why:'Black Jack'}); await this.pause(1300); if (ok) this.draw(p, 1); }
      if (this.ev('legge') && sec) { this.must = sec.id; this.emit({t:'flip', p:p.id, card:sec, ok:true, why:'Legge del West'}); await this.pause(1300); }
      if (A('dutch') && this.exp.has('gold') && p.hand.length > before) { const l = p.hand.slice(before, before + 2), a = await this.cards(p, 'Scarta una delle carte pescate: prendi 1 pepita', l.map(c => c.id), 1); if (a) { this.toss(p, a[0]); p.gold++; } }
      if (plus) this.draw(p, plus);
    } finally { this.mine = false; }
  }
  async doTurn(p) {
    this.reset(); this.tn++; this.extra = null; this.ended = false; this.turn = p.id; this.emit({t:'turn', p:p.id}); await this.pause(900);
    if (this.ev('identita') && p.ch2 && !p.ghost && await this.may(p, `Nuova Identità: diventi ${CHARS[p.ch2].n} con 2 vite?`, 'Cambia', () => p.hp < 2, p.ch2)) { p.ch = p.ch2; p.ch2 = null; p.copy = null; p.grey = null; p.max = CHARS[p.ch].hp + (p === this.sheriff ? 1 : 0); p.hp = 2; this.say(`${p.name} ora è ${CHARS[p.ch].n}.`); this.emit({t:'note', p:p.id, x:'Nuova identità'}); }
    if (p.ch === 'vera' && !this.ev('sbornia')) { p.copy = null; const l = this.others(p).filter(q => q.ch !== 'vera'), v = l.length && await this.who(p, 'Di chi copi l\'abilità?', l); if (v) { p.copy = v.ch; this.note(p, CHARS[v.ch].n); } }
    if (p.ch === 'greygory') await this.disguise(p);
    if (this.ev('mezzogiorno')) await this.hurt(p, 1, null, {why:'noon'}); if (!p.alive) return;
    if (this.ev('pugnodi')) for (let i = p.hand.length; i-- > 0 && p.alive;) await this.shoot(null, p); if (!p.alive) return;
    if (this.ev('fratelli') && p.hp > 1) { const q = await this.who(p, 'Fratelli di Sangue: doni 1 vita a qualcuno?', this.others(p).filter(x => x.hp < x.max && !x.ghost), {good:1, pass:'No', min:p.hp > 3 ? .5 : 9}); if (q) { await this.hurt(p, 1, null); this.heal(q); } }
    const act = this.act(p);
    const d = act && p.table.find(c => c.k === 'dinamite');
    if (d) { if (await this.flip(p, 'Dinamite', c => !(this.suit(c) === 'b' && c.v >= 2 && c.v <= 9))) { this.take(p, d.id); let q = this.after(p); while (q !== p && this.has(q, 'dinamite')) q = this.after(q); q.table.push(d); this.say(`La Dinamite passa a ${q.name}.`); this.emit(); }
      else { this.toss(p, d.id); this.say(`La Dinamite esplode addosso a ${p.name}!`); this.emit({t:'boom', p:p.id}); await this.hurt(p, 3, null); if (!p.alive) return; } }
    let jailed = false; const j = act && p.table.find(c => c.k === 'gattabuia');
    if (j) { const h = this.feats ? p.hand.filter(c => this.suit(c) === 'r').map(c => c.id) : [], a = h.length && await this.cards(p, 'Prigione: scarti una carta di cuori per uscire?', h, 1, {pass:'No, estrai'}); this.toss(p, j.id); if (a) this.toss(p, a[0]); else if (!await this.flip(p, 'Prigione', c => this.suit(c) === 'r')) { this.say(`${p.name} resta dentro e salta il turno.`); this.emit({t:'jail', p:p.id}); await this.pause(700); jailed = true; } }
    if (!jailed) {
      if (act && this.has(p, 'serpente') && !await this.flip(p, 'Serpente a Sonagli', c => this.suit(c) !== 'b')) { await this.hurt(p, 1, null, {why:'snake'}); if (!p.alive) return; }
      const b = act && p.table.find(c => c.k === 'bomba');
      if (b) { if (await this.flip(p, 'Bomba', c => this.red(c))) { const q = await this.who(p, 'A chi passi la Bomba?', this.others(p).filter(x => !this.has(x, 'bomba'))); if (q) { this.take(p, b.id); q.table.push(b); this.say(`La Bomba passa a ${q.name}.`); this.emit(); } } else if (this.spend(p, b, 2)) { this.say(`La Bomba esplode addosso a ${p.name}!`); this.emit({t:'boom', p:p.id}); await this.hurt(p, 2, null); if (!p.alive) return; } }
      if (this.on(p, 'c_dining') && await this.flip(p, 'Dining Car', c => this.suit(c) === 'r')) this.heal(p);
      if (this.ev('darling')) { const m = p.hand.length; for (const c of p.hand.slice()) this.toss(p, c.id); this.draw(p, m); }
      if (this.on(p, 'mappa')) { const l = [this.top(), this.top()].filter(Boolean), c = await this.pick(p, 'Mappa: le prossime carte. Ne scarti una?', l, {pass:'Tienile', hint:() => { const w = l.slice().sort((x, y) => U(x) - U(y))[0]; return U(w) < 5 ? {id:w.id} : {}; }}); if (c) { l.splice(l.indexOf(c), 1); this.pile.push(c); } this.deck.push(...l.reverse()); }
      if (this.ab(p, 'youl')) for (const q of this.others(p)) if (q.hand.length > p.hand.length) { const a = await this.cards(q, `Youl Grinner: dai una carta a ${p.name}`, q.hand.map(c => c.id), 1); p.hand.push(this.take(q, a[0])); this.emit({t:'steal', p:p.id, from:q.id}); await this.pause(300); }
      await this.drawPhase(p); if (!p.alive) return; await this.settle(); await this.pause(600);
      if (this.ev('ranch') && p.hand.length) { const ids = p.hand.map(c => c.id), a = await this.ask(p, {type:'cards', upto:1, title:'Ranch: quante carte vuoi cambiare?', ids, k:ids.length, pass:'Nessuna', why:'ranch'}, () => { const l = ids.filter(i => U(this.own(p, i)) < 5); return l.length ? {ids:l} : {}; }); if (a.ids) { a.ids.forEach(i => this.toss(p, i)); this.draw(p, a.ids.length); } }
      if (this.ev('manette')) { const s = await this.choose(p, 'Manette: quale seme giocherai?', Object.keys(SUITS).map(v => ({v, l:SUITS[v][0].toUpperCase() + SUITS[v].slice(1), s:v})), () => Object.keys(SUITS).sort((a, b2) => p.hand.filter(c => c.c === b2).length - p.hand.filter(c => c.c === a).length)[0]); this.suitOnly = s; this.say(`${p.name} giocherà solo ${SUITS[s]}.`); }
      for (let i = 0; p.alive && !this.ended && i < 120; i++) {
        const zit = this.ev('bavaglio') && this.played > 1 && !this.must, opts = this.options(p).filter(o => !zit || p.ghost || p.hp > 1 || !GIOCATE.includes(o.x)), must = this.must && opts.some(o => o.id === this.must && ['card', 'put', 'bang', 'gold'].includes(o.x)) ? this.must : 0;
        if (!opts.length) { this.note(p, 'Nessuna mossa'); await this.pause(500); break; } const a = await this.ask(p, {type:"play", opts, must, gag:zit && !p.ghost ? 1 : 0}); if (a.end) break;
        const g0 = this.played; await this.act1(p, a); await this.settle();
        if (zit && this.played > g0 && p.alive && !p.ghost && p.hp > 1 && !this.winner) { this.say(`Troppe carte col Bavaglio: ${p.name} perde 1 vita.`); await this.hurt(p, 1, null); }
      }
      if (!p.alive) return;
      if (this.ev('susanna') && this.played < 3 && !this.ended) { this.say('Meno di 3 carte giocate: Miss Susanna non perdona.'); await this.hurt(p, 1, null); if (!p.alive) return; }
      if (!this.ended) await this.discardPhase(p);
      if (!p.alive) return;
      if (this.exp.has('gold') && !this.extra && !this.extraTurn && this.ab(p, 'donbell') && await this.flip(p, 'Don Bell', c => this.red(c), false)) this.extra = 'bell';
      if (this.ev('vendetta') && !this.extra && !this.extraTurn && await this.flip(p, 'Vendetta', c => this.suit(c) === 'r')) this.extra = 'vendetta';
    }
    if (!p.alive) return;
    if (this.feats && !this.featDone && !p.ghost && !p.dead1) { const f = this.feats.filter(x => this.did.has(x.k) && this.canFeat(p, x)); if (f.length) { const k = await this.choose(p, 'Hai compiuto un\'Impresa!', f.map(x => ({v:x.k, l:FEATS[x.k].n, k:'f_' + x.k})), () => f[0].k); await this.featWon(p, k); } else await this.boast(p); }
    if (!p.alive) return;
    if (this.on(p, 'forziere')) this.draw(p, 1); if (this.ab(p, 'jimmy')) this.draw(p, 1);
    if (p.ghost === 'temp') { this.say(`${p.name} svanisce di nuovo.`); this.leave(p); await this.pause(500); }
    await this.settle();
  }
  async discardPhase(p) {
    const keep = Math.max(p.hp, this.ab(p, 'sean') ? 10 : 0, this.got(p, 'cinturone') ? 8 : 0, this.feats && p.hp === 1 ? 2 : 0), x = p.hand.length - (p.ghost ? 0 : keep); if (x <= 0) return;
    const a = await this.cards(p, `Scarta ${x} cart${x > 1 ? 'e' : 'a'}`, p.hand.map(c => c.id), x, {why:'discard'}), g = this.others(p).find(q => this.ab(q, 'gary'));
    for (const i of a) { const c = this.take(p, i); if (p.id === this.turn && W(c)) this.did.add('pistole'); if (g) g.hand.push(c); else if (this.ev('miniera')) this.deck.push(c); else this.pile.push(c); }
    if (g) this.emit({t:'steal', p:g.id, from:p.id}); else this.emit(); this.did.add('piu'); if (!p.ghost) await this.charge(p, x); await this.pause(400);
  }
  async disguise(p) { const base = BASE.filter(k => !this.ps.some(q => q.ch === k)); if (p.grey && !await this.may(p, `Tieni ${p.grey.map(k => CHARS[k].n).join(' e ')} o cambi?`, 'Cambia personaggi', () => 0)) return; p.grey = this.shuffle(base).slice(0, 2); this.say(`${p.name} si traveste da ${p.grey.map(k => CHARS[k].n).join(' e ')}.`); this.emit({t:'note', p:p.id, x:p.grey.map(k => CHARS[k].n).join(' + ')}); await this.pause(900); }
  // chi rientra dall'eliminazione al proprio turno
  async revive(s) {
    if (this.ev('camposanto')) { const l = this.ps.filter(q => !q.alive), r = this.shuffle(l.map(q => q.role)); s.role = r[0]; l.filter(q => q !== s).forEach((q, i) => q.role = r[i + 1]); s.known = this.solo; s.team = null; s.hp = 1; this.forget([s.id]); }
    else if (this.ev('deadman') && this.firstDead === s.id && !s.dm) { s.dm = 1; s.hp = 2; s.alive = true; this.draw(s, 2); }
    else if (this.ev('citta') || this.exp.has('shadow')) { s.ghost = 'temp'; s.hp = 0; if (s.role === 'rinnegato' && this.exp.has('shadow') && !this.solo) { const d = this.ps.filter(q => q !== s && q.known && (!q.alive || q.ghost)), law = 1 + d.filter(q => q.role === 'vice').length, out = d.filter(q => q.role === 'fuori').length; s.team = law > out ? 'vice' : 'fuori'; this.say(`${s.name}, Rinnegato ombra, gioca con ${s.team === 'vice' ? 'la legge' : 'i Fuorilegge'}.`); } }
    else return false;
    s.alive = true; this.say(`${s.name} torna in gioco${s.ghost ? ' come fantasma' : ''}!`); this.emit({t:'back', p:s.id}); await this.pause(1200); return true;
  }
  async next(p) {
    const n = this.seats.length; let i = this.seats.indexOf(p.id);
    for (let g = 0; g < n * 3; g++) { i = (i + (this.ev('corsa') ? -1 : 1) + n) % n; const s = this.ps[this.seats[i]];
      if (s.id === this.first) await this.nextEvent();
      if (!s.alive && !await this.revive(s)) continue;
      if (s.skip) { s.skip = false; this.say(`${s.name} salta il turno.`); this.note(s, 'Salta il turno'); await this.pause(700); if (s.ghost === 'temp') this.leave(s); continue; }
      return s; }
    return this.alive[0];
  }
  async run() {
    if (this.draft) await this.pickRoles();
    const X = this.exp.has('legends'), l = [this.ps[this.first], ...this.others(this.ps[this.first])];
    l.forEach((p, j) => { for (let i = 0; i < (X ? (j > 4 ? 5 : 4) : p.ch === 'spencer' ? 5 : p.hp); i++) p.hand.push(this.top()); });
    this.say(`${this.ps[this.first].name} ${this.solo ? 'è il Vice' : 'è lo Sceriffo'} e comincia.`);
    try { for (const p of l) if (p.ch === 'greygory') await this.disguise(p);
      for (let p = this.ps[this.first];;) { this.extraTurn = false; await this.doTurn(p); for (let i = 0; this.extra && p.alive && i < 8; i++) { this.extraTurn = true; this.say(`${p.name} gioca un altro turno.`); await this.doTurn(p); } p = await this.next(p); } }
    catch (e) { if (e !== OVER) throw e; }
    this.waiting = null; this.req = null; this.emit({t:'over'}); return this.winner;
  }
  won(p) { const w = this.winner; if (w[0] === 'p') return w === 'p' + p.id; const r = p.team || p.role; return w === 'legge' ? r === 'sceriffo' || r === 'vice' : r === w; }
  // quello che il giocatore i può vedere
  view(i) {
    const over = !!this.winner, me = this.ps[i], open = this.ev('sacagaway') || over;
    return {me:i, look:this.looking || null, draft:this.draft && {cards:this.draft.cards.slice()}, turn:this.turn, tn:this.tn, waiting:this.waiting, req:this.waiting === i ? this.req : null, deck:this.deck.length, exp:[...this.exp], seats:this.seats.slice(), solo:this.solo,
      pile:this.pile.slice(-5), centre:this.centre, emp:this.emp ? {...this.emp, who:this.emp.who.slice()} : null, lines:this.lines.slice(-30), over:this.winner || null, event:this.event, wws:this.wws, left:this.events.length, shop:this.shop && this.shop.map(e => ({...e, c:this.waiting === i ? this.price(me, e) : EQUIP[e.k].c})),
      train:this.train ? {...this.train, st:this.train.st.slice(), cars:this.train.cars.slice()} : null, feats:this.feats ? this.feats.map(f => ({k:f.k, by:{...f.by}})) : null, range:me.alive ? this.range(me) : 0, near:me.alive ? this.near(me) : 0, far:me.alive ? this.far(me) : 0,
      ps:this.ps.map(p => ({id:p.id, name:p.name, bot:p.bot, ch:p.ch, hp:p.hp, max:p.max, alive:p.alive, ghost:p.ghost || null, n:p.hand.length, table:p.table.map(c => ({...c})), eq:p.eq.slice(), gold:p.gold, chg:p.chg, fame:p.fame, leg:!!p.leg, grey:p.grey || null, copy:p.copy || null, ch2:p.id === i ? p.ch2 : null,
        hand:p.id === i || open ? p.hand.slice() : null, role:p.id === i || p.known || over ? p.role : null, team:p.team || null, won:over && this.won(p), dist:p.id !== i && p.alive && me.alive ? this.dist(me, p) : null, back:p.id !== i && p.alive && me.alive ? this.dist(p, me) : null}))};
  }
}

function valid(r, a, g) {
  if (!a || typeof a !== 'object') return false;
  if (r.type === 'draft') return r.free.includes(a.i);
  if (r.type === 'cards') return Array.isArray(a.ids) ? (r.upto ? a.ids.length > 0 && a.ids.length <= r.k : a.ids.length === r.k) && new Set(a.ids).size === a.ids.length && a.ids.every(i => r.ids.includes(i)) : !a.ids && !!r.pass;
  if (r.type === 'pick') return r.cards.some(c => c.id === a.id) || a.id == null && !!r.pass;
  if (r.type === 'choice') return r.opts.some(o => o.v === a.v);
  if (a.end) return !r.must;
  const o = r.opts.find(x => x.o === a.o); if (!o || r.must && o.id !== r.must && 0) return false;
  if (o.t ? !o.t.includes(a.target) : a.target != null) return false;
  if (o.pick) { const q = g.ps[a.target]; return a.pick === 'hand' ? o.pick !== 't' && q.hand.length > 0 : q.table.some(c => c.id === a.pick); }
  return true;
}
const fallback = r => r.type === 'draft' ? {i:r.free[0]} : r.type === 'cards' ? (r.pass ? {} : {ids:r.ids.slice(0, r.k)}) : r.type === 'pick' ? {id:r.cards[0].id} : r.type === 'choice' ? {v:r.opts[0].v} : r.must ? (o => ({o:o.o, ...o.t ? {target:o.t[0]} : {}}))(r.opts.find(o => o.id === r.must)) : {end:1};

// --- bot: valore di ogni mossa
const HIT = {spara:3, duello:3, scippo:5, sgambetto:4.5, gattabuia:4, pugno:3.5, ragtime:3.5, springfield:2.6, sventagliata:3.4, tomahawk:3.6, colpo:3.6, flintlock:3.6, freccia:3.3, squaw:4.5, knife:3.2, rapina:3, mira:3.6, cancan:4, conestoga:5, derringer:4, caccia:3.6, pepperbox:3.6, pugnale:3.4, frusta:3.6, grimaldello:4.6, c_passenger:4.6, serpente:3.5, bomba:3.5, taglia:3, c_sleeper:1.5, sid:3.5, doc:1.6, flint:4, mexicali:3, jacky:2.6, ricercato:2.5, dorothy:.8};
// il testo stampato sulla carta parla di voce: qui la regola la fa rispettare il gioco
EVENTS.bavaglio.d = 'Tutti zitti! Scrivere in chat o mandare un\'emote costa 1 vita. Nel proprio turno si giocano 2 carte in silenzio: ognuna in più costa 1 vita. Con 1 vita sola resti muto.';
const COLPI = new Set('spara pugno springfield sventagliata tomahawk colpo flintlock knife rapina mira derringer caccia pepperbox pugnale mitraglia howitzer sid doc mexicali jacky dorothy'.split(' '));
const GIOCATE = ['card', 'bang', 'put', 'use', 'bag', 'sacco', 'lee', 'spot', 'will', 'flower', 'rose', 'dbl', 'rimb', 'gold'];
function botAnswer(g, pid, r) {
  if (r.type === 'play' && r.gag && !r.must) return {end:1};
  const p = g.ps[pid];
  const lv = p.lv, luck = Math.random;
  // il principiante ogni tanto si dimentica di difendersi, o sceglie a caso
  if (!lv && r.type === 'cards' && r.pass && p.hp > 1 && luck() < .3) return {};
  if (!lv && r.type === 'choice' && !r.opts.some(o => o.ch) && luck() < .3) return {v:r.opts[luck() * r.opts.length | 0].v};
  if (g.hint && r.type !== 'play') { const h = g.hint(); if (valid(r, h, g)) return h; }
  if (r.type === 'cards') return {ids:g.low(p, r.ids).slice(0, r.k)};
  if (r.type === 'pick') { const s = r.cards.slice().sort((a, b) => g.val(p, b) - g.val(p, a)); return {id:(r.back ? s[s.length - 1] : s[0]).id}; }
  if (r.type === 'choice') return {v:r.opts[0].v};
  let best = {end:1}, top = 0; const put = (s, a) => { s += luck() * [3, .4, .15][lv]; if (s > top + .2) { top = s; best = a; } };
  const shots = g.bangs(p).length, need = p.ghost ? 0 : p.max - p.hp, H = p.hand.length, spare = H > p.hp;
  for (const o of r.opts) {
    if (!lv && !r.must && luck() < .22) continue;
    const a = {o:o.o}, c = o.id ? g.own(p, o.id) : null, k = o.k; let m = o.id === r.must ? 6 : 0;
    if (o.t) for (const t of o.t) { const q = g.ps[t], b = {...a, target:t}; let e = g.foe(p, q) * (q.ghost ? .4 : lv > 1 ? 1 + .22 * Math.max(0, 4 - q.hp) : q.hp <= 1 ? 1.3 : 1); if (o.pick) b.pick = o.pick === 't' ? q.table.slice().sort((x, y) => U(y) - U(x))[0].id : g.best(p, q);
      if (k === 'fantasma' || k === 'bicchierino' || k === 'tequila') { e = q === p ? need > 1 ? 1.6 : 1 : Math.min(1.5, -e) * (q.hp < 2 ? 1.5 : 1); put(e > 0 ? 3 * e + m : m, b); continue; }
      // un alleato in prigione si libera
      if (lv && e < -.5 && o.pick === 1 && 'scippo sgambetto cancan conestoga ragtime'.includes(k)) { const j = q.table.find(x => x.k === 'gattabuia' || x.k === 'serpente' || x.k === 'bomba'); if (j) { put(3.4 + m, {...b, pick:j.id}); continue; } }
      if (e <= (q.known ? .25 : .3)) { if (m) put(m, b); continue; } // mai contro chi è, o sembra, dalla propria parte
      if (c && ['bang', 'card', 'dbl', 'sacco'].includes(o.x) && g.immune(q, c, p)) { if (m) put(m / 2, b); continue; } // Calumet, Apache Kid: i quadri non gli fanno niente
      if (typeof b.pick === 'number' && PESI.includes((q.table.find(x => x.id === b.pick) || {}).k)) continue; // non gli si toglie un peso
      if (k === 'duello' && (lv > 1 ? shots < Math.min(2, q.hand.length) : shots < 1)) continue;
      if (lv && COLPI.has(k)) e *= .55 + .65 * g.aim(p, q, o.x === 'dbl' ? 2 : 1); else if (lv && typeof b.pick === 'number') e *= 1 + .05 * (U(q.table.find(x => x.id === b.pick) || {k:'spara'}) - 5);
      if (o.x === 'bang' && c.k !== 'spara' && (U(c) > 6 || c.k === 'schivata' && p.hand.filter(x => x.k === 'schivata').length < 2)) continue;
      if (o.x === 'bang' && c.k !== 'spara' && !spare && p.hand.some(x => x.k === 'spara')) continue;
      if (o.x === 'buy') e *= .75; put((HIT[k] || 3) * e + (o.x === 'lee' ? -.5 : 0) + m, b); }
    else {
      const w = CARDS[k] && CARDS[k].w, all = g.others(p), foes = all.reduce((s, q) => s + (c && g.immune(q, c, p) ? 0 : g.foe(p, q) * (q.hp <= 1 ? 1.5 : 1)), 0); let s = 5; const sip = lv > 1 && p.hp > 2 && !spare && need < 2 ? 0 : 1;
      if (o.x === 'put') { if (w) { const cur = p.table.find(W); s = k === 'raffica' ? shots > 2 ? 6 : cur ? 0 : 5 : !cur || W(cur) < w && !(cur.k === 'raffica' && shots > 1) ? 6 + w / 5 : 0; } else s = k === 'dinamite' ? (p.role === 'sceriffo' ? 0 : 1) : CARDS[k].u + 1; }
      else if (o.x === 'feat') s = {frontiera:H < 2 ? 4 : 0, uomo:p.hp > 3 ? 2 : 0, eroe:p.table.some(x => blue(x) && U(x) < 6) ? 2 : 0, bottiglia:need ? 0 : 3}[k] ?? 5, g.did.has(k) && (s = 8);
      else if (o.x === 'car') s = 4; else if (o.x === 'junk') s = g.foe(p, g.ps[o.i]) > .8 && p.gold > 5 ? 2 : 0;
      else if (o.x === 'jose') s = U(c) < 7 || spare ? 5 : 0; else if (o.x === 'will') s = U(c) < 5 ? 3 : 0; else if (o.x === 'gold') s = need ? 0 : 3;
      else s = {birra:need * 4 * sip, fusto:need * 4, borraccia:need * 3, giro:(need ? 2.5 : 0) - (lv ? all.reduce((s, q) => s + (q.hp < q.max && !q.ghost ? Math.max(-1.5, Math.min(1.5, g.foe(p, q))) : 0), 0) : 0), whisky:need > 1 ? 5 : need * 2, ultimogiro:need * 4, cicchetto:need * 4, zaino:need * 4, cerotto:spare ? 3 : 0, wengam:p.hp > 3 && H < 3 ? 3 : 0, mitraglia:foes * 3, agguato:foes * 3, howitzer:foes * 3, bandidos:foes * 2.4, rissa:foes * 2, poker:foes * 2.6, c_circus:foes * 1.6, ruggine:3,
        bottega:4, tornado:4, mostwanted:3, ricarica:3, campanile:0, c_express:H < 2 ? 5 : 0, scambio:2, vapore:2, rosa:foes > 0 ? 1 : 0, corsaoro:9, rum:need * 2.5, bass:spare ? 3 : 0, frankie:5, ringo:2, sancho:7, zippy:2, josh:3, raddie:5, setaccio:5, c_cattle:3, c_coal:4, c_lounge:6, c_mail:7}[k] ?? (EQUIP[k] ? 6 : 8);
      if (s > .2 || m) put(s + m, a);
    }
  }
  if (best.end && r.must) return {};
  return best;
}
root.Grilletto = {...root.BangData, Game, botAnswer, valid, SUITS, VAL};
})(typeof window === 'undefined' ? globalThis : window);
