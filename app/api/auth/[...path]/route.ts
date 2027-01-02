import { NextResponse } from 'next/server';
import { consumeLoginRateLimit } from '@/lib/db/server';
import {
  authenticate,
  clearedSessionCookieOptions,
  createSession,
  getSessionFromToken,
  isBoundedPassword,
  isSecureRequest,
  isValidEmail,
  MAX_EMAIL_BYTES,
  MAX_PASSWORD_BYTES,
  MAX_SIGN_IN_BODY_BYTES,
  normalizeEmail,
  revokeSession,
  SESSION_COOKIE_NAME,
  sessionCookieOptions,
  isSameOriginRequest,
  loginRateLimitKeys,
} from '@/lib/auth/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ path?: string[] }> };

function cookieToken(request: Request): string | undefined {
  const value = request.headers.get('cookie')?.match(/(?:^|;\s*)gubae_session=([^;]+)/)?.[1];
  return value ? decodeURIComponent(value) : undefined;
}

function sameOrigin(request: Request): boolean {
  return isSameOriginRequest(request);
}

async function readBoundedJson(request: Request): Promise<unknown> {
  const contentLength = request.headers.get('content-length');
  if (contentLength !== null) {
    if (!/^\d+$/.test(contentLength) || Number(contentLength) > MAX_SIGN_IN_BODY_BYTES) {
      throw new Error('Request body is too large.');
    }
  }

  const reader = request.body?.getReader();
  if (!reader) throw new Error('Request body is required.');
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_SIGN_IN_BODY_BYTES) {
        await reader.cancel();
        throw new Error('Request body is too large.');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return JSON.parse(new TextDecoder().decode(body));
}

async function routePath(context: RouteContext): Promise<string> {
  return (await context.params).path?.join('/') ?? '';
}

async function signIn(request: Request): Promise<Response> {
  if (!sameOrigin(request)) return NextResponse.json({ error: 'Cross-site request blocked.' }, { status: 403 });
  let body: unknown;
  try {
    body = await readBoundedJson(request);
  } catch { return NextResponse.json({ error: 'Invalid request.' }, { status: 400 }); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }
  const values = body as Record<string, unknown>;
  if (typeof values.email !== 'string' || typeof values.password !== 'string') {
    return NextResponse.json({ error: 'Email and password are required.' }, { status: 400 });
  }
  const email = normalizeEmail(values.email);
  const password = values.password;
  const secret = process.env.RATE_LIMIT_SECRET ?? (process.env.NODE_ENV === 'production' ? '' : 'local-development-rate-limit-secret');
  if (!email || !password || !isValidEmail(email) || !isBoundedPassword(password)
    || Buffer.byteLength(values.email, 'utf8') > MAX_EMAIL_BYTES
    || Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
    return NextResponse.json({ error: 'Email and password are required.' }, { status: 400 });
  }
  if (!secret) return NextResponse.json({ error: 'Sign-in is temporarily unavailable.' }, { status: 503 });
  const keyHashes = loginRateLimitKeys(email, request.headers, secret);
  if (!keyHashes) return NextResponse.json({ error: 'Sign-in is temporarily unavailable.' }, { status: 503 });
  let allowed: boolean;
  try {
    const results = await Promise.all(keyHashes.map((key) => consumeLoginRateLimit(key)));
    allowed = results.every(Boolean);
  } catch { return NextResponse.json({ error: 'Sign-in is temporarily unavailable.' }, { status: 503 }); }
  if (!allowed) return NextResponse.json({ error: 'Too many sign-in attempts.' }, { status: 429 });
  let account: { userId: string; email: string } | null;
  try { account = await authenticate(email, password); } catch { return NextResponse.json({ error: 'Sign-in is temporarily unavailable.' }, { status: 503 }); }
  if (!account) return NextResponse.json({ error: 'Invalid credentials.' }, { status: 401 });
  try {
    const session = await createSession(account.userId);
    const response = NextResponse.json({ user: { id: account.userId, email: account.email } });
    response.cookies.set(SESSION_COOKIE_NAME, session.token, sessionCookieOptions(isSecureRequest(request.headers)));
    return response;
  } catch { return NextResponse.json({ error: 'Sign-in is temporarily unavailable.' }, { status: 503 }); }
}

async function signOut(request: Request): Promise<Response> {
  if (!sameOrigin(request)) return NextResponse.json({ error: 'Cross-site request blocked.' }, { status: 403 });
  try { await revokeSession(cookieToken(request)); } catch { return NextResponse.json({ error: 'Could not revoke session.' }, { status: 503 }); }
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE_NAME, '', clearedSessionCookieOptions(isSecureRequest(request.headers)));
  return response;
}

async function currentSession(request: Request): Promise<Response> {
  const session = await getSessionFromToken(cookieToken(request));
  return session
    ? NextResponse.json({ user: { id: session.userId, email: session.email }, expiresAt: session.expiresAt.toISOString() })
    : NextResponse.json({ user: null }, { status: 401 });
}

export async function POST(request: Request, context: RouteContext) {
  const path = await routePath(context);
  if (path === 'sign-in') return signIn(request);
  if (path === 'sign-out') return signOut(request);
  return NextResponse.json({ error: 'Not found.' }, { status: 404 });
}

export async function GET(request: Request, context: RouteContext) {
  const path = await routePath(context);
  return path === 'get-session' || path === 'session' ? currentSession(request) : NextResponse.json({ error: 'Not found.' }, { status: 404 });
}

export async function DELETE(request: Request, context: RouteContext) {
  return (await routePath(context)) === 'sign-out' ? signOut(request) : NextResponse.json({ error: 'Not found.' }, { status: 404 });
}
