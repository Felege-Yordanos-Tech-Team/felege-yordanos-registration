'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { createHash } from 'node:crypto';
import { auth } from '@/lib/auth/server';
import { consumeLoginRateLimit } from '@/lib/db/server';

export async function requestPasswordReset(formData: FormData): Promise<void> {
  const email = String(formData.get('email') ?? '').trim().toLowerCase();
  if (!email) redirect('/auth/reset-password?error=missing-email');
  const requestHeaders = await headers();
  const address = requestHeaders.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  const rateLimitSecret = process.env.RATE_LIMIT_SECRET ?? (process.env.NODE_ENV === 'production' ? '' : 'local-development-rate-limit-secret');
  if (!rateLimitSecret) redirect('/auth/reset-password?error=send-failed');
  const keyHash = createHash('sha256').update(`${rateLimitSecret}:reset:${email}:${address}`).digest('hex');
  if (!(await consumeLoginRateLimit(keyHash))) redirect('/auth/reset-password?error=send-failed');
  const origin = process.env.APP_URL ?? `${requestHeaders.get('x-forwarded-proto') ?? 'http'}://${requestHeaders.get('host') ?? 'localhost:3000'}`;
  const { error } = await auth.requestPasswordReset({
    email,
    redirectTo: `${origin}/auth/reset-password`,
  });
  if (error) redirect('/auth/reset-password?error=send-failed');
  redirect('/auth/reset-password?sent=1');
}

export async function resetPassword(formData: FormData): Promise<void> {
  const token = String(formData.get('token') ?? '');
  const password = String(formData.get('password') ?? '');
  if (!token || password.length < 12) redirect('/auth/reset-password?error=invalid-link');
  const { error } = await auth.resetPassword({ newPassword: password, token });
  if (error) redirect('/auth/reset-password?error=invalid-link');
  redirect('/auth/sign-in?reset=1');
}
