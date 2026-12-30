// Animated 3D figure. Loads three.js only when an example is first needed.
const Figure = (() => {
  const LIB = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
  const UP = .29, FORE = .33, THIGH = .43, SHIN = .42, C = { lime: 0xC5F36B, dim: 0x86A356, skin: 0xAAB2A9, cloth: 0x4A554D, dark: 0x343D35, chalk: 0xF4F4ED };
  let T, loading, stage, thumbs = {};
  const load = () => loading ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = LIB; s.onload = () => { T = window.THREE; ok(); }; s.onerror = () => { loading = null; no(new Error('lib')); }; document.head.append(s); });
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), rad = d => d * Math.PI / 180;
  const lin = c => new T.Color(c).convertSRGBToLinear();
  const mat = (c, o = {}) => new T.MeshStandardMaterial({ color: lin(c), roughness: .72, metalness: .04, ...o });

  // ---- pose handling: fill in defaults so every number can be blended
  const DEF = { p: [0, .91], t: 0, b: 0, tw: 0, f: [0, .07, .12], a: 0, e: [-.4, -1, .3], k: [1, .1, .12], ball: [0, 0] };
  function norm(q) {
    const o = { p: q.p || DEF.p, t: q.t ?? 0, b: q.b || 0, tw: q.tw || 0, ball: q.ball || DEF.ball }; o.h = q.h ?? (o.t + o.b) * .45;
    for (const s of ['r', 'l']) { o['f' + s] = q['f' + s] || q.f || DEF.f; o['a' + s] = q['a' + s] ?? q.a ?? 0; o['e' + s] = q['e' + s] || q.e || DEF.e; o['k' + s] = q['k' + s] || q.k || DEF.k; }
    const c = trunk(o);
    for (const s of ['r', 'l']) { // hands always become world positions
      const z = s === 'r' ? 1 : -1, sh = c['sh' + s];
      if (q['h' + s] || q.ha) { const h = q['h' + s] || q.ha; o['h' + s] = [h[0], h[1], h[2]]; }
      else if (q.hc) { const v = c.neck.clone().addScaledVector(c.up, -.05 + q.hc[1]).addScaledVector(c.fr, q.hc[0]); o['h' + s] = [v.x, v.y, .19 + q.hc[2]]; }
      else { const h = q.hs || [.02, -.6, .06]; o['h' + s] = [sh.x + h[0], sh.y + h[1], sh.z * z + h[2]]; }
    }
    return o;
  }
  const mix = (a, b, u) => Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * u) : a + (b - a) * u;
  const blend = (a, b, u) => { const o = {}; for (const k in a) o[k] = mix(a[k], b[k], u); return o; };
  function trunk(o) {
    const dir = d => V(Math.sin(rad(d)), Math.cos(rad(d))), front = d => V(Math.cos(rad(d)), -Math.sin(rad(d)));
    const c = { p: V(o.p[0], o.p[1]), pu: dir(o.t), pf: front(o.t), up: dir(o.t + o.b), fr: front(o.t + o.b) };
    c.waist = c.p.clone().addScaledVector(c.pu, .15); c.neck = c.waist.clone().addScaledVector(c.up, .37);
    c.side = V(0, 0, 1).applyAxisAngle(c.up, rad(o.tw)); c.fr.applyAxisAngle(c.up, rad(o.tw));
    const s = c.neck.clone().addScaledVector(c.up, -.05); c.shr = s.clone().addScaledVector(c.side, .185); c.shl = s.clone().addScaledVector(c.side, -.185);
    c.hu = dir(o.h); c.hf = front(o.h).applyAxisAngle(c.hu, rad(o.tw * .6)); return c;
  }
  function ik(a, goal, l1, l2, pole) {
    const d = goal.clone().sub(a), L = Math.min(Math.max(d.length(), Math.abs(l1 - l2) + .02), (l1 + l2) * .998); d.normalize();
    const w = pole.clone().addScaledVector(d, -pole.dot(d)); if (w.length() < .001) w.set(0, 0, 1); w.normalize();
    const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    return { mid: a.clone().addScaledVector(d, x).addScaledVector(w, h), end: a.clone().addScaledVector(d, L), w };
  }
  const basis = (g, at, y, x) => { const Y = y.clone().normalize(), X = x.clone().addScaledVector(Y, -x.dot(Y)); if (X.length() < 1e-3) X.set(0, 0, 1).cross(Y); X.normalize(); g.matrix.makeBasis(X, Y, X.clone().cross(Y)).setPosition(at); };

  // ---- body: each part is a group with its origin at the upper joint, y along the limb and x to the front
  function build() {
    const S = new T.Scene(), fig = new T.Group(), M = {}, P = {}; S.add(fig);
    S.add(new T.HemisphereLight(0xffffff, 0x3a443b, 1.05)); const key = new T.DirectionalLight(0xffffff, 1.35); key.position.set(2.2, 4.5, 3); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -2.4, right: 2.4, top: 2.8, bottom: -1.5, far: 12 }); key.shadow.bias = -.0015; key.shadow.normalBias = .02; S.add(key); const rim = new T.DirectionalLight(0xffffff, .8); rim.position.set(-3, 2.5, -3); S.add(rim);
    const skin = mat(C.skin), cloth = mat(C.cloth), shoe = mat(C.chalk), hair = mat(C.dark);
    const add = (g, geo, m, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => { const q = new T.Mesh(geo, m); q.position.set(x, y, z); q.scale.set(sx, sy, sz); q.castShadow = q.receiveShadow = true; g.add(q); return q; };
    const ball = new T.SphereGeometry(1, 24, 18), lathe = pts => { const v = new T.SplineCurve(pts.map(([r, y]) => new T.Vector2(r, y))).getPoints(22).map(p => new T.Vector2(Math.max(p.x, .0005), p.y)); return new T.LatheGeometry(v, 22); };
    const part = n => { const g = new T.Group(); g.matrixAutoUpdate = false; fig.add(g); return P[n] = g; };
    const mus = (g, n, base, ...a) => { const m = mat(base); (M[n] ||= []).push([m, base]); return add(g, ball, m, ...a); };
    const hip = part('hip'); add(hip, ball, cloth, 0, .03, 0, .105, .125, .16); mus(hip, 'glutes', C.cloth, -.055, -.03, .075, .078, .092, .078); mus(hip, 'glutes', C.cloth, -.055, -.03, -.075, .078, .092, .078);
    const belly = part('belly'); add(belly, ball, skin, 0, .02, 0, .088, .15, .128); for (const z of [.034, -.034]) for (const y of [-.05, .015, .08]) mus(belly, 'abs', C.skin, .066, y, z, .026, .034, .034); for (const z of [.035, -.035]) mus(belly, 'lowback', C.skin, -.062, .01, z, .034, .11, .034);
    const chest = part('chest'); add(chest, ball, skin, 0, .2, 0, .108, .185, .165);
    for (const z of [1, -1]) { mus(chest, 'chest', C.skin, .066, .235, z * .072, .056, .066, .083); mus(chest, 'lats', C.skin, -.03, .15, z * .1, .075, .14, .066).rotation.x = z * -.18; mus(chest, 'traps', C.skin, -.062, .27, z * .058, .05, .09, .07); mus(chest, 'traps', C.skin, -.02, .345, z * .07, .042, .034, .085).rotation.x = z * .42; }
    const head = part('head'); add(head, lathe([[.05, -.07], [.048, 0], [.054, .07]]), skin); add(head, ball, skin, .012, .15, 0, .09, .115, .078); add(head, ball, hair, -.026, .182, 0, .078, .093, .0765); add(head, ball, skin, .1, .135, 0, .014, .02, .013);
    for (const s of ['r', 'l']) {
      const u = part('u' + s); add(u, lathe([[.0, -.02], [.046, .02], [.044, .12], [.038, .22], [.036, .29], [0, .315]]), skin); mus(u, 'delts', C.skin, 0, .035, 0, .062, .078, .062); mus(u, 'biceps', C.skin, .02, .165, 0, .033, .085, .036); mus(u, 'triceps', C.skin, -.022, .16, 0, .033, .095, .038);
      const f = part('fo' + s); add(f, lathe([[0, -.03], [.036, 0], [.036, .08], [.026, .2], [.022, .25], [0, .262]]), skin); mus(f, 'forearms', C.skin, .004, .075, 0, .039, .085, .039); add(f, ball, skin, 0, .29, 0, .026, .045, .038);
      const t = part('t' + s); add(t, lathe([[0, -.03], [.078, .02], [.078, .12], [.064, .26], [.05, .37], [.05, .43], [0, .475]]), skin); add(t, lathe([[.0, -.035], [.085, .015], [.086, .12], [.078, .22], [.074, .225]]), cloth); mus(t, 'quads', C.skin, .03, .245, .018, .046, .15, .044); mus(t, 'quads', C.skin, .03, .255, -.018, .046, .145, .044); mus(t, 'hams', C.skin, -.03, .25, 0, .044, .15, .053);
      const n = part('s' + s); add(n, lathe([[0, -.04], [.048, 0], [.05, .1], [.036, .26], [.03, .37], [0, .43]]), skin); mus(n, 'calves', C.skin, -.024, .12, .016, .038, .1, .03); mus(n, 'calves', C.skin, -.024, .125, -.016, .038, .095, .03);
      const o = part('ft' + s); add(o, ball, shoe, .055, -.03, 0, .125, .036, .044); add(o, ball, shoe, -.02, -.008, 0, .052, .05, .04);
    }
    const ground = new T.Mesh(new T.CircleGeometry(2.6, 48), new T.ShadowMaterial({ opacity: .42 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; S.add(ground);
    const lines = new T.Group(); for (let i = 0; i < 9; i++) { const l = new T.Mesh(new T.PlaneGeometry(.025, 1.1), new T.MeshBasicMaterial({ color: lin(C.dark) })); l.rotation.x = -Math.PI / 2; l.position.y = .002; lines.add(l); } S.add(lines);
    const extra = new T.Group(); S.add(extra);
    return { S, fig, M, P, lines, extra, add, ball };
  }

  // ---- equipment
  function gear(st, d) {
    const { extra: X, add, ball } = st; X.traverse(o => o.geometry && o.geometry !== ball && o.geometry.dispose()); X.clear(); const dyn = [];
    const steel = mat(0xC9CEC7, { metalness: .5, roughness: .35 }), pad = mat(0x59645B), frame = mat(C.dark), plate = mat(0x5E6A60, { roughness: .5 }), cyl = (r, l, s = 20) => new T.CylinderGeometry(r, r, l, s), G = () => { const g = new T.Group(); g.matrixAutoUpdate = false; X.add(g); return g; };
    const rod = (r, m) => { const q = add(X, cyl(r, 1, 8), m); return (a, b) => { const v = b.clone().sub(a); q.position.copy(a).addScaledVector(v, .5); q.scale.set(1, v.length(), 1); q.quaternion.setFromUnitVectors(V(0, 1, 0), v.normalize()); }; };
    const bell = (g, w = 1) => { add(g, cyl(.016, .3), steel); for (const s of [1, -1]) { add(g, cyl(.062 * w, .07, 6), plate, 0, s * .1); add(g, cyl(.05 * w, .035, 6), steel, 0, s * .15); } };
    for (const q of d.props || []) {
      if (q.box) { const [x, y, z, w, h, l, r, c] = q.box, m = add(X, new T.BoxGeometry(w, h, l), c ? frame : pad, x, y, z); m.rotation.z = rad(r); }
      if ('bar' in q) { const g = G(), len = q.bar ? 1.75 : 1.05; add(g, cyl(.015, len), steel); if (q.bar) for (const s of [1, -1]) { add(g, cyl(.2, .04, 32), plate, 0, s * .7); add(g, cyl(.15, .035, 32), plate, 0, s * .745); add(g, cyl(.045, .05), steel, 0, s * .74); } dyn.push(j => basis(g, q.back ? j.neck.clone().addScaledVector(j.up, -.02).addScaledVector(j.fr, -.115) : j.gr.clone().add(j.gl).multiplyScalar(.5), V(0, 0, 1), V(1, 0, 0))); }
      if (q.db) for (const s of ['r', 'l']) { const g = G(); bell(g); dyn.push(j => basis(g, j['g' + s], q.db === 'x' ? V(1, 0, 0) : V(0, 0, 1), V(0, 1, 0))); }
      if (q.db1) { const g = G(); bell(g, 1.25); dyn.push(j => basis(g, j.gr.clone().add(j.gl).multiplyScalar(.5), V(0, 1, 0), V(1, 0, 0))); }
      if (q.grip) { const g = G(); add(g, cyl(.014, q.grip > 1 ? .5 : .2), steel); dyn.push(j => basis(g, j.gr.clone().add(j.gl).multiplyScalar(.5), V(0, 0, 1), V(1, 0, 0))); }
      if (q.cable) { const c = rod(.007, steel), at = V(...q.cable); dyn.push(j => c(j.gr.clone().add(j.gl).multiplyScalar(.5), at)); if (!d.props.some(z => z.grip || 'bar' in z)) { const a = rod(.009, steel), b = rod(.009, steel); dyn.push(j => { const m = j.gr.clone().add(j.gl).multiplyScalar(.5).lerp(at, .12); a(j.gr, m); b(j.gl, m); }); } }
      if (q.lever) { const c = rod(.02, steel), at = V(...q.lever), g = G(); add(g, cyl(.16, .05, 32), plate); dyn.push(j => { c(j.gr, at); const v = at.clone().sub(j.gr).normalize(); basis(g, j.gr.clone().addScaledVector(v, .22), v, V(0, 0, 1)); }); }
      if (q.plate) { const g = G(); add(g, new T.BoxGeometry(.62, .06, .6), pad); add(g, new T.BoxGeometry(.12, .3, .5), frame, 0, .18); dyn.push(j => basis(g, j.ar.clone().add(j.al).multiplyScalar(.5).add(V(.075, .075)), V(1, 1), V(-1, 1))); }
      if (q.roller) { const g = G(); add(g, cyl(.05, .42), pad); dyn.push(j => { const v = j.ar.clone().sub(j.kr).normalize(); basis(g, j.ar.clone().add(j.al).multiplyScalar(.5).addScaledVector(v, -.05).add(V(v.y, -v.x).multiplyScalar(.085)), V(0, 0, 1), V(1, 0, 0)); }); }
      if (q.seat) { const g = G(); add(g, new T.BoxGeometry(.26, .05, .28), pad); dyn.push(j => basis(g, j.p.clone().add(V(0, -.12)), V(0, 1, 0), V(1, 0, 0))); }
      if (q.wheel) { const [x, y, r] = q.wheel, m = add(X, new T.TorusGeometry(r, .022, 10, 36), steel, x, y, 0); const sp = add(m, new T.BoxGeometry(r * 2, .03, .03), steel); sp.castShadow = false; dyn.push((j, u) => { m.rotation.z = -u * Math.PI * 2; }); }
      if (q.ball) { const m = add(X, ball, pad, 0, 0, 0, .165, .165, .165); dyn.push((j, u, o) => m.position.set(o.ball[0], o.ball[1], 0)); }
      if (q.gloves) for (const s of ['r', 'l']) { const m = add(X, ball, plate, 0, 0, 0, .075, .07, .07); dyn.push(j => m.position.copy(j['g' + s])); }
      if (q.sled) { const g = new T.Group(); X.add(g); add(g, new T.BoxGeometry(.7, .1, .55), frame, .35, .08); add(g, cyl(.18, .16, 28), plate, .35, .21); add(g, cyl(.025, .5), steel, .35, .32); const c = rod(.011, steel), c2 = rod(.011, steel); dyn.push((j, u) => { g.position.x = q.sled - .12 * Math.sin(u * Math.PI * 2); const far = j.gr.x > j.gl.x ? j.gr : j.gl, near = far === j.gr ? j.gl : j.gr; c(far, V(g.position.x, .12, 0)); c2(near, far); }); }
      if (q.water) { const m = new T.Mesh(new T.PlaneGeometry(2.3, 1.3), new T.MeshStandardMaterial({ color: lin(0xB4BCB3), transparent: true, opacity: .3, side: T.DoubleSide, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(0, q.water, 0); X.add(m); }
    }
    return dyn;
  }

  function prepare(id) {
    const d = DEMOS[id], fr = d.poses.map(norm); return { id, d, fr, loop: d.loop || 1, dur: d.dur || 3.2 };
  }
  /** Pose at phase u (0-1). loop 2 = even motion (running), otherwise ease with a short pause in each pose. */
  function at(m, u) {
    const n = m.fr.length, x = (u % 1) * n, i = Math.floor(x) % n; let v = x - Math.floor(x);
    if (m.loop !== 2) { v = clamp((v - .12) / .76, 0, 1); v = v * v * (3 - 2 * v); }
    return blend(m.fr[i], m.fr[(i + 1) % n], v);
  }
  function solve(o) {
    const c = trunk(o), j = { p: c.p, neck: c.neck, up: c.up, fr: c.fr, c };
    for (const s of ['r', 'l']) {
      const z = s === 'r' ? 1 : -1, w = a => V(a[0], a[1], a[2] * z), arm = ik(c['sh' + s], w(o['h' + s]), UP, FORE, w(o['e' + s])), hp = c.p.clone().add(V(0, 0, .092 * z)), leg = ik(hp, w(o['f' + s]), THIGH, SHIN, w(o['k' + s]));
      Object.assign(j, { ['sh' + s]: c['sh' + s], ['e' + s]: arm.mid, ['g' + s]: arm.end, ['ew' + s]: arm.w, ['hp' + s]: hp, ['k' + s]: leg.mid, ['a' + s]: leg.end, ['kw' + s]: leg.w });
    }
    return j;
  }
  function pose(st, m, dyn, u) {
    const o = at(m, u), j = solve(o), c = j.c, P = st.P;
    basis(P.hip, c.p, c.pu, c.pf); basis(P.belly, c.waist, c.pu.clone().add(c.up), c.pf.clone().add(c.fr)); basis(P.chest, c.waist.clone().addScaledVector(c.up, .02), c.up, c.fr); basis(P.head, c.neck, c.hu, c.hf);
    for (const s of ['r', 'l']) {
      const z = s === 'r' ? 1 : -1, sub = (a, b) => a.clone().sub(b), a = rad(o['a' + s]), toe = V(Math.cos(a), -Math.sin(a), .16 * z);
      basis(P['u' + s], j['sh' + s], sub(j['e' + s], j['sh' + s]), j['ew' + s].clone().negate()); basis(P['fo' + s], j['e' + s], sub(j['g' + s], j['e' + s]), j['ew' + s].clone().negate());
      basis(P['t' + s], j['hp' + s], sub(j['k' + s], j['hp' + s]), j['kw' + s]); basis(P['s' + s], j['k' + s], sub(j['a' + s], j['k' + s]), j['kw' + s]); basis(P['ft' + s], j['a' + s], V(Math.sin(a), Math.cos(a)), toe);
    }
    st.fig.children.forEach(g => { g.matrixWorldNeedsUpdate = true; }); dyn.forEach(f => f(j, u, o)); st.extra.children.forEach(g => { g.matrixWorldNeedsUpdate = true; });
    const sp = m.d.floor; st.lines.visible = !!sp; if (sp) st.lines.children.forEach((l, i) => { l.position.x = ((i * .5 - u * (m.loop === 2 ? .5 * Math.round(sp * 2) : 1.5) + 45) % 4.5) - 2.25; });
    return j;
  }
  function open(st, id) {
    const m = prepare(id), dyn = gear(st, m.d);
    for (const n in st.M) st.M[n].forEach(([q, base]) => q.color.copy(lin(m.d.prim.includes(n) ? C.lime : m.d.sec.includes(n) ? C.dim : base)));
    // fit the camera around everything the body and its close equipment reaches
    const b = new T.Box3(); for (let i = 0; i < 16; i++) { const j = solve(at(m, i / 16)); ['gr', 'gl', 'ar', 'al', 'kr', 'kl', 'er', 'el', 'p'].forEach(k => b.expandByPoint(j[k])); b.expandByPoint(j.neck.clone().addScaledVector(j.c.hu, .27)); }
    b.expandByScalar(.09); b.min.y = Math.min(b.min.y, 0); if ((m.d.props || []).some(p => p.bar)) { b.min.z = Math.min(b.min.z, -.8); b.max.z = Math.max(b.max.z, .8); } if ((m.d.props || []).some(p => p.ball)) b.max.y = 2.75; if ((m.d.props || []).some(p => p.sled)) b.max.x = 2.2; if (id === 'sledpush') b.max.x = 1.45;
    return { m, dyn, box: b, mid: b.getCenter(V()), yaw: m.d.cam || 30 };
  }
  function look(cam, s, aspect, yaw = s.yaw, pitch = 11) {
    const y = rad(yaw), p = rad(pitch), dir = V(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)), right = V(Math.cos(y), 0, -Math.sin(y)), up = dir.clone().cross(right), th = Math.tan(rad(cam.fov / 2)); let D = 0;
    for (const x of [s.box.min.x, s.box.max.x]) for (const yy of [s.box.min.y, s.box.max.y]) for (const z of [s.box.min.z, s.box.max.z]) { const v = V(x, yy, z).sub(s.mid); D = Math.max(D, Math.abs(v.dot(up)) / th + v.dot(dir), Math.abs(v.dot(right)) / (th * aspect) + v.dot(dir)); }
    cam.aspect = aspect; cam.position.copy(s.mid).addScaledVector(dir, D * 1.02); cam.lookAt(s.mid); cam.updateProjectionMatrix();
  }
  const renderer = () => { const r = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.outputEncoding = T.sRGBEncoding; return r; };

  // ---- small still images, made once per exercise and kept in memory
  let small, queue = [], busy = false;
  async function pump() {
    if (busy) return; busy = true;
    try {
      await load(); small ||= { st: build(), r: renderer(), cam: new T.PerspectiveCamera(26, 1, .1, 40) }; small.r.setSize(176, 176);
      while (queue.length) { const id = queue.shift(); if (!thumbs[id]) thumbs[id] = shot(id); document.querySelectorAll(`img[data-th="${id}"]`).forEach(i => { i.src = thumbs[id]; i.closest('.th').classList.remove('off'); }); await new Promise(r => setTimeout(r)); }
    } catch { queue = []; document.querySelectorAll('img[data-th]:not([src])').forEach(i => { i.closest('.th').classList.add('off'); }); }
    busy = false;
  }
  function shot(id, u, yaw) { const s = open(small.st, id); pose(small.st, s.m, s.dyn, u ?? (s.m.loop === 2 ? 0 : 1 / s.m.fr.length)); look(small.cam, s, 1, yaw); small.r.render(small.st.S, small.cam); return small.r.domElement.toDataURL('image/png'); }
  function fillThumbs() { document.querySelectorAll('img[data-th]:not([src])').forEach(i => { const id = i.dataset.th; if (thumbs[id]) i.src = thumbs[id]; else if (!queue.includes(id)) queue.push(id); }); if (queue.length) pump(); }

  // ---- the moving example inside a sheet
  const S = { on: false, u: 0, slow: false, play: true, yaw: 0 };
  async function show(el, id) {
    S.el = el; S.id = id; el.dataset.state = 'load';
    try { await load(); stage ||= { st: build(), r: renderer(), cam: new T.PerspectiveCamera(26, 1, .1, 40) }; } catch { if (S.el === el) el.dataset.state = 'fail'; return; }
    if (S.el !== el || !el.isConnected) return;
    const cv = stage.r.domElement; el.prepend(cv); S.s = open(stage.st, id); S.u = 0; S.turn = 0; S.slow = false; S.play = !matchMedia('(prefers-reduced-motion: reduce)').matches; if (!S.play) S.u = S.s.m.loop === 2 ? 0 : 1 / S.s.m.fr.length; const pb = el.querySelector('[data-a=fig-play]'), sb = el.querySelector('[data-a=fig-slow]'); pb.innerHTML = icon(S.play ? 'pause' : 'play'); sb.setAttribute('aria-pressed', 'false'); el.dataset.state = 'ok'; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Bewegend voorbeeld van ' + (DEMOS[id].name || exercise(id).name));
    size(); if (!S.on) { S.on = true; S.last = performance.now(); requestAnimationFrame(tick); }
    let x0 = null; cv.onpointerdown = e => { x0 = e.clientX; cv.setPointerCapture(e.pointerId); }; cv.onpointermove = e => { if (x0 !== null) { S.turn -= (e.clientX - x0) * .6; x0 = e.clientX; draw(); } }; cv.onpointerup = cv.onpointercancel = () => { x0 = null; };
  }
  function size() { const w = S.el.clientWidth, h = S.el.clientHeight; if (!w) return; stage.r.setPixelRatio(Math.min(2, devicePixelRatio || 1)); stage.r.setSize(w, h); S.w = w; S.asp = w / h; }
  function draw() { pose(stage.st, S.s.m, S.s.dyn, S.u); look(stage.cam, S.s, S.asp, S.s.yaw + S.turn); stage.r.render(stage.st.S, stage.cam); }
  function tick(t) {
    if (!S.el?.isConnected || !S.el.closest('dialog')?.open) { S.on = false; return; }
    const dt = clamp( (t - S.last) / 1000, 0, .1); S.last = t; if (S.el.clientWidth !== S.w) size();
    if (S.play) S.u = (S.u + dt / S.s.m.dur * (S.slow ? .45 : 1)) % 1; draw(); requestAnimationFrame(tick);
  }
  return { show, fillThumbs, load, toggle: () => S.play = !S.play, slow: () => S.slow = !S.slow, turn: () => { S.turn = (S.turn + 90) % 360; }, _: { S, shot, thumbs, get small() { return small; }, solve: (id, u) => solve(at(prepare(id), u)), raw: id => prepare(id) } };
})();
