// Shared helpers for every FairRide LK page.

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export async function api(path, { method = 'GET', body, headers = {} } = {}) {
  let res;
  try {
    res = await fetch(path, {
      method,
      headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error(t('offline'));
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `Request failed (${res.status})`), { status: res.status });
  return data;
}

export const store = {
  get: (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } },
  set: (k, v) => localStorage.setItem(k, JSON.stringify(v)),
  del: (k) => localStorage.removeItem(k),
};

export const escapeHtml = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const fmtRs = (n) => Number(n || 0).toLocaleString('en-LK', { maximumFractionDigits: 0 });
export const rs = (n) => `Rs. ${fmtRs(n)}`;
export const km = (n) => `${Number(n || 0).toFixed(2)} km`;
export const dur = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
};
export const when = (d) => (d ? new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '-');
export const dateOnly = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '-');
export const initials = (name) => String(name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

// ---------- icons (inline SVG, stroke = currentColor) ----------
const P = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;
export const icon = {
  tuk: `<svg viewBox="0 0 32 32" fill="currentColor"><path d="M4 21.5V12.8c0-3.8 3-6.8 6.8-6.8h9.4c2.3 0 4.3 1.4 5.1 3.6l2.2 6.1c.3.8.5 1.6.5 2.4v3.4c0 .6-.4 1-1 1h-1.4a3.6 3.6 0 0 0-7 0H13a3.6 3.6 0 0 0-7 0H5c-.6 0-1-.4-1-1Zm4-9v3.3h6.5V8.6H11.6A3.6 3.6 0 0 0 8 12.2Zm8.5-3.9v7.2h8.1l-1.8-5c-.4-1.3-1.6-2.2-3-2.2h-3.3Z"/><circle cx="9.5" cy="23.5" r="2.6"/><circle cx="24.6" cy="23.5" r="2.6"/></svg>`,
  search: P('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  pin: P('<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/>'),
  qr: P('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/>'),
  camera: P('<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13.5" r="3.5"/>'),
  check: P('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
  shield: P('<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6L12 3Z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>'),
  share: P('<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4"/>'),
  sos: P('<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/>'),
  phone: P('<path d="M5 4h3.5l1.5 4.5-2 1.5a12 12 0 0 0 6 6l1.5-2L20 15.5V19a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z"/>'),
  play: P('<path d="M7 5v14l12-7L7 5Z" fill="currentColor"/>'),
  stop: P('<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/>'),
  star: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="m12 2.8 2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9L12 2.8Z"/></svg>`,
  receipt: P('<path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z"/><path d="M9 8h6M9 12h6"/>'),
  route: P('<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.5"/>'),
  clock: P('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  user: P('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
  users: P('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 13.5a6.5 6.5 0 0 1 3.5 6.5"/>'),
  chart: P('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
  sliders: P('<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'),
  chat: P('<path d="M4 5h16v11H9l-5 4V5Z"/>'),
  logout: P('<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>'),
  close: P('<path d="M6 6l12 12M18 6 6 18"/>'),
  copy: P('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>'),
  print: P('<path d="M7 9V3h10v6M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2"/><rect x="7" y="14" width="10" height="7" rx="1"/>'),
  plus: P('<path d="M12 5v14M5 12h14"/>'),
  arrow: P('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  back: P('<path d="M19 12H5M11 18l-6-6 6-6"/>'),
  eye: P('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>'),
  globe: P('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>'),
  locate: P('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="7"/>'),
  sun: P('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  moon: P('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z"/>'),
  menu: P('<path d="M4 7h16M4 12h16M4 17h16"/>'),
};

// ---------- theme: one light/dark choice shared by every page ----------
// Each page also runs a one-line inline script right after <body> so the saved theme applies before first paint.
const systemTheme = () => (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
export const getTheme = () => store.get('theme') || systemTheme();
export function applyTheme(theme = getTheme()) {
  document.body.classList.toggle('dark', theme === 'dark');
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#15130f' : '#f4eee3');
  $$('.theme-btn').forEach((b) => {
    b.innerHTML = theme === 'dark' ? icon.sun : icon.moon;
    b.setAttribute('aria-label', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    b.title = b.getAttribute('aria-label');
  });
}
export function themeButton(extraClass = '') {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `icon-btn theme-btn ${extraClass}`.trim();
  b.onclick = () => { const next = getTheme() === 'dark' ? 'light' : 'dark'; store.set('theme', next); applyTheme(next); };
  return b;
}
// Follow the system setting live until the user picks a theme themselves.
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { if (!store.get('theme')) applyTheme(); });
if (document.body) applyTheme();

// Theme switch and, on small screens, a menu button that opens the site links.
export function mountTopbarTools(bar = $('.topbar'), active = '') {
  if (!bar || $('.theme-btn', bar)) return;
  let right = $('.topbar-right', bar);
  if (!right) { right = document.createElement('div'); right.className = 'topbar-right'; bar.append(right); }
  right.append(themeButton());
  const mb = document.createElement('button');
  mb.type = 'button';
  mb.className = 'icon-btn menu-btn';
  mb.innerHTML = icon.menu;
  mb.setAttribute('aria-label', 'Open menu');
  mb.setAttribute('aria-expanded', 'false');
  const sheet = document.createElement('nav');
  sheet.className = 'menu-sheet';
  sheet.id = 'menuSheet';
  sheet.hidden = true;
  sheet.setAttribute('aria-label', 'Menu');
  mb.setAttribute('aria-controls', sheet.id);
  sheet.innerHTML = [['home', '/', 'Home'], ...NAV, ['staff', '/authority/', 'Authority staff']]
    .map(([k, href, label]) => `<a href="${href}"${k === active ? ' aria-current="page"' : ''}>${label}${icon.arrow}</a>`).join('');
  const setOpen = (open) => {
    sheet.hidden = !open;
    mb.setAttribute('aria-expanded', String(open));
    mb.innerHTML = open ? icon.close : icon.menu;
    mb.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  };
  mb.onclick = (e) => { e.stopPropagation(); setOpen(sheet.hidden); };
  document.addEventListener('click', (e) => { if (!sheet.hidden && !sheet.contains(e.target)) setOpen(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !sheet.hidden) { setOpen(false); mb.focus(); } });
  right.append(mb);
  bar.append(sheet);
  applyTheme();
}

// ---------- shared page chrome: back button, top nav, footer ----------
// Every inner page calls mountChrome() so navigation looks and works the same everywhere.
const NAV = [
  ['passenger', '/passenger.html', 'Get a fare'],
  ['driver', '/driver.html', 'Drivers'],
  ['stats', '/stats.html', 'Open data'],
];
function goBack(fallback) {
  // Go back inside the site when we came from it; otherwise (opened from a QR, link or bookmark) go to the fallback.
  const fromHere = document.referrer && new URL(document.referrer).origin === location.origin && document.referrer !== location.href;
  if (fromHere && history.length > 1) history.back(); else location.href = fallback;
}
export function mountChrome({ tag, active = '', back = '/', backLabel = 'Back', footer = true } = {}) {
  const bar = $('.topbar');
  if (bar) {
    let brand = $('#brand', bar);
    if (!brand) { brand = document.createElement('div'); brand.id = 'brand'; bar.prepend(brand); }
    brand.innerHTML = brandHtml(tag);
    const left = document.createElement('div');
    left.className = 'topbar-left';
    brand.replaceWith(left);
    if (back) {
      const b = document.createElement('a');
      b.className = 'back-btn';
      b.href = back;
      b.innerHTML = `${icon.back}<span>${escapeHtml(backLabel)}</span>`;
      b.setAttribute('aria-label', backLabel === 'Back' ? 'Go back' : backLabel);
      b.onclick = (e) => { e.preventDefault(); goBack(back); };
      left.append(b);
    }
    left.append(brand);
    const nav = document.createElement('nav');
    nav.className = 'site-nav';
    nav.setAttribute('aria-label', 'Main');
    nav.innerHTML = NAV.map(([k, href, label]) => `<a href="${href}"${k === active ? ' aria-current="page"' : ''}>${label}</a>`).join('');
    left.after(nav);
    mountTopbarTools(bar, active);
  }
  if (footer) {
    let f = $('footer.foot');
    if (!f) { f = document.createElement('footer'); f.className = 'foot'; ($('main') || document.body).append(f); }
    f.innerHTML = footerInner();
  }
}
export function footerInner() {
  return `<span>FairRide LK · open source · built for Sri Lanka</span>
    <nav aria-label="Footer"><a href="/">Home</a>${NAV.map(([, href, label]) => `<a href="${href}">${label}</a>`).join('')}<a href="/authority/">Authority staff</a></nav>`;
}

export function brandHtml(tag = 'Fair fare, every ride') {
  return `<a class="brand" href="/" aria-label="FairRide LK home">
    <span class="brand-mark">${icon.tuk}</span>
    <span><span class="brand-name">FairRide<b>LK</b></span><span class="brand-tag">${escapeHtml(tag)}</span></span>
  </a>`;
}

export function plateHtml(plate, cls = '') {
  const m = String(plate || '').trim().toUpperCase().match(/^([A-Z]{2})\s+(.+)$/);
  return m
    ? `<span class="plate ${cls}"><span class="prov">${escapeHtml(m[1])}</span><span class="no">${escapeHtml(m[2])}</span></span>`
    : `<span class="plate ${cls}"><span class="no">${escapeHtml(plate)}</span></span>`;
}

export function statusChip(status) {
  const map = {
    approved: ['leaf', t('verified')],
    pending: ['saffron', 'Pending review'],
    suspended: ['maroon', 'Suspended'],
  };
  const [c, label] = map[status] || ['', status];
  return `<span class="chip ${c}">${status === 'approved' ? icon.shield : '<i class="dot"></i>'}${escapeHtml(label)}</span>`;
}

// ---------- toasts & modals ----------
export function toast(msg, kind = 'ok') {
  let box = $('.toasts');
  if (!box) { box = document.createElement('div'); box.className = 'toasts'; box.setAttribute('role', 'status'); document.body.append(box); }
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = msg;
  box.append(el);
  setTimeout(() => { el.style.transition = 'opacity .3s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 300); }, 3200);
}

export function modal(html, { onClose } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'modal';
  wrap.innerHTML = `<div class="modal-card" role="dialog" aria-modal="true">${html}</div>`;
  const close = () => { wrap.remove(); document.removeEventListener('keydown', esc); onClose?.(); };
  const esc = (e) => e.key === 'Escape' && close();
  wrap.addEventListener('click', (e) => { if (e.target === wrap || e.target.closest('[data-close]')) close(); });
  document.addEventListener('keydown', esc);
  document.body.append(wrap);
  return { el: wrap, close };
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

// ---------- maps (Leaflet + OpenStreetMap) ----------
export const COLOMBO = [6.9271, 79.8612];
export function makeMap(el, { center = COLOMBO, zoom = 13, interactive = true } = {}) {
  if (!window.L) { el.innerHTML = '<div class="empty small">Map could not load. Check your internet connection.</div>'; return null; }
  const map = L.map(el, { zoomControl: false, attributionControl: true, dragging: interactive, scrollWheelZoom: interactive }).setView(center, zoom);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(map);
  if (interactive) L.control.zoom({ position: 'bottomright' }).addTo(map);
  return map;
}
export const pinIcon = () => L.divIcon({ className: '', html: '<div class="pin"></div>', iconSize: [34, 34], iconAnchor: [17, 34] });
export const meIcon = () => L.divIcon({ className: '', html: '<div class="me-dot"></div>', iconSize: [18, 18], iconAnchor: [9, 9] });
export const tukIcon = () => L.divIcon({ className: '', html: `<div class="tuk">${icon.tuk}</div>`, iconSize: [40, 40], iconAnchor: [20, 20] });

// ---------- QR scanning in the page (Android Chrome etc.); phone camera app works everywhere ----------
export async function scanQr() {
  if (!('BarcodeDetector' in window) || !navigator.mediaDevices?.getUserMedia) return null;
  const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
  return new Promise(async (resolve) => {
    let stream;
    const m = modal(`
      <div class="card-head"><h2>${t('scanTitle')}</h2><button class="icon-btn" data-close aria-label="Close">${icon.close}</button></div>
      <div class="video-box"><video playsinline muted></video></div>
      <p class="muted small" style="margin:12px 0 0">${t('scanHint')}</p>`, { onClose: () => { stream?.getTracks().forEach((tr) => tr.stop()); resolve(null); } });
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    } catch { m.close(); toast(t('cameraDenied'), 'err'); return; }
    const video = $('video', m.el);
    video.srcObject = stream;
    await video.play();
    const loop = async () => {
      if (!document.body.contains(video)) return;
      try {
        const codes = await detector.detect(video);
        if (codes[0]) {
          const raw = codes[0].rawValue;
          stream.getTracks().forEach((tr) => tr.stop());
          m.el.remove();
          return resolve(raw);
        }
      } catch {}
      requestAnimationFrame(loop);
    };
    loop();
  });
}

// ---------- languages ----------
const DICT = {
  en: {
    heroTitle: 'Pay the fair fare.', heroSub: 'Official government rates on one meter that you and your driver both see. No app to install.',
    whereTo: 'Where are you going?', searchPh: 'Search a place, e.g. Galle Face', orTap: 'Or tap anywhere on the map.',
    stepWhere: 'Destination', stepScan: 'Scan driver', stepRide: 'Ride',
    estFare: 'Estimated fare', byRoad: 'by road', fromHere: 'from your location', fromCentre: 'from map centre',
    scanNext: 'Scan the driver’s QR', scanNextSub: 'Ask the driver to tap New ride. Scan the code on their phone to connect.',
    scanBtn: 'Scan QR code', orCode: 'Or type the code under the QR', connect: 'Connect', skipDest: 'You can also skip the destination and just scan.',
    scanTitle: 'Scan the driver’s QR', scanHint: 'Hold the code inside the frame.', cameraDenied: 'Camera not available. Use your phone camera app or type the code.',
    noScanner: 'Open your phone’s camera app and point it at the QR, or type the code below.',
    verified: 'Verified driver', checkMatch: 'Check the face and number plate match before you start.',
    fareSoFar: 'Fare so far', fareFinal: 'Final fare', distance: 'Distance', time: 'Time', estimate: 'Estimate',
    ready: 'Ready', live: 'Meter running', ended: 'Ended', cancelled: 'Cancelled',
    waitStart: 'Waiting for the driver to start the meter', waitStartSub: 'The fare starts counting when the driver taps Start trip.', onTheWay: 'On the way · meter running', onTheWaySub: 'Both phones show this fare. The driver ends the trip when you arrive.',
    start: 'Start trip', end: 'End trip', share: 'Share trip', sos: 'SOS',
    endConfirm: 'End the trip now?', endConfirmSub: 'The fare will be fixed at the amount shown.', cancel: 'Cancel',
    sosTitle: 'Emergency help', sosSub: 'Calls go straight from your phone. Your live trip link is copied so you can send it.',
    police: 'Police emergency', ambulance: 'Suwa Seriya ambulance', shareLive: 'Share live location',
    demo: 'Demo mode', demoSub: 'Simulate driving for testing indoors',
    gpsNeedsHttps: 'GPS needs a secure (HTTPS) page on phones. Turn on Demo mode to try it here.',
    fareToPay: 'Fare to pay', rideCancelled: 'Ride cancelled', howWas: 'How was your ride?', report: 'Anything to report? (optional)', send: 'Send feedback', thanks: 'Thank you. Your feedback goes to the fare authority.',
    newRide: 'New ride', print: 'Save as PDF', officialRate: 'Official rate', receiptNo: 'Receipt no.', driver: 'Driver', to: 'To', started: 'Started', endedAt: 'Ended',
    copied: 'Link copied', offline: 'No connection. Check your internet.', codeBad: 'That code has expired or was already used. Ask the driver to tap New ride.',
    meterOnly: 'Meter only (no destination)', overEst: 'Above estimate', underEst: 'Within estimate', liveTrip: 'Live trip',
  },
  si: {
    heroTitle: 'සාධාරණ ගාස්තුව පමණක් ගෙවන්න.', heroSub: 'ඔබටත් රියදුරාටත් පෙනෙන එකම මීටරයක, රජයේ නිල ගාස්තු. යෙදුමක් ස්ථාපනය කිරීම අවශ්‍ය නැත.',
    whereTo: 'ඔබ යන්නේ කොහෙද?', searchPh: 'ස්ථානයක් සොයන්න, උදා: ගාලු මුවදොර', orTap: 'නැතහොත් සිතියමේ ඕනෑම තැනක් ඔබන්න.',
    stepWhere: 'ගමනාන්තය', stepScan: 'රියදුරු ස්කෑන්', stepRide: 'ගමන',
    estFare: 'ඇස්තමේන්තු ගාස්තුව', byRoad: 'පාරේ දුර', fromHere: 'ඔබ සිටින තැන සිට', fromCentre: 'සිතියමේ මැද සිට',
    scanNext: 'රියදුරුගේ QR ස්කෑන් කරන්න', scanNextSub: 'රියදුරුට "New ride" ඔබන්න කියන්න. ඔහුගේ දුරකථනයේ කේතය ස්කෑන් කර සම්බන්ධ වන්න.',
    scanBtn: 'QR කේතය ස්කෑන් කරන්න', orCode: 'නැතහොත් QR යටතේ ඇති කේතය ටයිප් කරන්න', connect: 'සම්බන්ධ වන්න', skipDest: 'ගමනාන්තය නොදී කෙලින්ම ස්කෑන් කිරීමටද හැකිය.',
    scanTitle: 'රියදුරුගේ QR ස්කෑන් කරන්න', scanHint: 'කේතය රාමුව ඇතුළේ තබාගන්න.', cameraDenied: 'කැමරාව ලබාගත නොහැක. දුරකථන කැමරාව භාවිත කරන්න හෝ කේතය ටයිප් කරන්න.',
    noScanner: 'දුරකථනයේ කැමරා යෙදුම විවෘත කර QR වෙත යොමු කරන්න, නැතහොත් පහත කේතය ටයිප් කරන්න.',
    verified: 'තහවුරු කළ රියදුරු', checkMatch: 'ගමන අරඹන්න පෙර මුහුණ සහ අංක තහඩුව ගැලපේදැයි බලන්න.',
    fareSoFar: 'මෙතෙක් ගාස්තුව', fareFinal: 'අවසන් ගාස්තුව', distance: 'දුර', time: 'කාලය', estimate: 'ඇස්තමේන්තුව',
    ready: 'සූදානම්', live: 'මීටරය ක්‍රියාත්මකයි', ended: 'අවසන්', cancelled: 'අවලංගුයි',
    waitStart: 'රියදුරු මීටරය ආරම්භ කරන තෙක් රැඳී සිටින්න', waitStartSub: 'රියදුරු "Start trip" එබූ විට ගාස්තුව ගණනය වීම ආරම්භ වේ.', onTheWay: 'ගමනේ · මීටරය ක්‍රියාත්මකයි', onTheWaySub: 'දුරකථන දෙකේම මෙම ගාස්තුව පෙන්වයි. ඔබ පැමිණි විට රියදුරු ගමන අවසන් කරයි.',
    start: 'ගමන අරඹන්න', end: 'ගමන අවසන් කරන්න', share: 'ගමන බෙදාගන්න', sos: 'SOS',
    endConfirm: 'දැන් ගමන අවසන් කරනවාද?', endConfirmSub: 'පෙන්වා ඇති මුදලට ගාස්තුව ස්ථිර වේ.', cancel: 'අවලංගු කරන්න',
    sosTitle: 'හදිසි උදව්', sosSub: 'ඇමතුම් ඔබේ දුරකථනයෙන් කෙලින්ම යයි. සජීවී ගමන් සබැඳිය පිටපත් කර ඇත.',
    police: 'පොලිස් හදිසි ඇමතුම', ambulance: 'සුව සැරිය ගිලන් රථ', shareLive: 'සජීවී ස්ථානය බෙදාගන්න',
    demo: 'පරීක්ෂණ ප්‍රකාරය', demoSub: 'ගෘහස්ථව පරීක්ෂා කිරීමට ධාවනය අනුකරණය කරන්න',
    gpsNeedsHttps: 'දුරකථනවල GPS සඳහා ආරක්ෂිත (HTTPS) පිටුවක් අවශ්‍යයි. මෙහි අත්හදා බැලීමට පරීක්ෂණ ප්‍රකාරය ක්‍රියාත්මක කරන්න.',
    fareToPay: 'ගෙවිය යුතු ගාස්තුව', rideCancelled: 'ගමන අවලංගු විය', howWas: 'ගමන කෙසේද?', report: 'දැනුම් දීමට යමක් තිබේද? (අමතර)', send: 'ප්‍රතිචාරය යවන්න', thanks: 'ස්තූතියි. ඔබේ ප්‍රතිචාරය ගාස්තු අධිකාරියට යයි.',
    newRide: 'නව ගමනක්', print: 'PDF ලෙස සුරකින්න', officialRate: 'නිල ගාස්තුව', receiptNo: 'රිසිට් අංකය', driver: 'රියදුරු', to: 'වෙත', started: 'ආරම්භය', endedAt: 'අවසානය',
    copied: 'සබැඳිය පිටපත් විය', offline: 'සම්බන්ධතාවයක් නැත. අන්තර්ජාලය පරීක්ෂා කරන්න.', codeBad: 'මෙම කේතය කල් ඉකුත් වී හෝ දැනටමත් භාවිත කර ඇත. රියදුරුට "New ride" ඔබන්න කියන්න.',
    meterOnly: 'මීටරය පමණි (ගමනාන්තයක් නැත)', overEst: 'ඇස්තමේන්තුවට වඩා වැඩියි', underEst: 'ඇස්තමේන්තුව තුළ', liveTrip: 'සජීවී ගමන',
  },
  ta: {
    heroTitle: 'நியாயமான கட்டணத்தை மட்டும் செலுத்துங்கள்.', heroSub: 'நீங்களும் ஓட்டுநரும் பார்க்கும் ஒரே மீட்டரில் அரசின் அதிகாரப்பூர்வ கட்டணங்கள். செயலி நிறுவத் தேவையில்லை.',
    whereTo: 'நீங்கள் எங்கே போகிறீர்கள்?', searchPh: 'இடத்தைத் தேடுங்கள், எ.கா. காலி முகத்திடல்', orTap: 'அல்லது வரைபடத்தில் எங்காவது தட்டுங்கள்.',
    stepWhere: 'சேருமிடம்', stepScan: 'ஓட்டுநர் ஸ்கேன்', stepRide: 'பயணம்',
    estFare: 'மதிப்பிடப்பட்ட கட்டணம்', byRoad: 'சாலை வழியாக', fromHere: 'உங்கள் இடத்திலிருந்து', fromCentre: 'வரைபட மையத்திலிருந்து',
    scanNext: 'ஓட்டுநரின் QR ஐ ஸ்கேன் செய்யுங்கள்', scanNextSub: 'ஓட்டுநரிடம் "New ride" ஐத் தட்டச் சொல்லுங்கள். அவரது தொலைபேசியில் உள்ள குறியீட்டை ஸ்கேன் செய்து இணையுங்கள்.',
    scanBtn: 'QR குறியீட்டை ஸ்கேன் செய்', orCode: 'அல்லது QR கீழ் உள்ள குறியீட்டை உள்ளிடுங்கள்', connect: 'இணை', skipDest: 'சேருமிடம் இல்லாமல் நேரடியாக ஸ்கேன் செய்யலாம்.',
    scanTitle: 'ஓட்டுநரின் QR ஐ ஸ்கேன் செய்யுங்கள்', scanHint: 'குறியீட்டைச் சட்டத்துக்குள் வைத்திருங்கள்.', cameraDenied: 'கேமரா கிடைக்கவில்லை. தொலைபேசி கேமராவைப் பயன்படுத்துங்கள் அல்லது குறியீட்டை உள்ளிடுங்கள்.',
    noScanner: 'தொலைபேசியின் கேமரா செயலியைத் திறந்து QR ஐ நோக்கிப் பிடியுங்கள், அல்லது கீழே குறியீட்டை உள்ளிடுங்கள்.',
    verified: 'சரிபார்க்கப்பட்ட ஓட்டுநர்', checkMatch: 'தொடங்கும் முன் முகமும் இலக்கத் தகடும் பொருந்துகிறதா எனப் பாருங்கள்.',
    fareSoFar: 'இதுவரை கட்டணம்', fareFinal: 'இறுதிக் கட்டணம்', distance: 'தூரம்', time: 'நேரம்', estimate: 'மதிப்பீடு',
    ready: 'தயார்', live: 'மீட்டர் இயங்குகிறது', ended: 'முடிந்தது', cancelled: 'ரத்து',
    waitStart: 'ஓட்டுநர் மீட்டரைத் தொடங்கக் காத்திருக்கிறது', waitStartSub: 'ஓட்டுநர் "Start trip" ஐத் தட்டியதும் கட்டணம் எண்ணத் தொடங்கும்.', onTheWay: 'பயணத்தில் · மீட்டர் இயங்குகிறது', onTheWaySub: 'இரு தொலைபேசிகளிலும் இந்தக் கட்டணம் தெரியும். நீங்கள் சேர்ந்ததும் ஓட்டுநர் பயணத்தை முடிப்பார்.',
    start: 'பயணத்தைத் தொடங்கு', end: 'பயணத்தை முடி', share: 'பயணத்தைப் பகிர்', sos: 'SOS',
    endConfirm: 'இப்போது பயணத்தை முடிக்கவா?', endConfirmSub: 'காட்டப்பட்ட தொகையில் கட்டணம் நிர்ணயிக்கப்படும்.', cancel: 'ரத்து செய்',
    sosTitle: 'அவசர உதவி', sosSub: 'அழைப்புகள் உங்கள் தொலைபேசியிலிருந்து நேரடியாகச் செல்லும். நேரலைப் பயண இணைப்பு நகலெடுக்கப்பட்டது.',
    police: 'பொலிஸ் அவசரம்', ambulance: 'சுவ செரிய ஆம்புலன்ஸ்', shareLive: 'நேரலை இருப்பிடத்தைப் பகிர்',
    demo: 'சோதனை முறை', demoSub: 'உள்ளே சோதிக்க ஓட்டுவதைப் போலியாக்கு',
    gpsNeedsHttps: 'தொலைபேசிகளில் GPS க்கு பாதுகாப்பான (HTTPS) பக்கம் தேவை. இங்கே முயற்சிக்க சோதனை முறையை இயக்குங்கள்.',
    fareToPay: 'செலுத்த வேண்டிய கட்டணம்', rideCancelled: 'பயணம் ரத்து செய்யப்பட்டது', howWas: 'பயணம் எப்படி இருந்தது?', report: 'தெரிவிக்க ஏதேனும் உள்ளதா? (விருப்பம்)', send: 'கருத்தை அனுப்பு', thanks: 'நன்றி. உங்கள் கருத்து கட்டண அதிகாரசபைக்குச் செல்லும்.',
    newRide: 'புதிய பயணம்', print: 'PDF ஆகச் சேமி', officialRate: 'அதிகாரப்பூர்வ கட்டணம்', receiptNo: 'ரசீது எண்', driver: 'ஓட்டுநர்', to: 'சேருமிடம்', started: 'தொடக்கம்', endedAt: 'முடிவு',
    copied: 'இணைப்பு நகலெடுக்கப்பட்டது', offline: 'இணைப்பு இல்லை. இணையத்தைச் சரிபாருங்கள்.', codeBad: 'இந்தக் குறியீடு காலாவதியானது அல்லது ஏற்கனவே பயன்படுத்தப்பட்டது. ஓட்டுநரிடம் "New ride" ஐத் தட்டச் சொல்லுங்கள்.',
    meterOnly: 'மீட்டர் மட்டும் (சேருமிடம் இல்லை)', overEst: 'மதிப்பீட்டை விட அதிகம்', underEst: 'மதிப்பீட்டுக்குள்', liveTrip: 'நேரலைப் பயணம்',
  },
};
let lang = store.get('lang') || 'en';
export const getLang = () => lang;
export function t(key) { return DICT[lang]?.[key] ?? DICT.en[key] ?? key; }
export function applyI18n(root = document) {
  document.documentElement.lang = lang;
  $$('[data-i18n]', root).forEach((el) => { el.textContent = t(el.dataset.i18n); });
  $$('[data-i18n-ph]', root).forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
  $$('.lang-switch button', root).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
}
export function langSwitchHtml() {
  return `<div class="seg lang-switch" role="group" aria-label="Language">
    <button data-lang="en">EN</button><button data-lang="si">සිං</button><button data-lang="ta">த</button></div>`;
}
export function bindLangSwitch(onChange) {
  $$('.lang-switch button').forEach((b) => (b.onclick = () => {
    lang = b.dataset.lang; store.set('lang', lang); applyI18n(); onChange?.();
  }));
  applyI18n();
}
