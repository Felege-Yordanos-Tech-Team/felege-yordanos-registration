import { cookies, headers } from 'next/headers';
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { queryAuth } from '@/lib/db/server';

export const SESSION_COOKIE_NAME = 'gubae_session';
export const SESSION_TTL_SECONDS = 4 * 60 * 60;
export const MAX_EMAIL_BYTES = 160;
export const MAX_PASSWORD_BYTES = 1024;
export const MAX_NEXT_PATH_BYTES = 2048;
export const MAX_SIGN_IN_BODY_BYTES = 4096;
const SCRYPT_N = 32_768;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEY_LENGTH = 64;
const SCRYPT_MAXMEM = 64 * 1024 * 1024;
const DUMMY_SALT = Buffer.alloc(16, 0);

export interface LocalSession { userId: string; email: string; expiresAt: Date }

export function normalizeEmail(value: string): string { return value.trim().toLowerCase(); }

export function isValidEmail(value: string): boolean {
  return value.length <= MAX_EMAIL_BYTES
    && Buffer.byteLength(value, 'utf8') <= MAX_EMAIL_BYTES
    && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function isBoundedPassword(value: string): boolean {
  return Buffer.byteLength(value, 'utf8') <= MAX_PASSWORD_BYTES;
}

export function isValidPassword(value: string): boolean {
  return value.length >= 12 && isBoundedPassword(value);
}

export function getBoundedFormValue(formData: FormData, name: string, maxBytes: number): string | null {
  const value = formData.get(name);
  if (typeof value !== 'string' || Buffer.byteLength(value, 'utf8') > maxBytes) return null;
  return value;
}

function derivePassword(password: string, salt: Buffer): Buffer {
  return scryptSync(password, salt, SCRYPT_KEY_LENGTH, {
    N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P, maxmem: SCRYPT_MAXMEM,
  });
}

export function hashPassword(password: string): string {
  if (!isValidPassword(password)) throw new Error('Password must be at least 12 characters.');
  const salt = randomBytes(16);
  const derived = derivePassword(password, salt);
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('base64url')}$${derived.toString('base64url')}`;
}

const DUMMY_PASSWORD_HASH = (() => {
  const derived = derivePassword('invalid-local-auth-password', DUMMY_SALT);
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${DUMMY_SALT.toString('base64url')}$${derived.toString('base64url')}`;
})();

export function verifyPassword(password: string, encodedHash: string | null | undefined): boolean {
  const boundedPassword = isBoundedPassword(password);
  const parts = (encodedHash || '').split('$');
  const [, n, r, p, encodedSalt, encodedDerived] = parts;
  const salt = encodedSalt ? Buffer.from(encodedSalt, 'base64url') : Buffer.alloc(0);
  const expected = encodedDerived ? Buffer.from(encodedDerived, 'base64url') : Buffer.alloc(0);
  const valid = parts.length === 6 && Number(n) === SCRYPT_N && Number(r) === SCRYPT_R
    && Number(p) === SCRYPT_P && salt.length === 16 && expected.length === SCRYPT_KEY_LENGTH;
  const actual = derivePassword(boundedPassword ? password : 'invalid-local-auth-password', valid ? salt : DUMMY_SALT);
  const comparison = valid ? expected : Buffer.from(DUMMY_PASSWORD_HASH.split('$').at(-1)!, 'base64url');
  return boundedPassword && actual.length === comparison.length && timingSafeEqual(actual, comparison) && valid;
}

export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

export function safeNextPath(value: string | null | undefined): string {
  if (!value || Buffer.byteLength(value, 'utf8') > MAX_NEXT_PATH_BYTES
    || !value.startsWith('/') || value.startsWith('//') || value.includes('\\') || /[\u0000-\u001f]/.test(value)) return '/admin';
  return value;
}

export function isSecureRequest(requestHeaders: Headers): boolean {
  if (process.env.NODE_ENV === 'production') return true;
  try {
    if (process.env.APP_URL && new URL(process.env.APP_URL).protocol === 'https:') return true;
  } catch { return false; }
  return requestHeaders.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase() === 'https';
}

export function loginRateLimitKeys(email: string, requestHeaders: Headers, secret: string): string[] | null {
  const trustedProxy = process.env.TRUSTED_PROXY === 'true';
  if (process.env.NODE_ENV === 'production' && !trustedProxy) return null;
  const clientAddress = trustedProxy
    ? requestHeaders.get('x-real-ip')?.trim() || requestHeaders.get('x-forwarded-for')?.split(',')[0]?.trim()
    : 'local-development';
  if (!clientAddress || clientAddress.length > 128) return null;
  return [
    createHash('sha256').update(`${secret}:email-ip:${email}:${clientAddress}`).digest('hex'),
    createHash('sha256').update(`${secret}:ip:${clientAddress}`).digest('hex'),
  ];
}

export function isSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  try {
    const configuredOrigin = process.env.APP_URL?.trim();
    const expectedOrigin = configuredOrigin ? new URL(configuredOrigin).origin : new URL(request.url).origin;
    return new URL(origin).origin === expectedOrigin;
  } catch { return false; }
}

export function sessionCookieOptions(secure: boolean) {
  return { httpOnly: true, sameSite: 'lax' as const, secure, path: '/', maxAge: SESSION_TTL_SECONDS };
}

export function clearedSessionCookieOptions(secure: boolean) {
  return { ...sessionCookieOptions(secure), maxAge: 0 };
}

export async function authenticate(email: string, password: string): Promise<{ userId: string; email: string } | null> {
  const rows = await queryAuth<{ user_id: string; email: string; password_hash: string; active: boolean }>(
    'select * from public.local_auth_lookup($1)', [normalizeEmail(email)],
  );
  const account = rows[0];
  const passwordMatches = verifyPassword(password, account?.password_hash ?? DUMMY_PASSWORD_HASH);
  if (!account || !account.active || !passwordMatches) return null;
  return { userId: account.user_id, email: account.email };
}

export async function createSession(userId: string): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000);
  await queryAuth('select public.local_auth_create_session($1, $2, $3::timestamptz)', [userId, hashSessionToken(token), expiresAt.toISOString()]);
  return { token, expiresAt };
}

export async function getSessionFromToken(token: string | null | undefined): Promise<LocalSession | null> {
  if (!token || !/^[A-Za-z0-9_-]{40,64}$/.test(token)) return null;
  const rows = await queryAuth<{ user_id: string; email: string; expires_at: string }>(
    'select * from public.local_auth_get_session($1)', [hashSessionToken(token)],
  );
  const session = rows[0];
  return session ? { userId: session.user_id, email: session.email, expiresAt: new Date(session.expires_at) } : null;
}

export async function getSession(): Promise<LocalSession | null> {
  const cookieStore = await cookies();
  return getSessionFromToken(cookieStore.get(SESSION_COOKIE_NAME)?.value);
}

export async function setSessionCookie(token: string): Promise<void> {
  const requestHeaders = await headers();
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, sessionCookieOptions(isSecureRequest(requestHeaders)));
}

export async function revokeSession(token: string | null | undefined): Promise<void> {
  if (!token || !/^[A-Za-z0-9_-]{40,64}$/.test(token)) return;
  await queryAuth('select public.local_auth_revoke_session($1)', [hashSessionToken(token)]);
}

export async function revokeUserSessions(userId: string): Promise<void> {
  await queryAuth('select public.local_auth_revoke_user_sessions($1)', [userId]);
}
