import test from 'node:test';
import assert from 'node:assert/strict';

const baseUrl = process.env.AUTH_TEST_BASE_URL ?? process.env.APP_URL;
const email = process.env.AUTH_TEST_EMAIL;
const password = process.env.AUTH_TEST_PASSWORD;
const configured = Boolean(baseUrl && email && password);
const skipReason = 'Local auth fixture is not configured; set AUTH_TEST_BASE_URL, AUTH_TEST_EMAIL, and AUTH_TEST_PASSWORD against a running app.';

function endpoint(path) {
  return String(baseUrl).replace(/\/$/, '') + '/api/auth/' + path;
}

function sessionCookie(response) {
  return response.headers.get('set-cookie')?.split(';', 1)[0];
}

test('local PostgreSQL auth login, session, and logout', { skip: configured ? false : skipReason }, async () => {
  const login = await fetch(endpoint('sign-in'), {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: baseUrl },
    body: JSON.stringify({ email, password }),
  });
  assert.ok(login.ok, 'login failed with HTTP ' + login.status);
  const cookie = sessionCookie(login);
  assert.ok(cookie, 'local auth did not return a session cookie');

  const session = await fetch(endpoint('get-session'), { headers: { cookie, origin: baseUrl } });
  assert.ok(session.ok, 'session lookup failed with HTTP ' + session.status);

  const logout = await fetch(endpoint('sign-out'), {
    method: 'POST',
    headers: { cookie, origin: baseUrl },
  });
  assert.ok(logout.ok, 'logout failed with HTTP ' + logout.status);

  const afterLogout = await fetch(endpoint('get-session'), { headers: { cookie, origin: baseUrl } });
  assert.equal(afterLogout.status, 401, 'revoked session remained usable');
});

test('local auth role gate and deactivation revocation', { skip: 'Requires a running app plus an operator-controlled second staff fixture.' }, () => {
  assert.fail('Configure the operator-controlled local auth fixture before running this test.');
});
