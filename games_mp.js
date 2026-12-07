'use strict';
/* Zauberduell (1 gegen 1) und Quidditch */
GAMES.push({ id: 'duell', t: 'Zauberduell', d: '1 gegen 1: Zieh das Symbol schneller und genauer nach als dein Gegner. 100 Lebenspunkte.', bg: 'bg_walzer.jpg', cover: 'stag', unit: 'Punkte' },
  { id: 'quidditch', t: 'Quidditch', d: '5 gegen 5 oder 10 gegen 10 mit Quaffel, Klatschern und Schnatz. Vorerst mit Bots als Mitspielern.', bg: 'bg_see.jpg', cover: 'snitch1', unit: 'Punkte' });
const eqPts = (pts, n) => { const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); const T = L[L.length - 1] || 1, out = []; let j = 1;
  for (let k = 0; k < n; k++) { const d = T * k / (n - 1); while (j < pts.length - 1 && L[j] < d) j++; const u = (d - L[j - 1]) / ((L[j] - L[j - 1]) || 1); out.push([pts[j - 1][0] + (pts[j][0] - pts[j - 1][0]) * u, pts[j - 1][1] + (pts[j][1] - pts[j - 1][1]) * u]); } return out; };
function traceDev(stroke, tpl, sz) { // mittlere Abweichung von der Schablone, in Anteilen der Symbolgroesse
  const a = eqPts(stroke, 72), nd = (p, q) => { let m = 1e9; for (const x of q) { const d = Math.hypot(p[0] - x[0], p[1] - x[1]); if (d < m) m = d; } return m; };
  let A = 0, B = 0, worst = 0; for (const p of a) A += nd(p, tpl); for (const p of tpl) { const d = nd(p, a); B += d; if (d > worst) worst = d; }
  if (worst > sz * .2) return 1; return Math.max(A / a.length, B / tpl.length) / sz;
}
const DUEL = (() => {
  const R = n => RUNES.find(r => r.n === n), inf = [], spi = [];
  for (let i = 0; i <= 40; i++) { const t = i / 40 * 6.2832; inf.push([.5 + .5 * Math.sin(t), .5 + .32 * Math.sin(2 * t)]); }
  for (let i = 0; i <= 44; i++) { const t = i / 44, a = t * 11, r = .06 + t * .44; spi.push([.5 + Math.cos(a) * r, .5 + Math.sin(a) * r]); }
  return [[R('Stab'), 10], [R('Kelch'), 10], [R('Dach'), 10], [R('Zett'), 15], [R('Blitz'), 15], [R('Dreieck'), 15], [R('Kreis'), 15], [R('Haken'), 15], [R('Welle'), 20], [R('Sanduhr'), 20],
    [{ n: 'Krone', p: [[0, 1], [0, .1], [.25, .6], [.5, 0], [.75, .6], [1, .1], [1, 1]] }, 20], [{ n: 'Spirale', p: spi }, 20],
    [{ n: 'Stern', p: [[.5, 0], [.79, 1], [.02, .38], [.98, .38], [.21, 1], [.5, 0]] }, 25], [{ n: 'Unendlich', p: inf }, 25], [{ n: 'Doppelblitz', p: [[.3, 0], [0, .5], [.45, .4], [.2, 1], [.8, .35], [.5, .45], [.9, 0]] }, 25]].map(([r, d]) => ({ n: r.n, p: r.p, d }));
})();
function runeTube(p, sz, mat) {
  const pts = p.map(q => new THREE.Vector3((q[0] - .5) * sz, -(q[1] - .5) * sz, 0)), path = new THREE.CurvePath(); for (let i = 0; i < pts.length - 1; i++) path.add(new THREE.LineCurve3(pts[i], pts[i + 1]));
  const g = new THREE.Group(); g.add(mesh(new THREE.TubeGeometry(path, Math.max(48, pts.length * 4), 6, 8, false), mat)); for (const q of pts) g.add(mesh(new THREE.SphereGeometry(7.5, 10, 8), mat, [q.x, q.y, 0])); return g;
}

/* ---------- 8. Zauberduell ---------- */
G.duell = async S => {
  const g3 = make3D(S, { pixel: true, fov: 40, hemi: 1.1, sun: 1.1 });
  await intro(S, '<p>Beide sehen dasselbe Symbol. Wer es zuerst sauber nachzieht, trifft.</p><p><b>Bleib auf der Schablone:</b> Genau = voller Schaden, leicht daneben = weniger, zu ungenau = kein Treffer.</p><p class="muted">Schwere Symbole machen 25 Schaden, leichte 10. Wer zuerst bei 0 Lebenspunkten ist, verliert.</p>', ON ? 'Gegner suchen' : 'Übungsduell');
  let match = null, opp = { n: 'Übungsgegner', h: 'gshr'.replace(me.house, '')[Math.random() * 3 | 0] }, bot = true, t0 = now() + 2500, seed = (Math.random() * 2e9) | 0;
  if (ON) {
    const p = el('div', 'card', '<h2>Suche Gegner …</h2><p class="wt">Im Hub sehen alle, dass du wartest.</p><button class="btn ghost">Gegen Übungsgegner spielen</button>'); S.el.append(p); let skip = false; p.querySelector('button').onclick = () => { skip = true; };
    const call = () => api('rpc/hp_join_match', { method: 'POST', body: JSON.stringify({ p_session: session, p_game: 'duell', p_size: 2, p_player: me.id, p_name: me.name, p_house: me.house }) });
    while (S.alive && !skip) { try { const m = await call(); if (m && m.players && m.players.length >= 2 && m.starts_at) { match = m; break; } match = m; } catch (e) {} await sleep(1000 + Math.random() * 400); }
    if (!S.alive || skip) { if (match) api('rpc/hp_leave_match', { method: 'POST', body: JSON.stringify({ p_match: match.id, p_player: me.id }) }).catch(() => {}); match = null; }
    p.remove(); if (!S.alive) return;
    if (match) { bot = false; const o = match.players.find(x => x.id !== me.id); opp = { n: o.n, h: o.h }; seed = match.seed; t0 = new Date(match.starts_at).getTime(); }
  }
  const rng = rngFrom(seed), tubeM = g3 ? new THREE.MeshStandardMaterial({ color: 0xfff1c9, emissive: 0xffb84a, emissiveIntensity: 1.3, roughness: .3 }) : null;
  let hp = [100, 100], shown = [100, 100], round = 0, cur = null, tpl = null, rune = null, roundAt = t0, resolved = true, stroke = null, botT = 0, dealt = 0, pollT = 0, busy = false, last = 0, msg = '', over = false;
  const geo = () => ({ cx: S.W / 2, cy: S.H * .5, sz: Math.min(S.W, S.H * .62) * .62 });
  const start = at => { cur = DUEL[rng() * DUEL.length | 0]; const G = geo(); tpl = eqPts(cur.p.map(p => [G.cx + (p[0] - .5) * G.sz, G.cy + (p[1] - .5) * G.sz]), 72); roundAt = at; resolved = false; msg = '';
    if (g3) { if (rune) drop(g3.scene, rune); rune = runeTube(cur.p, G.sz, tubeM); rune.visible = false; g3.scene.add(rune); }
    botT = at + (2200 + cur.d * 150 + Math.random() * 2600); };
  const resolve = (who, dmg, at) => { if (resolved || over) return; resolved = true; const tgt = 1 - who; hp[tgt] = Math.max(0, hp[tgt] - dmg); if (who === 0) dealt += dmg;
    const fy = who === 0 ? S.H * .12 : S.H * .9, sy = who === 0 ? S.H * .5 : S.H * .5, col = who === 0 ? HOUSES[me.house].c2 : HOUSES[opp.h].c2;
    if (dmg > 0) { for (let i = 0; i < 14; i++) setTimeout(() => FX.burst(S.W / 2, sy + (fy - sy) * (i / 13), { n: 10, color: col, speed: 120, life: .5, size: 11 }), i * 22); setTimeout(() => { FX.ring(S.W / 2, fy, col, 240, .6); FX.burst(S.W / 2, fy, { n: 90, color: col, speed: 520, grav: 300, size: 11 }); if (who === 1) { S.flash('#b3262b'); sfx.bad(); sfx.buzz(120); } else sfx.ok(); }, 320); }
    S.toast(dmg ? (who === 0 ? 'Treffer! −' + dmg : opp.n + ' trifft! −' + dmg) : 'Übersprungen', who === 0 ? '#ffe08a' : '#ff8a8a'); round++;
    if (hp[0] <= 0 || hp[1] <= 0) { over = true; setTimeout(() => finish(S, dealt + (hp[1] <= 0 ? 100 + hp[0] : 0), hp[1] <= 0 ? 'Sieg im Duell!' : 'Besiegt', 'Gegner: ' + opp.n), 1100); } else start(at + 2600); };
  const claim = async dmg => { if (bot) return resolve(0, dmg, now()); busy = true;
    try { const r = await api('hp_duel_hits', { method: 'POST', body: JSON.stringify({ match_id: match.id, round, player_id: me.id, dmg }) }); resolve(dmg || r[0].player_id === me.id ? 0 : 0, dmg, new Date(r[0].created_at).getTime()); } catch (e) { if (e.status !== 409) msg = 'Verbindung prüfen'; } busy = false; };
  S.cv.addEventListener('pointerdown', ev => { const p = ptr(S, ev); stroke = [[p.x, p.y]]; });
  S.cv.addEventListener('pointermove', ev => { if (stroke) { const p = ptr(S, ev); stroke.push([p.x, p.y]); } });
  S.cv.addEventListener('pointerup', () => {
    const s = stroke; stroke = null; if (!s || s.length < 5 || resolved || busy || over || now() < roundAt) return;
    const dv = traceDev(s, tpl, geo().sz), k = dv <= .035 ? 1 : dv <= .055 ? .6 : dv <= .08 ? .3 : 0;
    if (!k) { msg = 'Zu ungenau – noch einmal!'; sfx.bad(); FX.shake(4); return; } msg = k === 1 ? 'Volltreffer' : k > .5 ? 'Leicht daneben' : 'Gestreift'; claim(Math.max(1, Math.round(cur.d * k)));
  });
  start(t0);
  S.loop(dt => {
    const { c, W, H } = S, tn = now(), G = geo(), vis = tn >= roundAt && !resolved; c.clearRect(0, 0, W, H);
    if (bot && !resolved && !over && tn > botT) resolve(1, Math.round(cur.d * [1, .6, .6, .3][Math.random() * 4 | 0]), tn);
    if (!bot && !over) { pollT += dt; if (pollT > .6) { pollT = 0; api('hp_duel_hits?match_id=eq.' + match.id + '&round=gte.' + round + '&select=round,player_id,dmg,created_at&order=round').then(r => { for (const h of r) if (h.round === round && !resolved) resolve(h.player_id === me.id ? 0 : 1, h.dmg, new Date(h.created_at).getTime()); }).catch(() => {}); }
      if (!resolved && !busy && tn - roundAt > 25000) claim(0); }
    if (rune) { rune.visible = vis; rune.rotation.y = Math.sin(S.t * 1.2) * .12; }
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const i of [1, 0]) { shown[i] += (hp[i] - shown[i]) * Math.min(1, dt * 6); const y = i ? H * .115 : H * .93, w = W * .78, x = (W - w) / 2, hc = HOUSES[i ? opp.h : me.house];
      c.fillStyle = 'rgba(10,14,34,.6)'; c.beginPath(); c.roundRect ? c.roundRect(x, y - 11, w, 22, 11) : c.rect(x, y - 11, w, 22); c.fill();
      const g = c.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, hc.c); g.addColorStop(1, hc.c2); c.fillStyle = g; c.beginPath(); c.roundRect ? c.roundRect(x, y - 11, Math.max(0, w * shown[i] / 100), 22, 11) : c.rect(x, y - 11, w * shown[i] / 100, 22); c.fill();
      c.fillStyle = '#fff'; c.font = '700 13px system-ui,sans-serif'; c.shadowColor = '#000'; c.shadowBlur = 5; c.fillText((i ? opp.n : me.name) + '  ' + Math.round(shown[i]), W / 2, y + 1); c.shadowBlur = 0; }
    if (!over && tn < roundAt) { c.fillStyle = '#fff'; c.font = '700 60px Cinzel,Georgia,serif'; c.fillText(Math.ceil((roundAt - tn) / 1000), W / 2, G.cy); }
    if (vis) { if (!g3) { c.strokeStyle = 'rgba(255,220,150,.9)'; c.lineWidth = 8; c.lineCap = c.lineJoin = 'round'; c.beginPath(); tpl.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.stroke(); }
      c.fillStyle = '#ffe9b0'; c.font = '700 17px Cinzel,Georgia,serif'; c.fillText(cur.n + ' · ' + cur.d + ' Schaden', W / 2, G.cy - G.sz * .5 - 34); if (msg) { c.fillStyle = '#fff'; c.font = '600 15px system-ui,sans-serif'; c.fillText(msg, W / 2, G.cy + G.sz * .5 + 34); } }
    if (stroke && stroke.length > 1) { c.lineCap = c.lineJoin = 'round'; c.strokeStyle = '#fff'; c.shadowColor = HOUSES[me.house].c2; c.shadowBlur = 18; c.lineWidth = 5; c.beginPath(); stroke.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.stroke(); c.shadowBlur = 0; }
    S.hud('Runde ' + (round + 1), bot ? 'Übung' : 'Duell', '♥ ' + hp[0]); if (g3) g3.render();
  });
};

/* ---------- 9. Quidditch ---------- */
G.quidditch = async S => {
  const g3 = make3D(S, { fov: 56, sky: 0x9fb8f0, ground: 0x3a4a6a, hemi: .6, sun: .8 }); if (!g3) { S.toast('3D wird hier nicht unterstützt'); await sleep(1500); S.close(); renderHub(); return; }
  S.bg.style.filter = 'brightness(.35) blur(4px)';
  const cfg = await new Promise(res => { let size = 5, role = 'J'; const RN = { J: 'Jäger', T: 'Treiber', H: 'Hüter', S: 'Sucher' };
    const p = el('div', 'card', `<h2>Quidditch</h2><p class="muted">Quaffel durch einen Ring: 10 Punkte. Klatscher werfen dich kurz vom Kurs. Der Schnatz bringt 150 Punkte und beendet das Spiel.</p><p class="l" style="margin:10px 0 6px">Teamgröße</p><div class="pick sz"><button data-v="5">5 gegen 5</button><button data-v="10">10 gegen 10</button></div><p class="l" style="margin:12px 0 6px">Deine Rolle</p><div class="pick rl">${Object.keys(RN).map(k => `<button data-v="${k}">${RN[k]}</button>`).join('')}</div><button class="btn go">Anpfiff</button>`); S.el.append(p);
    const mark = () => { p.querySelectorAll('.sz button').forEach(b => b.classList.toggle('on', +b.dataset.v === size)); p.querySelectorAll('.rl button').forEach(b => b.classList.toggle('on', b.dataset.v === role)); };
    p.querySelectorAll('.pick button').forEach(b => { b.style.setProperty('--hc', HOUSES[me.house].c); b.onclick = () => { if (b.parentNode.classList.contains('sz')) size = +b.dataset.v; else role = b.dataset.v; mark(); }; }); mark();
    p.querySelector('.go').onclick = () => { sfx.unlock(); p.remove(); res({ size, role }); }; S.cleanup.push(() => res(null)); });
  if (!cfg || !S.alive) return; await init3D(); if (!S.alive) return;
  const { scene, cam } = g3, FX_ = 23, FZ = 46, GZ = 40, HX = [-5, 0, 5], dur = 180, oppH = 'gshr'.replace(me.house, '')[Math.random() * 3 | 0], TC = [HOUSES[me.house], HOUSES[oppH]];
  scene.fog = new THREE.Fog(0x0d1838, 60, 150);
  scene.add(mesh(new THREE.CircleGeometry(1, 48), std(0x2a3a5c, { flatShading: false, roughness: 1 }), [0, 0, 0], [FX_ + 9, FZ + 9, 1], [-1.5708, 0, 0]), mesh(new THREE.CircleGeometry(1, 48), std(0x1f5a3c, { flatShading: false, roughness: 1 }), [0, .02, 0], [FX_, FZ, 1], [-1.5708, 0, 0]), mesh(new THREE.RingGeometry(5.8, 6, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .5 }), [0, .04, 0], null, [-1.5708, 0, 0]));
  const gold = new THREE.MeshStandardMaterial({ color: 0xf5c96a, emissive: 0xa87010, emissiveIntensity: .7, metalness: .6, roughness: .3 });
  for (const s of [-1, 1]) HX.forEach((x, i) => { const h = i === 1 ? 6.5 : 5; scene.add(mesh(new THREE.CylinderGeometry(.12, .16, h, 8), gold, [x, h / 2, s * GZ]), mesh(new THREE.TorusGeometry(1.5, .13, 8, 28), gold, [x, h + 1.5, s * GZ])); });
  for (let i = 0; i < 26; i++) { const a = i / 26 * 6.2832, h = 5 + (i % 3) * 2.5; scene.add(mesh(new THREE.BoxGeometry(9, h, 4), std(i % 2 ? 0x0f1630 : 0x151e40), [Math.cos(a) * (FX_ + 17), h / 2, Math.sin(a) * (FZ + 17)], null, [0, -a + 1.5708, 0])); }
  const rider = (col, mine) => { const g = new THREE.Group(), robe = std(col, { flatShading: false }); g.add(mesh(new THREE.CylinderGeometry(.06, .06, 2.4, 6), std(0x6a4a2c), [0, 0, .1], null, [1.5708, 0, 0]), mesh(new THREE.ConeGeometry(.24, .9, 8), std(0xc9a25a), [0, 0, 1.55], null, [-1.5708, 0, 0]), mesh(new THREE.CylinderGeometry(.22, .34, .9, 8), robe, [0, .5, .1], null, [-.35, 0, 0]), mesh(new THREE.SphereGeometry(.2, 10, 8), std(0xe6c8a8, { flatShading: false }), [0, 1.05, -.1]), mesh(new THREE.PlaneGeometry(.7, .9), std(col, { side: THREE.DoubleSide }), [0, .45, .55], null, [.9, 0, 0]));
    if (mine) g.add(mesh(new THREE.TorusGeometry(1, .07, 6, 24), new THREE.MeshBasicMaterial({ color: 0xffd76a }), [0, -.6, 0], null, [-1.5708, 0, 0])); g.scale.setScalar(1.15); scene.add(g); return g; };
  const roles = cfg.size === 5 ? 'JJTHS' : 'JJJJTTTHSS', P = [];
  for (const t of [0, 1]) [...roles].forEach((r, i) => P.push({ t, r, x: (i - roles.length / 2 + .5) * (38 / roles.length), z: (t ? -1 : 1) * (r === 'H' ? 37 : 14 + (i % 3) * 5), vx: 0, vz: 0, stun: 0, cd: 0, boost: 0, bcd: 0, steal: 0, bot: true, goals: 0, hits: 0 }));
  const hu = P.find(p => p.t === 0 && p.r === cfg.role); hu.bot = false; P.forEach(p => { p.m = rider(TC[p.t].c, p === hu); });
  const Q = { x: 0, z: 0, vx: 0, vz: 0, own: null, last: null, cd: 0, m: mesh(new THREE.IcosahedronGeometry(.42, 1), std(0xb8431f)) }; scene.add(Q.m);
  const BL = [0, 1].map(i => { const b = { x: i ? 8 : -8, z: 0, vx: 0, vz: 0, tg: null, tt: 0, team: -1, tm: 0, cd: 0, m: mesh(new THREE.IcosahedronGeometry(.5, 1), std(0x15161c, { metalness: .6, roughness: .4 })) }; scene.add(b.m); return b; });
  const SN = { on: false, x: 0, z: 0, vx: 0, vz: 0, t: 0, m: MODELS.snitch ? MODELS.snitch.clone(true) : mesh(new THREE.SphereGeometry(1, 12, 10), gold) }; SN.m.scale.setScalar(.3); SN.m.visible = false; scene.add(SN.m);
  let sc = [0, 0], T = 0, over = false, joy = null, jv = [0, 0], act = false, bst = false; const btn = () => ({ ax: S.W - 74, ay: S.H - 96, bx: S.W - 150, by: S.H - 60 });
  const pd = ev => { const p = ptr(S, ev), B = btn(); if (Math.hypot(p.x - B.ax, p.y - B.ay) < 46) act = true; else if (Math.hypot(p.x - B.bx, p.y - B.by) < 34) bst = true; else if (!joy) joy = { id: ev.pointerId, x: p.x, y: p.y }; };
  const pm = ev => { if (joy && ev.pointerId === joy.id) { const p = ptr(S, ev), dx = p.x - joy.x, dy = p.y - joy.y, l = Math.hypot(dx, dy), k = Math.min(1, l / 46) / (l || 1); jv = [dx * k, dy * k]; } };
  const pu = ev => { if (joy && ev.pointerId === joy.id) { joy = null; jv = [0, 0]; } };
  S.cv.addEventListener('pointerdown', pd); S.cv.addEventListener('pointermove', pm); S.cv.addEventListener('pointerup', pu); S.cv.addEventListener('pointercancel', pu);
  const d2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), near = (o, f) => { let b = null, m = 1e9; for (const p of P) if (f(p)) { const d = d2(o, p); if (d < m) { m = d; b = p; } } return b; };
  const dropQ = p => { if (Q.own === p) { Q.own = null; Q.last = p; Q.cd = .5; Q.vx = p.vx * .5; Q.vz = p.vz * .5; } };
  const throwQ = (p, tx, tz) => { const l = Math.hypot(tx - p.x, tz - p.z) || 1; Q.own = null; Q.last = p; Q.cd = .35; Q.x = p.x; Q.z = p.z; Q.vx = (tx - p.x) / l * 34; Q.vz = (tz - p.z) / l * 34; sfx.tone(380, .07, 'sine', .05); };
  const say = (t, c) => S.toast(t, c || '#fff'), end = why => { if (over) return; over = true; const win = sc[0] > sc[1]; setTimeout(() => finish(S, (win ? 100 : 0) + hu.goals * 40 + hu.hits * 15 + (hu.snitch ? 150 : 0) + sc[0] / 2, win ? 'Sieg für ' + TC[0].n + '!' : sc[0] === sc[1] ? 'Unentschieden' : 'Niederlage', `${sc[0]} : ${sc[1]} · ${why}`), 900); };
  S.loop(dt => {
    const { c, W, H } = S; c.clearRect(0, 0, W, H); if (over) { g3.render(); return; } T += dt;
    if (!SN.on && T > 45) { SN.on = true; SN.m.visible = true; SN.x = (Math.random() - .5) * 30; SN.z = (Math.random() - .5) * 60; say('Der Schnatz ist auf dem Feld!', '#ffd76a'); }
    for (const p of P) {
      p.stun = Math.max(0, p.stun - dt); p.cd -= dt; p.bcd -= dt; p.boost -= dt; p.steal = Math.max(0, p.steal - dt); const dir = p.t ? 1 : -1, own = Q.own === p; let ix = 0, iz = 0, fire = false, tx = 0, tz = 0;
      if (!p.bot) { ix = jv[0]; iz = jv[1]; fire = act; act = false; if (bst && p.bcd <= 0) { p.boost = 1.2; p.bcd = 4; FX.ring(W / 2, H * .6, '#ffffff', 160, .4); } bst = false; const l = Math.hypot(ix, iz); tx = p.x + (l > .2 ? ix / l : 0) * 30; tz = p.z + (l > .2 ? iz / l : dir) * 30; if (own && Math.abs(p.z - dir * GZ) < 22 && (l < .2 || iz * dir > 0)) { const h = HX.reduce((a, b) => Math.abs(b - p.x - ix * 6) < Math.abs(a - p.x - ix * 6) ? b : a); tx = h; tz = dir * GZ; } }
      else { let gx = p.x, gz = p.z;
        if (p.r === 'H') { gx = clamp((Q.own ? Q.own.x : Q.x) * .8, -6, 6); gz = -dir * (GZ - 2.5); if (own) { const m = near(p, o => o.t === p.t && o.r === 'J'); if (m) { fire = true; tx = m.x; tz = m.z; } } }
        else if (p.r === 'J') { if (own) { gx = HX[(P.indexOf(p) + (T / 4 | 0)) % 3]; gz = dir * GZ; const dg = Math.abs(p.z - dir * GZ), en = near(p, o => o.t !== p.t && o.r !== 'S' && !o.stun); if (dg < 15 && p.cd <= 0) { fire = true; tx = gx + (Math.random() - .5) * 2.2; tz = dir * GZ; } else if (en && d2(p, en) < 3.2 && p.cd <= 0) { const m = near(p, o => o.t === p.t && o.r === 'J' && o !== p && (o.z - p.z) * dir > -4); if (m) { fire = true; tx = m.x + m.vx * .3; tz = m.z + m.vz * .3; } } }
          else if (Q.own && Q.own.t === p.t) { gx = (P.indexOf(p) % 2 ? 9 : -9); gz = Q.own.z + dir * 10; } else { const tgt = Q.own || Q, cl = near(tgt, o => o.t === p.t && o.r === 'J' && !o.stun); if (cl === p || Q.own) { gx = tgt.x; gz = tgt.z; } else { gx = (P.indexOf(p) % 2 ? 8 : -8); gz = Q.z * .5; } } }
        else if (p.r === 'T') { const b = BL.reduce((a, q) => d2(p, q) < d2(p, a) ? q : a); gx = b.x; gz = b.z; if (d2(p, b) < 3 && p.cd <= 0) fire = true; }
        else { if (SN.on) { gx = SN.x + (Math.random() - .5) * 5; gz = SN.z + (Math.random() - .5) * 5; } else { gx = Math.sin(T * .4 + P.indexOf(p)) * 14; gz = Math.cos(T * .3 + P.indexOf(p)) * 26; } }
        const l = Math.hypot(gx - p.x, gz - p.z); if (l > .6) { ix = (gx - p.x) / l; iz = (gz - p.z) / l; } }
      if (p.stun <= 0) { const a = (p.bot ? (p.r === 'S' ? 20 : 24) : 30) * (p.boost > 0 ? 1.7 : 1); p.vx += ix * a * dt; p.vz += iz * a * dt; }
      const dr = 1 - 1.6 * dt; p.vx *= dr; p.vz *= dr; p.x += p.vx * dt; p.z += p.vz * dt; const e = (p.x / FX_) ** 2 + (p.z / FZ) ** 2; if (e > 1) { const k = 1 / Math.sqrt(e); p.x *= k; p.z *= k; p.vx *= -.3; p.vz *= -.3; }
      if (fire && p.stun <= 0 && p.cd <= 0) { p.cd = .8;
        if (own) throwQ(p, tx, tz);
        else if (p.r === 'T') { const b = BL.find(q => d2(p, q) < 3.4); if (b) { const en = (Q.own && Q.own.t !== p.t ? Q.own : null) || near(b, o => o.t !== p.t && !o.stun); if (en) { const l = d2(b, en) || 1; b.vx = (en.x - b.x) / l * 28; b.vz = (en.z - b.z) / l * 28; b.team = p.t; b.tm = 2.5; b.tg = en; b.tt = 2.5; p.hits += .001; b.by = p; sfx.tone(160, .1, 'square', .08); if (p === hu) FX.ring(W / 2, H * .6, '#ffffff', 140, .35); } } } }
      if (!Q.own && Q.cd <= 0 || (!Q.own && Q.last !== p && Q.cd < .2)) if ((p.r === 'J' || p.r === 'H') && p.stun <= 0 && d2(p, Q) < (p.r === 'H' ? 2 : 1.5)) { Q.own = p; }
      if (Q.own && Q.own !== p && Q.own.t !== p.t && p.r === 'J' && p.stun <= 0 && Q.own.steal <= 0 && d2(p, Q.own) < 1.4) { p.tk = (p.tk || 0) + dt; if (p.tk > .35) { p.tk = 0; Q.own.steal = 0; Q.own = p; p.steal = 1.2; if (p === hu) say('Abgenommen!', '#bff5c8'); } } else p.tk = 0;
      if (p.r === 'S' && SN.on && p.stun <= 0 && d2(p, SN) < 1.2) { sc[p.t] += 150; p.snitch = true; say((p === hu ? 'Du fängst' : TC[p.t].n + ' fängt') + ' den Schnatz! +150', '#ffd76a'); FX.confetti([TC[p.t].c2, '#ffd76a']); sfx.win(); return end('Schnatz gefangen'); }
      p.m.position.set(p.x, 3 + Math.sin(T * 3 + p.x) * .15, p.z); if (Math.hypot(p.vx, p.vz) > .5) p.m.rotation.y = Math.atan2(-p.vx, -p.vz); p.m.rotation.z = p.stun > 0 ? Math.sin(T * 30) * .5 : 0;
    }
    if (Q.own) { Q.x = Q.own.x; Q.z = Q.own.z; Q.vx = Q.vz = 0; } else { Q.cd -= dt; const pz = Q.z; Q.x += Q.vx * dt; Q.z += Q.vz * dt; Q.vx *= 1 - .7 * dt; Q.vz *= 1 - .7 * dt;
      for (const s of [-1, 1]) if ((pz - s * GZ) * (Q.z - s * GZ) < 0 && Math.hypot(Q.vx, Q.vz) > 6) { const h = HX.find(x => Math.abs(Q.x - x) < 1.5); if (h != null) { const t = s < 0 ? 0 : 1; sc[t] += 10; if (Q.last && Q.last.t === t) Q.last.goals++; say('Tor für ' + TC[t].n + '! +10', TC[t].c2); sfx.win(); const sp = g3.screen(Q.x, 6, s * GZ); FX.ring(sp[0], sp[1], TC[t].c2, 260, .7); FX.burst(sp[0], sp[1], { n: 90, color: TC[t].c2, speed: 480, grav: 300 }); const k = P.find(p => p.t !== t && p.r === 'H'); Q.own = k; Q.cd = 0; } }
      const e = (Q.x / FX_) ** 2 + (Q.z / FZ) ** 2; if (e > 1) { const k = 1 / Math.sqrt(e); Q.x *= k; Q.z *= k; Q.vx *= -.4; Q.vz *= -.4; } }
    Q.m.position.set(Q.x + (Q.own ? Q.own.m.rotation.y ? 0 : 0 : 0), Q.own ? 3.5 : 3 + Math.min(1.5, Math.hypot(Q.vx, Q.vz) * .06), Q.z); Q.m.rotation.x += dt * 6;
    for (const b of BL) { b.tt -= dt; b.tm -= dt; b.cd -= dt; if (b.tm <= 0) b.team = -1; if (b.tt <= 0 || !b.tg || b.tg.stun > 0) { const c2 = P.filter(p => !p.stun && p.t !== b.team); b.tg = c2[Math.random() * c2.length | 0]; b.tt = 3 + Math.random() * 2; }
      const l = d2(b, b.tg) || 1, mx = b.tm > 0 ? 28 : 15; b.vx += (b.tg.x - b.x) / l * 22 * dt; b.vz += (b.tg.z - b.z) / l * 22 * dt; const v = Math.hypot(b.vx, b.vz); if (v > mx) { b.vx *= mx / v; b.vz *= mx / v; } b.x += b.vx * dt; b.z += b.vz * dt;
      if (b.cd <= 0) for (const p of P) if (!p.stun && p.t !== b.team && d2(p, b) < 1.35) { p.stun = 1.6; p.vx += b.vx * .6; p.vz += b.vz * .6; dropQ(p); b.cd = 1; b.tt = 0; b.vx *= -.5; b.vz *= -.5; if (b.by && b.tm > 0) b.by.hits = Math.floor(b.by.hits) + 1; if (p === hu) { say('Klatscher!', '#ff8a8a'); S.flash('#b3262b'); sfx.bad(); sfx.buzz(120); } break; }
      b.m.position.set(b.x, 3, b.z); b.m.rotation.y += dt * 8; }
    if (SN.on) { SN.t -= dt; if (SN.t <= 0) { SN.t = .5 + Math.random() * .8; const a = Math.random() * 6.2832; SN.vx = Math.cos(a) * 19; SN.vz = Math.sin(a) * 19; } SN.x += SN.vx * dt; SN.z += SN.vz * dt; const e = (SN.x / (FX_ - 2)) ** 2 + (SN.z / (FZ - 2)) ** 2; if (e > 1) { SN.vx *= -1; SN.vz *= -1; SN.x *= .97; SN.z *= .97; } SN.m.position.set(SN.x, 3.4 + Math.sin(T * 9) * .4, SN.z); SN.m.rotation.y += dt * 5; }
    cam.position.set(hu.x * .75, 17, hu.z + 17); cam.lookAt(hu.x * .75, 1, hu.z - 9);
    c.textAlign = 'center'; c.textBaseline = 'middle'; const B = btn(), ring = (x, y, r, a, t) => { c.fillStyle = `rgba(10,14,34,${a})`; c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.stroke(); c.fillStyle = '#fff'; c.font = '700 13px system-ui,sans-serif'; c.fillText(t, x, y); };
    ring(B.ax, B.ay, 44, hu.cd > 0 ? .25 : .6, { J: Q.own === hu ? 'Werfen' : 'Quaffel', T: 'Schlagen', H: 'Werfen', S: 'Greifen' }[hu.r]); ring(B.bx, B.by, 32, hu.bcd > 0 ? .25 : .6, 'Sprint');
    if (joy) { c.strokeStyle = 'rgba(255,255,255,.4)'; c.lineWidth = 2; c.beginPath(); c.arc(joy.x, joy.y, 46, 0, 7); c.stroke(); c.fillStyle = 'rgba(255,215,106,.8)'; c.beginPath(); c.arc(joy.x + jv[0] * 46, joy.y + jv[1] * 46, 20, 0, 7); c.fill(); } else if (T < 6) { c.fillStyle = 'rgba(255,255,255,.85)'; c.font = '600 15px system-ui,sans-serif'; c.fillText('Links ziehen = fliegen', W * .32, H * .8); }
    for (const [o, col, on] of [[Q, '#ff7a4a', true], [SN, '#ffd76a', SN.on]]) { if (!on) continue; const sp = g3.screen(o.x, 3, o.z); if (sp[0] < 10 || sp[0] > W - 10 || sp[1] < 60 || sp[1] > H - 10) { const a = Math.atan2(sp[1] - H / 2, sp[0] - W / 2), x = clamp(W / 2 + Math.cos(a) * W, 22, W - 22), y = clamp(H / 2 + Math.sin(a) * H, 80, H - 150); c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = col; c.beginPath(); c.moveTo(14, 0); c.lineTo(-8, -9); c.lineTo(-8, 9); c.closePath(); c.fill(); c.restore(); } }
    S.hud(`${TC[0].n.slice(0, 4)} ${sc[0]} : ${sc[1]} ${TC[1].n.slice(0, 4)}`, { J: 'Jäger', T: 'Treiber', H: 'Hüter', S: 'Sucher' }[hu.r], fmt(dur - T)); S.progress(T / dur); g3.render();
    if (T >= dur) end('Zeit abgelaufen');
  });
};
