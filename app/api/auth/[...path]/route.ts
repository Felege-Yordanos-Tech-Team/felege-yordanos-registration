import { NextResponse } from 'next/server';
import { consumeLoginRateLimit } from '@/lib/db/server';
import {
  authenticate,
  clearedSessionCookieOptions,
  createSession,
  getSessionFromToken,
  isSecureRequest,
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

async function routePath(context: RouteContext): Promise<string> {
  return (await context.params).path?.join('/') ?? '';
}

async function signIn(request: Request): Promise<Response> {
  if (!sameOrigin(request)) return NextResponse.json({ error: 'Cross-site request blocked.' }, { status: 403 });
  let body: { email?: unknown; password?: unknown };
  try { body = await request.json() as { email?: unknown; password?: unknown }; } catch { return NextResponse.json({ error: 'Invalid request.' }, { status: 400 }); }
  const email = normalizeEmail(String(body.email ?? ''));
  const password = String(body.password ?? '');
  const secret = process.env.RATE_LIMIT_SECRET ?? (process.env.NODE_ENV === 'production' ? '' : 'local-development-rate-limit-secret');
  if (!email || !password || email.length > 160) return NextResponse.json({ error: 'Email and password are required.' }, { status: 400 });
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
