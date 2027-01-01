'use server';

import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { consumeLoginRateLimit } from '@/lib/db/server';
import { authenticate, createSession, isValidEmail, loginRateLimitKeys, normalizeEmail, safeNextPath, setSessionCookie } from '@/lib/auth/server';

export async function signIn(formData: FormData): Promise<void> {
  const email = normalizeEmail(String(formData.get('email') ?? ''));
  const password = String(formData.get('password') ?? '');
  const safeNext = safeNextPath(String(formData.get('next') ?? '/admin'));
  if (!isValidEmail(email)) redirect(`/auth/sign-in?error=sign-in&next=${encodeURIComponent(safeNext)}`);
  const rateLimitSecret = process.env.RATE_LIMIT_SECRET ?? (process.env.NODE_ENV === 'production' ? '' : 'local-development-rate-limit-secret');
  if (!rateLimitSecret) redirect(`/auth/sign-in?error=sign-in&next=${encodeURIComponent(safeNext)}`);
  const requestHeaders = await headers();
  const keyHashes = loginRateLimitKeys(email, requestHeaders, rateLimitSecret);
  if (!keyHashes) redirect(`/auth/sign-in?error=sign-in&next=${encodeURIComponent(safeNext)}`);
  let loginAllowed = false;
  try {
    const results = await Promise.all(keyHashes.map((keyHash) => consumeLoginRateLimit(keyHash)));
    loginAllowed = results.every(Boolean);
  } catch {
    redirect(`/auth/sign-in?error=sign-in&next=${encodeURIComponent(safeNext)}`);
  }
  if (!loginAllowed) redirect(`/auth/sign-in?error=rate-limit&next=${encodeURIComponent(safeNext)}`);
  let account: { userId: string; email: string } | null = null;
  try { account = await authenticate(email, password); } catch { redirect(`/auth/sign-in?error=sign-in&next=${encodeURIComponent(safeNext)}`); }
  if (!account) redirect(`/auth/sign-in?error=sign-in&next=${encodeURIComponent(safeNext)}`);
  try {
    const session = await createSession(account.userId);
    await setSessionCookie(session.token);
  } catch { redirect(`/auth/sign-in?error=sign-in&next=${encodeURIComponent(safeNext)}`); }
  redirect(safeNext);
}

