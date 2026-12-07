'use strict';
/* Zauberduell (1 gegen 1) und Quidditch */
GAMES.push({ id: 'duell', t: 'Zauberduell', d: '1 gegen 1: Zieh das Symbol schneller und genauer nach als dein Gegner. 100 Lebenspunkte.', bg: 'bg_walzer.jpg', cover: 'stag', unit: 'Punkte' },
  { id: 'quidditch', t: 'Quidditch', d: '5 gegen 5 oder 10 gegen 10: passen, schießen, tackeln, Klatscher schlagen, Schnatz fangen. Vorerst mit Bots.', bg: 'bg_see.jpg', cover: 'snitch1', unit: 'Punkte' });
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
  const g3 = make3D(S, { fov: 60, sky: 0x9fb8f0, ground: 0x3a4a6a, hemi: .45, sun: .7 }); if (!g3) { S.toast('3D wird hier nicht unterstützt'); await sleep(1500); S.close(); renderHub(); return; }
  S.bg.style.filter = 'brightness(.35) blur(4px)';
  const RN = { J: 'Jäger', T: 'Treiber', H: 'Hüter', S: 'Sucher' }, TIP = { J: 'Passen, schießen, Quaffel abnehmen. Die Hauptrolle.', T: 'Klatscher auf Gegner schlagen.', H: 'Die drei Ringe bewachen und Würfe halten.', S: 'Den Schnatz fangen: 150 Punkte und Spielende.' };
  const cfg = await new Promise(res => { let size = 5, role = 'J';
    const p = el('div', 'card', `<h2>Quidditch</h2><p class="l" style="margin:4px 0 6px">Teamgröße</p><div class="pick sz"><button data-v="5">5 gegen 5</button><button data-v="10">10 gegen 10</button></div><p class="l" style="margin:12px 0 6px">Deine Rolle</p><div class="pick rl">${Object.keys(RN).map(k => `<button data-v="${k}">${RN[k]}</button>`).join('')}</div><p class="tip muted" style="min-height:38px"></p><p class="muted">Links fliegen, rechts zwei Knöpfe. Die Knöpfe zeigen immer, was gerade geht.</p><button class="btn go">Anpfiff</button>`); S.el.append(p);
    const mark = () => { p.querySelectorAll('.sz button').forEach(b => b.classList.toggle('on', +b.dataset.v === size)); p.querySelectorAll('.rl button').forEach(b => b.classList.toggle('on', b.dataset.v === role)); p.querySelector('.tip').textContent = TIP[role]; };
    p.querySelectorAll('.pick button').forEach(b => { b.style.setProperty('--hc', HOUSES[me.house].c); b.onclick = () => { if (b.parentNode.classList.contains('sz')) size = +b.dataset.v; else role = b.dataset.v; mark(); }; }); mark();
    p.querySelector('.go').onclick = () => { sfx.unlock(); p.remove(); res({ size, role }); }; S.cleanup.push(() => res(null)); });
  if (!cfg || !S.alive) return; await init3D(); if (!S.alive) return;
  const { scene, cam } = g3, FX_ = 23, FZ = 46, GZ = 40, HX = [-5, 0, 5], dur = 180, oppH = 'gshr'.replace(me.house, '')[Math.random() * 3 | 0], TC = [HOUSES[me.house], HOUSES[oppH]];
  scene.fog = new THREE.Fog(0x0d1838, 60, 150);
  scene.add(mesh(new THREE.CircleGeometry(1, 48), std(0x2a3a5c, { flatShading: false, roughness: 1 }), [0, 0, 0], [FX_ + 9, FZ + 9, 1], [-1.5708, 0, 0]), mesh(new THREE.CircleGeometry(1, 48), std(0x1f5a3c, { flatShading: false, roughness: 1 }), [0, .02, 0], [FX_, FZ, 1], [-1.5708, 0, 0]), mesh(new THREE.RingGeometry(5.8, 6, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .5 }), [0, .04, 0], null, [-1.5708, 0, 0]), mesh(new THREE.PlaneGeometry(FX_ * 2, .2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .4 }), [0, .04, 0], null, [-1.5708, 0, 0]));
  const gold = new THREE.MeshStandardMaterial({ color: 0xf5c96a, emissive: 0xa87010, emissiveIntensity: .7, metalness: .6, roughness: .3 }), hoops = { '-1': [], '1': [] };
  for (const s of [-1, 1]) { scene.add(mesh(new THREE.RingGeometry(19.5, 20, 40, 1, 0, 3.1416), new THREE.MeshBasicMaterial({ color: s < 0 ? TC[1].c2 : TC[0].c2, transparent: true, opacity: .35, side: THREE.DoubleSide }), [0, .05, s * GZ], null, [-1.5708, 0, s < 0 ? 3.1416 : 0]));
    HX.forEach((x, i) => { const h = i === 1 ? 5.5 : 4.2, t = mesh(new THREE.TorusGeometry(1.5, .14, 8, 28), gold.clone(), [x, h + 1.5, s * GZ]); hoops[s].push(t); scene.add(mesh(new THREE.CylinderGeometry(.12, .16, h, 8), gold, [x, h / 2, s * GZ]), t); }); }
  for (let i = 0; i < 26; i++) { const a = i / 26 * 6.2832, h = 5 + (i % 3) * 2.5; scene.add(mesh(new THREE.BoxGeometry(9, h, 4), std(i % 2 ? 0x0f1630 : 0x151e40), [Math.cos(a) * (FX_ + 17), h / 2, Math.sin(a) * (FZ + 17)], null, [0, -a + 1.5708, 0])); }
  const flat = (r1, r2, col, op) => { const m = mesh(new THREE.RingGeometry(r1, r2, 28), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, side: THREE.DoubleSide }), null, null, [-1.5708, 0, 0]); scene.add(m); return m; };
  const rider = (tc, mine) => { const g = new THREE.Group(), robe = std(tc.c, { flatShading: false }); g.add(mesh(new THREE.CylinderGeometry(.06, .06, 2.4, 6), std(0x6a4a2c), [0, 0, .1], null, [1.5708, 0, 0]), mesh(new THREE.ConeGeometry(.24, .9, 8), std(0xc9a25a), [0, 0, 1.55], null, [-1.5708, 0, 0]), mesh(new THREE.CylinderGeometry(.24, .38, 1, 8), robe, [0, .5, .1], null, [-.35, 0, 0]), mesh(new THREE.SphereGeometry(.22, 10, 8), std(0xe6c8a8, { flatShading: false }), [0, 1.1, -.1]), mesh(new THREE.PlaneGeometry(.8, 1), std(tc.c2, { side: THREE.DoubleSide }), [0, .45, .6], null, [.9, 0, 0]));
    g.scale.setScalar(mine ? 1.55 : 1.35); scene.add(g); const ring = flat(mine ? 1.25 : .9, mine ? 1.5 : 1.08, mine ? 0xffd76a : tc.c2, mine ? .95 : .6); return { g, ring }; };
  const roles = cfg.size === 5 ? 'JJTHS' : 'JJJJTTTHSS', P = [];
  for (const t of [0, 1]) { const cnt = {}; [...roles].forEach(r => { const k = cnt[r] = (cnt[r] || 0) + 1, n = [...roles].filter(x => x === r).length, dir = t ? 1 : -1, sp = n > 1 ? (k - 1) / (n - 1) * 2 - 1 : 0;
    const hx = r === 'J' ? sp * 13 : r === 'T' ? sp * 10 : r === 'S' ? (sp || 1) * 17 : 0, hz = -dir * (r === 'J' ? 7 + (k % 2) * 3 : r === 'T' ? 18 : r === 'H' ? GZ - 2.5 : 4);
    P.push({ t, r, k, hx, hz, x: hx, z: hz, vx: 0, vz: 0, stun: 0, cd: 0, boost: 0, bcd: 0, imm: 0, dash: 0, bot: true, goals: 0, hits: 0, wob: Math.random() * 6 }); }); }
  const hu = P.find(p => p.t === 0 && p.r === cfg.role); hu.bot = false; P.forEach(p => { const m = rider(TC[p.t], p === hu); p.m = m.g; p.ring = m.ring; });
  const Q = { x: 0, z: 0, vx: 0, vz: 0, own: null, last: null, to: null, shot: false, cd: 0, m: mesh(new THREE.IcosahedronGeometry(.5, 1), std(0xd9521f, { emissive: 0x7a2a08, emissiveIntensity: .6 })) }; scene.add(Q.m);
  const BL = [0, 1].map(i => { const b = { x: i ? 8 : -8, z: 0, vx: 0, vz: 0, tg: null, tt: 0, team: -1, tm: 0, cd: 0, by: null, m: mesh(new THREE.IcosahedronGeometry(.55, 1), std(0x15161c, { metalness: .6, roughness: .4, emissive: 0x501010, emissiveIntensity: .5 })) }; scene.add(b.m); return b; });
  const SN = { on: false, x: 0, z: 0, vx: 0, vz: 0, t: 0, m: MODELS.snitch ? MODELS.snitch.clone(true) : mesh(new THREE.SphereGeometry(1, 12, 10), gold) }; SN.m.scale.setScalar(.34); SN.m.visible = false; scene.add(SN.m);
  const ballRing = flat(1.6, 1.85, 0xffffff, .9), passRing = flat(1.3, 1.6, 0x7fc4ff, .95), warnRing = flat(1.9, 2.2, 0xff3a2a, .9);
  let sc = [0, 0], T = 0, over = false, phase = 'kick', pt = 3, joy = null, jv = [0, 0], pa = false, pb = false, fa = 0, fb = 0, pops = [], camX = 0, camZ = 20, slow = 0, tutor = 0;
  const btn = () => ({ ax: S.W - 78, ay: S.H - 104, bx: S.W - 170, by: S.H - 64 });
  S.cv.addEventListener('pointerdown', ev => { const p = ptr(S, ev), B = btn(); if (Math.hypot(p.x - B.ax, p.y - B.ay) < 56) { pa = true; fa = 1; } else if (Math.hypot(p.x - B.bx, p.y - B.by) < 44) { pb = true; fb = 1; } else if (!joy) joy = { id: ev.pointerId, x: p.x, y: p.y }; });
  S.cv.addEventListener('pointermove', ev => { if (joy && ev.pointerId === joy.id) { const p = ptr(S, ev), dx = p.x - joy.x, dy = p.y - joy.y, l = Math.hypot(dx, dy), k = Math.min(1, l / 46) / (l || 1); jv = [dx * k, dy * k]; } });
  const pu = ev => { if (joy && ev.pointerId === joy.id) { joy = null; jv = [0, 0]; } }; S.cv.addEventListener('pointerup', pu); S.cv.addEventListener('pointercancel', pu);
  const d2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), near = (o, f) => { let b = null, m = 1e9; for (const p of P) if (f(p)) { const d = d2(o, p); if (d < m) { m = d; b = p; } } return b; };
  const pop = (o, txt, col) => pops.push({ x: o.x, z: o.z, t: 0, txt, col: col || '#fff' }), say = (t, c) => S.toast(t, c || '#fff');
  const loose = (p, k) => { if (Q.own === p) { Q.own = null; Q.last = p; Q.to = null; Q.shot = false; Q.cd = .4; Q.vx = p.vx * k; Q.vz = p.vz * k; } };
  const fling = (p, tx, tz, sp, err) => { const a = Math.atan2(tz - p.z, tx - p.x) + (Math.random() - .5) * err; Q.own = null; Q.last = p; Q.cd = .3; Q.x = p.x; Q.z = p.z; Q.vx = Math.cos(a) * sp; Q.vz = Math.sin(a) * sp; p.cd = .7; sfx.tone(380, .07, 'sine', .05); };
  const passTo = (p, m) => { fling(p, m.x + m.vx * .35, m.z + m.vz * .35, 30, p.bot ? .12 : .03); Q.to = m; Q.shot = false; pop(p, 'PASS', '#7fc4ff'); };
  const bestMate = (p, jd) => { let b = null, bs = -1e9; for (const m of P) { if (m.t !== p.t || m === p || m.stun > 0 || (m.r !== 'J' && m.r !== 'H')) continue; const d = d2(p, m); if (d < 3) continue; const dir = p.t ? 1 : -1, en = near(m, o => o.t !== p.t), open = Math.min(6, en ? d2(m, en) : 6) / 6;
    const s = (jd ? ((m.x - p.x) * jd[0] + (m.z - p.z) * jd[1]) / d * 3 : (m.z - p.z) * dir / 14) + open - d / 50 - (m.r === 'H' ? .8 : 0); if (s > bs) { bs = s; b = m; } } return b; };
  const hoopFor = (p, want) => { const dir = p.t ? 1 : -1, k = P.find(o => o.t !== p.t && o.r === 'H'); if (want != null) return want; let b = 0, bd = -1; HX.forEach((x, i) => { const d = k ? Math.abs(k.x - x) : 9; if (d > bd) { bd = d; b = i; } }); return b; };
  const shoot = (p, hi) => { const dir = p.t ? 1 : -1, d = Math.abs(p.z - dir * GZ); fling(p, HX[hi], dir * GZ, p.bot ? 27 : 38, (d / 20) * (p.bot ? .34 : .1)); p.hold = 0; Q.to = null; Q.shot = true; pop(p, 'SCHUSS!', '#ffd76a'); if (p === hu) FX.shake(5); };
  const dashTo = (p, o, sp) => { const l = d2(p, o) || 1; p.vx = (o.x - p.x) / l * sp; p.vz = (o.z - p.z) / l * sp; p.dash = .38; p.cd = 1.1; };
  const kick = to => { phase = 'kick'; pt = 3; for (const p of P) { p.x = p.hx; p.z = p.hz; p.vx = p.vz = 0; p.stun = 0; p.dash = 0; } Q.x = Q.z = Q.vx = Q.vz = 0; Q.to = null; Q.shot = false; Q.own = to == null ? null : P.find(p => p.t === to && p.r === 'J'); if (Q.own) { Q.own.x = 0; Q.own.z = (to ? 1 : -1) * -2; } };
  const end = why => { if (over) return; over = true; const win = sc[0] > sc[1]; setTimeout(() => finish(S, (win ? 100 : 0) + hu.goals * 40 + Math.floor(hu.hits) * 15 + (hu.snitch ? 150 : 0) + sc[0] / 2, win ? 'Sieg für ' + TC[0].n + '!' : sc[0] === sc[1] ? 'Unentschieden' : 'Niederlage', `${sc[0]} : ${sc[1]} · ${why}`), 1100); };
  kick(null);
  S.loop(rdt => {
    const { c, W, H } = S; c.clearRect(0, 0, W, H); slow = Math.max(0, slow - rdt); const dt = rdt * (slow > 0 ? .3 : 1); fa = Math.max(0, fa - rdt * 4); fb = Math.max(0, fb - rdt * 4); tutor += rdt;
    const jl = Math.hypot(jv[0], jv[1]), jd = jl > .25 ? [jv[0] / jl, jv[1] / jl] : null, hOwn = Q.own === hu, mate = hOwn ? bestMate(hu, jd) : null, hDir = -1, inRange = hOwn && Math.abs(hu.z + GZ) < 20;
    const hSel = hOwn ? hoopFor(hu, jd && Math.abs(jd[0]) > .35 ? (jd[0] < 0 ? 0 : 2) : null) : -1, nb = BL.reduce((a, q) => d2(hu, q) < d2(hu, a) ? q : a);
    let A, B2;
    if (hu.r === 'J' || hu.r === 'H') { if (hOwn) { A = ['PASS', '#7fc4ff', !!mate]; B2 = [inRange ? 'SCHUSS!' : 'SCHUSS', '#ffd76a', inRange]; } else if (Q.own && Q.own.t === 0) { A = ['RUFEN', '#bff5c8', true]; B2 = ['SPRINT', '#ffffff', hu.bcd <= 0]; } else if (Q.own) { A = [hu.r === 'H' ? 'PARADE' : 'TACKLE', '#ff8a8a', d2(hu, Q.own) < 7 && hu.cd <= 0]; B2 = ['SPRINT', '#ffffff', hu.bcd <= 0]; } else { A = [hu.r === 'H' ? 'PARADE' : 'SCHNAPPEN', '#ffffff', d2(hu, Q) < 8 && hu.cd <= 0]; B2 = ['SPRINT', '#ffffff', hu.bcd <= 0]; } }
    else if (hu.r === 'T') { A = ['SCHLAG', '#ff8a8a', d2(hu, nb) < 3.8 && hu.cd <= 0]; B2 = ['SPRINT', '#ffffff', hu.bcd <= 0]; } else { A = ['GREIFEN', '#ffd76a', SN.on && d2(hu, SN) < 6 && hu.cd <= 0]; B2 = ['SPRINT', '#ffffff', hu.bcd <= 0]; }
    if (!over && phase === 'kick') { pt -= rdt; if (pt <= 0) { phase = 'play'; sfx.tone(880, .25, 'square', .08); if (!Q.own) { Q.vx = (Math.random() - .5) * 4; Q.vz = (Math.random() - .5) * 2; } } }
    if (!over && phase === 'goal') { pt -= rdt; if (pt <= 0) kick(Q.next); }
    const live = phase === 'play' && !over; if (live) T += dt;
    if (live && !SN.on && T > 45) { SN.on = true; SN.m.visible = true; SN.x = (Math.random() - .5) * 30; SN.z = (Math.random() - .5) * 60; say('Der Schnatz ist auf dem Feld!', '#ffd76a'); sfx.win(); }
    if (live) for (const p of P) {
      p.stun = Math.max(0, p.stun - dt); p.cd -= dt; p.bcd -= dt; p.boost -= dt; p.imm -= dt; p.dash = Math.max(0, p.dash - dt); p.call = Math.max(0, (p.call || 0) - dt); const dir = p.t ? 1 : -1, own = Q.own === p, gz = dir * GZ; let ix = 0, iz = 0;
      if (!p.bot) { ix = jv[0]; iz = jv[1];
        if (pb) { if (hOwn) shoot(hu, hSel); else if (hu.bcd <= 0) { hu.boost = 1.3; hu.bcd = 3.5; pop(hu, 'SPRINT', '#fff'); } }
        if (pa && hu.stun <= 0) { if (hOwn) { if (mate) passTo(hu, mate); } else if (hu.r === 'T') { if (d2(hu, nb) < 3.8 && hu.cd <= 0) { const en = (jd && near({ x: hu.x + jd[0] * 12, z: hu.z + jd[1] * 12 }, o => o.t === 1 && !o.stun)) || (Q.own && Q.own.t === 1 ? Q.own : near(nb, o => o.t === 1 && !o.stun)); if (en) { const l = d2(nb, en) || 1; nb.vx = (en.x - nb.x) / l * 30; nb.vz = (en.z - nb.z) / l * 30; nb.team = 0; nb.tm = 2.6; nb.tg = en; nb.tt = 2.6; nb.by = hu; hu.cd = .8; pop(hu, 'SCHLAG!', '#ff8a8a'); FX.shake(6); sfx.tone(150, .12, 'square', .1); } } else if (hu.cd <= 0) dashTo(hu, nb, 26); }
          else if (hu.r === 'S') { if (hu.cd <= 0 && SN.on) { dashTo(hu, SN, 30); pop(hu, 'GREIFEN', '#ffd76a'); } }
          else if (Q.own && Q.own.t === 0) { hu.call = 2; pop(hu, 'HIER!', '#bff5c8'); sfx.tone(660, .1, 'triangle', .08); }
          else if (hu.cd <= 0) { dashTo(hu, Q.own || Q, 28); pop(hu, Q.own ? (hu.r === 'H' ? 'PARADE' : 'TACKLE') : 'SCHNAPPEN', '#ff8a8a'); } } }
      else { let gx = p.hx, gzz = p.hz;
        if (p.r === 'H') { const inc = !Q.own && Q.shot && Q.vz * -dir > 4; gx = clamp(inc ? Q.x + Q.vx * Math.abs((p.z - Q.z) / (Q.vz || 1)) : (Q.own ? Q.own.x : Q.x) * .7, -6.5, 6.5); gzz = -dir * (GZ - 2.5); if (own && p.cd <= 0) { const m = bestMate(p, null); if (m) passTo(p, m); } }
        else if (p.r === 'J') { if (own) { gx = clamp(p.x + Math.sin(T * 1.3 + p.wob) * 5, -13, 13); gzz = gz; const en = near(p, o => o.t !== p.t && !o.stun && o.r !== 'S' && o.r !== 'H'), press = en && d2(p, en) < 4.5;
            p.hold = (p.hold || 0) + dt; if (Math.abs(p.z - gz) < 11 && p.cd <= 0 && p.hold > 1.4) shoot(p, hoopFor(p, Math.random() < .35 ? Math.random() * 3 | 0 : null)); else if (p.cd <= 0 && p.t === 0 && hu.call > 0 && (hu.r === 'J' || hu.r === 'H') && d2(p, hu) > 3) passTo(p, hu); else if (p.cd <= 0 && press && Math.random() < dt * 2.5) { const m = bestMate(p, null); if (m) passTo(p, m); } }
          else if (Q.own && Q.own.t === p.t) { gx = clamp(Q.own.x + (p.k % 2 ? 9 : -9) * (1 + (p.k >> 1) * .4), -17, 17); gzz = clamp(Q.own.z + dir * (7 + (p.k >> 1) * 4), -GZ + 6, GZ - 6); }
          else if (Q.own) { const cr = Q.own, n1 = near(cr, o => o.t === p.t && o.r === 'J' && !o.stun); if (n1 === p) { gx = cr.x + cr.vx * .3; gzz = cr.z + cr.vz * .3; if (d2(p, cr) < 3.6 && p.cd <= 0 && Math.random() < dt * 2.6) dashTo(p, cr, 25); } else { gx = cr.x * .6 + (p.k % 2 ? 6 : -6); gzz = (cr.z - dir * GZ) / 2; } }
          else { const n1 = near(Q, o => o.t === p.t && o.r === 'J' && !o.stun); if (n1 === p || Q.to === p) { gx = Q.x + Q.vx * .2; gzz = Q.z + Q.vz * .2; } else gzz = Q.z * .5 + p.hz * .5; } }
        else if (p.r === 'T') { const b = BL.reduce((a, q) => d2(p, q) < d2(p, a) ? q : a); gx = b.x; gzz = b.z; if (d2(p, b) < 3 && p.cd <= 0) { const en = (Q.own && Q.own.t !== p.t ? Q.own : null) || near(b, o => o.t !== p.t && !o.stun); if (en) { const l = d2(b, en) || 1; b.vx = (en.x - b.x) / l * 26; b.vz = (en.z - b.z) / l * 26; b.team = p.t; b.tm = 2.4; b.tg = en; b.tt = 2.4; b.by = p; p.cd = 1.6; pop(p, 'SCHLAG', '#ff8a8a'); } } }
        else { if (SN.on) { gx = SN.x + Math.sin(T * 2 + p.wob) * 4; gzz = SN.z + Math.cos(T * 2 + p.wob) * 4; } else { gx = Math.sin(T * .4 + p.wob) * 14; gzz = Math.cos(T * .3 + p.wob) * 26; } }
        const l = Math.hypot(gx - p.x, gzz - p.z); if (l > .7) { ix = (gx - p.x) / l; iz = (gzz - p.z) / l; } }
      if (p.stun <= 0 && p.dash <= 0) { const a = (p.bot ? (p.r === 'S' ? 17 : 21) : 31) * (p.boost > 0 ? 1.7 : 1) * (own ? .88 : 1) * (p.bot && p.r === 'H' && Q.shot ? 2 : 1); p.vx += ix * a * dt; p.vz += iz * a * dt; }
      const dr = 1 - (p.dash > 0 ? .4 : 1.6) * dt; p.vx *= dr; p.vz *= dr; p.x += p.vx * dt; p.z += p.vz * dt; const e = (p.x / FX_) ** 2 + (p.z / FZ) ** 2; if (e > 1) { const k = 1 / Math.sqrt(e); p.x *= k; p.z *= k; p.vx *= -.3; p.vz *= -.3; }
      const reach = p.dash > 0 ? 2.4 : Q.to === p ? 2.3 : p.r === 'H' ? (Q.shot ? 2.5 : 1.9) : 1.5; if (!own) p.hold = 0;
      if (!Q.own && (p.r === 'J' || p.r === 'H') && p.stun <= 0 && (Q.cd <= 0 || (Q.last !== p && Q.cd < .2)) && d2(p, Q) < reach) { const was = Q.last; if (Q.shot && p.r === 'H' && was && was.t !== p.t) { pop(p, 'GEHALTEN!', '#bff5c8'); sfx.ok(); if (p === hu) say('Gehalten!', '#bff5c8'); } else if (was && was.t !== p.t && (Q.to || Q.shot)) pop(p, 'ABGEFANGEN', '#ffb0a0'); else if (p === hu) { pop(p, 'QUAFFEL!', '#ffd76a'); sfx.tone(700, .08, 'triangle', .08); } Q.own = p; Q.to = null; Q.shot = false; p.imm = 1; }
      if (p.dash > 0 && Q.own && Q.own.t !== p.t && (p.r === 'J' || p.r === 'H') && d2(p, Q.own) < 2 && Q.own.imm <= 0) { const v = Q.own; p.dash = 0; if (Math.random() < (p.bot ? (v.boost > 0 ? .3 : .6) : .9)) { v.stun = .6; Q.own = p; p.imm = 1.2; pop(p, 'BALLGEWINN!', p.t ? '#ff8a8a' : '#bff5c8'); sfx.tone(240, .1, 'square', .08); if (p === hu || v === hu) FX.shake(8); } else { p.stun = .5; pop(v, 'AUSGEWICHEN', '#fff'); } }
      if (p.r === 'S' && SN.on && p.stun <= 0 && d2(p, SN) < (p.dash > 0 ? 2.1 : 1.1)) { sc[p.t] += 150; p.snitch = true; say((p === hu ? 'Du fängst' : TC[p.t].n + ' fängt') + ' den Schnatz! +150', '#ffd76a'); FX.confetti([TC[p.t].c2, '#ffd76a']); sfx.win(); end('Schnatz gefangen'); }
    }
    pa = pb = false;
    if (live) { if (Q.own) { Q.x = Q.own.x; Q.z = Q.own.z; Q.vx = Q.vz = 0; } else { Q.cd -= dt; const pz = Q.z; Q.x += Q.vx * dt; Q.z += Q.vz * dt; Q.vx *= 1 - .7 * dt; Q.vz *= 1 - .7 * dt;
        for (const s of [-1, 1]) if ((pz - s * GZ) * (Q.z - s * GZ) < 0 && Math.hypot(Q.vx, Q.vz) > 6) { const hi = HX.findIndex(x => Math.abs(Q.x - x) < 1.6); if (hi >= 0) { const t = s < 0 ? 0 : 1; sc[t] += 10; if (Q.last && Q.last.t === t) Q.last.goals++; say('TOR für ' + TC[t].n + '!  +10', TC[t].c2); sfx.win(); const sp = g3.screen(Q.x, 6, s * GZ); FX.ring(sp[0], sp[1], TC[t].c2, 300, .8); FX.burst(sp[0], sp[1], { n: 120, color: TC[t].c2, speed: 520, grav: 300 }); FX.shake(10); slow = .9; phase = 'goal'; pt = 2.2; Q.next = 1 - t; Q.vx *= .2; Q.vz *= .2; } else if (Q.shot) { pop(Q, 'DANEBEN', '#b9c2e0'); Q.shot = false; } }
        const e = (Q.x / FX_) ** 2 + (Q.z / FZ) ** 2; if (e > 1) { const k = 1 / Math.sqrt(e); Q.x *= k; Q.z *= k; Q.vx *= -.4; Q.vz *= -.4; Q.shot = false; } }
      for (const b of BL) { b.tt -= dt; b.tm -= dt; b.cd -= dt; if (b.tm <= 0) { b.team = -1; b.by = null; } if (b.tt <= 0 || !b.tg || b.tg.stun > 0) { const c2 = P.filter(p => !p.stun && p.t !== b.team && p.r !== 'H'); b.tg = c2[Math.random() * c2.length | 0]; b.tt = 3 + Math.random() * 2; }
        const l = d2(b, b.tg) || 1, mx = b.tm > 0 ? 30 : 12; b.vx += (b.tg.x - b.x) / l * 20 * dt; b.vz += (b.tg.z - b.z) / l * 20 * dt; const v = Math.hypot(b.vx, b.vz); if (v > mx) { b.vx *= mx / v; b.vz *= mx / v; } b.x += b.vx * dt; b.z += b.vz * dt;
        if (b.cd <= 0) for (const p of P) if (!p.stun && p.t !== b.team && d2(p, b) < 1.4) { p.stun = p === hu ? 1.2 : 1.6; p.vx += b.vx * .6; p.vz += b.vz * .6; loose(p, .5); b.cd = 1.2; b.tt = 0; b.vx *= -.5; b.vz *= -.5; pop(p, 'KLATSCHER!', '#ff8a8a'); if (b.by) { b.by.hits++; if (b.by === hu) { say('Treffer! +15', '#bff5c8'); sfx.ok(); } } if (p === hu) { S.flash('#b3262b'); sfx.bad(); sfx.buzz(120); } break; } }
      if (SN.on) { SN.t -= dt; if (SN.t <= 0) { SN.t = .6 + Math.random() * .9; const a = Math.random() * 6.2832, v = Math.random() < .25 ? 3 : 16; SN.vx = Math.cos(a) * v; SN.vz = Math.sin(a) * v; } SN.x += SN.vx * dt; SN.z += SN.vz * dt; const e = (SN.x / (FX_ - 2)) ** 2 + (SN.z / (FZ - 2)) ** 2; if (e > 1) { SN.vx *= -1; SN.vz *= -1; SN.x *= .97; SN.z *= .97; } }
      if (T >= dur) end('Zeit abgelaufen'); }
    for (const p of P) { p.m.position.set(p.x, 3 + Math.sin(S.t * 3 + p.wob) * .15, p.z); if (Math.hypot(p.vx, p.vz) > .5) p.m.rotation.y = Math.atan2(-p.vx, -p.vz); p.m.rotation.z = p.stun > 0 ? Math.sin(S.t * 30) * .5 : -p.vx * .012; p.m.rotation.x = p.dash > 0 ? -.5 : 0; p.ring.position.set(p.x, .08, p.z); }
    Q.m.position.set(Q.x, Q.own ? 3.7 : 3 + Math.min(2.2, Math.hypot(Q.vx, Q.vz) * .06), Q.z); Q.m.rotation.x += rdt * 6; for (const b of BL) { b.m.position.set(b.x, 3, b.z); b.m.rotation.y += rdt * 8; }
    if (SN.on) { SN.m.position.set(SN.x, 3.4 + Math.sin(S.t * 9) * .4, SN.z); SN.m.rotation.y += rdt * 5; }
    ballRing.visible = true; ballRing.position.set(Q.x, .1, Q.z); ballRing.material.color.set(Q.own ? TC[Q.own.t].c2 : '#ffffff'); ballRing.scale.setScalar(1 + Math.sin(S.t * 8) * .08);
    passRing.visible = !!mate; if (mate) { passRing.position.set(mate.x, .12, mate.z); passRing.scale.setScalar(1 + Math.sin(S.t * 10) * .12); }
    const danger = BL.find(b => b.tg === hu && b.team !== 0 && d2(b, hu) < 14); warnRing.visible = !!danger && Math.floor(S.t * 8) % 2 === 0; warnRing.position.set(hu.x, .14, hu.z);
    hoops[-1].forEach((h, i) => { const on = i === hSel; h.scale.setScalar(on ? 1.18 + Math.sin(S.t * 10) * .08 : 1); h.material.emissiveIntensity = on ? 2.2 : .7; });
    camX += (hu.x * .8 - camX) * Math.min(1, rdt * 5); camZ += (hu.z - camZ) * Math.min(1, rdt * 5); cam.position.set(camX, 16, camZ + 15.5); cam.lookAt(camX, 1, camZ - 10);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const p of P) { if (p.t !== 0 && p.stun <= 0) continue; const sp = g3.screen(p.x, 5.6, p.z); if (sp[1] < 60 || sp[1] > H - 20) continue; c.font = p === hu ? '800 15px system-ui,sans-serif' : '700 11px system-ui,sans-serif'; c.shadowColor = '#000'; c.shadowBlur = 5; c.fillStyle = p.stun > 0 ? '#ffe08a' : p === hu ? '#ffd76a' : '#ffffff'; c.fillText(p.stun > 0 ? '✶ ✶ ✶' : p === hu ? '▼ DU' : RN[p.r], sp[0], sp[1]); c.shadowBlur = 0; }
    pops = pops.filter(o => { o.t += rdt; if (o.t > 1) return false; const sp = g3.screen(o.x, 6 + o.t * 3, o.z); c.globalAlpha = 1 - o.t * o.t; c.font = '800 17px system-ui,sans-serif'; c.shadowColor = '#000'; c.shadowBlur = 6; c.fillStyle = o.col; c.fillText(o.txt, sp[0], sp[1]); c.shadowBlur = 0; c.globalAlpha = 1; return true; });
    if (mate) { const a = g3.screen(hu.x, 3, hu.z), b = g3.screen(mate.x, 3, mate.z); c.setLineDash([8, 8]); c.lineDashOffset = -S.t * 40; c.strokeStyle = 'rgba(127,196,255,.9)'; c.lineWidth = 3; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); c.setLineDash([]); }
    if (hOwn && inRange) { const a = g3.screen(hu.x, 3, hu.z), b = g3.screen(HX[hSel], 6, -GZ); c.setLineDash([4, 8]); c.lineDashOffset = -S.t * 60; c.strokeStyle = 'rgba(255,215,106,.9)'; c.lineWidth = 3; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); c.setLineDash([]); }
    const Bt = btn(), drawBtn = (x, y, r, d, fl, sub) => { const on = d[2], pul = on ? 1 + Math.sin(S.t * 9) * .05 : 1; c.save(); c.translate(x, y); c.scale(pul + fl * .12, pul + fl * .12); c.beginPath(); c.arc(0, 0, r, 0, 7); c.fillStyle = on ? d[1] : 'rgba(10,14,34,.55)'; c.globalAlpha = on ? .92 : 1; c.fill(); c.globalAlpha = 1; c.lineWidth = on ? 4 : 2; c.strokeStyle = on ? '#fff' : 'rgba(255,255,255,.4)'; c.stroke(); if (on) { c.shadowColor = d[1]; c.shadowBlur = 22; c.stroke(); c.shadowBlur = 0; }
      c.fillStyle = on ? '#10142a' : 'rgba(255,255,255,.55)'; c.font = `800 ${r > 50 ? 16 : 13}px system-ui,sans-serif`; c.fillText(d[0], 0, sub ? -5 : 0); if (sub) { c.font = '600 10px system-ui,sans-serif'; c.fillText(sub, 0, 12); } c.restore(); };
    drawBtn(Bt.ax, Bt.ay, 54, A, fa, hOwn && mate ? 'zu ' + RN[mate.r] : ''); drawBtn(Bt.bx, Bt.by, 40, B2, fb, '');
    if (joy) { c.strokeStyle = 'rgba(255,255,255,.4)'; c.lineWidth = 2; c.beginPath(); c.arc(joy.x, joy.y, 46, 0, 7); c.stroke(); c.fillStyle = 'rgba(255,215,106,.85)'; c.beginPath(); c.arc(joy.x + jv[0] * 46, joy.y + jv[1] * 46, 20, 0, 7); c.fill(); }
    else if (tutor < 9) { c.fillStyle = 'rgba(10,14,34,.55)'; c.beginPath(); c.arc(W * .27, H * .82, 46, 0, 7); c.fill(); c.fillStyle = '#fff'; c.font = '700 13px system-ui,sans-serif'; c.fillText('Hier ziehen', W * .27, H * .82 - 7); c.fillText('= fliegen', W * .27, H * .82 + 9); }
    { const rw = 50, rh = 92, rx = W - rw - 12, ry = 62; c.fillStyle = 'rgba(10,14,34,.6)'; c.strokeStyle = 'rgba(255,255,255,.3)'; c.lineWidth = 1; c.beginPath(); c.ellipse(rx + rw / 2, ry + rh / 2, rw / 2, rh / 2, 0, 0, 7); c.fill(); c.stroke(); const M = o => [rx + rw / 2 + o.x / FX_ * rw / 2 * .92, ry + rh / 2 + o.z / FZ * rh / 2 * .92];
      for (const p of P) { const m = M(p); c.fillStyle = TC[p.t].c2; c.beginPath(); c.arc(m[0], m[1], p === hu ? 3.6 : 2.2, 0, 7); c.fill(); if (p === hu) { c.strokeStyle = '#fff'; c.stroke(); } } for (const b of BL) { const m = M(b); c.fillStyle = '#000'; c.strokeStyle = '#ff5a4a'; c.beginPath(); c.arc(m[0], m[1], 2.4, 0, 7); c.fill(); c.stroke(); } const mq = M(Q); c.fillStyle = '#ff7a3a'; c.beginPath(); c.arc(mq[0], mq[1], 3, 0, 7); c.fill(); c.strokeStyle = '#fff'; c.stroke(); if (SN.on) { const ms = M(SN); c.fillStyle = '#ffd76a'; c.beginPath(); c.arc(ms[0], ms[1], 2.6, 0, 7); c.fill(); } }
    for (const [o, col, on, lb] of [[Q, '#ff7a4a', hu.r !== 'S', 'Quaffel'], [SN, '#ffd76a', SN.on && hu.r === 'S', 'Schnatz'], [nb, '#ff5a4a', hu.r === 'T', 'Klatscher']]) { if (!on) continue; const sp = g3.screen(o.x, 3, o.z); if (sp[0] < 10 || sp[0] > W - 10 || sp[1] < 70 || sp[1] > H - 160) { const a = Math.atan2(sp[1] - H / 2, sp[0] - W / 2), x = clamp(W / 2 + Math.cos(a) * W, 26, W - 26), y = clamp(H / 2 + Math.sin(a) * H, 170, H - 190); c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = col; c.beginPath(); c.moveTo(16, 0); c.lineTo(-9, -11); c.lineTo(-9, 11); c.closePath(); c.fill(); c.restore(); c.fillStyle = col; c.font = '700 11px system-ui,sans-serif'; c.fillText(lb, clamp(x, 40, W - 40), y + 20); } }
    if (phase === 'kick' && !over) { c.fillStyle = '#fff'; c.shadowColor = '#000'; c.shadowBlur = 12; c.font = '700 70px Cinzel,Georgia,serif'; c.fillText(Math.ceil(pt), W / 2, H * .4); c.font = '700 18px system-ui,sans-serif'; c.fillText(Q.own ? (Q.own.t === 0 ? 'Anwurf für euch' : 'Anwurf für ' + TC[1].n) : 'Hochwurf in der Mitte', W / 2, H * .4 + 56); c.fillText('Du bist ' + RN[hu.r] + ' · ihr spielt nach oben', W / 2, H * .4 + 82); c.shadowBlur = 0; }
    S.hud(`${TC[0].n[0]} ${sc[0]} : ${sc[1]} ${TC[1].n[0]}`, hOwn ? 'Dein Ball' : Q.own ? (Q.own.t === 0 ? 'Euer Ball' : 'Gegner am Ball') : 'Freier Ball', fmt(dur - T)); S.progress(T / dur); g3.render();
  });
};
