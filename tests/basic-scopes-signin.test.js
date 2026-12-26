'use strict';
// Google sign-in asks for basic scopes only (owner's report 26 Dec 2026 14:37).
// The unverified-app screen ("Google hasn't verified this app") appears because
// sign-in used to request Drive / Calendar / Tasks. Those sensitive scopes now live
// behind requestWorkspaceAccess() and are asked for only when a feature needs them.
// This is a static check, like the other Apps Script / page tests in this folder.
const fs = require('node:fs');
const assert = require('node:assert/strict');

const core = fs.readFileSync('firebase/core.js', 'utf8');
const customer = fs.readFileSync('customer/customer.js', 'utf8');
const staff = fs.readFileSync('staff/staff.js', 'utf8');
const driveBridge = fs.readFileSync('tools/drive-bridge.js', 'utf8');

function fnBody(src, name) {
  const start = src.indexOf('function ' + name);
  assert.ok(start > -1, 'function not found: ' + name);
  // Walk braces from the first '{' after the name.
  const open = src.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < src.length; i += 1) {
    if (src[i] === '{') depth += 1;
    else if (src[i] === '}') {
      depth -= 1;
      if (depth === 0) return src.slice(open, i + 1);
    }
  }
  throw new Error('unbalanced braces in ' + name);
}

// --- 1. The sign-in provider asks for nothing beyond the basic scopes ---
const signInProvider = fnBody(core, 'createSignInProvider');
assert(!signInProvider.includes('addScope'), 'sign-in provider adds no scope');
assert(!signInProvider.includes('WORKSPACE_SCOPES'), 'sign-in provider never touches WORKSPACE_SCOPES');
assert(/new GoogleAuthProvider\(\)/.test(signInProvider), 'sign-in provider is a plain GoogleAuthProvider');

// --- 2. googleSignIn() uses that provider and returns no workspace token ---
const signIn = fnBody(core, 'googleSignIn');
assert(signIn.includes('signInProviderInstance'), 'googleSignIn uses the basic provider');
assert(!signIn.includes('workspaceProviderInstance'), 'googleSignIn never uses the workspace provider');
assert(!signIn.includes('WORKSPACE_SCOPES'), 'googleSignIn never asks for workspace scopes');
assert(/workspaceAccessGranted = false/.test(signIn), 'sign-in resets the workspace grant');

// --- 3. Sensitive scopes stay defined, and only the workspace provider adds them ---
for (const scope of [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/calendar',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/tasks',
  'https://www.googleapis.com/auth/tasks.readonly',
]) {
  assert(core.includes(scope), 'scope still declared for on-demand access: ' + scope);
}
const workspaceProvider = fnBody(core, 'createWorkspaceProvider');
assert(workspaceProvider.includes('WORKSPACE_SCOPES'), 'workspace provider adds WORKSPACE_SCOPES');
assert(workspaceProvider.includes('addScope'), 'workspace provider adds scopes');

// --- 4. On-demand access is a separate, explicit step ---
const request = fnBody(core, 'requestWorkspaceAccess');
assert(/reauthenticateWithPopup|linkWithPopup/.test(request), 'on-demand access uses an explicit popup');
assert(request.includes('workspaceProviderInstance'), 'on-demand access uses the workspace provider');
assert(/workspaceAccessGranted = Boolean/.test(request), 'a successful grant is recorded');
assert(/popup-closed-by-user/.test(core), 'a cancelled popup gets a readable message');

// --- 5. Feature code reads the workspace token, never the bare sign-in token ---
for (const [name, src] of [['customer', customer], ['staff', staff], ['tools/drive-bridge', driveBridge]]) {
  assert(!src.includes('getAccessToken'), name + ' no longer uses getAccessToken');
  assert(src.includes('getWorkspaceToken'), name + ' reads the workspace token');
  assert(src.includes('requestWorkspaceAccess'), name + ' asks for access on demand');
  assert(src.includes('grantWorkspaceAccess') || name === 'tools/drive-bridge',
    name + ' routes the button through the shared grant helper');
}

// --- 6. No-access states are explained, not silent ---
assert(/driveNeedAccess/.test(customer) && /tasksNeedAccess/.test(customer), 'customer explains missing Drive / Tasks access');
assert(/calNeedAccess/.test(staff), 'staff explains missing Calendar access');
assert(/cal-reconnect/.test(fs.readFileSync('customer/index.html', 'utf8')), 'customer page has a calendar access button');

console.log('basic-scopes sign-in: basic provider, on-demand workspace access, readable no-access states (test passed)');
