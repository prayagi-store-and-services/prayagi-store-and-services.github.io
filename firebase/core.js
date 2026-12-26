/* Shared Firebase Web Modular SDK (Zero-Build CDN ESM) + Workspace OAuth Token Cache.
 *
 * Security notes:
 * - Access tokens are cached STRICTLY in memory (never localStorage/sessionStorage).
 * - Uses explicit firebaseConfig.firestoreDatabaseId (never relies on '(default)').
 * - All Firestore errors route through handleFirestoreError() with structured JSON context.
 */
import { initializeApp, getApps, getApp } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCustomToken,
  signInWithPopup,
  signOut,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';
import { isOwnerEmail, normalizeEmail } from './domain.js';

export const WORKSPACE_SCOPES = Object.freeze([
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/calendar',
  'https://www.googleapis.com/auth/tasks',
  'https://www.googleapis.com/auth/tasks.readonly',
]);

export const OperationType = Object.freeze({
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
});

let initPromise = null;
let appInstance = null;
let authInstance = null;
let dbInstance = null;
let providerInstance = null;
let cachedAccessToken = null;
let isSigningIn = false;

export async function getFirebase() {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    const res = await fetch('/firebase-applet-config.json', { cache: 'no-store' });
    if (!res.ok) throw new Error('Unable to load Firebase configuration.');
    const cfg = await res.json();
    appInstance = getApps().length ? getApp() : initializeApp(cfg);
    authInstance = getAuth(appInstance);
    dbInstance = getFirestore(appInstance, cfg.firestoreDatabaseId);
    providerInstance = new GoogleAuthProvider();
    for (const scope of WORKSPACE_SCOPES) {
      providerInstance.addScope(scope);
    }
    providerInstance.setCustomParameters({ prompt: 'select_account' });

    // Optional Firebase App Check (free tier up to 10,000 reCAPTCHA assessments/month).
    // Activates ONLY when recaptchaSiteKey is set in firebase-applet-config.json; stays
    // dormant with zero network calls or paid dependencies while empty.
    const siteKey = typeof cfg.recaptchaSiteKey === 'string' ? cfg.recaptchaSiteKey.trim() : '';
    if (siteKey) {
      try {
        const { initializeAppCheck, ReCaptchaV3Provider } = await import(
          'https://www.gstatic.com/firebasejs/11.4.0/firebase-app-check.js'
        );
        initializeAppCheck(appInstance, {
          provider: new ReCaptchaV3Provider(siteKey),
          isTokenAutoRefreshEnabled: true,
        });
      } catch {
        console.warn('App Check skipped: unable to initialize provider.');
      }
    }

    // Connectivity probe per firebase-integration-rpc reference
    testConnection(dbInstance);

    return { app: appInstance, auth: authInstance, db: dbInstance, config: cfg };
  })();
  return initPromise;
}

async function testConnection(db) {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export function handleFirestoreError(error, operationType, path) {
  const user = authInstance?.currentUser || null;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: user?.uid ?? null,
      email: user?.email ?? null,
      emailVerified: user?.emailVerified ?? null,
      isAnonymous: user?.isAnonymous ?? null,
      tenantId: user?.tenantId ?? null,
      providerInfo: (user?.providerData || []).map((p) => ({
        providerId: p.providerId,
        email: p.email,
      })),
    },
    operationType,
    path: path ?? null,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function resolveUserRole(user) {
  if (!user || !user.email) return { role: 'guest', staffDoc: null };
  const email = normalizeEmail(user.email);
  if (user.emailVerified && isOwnerEmail(email)) {
    return { role: 'owner', staffDoc: { email, name: user.displayName || 'Owner', category: 'manager', active: true } };
  }
  try {
    const { db } = await getFirebase();
    const snap = await getDoc(doc(db, 'staff_allowlist', email));
    if (snap.exists() && snap.data()?.active === true) {
      return { role: 'staff', staffDoc: snap.data() };
    }
  } catch (err) {
    // Expected when non-staff customer checks allowlist
    console.info('Role check: customer account');
  }
  return { role: 'customer', staffDoc: null };
}

export async function watchAuthState(onReady) {
  const { auth } = await getFirebase();
  return onAuthStateChanged(auth, async (user) => {
    if (!user) {
      cachedAccessToken = null;
      if (!isSigningIn) {
        onReady({ user: null, role: 'guest', staffDoc: null, accessToken: null });
      }
      return;
    }
    const { role, staffDoc } = await resolveUserRole(user);
    onReady({
      user,
      role,
      staffDoc,
      accessToken: cachedAccessToken,
    });
  });
}

export async function googleSignIn() {
  const { auth } = await getFirebase();
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, providerInstance);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    cachedAccessToken = credential?.accessToken || null;
    const { role, staffDoc } = await resolveUserRole(result.user);
    return {
      user: result.user,
      role,
      staffDoc,
      accessToken: cachedAccessToken,
    };
  } finally {
    isSigningIn = false;
  }
}

export function getAccessToken() {
  return cachedAccessToken;
}

export function clearAccessToken() {
  cachedAccessToken = null;
}

export async function signInWithOtpToken(customToken) {
  const token = String(customToken || '').trim();
  if (!token) throw new Error('Missing OTP auth token');
  const { auth } = await getFirebase();
  cachedAccessToken = null;
  return signInWithCustomToken(auth, token);
}

export async function logout() {
  const { auth } = await getFirebase();
  cachedAccessToken = null;
  await signOut(auth);
}
