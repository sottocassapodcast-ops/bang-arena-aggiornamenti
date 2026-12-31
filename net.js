// Collegamento fra i giocatori. La partita gira sempre sul PC di chi crea la stanza.
// claude: messaggi cifrati attraverso il cloud di Claude; web e exe: sito e programma per Windows, tutti e due attraverso lo stesso centralino, quindi i codici valgono ovunque.
(function () {
'use strict';
const E = window.BANG_EXE, mode = E ? 'exe' : window.TESTROOM || window.claude || /claude/.test(location.hostname) ? 'claude' : 'web';
const emitter = o => { const L = {}; o.on = (k, f) => { (L[k] = L[k] || []).push(f); return o; }; o.fire = (k, ...a) => (L[k] || []).slice().forEach(f => f(...a)); return o; };
const err = type => Object.assign(Error(type), {type}), wait = ms => new Promise(r => setTimeout(r, ms));

// --- cloud di Claude. Tutti nella stanza ricevono tutto, quindi ogni messaggio è cifrato per il solo destinatario.
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); }, un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const S = crypto.subtle, EC = {name:'ECDH', namedCurve:'P-256'}, pipe = async (u, t) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(t)).arrayBuffer());
const pair = async () => { const k = await S.generateKey(EC, false, ['deriveKey']); return {priv:k.privateKey, pub:b64(new Uint8Array(await S.exportKey('raw', k.publicKey)))}; };
const shared = async (me, pub) => S.deriveKey({name:'ECDH', public:await S.importKey('raw', un64(pub), EC, false, [])}, me.priv, {name:'AES-GCM', length:256}, false, ['encrypt', 'decrypt']);
async function seal(k, o, tag) { const iv = crypto.getRandomValues(new Uint8Array(12)), z = await pipe(new TextEncoder().encode(JSON.stringify(o)), new CompressionStream('deflate-raw')), c = new Uint8Array(await S.encrypt({name:'AES-GCM', iv, additionalData:new TextEncoder().encode(tag)}, k, z)), u = new Uint8Array(12 + c.length); u.set(iv); u.set(c, 12); return b64(u); }
async function open(k, s, tag) { const u = un64(s), z = new Uint8Array(await S.decrypt({name:'AES-GCM', iv:u.subarray(0, 12), additionalData:new TextEncoder().encode(tag)}, k, u.subarray(12))); return JSON.parse(new TextDecoder().decode(await pipe(z, new DecompressionStream('deflate-raw')))); }
let roomP; const getRoom = () => roomP = roomP || (window.TESTROOM ? Promise.resolve(window.TESTROOM) : Promise.race([window.claude && claude.use ? claude.use('room') : null, wait(20000)])).then(r => { if (!r) { roomP = null; throw err('noroom'); } return r; });
const named = async code => { const R = await getRoom(); for (let i = 0; i < 40 && !R.connected(); i++) await wait(250); if (!R.connected()) throw err('noroom'); return R.join('bang-' + code.toLowerCase()); };

async function claudeHost(code) {
  const r = await named(code), me = await pair(), conns = new Map(), room = emitter({code}), q = []; let stop = false;
  try { await r.emit('g', {hi:1}); } catch (e) { r.leave(); throw err(e.code === 'not_permitted' ? 'perm' : 'net'); }
  const beat = () => r.presence({h:1, k:me.pub}).catch(() => {}); beat();
  // una coda sola per tutti: massimo 30 messaggi al secondo
  const pump = setInterval(() => { const m = q.shift(); if (m && !m.c.dead) r.emit('g', m.d).catch(() => {}); }, 33);
  const post = (c, m) => { m.t = Date.now(); for (let p = 0; p < m.s.length; p++) q.push({c, d:{to:c.peer, e:c.e, i:m.i, p, n:m.s.length, d:m.s[p]}}); };
  const drain = async c => { if (c.busy) return; c.busy = true; try { while (!c.dead && c.out.length && c.fly.length < 3) { if (c.out.length > 4) c.out = c.out.slice(-3); const o = c.out.shift(), i = ++c.seq, z = await seal(c.key, o, c.e + ':' + i), m = {i, s:z.match(/.{1,3000}/g)}; c.fly.push(m); post(c, m); } } finally { c.busy = false; } };
  const again = setInterval(() => { for (const c of conns.values()) { if (c.gone && Date.now() - c.gone > 4000) kill(c); else if (!c.gone && c.fly[0] && Date.now() - c.fly[0].t > 1300 && q.length < 40) post(c, c.fly[0]); } }, 300);
  const kill = c => { if (c.dead) return; c.dead = true; c.open = false; conns.delete(c.peer); c.fire('close'); };
  async function see(p) {
    const s = p.presence; if (p.sameTab || !s || s.h || typeof s.k !== 'string' || typeof s.s !== 'string') return;
    let c = conns.get(p.peer); if (c && (c.s !== s.s || c.k !== s.k)) { kill(c); c = null; }
    if (!c) { if (conns.size > 11) return; c = emitter({peer:p.peer, s:s.s, k:s.k, e:Math.random().toString(36).slice(2, 10), seq:0, got:0, fly:[], out:[], open:true, send(o) { if (this.dead) return; this.out.push(o); if (this.key) drain(this); }, close() { kill(this); }}); conns.set(p.peer, c); room.fire('connection', c); try { c.key = await shared(me, s.k); } catch { return kill(c); } drain(c); }
    c.gone = 0; c.last = s; if (!c.key) return;
    if (s.e === c.e && s.a) { c.fly = c.fly.filter(m => m.i > s.a); drain(c); }
    if (Array.isArray(s.m)) c.read = (c.read || Promise.resolve()).then(async () => { for (const m of s.m.slice(0, 4)) if (m && m.i > c.got && typeof m.d === 'string') { let o; try { o = await open(c.key, m.d, c.s + ':' + m.i); } catch { continue; } if (c.dead || m.i <= c.got) continue; c.got = m.i; c.fire('data', o); } });
  }
  const offs = [r.onPeers(ch => { if (stop) return; ch.left.forEach(p => { const c = conns.get(p.peer); if (c) c.gone = Date.now(); }); ch.peers.forEach(p => see(p)); }, () => room.stop())];
  // la chiave di un nuovo arrivato si calcola in un attimo: dopo si rilegge quello che aveva già scritto
  const late = setInterval(() => r.peers().forEach(p => { const c = conns.get(p.peer); if (c && c.key && !c.dead) see(p); }), 700);
  room.stop = () => { if (stop) return; stop = true; [pump, again, late].forEach(clearInterval); offs.forEach(f => f()); [...conns.values()].forEach(kill); r.leave().catch(() => {}); };
  return room;
}
async function claudeJoin(code) {
  const r = await named(code), me = await pair(); let cur = null;
  const link = {stop() { cur && cur.close(); r.leave().catch(() => {}); }, connect() {
    const c = emitter({open:false}), s = Math.random().toString(36).slice(2, 10); let host = null, key, e, last = 0, seq = 0, box = [], hold = {}, gone = 0, dead = false, chain = Promise.resolve(); cur = c;
    const tell = () => r.presence({k:me.pub, s, m:box, e:e || null, a:last}).catch(() => {});
    c.close = type => { if (dead) return; dead = true; c.open = false; offs.forEach(f => f()); clearInterval(T); if (type === 'none') c.fire('error', err('none')); else c.fire('close'); };
    c.send = o => { const i = ++seq; chain = chain.then(async () => { if (dead) return; const d = await seal(key, o, s + ':' + i); box.push({i, d}); if (box.length > 3) box.splice(1, 1); tell(); }); };
    const find = () => { if (dead) return; const h = r.peers().find(p => p.presence && p.presence.h === 1 && typeof p.presence.k === 'string' && (!host || p.peer === host)); if (h) { gone = 0; if (!host) { host = h.peer; shared(me, h.presence.k).then(k => { key = k; c.open = true; c.fire('open'); }, () => c.close()); } } else if (host && !gone) gone = Date.now(); };
    const offs = [r.onPeers(find, () => c.close()), r.on('g', m => { const d = m.data; if (dead || !key || m.peer !== host || !d || d.to !== mine() || typeof d.d !== 'string') return;
      if (d.e !== e) { e = d.e; last = 0; hold = {}; } if (d.i <= last) return tell(); if (d.n > 20) return; const h = hold[d.i] = hold[d.i] || []; h[d.p] = d.d;
      const ep = e; chain = chain.then(async () => { while (ep === e && hold[last + 1] && hold[last + 1].filter(Boolean).length === hold[last + 1].n0) { const i = last + 1; let o; try { o = await open(key, hold[i].join(''), e + ':' + i); } catch { delete hold[i]; return; } delete hold[i]; if (dead) return; last = i; tell(); c.fire('data', o); } }); h.n0 = d.n; }, () => c.close())];
    const mine = () => { const p = r.peers().find(p => p.sameTab); return p && p.peer; }, t0 = Date.now();
    const T = setInterval(() => { find(); if (!host && Date.now() - t0 > 7000) c.close('none'); else if (gone && Date.now() - gone > 5000) c.close(); }, 500);
    return c; }};
  return link;
}

// --- programma sul PC di chi ospita
const ws = q => { const p = location.pathname.replace(/[^/]*$/, ''); return new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + p + 'ws?' + q); };
function exeHost(code) { return new Promise((ok, no) => {
  const w = ws('key=' + E.key + '&code=' + code), conns = new Map(), room = emitter({code, stop() { w.onclose = null; w.close(); conns.forEach(c => { c.open = false; }); }}); let up = false;
  w.onmessage = m => { const d = JSON.parse(m.data); if (d.ready) { up = true; return ok(room); } if ('link' in d) { room.link = d; return room.fire('link', d); }
    let c = conns.get(d.c); if (d.x) { if (c) { conns.delete(d.c); c.open = false; c.fire('close'); } return; }
    if (d.o) { c = emitter({open:true, send(o) { if (this.open) w.send(JSON.stringify({c:d.c, m:o})); }, close() { w.send(JSON.stringify({c:d.c, x:1})); }}); conns.set(d.c, c); room.fire('connection', c); } else if (c) c.fire('data', d.m); };
  w.onclose = () => { if (!up) no(err('net')); conns.forEach(c => { c.open = false; c.fire('close'); }); }; w.onerror = () => {}; }); }
const exeJoin = async code => { let w; return {stop() { if (w) w.close(); }, connect() { const c = emitter({open:false, send(o) { if (c.open) w.send(JSON.stringify(o)); }, close() { w.close(); }}); w = ws('join=' + code); w.onopen = () => { c.open = true; c.fire('open'); }; w.onmessage = m => c.fire('data', JSON.parse(m.data)); w.onclose = e => { c.open = false; if (e.code === 4004) c.fire('error', err('none')); else c.fire('close'); }; return c; }}; };

// --- centralino su internet: stesso codice dal sito, dal telefono e dal programma
const SITE = window.BANG_SITO || (mode === 'web' && location.protocol === 'https:' ? location.origin + '/' : 'https://bang.saloon-arena.workers.dev/'), hub = q => new WebSocket(SITE.replace(/^http/, 'ws') + 'ws?' + q);
// l'ultima versione uscita (0 se non si sa): la dice il centralino, sia al sito sia al programma
const latest = () => new Promise(ok => { if (mode === 'claude' || E && !E.key || mode === 'web' && location.protocol !== 'https:' && !window.BANG_SITO) return ok(0); let w; const T = setTimeout(() => { ok(0); try { w.close(); } catch {} }, 8000), end = v => { clearTimeout(T); ok(v); }; try { w = new WebSocket(SITE.replace(/^http/, 'ws') + 'novita'); w.onmessage = m => { try { end(+JSON.parse(m.data).v || 0); } catch { end(0); } }; w.onclose = w.onerror = () => end(0); } catch { end(0); } });
// una linea caduta in silenzio si riconosce perche' non risponde piu' al ping
const alive = w => { let ok = true; const T = setInterval(() => { if (w.readyState > 1) return clearInterval(T); if (w.readyState !== 1) return; if (!ok) { clearInterval(T); w.close(); w.onclose && w.onclose({code:1006}); w.onclose = null; return; } ok = false; w.send('ping'); }, 12000); return {pong:d => { ok = true; return d === 'pong'; }, stop:() => clearInterval(T)}; };
function webHost(code) { return new Promise((ok, no) => {
  const key = [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join(''), conns = new Map(), room = emitter({code, link:{link:SITE + '#' + code}, stop() { off = true; clearInterval(P); clearTimeout(PT); w.onclose = null; w.close(); drop(); },
    // scheda nell'elenco delle stanze pubbliche (null: si toglie). Le modifiche fitte partono insieme
    pub(o) { if (!o && !pub) return; pub = o; clearTimeout(PT); if (o) PT = setTimeout(() => put({pub}), 300); else put({pub:null}); }}); let pub = null, PT, w, up = false, off = false, tries = 0;
  const drop = () => { const l = [...conns.values()]; conns.clear(); l.forEach(c => { c.open = false; c.fire('close'); }); }, put = o => { if (w.readyState === 1) w.send(JSON.stringify(o)); };
  const T = setTimeout(() => { if (!up) { off = true; w.close(); no(err('net')); } }, 9000), P = setInterval(() => { if (pub) put({pub}); }, 55000);
  const dial = () => { const me = w = hub('key=' + key + '&code=' + code), a = alive(me);
    me.onmessage = m => { if (me !== w || a.pong(m.data)) return; const d = JSON.parse(m.data); if (d.ready) { tries = 0; if (pub) put({pub}); if (!up) { up = true; clearTimeout(T); ok(room); } return; }
      let c = conns.get(d.c); if (d.x) { if (c) { conns.delete(d.c); c.open = false; c.fire('close'); } return; }
      if (d.o) { c = emitter({open:true, send(o) { if (this.open) put({c:d.c, m:o}); }, close() { put({c:d.c, x:1}); }}); conns.set(d.c, c); room.fire('connection', c); } else if (c) c.fire('data', d.m); };
    // la linea di chi ospita cade: si richiama, e gli amici rientrano da soli
    me.onclose = () => { a.stop(); if (me !== w || off) return; drop(); if (!up) { if (++tries > 2) { off = true; clearTimeout(T); return no(err('net')); } } else if (++tries > 60) return; setTimeout(() => off || dial(), up ? Math.min(3000, 400 * tries) : 700); }; };
  dial(); }); }
const webJoin = async code => { let w; return {patient:true, stop() { if (w) w.close(); }, connect() { const c = emitter({open:false, send(o) { if (c.open) me.send(JSON.stringify(o)); }, close() { me.close(); }}), me = w = hub('join=' + code), a = alive(me);
  me.onopen = () => { c.open = true; c.fire('open'); }; me.onmessage = m => { if (!a.pong(m.data)) c.fire('data', JSON.parse(m.data)); }; me.onclose = e => { a.stop(); c.open = false; if (e.code === 4004) c.fire('error', err('none')); else c.fire('close'); }; return c; }}; };
// il programma ospita su internet; se il centralino non risponde resta la rete di casa
const pcHost = code => webHost(code).catch(() => exeHost(code).then(r => { r.lan = true; return r; }));

// elenco delle stanze pubbliche, in diretta finche' non si chiama stop. f(lista), oppure f(null) se il centralino non risponde
const pubbliche = mode === 'web' ? location.protocol === 'https:' || !!window.BANG_SITO : mode === 'exe' && !!E.key;
const stanze = f => { let w, off = false, T, n = 0; const dial = () => { const me = w = new WebSocket(SITE.replace(/^http/, 'ws') + 'stanze'), a = alive(me); me.onmessage = m => { if (off || a.pong(m.data)) return; try { const d = JSON.parse(m.data); if (Array.isArray(d.stanze)) { n = 0; f(d.stanze); } } catch {} }; me.onclose = () => { a.stop(); if (off || me !== w) return; if (++n > 1) f(null); T = setTimeout(dial, Math.min(15000, 1000 * 2 ** n)); }; }; dial(); return {stop() { off = true; clearTimeout(T); w.close(); }}; };

window.Net = {mode, latest, pubbliche, stanze, guest:!!E && !E.key, host:{claude:claudeHost, exe:pcHost, web:webHost}[mode], join:{claude:claudeJoin, exe:E && !E.key ? exeJoin : webJoin, web:webJoin}[mode],
  desk:mode === 'claude' && window.claude && claude.use ? claude.use('desktop').catch(() => null) : Promise.resolve(null)};
})();
