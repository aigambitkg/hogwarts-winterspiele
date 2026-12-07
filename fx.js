'use strict';
/* Effekt-Ebene (three.js): leuchtende Partikel mit Schwerkraft, Wind, Sog und Druckwellen ueber allen Spielen */
const FX = (() => {
  const api = { wind: 0, trailColor: null, burst() {}, ring() {}, shake() {}, scene() {}, confetti() {} };
  api.shake = (amt = 6) => { const s = document.getElementById('stage'); if (!s || s.hidden || !s.animate) return; s.animate([{ transform: `translate(${amt}px,${-amt * .6}px)` }, { transform: `translate(${-amt * .8}px,${amt * .5}px)` }, { transform: `translate(${amt * .4}px,${amt * .3}px)` }, { transform: 'none' }], { duration: 260, easing: 'ease-out' }); };
  const cv = document.getElementById('fx'); if (!window.THREE || !cv) return api;
  let renderer; try { renderer = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: false, powerPreference: 'high-performance' }); } catch (e) { return api; }
  const N = 3200, dpr = Math.min(window.devicePixelRatio || 1, 2); let W = 1, H = 1, time = 0, cur = 0;
  renderer.setPixelRatio(dpr); renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(0, 1, 0, 1, -1, 1);
  const f = () => new Float32Array(N);
  const P = { x: f(), y: f(), vx: f(), vy: f(), life: f(), ml: f(), sz: f(), gr: f(), dg: f(), tx: f(), ty: f(), pull: f(), tw: f(), wf: f(), r: f(), g: f(), b: f() };
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 4), size = new Float32Array(N);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aColor', new THREE.BufferAttribute(col, 4)); geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uDpr: { value: dpr } },
    vertexShader: 'attribute vec4 aColor;attribute float aSize;uniform float uDpr;varying vec4 vC;void main(){vC=aColor;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=aSize*uDpr;}',
    fragmentShader: 'varying vec4 vC;void main(){float d=length(gl_PointCoord-.5)*2.;float a=pow(max(0.,1.-d),1.8);float core=smoothstep(.35,0.,d)*.6;gl_FragColor=vec4((vC.rgb+core)*a*vC.a,a*vC.a);}'
  });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; scene.add(pts);
  const rings = []; const rgeo = new THREE.PlaneGeometry(1, 1);
  for (let i = 0; i < 10; i++) {
    const m = new THREE.Mesh(rgeo, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 1 }, uCol: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec2 vUv;uniform float uT;uniform vec3 uCol;void main(){float d=length(vUv-.5)*2.;float a=smoothstep(.16,0.,abs(d-uT*.9))*(1.-uT)*(1.-uT);gl_FragColor=vec4(uCol*a*1.6,a);}' }));
    m.visible = false; m.frustumCulled = false; m.userData = { t: 1, dur: 1 }; scene.add(m); rings.push(m);
  }
  const cc = {}; const rgb = h => cc[h] || (cc[h] = (c => [c.r, c.g, c.b])(new THREE.Color(h)));
  function one(x, y, vx, vy, life, sz, c, o) {
    const i = cur; cur = (cur + 1) % N; P.x[i] = x; P.y[i] = y; P.vx[i] = vx; P.vy[i] = vy; P.life[i] = P.ml[i] = life; P.sz[i] = sz;
    P.gr[i] = o.grav || 0; P.dg[i] = o.drag == null ? .8 : o.drag; P.pull[i] = o.pull || 0; P.tx[i] = o.tx || 0; P.ty[i] = o.ty || 0; P.tw[i] = o.tw || 0; P.wf[i] = o.wind || 0; P.r[i] = c[0]; P.g[i] = c[1]; P.b[i] = c[2];
  }
  api.burst = (x, y, o = {}) => {
    const n = Math.max(1, Math.round((o.n || 12) * q)), c = rgb(o.color || '#ffd76a'), sp = o.speed == null ? 200 : o.speed, dir = o.dir, spread = o.spread == null ? 6.2832 : o.spread;
    for (let k = 0; k < n; k++) { const a = dir == null ? Math.random() * 6.2832 : dir + (Math.random() - .5) * spread, v = sp * (.25 + Math.random() * .75), j = o.jitter || 0;
      one(x + (Math.random() - .5) * j, y + (Math.random() - .5) * j, Math.cos(a) * v, Math.sin(a) * v, (o.life || .7) * (.6 + Math.random() * .6), (o.size || 7) * (.5 + Math.random()), c, o); }
  };
  api.ring = (x, y, color = '#ffd76a', radius = 120, dur = .5) => { const m = rings.find(r => !r.visible) || rings[0]; m.visible = true; m.position.set(x, y, 0); m.scale.set(radius * 2, radius * 2, 1); m.userData.t = 0; m.userData.dur = dur; m.material.uniforms.uCol.value.set(color); };
  api.confetti = (colors = ['#ffd76a']) => { for (let k = 0; k < 150; k++) one(Math.random() * W, -20 - Math.random() * H * .3, (Math.random() - .5) * 160, 120 + Math.random() * 260, 2.2 + Math.random(), 6 + Math.random() * 7, rgb(colors[k % colors.length]), { grav: 160, drag: .5, tw: 8 + Math.random() * 8 }); api.ring(W / 2, H * .42, colors[0], Math.max(W, H) * .6, .9); };
  const AMB = { hub: { snow: 26, motes: 7, mc: '#ffd98a' }, walzer: { snow: 4, motes: 16, mc: '#ffe2a0' }, schnee: { snow: 46, motes: 0 }, post: { snow: 0, motes: 10, mc: '#ffcf80' }, trank: { snow: 0, motes: 12, mc: '#a8ff9a' }, see: { snow: 40, motes: 6, mc: '#bfe4ff' }, schnatz: { snow: 10, motes: 8, mc: '#ffd76a' }, hippo: { snow: 70, motes: 0 }, duell: { snow: 0, motes: 14, mc: '#ffe2a0' }, quidditch: { snow: 34, motes: 0 } };
  const TRAIL = { schnee: '#ffffff', post: '#ffd76a', see: '#bfe4ff', trank: '#ffd76a', duell: '#ffe9b0' };
  let amb = AMB.hub, accS = 0, accM = 0, q = 1, slow = 0;
  api.scene = id => { amb = AMB[id] || AMB.hub; api.trailColor = TRAIL[id] || null; api.wind = 0; };
  let down = false; const white = rgb('#ffffff');
  addEventListener('pointerdown', () => { down = true; }); addEventListener('pointerup', () => { down = false; }); addEventListener('pointercancel', () => { down = false; });
  addEventListener('pointermove', ev => { if (down && api.trailColor) api.burst(ev.clientX, ev.clientY, { n: 2, color: api.trailColor, speed: 40, life: .55, size: 9, grav: 60, jitter: 6 }); });
  function resize() { W = innerWidth; H = innerHeight; renderer.setSize(W, H, false); cam.left = 0; cam.right = W; cam.top = 0; cam.bottom = H; cam.updateProjectionMatrix(); }
  resize(); addEventListener('resize', resize);
  let last = performance.now();
  (function loop(n) {
    requestAnimationFrame(loop); const dt = Math.min(.05, (n - last) / 1000 || 0); last = n; if (document.hidden) return; time += dt; if (dt > .03) slow++; else slow = Math.max(0, slow - 1); if (slow > 90 && q > .35) { q *= .6; slow = 0; }
    accS += amb.snow * dt * (W / 400) * q; while (accS > 1) { accS--; const s = 2.5 + Math.random() * 7; one(Math.random() * (W + 200) - 100, -12, 0, 26 + s * 13, H / (26 + s * 13) + 1, s, white, { drag: 0, wind: 1, tw: 1 + Math.random() * 2 }); }
    accM += (amb.motes || 0) * dt * q; while (accM > 1) { accM--; one(Math.random() * W, H * (.25 + Math.random() * .8), (Math.random() - .5) * 14, -8 - Math.random() * 22, 3 + Math.random() * 3, 2.5 + Math.random() * 4, rgb(amb.mc || '#ffd98a'), { drag: 0, tw: 2 + Math.random() * 4 }); }
    for (let i = 0; i < N; i++) {
      if (P.life[i] <= 0) { size[i] = 0; continue; }
      P.life[i] -= dt; if (P.pull[i]) { P.vx[i] += (P.tx[i] - P.x[i]) * P.pull[i] * dt; P.vy[i] += (P.ty[i] - P.y[i]) * P.pull[i] * dt; }
      if (P.wf[i]) P.vx[i] += (api.wind * 1.6 + Math.sin(time * P.tw[i] + i) * 14 - P.vx[i]) * dt * 1.5;
      P.vy[i] += P.gr[i] * dt; const d = 1 - P.dg[i] * dt; if (!P.wf[i]) { P.vx[i] *= d; P.vy[i] *= d; }
      P.x[i] += P.vx[i] * dt; P.y[i] += P.vy[i] * dt;
      const u = P.life[i] / P.ml[i]; let a = Math.min(1, u * 3) * Math.min(1, (1 - u) * 10 + .15); if (P.tw[i] && !P.wf[i]) a *= .55 + .45 * Math.sin(time * P.tw[i] + i);
      pos[i * 3] = P.x[i]; pos[i * 3 + 1] = P.y[i]; col[i * 4] = P.r[i]; col[i * 4 + 1] = P.g[i]; col[i * 4 + 2] = P.b[i]; col[i * 4 + 3] = P.wf[i] ? a * .75 : a; size[i] = P.life[i] > 0 ? P.sz[i] * (P.wf[i] ? 1 : .6 + u * .6) : 0;
    }
    geo.attributes.position.needsUpdate = geo.attributes.aColor.needsUpdate = geo.attributes.aSize.needsUpdate = true;
    for (const m of rings) { if (!m.visible) continue; m.userData.t += dt / m.userData.dur; if (m.userData.t >= 1) { m.visible = false; continue; } m.material.uniforms.uT.value = 1 - Math.pow(1 - m.userData.t, 2.2); }
    renderer.render(scene, cam);
  })(last);
  return api;
})();
