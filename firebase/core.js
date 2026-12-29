/* Shared Firebase Web Modular SDK (Zero-Build CDN ESM) + Workspace OAuth Token Cache.
 *
 * Sign-in rule (26 Dec 2026): customer and staff sign-in asks for BASIC scopes only
 * (openid / email / profile, which Firebase adds by itself). Google shows the
 * "Google hasn't verified this app" screen for any unverified app that asks for
 * sensitive scopes, so Drive / Calendar / Tasks are requested separately, and only
 * when the user actually opens one of those features (requestWorkspaceAccess()).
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
  linkWithPopup,
  onAuthStateChanged,
  reauthenticateWithPopup,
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

/* Scopes every sign-in gets: Firebase's GoogleAuthProvider already asks Google for
 * openid/email/profile. Listed here so the rule is visible and testable. */
export const BASIC_SCOPES = Object.freeze(['openid', 'email', 'profile']);

/* Sensitive scopes (Drive, Calendar, Tasks). An unverified app that asks for these
 * shows Google's "hasn't verified this app" warning, so they are never part of
 * sign-in. requestWorkspaceAccess() asks for them only when a feature needs them. */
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
let signInProviderInstance = null;
let workspaceProviderInstance = null;
let cachedAccessToken = null;
let workspaceAccessGranted = false;
let isSigningIn = false;

/* Sign-in provider: basic scopes only, so Google never shows the unverified-app warning. */
function createSignInProvider() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return provider;
}

/* Workspace provider: used only by requestWorkspaceAccess(), never by googleSignIn().
 * No forced account prompt: when the user already allowed these scopes, Google
 * returns the token without another consent screen. */
function createWorkspaceProvider() {
  const provider = new GoogleAuthProvider();
  for (const scope of WORKSPACE_SCOPES) {
    provider.addScope(scope);
  }
  return provider;
}

export async function getFirebase() {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    const res = await fetch('/firebase-applet-config.json', { cache: 'no-store' });
    if (!res.ok) throw new Error('Unable to load Firebase configuration.');
    const cfg = await res.json();
    appInstance = getApps().length ? getApp() : initializeApp(cfg);
    authInstance = getAuth(appInstance);
    dbInstance = getFirestore(appInstance, cfg.firestoreDatabaseId);
    signInProviderInstance = createSignInProvider();
    workspaceProviderInstance = createWorkspaceProvider();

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

/* OTP staff login me email hota hi nahi - pehchan sirf token claims se aati hai
   (wahi claims jo firestore.rules ka isStaffOtp() maangta hai). Pehle email na
   hone par seedha "guest" laut jata tha, isliye /staff/ par WhatsApp OTP se
   login karne ke baad bhi dashboard khulta hi nahi tha. List yahan rules aur
   data/staff-allowlist.json ki mirror hai. */
const STAFF_OTP_PHONES = Object.freeze(['9235939809', '9336557781']);

/* Role check kabhi latak kar page na roke: har network/file read par ek saaf
 * timeout, aur error hamesha ek code ban kar caller tak pahunche. */
const ROLE_CLAIMS_TIMEOUT_MS = 6000;
const ROLE_READ_TIMEOUT_MS = 6000;
const FIREBASE_INIT_TIMEOUT_MS = 8000;

function withTimeout(promise, ms, label) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      const err = new Error(label + ' timed out after ' + ms + 'ms');
      err.code = 'app/timeout';
      reject(err);
    }, ms);
    Promise.resolve(promise).then(
      (value) => { if (settled) return; settled = true; clearTimeout(timer); resolve(value); },
      (error) => { if (settled) return; settled = true; clearTimeout(timer); reject(error); }
    );
  });
}

function roleErrorCode(err) {
  const code = String((err && (err.code || err.message)) || '');
  if (code.includes('app/timeout')) return 'timeout';
  if (code.includes('permission-denied')) return 'permission-denied';
  return 'read-failed';
}

/* OTP staff: role SIRF token claims se. Koi Firestore read nahi, isliye rules
 * publish hone se pehle bhi staff OTP login ka role sahi lagta hai. */
async function otpStaffRole(user) {
  let result = null;
  try {
    result = await withTimeout(user.getIdTokenResult(), ROLE_CLAIMS_TIMEOUT_MS, 'getIdTokenResult');
  } catch (err) {
    console.info('Role check: OTP claims unavailable (' + roleErrorCode(err) + ')');
    return { error: roleErrorCode(err) };
  }
  const claims = (result && result.claims) || {};
  const mobile = String(claims.verifiedMobile || '').replace(/\D/g, '').slice(-10);
  if (claims.otpVerified === true && STAFF_OTP_PHONES.includes(mobile)) {
    return {
      role: 'staff',
      staffDoc: {
        email: '',
        name: 'Staff ' + mobile.slice(0, 2) + 'XXXXXX' + mobile.slice(-2),
        category: 'manager',
        active: true,
        mobile,
      },
    };
  }
  return null;
}

/* Role resolution kabhi reject nahi karta: hamesha { role, staffDoc, error }.
 * error sirf tab set hota hai jab check poora na ho paaya (rules/timeout). */
export async function resolveUserRole(user) {
  if (!user) return { role: 'guest', staffDoc: null, error: null };
  if (!user.email) {
    const otpRole = await otpStaffRole(user);
    if (otpRole && otpRole.role) return { role: otpRole.role, staffDoc: otpRole.staffDoc, error: null };
    return { role: 'guest', staffDoc: null, error: (otpRole && otpRole.error) || null };
  }
  const email = normalizeEmail(user.email);
  if (user.emailVerified && isOwnerEmail(email)) {
    return { role: 'owner', staffDoc: { email, name: user.displayName || 'Owner', category: 'manager', active: true }, error: null };
  }
  try {
    const { db } = await getFirebase();
    const snap = await withTimeout(getDoc(doc(db, 'staff_allowlist', email)), ROLE_READ_TIMEOUT_MS, 'staff_allowlist read');
    if (snap.exists() && snap.data()?.active === true) {
      return { role: 'staff', staffDoc: snap.data(), error: null };
    }
    return { role: 'customer', staffDoc: null, error: null };
  } catch (err) {
    const code = roleErrorCode(err);
    // Non-staff customer par allowlist read deny hona normal hai (rules aisa hi
    // design hai); timeout ya doosri gadbad asli problem hai.
    if (code === 'permission-denied') {
      console.info('Role check: customer account');
      return { role: 'customer', staffDoc: null, error: null };
    }
    console.info('Role check failed:', code);
    return { role: 'customer', staffDoc: null, error: code };
  }
}

export async function watchAuthState(onReady) {
  let auth = null;
  try {
    auth = (await withTimeout(getFirebase(), FIREBASE_INIT_TIMEOUT_MS, 'firebase init')).auth;
  } catch (err) {
    /* Config/SDK na aaye to bhi page ka spinner na atke - saaf error state. */
    onReady({ user: null, role: 'guest', staffDoc: null, accessToken: null, roleError: roleErrorCode(err) });
    return () => {};
  }
  return onAuthStateChanged(auth, async (user) => {
    if (!user) {
      cachedAccessToken = null;
      workspaceAccessGranted = false;
      if (!isSigningIn) {
        onReady({ user: null, role: 'guest', staffDoc: null, accessToken: null, roleError: null });
      }
      return;
    }
    let resolved = { role: 'guest', staffDoc: null, error: null };
    try {
      resolved = await resolveUserRole(user);
    } catch (err) {
      resolved = { role: 'guest', staffDoc: null, error: 'read-failed' };
    }
    onReady({
      user,
      role: resolved.role,
      staffDoc: resolved.staffDoc,
      accessToken: workspaceAccessGranted ? cachedAccessToken : null,
      roleError: resolved.error || null,
    });
  });
}

/* Normal sign-in for customers and staff: basic scopes only. No Google verification
 * warning, and no Drive / Calendar / Tasks permission is asked for here. */
export async function googleSignIn() {
  const { auth } = await getFirebase();
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, signInProviderInstance);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    cachedAccessToken = credential?.accessToken || null;
    workspaceAccessGranted = false;
    const { role, staffDoc } = await resolveUserRole(result.user);
    return {
      user: result.user,
      role,
      staffDoc,
      accessToken: null,
    };
  } finally {
    isSigningIn = false;
  }
}

function workspaceAuthMessage(err) {
  const code = err && err.code;
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Google access was cancelled. Drive, Calendar and Tasks stay off until you allow them.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Your browser blocked the Google window. Allow pop-ups for this site and try again.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'This site is not allowed to open Google sign-in. Please tell the shop.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Google access is turned off for this project. Please tell the shop.';
  }
  return (err && err.message) || 'Google access could not be granted. Please try again.';
}

/* Ask for Drive / Calendar / Tasks access — only when a feature needs it.
 * Google-signed-in users get the extra consent through a re-authentication popup;
 * users signed in another way (e.g. OTP) link the Google account on the same step.
 * Returns the access token, or throws a readable error (never fails silently). */
export async function requestWorkspaceAccess() {
  const { auth } = await getFirebase();
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in first, then allow Google Drive / Calendar / Tasks access.');
  const hasGoogle = (user.providerData || []).some((p) => p.providerId === 'google.com');
  let result = null;
  try {
    result = hasGoogle
      ? await reauthenticateWithPopup(user, workspaceProviderInstance)
      : await linkWithPopup(user, workspaceProviderInstance);
  } catch (err) {
    const code = err && err.code;
    if (!hasGoogle && (code === 'auth/provider-already-linked' || code === 'auth/credential-already-in-use')) {
      try {
        result = await reauthenticateWithPopup(user, workspaceProviderInstance);
      } catch (retryErr) {
        throw new Error(workspaceAuthMessage(retryErr));
      }
    } else {
      throw new Error(workspaceAuthMessage(err));
    }
  }
  const credential = GoogleAuthProvider.credentialFromResult(result);
  cachedAccessToken = credential?.accessToken || null;
  workspaceAccessGranted = Boolean(cachedAccessToken);
  if (!workspaceAccessGranted) {
    throw new Error('Google did not return an access token. Please try again.');
  }
  return cachedAccessToken;
}

/* Kept for callers that only need "is there any Google token": the workspace token. */
export function getAccessToken() {
  return workspaceAccessGranted ? cachedAccessToken : null;
}

/* The token to use for Drive / Calendar / Tasks calls; null until the user allows it. */
export function getWorkspaceToken() {
  return workspaceAccessGranted ? cachedAccessToken : null;
}

export function hasWorkspaceAccess() {
  return workspaceAccessGranted && Boolean(cachedAccessToken);
}

export function clearAccessToken() {
  cachedAccessToken = null;
  workspaceAccessGranted = false;
}

export async function signInWithOtpToken(customToken) {
  const token = String(customToken || '').trim();
  if (!token) throw new Error('Missing OTP auth token');
  const { auth } = await getFirebase();
  cachedAccessToken = null;
  workspaceAccessGranted = false;
  return signInWithCustomToken(auth, token);
}

export async function logout() {
  const { auth } = await getFirebase();
  cachedAccessToken = null;
  workspaceAccessGranted = false;
  await signOut(auth);
}
