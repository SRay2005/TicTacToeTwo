// Vercel Serverless Function (zero external dependencies)
// POST /api/redeem-license
// Body: { licenseKey: string }
// Header: Authorization: Bearer <Firebase ID Token>
//
// Required Vercel Environment Variables:
//   - GUMROAD_PRODUCT_ID             (already configured)
//   - FIREBASE_SERVICE_ACCOUNT       (or FIREBASE_SERVICE_ACCOUNT_JSON)
//
// Optional Vercel Environment Variables:
//   - FIREBASE_DATABASE_URL          (defaults to tictactoetwo-0501 RTDB URL)
//   - FIREBASE_API_KEY               (defaults to project public Web API key)

const crypto = require('crypto');

const DEFAULT_DATABASE_URL = 'https://tictactoetwo-0501-default-rtdb.asia-southeast1.firebasedatabase.app';
const DEFAULT_FIREBASE_API_KEY = 'AIzaSyAJGS3EgK-lyMj_QNpyiOrw8hnxj_gtNSY';
const GUMROAD_VERIFY_URL = 'https://api.gumroad.com/v2/licenses/verify';

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function parseServiceAccount() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON || process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) {
    throw new Error('Missing FIREBASE_SERVICE_ACCOUNT / FIREBASE_SERVICE_ACCOUNT_JSON environment variable.');
  }
  const parsed = JSON.parse(raw);
  if (!parsed.client_email || !parsed.private_key) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT JSON is missing client_email or private_key.');
  }
  // Handle escaped newlines if pasted as a single line
  parsed.private_key = String(parsed.private_key).replace(/\\n/g, '\n');
  return parsed;
}

async function getGoogleAccessToken(serviceAccount) {
  const tokenUri = serviceAccount.token_uri || 'https://oauth2.googleapis.com/token';
  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64UrlEncode(JSON.stringify({
    iss: serviceAccount.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.database https://www.googleapis.com/auth/userinfo.email',
    aud: tokenUri,
    iat: nowSec,
    exp: nowSec + 3600
  }));

  const signingInput = `${header}.${payload}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = base64UrlEncode(signer.sign(serviceAccount.private_key));
  const assertion = `${signingInput}.${signature}`;

  const res = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion
    })
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Failed to obtain Firebase Admin token (${res.status}): ${errText}`);
  }
  const data = await res.json();
  if (!data.access_token) {
    throw new Error('Google OAuth response did not include access_token.');
  }
  return data.access_token;
}

async function verifyFirebaseIdToken(idToken) {
  const apiKey = process.env.FIREBASE_API_KEY || DEFAULT_FIREBASE_API_KEY;
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken })
  });
  if (!res.ok) return null;
  const data = await res.json();
  const user = data && Array.isArray(data.users) ? data.users[0] : null;
  if (!user || !user.localId) return null;
  return user;
}

async function rtdbRequest(dbBaseUrl, path, accessToken, options = {}) {
  const cleanPath = String(path || '').replace(/^\/+/, '');
  const url = `${dbBaseUrl.replace(/\/+$/, '')}/${cleanPath}.json?access_token=${encodeURIComponent(accessToken)}`;
  const res = await fetch(url, {
    method: options.method || 'GET',
    headers: options.body ? { 'Content-Type': 'application/json' } : undefined,
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`RTDB ${options.method || 'GET'} ${cleanPath} failed (${res.status}): ${text}`);
  }
  return res.json();
}

async function verifyGumroadKey(productId, licenseKey, incrementUses) {
  const res = await fetch(GUMROAD_VERIFY_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      product_id: productId,
      license_key: licenseKey,
      increment_uses_count: incrementUses ? 'true' : 'false'
    })
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string' && req.body.trim()) {
    return JSON.parse(req.body);
  }
  return {};
}

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const productId = String(process.env.GUMROAD_PRODUCT_ID || '').trim();
  if (!productId) {
    return res.status(500).json({ error: 'Server is missing GUMROAD_PRODUCT_ID configuration.' });
  }

  // 1. Authenticate caller via Firebase ID token
  const authHeader = String(req.headers.authorization || '');
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return res.status(401).json({ error: 'Please sign in to your account before redeeming a key.' });
  }

  const firebaseUser = await verifyFirebaseIdToken(match[1].trim());
  if (!firebaseUser) {
    return res.status(401).json({ error: 'Your session expired. Please refresh and sign in again.' });
  }

  const providers = Array.isArray(firebaseUser.providerUserInfo) ? firebaseUser.providerUserInfo : [];
  const hasPasswordProvider = providers.some(p => p && p.providerId === 'password');
  if (!hasPasswordProvider) {
    return res.status(403).json({
      error: 'Create or log in to a full account first so your Supporter Pack is saved permanently.'
    });
  }

  // 2. Validate license key format
  let body;
  try {
    body = readJsonBody(req);
  } catch (_) {
    return res.status(400).json({ error: 'Invalid request body.' });
  }

  const licenseKey = String(body.licenseKey || '').trim().toUpperCase();
  if (!licenseKey || licenseKey.length < 8 || licenseKey.length > 128) {
    return res.status(400).json({ error: 'Please enter a valid Gumroad license key.' });
  }

  const uid = firebaseUser.localId;
  const keyHash = crypto.createHash('sha256').update(licenseKey).digest('hex');
  const dbUrl = (process.env.FIREBASE_DATABASE_URL || DEFAULT_DATABASE_URL).replace(/\/+$/, '');

  let accessToken;
  try {
    const serviceAccount = parseServiceAccount();
    accessToken = await getGoogleAccessToken(serviceAccount);
  } catch (err) {
    console.error('Firebase Admin auth failed:', err);
    return res.status(500).json({ error: 'Server database credentials are not configured yet.' });
  }

  try {
    // 3. Check if already unlocked or if key was already claimed
    const [existingSupporter, existingKeyRecord] = await Promise.all([
      rtdbRequest(dbUrl, `supporters/${uid}`, accessToken),
      rtdbRequest(dbUrl, `licenseKeys/${keyHash}`, accessToken)
    ]);

    if (existingSupporter && existingSupporter.active === true) {
      return res.status(200).json({ ok: true, alreadyUnlocked: true });
    }

    if (existingKeyRecord && existingKeyRecord.uid) {
      if (existingKeyRecord.uid === uid) {
        await rtdbRequest(dbUrl, `supporters/${uid}`, accessToken, {
          method: 'PUT',
          body: { active: true, source: 'gumroad', redeemedAt: existingKeyRecord.redeemedAt || Date.now() }
        });
        return res.status(200).json({ ok: true, alreadyUnlocked: true });
      }
      return res.status(409).json({ error: 'This license key has already been redeemed on another account.' });
    }

    // 4. Dry-run verify with Gumroad before incrementing uses
    const check = await verifyGumroadKey(productId, licenseKey, false);
    if (!check.data || check.data.success !== true) {
      return res.status(400).json({ error: 'Invalid license key for this product. Double-check your Gumroad receipt.' });
    }

    const purchase = check.data.purchase || {};
    if (purchase.refunded === true || purchase.chargebacked === true || purchase.disputed === true) {
      return res.status(403).json({ error: 'This purchase has been refunded or disputed and cannot be redeemed.' });
    }

    if (Number(check.data.uses || 0) >= 1) {
      return res.status(409).json({ error: 'This license key has already been used.' });
    }

    // 5. Commit usage count on Gumroad and guard against concurrent double-redeems
    const commit = await verifyGumroadKey(productId, licenseKey, true);
    if (!commit.data || commit.data.success !== true) {
      return res.status(400).json({ error: 'Could not verify license key. Please try again.' });
    }
    if (Number(commit.data.uses || 0) !== 1) {
      return res.status(409).json({ error: 'This license key has already been redeemed.' });
    }

    // 6. Atomically grant Supporter entitlement + record key hash in RTDB
    const now = Date.now();
    await rtdbRequest(dbUrl, '', accessToken, {
      method: 'PATCH',
      body: {
        [`supporters/${uid}`]: {
          active: true,
          source: 'gumroad',
          redeemedAt: now
        },
        [`licenseKeys/${keyHash}`]: {
          uid,
          source: 'gumroad',
          saleId: purchase.sale_id || null,
          redeemedAt: now
        }
      }
    });

    return res.status(200).json({ ok: true, alreadyUnlocked: false });
  } catch (err) {
    console.error('License redemption error:', err);
    return res.status(500).json({ error: 'Something went wrong while redeeming your key. Please try again.' });
  }
};
