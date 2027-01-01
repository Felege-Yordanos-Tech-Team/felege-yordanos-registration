import test from 'node:test';
import assert from 'node:assert/strict';

const baseUrl = process.env.NEON_AUTH_TEST_BASE_URL;
const email = process.env.TEST_AUTH_EMAIL;
const password = process.env.TEST_AUTH_PASSWORD;
const appOrigin = process.env.APP_URL ?? 'http://localhost:3000';
const configured = Boolean(baseUrl && email && password);
const skipReason = 'Live Neon Auth credentials are not configured; run this suite against the Neon dev branch.';

function endpoint(path) {
  return `${baseUrl?.replace(/\/$/, '')}/${path}`;
}

test('Neon Managed Auth login, session, and logout', { skip: configured ? false : skipReason }, async () => {
  const login = await fetch(endpoint('sign-in/email'), {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: appOrigin },
    body: JSON.stringify({ email, password, rememberMe: false }),
  });
  assert.ok(login.ok, `login failed with HTTP ${login.status}`);
  const cookie = login.headers.get('set-cookie')?.split(';', 1)[0];
  assert.ok(cookie, 'Neon Auth did not return a session cookie');

  const session = await fetch(endpoint('get-session'), { headers: { cookie, origin: appOrigin } });
  assert.ok(session.ok, `session lookup failed with HTTP ${session.status}`);

  const logout = await fetch(endpoint('sign-out'), {
    method: 'POST',
    headers: { cookie, origin: appOrigin },
  });
  assert.ok(logout.ok, `logout failed with HTTP ${logout.status}`);
});

test('application role gate and deactivation revocation', { skip: 'Requires a live deployed app, two staff accounts, and an operator-controlled deactivation test fixture.' }, () => {
  assert.fail('This test requires the deployed app fixture described in SECURITY.md.');
});
