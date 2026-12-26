// ─── Firebase Config ──────────────────────────────────────────────────────────
const firebaseConfig = {
  apiKey: "AIzaSyAJGS3EgK-lyMj_QNpyiOrw8hnxj_gtNSY",
  authDomain: "tictactoetwo-0501.firebaseapp.com",
  databaseURL: "https://tictactoetwo-0501-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "tictactoetwo-0501",
  storageBucket: "tictactoetwo-0501.firebasestorage.app",
  messagingSenderId: "517254196835",
  appId: "1:517254196835:web:eaeb96ce02311855cc5256"
};

firebase.initializeApp(firebaseConfig);

// ─── App Check (reCAPTCHA v3) ─────────────────────────────────────────────────
// Keep App Check enabled. For local development, enable the debug-token path so
// requests are still accepted while preserving the protection in production.
try {
  const appCheck = firebase.appCheck();
  const isLocalDev = ['localhost', '127.0.0.1', ''].includes(window.location.hostname) || window.location.protocol === 'file:';
  if (isLocalDev) {
    window.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
  }
  if (appCheck && typeof appCheck.activate === 'function') {
    appCheck.activate('6LcKcJAsAAAAAP9YRIEkDqvKdns254wjUO45zUh9', true);
  }
} catch (err) {
  console.warn('App Check setup failed', err);
}

const db = firebase.database();

// ─── Monetization & Cosmetics Config ──────────────────────────────────────────
// Paste your real checkout & Buy Me a Coffee URLs here when ready.
// Supporter entitlements are read-only to clients at Firebase path: supporters/<uid>
// (only your server/webhook via Firebase Admin SDK should write { active: true }).
const MONETIZATION_CONFIG = {
  supporterPriceUSD: '$4.99',
  supporterPriceINR: '₹399',
  checkoutUrlUSD: 'https://sannidhya7.gumroad.com/l/moowl?wanted=true',
  checkoutUrlINR: '',   // e.g. https://rzp.io/l/... (Razorpay Payment Link)
  buyMeACoffeeUrl: 'https://buymeacoffee.com/cap10d'
};

const BOARD_THEMES = [
  { id: 'classic', name: 'Classic Dark', desc: 'Original look', free: true, swatches: ['#0d0d0d', '#ff4d4d', '#4daaff', '#ffe066'] },
  { id: 'paper', name: 'Paper & Ink', desc: 'Warm editorial', free: true, swatches: ['#f3ede0', '#c0392b', '#1f5a8a', '#b8860b'] },
  { id: 'crt', name: 'CRT Phosphor', desc: 'Scanline retro', free: false, swatches: ['#050c06', '#5cff9d', '#00e5ff', '#d4ff5c'] },
  { id: 'neon', name: 'Neon Synth', desc: 'Electric night', free: false, swatches: ['#0b0618', '#ff4db8', '#2de2e6', '#ffe66d'] },
  { id: 'chalk', name: 'Chalkboard', desc: 'Slate & chalk', free: false, swatches: ['#182620', '#ff8a80', '#80d8ff', '#fff59d'] },
  { id: 'pro', name: 'High-Contrast Pro', desc: 'Esports sharp', free: false, swatches: ['#050505', '#ff5f1f', '#00b7ff', '#ffea00'] }
];

const MARK_STYLES = [
  { id: 'classic', name: 'Classic', desc: 'X / O', x: 'X', o: 'O', free: true },
  { id: 'minimal', name: 'Minimal', desc: '✕ / ◯', x: '✕', o: '◯', free: false },
  { id: 'arcana', name: 'Arcana', desc: '✦ / ◈', x: '✦', o: '◈', free: false },
  { id: 'duel', name: 'Elemental', desc: '🔥 / ❄', x: '🔥', o: '❄', free: false }
];

const SOUND_PACKS = [
  { id: 'classic', name: 'Classic', desc: 'Soft triangle click', free: true },
  { id: 'chiptune', name: 'Chiptune 8-Bit', desc: 'Arcade square blip', free: false },
  { id: 'zen', name: 'Zen Wood', desc: 'Warm marimba knock', free: false },
  { id: 'synth', name: 'Synth Zap', desc: 'Sci-fi sweep', free: false }
];

const FLAIR_COLORS = [
  { id: 'gold', name: 'Gold', hex: '#ffe066', free: true },
  { id: 'emerald', name: 'Emerald', hex: '#4dff91', free: false },
  { id: 'magenta', name: 'Magenta', hex: '#ff5ccd', free: false },
  { id: 'cyan', name: 'Cyan', hex: '#38e8ff', free: false },
  { id: 'coral', name: 'Coral', hex: '#ff7a59', free: false }
];

const COSMETICS_KEY = 'ttt2_cosmetics';
let isSupporter = false;
let supportersCache = {}; // { [uid]: { active: true } }
let ownedCosmetics = loadSavedCosmetics();
let activeCosmetics = { ...ownedCosmetics }; // may temporarily hold locked preview items
let isPreviewingLocked = false;

function loadSavedCosmetics() {
  const defaults = { theme: 'classic', marks: 'classic', sound: 'classic', color: 'gold' };
  try {
    const raw = localStorage.getItem(COSMETICS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) || {};
    return {
      theme: BOARD_THEMES.some(t => t.id === parsed.theme) ? parsed.theme : 'classic',
      marks: MARK_STYLES.some(m => m.id === parsed.marks) ? parsed.marks : 'classic',
      sound: SOUND_PACKS.some(s => s.id === parsed.sound) ? parsed.sound : 'classic',
      color: FLAIR_COLORS.some(c => c.id === parsed.color) ? parsed.color : 'gold'
    };
  } catch (_) {
    return defaults;
  }
}

function saveOwnedCosmetics() {
  try { localStorage.setItem(COSMETICS_KEY, JSON.stringify(ownedCosmetics)); } catch (_) { }
  if (myPlayerId && !isGuest) {
    db.ref('players/' + myPlayerId + '/flair').set({
      badgeColor: getFlairColorHex(ownedCosmetics.color),
      theme: ownedCosmetics.theme
    }).catch(() => { });
  }
}

function isItemUnlocked(list, id) {
  const item = list.find(x => x.id === id);
  return Boolean(item && (item.free || isSupporter));
}

function getMarkGlyph(side) {
  const style = MARK_STYLES.find(m => m.id === activeCosmetics.marks) || MARK_STYLES[0];
  return side === 'X' ? style.x : style.o;
}

function getFlairColorHex(colorId) {
  const c = FLAIR_COLORS.find(x => x.id === colorId) || FLAIR_COLORS[0];
  return c.hex;
}

function sanitizeOwnedCosmetics() {
  if (!isItemUnlocked(BOARD_THEMES, ownedCosmetics.theme)) ownedCosmetics.theme = 'classic';
  if (!isItemUnlocked(MARK_STYLES, ownedCosmetics.marks)) ownedCosmetics.marks = 'classic';
  if (!isItemUnlocked(SOUND_PACKS, ownedCosmetics.sound)) ownedCosmetics.sound = 'classic';
  if (!isItemUnlocked(FLAIR_COLORS, ownedCosmetics.color)) ownedCosmetics.color = 'gold';
}

function applyCosmetics(cosmeticsObj) {
  const target = cosmeticsObj || activeCosmetics;
  const root = document.documentElement;
  if (target.theme && target.theme !== 'classic') {
    root.setAttribute('data-theme', target.theme);
  } else {
    root.removeAttribute('data-theme');
  }
  root.setAttribute('data-marks', target.marks || 'classic');

  const px = document.querySelector('#player-card-x .pc-symbol');
  const po = document.querySelector('#player-card-o .pc-symbol');
  if (px) px.textContent = getMarkGlyph('X');
  if (po) po.textContent = getMarkGlyph('O');

  if (document.getElementById('game-screen') && !document.getElementById('game-screen').classList.contains('hidden')) {
    if (document.getElementById('board-0')) render();
  }
}

async function refreshSupporterStatus() {
  if (!myPlayerId || isGuest) {
    isSupporter = false;
    sanitizeOwnedCosmetics();
    activeCosmetics = { ...ownedCosmetics };
    applyCosmetics(activeCosmetics);
    return;
  }
  try {
    const snap = await db.ref('supporters/' + myPlayerId + '/active').once('value');
    isSupporter = snap.exists() && snap.val() === true;
    if (isSupporter) supportersCache[myPlayerId] = { active: true };
  } catch (_) {
    isSupporter = false;
  }
  sanitizeOwnedCosmetics();
  if (!isPreviewingLocked) {
    activeCosmetics = { ...ownedCosmetics };
    applyCosmetics(activeCosmetics);
  }
}

function isSignedInMember() {
  return Boolean(
    !isGuest &&
    myPlayerId &&
    myUsername &&
    auth.currentUser &&
    !auth.currentUser.isAnonymous
  );
}

function buildCheckoutUrl(baseUrl) {
  const targetUrl = new URL(String(baseUrl || '').trim());
  if (targetUrl.protocol !== 'https:' && targetUrl.protocol !== 'http:') return null;
  // Pass immutable Firebase UID + display username automatically so buyers never type it manually
  targetUrl.searchParams.set('uid', myPlayerId);
  targetUrl.searchParams.set('username', myUsername);
  return targetUrl.toString();
}

function upgradeFromShop() {
  closeShopBtn();
  if (isGuest) {
    upgradeGuest();
  } else {
    changeUsername();
  }
}

function openExternalSupportUrl(url, label) {
  const trimmed = String(url || '').trim();
  const feedbackEl = document.getElementById('shop-feedback');
  if (!trimmed) {
    const msg = label + ' link not configured yet. Add your URL in MONETIZATION_CONFIG inside game.js.';
    if (feedbackEl && !document.getElementById('shop-modal').classList.contains('hidden')) {
      feedbackEl.textContent = msg;
    } else {
      openShop();
      const fb = document.getElementById('shop-feedback');
      if (fb) fb.textContent = msg;
    }
    return;
  }
  try {
    const targetUrl = new URL(trimmed);
    if (targetUrl.protocol !== 'https:' && targetUrl.protocol !== 'http:') return;
    window.open(targetUrl.toString(), '_blank', 'noopener,noreferrer');
  } catch (_) {
    if (feedbackEl) feedbackEl.textContent = 'Invalid ' + label + ' URL in MONETIZATION_CONFIG.';
  }
}

function openSupporterCheckout(currency) {
  const feedbackEl = document.getElementById('shop-feedback');
  if (!isSignedInMember()) {
    if (feedbackEl) {
      feedbackEl.textContent = 'Create or log in to an account first — your purchase links automatically to your account.';
    }
    return;
  }
  const url = currency === 'inr' ? MONETIZATION_CONFIG.checkoutUrlINR : MONETIZATION_CONFIG.checkoutUrlUSD;
  const label = currency === 'inr'
    ? 'INR checkout (' + MONETIZATION_CONFIG.supporterPriceINR + ')'
    : 'USD checkout (' + MONETIZATION_CONFIG.supporterPriceUSD + ')';
  if (!String(url || '').trim()) {
    openExternalSupportUrl('', label);
    return;
  }
  try {
    const finalUrl = buildCheckoutUrl(url);
    if (!finalUrl) return;
    window.open(finalUrl, '_blank', 'noopener,noreferrer');
  } catch (_) {
    if (feedbackEl) feedbackEl.textContent = 'Invalid ' + label + ' URL in MONETIZATION_CONFIG.';
  }
}

function openBuyMeACoffee() {
  openExternalSupportUrl(MONETIZATION_CONFIG.buyMeACoffeeUrl, 'Buy Me a Coffee');
}

function toggleLicenseRedeem() {
  const row = document.getElementById('shop-redeem-row');
  const toggle = document.getElementById('shop-redeem-toggle');
  if (!row) return;
  const willShow = row.classList.contains('hidden');
  row.classList.toggle('hidden', !willShow);
  if (toggle) {
    toggle.textContent = willShow
      ? 'Hide license key input'
      : 'Already bought on Gumroad? Redeem license key →';
  }
  if (willShow) {
    const input = document.getElementById('shop-license-input');
    if (input) input.focus();
  }
}

async function redeemLicenseKey() {
  const input = document.getElementById('shop-license-input');
  const btn = document.getElementById('shop-redeem-btn');
  const feedbackEl = document.getElementById('shop-feedback');
  if (!input || !btn) return;

  if (!isSignedInMember()) {
    if (feedbackEl) {
      feedbackEl.textContent = 'Create or log in to an account first so your Supporter Pack links to your account.';
    }
    return;
  }

  const licenseKey = input.value.trim();
  if (!licenseKey) {
    if (feedbackEl) feedbackEl.textContent = 'Paste the license key from your Gumroad receipt first.';
    input.focus();
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Checking...';
  if (feedbackEl) feedbackEl.textContent = '';

  try {
    const idToken = await auth.currentUser.getIdToken();
    const res = await fetch('/api/redeem-license', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + idToken
      },
      body: JSON.stringify({ licenseKey })
    });
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      if (feedbackEl) feedbackEl.textContent = data.error || 'Could not redeem that license key.';
      return;
    }

    input.value = '';
    await refreshSupporterStatus();
    renderShopModal();
    if (myUsername) refreshLobbyRating();
    const fb = document.getElementById('shop-feedback');
    if (fb) {
      fb.textContent = data.alreadyUnlocked
        ? 'Your account already has Supporter Pack unlocked!'
        : '✦ Supporter Pack unlocked! All themes, marks, sound packs, and flair are now yours.';
    }
  } catch (err) {
    console.error('License redemption request failed', err);
    if (feedbackEl) feedbackEl.textContent = 'Network error while verifying key. Please try again.';
  } finally {
    btn.disabled = false;
    btn.textContent = 'Redeem';
  }
}

function openShop() {
  const modal = document.getElementById('shop-modal');
  if (!modal) return;
  const pill = document.getElementById('shop-price-pill');
  if (pill) pill.textContent = MONETIZATION_CONFIG.supporterPriceUSD + ' · ' + MONETIZATION_CONFIG.supporterPriceINR;
  const fb = document.getElementById('shop-feedback');
  if (fb) fb.textContent = '';
  const redeemRow = document.getElementById('shop-redeem-row');
  const redeemToggle = document.getElementById('shop-redeem-toggle');
  if (redeemRow) redeemRow.classList.add('hidden');
  if (redeemToggle) redeemToggle.textContent = 'Already bought on Gumroad? Redeem license key →';
  activeCosmetics = { ...ownedCosmetics };
  isPreviewingLocked = false;
  renderShopModal();
  modal.classList.remove('hidden');
}

function closeShopBtn() {
  const modal = document.getElementById('shop-modal');
  if (!modal) return;
  modal.classList.add('hidden');
  if (isPreviewingLocked) {
    isPreviewingLocked = false;
    activeCosmetics = { ...ownedCosmetics };
    applyCosmetics(activeCosmetics);
  }
}

function closeShop(e) {
  if (e.target === document.getElementById('shop-modal')) closeShopBtn();
}

function resetShopPreview() {
  isPreviewingLocked = false;
  activeCosmetics = { ...ownedCosmetics };
  applyCosmetics(activeCosmetics);
  renderShopModal();
}

function selectShopItem(category, id) {
  const map = { theme: BOARD_THEMES, marks: MARK_STYLES, sound: SOUND_PACKS, color: FLAIR_COLORS };
  const list = map[category];
  if (!list) return;
  const unlocked = isItemUnlocked(list, id);

  activeCosmetics[category] = id;
  if (unlocked) {
    ownedCosmetics[category] = id;
    saveOwnedCosmetics();
  }
  isPreviewingLocked = !(
    isItemUnlocked(BOARD_THEMES, activeCosmetics.theme) &&
    isItemUnlocked(MARK_STYLES, activeCosmetics.marks) &&
    isItemUnlocked(SOUND_PACKS, activeCosmetics.sound) &&
    isItemUnlocked(FLAIR_COLORS, activeCosmetics.color)
  );
  applyCosmetics(activeCosmetics);
  if (category === 'sound') playSoundPackSample(id);
  renderShopModal();
}

function renderShopModal() {
  const statusEl = document.getElementById('shop-status-bar');
  const previewBanner = document.getElementById('shop-preview-banner');
  const ctaRow = document.getElementById('shop-cta-row');
  if (statusEl) {
    if (isSupporter) {
      statusEl.className = 'shop-status-bar owned';
      statusEl.textContent = '✦ Supporter Pack unlocked on your account — thank you!';
    } else {
      statusEl.className = 'shop-status-bar';
      statusEl.textContent = 'Free tier: 2 themes, classic marks & audio. Unlock everything forever for ' +
        MONETIZATION_CONFIG.supporterPriceUSD + ' / ' + MONETIZATION_CONFIG.supporterPriceINR + '.';
    }
  }
  if (previewBanner) previewBanner.classList.toggle('hidden', !isPreviewingLocked);
  if (ctaRow) ctaRow.classList.toggle('hidden', isSupporter);
  const redeemWrap = document.getElementById('shop-redeem-wrap');
  if (redeemWrap) redeemWrap.classList.toggle('hidden', isSupporter);

  const accountBar = document.getElementById('shop-account-bar');
  if (accountBar) {
    if (isSupporter) {
      accountBar.classList.add('hidden');
    } else if (isSignedInMember()) {
      accountBar.classList.remove('hidden', 'guest');
      accountBar.innerHTML =
        '<span>Links automatically to account: <strong>' + escapeHtml(myUsername) + '</strong></span>' +
        '<span style="font-size:0.5rem;opacity:0.75">ID: ' + escapeHtml(myPlayerId.slice(0, 8)) + '…</span>';
    } else {
      accountBar.classList.remove('hidden');
      accountBar.classList.add('guest');
      accountBar.innerHTML =
        '<span>Sign in to link your purchase automatically.</span>' +
        '<button class="shop-account-action" onclick="upgradeFromShop()">' + (isGuest ? 'Create Account' : 'Log In') + '</button>';
    }
  }

  const themesEl = document.getElementById('shop-themes-grid');
  if (themesEl) {
    themesEl.innerHTML = BOARD_THEMES.map(t => {
      const selected = activeCosmetics.theme === t.id;
      const locked = !t.free && !isSupporter;
      const tag = selected ? (locked ? 'Previewing' : 'Active') : (t.free ? 'Free' : (isSupporter ? 'Owned' : '🔒 Preview'));
      const swatches = t.swatches.map(hex => '<span style="background:' + hex + '"></span>').join('');
      return '<button class="shop-item' + (selected ? ' selected' : '') + (locked ? ' locked' : '') +
        '" onclick="selectShopItem(\'theme\',\'' + t.id + '\')">' +
        '<div class="shop-swatch">' + swatches + '</div>' +
        '<div class="shop-item-name">' + escapeHtml(t.name) + '</div>' +
        '<div class="shop-item-meta">' + escapeHtml(t.desc) + '</div>' +
        '<div class="shop-item-tag">' + tag + '</div></button>';
    }).join('');
  }

  const marksEl = document.getElementById('shop-marks-grid');
  if (marksEl) {
    marksEl.innerHTML = MARK_STYLES.map(m => {
      const selected = activeCosmetics.marks === m.id;
      const locked = !m.free && !isSupporter;
      const tag = selected ? (locked ? 'Previewing' : 'Active') : (m.free ? 'Free' : (isSupporter ? 'Owned' : '🔒 Preview'));
      return '<button class="shop-item' + (selected ? ' selected' : '') + (locked ? ' locked' : '') +
        '" onclick="selectShopItem(\'marks\',\'' + m.id + '\')">' +
        '<div class="shop-item-name">' + escapeHtml(m.name) + ' · ' + escapeHtml(m.x + ' / ' + m.o) + '</div>' +
        '<div class="shop-item-meta">' + escapeHtml(m.desc) + '</div>' +
        '<div class="shop-item-tag">' + tag + '</div></button>';
    }).join('');
  }

  const soundsEl = document.getElementById('shop-sounds-grid');
  if (soundsEl) {
    soundsEl.innerHTML = SOUND_PACKS.map(s => {
      const selected = activeCosmetics.sound === s.id;
      const locked = !s.free && !isSupporter;
      const tag = selected ? (locked ? 'Previewing' : 'Active') : (s.free ? 'Free' : (isSupporter ? 'Owned' : '🔒 Preview'));
      return '<button class="shop-item' + (selected ? ' selected' : '') + (locked ? ' locked' : '') +
        '" onclick="selectShopItem(\'sound\',\'' + s.id + '\')">' +
        '<div class="shop-item-name">' + escapeHtml(s.name) + '</div>' +
        '<div class="shop-item-meta">' + escapeHtml(s.desc) + '</div>' +
        '<div class="shop-item-tag">' + tag + '</div></button>';
    }).join('');
  }

  const previewEl = document.getElementById('shop-flair-preview');
  const colorsEl = document.getElementById('shop-colors-row');
  const chosenHex = getFlairColorHex(activeCosmetics.color);
  const previewName = escapeHtml(myUsername || 'YourName');
  if (previewEl) {
    previewEl.innerHTML =
      '<span style="color:' + chosenHex + '"><span class="supporter-badge">✦</span>' + previewName + '</span>' +
      '<span style="font-size:0.54rem;color:var(--muted)">' + (isSupporter ? 'LIVE ON LEADERBOARD' : 'PREVIEW') + '</span>';
  }
  if (colorsEl) {
    colorsEl.innerHTML = FLAIR_COLORS.map(c => {
      const selected = activeCosmetics.color === c.id;
      const locked = !c.free && !isSupporter;
      return '<button class="shop-color-dot' + (selected ? ' selected' : '') +
        '" style="background:' + c.hex + '" title="' + escapeHtml(c.name + (locked ? ' (Supporter)' : '')) +
        '" onclick="selectShopItem(\'color\',\'' + c.id + '\')"></button>';
    }).join('');
  }
}

// ─── Sound Effects ────────────────────────────────────────────────────────────
const MOVE_SOUND_SRC = 'data:audio/wav;base64,UklGRl4AAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YToAAAAAAAAAAAEBAQICAgMDAwQEBAUFBQYGBgcHCAgJCQoKCwsMDA0NDg4PDxAQERESExMUFBQVFhYXFxcYGBkZGhoaGxsbHBwdHR0eHh8fICAgISEhIiIjIyQkJSUmJicoKCkpKioqKyssLC0tLi4vLzAwMDAwLz8/Pz8=';
const SOUND_MUTED_KEY = 'ttt2_sound_muted';
const MUSIC_MUTED_KEY = 'ttt2_music_muted';
let moveSound = null;
let moveSoundCtx = null;
let moveSoundPrimed = false;
let isSoundMuted = localStorage.getItem(SOUND_MUTED_KEY) === '1';
let isMusicMuted = false;
let musicCtx = null;
let musicScheduler = null;
let musicMode = null; // 'soft' | 'thrill' | null
let desiredMusicMode = null; // queued mode while audio context is locked
let musicStep = 0;

function updateSoundButtons() {
  ['lobby-sound-toggle', 'game-sound-toggle'].forEach(id => {
    const btn = document.getElementById(id);
    if (!btn) return;
    btn.textContent = isSoundMuted ? 'sfx off' : 'sfx on';
    btn.classList.toggle('muted', isSoundMuted);
    btn.setAttribute('aria-pressed', isSoundMuted ? 'true' : 'false');
    btn.title = isSoundMuted ? 'Unmute SFX' : 'Mute SFX';
  });
}

function setSoundMuted(muted) {
  isSoundMuted = muted;
  localStorage.setItem(SOUND_MUTED_KEY, muted ? '1' : '0');
  updateSoundButtons();
}

function toggleSound() {
  setSoundMuted(!isSoundMuted);
}

function updateMusicButton() {
  const btn = document.getElementById('lobby-music-toggle');
  if (!btn) return;
  btn.textContent = isMusicMuted ? 'music off' : 'music on';
  btn.classList.toggle('muted', isMusicMuted);
  btn.setAttribute('aria-pressed', isMusicMuted ? 'true' : 'false');
  btn.title = isMusicMuted ? 'Unmute music' : 'Mute music';
}

function ensureMusicContext() {
  if (!musicCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    musicCtx = new Ctx();
  }
  return musicCtx;
}

async function unlockMusicPlayback() {
  const ctx = ensureMusicContext();
  if (!ctx) return false;
  if (ctx.state === 'suspended') {
    try { await ctx.resume(); } catch (_) { }
  }
  return ctx.state === 'running';
}

function playMusicNote(freq, duration, volume, type = 'sine') {
  const ctx = ensureMusicContext();
  if (!ctx || !freq || freq <= 0) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const now = ctx.currentTime;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

function runSoftMusicStep() {
  const melody = [261.63, 329.63, 392.0, 329.63, 293.66, 349.23, 440.0, 349.23];
  const bass = [130.81, 146.83, 164.81, 146.83];
  const m = melody[musicStep % melody.length];
  const b = bass[musicStep % bass.length];
  playMusicNote(m, 0.52, 0.028, 'triangle');
  if (musicStep % 2 === 0) playMusicNote(b, 0.62, 0.018, 'sine');
  musicStep++;
}

function runThrillMusicStep() {
  const melody = [392.0, 466.16, 523.25, 587.33, 523.25, 466.16, 440.0, 523.25];
  const pulse = [196.0, 220.0, 246.94, 220.0];
  const m = melody[musicStep % melody.length];
  const p = pulse[musicStep % pulse.length];
  playMusicNote(m, 0.24, 0.035, 'sawtooth');
  playMusicNote(p, 0.18, 0.015, 'square');
  musicStep++;
}

function stopBackgroundMusic() {
  if (musicScheduler) {
    clearInterval(musicScheduler);
    musicScheduler = null;
  }
  musicMode = null;
  musicStep = 0;
}

function startBackgroundMusic(mode) {
  if (isMusicMuted) return;
  const ctx = ensureMusicContext();
  if (!ctx || ctx.state !== 'running') return;
  if (musicMode === mode && musicScheduler) return;
  stopBackgroundMusic();
  musicMode = mode;
  musicStep = 0;
  if (mode === 'soft') {
    runSoftMusicStep();
    musicScheduler = setInterval(runSoftMusicStep, 560);
  } else if (mode === 'thrill') {
    runThrillMusicStep();
    musicScheduler = setInterval(runThrillMusicStep, 260);
  }
}

async function tryStartMusic() {
  if (isMusicMuted || !desiredMusicMode) {
    stopBackgroundMusic();
    return;
  }
  const ctx = ensureMusicContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    try { await ctx.resume(); } catch (_) { }
  }
  if (ctx.state !== 'running') return;
  startBackgroundMusic(desiredMusicMode);
}

function updateBackgroundMusic() {
  const lobbyScreen = document.getElementById('lobby-screen');
  const gameScreen = document.getElementById('game-screen');
  const searching = document.getElementById('lobby-searching');
  const lobbyVisible = lobbyScreen && !lobbyScreen.classList.contains('hidden');
  const gameVisible = gameScreen && !gameScreen.classList.contains('hidden');
  if (!lobbyVisible || gameVisible) {
    desiredMusicMode = null;
    stopBackgroundMusic();
    return;
  }
  const isSearching = searching && !searching.classList.contains('hidden');
  desiredMusicMode = isSearching ? 'thrill' : 'soft';
  tryStartMusic();
}

function setMusicMuted(muted) {
  isMusicMuted = muted;
  localStorage.setItem(MUSIC_MUTED_KEY, muted ? '1' : '0');
  updateMusicButton();
  if (isMusicMuted) {
    stopBackgroundMusic();
  }
  updateBackgroundMusic();
}

async function toggleMusic() {
  if (isMusicMuted) {
    const unlocked = await unlockMusicPlayback();
    setMusicMuted(false);
    if (unlocked) tryStartMusic();
  } else {
    setMusicMuted(true);
  }
}

// Music always defaults to ON on fresh page load.
localStorage.setItem(MUSIC_MUTED_KEY, '0');

function ensureMoveSound() {
  if (!moveSound) {
    moveSound = new Audio(MOVE_SOUND_SRC);
    moveSound.preload = 'auto';
    moveSound.volume = 0.25;
    moveSound.load();
  }
  return moveSound;
}

function primeMoveSoundEngine() {
  if (moveSoundPrimed) return;
  moveSoundPrimed = true;
  try {
    const audio = ensureMoveSound();
    const prevMuted = audio.muted;
    audio.muted = true;
    audio.currentTime = 0;
    const warmupPlay = audio.play();
    if (warmupPlay && typeof warmupPlay.then === 'function') {
      warmupPlay
        .then(() => {
          audio.pause();
          audio.currentTime = 0;
          audio.muted = prevMuted;
        })
        .catch(() => { audio.muted = prevMuted; });
    } else {
      audio.pause();
      audio.currentTime = 0;
      audio.muted = prevMuted;
    }
  } catch (_) { }
}

function setupAudioWarmup() {
  let sfxWarmed = false;
  let musicWarmed = false;

  const warmup = async () => {
    if (!sfxWarmed) {
      sfxWarmed = true;
      primeMoveSoundEngine();
      if (moveSoundCtx && moveSoundCtx.state === 'suspended') {
        moveSoundCtx.resume().catch(() => { });
      }
    }
    if (!musicWarmed && !isMusicMuted) {
      const unlocked = await unlockMusicPlayback();
      if (unlocked) {
        await tryStartMusic();
        musicWarmed = true;
      }
    }
  };

  ['pointerdown', 'touchstart', 'click', 'keydown'].forEach(evt => {
    document.addEventListener(evt, warmup, { capture: true, passive: true });
  });

  // Desktop browsers that allow autoplay can start immediately.
  window.addEventListener('load', () => { tryStartMusic(); });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) tryStartMusic();
  });
}

function playSoundPackTone(packId, forceSample = false) {
  if (!forceSample && isSoundMuted) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!moveSoundCtx) moveSoundCtx = new Ctx();
    if (moveSoundCtx.state === 'suspended') {
      moveSoundCtx.resume().catch(() => { });
    }
    const osc = moveSoundCtx.createOscillator();
    const gain = moveSoundCtx.createGain();
    const now = moveSoundCtx.currentTime;

    if (packId === 'chiptune') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.setValueAtTime(780, now + 0.03);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.055, now + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    } else if (packId === 'zen') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(392, now);
      osc.frequency.exponentialRampToValueAtTime(294, now + 0.14);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.11, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    } else if (packId === 'synth') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(920, now + 0.08);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.05, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.06);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.08, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    }
    osc.connect(gain);
    gain.connect(moveSoundCtx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  } catch (_) { }
}

function playSoundPackSample(packId) {
  playSoundPackTone(packId, true);
}

function playMoveSoundFallback() {
  playSoundPackTone(activeCosmetics.sound || 'classic', false);
}

function playMoveSound() {
  if (isSoundMuted) return;
  if (activeCosmetics.sound && activeCosmetics.sound !== 'classic') {
    playSoundPackTone(activeCosmetics.sound, false);
    return;
  }
  try {
    const audio = ensureMoveSound();
    audio.muted = false;
    primeMoveSoundEngine();
    audio.currentTime = 0;
    const playback = audio.play();
    if (playback && typeof playback.catch === 'function') {
      playback.catch(() => playMoveSoundFallback());
    }
  } catch (_) {
    playMoveSoundFallback();
  }
}

// ─── ELO / Rating ────────────────────────────────────────────────────────────
const STARTING_RATING = 1200;
const ELO_K = 32;
const DRAW_DIFF_THRESH = 200;

function calcEloDelta(myRating, oppRating, outcome) {
  const expected = 1 / (1 + Math.pow(10, (oppRating - myRating) / 400));
  return Math.round(ELO_K * (outcome - expected));
}
function getOutcome(winner, player) {
  if (winner === 'D') return 0.5;
  return winner === player ? 1 : 0;
}

// ─── Mode ─────────────────────────────────────────────────────────────────────
// 'online' = Firebase multiplayer   'local' = pass-and-play
let gameMode = null;
let isRanked = false;

// ─── Online Session ───────────────────────────────────────────────────────────
let myPlayer = null;
let roomId = null;
let roomRef = null;
let myQueueRef = null;
let gameListener = null;
let scoresListener = null;
let playersListener = null;
let readyListener = null;
let hasReceivedInitialGameState = false;
let lastSyncedMoveCount = 0;
const mySessionId = Math.random().toString(36).slice(2);

// ─── Username ────────────────────────────────────────────────────────────────
let myUsername = localStorage.getItem('ttt2_username') || '';
// names[player] e.g. names['X'] = 'Alice'
let names = { X: '—', O: '—' };
let myName = '';
let oppName = '';

// ─── Guest Mode ──────────────────────────────────────────────────────────────
let isGuest = false;
// Temporary in-memory stats for guests (cleared on session end)
let guestStats = { wins: 0, losses: 0, draws: 0, rating: STARTING_RATING };

function generateGuestName() {
  const adj = ['Swift', 'Bold', 'Quiet', 'Brave', 'Sharp', 'Sly', 'Wild', 'Cool'];
  const noun = ['Fox', 'Bear', 'Wolf', 'Hawk', 'Lion', 'Tiger', 'Panda', 'Eagle'];
  const num = Math.floor(Math.random() * 900) + 100;
  return adj[Math.floor(Math.random() * adj.length)] + noun[Math.floor(Math.random() * noun.length)] + num;
}

function playAsGuest() {
  isGuest = true;
  // Keep same guest name for this tab session (survives tab switches but not closes)
  myUsername = sessionStorage.getItem('ttt2_guest_name') || generateGuestName();
  sessionStorage.setItem('ttt2_guest_name', myUsername);
  // Keep stats from this session if returning to lobby
  const savedStats = sessionStorage.getItem('ttt2_guest_stats');
  guestStats = savedStats ? JSON.parse(savedStats) : { wins: 0, losses: 0, draws: 0, rating: STARTING_RATING };
  showLobbyMain(myUsername);
  document.getElementById('lobby-guest-upgrade').classList.remove('hidden');
}

function upgradeGuest() {
  // Show username entry pre-filled, then password setup
  document.getElementById('lobby-guest-upgrade').classList.add('hidden');
  document.getElementById('lobby-main').classList.add('hidden');
  document.getElementById('lobby-username').classList.remove('hidden');
  document.getElementById('username-input').value = '';
  document.getElementById('username-input').focus();
  document.getElementById('username-error').textContent = '';
  // After account creation, transfer guest stats
  pendingGuestUpgrade = true;
}

let pendingGuestUpgrade = false;
let pendingLegacyUpgrade = false;
let lobbyInitialized = false;

// ─── Auth helpers ────────────────────────────────────────────────────────────
let myPlayerId = null;
const auth = firebase.auth();
auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL).catch(err => {
  console.warn('Auth persistence failed', err);
});

auth.onAuthStateChanged(user => {
  if (user) {
    myPlayerId = user.uid;
    if (!lobbyInitialized && typeof initLobby === 'function') initLobby();
  } else {
    auth.signInAnonymously().catch(err => {
      console.error('Anonymous sign-in failed', err);
    });
  }
});

const AUTH_EMAIL_DOMAIN = 'tictactoetwo-0501.firebaseapp.com';
const AUTH_PASSWORD_PREFIX = 'ttt2:';
const USERNAME_KEY_RE = /^[a-z0-9_]{2,16}$/;

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeDisplayName(name) {
  return String(name || '').trim();
}

function nameKey(name) {
  return normalizeDisplayName(name).toLowerCase().replace(/[^a-z0-9_]/g, '_');
}

function generateLoginId() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

function loginIdToEmail(loginId) {
  return `${loginId}@${AUTH_EMAIL_DOMAIN}`;
}

function formatAuthPassword(password) {
  return AUTH_PASSWORD_PREFIX + password;
}

// Used ONLY for one-time server-verified claim of legacy accounts (never stored for new accounts)
async function hashLegacyPassword(password) {
  const salted = 'ttt2_s4lt_x9q::' + password + '::ttt2_end';
  const encoded = new TextEncoder().encode(salted);
  const buf = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

function setPasswordPromptMode(isLegacyUpgrade) {
  const panel = document.getElementById('lobby-set-password');
  if (!panel) return;
  const label = panel.querySelector('.mode-label');
  const hint = panel.querySelector('.lobby-hint-small');
  const btn = panel.querySelector('.lobby-btn.primary');
  if (isLegacyUpgrade) {
    if (label) label.textContent = 'Security upgrade: set a password';
    if (hint) hint.textContent = 'Your existing rating and stats will be preserved (min 6 characters)';
    if (btn) btn.textContent = 'Save Password →';
  } else {
    if (label) label.textContent = 'Choose a password';
    if (hint) hint.textContent = "You'll need this to log in from other devices (min 6 characters)";
    if (btn) btn.textContent = 'Create Account →';
  }
}

function getAuthErrorMessage(err, context) {
  const code = err && err.code;
  if (code === 'auth/email-already-in-use') {
    return 'That username is already taken. Try logging in or pick another.';
  }
  if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
    return 'Incorrect password. Try again.';
  }
  if (code === 'auth/user-not-found') {
    return 'Could not find login credentials for this account. Pick a new username or play as guest.';
  }
  if (code === 'auth/weak-password') {
    return 'Password must be at least 6 characters.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Email/Password sign-in is not enabled in Firebase Authentication yet.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error. Please try again.';
  }
  return context === 'login'
    ? 'Unable to log in right now. Please try again.'
    : 'Unable to create account right now. Please try again.';
}

// Reads only the public per-field paths allowed by database.rules.json (never downloads passwordHash)
async function readUsernameRecord(name) {
  const key = nameKey(name);
  if (!USERNAME_KEY_RE.test(key)) {
    return { exists: false, value: null, source: 'firebase' };
  }
  const [playerIdSnap, displaySnap, loginIdSnap] = await Promise.all([
    readDbValueWithTimeout('usernames/' + key + '/playerId'),
    readDbValueWithTimeout('usernames/' + key + '/display'),
    readDbValueWithTimeout('usernames/' + key + '/loginId')
  ]);
  const playerId = playerIdSnap.exists() ? playerIdSnap.val() : null;
  const display = displaySnap.exists() ? displaySnap.val() : null;
  const loginId = loginIdSnap.exists() ? loginIdSnap.val() : null;
  if (playerId !== null || display !== null || loginId !== null) {
    return { exists: true, value: { playerId, display, loginId }, source: 'firebase' };
  }
  return { exists: false, value: null, source: 'firebase' };
}

// Pending state across the two-step auth flow
let pendingUsername = '';
let pendingLegacyOwnerId = null;
let pendingLegacyDisplay = '';
let pendingLoginId = null;

async function ensureAuthReady(timeoutMs = 8000) {
  if (myPlayerId) return myPlayerId;
  if (auth.currentUser && auth.currentUser.uid) {
    myPlayerId = auth.currentUser.uid;
    return myPlayerId;
  }

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('Authentication timed out'));
    }, timeoutMs);

    const finish = (uid) => {
      clearTimeout(timer);
      if (uid) {
        myPlayerId = uid;
        resolve(uid);
      } else {
        reject(new Error('No authenticated user available'));
      }
    };

    auth.onAuthStateChanged(user => {
      if (user && user.uid) {
        finish(user.uid);
        return;
      }
      auth.signInAnonymously().then(result => {
        finish(result?.user?.uid || null);
      }).catch(err => {
        finish(null);
        console.error('Anonymous sign-in failed', err);
      });
    }, err => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

async function readDbValueWithTimeout(path, timeoutMs = 8000) {
  const ref = db.ref(path);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Database request timed out')), timeoutMs);
    ref.once('value')
      .then(snapshot => {
        clearTimeout(timer);
        resolve(snapshot);
      })
      .catch(err => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

// ── Step 1: check if username exists ─────────────────────────────────────────
async function checkUsername() {
  const val = document.getElementById('username-input').value.trim();
  const errEl = document.getElementById('username-error');
  errEl.textContent = '';

  if (!val) { errEl.textContent = 'Please enter a username.'; return; }
  if (val.length < 2) { errEl.textContent = 'At least 2 characters please.'; return; }
  const key = nameKey(val);
  if (!USERNAME_KEY_RE.test(key) || !/[a-z0-9]/.test(key)) {
    errEl.textContent = 'Use 2–16 letters, numbers, or underscores.';
    return;
  }

  errEl.textContent = 'Checking...';
  const btn = document.querySelector('#lobby-username .lobby-btn.primary');
  btn.disabled = true;

  pendingUsername = normalizeDisplayName(val);
  pendingLegacyUpgrade = false;
  pendingLegacyOwnerId = null;
  pendingLegacyDisplay = '';
  pendingLoginId = null;

  try {
    await ensureAuthReady();
    const record = await readUsernameRecord(pendingUsername);
    btn.disabled = false;
    errEl.textContent = '';

    if (!record.exists) {
      // Brand new username — ask them to set a password
      setPasswordPromptMode(false);
      document.getElementById('auth-name-chip').textContent = pendingUsername;
      document.getElementById('set-password-input').value = '';
      document.getElementById('set-password-confirm').value = '';
      document.getElementById('set-password-error').textContent = '';
      document.getElementById('lobby-username').classList.add('hidden');
      document.getElementById('lobby-set-password').classList.remove('hidden');
      document.getElementById('set-password-input').focus();

    } else if (record.value.playerId === myPlayerId) {
      if (record.value.loginId && auth.currentUser && !auth.currentUser.isAnonymous) {
        // Already secured with Firebase Auth — auto-login
        await finishLogin(record.value.display || pendingUsername);
      } else {
        // Legacy same-device account (no loginId yet) — upgrade to Firebase Email/Password
        pendingLegacyUpgrade = true;
        pendingLegacyDisplay = record.value.display || pendingUsername;
        setPasswordPromptMode(true);
        document.getElementById('auth-name-chip').textContent = pendingLegacyDisplay;
        document.getElementById('set-password-input').value = '';
        document.getElementById('set-password-confirm').value = '';
        document.getElementById('set-password-error').textContent = '';
        document.getElementById('lobby-username').classList.add('hidden');
        document.getElementById('lobby-set-password').classList.remove('hidden');
        document.getElementById('set-password-input').focus();
      }

    } else {
      // Taken by someone else — offer login (Firebase Auth if loginId exists, legacy claim otherwise)
      pendingLegacyOwnerId = record.value.loginId ? null : record.value.playerId;
      pendingLegacyDisplay = record.value.display || pendingUsername;
      pendingLoginId = record.value.loginId || null;
      document.getElementById('auth-login-chip').textContent = pendingLegacyDisplay;
      document.getElementById('login-password-input').value = '';
      document.getElementById('login-error').textContent = '';
      document.getElementById('lobby-username').classList.add('hidden');
      document.getElementById('lobby-login-password').classList.remove('hidden');
      document.getElementById('login-password-input').focus();
    }
  } catch (err) {
    btn.disabled = false;
    errEl.textContent = 'Unable to reach the server. Please try again.';
    console.error('Username lookup failed', err);
  }
}

// ── Step 2a: new user (or legacy user upgrading) sets a password ─────────────
async function submitSetPassword() {
  const pw1 = document.getElementById('set-password-input').value;
  const pw2 = document.getElementById('set-password-confirm').value;
  const errEl = document.getElementById('set-password-error');
  errEl.textContent = '';

  if (!pw1) { errEl.textContent = 'Please choose a password.'; return; }
  if (pw1.length < 6) { errEl.textContent = 'Password must be at least 6 characters.'; return; }
  if (pw1 !== pw2) { errEl.textContent = 'Passwords do not match.'; return; }

  const btn = document.querySelector('#lobby-set-password .lobby-btn.primary');
  btn.disabled = true;
  errEl.textContent = pendingLegacyUpgrade ? 'Securing account...' : 'Creating account...';

  pendingUsername = normalizeDisplayName(pendingUsername);
  const key = nameKey(pendingUsername);
  const loginId = generateLoginId();
  const email = loginIdToEmail(loginId);
  const authPassword = formatAuthPassword(pw1);
  const ref = db.ref('usernames/' + key);
  let createdNewUser = null;

  try {
    await ensureAuthReady();

    // Re-check availability right before creating/linking Firebase Auth credentials
    const existing = await readUsernameRecord(pendingUsername);
    if (!pendingLegacyUpgrade && existing.exists) {
      btn.disabled = false;
      errEl.textContent = 'That username was just taken. Try another.';
      setTimeout(backToUsername, 1500);
      return;
    }
    if (pendingLegacyUpgrade && existing.exists && existing.value.playerId !== myPlayerId) {
      btn.disabled = false;
      errEl.textContent = 'This username is linked to another account.';
      setTimeout(backToUsername, 1500);
      return;
    }

    const displayToSave = (pendingLegacyUpgrade && (pendingLegacyDisplay || (existing.exists && existing.value.display)))
      ? normalizeDisplayName(pendingLegacyDisplay || existing.value.display)
      : pendingUsername;

    const currentUser = auth.currentUser;
    if (currentUser && currentUser.isAnonymous) {
      const credential = firebase.auth.EmailAuthProvider.credential(email, authPassword);
      const linked = await currentUser.linkWithCredential(credential);
      myPlayerId = linked.user.uid;
      await linked.user.getIdToken(true);
    } else {
      const created = await auth.createUserWithEmailAndPassword(email, authPassword);
      createdNewUser = created.user;
      myPlayerId = created.user.uid;
    }

    // Store raw 32-char hex loginId (no @domain); writing without passwordHash/claim removes legacy hash on upgrade
    const accountData = { playerId: myPlayerId, display: displayToSave, loginId };
    try {
      await ref.set(accountData);
    } catch (writeErr) {
      if (createdNewUser) {
        await createdNewUser.delete().catch(() => { });
      }
      if (writeErr && String(writeErr.code || '').toLowerCase().includes('permission')) {
        btn.disabled = false;
        errEl.textContent = 'That username was just taken. Try another.';
        setTimeout(backToUsername, 1500);
        return;
      }
      throw writeErr;
    }

    pendingLegacyUpgrade = false;
    pendingLegacyOwnerId = null;
    pendingLegacyDisplay = '';
    pendingLoginId = null;
    setPasswordPromptMode(false);
    btn.disabled = false;
    await finishLogin(displayToSave);
  } catch (err) {
    btn.disabled = false;
    errEl.textContent = getAuthErrorMessage(err, 'signup');
    console.error('Firebase account creation failed', err);
  }
}

// ── Step 2b: existing user logs in with password ──────────────────────────────
async function submitLogin() {
  const pw = document.getElementById('login-password-input').value;
  const errEl = document.getElementById('login-error');
  errEl.textContent = '';

  if (!pw) { errEl.textContent = 'Please enter your password.'; return; }

  const btn = document.querySelector('#lobby-login-password .lobby-btn.primary');
  btn.disabled = true;
  errEl.textContent = 'Checking...';

  const key = nameKey(pendingUsername);

  try {
    await ensureAuthReady();
    const record = await readUsernameRecord(pendingUsername);

    if (!record.exists) {
      btn.disabled = false;
      errEl.textContent = '';
      await checkUsername();
      return;
    }

    const canonicalName = normalizeDisplayName(record.value.display || pendingLegacyDisplay || pendingUsername);
    const loginId = record.value.loginId || pendingLoginId;

    // Legacy account (no loginId yet): verify old password server-side via the RTDB claim rule
    if (!loginId) {
      const oldHash = await hashLegacyPassword(pw);
      const previousPlayerId = record.value.playerId || pendingLegacyOwnerId;

      try {
        await db.ref('usernames/' + key).set({
          playerId: myPlayerId,
          display: canonicalName,
          passwordHash: oldHash,
          claim: oldHash + ':' + myPlayerId
        });
      } catch (claimErr) {
        btn.disabled = false;
        errEl.textContent = 'Incorrect password. Try again.';
        console.warn('Legacy account claim rejected', claimErr);
        return;
      }

      // Claim succeeded — preserve old rating/stats, then prompt user to set a Firebase Auth password
      if (previousPlayerId && previousPlayerId !== myPlayerId) {
        await transferProfileToCurrentUser(previousPlayerId, myPlayerId, canonicalName);
      }

      pendingLegacyUpgrade = true;
      pendingLegacyDisplay = canonicalName;
      pendingLegacyOwnerId = null;
      pendingLoginId = null;
      btn.disabled = false;
      errEl.textContent = '';
      setPasswordPromptMode(true);
      document.getElementById('auth-name-chip').textContent = canonicalName;
      document.getElementById('set-password-input').value = '';
      document.getElementById('set-password-confirm').value = '';
      document.getElementById('set-password-error').textContent = '';
      document.getElementById('lobby-login-password').classList.add('hidden');
      document.getElementById('lobby-set-password').classList.remove('hidden');
      document.getElementById('set-password-input').focus();
      return;
    }

    // Modern Firebase Auth account: verify password on Google's servers
    const email = loginIdToEmail(loginId);
    const cred = await auth.signInWithEmailAndPassword(email, formatAuthPassword(pw));
    myPlayerId = cred.user.uid;

    btn.disabled = false;
    await finishLogin(canonicalName);
  } catch (err) {
    btn.disabled = false;
    errEl.textContent = getAuthErrorMessage(err, 'login');
    console.error('Login failed', err);
  }
}

// ── Finish: save locally, release old username, go to lobby ──────────────────
async function finishLogin(name) {
  const safeName = normalizeDisplayName(name);

  // Release old username if different (and it was owned by the same signed-in UID)
  if (myUsername && myUsername !== safeName && !isGuest) {
    const oldKey = nameKey(myUsername);
    if (USERNAME_KEY_RE.test(oldKey)) {
      try {
        const oldSnap = await db.ref('usernames/' + oldKey + '/playerId').once('value');
        if (oldSnap.exists() && oldSnap.val() === myPlayerId) {
          await db.ref('usernames/' + oldKey).remove();
        }
      } catch (err) {
        console.warn('Could not remove old username from Firebase', err);
      }
    }
  }

  // If upgrading from guest, write guest stats to the profile
  if (isGuest && pendingGuestUpgrade && guestStats.wins + guestStats.losses + guestStats.draws > 0) {
    const existing = await loadProfile(myPlayerId);
    await db.ref('players/' + myPlayerId).update({
      rating: guestStats.rating,
      wins: (existing.wins || 0) + guestStats.wins,
      losses: (existing.losses || 0) + guestStats.losses,
      draws: (existing.draws || 0) + guestStats.draws,
      username: safeName
    });
  }

  isGuest = false;
  pendingGuestUpgrade = false;
  pendingLegacyUpgrade = false;
  myUsername = safeName;
  localStorage.setItem('ttt2_username', safeName);
  document.getElementById('lobby-guest-upgrade').classList.add('hidden');

  showLobbyMain(safeName);
}

function backToUsername() {
  ['lobby-set-password', 'lobby-login-password'].forEach(id =>
    document.getElementById(id).classList.add('hidden'));
  document.getElementById('lobby-username').classList.remove('hidden');
  document.getElementById('username-error').textContent = '';
  setPasswordPromptMode(false);
  pendingUsername = '';
  pendingGuestUpgrade = false; // don't transfer stats if user backed out
  pendingLegacyUpgrade = false;
  pendingLegacyOwnerId = null;
  pendingLegacyDisplay = '';
  pendingLoginId = null;
}

async function showLobbyMain(name) {
  ['lobby-username', 'lobby-set-password', 'lobby-login-password',
    'lobby-searching', 'lobby-waiting'].forEach(id =>
      document.getElementById(id).classList.add('hidden'));
  document.getElementById('lobby-main').classList.remove('hidden');
  ['cpu-picker', 'private-picker'].forEach(id => { const el = document.getElementById(id); if (el) el.classList.add('hidden'); });
  updateBackgroundMusic();

  // Load rating and display alongside username
  await refreshSupporterStatus();
  const el = document.getElementById('username-display');
  const safeName = escapeHtml(name);
  const badgeHtml = isSupporter ? '<span class="supporter-badge" title="Supporter">✦</span>' : '';
  const nameHtml = isSupporter
    ? '<span style="color:' + getFlairColorHex(ownedCosmetics.color) + '">' + badgeHtml + safeName + '</span>'
    : safeName;
  if (isGuest) {
    const gRating = guestStats.rating || STARTING_RATING;
    el.innerHTML = '👤 ' + safeName + ' <span class="lobby-rating-badge guest-badge">' + gRating + ' pts (guest)</span>';
  } else {
    // If we have a fresh cached rating from a just-played game, use it immediately.
    // Otherwise read from Firebase (initial load, or after a refresh).
    const cachedRating = (myGameRating && myGameRating !== STARTING_RATING) ? myGameRating : null;
    if (cachedRating) {
      el.innerHTML = nameHtml + ' <span class="lobby-rating-badge">' + cachedRating + ' pts</span>';
      // Also do a Firebase read in background to stay in sync
      loadProfile(myPlayerId).then(p => {
        const r = p.rating || STARTING_RATING;
        el.innerHTML = nameHtml + ' <span class="lobby-rating-badge">' + r + ' pts</span>';
      });
    } else {
      const profile = await loadProfile(myPlayerId);
      const rating = profile.rating || STARTING_RATING;
      el.innerHTML = nameHtml + ' <span class="lobby-rating-badge">' + rating + ' pts</span>';
    }
  }
}

function changeUsername() {
  document.getElementById('lobby-main').classList.add('hidden');
  document.getElementById('lobby-username').classList.remove('hidden');
  document.getElementById('username-input').value = myUsername;
  document.getElementById('username-error').textContent = '';
  pendingUsername = '';
  pendingLegacyUpgrade = false;
  pendingLegacyOwnerId = null;
  pendingLegacyDisplay = '';
  pendingLoginId = null;
}

async function initLobby() {
  if (lobbyInitialized) return;
  lobbyInitialized = true;
  localStorage.removeItem('ttt2_local_accounts'); // Clean up old legacy local accounts
  if (myUsername) {
    try {
      const record = await readUsernameRecord(myUsername);
      if (record.exists && record.value.playerId === myPlayerId) {
        isGuest = false;
        if (record.value.loginId && auth.currentUser && !auth.currentUser.isAnonymous) {
          showLobbyMain(record.value.display || myUsername);
        } else {
          // Legacy same-device account (no loginId yet) — prompt user to set a Firebase Auth password
          pendingUsername = normalizeDisplayName(record.value.display || myUsername);
          pendingLegacyUpgrade = true;
          pendingLegacyDisplay = pendingUsername;
          setPasswordPromptMode(true);
          document.getElementById('auth-name-chip').textContent = pendingUsername;
          document.getElementById('set-password-input').value = '';
          document.getElementById('set-password-confirm').value = '';
          document.getElementById('set-password-error').textContent = '';
          document.getElementById('lobby-username').classList.add('hidden');
          document.getElementById('lobby-set-password').classList.remove('hidden');
          setTimeout(() => document.getElementById('set-password-input').focus(), 100);
        }
      } else {
        myUsername = '';
        localStorage.removeItem('ttt2_username');
        setTimeout(() => document.getElementById('username-input').focus(), 100);
      }
    } catch (err) {
      console.warn('Could not verify username in Firebase', err);
      // Keep username if firebase is unreachable so we don't log them out on offline mode
      showLobbyMain(myUsername);
    }
  } else {
    setTimeout(() => document.getElementById('username-input').focus(), 100);
  }
}

// ─── Player Profile & Rating ─────────────────────────────────────────────────
async function transferProfileToCurrentUser(oldPlayerId, newPlayerId, displayName) {
  if (!oldPlayerId || !newPlayerId || oldPlayerId === newPlayerId) return null;
  try {
    const [oldSnap, newSnap] = await Promise.all([
      db.ref('players/' + oldPlayerId).once('value'),
      db.ref('players/' + newPlayerId).once('value')
    ]);

    if (!oldSnap.exists()) return null;
    const oldProfile = oldSnap.val() || {};
    const newProfile = newSnap.exists() ? (newSnap.val() || {}) : {};
    const isDefaultNewProfile = !newProfile.rating && !newProfile.wins && !newProfile.losses && !newProfile.draws;

    if (!isDefaultNewProfile && newProfile.rating !== undefined && (newProfile.wins || newProfile.losses || newProfile.draws)) {
      return null;
    }

    const migrated = {
      rating: oldProfile.rating || STARTING_RATING,
      wins: oldProfile.wins || 0,
      losses: oldProfile.losses || 0,
      draws: oldProfile.draws || 0,
      username: normalizeDisplayName(displayName || oldProfile.username || '')
    };

    await db.ref('players/' + newPlayerId).set(migrated);
    // Note: Due to Firebase rules, we cannot delete the old profile node (auth.uid doesn't match oldPlayerId).
    // It becomes an orphaned profile. Our leaderboard query filters out orphaned profiles
    // by joining against the 'usernames' registry, so it won't appear.
    return migrated;
  } catch (err) {
    console.warn('Could not migrate profile to current player ID', err);
    return null;
  }
}

async function loadProfile(playerId) {
  if (isGuest) return { ...guestStats, username: myUsername };
  const ref = db.ref('players/' + playerId);
  try {
    const snap = await ref.once('value');
    if (snap.exists()) {
      const profile = snap.val() || {};
      return {
        rating: profile.rating || STARTING_RATING,
        wins: profile.wins || 0,
        losses: profile.losses || 0,
        draws: profile.draws || 0,
        username: normalizeDisplayName(myUsername || profile.username || profile.display || '')
      };
    }
  } catch (err) {
    console.warn('Could not load profile from Firebase, using fallback values', err);
  }

  const fresh = { rating: STARTING_RATING, wins: 0, losses: 0, draws: 0 };
  try {
    await ref.set(fresh);
  } catch (err) {
    console.warn('Could not create fallback profile in Firebase', err);
  }
  return fresh;
}

async function settleRating(roomData, winner) {
  if (!roomData || !roomData.ranked) return null;
  const hostId = roomData.hostId;
  const guestId = roomData.guestId;
  if (!hostId || !guestId || hostId === guestId) return null;

  const hostSeat = roomData.creatorPlayer || 'X';
  const guestSeat = hostSeat === 'X' ? 'O' : 'X';

  const hostIsGuest = roomData.hostPlayerIsGuest === true || (myPlayerId === hostId && isGuest);
  const guestIsGuest = roomData.guestPlayerIsGuest === true || (myPlayerId === guestId && isGuest);

  // Use the ratings stored in the room at game start — these are always correct
  // even when one player is a guest (guest never writes to Firebase, so loadProfile
  // would return a stale 1200 for them)
  const hostRatingStart = roomData.hostRating || STARTING_RATING;
  const guestRatingStart = roomData.guestRating || STARTING_RATING;

  // For win/loss/draw counts, fetch registered players' profiles (guests have in-memory stats)
  const hostProf = hostIsGuest ? { wins: 0, losses: 0, draws: 0 } : (await loadProfile(hostId));
  const guestProf = guestIsGuest ? { wins: 0, losses: 0, draws: 0 } : (await loadProfile(guestId));

  const hostOutcome = getOutcome(winner, hostSeat);
  const guestOutcome = getOutcome(winner, guestSeat);
  const ratingDiff = Math.abs(hostRatingStart - guestRatingStart);
  let hostDelta = calcEloDelta(hostRatingStart, guestRatingStart, hostOutcome);
  let guestDelta = calcEloDelta(guestRatingStart, hostRatingStart, guestOutcome);
  if (winner === 'D' && ratingDiff < DRAW_DIFF_THRESH) { hostDelta = 0; guestDelta = 0; }

  // Each client only updates its OWN rating because Firebase rules don't allow writing to opponent's profile.
  // Use a per-player settled flag to prevent double-writes on reconnect.
  const settledRef = roomRef.child('ratingSettled/' + myPlayerId);
  let didSettle = false;
  await settledRef.transaction(cur => {
    if (cur) return;
    didSettle = true;
    return true;
  });

  if (didSettle) {
    if (myPlayerId === hostId) {
      const hostProf = hostIsGuest ? { wins: 0, losses: 0, draws: 0 } : (await loadProfile(hostId));
      const hostUpdates = {
        rating: Math.max(0, hostRatingStart + hostDelta),
        wins: (hostProf.wins || 0) + (hostOutcome === 1 ? 1 : 0),
        losses: (hostProf.losses || 0) + (hostOutcome === 0 ? 1 : 0),
        draws: (hostProf.draws || 0) + (hostOutcome === 0.5 ? 1 : 0),
        username: roomData.usernameHost || ''
      };
      if (hostIsGuest) {
        guestStats = { ...hostUpdates };
        sessionStorage.setItem('ttt2_guest_stats', JSON.stringify(guestStats));
      } else {
        await db.ref('players/' + hostId).update(hostUpdates);
      }
    } else if (myPlayerId === guestId) {
      const guestProf = guestIsGuest ? { wins: 0, losses: 0, draws: 0 } : (await loadProfile(guestId));
      const guestUpdates = {
        rating: Math.max(0, guestRatingStart + guestDelta),
        wins: (guestProf.wins || 0) + (guestOutcome === 1 ? 1 : 0),
        losses: (guestProf.losses || 0) + (guestOutcome === 0 ? 1 : 0),
        draws: (guestProf.draws || 0) + (guestOutcome === 0.5 ? 1 : 0),
        username: roomData.usernameGuest || ''
      };
      if (guestIsGuest) {
        guestStats = { ...guestUpdates };
        sessionStorage.setItem('ttt2_guest_stats', JSON.stringify(guestStats));
      } else {
        await db.ref('players/' + guestId).update(guestUpdates);
      }
    }
  }

  // Both players return their own delta regardless of who wrote
  if (myPlayerId === hostId) return hostDelta;
  if (myPlayerId === guestId) return guestDelta;
  return null;
}

function showInstantDelta(winner) {
  if (!myPlayer || !isRanked) return;
  const outcome = winner === 'D' ? 0.5 : winner === myPlayer ? 1 : 0;
  const oppOutcome = 1 - outcome;
  const drawFlat = winner === 'D' && Math.abs(myGameRating - oppGameRating) < DRAW_DIFF_THRESH;
  const myDelta = drawFlat ? 0 : calcEloDelta(myGameRating, oppGameRating, outcome);
  const oppDelta = drawFlat ? 0 : calcEloDelta(oppGameRating, myGameRating, oppOutcome);
  showRatingDelta(myDelta);
  // Update both cached ratings so rematch ELO is calculated from correct post-game values
  myGameRating = Math.max(0, myGameRating + myDelta);
  oppGameRating = Math.max(0, oppGameRating + oppDelta);
  // Keep guestStats in sync with myGameRating
  if (isGuest) {
    guestStats.rating = myGameRating;
    sessionStorage.setItem('ttt2_guest_stats', JSON.stringify(guestStats));
  }
}

async function showRatingDelta(delta) {
  if (delta === null || delta === undefined) return;
  const el = document.getElementById('end-rating-delta');
  el.classList.remove('hidden', 'gain', 'loss', 'none');
  if (delta === 0) { el.textContent = 'Rating unchanged'; el.classList.add('none'); }
  else { el.textContent = (delta > 0 ? '+' : '') + delta + ' pts'; el.classList.add(delta > 0 ? 'gain' : 'loss'); }

  // Refresh lobby badge immediately using cached myGameRating (no Firebase read needed)
  refreshLobbyRating();
  if (myPlayer) {
    // myGameRating already updated by showInstantDelta before this is called
    const myCard = document.getElementById('pc-rating-' + myPlayer.toLowerCase());
    const oppCard = document.getElementById('pc-rating-' + (myPlayer === 'X' ? 'o' : 'x'));
    if (myCard) myCard.textContent = myGameRating + ' pts';
    if (oppCard) oppCard.textContent = oppGameRating + ' pts';
  }
}

async function refreshLobbyRating() {
  const el = document.getElementById('username-display');
  if (!el) return;
  if (isGuest) {
    // guestStats.rating is always current (updated by showInstantDelta)
    const gRating = guestStats.rating || STARTING_RATING;
    el.innerHTML = '👤 ' + escapeHtml(myUsername) + ' <span class="lobby-rating-badge guest-badge">' + gRating + ' pts (guest)</span>';
    return;
  }
  // myGameRating is updated synchronously by showInstantDelta — always current.
  // Use it directly rather than waiting for a Firebase read.
  const rating = myGameRating || STARTING_RATING;
  el.innerHTML = escapeHtml(myUsername) + ' <span class="lobby-rating-badge">' + rating + ' pts</span>';
}

// ─── Leaderboard ──────────────────────────────────────────────────────────────
function openLB() { document.getElementById('lb-modal').classList.remove('hidden'); fetchLeaderboard(); }
function closeLBBtn() { document.getElementById('lb-modal').classList.add('hidden'); }
function closeLB(e) { if (e.target === document.getElementById('lb-modal')) closeLBBtn(); }

async function fetchLeaderboard() {
  const listEl = document.getElementById('lb-list');
  listEl.innerHTML = '<div class="lb-loading">Loading...</div>';
  // Fetch players (+ optional supporters map; fails gracefully if rules not yet published)
  const [playersSnap, supportersSnap] = await Promise.all([
    db.ref('players').once('value'),
    db.ref('supporters').once('value').catch(() => null)
  ]);
  if (supportersSnap && supportersSnap.exists()) {
    supportersCache = supportersSnap.val() || {};
  }
  if (!playersSnap.exists()) { listEl.innerHTML = '<div class="lb-loading">No players yet.</div>'; return; }

  const candidates = [];
  playersSnap.forEach(child => {
    const val = child.val() || {};
    const pid = child.key;
    const uname = normalizeDisplayName(val.username || '');
    if (uname && (val.wins || val.losses || val.draws)) {
      candidates.push({ id: pid, ...val, username: uname });
    }
  });

  if (candidates.length === 0) { listEl.innerHTML = '<div class="lb-loading">No rated games played yet.</div>'; return; }

  // Verify active ownership via per-field reads (usernames/<key>/playerId and /display) to filter orphaned profiles
  const checks = await Promise.all(candidates.map(async p => {
    const key = nameKey(p.username);
    if (!USERNAME_KEY_RE.test(key)) return null;
    try {
      const [ownerSnap, displaySnap] = await Promise.all([
        db.ref('usernames/' + key + '/playerId').once('value'),
        db.ref('usernames/' + key + '/display').once('value')
      ]);
      if (ownerSnap.exists() && ownerSnap.val() === p.id) {
        return {
          ...p,
          displayName: displaySnap.exists() ? normalizeDisplayName(displaySnap.val()) : p.username,
          isMe: p.id === myPlayerId
        };
      }
    } catch (_) { }
    return null;
  }));

  const rows = checks.filter(Boolean);
  if (rows.length === 0) { listEl.innerHTML = '<div class="lb-loading">No rated games played yet.</div>'; return; }

  // Now simply sort without additive dedup (orphaned stale profiles are filtered out above)
  rows.sort((a, b) => (b.rating || 0) - (a.rating || 0));
  const top10 = rows.slice(0, 10);
  listEl.innerHTML = '';
  top10.forEach((p, i) => {
    const rank = i + 1;
    const isMe = p.isMe;
    const rankCls = rank === 1 ? 'top1' : rank === 2 ? 'top2' : rank === 3 ? 'top3' : '';
    const row = document.createElement('div');
    row.className = 'lb-row' + (isMe ? ' me' : '');
    const supporterRow = Boolean(supportersCache[p.id] && supportersCache[p.id].active === true);
    const flairColor = (supporterRow && p.flair && typeof p.flair.badgeColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(p.flair.badgeColor))
      ? p.flair.badgeColor
      : '';
    const namePrefix = (isMe ? '★ ' : '') + (supporterRow ? '<span class="supporter-badge" title="Supporter">✦</span>' : '');
    const nameStyle = flairColor ? ' style="color:' + flairColor + '"' : '';
    row.innerHTML =
      '<span class="lb-col-rank ' + rankCls + '">' + rank + '</span>' +
      '<span class="lb-col-name"' + nameStyle + '>' + namePrefix + escapeHtml(p.displayName || p.username || 'Unknown') + '</span>' +
      '<span class="lb-col-rating">' + (p.rating || STARTING_RATING) + '</span>' +
      '<span class="lb-col-record"><span class="w">' + (p.wins || 0) + 'W</span> ' +
      (p.draws || 0) + 'D <span class="l">' + (p.losses || 0) + 'L</span></span>';
    listEl.appendChild(row);
  });
}

// ─── Inactivity Timer ────────────────────────────────────────────────────────
// Both clients sync from the server-stored lastMoveAt timestamp so the
// countdown is identical on both devices regardless of network lag.
const INACTIVITY_LIMIT = 120; // seconds
let inactivityInterval = null;
let moveStartedAt = 0;   // ms — set from Firebase server timestamp

function startInactivityTimer(serverTimestamp) {
  clearInactivityTimer();
  if (gameMode !== 'online' || outerWinner) return;

  // Use the server timestamp if provided, otherwise fall back to now
  moveStartedAt = serverTimestamp || Date.now();

  const bar = document.getElementById('inactivity-bar');
  const fill = document.getElementById('inactivity-fill');
  const label = document.getElementById('inactivity-label');
  const cd = document.getElementById('inactivity-countdown');

  bar.classList.remove('hidden');

  inactivityInterval = setInterval(async () => {
    // Calculate remaining time from the authoritative server timestamp
    const elapsed = (Date.now() - moveStartedAt) / 1000;
    const secsLeft = Math.max(0, Math.round(INACTIVITY_LIMIT - elapsed));
    const pct = (secsLeft / INACTIVITY_LIMIT) * 100;

    fill.style.width = pct + '%';
    cd.textContent = secsLeft;

    const urgent = secsLeft <= 30;
    fill.classList.toggle('urgent', urgent);
    label.classList.toggle('urgent', urgent);

    if (secsLeft <= 0) {
      clearInactivityTimer();
      // Only the waiting player (opponent's turn) triggers the forfeit
      // to avoid both clients writing simultaneously
      if (currentPlayer !== myPlayer) {
        await roomRef.child('forfeit').set({ loser: currentPlayer, ts: Date.now() });
      }
    }
  }, 1000);
}

function clearInactivityTimer() {
  if (inactivityInterval) { clearInterval(inactivityInterval); inactivityInterval = null; }
  const bar = document.getElementById('inactivity-bar');
  if (bar) bar.classList.add('hidden');
}

// ─── Game State ───────────────────────────────────────────────────────────────
const WINS = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

let currentPlayer = 'X';
let lastMoveB = -1; // board index of last move
let lastMoveC = -1; // cell index of last move
let boards = Array.from({ length: 9 }, () => Array(9).fill(null));
let boardWinner = Array(9).fill(null);
let outerWinner = null;
let activeBoard = -1;
let ratingShown = false;
let myGameRating = STARTING_RATING;
let oppGameRating = STARTING_RATING;
let scores = { X: 0, O: 0 };
let moveCount = 0;

// ─── How To Play ──────────────────────────────────────────────────────────────
function openHTP() {
  document.getElementById('htp-modal').classList.remove('hidden');
}

function closeHTPBtn() {
  document.getElementById('htp-modal').classList.add('hidden');
}

function closeHTP(e) {
  // Close only if clicking the backdrop itself, not the modal box
  if (e.target === document.getElementById('htp-modal')) closeHTPBtn();
}

// ─── Pass & Play ──────────────────────────────────────────────────────────────
function startPassAndPlay() {
  gameMode = 'local';
  myPlayer = null;
  cpuDifficulty = null;
  cpuPlayer = null;
  cpuThinking = false;
  names = { X: 'Player X', O: 'Player O' };

  document.getElementById('outer-win-svg').innerHTML = '';
  scores = { X: 0, O: 0 };
  resetGameState();

  document.getElementById('lobby-screen').classList.add('hidden');
  document.getElementById('game-screen').classList.remove('hidden');
  updateBackgroundMusic();
  document.getElementById('game-subtitle-left').textContent = 'Pass & Play';
  document.getElementById('room-info-bar').classList.add('hidden');
  document.getElementById('pc-name-x').textContent = names.X;
  document.getElementById('pc-name-o').textContent = names.O;
  document.getElementById('pc-rating-x').textContent = '';
  document.getElementById('pc-rating-o').textContent = '';
  document.getElementById('score-x').textContent = '0';
  document.getElementById('score-o').textContent = '0';

  buildGrid();
  render();
}

// ─── CPU / AI ─────────────────────────────────────────────────────────────────
let cpuDifficulty = null;
let cpuPlayer = null;
let cpuThinking = false;

let pendingCpuSide = 'X'; // default player side

function openCpuPicker() {
  document.getElementById('cpu-picker').classList.remove('hidden');
  document.getElementById('private-picker').classList.add('hidden');
  // Default select X
  pendingCpuSide = 'X';
  document.querySelector('.cpu-side-btn.x-side').classList.add('selected');
  document.querySelector('.cpu-side-btn.o-side').classList.remove('selected');
}

function closeCpuPicker() {
  document.getElementById('cpu-picker').classList.add('hidden');
}

function setCpuSide(side) {
  pendingCpuSide = side;
  document.querySelector('.cpu-side-btn.x-side').classList.toggle('selected', side === 'X');
  document.querySelector('.cpu-side-btn.o-side').classList.toggle('selected', side === 'O');
}

function confirmCpuStart(difficulty) {
  closeCpuPicker();
  startVsCPU(difficulty, pendingCpuSide);
}

function openPrivatePicker() {
  document.getElementById('private-picker').classList.remove('hidden');
  document.getElementById('cpu-picker').classList.add('hidden');
  document.getElementById('join-input').focus();
}

function closePrivatePicker() {
  document.getElementById('private-picker').classList.add('hidden');
}

function startVsCPU(difficulty, playerSide) {
  cpuDifficulty = difficulty;
  myPlayer = playerSide || 'X';
  cpuPlayer = myPlayer === 'X' ? 'O' : 'X';
  gameMode = 'local';
  isRanked = false;
  names = { [myPlayer]: myUsername || 'You', [cpuPlayer]: 'CPU (' + difficulty + ')' };
  resetGameState();
  scores = { X: 0, O: 0 };
  document.getElementById('outer-win-svg').innerHTML = '';
  document.getElementById('lobby-screen').classList.add('hidden');
  document.getElementById('game-screen').classList.remove('hidden');
  updateBackgroundMusic();
  document.getElementById('game-subtitle-left').textContent = 'vs CPU';
  document.getElementById('room-info-bar').classList.add('hidden');
  document.getElementById('pc-name-x').textContent = names.X;
  document.getElementById('pc-name-o').textContent = names.O;
  document.getElementById('pc-rating-' + myPlayer.toLowerCase()).textContent = '';
  document.getElementById('pc-rating-' + cpuPlayer.toLowerCase()).textContent = difficulty.toUpperCase();
  document.getElementById('score-x').textContent = '0';
  document.getElementById('score-o').textContent = '0';
  buildGrid();
  render();
  // If player chose O, CPU is X and goes first
  if (cpuPlayer === currentPlayer) scheduleCpuMove();
}

function scheduleCpuMove() {
  if (!cpuDifficulty || currentPlayer !== cpuPlayer || outerWinner || cpuThinking) return;
  cpuThinking = true;
  const delay = cpuDifficulty === 'easy' ? 400 : cpuDifficulty === 'medium' ? 650 : 950;
  setTimeout(() => {
    const move = getCpuMove();
    if (move) {
      applyMove(move.b, move.c);
      playMoveSound();
      render();
      if (outerWinner) {
        scores[outerWinner]++;
        document.getElementById('score-x').textContent = scores.X;
        document.getElementById('score-o').textContent = scores.O;
      }
    }
    cpuThinking = false;
  }, delay);
}

function getCpuMove() {
  const validBoards = getValidBoards();
  const allMoves = [];
  for (const b of validBoards)
    for (let c = 0; c < 9; c++)
      if (boards[b][c] === null) allMoves.push({ b, c });
  if (!allMoves.length) return null;
  if (cpuDifficulty === 'easy') return Math.random() < 0.8 ? randomMove(allMoves) : bestHeuristicMove(allMoves);
  if (cpuDifficulty === 'medium') {
    const forced = forcedMove(allMoves);
    if (forced) return forced;
    return Math.random() < 0.5 ? bestHeuristicMove(allMoves) : randomMove(allMoves);
  }
  return bestHeuristicMove(allMoves);
}

function getValidBoards() {
  if (activeBoard !== -1 && boardWinner[activeBoard] === null) return [activeBoard];
  return [0, 1, 2, 3, 4, 5, 6, 7, 8].filter(b => boardWinner[b] === null);
}
function randomMove(moves) { return moves[Math.floor(Math.random() * moves.length)]; }

function forcedMove(moves) {
  const opp = cpuPlayer === 'X' ? 'O' : 'X';
  for (const { b, c } of moves) if (wouldWinBoard(b, c, cpuPlayer)) return { b, c };
  for (const { b, c } of moves) if (wouldWinBoard(b, c, opp)) return { b, c };
  return null;
}
function wouldWinBoard(b, c, player) {
  const sim = [...boards[b]]; sim[c] = player;
  return checkWinner(sim) === player;
}

function bestHeuristicMove(moves) {
  let best = -Infinity, bestMove = moves[0];
  for (const m of moves) { const s = scoreMove(m.b, m.c); if (s > best) { best = s; bestMove = m; } }
  return bestMove;
}

function scoreMove(b, c) {
  let score = 0;
  const opp = cpuPlayer === 'X' ? 'O' : 'X';
  if (wouldWinBoard(b, c, cpuPlayer)) score += 100;
  if (wouldWinBoard(b, c, opp)) score += 80;
  score += outerBoardStrategicValue(b) * 3;
  score += cellPositionValue(c);
  const nb = c;
  if (boardWinner[nb] !== null) {
    score -= 5;
  } else {
    for (let nc = 0; nc < 9; nc++) {
      if (boards[nb][nc] === null) {
        const sim = [...boards[nb]]; sim[nc] = opp;
        if (checkWinner(sim) === opp) { score -= 40; break; }
      }
    }
    score += boardStrengthFor(nb, cpuPlayer) * 4;
    score -= boardStrengthFor(nb, opp) * 3;
  }
  score += outerProgressValue(b, cpuPlayer) * 5;
  return score;
}

function cellPositionValue(c) {
  if (c === 4) return 8;
  if (c === 0 || c === 2 || c === 6 || c === 8) return 5;
  return 3;
}
function outerBoardStrategicValue(b) { return WINS.filter(combo => combo.includes(b)).length; }
function boardStrengthFor(b, player) { return boards[b].filter(v => v === player).length; }
function outerProgressValue(b, player) {
  let value = 0;
  const won = boardWinner.map((w, i) => w === player ? i : -1).filter(i => i >= 0);
  for (const combo of WINS) {
    if (!combo.includes(b)) continue;
    value += combo.filter(i => won.includes(i)).length;
  }
  return value;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function generateRoomId() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}

function resetGameState() {
  currentPlayer = 'X';
  boards = Array.from({ length: 9 }, () => Array(9).fill(null));
  boardWinner = Array(9).fill(null);
  outerWinner = null;
  activeBoard = -1;
  moveCount = 0;
  ratingShown = false;
  lastMoveB = -1;
  lastMoveC = -1;
  hasReceivedInitialGameState = false;
  lastSyncedMoveCount = 0;
}

function initialGameState() {
  return {
    boards: Array.from({ length: 9 }, () => Array(9).fill(null)),
    boardWinner: Array(9).fill(null),
    outerWinner: null,
    activeBoard: -1,
    currentPlayer: 'X',
    moveCount: 0
  };
}

function serializeGame(state) {
  return {
    boards: JSON.stringify(state.boards),
    boardWinner: JSON.stringify(state.boardWinner),
    outerWinner: state.outerWinner ?? '',
    activeBoard: state.activeBoard,
    currentPlayer: state.currentPlayer,
    moveCount: state.moveCount,
    lastMoveB: state.lastMoveB !== undefined ? state.lastMoveB : -1,
    lastMoveC: state.lastMoveC !== undefined ? state.lastMoveC : -1,
    lastMoveAt: firebase.database.ServerValue.TIMESTAMP
  };
}

function deserializeGame(data) {
  boards = JSON.parse(data.boards);
  boardWinner = JSON.parse(data.boardWinner);
  outerWinner = data.outerWinner || null;
  activeBoard = data.activeBoard;
  currentPlayer = data.currentPlayer;
  moveCount = data.moveCount;
  lastMoveB = (data.lastMoveB !== undefined) ? data.lastMoveB : -1;
  lastMoveC = (data.lastMoveC !== undefined) ? data.lastMoveC : -1;
}

function setLobbyError(msg) {
  document.getElementById('lobby-error').textContent = msg;
}

function showLobbyPanel(panelId) {
  ['lobby-main', 'lobby-searching', 'lobby-waiting'].forEach(id => {
    document.getElementById(id).classList.add('hidden');
  });
  document.getElementById(panelId).classList.remove('hidden');
  updateBackgroundMusic();
}

// ─── Quick Match ──────────────────────────────────────────────────────────────
// Strategy: single atomic transaction on matchmaking/pending.
//   - If slot is empty  → write our roomId, become the host, wait for joiner.
//   - If slot has entry → take that roomId, clear the slot, join as guest.
// This means only ONE device ever writes to pending at a time, so there is
// no possible race condition between two simultaneous entrants.

async function quickMatch() {
  setLobbyError('');
  gameMode = 'online';
  isRanked = true;
  showLobbyPanel('lobby-searching');

  try {
    await ensureAuthReady();
  } catch (err) {
    console.error('quickMatch: auth not ready', err);
    setLobbyError('Unable to join matchmaking right now.');
    showLobbyPanel('lobby-main');
    return;
  }

  // Pre-create our own room in case we end up hosting
  const myRoomId = generateRoomId();
  const hostPlayer = Math.random() < 0.5 ? 'X' : 'O';
  const guestPlayer = hostPlayer === 'X' ? 'O' : 'X';

  const myRoomData = {
    players: { [hostPlayer]: true, [guestPlayer]: false },
    creatorPlayer: hostPlayer,
    game: serializeGame(initialGameState()),
    scores: { X: 0, O: 0 },
    status: 'waiting',
    mode: 'matchmaking',
    createdAt: Date.now()
  };

  // Write the room first so it exists before we advertise it
  const hostProfile = await loadProfile(myPlayerId);
  myRoomData.usernameHost = myUsername;
  myRoomData.hostId = myPlayerId;
  myRoomData.hostRating = hostProfile.rating;
  myRoomData.ranked = true;
  if (isGuest) myRoomData.hostPlayerIsGuest = true;
  await db.ref('rooms/' + myRoomId).set(myRoomData);
  db.ref('rooms/' + myRoomId).onDisconnect().remove();

  // Atomic transaction: grab someone else's room OR advertise ours
  const pendingRef = db.ref('matchmaking/pending');
  let theirRoomId = null;

  // Use the transaction result to detect whether we committed (advertised)
  // or took an existing pending slot. If the transaction didn't commit
  // (concurrent write), retry once to avoid silently failing to match.
  const txRes = await pendingRef.transaction(current => {
    if (current === null) {
      // Nobody waiting — advertise our room
      return { roomId: myRoomId, sessionId: mySessionId, playerId: myPlayerId, ts: Date.now() };
    } else if (current.playerId === myPlayerId) {
      // It's our own stale room (e.g. from another tab) - just keep it there
      return;
    } else {
      // Someone else is waiting — grab their room and clear the slot
      theirRoomId = current.roomId;
      return null;
    }
  });

  console.debug('matchmaking transaction result:', txRes && txRes.committed, 'theirRoomId=', theirRoomId, 'pending=', txRes && txRes.snapshot && txRes.snapshot.val());

  if (txRes && txRes.committed === false) {
    // A concurrent write happened; try one more time to avoid leaving both clients
    // thinking they advertised but neither succeeded.
    const retryRes = await pendingRef.transaction(current => {
      if (current === null) return { roomId: myRoomId, sessionId: mySessionId, playerId: myPlayerId, ts: Date.now() };
      if (current.playerId === myPlayerId) return;
      theirRoomId = current.roomId; return null;
    });
    console.debug('matchmaking retry result:', retryRes && retryRes.committed, 'theirRoomId=', theirRoomId, 'pending=', retryRes && retryRes.snapshot && retryRes.snapshot.val());
  }

  if (theirRoomId) {
    // ── We are the GUEST ──────────────────────────────────────────────────
    // Clean up the room we pre-created since we won't need it
    db.ref('rooms/' + myRoomId).onDisconnect().cancel();
    await db.ref('rooms/' + myRoomId).remove();

    // Join the host's room
    const snap = await db.ref('rooms/' + theirRoomId).once('value');
    if (!snap.exists() || snap.val().status !== 'waiting') {
      // Host's room is gone — clear pending and try again fresh
      await pendingRef.remove();
      await quickMatch();
      return;
    }

    const data = snap.val();
    let joinerSeat = data.players.X === false ? 'X' : 'O';

    roomId = theirRoomId;
    roomRef = db.ref('rooms/' + roomId);
    myPlayer = joinerSeat;

    // Write guest metadata BEFORE filling seat so host reads it in startOnlineGame
    const guestProfile = await loadProfile(myPlayerId);
    await roomRef.child('guestId').set(myPlayerId);
    await roomRef.child('guestRating').set(guestProfile.rating);
    await roomRef.child('usernameGuest').set(myUsername);
    if (isGuest) await roomRef.child('guestPlayerIsGuest').set(true);
    await roomRef.child('status').set('playing');
    await roomRef.child('players/' + joinerSeat).set(true);
    roomRef.child('players/' + joinerSeat).onDisconnect().set(false);

    startOnlineGame();

  } else {
    // ── We are the HOST ───────────────────────────────────────────────────
    roomId = myRoomId;
    roomRef = db.ref('rooms/' + roomId);
    myPlayer = hostPlayer;
    myQueueRef = pendingRef; // reuse myQueueRef so cancelMatchmaking cleans it up
    try {
      // ensure pending slot is removed if we disconnect
      myQueueRef.onDisconnect().remove();
    } catch (err) {
      console.warn('Could not register onDisconnect for matchmaking/pending', err);
    }

    // Watch for the guest to join our room
    roomRef.child('players/' + guestPlayer).on('value', snap => {
      if (snap.val() === true) {
        roomRef.child('players/' + guestPlayer).off();
        if (myQueueRef) {
          myQueueRef.onDisconnect().cancel();
          // Don't remove pending here — guest already cleared it via transaction
          myQueueRef = null;
        }
        startOnlineGame();
      }
    });
  }
}

async function cancelMatchmaking() {
  // Clear the pending slot if we are the host
  if (myQueueRef) {
    myQueueRef.onDisconnect().cancel();
    await myQueueRef.remove();
    myQueueRef = null;
  }
  if (roomRef) {
    roomRef.onDisconnect().cancel();
    await roomRef.remove();
    roomRef = null;
  }
  roomId = null; myPlayer = null; gameMode = null;
  showLobbyPanel('lobby-main');
}

// ─── Create Private Room ──────────────────────────────────────────────────────
async function createRoom() {
  setLobbyError('');
  gameMode = 'online';
  isRanked = false;
  roomId = generateRoomId();
  roomRef = db.ref(`rooms/${roomId}`);
  // Randomly assign creator to X or O
  myPlayer = Math.random() < 0.5 ? 'X' : 'O';
  const joinerSeat = myPlayer === 'X' ? 'O' : 'X';

  await roomRef.set({
    players: { [myPlayer]: true, [joinerSeat]: false },
    creatorPlayer: myPlayer,
    game: serializeGame(initialGameState()),
    scores: { X: 0, O: 0 },
    status: 'waiting',
    mode: 'private',
    createdAt: Date.now(),
    usernameHost: myUsername,
    hostId: myPlayerId
  });

  roomRef.onDisconnect().remove();
  showLobbyPanel('lobby-waiting');
  document.getElementById('room-code-display').textContent = roomId;

  roomRef.child(`players/${joinerSeat}`).on('value', snap => {
    if (snap.val() === true) {
      roomRef.child(`players/${joinerSeat}`).off();
      startOnlineGame();
    }
  });
}

// ─── Join Private Room ────────────────────────────────────────────────────────
async function joinRoom() {
  setLobbyError('');
  const code = document.getElementById('join-input').value.trim().toUpperCase();

  if (code.length !== 6) { setLobbyError('Please enter a 6-character room code.'); return; }

  const snap = await db.ref(`rooms/${code}`).once('value');

  if (!snap.exists()) { setLobbyError('Room not found. Check the code and try again.'); return; }
  const rdata = snap.val();
  if (rdata.status === 'finished') { setLobbyError('That game has already ended.'); return; }
  const hasOpenSeat = rdata.players && (rdata.players.X === false || rdata.players.O === false);
  if (!hasOpenSeat) { setLobbyError('Room is full — game already in progress.'); return; }

  gameMode = 'online';
  isRanked = false;

  // Find the open seat and join it
  const joinerSeat = rdata.players.X === false ? 'X' : 'O';

  roomId = code;
  roomRef = db.ref('rooms/' + roomId);
  myPlayer = joinerSeat;

  // Write guest metadata BEFORE filling seat so host reads it in startOnlineGame
  const guestProf = await loadProfile(myPlayerId);
  await roomRef.child('guestId').set(myPlayerId);
  await roomRef.child('guestRating').set(guestProf.rating);
  await roomRef.child('usernameGuest').set(myUsername);
  if (isGuest) await roomRef.child('guestPlayerIsGuest').set(true);
  await roomRef.child('status').set('playing');
  await roomRef.child('players/' + joinerSeat).set(true);
  roomRef.child('players/' + joinerSeat).onDisconnect().set(false);

  startOnlineGame();
}

async function cancelRoom() {
  if (roomRef) { roomRef.onDisconnect().cancel(); await roomRef.remove(); }
  roomRef = null; roomId = null; myPlayer = null; gameMode = null;
  showLobbyPanel('lobby-main');
}

// ─── Leave ────────────────────────────────────────────────────────────────────
async function leaveRoom() {
  // If leaving a ranked game mid-play, show forfeit delta first
  const wasRanked = isRanked;
  const wasOnline = gameMode === 'online';
  const wasInGame = !outerWinner;
  const savedRoom = roomRef;
  const savedPlayer = myPlayer;

  if (wasOnline && wasRanked && wasInGame && !ratingShown && savedRoom && savedPlayer) {
    ratingShown = true;
    const forfeitWinner = savedPlayer === 'X' ? 'O' : 'X';
    // Calculate and show the negative delta immediately
    showInstantDelta(forfeitWinner);
    // Write forfeit so opponent gets their win screen
    await savedRoom.child('forfeit').set({ loser: savedPlayer, reason: 'quit', ts: Date.now() });
    // Show a blocking screen: "You forfeited — [delta] — OK to go home"
    await new Promise(resolve => {
      const overlay = document.getElementById('end-overlay');
      const icon = document.getElementById('end-icon');
      const title = document.getElementById('end-title');
      const sub = document.getElementById('end-subtitle');
      const newBtn = document.getElementById('end-newgame-btn');
      const homeBtn = overlay.querySelector('.end-actions button:last-child');
      icon.textContent = '💀';
      title.textContent = 'You Forfeited';
      title.style.color = 'var(--x-color)';
      sub.textContent = 'You left the game early.';
      newBtn.style.display = 'none';
      const origOnclick = homeBtn.onclick;
      homeBtn.textContent = 'OK → Home';
      homeBtn.onclick = () => {
        homeBtn.onclick = origOnclick;
        homeBtn.textContent = '⌂  Home';
        overlay.classList.add('hidden');
        resolve();
      };
      overlay.classList.remove('hidden');
    });
  }

  hideEndOverlay();
  clearInactivityTimer();
  setIngameNewGameVisible(true);
  isRanked = false;
  ratingShown = false;
  const deltaEl = document.getElementById('end-rating-delta');
  if (deltaEl) deltaEl.classList.add('hidden');
  cpuDifficulty = null; cpuPlayer = null; cpuThinking = false;
  document.body.style.setProperty('--bg-tint', 'transparent');
  if (roomRef && myPlayer) {
    await roomRef.child('ready/' + myPlayer).remove();
  }
  detachListeners();

  if (wasOnline && roomRef) {
    roomRef.onDisconnect().cancel();
    await roomRef.child('players/' + (myPlayer || savedPlayer)).set(false);
  }

  roomRef = null; roomId = null; myPlayer = null; gameMode = null;
  scores = { X: 0, O: 0 };

  document.getElementById('game-screen').classList.add('hidden');
  document.getElementById('room-info-bar').classList.add('hidden');
  document.getElementById('lobby-screen').classList.remove('hidden');
  updateBackgroundMusic();
  await showLobbyMain(myUsername);
  const jiEl = document.getElementById('join-input'); if (jiEl) jiEl.value = '';
  setLobbyError('');
  ['cpu-picker', 'private-picker'].forEach(id => { const el = document.getElementById(id); if (el) el.classList.add('hidden'); });
}

function detachListeners() {
  if (roomRef) {
    if (gameListener) roomRef.child('game').off('value', gameListener);
    if (scoresListener) roomRef.child('scores').off('value', scoresListener);
    if (playersListener) roomRef.child('players').off('value', playersListener);
    if (readyListener) roomRef.child('ready').off('value', readyListener);
  }
  gameListener = scoresListener = playersListener = readyListener = null;
}

// ─── Start Online Game ────────────────────────────────────────────────────────
async function startOnlineGame() {
  document.getElementById('lobby-screen').classList.add('hidden');
  document.getElementById('game-screen').classList.remove('hidden');
  updateBackgroundMusic();
  document.getElementById('game-subtitle-left').textContent = 'Online';
  document.getElementById('room-info-bar').classList.remove('hidden');
  document.getElementById('room-info-label').textContent = 'Room: ' + roomId;

  // Fetch usernames from room
  const roomSnap = await roomRef.once('value');
  const rdata = roomSnap.val() || {};

  // Always sync isRanked from the room data — single source of truth.
  // Disable ranking entirely if playing against yourself (same Firebase Auth UID).
  isRanked = rdata.ranked === true && rdata.hostId !== rdata.guestId;

  const hostUser = rdata.usernameHost || 'Unknown';
  const guestUser = rdata.usernameGuest || 'Unknown';
  const hostSeat = rdata.creatorPlayer || 'X';
  const guestSeat = hostSeat === 'X' ? 'O' : 'X';

  // Cache names permanently — these never change regardless of seat swaps
  myName = (myPlayer === hostSeat) ? hostUser : guestUser;
  oppName = (myPlayer === hostSeat) ? guestUser : hostUser;

  names[myPlayer] = myName;
  names[myPlayer === 'X' ? 'O' : 'X'] = oppName;

  document.getElementById('pc-name-x').textContent = names.X;
  document.getElementById('pc-name-o').textContent = names.O;
  // Keep in-session scores (don't reset to 0 — scoresListener only fires on change)
  document.getElementById('score-x').textContent = scores.X || 0;
  document.getElementById('score-o').textContent = scores.O || 0;
  if (rdata.ranked) {
    const hRat = rdata.hostRating || STARTING_RATING;
    const gRat = rdata.guestRating || STARTING_RATING;
    document.getElementById('pc-rating-' + hostSeat.toLowerCase()).textContent = hRat + ' pts';
    document.getElementById('pc-rating-' + guestSeat.toLowerCase()).textContent = gRat + ' pts';
    myGameRating = (myPlayer === hostSeat) ? hRat : gRat;
    oppGameRating = (myPlayer === hostSeat) ? gRat : hRat;
  } else {
    document.getElementById('pc-rating-x').textContent = 'Unranked';
    document.getElementById('pc-rating-o').textContent = 'Unranked';
  }

  buildGrid();

  // Hide in-game New Game button during ranked games
  setIngameNewGameVisible(!isRanked);

  // Listen for username/rating of late-joining guest
  roomRef.child('usernameGuest').on('value', snap => {
    if (snap.exists()) {
      const gName = snap.val();
      names[guestSeat] = gName;
      document.getElementById('pc-name-' + guestSeat.toLowerCase()).textContent = gName;
      // Also update cached myName/oppName so rematch names are correct
      if (myPlayer === guestSeat) myName = gName;
      else oppName = gName;
    }
  });
  roomRef.child('guestRating').on('value', snap => {
    if (snap.exists() && rdata.ranked) {
      document.getElementById('pc-rating-' + guestSeat.toLowerCase()).textContent = snap.val() + ' pts';
    }
  });

  hasReceivedInitialGameState = false;
  lastSyncedMoveCount = moveCount;
  gameListener = roomRef.child('game').on('value', snap => {
    if (!snap.exists()) return;
    const gameData = snap.val();
    const incomingMoveCount = gameData.moveCount || 0;
    if (!hasReceivedInitialGameState) {
      hasReceivedInitialGameState = true;
    } else if (incomingMoveCount > lastSyncedMoveCount) {
      playMoveSound();
    }
    lastSyncedMoveCount = incomingMoveCount;
    deserializeGame(gameData);

    // Only reset overlay/button when a fresh game starts (not on game-over syncs)
    if (!outerWinner) {
      const btn = document.getElementById('end-newgame-btn');
      if (btn) { btn.textContent = '↺  New Game'; btn.disabled = false; btn.style.color = ''; }
      hideEndOverlay();
    }

    // Clear win line and refresh ratings when a fresh game starts
    if (!outerWinner) {
      document.getElementById('outer-win-svg').innerHTML = '';
      setIngameNewGameVisible(!isRanked);
      if (isRanked) {
        // Use cached myGameRating/oppGameRating — always current, no Firebase timing issues
        const myCard = document.getElementById('pc-rating-' + myPlayer.toLowerCase());
        const oppCard = document.getElementById('pc-rating-' + (myPlayer === 'X' ? 'o' : 'x'));
        if (myCard) myCard.textContent = myGameRating + ' pts';
        if (oppCard) oppCard.textContent = oppGameRating + ' pts';
      }
    }

    render();
    if (!outerWinner) startInactivityTimer(gameData.lastMoveAt || Date.now());
    else clearInactivityTimer();
  });

  scoresListener = roomRef.child('scores').on('value', snap => {
    if (!snap.exists()) return;
    const s = snap.val();
    scores = { X: s.X || 0, O: s.O || 0 };
    document.getElementById('score-x').textContent = scores.X;
    document.getElementById('score-o').textContent = scores.O;
  });

  let oppLeftTimer = null; // grace-period timer for network switches

  playersListener = roomRef.child('players').on('value', snap => {
    if (!snap.exists()) return;
    const players = snap.val();
    const opponent = myPlayer === 'X' ? 'O' : 'X';

    if (players[opponent] === false && !outerWinner) {
      // Give opponent 8 seconds to reconnect (covers WiFi → mobile handoff)
      if (oppLeftTimer) return; // already waiting
      oppLeftTimer = setTimeout(async () => {
        oppLeftTimer = null;
        // Re-check: did they come back?
        const reSnap = await roomRef.child('players/' + opponent).once('value');
        if (reSnap.val() === false && !outerWinner) {
          clearInactivityTimer();
          outerWinner = myPlayer;
          setIngameNewGameVisible(true);
          showEndOverlay('oppleft');
          if (isRanked && !ratingShown) { ratingShown = true; showInstantDelta(myPlayer); roomRef.once('value').then(s => settleRating(s.val(), myPlayer)); }
        }
      }, 8000);
    } else if (players[opponent] === true && oppLeftTimer) {
      // Opponent reconnected within grace period — cancel the timer
      clearTimeout(oppLeftTimer);
      oppLeftTimer = null;
    }

    // Post-game: opponent left the results screen (went Home after game ended)
    if (players[opponent] === false && outerWinner) {
      // Show notification on the end overlay
      const btn = document.getElementById('end-newgame-btn');
      if (btn && btn.style.display !== 'none') {
        btn.textContent = '✕ Opponent went home';
        btn.disabled = true;
        btn.style.color = 'var(--muted)';
      }
      const notif = document.getElementById('rematch-notif');
      if (notif) notif.classList.add('hidden');
    }
  });

  // Forfeit listener — inactivity timeout OR voluntary quit
  roomRef.child('forfeit').on('value', snap => {
    if (!snap.exists()) return;
    const { loser, reason } = snap.val();
    const isQuit = reason === 'quit';
    if (!outerWinner) {
      clearInactivityTimer();
      outerWinner = loser === 'X' ? 'O' : 'X';
      const youWon = myPlayer === outerWinner;
      // Hide rematch if opponent quit (no point rematching someone who left)
      setIngameNewGameVisible(!isQuit);
      if (youWon) {
        showEndOverlay(isQuit ? 'oppleft' : 'win', isQuit ? '' : 'Opponent ran out of time!');
      } else {
        showEndOverlay('loss', isQuit ? 'You left the game.' : 'You ran out of time.');
      }
      if (isRanked && !ratingShown) { ratingShown = true; showInstantDelta(outerWinner); roomRef.once('value').then(s => settleRating(s.val(), outerWinner)); }
    }
  });

  // Listen for ready / rematch state changes
  let oppWasReady = false; // track whether opponent ever set their ready flag
  readyListener = roomRef.child('ready').on('value', async snap => {
    const ready = snap.exists() ? snap.val() : {};
    const opponent = myPlayer === 'X' ? 'O' : 'X';

    // Both players ready — swap seats and start new game
    if (ready.X === true && ready.O === true) {
      oppWasReady = false;
      ratingShown = false;

      // Flip seats — both clients do this identically
      myPlayer = myPlayer === 'X' ? 'O' : 'X';

      // Rebuild names dict (myName/oppName are pinned to players, not seats)
      names[myPlayer] = myName;
      names[myPlayer === 'X' ? 'O' : 'X'] = oppName;
      document.getElementById('pc-name-x').textContent = names.X;
      document.getElementById('pc-name-o').textContent = names.O;

      // Read current room to find new creatorPlayer value, then update it.
      // This ensures the game listener reads the correct hSeat when refreshing ratings.
      const rsSnap = await roomRef.once('value');
      const rsData = rsSnap.val() || {};
      const curCreator = rsData.creatorPlayer || 'X';
      const newCreator = curCreator === 'X' ? 'O' : 'X';

      // Only the original host writes — guest reads. Both derive myGameRating correctly.
      const amHost = rsData.hostId === myPlayerId;
      if (amHost) {
        await roomRef.child('creatorPlayer').set(newCreator);
        if (rsData.ranked) {
          // Update room ratings with the current post-game cached values
          // This ensures the next settleRating uses correct starting values
          await roomRef.update({
            hostRating: amHost ? myGameRating : oppGameRating,
            guestRating: amHost ? oppGameRating : myGameRating
          });
        }
      }

      // No need to load profiles from Firebase — myGameRating/oppGameRating are already
      // up-to-date and accurate from showInstantDelta.
      // We just need to swap them to match the seat swap if we want them tied to seats,
      // but myGameRating/oppGameRating are tied to PLAYERS, not SEATS, so they don't change.

      await roomRef.child('ready').remove();
      await roomRef.child('forfeit').remove();
      // Use amHost so only one client removes it to avoid race
      if (amHost) await roomRef.child('ratingSettled').remove();
      await roomRef.child('game').set(serializeGame(initialGameState()));
      return;
    }

    // Opponent pressed New Game — show pulsing notification
    if (ready[opponent] === true) {
      oppWasReady = true;
      const notif = document.getElementById('rematch-notif');
      if (notif) notif.classList.remove('hidden');
    }

    // Opponent's ready flag was cleared AFTER being set = they went home
    if (oppWasReady && !ready[opponent] && ready[myPlayer] === true) {
      oppWasReady = false;
      const btn = document.getElementById('end-newgame-btn');
      if (btn) {
        btn.textContent = '✕ Opponent went home';
        btn.disabled = true;
        btn.style.color = 'var(--muted)';
      }
      const notif = document.getElementById('rematch-notif');
      if (notif) notif.classList.add('hidden');
    }

    // If no ready flags at all, reset the notification (fresh state)
    if (!ready[opponent] && !ready[myPlayer]) {
      oppWasReady = false;
      const notif = document.getElementById('rematch-notif');
      if (notif) notif.classList.add('hidden');
    }
  });

  // Don't start timer here — the game listener will start it with the
  // correct server timestamp when the first game state arrives
}

// ─── Build DOM ────────────────────────────────────────────────────────────────
function buildGrid() {
  const svg = document.getElementById('outer-win-svg');
  const outerGrid = document.getElementById('outer-grid');
  outerGrid.innerHTML = '';
  outerGrid.appendChild(svg);

  for (let b = 0; b < 9; b++) {
    const board = document.createElement('div');
    board.className = 'inner-board';
    board.id = `board-${b}`;

    const cellGrid = document.createElement('div');
    cellGrid.className = 'cell-grid';

    for (let c = 0; c < 9; c++) {
      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.id = `cell-${b}-${c}`;
      cell.onclick = () => handleClick(b, c);
      cellGrid.appendChild(cell);
    }

    const overlay = document.createElement('div');
    overlay.className = 'board-overlay';
    const sym = document.createElement('div');
    sym.className = 'board-overlay-symbol';
    sym.id = `overlay-sym-${b}`;
    overlay.appendChild(sym);

    board.appendChild(cellGrid);
    board.appendChild(overlay);
    outerGrid.appendChild(board);
  }
}

// ─── Render ───────────────────────────────────────────────────────────────────
function render() {
  for (let b = 0; b < 9; b++) {
    const boardEl = document.getElementById(`board-${b}`);
    boardEl.className = 'inner-board';

    const finished = boardWinner[b] !== null;

    if (finished) {
      if (boardWinner[b] === 'X') boardEl.classList.add('won-x');
      else if (boardWinner[b] === 'O') boardEl.classList.add('won-o');
      else boardEl.classList.add('drawn');
    } else if (!outerWinner) {
      if (activeBoard === -1 || activeBoard === b)
        boardEl.classList.add(activeBoard === -1 ? 'any-valid' : 'active-board');
    }

    const overlaySym = document.getElementById(`overlay-sym-${b}`);
    if (boardWinner[b] === 'X') { overlaySym.textContent = getMarkGlyph('X'); overlaySym.className = 'board-overlay-symbol x'; }
    else if (boardWinner[b] === 'O') { overlaySym.textContent = getMarkGlyph('O'); overlaySym.className = 'board-overlay-symbol o'; }
    else if (boardWinner[b] === 'D') { overlaySym.textContent = 'DRAW'; overlaySym.className = 'board-overlay-symbol draw'; }
    else { overlaySym.textContent = ''; overlaySym.className = 'board-overlay-symbol'; }

    const winningCells = finished && boardWinner[b] !== 'D' ? getWinningCells(boards[b]) : [];

    for (let c = 0; c < 9; c++) {
      const cellEl = document.getElementById(`cell-${b}-${c}`);
      const val = boards[b][c];
      cellEl.className = 'cell';
      if (val) {
        cellEl.classList.add('taken', val === 'X' ? 'x-cell' : 'o-cell');
        if (winningCells.includes(c)) cellEl.classList.add('winning-cell');
        if (b === lastMoveB && c === lastMoveC) cellEl.classList.add('last-move');
        cellEl.innerHTML = `<span class="cell-symbol">${escapeHtml(getMarkGlyph(val))}</span>`;
      } else {
        cellEl.textContent = '';
        if (finished || outerWinner) cellEl.classList.add('board-finished');
      }
    }
  }

  if (outerWinner) drawOuterWinLine(outerWinner);

  // Background tint based on whose turn it is
  if (!outerWinner) {
    document.body.style.setProperty('--bg-tint',
      currentPlayer === 'X'
        ? 'rgba(255,77,77,0.04)'
        : 'rgba(77,170,255,0.04)'
    );
  } else {
    document.body.style.setProperty('--bg-tint', 'transparent');
  }

  // Highlight active player card
  document.getElementById('player-card-x').className = 'player-card' + (currentPlayer === 'X' && !outerWinner ? ' active-x' : '');
  document.getElementById('player-card-o').className = 'player-card' + (currentPlayer === 'O' && !outerWinner ? ' active-o' : '');

  renderStatus();
}

function showEndOverlay(result, subtitle = '') {
  // result: 'win' | 'loss' | 'draw' | 'oppleft'
  const overlay = document.getElementById('end-overlay');
  const icon = document.getElementById('end-icon');
  const title = document.getElementById('end-title');
  const sub = document.getElementById('end-subtitle');
  const newBtn = document.getElementById('end-newgame-btn');

  // Hide New Game button for online games when opponent left
  // (no point replaying alone)
  if (result === 'oppleft') {
    newBtn.style.display = 'none';
  } else {
    newBtn.style.display = '';
    newBtn.textContent = (gameMode === 'online') ? '↺  Rematch' : '↺  New Game';
  }

  if (result === 'pnp-win') {
    icon.textContent = '🏆';
    title.textContent = subtitle.split(' ')[0] + ' Wins!';
    title.style.color = 'var(--active-glow)';
    sub.textContent = '';
  } else if (result === 'win') {
    icon.textContent = '🏆';
    title.textContent = 'You Win!';
    title.style.color = 'var(--active-glow)';
    sub.textContent = subtitle || 'Well played!';
  } else if (result === 'loss') {
    icon.textContent = '💀';
    title.textContent = 'You Lose';
    title.style.color = 'var(--x-color)';
    sub.textContent = subtitle || 'Better luck next time.';
  } else if (result === 'draw') {
    icon.textContent = '🤝';
    title.textContent = 'Draw!';
    title.style.color = 'var(--muted)';
    sub.textContent = subtitle || 'Evenly matched.';
  } else if (result === 'oppleft') {
    icon.textContent = '🏆';
    title.textContent = 'You Win!';
    title.style.color = 'var(--active-glow)';
    sub.textContent = 'Opponent left the game.';
  }

  overlay.classList.remove('hidden');
}

function hideEndOverlay() {
  document.getElementById('end-overlay').classList.add('hidden');
  const btn = document.getElementById('end-newgame-btn');
  btn.style.display = ''; btn.disabled = false;
  btn.style.color = ''; btn.textContent = '↺  New Game';
  const notif = document.getElementById('rematch-notif');
  if (notif) notif.classList.add('hidden');
  // Always clear the rating delta so it never persists into unranked games
  const deltaEl = document.getElementById('end-rating-delta');
  if (deltaEl) deltaEl.classList.add('hidden');
}

function setIngameNewGameVisible(visible) {
  const btn = document.getElementById('ingame-newgame-btn');
  if (btn) btn.style.display = visible ? '' : 'none';
}

function renderStatus() {
  const el = document.getElementById('status-content');
  const bar = el.closest('.status-bar');
  const where = activeBoard === -1 ? 'any board' : `board ${activeBoard + 1}`;

  if (outerWinner === 'D') {
    el.innerHTML = `<span class="win-banner" style="color:#888">DRAW</span>`;
    setIngameNewGameVisible(true);
    showEndOverlay('draw');
    if (gameMode === 'online' && isRanked && !ratingShown) { ratingShown = true; showInstantDelta('D'); roomRef.once('value').then(s => settleRating(s.val(), 'D')); }
    return;
  }

  if (outerWinner) {
    const col = outerWinner === 'X' ? 'var(--x-color)' : 'var(--o-color)';
    if (gameMode === 'local') {
      if (cpuDifficulty) {
        const playerWon = outerWinner === myPlayer;
        el.innerHTML = `<span class="win-banner" style="color:${col}">${playerWon ? 'YOU WIN!' : 'CPU WINS!'}</span>`;
        showEndOverlay(playerWon ? 'win' : 'loss', playerWon ? 'Great play!' : 'The CPU got you.');
      } else {
        el.innerHTML = `<span class="win-banner" style="color:${col}">${outerWinner} WINS!</span>`;
        // Pass & Play: show which side won, not "you win"
        showEndOverlay('pnp-win', `${outerWinner} wins this round!`);
      }
    } else {
      const youWon = outerWinner === myPlayer;
      el.innerHTML = `<span class="win-banner" style="color:${col}">${youWon ? 'YOU WIN!' : 'OPPONENT WINS!'}</span>`;
      setIngameNewGameVisible(true);
      showEndOverlay(youWon ? 'win' : 'loss');
      if (isRanked && !ratingShown) { ratingShown = true; showInstantDelta(outerWinner); roomRef.once('value').then(s => settleRating(s.val(), outerWinner)); }
    }
    return;
  }

  if (gameMode === 'local') {
    if (cpuDifficulty && currentPlayer === cpuPlayer) {
      el.innerHTML = `<span class="player-indicator"><span class="player-symbol ${currentPlayer.toLowerCase()}">${currentPlayer}</span><span style="color:var(--muted)">— 🤖 CPU is thinking...</span></span>`;
      return;
    }
    // Flash the bar on turn change to signal the hand-off
    bar.classList.remove('pnp-flash');
    void bar.offsetWidth; // reflow to restart animation
    bar.classList.add('pnp-flash');

    el.innerHTML = `
      <span class="player-indicator">
        <span class="player-symbol ${currentPlayer.toLowerCase()}">${currentPlayer}</span>
        <span>— <span style="color:var(--active-glow)">${cpuDifficulty ? 'Your turn' : currentPlayer + "'s turn"}</span> — play in
          <span style="color:var(--active-glow)">${where}</span>
        </span>
      </span>`;
  } else {
    const isMyTurn = currentPlayer === myPlayer;
    if (isMyTurn) {
      el.innerHTML = `
        <span class="player-indicator">
          <span class="player-symbol ${currentPlayer.toLowerCase()}">${currentPlayer}</span>
          <span>— <span style="color:var(--active-glow)">Your turn</span> — play in
            <span style="color:var(--active-glow)">${where}</span>
          </span>
        </span>`;
    } else {
      el.innerHTML = `
        <span class="player-indicator">
          <span class="player-symbol ${currentPlayer.toLowerCase()}">${currentPlayer}</span>
          <span style="color:var(--muted)">— Opponent is thinking...</span>
        </span>`;
    }
  }
}

// ─── Handle Click ─────────────────────────────────────────────────────────────
async function handleClick(b, c) {
  if (outerWinner) return;
  if (boardWinner[b] !== null) return;
  if (boards[b][c] !== null) return;
  if (activeBoard !== -1 && activeBoard !== b) return;

  // Online: only let the current player click
  if (gameMode === 'online' && currentPlayer !== myPlayer) return;
  if (cpuDifficulty && (currentPlayer === cpuPlayer || cpuThinking)) return;

  applyMove(b, c);
  playMoveSound();

  if (gameMode === 'online') {
    lastSyncedMoveCount = moveCount;
    await roomRef.child('game').set(serializeGame({
      boards, boardWinner, outerWinner, activeBoard, currentPlayer, moveCount,
      lastMoveB, lastMoveC
    }));
    if (outerWinner) {
      await roomRef.child('scores').set(scores);
      clearInactivityTimer();
    } else {
      // The game listener will fire and call startInactivityTimer with the
      // server timestamp — no need to call it here separately
    }
  } else {
    // Local — just re-render
    render();
    if (outerWinner) {
      scores[outerWinner]++;
      document.getElementById('score-x').textContent = scores.X;
      document.getElementById('score-o').textContent = scores.O;
    } else if (cpuDifficulty) {
      scheduleCpuMove();
    }
  }
}

function applyMove(b, c) {
  lastMoveB = b;
  lastMoveC = c;
  boards[b][c] = currentPlayer;
  moveCount++;

  const innerWin = checkWinner(boards[b]);
  if (innerWin) {
    boardWinner[b] = innerWin;
  } else if (boards[b].every(v => v !== null)) {
    boardWinner[b] = 'D';
  }

  const outerWin = checkWinner(boardWinner.map(w => w === 'D' ? null : w));
  if (outerWin) {
    outerWinner = outerWin;
    if (gameMode === 'online') scores[outerWin]++;
  } else if (boardWinner.every(w => w !== null)) {
    const xCount = boardWinner.filter(w => w === 'X').length;
    const oCount = boardWinner.filter(w => w === 'O').length;
    outerWinner = xCount > oCount ? 'X' : oCount > xCount ? 'O' : 'D';
    if (gameMode === 'online' && outerWinner !== 'D') scores[outerWinner]++;
  }

  if (!outerWinner) {
    activeBoard = boardWinner[c] !== null ? -1 : c;
    currentPlayer = currentPlayer === 'X' ? 'O' : 'X';
  }
}

// ─── Restart ──────────────────────────────────────────────────────────────────
async function restartGame() {
  const deltaEl = document.getElementById('end-rating-delta');
  if (deltaEl) deltaEl.classList.add('hidden');
  refreshLobbyRating(); // always refresh so guest and ranked ratings update
  document.body.style.setProperty('--bg-tint', 'transparent');

  if (gameMode === 'local') {
    hideEndOverlay();
    clearInactivityTimer();
    document.getElementById('outer-win-svg').innerHTML = '';
    resetGameState();
    cpuThinking = false;
    buildGrid();
    render();
    if (cpuDifficulty && cpuPlayer === currentPlayer) scheduleCpuMove();
    return;
  }

  // Online: require mutual consent — set our ready flag and wait
  if (!roomRef) return;

  const btn = document.getElementById('end-newgame-btn');
  btn.textContent = '⏳ Waiting for opponent...';
  btn.disabled = true;

  await roomRef.child('ready/' + myPlayer).set(true);
  // The readyListener in startOnlineGame handles the actual reset
  // when both players have clicked
}

// ─── Win Helpers ──────────────────────────────────────────────────────────────
function checkWinner(cells) {
  for (const [a, b, c] of WINS)
    if (cells[a] && cells[a] === cells[b] && cells[a] === cells[c]) return cells[a];
  return null;
}

function getWinningCells(cells) {
  for (const [a, b, c] of WINS)
    if (cells[a] && cells[a] === cells[b] && cells[a] === cells[c]) return [a, b, c];
  return [];
}

function drawOuterWinLine(winner) {
  const svg = document.getElementById('outer-win-svg');
  svg.innerHTML = '';
  const wl = getWinLineCoords(boardWinner.map(w => w === 'D' ? null : w));
  if (!wl) return;
  const [r1, c1, r2, c2] = wl;
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
  line.setAttribute('x1', c1 + 0.5); line.setAttribute('y1', r1 + 0.5);
  line.setAttribute('x2', c2 + 0.5); line.setAttribute('y2', r2 + 0.5);
  const styles = getComputedStyle(document.documentElement);
  const strokeColor = winner === 'X'
    ? (styles.getPropertyValue('--x-color').trim() || '#ff4d4d')
    : (styles.getPropertyValue('--o-color').trim() || '#4daaff');
  line.setAttribute('stroke', strokeColor);
  line.setAttribute('stroke-width', '0.12');
  line.setAttribute('stroke-linecap', 'round');
  line.setAttribute('opacity', '0.7');
  svg.appendChild(line);
}

function getWinLineCoords(cells) {
  for (const combo of WINS) {
    const [a, b, c] = combo;
    if (cells[a] && cells[a] === cells[b] && cells[a] === cells[c])
      return [Math.floor(a / 3), a % 3, Math.floor(c / 3), c % 3];
  }
  return null;
}

// ─── Init ────────────────────────────────────────────────────────────────────
// initLobby is invoked once auth state is available.
applyCosmetics(ownedCosmetics);
updateSoundButtons();
updateMusicButton();
updateBackgroundMusic();
setupAudioWarmup();

// ─── Dots Animation ───────────────────────────────────────────────────────────
let dotCount = 0;
setInterval(() => {
  const el = document.querySelector('.dots');
  if (el) { dotCount = (dotCount + 1) % 4; el.textContent = '.'.repeat(dotCount); }
}, 500);