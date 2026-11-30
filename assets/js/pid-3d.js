/* PharmaChemE: P&ID to live 3D model. Draws the model built by pid-3d-sim.js with three.js (r128) and runs it.
   Layout: the drawing is placed as drawn, with the sheet's vertical axis as height, so the 3D model reads like the P&ID. */
(function () {
  'use strict';
  const root = document.getElementById('p3d');
  if (!root || !window.THREE || !window.PCE_P3D) return;
  const T3 = window.THREE, S = window.PCE_P3D, LNS = window.LNS;
  const $ = s => root.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const hm = t => { const m = Math.floor(t / 60); return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0'); };
  const SC = 0.02;                                    // world units per sheet mm
  const EK = 1.7;                                     // equipment drawn larger than its P&ID symbol, so it reads as 3D
  const SRC = { doc: ['From the drawing', 'doc'], calc: ['Calculated by the model', 'calc'], assumed: ['Assumed default: change it to match your plant', 'assumed'], user: ['Set by you', 'set by you'] };
  const badge = k => '<abbr class="p3-b p3-' + (k === 'user' ? 'user' : k) + '" tabindex="0" title="' + SRC[k][0] + '" aria-label="' + SRC[k][0] + '">' + SRC[k][1] + '</abbr>';
  // update an element's children in place when only the values changed, so focus, clicks and drags survive
  function morph(el, html) {
    const tmp = document.createElement(el.tagName); tmp.innerHTML = html;
    const same = (a, b) => a.nodeType === b.nodeType && a.nodeName === b.nodeName && a.childNodes.length === b.childNodes.length && [...a.childNodes].every((c, i) => same(c, b.childNodes[i]));
    if (!same(el, tmp)) { el.innerHTML = html; return; }
    (function walk(a, b) {
      [...a.childNodes].forEach((c, i) => {
        const d = b.childNodes[i];
        if (c.nodeType === 3) { if (c.nodeValue !== d.nodeValue) c.nodeValue = d.nodeValue; return; }
        if (c.nodeType !== 1) return;
        [...d.attributes].forEach(at => { if (at.name === 'value' && c === document.activeElement) return; if (c.getAttribute(at.name) !== at.value) c.setAttribute(at.name, at.value); });
        if (c.tagName === 'INPUT' && c !== document.activeElement && d.getAttribute('value') != null && c.value !== d.getAttribute('value')) c.value = d.getAttribute('value');
        walk(c, d);
      });
    })(el, tmp);
  }
  let model, doc, docSrc = 'demo', running = true, speed = 10, sel = null, labelsOn = true, xray = true;
  let scene, cam, ren, groups = {}, meshes = [], particles, lineGeo = {}, labels = [], hist = [], train = null, lastAlarmKeys = '';
  const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------------- shell ----------------
  root.innerHTML =
    '<div class="p3-bar">' +
      '<label>Drawing<select id="p3-src"><option value="demo">Demo: steam-heated reactor with condenser</option></select></label>' +
      '<button type="button" class="btn btn-primary" id="p3-run">Pause</button>' +
      '<label>Speed<select id="p3-speed"><option value="1">Real time</option><option value="10" selected>10×</option><option value="60">60×</option></select></label>' +
      '<button type="button" class="btn btn-outline" id="p3-reset">Restart</button>' +
      '<button type="button" class="btn btn-outline" id="p3-fit">Fit view</button>' +
      '<button type="button" class="btn btn-outline" id="p3-lab" aria-pressed="true">Labels</button>' +
      '<button type="button" class="btn btn-outline" id="p3-xray" aria-pressed="true">See inside</button>' +
      '<button type="button" class="btn btn-outline" id="p3-train">Find the fault</button>' +
    '</div>' +
    '<p class="p3-state" id="p3-state"></p><p class="p3-sr" id="p3-live" role="status" aria-live="polite"></p>' +
    '<div class="p3-main">' +
      '<div class="p3-view" id="p3-view"><canvas id="p3-cv" aria-label="3D model of the P&ID. Drag to turn, scroll or pinch to zoom, right-drag or two fingers to pan, click an item to select it."></canvas><div class="p3-labels" id="p3-labels" aria-hidden="true"></div>' +
        '<div class="p3-help">Drag to turn · scroll or pinch to zoom · right-drag or two fingers to pan · click an item</div></div>' +
      '<aside class="p3-side">' +
        '<section class="p3-box" id="p3-sel"></section>' +
        '<section class="p3-box"><h2>Alarms</h2><ul class="p3-alarms" id="p3-alarms"></ul></section>' +
        '<section class="p3-box"><h2>Controllers</h2><div id="p3-loops"></div></section>' +
      '</aside>' +
    '</div>' +
    '<div class="p3-low">' +
      '<section class="p3-box"><h2>What the tool recognised</h2><div id="p3-card"></div></section>' +
      '<section class="p3-box"><h2>Trend <small id="p3-trlab"></small></h2><canvas id="p3-trend" height="160" aria-label="Trend of the selected item"></canvas></section>' +
    '</div>';

  // ---------------- drawing sources ----------------
  function loadDoc() {
    let hand = null, saved = null;
    try { hand = JSON.parse(localStorage.getItem('pcme-pid3d') || 'null'); } catch (e) { hand = null; }
    try { saved = JSON.parse(localStorage.getItem('pcme-sheet-pid') || 'null'); } catch (e) { saved = null; }
    const sel = $('#p3-src');
    if (hand && hand.items && hand.items.length) sel.insertAdjacentHTML('beforeend', '<option value="hand">My drawing: ' + esc(hand.name || 'P&ID') + '</option>');
    else if (saved && saved.items && saved.items.length) sel.insertAdjacentHTML('beforeend', '<option value="saved">My saved drawing: ' + esc(saved.name || 'P&ID') + '</option>');
    const want = /[?&]from=pid/.test(location.search) && hand ? 'hand' : 'demo';
    sel.value = want; docSrc = want;
    return { hand, saved };
  }
  const SOURCES = loadDoc();
  function pickDoc(k) {
    if (k === 'hand' && SOURCES.hand) return SOURCES.hand;
    if (k === 'saved' && SOURCES.saved) return withRoutes(SOURCES.saved);
    return window.PCE_P3D_DEMO;
  }
  // drawings saved without routes get simple square routes between the items
  function withRoutes(d) {
    const c = JSON.parse(JSON.stringify(d)), byId = {};
    c.items.forEach(i => { byId[i.id] = i; });
    c.lines.forEach(l => {
      if (Array.isArray(l.pts) && l.pts.length > 1) return;
      const a = byId[l.a], b = byId[l.b]; if (!a || !b) return;
      const my = (a.y + b.y) / 2;
      l.pts = [[a.x, a.y], [a.x, my], [b.x, my], [b.x, b.y]];
    });
    return c;
  }

  // ---------------- three.js scene ----------------
  const cv = $('#p3-cv'), view = $('#p3-view');
  try { ren = new T3.WebGLRenderer({ canvas: cv, antialias: true, alpha: false }); }
  catch (err) { root.innerHTML = '<p class="p3-nogl">This browser cannot show 3D graphics (WebGL is off or not supported). Try an up-to-date browser with hardware acceleration turned on.</p>'; return; }
  ren.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  ren.setClearColor(0x0B1724, 1);
  scene = new T3.Scene();
  cam = new T3.PerspectiveCamera(40, 1, 0.05, 500);
  scene.add(new T3.HemisphereLight(0xdbe8f5, 0x1a2633, 0.9));
  const sun = new T3.DirectionalLight(0xffffff, 0.8); sun.position.set(8, 14, 10); scene.add(sun);
  const back = new T3.DirectionalLight(0x9fb8d6, 0.35); back.position.set(-10, 4, -8); scene.add(back);
  const orbit = { target: new T3.Vector3(), r: 20, th: 0.5, ph: 1.25 };
  function placeCam() {
    const o = orbit, sp = Math.sin(o.ph);
    cam.position.set(o.target.x + o.r * sp * Math.sin(o.th), o.target.y + o.r * Math.cos(o.ph), o.target.z + o.r * sp * Math.cos(o.th));
    cam.lookAt(o.target);
  }
  function resize() {
    const w = view.clientWidth, h = view.clientHeight;
    ren.setSize(w, h, false); cam.aspect = w / Math.max(1, h); cam.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);

  const mat = (c, o) => new T3.MeshStandardMaterial(Object.assign({ color: c, metalness: 0.35, roughness: 0.55 }, o || {}));
  const W = (x, y) => new T3.Vector3(x * SC, -y * SC, 0);
  function cyl(r1, r2, h, m, seg) { return new T3.Mesh(new T3.CylinderGeometry(r1, r2, h, seg || 24), m); }
  function between(a, b, r, m) {
    const d = new T3.Vector3().subVectors(b, a), len = d.length();
    const g = cyl(r, r, Math.max(0.001, len), m, 10);
    g.position.copy(a).add(d.multiplyScalar(0.5));
    g.quaternion.setFromUnitVectors(new T3.Vector3(0, 1, 0), new T3.Vector3().subVectors(b, a).normalize());
    return g;
  }

  // equipment shapes (shell transparent so the liquid inside is visible)
  function buildEq(e) {
    const g = new T3.Group(); g.position.copy(W(e.x, e.y));
    const k = e.kind === 'junction' || e.d === 'opc' ? 1 : EK, w = e.w * SC * k, h = e.h * SC * k, r = w / 2;
    const shellM = mat(0x9db0c3, { transparent: true, opacity: xray ? 0.28 : 1, depthWrite: !xray, metalness: 0.5, roughness: 0.35 });
    const solid = mat(0x6f8396);
    e.vis = { g, shellM };
    const liquid = (radius, height, y0) => {
      const lm = mat(0xE6B84C, { transparent: true, opacity: 0.85, roughness: 0.3, metalness: 0.05 });
      const lq = cyl(radius * 0.94, radius * 0.94, 1, lm); lq.position.y = y0; g.add(lq);
      e.vis.liq = lq; e.vis.liqH = height; e.vis.liqY0 = y0; e.vis.liqM = lm;
    };
    const d = e.d;
    if (e.kind === 'junction') { g.add(new T3.Mesh(new T3.SphereGeometry(0.08, 12, 8), solid)); }
    else if (d === 'opc') {
      const b = new T3.Mesh(new T3.BoxGeometry(w * 0.9, 0.22, 0.22), mat(e.kind === 'supply' ? 0x3c6e55 : 0x6a4a4a));
      g.add(b); const c = new T3.Mesh(new T3.ConeGeometry(0.16, 0.3, 4), b.material); c.rotation.z = -Math.PI / 2; c.position.x = w * 0.45 + 0.12; g.add(c);
    } else if (['hvessel', 'decanter', 'pfr', 'hx', 'kettle', 'membrane', 'boiler'].includes(d)) {
      const rr = h / 2, L = w - (d === 'boiler' ? 0 : h);
      const sh = cyl(rr, rr, L, shellM); sh.rotation.z = Math.PI / 2; g.add(sh);
      [-1, 1].forEach(s => { const cap = new T3.Mesh(new T3.SphereGeometry(rr, 20, 12), shellM); cap.position.x = s * L / 2; cap.scale.x = 0.5; g.add(cap); });
      if (d === 'boiler') { const ch = cyl(0.14, 0.14, h * 1.6, solid); ch.position.set(L * 0.35, rr + h * 0.8, 0); g.add(ch); }
      if (e.kind === 'vessel') { const lm = mat(0xE6B84C, { transparent: true, opacity: 0.85 }); const lq = new T3.Mesh(new T3.BoxGeometry(L, 1, rr * 1.4), lm); g.add(lq); e.vis.liq = lq; e.vis.liqH = rr * 1.8; e.vis.liqY0 = -rr * 0.9; e.vis.liqM = lm; e.vis.box = true; }
      if (e.kind === 'exch') { for (let i = -2; i <= 2; i++) { const t = cyl(0.025, 0.025, L, mat(0xc9a36a), 6); t.rotation.z = Math.PI / 2; t.position.y = i * rr * 0.3; g.add(t); } }
    } else if (['vhx', 'column', 'packed', 'scrubber', 'extractor', 'evap', 'atfe', 'spray', 'adsorb', 'cfilter', 'phe'].includes(d)) {
      const sh = cyl(r, r, h - w * 0.5, shellM); g.add(sh);
      [-1, 1].forEach(s => { const cap = new T3.Mesh(new T3.SphereGeometry(r, 20, 12), shellM); cap.position.y = s * (h - w * 0.5) / 2; cap.scale.y = 0.5; g.add(cap); });
      if (e.kind === 'exch') for (let i = -2; i <= 2; i++) { const t = cyl(0.025, 0.025, h * 0.8, mat(0xc9a36a), 6); t.position.x = i * r * 0.3; g.add(t); }
      else for (let y = -h / 2 + 0.3; y < h / 2 - 0.3; y += 0.35) { const tr = new T3.Mesh(new T3.TorusGeometry(r * 0.98, 0.015, 6, 24), solid); tr.rotation.x = Math.PI / 2; tr.position.y = y; g.add(tr); }
      if (e.kind === 'vessel') liquid(r, h * 0.9, -h * 0.45);
    } else if (['ct'].includes(d)) {
      const b = new T3.Mesh(new T3.BoxGeometry(w, h * 0.8, w * 0.8), mat(0x5d7487, { transparent: true, opacity: 0.6 })); g.add(b);
      const fan = cyl(w * 0.35, w * 0.35, 0.12, solid); fan.position.y = h * 0.45; g.add(fan); e.vis.fan = fan;
    } else if (['sump', 'clarifier', 'aeration'].includes(d)) {
      const b = new T3.Mesh(new T3.BoxGeometry(w, h, w * 0.6), shellM); g.add(b);
      const lm = mat(0x4C8FC0, { transparent: true, opacity: 0.8 }); const lq = new T3.Mesh(new T3.BoxGeometry(w * 0.96, 1, w * 0.56), lm); g.add(lq);
      e.vis.liq = lq; e.vis.liqH = h * 0.96; e.vis.liqY0 = -h * 0.48; e.vis.liqM = lm; e.vis.box = true;
    } else if (e.kind === 'vessel' || ['tank', 'vessel', 'reactor', 'autoclave', 'jvessel', 'cryst', 'anfd', 'fbd', 'rcvd', 'centrifuge', 'tray', 'blender'].includes(d)) {
      const body = h - (d === 'tank' ? 0.2 * h : w * 0.5);
      const sh = cyl(r, r, body, shellM); g.add(sh);
      if (d === 'tank') { const roof = new T3.Mesh(new T3.ConeGeometry(r, 0.2 * h, 24), shellM); roof.position.y = body / 2 + 0.1 * h; g.add(roof); }
      else [-1, 1].forEach(s => { const cap = new T3.Mesh(new T3.SphereGeometry(r, 20, 12), shellM); cap.position.y = s * body / 2; cap.scale.y = 0.5; g.add(cap); });
      if (e.jacket) {
        const jm = mat(0x7d8fa1, { transparent: true, opacity: 0.35, side: T3.DoubleSide, depthWrite: false });
        const jk = cyl(r * 1.12, r * 1.12, body * 0.75, jm, 28); jk.position.y = -body * 0.12; g.add(jk); e.vis.jk = jk; e.vis.jkM = jm;
        const fm = mat(0x3a6fa8, { transparent: true, opacity: 0.55, depthWrite: false });
        const fl = cyl(r * 1.1, r * 1.1, 1, fm, 28); fl.position.y = -body * 0.12 - body * 0.375; g.add(fl); e.vis.flood = fl; e.vis.floodH = body * 0.75; e.vis.floodY0 = -body * 0.12 - body * 0.375;
        // agitator: motor, shaft and blades
        const mot = new T3.Mesh(new T3.BoxGeometry(r * 0.5, 0.35, r * 0.5), solid); mot.position.y = body / 2 + r * 0.5 + 0.2; g.add(mot);
        const shaft = cyl(0.03, 0.03, body * 0.9, solid, 8); shaft.position.y = 0.05; g.add(shaft);
        const imp = new T3.Group(); imp.position.y = -body * 0.35;
        [0, 1].forEach(k => { const bl = new T3.Mesh(new T3.BoxGeometry(r * 1.1, 0.04, 0.14), solid); bl.rotation.y = k * Math.PI / 2; imp.add(bl); });
        g.add(imp); e.vis.imp = imp;
      }
      if (e.kind === 'vessel') liquid(r, body + (d === 'tank' ? 0 : w * 0.3), -body / 2 - (d === 'tank' ? 0 : w * 0.15));
    } else {
      const b = new T3.Mesh(new T3.BoxGeometry(w, h, w * 0.6), solid); g.add(b);
    }
    g.traverse(o => { o.userData.pick = { type: 'eq', id: e.id }; });
    scene.add(g); groups[e.id] = g;
  }

  // polyline helpers
  function polyPts(ln) {
    const zOff = ln.phase === 'steam' || ln.phase === 'cond' ? 0.12 : ln.util ? -0.12 : 0;
    return ln.pts.map(p => { const v = W(p[0], p[1]); v.z = zOff; return v; });
  }
  function along(pts, t) {
    let L = 0; const seg = [];
    for (let i = 1; i < pts.length; i++) { const l = pts[i].distanceTo(pts[i - 1]); seg.push(l); L += l; }
    let s = Math.max(0, Math.min(1, t)) * L;
    for (let i = 1; i < pts.length; i++) {
      if (s <= seg[i - 1] || i === pts.length - 1) { const f = seg[i - 1] ? Math.min(1, s / seg[i - 1]) : 0; return { p: new T3.Vector3().lerpVectors(pts[i - 1], pts[i], f), dir: new T3.Vector3().subVectors(pts[i], pts[i - 1]).normalize() }; }
      s -= seg[i - 1];
    }
    return { p: pts[0].clone(), dir: new T3.Vector3(1, 0, 0) };
  }
  function buildLine(ln) {
    const pts = polyPts(ln), col = new T3.Color(ln.col);
    const pm = mat(col, { metalness: 0.4, roughness: 0.5, emissive: col, emissiveIntensity: 0.05 });
    const g = new T3.Group();
    const rad = ln.phase === 'gas' ? 0.045 : 0.06;
    for (let i = 1; i < pts.length; i++) g.add(between(pts[i - 1], pts[i], rad, pm));
    for (let i = 1; i < pts.length - 1; i++) { const s = new T3.Mesh(new T3.SphereGeometry(rad, 10, 8), pm); s.position.copy(pts[i]); g.add(s); }
    g.traverse(o => { o.userData.pick = { type: 'line', id: ln.id }; });
    scene.add(g); groups[ln.id] = g;
    let L = 0; for (let i = 1; i < pts.length; i++) L += pts[i].distanceTo(pts[i - 1]);
    lineGeo[ln.id] = { pts, L, pm, col };
    ln.comps.forEach(c => buildComp(ln, c, pts));
  }
  function buildComp(ln, c, pts) {
    const a = along(pts, c.t), g = new T3.Group(); g.position.copy(a.p);
    g.quaternion.setFromUnitVectors(new T3.Vector3(1, 0, 0), a.dir);
    const body = mat(0x9fb2c4);
    if (c.type === 'pump') {
      const cas = cyl(0.2, 0.2, 0.16, body); cas.rotation.x = Math.PI / 2; g.add(cas);
      const mo = cyl(0.12, 0.12, 0.4, mat(0x4f6f8f)); mo.rotation.x = Math.PI / 2; mo.position.z = -0.3; g.add(mo);
      const ring = new T3.Mesh(new T3.TorusGeometry(0.22, 0.03, 6, 20), mat(0x7FD1AE, { emissive: 0x7FD1AE, emissiveIntensity: 0.4 })); g.add(ring);
      c.vis = { ring, body: cas };
    } else if (c.type === 'valve' || c.type === 'cv' || c.type === 'prv' || c.k === 'check') {
      const vm = mat(0x7FD1AE);
      const c1 = new T3.Mesh(new T3.ConeGeometry(0.12, 0.2, 12), vm); c1.rotation.z = Math.PI / 2; c1.position.x = -0.1; g.add(c1);
      if (c.k !== 'check') { const c2 = new T3.Mesh(new T3.ConeGeometry(0.12, 0.2, 12), vm); c2.rotation.z = -Math.PI / 2; c2.position.x = 0.1; g.add(c2); }
      if (c.type === 'cv' || c.k === 'onoff' || c.k === 'solenoid') {
        const st = cyl(0.02, 0.02, 0.22, body, 6); st.position.y = 0.14; g.add(st);
        const act = new T3.Mesh(new T3.SphereGeometry(0.14, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xd9dee4)); act.position.y = 0.25; g.add(act);
      }
      if (c.type === 'prv') { const sp = new T3.Mesh(new T3.BoxGeometry(0.1, 0.24, 0.1), body); sp.position.y = 0.17; g.add(sp); }
      c.vis = { vm };
    } else if (c.type === 'trap') {
      const b = new T3.Mesh(new T3.BoxGeometry(0.22, 0.22, 0.2), mat(0x9a7f62)); g.add(b); c.vis = { vm: b.material };
    } else {
      const b = cyl(0.09, 0.09, 0.24, body, 12); b.rotation.z = Math.PI / 2; g.add(b);
    }
    g.traverse(o => { o.userData.pick = { type: 'comp', id: c.id }; });
    scene.add(g); groups[c.id] = g;
  }
  function instPos(q) {
    if (q.eq) { const e = model.eq[q.eq]; const p = W(e.x + q.dx * 1.25, e.y + q.dy * 1.25); p.z = e.w * SC * EK * 0.6; return p; }
    const l = model.lines.find(x => x.id === q.line); const a = along(polyPts(l), q.t); const p = a.p.clone().add(new T3.Vector3(q.dx * SC, -q.dy * SC, 0.3)); return p;
  }
  function buildInst(q) {
    const p = instPos(q), ctl = /IC$/.test(q.k), sw = /S[HL]$/.test(q.k), rel = q.k === 'PSV' || q.k === 'RD';
    const m = mat(ctl ? 0xE8C468 : sw ? 0xFF8A8E : rel ? 0xd28b6a : 0xd5dee7, { emissive: ctl ? 0x553f10 : 0x000000 });
    const b = new T3.Mesh(rel ? new T3.ConeGeometry(0.12, 0.3, 10) : new T3.SphereGeometry(0.13, 16, 10), m); b.position.copy(p);
    b.userData.pick = { type: 'inst', id: q.id }; scene.add(b); groups[q.id] = b; q.vm = m;
    // a thin tap line back to what it measures
    const host = q.eq ? W(model.eq[q.eq].x, model.eq[q.eq].y) : along(polyPts(model.lines.find(x => x.id === q.line)), q.t).p;
    const tap = between(p, host, 0.008, mat(0x8FA5BA)); scene.add(tap);
  }

  // flow particles: one instanced mesh for every line
  function buildParticles() {
    const n = model.lines.reduce((s, l) => s + Math.max(2, Math.round(lineGeo[l.id].L / 0.5)), 0);
    particles = new T3.InstancedMesh(new T3.SphereGeometry(0.035, 6, 4), new T3.MeshBasicMaterial({ color: 0xffffff }), n);
    particles.instanceMatrix.setUsage(T3.DynamicDrawUsage);
    if (particles.instanceColor === undefined || particles.instanceColor === null) particles.instanceColor = new T3.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    let k = 0; const col = new T3.Color();
    model.lines.forEach(l => { const cnt = Math.max(2, Math.round(lineGeo[l.id].L / 0.5)); lineGeo[l.id].p0 = k; lineGeo[l.id].pn = cnt; lineGeo[l.id].ph = 0; col.set(l.col).offsetHSL(0, 0, 0.25); for (let i = 0; i < cnt; i++) particles.setColorAt(k + i, col); k += cnt; });
    scene.add(particles);
  }
  const dummy = new T3.Object3D();
  function updateParticles(dtReal) {
    model.lines.forEach(l => {
      const G = lineGeo[l.id], q = l.Qnom ? Math.min(1.5, (l.Q || 0) / l.Qnom) : (l.Q > 0 ? 1 : 0);
      const flowing = (l.Q || 0) > 1e-3;
      if (!prefersReduced) G.ph = (G.ph + dtReal * (0.25 + 0.6 * q) / Math.max(0.5, G.L) * 3) % 1;
      for (let i = 0; i < G.pn; i++) {
        if (!flowing) { dummy.position.set(0, -999, 0); dummy.scale.setScalar(0.001); }
        else { const a = along(G.pts, (i / G.pn + G.ph) % 1); dummy.position.copy(a.p); dummy.scale.setScalar(1); }
        dummy.updateMatrix(); particles.setMatrixAt(G.p0 + i, dummy.matrix);
      }
      G.pm.emissiveIntensity = flowing ? 0.35 : 0.04;
    });
    particles.instanceMatrix.needsUpdate = true;
  }

  // floor grid
  let grid = null;
  function buildScene() {
    while (scene.children.length > 3) {
      const o = scene.children[scene.children.length - 1]; scene.remove(o);
      o.traverse(x => { if (x.geometry) x.geometry.dispose(); if (x.material) (Array.isArray(x.material) ? x.material : [x.material]).forEach(mt => mt.dispose()); });
    }
    groups = {}; lineGeo = {}; labels = [];
    Object.values(model.eq).forEach(buildEq);
    model.lines.forEach(buildLine);
    model.inst.forEach(buildInst);
    buildParticles();
    const box = new T3.Box3(); Object.values(groups).forEach(g => box.expandByObject(g));
    grid = new T3.GridHelper(Math.max(10, box.max.x - box.min.x + 2), 24, 0x24405e, 0x172b40);
    grid.position.set((box.min.x + box.max.x) / 2, box.min.y - 0.6, 0); scene.add(grid);
    model.box = box;
    buildLabels(); fit();
  }
  function fit() {
    const b = model.box, c = new T3.Vector3(); b.getCenter(c);
    const sz = b.getSize(new T3.Vector3()), asp = Math.max(0.6, cam.aspect || 1.6);
    orbit.target.copy(c); orbit.th = 0.28; orbit.ph = 1.4;
    orbit.r = Math.max(sz.x / asp, sz.y) * 1.08 / Math.tan(cam.fov * Math.PI / 360) / 2 + 1;
    placeCam();
  }

  // ---------------- labels (HTML, projected each frame) ----------------
  function buildLabels() {
    const box = $('#p3-labels'); box.innerHTML = '';
    const add = (cls, pos, id) => { const d = document.createElement('div'); d.className = 'p3-lab ' + cls; box.appendChild(d); labels.push({ d, pos, id }); return d; };
    Object.values(model.eq).forEach(e => {
      if (e.kind === 'junction') return;
      const p = W(e.x, e.y - e.h * (e.d === 'opc' ? 1 : EK) / 2 - (e.d === 'opc' ? 10 : 6)); add('eq' + (e.d === 'opc' ? ' opc' : ''), p, e.id);
    });
    model.inst.forEach(q => { const p = instPos(q).add(new T3.Vector3(0, 0.22, 0)); const d = add('in', p, q.id); d.dataset.ctl = /IC$/.test(q.k) ? '1' : ''; });
  }
  const proj = new T3.Vector3();
  function drawLabels() {
    const w = view.clientWidth, h = view.clientHeight;
    labels.forEach(L => {
      if (!labelsOn || (L.d.classList.contains('in') && !L.d.dataset.ctl && !(sel && sel.id === L.id) && !L.d.classList.contains('alarm'))) { L.d.style.display = 'none'; return; }
      proj.copy(L.pos).project(cam);
      if (proj.z > 1) { L.d.style.display = 'none'; return; }
      L.d.style.display = '';
      L.sx = (proj.x + 1) / 2 * w; L.sy = (1 - proj.y) / 2 * h;
      L.d.classList.toggle('sel', !!(sel && sel.id === L.id));
    });
    // nudge overlapping labels apart: equipment first, then controllers
    const placed = [];
    labels.filter(L => L.d.style.display !== 'none').sort((a, b) => (a.d.classList.contains('in') ? 1 : 0) - (b.d.classList.contains('in') ? 1 : 0)).forEach(L => {
      const bw = L.bw || (L.bw = L.d.offsetWidth), bh = L.bh || (L.bh = L.d.offsetHeight);
      let x = L.sx - bw / 2, y = L.sy - bh;
      for (let k = 0; k < 6; k++) {
        const hit = placed.find(r => x < r.x + r.w && x + bw > r.x && y < r.y + r.h && y + bh > r.y);
        if (!hit) break;
        y = hit.y - bh - 2;
      }
      placed.push({ x, y, w: bw, h: bh });
      L.d.style.transform = 'translate(' + x.toFixed(0) + 'px,' + y.toFixed(0) + 'px)';
    });
  }
  function labelText() {
    labels.forEach(L => {
      L.bw = L.bh = 0;
      const e = model.eq[L.id];
      if (e) {
        const alarm = Object.keys(model.alarms).some(k => k.endsWith(e.id));
        let t = '<b>' + esc(e.tag || '') + '</b> ' + esc(e.name || '');
        if (e.kind === 'vessel') t += '<span>' + (e.lvl * 100).toFixed(0) + ' % · ' + e.T.toFixed(0) + ' °C' + (e.open ? '' : ' · ' + e.P.toFixed(2) + ' bar g') + '</span>';
        if (e.kind === 'exch') t += '<span>' + (e.duty ? (e.duty).toFixed(0) + ' kW' : 'idle') + '</span>';
        if (e.kind === 'supply' && model.faults[e.id] === 'lost') t += '<span class="bad">supply lost</span>';
        L.d.innerHTML = t; L.d.classList.toggle('alarm', alarm); return;
      }
      const q = model.inst.find(x => x.id === L.id); if (!q) return;
      const loop = model.loops.find(x => x.id === q.id);
      let v = q.val != null ? fmtVal(q) : (q.k === 'PSV' || q.k === 'RD' ? (model.eq[q.eq] && model.eq[q.eq].relieved ? 'lifted' : 'shut') : q.state != null ? (q.state ? 'tripped' : 'normal') : '');
      L.d.innerHTML = '<b>' + esc(q.tag) + '</b>' + (v !== '' ? '<span>' + esc(v) + (loop ? ' → ' + esc(String(loop.sp)) : '') + '</span>' : '');
      L.d.classList.toggle('alarm', !!q.state || (q.frozen != null && !!train && train.found));
    });
  }
  function fmtVal(q) {
    const v = q.val; if (v == null || !isFinite(v)) return '';
    const u = { L: ' %', T: ' °C', P: ' bar g' }[q.v];
    if (q.v === 'F') { const l = model.lines.find(x => x.id === q.line) || model.lines.find(x => x.id === (model.loops.find(y => y.id === q.id) || {}).via); return v.toFixed(1) + ' ' + (l ? l.unit : ''); }
    return (q.v === 'P' ? v.toFixed(2) : v.toFixed(q.v === 'L' ? 0 : 1)) + (u || '');
  }

  // ---------------- per-frame visual state ----------------
  const RED = new T3.Color(0xFF6B6B), GREEN = new T3.Color(0x7FD1AE), AMBER = new T3.Color(0xE8C468), GREY = new T3.Color(0x7a8794);
  function visState(tReal) {
    Object.values(model.eq).forEach(e => {
      const v = e.vis; if (!v) return;
      if (v.liq) {
        const hh = Math.max(0.001, Math.min(1, e.lvl)) * v.liqH;
        v.liq.scale.y = hh; v.liq.position.y = v.liqY0 + hh / 2; v.liq.visible = e.lvl > 0.003;
        v.liqM.color.setHSL(0.11 - Math.min(0.1, Math.max(0, e.T - 40) / 600), 0.7, 0.55);
      }
      if (v.flood) { const f = e.jacket.flood; v.flood.scale.y = Math.max(0.001, f * v.floodH); v.flood.position.y = v.floodY0 + f * v.floodH / 2; v.flood.visible = f > 0.02; }
      if (v.jkM) {
        const st = e.ins.filter(l => l.phase === 'steam').reduce((s, l) => s + l.Q, 0), cw = e.ins.filter(l => l.util === 'cool').reduce((s, l) => s + l.Q, 0);
        v.jkM.color.set(st > 1 ? 0xd9534f : cw > 0.1 ? 0x3E8ED0 : 0x7d8fa1); v.jkM.opacity = st > 1 || cw > 0.1 ? 0.5 : 0.3;
      }
      if (v.imp && !prefersReduced) v.imp.rotation.y = tReal * 4;
      if (v.fan && !prefersReduced) v.fan.rotation.y = tReal * 3;
      v.shellM.opacity = xray ? 0.28 : 1; v.shellM.transparent = xray; v.shellM.depthWrite = !xray;
      const alarm = Object.keys(model.alarms).some(k => k.endsWith(e.id));
      v.shellM.emissive = v.shellM.emissive || new T3.Color(); v.shellM.emissive.set(alarm ? 0x5a1418 : sel && sel.id === e.id ? 0x2a3f55 : 0x000000);
    });
    model.comps.forEach(c => {
      if (!c.vis) return;
      const f = model.faults[c.id];
      if (c.type === 'pump') { const on = c.run && f !== 'trip'; c.vis.ring.material.color.copy(on ? GREEN : RED); c.vis.ring.material.emissive.copy(on ? GREEN : RED); if (on && !prefersReduced) c.vis.ring.rotation.z = tReal * 6; }
      else if (c.vis.vm) {
        const o = c.type === 'cv' ? (f === 'closed' ? 0 : f === 'stuck' ? c.stuckAt / 100 : c.pos / 100) : c.type === 'trap' ? (f === 'closed' ? 0 : 1) : (c.k === 'check' ? 1 : (f === 'closed' ? 0 : c.open ? 1 : 0));
        c.vis.vm.color.copy(o <= 0.01 ? RED : o >= 0.99 ? GREEN : AMBER);
      }
    });
    model.inst.forEach(q => { if (q.vm) q.vm.emissive && q.vm.emissive.set(q.state ? 0x7a1f22 : sel && sel.id === q.id ? 0x3a4f20 : (/IC$/.test(q.k) ? 0x553f10 : 0x000000)); });
  }

  // ---------------- camera input ----------------
  const ptrs = new Map(); let drag = null, moved = 0;
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); drag = { btn: e.button, x: e.clientX, y: e.clientY }; moved = 0; });
  cv.addEventListener('pointermove', e => {
    if (!ptrs.has(e.pointerId)) return;
    const p = ptrs.get(e.pointerId), dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
    if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()], dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (drag.pd) orbit.r = Math.max(2, Math.min(200, orbit.r * drag.pd / Math.max(1, dist)));
      drag.pd = dist; pan(dx / 2, dy / 2);
    } else if (drag && (drag.btn === 2 || drag.btn === 1 || e.shiftKey)) pan(dx, dy);
    else { orbit.th -= dx * 0.006; orbit.ph = Math.max(0.15, Math.min(Math.PI - 0.15, orbit.ph - dy * 0.006)); }
    placeCam();
  });
  const endPtr = e => { ptrs.delete(e.pointerId); if (!ptrs.size) { if (moved < 6 && drag && drag.btn === 0) pick(e); drag = null; } else if (drag) drag.pd = null; };
  cv.addEventListener('pointerup', endPtr); cv.addEventListener('pointercancel', e => ptrs.delete(e.pointerId));
  cv.addEventListener('wheel', e => { e.preventDefault(); orbit.r = Math.max(2, Math.min(200, orbit.r * (e.deltaY > 0 ? 1.1 : 0.9))); placeCam(); }, { passive: false });
  function pan(dx, dy) {
    const k = orbit.r * 0.0016, right = new T3.Vector3().setFromMatrixColumn(cam.matrix, 0), up = new T3.Vector3().setFromMatrixColumn(cam.matrix, 1);
    orbit.target.add(right.multiplyScalar(-dx * k)).add(up.multiplyScalar(dy * k));
  }
  const ray = new T3.Raycaster();
  function pick(e) {
    const r = cv.getBoundingClientRect(), v = new T3.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
    ray.setFromCamera(v, cam);
    const hit = ray.intersectObjects(Object.values(groups), true).find(h => h.object.userData.pick);
    select(hit ? hit.object.userData.pick : null);
  }
  cv.tabIndex = 0;
  cv.addEventListener('keydown', e => {
    const k = e.key; let used = true;
    if (k === 'ArrowLeft') orbit.th += 0.1; else if (k === 'ArrowRight') orbit.th -= 0.1;
    else if (k === 'ArrowUp') orbit.ph = Math.max(0.15, orbit.ph - 0.1); else if (k === 'ArrowDown') orbit.ph = Math.min(Math.PI - 0.15, orbit.ph + 0.1);
    else if (k === '+' || k === '=') orbit.r *= 0.9; else if (k === '-') orbit.r *= 1.1; else used = false;
    if (used) { e.preventDefault(); placeCam(); }
  });

  // ---------------- side panel ----------------
  function select(p) { sel = p; hist = []; panel(true); }
  function lineOf(id) { return model.lines.find(l => l.id === id); }
  function panel(full) {
    const box = $('#p3-sel');
    const set = html => { if (full) box.innerHTML = html; else morph(box, html); };
    if (!sel) {
      if (!full && box.querySelector('#p3-pick')) return;
      box.innerHTML = '<h2>Select an item</h2><p class="p3-hint">Click a vessel, line, valve, pump or instrument in the 3D view, or pick one here.</p><label class="p3-f">Item<select id="p3-pick"><option value="">Choose…</option>' +
        Object.values(model.eq).filter(e => e.kind !== 'junction').map(e => '<option value="eq|' + e.id + '">' + esc((e.tag ? e.tag + ' ' : '') + e.name) + '</option>').join('') +
        model.comps.filter(c => c.type !== 'passive').map(c => '<option value="comp|' + c.id + '">' + esc((c.tag ? c.tag + ' ' : '') + c.kindName + ' on ' + (lineOf(c.line).no || lineOf(c.line).svcName)) + '</option>').join('') +
        model.inst.map(q => '<option value="inst|' + q.id + '">' + esc(q.tag) + '</option>').join('') + '</select></label>';
      return;
    }
    let h = '';
    const close = '<button type="button" class="p3-x" id="p3-unsel" aria-label="Close">×</button>';
    const fbtn = (id, list) => list.length ? '<div class="p3-row"><span class="p3-k">Fault</span>' + list.map(f => '<button type="button" class="p3-btn' + (model.faults[id] === f.f ? ' on' : '') + '" data-fault="' + id + '|' + f.f + '">' + esc(f.lab) + '</button>').join('') + (model.faults[id] ? '<button type="button" class="p3-btn" data-fault="' + id + '|">Clear</button>' : '') + '</div>' : '';
    if (sel.type === 'eq') {
      const e = model.eq[sel.id];
      h = '<h2>' + esc((e.tag ? e.tag + ' ' : '') + e.name) + close + '</h2><p class="p3-hint">' + esc(e.typeName) + '</p><dl class="p3-dl">';
      if (e.kind === 'vessel') {
        h += '<dt>Working volume</dt><dd><input type="number" min="0.1" step="0.1" data-set="V" value="' + e.V + '"> m³ ' + badge(e.src.V) + '</dd>' +
          '<dt>Level</dt><dd>' + (e.lvl * 100).toFixed(1) + ' % ' + badge('calc') + ' <button type="button" class="p3-btn" data-setlvl="1">Set</button></dd>' +
          '<dt>Temperature</dt><dd>' + e.T.toFixed(1) + ' °C ' + badge('calc') + '</dd>' +
          (e.open ? '<dt>Pressure</dt><dd>atmospheric ' + badge('assumed') + '</dd>' : '<dt>Pressure</dt><dd>' + e.P.toFixed(2) + ' bar g ' + badge('calc') + '</dd>') +
          (e.jacket ? '<dt>Jacket flooded</dt><dd>' + (e.jacket.flood * 100).toFixed(0) + ' % ' + badge('calc') + '</dd>' : '') +
          (e.vap ? '<dt>Boiling off</dt><dd>' + e.vap.toFixed(0) + ' kg/h ' + badge('calc') + '</dd>' : '');
      } else if (e.kind === 'exch') {
        h += '<dt>Duty</dt><dd>' + (e.duty || 0).toFixed(0) + ' kW ' + badge('calc') + '</dd><dt>Cooling water in</dt><dd>' + (e.cwIn || 0).toFixed(1) + ' m³/h ' + badge('calc') + '</dd><dt>Cooling water out</dt><dd>' + e.Tout.toFixed(1) + ' °C ' + badge('calc') + '</dd>';
      } else if (e.kind === 'supply') h += '<dt>Supply</dt><dd>' + (model.faults[e.id] === 'lost' ? 'lost' : 'available') + ' ' + badge('assumed') + '</dd>';
      else if (e.kind === 'sink') h += '<dt>Destination</dt><dd>takes whatever arrives ' + badge('assumed') + '</dd>';
      h += '<dt>Capacity on drawing</dt><dd>' + (e.cap ? esc(e.cap) + ' ' + badge('doc') : '–') + '</dd></dl>';
      h += '<p class="p3-hint">Connected: ' + e.ins.concat(e.outs).map(l => '<button type="button" class="p3-link" data-sel="line|' + l.id + '">' + esc(l.no || l.svcName) + '</button>').join(' ') + '</p>';
      if (e.kind === 'supply' && e.outs.length) h += fbtn(e.id, [{ f: 'lost', lab: 'Lose this supply' }]);
    } else if (sel.type === 'line') {
      const l = lineOf(sel.id);
      h = '<h2>' + esc(l.no || 'Line') + close + '</h2><p class="p3-hint">' + esc(l.svcName) + ' ' + badge('doc') + ', from ' + esc(nameOf(l.a)) + ' to ' + esc(nameOf(l.b)) + '</p><dl class="p3-dl">' +
        '<dt>Flow now</dt><dd>' + (l.Q || 0).toFixed(1) + ' ' + l.unit + ' ' + badge('calc') + '</dd>' +
        (l.vapour ? '' : '<dt>Design flow</dt><dd><input type="number" min="0.1" step="0.1" data-set="Qnom" value="' + l.Qnom + '"> ' + l.unit + ' ' + badge(l.src.Qnom) + '</dd>') +
        '<dt>Valves open</dt><dd>' + ((l.open != null ? l.open : 1) * 100).toFixed(0) + ' % ' + badge('calc') + '</dd></dl>' +
        '<p class="p3-hint">On this line: ' + (l.comps.map(c => '<button type="button" class="p3-link" data-sel="comp|' + c.id + '">' + esc((c.tag ? c.tag + ' ' : '') + c.kindName) + '</button>').join(' ') || 'nothing') + '</p>';
    } else if (sel.type === 'comp') {
      const c = model.comps.find(x => x.id === sel.id), l = lineOf(c.line), loop = c.loop && model.loops.find(L => L.id === c.loop);
      h = '<h2>' + esc((c.tag ? c.tag + ' ' : '') + c.kindName) + close + '</h2><p class="p3-hint">On ' + esc(l.no || l.svcName) + ' ' + badge('doc') + '</p><dl class="p3-dl">';
      if (c.type === 'pump') h += '<dt>State</dt><dd>' + (model.faults[c.id] === 'trip' ? 'tripped' : c.run ? 'running' : 'stopped') + ' ' + badge(c.src === 'user' ? 'user' : c.src === 'assumed' && !loop ? 'assumed' : 'calc') + '</dd></dl><div class="p3-row"><button type="button" class="p3-btn" data-pump="' + c.id + '">' + (c.run ? 'Stop' : 'Start') + '</button></div>';
      else if (c.type === 'cv') h += '<dt>Position</dt><dd>' + (model.faults[c.id] === 'stuck' ? c.stuckAt : c.pos).toFixed(0) + ' % open ' + badge('calc') + '</dd><dt>Moved by</dt><dd>' + (loop ? esc(loop.tag) : 'nobody: set it by hand') + '</dd></dl>' + (loop ? '' : '<label class="p3-f">Position by hand<input type="range" min="0" max="100" value="' + c.pos + '" data-cvpos="' + c.id + '"></label>');
      else if (c.type === 'valve' || c.type === 'prv') h += '<dt>State</dt><dd>' + (c.open ? 'open' : 'closed') + ' ' + badge('assumed') + '</dd></dl><div class="p3-row"><button type="button" class="p3-btn" data-valve="' + c.id + '">' + (c.open ? 'Close' : 'Open') + '</button></div>';
      else if (c.type === 'trap') h += '<dt>State</dt><dd>' + (model.faults[c.id] === 'closed' ? 'failed closed' : model.faults[c.id] === 'open' ? 'passing steam' : 'draining condensate') + '</dd></dl>';
      else h += '<dt>Effect</dt><dd>shown only</dd></dl>';
      const fl = S.faultList(model).filter(f => f.id === c.id).map(f => ({ f: f.f, lab: { trip: 'Trip', stuck: 'Stick', closed: c.type === 'valve' ? 'Shut by mistake' : 'Fail closed', open: 'Fail open', blocked: 'Block' }[f.f] }));
      h += fbtn(c.id, fl);
    } else if (sel.type === 'inst') {
      const q = model.inst.find(x => x.id === sel.id), loop = model.loops.find(L => L.id === q.id);
      h = '<h2>' + esc(q.tag) + close + '</h2><p class="p3-hint">' + esc((LNS && typeof LNS.INST[q.k] === 'string' ? LNS.INST[q.k] : (LNS && LNS.INST[q.k] && LNS.INST[q.k].n)) || q.k) + ' ' + badge('doc') + '</p><dl class="p3-dl"><dt>Reading</dt><dd>' + (fmtVal(q) || '–') + ' ' + badge('calc') + (q.frozen != null ? ' <b class="bad">frozen</b>' : '') + '</dd>';
      if (loop) {
        const fe = loop.fe && model.comps.find(c => c.id === loop.fe);
        h += '<dt>Moves</dt><dd>' + (fe ? esc((fe.tag || fe.kindName) + (loop.onoff ? ' (on/off)' : '')) + ' ' + badge('calc') : 'nothing') + '</dd>' +
          (fe ? '<dt>Action</dt><dd>' + (loop.dir > 0 ? 'opens as the measurement falls' : 'opens as the measurement rises') + ' ' + badge('calc') + '</dd>' : '') +
          '<dt>Set point</dt><dd><input type="number" step="any" data-loop="sp" value="' + loop.sp + '"> ' + esc(loop.unit || '') + ' ' + badge(loop.src.sp) + '</dd>' +
          '<dt>Output</dt><dd>' + loop.out.toFixed(0) + ' % ' + badge('calc') + '</dd>' +
          '<dt>Gain, Kc</dt><dd><input type="number" step="any" min="0" data-loop="kc" value="' + loop.kc + '"> ' + badge(loop.src.tune) + '</dd>' +
          '<dt>Integral time</dt><dd><input type="number" step="any" min="0.05" data-loop="ti" value="' + loop.ti + '"> min ' + badge(loop.src.tune) + '</dd></dl>' +
          '<div class="p3-row"><button type="button" class="p3-btn' + (loop.mode === 'auto' ? ' on' : '') + '" data-mode="auto">Auto</button><button type="button" class="p3-btn' + (loop.mode === 'man' ? ' on' : '') + '" data-mode="man">Manual</button></div>' +
          (loop.mode === 'man' ? '<label class="p3-f">Output by hand<input type="range" min="0" max="100" value="' + loop.out.toFixed(0) + '" data-loop="out"></label>' : '') +
          (loop.note ? '<p class="p3-hint">' + esc(loop.note) + '</p>' : '');
      } else h += '</dl>' + (q.k === 'AT' || q.k === 'AE' ? '<p class="p3-hint">Analysers are shown but not simulated.</p>' : '');
      const fl = S.faultList(model).filter(f => f.id === q.id).map(f => ({ f: f.f, lab: 'Freeze reading' }));
      h += fbtn(q.id, fl);
    }
    if (train && !train.found) h += '<div class="p3-row"><button type="button" class="btn btn-primary" id="p3-blame">This is the fault</button></div>';
    if (box.querySelector('.p3-setl') && !full) return drawTrend();
    set(h);
    drawTrend();
  }
  function nameOf(id) { const e = model.eq[id]; return e ? (e.tag ? e.tag + ' ' : '') + (e.name || '') : ''; }
  function selValue() {
    if (!sel) return null;
    if (sel.type === 'eq') { const e = model.eq[sel.id]; return e.kind === 'vessel' ? [e.T, 'Temperature, °C', e.lvl * 100, 'Level, %'] : e.kind === 'exch' ? [e.duty || 0, 'Duty, kW'] : null; }
    if (sel.type === 'line') { const l = lineOf(sel.id); return [l.Q || 0, 'Flow, ' + l.unit]; }
    if (sel.type === 'comp') { const c = model.comps.find(x => x.id === sel.id); if (c.type === 'cv') return [c.pos, 'Valve position, %']; const l = lineOf(c.line); return [l.Q || 0, 'Flow, ' + l.unit]; }
    if (sel.type === 'inst') { const q = model.inst.find(x => x.id === sel.id), L = model.loops.find(x => x.id === q.id); return q.val != null ? (L ? [q.val, 'Measurement', L.out, 'Output, %', L.sp, 'Set point'] : [q.val, 'Reading']) : null; }
    return null;
  }
  function drawTrend() {
    const c = $('#p3-trend'), w = c.clientWidth || 300, h = 160, dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = w * dpr; c.height = h * dpr; const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const sv = selValue();
    $('#p3-trlab').textContent = sv ? (sel.type === 'eq' ? nameOf(sel.id) : '') + ' ' + sv.filter((x, i) => i % 2).join(' / ') : 'select an item';
    if (!hist.length) { g.fillStyle = '#8FA5BA'; g.font = '13px sans-serif'; g.fillText(sv ? 'Collecting…' : 'Select an item to see its trend.', 10, 24); return; }
    const n = (hist[0].v.length) / 2, cols = ['#7FB8E8', '#F2A65A', '#7FD1AE'];
    for (let s = 0; s < n; s++) {
      const vals = hist.map(p => p.v[s * 2]), lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1;
      g.strokeStyle = cols[s]; g.lineWidth = 2; g.beginPath();
      hist.forEach((p, i) => { const x = 36 + (w - 44) * i / Math.max(1, hist.length - 1), y = h - 18 - (h - 30) * (p.v[s * 2] - lo) / span; i ? g.lineTo(x, y) : g.moveTo(x, y); });
      g.stroke(); g.fillStyle = cols[s]; g.font = '12px sans-serif'; g.fillText(hist[hist.length - 1].v[s * 2 + 1] + ': ' + (+hist[hist.length - 1].v[s * 2]).toFixed(1) + '  (' + lo.toFixed(1) + ' to ' + hi.toFixed(1) + ')', 38, 14 + s * 14);
    }
    g.fillStyle = '#8FA5BA'; g.font = '11px sans-serif'; g.fillText(hm(hist[0].t), 36, h - 4); g.fillText(hm(hist[hist.length - 1].t), w - 40, h - 4);
  }
  function loopsPanel() {
    morph($('#p3-loops'), model.loops.length ? '<table class="p3-tab"><thead><tr><th>Loop</th><th>Measured</th><th>Set point</th><th>Output</th><th>Mode</th></tr></thead><tbody>' + model.loops.map(L => '<tr><td><button type="button" class="p3-link" data-sel="inst|' + L.id + '">' + esc(L.tag) + '</button></td><td>' + (L.pvNow != null ? (+L.pvNow).toFixed(L.var === 'P' ? 2 : 1) : '–') + '</td><td>' + L.sp + ' ' + esc(L.unit || '') + '</td><td>' + (L.fe ? L.out.toFixed(0) + ' %' : '–') + '</td><td>' + (L.fe ? (L.mode === 'auto' ? 'Auto' : 'Manual') : 'display') + '</td></tr>').join('') + '</tbody></table>' : '<p class="p3-hint">No controllers on this drawing. Add a TIC, LIC, FIC or PIC in the P&amp;ID tool, with a control valve on the line it should move.</p>');
  }
  function alarmsPanel() {
    const a = Object.values(model.alarms), key = Object.keys(model.alarms).sort().join();
    morph($('#p3-alarms'), a.length ? a.map(x => '<li class="' + x.lvl + '">' + esc(x.txt) + '</li>').join('') : '<li class="ok">No alarms.</li>');
    if (key !== lastAlarmKeys) { const fresh = Object.keys(model.alarms).filter(k => lastAlarmKeys.split(',').indexOf(k) < 0); if (fresh.length) $('#p3-live').textContent = 'New alarm: ' + model.alarms[fresh[0]].txt; }
    lastAlarmKeys = key;
  }
  function card() {
    const eqs = Object.values(model.eq), cnt = k => eqs.filter(e => e.kind === k).length;
    const loops = model.loops.map(L => '<li><b>' + esc(L.tag) + '</b>: ' + (L.fe ? 'moves ' + esc((model.comps.find(c => c.id === L.fe) || {}).tag || 'a valve') + (L.onoff ? ' (on/off)' : '') : esc(L.note || 'display only')) + '</li>').join('');
    $('#p3-card').innerHTML = '<p>' + cnt('vessel') + ' vessels, ' + cnt('exch') + ' exchangers, ' + cnt('supply') + ' supplies, ' + cnt('sink') + ' destinations, ' + model.lines.length + ' lines, ' + model.comps.filter(c => c.type === 'pump').length + ' pumps, ' + model.comps.filter(c => c.type !== 'pump' && c.type !== 'passive').length + ' valves and traps, ' + model.inst.length + ' instruments.</p>' +
      (loops ? '<ul class="p3-ul">' + loops + '</ul>' : '') +
      '<p class="p3-hint">Labels: ' + badge('doc') + ' read from the drawing, ' + badge('calc') + ' worked out by the model, ' + badge('assumed') + ' a default you can change. Assumed throughout: process liquid density ' + S.constants.RHO + ' kg/m³, specific heat ' + S.constants.CP + ' kcal/kg K, boiling point ' + S.constants.TB0 + ' °C at atmospheric pressure (about 25 °C higher per bar), steam at 3 bar g (' + S.constants.TSTEAM + ' °C, ' + S.constants.LATENT + ' kcal/kg), nitrogen blanket ' + S.constants.PRV_SET + ' bar g, relief set ' + S.constants.PSV_SET + ' bar g. Switches: level 85 % and 15 %, temperature 95 °C and 10 °C, pressure 2.5 and −0.5 bar g, flow 120 % and 10 % of the design flow. Pumps start running only where the line is fed from storage, a supply or a controller.</p>';
  }

  // ---------------- events ----------------
  root.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    const d = t.dataset;
    if (t.id === 'p3-unsel') return select(null);
    if (d.sel) { const [type, id] = d.sel.split('|'); return select({ type, id }); }
    if (d.fault != null) { const [id, f] = d.fault.split('|'); S.setFault(model, id, f || null); return panel(true); }
    if (d.pump) { const c = model.comps.find(x => x.id === d.pump); c.run = !c.run; c.src = 'user'; return panel(); }
    if (d.valve) { const c = model.comps.find(x => x.id === d.valve); c.open = !c.open; return panel(); }
    if (d.mode) { const L = model.loops.find(x => x.id === sel.id); if (L) L.mode = d.mode; return panel(true); }
    if (d.setlvl) { const e2 = model.eq[sel.id], v = prompt2(e2); return v; }
    if (t.id === 'p3-blame') return blame();
  });
  function prompt2(e2) {
    const box = $('#p3-sel'); if (box.querySelector('.p3-setl')) return;
    box.insertAdjacentHTML('beforeend', '<label class="p3-f p3-setl">New level, %<input type="number" min="0" max="100" step="1" value="' + (e2.lvl * 100).toFixed(0) + '" data-lvl="' + e2.id + '"></label>');
    box.querySelector('[data-lvl]').focus();
  }
  root.addEventListener('change', e => {
    const el = e.target, v = parseFloat(el.value), d = el.dataset;
    if (el.id === 'p3-pick') { if (el.value) { const [type, id] = el.value.split('|'); select({ type, id }); } return; }
    if (el.id === 'p3-src') { docSrc = el.value; start(); return; }
    if (el.id === 'p3-speed') { speed = +el.value; return; }
    if (!isFinite(v)) return;
    if (d.set === 'V') { const e2 = model.eq[sel.id]; e2.V = Math.max(0.1, v); e2.src.V = 'user'; }
    else if (d.set === 'Qnom') { const l = lineOf(sel.id); l.Qnom = Math.max(0.1, v); l.src.Qnom = 'user'; }
    else if (d.lvl) { model.eq[d.lvl].lvl = Math.max(0, Math.min(1, v / 100)); }
    else if (d.loop) { const L = model.loops.find(x => x.id === sel.id); if (d.loop === 'sp') { L.sp = v; L.src.sp = 'user'; } if (d.loop === 'kc') { L.kc = Math.max(0, v); L.src.tune = 'user'; } if (d.loop === 'ti') { L.ti = Math.max(0.05, v); L.src.tune = 'user'; } if (d.loop === 'out') { L.out = Math.max(0, Math.min(100, v)); } }
    else if (d.cvpos) { const c = model.comps.find(x => x.id === d.cvpos); c.pos = Math.max(0, Math.min(100, v)); }
    panel();
  });
  root.addEventListener('input', e => {
    const d = e.target.dataset, v = parseFloat(e.target.value); if (!isFinite(v)) return;
    if (d.loop === 'out') { const L = model.loops.find(x => x.id === sel.id); if (L) L.out = Math.max(0, Math.min(100, v)); }
    if (d.cvpos) { const c = model.comps.find(x => x.id === d.cvpos); if (c) c.pos = Math.max(0, Math.min(100, v)); }
  });
  $('#p3-run').addEventListener('click', () => { running = !running; $('#p3-run').textContent = running ? 'Pause' : 'Run'; });
  $('#p3-reset').addEventListener('click', () => start());
  $('#p3-fit').addEventListener('click', fit);
  $('#p3-lab').addEventListener('click', () => { labelsOn = !labelsOn; $('#p3-lab').setAttribute('aria-pressed', labelsOn); });
  $('#p3-xray').addEventListener('click', () => { xray = !xray; $('#p3-xray').setAttribute('aria-pressed', xray); });
  $('#p3-train').addEventListener('click', () => {
    if (train && !train.found) { train = null; $('#p3-train').textContent = 'Find the fault'; return; }
    start();
    const at = 60 * (5 + Math.floor(Math.random() * 20));
    const F = S.faultList(model).filter(f => f.f !== 'frozen' && detectable(f, at));
    if (!F.length) { note('No fault on this drawing would show up in the alarms or readings, so there is nothing to find. Add transmitters or controllers to the drawing.'); return; }
    const f = F[Math.floor(Math.random() * F.length)];
    train = { f, at, found: false, armed: false };
    $('#p3-train').textContent = 'Stop the exercise';
    note('Exercise started. In the next half hour of plant time something will fail. Watch the alarms and the trends, then select the item you think has failed and press "This is the fault".');
  });
  // a fault only counts for the exercise if it changes an alarm, a reading or a controller output within 20 minutes
  function detectable(f, at) {
    const a = S.build(doc, LNS), b = S.build(doc, LNS);
    for (let t = 0; t < at + 1200; t++) {
      if (t === at) S.setFault(b, f.id, f.f);
      S.step(a, 1); S.step(b, 1);
      if (t < at) continue;
      if (Object.keys(b.alarms).some(k => !a.alarms[k])) return true;
      if (b.inst.some((q, i) => q.val != null && a.inst[i].val != null && Math.abs(q.val - a.inst[i].val) > 0.03 * Math.max(1, Math.abs(a.inst[i].val)))) return true;
      if (b.loops.some((L, i) => Math.abs(L.out - a.loops[i].out) > 5)) return true;
    }
    return false;
  }
  // items whose failure looks the same: anything on the same line that blocks it
  function sameEffect(id) {
    const c = model.comps.find(x => x.id === train.f.id);
    if (!c || !['closed', 'blocked', 'trip'].includes(train.f.f)) return false;
    const o = model.comps.find(x => x.id === id);
    return !!(o && o.line === c.line && o.type !== 'passive');
  }
  function blame() {
    if (!train || train.found || !sel) return;
    if (!train.armed) { note('Nothing has failed yet. Keep watching.'); return; }
    if (sel.id === train.f.id || sameEffect(sel.id)) {
      const mins = (model.t - train.at) / 60, score = Math.max(20, Math.round(100 - mins * 2));
      train.found = true; S.setFault(model, train.f.id, null);
      let best = 0; try { best = +(localStorage.getItem('pcme-p3d-best') || 0); if (score > best) localStorage.setItem('pcme-p3d-best', score); } catch (e) { /* storage off */ }
      note((sel.id === train.f.id ? 'Found it: ' : 'Close enough, it was on the same line: ') + train.f.txt + '. Found ' + mins.toFixed(0) + ' min of plant time after it happened. Score ' + score + (score > best ? ' (your best)' : '') + '. The fault has been cleared.');
      $('#p3-train').textContent = 'Find the fault';
    } else { train.wrong = (train.wrong || 0) + 1; note('Not that one. Look at which alarm came first and what feeds it.'); }
    panel();
  }
  function note(t) { $('#p3-state').textContent = t; $('#p3-live').textContent = t; noteUntil = performance.now() + 12000; }
  let noteUntil = 0;

  // ---------------- run ----------------
  function start() {
    doc = pickDoc(docSrc);
    model = S.build(doc, LNS);
    hist = []; sel = null;
    if (train && !train.found) { train = null; $('#p3-train').textContent = 'Find the fault'; }
    buildScene(); panel(); card(); loopsPanel(); alarmsPanel(); resize(); fit();
  }
  let last = performance.now(), acc = 0, uiAcc = 0;
  function frame(now) {
    const dtR = Math.min(0.1, (now - last) / 1000); last = now;
    if (running) {
      acc += dtR * speed;
      let n = 0; while (acc >= 1 && n < 400) { S.step(model, 1); acc -= 1; n++;
        if (train && !train.found && !train.armed && model.t >= train.at) { train.armed = true; S.setFault(model, train.f.id, train.f.f); }
        if (model.t % 30 === 0 && sel) { const sv = selValue(); if (sv) { hist.push({ t: model.t, v: sv }); if (hist.length > 240) hist.shift(); } }
      }
    }
    updateParticles(running ? dtR * Math.min(3, speed / 5 + 0.5) : 0);
    visState(now / 1000);
    ren.render(scene, cam);
    drawLabels();
    uiAcc += dtR;
    if (uiAcc > 0.4) {
      uiAcc = 0; labelText(); alarmsPanel(); loopsPanel();
      if (performance.now() > noteUntil) $('#p3-state').textContent = 'Plant time ' + hm(model.t) + (running ? ' · running at ' + speed + '×' : ' · paused') + (train && !train.found ? ' · exercise running' + (train.wrong ? ' (' + train.wrong + ' wrong guesses)' : '') : '') + ' · ' + Object.keys(model.alarms).length + ' alarm' + (Object.keys(model.alarms).length === 1 ? '' : 's');
      if (sel) panel();
    }
    requestAnimationFrame(frame);
  }
  start();
  requestAnimationFrame(frame);
  window.__p3d = { get model() { return model; }, select, fit, scene: () => scene, cam: () => cam, groups: () => groups };
})();
