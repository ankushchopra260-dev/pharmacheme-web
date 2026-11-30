/* PharmaChemE: design of experiments. Engine: designs (full and fractional factorial, Plackett-Burman, central composite),
   alias structure, least-squares fit with t-tests or Lenth's method, curvature check, prediction, optimisation and a
   virtual reaction for practice. The page UI is in the second part of this file. */
(function () {
  'use strict';
  const L = 'ABCDEFGHJK';                                       // factor letters (I is skipped: it is the identity)

  // ---------------- small maths ----------------
  function lnGamma(x) {
    const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
    let y = x, t = x + 5.5; t -= (x + 0.5) * Math.log(t); let s = 1.000000000190015;
    for (let j = 0; j < 6; j++) s += c[j] / ++y;
    return -t + Math.log(2.5066282746310005 * s / x);
  }
  function betacf(a, b, x) {
    const FP = 1e-30; let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap;
    if (Math.abs(d) < FP) d = FP; d = 1 / d; let h = d;
    for (let m = 1; m <= 200; m++) {
      const m2 = 2 * m; let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
      d = 1 + aa * d; if (Math.abs(d) < FP) d = FP; c = 1 + aa / c; if (Math.abs(c) < FP) c = FP; d = 1 / d; h *= d * c;
      aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
      d = 1 + aa * d; if (Math.abs(d) < FP) d = FP; c = 1 + aa / c; if (Math.abs(c) < FP) c = FP; d = 1 / d;
      const del = d * c; h *= del; if (Math.abs(del - 1) < 3e-12) break;
    }
    return h;
  }
  function betai(a, b, x) {
    if (x <= 0) return 0; if (x >= 1) return 1;
    const bt = Math.exp(lnGamma(a + b) - lnGamma(a) - lnGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a : 1 - bt * betacf(b, a, 1 - x) / b;
  }
  const tP = (t, df) => betai(df / 2, 0.5, df / (df + t * t));            // two-sided p-value
  function tInv(p2, df) {                                                   // t with two-sided tail p2
    let lo = 0, hi = 1000;
    for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; if (tP(mid, df) > p2) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  }
  const fP = (F, d1, d2) => F <= 0 ? 1 : betai(d2 / 2, d1 / 2, d2 / (d2 + d1 * F));
  function normInv(p) {                                                    // Acklam's approximation
    const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.383577518672690e2, -3.066479806614716e1, 2.506628277459239],
      b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1],
      c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783],
      d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
    const pl = 0.02425;
    if (p < pl) { const q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
    if (p > 1 - pl) { const q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
    const q = p - 0.5, r = q * q;
    return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  }
  function solve(A, bv) {                                                  // Gaussian elimination with partial pivoting
    const n = A.length, M = A.map((r, i) => r.concat([bv[i]]));
    for (let c = 0; c < n; c++) {
      let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      if (Math.abs(M[p][c]) < 1e-12) return null;
      [M[c], M[p]] = [M[p], M[c]];
      for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
    }
    return M.map((r, i) => r[n] / r[i]);
  }
  function inverse(A) {
    const n = A.length, out = [];
    for (let j = 0; j < n; j++) { const e = Array(n).fill(0); e[j] = 1; const col = solve(A, e); if (!col) return null; out.push(col); }
    return A.map((_, i) => out.map(col => col[i]));
  }
  const median = a => { const s = a.slice().sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; };
  // small fast pseudo-random generator (xorshift-style shifts); fine for run order and noise, not for cryptography
  function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

  // ---------------- designs ----------------
  function fullFactorial(k) {
    const rows = [];
    for (let i = 0; i < (1 << k); i++) rows.push(Array.from({ length: k }, (_, j) => (i >> j) & 1 ? 1 : -1));
    return rows;
  }
  // standard fractional factorial generators (Box, Hunter and Hunter; Montgomery), minimum aberration
  const FRAC = {
    3: [{ p: 1, gens: { C: 'AB' } }],
    4: [{ p: 1, gens: { D: 'ABC' } }],
    5: [{ p: 1, gens: { E: 'ABCD' } }, { p: 2, gens: { D: 'AB', E: 'AC' } }],
    6: [{ p: 1, gens: { F: 'ABCDE' } }, { p: 2, gens: { E: 'ABC', F: 'BCD' } }, { p: 3, gens: { D: 'AB', E: 'AC', F: 'BC' } }],
    7: [{ p: 1, gens: { G: 'ABCDEF' } }, { p: 2, gens: { F: 'ABCD', G: 'ABDE' } }, { p: 3, gens: { E: 'ABC', F: 'BCD', G: 'ACD' } }, { p: 4, gens: { D: 'AB', E: 'AC', F: 'BC', G: 'ABC' } }]
  };
  function fractional(k, p) {
    const opt = (FRAC[k] || []).find(o => o.p === p); if (!opt) return null;
    const base = fullFactorial(k - p);
    const rows = base.map(r => { const full = r.slice(); for (let j = k - p; j < k; j++) { const g = opt.gens[L[j]]; full[j] = [...g].reduce((s, ch) => s * r[L.indexOf(ch)], 1); } return full; });
    const words = definingRelation(opt.gens);
    return { rows, gens: opt.gens, words, resolution: Math.min(...words.map(w => w.length)) };
  }
  function wordMul(a, b) { const s = new Set(a); [...b].forEach(ch => { if (s.has(ch)) s.delete(ch); else s.add(ch); }); return [...s].sort().join(''); }
  function definingRelation(gens) {
    const base = Object.keys(gens).map(k => wordMul(gens[k], k));
    const out = new Set();
    for (let m = 1; m < (1 << base.length); m++) { let w = ''; base.forEach((b, i) => { if (m & (1 << i)) w = wordMul(w, b); }); out.add(w); }
    return [...out].sort((a, b) => a.length - b.length || a.localeCompare(b));
  }
  function aliasesOf(effect, words, maxLen) { return words.map(w => wordMul(effect, w)).filter(a => a.length <= (maxLen || 3)).sort((a, b) => a.length - b.length || a.localeCompare(b)); }
  const PB12 = [1, 1, -1, 1, 1, 1, -1, -1, -1, 1, -1];
  function plackettBurman(k) {
    const rows = [];
    for (let i = 0; i < 11; i++) rows.push(Array.from({ length: 11 }, (_, j) => PB12[(j - i + 11) % 11]));
    rows.push(Array(11).fill(-1));
    return rows.map(r => r.slice(0, k));
  }
  function ccd(k, kind) {
    const alpha = kind === 'face' ? 1 : Math.pow(1 << k, 0.25);
    const rows = fullFactorial(k).map(r => ({ x: r, type: 'factorial' }));
    for (let j = 0; j < k; j++) [-alpha, alpha].forEach(a => { const x = Array(k).fill(0); x[j] = a; rows.push({ x, type: 'axial' }); });
    return { rows, alpha };
  }
  // build a design: returns runs with coded settings, standard order and point type
  function makeDesign(spec) {
    const k = spec.factors.length, out = { k, kind: spec.kind, runs: [], note: '' };
    let base = [];
    if (spec.kind === 'full') base = fullFactorial(k).map(x => ({ x, type: 'factorial' }));
    else if (spec.kind === 'frac') {
      const f = fractional(k, spec.p); if (!f) return null;
      base = f.rows.map(x => ({ x, type: 'factorial' })); out.words = f.words; out.gens = f.gens; out.resolution = f.resolution;
    } else if (spec.kind === 'pb') base = plackettBurman(k).map(x => ({ x, type: 'factorial' }));
    else if (spec.kind === 'ccf' || spec.kind === 'ccr') { const c = ccd(k, spec.kind === 'ccf' ? 'face' : 'rot'); base = c.rows; out.alpha = c.alpha; }
    const rep = Math.max(1, Math.min(4, spec.reps || 1)), nc = Math.max(0, Math.min(10, spec.centre || 0));
    let std = 0;
    for (let r = 0; r < rep; r++) base.forEach(b => out.runs.push({ std: ++std, x: b.x.slice(), type: b.type, rep: r + 1 }));
    for (let c = 0; c < nc; c++) out.runs.push({ std: ++std, x: Array(k).fill(0), type: 'centre', rep: 1 });
    const rnd = rng(spec.seed || 12345);
    const order = out.runs.map((_, i) => i);
    if (spec.randomise !== false) for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    order.forEach((ri, pos) => { out.runs[ri].run = pos + 1; });
    return out;
  }
  const toActual = (f, x) => f.lo + (x + 1) / 2 * (f.hi - f.lo);
  const toCoded = (f, v) => (v - (f.lo + f.hi) / 2) / ((f.hi - f.lo) / 2);

  // ---------------- model terms ----------------
  const termName = t => t.length === 0 ? 'Intercept' : t.length === 2 && t[0] === t[1] ? L[t[0]] + '²' : t.map(i => L[i]).join('');
  const termVal = (t, x) => t.reduce((s, i) => s * x[i], 1);
  function candidateTerms(k, kind) {
    const T = [[]];
    for (let i = 0; i < k; i++) T.push([i]);
    if (kind !== 'pb') for (let i = 0; i < k; i++) for (let j = i + 1; j < k; j++) T.push([i, j]);
    if (kind === 'ccf' || kind === 'ccr') for (let i = 0; i < k; i++) T.push([i, i]);
    return T;
  }
  // default model: every candidate that is not aliased with one already chosen (checked numerically on the runs)
  function defaultModel(design) {
    const X = [], chosen = [];
    const pts = design.runs.map(r => r.x);
    candidateTerms(design.k, design.kind).forEach(t => {
      const col = pts.map(x => termVal(t, x));
      // Gram-Schmidt against chosen columns
      let v = col.slice();
      X.forEach(q => { const d = q.reduce((s, qi, i) => s + qi * v[i], 0); v = v.map((vi, i) => vi - d * q[i]); });
      const nrm = Math.sqrt(v.reduce((s, vi) => s + vi * vi, 0));
      if (nrm > 1e-6 * Math.sqrt(col.reduce((s, c) => s + c * c, 0) || 1)) { X.push(v.map(vi => vi / nrm)); chosen.push(t); }
    });
    // keep enough residual degrees of freedom when possible: in unreplicated fractional designs keep all; Lenth handles it
    return chosen;
  }

  // ---------------- fitting ----------------
  function fit(design, terms, y) {
    const rows = design.runs.map((r, i) => ({ x: r.x, y: y[i], type: r.type })).filter(r => r.y != null && isFinite(r.y));
    const n = rows.length, p = terms.length;
    if (n < p) return { error: 'Not enough results: the model has ' + p + ' terms and only ' + n + ' runs have a result.' };
    const X = rows.map(r => terms.map(t => termVal(t, r.x))), Y = rows.map(r => r.y);
    const XtX = terms.map((_, a) => terms.map((_, b) => X.reduce((s, row) => s + row[a] * row[b], 0)));
    const XtY = terms.map((_, a) => X.reduce((s, row, i) => s + row[a] * Y[i], 0));
    const inv = inverse(XtX); if (!inv) return { error: 'Some terms cannot be estimated separately with these runs. Remove one of the aliased terms.' };
    const b = inv.map(r => r.reduce((s, v, j) => s + v * XtY[j], 0));
    const fitted = X.map(r => r.reduce((s, v, j) => s + v * b[j], 0));
    const res = Y.map((v, i) => v - fitted[i]);
    const ybar = Y.reduce((s, v) => s + v, 0) / n;
    const SST = Y.reduce((s, v) => s + (v - ybar) ** 2, 0), SSE = res.reduce((s, v) => s + v * v, 0), df = n - p;
    const out = { n, p, df, b, terms, fitted, res, Y, SST, SSE, R2: SST > 0 ? 1 - SSE / SST : null, rows };
    out.R2adj = df > 0 && SST > 0 ? 1 - (SSE / df) / (SST / (n - 1)) : null;
    const twoLevel = design.kind !== 'ccf' && design.kind !== 'ccr';
    out.coef = terms.map((t, j) => ({ t, name: termName(t), b: b[j], effect: t.length && twoLevel ? 2 * b[j] : null }));
    // pure error from repeated settings
    const groups = {}; rows.forEach(r => { const key = r.x.map(v => v.toFixed(4)).join(','); (groups[key] = groups[key] || []).push(r.y); });
    let SSPE = 0, dfPE = 0; Object.values(groups).forEach(g => { if (g.length > 1) { const m = g.reduce((s, v) => s + v, 0) / g.length; SSPE += g.reduce((s, v) => s + (v - m) ** 2, 0); dfPE += g.length - 1; } });
    const tiny = 1e-9 * (Math.sqrt(SST / Math.max(1, n)) + Math.abs(ybar) + 1);
    if (df > 0) { const s2 = SSE / df; out.s = Math.sqrt(s2); }
    if (df > 2 || (df > 0 && (dfPE > 0 || !twoLevel))) {
      const s2 = SSE / df; out.method = 't';
      out.coef.forEach((c, j) => {
        c.se = Math.sqrt(s2 * inv[j][j]);
        if (c.se > tiny) { c.tv = c.b / c.se; c.p = tP(Math.abs(c.tv), df); }
        else { c.tv = null; c.p = Math.abs(c.b) > tiny ? 0 : 1; }               // exact fit: no error to judge against
      });
      out.tcrit = tInv(0.05, df);
      const SSR = SST - SSE;
      if (p > 1 && SST > tiny * tiny) { if (s2 > tiny * tiny) { out.F = (SSR / (p - 1)) / s2; out.pModel = fP(out.F, p - 1, df); } else out.pModel = 0; }
      if (dfPE > 0 && df - dfPE > 0 && SSPE > tiny * tiny) { const dfLOF = df - dfPE, SSLOF = Math.max(0, SSE - SSPE); out.lof = { F: (SSLOF / dfLOF) / (SSPE / dfPE), df1: dfLOF, df2: dfPE }; out.lof.p = fP(out.lof.F, dfLOF, dfPE); }
    } else {
      // saturated or nearly so, with no repeated runs: Lenth's pseudo standard error
      out.method = 'lenth';
      const cs = out.coef.filter(c => c.t.length).map(c => Math.abs(c.b));
      const s0 = 1.5 * median(cs), pse = 1.5 * median(cs.filter(v => v < 2.5 * s0));
      const d = cs.length / 3; out.pse = pse; out.tcrit = cs.length >= 6 ? tInv(0.05, Math.max(1, d)) : null; out.fewEffects = cs.length < 6;
      out.coef.forEach(c => { if (!c.t.length) return; c.se = pse; if (pse > tiny && !out.fewEffects) { c.tv = c.b / pse; c.p = tP(Math.abs(c.tv), Math.max(1, d)); } else { c.tv = pse > tiny ? c.b / pse : null; c.p = null; } });
    }
    // curvature check for two-level designs with centre points and no squared terms
    if (twoLevel) {
      const cen = rows.filter(r => r.type === 'centre'), fac = rows.filter(r => r.type !== 'centre');
      if (cen.length >= 2 && fac.length) {
        const mc = cen.reduce((s, r) => s + r.y, 0) / cen.length, mf = fac.reduce((s, r) => s + r.y, 0) / fac.length;
        const sc = Math.sqrt(cen.reduce((s, r) => s + (r.y - mc) ** 2, 0) / (cen.length - 1));
        const se = sc * Math.sqrt(1 / cen.length + 1 / fac.length), t = se > 0 ? (mf - mc) / se : 0;
        out.curv = { mc, mf, diff: mf - mc, t, p: se > 0 ? tP(Math.abs(t), cen.length - 1) : null };
      }
    }
    return out;
  }
  const predict = (m, x) => m.terms.reduce((s, t, j) => s + m.b[j] * termVal(t, x), 0);

  // ---------------- optimisation (within the tested ranges) ----------------
  function optimise(models, goals, k, lim) {
    const L1 = lim || 1;
    const desir = x => {
      let D = 1, n = 0;
      models.forEach((m, i) => {
        if (!m || !goals[i] || goals[i].type === 'none') return;
        const g = goals[i], v = predict(m, x); let d;
        if (g.type === 'max') d = v >= g.hi ? 1 : v <= g.lo ? 0 : (v - g.lo) / (g.hi - g.lo);
        else if (g.type === 'min') d = v <= g.lo ? 1 : v >= g.hi ? 0 : (g.hi - v) / (g.hi - g.lo);
        else d = v < g.lo || v > g.hi ? 0 : v <= g.t ? (v - g.lo) / ((g.t - g.lo) || 1) : (g.hi - v) / ((g.hi - g.t) || 1);
        D *= Math.max(0, d); n++;
      });
      return n ? Math.pow(D, 1 / n) : 0;
    };
    const score = x => { const d = desir(x); if (d > 0) return d; let s = 0; models.forEach((m, i) => { if (m && goals[i] && goals[i].type !== 'none') { const v = predict(m, x); s += goals[i].type === 'min' ? -v : v; } }); return -1e6 + s * 1e-3; };
    let best = Array(k).fill(0), bs = score(best);
    const rnd = rng(7);
    const N = k <= 3 ? 0 : 6000;
    if (k <= 3) {
      const g = 30, steps = [];
      for (let i = 0; i <= g; i++) steps.push(-L1 + 2 * L1 * i / g);
      const rec = (j, x) => { if (j === k) { const s = score(x); if (s > bs) { bs = s; best = x.slice(); } return; } steps.forEach(v => { x[j] = v; rec(j + 1, x); }); };
      rec(0, Array(k).fill(0));
    }
    for (let i = 0; i < N; i++) { const x = Array.from({ length: k }, () => -L1 + 2 * L1 * rnd()); const s = score(x); if (s > bs) { bs = s; best = x; } }
    // coordinate refinement
    for (let step = 0.25 * L1; step > 0.005; step /= 2) {
      let improved = true;
      while (improved) { improved = false; for (let j = 0; j < k; j++) for (const sgn of [-1, 1]) { const x = best.slice(); x[j] = Math.max(-L1, Math.min(L1, x[j] + sgn * step)); const s = score(x); if (s > bs + 1e-12) { bs = s; best = x; improved = true; } } }
    }
    return { x: best, D: desir(best) };
  }

  // ---------------- a virtual reaction to practise on ----------------
  // A + B -> P, P degrades and B makes an impurity. Five factors; solvent volume barely matters.
  const VLAB = {
    name: 'Virtual reaction: coupling step',
    factors: [
      { name: 'Temperature', unit: '°C', lo: 40, hi: 80 },
      { name: 'Reagent B', unit: 'equiv', lo: 1.0, hi: 1.6 },
      { name: 'Time', unit: 'h', lo: 2, hi: 8 },
      { name: 'Catalyst', unit: 'mol%', lo: 0.5, hi: 3 },
      { name: 'Solvent', unit: 'vol', lo: 5, hi: 12 }
    ],
    responses: [{ name: 'Yield', unit: '%' }, { name: 'Impurity X', unit: 'area %' }],
    spec: { yieldMin: 90, impMax: 0.5 },
    truth(v) {
      const [T, eq, t, cat, vol] = v;
      const k = 0.33 * Math.exp(6000 * (1 / 333.15 - 1 / (T + 273.15))) * Math.pow(cat / 2, 0.6) * Math.pow(10 / vol, 0.25) * (0.6 + 0.4 * Math.min(1, (eq - 0.9) / 0.4));
      const conv = 1 - Math.exp(-k * t);
      const degr = 1 - Math.exp(-0.0035 * Math.exp(0.09 * (T - 60)) * t);              // product degrades when hot and long
      const yieldv = 100 * conv * (1 - degr) * Math.min(1, eq) * (1 - 0.04 * Math.max(0, eq - 1.35) / 0.25);
      const imp = 0.05 + 1.1 * Math.max(0, eq - 1.15) * conv * Math.exp(0.04 * (T - 60)) + 2.2 * degr;
      return [Math.max(0, Math.min(100, yieldv)), Math.max(0, imp)];
    },
    run(v, rnd) { const [y, i] = this.truth(v); const g = () => { let u = 0; for (let j = 0; j < 6; j++) u += rnd(); return (u - 3) * Math.SQRT2; }; return [+(y + 0.8 * g()).toFixed(1), +Math.max(0.01, i * (1 + 0.06 * g())).toFixed(2)]; }
  };

  window.PCE_DOE = { makeDesign, fractional, FRAC, definingRelation, aliasesOf, defaultModel, candidateTerms, fit, predict, optimise, termName, termVal, toActual, toCoded, tP, tInv, fP, normInv, median, rng, VLAB, L };
})();

/* ---------------- page ---------------- */
(function () {
  'use strict';
  if (typeof document === 'undefined') return;
  const root = document.getElementById('doe');
  if (!root || !window.PCE_DOE) return;
  const D = window.PCE_DOE, V = D.VLAB, LET = D.L;
  const $ = s => root.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = (v, d) => v == null || !isFinite(v) ? '–' : (+v).toFixed(d == null ? 2 : d);
  const pfmt = p => p == null || !isFinite(p) ? '–' : p < 0.0001 ? '< 0.0001' : p.toFixed(4);
  const COL = ['#7FB8E8', '#F2A65A', '#7FD1AE', '#C9A0F0'];
  const KINDS = { full: 'Full factorial', frac: 'Fractional factorial', pb: 'Plackett–Burman screening (12 runs)', ccf: 'Central composite, face-centred', ccr: 'Central composite, rotatable' };

  // ---------------- state ----------------
  const fresh = mode => mode === 'lab'
    ? { mode, factors: V.factors.map((f, i) => Object.assign({ use: i < 3 }, f)), responses: V.responses.map(r => Object.assign({}, r)), kind: 'full', p: 1, centre: 3, reps: 1, randomise: true, seed: 1 + Math.floor(Math.random() * 1e6), design: null, y: [[], []], used: 0 }
    : { mode, factors: [{ name: 'Temperature', unit: '°C', lo: 50, hi: 70, use: true }, { name: 'Time', unit: 'h', lo: 2, hi: 6, use: true }, { name: 'Reagent', unit: 'equiv', lo: 1.0, hi: 1.4, use: true }], responses: [{ name: 'Yield', unit: '%' }, { name: '', unit: '' }], kind: 'full', p: 1, centre: 3, reps: 1, randomise: true, seed: 1 + Math.floor(Math.random() * 1e6), design: null, y: [[], []], used: 0 };
  let S = fresh('lab'), tab = 'plan', resp = 0, T2 = [null, null], models = [null, null], goals = [{ type: 'max', lo: 85, hi: 97, t: 92 }, { type: 'min', lo: 0.2, hi: 0.5, t: 0.3 }], opt = null, conf = null, chartPair = [0, 1];
  let pasteMsg = '';
  let labRng = D.rng(Date.now() & 0xffff); const store = {};
  function loadSaved() { try { const o = JSON.parse(localStorage.getItem('pcme-doe-own') || 'null'); if (o && o.factors) S.saved = o; } catch (e) { /* storage off */ } }
  const used = () => S.factors.filter(f => f.use);
  const respOn = () => S.responses.map((r, i) => i === 0 || (r.name && r.name.trim()) ? i : -1).filter(i => i >= 0);
  function saveOwn() { if (S.mode !== 'own' || (S.saved && S.saved.design && !S.design)) return; try { localStorage.setItem('pcme-doe-own', JSON.stringify({ factors: S.factors, responses: S.responses, kind: S.kind, p: S.p, centre: S.centre, reps: S.reps, randomise: S.randomise, seed: S.seed, design: S.design, y: S.y })); } catch (e) { /* storage off */ } }

  // ---------------- shell ----------------
  root.innerHTML =
    '<div class="doe-mode" role="group" aria-label="What are you doing?">' +
      '<button type="button" data-mode="lab" aria-pressed="true">Practise on a virtual reaction</button>' +
      '<button type="button" data-mode="own" aria-pressed="false">Plan and analyse my own experiment</button>' +
    '</div>' +
    '<p class="doe-intro" id="doe-intro"></p>' +
    '<div class="doe-tabs" role="tablist" aria-label="Steps">' +
      ['plan', 'runs', 'analyse', 'optimise'].map((t, i) => '<button type="button" role="tab" id="doe-tab-' + t + '" data-tab="' + t + '" aria-controls="doe-panel" aria-selected="' + (t === 'plan') + '"' + (t === 'plan' ? '' : ' tabindex="-1"') + '><b>' + (i + 1) + '</b> ' + ['Plan', 'Run sheet', 'Analyse', 'Optimise'][i] + '</button>').join('') +
    '</div>' +
    '<div class="doe-panel" id="doe-panel" role="tabpanel" aria-labelledby="doe-tab-plan"></div>' +
    '<p class="doe-sr" id="doe-live" role="status" aria-live="polite"></p>';

  function intro() {
    $('#doe-intro').innerHTML = S.mode === 'lab'
      ? 'A coupling reaction with five factors you can change. Every run costs you, as in a real lab. <b>Goal:</b> find conditions that give at least ' + V.spec.yieldMin + ' % yield with impurity X at or below ' + V.spec.impMax + ' area %, in as few runs as you can. Experiments used so far: <b id="doe-used">' + S.used + '</b>.'
      : 'Enter your factors and their ranges, create the run sheet, run it in your lab in the order shown, and type in the results. Your plan and results stay in this browser.' + (S.saved && !S.design ? ' <button type="button" class="doe-btn" id="doe-restore">Reopen my last experiment</button>' : '');
  }
  function go(t) {
    tab = t;
    root.querySelectorAll('[data-tab]').forEach(b => { const on = b.dataset.tab === t; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; });
    $('#doe-panel').setAttribute('aria-labelledby', 'doe-tab-' + t);
    render();
  }
  function render() {
    ({ plan: plan, runs: runs, analyse: analyse, optimise: optimiseTab })[tab]();
  }
  // rebuild the panel without losing keyboard focus
  let focusKey = null;
  function keyOf(a) {
    if (!a || !root.contains(a) || a === document.body) return null;
    if (a.id) return '#' + a.id;
    for (const at of a.attributes) if (at.name.startsWith('data-') && at.name !== 'data-go') return '[' + at.name + '="' + at.value.replace(/"/g, '\\"') + '"]';
    return null;
  }
  function setPanel(h) {
    const k = focusKey || keyOf(document.activeElement), panel = $('#doe-panel');
    const inPanel = panel.contains(document.activeElement) || focusKey != null;
    panel.innerHTML = h;
    if (!inPanel) return;
    const el = k && panel.querySelector(k);
    if (el && !el.disabled) el.focus();
    else { const hd = panel.querySelector('h2') || panel.querySelector('p'); if (hd) { hd.tabIndex = -1; hd.focus(); } }
  }
  function say(m) { $('#doe-live').textContent = m; }

  // ---------------- 1. plan ----------------
  function kindsFor(k) {
    const o = [];
    if (k >= 2 && k <= 6) o.push(['full', KINDS.full + ' (' + (1 << k) + ' runs)']);
    (D.FRAC[k] || []).forEach(f => o.push(['frac:' + f.p, 'Fractional 2^(' + k + '−' + f.p + '), ' + (1 << (k - f.p)) + ' runs, resolution ' + ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][D.fractional(k, f.p).resolution]]));
    if (k >= 3 && k <= 7) o.push(['pb', KINDS.pb]);
    if (k >= 2 && k <= 4) { o.push(['ccf', KINDS.ccf]); o.push(['ccr', KINDS.ccr]); }
    return o;
  }
  function specKey() { return S.kind === 'frac' ? 'frac:' + S.p : S.kind; }
  function plan() { intro();
    const k = used().length, ks = kindsFor(k), lab = S.mode === 'lab';
    if (!ks.some(o => o[0] === specKey()) && ks.length) { const [kd, p] = ks[0][0].split(':'); S.kind = kd; S.p = +p || 1; }
    let h = '<h2>Factors</h2><p class="doe-hint">' + (lab ? 'Tick the factors you want to study. The others are held at the middle of their range. You can narrow a range, but not go outside it.' : 'Two to seven factors. Low and high are the settings you will test; choose ranges wide enough to see an effect but safe to run.') + '</p>' +
      '<div class="doe-scroll"><table class="doe-t"><thead><tr><th>' + (lab ? 'Study' : '') + '</th><th>Letter</th><th>Factor</th><th>Unit</th><th>Low</th><th>High</th>' + (lab ? '' : '<th></th>') + '</tr></thead><tbody>';
    let li = 0;
    S.factors.forEach((f, i) => {
      const letter = f.use ? LET[li++] : '–';
      h += '<tr><td>' + (lab ? '<label class="doe-cb"><input type="checkbox" data-fuse="' + i + '"' + (f.use ? ' checked' : '') + ' aria-label="Study ' + esc(f.name) + '"></label>' : '') + '</td><td><b>' + letter + '</b></td>' +
        '<td>' + (lab ? esc(f.name) : '<input type="text" data-fname="' + i + '" value="' + esc(f.name) + '" maxlength="30" aria-label="Factor ' + (i + 1) + ' name">') + '</td>' +
        '<td>' + (lab ? esc(f.unit) : '<input type="text" class="doe-u" data-funit="' + i + '" value="' + esc(f.unit) + '" maxlength="12" aria-label="Factor ' + (i + 1) + ' unit">') + '</td>' +
        '<td><input type="number" step="any" data-flo="' + i + '" value="' + f.lo + '" aria-label="' + esc(f.name || 'Factor') + ' low"></td><td><input type="number" step="any" data-fhi="' + i + '" value="' + f.hi + '" aria-label="' + esc(f.name || 'Factor') + ' high"></td>' +
        (lab ? '' : '<td><button type="button" class="doe-x" data-fdel="' + i + '" aria-label="Remove ' + esc(f.name || 'factor') + '"' + (S.factors.length <= 2 ? ' disabled' : '') + '>Remove</button></td>') + '</tr>';
    });
    h += '</tbody></table></div><p class="doe-warn" id="doe-rmsg" role="alert" hidden></p>' + (lab ? '' : '<button type="button" class="doe-btn" id="doe-fadd"' + (S.factors.length >= 7 ? ' disabled' : '') + '>Add a factor</button>');
    if (!lab) h += '<h2>Responses</h2><div class="doe-row">' + S.responses.map((r, i) => '<label class="doe-f">Response ' + (i + 1) + (i ? ' (optional)' : '') + '<input type="text" data-rname="' + i + '" value="' + esc(r.name) + '" maxlength="30"></label><label class="doe-f">Unit<input type="text" class="doe-u" data-runit="' + i + '" value="' + esc(r.unit) + '" maxlength="12"></label>').join('') + '</div>';
    h += '<h2>Design</h2>';
    if (k < 2) h += '<p class="doe-warn">Choose at least two factors.</p>';
    else {
      h += '<div class="doe-row"><label class="doe-f doe-wide">Design<select id="doe-kind">' + ks.map(o => '<option value="' + o[0] + '"' + (o[0] === specKey() ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select></label>' +
        '<label class="doe-f">Centre points<input type="number" min="' + (S.kind === 'ccr' ? 1 : 0) + '" max="10" step="1" id="doe-cen" value="' + S.centre + '"></label>' +
        '<label class="doe-f">Replicates<input type="number" min="1" max="3" step="1" id="doe-rep" value="' + S.reps + '"></label>' +
        '<label class="doe-cbl"><input type="checkbox" id="doe-rnd"' + (S.randomise ? ' checked' : '') + '> Randomise run order</label></div>';
      h += '<div id="doe-sumw"></div><p class="doe-warn" id="doe-chg" hidden>These changes apply to the next run sheet. The current sheet keeps the factors and ranges it was made with.</p>';
      h += '<div class="doe-actions"><button type="button" class="btn btn-primary" id="doe-make">Create the run sheet</button></div>';
    }
    setPanel(h);
    refreshPlan();
  }
  // update the design summary in place, so a field edit does not rebuild the buttons under the pointer
  function refreshPlan() {
    const w = $('#doe-sumw'), b = $('#doe-make'); if (!w || !b) return;
    const d = D.makeDesign(spec()), out = outside(d);
    w.innerHTML = '<div class="doe-sum">' + designSummary(d) + '</div>' + (out ? '<p class="doe-warn">' + esc(out) + '</p>' : '');
    b.disabled = !!(out || !d); b.textContent = S.design ? 'Replace the run sheet with this design' : 'Create the run sheet';
    const chg = S.design && S.design.fidx && (S.design.fidx.join() !== S.factors.map((f, i) => f.use ? i : -1).filter(i => i >= 0).join() || S.design.fidx.some((fi, j) => S.design.factors[j].lo !== S.factors[fi].lo || S.design.factors[j].hi !== S.factors[fi].hi));
    $('#doe-chg').hidden = !chg;
  }
  function rangeNote(m) { const r = $('#doe-rmsg'); if (r) { r.textContent = m; r.hidden = !m; } }
  function outside(d) {
    if (!d || S.mode !== 'lab' || !d.alpha || d.alpha <= 1) return '';
    const bad = [];
    S.factors.forEach((f, fi) => { if (!f.use) return; const mid = (f.lo + f.hi) / 2, half = (f.hi - f.lo) / 2, b = V.factors[fi];
      if (mid - d.alpha * half < b.lo - 1e-9 || mid + d.alpha * half > b.hi + 1e-9) bad.push(f.name); });
    return bad.length ? 'The axial points (±' + d.alpha.toFixed(3) + ') would take ' + bad.join(', ') + ' outside what this reactor can run. Narrow those ranges, or use the face-centred design.' : '';
  }
  function spec() { return { factors: used(), kind: S.kind, p: S.p, centre: S.centre, reps: S.reps, randomise: S.randomise, seed: S.seed }; }
  function designSummary(d) {
    if (!d) return '<p class="doe-warn">That design is not available for this number of factors.</p>';
    const k = d.k, n = d.runs.length, tms = D.defaultModel(d), names = tms.slice(1).map(D.termName);
    let h = '<p><b>' + n + ' runs</b>' + (S.centre ? ', including ' + S.centre + ' centre point' + (S.centre > 1 ? 's' : '') : '') + '. The model can estimate: ' + esc(names.join(', ')) + '.</p>';
    if (d.kind === 'full') h += '<p>Every combination of low and high is run, so every main effect and interaction is estimated on its own.' + (k >= 5 ? ' With ' + k + ' factors that is a lot of runs: a fractional design would usually do.' : '') + '</p>';
    if (d.kind === 'frac') {
      const res = d.resolution, R = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][res];
      h += '<p><b>Resolution ' + R + '.</b> ' + (res === 3 ? 'Main effects are mixed up (aliased) with two-factor interactions. Use it only to screen out unimportant factors, then follow up.' : res === 4 ? 'Main effects are clear of two-factor interactions, but two-factor interactions are aliased with each other.' : 'Main effects and two-factor interactions are all clear of each other.') + ' Generators: ' + Object.keys(d.gens).map(g => g + ' = ' + d.gens[g]).join(', ') + '.</p>';
      const al = [];
      for (let i = 0; i < k; i++) { const a = D.aliasesOf(LET[i], d.words, 3); if (a.length) al.push(LET[i] + ' = ' + a.join(' = ')); }
      const seen = new Set();
      for (let i = 0; i < k; i++) for (let j = i + 1; j < k; j++) { const e = LET[i] + LET[j], a = D.aliasesOf(e, d.words, 2); if (!a.length || a.some(x => x.length === 1) || seen.has(e)) continue; a.forEach(x => seen.add(x)); al.push(e + ' = ' + a.join(' = ')); }
      if (al.length) h += '<details><summary>Alias structure (up to three-factor interactions)</summary><p class="doe-mono">' + esc(al.join('   ')) + '</p></details>';
    }
    if (d.kind === 'pb') h += '<p>Main effects only. Each main effect is partly mixed with many two-factor interactions, so use it to find the few factors that matter, not to model them.</p>';
    if (d.kind === 'ccf' || d.kind === 'ccr') h += '<p>Factorial corners, axial points at ' + (d.kind === 'ccf' ? '±1 (on the faces of the cube, so every run stays inside your ranges)' : '±' + d.alpha.toFixed(3) + ' (outside your low and high: check that those settings are safe to run)') + ' and centre points. Fits a full quadratic model, so it can find a maximum or a minimum inside the ranges.</p>';
    if (!S.centre && d.kind !== 'ccf' && d.kind !== 'ccr') h += '<p class="doe-warn">No centre points: you will not be able to check for curvature' + (S.reps < 2 ? ', and with no repeated runs the error estimate will be weak' : '') + '.</p>';
    if (S.mode === 'lab') h += '<p class="doe-hint">These ' + n + ' runs will be added to your experiment count.</p>';
    return h;
  }

  // ---------------- 2. run sheet ----------------
  function runs() { intro();
    const d = S.design;
    if (!d) { setPanel('<p class="doe-hint">No run sheet yet. Go to <button type="button" class="doe-link" data-go="plan">Plan</button> and create one.</p>'); return; }
    const R = respOn(), F = d.factors;
    const done = d.runs.filter((_, i) => S.y[0][i] != null).length;
    const heldTxt = S.mode === 'lab' && d.held ? S.factors.map((f, fi) => d.fidx.includes(fi) ? '' : f.name + ' ' + niceNum(d.held[fi]) + ' ' + f.unit).filter(Boolean).join(', ') : '';
    let h = '<h2>Run sheet <small id="doe-done">' + done + ' of ' + d.runs.length + ' runs have results</small></h2>' +
      (heldTxt ? '<p class="doe-hint">Held constant: ' + esc(heldTxt) + '.</p>' : '') + '<p class="doe-hint">Run the experiments in the order of the first column. Randomising protects the results from drift (a catalyst batch, the weather, an operator) being mistaken for a factor effect.</p>';
    h += '<div class="doe-actions">' + (S.mode === 'lab' ? '<button type="button" class="btn btn-primary" id="doe-next"' + (done === d.runs.length ? ' disabled' : '') + '>Run the next experiment</button><button type="button" class="btn btn-outline" id="doe-all"' + (done === d.runs.length ? ' disabled' : '') + '>Run all remaining</button>' : '<button type="button" class="btn btn-outline" id="doe-paste">Paste results</button>') + '<button type="button" class="btn btn-outline" id="doe-csv">Download run sheet (.csv)</button><button type="button" class="btn btn-outline" id="doe-print">Print</button></div>';
    if (pasteMsg) { h += '<p class="doe-warn" role="status">' + esc(pasteMsg) + '</p>'; pasteMsg = ''; }
    h += '<div id="doe-pastebox" hidden><label class="doe-f doe-wide">One line per run, in run order; leave a line blank for a run with no result. With two responses, separate them with a tab, a semicolon or a comma (copying two columns from a spreadsheet gives tabs).<textarea id="doe-pastet" rows="6"></textarea></label><button type="button" class="doe-btn" id="doe-pasteok">Fill in the results</button></div>';
    const order = d.runs.map((r, i) => i).sort((a, b) => d.runs[a].run - d.runs[b].run);
    h += '<div class="doe-scroll"><table class="doe-t doe-runs"><thead><tr><th>Run</th><th>Std</th><th>Type</th>' + F.map((f, j) => '<th>' + LET[j] + ': ' + esc(f.name) + (f.unit ? ' <small>' + esc(f.unit) + '</small>' : '') + '</th>').join('') + R.map(j => '<th>' + esc(S.responses[j].name) + (S.responses[j].unit ? ' <small>' + esc(S.responses[j].unit) + '</small>' : '') + '</th>').join('') + '</tr></thead><tbody>';
    order.forEach(i => {
      const r = d.runs[i];
      h += '<tr class="' + r.type + '"><td><b>' + r.run + '</b></td><td>' + r.std + '</td><td>' + r.type + '</td>' + F.map((f, j) => '<td>' + niceNum(D.toActual(f, r.x[j])) + '</td>').join('') +
        R.map(j => '<td>' + (S.mode === 'lab' ? (S.y[j][i] != null ? S.y[j][i] : '–') : '<input type="number" step="any" data-y="' + j + '|' + i + '" value="' + (S.y[j][i] != null ? S.y[j][i] : '') + '" aria-label="Run ' + r.run + ' ' + esc(S.responses[j].name) + '">') + '</td>').join('') + '</tr>';
    });
    h += '</tbody></table></div>';
    h += '<div class="doe-actions" id="doe-goan"' + (done >= Math.min(d.runs.length, 4) ? '' : ' hidden') + '><button type="button" class="btn btn-primary" data-go="analyse">Analyse the results</button></div>';
    setPanel(h);
  }
  function runsCount() {
    const d = S.design, done = d.runs.filter((_, i) => S.y[0][i] != null).length;
    $('#doe-done').textContent = done + ' of ' + d.runs.length + ' runs have results'; $('#doe-goan').hidden = done < Math.min(d.runs.length, 4);
  }
  const niceNum = v => { const a = Math.abs(v); return a >= 100 ? v.toFixed(0) : a >= 10 ? (+v.toFixed(1)).toString() : (+v.toFixed(2)).toString(); };
  // full set of reactor settings for coded point x of the current design (factor map frozen when the sheet was made)
  function settings(x) {
    const d = S.design, all = d.held.slice();
    d.fidx.forEach((fi, j) => { all[fi] = D.toActual(d.factors[j], x[j]); });
    return all;
  }
  function labRun(i) {
    const out = V.run(settings(S.design.runs[i].x), labRng); S.y[0][i] = out[0]; S.y[1][i] = out[1]; S.used++;
  }

  // ---------------- 3. analyse ----------------
  function fitNow() {
    const d = S.design; if (!d) return null;
    if (!respOn().includes(resp)) resp = 0;
    [0, 1].forEach(j => { if (!T2[j]) T2[j] = D.defaultModel(d); });
    models = [0, 1].map(j => respOn().includes(j) && S.y[j].some(v => v != null) ? D.fit(d, T2[j], d.runs.map((_, i) => S.y[j][i])) : null);
    return models[resp];
  }
  function analyse() { intro();
    const d = S.design;
    if (!d) { setPanel('<p class="doe-hint">No results to analyse yet. Start at <button type="button" class="doe-link" data-go="plan">Plan</button>.</p>'); return; }
    const m = fitNow(), R = respOn(), F = d.factors, two = d.kind !== 'ccf' && d.kind !== 'ccr';
    let h = (R.length > 1 ? '<div class="doe-row"><label class="doe-f">Response<select id="doe-resp">' + R.map(j => '<option value="' + j + '"' + (j === resp ? ' selected' : '') + '>' + esc(S.responses[j].name) + '</option>').join('') + '</select></label></div>' : '');
    h += '<h2>Model terms</h2><p class="doe-hint">Untick a term to drop it from the model. Keep a main effect if an interaction that contains it stays in.</p><div class="doe-chips">' +
      D.candidateTerms(d.k, d.kind).slice(1).map(t => { const on = T2[resp].some(u => D.termName(u) === D.termName(t)); return '<button type="button" class="doe-chip' + (on ? ' on' : '') + '" data-term="' + D.termName(t) + '" aria-pressed="' + on + '">' + D.termName(t) + '</button>'; }).join('') +
      '</div><div class="doe-actions"><button type="button" class="doe-btn" id="doe-prune">Drop terms with p above 0.05</button><button type="button" class="doe-btn" id="doe-tdef">Back to the full model</button></div>';
    if (!m) { setPanel(h + '<p class="doe-warn">No results yet for this response.</p>'); return; }
    if (m.error) { setPanel(h + '<p class="doe-warn">' + esc(m.error) + '</p>'); return; }
    const unit = S.responses[resp].unit;
    h += '<h2>What the data say</h2><ul class="doe-story">' + story(m, d, F, unit) + '</ul>';
    h += '<h2>Effects</h2><p class="doe-hint">' + (m.method === 't' ? 'Significance from a t-test with ' + m.df + ' degrees of freedom for error.' : m.fewEffects ? 'Too few runs are left over to estimate the error, and too few effects for Lenth’s method, so no p-values can be given. Compare the sizes of the effects, and add centre points or replicates.' : 'Too few runs are left over to estimate the error, so significance comes from Lenth’s method, which treats the small effects as noise. Add centre points or replicates for a proper error estimate.') + (two ? ' Effect = change in the response going from low to high.' : ' Coefficients are in coded units (−1 to +1).') + '</p>';
    h += '<div class="doe-scroll"><table class="doe-t"><thead><tr><th>Term</th>' + (two ? '<th>Effect</th>' : '') + '<th>Coefficient</th><th>SE</th><th>t</th><th>p</th><th></th></tr></thead><tbody>' +
      m.coef.map(c => '<tr><td><b>' + esc(c.name) + '</b>' + (c.t.length ? ' <small>' + esc(c.t.map(i => F[i].name).filter((v, i2, a) => a.indexOf(v) === i2).join(' × ')) + (c.t.length === 2 && c.t[0] === c.t[1] ? '²' : '') + '</small>' : '') + '</td>' + (two ? '<td>' + fmt(c.effect) + '</td>' : '') + '<td>' + fmt(c.b, 3) + '</td><td>' + fmt(c.se, 3) + '</td><td>' + fmt(c.tv) + '</td><td>' + pfmt(c.p) + '</td><td>' + (c.t.length && c.p != null && c.p < 0.05 ? '<span class="doe-sig">significant</span>' : '') + '</td></tr>').join('') + '</tbody></table></div>';
    h += '<p class="doe-stats">R² ' + (m.R2 == null ? '– (all results are equal)' : fmt(m.R2 * 100, 1) + ' %') + (m.R2adj != null ? ' · adjusted R² ' + fmt(m.R2adj * 100, 1) + ' %' : '') + (m.s != null ? ' · standard deviation ' + fmt(m.s) + ' ' + esc(unit) : '') + (m.pModel != null ? ' · model p ' + pfmt(m.pModel) : '') + (m.lof ? ' · lack of fit p ' + pfmt(m.lof.p) : '') + '</p>';
    h += '<div class="doe-charts">' +
      '<figure><figcaption>Pareto chart of standardised effects</figcaption>' + pareto(m) + '</figure>' +
      '<figure><figcaption>Main effects</figcaption>' + mainEffects(m, d, F) + '</figure>' +
      '<figure><figcaption>Interaction <select id="doe-ia" aria-label="Interaction to plot">' + pairOptions(d.k) + '</select></figcaption>' + interaction(m, d, F) + '</figure>' +
      '<figure><figcaption>Residuals against fitted values</figcaption>' + resid(m) + '</figure>' +
      (two && m.coef.length > 3 ? '<figure><figcaption>Normal plot of effects</figcaption>' + normPlot(m) + '</figure>' : '') +
      '</div>';
    h += '<div class="doe-actions"><button type="button" class="btn btn-primary" data-go="optimise">Find the best settings</button></div>';
    setPanel(h);
  }
  function story(m, d, F, unit) {
    const out = [], sig = m.coef.filter(c => c.t.length && c.p != null && c.p < 0.05).sort((a, b) => Math.abs(b.b) - Math.abs(a.b));
    const two = d.kind !== 'ccf' && d.kind !== 'ccr';
    if (m.method === 'lenth' && m.fewEffects) out.push('No significance test is possible with this design. Look at which effects are much larger than the rest.');
    else if (!sig.length) out.push('No term is significant at the 5 % level. Either the factors really do not matter over these ranges, or the noise is too large: widen the ranges or add replicates.');
    sig.slice(0, 4).forEach(c => {
      if (c.t.length === 1) { const f = F[c.t[0]]; out.push('<b>' + esc(f.name) + '</b>: ' + (two ? 'going from ' + niceNum(f.lo) + ' to ' + niceNum(f.hi) + ' ' + esc(f.unit) + ' ' + (c.effect > 0 ? 'raises' : 'lowers') + ' the response by ' + fmt(Math.abs(c.effect), 2) + ' ' + esc(unit) + ' on average' : (c.b > 0 ? 'raises' : 'lowers') + ' the response as it increases (linear coefficient ' + fmt(c.b) + ')') + '.'); }
      else if (c.t[0] === c.t[1]) out.push('<b>' + esc(F[c.t[0]].name) + '</b> has a curved effect (' + (c.b < 0 ? 'a maximum' : 'a minimum') + ' inside or near the range).');
      else out.push('<b>' + esc(F[c.t[0]].name) + ' × ' + esc(F[c.t[1]].name) + '</b> interact: the effect of one depends on the setting of the other. Look at the interaction plot.');
    });
    if (d.kind === 'frac' && d.resolution === 4 && sig.some(c => c.t.length === 2 && c.t[0] !== c.t[1])) {
      const ia = sig.filter(c => c.t.length === 2 && c.t[0] !== c.t[1]).map(c => c.name + ' = ' + [c.name].concat(D.aliasesOf(c.name, d.words, 2)).slice(1).join(' = ')).filter(x => !/= $/.test(x));
      if (ia.length) out.push('Resolution IV: each two-factor interaction is aliased with others (' + esc(ia.join('; ')) + '). The data cannot tell which one is real; use chemistry, or a few extra runs, to decide.');
    }
    if (d.kind === 'frac' && d.resolution === 3) out.push('This is a resolution III design: each main effect is aliased with two-factor interactions, so a large “main effect” may really be an interaction. Confirm with a follow-up design.');
    if (d.kind === 'pb') out.push('Plackett–Burman results only rank the factors. Take the important ones forward to a factorial or a central composite design.');
    if (m.curv) {
      if (m.curv.p != null && m.curv.p < 0.05) out.push('<b>Curvature:</b> the centre points average ' + fmt(m.curv.mc) + ' against ' + fmt(m.curv.mf) + ' at the corners (p ' + pfmt(m.curv.p) + '). The response is curved, so a straight-line model will mislead you about where the optimum is. Add axial points: run a central composite design on the important factors.');
      else out.push('No significant curvature: the centre points (' + fmt(m.curv.mc) + ') agree with the corners (' + fmt(m.curv.mf) + ').');
    }
    if (m.lof && m.lof.p != null && m.lof.p < 0.05) out.push('<b>Lack of fit</b> is significant (p ' + pfmt(m.lof.p) + '): the model misses a real pattern in the data. Add terms or a curved model.');
    if (m.R2adj != null && m.R2adj < 0.6) out.push('The model explains only ' + fmt(m.R2adj * 100, 0) + ' % of the variation (adjusted). Treat its predictions with care.');
    return out.map(x => '<li>' + x + '</li>').join('');
  }
  function pairOptions(k) { let o = ''; for (let i = 0; i < k; i++) for (let j = i + 1; j < k; j++) o += '<option value="' + i + ',' + j + '"' + (chartPair[0] === i && chartPair[1] === j ? ' selected' : '') + '>' + LET[i] + ' × ' + LET[j] + '</option>'; return o; }
  // ---- charts (SVG) ----
  const W = 360, H = 220;
  function axes(x0, x1, y0, y1, xl, yl, l, b) {
    let g = '<line x1="' + l + '" y1="' + (H - b) + '" x2="' + (W - 8) + '" y2="' + (H - b) + '" class="doe-ax"/><line x1="' + l + '" y1="8" x2="' + l + '" y2="' + (H - b) + '" class="doe-ax"/>';
    [0, 0.5, 1].forEach(f => { const v = y0 + f * (y1 - y0), y = H - b - f * (H - b - 8); g += '<text x="' + (l - 4) + '" y="' + (y + 4) + '" class="doe-tk" text-anchor="end">' + niceNum(v) + '</text>'; });
    if (yl) g += '<text x="10" y="' + (H / 2) + '" class="doe-tk" transform="rotate(-90 10 ' + (H / 2) + ')" text-anchor="middle">' + esc(yl) + '</text>';
    if (xl) g += '<text x="' + ((l + W) / 2) + '" y="' + (H - 4) + '" class="doe-tk" text-anchor="middle">' + esc(xl) + '</text>';
    return g;
  }
  const svg = (g, lab) => '<svg viewBox="0 0 ' + W + ' ' + H + '" class="doe-svg" role="img" aria-label="' + esc(lab) + '">' + g + '</svg>';
  function pareto(m) {
    const cs = m.coef.filter(c => c.t.length && c.tv != null).map(c => ({ n: c.name, v: Math.abs(c.tv) })).sort((a, b) => b.v - a.v).slice(0, 14);
    if (!cs.length) return '<p class="doe-hint">Nothing to plot.</p>';
    const l = 46, top = 8, bh = Math.min(18, (H - 30) / cs.length), mx = Math.max(m.tcrit || 0, ...cs.map(c => c.v)) * 1.1 || 1;
    const X = v => l + v / mx * (W - l - 14);
    let g = '';
    cs.forEach((c, i) => { const y = top + i * bh; g += '<rect x="' + l + '" y="' + y + '" width="' + (X(c.v) - l).toFixed(1) + '" height="' + (bh * 0.72).toFixed(1) + '" class="' + (c.v >= (m.tcrit || Infinity) ? 'doe-bar sig' : 'doe-bar') + '"/><text x="' + (l - 4) + '" y="' + (y + bh * 0.6) + '" class="doe-tk" text-anchor="end">' + esc(c.n) + '</text>'; });
    if (m.tcrit) g += '<line x1="' + X(m.tcrit) + '" x2="' + X(m.tcrit) + '" y1="4" y2="' + (top + cs.length * bh) + '" class="doe-crit"/><text x="' + (X(m.tcrit) + 3) + '" y="' + (top + cs.length * bh + 12) + '" class="doe-tk">p = 0.05</text>';
    return svg(g, 'Pareto chart of standardised effects');
  }
  function mainEffects(m, d, F) {
    const two = d.kind !== 'ccf' && d.kind !== 'ccr', k = d.k, l = 40, b = 30, cw = (W - l - 10) / k, rows = two ? m.rows.filter(r => r.type !== 'centre') : m.rows;
    const cen = two ? m.rows.filter(r => r.type === 'centre').map(r => r.y) : [], cm = cen.length ? cen.reduce((a, c) => a + c, 0) / cen.length : null;
    const means = F.map((f, j) => {
      const lv = {}; rows.forEach(r => { const key = r.x[j].toFixed(3); (lv[key] = lv[key] || []).push(r.y); });
      return Object.keys(lv).map(Number).sort((a, c) => a - c).map(x => ({ x, y: lv[x.toFixed(3)].reduce((s, v) => s + v, 0) / lv[x.toFixed(3)].length }));
    });
    const ys = means.flat().map(p => p.y).concat(cm != null ? [cm] : []), lo = Math.min(...ys), hi = Math.max(...ys), sp = hi - lo || 1;
    const Y = v => H - b - (v - lo) / sp * (H - b - 14);
    let g = axes(0, 1, lo, hi, '', '', l, b);
    if (cm != null) g += '<line x1="' + l + '" x2="' + (W - 8) + '" y1="' + Y(cm).toFixed(1) + '" y2="' + Y(cm).toFixed(1) + '" class="doe-crit"/><text x="' + (W - 10) + '" y="' + (Y(cm) - 4).toFixed(1) + '" class="doe-tk" text-anchor="end">centre points</text>';
    means.forEach((pts, j) => {
      const xs = pts.map(p => p.x), xmn = Math.min(...xs), xmx = Math.max(...xs), X = x => l + j * cw + 8 + (xmx > xmn ? (x - xmn) / (xmx - xmn) : 0.5) * (cw - 16);
      g += '<polyline fill="none" stroke="' + COL[j % 4] + '" stroke-width="2" points="' + pts.map(p => X(p.x).toFixed(1) + ',' + Y(p.y).toFixed(1)).join(' ') + '"/>' + pts.map(p => '<circle cx="' + X(p.x).toFixed(1) + '" cy="' + Y(p.y).toFixed(1) + '" r="3" fill="' + COL[j % 4] + '"/>').join('');
      g += '<text x="' + (l + j * cw + cw / 2) + '" y="' + (H - b + 14) + '" class="doe-tk" text-anchor="middle">' + LET[j] + '</text>';
    });
    g += '<text x="' + ((l + W) / 2) + '" y="' + (H - 3) + '" class="doe-tk" text-anchor="middle">mean response at each level of each factor</text>';
    return svg(g, 'Main effects plot') + (cm != null ? '<p class="doe-hint">Corner runs only. If the dashed centre-point line sits well away from the middle of the lines, the response is curved.</p>' : '');
  }
  function interaction(m, d, F) {
    const [a, c] = chartPair; if (c >= d.k) return '';
    const l = 40, b = 30, xs = [-1, 1], base = Array(d.k).fill(0);
    const pts = [-1, 1].map(cv => xs.map(xv => { const x = base.slice(); x[a] = xv; x[c] = cv; return D.predict(m, x); }));
    const ys = pts.flat(), lo = Math.min(...ys), hi = Math.max(...ys), sp = hi - lo || 1;
    const X = xv => l + 20 + (xv + 1) / 2 * (W - l - 60), Y = v => H - b - (v - lo) / sp * (H - b - 26);
    let g = axes(0, 1, lo, hi, F[a].name + ': low → high', '', l, b);
    pts.forEach((p, i) => { g += '<polyline fill="none" stroke="' + COL[i] + '" stroke-width="2.5" points="' + p.map((v, k2) => X(xs[k2]).toFixed(1) + ',' + Y(v).toFixed(1)).join(' ') + '"/><rect x="' + (l + 14 + i * 130) + '" y="6" width="14" height="3" fill="' + COL[i] + '"/><text x="' + (l + 32 + i * 130) + '" y="11" class="doe-tk">' + esc(F[c].name.slice(0, 14)) + ' ' + (i ? 'high' : 'low') + '</text>'; });
    return svg(g, 'Interaction plot') + '<p class="doe-hint">Model predictions with the other factors at their centre. Parallel lines mean no interaction.</p>';
  }
  function resid(m) {
    const l = 40, b = 30, f = m.fitted, r = m.res, fx0 = Math.min(...f), fx1 = Math.max(...f), rm = Math.max(...r.map(Math.abs)) || 1;
    const X = v => l + (fx1 > fx0 ? (v - fx0) / (fx1 - fx0) : 0.5) * (W - l - 16) + 4, Y = v => (H - b) / 2 + 4 - v / rm * ((H - b) / 2 - 8);
    let g = axes(0, 1, -rm, rm, 'fitted value', '', l, b) + '<line x1="' + l + '" x2="' + (W - 8) + '" y1="' + Y(0) + '" y2="' + Y(0) + '" class="doe-crit"/>';
    f.forEach((v, i) => { g += '<circle cx="' + X(v).toFixed(1) + '" cy="' + Y(r[i]).toFixed(1) + '" r="3.2" class="doe-pt"/>'; });
    return svg(g, 'Residuals against fitted values') + '<p class="doe-hint">Should look like random scatter. A funnel or a curve means the model is missing something.</p>';
  }
  function normPlot(m) {
    const cs = m.coef.filter(c => c.t.length).map(c => ({ n: c.name, v: c.effect != null ? c.effect : 2 * c.b })).sort((a, b) => a.v - b.v), n = cs.length;
    const l = 40, b = 30, q = cs.map((_, i) => D.normInv((i + 0.5) / n)), vx0 = cs[0].v, vx1 = cs[n - 1].v;
    const X = v => l + 6 + (vx1 > vx0 ? (v - vx0) / (vx1 - vx0) : 0.5) * (W - l - 50), Y = z => H - b - (z + 2.2) / 4.4 * (H - b - 10);
    let g = axes(0, 1, -2.2, 2.2, 'effect', 'normal score', l, b);
    cs.forEach((c, i) => { const sig = (m.coef.find(x => x.name === c.n) || {}).p < 0.05; g += '<circle cx="' + X(c.v).toFixed(1) + '" cy="' + Y(q[i]).toFixed(1) + '" r="3.5" class="' + (sig ? 'doe-pt sig' : 'doe-pt') + '"/>' + (sig ? '<text x="' + (X(c.v) + 6).toFixed(1) + '" y="' + (Y(q[i]) + 4).toFixed(1) + '" class="doe-tk">' + esc(c.n) + '</text>' : ''); });
    return svg(g, 'Normal plot of effects') + '<p class="doe-hint">Effects on a straight line through the middle are noise; points far off the line are real.</p>';
  }

  // ---------------- 4. optimise ----------------
  function optimiseTab() { intro();
    const d = S.design;
    if (!d) { setPanel('<p class="doe-hint">Nothing to optimise yet. Start at <button type="button" class="doe-link" data-go="plan">Plan</button>.</p>'); return; }
    fitNow();
    const R = respOn().filter(j => models[j] && !models[j].error), F = d.factors, lab = S.mode === 'lab';
    if (!R.length) { setPanel('<p class="doe-warn">Enter results and fit a model first.</p>'); return; }
    let h = '<h2>Goals</h2><p class="doe-hint">For each response, say what you want and the range you would accept. The tool searches inside your tested ranges for the settings that best meet all goals at once (desirability).</p><div class="doe-scroll"><table class="doe-t"><thead><tr><th>Response</th><th>Goal</th><th>Acceptable from</th><th>to</th><th>Target</th></tr></thead><tbody>' +
      R.map(j => { const g = goals[j]; return '<tr><td>' + esc(S.responses[j].name) + '</td><td><select data-gt="' + j + '" aria-label="Goal for ' + esc(S.responses[j].name) + '"><option value="max"' + (g.type === 'max' ? ' selected' : '') + '>Maximise</option><option value="min"' + (g.type === 'min' ? ' selected' : '') + '>Minimise</option><option value="target"' + (g.type === 'target' ? ' selected' : '') + '>Hit a target</option><option value="none"' + (g.type === 'none' ? ' selected' : '') + '>Ignore</option></select></td><td><input type="number" step="any" data-glo="' + j + '" value="' + g.lo + '" aria-label="' + esc(S.responses[j].name) + ', acceptable from"></td><td><input type="number" step="any" data-ghi="' + j + '" value="' + g.hi + '" aria-label="' + esc(S.responses[j].name) + ', acceptable to"></td><td>' + (g.type === 'target' ? '<input type="number" step="any" data-gtt="' + j + '" value="' + g.t + '" aria-label="' + esc(S.responses[j].name) + ' target">' : '–') + '</td></tr>'; }).join('') + '</tbody></table></div>';
    h += '<div class="doe-actions"><button type="button" class="btn btn-primary" id="doe-opt">Find the best settings</button></div><div id="doe-optres">';
    if (opt) {
      const warn = [], two = d.kind !== 'ccf' && d.kind !== 'ccr';
      h += '<h2>Best settings found</h2><div class="doe-scroll"><table class="doe-t"><thead><tr>' + F.map((f, j) => '<th>' + LET[j] + ': ' + esc(f.name) + '</th>').join('') + R.map(j => '<th>Predicted ' + esc(S.responses[j].name) + '</th>').join('') + '<th>Desirability</th></tr></thead><tbody><tr>' +
        F.map((f, j) => '<td>' + niceNum(D.toActual(f, opt.x[j])) + ' ' + esc(f.unit) + '</td>').join('') + R.map(j => { const v = D.predict(models[j], opt.x), ys = models[j].Y; if (v > Math.max(...ys) + 0.02 * Math.abs(Math.max(...ys)) || v < Math.min(...ys) - 0.02 * Math.abs(Math.min(...ys))) warn.push('The predicted ' + S.responses[j].name.toLowerCase() + ' (' + niceNum(v) + ') is outside anything you measured. That is extrapolation: confirm it before you trust it.'); return '<td>' + niceNum(v) + ' ' + esc(S.responses[j].unit) + '</td>'; }).join('') + '<td>' + fmt(opt.D) + '</td></tr></tbody></table></div>';
      if (two && R.some(j => models[j].curv && models[j].curv.p != null && models[j].curv.p < 0.05)) warn.push('The curvature check was significant, but this design can only fit straight lines and interactions. The true optimum may be inside the ranges where this model cannot see it. Run a central composite design on the important factors.');
      if (d.kind === 'pb') warn.push('A screening design is not meant for optimising. Use it to choose the factors, then run a factorial or central composite design.');
      if (R.every(j => goals[j].type === 'none')) warn.push('Every response is set to Ignore, so there is nothing to optimise. Choose a goal for at least one response.');
      else if (opt.D === 0) warn.push('No setting meets every goal. Relax a limit, or look at the contour plot to see how close you can get.');
      if (warn.length) h += '<ul class="doe-warnl">' + warn.map(w => '<li>' + esc(w) + '</li>').join('') + '</ul>';
      h += '<figure class="doe-contour"><figcaption>Contour plot of <select id="doe-cr" aria-label="Response for contour">' + R.map(j => '<option value="' + j + '"' + (j === resp ? ' selected' : '') + '>' + esc(S.responses[j].name) + '</option>').join('') + '</select> against <select id="doe-cp" aria-label="Factors for contour">' + pairOptions(d.k) + '</select> <small>(other factors at the best settings; blue is low, orange is high, white meets every goal)</small></figcaption><canvas id="doe-cv" width="640" height="420" role="img" aria-label="Contour plot"></canvas></figure>';
      if (lab) h += '<h2>Confirm it</h2><p class="doe-hint">Run three confirmation experiments at the best settings. This is how you prove the model in a real lab, and it is how this exercise is scored.</p><div class="doe-actions"><button type="button" class="btn btn-primary" id="doe-confirm">Run 3 confirmation experiments</button></div>' + (conf ? confHtml() : '');
    }
    h += '</div>';
    setPanel(h);
    if (opt) contour();
  }
  function confHtml() {
    const ok = conf.ys.every(y => y[0] >= V.spec.yieldMin && y[1] <= V.spec.impMax);
    let best = 0; try { best = +(localStorage.getItem('pcme-doe-best') || 0); } catch (e) { /* storage off */ }
    const score = ok ? Math.max(20, Math.min(100, 100 - Math.max(0, conf.used - 25) * 2)) : 0;
    if (ok && (!best || score > best)) { try { localStorage.setItem('pcme-doe-best', String(score)); } catch (e) { /* storage off */ } }
    return '<div class="doe-result ' + (ok ? 'ok' : 'bad') + '"><p><b>' + (ok ? 'Spec met.' : 'Not there yet.') + '</b> Confirmation runs: ' + conf.ys.map(y => y[0] + ' % yield, ' + y[1] + ' area % impurity X').join('; ') + '.</p><p>' +
      (ok ? 'You used ' + conf.used + ' experiments in all. Score ' + score + ' out of 100' + (best && score <= best ? ' (your best is ' + best + ')' : ' (your best so far)') + '. 25 experiments or fewer scores full marks.' : 'At least one confirmation run is outside the spec (yield ' + V.spec.yieldMin + ' % or more, impurity X ' + V.spec.impMax + ' area % or less). Look at what the analysis told you: is there curvature? Which factors drive the impurity? Plan a follow-up design.') + '</p></div>';
  }
  function contour() {
    const cv = $('#doe-cv'); if (!cv) return;
    const d = S.design, F = d.factors, j = +($('#doe-cr') || { value: resp }).value, m = models[j]; if (!m || m.error) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2), Wc = Math.max(280, Math.min(640, cv.clientWidth || 640)), Hc = Math.round(Wc * 0.66);
    cv.width = Math.round(Wc * dpr); cv.height = Math.round(Hc * dpr); cv.style.height = Hc + 'px';
    const [a, b] = chartPair, ctx = cv.getContext('2d'), sm = Wc < 420, l = sm ? 52 : 70, bt = sm ? 42 : 50, pw = Wc - l - 14, ph = Hc - bt - 14;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, Wc, Hc);
    const N = 60, vals = [];
    let lo = Infinity, hi = -Infinity;
    for (let iy = 0; iy <= N; iy++) for (let ix = 0; ix <= N; ix++) { const x = opt.x.slice(); x[a] = -1 + 2 * ix / N; x[b] = -1 + 2 * iy / N; const v = D.predict(m, x); vals.push(v); lo = Math.min(lo, v); hi = Math.max(hi, v); }
    const ok = (x) => respOn().every(r => { const g = goals[r], mm = models[r]; if (!mm || mm.error || g.type === 'none') return true; const v = D.predict(mm, x); return g.type === 'max' ? v >= g.lo : g.type === 'min' ? v <= g.hi : v >= g.lo && v <= g.hi; });
    const cw = pw / N, ch = ph / N;
    for (let iy = 0; iy < N; iy++) for (let ix = 0; ix < N; ix++) {
      const v = vals[iy * (N + 1) + ix], f = hi > lo ? (v - lo) / (hi - lo) : 0.5;
      const x = opt.x.slice(); x[a] = -1 + 2 * (ix + 0.5) / N; x[b] = -1 + 2 * (iy + 0.5) / N;
      ctx.fillStyle = ok(x) ? '#E4EAF0' : 'hsl(' + (220 - 190 * f) + ',55%,' + (28 + 18 * f) + '%)';
      ctx.fillRect(Math.floor(l + ix * cw), Math.floor(Hc - bt - (iy + 1) * ch), Math.ceil(cw) + 1, Math.ceil(ch) + 1);
    }
    // contour lines (marching squares, 8 levels)
    ctx.font = '600 11px sans-serif'; ctx.lineJoin = 'round';
    for (let k2 = 1; k2 < 9; k2++) {
      const lev = lo + (hi - lo) * k2 / 9; ctx.beginPath(); let lab = null, labD = Infinity;
      for (let iy = 0; iy < N; iy++) for (let ix = 0; ix < N; ix++) {
        const v0 = vals[iy * (N + 1) + ix], v1 = vals[iy * (N + 1) + ix + 1], v2 = vals[(iy + 1) * (N + 1) + ix + 1], v3 = vals[(iy + 1) * (N + 1) + ix];
        const P = []; const edge = (va, vb, x0, y0, x1, y1) => { if ((va - lev) * (vb - lev) < 0) { const t = (lev - va) / (vb - va); P.push([x0 + t * (x1 - x0), y0 + t * (y1 - y0)]); } };
        edge(v0, v1, ix, iy, ix + 1, iy); edge(v1, v2, ix + 1, iy, ix + 1, iy + 1); edge(v3, v2, ix, iy + 1, ix + 1, iy + 1); edge(v0, v3, ix, iy, ix, iy + 1);
        if (P.length >= 2) { const px = p => l + p[0] * cw, py = p => Hc - bt - p[1] * ch; ctx.moveTo(px(P[0]), py(P[0])); ctx.lineTo(px(P[1]), py(P[1])); const dd = Math.abs(ix - N / 2) + Math.abs(iy - N / 2); if (dd < labD) { labD = dd; lab = [px(P[0]), py(P[0])]; } }
      }
      ctx.strokeStyle = 'rgba(11,23,36,.7)'; ctx.lineWidth = 2.5; ctx.stroke(); ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 1; ctx.stroke();
      if (lab) { ctx.strokeStyle = 'rgba(11,23,36,.9)'; ctx.lineWidth = 3; ctx.strokeText(niceNum(lev), lab[0] + 3, lab[1] - 3); ctx.fillStyle = '#FFFFFF'; ctx.fillText(niceNum(lev), lab[0] + 3, lab[1] - 3); }
    }
    // optimum and axes
    const ox = l + (opt.x[a] + 1) / 2 * pw, oy = Hc - bt - (opt.x[b] + 1) / 2 * ph;
    ctx.fillStyle = '#E8C468'; ctx.strokeStyle = '#0B1724'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(ox, oy, 7, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#B9C8D6'; ctx.font = (sm ? 12 : 13) + 'px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(F[a].name + (F[a].unit ? ', ' + F[a].unit : ''), l + pw / 2, Hc - 12);
    [-1, 0, 1].forEach(t => { ctx.fillText(niceNum(D.toActual(F[a], t)), l + (t + 1) / 2 * pw, Hc - bt + 16); });
    ctx.save(); ctx.translate(13, Hc - bt - ph / 2); ctx.rotate(-Math.PI / 2); ctx.fillText(F[b].name + (F[b].unit ? ', ' + F[b].unit : ''), 0, 0); ctx.restore();
    ctx.textAlign = 'right'; [-1, 0, 1].forEach(t => { ctx.fillText(niceNum(D.toActual(F[b], t)), l - 6, Hc - bt - (t + 1) / 2 * ph + 4); });
    ctx.textAlign = 'left';
  }

  // ---------------- events ----------------
  root.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    focusKey = null;
    try { onClick(e, t); } finally { focusKey = null; }
  });
  function onClick(e, t) {
    const d = t.dataset;
    if (d.mode) { if (d.mode === S.mode) return; store[S.mode] = { S, T2, opt, conf, resp, goals, tab };
      const back = store[d.mode];
      if (back) { ({ S, T2, opt, conf, resp, goals } = back); root.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === S.mode)); return go(back.tab); }
      S = fresh(d.mode); if (S.mode === 'own') loadSaved(); T2 = [null, null]; opt = conf = null; resp = 0; root.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === S.mode)); goals = S.mode === 'lab' ? [{ type: 'max', lo: 85, hi: 97, t: 92 }, { type: 'min', lo: 0.2, hi: 0.5, t: 0.3 }] : [{ type: 'max', lo: 0, hi: 100, t: 90 }, { type: 'none', lo: 0, hi: 1, t: 0.5 }]; return go('plan'); }
    if (d.tab) return go(d.tab);
    if (d.go) return go(d.go);
    if (t.id === 'doe-restore') { const o = S.saved; Object.assign(S, o, { mode: 'own', saved: o }); T2 = [null, null]; opt = null; return go(S.design ? 'runs' : 'plan'); }
    if (t.id === 'doe-fadd') { S.factors.push({ name: 'Factor ' + (S.factors.length + 1), unit: '', lo: 0, hi: 1, use: true }); return plan(); }
    if (d.fdel) { S.factors.splice(+d.fdel, 1); return plan(); }
    if (t.id === 'doe-make') {
      const dz = D.makeDesign(spec()); if (!dz || outside(dz)) return;
      dz.factors = used().map(f => ({ name: f.name || 'Factor', unit: f.unit, lo: f.lo, hi: f.hi }));
      dz.fidx = S.factors.map((f, i) => f.use ? i : -1).filter(i => i >= 0);
      dz.held = S.factors.map(f => (f.lo + f.hi) / 2);
      S.design = dz; S.y = [[], []]; T2 = [null, null]; opt = conf = null; S.seed = 1 + Math.floor(Math.random() * 1e6); saveOwn();
      say('Run sheet created: ' + dz.runs.length + ' runs.'); return go('runs');
    }
    if (t.id === 'doe-next') { const order = S.design.runs.map((r, i) => i).sort((a, b) => S.design.runs[a].run - S.design.runs[b].run); const i = order.find(i2 => S.y[0][i2] == null); if (i != null) { labRun(i); say('Run ' + S.design.runs[i].run + ': yield ' + S.y[0][i] + ' %, impurity X ' + S.y[1][i] + ' area %.'); } T2 = [null, null]; return runs(); }
    if (t.id === 'doe-all') { S.design.runs.forEach((r, i) => { if (S.y[0][i] == null) labRun(i); }); T2 = [null, null]; say('All runs done.'); return runs(); }
    if (t.id === 'doe-paste') { const b = $('#doe-pastebox'); b.hidden = !b.hidden; if (!b.hidden) $('#doe-pastet').focus(); return; }
    if (t.id === 'doe-pasteok') {
      const order = S.design.runs.map((r, i) => i).sort((a, b) => S.design.runs[a].run - S.design.runs[b].run);
      let lines = $('#doe-pastet').value.replace(/\r/g, '').split('\n');
      while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
      const two = respOn().length > 1, num = v => { v = v.trim(); if (!v) return null; const x = Number(v); return isFinite(x) ? x : NaN; };
      const cells = ln => { if (ln.includes('\t')) return ln.split('\t').map(c => c.replace(',', '.')); if (ln.includes(';')) return ln.split(';').map(c => c.replace(',', '.')); if (two && ln.includes(',')) return ln.split(','); return [ln.replace(',', '.')]; };
      if (lines.length && cells(lines[0]).every(c => !c.trim() || isNaN(num(c)))) lines.shift();   // header row
      let filled = 0, bad = 0;
      lines.slice(0, order.length).forEach((ln, k2) => { const parts = cells(ln).map(num); let any = false;
        [0, 1].forEach(j => { if (j && !two) return; const v = parts[j]; if (v == null) S.y[j][order[k2]] = null; else if (isFinite(v)) { S.y[j][order[k2]] = v; any = true; } else bad++; }); if (any) filled++; });
      T2 = [null, null]; opt = conf = null; saveOwn();
      const msg = filled + ' of ' + order.length + ' runs filled in.' + (lines.length !== order.length ? ' You pasted ' + lines.length + ' lines for ' + order.length + ' runs; check the order.' : '') + (bad ? ' ' + bad + ' values were not numbers and were skipped.' : '');
      pasteMsg = msg; say(msg); return runs();
    }
    if (t.id === 'doe-csv') {
      const dz = S.design, R = respOn(), q = v => '"' + String(v).replace(/"/g, '""') + '"';
      const head = ['Run', 'Std', 'Type'].concat(dz.factors.map(f => f.name + (f.unit ? ' (' + f.unit + ')' : '')), R.map(j => S.responses[j].name + (S.responses[j].unit ? ' (' + S.responses[j].unit + ')' : '')));
      const rows = dz.runs.map((r, i) => [r.run, r.std, r.type].concat(dz.factors.map((f, j) => niceNum(D.toActual(f, r.x[j]))), R.map(j => S.y[j][i] != null ? S.y[j][i] : ''))).sort((a, b) => a[0] - b[0]);
      const a = document.createElement('a'), u = URL.createObjectURL(new Blob(['﻿' + [head].concat(rows).map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv' }));
      a.href = u; a.download = 'doe-run-sheet.csv'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 1000); return;
    }
    if (t.id === 'doe-print') return window.print();
    if (d.term) {
      const all = D.candidateTerms(S.design.k, S.design.kind), name = d.term, cur = T2[resp], on = cur.some(u => D.termName(u) === name);
      if (on) T2[resp] = cur.filter(u => D.termName(u) !== name);
      else { const tt = all.find(u => D.termName(u) === name); T2[resp] = all.filter(u => cur.some(v => D.termName(v) === D.termName(u)) || u === tt); }
      opt = null; return analyse();
    }
    if (t.id === 'doe-tdef') { T2[resp] = null; opt = null; return analyse(); }
    if (t.id === 'doe-prune') {
      const m = models[resp]; if (!m || m.error) return;
      const keep = m.coef.filter(c => !c.t.length || (c.p != null && c.p < 0.05));
      const need = new Set(); keep.forEach(c => c.t.forEach(i => need.add(i)));                 // hierarchy: keep parents of kept interactions
      T2[resp] = m.coef.filter(c => !c.t.length || keep.includes(c) || (c.t.length === 1 && need.has(c.t[0]))).map(c => c.t);
      opt = null; return analyse();
    }
    if (t.id === 'doe-opt') {
      fitNow(); const R = respOn().filter(j => models[j] && !models[j].error);
      opt = D.optimise([0, 1].map(j => R.includes(j) ? models[j] : null), goals, S.design.k); conf = null;
      say('Best settings found. Desirability ' + opt.D.toFixed(2) + '.'); return optimiseTab();
    }
    if (t.id === 'doe-confirm') {
      const all = settings(opt.x);
      conf = { ys: [0, 1, 2].map(() => V.run(all, labRng)) }; S.used += 3; conf.used = S.used;
      return optimiseTab();
    }
  }
  root.addEventListener('change', e => {
    const el = e.target, d = el.dataset, v = parseFloat(el.value);
    if (d.fuse != null) { S.factors[+d.fuse].use = el.checked; return plan(); }   // the current run sheet keeps its own frozen factor map
    if (d.fname != null) { S.factors[+d.fname].name = el.value.trim(); saveOwn(); return; }
    if (d.funit != null) { S.factors[+d.funit].unit = el.value.trim(); saveOwn(); return; }
    if (d.flo != null || d.fhi != null) {
      const i = +(d.flo != null ? d.flo : d.fhi), f = S.factors[i], key = d.flo != null ? 'lo' : 'hi';
      if (!isFinite(v)) { el.value = f[key]; return; }
      let nv = v;
      let msg = '';
      if (S.mode === 'lab') { const base = V.factors[i]; if (nv < base.lo || nv > base.hi) { nv = Math.max(base.lo, Math.min(base.hi, nv)); msg = f.name + ': this reactor runs only from ' + base.lo + ' to ' + base.hi + ' ' + base.unit + ', so the value was set to ' + nv + '.'; } }
      if ((key === 'lo' && nv >= f.hi) || (key === 'hi' && nv <= f.lo)) { el.value = f[key]; el.setAttribute('aria-invalid', 'true'); return rangeNote((f.name || 'Factor') + ': low must be below high. The value was put back to ' + f[key] + '.'); }
      el.removeAttribute('aria-invalid'); f[key] = nv; el.value = nv; saveOwn(); rangeNote(msg); return refreshPlan();
    }
    if (d.rname != null) { S.responses[+d.rname].name = el.value.trim(); saveOwn(); return; }
    if (d.runit != null) { S.responses[+d.runit].unit = el.value.trim(); saveOwn(); return; }
    if (el.id === 'doe-kind') { const [k, p] = el.value.split(':'); S.kind = k; S.p = +p || 1; if ((k === 'ccf' || k === 'ccr') && S.centre < 3) S.centre = k === 'ccr' ? 6 : 4; return plan(); }
    if (el.id === 'doe-cen') { S.centre = Math.max(S.kind === 'ccr' ? 1 : 0, Math.min(10, Math.round(v) || 0)); el.value = S.centre; if (S.kind === 'ccr' && !(v >= 1)) say('A rotatable design needs at least one centre point.'); return refreshPlan(); }
    if (el.id === 'doe-rep') { S.reps = Math.max(1, Math.min(3, Math.round(v) || 1)); el.value = S.reps; return refreshPlan(); }
    if (el.id === 'doe-rnd') { S.randomise = el.checked; return refreshPlan(); }
    if (d.y) { const [j, i] = d.y.split('|').map(Number); S.y[j][i] = el.value === '' || !isFinite(v) ? null : v; T2 = [null, null]; opt = conf = null; saveOwn(); return runsCount(); }
    if (el.id === 'doe-resp') { resp = +el.value; return analyse(); }
    if (el.id === 'doe-ia') { chartPair = el.value.split(',').map(Number); return analyse(); }
    if (el.id === 'doe-cp') { chartPair = el.value.split(',').map(Number); return contour(); }
    if (el.id === 'doe-cr') return contour();
    if (d.gt != null) { goals[+d.gt].type = el.value; opt = conf = null; return optimiseTab(); }
    if (d.glo != null && isFinite(v)) { goals[+d.glo].lo = v; opt = conf = null; const r = $('#doe-optres'); if (r) r.innerHTML = ''; return; }
    if (d.ghi != null && isFinite(v)) { goals[+d.ghi].hi = v; opt = conf = null; const r = $('#doe-optres'); if (r) r.innerHTML = ''; return; }
    if (d.gtt != null && isFinite(v)) { goals[+d.gtt].t = v; opt = conf = null; const r = $('#doe-optres'); if (r) r.innerHTML = ''; return; }
  });
  root.querySelector('.doe-tabs').addEventListener('keydown', e => {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
    const bs = [...root.querySelectorAll('[data-tab]')], i = bs.indexOf(document.activeElement); if (i < 0) return;
    const nb = e.key === 'Home' ? bs[0] : e.key === 'End' ? bs[bs.length - 1] : bs[(i + (e.key === 'ArrowRight' ? 1 : bs.length - 1)) % bs.length];
    nb.focus(); go(nb.dataset.tab); e.preventDefault();
  });
  go('plan');
})();
