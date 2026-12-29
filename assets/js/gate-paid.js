/* PharmaChemE GATE CH test series: Google sign-in, access requests and loading paid mocks.
   Questions live only in Firestore (collection "mocks"); the security rules let a signed-in user read them
   only while access/{their email} exists with a future "until" date. The owner grants access from /gate/test-series/admin/. */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.13.1/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/10.13.1/firebase-auth.js';
import { getFirestore, doc, getDoc, getDocs, setDoc, collection, serverTimestamp, Timestamp } from 'https://www.gstatic.com/firebasejs/10.13.1/firebase-firestore.js';
// Data retention: Firestore TTL deletes a document once expireAt passes. Unpaid requests 90 days; paid records 8 years.
/* If the database rules do not yet accept the retention field, save without it rather than lose the request or payment. */
const safeSet = async (ref, data, opt) => { try { return await setDoc(ref, data, opt); } catch (e) { if (e && e.code === 'permission-denied' && data && 'expireAt' in data) { const d = Object.assign({}, data); delete d.expireAt; return await setDoc(ref, d, opt); } throw e; } };
const keepUntil = days => Timestamp.fromMillis(Date.now() + days * 864e5);

const app = initializeApp({
  apiKey: 'AIzaSyAoko-Lgtl23DrJQ5_Dk3bQpdCHX0NvMCc',
  authDomain: 'pharmacheme-1f559.firebaseapp.com',
  projectId: 'pharmacheme-1f559',
  storageBucket: 'pharmacheme-1f559.firebasestorage.app',
  messagingSenderId: '324335799446',
  appId: '1:324335799446:web:a7bb53bbc3e4b67c9906b7'
});
const auth = getAuth(app), db = getFirestore(app);
const panel = document.getElementById('ts-panel'), gateApp = document.getElementById('gate-app');
const CONTACT = panel.dataset.contact, PRICE = panel.dataset.price, NOTIFY = panel.dataset.notify;
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmtDate = d => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const key = email => email.trim().toLowerCase();
let user = null, mocksCache = null;

function view(html) { panel.innerHTML = html; gateApp.hidden = true; panel.hidden = false; }
function busy(msg) { view('<p class="ts-busy">' + esc(msg) + '</p>'); }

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
    if (e && e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') view(signedOutHTML('Sign-in did not complete (' + esc(e.code || e.message) + '). Please try again.')); }
}

function signedOutHTML(note) {
  return (note ? '<p class="ts-note">' + note + '</p>' : '') +
    '<p>Sign in with the Google account you will use for the mocks. Access is given to that email address.</p>' +
    '<button type="button" class="ts-btn prim" id="ts-in">Sign in with Google</button>' + '<p class="signin-note">By signing in you confirm you are 18 or over, or have a parent&rsquo;s consent. We keep your email and access record only to unlock what you buy. <a href="' + (window.PCE_BASE || '') + '/privacy-policy/#signin">Privacy policy</a></p>';
}
function bindSignedOut() { const b = document.getElementById('ts-in'); if (b) b.onclick = signIn; }

function whoHTML() {
  return '<div class="ts-who">' + (user.photoURL ? '<img src="' + esc(user.photoURL) + '" alt="" referrerpolicy="no-referrer">' : '') +
    '<span>Signed in as <b>' + esc(user.email) + '</b></span><button type="button" class="ts-link" id="ts-out">Sign out</button></div>';
}
function bindWho() { const b = document.getElementById('ts-out'); if (b) b.onclick = () => signOut(auth); }

const UPI = { upi: panel.dataset.upi || '', name: panel.dataset.upiName || 'PharmaChemE' };
let upiP = null;
const loadUPI = () => upiP || (upiP = new Promise((res, rej) => { const s = document.createElement('script'); s.src = '/assets/js/upi-pay.js?v=2'; s.onload = res; s.onerror = rej; document.head.appendChild(s); }));
async function alertOwner(item, title, utr) { if (!NOTIFY) return; try { const tok = user ? await user.getIdToken() : ''; fetch(NOTIFY, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ tok, email: user.email, name: user.displayName || '', item, title, utr: utr || '', price: PRICE, url: location.href.split('#')[0] }) }).catch(() => {}); } catch (e) { /* ignore */ } }

/* the Buy now button beside the price: sign in if needed, then go straight to payment */
let wantBuy = false;
const topBuy = document.getElementById('ts-top-buy');
if (topBuy) topBuy.addEventListener('click', e => {
  e.preventDefault();
  if (!user) { wantBuy = true; signIn(); } else { const b = document.getElementById('ts-req'); if (b) b.click(); }
  const h = document.getElementById('ts-get'); h.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); h.focus({ preventScroll: true });
});

async function showNoAccess(expired) {
  let req = null;
  try { const r = await getDoc(doc(db, 'requests', key(user.email))); if (r.exists()) req = r.data(); } catch (e) { /* reading own request may be blocked; ignore */ }
  const head = whoHTML() + (expired ? '<p class="ts-note">Your access to the test series has ended.</p>' : '');
  if (req && req.utr) {
    wantBuy = false; if (topBuy) topBuy.hidden = true;
    const when = req.paidAt && req.paidAt.toDate ? fmtDate(req.paidAt.toDate()) : '';
    view(head + '<div class="ts-paid"><b>Payment sent' + (when ? ' on ' + esc(when) : '') + ' (UTR ' + esc(req.utr) + ').</b> We check it and switch on the test series for ' + esc(user.email) + ', usually within a few hours. You will get an email, and the 10 mocks will appear on this page.</div><p class="ts-mute">Entered the wrong UTR? <button type="button" class="ts-link" id="ts-reutr">Enter it again</button>. Questions: ' + esc(CONTACT) + '.</p>');
    bindWho(); document.getElementById('ts-reutr').onclick = () => showPay(); return;
  }
  if (req) { wantBuy = false; return showPay(); }
  view(head + '<ol class="ts-steps"><li><b>Pay ' + esc(PRICE) + ' by UPI</b> right here: scan the QR or tap to open your UPI app.</li><li><b>Enter the UTR</b> (12-digit reference) from your UPI app.</li><li><b>Start practising.</b> We switch on access for ' + esc(user.email) + ', usually within a few hours, and email you. The 10 mocks then appear on this page.</li></ol>' +
    '<button type="button" class="ts-btn prim" id="ts-req">Buy now, ' + esc(PRICE) + '</button>');
  bindWho();
  document.getElementById('ts-req').onclick = async e => {
    e.target.disabled = true;
    try { await safeSet(doc(db, 'requests', key(user.email)), { email: user.email, name: user.displayName || '', at: serverTimestamp(), expireAt: keepUntil(90) }); } catch (er) { /* still show payment */ }
    alertOwner('gate-test-series', 'GATE CH test series');
    showPay();
  };
  if (wantBuy) { wantBuy = false; document.getElementById('ts-req').click(); }
  async function showPay() {
    view(head + '<p class="ts-ok"><b>Pay ' + esc(PRICE) + ' for the GATE CH test series.</b></p><div id="ts-pay"></div>'); bindWho();
    try { await loadUPI(); } catch (e) { document.getElementById('ts-pay').innerHTML = '<p class="ts-note">The payment box did not load. Please refresh, or write to ' + esc(CONTACT) + '.</p>'; return; }
    document.getElementById('ts-pay').appendChild(window.PCME_UPI.box(Object.assign({}, UPI, { amount: parseInt(String(PRICE).replace(/\D/g, ''), 10) || 0, key: 'g', note: 'PharmaChemE GATE test series', onPaid: async utr => {
      try { await safeSet(doc(db, 'requests', key(user.email)), { email: user.email, name: user.displayName || '', at: (req && req.at) || serverTimestamp(), utr, paidAt: serverTimestamp(), expireAt: keepUntil(8 * 365) }, { merge: true }); } catch (e) { /* the alert below still reaches the owner */ }
      alertOwner('gate-test-series|paid', 'GATE CH test series', utr);
      showNoAccess(false);
    } })));
  }
}

async function loadMocks() {
  if (mocksCache) return mocksCache;
  const snap = await getDocs(collection(db, 'mocks'));
  mocksCache = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => a.id.localeCompare(b.id));
  return mocksCache;
}

async function showList(until) {
  if (topBuy) topBuy.hidden = true;
  busy('Loading your mocks…');
  let mocks;
  try { mocks = await loadMocks(); } catch (e) { view(whoHTML() + '<p class="ts-note">The mocks could not be loaded (' + esc(e.code || e.message) + '). Please refresh the page. If it keeps happening, email ' + esc(CONTACT) + '.</p>'); bindWho(); return; }
  if (!mocks.length) { view(whoHTML() + '<p class="ts-note">Your access is active, but the mocks are being updated. Please check again shortly.</p>'); bindWho(); return; }
  const G = window.__gate;
  const rows = mocks.map((m, i) => { const s = G.paidStatus(m.id);
    return '<li><div><b>' + esc(m.title || ('Mock ' + (i + 1))) + '</b><span class="ts-mute">' + (m.questions || []).length + ' questions · 100 marks · 3 hours</span></div>' +
      '<span class="ts-stat">' + (s.inProgress ? 'In progress' : s.best != null ? 'Best ' + s.best.toFixed(2) + ' / 100' : 'Not attempted') + '</span>' +
      '<button type="button" class="ts-btn' + (s.inProgress ? ' prim' : '') + '" data-i="' + i + '">' + (s.inProgress ? 'Resume' : s.attempts ? 'Open' : 'Start') + '</button></li>'; }).join('');
  view(whoHTML() + '<p class="ts-ok">Access active until <b>' + esc(fmtDate(until)) + '</b>.</p><ul class="ts-list">' + rows + '</ul><p class="ts-mute">Your answers and scores are kept in this browser. Use the same browser to resume a mock.</p>');
  bindWho();
  panel.querySelectorAll('.ts-list button').forEach(b => b.onclick = () => openMock(mocks[+b.dataset.i], until));
}

function openMock(m, until) {
  panel.hidden = true; gateApp.hidden = false;
  window.__gate.runPaid(m.questions, m.id, m.title || m.id, () => showList(until));
  window.scrollTo({ top: gateApp.getBoundingClientRect().top + window.scrollY - 90 });
}

async function route() {
  if (!user) { view(signedOutHTML()); bindSignedOut(); return; }
  busy('Checking your access…');
  let acc = null;
  try { const a = await getDoc(doc(db, 'access', key(user.email))); if (a.exists()) acc = a.data(); }
  catch (e) { view(whoHTML() + '<p class="ts-note">We could not check your access (' + esc(e.code || e.message) + '). Please refresh the page.</p>'); bindWho(); return; }
  const until = acc && acc.until && acc.until.toDate ? acc.until.toDate() : null;
  if (until && until > new Date()) return showList(until);
  return showNoAccess(!!until);
}

onAuthStateChanged(auth, u => { user = u; mocksCache = null; route(); });
