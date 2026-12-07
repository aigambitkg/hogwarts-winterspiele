'use strict';
/* 3D-Ausbau: gemeinsame 3D-Ebene, 3D-Modelle und die 3D-Fassungen der Spiele */
const HAS3D = !!window.THREE;
function make3D(S, o = {}) {
  if (!HAS3D) return null; const cv = el('canvas', 'g3d'); let r;
  const dpr = window.devicePixelRatio || 1; try { r = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: dpr < 2, powerPreference: 'high-performance' }); } catch (e) { return null; }
  S.el.insertBefore(cv, S.cv); r.setPixelRatio(Math.min(dpr, 1.75)); r.outputEncoding = THREE.sRGBEncoding;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(o.fov || 50, 1, .1, 3000);
  scene.add(new THREE.HemisphereLight(o.sky || 0xcfdcff, o.ground || 0x3a3550, o.hemi == null ? .9 : o.hemi));
  const sun = new THREE.DirectionalLight(o.sunCol || 0xfff0d0, o.sun == null ? 1.1 : o.sun); sun.position.set(-3, 6, 5); scene.add(sun);
  if (o.env) scene.environment = envFor(r);
  const rs = () => { r.setSize(S.W, S.H, false); cam.aspect = S.W / S.H; if (o.pixel) { const d = (S.H / 2) / Math.tan(cam.fov * Math.PI / 360); cam.position.set(0, 0, d); cam.near = d * .05; cam.far = d * 4; cam.lookAt(0, 0, 0); } cam.updateProjectionMatrix(); };
  rs(); addEventListener('resize', rs);
  S.cleanup.push(() => { removeEventListener('resize', rs); scene.traverse(m => { if (m.geometry) m.geometry.dispose(); if (m.material) (Array.isArray(m.material) ? m.material : [m.material]).forEach(x => { if (x.map) x.map.dispose(); x.dispose(); }); }); r.dispose(); try { r.forceContextLoss(); } catch (e) {} });
  const v = new THREE.Vector3();
  return { r, scene, cam, sun, set: (m, x, y, z = 0) => m.position.set(x - S.W / 2, S.H / 2 - y, z), render: () => r.render(scene, cam), screen: (x, y, z) => { v.set(x, y, z).project(cam); return [(v.x + 1) / 2 * S.W, (1 - v.y) / 2 * S.H]; } };
}
function mesh(geo, mat, p, s, r) { const m = new THREE.Mesh(geo, mat); if (p) m.position.set(p[0], p[1], p[2]); if (s) m.scale.set(s[0], s[1], s[2]); if (r) m.rotation.set(r[0], r[1], r[2]); return m; }
const std = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: .75, metalness: 0, flatShading: true }, o || {}));
function tex(n) { const t = new THREE.Texture(IMG[n]); t.encoding = THREE.sRGBEncoding; t.needsUpdate = true; return t; }
function billboard(n, h) { const i = IMG[n], w = h * (i.naturalWidth / i.naturalHeight || 1); const m = mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex(n), transparent: true, alphaTest: .04, side: THREE.DoubleSide })); m.userData.w = w; m.userData.h = h; return m; }
function drop(scene, m) { scene.remove(m); m.traverse(x => { if (x.geometry) x.geometry.dispose(); }); }

/* ---------- 3D-Modelle (aus Blender, mit Ersatz aus Grundformen) ---------- */
const MODELS = {};
function loadModels() { if (!HAS3D || !THREE.GLTFLoader) return Promise.resolve(); const L = new THREE.GLTFLoader(); return Promise.all(['hippo', 'snitch', 'cauldron', 'rider'].map(n => new Promise(res => { let done = false; const fin = () => { if (!done) { done = true; res(); } }; setTimeout(fin, 20000); try { L.load(SRC('m/' + n + '.glb'), g => { MODELS[n] = g.scene; fin(); }, undefined, fin); } catch (e) { fin(); } }))); }
function envFor(r) {
  try { const sc = new THREE.Scene(), g = new THREE.SphereGeometry(50, 24, 16), c = [], p = g.attributes.position, top = new THREE.Color(0xbfd4ff), mid = new THREE.Color(0x6a5846), bot = new THREE.Color(0x15121a), t = new THREE.Color();
    for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 50; if (y > 0) t.copy(mid).lerp(top, y); else t.copy(mid).lerp(bot, -y); c.push(t.r, t.g, t.b); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); sc.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    for (const [x, y, z, col, sz] of [[20, 25, 10, 0xfff0c8, 14], [-25, 10, -15, 0xffc070, 10], [0, -5, 30, 0x9fc0ff, 12]]) { const m = new THREE.Mesh(new THREE.SphereGeometry(sz, 12, 8), new THREE.MeshBasicMaterial({ color: col })); m.position.set(x, y, z); sc.add(m); }
    const pm = new THREE.PMREMGenerator(r), tx = pm.fromScene(sc, .03).texture; pm.dispose(); return tx; } catch (e) { return null; }
}
let modelsReady = null;
function init3D() { return modelsReady || (modelsReady = (async () => { await loadModels(); if (!HAS3D) return; const u = hippoThumb(); if (!u) return; window.HP_ASSETS = window.HP_ASSETS || {}; window.HP_ASSETS['s/hippo.webp'] = u; const g = GAMES.find(g => g.id === 'hippo'); if (g) g.cover = 'hippo'; const im = document.querySelector('.g[data-play=hippo] .cov'); if (im) im.src = u; })()); }
function buildHippo() {
  if (!MODELS.hippo) { const g = buildHippoProc(); g.userData.bow = k => { g.userData.neck.rotation.x = -k * .95; }; return g; }
  const g = new THREE.Group(), m = MODELS.hippo.clone(true); m.rotation.y = Math.PI; m.position.set(0, -1.3, -.4); g.add(m);
  const N = n => m.getObjectByName(n), neck = N('Neck'), W = [[N('WingR_inner'), N('WingR_outer'), 1], [N('WingL_inner'), N('WingL_outer'), -1]];
  g.userData = { neck, bow: k => { if (neck) neck.rotation.x = k * .8; }, flap: (t, amp = .55, f = 7, fold = 0) => W.forEach(([i, o, s]) => { if (!i || !o) return; i.rotation.z = s * ((Math.sin(t * f) * amp + .1) * (1 - fold) - fold * .12); i.rotation.y = s * fold * 1.0; o.rotation.z = s * Math.sin(t * f - .9) * amp * .9 * (1 - fold); o.rotation.y = s * fold * 1.45; }) };
  return g;
}
function buildHippoProc() {
  const g = new THREE.Group(), grey = std(0x6b645f), light = std(0xb3aa9c), dark = std(0x2e2a27), gold = std(0xe2a52c, { roughness: .4 }), ico = new THREE.IcosahedronGeometry(1, 1);
  const A = (par, geo, mat, p, s, r) => { const m = mesh(geo, mat, p, s, r); par.add(m); return m; };
  A(g, ico, grey, [0, 0, .55], [.6, .58, 1.2]); A(g, ico, light, [0, .1, -.5], [.66, .7, .82]);
  const neck = new THREE.Group(); neck.position.set(0, .45, -1); g.add(neck);
  A(neck, new THREE.CylinderGeometry(.24, .42, 1, 7), light, [0, .32, -.2], null, [-.55, 0, 0]);
  A(neck, ico, light, [0, .82, -.52], [.3, .3, .38]);
  A(neck, new THREE.ConeGeometry(.17, .55, 6), gold, [0, .78, -1.02], null, [-1.75, 0, 0]);
  A(neck, new THREE.ConeGeometry(.08, .2, 5), gold, [0, .64, -1.24], null, [-2.6, 0, 0]);
  for (const s of [-1, 1]) A(neck, new THREE.SphereGeometry(.06, 8, 8), std(0xff8a1e, { emissive: 0xff6a00, emissiveIntensity: .8 }), [s * .22, .9, -.72]);
  for (let i = 0; i < 4; i++) A(neck, new THREE.ConeGeometry(.07, .4, 4), light, [0, 1.05 - i * .12, -.3 + i * .1], null, [.9, 0, 0]);
  for (const s of [-1, 1]) {
    A(g, new THREE.CylinderGeometry(.07, .1, .8, 6), gold, [s * .3, -.5, -.35], null, [1, 0, 0]);
    A(g, new THREE.ConeGeometry(.1, .25, 5), dark, [s * .3, -.72, .05], null, [1.9, 0, 0]);
    A(g, new THREE.CylinderGeometry(.11, .16, 1, 6), grey, [s * .3, -.42, 1.5], null, [-1, 0, 0]);
    A(g, ico, dark, [s * .3, -.68, 1.95], [.13, .13, .16]);
  }
  A(g, new THREE.ConeGeometry(.2, 1.5, 6), dark, [0, .05, 2.3], null, [1.75, 0, 0]);
  const fm = [std(0x7a736b, { side: THREE.DoubleSide }), std(0xc9c1b3, { side: THREE.DoubleSide })], wings = [];
  const feather = (L, w) => { const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.quadraticCurveTo(L * .45, w, L, 0); sh.quadraticCurveTo(L * .5, -w * .55, 0, 0); return new THREE.ShapeGeometry(sh, 6); };
  for (const s of [-1, 1]) {
    const wing = new THREE.Group(); wing.position.set(s * .45, .42, -.35); wing.scale.x = s; g.add(wing);
    const inner = new THREE.Group(), outer = new THREE.Group(); wing.add(inner); outer.position.set(1.45, 0, 0); inner.add(outer);
    A(inner, new THREE.CylinderGeometry(.09, .13, 1.5, 6), grey, [.72, 0, 0], null, [0, 0, 1.5708]);
    for (let i = 0; i < 5; i++) { const f = new THREE.Group(); f.position.set(.25 + i * .28, -.02 * i, 0); f.rotation.y = -1.25 + i * .1; const m = mesh(feather(1.25 + i * .12, .34), fm[i % 2]); m.rotation.x = -1.5708; f.add(m); inner.add(f); }
    for (let i = 0; i < 7; i++) { const f = new THREE.Group(); f.position.set(i * .08, 0, 0); f.rotation.y = -1.15 + i * .2; const m = mesh(feather(1.7 + (i > 2 ? .5 : 0) - Math.abs(i - 4) * .08, .32), fm[(i + 1) % 2]); m.rotation.x = -1.5708; f.add(m); outer.add(f); }
    wings.push({ inner, outer });
  }
  g.userData = { neck, flap: (t, amp = .55, f = 7, fold = 0) => wings.forEach(w => { w.inner.rotation.z = (Math.sin(t * f) * amp + .12) * (1 - fold) - fold * .15; w.outer.rotation.z = Math.sin(t * f - .9) * amp * .9 * (1 - fold); w.inner.rotation.y = -fold * 1.05; w.outer.rotation.y = -fold * 1.5; }) };
  return g;
}
function buildWraith() {
  const g = new THREE.Group(), cloth = std(0x0b0c14, { emissive: 0x141a3a, emissiveIntensity: .6, side: THREE.DoubleSide });
  const cone = new THREE.ConeGeometry(.75, 2.6, 9, 4, true), p = cone.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < -1.2) { p.setX(i, p.getX(i) * (.8 + Math.random() * .6)); p.setY(i, p.getY(i) - Math.random() * .5); }
  cone.computeVertexNormals(); g.add(mesh(cone, cloth)); g.add(mesh(new THREE.IcosahedronGeometry(.38, 1), cloth, [0, 1.25, .05], [1, 1.15, 1.1]));
  g.add(mesh(new THREE.CircleGeometry(.22, 10), new THREE.MeshBasicMaterial({ color: 0x000000 }), [0, 1.22, .4]));
  for (const s of [-1, 1]) g.add(mesh(new THREE.CylinderGeometry(.05, .09, 1.1, 5), cloth, [s * .55, .35, .45], null, [1.1, 0, s * -.35]));
  return g;
}
function buildSnitch() {
  if (!MODELS.snitch) return buildSnitchProc();
  const g = new THREE.Group(), m = MODELS.snitch.clone(true); m.scale.setScalar(17); g.add(m); m.traverse(o => { if (o.material && /Gold/.test(o.material.name)) { o.material = o.material.clone(); o.material.emissive.set(0x6a4500); o.material.emissiveIntensity = .55; } }); const R = m.getObjectByName('SnitchWingR'), Lw = m.getObjectByName('SnitchWingL');
  const l = new THREE.PointLight(0xffd870, 1.2, 400); l.position.set(0, 40, 120); g.add(l);
  g.userData.flap = (t, paused) => { const a = paused ? Math.sin(t * 7) * .12 : Math.sin(t * 40) * .7; if (R) { R.rotation.z = a * .6 + .05; R.rotation.y = -a * .7; } if (Lw) { Lw.rotation.z = -a * .6 - .05; Lw.rotation.y = a * .7; } g.rotation.y = Math.sin(t * 2.1) * .35; g.rotation.x = Math.sin(t * 1.3) * .22; };
  return g;
}
function buildSnitchProc() {
  const g = new THREE.Group(), piv = [];
  g.add(mesh(new THREE.SphereGeometry(17, 28, 20), new THREE.MeshStandardMaterial({ color: 0xf6c63a, metalness: .8, roughness: .25, emissive: 0x7a5200, emissiveIntensity: .8 })));
  g.add(mesh(new THREE.TorusGeometry(17.2, 1.1, 6, 32), new THREE.MeshStandardMaterial({ color: 0xb8860b, metalness: .9, roughness: .3 }), null, null, [1.2, .3, 0]));
  g.add(mesh(new THREE.TorusGeometry(17.2, 1.1, 6, 32), new THREE.MeshStandardMaterial({ color: 0xb8860b, metalness: .9, roughness: .3 }), null, null, [.2, 1.3, 0]));
  const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.bezierCurveTo(14, 40, 66, 52, 104, 22); sh.bezierCurveTo(78, 24, 60, 14, 54, 6); sh.bezierCurveTo(40, 10, 22, 2, 0, -5); sh.closePath();
  const wm = new THREE.MeshStandardMaterial({ color: 0xf2f5fb, metalness: .45, roughness: .35, emissive: 0x7a8496, emissiveIntensity: .55, side: THREE.DoubleSide });
  for (const s of [-1, 1]) { const p = new THREE.Group(); p.position.set(s * 13, 7, 0); p.scale.x = s; p.add(mesh(new THREE.ExtrudeGeometry(sh, { depth: 1.5, bevelEnabled: false }), wm)); g.add(p); piv.push(p); }
  const l = new THREE.PointLight(0xffd870, 1.2, 400); l.position.set(0, 40, 120); g.add(l);
  g.userData.flap = (t, paused) => { const a = paused ? Math.sin(t * 7) * .14 : Math.sin(t * 40) * .8; piv.forEach(p => { p.rotation.y = -a * .9; p.rotation.z = a * .4 + .12; }); g.rotation.y = Math.sin(t * 2.1) * .35; g.rotation.x = Math.sin(t * 1.3) * .22; };
  return g;
}
function hippoThumb() {
  try { const r = new THREE.WebGLRenderer({ alpha: true, antialias: true }); r.setSize(360, 360); r.outputEncoding = THREE.sRGBEncoding; const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, .1, 60);
    sc.add(new THREE.HemisphereLight(0xbfd0ff, 0x4a4560, .6)); const d = new THREE.DirectionalLight(0xffe2b0, 1.0); d.position.set(4, 6, 5); sc.add(d);
    const h = buildHippo(); h.userData.flap(1.1, .6, 1); h.rotation.set(.25, 2.3, .08); sc.add(h); cam.position.set(0, 1.1, 11.5); cam.lookAt(0, .35, 0); r.render(sc, cam);
    const u = r.domElement.toDataURL('image/png'); r.dispose(); try { r.forceContextLoss(); } catch (e) {} return u; } catch (e) { return ''; }
}
if (HAS3D) {
  GAMES.splice(5, 0, { id: 'hippo', t: 'Flug mit dem Hippogreif', d: 'Verbeuge dich, dann flieg durch die Ringe. Weiche Türmen und Dementoren aus.', bg: 'bg_see.jpg', cover: 'stag', unit: 'Punkte' });
}

/* ---------- 7. Flug mit dem Hippogreif ---------- */
G.hippo = async S => {
  const g3 = make3D(S, { fov: 62, sky: 0x8fa8e8, ground: 0x4a5a8a, hemi: .55, sun: .85, sunCol: 0xfff0d8 });
  if (!g3) { S.toast('3D wird hier nicht unterstützt'); await sleep(1600); S.close(); renderHub(); return; }
  S.bg.style.filter = 'brightness(.42) saturate(1.2) blur(3px)';
  await intro(S, '<p><b>Erst verbeugen:</b> Halte gedrückt, bis sich der Hippogreif verneigt.</p><p>Dann steuerst du mit dem Finger. Flieg durch die goldenen Ringe, weiche Türmen und Dementoren aus.</p><p class="muted">75 Sekunden, drei Leben. Es wird schneller, und Böen drücken dich zur Seite.</p>');
  await init3D(); if (!S.alive) return;
  const { scene, cam } = g3, rng = S.rng, dur = 75; scene.fog = new THREE.Fog(0x0d1838, 45, 175);
  scene.add(mesh(new THREE.PlaneGeometry(500, 500), std(0x8ea2d0, { flatShading: false, roughness: 1 }), [0, 0, -120], null, [-1.5708, 0, 0]));
  scene.add(mesh(new THREE.CircleGeometry(10, 28), new THREE.MeshBasicMaterial({ color: 0xfff3cf, fog: false }), [-34, 52, -170]));
  { const n = 260, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = (Math.random() - .5) * 420; a[i * 3 + 1] = 20 + Math.random() * 130; a[i * 3 + 2] = -175; } const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(a, 3)); scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.3, fog: false }))); }
  { const c = new THREE.Group(), dm = new THREE.MeshBasicMaterial({ color: 0x0a1230, fog: false }), wm = new THREE.MeshBasicMaterial({ color: 0xffc860, fog: false });
    for (let i = 0; i < 9; i++) { const h = 10 + rng() * 26, x = (i - 4) * 6 + rng() * 3; c.add(mesh(new THREE.CylinderGeometry(2.2, 2.6, h, 8), dm, [x, h / 2, rng() * 6])); c.add(mesh(new THREE.ConeGeometry(2.9, 7, 8), dm, [x, h + 3.5, 0])); for (let k = 0; k < 4; k++) c.add(mesh(new THREE.PlaneGeometry(.6, 1), wm, [x + (rng() - .5) * 2.4, 3 + rng() * (h - 4), 3.2])); }
    c.add(mesh(new THREE.BoxGeometry(60, 9, 8), dm, [0, 4.5, 0])); c.position.set(22, 0, -172); scene.add(c); }
  const pineG = [new THREE.ConeGeometry(1.5, 2.6, 7), new THREE.ConeGeometry(1.1, 2.2, 7), new THREE.ConeGeometry(.7, 1.8, 7)], pm = std(0x1d4a3a), sm = std(0xf2f6ff), trees = [];
  for (let i = 0; i < 54; i++) { const t = new THREE.Group(), sc = .8 + rng() * 1.3; t.add(mesh(pineG[0], pm, [0, 1.6, 0]), mesh(pineG[1], pm, [0, 3, 0]), mesh(pineG[2], sm, [0, 4.2, 0])); t.scale.setScalar(sc); t.userData.x = (rng() < .5 ? -1 : 1) * (6.5 + rng() * 26); t.userData.z0 = rng() * 190; scene.add(t); trees.push(t); }
  const mounds = []; for (let i = 0; i < 40; i++) { const m = mesh(new THREE.IcosahedronGeometry(1, 1), std(i % 2 ? 0xa9bbe6 : 0x7f93c4), null, [1.5 + rng() * 3, .25 + rng() * .3, 1.5 + rng() * 3]); m.userData.x = (rng() * 2 - 1) * 14; m.userData.z0 = rng() * 190; scene.add(m); mounds.push(m); }
  const H = buildHippo(); H.scale.setScalar(MODELS.hippo ? .7 : .6); scene.add(H); const warm = new THREE.PointLight(0xffd9a0, .45, 14); scene.add(warm);
  const shadow = mesh(new THREE.CircleGeometry(.9, 20), new THREE.MeshBasicMaterial({ color: 0x0a1230, transparent: true, opacity: .3 }), [0, .03, 0], null, [-1.5708, 0, 0]); scene.add(shadow);
  const ev = []; { let d = 70; while (d < 2700) { const r = rng(), late = d / 2700; if (r < .48) ev.push({ d, k: 'ring', x: (rng() * 2 - 1) * 3.6, y: 1.4 + rng() * 4 }); else if (r < .72 + late * .08) ev.push({ d, k: 'tower', x: (rng() * 2 - 1) * 3.8, h: 3.5 + rng() * 4 }); else ev.push({ d, k: 'wraith', x: (rng() * 2 - 1) * 3.2, y: 1.6 + rng() * 3.6, a: .8 + rng() * 1.6, ph: rng() * 6 }); d += 30 - late * 13 + rng() * 9; } }
  const gusts = []; for (let t = 9; t < dur; t += 8 + rng() * 5) gusts.push([t, t + 2.4, (rng() < .5 ? -1 : 1) * (3 + rng() * 2)]);
  const ringM = new THREE.MeshStandardMaterial({ color: 0xffd76a, emissive: 0xffb020, emissiveIntensity: 1.6, metalness: .6, roughness: .3 }), stone = std(0x6f7890), roof = std(0x2c3550);
  const mk = e => { let m;
    if (e.k === 'ring') { m = mesh(new THREE.TorusGeometry(1.55, .13, 8, 28), ringM); m.add(mesh(new THREE.CircleGeometry(1.5, 24), new THREE.MeshBasicMaterial({ color: 0xffd76a, transparent: true, opacity: .1, side: THREE.DoubleSide }))); m.position.set(e.x, e.y, 0); }
    else if (e.k === 'tower') { m = new THREE.Group(); m.add(mesh(new THREE.CylinderGeometry(1.05, 1.25, e.h, 9), stone, [0, e.h / 2, 0]), mesh(new THREE.ConeGeometry(1.5, 2, 9), roof, [0, e.h + 1, 0]), mesh(new THREE.ConeGeometry(.8, .9, 9), sm, [0, e.h + 1.75, 0])); for (let k = 0; k < 3; k++) m.add(mesh(new THREE.BoxGeometry(.3, .5, .1), new THREE.MeshBasicMaterial({ color: 0xffc860 }), [(k - 1) * .5, e.h * (.4 + k * .2), 1.16])); m.position.set(e.x, 0, 0); }
    else { m = buildWraith(); m.position.set(e.x, e.y, 0); }
    scene.add(m); return m; };
  let ei = 0, objs = [], dist = 0, T = 0, px = 0, py = .95, tx = 0, ty = 3, vxs = 0, lives = 3, score = 0, combo = 0, inv = 0, state = 'bow', bow = 0, holding = false, lift = 0;
  const aim = ev2 => { const p = ptr(S, ev2); tx = (p.x / S.W - .5) * 9; ty = clamp((1 - p.y / S.H) * 7.4 - .4, .9, 6.2); };
  S.cv.addEventListener('pointerdown', e => { holding = true; aim(e); }); S.cv.addEventListener('pointermove', e => { if (holding) aim(e); });
  const up = () => { holding = false; if (state === 'bow' && bow > .1 && bow < 1) { S.toast('Zu hastig!', '#ff8a8a'); sfx.bad(); } }; S.cv.addEventListener('pointerup', up); S.cv.addEventListener('pointercancel', up);
  S.loop(dt => {
    const { c, W } = S, Hh = S.H; c.clearRect(0, 0, W, Hh); c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const t of trees) t.position.set(t.userData.x, 0, ((t.userData.z0 + dist) % 190) - 180); for (const m of mounds) m.position.set(m.userData.x, 0, ((m.userData.z0 + dist) % 190) - 180); warm.position.set(px, py + 2.5, 3);
    if (state === 'bow') {
      bow = clamp(bow + (holding ? dt / 1.5 : -dt * 2), 0, 1); H.userData.bow(bow); H.userData.flap(S.t, .05, 2, 1); H.position.set(0, .95, 0); H.rotation.set(0, 0, 0);
      c.fillStyle = '#fff'; c.shadowColor = '#000'; c.shadowBlur = 10; c.font = '700 22px Cinzel,Georgia,serif'; c.fillText('Halte gedrückt und verbeuge dich', W / 2, Hh * .24);
      c.shadowBlur = 0; c.strokeStyle = 'rgba(255,255,255,.25)'; c.lineWidth = 8; c.beginPath(); c.arc(W / 2, Hh * .34, 30, 0, 7); c.stroke(); c.strokeStyle = '#ffd76a'; c.lineCap = 'round'; c.beginPath(); c.arc(W / 2, Hh * .34, 30, -1.57, -1.57 + bow * 6.283); c.stroke();
      if (bow >= 1) { state = 'lift'; sfx.win(); S.toast('Er verneigt sich!', '#ffe08a'); FX.ring(W / 2, Hh * .6, '#ffd76a', W * .8, .8); FX.burst(W / 2, Hh * .6, { n: 80, speed: 420, grav: -60, life: 1.2 }); }
      cam.position.set(2.2, 2.4, 5.2); cam.lookAt(0, 1, -1); S.hud('♥ ♥ ♥', 'Hippogreif', fmt(dur));
    } else {
      if (state === 'lift') { lift += dt; bow *= .88; H.userData.bow(bow); if (lift > .9) state = 'fly'; ty = Math.max(ty, 2.6); }
      T += state === 'fly' ? dt : 0; const v = 20 + 17 * (T / dur); dist += v * dt * (state === 'fly' ? 1 : lift); inv = Math.max(0, inv - dt);
      const gust = gusts.find(g => T > g[0] && T < g[1]), gf = gust ? gust[2] : 0; FX.wind = gf * 40 + 0; if (gust && !gust.said) { gust.said = true; S.toast('Böe!', '#cfe3ff'); }
      const ox = px; px = clamp(px + (tx - px) * Math.min(1, dt * 4.2) + gf * dt, -4.6, 4.6); py = clamp(py + (ty - py) * Math.min(1, dt * 3.6), .9, 6.4); vxs += ((px - ox) / dt - vxs) * Math.min(1, dt * 8);
      H.position.set(px, py + Math.sin(S.t * 7) * .06, 0); H.rotation.set((ty - py) * .12, 0, -vxs * .085); H.userData.flap(S.t, .55, 7 + v * .06, 0);
      shadow.position.set(px, .03, 0); shadow.scale.setScalar(clamp(1.3 - py * .12, .4, 1.3)); shadow.material.opacity = clamp(.4 - py * .05, .08, .4);
      cam.position.set(px * .55, 3.6 + py * .62, 7.4); cam.lookAt(px * .75, py * .7, -14);
      while (ei < ev.length && ev[ei].d - dist < 178) { const e = ev[ei++]; objs.push({ e, m: mk(e), pz: -999 }); }
      for (const o of objs) {
        const e = o.e, z = -(e.d - dist); o.m.position.z = z;
        if (e.k === 'ring') { o.m.rotation.z += dt * .8; if (o.pz < 0 && z >= 0) { const ok = Math.hypot(px - e.x, py - e.y) < 1.5; const sp = g3.screen(px, py, 0);
          if (ok) { combo++; const pts = Math.round(60 * (1 + (combo - 1) * .25)); score += pts; S.toast('+' + pts + (combo > 1 ? '  ×' + combo : ''), '#ffe08a'); sfx.ok(); FX.ring(sp[0], sp[1], '#ffd76a', 220, .5); FX.burst(sp[0], sp[1], { n: 50, speed: 420, grav: 200, size: 9 }); o.m.visible = false; }
          else { combo = 0; S.toast('Verfehlt', '#b9c2e0'); } } }
        else { if (e.k === 'wraith') { o.m.position.x = e.x + Math.sin(T * e.a + e.ph) * 1.3; o.m.position.y = e.y + Math.sin(T * 1.7 + e.ph) * .3; o.m.rotation.y = Math.sin(T * 2 + e.ph) * .3; }
          const hit = Math.abs(z) < 1.1 && !e.done && inv <= 0 && (e.k === 'tower' ? Math.abs(px - e.x) < 1.35 && py < e.h + 1.2 : Math.hypot(px - o.m.position.x, py - o.m.position.y - .4) < 1.25);
          if (hit) { e.done = true; lives--; combo = 0; inv = 1.3; sfx.bad(); sfx.buzz(120); S.flash('#b3262b'); FX.shake(14); S.toast(e.k === 'tower' ? 'Turm gestreift!' : 'Dementor!', '#ff8a8a'); const sp = g3.screen(px, py, 0); FX.burst(sp[0], sp[1], { n: 70, color: '#e8e2d8', speed: 460, grav: 500, size: 9 }); } }
        o.pz = z; if (z > 12) { drop(scene, o.m); o.gone = true; }
      }
      objs = objs.filter(o => !o.gone); H.visible = inv <= 0 || Math.floor(S.t * 14) % 2 === 0;
      if (state === 'fly') score += v * dt * .5;
      S.hud('♥ '.repeat(lives) || '–', Math.round(score) + (combo > 1 ? '  ×' + combo : ''), fmt(dur - T)); S.progress(T / dur);
      if (lives <= 0) finish(S, score, 'Abgeworfen!', 'Der Hippogreif fliegt ohne dich weiter.'); else if (T >= dur) finish(S, score + lives * 150, 'Sanft gelandet!', 'Bonus für ' + lives + ' Leben.');
    }
    g3.render();
  });
};

/* ---------- 1. Walzer in 3D ---------- */
const walzer2d = G.walzer;
G.walzer = async S => {
  const g3 = make3D(S, { fov: 58, hemi: .75, sun: .5 }); if (!g3) return walzer2d(S);
  await intro(S, '<p>Drei Bahnen: Tippe links, in der Mitte oder rechts, wenn die Fußspur die goldene Linie erreicht.</p><p><b>McGonagall schaut:</b> dann nicht tippen! Bei „Achtung“ allein tanzt du weiter.</p><p class="muted">Drei Leben. Es wird schneller, später kommen Doppelschritte.</p>');
  const { scene, cam } = g3, rng = S.rng, beat = .4, dur = 60, L = 46, notes = [], mcg = [], LX = [-1.35, 0, 1.35], COL = ['#7fc4ff', '#ffd76a', '#ff8ad0'];
  cam.position.set(0, 4.7, 6.4); cam.lookAt(0, 0, -9);
  scene.add(mesh(new THREE.PlaneGeometry(4.3, L + 10), new THREE.MeshStandardMaterial({ color: 0x0a0e26, transparent: true, opacity: .74, roughness: .22, metalness: .5 }), [0, 0, -L / 2 + 4], null, [-1.5708, 0, 0]));
  const railM = new THREE.MeshBasicMaterial({ color: 0xf5c96a }), railM2 = new THREE.MeshBasicMaterial({ color: 0xf5c96a, transparent: true, opacity: .3 });
  for (const x of [-2.15, 2.15]) scene.add(mesh(new THREE.BoxGeometry(.06, .06, L + 10), railM, [x, .03, -L / 2 + 4])); for (const x of [-.675, .675]) scene.add(mesh(new THREE.BoxGeometry(.03, .02, L + 10), railM2, [x, .02, -L / 2 + 4]));
  const bar = mesh(new THREE.BoxGeometry(4.3, .06, .14), new THREE.MeshBasicMaterial({ color: 0xfff3c9 }), [0, .05, 0]); scene.add(bar);
  const pads = LX.map((x, i) => { const m = mesh(new THREE.TorusGeometry(.5, .05, 8, 32), new THREE.MeshBasicMaterial({ color: COL[i] }), [x, .06, 0], null, [-1.5708, 0, 0]); scene.add(m); return m; });
  const candles = []; { const wax = std(0xf4ead0, { emissive: 0x7a5a20, emissiveIntensity: .5, flatShading: false }), fl = new THREE.MeshBasicMaterial({ color: 0xffd060 });
    for (let i = 0; i < 18; i++) { const g = new THREE.Group(); g.add(mesh(new THREE.CylinderGeometry(.07, .07, .55, 8), wax), mesh(new THREE.ConeGeometry(.06, .2, 8), fl, [0, .38, 0])); g.position.set((i % 2 ? 1 : -1) * (2.7 + rng() * 2.4), 2.2 + rng() * 2.2, -1 - i * 2.4); g.userData.ph = rng() * 6; scene.add(g); candles.push(g); } }
  for (const x of [-4, 4]) { const p = new THREE.PointLight(0xffb860, 1.3, 26); p.position.set(x, 4, -5); scene.add(p); }
  for (let w = 8 + rng() * 3; w < dur - 5; w += 7 + rng() * 5) mcg.push({ a: w, b: w + 2, fake: rng() < .3 });
  let side = 0;
  for (let b = 5; b * beat < dur; b++) {
    const t = b * beat, pos = b % 3, inM = mcg.some(m => !m.fake && t > m.a - .25 && t < m.b + .25), p = pos === 0 ? 1 : (t < 12 ? .35 : t < 35 ? .6 : .82);
    if (rng() < p) { let l; if (pos === 0) { side = 2 - side; l = side; } else l = rng() * 3 | 0; notes.push({ t, l, decoy: inM, hit: false }); if (t > 30 && rng() < .16) notes.push({ t, l: (l + 1 + (rng() * 2 | 0)) % 3, decoy: inM, hit: false }); }
  }
  const soleG = new THREE.SphereGeometry(1, 12, 8), nm = ['#1f7dff', '#ffae00', '#ff2f9a'].map(c => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: .7, roughness: .4 })), grey = std(0x8c8c96, { flatShading: false });
  const mkNote = n => { const g = new THREE.Group(), m = n.decoy ? grey : nm[n.l]; for (const s of [-1, 1]) { g.add(mesh(soleG, m, [s * .2, 0, -.08], [.15, .06, .3]), mesh(soleG, m, [s * .2, 0, .32], [.12, .06, .13])); } scene.add(g); return g; };
  let score = 0, combo = 0, best = 0, lives = 3, lastBeat = -1, pulse = 0; const pad = [0, 0, 0];
  const lose = why => { lives--; combo = 0; sfx.bad(); sfx.buzz(); S.flash('#b3262b'); S.toast(why, '#ff8a8a'); };
  S.cv.addEventListener('pointerdown', ev => {
    if (!S.alive) return; const T = S.t, lane = Math.min(2, ptr(S, ev).x / S.W * 3 | 0); pad[lane] = 1;
    if (mcg.some(m => !m.fake && T > m.a && T < m.b)) return lose('Erwischt!');
    let n = null, bd = 9; for (const x of notes) { if (x.hit || x.decoy || x.l !== lane) continue; const d = Math.abs(x.t - T); if (d < bd) { bd = d; n = x; } }
    if (!n || bd > .15) return lose('Auf den Fuß getreten!');
    n.hit = true; if (n.m) { drop(scene, n.m); n.m = null; } combo++; best = Math.max(best, combo); const perf = bd < .06; score += (perf ? 100 : 50) * (1 + Math.floor(combo / 5) * .2);
    S.toast(perf ? 'Perfekt!' : 'Gut', perf ? '#ffe08a' : '#cfe3ff'); sfx.tone([587, 698, 784][lane], .09, 'triangle', .1);
    const sp = g3.screen(LX[lane], .1, 0); FX.burst(sp[0], sp[1], { n: perf ? 36 : 14, color: COL[lane], speed: perf ? 400 : 220, grav: 380, dir: -1.57, spread: 2.6, size: 8 }); if (perf) FX.ring(sp[0], sp[1], COL[lane], 110, .45);
    if (combo % 10 === 0) { FX.ring(S.W / 2, sp[1], '#ffffff', S.W * .7, .7); S.toast('Kombo ×' + combo, '#fff'); }
  });
  S.loop(dt => {
    const { c, W, H } = S, T = S.t, tr = 1.75 - .55 * clamp(T / dur, 0, 1); pulse = Math.max(0, pulse - dt * 3);
    const b = Math.floor(T / beat); if (b !== lastBeat) { lastBeat = b; if (b % 3 === 0) { sfx.tone(110, .3, 'sine', .16); pulse = 1; } else sfx.tone(330, .12, 'sine', .05); }
    for (const n of notes) {
      if (n.hit) continue; const z = -(n.t - T) / tr * L;
      if (!n.decoy && !n.missed && n.t < T - .15) { n.missed = true; combo = 0; }
      if (z < -L || z > 1.6) { if (n.m && z > 1.6) { drop(scene, n.m); n.m = null; n.hit = true; } continue; }
      if (!n.m) n.m = mkNote(n); n.m.position.set(LX[n.l], .14 + Math.max(0, -z) * .004, z); n.m.rotation.y = Math.sin(T * 3 + n.t) * .12;
    }
    bar.scale.y = 1 + pulse * 3; pads.forEach((p, i) => { pad[i] = Math.max(0, pad[i] - dt * 5); p.scale.setScalar(1 + pad[i] * .35 + pulse * .06); });
    for (const g of candles) { g.position.y += Math.sin(T * 1.4 + g.userData.ph) * .003; g.children[1].scale.y = 1 + Math.sin(T * 17 + g.userData.ph) * .25; }
    c.clearRect(0, 0, W, H); const m = mcg.find(m => T > m.a - .7 && T < (m.fake ? m.a : m.b));
    if (m) { const act = !m.fake && T > m.a; c.fillStyle = act ? 'rgba(150,20,30,.3)' : 'rgba(150,120,20,.14)'; c.fillRect(0, 0, W, H);
      if (!m.fake || T < m.a) { const sl = m.fake ? clamp((T - (m.a - .7)) / .4, 0, .45) : 1 - Math.pow(1 - clamp((T - (m.a - .7)) / .4, 0, 1), 3), ph = Math.min(200, H * .27); spr(c, 'mcg', W - ph * .42 * sl + ph * .6 * (1 - sl), H * .13 + ph * .5, ph, { rot: (1 - sl) * .35 }); }
      c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = '700 22px Cinzel,Georgia,serif'; c.shadowColor = '#000'; c.shadowBlur = 10; c.fillText(act ? 'McGonagall schaut!' : 'Achtung …', W * .38, H * .2); if (act) c.fillText('Nicht tippen!', W * .38, H * .2 + 30); c.shadowBlur = 0; }
    S.hud('♥ '.repeat(lives) || '–', Math.round(score) + (combo > 4 ? '  ×' + combo : ''), fmt(dur - T)); S.progress(T / dur); g3.render();
    if (lives <= 0) finish(S, score, 'Von der Tanzfläche gezogen', 'Längste Serie: ' + best); else if (T >= dur) finish(S, score, 'Ballkönigswürdig!', 'Längste Serie: ' + best);
  });
};

/* ---------- 2. Schneeballschlacht in 3D ---------- */
const schnee2d = G.schnee;
G.schnee = async S => {
  const g3 = make3D(S, { fov: 58, hemi: .7, sun: .8, sunCol: 0xdfe8ff }); if (!g3) return schnee2d(S);
  await intro(S, '<p>Ziehe nach oben und lass los. Länge und Richtung des Wischers bestimmen den Wurf, der goldene Kreis zeigt die Landung ohne Wind.</p><p>Ziele: Quirrell, Malfoy, Crabbe &amp; Goyle, Dementoren. <b>Nicht treffen:</b> Hedwig und Hagrid.</p><p class="muted">60 Sekunden. Kisten blocken Würfe, der Wind dreht alle 10 Sekunden, Fehlwürfe kosten 5 Punkte.</p>');
  const { scene, cam } = g3, rng = S.rng, dur = 60, GR = 12; cam.position.set(0, 1.75, 5); cam.lookAt(0, 1.25, -9);
  const TT = [{ k: 'quirrell', n: 'Quirrell', p: 50, w: 3, h: 1.8 }, { k: 'malfoy', n: 'Malfoy', p: 30, w: 4, h: 1.6 }, { k: 'crabbe', n: 'Crabbe & Goyle', p: 20, w: 2.5, h: 1.6 }, { k: 'dementor', n: 'Dementor', p: 40, w: 3, h: 2.1, fy: .35 }, { k: 'hedwig', n: 'Hedwig', p: -40, w: 2.6, h: .8, fy: 2.3 }, { k: 'hagrid', n: 'Hagrid', p: -50, w: 2, h: 2.7 }];
  const tw = TT.reduce((a, t) => a + t.w, 0), RZ = [-13, -9, -5.5], hw = z => Math.tan(29 * Math.PI / 180) * (S.W / S.H) * (5 - z) + 1.2;
  const plan = []; for (let t = .5; t < dur; t += .5 + rng() * .55) { let r = rng() * tw, k = 0; while ((r -= TT[k].w) > 0) k++; plan.push({ t, k, row: rng() * 3 | 0, dir: rng() < .5 ? -1 : 1, v: 1.3 + rng() * 2.2, ph: rng() * 6 }); }
  const winds = []; for (let i = 0; i < 7; i++) winds.push([-90, -55, -25, 0, 25, 55, 90][rng() * 7 | 0]);
  const wood = std(0x4e3520), snow = std(0xf4f8ff), boxes = [[-1.7, -7.4, 1.1], [1.9, -10.8, 1.2], [.3, -3.6, .8]];
  for (const b of boxes) { scene.add(mesh(new THREE.BoxGeometry(b[2] * 1.04, .09, b[2] * 1.04), std(0x2e1f12), [b[0], b[2] * .5, b[1]], null, [0, .3, 0]), mesh(new THREE.BoxGeometry(b[2] * 1.04, .09, b[2] * 1.04), std(0x2e1f12), [b[0], b[2] * .12, b[1]], null, [0, .3, 0]), mesh(new THREE.BoxGeometry(b[2], b[2], b[2]), wood, [b[0], b[2] / 2, b[1]], null, [0, .3, 0]), mesh(new THREE.BoxGeometry(b[2] * 1.08, .16, b[2] * 1.08), snow, [b[0], b[2] + .06, b[1]], null, [0, .3, 0])); }
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const z = -3 - i * 5, x = s * (2.6 + i * 1.3); scene.add(mesh(new THREE.CylinderGeometry(.05, .07, 2.6, 6), std(0x20242e), [x, 1.3, z]), mesh(new THREE.BoxGeometry(.28, .36, .28), new THREE.MeshBasicMaterial({ color: 0xffc860 }), [x, 2.7, z]), mesh(new THREE.IcosahedronGeometry(.7, 1), snow, [x + s * .9, .1, z + 1], [1.4, .5, 1])); const p = new THREE.PointLight(0xffb860, .7, 7); p.position.set(x, 2.7, z); scene.add(p); }
  const marker = mesh(new THREE.TorusGeometry(.45, .05, 6, 28), new THREE.MeshBasicMaterial({ color: 0xffd76a }), [0, .04, 0], null, [-1.5708, 0, 0]); marker.visible = false; scene.add(marker);
  const ballG = new THREE.IcosahedronGeometry(.13, 2), ballM = std(0xffffff, { emissive: 0x9fb8e8, emissiveIntensity: .35 }), ready = mesh(ballG, ballM, [0, .95, 2.2]); scene.add(ready);
  let pi = 0, targets = [], balls = [], score = 0, combo = 0, cool = 0, st = null;
  const throwOf = (dx, dy) => { const len = Math.hypot(dx, dy), yaw = clamp(dx / Math.max(40, -dy), -1, 1) * .5, p = clamp(len / (S.H * .42), .3, 1), sp = 14 + 12 * p; return { vx: Math.sin(yaw) * sp, vy: 2.2 + 2.2 * p, vz: -Math.cos(yaw) * sp }; };
  const land = v => { const t = (v.vy + Math.sqrt(v.vy * v.vy + 2 * GR * 1)) / GR; return [v.vx * t, 2.2 + v.vz * t]; };
  S.cv.addEventListener('pointerdown', ev => { st = ptr(S, ev); });
  S.cv.addEventListener('pointermove', ev => { if (!st) return; const p = ptr(S, ev), dx = p.x - st.x, dy = p.y - st.y; if (dy < -20) { const l = land(throwOf(dx, dy)); marker.position.set(l[0], .04, l[1]); marker.visible = true; } else marker.visible = false; });
  S.cv.addEventListener('pointerup', ev => {
    if (!st || !S.alive) return; const p = ptr(S, ev), dx = p.x - st.x, dy = p.y - st.y; st = null; marker.visible = false;
    if (dy > -25 || Math.hypot(dx, dy) < 30 || cool > 0) return; cool = .45; const v = throwOf(dx, dy), m = mesh(ballG, ballM, [0, 1, 2.2]); scene.add(m); balls.push({ m, x: 0, y: 1, z: 2.2, ...v }); sfx.tone(420, .08, 'sine', .06);
  });
  S.cleanup.push(() => { FX.wind = 0; });
  const poof = (b, col, n) => { const sp = g3.screen(b.x, Math.max(.1, b.y), b.z), k = clamp(6 / (5 - b.z), .35, 1.4); FX.burst(sp[0], sp[1], { n: n, color: col, speed: 300 * k, grav: 620, size: 9 * k, life: .8 }); return sp; };
  S.loop(dt => {
    const { c, W, H } = S, T = S.t, wind = winds[Math.min(6, T / 10 | 0)]; cool -= dt; FX.wind = wind; S.progress(T / dur); ready.visible = cool <= 0; ready.rotation.y += dt;
    while (pi < plan.length && plan[pi].t <= T) { const p = plan[pi++], tt = TT[p.k], z = RZ[p.row], m = billboard(tt.k, tt.h); const sh = mesh(new THREE.CircleGeometry(tt.h * .28, 16), new THREE.MeshBasicMaterial({ color: 0x0a1230, transparent: true, opacity: .25 }), null, null, [-1.5708, 0, 0]); scene.add(m, sh);
      if ((tt.k === 'quirrell' ? p.dir < 0 : p.dir > 0 && tt.k !== 'hagrid' && tt.k !== 'crabbe')) m.scale.x = -1; targets.push({ ...tt, m, sh, z, dir: p.dir, ph: p.ph, x: -p.dir * hw(z), vx: p.dir * p.v * (1 + T / 90), hit: 0, bw: m.userData.w }); }
    for (const t of targets) { if (t.hit) { t.hit += dt; t.m.rotation.x = -t.hit * 3; t.m.material.opacity = 1 - t.hit * 2; t.m.position.y -= dt * 1.5; continue; } t.x += t.vx * dt; t.by = (t.fy || 0) + (t.fy ? Math.sin(T * 3 + t.ph) * .12 : Math.abs(Math.sin(T * 7 + t.ph)) * .04); t.m.position.set(t.x, t.by + t.h / 2, t.z); t.sh.position.set(t.x, .03, t.z); }
    targets = targets.filter(t => { const keep = Math.abs(t.x) < hw(t.z) + .5 && t.hit < .5; if (!keep) { drop(scene, t.m); drop(scene, t.sh); } return keep; });
    for (const b of balls) {
      const pz = b.z; b.vx += wind * .075 * dt; b.vy -= GR * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.m.position.set(b.x, b.y, b.z); b.m.rotation.x -= dt * 9;
      if (Math.random() < .6) { const sp = g3.screen(b.x, b.y, b.z); FX.burst(sp[0], sp[1], { n: 1, color: '#cfe6ff', speed: 20, life: .35, size: 9 * clamp(6 / (5 - b.z), .3, 1.2), grav: 40 }); }
      for (const o of boxes) if (Math.abs(b.x - o[0]) < o[2] * .6 && Math.abs(b.z - o[1]) < o[2] * .6 + .25 && b.y < o[2] + .2) { b.dead = true; combo = 0; poof(b, '#e8eeff', 14); sfx.tone(180, .08, 'square', .05); }
      if (!b.dead) for (const t of targets) { if (t.hit || !(pz > t.z && b.z <= t.z)) continue;
        if (Math.abs(b.x - t.x) < t.bw * .4 + .1 && b.y > t.by + .05 && b.y < t.by + t.h * .97) { t.hit = .001; b.dead = true; const sp = poof(b, '#ffffff', 40); FX.ring(sp[0], sp[1], t.p > 0 ? '#ffffff' : '#ff5a4a', 110, .45);
          if (t.p > 0) { combo++; const pts = t.p + (combo - 1) * 5; score += pts; S.toast('+' + pts + (combo > 2 ? '  Serie ×' + combo : ''), '#bff5c8'); sfx.ok(); } else { combo = 0; score += t.p; S.toast(t.n + '! ' + t.p, '#ff8a8a'); sfx.bad(); sfx.buzz(); S.flash('#b3262b'); } break; } }
      if (!b.dead && (b.y < .05 || b.z < -22)) { b.dead = true; combo = 0; score -= 5; poof(b, '#dfeaff', 10); }
      if (b.dead) drop(scene, b.m);
    }
    balls = balls.filter(b => !b.dead);
    c.clearRect(0, 0, W, H); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = 'rgba(10,15,38,.6)'; c.strokeStyle = 'rgba(255,255,255,.2)'; c.lineWidth = 1; const bx = W - 124, by = H * .93 - 18;
    c.beginPath(); c.roundRect ? c.roundRect(bx, by, 112, 36, 18) : c.rect(bx, by, 112, 36); c.fill(); c.stroke(); c.font = '700 14px system-ui,sans-serif'; c.fillStyle = '#ffe9b0'; c.fillText('Wind ' + (wind === 0 ? '·' : (wind < 0 ? '←' : '→').repeat(Math.abs(wind) > 70 ? 3 : Math.abs(wind) > 40 ? 2 : 1)), bx + 56, by + 19);
    S.hud('❄ ' + Math.round(score), combo > 1 ? 'Serie ×' + combo : '', fmt(dur - T)); g3.render();
    if (T >= dur) finish(S, score, score > 0 ? 'Schneeballkönig!' : 'Nachsitzen bei Filch');
  });
};

/* ---------- 3. Weihnachtspost in 3D ---------- */
const post2d = G.post;
G.post = async S => {
  const g3 = make3D(S, { pixel: true, fov: 36, hemi: 1.05, sun: 1.1 }); if (!g3) return post2d(S);
  g3.sun.position.set(-300, 500, 700);
  await intro(S, '<p>Wische jede Sendung in die Ecke ihres Hauses. Farbe und Wappentier zeigen, wohin.</p><p><b>Heuler:</b> fünfmal schnell antippen, sonst ist Schluss.</p><p class="muted">Drei Fehler beenden die Runde. Es wird schneller, und alle 20 Sekunden wechseln die Häuser die Ecken.</p>');
  const { scene } = g3, rng = S.rng, dur = 90, cor = { g: [0, 0], s: [1, 0], h: [0, 1], r: [1, 1] }, swaps = [20, 40, 60, 78];
  const goldM = new THREE.MeshStandardMaterial({ color: 0xf5c96a, metalness: .7, roughness: .3 }), badge = k => new THREE.MeshBasicMaterial({ map: tex('badge_' + k), transparent: true });
  const mkItem = (k, kind) => { const g = new THREE.Group(), col = new THREE.Color(HOUSES[k].c), hm = new THREE.MeshStandardMaterial({ color: col, roughness: .55, metalness: kind === 1 ? .6 : .05 });
    if (kind === 0) { g.add(mesh(new THREE.BoxGeometry(124, 92, 124), hm), mesh(new THREE.BoxGeometry(128, 96, 22), goldM), mesh(new THREE.BoxGeometry(22, 96, 128), goldM)); for (const s of [-1, 1]) g.add(mesh(new THREE.TorusGeometry(17, 5, 8, 16), goldM, [s * 15, 56, 0], null, [0, 0, s * .5])); g.add(mesh(new THREE.CircleGeometry(30, 24), badge(k), [34, 2, 62.6]), mesh(new THREE.CircleGeometry(26, 24), badge(k), [-36, 48.6, 34], null, [-1.5708, 0, 0])); }
    else if (kind === 1) { g.add(mesh(new THREE.SphereGeometry(64, 28, 20), hm), mesh(new THREE.CylinderGeometry(15, 17, 20, 12), goldM, [0, 68, 0]), mesh(new THREE.TorusGeometry(10, 2.5, 6, 16), goldM, [0, 86, 0]), mesh(new THREE.TorusGeometry(64.5, 3, 6, 40), goldM, null, null, [1.5708, 0, 0]), mesh(new THREE.CircleGeometry(32, 24), badge(k), [0, 0, 64.6])); }
    else { g.add(mesh(new THREE.CylinderGeometry(34, 34, 170, 20), new THREE.MeshStandardMaterial({ color: 0xe9dcb8, roughness: .9 }), null, null, [0, 0, 1.5708])); for (const s of [-1, 1]) g.add(mesh(new THREE.CylinderGeometry(40, 40, 10, 20), std(0x6a4a2c), [s * 88, 0, 0], null, [0, 0, 1.5708])); g.add(mesh(new THREE.CylinderGeometry(36.5, 36.5, 30, 20, 1, true), hm, null, null, [0, 0, 1.5708]), mesh(new THREE.CircleGeometry(28, 24), badge(k), [0, 0, 37.5])); }
    scene.add(g); return g; };
  const mkHowler = () => { const g = new THREE.Group(), red = new THREE.MeshStandardMaterial({ color: 0xc81d25, emissive: 0xff2a1a, emissiveIntensity: .2, roughness: .6 }); g.add(mesh(new THREE.BoxGeometry(176, 118, 12), red));
    const sh = new THREE.Shape(); sh.moveTo(-88, 59); sh.lineTo(88, 59); sh.lineTo(0, -8); sh.closePath(); const flap = mesh(new THREE.ExtrudeGeometry(sh, { depth: 4, bevelEnabled: false }), new THREE.MeshStandardMaterial({ color: 0x9c121a, roughness: .6 }), [0, 0, 6]); g.add(flap);
    const mo = new THREE.Shape(); mo.moveTo(-50, -18); for (let i = 0; i <= 8; i++) mo.lineTo(-50 + i * 12.5, i % 2 ? -8 : -24); for (let i = 8; i >= 0; i--) mo.lineTo(-50 + i * 12.5, i % 2 ? -46 : -34); mo.closePath(); const mouth = mesh(new THREE.ShapeGeometry(mo), new THREE.MeshBasicMaterial({ color: 0x1a0204 }), [0, 0, 7]); mouth.visible = false; g.add(mouth);
    g.add(mesh(new THREE.CylinderGeometry(15, 15, 6, 16), goldM, [0, 2, 11], null, [1.5708, 0, 0])); g.userData = { red, flap, mouth }; scene.add(g); return g; };
  let score = 0, errs = 0, item = null, drag = null, count = 0, over = false, owl = 0, gone = [], si = 0, swapT = -9;
  const cpos = k => [cor[k][0] ? S.W : 0, cor[k][1] ? S.H : S.H * .09];
  const next = () => { const lvl = Math.floor(S.t / 10), howl = count > 3 && rng() < .17; count++; owl = .9;
    item = howl ? { howl: true, taps: 0, life: 2.1, x: 0, y: 0, age: 0, m: mkHowler() } : { house: 'gshr'[rng() * 4 | 0], life: Math.max(.85, 2.7 * Math.pow(.88, lvl)), x: 0, y: 0, age: 0 }; if (!item.howl) item.m = mkItem(item.house, rng() * 3 | 0); item.max = item.life; };
  const err = why => { errs++; sfx.bad(); sfx.buzz(); S.flash('#b3262b'); S.toast(why, '#ff8a8a'); };
  const send = (m, x, y, tx, ty) => gone.push({ m, x, y, tx, ty, t: 0 });
  S.cv.addEventListener('pointerdown', ev => {
    if (!item || !S.alive) return; const p = ptr(S, ev);
    if (item.howl) { item.taps++; sfx.tone(300 + item.taps * 90, .07, 'square', .07); FX.burst(S.W / 2, S.H * .52, { n: 18, color: '#ff7a4a', speed: 260, grav: 300 }); if (item.taps >= 5) { FX.ring(S.W / 2, S.H * .52, '#ffd76a', 200, .6); score += 40; S.toast('Entschärft! +40', '#bff5c8'); send(item.m, S.W / 2, S.H * .52, S.W / 2, -200); next(); } return; }
    drag = { sx: p.x, sy: p.y };
  });
  S.cv.addEventListener('pointermove', ev => { if (drag && item && !item.howl) { const p = ptr(S, ev); item.x = p.x - drag.sx; item.y = p.y - drag.sy; } });
  S.cv.addEventListener('pointerup', () => {
    if (!drag || !item || item.howl) { drag = null; return; } drag = null;
    if (Math.hypot(item.x, item.y) < 55) { item.x = item.y = 0; return; }
    const pick = Object.keys(cor).find(k => cor[k][0] === (item.x > 0 ? 1 : 0) && cor[k][1] === (item.y > 0 ? 1 : 0)), cp = cpos(pick);
    send(item.m, S.W / 2 + item.x, S.H * .52 + item.y, cp[0], cp[1]);
    if (pick === item.house) { const gx = cp[0] ? S.W - 50 : 50, gy = cor[pick][1] ? S.H - 50 : S.H * .09 + 50; FX.burst(gx, gy, { n: 44, color: HOUSES[pick].c2, speed: 380, grav: 300, size: 9 }); FX.ring(gx, gy, HOUSES[pick].c2, 170, .55); const pts = 10 * (Math.floor(S.t / 10) + 1); score += pts; S.toast('+' + pts, '#bff5c8'); sfx.ok(); } else err('Falsches Haus!');
    next();
  });
  next();
  S.loop(dt => {
    const { c, W, H } = S, T = S.t, cx = W / 2, cy = H * .52, R = Math.min(W, H) * .3, sz = Math.min(W, H) * .36, k3 = sz / 190; owl = Math.max(0, owl - dt); S.progress(T / dur);
    if (si < swaps.length && T > swaps[si] - 1.5 && swapT < swaps[si] - 2) { swapT = T; S.toast('Die Häuser wechseln!', '#ffe08a'); sfx.tone(240, .3, 'sawtooth', .07); }
    if (si < swaps.length && T > swaps[si]) { si++; const ks = Object.keys(cor), ps = ks.map(k => cor[k]), sh = 1 + (rng() * 3 | 0); ks.forEach((k, i) => { cor[k] = ps[(i + sh) % 4]; }); FX.ring(cx, cy, '#ffffff', Math.max(W, H), .7); S.flash('#f5c96a'); }
    if (item) { item.life -= dt; item.age += dt; if (item.life <= 0) { if (item.howl) over = true; else { err('Zu langsam!'); send(item.m, cx + item.x, cy + item.y, cx, H + 200); next(); } } }
    c.clearRect(0, 0, W, H); c.textAlign = 'center'; c.textBaseline = 'middle'; const blink = T - swapT < 1.5 && Math.floor(T * 8) % 2;
    for (const k in cor) { const h = HOUSES[k], cp = cpos(k), x = cp[0], y = cp[1], g = c.createRadialGradient(x, y, R * .2, x, y, R);
      g.addColorStop(0, h.c); g.addColorStop(.82, h.c); g.addColorStop(1, 'rgba(0,0,0,0)'); c.globalAlpha = blink ? .45 : 1; c.fillStyle = g; c.beginPath(); c.arc(x, y, R, 0, 7); c.fill();
      c.strokeStyle = 'rgba(246,223,164,.85)'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, R * .86, 0, 7); c.stroke();
      const tx = x + (cor[k][0] ? -1 : 1) * R * .4, ty = y + (cor[k][1] ? -1 : 1) * R * .4; spr(c, 'badge_' + k, tx, ty - 6, R * .46); c.font = '700 12px system-ui,sans-serif'; c.fillStyle = '#fff'; c.shadowColor = '#000'; c.shadowBlur = 4; c.fillText(h.n, tx, ty + R * .3); c.shadowBlur = 0; c.globalAlpha = 1; }
    gone = gone.filter(g => { g.t += dt * 3; const u = Math.min(1, g.t); g3.set(g.m, g.x + (g.tx - g.x) * u, g.y + (g.ty - g.y) * u, 0); g.m.scale.setScalar(k3 * (1 - u * .75)); g.m.rotation.x += dt * 9; g.m.rotation.z += dt * 6; if (u >= 1) { drop(scene, g.m); return false; } return true; });
    if (owl > 0) { const u = 1 - owl / .9; spr(c, 'owl', -60 + (W + 120) * u, H * .2 + Math.sin(u * 3.14) * H * .16, 90); }
    if (item) {
      const pop = Math.min(1, item.age * 5), x = cx + item.x + (item.howl ? Math.sin(T * 60) * (4 + item.taps * 2) : 0), y = cy + item.y;
      c.strokeStyle = 'rgba(10,15,38,.5)'; c.lineWidth = 8; c.beginPath(); c.arc(x, y, sz * .66, 0, 7); c.stroke();
      c.strokeStyle = item.life / item.max < .3 ? '#ff6b5e' : '#f6dfa4'; c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); c.arc(x, y, sz * .66, -Math.PI / 2, -Math.PI / 2 + 6.283 * clamp(item.life / item.max, 0, 1)); c.stroke();
      g3.set(item.m, x, y, 0);
      if (item.howl) { const mad = item.taps > 0 || item.life < 1.2; item.m.userData.mouth.visible = mad; item.m.userData.flap.rotation.x = mad ? -1.9 : 0; item.m.userData.red.emissiveIntensity = mad ? .6 + Math.sin(T * 30) * .4 : .2; item.m.scale.setScalar(k3 * pop * (mad ? 1.1 + Math.sin(T * 40) * .06 : .95)); item.m.rotation.set(-.25, Math.sin(T * 3) * .5, Math.sin(T * 50) * (mad ? .08 : .02));
        if (Math.random() < .5) FX.burst(cx, cy - 20, { n: 1, color: item.life < 1 ? '#ff5a3a' : '#c9a0a0', speed: 50, dir: -1.57, spread: 1.2, grav: -80, life: .9, size: 14 });
        c.font = '700 20px Cinzel,Georgia,serif'; c.fillStyle = '#fff'; c.shadowColor = '#000'; c.shadowBlur = 8; c.fillText('Heuler! ' + item.taps + '/5', x, y + sz * .86); c.shadowBlur = 0; }
      else { item.m.scale.setScalar(k3 * pop); item.m.rotation.set(.42 + item.y * .003, .65 + Math.sin(T * 1.6) * .3 + item.x * .004, Math.sin(T * 2.1) * .06); }
    }
    S.hud('⏳ ' + score, 'Fehler ' + errs + '/3', 'Tempo ' + (Math.floor(T / 10) + 1)); g3.render();
    if (over) { FX.burst(cx, cy, { n: 160, color: '#ff5a3a', speed: 620, grav: 300, size: 12, life: 1.1 }); FX.ring(cx, cy, '#ff7a4a', Math.max(W, H), .8); FX.shake(16); S.flash('#ff2a2a'); finish(S, score, 'Der Heuler ist explodiert!', 'Mrs. Weasley ist nicht erfreut.'); }
    else if (errs >= 3) finish(S, score, 'Drei Irrläufer', 'Die Eulen streiken.'); else if (T >= dur) finish(S, score, 'Post zugestellt!');
  });
};

/* ---------- 4. Zaubertrank mit 3D-Kessel ---------- */
function cauldron3D(host) {
  if (!HAS3D) return null; let r; try { r = new THREE.WebGLRenderer({ alpha: true, antialias: true }); } catch (e) { return null; }
  const cv = r.domElement; cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none'; host.append(cv); r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); r.setSize(host.clientWidth, host.clientWidth, false); r.outputEncoding = THREE.sRGBEncoding;
  const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(38, 1, .1, 60); cam.position.set(0, 4.9, 5.6); cam.lookAt(0, .25, 0);
  sc.add(new THREE.HemisphereLight(0xbfd0ff, 0x2a2030, .8)); const d = new THREE.DirectionalLight(0xfff0d0, .9); d.position.set(-3, 6, 4); sc.add(d);
  sc.environment = envFor(r);
  if (MODELS.cauldron) sc.add(MODELS.cauldron.clone(true)); else {
    const iron = new THREE.MeshStandardMaterial({ color: 0x3a3d48, metalness: .75, roughness: .4, side: THREE.DoubleSide });
    sc.add(mesh(new THREE.LatheGeometry([[0, -1], [.9, -.95], [1.38, -.4], [1.48, .2], [1.22, .75], [1.32, .92]].map(p => new THREE.Vector2(p[0], p[1])), 28), iron), mesh(new THREE.TorusGeometry(1.32, .09, 10, 36), iron, [0, .92, 0], null, [1.5708, 0, 0]));
    for (let i = 0; i < 3; i++) sc.add(mesh(new THREE.ConeGeometry(.16, .5, 8), iron, [Math.cos(i * 2.094) * .8, -1.15, Math.sin(i * 2.094) * .8], null, [3.1416, 0, 0]));
  }
  const liq = mesh(new THREE.CircleGeometry(1.14, 36), new THREE.MeshStandardMaterial({ color: 0xffd76a, emissive: 0xffb020, emissiveIntensity: .65, roughness: .3 }), [0, .74, 0], null, [-1.5708, 0, 0]); sc.add(liq);
  const glow = new THREE.PointLight(0xffc040, 1.6, 9); glow.position.set(0, 1.6, 0); sc.add(glow);
  const bub = []; for (let i = 0; i < 12; i++) { const b = mesh(new THREE.SphereGeometry(.09, 10, 8), liq.material, [(Math.random() - .5) * 1.8, .76, (Math.random() - .5) * 1.8]); b.userData.ph = Math.random() * 6; sc.add(b); bub.push(b); }
  const piv = new THREE.Group(); piv.position.y = .74; piv.add(mesh(new THREE.CylinderGeometry(.05, .06, 2.6, 8), std(0x7a5632, { flatShading: false }), [.78, .95, 0], null, [0, 0, -.42])); sc.add(piv);
  const st = { angle: null, good: false, hot: false, alive: true }, cg = new THREE.Color(0xffb020), cb = new THREE.Color(0x8a7a5a), ch = new THREE.Color(0xff3a1a);
  (function loop(n) { if (!st.alive) return; requestAnimationFrame(loop); const t = n / 1000, tc = st.hot ? ch : st.good ? cg : cb; liq.material.emissive.lerp(tc, .12); glow.color.copy(liq.material.emissive); glow.intensity = st.good ? 2 : 1.1;
    if (st.angle != null) { const df = -st.angle - piv.rotation.y; piv.rotation.y += Math.atan2(Math.sin(df), Math.cos(df)) * .35; }
    for (const b of bub) { const u = (t * (st.hot ? 2.6 : 1.1) + b.userData.ph) % 1; b.scale.setScalar(.3 + u * 1.5); b.position.y = .76 + u * .12; b.visible = u < .9; } r.render(sc, cam); })(performance.now());
  return { st, dispose() { st.alive = false; sc.traverse(m => { if (m.geometry) m.geometry.dispose(); }); r.dispose(); try { r.forceContextLoss(); } catch (e) {} cv.remove(); } };
}
G.trank = async S => {
  S.cv.style.display = 'none';
  await intro(S, '<p>Drei Kessel mit 5, 6 und 7 Zutaten.</p><p>1. Reihenfolge merken und antippen. Die Zutaten mischen sich nach jedem Griff neu.<br>2. Im grünen Tempo rühren und auf Zuruf die Richtung wechseln.<br>3. Abwechselnd kühlen.</p><p class="muted">Eine falsche Zutat oder zu wildes Rühren lässt den Kessel explodieren.</p>');
  init3D();
  const ING = [['zimt', 'Zimt'], ['eis', 'Eiskristall'], ['haar', 'Einhornhaar'], ['ingwer', 'Ingwer'], ['anis', 'Sternanis'], ['mistel', 'Mistel'], ['honig', 'Honig'], ['orange', 'Orange']];
  const box = el('div', 'potion'); S.el.append(box); let total = 0, c3 = null; S.cleanup.push(() => { if (c3) c3.dispose(); });
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0;[a[i], a[j]] = [a[j], a[i]]; } return a; };
  for (let r = 0; r < 3 && S.alive; r++) {
    S.hud('Kessel ' + (r + 1) + '/3', '⚗ ' + total, ''); S.progress(r / 3);
    const n = 5 + r, seq = []; while (seq.length < n) { const k = Math.random() * 8 | 0; if (seq[seq.length - 1] !== k) seq.push(k); } let pts = 0, boom = '';
    box.innerHTML = '<h2>Merke dir die Reihenfolge</h2><div class="showing"></div><div class="nm"></div>'; await sleep(600);
    for (let i = 0; i < seq.length && S.alive; i++) { $('.showing', box).innerHTML = pic(ING[seq[i]][0]); $('.nm', box).textContent = ING[seq[i]][1]; sfx.tone(440 + i * 50, .12, 'triangle', .08); await sleep(620); $('.showing', box).innerHTML = ''; await sleep(120); }
    if (!S.alive) return;
    const okSeq = await new Promise(res => { let k = 0; S.cleanup.push(() => res(false)); const draw = () => { box.innerHTML = `<h2>Jetzt du</h2><div class="dots">${'●'.repeat(k) + '○'.repeat(seq.length - k)}</div><div class="ings">${shuffle([0, 1, 2, 3, 4, 5, 6, 7]).map(i => `<button data-i="${i}">${pic(ING[i][0])}<small>${ING[i][1]}</small></button>`).join('')}</div>`;
      box.querySelectorAll('button').forEach(b => b.onclick = () => { if (+b.dataset.i !== seq[k]) return res(false); const rr = b.getBoundingClientRect(); FX.burst(rr.left + rr.width / 2, rr.top + rr.height / 2, { n: 22, color: '#7dffb4', speed: 240, grav: 260 }); sfx.tone(500 + k * 60, .08, 'triangle', .08); k++; if (k === seq.length) res(true); else draw(); }); }; draw(); });
    if (!S.alive) return;
    if (!okSeq) boom = 'Falsche Zutat!';
    else {
      pts += 300;
      box.innerHTML = '<h2>Rühren – Tempo halten!</h2><div class="nm dir"></div><div class="stir"></div><div class="tempo"><div class="zone" style="left:40%;width:20%"></div><div class="mark"></div></div><div class="dots"></div>';
      const ring = $('.stir', box), mark = $('.mark', box), dirEl = $('.dir', box); c3 = cauldron3D(ring); if (!c3) ring.innerHTML = pic('cauldron', 'cauldron');
      let last = null, hist = [], inBand = 0, over = 0, speed = 0, sgn = 0, need = Math.random() < .5 ? 1 : -1, flipped = false; const T0 = performance.now(), LEN = 8000, flipAt = 3200 + Math.random() * 1600;
      const mv = ev => { const b = ring.getBoundingClientRect(), a = Math.atan2(ev.clientY - (b.top + b.height / 2), ev.clientX - (b.left + b.width / 2)); if (last != null) { let d = a - last; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; hist.push([performance.now(), d]); } last = a; };
      ring.addEventListener('pointermove', mv); ring.addEventListener('pointerdown', ev => { last = null; mv(ev); });
      let prev = T0; const showDir = () => { dirEl.textContent = need > 0 ? 'im Uhrzeigersinn ↻' : 'gegen den Uhrzeigersinn ↺'; }; showDir();
      while (S.alive && performance.now() - T0 < LEN && over < 1) {
        await sleep(50); const nn = performance.now(), dt = (nn - prev) / 1000; prev = nn; hist = hist.filter(h => nn - h[0] < 400);
        if (!flipped && nn - T0 > flipAt) { flipped = true; need = -need; showDir(); S.toast('Richtung wechseln!', '#ffe08a'); sfx.tone(700, .15, 'square', .08); FX.shake(4); }
        const sum = hist.reduce((a, h) => a + h[1], 0); speed = Math.abs(sum) / (2 * Math.PI) / .4; sgn = Math.sign(sum);
        const good = speed >= .8 && speed <= 1.2 && sgn === need; if (good) inBand += dt; if (speed > 1.5) over += dt;
        if (c3) { c3.st.angle = last; c3.st.good = good; c3.st.hot = speed > 1.5; }
        const rb = ring.getBoundingClientRect(), rx = rb.left + rb.width / 2, ry = rb.top + rb.height / 2;
        if (last != null && speed > .15) FX.burst(rx + Math.cos(last) * rb.width * .46, ry + Math.sin(last) * rb.width * .46, { n: 3, color: good ? '#ffd76a' : speed > 1.5 ? '#ff5a4a' : '#9fb4d8', speed: 40, life: .9, size: 9, tx: rx, ty: ry, pull: 5, drag: 1.5 });
        if (Math.random() < .5) FX.burst(rx + (Math.random() - .5) * rb.width * .3, ry - rb.width * .12, { n: 1, color: good ? '#ffe9a0' : '#c8d0e8', speed: 30, dir: -1.57, spread: .8, grav: -120, life: 1, size: 10 });
        mark.style.left = clamp(speed / 2 * 100, 0, 100) + '%'; $('.dots', box).textContent = fmt((LEN - (nn - T0)) / 1000);
      }
      if (c3) { c3.dispose(); c3 = null; } if (!S.alive) return;
      const acc = inBand / (LEN / 1000);
      if (over >= 1) boom = 'Zu wild gerührt!'; else if (acc < .25) boom = 'Übergekocht!';
      else {
        pts += Math.round(400 * acc);
        box.innerHTML = '<h2>Abkühlen! Abwechselnd tippen</h2><div class="cool"><button data-s="0" class="next">❄️</button><button data-s="1">❄️</button></div><div class="dots"></div>';
        const t0 = performance.now(), needT = 18;
        await new Promise(res => { let k = 0, side = 0; const bs = box.querySelectorAll('.cool button'); bs.forEach(b => b.onpointerdown = () => { if (+b.dataset.s !== side) return; k++; side = 1 - side; bs.forEach(x => x.classList.toggle('next', +x.dataset.s === side)); $('.dots', box).textContent = k + '/' + needT; sfx.tone(900 - k * 18, .05, 'sine', .06); const rr = b.getBoundingClientRect(); FX.burst(rr.left + rr.width / 2, rr.top + rr.height / 2, { n: 10, color: '#bfe4ff', speed: 200, grav: 200 }); if (k >= needT) res(); }); S.cleanup.push(res); });
        if (!S.alive) return;
        pts += Math.max(0, Math.round(300 - (performance.now() - t0) / 1000 * 45)); S.toast('Genauigkeit ' + Math.round(acc * 100) + ' %', '#ffe08a'); sfx.ok();
      }
    }
    if (boom) { pts = 0; sfx.bad(); sfx.buzz(200); FX.burst(S.W / 2, S.H * .45, { n: 180, color: '#7dff6a', speed: 640, grav: 500, size: 13, life: 1.2 }); FX.ring(S.W / 2, S.H * .45, '#7dff6a', Math.max(S.W, S.H), .8); FX.shake(16); S.flash('#3fbf5a'); box.innerHTML = `<h2>${boom}</h2><div class="showing boom">${pic('boom')}</div><div class="quote">${pic('snape')}<p>„Erbärmlich.“<br>Der Kessel ist hin.</p></div>`; await sleep(2200); }
    else { FX.burst(S.W / 2, S.H * .5, { n: 120, color: '#ffd76a', speed: 520, dir: -1.57, spread: 1.6, grav: 520, size: 10, life: 1.3 }); FX.ring(S.W / 2, S.H * .5, '#ffd76a', 260, .7); box.innerHTML = `<h2>Kessel ${r + 1} gelungen</h2><div class="showing glowy">${pic('cauldron')}</div><p>+${pts} Punkte</p>`; await sleep(1200); }
    total += pts;
  }
  if (!S.alive) return; box.remove(); finish(S, total, total > 0 ? 'Flüssiges Glück!' : 'Nachsitzen im Kerker');
};

/* ---------- 5. Zugefrorener See mit 3D-Eis ---------- */
RUNES.push({ n: 'Welle', p: [[0, 0], [.25, 1], [.5, .2], [.75, 1], [1, 0]] }, { n: 'Haken', p: [[0, 0], [0, 1], [1, 1], [1, .4]] }, { n: 'Sanduhr', p: [[0, 0], [1, 0], [0, 1], [1, 1], [0, 0]], closed: true });
const see2d = G.see;
G.see = async S => {
  const g3 = make3D(S, { pixel: true, fov: 40, hemi: 1.1, sun: 1.2, sunCol: 0xe8f4ff }); if (!g3) return see2d(S); g3.sun.position.set(-200, 400, 700);
  await intro(S, '<p>Zeichne die leuchtende Rune nach, um die Dementoren zurückzudrängen.</p><p>Eiskristalle wachsen vom Rand. Erreichen sie die Mitte, ist es vorbei.</p><p class="muted">Zehn Runen. Ab Welle 2 verblasst die Vorlage, unsaubere Striche kosten Eis.</p>');
  const { scene } = g3, rng = S.rng; let f = .12, count = 0, cur = RUNES[rng() * RUNES.length | 0], shown = 0, stroke = null, glow = 0, rune = null;
  const iceM = new THREE.MeshStandardMaterial({ color: 0xdff2ff, emissive: 0x4f86c8, emissiveIntensity: .45, metalness: .15, roughness: .08, flatShading: true, transparent: true, opacity: .8 }), shards = [];
  { const per = 2 * (S.W + S.H), cg = new THREE.ConeGeometry(.5, 1, 5); cg.translate(0, .5, 0);
    for (let i = 0; i < 46; i++) { let d = (i + rng() * .8) / 46 * per, x, y; if (d < S.W) { x = d; y = 0; } else if (d < S.W + S.H) { x = S.W; y = d - S.W; } else if (d < 2 * S.W + S.H) { x = 2 * S.W + S.H - d; y = S.H; } else { x = 0; y = per - d; }
      const m = mesh(cg, iceM); g3.set(m, x + (x - S.W / 2) * .06, y + (y - S.H / 2) * .06, (rng() - .5) * 120); m.rotation.z = Math.atan2(-(S.H / 2 - y), S.W / 2 - x) - 1.5708 + (rng() - .5) * .5; m.userData = { len: Math.hypot(S.W / 2 - x, S.H / 2 - y) * (.75 + rng() * .3), w: 26 + rng() * 40, ph: rng() * 6 }; scene.add(m); shards.push(m); } }
  const tubeM = new THREE.MeshStandardMaterial({ color: 0xcfeaff, emissive: 0x66b8ff, emissiveIntensity: 1.5, roughness: .3, transparent: true });
  const setRune = () => { if (rune) drop(scene, rune); const sz = Math.min(S.W, S.H) * .5, pts = cur.p.map(p => new THREE.Vector3((p[0] - .5) * sz, -(p[1] - .5) * sz, 0)); if (cur.closed) pts.pop();
    const path = new THREE.CurvePath(); for (let i = 0; i < pts.length - 1 + (cur.closed ? 1 : 0); i++) path.add(new THREE.LineCurve3(pts[i], pts[(i + 1) % pts.length]));
    rune = new THREE.Group(); rune.add(mesh(new THREE.TubeGeometry(path, cur.p.length > 8 ? 96 : 48, 7, 8, false), tubeM)); for (const p of pts) rune.add(mesh(new THREE.SphereGeometry(9, 12, 10), tubeM, [p.x, p.y, 0])); scene.add(rune); shown = S.t; };
  const pick = () => { let r; do { r = RUNES[rng() * RUNES.length | 0]; } while (r === cur); cur = r; setRune(); }; setRune();
  S.cv.addEventListener('pointerdown', ev => { const p = ptr(S, ev); stroke = [[p.x, p.y]]; });
  S.cv.addEventListener('pointermove', ev => { if (stroke) { const p = ptr(S, ev); stroke.push([p.x, p.y]); } });
  S.cv.addEventListener('pointerup', () => {
    if (!stroke || !S.alive) { stroke = null; return; } const s = stroke; stroke = null; let L = 0; for (let i = 1; i < s.length; i++) L += Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]); if (L < 50 || s.length < 4) return;
    const u = resample(s), d = runeDist(u, cur), other = Math.min(...RUNES.filter(r => r !== cur).map(r => runeDist(u, r)));
    if (d < .19 && d <= other + .02) { f = Math.max(0, f - .22); count++; glow = 1; sfx.ok(); FX.burst(S.W / 2, S.H / 2, { n: 140, color: '#dff1ff', speed: 620, size: 10, life: 1.1, drag: 1.4 }); FX.ring(S.W / 2, S.H / 2, '#bfe4ff', Math.max(S.W, S.H) * .8, .8); S.toast('Expecto Patronum!', '#cfe8ff'); pick(); }
    else { f += .08; sfx.bad(); sfx.buzz(); FX.shake(5); S.toast('Unsauber!', '#ff8a8a'); }
  });
  S.loop(dt => {
    const { c, W, H } = S, T = S.t, wave = Math.floor(count / 4), cx = W / 2, cy = H * .5, sz = Math.min(W, H) * .5;
    f += .055 * Math.pow(1.22, wave) * (1 + T / 120) * dt; glow = Math.max(0, glow - dt * 1.6);
    for (const m of shards) { const k = .1 + f * .92 + Math.sin(T * 1.3 + m.userData.ph) * .015; m.scale.set(m.userData.w * (.6 + f * .7), m.userData.len * k, m.userData.w * (.6 + f * .7)); }
    if (rune) { rune.rotation.y = Math.sin(T * 1.1) * .32; rune.rotation.x = Math.sin(T * .8) * .14; tubeM.opacity = wave >= 1 ? clamp(1 - (T - shown - 1.1) / .5, .06, 1) : 1; }
    c.clearRect(0, 0, W, H);
    for (let i = 0; i < 4; i++) { const side = i % 2 ? 1 : -1, far = i > 1, d = 1 - f * .5, x = cx + side * (W * (far ? .2 : .36) * d + 26), y = cy + (far ? -H * .2 : H * .06) + Math.sin(T * 1.3 + i) * 8, h = H * (.17 + f * .15) * (far ? .75 : 1); spr(c, 'dementor', x, y, h, { a: .94, flip: side > 0 }); }
    if (glow > 0) { const g = c.createRadialGradient(cx, cy, 0, cx, cy, sz * 1.4); g.addColorStop(0, `rgba(220,240,255,${glow * .55})`); g.addColorStop(1, 'rgba(220,240,255,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H); spr(c, 'stag', cx - W * .25 + (1 - glow) * W * .5, cy - H * .16, H * .4, { a: glow * 1.4 }); }
    if (stroke && stroke.length > 1) { c.lineCap = c.lineJoin = 'round'; c.strokeStyle = '#fff'; c.shadowColor = '#9fd0ff'; c.shadowBlur = 20; c.lineWidth = 5; c.beginPath(); stroke.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.stroke(); c.shadowBlur = 0; }
    const maxR = Math.hypot(W, H) / 2, inner = Math.max(0, (1 - f) * maxR), ice = c.createRadialGradient(cx, cy, inner * .8, cx, cy, inner + maxR * .3); ice.addColorStop(0, 'rgba(200,230,255,0)'); ice.addColorStop(1, 'rgba(215,238,255,.8)'); c.fillStyle = ice; c.fillRect(0, 0, W, H);
    S.hud('Welle ' + (wave + 1), cur.n, '⏱ ' + fmt(T)); g3.render();
    if (f >= 1) { S.flash('#dff'); finish(S, T * 10, 'Der Kuss des Dementors', `Überlebt: ${fmt(T)} · ${count} Runen`); }
  });
};
