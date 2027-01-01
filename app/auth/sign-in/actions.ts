'use server';

import { createHash } from 'node:crypto';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { consumeLoginRateLimit } from '@/lib/db/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export async function signIn(formData: FormData): Promise<void> {
  const email = String(formData.get('email') ?? '').trim();
  const password = String(formData.get('password') ?? '');
  const nextPath = String(formData.get('next') ?? '/admin');
  const safeNext = nextPath.startsWith('/') && !nextPath.startsWith('//') ? nextPath : '/admin';
  const requestHeaders = await headers();
  const address = requestHeaders.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  const rateLimitSecret = process.env.RATE_LIMIT_SECRET ?? (process.env.NODE_ENV === 'production' ? '' : 'local-development-rate-limit-secret');
  if (!rateLimitSecret) redirect(`/auth/sign-in?error=sign-in&next=${encodeURIComponent(safeNext)}`);
  const keyHash = createHash('sha256').update(`${rateLimitSecret}:${email.toLowerCase()}:${address}`).digest('hex');
  let loginAllowed = false;
  try {
    loginAllowed = await consumeLoginRateLimit(keyHash);
  } catch {
    redirect(`/auth/sign-in?error=sign-in&next=${encodeURIComponent(safeNext)}`);
  }
  if (!loginAllowed) redirect(`/auth/sign-in?error=rate-limit&next=${encodeURIComponent(safeNext)}`);
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) redirect(`/auth/sign-in?error=sign-in&next=${encodeURIComponent(safeNext)}`);
  redirect(safeNext);
}

