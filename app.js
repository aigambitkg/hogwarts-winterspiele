'use strict';
/* ---------- Basis ---------- */
const CFG = window.HP_CONFIG || { url: '', key: '' };
const ON = !!(CFG.url && CFG.key);
const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mem = {};
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? (k in mem ? mem[k] : d) : JSON.parse(v); } catch (e) { return k in mem ? mem[k] : d; } },
  set(k, v) { mem[k] = v; try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};
function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rngFrom(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => (Math.random() * 16 | 0).toString(16)));

const HOUSES = {
  g: { n: 'Gryffindor', c: '#a8242a', c2: '#ff6b5e', e: '🦁' }, s: { n: 'Slytherin', c: '#1c7046', c2: '#4fe09a', e: '🐍' },
  h: { n: 'Hufflepuff', c: '#c9930f', c2: '#ffe066', e: '🦡' }, r: { n: 'Ravenclaw', c: '#2a57a5', c2: '#6db0ff', e: '🦅' }
};
const GAMES = [
  { id: 'walzer', t: 'Weihnachtsball-Walzer', d: 'Im Dreivierteltakt tippen. Finger weg, wenn McGonagall schaut.', bg: 'bg_walzer.jpg', cover: 'mcg', unit: 'Punkte' },
  { id: 'schnee', t: 'Schneeballschlacht', d: '60 Sekunden unter dem Tarnumhang. Triff nicht die Falschen.', bg: 'bg_schnee.jpg', cover: 'malfoy', unit: 'Punkte' },
  { id: 'post', t: 'Weihnachtspost-Chaos', d: 'Post ins richtige Haus wischen. Heuler dreimal antippen.', bg: 'bg_post.jpg', cover: 'howler2', unit: 'Punkte' },
  { id: 'trank', t: 'Snapes Winter-Zaubertrank', d: 'Zutaten merken, im Tempo rühren, abkühlen.', bg: 'bg_trank.jpg', cover: 'cauldron', unit: 'Punkte' },
  { id: 'see', t: 'Der zugefrorene See', d: 'Runen nachzeichnen, bevor das Display zufriert.', bg: 'bg_see.jpg', cover: 'dementor', unit: 'Punkte' },
  { id: 'schnatz', t: 'Goldene Schnatz-Jagd', d: 'Alle jagen denselben Schnatz. 2 Sekunden halten = 150 Punkte.', bg: 'bg_hub.jpg', cover: 'snitch1', unit: 'Punkte' }
];
const PLACE = [25, 20, 16, 13, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2];

let session = (new URLSearchParams(location.search).get('s') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
let me = LS.get('hp_me', null);
let scores = [], activeRound = null, tab = 'haus', hubTimer = null, clockOff = 0;
const now = () => Date.now() + clockOff;

/* ---------- Ton ---------- */
const sfx = {
  ac: null, on: LS.get('hp_snd', true),
  unlock() { if (!this.ac) { try { this.ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } if (this.ac && this.ac.state === 'suspended') this.ac.resume(); },
  tone(f, d = .12, type = 'sine', vol = .12, when = 0) {
    if (!this.on || !this.ac) return; const t = this.ac.currentTime + when, o = this.ac.createOscillator(), g = this.ac.createGain();
    o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + d);
    o.connect(g).connect(this.ac.destination); o.start(t); o.stop(t + d + .02);
  },
  ok() { this.tone(880, .1, 'triangle'); this.tone(1320, .14, 'triangle', .1, .06); },
  bad() { this.tone(160, .22, 'sawtooth', .1); },
  win() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, .22, 'triangle', .12, i * .11)); },
  buzz(ms = 80) { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} }
};

/* ---------- Datenbank (Supabase REST) oder Demo-Modus ---------- */
async function api(path, opt = {}) {
  const r = await fetch(CFG.url + '/rest/v1/' + path, { ...opt, headers: { apikey: CFG.key, 'Content-Type': 'application/json', Prefer: 'return=representation', ...(opt.headers || {}) } });
  if (!r.ok) { const e = new Error('api ' + r.status); e.status = r.status; throw e; }
  return r.status === 204 ? null : r.json();
}
const DB = {
  async sync() {
    if (!ON) return; let best = 1e9;
    for (let i = 0; i < 3; i++) { try { const t0 = Date.now(); const s = await api('rpc/hp_now', { method: 'POST', body: '{}' }); const t1 = Date.now(); if (t1 - t0 < best) { best = t1 - t0; clockOff = new Date(s).getTime() - (t0 + t1) / 2; } } catch (e) {} }
  },
  async submit(game, score) {
    const row = { session, player_id: me.id, name: me.name, house: me.house, game, score };
    if (!ON) { const a = LS.get('hp_sc_' + session, []); a.push(row); LS.set('hp_sc_' + session, a); return; }
    try { await api('hp_scores', { method: 'POST', body: JSON.stringify(row), headers: { Prefer: 'return=minimal' } }); } catch (e) { const q = LS.get('hp_q', []); q.push(row); LS.set('hp_q', q); }
  },
  async flush() { if (!ON) return; const q = LS.get('hp_q', []); if (!q.length) return; try { await api('hp_scores', { method: 'POST', body: JSON.stringify(q), headers: { Prefer: 'return=minimal' } }); LS.set('hp_q', []); } catch (e) {} },
  async scores() {
    if (!ON) return LS.get('hp_sc_' + session, []);
    return api('hp_scores?session=eq.' + session + '&select=player_id,name,house,game,score&order=id.desc&limit=3000');
  },
  async round() {
    if (!ON) return null;
    const r = await api('hp_rounds?session=eq.' + session + '&select=id,seed,starts_at&order=id.desc&limit=1');
    if (!r.length) return null; const x = r[0], st = new Date(x.starts_at).getTime();
    if (now() - st > 122000) return null;
    const c = await api('hp_catches?round_id=eq.' + x.id + '&select=name,house');
    return c.length ? null : { id: x.id, seed: x.seed, starts: st };
  },
  async startRound() {
    if (!ON) return { id: 0, seed: (Math.random() * 2e9) | 0, starts: now() + 4000 };
    const x = await api('rpc/hp_start_round', { method: 'POST', body: JSON.stringify({ p_session: session }) });
    return { id: x.id, seed: x.seed, starts: new Date(x.starts_at).getTime() };
  },
  async catchOf(id) { if (!ON) return null; const c = await api('hp_catches?round_id=eq.' + id + '&select=name,house,player_id'); return c[0] || null; },
  async claim(id) {
    if (!ON) return true;
    try { await api('hp_catches', { method: 'POST', body: JSON.stringify({ round_id: id, session, player_id: me.id, name: me.name, house: me.house }), headers: { Prefer: 'return=minimal' } }); return true; }
    catch (e) { if (e.status === 409) return false; throw e; }
  }
};

/* ---------- Wertung ---------- */
let board = null;
function standings() {
  if (ON && board) {
    const cv = l => (l || []).map(x => ({ p: { id: x.id, name: x.n, house: x.h }, v: x.v, r: x.r })), perGame = {};
    for (const g of GAMES) perGame[g.id] = g.id === 'schnatz' ? cv((board.schnatz || []).map((x, i) => ({ ...x, r: i + 1 }))) : cv((board.games || {})[g.id]);
    return { perGame, all: cv(board.all), house: Object.assign({ g: 0, s: 0, h: 0, r: 0 }, board.house || {}), cnt: board.cnt || {}, players: board.players || 0 };
  }
  const players = {}, best = {};
  for (const s of scores) {
    players[s.player_id] = players[s.player_id] || { id: s.player_id, name: s.name, house: s.house, pts: 0, snitch: 0 };
    if (s.game === 'schnatz') { players[s.player_id].snitch += s.score; continue; }
    best[s.game] = best[s.game] || {};
    if (!(s.player_id in best[s.game]) || s.score > best[s.game][s.player_id]) best[s.game][s.player_id] = s.score;
  }
  const perGame = {}, cnt = {};
  for (const g of GAMES) {
    if (g.id === 'schnatz') { perGame[g.id] = Object.values(players).filter(p => p.snitch).map(p => ({ p, v: p.snitch })).sort((a, b) => b.v - a.v); continue; }
    const list = Object.entries(best[g.id] || {}).map(([id, v]) => ({ p: players[id], v })).sort((a, b) => b.v - a.v);
    list.forEach((x, i) => { x.p.pts += i < PLACE.length ? PLACE[i] : 1; }); perGame[g.id] = list; cnt[g.id] = list.length;
  }
  const all = Object.values(players).map(p => ({ p, v: p.pts + p.snitch })).sort((a, b) => b.v - a.v);
  const house = { g: 0, s: 0, h: 0, r: 0 }; all.forEach(x => { house[x.p.house] += x.v; });
  for (const k in perGame) perGame[k].forEach((x, i) => { x.r = i + 1; }); all.forEach((x, i) => { x.r = i + 1; });
  return { perGame, all, house, cnt, players: all.length };
}
async function pull() {
  await DB.flush();
  if (ON) { board = await api('rpc/hp_board2', { method: 'POST', body: JSON.stringify({ p_session: session, p_player: me.id }) }); const r = board && board.round; activeRound = r ? { id: r.id, seed: r.seed, starts: new Date(r.starts_at).getTime() } : null; }
  else { scores = await DB.scores(); activeRound = null; }
}

/* ---------- Grafiken ---------- */
const SRC = n => (window.HP_ASSETS && window.HP_ASSETS[n]) || 'img/' + n;
const IMG = {};
const SPRITES = 'malfoy crabbe quirrell dementor hedwig hagrid bg bs bh br howler howler2 owl letter zimt eis haar ingwer anis mistel honig orange cauldron boom ball snape mcg snitch1 stag ice badge_g badge_s badge_h badge_r'.split(' ');
function loadAssets() { return Promise.all(SPRITES.map(n => new Promise(r => { const i = new Image(); i.onload = i.onerror = r; i.src = SRC('s/' + n + '.webp'); IMG[n] = i; }))); }
function spr(c, n, x, y, h, o = {}) {
  const i = IMG[n]; if (!i || !i.naturalWidth) return 0; const w = h * i.naturalWidth / i.naturalHeight;
  c.save(); c.translate(x, y); if (o.rot) c.rotate(o.rot); c.scale((o.flip ? -1 : 1) * (o.sx || 1), o.sy || 1); if (o.a != null) c.globalAlpha = clamp(o.a, 0, 1);
  c.drawImage(i, -w * (o.ax == null ? .5 : o.ax), -h * (o.ay == null ? .5 : o.ay), w, h); c.restore(); return w;
}
const bdg = k => `<img class="bdg" src="${SRC('s/badge_' + k + '.webp')}" alt="">`;
const pic = (n, cls = '') => `<img class="${cls}" src="${SRC('s/' + n + '.webp')}" alt="">`;

/* ---------- Hub ---------- */
function setSession(code) { session = code; const u = new URL(location.href); u.searchParams.set('s', code); try { history.replaceState(null, '', u); } catch (e) {} }
function joinUrl() { const u = new URL(location.href); u.searchParams.set('s', session); return u.toString(); }
function newCode() { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; let c = ''; for (let i = 0; i < 4; i++) c += a[Math.random() * a.length | 0]; return c; }

const HAT_Q = [
  ['Über Nacht fällt ein Meter Schnee. Was tust du zuerst?', 'Als Erster den steilsten Hang hinunterrodeln', 'Eine Schneeballschlacht organisieren – und mein Team gewinnt', 'Den Weg freischaufeln, damit alle zum Frühstück kommen', 'Herausfinden, warum jede Schneeflocke anders aussieht'],
  ['Aus dem verbotenen Korridor kommt ein seltsames Geräusch.', 'Zauberstab raus und nachsehen', 'Abwarten, wer zuerst geht – und daraus meinen Vorteil ziehen', 'Die anderen holen, allein geht hier niemand rein', 'Erst lauschen und überlegen, was es sein könnte'],
  ['Welches Geschenk würdest du am liebsten auspacken?', 'Einen Besen, der schneller ist als erlaubt', 'Einen Schlüssel für Türen, die anderen verschlossen bleiben', 'Einen selbstgestrickten Pullover von jemandem, der mich mag', 'Ein Buch, das vor mir noch niemand gelesen hat'],
  ['Dein Haus liegt beim Pokal knapp hinten. Du …', '… gehst im letzten Spiel volles Risiko', '… findest die Lücke in den Regeln', '… feuerst alle an und übst mit den Schwächsten', '… rechnest aus, wo die meisten Punkte zu holen sind'],
  ['Was sollen andere über dich sagen?', '„Traut sich, was sich sonst keiner traut.“', '„Wird es noch weit bringen.“', '„Auf den kann man sich immer verlassen.“', '„Weiß auf alles eine Antwort.“'],
  ['Auf dem Tisch steht ein unbeschrifteter Zaubertrank.', 'Ich probiere einen Schluck', 'Ich lasse erst jemand anderen probieren', 'Ich schreibe „Vorsicht“ darauf, damit niemandem etwas passiert', 'Ich untersuche Farbe, Geruch und Dampf'],
  ['Mitternacht auf der Weihnachtsfeier. Wo findet man dich?', 'Mitten auf der Tanzfläche', 'Im Gespräch mit den wichtigsten Leuten im Raum', 'Am Buffet – ich sorge dafür, dass alle versorgt sind', 'In der Ecke, in einer hitzigen Diskussion über ein Rätsel']
];
const HATI = n => SRC('s/hat' + n + '.webp'), hatImg = (n, cls) => `<img class="hatpic ${cls || ''}" src="${HATI(n)}" alt="">`;
// Posen: 1 auf dem Hocker, 2/3 spricht, 4 grübelt, 5 lacht, 6 ruft, 7 schmunzelt, 8 schläft
function hatPlay(img, frames, ms, end) { clearInterval(img._t); let i = 0; const set = n => { img.src = HATI(n); img.classList.remove('pop'); void img.offsetWidth; img.classList.add('pop'); }; set(frames[0]); img._t = setInterval(() => { i++; if (!img.isConnected) return clearInterval(img._t); if (i >= frames.length) { clearInterval(img._t); if (end) set(end); return; } set(frames[i]); }, ms); }
function sortMe(sc) { const mx = Math.max(...sc), top = [...'gshr'].filter((k, i) => sc[i] === mx); me.house = top[Math.random() * top.length | 0]; me.sc = sc; LS.set('hp_me', me); return me.house; }
function renderHat() {
  const app = $('#app'), sc = [0, 0, 0, 0]; let qi = 0; scrollTo(0, 0); for (let n = 1; n <= 8; n++) new Image().src = HATI(n);
  app.innerHTML = `<div class="hero" style="background-image:url(${SRC('bg_hub.jpg')});min-height:22vh;padding-bottom:70px"><h1 style="font-size:30px">Der Sprechende Hut</h1></div><div class="card join hat">${hatImg(1)}<div class="hq"></div></div>`;
  const card = app.querySelector('.hat'), img = card.querySelector('.hatpic'), box = card.querySelector('.hq');
  const ask = () => { const q = HAT_Q[qi], ord = [0, 1, 2, 3].sort(() => Math.random() - .5); hatPlay(img, [2, 3, 2, 3, 2], 230, 7);
    box.innerHTML = `<p class="l" style="text-align:center">Frage ${qi + 1} von ${HAT_Q.length}</p><div class="hbar"><i style="width:${qi / HAT_Q.length * 100}%"></i></div><h2>${esc(q[0])}</h2><div class="ans">${ord.map(k => `<button data-k="${k}">${esc(q[k + 1])}</button>`).join('')}</div>`;
    box.querySelectorAll('.ans button').forEach(b => b.onclick = ev => { sc[+b.dataset.k]++; sfx.tone(520 + qi * 40, .08, 'triangle', .08); FX.burst(ev.clientX, ev.clientY, { n: 14, color: '#ffd76a', speed: 160, grav: 200 }); qi++; qi < HAT_Q.length ? ask() : think(); }); };
  const think = async () => { box.innerHTML = `<h2>Hmm … schwierig, sehr schwierig …</h2><p class="muted center">Der Hut überlegt.</p>`; img.classList.add('think'); hatPlay(img, [4, 7, 4, 2, 4, 7, 4], 420, 4);
    const h = sortMe(sc), H = HOUSES[h]; await sleep(3100); if (!img.isConnected) return; img.classList.remove('think'); hatPlay(img, [6, 6, 6, 3, 5], 420, 5); sfx.win(); FX.shake && FX.shake(8); FX.confetti([H.c2, '#ffd76a', '#ffffff']); FX.ring(innerWidth / 2, innerHeight * .45, H.c2, 320, .8);
    box.innerHTML = `<div class="hres" style="--hc:${H.c}">${bdg(h)}<p class="muted" style="margin:10px 0 0">${esc(me.name)}, du gehörst nach</p><h2 class="hname">${H.n.toUpperCase()}!</h2></div><button class="btn" id="hatgo" style="width:100%;margin-top:18px">Zu den Winterspielen</button>`;
    $('#hatgo').onclick = () => startHub(); };
  // Der Hut ruht auf dem Hocker und erwacht
  box.innerHTML = `<h2>Setz mich auf …</h2><p class="muted center">Sieben Fragen, dann weiß ich, wohin du gehörst.</p><button class="btn" id="hatstart" style="width:100%;margin-top:6px">Hut aufsetzen</button>`;
  $('#hatstart').onclick = () => { sfx.unlock(); hatPlay(img, [8, 4, 2], 260); setTimeout(ask, 800); };
}
function renderJoin() {
  clearInterval(hubTimer);
  const app = $('#app'), has = me && me.sc;
  app.innerHTML = `<div class="hero" style="background-image:url(${SRC('bg_hub.jpg')});min-height:42vh;padding-bottom:84px"><h1>Hogwarts<br><em>Winterspiele</em></h1><p>Sechs Prüfungen. Vier Häuser. Ein Pokal.</p></div>
    <div class="card join">
    <p class="l" style="margin-top:0">Dein Name</p><input id="nm" maxlength="18" placeholder="z. B. Luna" value="${me ? esc(me.name) : ''}">
    <p class="l">Dein Haus</p>${has ? `<div class="pick one"><button class="on" style="--hc:${HOUSES[me.house].c}" disabled>${bdg(me.house)} ${HOUSES[me.house].n}</button></div><p class="muted" style="margin:8px 0 0;font-size:13px">Vom Sprechenden Hut zugeteilt – das bleibt so.</p>` : `<div class="hatrow">${hatImg(1, 'small')}<p class="muted" style="margin:0;font-size:14px">Das entscheidet gleich der Sprechende Hut – mit sieben Fragen.</p></div>`}
    <p class="l">Session-Code</p><input id="cd" maxlength="8" placeholder="leer lassen = neue Session" value="${esc(session)}" style="text-transform:uppercase;letter-spacing:.2em">
    <button class="btn" id="go" style="width:100%;margin-top:20px">${has ? 'Eintreten' : 'Zum Sprechenden Hut'}</button>
    ${ON ? '' : '<p class="muted center" style="margin:14px 0 0">Demo-Modus: Ergebnisse bleiben nur auf diesem Gerät.</p>'}
    <p class="note"><b>Nur zum Spaß.</b> Das ist ein privates Fan-Spiel für unsere Feier, kein offizielles Produkt, und es gibt nichts zu gewinnen außer Ruhm für dein Haus. <b>Was gespeichert wird:</b> dein Spielname, dein Haus und deine Punkte – alle Mitspieler können sie sehen, nimm also gern einen Spitznamen. Die Kamera dient nur bei der Schnatz-Jagd als Hintergrund, das Bild bleibt auf deinem Handy und wird nicht aufgezeichnet. Die Seite läuft über GitHub und Supabase; wie bei jeder Webseite sehen diese Dienste deine IP-Adresse. Keine Werbung, kein Tracking, keine Anmeldung.</p></div>`;
  $('#go').onclick = async () => {
    const name = $('#nm').value.trim().slice(0, 18); if (!name) { $('#nm').focus(); return; }
    const code = $('#cd').value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || newCode();
    me = { ...(me || {}), id: (me && me.id) || uuid(), name, house: (me && me.house) || 'g' }; LS.set('hp_me', me); setSession(code); sfx.unlock();
    if (!me.sc) return renderHat();
    sfx.win(); FX.confetti([HOUSES[me.house].c2, '#ffd76a', '#ffffff']); startHub();
  };
}

async function refresh() {
  try { await pull(); } catch (e) {}
  if ($('#stage').hidden) paintHub();
}
function startHub() { if (!startHub.once) { startHub.once = true; try { const u = new URL(location.href); if (u.searchParams.get('go') === 'schnatz') { u.searchParams.delete('go'); history.replaceState(null, '', u); setTimeout(() => { if ($('#stage').hidden) { window.HP_JOIN = 'schnatz'; play('schnatz'); } }, 700); } } catch (e) {} } renderHub(); clearInterval(hubTimer); hubTimer = setInterval(() => { if ($('#stage').hidden && !document.hidden) setTimeout(refresh, Math.random() * 3000); }, ON ? 9000 : 15000); }
function renderHub() {
  const h = HOUSES[me.house]; scrollTo(0, 0);
  $('#app').innerHTML = `<div class="hero" style="background-image:url(${SRC('bg_hub.jpg')})"><div class="topbar"><span class="me" style="--hc:${h.c}">${bdg(me.house)} ${esc(me.name)}</span><span class="sp"></span><button class="chip" id="qr">${esc(session)} <i>QR</i></button><button class="chip ic" id="snd"></button><button class="chip ic" id="chg">✎</button></div><h1>Hogwarts<br><em>Winterspiele</em></h1><p>Sechs Prüfungen. Vier Häuser. Ein Pokal.</p></div>
    <section style="margin-top:6px"><h2 class="sh">Hauspokal</h2><div class="race" id="race">${Object.keys(HOUSES).map(k => `<div class="rr ${k === me.house ? 'self' : ''}" data-k="${k}">${bdg(k)}<div class="rb"><div class="rf" style="--hc:${HOUSES[k].c};width:6%;background:linear-gradient(90deg,${HOUSES[k].c},${HOUSES[k].c2})"></div><span class="rn">${HOUSES[k].n}</span></div><b>0</b></div>`).join('')}</div></section>
    <div id="banner"></div>
    <section><h2 class="sh">Spiele</h2><div class="games" id="games">${GAMES.map((g, i) => `<div class="g" data-play="${g.id}" style="background-image:url(${SRC(g.bg)});--i:${i}">${pic(g.cover, 'cov')}<span class="best" hidden></span><div class="gi"><h3>${g.t}</h3><p>${g.d}</p><span class="go">Spielen</span></div></div>`).join('')}</div></section>
    <section><h2 class="sh">Rangliste</h2><div class="tabs" id="tabs"></div><div class="glass" id="lb"></div><p class="muted center">Platzpunkte je Spiel (25, 20, 16, …) plus 150 je gefangenem Schnatz. Es zählt dein bester Versuch.</p></section>`;
  const snd = $('#snd'); const ps = () => snd.textContent = sfx.on ? '♪' : '∅'; ps();
  snd.onclick = () => { sfx.on = !sfx.on; LS.set('hp_snd', sfx.on); ps(); };
  $('#chg').onclick = renderJoin; $('#qr').onclick = showQR;
  document.querySelectorAll('#games .g').forEach(b => {
    b.onclick = ev => { sfx.unlock(); sfx.tone(520, .1, 'triangle', .09); FX.ring(ev.clientX, ev.clientY, '#ffd76a', 160, .5); FX.burst(ev.clientX, ev.clientY, { n: 26, speed: 260, grav: 200 }); play(b.dataset.play); };
    b.onpointermove = ev => { const r = b.getBoundingClientRect(); b.style.setProperty('--ry', ((ev.clientX - r.left) / r.width - .5) * 14 + 'deg'); b.style.setProperty('--rx', -((ev.clientY - r.top) / r.height - .5) * 12 + 'deg'); };
    b.onpointerleave = () => { b.style.setProperty('--ry', '0deg'); b.style.setProperty('--rx', '0deg'); };
  });
  paintHub(); refresh();
}
function paintHub() {
  const race = $('#race'); if (!race) return;
  const st = standings(), order = Object.keys(HOUSES).sort((a, b) => st.house[b] - st.house[a]), mx = Math.max(1, ...Object.values(st.house));
  race.querySelectorAll('.rr').forEach(r => { const k = r.dataset.k; r.style.order = order.indexOf(k); r.querySelector('.rf').style.width = Math.max(6, st.house[k] / mx * 100) + '%'; r.querySelector('b').textContent = st.house[k]; });
  const open = ((ON && board && board.open) || []).filter(o => o.game === 'duell' || o.game === 'schnatz');
  $('#banner').innerHTML = (activeRound ? `<div class="banner"><span>Der Schnatz ist los!</span><button class="btn small" data-go="schnatz">Mitjagen</button></div>` : '') + open.map(o => o.game === 'schnatz' ? `<div class="banner"><span>${esc(o.by || 'Jemand')} lädt zur Schnatz-Jagd ein (${o.n}/20)</span><button class="btn small" data-go="schnatz">Beitreten</button></div>` : `<div class="banner alt"><span>${esc(o.by || 'Jemand')} sucht einen Duellgegner</span><button class="btn small" data-go="duell">Annehmen</button></div>`).join('');
  $('#banner').querySelectorAll('[data-go]').forEach(b => b.onclick = () => { window.HP_JOIN = b.dataset.go; play(b.dataset.go); });
  document.querySelectorAll('#games .g').forEach(b => { const o = open.find(o => o.game === b.dataset.play); let lb = b.querySelector('.lob'); if (o) { if (!lb) { lb = el('span', 'lob'); b.append(lb); } lb.textContent = o.game === 'schnatz' ? 'Lobby offen · ' + o.n + '/20' : 'Gegner wartet'; } else if (lb) lb.remove(); });
  document.querySelectorAll('#games .g').forEach(b => { const x = (st.perGame[b.dataset.play] || []).find(x => x.p.id === me.id), e = b.querySelector('.best'); e.hidden = !x; if (x) e.textContent = '★ ' + x.v; });
  $('#tabs').innerHTML = [['haus', 'Häuser'], ['alle', 'Gesamt'], ...GAMES.map(g => [g.id, g.t.replace(/^(Der|Die|Snapes|Goldene) /, '')])].map(([k, t]) => `<button class="tab ${tab === k ? 'on' : ''}" data-tab="${k}">${t}</button>`).join('');
  $('#tabs').querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; paintHub(); });
  let lb;
  if (tab === 'haus') lb = order.map((k, i) => `<tr class="${k === me.house ? 'self' : ''}"><td>${i + 1}</td><td>${bdg(k)}${HOUSES[k].n}</td><td>${st.house[k]}</td></tr>`).join('');
  else { const list = tab === 'alle' ? st.all : (st.perGame[tab] || []); lb = list.length ? list.map((x, i) => `<tr class="${x.p.id === me.id ? 'self' : ''}"><td>${x.r || i + 1}</td><td>${bdg(x.p.house)}${esc(x.p.name)}</td><td>${x.v}</td></tr>`).join('') : '<tr><td colspan="3" class="muted">Noch keine Ergebnisse.</td></tr>'; }
  $('#lb').innerHTML = `<table class="lb">${lb}</table>`;
}
function showQR() {
  const m = $('#modal'); let svg = '';
  try { const q = qrcode(0, 'M'); q.addData(joinUrl()); q.make(); svg = q.createSvgTag({ cellSize: 6, margin: 3 }); } catch (e) {}
  m.innerHTML = `<div class="card"><h2 style="color:#f6dfa4;margin-top:0">Session ${esc(session)}</h2>${svg}<p class="muted" style="word-break:break-all">${esc(joinUrl())}</p><button class="btn">Schließen</button></div>`;
  m.hidden = false; m.querySelector('button').onclick = () => { m.hidden = true; };
}

/* ---------- Spielrahmen ---------- */
function makeStage(g) {
  const root = $('#stage'); root.innerHTML = ''; root.hidden = false; root.style.animation = 'none'; void root.offsetWidth; root.style.animation = '';
  const bg = el('div', 'bg'); bg.style.backgroundImage = `url(${SRC(g.bg)})`; root.append(bg, el('div', 'atmo'));
  const cv = el('canvas'); root.append(cv);
  const hud = el('div', 'hud', '<button class="x">✕</button><div></div><div></div><div></div>'); root.append(hud);
  const tbar = el('div', 'tbar', '<i></i>'); root.append(tbar);
  const c = cv.getContext('2d');
  const S = { el: root, cv, c, bg, g, W: 0, H: 0, alive: true, done: false, t: 0, cleanup: [], rng: rngFrom(hash(session + ':' + g.id)) };
  const rs = () => { const d = Math.min(window.devicePixelRatio || 1, 2); S.W = root.clientWidth; S.H = root.clientHeight; cv.width = S.W * d; cv.height = S.H * d; c.setTransform(d, 0, 0, d, 0, 0); };
  rs(); addEventListener('resize', rs); S.cleanup.push(() => removeEventListener('resize', rs));
  const par = ev => { root.style.setProperty('--px', (ev.clientX / S.W - .5).toFixed(3)); root.style.setProperty('--py', (ev.clientY / S.H - .5).toFixed(3)); };
  root.addEventListener('pointermove', par); S.cleanup.push(() => root.removeEventListener('pointermove', par));
  FX.scene(g.id); S.cleanup.push(() => FX.scene('hub')); document.body.style.overflow = 'hidden'; S.cleanup.push(() => { document.body.style.overflow = ''; });
  root.onscroll = () => { if (root.scrollTop || root.scrollLeft) root.scrollTop = root.scrollLeft = 0; };
  const cells = hud.querySelectorAll('div');
  S.hud = (a, b, d) => { if (cells[0].textContent !== a) cells[0].textContent = a || ''; if (cells[1].textContent !== b) cells[1].textContent = b || ''; if (cells[2].textContent !== d) cells[2].textContent = d || ''; };
  S.progress = f => { tbar.firstChild.style.transform = `scaleX(${clamp(1 - f, 0, 1)})`; };
  S.loop = fn => { let last = performance.now(); const f = n => { if (!S.alive) return; const dt = Math.min(.05, (n - last) / 1000); last = n; S.t += dt; fn(dt); requestAnimationFrame(f); }; requestAnimationFrame(f); };
  S.toast = (txt, col = '#fff') => { const t = el('div', 'toast'); t.textContent = txt; t.style.color = col; root.append(t); setTimeout(() => t.remove(), 800); };
  S.flash = col => { const f = el('div', 'flash'); f.style.background = `radial-gradient(circle,transparent 30%,${col})`; root.append(f); setTimeout(() => f.remove(), 500); FX.shake(7); };
  S.close = () => { if (S.closed) return; S.closed = true; S.alive = false; S.cleanup.forEach(f => { try { f(); } catch (e) {} }); root.hidden = true; root.innerHTML = ''; };
  hud.querySelector('.x').onclick = () => { S.close(); renderHub(); };
  return S;
}
function intro(S, html, btn = 'Los!') {
  return new Promise(res => { const p = el('div', 'card', `${pic(S.g.cover, 'cardpic')}<h2>${S.g.t}</h2>${html}<button class="btn">${btn}</button>`); S.el.append(p); p.querySelector('button').onclick = ev => { sfx.unlock(); sfx.tone(700, .1, 'triangle', .1); FX.ring(ev.clientX, ev.clientY, '#ffd76a', 220, .6); FX.burst(ev.clientX, ev.clientY, { n: 40, speed: 340, grav: 260 }); p.remove(); res(); }; });
}
async function finish(S, score, line, extra) {
  if (S.done) return; S.done = true; S.alive = false; score = clamp(Math.round(score), 0, 100000);
  score > 0 ? sfx.win() : sfx.bad(); if (score > 0) FX.confetti([HOUSES[me.house].c2, '#ffd76a', '#ffffff']);
  const p = el('div', 'card', `${pic(S.g.cover, 'cardpic')}<h2>${esc(line || 'Geschafft!')}</h2>${extra ? `<p>${esc(extra)}</p>` : ''}<div class="big">0</div><p class="muted">Punkte</p><p class="rk muted">Wird gewertet …</p><div class="row" style="justify-content:center"><button class="btn" data-a="again">Nochmal</button><button class="btn ghost" data-a="hub">Zum Hub</button></div>`);
  S.el.append(p); const big = p.querySelector('.big'), t0 = performance.now();
  (function up(n) { const u = clamp((n - t0) / 900, 0, 1); big.textContent = Math.round(score * (1 - Math.pow(1 - u, 3))); if (u < 1 && big.isConnected) requestAnimationFrame(up); })(t0);
  p.querySelector('[data-a=again]').onclick = () => { S.close(); play(S.g.id); };
  p.querySelector('[data-a=hub]').onclick = () => { S.close(); renderHub(); };
  await DB.submit(S.g.id, score);
  try { await pull(); } catch (e) {}
  const st = standings(), list = st.perGame[S.g.id] || [], x = list.find(x => x.p.id === me.id), rk = p.querySelector('.rk');
  if (rk && x) rk.textContent = `Platz ${x.r} von ${(st.cnt || {})[S.g.id] || list.length} · dein Bestwert ${x.v}`;
}
function play(id) { const g = GAMES.find(x => x.id === id); const S = makeStage(g); Promise.resolve(G[id](S)).catch(e => { console.error(e); if (!S.closed) { S.close(); renderHub(); } }); }
function ptr(S, ev) { const r = S.cv.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; }
const fmt = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const G = {};

/* ---------- 1. Weihnachtsball-Walzer ---------- */
G.walzer = async S => {
  await intro(S, '<p>Tippe links oder rechts, wenn die Fußspur die goldene Linie erreicht.</p><p><b>McGonagall schaut:</b> dann nicht tippen!</p><p class="muted">Drei Leben. Falsche Tipper kosten eines, verpasste Schritte nur die Kombo.</p>');
  const rng = S.rng, beat = .44, dur = 60, travel = 1.9, notes = [], mcg = [];
  for (let w = 9 + rng() * 3; w < dur - 5; w += 9 + rng() * 5) mcg.push([w, w + 2.2]);
  let side = 0;
  for (let b = 5; b * beat < dur; b++) {
    const t = b * beat, pos = b % 3, inM = mcg.some(m => t > m[0] - .25 && t < m[1] + .25);
    const p = pos === 0 ? .95 : (t < 18 ? .25 : t < 40 ? .5 : .7);
    if (rng() < p) { if (pos === 0) side = 1 - side; notes.push({ t, l: pos === 0 ? side : (rng() < .5 ? 0 : 1), decoy: inM, hit: false }); }
  }
  let score = 0, combo = 0, best = 0, lives = 3, lastBeat = -1, pulse = 0; const pad = [0, 0], COL = ['#7fc4ff', '#ffd76a'];
  const geo = () => { const hitY = S.H * .8, per = y => .34 + .66 * clamp(y / hitY, 0, 1.2); return { hitY, per, lx: (l, y) => S.W / 2 + (l ? 1 : -1) * S.W * .235 * per(y), edge: (s, y) => S.W / 2 + s * S.W * .47 * per(y) }; };
  const lose = why => { lives--; combo = 0; sfx.bad(); sfx.buzz(); S.flash('#b3262b'); S.toast(why, '#ff8a8a'); };
  const down = ev => {
    if (!S.alive) return; const T = S.t, lane = ptr(S, ev).x < S.W / 2 ? 0 : 1, G = geo(); pad[lane] = 1;
    if (mcg.some(m => T > m[0] && T < m[1])) return lose('Erwischt!');
    let n = null, bd = 9; for (const x of notes) { if (x.hit || x.decoy || x.l !== lane) continue; const d = Math.abs(x.t - T); if (d < bd) { bd = d; n = x; } }
    if (!n || bd > .2) return lose('Auf den Fuß getreten!');
    n.hit = true; combo++; best = Math.max(best, combo); const perf = bd < .08; score += (perf ? 100 : 50) * (1 + Math.floor(combo / 5) * .2);
    S.toast(perf ? 'Perfekt!' : 'Gut', perf ? '#ffe08a' : '#cfe3ff'); sfx.tone(lane ? 784 : 587, .09, 'triangle', .1);
    const x = G.lx(lane, G.hitY); FX.burst(x, G.hitY, { n: perf ? 34 : 14, color: COL[lane], speed: perf ? 380 : 220, grav: 380, dir: -1.57, spread: 2.6, size: 8 }); if (perf) FX.ring(x, G.hitY, COL[lane], 110, .45);
    if (combo && combo % 10 === 0) { FX.ring(S.W / 2, G.hitY, '#ffffff', S.W * .7, .7); S.toast('Kombo ×' + combo, '#fff'); }
  };
  S.cv.addEventListener('pointerdown', down);
  S.loop(dt => {
    const { c, W, H } = S, T = S.t, G = geo(), hitY = G.hitY; pulse = Math.max(0, pulse - dt * 3); pad[0] = Math.max(0, pad[0] - dt * 5); pad[1] = Math.max(0, pad[1] - dt * 5);
    const b = Math.floor(T / beat); if (b !== lastBeat) { lastBeat = b; if (b % 3 === 0) { sfx.tone(110, .3, 'sine', .16); pulse = 1; } else sfx.tone(330, .12, 'sine', .05); }
    for (const n of notes) if (!n.hit && !n.decoy && !n.missed && n.t < T - .2) { n.missed = true; combo = 0; }
    c.clearRect(0, 0, W, H);
    const road = c.createLinearGradient(0, 0, 0, H); road.addColorStop(0, 'rgba(8,10,30,0)'); road.addColorStop(.25, 'rgba(8,10,30,.55)'); road.addColorStop(1, 'rgba(8,10,30,.82)');
    c.fillStyle = road; c.beginPath(); c.moveTo(G.edge(-1, 0), 0); c.lineTo(G.edge(1, 0), 0); c.lineTo(G.edge(1, H), H); c.lineTo(G.edge(-1, H), H); c.closePath(); c.fill();
    c.lineWidth = 2; for (const s of [-1, 0, 1]) { const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(245,201,106,0)'); g.addColorStop(1, s ? 'rgba(245,201,106,.9)' : 'rgba(245,201,106,.3)'); c.strokeStyle = g; c.beginPath(); c.moveTo(G.edge(s, 0), 0); c.lineTo(G.edge(s, H), H); c.stroke(); }
    for (let k = Math.ceil(T / beat); k * beat < T + travel; k++) { const y = hitY - (k * beat - T) / travel * hitY; c.strokeStyle = `rgba(255,255,255,${k % 3 === 0 ? .16 : .05})`; c.lineWidth = 1; c.beginPath(); c.moveTo(G.edge(-1, y), y); c.lineTo(G.edge(1, y), y); c.stroke(); }
    c.shadowColor = '#ffd36b'; c.shadowBlur = 18 + pulse * 26; c.strokeStyle = '#fff3c9'; c.lineWidth = 4 + pulse * 3; c.beginPath(); c.moveTo(G.edge(-1, hitY), hitY); c.lineTo(G.edge(1, hitY), hitY); c.stroke(); c.shadowBlur = 0;
    for (const l of [0, 1]) { const x = G.lx(l, hitY), g = c.createRadialGradient(x, hitY, 4, x, hitY, 46 + pad[l] * 16); g.addColorStop(0, l ? `rgba(255,215,106,${.25 + pad[l] * .6})` : `rgba(127,196,255,${.25 + pad[l] * .6})`); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.beginPath(); c.arc(x, hitY, 62, 0, 7); c.fill(); c.strokeStyle = COL[l]; c.lineWidth = 2.5; c.beginPath(); c.arc(x, hitY, 34 + pad[l] * 8, 0, 7); c.stroke(); }
    for (const n of notes) {
      if (n.hit) continue; const y = hitY - (n.t - T) / travel * hitY; if (y < -40 || y > H + 60) continue;
      const k = G.per(y), x = G.lx(n.l, y), col = n.decoy ? '#9a9aa6' : COL[n.l], a = clamp(y / (hitY * .18), 0, 1);
      c.globalAlpha = a; c.fillStyle = col; c.shadowColor = col; c.shadowBlur = 20 * k;
      for (const dx of [-14, 14]) { c.beginPath(); c.ellipse(x + dx * k, y - 7 * k, 10 * k, 17 * k, dx > 0 ? .12 : -.12, 0, 7); c.fill(); c.beginPath(); c.ellipse(x + dx * k, y + 17 * k, 8 * k, 8 * k, 0, 0, 7); c.fill(); }
      c.shadowBlur = 0; c.globalAlpha = 1;
    }
    const m = mcg.find(m => T > m[0] - .7 && T < m[1]);
    if (m) { const act = T > m[0]; c.fillStyle = act ? 'rgba(150,20,30,.32)' : 'rgba(150,120,20,.16)'; c.fillRect(0, 0, W, H);
      const sl = 1 - Math.pow(1 - clamp((T - (m[0] - .7)) / .4, 0, 1), 3), ph = Math.min(200, H * .27); spr(c, 'mcg', W - ph * .42 * sl + ph * .6 * (1 - sl), H * .13 + ph * .5, ph, { rot: (1 - sl) * .35 });
      c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = '700 22px Cinzel,Georgia,serif'; c.shadowColor = '#000'; c.shadowBlur = 10; c.fillText(act ? 'McGonagall schaut!' : 'Achtung …', W * .38, H * .2); if (act) c.fillText('Nicht tippen!', W * .38, H * .2 + 30); c.shadowBlur = 0; }
    S.hud('♥ '.repeat(lives) || '–', Math.round(score) + (combo > 4 ? '  ×' + combo : ''), fmt(dur - T)); S.progress(T / dur);
    if (lives <= 0) finish(S, score, 'Von der Tanzfläche gezogen', 'Längste Serie: ' + best);
    else if (T >= dur) finish(S, score, 'Ballkönigswürdig!', 'Längste Serie: ' + best);
  });
};

/* ---------- 2. Schneeballschlacht ---------- */
G.schnee = async S => {
  await intro(S, '<p>Wische nach oben, um Schneebälle zu werfen. Der Wind lenkt sie ab.</p><p>Ziele: Quirrell, Malfoy, Crabbe &amp; Goyle, Dementoren.<br><b>Nicht treffen:</b> Hedwig und Hagrid.</p><p class="muted">60 Sekunden. Fehlwürfe beenden die Serie.</p>');
  const rng = S.rng, dur = 60;
  const TT = [{ k: 'quirrell', n: 'Quirrell', p: 50, w: 3, h: 150 }, { k: 'malfoy', n: 'Malfoy', p: 30, w: 4, h: 140 }, { k: 'crabbe', n: 'Crabbe & Goyle', p: 20, w: 2.5, h: 140 }, { k: 'dementor', n: 'Dementor', p: 40, w: 3, h: 165, fl: 1 }, { k: 'hedwig', n: 'Hedwig', p: -40, w: 2.2, h: 80, fl: 2 }, { k: 'hagrid', n: 'Hagrid', p: -50, w: 1.6, h: 185 }];
  const tw = TT.reduce((a, t) => a + t.w, 0), ROW = [{ y: .54, s: .5 }, { y: .67, s: .72 }, { y: .82, s: 1 }];
  const plan = []; for (let t = .5; t < dur; t += .6 + rng() * .65) { let r = rng() * tw, k = 0; while ((r -= TT[k].w) > 0) k++; plan.push({ t, k, row: rng() * 3 | 0, dir: rng() < .5 ? -1 : 1, v: 70 + rng() * 90, ph: rng() * 6 }); }
  const winds = []; for (let i = 0; i < 4; i++) winds.push([-70, -35, 0, 35, 70][rng() * 5 | 0]);
  let pi = 0, targets = [], balls = [], parts = [], score = 0, combo = 0, cool = 0, st = null;
  S.cv.addEventListener('pointerdown', ev => { st = ptr(S, ev); });
  S.cv.addEventListener('pointerup', ev => {
    if (!st || !S.alive) return; const p = ptr(S, ev), dx = p.x - st.x, dy = p.y - st.y, len = Math.hypot(dx, dy); st = null;
    if (dy > -25 || len < 30 || cool > 0) return; cool = .35; const sp = Math.max(520, S.H * .95);
    balls.push({ x: S.W / 2, y: S.H * .93, vx: dx / len * sp, vy: dy / len * sp, rot: 0 }); sfx.tone(420, .08, 'sine', .06);
  });
  const burst = (x, y, n, col) => FX.burst(x, y, { n: n * 2.5 | 0, color: col, speed: 320, grav: 620, size: 8, life: .8 }); S.cleanup.push(() => { FX.wind = 0; });
  S.loop(dt => {
    const { c, W, H } = S, T = S.t, wind = winds[Math.min(3, T / 15 | 0)], k = Math.min(1.15, H / 760); cool -= dt; FX.wind = wind; S.progress(T / dur);
    while (pi < plan.length && plan[pi].t <= T) { const p = plan[pi++], R = ROW[p.row], tt = TT[p.k]; targets.push({ ...tt, row: p.row, ph: p.ph, dir: p.dir, x: p.dir > 0 ? -90 : W + 90, vx: p.dir * p.v * R.s, hh: tt.h * R.s * k, hit: 0 }); }
    for (const t of targets) { if (t.hit) { t.hit += dt; continue; } t.x += t.vx * dt; const feet = H * ROW[t.row].y; t.cy = feet - t.hh / 2 - (t.fl === 2 ? t.hh * 1.5 : t.fl ? 12 : 0) + (t.fl ? Math.sin(T * 3 + t.ph) * 7 : Math.abs(Math.sin(T * 7 + t.ph)) * -3); t.feet = feet; }
    targets = targets.filter(t => t.x > -120 && t.x < W + 120 && t.hit < .5);
    for (const b of balls) {
      b.vx += wind * 2.2 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.rot += dt * 9; FX.burst(b.x, b.y, { n: 1, color: '#cfe6ff', speed: 26, life: .4, size: 12, grav: 40 }); b.r = 17 * clamp((b.y / H - .3) / .6, .3, 1) * k;
      for (const t of targets) { if (t.hit) continue; const wd = t.hh * (IMG[t.k].naturalWidth / IMG[t.k].naturalHeight || .6);
        if (Math.abs(b.y - t.cy) < t.hh * .45 && Math.abs(b.x - t.x) < wd * .4 + b.r * .4) {
          t.hit = .001; b.dead = true; burst(b.x, b.y, 16, '#fff');
          FX.ring(b.x, b.y, t.p > 0 ? '#ffffff' : '#ff5a4a', 110, .45); if (t.p > 0) { combo++; const pts = t.p + (combo - 1) * 5; score += pts; S.toast('+' + pts + (combo > 2 ? '  Serie ×' + combo : ''), '#bff5c8'); sfx.ok(); }
          else { combo = 0; score += t.p; S.toast(t.n + '! ' + t.p, '#ff8a8a'); sfx.bad(); sfx.buzz(); S.flash('#b3262b'); }
          break; } }
      if (!b.dead && (b.y < H * .3 || b.x < -30 || b.x > W + 30)) { b.dead = true; combo = 0; burst(b.x, b.y, 6, '#dfeaff'); }
    }
    balls = balls.filter(b => !b.dead);
    parts = parts.filter(p => { p.l -= dt; p.vy += 500 * dt; p.x += p.vx * dt; p.y += p.vy * dt; return p.l > 0; });
    c.clearRect(0, 0, W, H);
    for (const t of [...targets].sort((a, b) => a.row - b.row)) {
      c.fillStyle = 'rgba(10,20,50,.28)'; c.beginPath(); c.ellipse(t.x, t.feet, t.hh * .26, t.hh * .06, 0, 0, 7); c.fill();
      spr(c, t.k, t.x, t.cy + (t.hit ? t.hit * 60 : 0), t.hh, { rot: t.hit ? t.hit * 2.4 * t.dir : 0, a: t.hit ? 1 - t.hit * 2 : 1, flip: t.k === 'quirrell' ? t.dir < 0 : t.dir > 0 && t.k !== 'hagrid' && t.k !== 'crabbe' });
    }
    for (const b of balls) spr(c, 'ball', b.x, b.y, b.r * 2, { rot: b.rot });
    for (const p of parts) { c.globalAlpha = clamp(p.l * 2, 0, 1); c.fillStyle = p.col; c.beginPath(); c.arc(p.x, p.y, 3, 0, 7); c.fill(); } c.globalAlpha = 1;
    spr(c, 'ball', W / 2, H * .93, 46 * k, { a: cool > 0 ? .35 : 1 });
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = 'rgba(10,15,38,.78)'; c.strokeStyle = '#b8975a'; c.lineWidth = 1; const bx = W - 118, by = H * .93 - 17;
    c.beginPath(); c.roundRect ? c.roundRect(bx, by, 106, 34, 10) : c.rect(bx, by, 106, 34); c.fill(); c.stroke();
    c.font = '700 15px Cinzel,Georgia,serif'; c.fillStyle = '#f6dfa4'; c.fillText('Wind ' + (wind === 0 ? '·' : (wind < 0 ? '←' : '→').repeat(Math.abs(wind) > 40 ? 2 : 1)), bx + 53, by + 18);
    S.hud('❄ ' + Math.round(score), combo > 1 ? 'Serie ×' + combo : '', fmt(dur - T));
    if (T >= dur) finish(S, score, score > 0 ? 'Schneeballkönig!' : 'Nachsitzen bei Filch');
  });
};

/* ---------- 3. Weihnachtspost-Chaos ---------- */
G.post = async S => {
  await intro(S, '<p>Wische jede Sendung in die Ecke ihres Hauses. Farbe und Wappentier zeigen, wohin.</p><p><b>Heuler:</b> dreimal schnell antippen, sonst ist Schluss.</p><p class="muted">Drei Fehler beenden die Runde. Alle 10 Sekunden wird es schneller.</p>');
  const rng = S.rng, dur = 90, COR = { g: [0, 0], s: [1, 0], h: [0, 1], r: [1, 1] };
  let score = 0, errs = 0, item = null, drag = null, count = 0, over = false, owl = 0, gone = [];
  const next = () => { const lvl = Math.floor(S.t / 10), howl = count > 4 && rng() < .14; count++; owl = .9;
    item = howl ? { howl: true, taps: 0, life: 2.3, x: 0, y: 0, age: 0 } : { house: 'gshr'[rng() * 4 | 0], life: Math.max(1.1, 3.2 * Math.pow(.9, lvl)), x: 0, y: 0, age: 0, tilt: (rng() - .5) * .3 }; item.max = item.life; };
  const err = why => { errs++; sfx.bad(); sfx.buzz(); S.flash('#b3262b'); S.toast(why, '#ff8a8a'); };
  S.cv.addEventListener('pointerdown', ev => {
    if (!item || !S.alive) return; const p = ptr(S, ev);
    if (item.howl) { item.taps++; sfx.tone(300 + item.taps * 120, .07, 'square', .07); FX.burst(S.W / 2, S.H * .52, { n: 20, color: '#ff7a4a', speed: 260, grav: 300 }); if (item.taps >= 3) { FX.ring(S.W / 2, S.H * .52, '#ffd76a', 200, .6); score += 30; S.toast('Entschärft! +30', '#bff5c8'); next(); } return; }
    drag = { sx: p.x, sy: p.y };
  });
  S.cv.addEventListener('pointermove', ev => { if (drag && item && !item.howl) { const p = ptr(S, ev); item.x = p.x - drag.sx; item.y = p.y - drag.sy; } });
  S.cv.addEventListener('pointerup', () => {
    if (!drag || !item || item.howl) { drag = null; return; } drag = null;
    if (Math.hypot(item.x, item.y) < 55) { item.x = item.y = 0; return; }
    const pick = Object.keys(COR).find(k => COR[k][0] === (item.x > 0 ? 1 : 0) && COR[k][1] === (item.y > 0 ? 1 : 0));
    gone.push({ n: 'b' + item.house, x: S.W / 2 + item.x, y: S.H * .52 + item.y, tx: COR[pick][0] ? S.W : 0, ty: COR[pick][1] ? S.H : S.H * .09, t: 0 });
    if (pick === item.house) { const gx = COR[pick][0] ? S.W - 50 : 50, gy = COR[pick][1] ? S.H - 50 : S.H * .09 + 50; FX.burst(gx, gy, { n: 44, color: HOUSES[pick].c2, speed: 380, grav: 300, size: 9 }); FX.ring(gx, gy, HOUSES[pick].c2, 170, .55); const pts = 10 * (Math.floor(S.t / 10) + 1); score += pts; S.toast('+' + pts, '#bff5c8'); sfx.ok(); } else err('Falsches Haus!');
    next();
  });
  next();
  S.loop(dt => {
    const { c, W, H } = S, T = S.t, cx = W / 2, cy = H * .52, R = Math.min(W, H) * .3, sz = Math.min(W, H) * .36; owl = Math.max(0, owl - dt);
    S.progress(T / dur); if (item && item.howl && Math.random() < .5) FX.burst(cx, cy - 20, { n: 1, color: item.life < 1 ? '#ff5a3a' : '#c9a0a0', speed: 50, dir: -1.57, spread: 1.2, grav: -80, life: .9, size: 14 }); if (item) { item.life -= dt; item.age += dt; if (item.life <= 0) { if (item.howl) { over = true; } else { err('Zu langsam!'); next(); } } }
    c.clearRect(0, 0, W, H); c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const k in COR) { const h = HOUSES[k], x = COR[k][0] ? W : 0, y = COR[k][1] ? H : H * .09, g = c.createRadialGradient(x, y, R * .2, x, y, R);
      g.addColorStop(0, h.c); g.addColorStop(.82, h.c); g.addColorStop(1, 'rgba(0,0,0,.0)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, R, 0, 7); c.fill();
      c.strokeStyle = 'rgba(246,223,164,.85)'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, R * .86, 0, 7); c.stroke();
      const tx = x + (COR[k][0] ? -1 : 1) * R * .4, ty = y + (COR[k][1] ? -1 : 1) * R * .4; spr(c, 'badge_' + k, tx, ty - 6, R * .46); c.font = '700 12px Cinzel,Georgia,serif'; c.fillStyle = '#fff'; c.shadowColor = '#000'; c.shadowBlur = 4; c.fillText(h.n, tx, ty + R * .3); c.shadowBlur = 0; }
    gone = gone.filter(g => { g.t += dt * 3.2; if (g.t >= 1) return false; spr(c, g.n, g.x + (g.tx - g.x) * g.t, g.y + (g.ty - g.y) * g.t, sz * (1 - g.t * .7), { a: 1 - g.t * .6, rot: g.t * 1.5 }); return true; });
    if (owl > 0) { const u = 1 - owl / .9; spr(c, 'owl', -60 + (W + 120) * u, H * .2 + Math.sin(u * 3.14) * H * .16, 90, { flip: false }); }
    if (item) {
      const pop = Math.min(1, item.age * 5), x = cx + item.x + (item.howl ? Math.sin(T * 60) * (4 + item.taps * 2) : 0), y = cy + item.y;
      c.strokeStyle = 'rgba(10,15,38,.55)'; c.lineWidth = 8; c.beginPath(); c.arc(x, y, sz * .62, 0, 7); c.stroke();
      c.strokeStyle = item.life / item.max < .3 ? '#ff6b5e' : '#f6dfa4'; c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); c.arc(x, y, sz * .62, -Math.PI / 2, -Math.PI / 2 + 6.283 * clamp(item.life / item.max, 0, 1)); c.stroke();
      if (item.howl) { spr(c, item.taps || item.life < 1.2 ? 'howler2' : 'howler', x, y, sz * (item.taps || item.life < 1.2 ? .95 : .7) * pop); c.font = '700 20px Cinzel,Georgia,serif'; c.fillStyle = '#fff'; c.shadowColor = '#000'; c.shadowBlur = 8; c.fillText('Heuler! ' + item.taps + '/3', x, y + sz * .8); c.shadowBlur = 0; }
      else spr(c, 'b' + item.house, x, y, sz * pop, { rot: item.tilt + item.x * .0012 });
    }
    S.hud('⏳ ' + score, 'Fehler ' + errs + '/3', 'Tempo ' + (Math.floor(T / 10) + 1));
    if (over) { FX.burst(cx, cy, { n: 160, color: '#ff5a3a', speed: 620, grav: 300, size: 12, life: 1.1 }); FX.ring(cx, cy, '#ff7a4a', Math.max(W, H), .8); FX.shake(16); S.flash('#ff2a2a'); finish(S, score, 'Der Heuler ist explodiert!', 'Mrs. Weasley ist nicht erfreut.'); }
    else if (errs >= 3) finish(S, score, 'Drei Irrläufer', 'Die Eulen streiken.');
    else if (T >= dur) finish(S, score, 'Post zugestellt!');
  });
};

/* ---------- 4. Snapes Winter-Zaubertrank ---------- */
G.trank = async S => {
  S.cv.style.display = 'none';
  await intro(S, '<p>Drei Kessel, jeder länger als der letzte.</p><p>1. Reihenfolge merken und antippen<br>2. Im grünen Tempo rühren<br>3. Abwechselnd kühlen</p><p class="muted">Eine falsche Zutat oder zu wildes Rühren lässt den Kessel explodieren.</p>');
  const ING = [['zimt', 'Zimt'], ['eis', 'Eiskristall'], ['haar', 'Einhornhaar'], ['ingwer', 'Ingwer'], ['anis', 'Sternanis'], ['mistel', 'Mistel'], ['honig', 'Honig'], ['orange', 'Orange']];
  const box = el('div', 'potion'); S.el.append(box); let total = 0;
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0;[a[i], a[j]] = [a[j], a[i]]; } return a; };
  for (let r = 0; r < 3 && S.alive; r++) {
    S.hud('Kessel ' + (r + 1) + '/3', '⚗ ' + total, '');
    const seq = shuffle([0, 1, 2, 3, 4, 5, 6, 7]).slice(0, 4 + r); let pts = 0, boom = '';
    box.innerHTML = '<h2>Merke dir die Reihenfolge</h2><div class="showing"></div><div class="nm"></div>';
    await sleep(600);
    for (let i = 0; i < seq.length && S.alive; i++) { $('.showing', box).innerHTML = pic(ING[seq[i]][0]); $('.nm', box).textContent = ING[seq[i]][1]; sfx.tone(440 + i * 60, .12, 'triangle', .08); await sleep(780); $('.showing', box).innerHTML = ''; await sleep(140); }
    if (!S.alive) return;
    box.innerHTML = `<h2>Jetzt du</h2><div class="dots"></div><div class="ings">${shuffle([0, 1, 2, 3, 4, 5, 6, 7]).map(i => `<button data-i="${i}">${pic(ING[i][0])}<small>${ING[i][1]}</small></button>`).join('')}</div>`;
    const okSeq = await new Promise(res => { let k = 0; box.querySelectorAll('button').forEach(b => b.onclick = () => { if (+b.dataset.i === seq[k]) { const rr = b.getBoundingClientRect(); FX.burst(rr.left + rr.width / 2, rr.top + rr.height / 2, { n: 22, color: '#7dffb4', speed: 240, grav: 260 }); b.classList.add('ok'); b.disabled = true; k++; $('.dots', box).textContent = '●'.repeat(k) + '○'.repeat(seq.length - k); sfx.tone(500 + k * 70, .08, 'triangle', .08); if (k === seq.length) res(true); } else res(false); }); S.cleanup.push(() => res(false)); });
    if (!S.alive) return;
    if (!okSeq) boom = 'Falsche Zutat!';
    else {
      pts += 300;
      box.innerHTML = `<h2>Rühren – Tempo halten!</h2><div class="stir">${pic('cauldron', 'cauldron')}</div><div class="tempo"><div class="zone"></div><div class="mark"></div></div><div class="dots"></div>`;
      const ring = $('.stir', box), mark = $('.mark', box); let last = null, hist = [], inBand = 0, over = 0, speed = 0; const T0 = performance.now(), LEN = 6000;
      const mv = ev => { const b = ring.getBoundingClientRect(), a = Math.atan2(ev.clientY - (b.top + b.height / 2), ev.clientX - (b.left + b.width / 2)); if (last != null) { let d = a - last; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; hist.push([performance.now(), Math.abs(d)]); } last = a; };
      ring.addEventListener('pointermove', mv); ring.addEventListener('pointerdown', ev => { last = null; mv(ev); });
      let prev = T0;
      while (S.alive && performance.now() - T0 < LEN && over < 1.1) {
        await sleep(50); const n = performance.now(), dt = (n - prev) / 1000; prev = n; hist = hist.filter(h => n - h[0] < 400);
        speed = hist.reduce((a, h) => a + h[1], 0) / (2 * Math.PI) / .4;
        if (speed >= .7 && speed <= 1.3) inBand += dt; if (speed > 1.6) over += dt;
        { const rb = ring.getBoundingClientRect(), rx = rb.left + rb.width / 2, ry = rb.top + rb.height / 2, good = speed >= .7 && speed <= 1.3; if (last != null && speed > .15) FX.burst(rx + Math.cos(last) * rb.width * .46, ry + Math.sin(last) * rb.width * .46, { n: 3, color: good ? '#ffd76a' : speed > 1.6 ? '#ff5a4a' : '#9fb4d8', speed: 40, life: .9, size: 9, tx: rx, ty: ry, pull: 5, drag: 1.5 }); if (Math.random() < .5) FX.burst(rx + (Math.random() - .5) * rb.width * .3, ry - rb.width * .08, { n: 1, color: good ? '#ffe9a0' : '#c8d0e8', speed: 30, dir: -1.57, spread: .8, grav: -120, life: 1, size: 10 }); }
        mark.style.left = clamp(speed / 2 * 100, 0, 100) + '%'; $('.dots', box).textContent = fmt((LEN - (n - T0)) / 1000);
      }
      if (!S.alive) return;
      const acc = inBand / (LEN / 1000);
      if (over >= 1.1) boom = 'Zu wild gerührt!'; else if (acc < .2) boom = 'Übergekocht!';
      else {
        pts += Math.round(400 * acc);
        box.innerHTML = '<h2>Abkühlen! Abwechselnd tippen</h2><div class="cool"><button data-s="0" class="next">❄️</button><button data-s="1">❄️</button></div><div class="dots"></div>';
        const t0 = performance.now(); const need = 14;
        await new Promise(res => { let k = 0, side = 0; const bs = box.querySelectorAll('.cool button'); bs.forEach(b => b.onpointerdown = () => { if (+b.dataset.s !== side) return; k++; side = 1 - side; bs.forEach(x => x.classList.toggle('next', +x.dataset.s === side)); $('.dots', box).textContent = k + '/' + need; sfx.tone(900 - k * 20, .05, 'sine', .06); if (k >= need) res(); }); S.cleanup.push(res); });
        if (!S.alive) return;
        pts += Math.max(0, Math.round(300 - (performance.now() - t0) / 1000 * 45));
        S.toast('Genauigkeit ' + Math.round(acc * 100) + ' %', '#ffe08a'); sfx.ok();
      }
    }
    if (boom) { pts = 0; sfx.bad(); sfx.buzz(200); FX.burst(S.W / 2, S.H * .45, { n: 180, color: '#7dff6a', speed: 640, grav: 500, size: 13, life: 1.2 }); FX.ring(S.W / 2, S.H * .45, '#7dff6a', Math.max(S.W, S.H), .8); FX.shake(16); S.flash('#3fbf5a'); box.innerHTML = `<h2>${boom}</h2><div class="showing boom">${pic('boom')}</div><div class="quote">${pic('snape')}<p>„Erbärmlich.“<br>Der Kessel ist hin.</p></div>`; await sleep(2200); }
    else { FX.burst(S.W / 2, S.H * .5, { n: 120, color: '#ffd76a', speed: 520, dir: -1.57, spread: 1.6, grav: 520, size: 10, life: 1.3 }); FX.ring(S.W / 2, S.H * .5, '#ffd76a', 260, .7); box.innerHTML = `<h2>Kessel ${r + 1} gelungen</h2><div class="showing glowy">${pic('cauldron')}</div><p>+${pts} Punkte</p>`; await sleep(1200); }
    total += pts;
  }
  if (!S.alive) return; box.remove();
  finish(S, total, total > 0 ? 'Flüssiges Glück!' : 'Nachsitzen im Kerker');
};

/* ---------- 5. Der zugefrorene See ---------- */
const RUNES = (() => {
  const circ = []; for (let i = 0; i <= 24; i++) circ.push([.5 + .5 * Math.cos(i / 24 * 6.2832 - 1.5708), .5 + .5 * Math.sin(i / 24 * 6.2832 - 1.5708)]);
  return [
    { n: 'Stab', p: [[.5, 0], [.5, 1]] }, { n: 'Kelch', p: [[0, 0], [.5, 1], [1, 0]] }, { n: 'Dach', p: [[0, 1], [.5, 0], [1, 1]] },
    { n: 'Zett', p: [[0, 0], [1, 0], [0, 1], [1, 1]] }, { n: 'Blitz', p: [[.65, 0], [.2, .55], [.8, .45], [.35, 1]] },
    { n: 'Kreis', p: circ, closed: true }, { n: 'Dreieck', p: [[.5, 0], [1, 1], [0, 1], [.5, 0]], closed: true }
  ];
})();
function resample(pts, n = 32) {
  let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const step = L / (n - 1), out = [pts[0].slice()]; let acc = 0, prev = pts[0].slice();
  for (let i = 1; i < pts.length; i++) { let cur = pts[i], d = Math.hypot(cur[0] - prev[0], cur[1] - prev[1]);
    while (acc + d >= step && d > 0 && out.length < n) { const t = (step - acc) / d, q = [prev[0] + t * (cur[0] - prev[0]), prev[1] + t * (cur[1] - prev[1])]; out.push(q); prev = q; d = Math.hypot(cur[0] - prev[0], cur[1] - prev[1]); acc = 0; }
    acc += d; prev = cur.slice(); }
  while (out.length < n) out.push(pts[pts.length - 1].slice());
  let cx = 0, cy = 0, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of out) { cx += p[0]; cy += p[1]; x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  cx /= n; cy /= n; const s = Math.max(x1 - x0, y1 - y0) || 1; return out.map(p => [(p[0] - cx) / s, (p[1] - cy) / s]);
}
function runeDist(user, rune) {
  const n = user.length, t = rune.tpl || (rune.tpl = resample(rune.p)), rev = t.slice().reverse(); let best = 9;
  const cmp = (a, off) => { let d = 0; for (let i = 0; i < n; i++) { const q = a[(i + off) % n]; d += Math.hypot(user[i][0] - q[0], user[i][1] - q[1]); } return d / n; };
  for (const a of [t, rev]) for (let off = 0; off < (rune.closed ? n : 1); off += 2) best = Math.min(best, cmp(a, off));
  return best;
}
G.see = async S => {
  await intro(S, '<p>Zeichne die leuchtende Rune nach, um die Dementoren zurückzudrängen.</p><p>Das Eis wächst vom Rand. Friert das Display ganz zu, ist es vorbei.</p><p class="muted">Ab Welle 3 verblasst die Vorlage nach kurzer Zeit.</p>');
  const rng = S.rng; let f = .12, count = 0, cur = RUNES[rng() * RUNES.length | 0], shown = 0, stroke = null, glow = 0;
  const spikes = []; for (let i = 0; i < 46; i++) spikes.push([rng() * 6.2832, .5 + rng() * .5]);
  const pick = () => { let r; do { r = RUNES[rng() * RUNES.length | 0]; } while (r === cur); cur = r; shown = S.t; };
  S.cv.addEventListener('pointerdown', ev => { const p = ptr(S, ev); stroke = [[p.x, p.y]]; });
  S.cv.addEventListener('pointermove', ev => { if (stroke) { const p = ptr(S, ev); stroke.push([p.x, p.y]); } });
  S.cv.addEventListener('pointerup', () => {
    if (!stroke || !S.alive) { stroke = null; return; } const s = stroke; stroke = null; let L = 0; for (let i = 1; i < s.length; i++) L += Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]); if (L < 50 || s.length < 4) return;
    const u = resample(s), d = runeDist(u, cur), other = Math.min(...RUNES.filter(r => r !== cur).map(r => runeDist(u, r)));
    if (d < .21 && d <= other + .025) { f = Math.max(0, f - .24); count++; glow = 1; sfx.ok(); FX.burst(S.W / 2, S.H / 2, { n: 140, color: '#dff1ff', speed: 620, size: 10, life: 1.1, drag: 1.4 }); FX.ring(S.W / 2, S.H / 2, '#bfe4ff', Math.max(S.W, S.H) * .8, .8); S.toast('Expecto Patronum!', '#cfe8ff'); pick(); }
    else { f += .05; sfx.bad(); sfx.buzz(); FX.shake(5); S.toast('Unsauber!', '#ff8a8a'); }
  });
  S.loop(dt => {
    const { c, W, H } = S, T = S.t, wave = Math.floor(count / 4), cx = W / 2, cy = H * .5, sz = Math.min(W, H) * .5;
    f += .042 * Math.pow(1.2, wave) * (1 + T / 150) * dt; glow = Math.max(0, glow - dt * 1.6);
    c.clearRect(0, 0, W, H);
    for (let i = 0; i < 4; i++) { const side = i % 2 ? 1 : -1, far = i > 1, d = 1 - f * .5, x = cx + side * (W * (far ? .2 : .36) * d + 26), y = cy + (far ? -H * .2 : H * .06) + Math.sin(T * 1.3 + i) * 8, h = H * (.17 + f * .15) * (far ? .75 : 1); spr(c, 'dementor', x, y, h, { a: .94, flip: side > 0 }); }
    if (glow > 0) { const g = c.createRadialGradient(cx, cy, 0, cx, cy, sz * 1.4); g.addColorStop(0, `rgba(220,240,255,${glow * .55})`); g.addColorStop(1, 'rgba(220,240,255,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H); spr(c, 'stag', cx - W * .25 + (1 - glow) * W * .5, cy - H * .16, H * .4, { a: glow * 1.4 }); }
    const fade = wave >= 2 ? clamp(1 - (T - shown - 1.3) / .5, .07, 1) : 1;
    c.lineCap = c.lineJoin = 'round'; c.strokeStyle = `rgba(190,225,255,${fade})`; c.shadowColor = '#9fd0ff'; c.shadowBlur = 22; c.lineWidth = 7; c.beginPath();
    cur.p.forEach((p, i) => { const x = cx + (p[0] - .5) * sz, y = cy + (p[1] - .5) * sz; i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke();
    if (stroke && stroke.length > 1) { c.strokeStyle = '#fff'; c.lineWidth = 5; c.beginPath(); stroke.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.stroke(); }
    c.shadowBlur = 0;
    const maxR = Math.hypot(W, H) / 2, inner = Math.max(0, (1 - f) * maxR), ice = c.createRadialGradient(cx, cy, inner * .75, cx, cy, inner + maxR * .25);
    ice.addColorStop(0, 'rgba(200,230,255,0)'); ice.addColorStop(1, 'rgba(215,238,255,.93)'); c.fillStyle = ice; c.fillRect(0, 0, W, H);
    if (IMG.ice.naturalWidth) { const sc = 1 + (1 - f) * 1.35; c.globalAlpha = clamp(.45 + f, 0, 1); c.drawImage(IMG.ice, cx - W * sc / 2, cy - H * sc / 2, W * sc, H * sc); c.globalAlpha = 1; }
    S.hud('Welle ' + (wave + 1), cur.n, '⏱ ' + fmt(T));
    if (f >= 1) { S.flash('#dff'); finish(S, T * 10, 'Der Kuss des Dementors', `Überlebt: ${fmt(T)} · ${count} Runen`); }
  });
};

/* ---------- 6. Goldene Schnatz-Jagd ---------- */
const wrap = d => ((d + 540) % 360) - 180;
function snitchPath(seed) {
  // Flug unterschiedlich lang, Sprints quer durch den Raum, Finten (zu kurze Stopps) und ein Schnatz, der beim Schweben weiterdriftet
  const r = rngFrom(seed), segs = []; let t = 0, a = 0, e = 12;
  for (let i = 0; i < 70; i++) {
    const dash = i > 0 && r() < .22, feint = i > 0 && r() < .3, d = dash ? 1.1 + r() * .5 : 2.2 + r() * 2.4, na = a + (r() < .5 ? -1 : 1) * (dash ? 110 + r() * 70 : 30 + r() * 75), ne = -10 + r() * 55;
    const pause = i === 0 ? 2.6 : feint ? .5 + r() * .5 : 2 + r() * .7, amp = 2.5 + r() * 3.5, w1 = 1.6 + r() * 1.6, w2 = 1.3 + r() * 1.5, f1 = 6 + r() * 9, f2 = 5 + r() * 8, wob = 6 + r() * 12, ph = r() * 6.28;
    segs.push({ t, d, a0: a, e0: e, a1: na, e1: ne, pause, amp, w1, w2, f1, f2, wob, ph }); t += d + pause; a = na + amp * Math.sin(pause * w1); e = ne + amp * .6 * (1 - Math.cos(pause * w2));
  }
  return segs;
}
function snitchAt(segs, T) {
  let s = segs[0]; for (const x of segs) { if (x.t <= T) s = x; else break; }
  const u = (T - s.t) / s.d;
  if (u >= 1) { const h = Math.min(T - s.t - s.d, s.pause); return { a: s.a1 + s.amp * Math.sin(h * s.w1), e: s.e1 + s.amp * .6 * (1 - Math.cos(h * s.w2)), paused: true, left: s.pause - h }; }
  const k = u * u * (3 - 2 * u), w = Math.sin(u * 3.1416);
  return { a: s.a0 + (s.a1 - s.a0) * k + Math.sin(u * s.f1 + s.ph) * s.wob * w, e: s.e0 + (s.e1 - s.e0) * k + Math.cos(u * s.f2 + s.ph) * s.wob * .7 * w, paused: false };
}

G.schnatz = async S => {
  const viaJoin = window.HP_JOIN === 'schnatz'; window.HP_JOIN = null;
  S.bg.style.filter = 'blur(6px) brightness(.4)';
  await intro(S, '<p><b>Wichtig:</b> Halte das Handy aufrecht vor dich. In der Lobby gibt der Starter die Richtung vor, dein Handy zeigt dir per Pfeil, wohin du dich drehen musst.</p><p>Der Schnatz fliegt unberechenbar, sprintet quer durch den Raum und täuscht Stopps an. Schwebt er wirklich, bring ihn ins Fadenkreuz und halte 1,6 Sekunden gedrückt – er driftet dabei weiter.</p><p class="muted">Allein oder in einer Lobby mit bis zu 20 Leuten. Wer ihn zuerst fängt, holt 150 Punkte für sein Haus.</p>', viaJoin ? 'Lobby beitreten' : 'Besen besteigen');
  if (typeof init3D === 'function') await init3D();
  // Sensoren und Kamera (iOS verlangt die Freigabe direkt nach einem Tipp)
  let sensor = false, raw = null, az0 = null, absEv = false, off = null; const view = { a: 0, e: 10 };
  try { if (window.DeviceOrientationEvent && DeviceOrientationEvent.requestPermission) await DeviceOrientationEvent.requestPermission(); } catch (e) {}
  const onOri = ev => {
    if (ev.alpha == null || ev.beta == null) return; const isAbs = ev.type === 'deviceorientationabsolute'; if (!isAbs && absEv) return; const A = ev.alpha * Math.PI / 180, B = ev.beta * Math.PI / 180, Gm = (ev.gamma || 0) * Math.PI / 180;
    const cA = Math.cos(A), sA = Math.sin(A), cB = Math.cos(B), sB = Math.sin(B), cG = Math.cos(Gm), sG = Math.sin(Gm);
    const x = -(cG * sA * sB + cA * sG), y = -(sA * sG - cA * cG * sB), z = -cB * cG;
    raw = { a: Math.atan2(x, y) * 180 / Math.PI, e: Math.asin(clamp(z, -1, 1)) * 180 / Math.PI }; if (az0 == null) az0 = raw.a; sensor = true;
    if (isAbs) { absEv = true; off = 0; } else if (typeof ev.webkitCompassHeading === 'number' && ev.webkitCompassHeading >= 0 && raw.e > -35 && raw.e < 55) { const d = wrap(ev.webkitCompassHeading - raw.a); off = off == null ? d : off + wrap(d - off) * .06; }
  };
  addEventListener('deviceorientationabsolute', onOri); S.cleanup.push(() => removeEventListener('deviceorientationabsolute', onOri));
  addEventListener('deviceorientation', onOri); S.cleanup.push(() => removeEventListener('deviceorientation', onOri));
  try { const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }); const v = el('video'); v.autoplay = true; v.muted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.srcObject = stream; S.el.insertBefore(v, S.cv); S.bg.style.display = 'none'; S.cleanup.push(() => stream.getTracks().forEach(t => t.stop())); } catch (e) {}
  if (!S.alive) return;
  let round = null, crew = []; const soloRound = () => ({ id: 0, seed: (Math.random() * 2e9) | 0, starts: now() + 6000, local: true });
  if (!ON) round = soloRound(); else {
    const lob = ((board && board.open) || []).find(o => o.game === 'schnatz'), mode = viaJoin ? 'g' : await new Promise(res => { const p = el('div', 'card', '<h2>Wie jagst du?</h2><p>Allein übst du für dich. In der Lobby jagen bis zu 20 Leute denselben Schnatz.</p>' + (lob ? '<p><b>' + esc(lob.by || 'Jemand') + '</b> hat schon eine Lobby offen (' + lob.n + '/20).</p>' : '') + '<div class="row" style="justify-content:center"><button class="btn" data-m="g">' + (lob ? 'Lobby beitreten' : 'Lobby eröffnen') + '</button><button class="btn ghost" data-m="s">Allein</button></div>'); S.el.append(p); p.querySelectorAll('button').forEach(b => b.onclick = () => { p.remove(); res(b.dataset.m); }); S.cleanup.push(() => res(null)); });
    if (!S.alive || !mode) return;
    if (mode === 's') round = soloRound(); else {
      const body = JSON.stringify({ p_session: session, p_game: 'schnatz', p_size: 20, p_player: me.id, p_name: me.name, p_house: me.house }), u = new URL(location.href); u.searchParams.set('s', session); u.searchParams.set('go', 'schnatz');
      let m = null, quit = false, svg = '', myR = false; try { const q = qrcode(0, 'M'); q.addData(u.toString()); q.make(); svg = q.createSvgTag({ cellSize: 4, margin: 2 }); } catch (e) {}
      const p = el('div', 'card lobby', `<h2>Schnatz-Lobby</h2><div class="in wait">Verbinde …</div><div class="plist"></div><p class="muted cmp"></p><div class="row" style="justify-content:center"><button class="btn" data-a="rdy">Ich bin bereit</button><button class="btn" data-a="go" hidden>Start</button><button class="btn ghost" data-a="x">Verlassen</button></div><details><summary>Weitere einladen (QR-Code)</summary><div class="qr">${svg}</div><p class="muted">Scannen lassen – oder im Hub auf „Beitreten“ tippen.</p></details>`); S.el.append(p);
      const bR = p.querySelector('[data-a=rdy]'), bG = p.querySelector('[data-a=go]');
      const paintL = () => { if (!m) return; const host = m.host === me.id, hn = (m.players.find(x => x.id === m.host) || {}).n || 'der Host', wait = m.players.filter(x => x.id !== m.host && !x.r).length;
        p.querySelector('.in').className = 'in'; p.querySelector('.in').textContent = '✓ Du bist in der Lobby · ' + m.players.length + ' von 20';
        p.querySelector('.plist').innerHTML = m.players.map(x => `<div class="pl${x.id === me.id ? ' me' : ''}"><i style="background:${(HOUSES[x.h] || HOUSES.g).c}"></i><span>${esc(x.n)}${x.id === me.id ? ' (du)' : ''}</span><b class="${x.id === m.host || x.r ? 'ok' : ''}">${x.id === m.host ? 'Host' : x.r ? '✓ bereit' : '… noch nicht bereit'}</b></div>`).join('');
        bR.hidden = host; bG.hidden = !host; bR.textContent = myR ? '✓ Du bist bereit' : 'Ich bin bereit'; bR.classList.toggle('ok', myR);
        bG.disabled = wait > 0; bG.classList.toggle('ok', !wait); bG.textContent = wait ? 'Warte auf ' + wait + (wait === 1 ? ' Person' : ' Personen') : 'Start';
        p.querySelector('.cmp').textContent = host ? (off != null ? 'Du bist der Host. Ziele beim Start dorthin, wo der Schnatz losfliegen soll – alle anderen werden darauf ausgerichtet.' : 'Du bist der Host. Kein Kompass gefunden: Nach dem Start zielen alle auf denselben Treffpunkt.') : (myR ? 'Sobald alle bereit sind, startet ' + hn + ' die Jagd.' : 'Tippe auf „Ich bin bereit“. Wenn alle bereit sind, startet ' + hn + ' die Jagd.'); };
      bR.onclick = () => { if (!m) return; myR = !myR; const mine = m.players.find(x => x.id === me.id); if (mine) mine.r = myR; paintL(); api('rpc/hp_ready', { method: 'POST', body: JSON.stringify({ p_match: m.id, p_player: me.id, p_ready: myR }) }).catch(() => {}); };
      bG.onclick = () => { if (m && !bG.disabled) api('rpc/hp_start_match', { method: 'POST', body: JSON.stringify({ p_match: m.id, p_player: me.id, p_az: off == null || !raw ? null : Math.round(wrap(raw.a + off) * 10) / 10 }) }).catch(() => {}); };
      p.querySelector('[data-a=x]').onclick = () => { quit = true; };
      while (S.alive && !quit) { try { m = await api('rpc/hp_join_match', { method: 'POST', body }); const mine = m.players.find(x => x.id === me.id); if (mine && mine.r !== myR) api('rpc/hp_ready', { method: 'POST', body: JSON.stringify({ p_match: m.id, p_player: me.id, p_ready: myR }) }).catch(() => {}); if (mine) mine.r = myR; paintL(); if (m.starts_at) break; } catch (e) {} await sleep(1200 + Math.random() * 400); }
      if (!S.alive || quit) { if (m) api('rpc/hp_leave_match', { method: 'POST', body: JSON.stringify({ p_match: m.id, p_player: me.id }) }).catch(() => {}); if (S.alive) { S.close(); renderHub(); } return; }
      p.remove(); crew = m.players; round = { id: m.id, seed: m.seed, starts: new Date(m.starts_at).getTime(), match: true, anchor: m.anchor == null ? null : +m.anchor };
    }
  }
  const claimSn = async () => { try { await api('hp_duel_hits', { method: 'POST', body: JSON.stringify({ match_id: round.id, round: 0, player_id: me.id, dmg: 0 }), headers: { Prefer: 'return=minimal' } }); return true; } catch (e) { if (e.status === 409) return false; throw e; } };
  const whoSn = async () => { const r = await api('hp_duel_hits?match_id=eq.' + round.id + '&round=eq.0&select=player_id'); if (!r.length) return null; const pl = crew.find(x => x.id === r[0].player_id) || {}; return { player_id: r[0].player_id, name: pl.n || 'Jemand', house: pl.h || 'g' }; };
  const segs = snitchPath(round.seed), MAX = 120, g3 = HAS3D ? make3D(S, { pixel: true, fov: 40, hemi: 1.15, sun: 1.5, env: true }) : null, sn3 = g3 ? buildSnitch() : null; if (sn3) { g3.sun.position.set(-200, 500, 700); sn3.visible = false; g3.scene.add(sn3); } let holding = false, charge = 0, ended = false, last = null, claiming = false, wing = 0, pollT = 0;
  S.cv.addEventListener('pointerdown', ev => { holding = true; last = ptr(S, ev); });
  S.cv.addEventListener('pointermove', ev => { if (!holding || sensor) return; const p = ptr(S, ev), k = 60 / S.H; view.a -= (p.x - last.x) * k; view.e = clamp(view.e + (p.y - last.y) * k, -40, 70); last = p; });
  const up = () => { holding = false; }; S.cv.addEventListener('pointerup', up); S.cv.addEventListener('pointercancel', up);
  const endRound = (title, text, pts) => {
    if (ended) return; ended = true; S.alive = false; S.done = true; pts ? sfx.win() : sfx.bad(); if (pts) { FX.confetti([HOUSES[me.house].c2, '#ffd76a', '#ffffff']); FX.burst(S.W / 2, S.H / 2, { n: 200, color: '#ffd76a', speed: 700, size: 12, life: 1.3, grav: 200 }); }
    const p = el('div', 'card', `<h2>${esc(title)}</h2><p>${esc(text)}</p>${pts ? `<div class="big">+${pts}</div>` : ''}<div class="row" style="justify-content:center"><button class="btn" data-a="again">Neue Runde</button><button class="btn ghost" data-a="hub">Zum Hub</button></div>`);
    S.el.append(p); p.querySelector('[data-a=again]').onclick = () => { S.close(); play('schnatz'); }; p.querySelector('[data-a=hub]').onclick = () => { S.close(); renderHub(); };
  };
  const tryClaim = async () => {
    claiming = true;
    try { if (round.local || await claimSn()) { await DB.submit('schnatz', 150); endRound('Gefangen!', `${HOUSES[me.house].n} erhält 150 Punkte.`, 150); } else { const c = await whoSn(); endRound('Zu spät!', c ? `Gefangen von ${c.name} (${HOUSES[c.house].n}).` : 'Jemand war schneller.'); } }
    catch (e) { claiming = false; charge = 0; }
  };
  S.loop(dt => {
    const { c, W, H } = S, T = (now() - round.starts) / 1000, ppd = H / 60; wing += dt;
    const useN = round.anchor != null && off != null; if (useN) az0 = round.anchor - off;
    if (sensor && raw) { view.a += wrap(wrap(raw.a - az0) - view.a) * .35; view.e += (raw.e - view.e) * .35; }
    c.clearRect(0, 0, W, H); c.textAlign = 'center'; c.textBaseline = 'middle';
    if (!S.el.querySelector('video')) { c.fillStyle = 'rgba(255,255,255,.5)'; const r = rngFrom(7); for (let i = 0; i < 90; i++) { const a = r() * 360 - 180, e = r() * 90 - 25, x = W / 2 + wrap(a - view.a) * ppd, y = H / 2 - (e - view.e) * ppd; if (x > 0 && x < W) c.fillRect(x, y, 2, 2); } }
    if (T < 0) { c.fillStyle = '#fff'; c.font = '700 64px Cinzel,Georgia,serif'; c.fillText(Math.ceil(-T), W / 2, H / 2); c.font = '18px Georgia,serif'; if (useN) { const ok = Math.abs(view.a) < 8, sx = W / 2 - view.a * ppd, sy = H / 2 - (12 - view.e) * ppd; if (sx > 0 && sx < W) { c.strokeStyle = '#ffd76a'; c.lineWidth = 3; c.beginPath(); c.arc(sx, sy, 26 + Math.sin(wing * 5) * 4, 0, 7); c.stroke(); c.fillStyle = '#ffd76a'; c.font = '14px Georgia,serif'; c.fillText('Startpunkt', sx, sy + 46); } c.font = '700 22px Georgia,serif'; c.fillStyle = ok ? '#9be7a8' : '#ffd76a'; c.fillText(ok ? '✓ Richtig ausgerichtet' : view.a > 0 ? '◀  Nach links drehen' : 'Nach rechts drehen  ▶', W / 2, H / 2 + 64); } else c.fillText(round.match ? 'Zielt jetzt alle auf den Treffpunkt!' : 'Gleich geht es los', W / 2, H / 2 + 60); S.hud('Schnatz-Jagd', round.match ? crew.length + ' Jäger' : 'Allein', ''); return; }
    if (!S.calib) { S.calib = true; if (!useN) { if (raw) az0 = raw.a; view.a = 0; view.e = 10; } }
    const sn = snitchAt(segs, T), dx = wrap(sn.a - view.a), dy = sn.e - view.e, x = W / 2 + dx * ppd, y = H / 2 - dy * ppd, ang = Math.hypot(dx, dy), onScreen = x > -30 && x < W + 30 && y > -30 && y < H + 30;
    const locked = sn.paused && ang < 4.6; if (sn3) sn3.visible = onScreen;
    if (holding && locked && !claiming) { charge += dt; if (charge >= 1.6) tryClaim(); }
    else if (!claiming) { if (charge > .35) { S.toast('Knapp daneben!', '#ffb0a0'); sfx.buzz(60); sfx.bad(); } charge = 0; }
    if (onScreen) {
      const fl = sn.paused ? .92 + Math.sin(wing * 7) * .06 : .72 + Math.abs(Math.sin(wing * 34)) * .3, gl = c.createRadialGradient(x, y, 2, x, y, 60);
      gl.addColorStop(0, 'rgba(255,214,90,.55)'); gl.addColorStop(1, 'rgba(255,214,90,0)'); c.fillStyle = gl; c.beginPath(); c.arc(x, y, 60, 0, 7); c.fill();
      FX.burst(x, y, { n: sn.paused ? 1 : 2, color: '#ffd76a', speed: 30, life: .7, size: 7, grav: 50, jitter: 8 });
      if (charge > 0) { const a = Math.random() * 6.28; FX.burst(x + Math.cos(a) * 120, y + Math.sin(a) * 120, { n: 2, color: '#fff3c9', speed: 10, life: .6, size: 8, tx: x, ty: y, pull: 14, drag: 2 }); }
      if (sn3) { g3.set(sn3, x, y, 0); sn3.userData.flap(wing, sn.paused); } else spr(c, 'snitch1', x, y, 92, { ax: .52, ay: .82, sy: fl, rot: sn.paused ? Math.sin(wing * 3) * .05 : Math.sin(wing * 11) * .18 });
      if (charge > 0) { c.strokeStyle = '#ffd04a'; c.lineWidth = 7; c.lineCap = 'round'; c.beginPath(); c.arc(x, y, 44, -Math.PI / 2, -Math.PI / 2 + 6.283 * clamp(charge / 1.6, 0, 1)); c.stroke(); }
    } else { const a = Math.atan2(-dy, dx), ex = W / 2 + Math.cos(a) * Math.min(W, H) * .4, ey = H / 2 + Math.sin(a) * Math.min(W, H) * .4; c.save(); c.translate(ex, ey); c.rotate(a); c.fillStyle = '#ffd04a'; c.beginPath(); c.moveTo(18, 0); c.lineTo(-10, -12); c.lineTo(-10, 12); c.closePath(); c.fill(); c.restore(); }
    c.strokeStyle = locked ? '#ffd04a' : 'rgba(255,255,255,.85)'; c.lineWidth = 2; c.beginPath(); c.arc(W / 2, H / 2, 26, 0, 7); c.moveTo(W / 2 - 38, H / 2); c.lineTo(W / 2 - 12, H / 2); c.moveTo(W / 2 + 12, H / 2); c.lineTo(W / 2 + 38, H / 2); c.moveTo(W / 2, H / 2 - 38); c.lineTo(W / 2, H / 2 - 12); c.moveTo(W / 2, H / 2 + 12); c.lineTo(W / 2, H / 2 + 38); c.stroke();
    c.fillStyle = '#fff'; c.font = '700 20px Cinzel,Georgia,serif'; c.shadowColor = '#000'; c.shadowBlur = 8;
    c.fillText(locked ? (holding ? 'Halten!' : 'Jetzt gedrückt halten!') : (sn.paused && onScreen ? 'Ins Fadenkreuz!' : (sensor ? '' : 'Ziehen zum Umsehen')), W / 2, H * .82); c.shadowBlur = 0;
    if (g3) g3.render();
    S.hud('Schnatz-Jagd', sn.paused ? 'steht!' : 'fliegt', fmt(MAX - T));
    pollT += dt; if (ON && !round.local && pollT > 1.4 && !claiming) { pollT = -Math.random() * .6; whoSn().then(k => { if (k && !ended && !claiming) endRound(k.player_id === me.id ? 'Gefangen!' : 'Gefangen!', `${k.name} (${HOUSES[k.house].n}) hat den Schnatz.`); }).catch(() => {}); }
    if (T > MAX && !claiming) endRound('Entwischt', 'Der Schnatz ist im Schneetreiben verschwunden.');
  });
};

/* ---------- Handy: Bildschirm wach halten, keine Zoom- und Menue-Gesten ---------- */
document.addEventListener('gesturestart', e => e.preventDefault()); document.addEventListener('contextmenu', e => { if (!e.target.closest('input')) e.preventDefault(); });
let wakeLock = null; const stayAwake = async () => { try { if (navigator.wakeLock && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } } catch (e) {} };
document.addEventListener('pointerdown', stayAwake); document.addEventListener('visibilitychange', () => { if (!document.hidden) stayAwake(); });

/* ---------- Start ---------- */
(async function boot() { $('#app').innerHTML = '<p class="center muted" style="margin-top:40vh">Lade Winterzauber …</p>'; if (document.readyState === 'loading') await new Promise(r => document.addEventListener('DOMContentLoaded', r, { once: true })); await Promise.all([DB.sync(), loadAssets()]); if (typeof init3D === 'function') init3D(); if (me && session && me.sc) startHub(); else renderJoin(); setInterval(() => DB.sync(), 120000); })();
