/* PharmaChemE exclusive content: Google sign-in, per-item access requests, opening paid items,
   3D concept books, learning paths with saved progress, and the path certificate.
   The paid content is in Firestore (items/{id}). Security rules let a signed-in user read it only when
   access/{their email}.items[{id}] is a future date (or they are an admin). Prices, descriptions and paths are public, in _data/exclusive.yml.
   Progress is in progress/{email}: { items: { id: { done: [page numbers], total, fin: true } }, at }. */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.13.1/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/10.13.1/firebase-auth.js';
import { getFirestore, doc, getDoc, setDoc, deleteDoc, collection, query, where, getDocs, serverTimestamp, Timestamp } from 'https://www.gstatic.com/firebasejs/10.13.1/firebase-firestore.js';

const app = initializeApp({ apiKey: 'AIzaSyAoko-Lgtl23DrJQ5_Dk3bQpdCHX0NvMCc', authDomain: 'pharmacheme-1f559.firebaseapp.com', projectId: 'pharmacheme-1f559', storageBucket: 'pharmacheme-1f559.firebasestorage.app', messagingSenderId: '324335799446', appId: '1:324335799446:web:a7bb53bbc3e4b67c9906b7' });
const auth = getAuth(app), db = getFirestore(app);
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const key = e => e.trim().toLowerCase();
const page = document.querySelector('.ex-page'), panel = document.getElementById('ex-panel'), content = document.getElementById('ex-content');
const CAT = (() => { try { return JSON.parse(document.getElementById('ex-cat').textContent); } catch (e) { return { items: [], paths: [] }; } })();
const ITEM = {}; (CAT.items || []).forEach(i => { ITEM[i.id] = i; });
const CONTACT = 'pharmacheme.app@gmail.com';
let user = null, ACC = {}, PROG = {};

function toast(t) { let el = document.getElementById('ex-toast'); if (!el) { el = document.createElement('div'); el.id = 'ex-toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); } el.textContent = t; el.hidden = false; clearTimeout(el._t); el._t = setTimeout(() => { el.hidden = true; }, 7000); }
/* Google blocks sign-in inside app browsers (WhatsApp, LinkedIn, Instagram, Facebook, Gmail): ask the buyer to open the page in Chrome or Safari. */
const IN_APP = /FBAN|FBAV|FB_IAB|Instagram|LinkedInApp|WhatsApp|Line\/|GSA\/|; wv\)/i.test(navigator.userAgent || '');
function inAppNotice() {
  let el = document.getElementById('pcme-inapp');
  if (!el) { el = document.createElement('div'); el.id = 'pcme-inapp'; el.setAttribute('role', 'alert');
    el.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;z-index:950;max-width:560px;margin:0 auto;padding:14px 16px;background:#0B1622;color:#f3f1ea;border:1px solid #C9A227;border-radius:4px;font-size:15px;line-height:1.5';
    el.innerHTML = '<b>Open this page in Chrome or Safari to sign in.</b> Google does not allow sign-in inside this app&rsquo;s browser. Tap the &#8942; or share menu and choose <i>Open in browser</i>, or copy the link. <div style="margin-top:10px;display:flex;gap:8px"><button type="button" class="ts-btn prim" data-a="copy">Copy link</button><button type="button" class="ts-btn" data-a="x">Close</button></div>';
    el.addEventListener('click', e => { const a = e.target.getAttribute('data-a'); if (a === 'x') el.remove(); if (a === 'copy') { try { navigator.clipboard.writeText(location.href).then(() => { e.target.textContent = 'Link copied'; }, () => { e.target.textContent = location.href; }); } catch (er) { e.target.textContent = location.href; } } });
    document.body.appendChild(el); }
}
async function signIn() {
  if (IN_APP) { inAppNotice(); return; }
  const p = new GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
  try { await signInWithPopup(auth, p); }
  catch (e) { if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment')) return signInWithRedirect(auth, p);
    if (e && e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') toast('Sign-in did not complete (' + (e.code || e.message) + '). Please try again.'); }
}
/* The mail web app checks the Firebase ID token, so only a signed-in buyer can trigger an alert for their own email. */
export async function notify(url, data) { if (!url) return; try { const tok = auth.currentUser ? await auth.currentUser.getIdToken() : ''; fetch(url, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ tok }, data)) }).catch(() => {}); } catch (e) { /* ignore */ } }
const CFGEL = panel || document.getElementById('ex-hub');
const UPI = { upi: (CFGEL && CFGEL.dataset.upi) || '', name: (CFGEL && CFGEL.dataset.upiName) || 'PharmaChemE' };
async function upiBox(o) { await loadScript('/assets/js/upi-pay.js?v=' + V); return window.PCME_UPI.box(Object.assign({}, UPI, o)); }
const NOTIFY = (panel && panel.dataset.notify) || (document.getElementById('ex-hub') && document.getElementById('ex-hub').dataset.notify) || '';

/* ---------- access and progress ---------- */
const owns = id => { const t = ACC[id]; return !!(t && t.toDate && t.toDate().getTime() > Date.now()); };
const finished = id => !!(PROG[id] && PROG[id].fin);
async function loadMine() {
  ACC = {}; PROG = {};
  if (!user) return;
  try { const a = await getDoc(doc(db, 'access', key(user.email))); if (a.exists()) ACC = a.data().items || {}; } catch (e) { /* not readable */ }
  try { const p = await getDoc(doc(db, 'progress', key(user.email))); if (p.exists()) PROG = p.data().items || {}; } catch (e) { /* none yet */ }
}
// Data retention: Firestore TTL deletes a document once its expireAt passes (policy enabled in Firebase console).
// Unpaid requests: 90 days. Paid records: 8 years (accounting). Progress: 2 years after last activity.
/* If the database rules do not yet accept the retention field, save without it rather than lose the request or payment. */
const safeSet = async (ref, data, opt) => { try { return await setDoc(ref, data, opt); } catch (e) { if (e && e.code === 'permission-denied' && data && 'expireAt' in data) { const d = Object.assign({}, data); delete d.expireAt; return await setDoc(ref, d, opt); } throw e; } };
const keepUntil = days => Timestamp.fromMillis(Date.now() + days * 864e5);
const KEEP_UNPAID = 90, KEEP_PAID = 8 * 365, KEEP_PROGRESS = 2 * 365;
async function saveProgress(id, patch) {
  if (!user) return;
  PROG[id] = Object.assign({}, PROG[id] || {}, patch);
  try { await safeSet(doc(db, 'progress', key(user.email)), { items: { [id]: PROG[id] }, at: serverTimestamp(), expireAt: keepUntil(KEEP_PROGRESS) }, { merge: true }); } catch (e) { /* progress is a convenience */ }
  drawPaths();
}
function markFinished(id) { if (!finished(id)) { saveProgress(id, { fin: true }); toast('Marked as finished. Your learning path is updated.'); } }

/* ---------- learning paths ---------- */
const itemUrl = it => '/exclusive/' + it.slug + '/';
function pathState(p) {
  const paid = p.steps.filter(s => s.item && ITEM[s.item]);
  const done = paid.filter(s => owns(s.item) && finished(s.item)).length;
  const missing = paid.filter(s => !owns(s.item)).map(s => ITEM[s.item]);
  return { paid, done, missing, total: missing.reduce((a, it) => a + (+it.price || 0), 0), complete: paid.length > 0 && done === paid.length };
}
function pathHtml(p, focus) {
  const s = pathState(p), pct = s.paid.length ? Math.round(s.done / s.paid.length * 100) : 0;
  const steps = p.steps.map((st, i) => {
    if (st.free) return '<li class="pt-free"><span class="pt-dot" aria-hidden="true">' + (i + 1) + '</span><a href="' + esc(st.free) + '">' + esc(st.title) + '</a><em>free</em></li>';
    const it = ITEM[st.item]; if (!it) return '';
    const own = owns(it.id), fin = own && finished(it.id), here = it.id === focus;
    const pg = PROG[it.id] && PROG[it.id].total ? ' <small>' + (PROG[it.id].done || []).length + '/' + PROG[it.id].total + ' pages</small>' : '';
    return '<li class="' + (fin ? 'pt-done' : own ? 'pt-own' : 'pt-lock') + (here ? ' pt-here' : '') + '"><span class="pt-dot" aria-hidden="true">' + (fin ? '✓' : i + 1) + '</span><a href="' + esc(itemUrl(it)) + '">' + esc(it.title) + '</a>' + (fin ? '<em>finished</em>' : own ? '<em>yours' + pg + '</em>' : '<em class="pt-price">₹' + esc(it.price) + '</em>') + '</li>';
  }).join('');
  const next = p.steps.map(x => x.item && ITEM[x.item]).filter(Boolean).find(it => !(owns(it.id) && finished(it.id)));
  let cta = '';
  if (s.complete) cta = '<a class="ts-btn prim" href="/exclusive/certificate/?path=' + esc(p.id) + '">Get your certificate</a>';
  else if (s.missing.length > 1) cta = '<button type="button" class="ts-btn prim" data-path-req="' + esc(p.id) + '">Buy the rest of this path, ₹' + s.total + '</button>';
  else if (next && next.id !== focus) cta = '<a class="ts-btn" href="' + esc(itemUrl(next)) + '">Next: ' + esc(next.title.split(':')[0]) + '</a>';
  return '<div class="pt"><div class="pt-head"><h3>' + esc(p.title) + '</h3><span class="pt-count">' + (user ? s.done + ' of ' + s.paid.length + ' finished' : s.paid.length + (s.paid.length === 1 ? ' item' : ' items')) + '</span></div><p class="pt-blurb">' + esc(p.blurb) + '</p>' +
    '<div class="pt-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '" aria-label="Progress"><i style="width:' + pct + '%"></i></div><ol class="pt-steps">' + steps + '</ol>' +
    (cta ? '<div class="pt-cta">' + cta + (s.complete ? '' : '<span class="ts-mute">Finish every item in the path to earn the certificate.</span>') + '</div>' : '') + '</div>';
}
function drawPaths() {
  const box = document.getElementById('ex-paths'); if (!box) return;
  const focus = page && page.dataset.item;
  const list = (CAT.paths || []).filter(p => !focus || p.steps.some(s => s.item === focus));
  if (!list.length) { box.hidden = true; return; }
  box.hidden = false;
  box.innerHTML = (focus ? '<h2>Part of a learning path</h2>' : '') + list.map(p => pathHtml(p, focus)).join('');
  box.querySelectorAll('[data-path-req]').forEach(b => { b.onclick = () => requestPath(b.dataset.pathReq, b); });
}
async function requestPath(pid, btn) {
  if (!user) { await signIn(); return; }
  const p = (CAT.paths || []).find(x => x.id === pid); if (!p) return;
  const s = pathState(p); if (!s.missing.length) return;
  btn.disabled = true;
    for (const it of s.missing) {
    try { await safeSet(doc(db, 'requests', key(user.email) + '__' + it.id), { email: user.email, name: user.displayName || '', at: serverTimestamp(), item: it.id, title: it.title, price: '₹' + it.price, expireAt: keepUntil(KEEP_UNPAID) }); } catch (e) { /* still show payment */ }
  }
  notify(NOTIFY, { email: user.email, name: user.displayName || '', item: 'path-' + pid, title: 'Learning path: ' + p.title + ' (' + s.missing.length + ' items)', price: '₹' + s.total, url: location.href.split('#')[0] });
  const holder = document.createElement('div'); btn.replaceWith(holder);
  holder.appendChild(await upiBox({ amount: s.total, key: 'p' + pid, note: 'PharmaChemE path ' + pid, onPaid: async utr => {
    for (const it of s.missing) try { await safeSet(doc(db, 'requests', key(user.email) + '__' + it.id), { email: user.email, name: user.displayName || '', at: serverTimestamp(), item: it.id, title: it.title, price: '₹' + it.price, utr, paidAt: serverTimestamp(), expireAt: keepUntil(KEEP_PAID) }, { merge: true }); } catch (e) { /* the alert below still reaches the owner */ }
    notify(NOTIFY, { email: user.email, name: user.displayName || '', item: 'path-' + pid + '|paid', utr, title: 'learning path ' + p.title + ' (' + s.missing.length + ' items)', price: '₹' + s.total, url: location.href.split('#')[0] });
    holder.innerHTML = '<div class="ts-paid"><b>Payment received for checking (UTR ' + esc(utr) + ').</b> We will switch on all ' + s.missing.length + ' items for ' + esc(user.email) + ' and email you, usually within a few hours.</div>';
  } }));
}

/* ---------- 3D demos (hub and book pages) ---------- */
const SCRIPTS = {};
function loadScript(src) { if (!SCRIPTS[src]) SCRIPTS[src] = new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => { delete SCRIPTS[src]; rej(new Error('Could not load ' + src)); }; document.head.appendChild(s); }); return SCRIPTS[src]; }
function loadCss(href) { if (document.querySelector('link[href="' + href + '"]')) return; const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; document.head.appendChild(l); }
const V = (document.querySelector('meta[name="ex-v"]') || {}).content || '';
async function loadSB() { loadCss('/assets/css/sketchbook.css?v=' + V); await loadScript('/assets/js/sketchbook.js?v=' + V); }
async function demos() {
  const els = document.querySelectorAll('[data-demo]'); if (!els.length) return;
  try { await loadSB(); await loadScript('/assets/js/sketchbook-demos.js?v=' + V); } catch (e) { return; }
  els.forEach(el => {
    const d = window.PCME_SB_DEMOS[el.dataset.demo]; if (!d) return;
    const start = () => window.PCME_SB.demo(el, d.build, d.cam);
    if ('IntersectionObserver' in window) { const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); start(); } }, { rootMargin: '200px' }); io.observe(el); } else start();
  });
}

/* ---------- free sample (one full page of a book, public) ---------- */
async function samples() {
  const el = document.querySelector('[data-sample="f30"]'); if (!el) return;
  const start = async () => { try { await loadSB(); await loadScript('/assets/js/f30-sample.js?v=' + V); el.innerHTML = ''; window.PCME_F30_SAMPLE(el, { buy: '#ex-get' }); } catch (e) { el.innerHTML = '<p class="ex-sample-wait">The sample could not load. Please refresh the page.</p>'; } };
  if ('IntersectionObserver' in window) { const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); start(); } }, { rootMargin: '300px' }); io.observe(el); } else start();
}

/* ---------- hub page ---------- */
async function hub() {
  const mine = document.getElementById('ex-mine'); if (!mine) return;
  if (!user) { mine.hidden = false; mine.innerHTML = 'Bought something already? <button type="button" class="ts-link" id="ex-hub-in">Sign in</button> to see it marked and your path progress.'; document.getElementById('ex-hub-in').onclick = signIn; drawPaths(); return; }
  let n = 0;
  document.querySelectorAll('.ex-card[data-id]').forEach(c => { const own = owns(c.dataset.id); const o = c.querySelector('.ex-owned'); if (o) { o.hidden = !own; o.textContent = finished(c.dataset.id) ? 'Finished' : 'Yours'; } if (own) n++; });
  mine.hidden = false; mine.innerHTML = 'Signed in as <b>' + esc(user.email) + '</b>. ' + (n ? n + (n === 1 ? ' item is' : ' items are') + ' open for you, marked <b>Yours</b>.' : 'Nothing bought yet.') + ' <button type="button" class="ts-link" id="ex-hub-out">Sign out</button>';
  document.getElementById('ex-hub-out').onclick = () => signOut(auth);
  drawPaths();
}

/* ---------- item page ---------- */
const ID = page && page.dataset.item, PRICE = panel && panel.dataset.price, TITLE = panel && panel.dataset.title;
const view = h => { panel.innerHTML = h; };
const who = () => '<div class="ts-who">' + (user.photoURL ? '<img src="' + esc(user.photoURL) + '" alt="" referrerpolicy="no-referrer">' : '') + '<span>Signed in as <b>' + esc(user.email) + '</b></span><button type="button" class="ts-link" id="ex-out">Sign out</button></div>';
const bindWho = () => { const b = document.getElementById('ex-out'); if (b) b.onclick = () => signOut(auth); };

async function noAccess() {
  if (ITEM[ID] && ITEM[ID].hidden) { view(who() + '<p class="ts-note">This tool is not open yet.</p>'); bindWho(); return; }
  let req = null; const rid = key(user.email) + '__' + ID;
  try { const r = await getDoc(doc(db, 'requests', rid)); if (r.exists()) req = r.data(); } catch (e) { /* ignore */ }
  const amount = parseInt(String(PRICE).replace(/\D/g, ''), 10) || 0;
  if (req && req.utr) {
    const when = req.paidAt && req.paidAt.toDate ? req.paidAt.toDate().toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
    view(who() + '<div class="ts-paid"><b>Payment sent' + (when ? ' on ' + esc(when) : '') + ' (UTR ' + esc(req.utr) + ').</b> We check it and switch this item on for ' + esc(user.email) + ', usually within a few hours. You will get an email, and it will open on this page.</div><p class="ts-mute">Entered the wrong UTR? <button type="button" class="ts-link" id="ex-reutr">Enter it again</button>. Questions: ' + esc(CONTACT) + '.</p>');
    bindWho(); document.getElementById('ex-reutr').onclick = () => showPay(); return;
  }
  if (req) return showPay();
  view(who() + '<ol class="ts-steps"><li><b>Pay ' + esc(PRICE) + ' by UPI</b> here: scan the QR or tap to open your UPI app.</li><li><b>Enter the UTR</b> (12-digit reference) from your UPI app.</li><li><b>It opens here</b> for ' + esc(user.email) + ' once we see the payment, usually within a few hours. Lifetime access.</li></ol><button type="button" class="ts-btn prim" id="ex-req">Buy now, ' + esc(PRICE) + '</button>');
  bindWho();
  document.getElementById('ex-req').onclick = async e => {
    e.target.disabled = true;
    try { await safeSet(doc(db, 'requests', rid), { email: user.email, name: user.displayName || '', at: serverTimestamp(), item: ID, title: TITLE, price: PRICE, expireAt: keepUntil(KEEP_UNPAID) }); } catch (er) { /* still show payment */ }
    notify(NOTIFY, { email: user.email, name: user.displayName || '', item: ID, title: TITLE, price: PRICE, url: location.href.split('#')[0] });
    showPay();
  };
  async function showPay() {
    view(who() + '<p class="ts-ok"><b>Pay ' + esc(PRICE) + ' for this item.</b></p><div id="ex-pay"></div>');
    bindWho();
    document.getElementById('ex-pay').appendChild(await upiBox({ amount, key: 'i', note: 'PharmaChemE ' + ID, onPaid: async utr => {
      try { await safeSet(doc(db, 'requests', rid), { email: user.email, name: user.displayName || '', at: (req && req.at) || serverTimestamp(), item: ID, title: TITLE, price: PRICE, utr, paidAt: serverTimestamp(), expireAt: keepUntil(KEEP_PAID) }, { merge: true }); } catch (e) { /* the alert below still reaches the owner */ }
      notify(NOTIFY, { email: user.email, name: user.displayName || '', item: ID + '|paid', utr, title: TITLE, price: PRICE, url: location.href.split('#')[0] });
      noAccess();
    } }));
  }
}

function b64Blob(b64, mime) { const bin = atob(b64), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new Blob([a], { type: mime }); }
async function gunzipText(b64) { const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0)); return await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).text(); }
function save(file) { const u = URL.createObjectURL(b64Blob(file.b64, file.mime)), a = document.createElement('a'); a.href = u; a.download = file.name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(u); a.remove(); }, 1000); }
const finishBtn = () => '<div class="ex-finish"><button type="button" class="ts-btn' + (finished(ID) ? '' : ' prim') + '" id="ex-fin"' + (finished(ID) ? ' disabled' : '') + '>' + (finished(ID) ? 'Finished ✓' : 'Mark as finished') + '</button><span class="ts-mute">Counts towards your learning path.</span></div>';
function bindFinish() { const b = document.getElementById('ex-fin'); if (b) b.onclick = () => { markFinished(ID); b.disabled = true; b.classList.remove('prim'); b.textContent = 'Finished ✓'; }; }

function makeApi(files) {
  return { esc, toast, hasFile: k => !!files[k], download: k => { if (files[k]) { save(files[k]); markFinished(ID); } },
    report: (spec, btn) => { if (!window.PCME_XL) { toast('The PDF tool is still loading. Please try again.'); return; } if (btn) { btn.disabled = true; btn.dataset.t = btn.textContent; btn.textContent = 'Preparing…'; }
      spec.link = location.href.split('#')[0]; window.PCME_XL.report(spec).then(() => { if (btn) { btn.disabled = false; btn.textContent = btn.dataset.t; } markFinished(ID); }, e => { if (btn) { btn.disabled = false; btn.textContent = btn.dataset.t; } toast((e && e.message) || 'PDF failed. Please try again.'); }); } };
}

async function render(it) {
  const files = it.files || {};
  view(who() + '<p class="ts-ok">This item is open for you.</p>' + (Object.keys(files).length && it.type !== 'calculator' ? Object.entries(files).map(([k, f]) => '<button type="button" class="ts-btn prim ex-dl" data-k="' + esc(k) + '">Download ' + esc(f.name.replace(/^PharmaChemE-/, '')) + '</button>').join(' ') : '<p class="ts-mute">' + (it.type === 'book' ? 'Scroll down to open the book.' : 'Scroll down to read or use it.') + '</p>'));
  bindWho();
  panel.querySelectorAll('.ex-dl').forEach(btn => btn.onclick = () => { save(files[btn.dataset.k]); markFinished(ID); });
  const stamp = '<p class="ex-stamp">Licensed to ' + esc(user.email) + '. Please do not share or copy this content.</p>';
  content.hidden = false;
  const demo = document.querySelector('.ex-demo'); if (demo) demo.hidden = true;
  if (it.type === 'book') {
    content.innerHTML = '<div class="ex-book" id="ex-book"><p class="ts-busy">Opening the book…</p></div>' + stamp;
    try {
      await loadSB();
      const fn = (0, eval)(it.js), pr = PROG[ID] || {};
      fn(document.getElementById('ex-book'), { SB: window.PCME_SB, esc, toast, notesHtml: it.html || '', done: pr.done || [],
        onDone: (i, n, total) => { const d = new Set((PROG[ID] && PROG[ID].done) || []); d.add(i); const patch = { done: [...d].sort((a, b) => a - b), total }; if (d.size >= total) { patch.fin = true; toast('Book finished. Your learning path is updated.'); } saveProgress(ID, patch); } });
      if (!PROG[ID] || !PROG[ID].opened) saveProgress(ID, { opened: true });
    } catch (e) { content.innerHTML = '<p class="ts-note">The book could not open (' + esc(e.message) + '). Please refresh; if it keeps happening, email ' + esc(CONTACT) + '.</p>'; }
  } else if (it.type === 'article' || it.type === 'concept') {
    content.innerHTML = '<div class="article-body ex-body"><div class="ex-tools"><button type="button" class="ts-btn" id="ex-print">Print or save as PDF</button></div>' + it.html + finishBtn() + stamp + '</div>';
    document.getElementById('ex-print').onclick = () => window.print();
    bindFinish();
  } else if (it.type === 'calculator') {
    content.innerHTML = '<div class="ex-calc" id="ex-calc"></div>' + stamp;
    const box = document.getElementById('ex-calc');
    let changes = 0; box.addEventListener('change', () => { if (++changes === 3) markFinished(ID); });
    try { const fn = (0, eval)(it.js); fn(box, makeApi(files)); }
    catch (e) { content.innerHTML = '<p class="ts-note">The calculator could not start (' + esc(e.message) + '). Please refresh; if it keeps happening, email ' + esc(CONTACT) + '.</p>'; }
  } else if (it.gz) {
    content.innerHTML = '<div class="ex-webapp"><div class="ex-tools"><button type="button" class="ts-btn" id="ex-wa-full">Full screen</button></div><iframe id="ex-wa" class="ex-wa-frame" title="' + esc(TITLE || 'Tool') + '"></iframe><p class="ts-mute">Your entries stay in this browser. Use the tool\'s own Save project button to keep a copy as a file.</p></div>' + stamp;
    try {
      const html = await gunzipText(it.gz), fr = document.getElementById('ex-wa');
      fr.srcdoc = html;
      document.getElementById('ex-wa-full').onclick = () => { try { (fr.requestFullscreen || fr.webkitRequestFullscreen).call(fr); } catch (e) { toast('Full screen is not available in this browser.'); } };
      if (!PROG[ID] || !PROG[ID].opened) saveProgress(ID, { opened: true });
    } catch (e) { content.innerHTML = '<p class="ts-note">The tool could not open (' + esc(e.message) + '). Please refresh; if it keeps happening, email ' + esc(CONTACT) + '.</p>'; }
  } else {
    content.innerHTML = '<div class="ex-files">' + Object.entries(files).map(([k, f]) => '<p><button type="button" class="ts-btn prim ex-dl2" data-k="' + esc(k) + '">Download ' + esc(f.name.replace(/^PharmaChemE-/, '')) + '</button></p>').join('') + '<p class="ts-mute">Opens in Excel, LibreOffice Calc or Google Sheets. Type your values in the yellow cells.</p></div>' + stamp;
    content.querySelectorAll('.ex-dl2').forEach(btn => btn.onclick = () => { save(files[btn.dataset.k]); markFinished(ID); });
  }
}

async function item() {
  if (!user) { content.hidden = true; content.innerHTML = ''; const demo = document.querySelector('.ex-demo'); if (demo) demo.hidden = false; view('<p>Sign in with the Google account you want this item on. Access is given to that email address.</p><button type="button" class="ts-btn prim" id="ex-in">Sign in with Google</button><p class="signin-note">By signing in you confirm you are 18 or over, or have a parent&rsquo;s consent. We keep your email and access record only to unlock what you buy. <a href="' + (window.PCE_BASE || '') + '/privacy-policy/#signin">Privacy policy</a></p>'); document.getElementById('ex-in').onclick = signIn; drawPaths(); return; }
  view('<p class="ts-busy">Checking your access…</p>');
  drawPaths();
  try { const s = await getDoc(doc(db, 'items', ID)); if (s.exists()) return render(s.data()); view(who() + '<p class="ts-note">You have access, but this item is being updated. Please check again shortly.</p>'); bindWho(); }
  catch (e) { if (e && e.code === 'permission-denied') return noAccess(); view(who() + '<p class="ts-note">We could not check your access (' + esc(e.code || e.message) + '). Please refresh the page.</p>'); bindWho(); }
}

/* ---------- certificate page ---------- */
async function certificate() {
  const box = document.getElementById('ex-cert'); if (!box) return;
  const qs = new URLSearchParams(location.search), pid = qs.get('path'), p = (CAT.paths || []).find(x => x.id === pid);
  const ckey = p ? 'path-' + p.id : String(qs.get('for') || '').replace(/[^a-z0-9-]/g, '');
  if (!ckey) { box.innerHTML = '<p class="ts-note">This learning path was not found. <a href="/exclusive/">See all paths</a>.</p>'; return; }
  if (!user) { box.innerHTML = '<p>Sign in with the Google account you used for the path or course.</p><button type="button" class="ts-btn prim" id="ex-cin">Sign in with Google</button><p class="signin-note">By signing in you confirm you are 18 or over, or have a parent&rsquo;s consent. We keep your email and access record only to unlock what you buy. <a href="' + (window.PCE_BASE || '') + '/privacy-policy/#signin">Privacy policy</a></p>'; document.getElementById('ex-cin').onclick = signIn; return; }
  const fmtDate = d => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  const tools = '<p class="cert-tools"><button type="button" class="ts-btn prim" id="cert-print">Print or save as PDF</button> <a class="ts-btn" href="/exclusive/">Back to exclusive content</a></p>';
  // a certificate issued by PharmaChemE, with an ID anyone can check
  let cert = null;
  try { const ix = await getDoc(doc(db, 'certIndex', key(user.email) + '__' + ckey)); if (ix.exists()) { const c = await getDoc(doc(db, 'certs', ix.data().id)); if (c.exists()) cert = Object.assign({ id: c.id }, c.data()); } } catch (e) { /* not issued yet */ }
  if (cert) {
    const when = cert.issued && cert.issued.toDate ? fmtDate(cert.issued.toDate()) : '', vurl = location.origin + '/verify/?id=' + encodeURIComponent(cert.id);
    box.innerHTML = '<div class="cert" id="cert"><div class="cert-in"><p class="cert-brand">PharmaChemE</p><p class="cert-k">Certificate of completion</p><p class="cert-this">This is to certify that</p><p class="cert-name">' + esc(cert.name) + '</p><p class="cert-this">has completed</p><p class="cert-path">' + esc(cert.title) + '</p>' + (p ? '<ul class="cert-items">' + p.steps.filter(x => x.item && ITEM[x.item]).map(x => '<li>' + esc(ITEM[x.item].title) + '</li>').join('') + '</ul>' : '') + '<div class="cert-foot"><span>' + esc(when) + '</span><span>Ankush Chopra, PharmaChemE</span><span>Certificate ID ' + esc(cert.id) + '</span></div><p class="cert-verify">Check this certificate at ' + esc(vurl.replace(/^https?:\/\//, '')) + '</p></div></div>' + tools;
    document.getElementById('cert-print').onclick = () => window.print(); return;
  }
  if (!p) { box.innerHTML = '<p class="ts-note">No certificate has been issued to ' + esc(user.email) + ' for this yet. Pass the final test, then write to ' + esc(CONTACT) + ' and we will issue it with an ID that anyone can check.</p>'; return; }
  const s = pathState(p);
  if (!s.complete) { box.innerHTML = '<p class="ts-note">Not yet: ' + s.done + ' of ' + s.paid.length + ' items of <b>' + esc(p.title) + '</b> are finished for ' + esc(user.email) + '.</p><div id="ex-paths"></div>'; drawPathsFor(p); return; }
  // finished, but not yet issued: a record the buyer can print, and a request for the verified certificate
  const name = (user.displayName || user.email).replace(/\s+/g, ' ');
  box.innerHTML = '<div class="ts-ok"><b>You have finished every item in this path.</b> Ask for your certificate and we will issue it with an ID that employers can check online, usually within two working days. <button type="button" class="ts-btn prim" id="cert-ask">Ask for my certificate</button></div>' +
    '<div class="cert" id="cert"><div class="cert-in"><p class="cert-brand">PharmaChemE</p><p class="cert-k">Record of completion</p><p class="cert-this">Progress record for</p><p class="cert-name">' + esc(name) + '</p><p class="cert-this">learning path</p><p class="cert-path">' + esc(p.title) + '</p><ul class="cert-items">' + s.paid.map(x => '<li>' + esc(ITEM[x.item].title) + '</li>').join('') + '</ul><div class="cert-foot"><span>' + esc(fmtDate(new Date())) + '</span><span>Self-recorded progress, not a certificate</span></div></div></div>' + tools;
  document.getElementById('cert-print').onclick = () => window.print();
  document.getElementById('cert-ask').onclick = e => { e.target.disabled = true; notify(NOTIFY, { email: user.email, name: user.displayName || '', item: 'cert-' + p.id, title: 'Certificate request: ' + p.title, price: '', url: location.href.split('#')[0] }); e.target.textContent = 'Request sent'; };
}
function drawPathsFor(p) { const b = document.getElementById('ex-paths'); if (b) { b.innerHTML = pathHtml(p, null); b.querySelectorAll('[data-path-req]').forEach(x => { x.onclick = () => requestPath(x.dataset.pathReq, x); }); } }

demos();
samples();
/* ---------- reviews ----------
   reviews/{uid}__{item}: { item, uid, name, stars 1-5, text, status: pending|approved|hidden, at }.
   Only people with an access record for the item can write one (checked in the Firestore rules). Every new or edited
   review is saved as pending and appears only after the owner approves it in the admin page. No email is stored. */
const RV_MIN = 20, RV_MAX = 800;
const starTxt = n => '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n);
const hadAccess = id => !!ACC[id];
const shortName = () => { const n = (user && user.displayName || '').trim().split(/\s+/); return n[0] ? (n[0] + (n.length > 1 ? ' ' + n[n.length - 1][0] + '.' : '')).slice(0, 40) : 'PharmaChemE buyer'; };
const rvDate = t => { try { return t.toDate().toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }); } catch (e) { return ''; } };
let RV_CACHE = null;
async function approved(item) {
  if (!RV_CACHE) RV_CACHE = (async () => { try { const q = item ? query(collection(db, 'reviews'), where('status', '==', 'approved'), where('item', '==', item)) : query(collection(db, 'reviews'), where('status', '==', 'approved')); return (await getDocs(q)).docs.map(d => d.data()); } catch (e) { return null; } })();
  return RV_CACHE;
}
function rvSummary(list) {
  if (!list.length) return '';
  const avg = list.reduce((a, r) => a + r.stars, 0) / list.length;
  return '<p class="ex-rv-sum"><span class="ex-rv-stars" aria-hidden="true">' + starTxt(Math.round(avg)) + '</span> <b>' + avg.toFixed(1) + ' out of 5</b> from ' + list.length + (list.length === 1 ? ' review' : ' reviews') + '</p>';
}
async function reviews() {
  const box = document.getElementById('ex-rv'); if (!box || !ID) return;
  const all = await approved(ID);
  let list = all ? all.filter(r => r.item === ID) : [];
  list.sort((a, b) => ((b.at && b.at.toMillis && b.at.toMillis()) || 0) - ((a.at && a.at.toMillis && a.at.toMillis()) || 0));
  const rid = user ? user.uid + '__' + ID : '';
  let mine = null;
  if (user && hadAccess(ID)) { try { const m = await getDoc(doc(db, 'reviews', rid)); if (m.exists()) mine = m.data(); } catch (e) { /* none yet */ } }
  const shown = list.length ? rvSummary(list) + '<ul class="ex-rv-list">' + list.map(r => '<li><p class="ex-rv-head"><span class="ex-rv-stars" role="img" aria-label="' + r.stars + ' out of 5 stars">' + starTxt(r.stars) + '</span> <b>' + esc(r.name) + '</b> <span class="ex-rv-ver">Verified buyer</span> <span class="ex-rv-date">' + esc(rvDate(r.at)) + '</span></p><p class="ex-rv-text">' + esc(r.text) + '</p></li>').join('') + '</ul>'
    : '<p class="ex-rv-empty">' + (all === null ? 'Reviews could not be loaded just now.' : 'No reviews yet.') + '</p>';
  let act = '';
  if (!user) act = '<p class="ex-rv-note">Bought this? <button type="button" class="ts-link" id="ex-rv-in">Sign in</button> to write a review.</p>';
  else if (!hadAccess(ID)) act = '<p class="ex-rv-note">Only buyers of this item can write a review.</p>';
  else if (mine) act = '<div class="ex-rv-mine"><p><b>Your review</b> <span class="ex-rv-st ex-rv-' + esc(mine.status) + '">' + ({ pending: 'Waiting for approval', approved: 'Published', hidden: 'Not published' }[mine.status] || '') + '</span></p><p><span class="ex-rv-stars">' + starTxt(mine.stars) + '</span> ' + esc(mine.text) + '</p><button type="button" class="ts-btn" id="ex-rv-edit">Edit</button> <button type="button" class="ts-link" id="ex-rv-del">Delete</button></div>';
  else act = '<button type="button" class="ts-btn prim" id="ex-rv-new">Write a review</button>';
  box.innerHTML = shown + act + '<div id="ex-rv-form"></div>';
  const b = id => document.getElementById(id);
  if (b('ex-rv-in')) b('ex-rv-in').onclick = signIn;
  if (b('ex-rv-new')) b('ex-rv-new').onclick = () => rvForm(rid, null);
  if (b('ex-rv-edit')) b('ex-rv-edit').onclick = () => rvForm(rid, mine);
  if (b('ex-rv-del')) b('ex-rv-del').onclick = async () => { try { await deleteDoc(doc(db, 'reviews', rid)); toast('Your review was deleted.'); RV_CACHE = null; reviews(); } catch (e) { toast('Could not delete (' + (e.code || e.message) + ').'); } };
}
function rvForm(rid, old) {
  const f = document.getElementById('ex-rv-form'); if (!f) return;
  const st = old ? old.stars : 0;
  f.innerHTML = '<form class="ex-rv-f" novalidate><fieldset><legend>Your rating</legend><div class="ex-rv-pick">' + [1, 2, 3, 4, 5].map(n => '<label><input type="radio" name="rv-s" value="' + n + '"' + (n === st ? ' checked' : '') + '><span>' + n + ' ★</span></label>').join('') + '</div></fieldset>' +
    '<label for="rv-t">What helped you, and what could be better?</label><textarea id="rv-t" rows="5" maxlength="' + RV_MAX + '">' + esc(old ? old.text : '') + '</textarea><p class="ts-mute" id="rv-c"></p>' +
    '<label for="rv-n">Name shown with your review</label><input type="text" id="rv-n" maxlength="40" value="' + esc(old ? old.name : shortName()) + '">' +
    '<p class="ts-mute">Your email is not shown or stored with the review. Reviews appear after a quick check.</p><p class="ex-rv-err" id="rv-e" role="alert"></p>' +
    '<button type="submit" class="ts-btn prim">Submit review</button> <button type="button" class="ts-link" id="rv-x">Cancel</button></form>';
  const t = document.getElementById('rv-t'), c = document.getElementById('rv-c'), e = document.getElementById('rv-e');
  const cnt = () => { c.textContent = t.value.trim().length + ' / ' + RV_MAX + ' characters (at least ' + RV_MIN + ')'; }; cnt(); t.oninput = cnt;
  document.getElementById('rv-x').onclick = () => { f.innerHTML = ''; };
  f.querySelector('form').onsubmit = async ev => {
    ev.preventDefault();
    const s = f.querySelector('input[name="rv-s"]:checked'), text = t.value.trim().replace(/\s+\n/g, '\n'), name = document.getElementById('rv-n').value.trim().replace(/\s+/g, ' ');
    if (!s) { e.textContent = 'Choose a rating from 1 to 5 stars.'; return; }
    if (text.length < RV_MIN) { e.textContent = 'Write at least ' + RV_MIN + ' characters.'; return; }
    if (!name) { e.textContent = 'Enter the name to show with your review.'; return; }
    const btn = f.querySelector('button[type="submit"]'); btn.disabled = true; e.textContent = '';
    try { await setDoc(doc(db, 'reviews', rid), { item: ID, uid: user.uid, name: name.slice(0, 40), stars: +s.value, text: text.slice(0, RV_MAX), status: 'pending', at: serverTimestamp() });
      toast('Thank you. Your review will appear after a quick check.'); RV_CACHE = null; reviews(); }
    catch (er) { btn.disabled = false; e.textContent = 'Could not save your review (' + (er.code || er.message) + '). Please try again, or email ' + CONTACT + '.'; }
  };
}
async function hubRatings() {
  const cards = document.querySelectorAll('.ex-card[data-id]'); if (!cards.length) return;
  const all = await approved(null); if (!all || !all.length) return;
  const by = {}; all.forEach(r => { (by[r.item] = by[r.item] || []).push(r.stars); });
  cards.forEach(c => { const a = by[c.dataset.id]; if (!a || c.querySelector('.ex-rate')) return; const avg = a.reduce((x, y) => x + y, 0) / a.length;
    const el = document.createElement('span'); el.className = 'ex-rate'; el.setAttribute('aria-label', 'Rated ' + avg.toFixed(1) + ' out of 5 from ' + a.length + (a.length === 1 ? ' review' : ' reviews')); el.textContent = '★ ' + avg.toFixed(1) + ' (' + a.length + ')'; c.appendChild(el); });
}

onAuthStateChanged(auth, async u => { user = u; await loadMine(); if (document.getElementById('ex-cert')) certificate(); else if (page) { item(); reviews(); } else { hub(); hubRatings(); } });
