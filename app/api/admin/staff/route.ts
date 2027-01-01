import { randomBytes } from 'node:crypto';
import { headers } from 'next/headers';
import { NextResponse } from 'next/server';
import { admin, auth } from '@/lib/auth/server';
import { requireSuperAdmin, type StaffRole } from '@/lib/authz';
import { withUserTransaction } from '@/lib/db/server';

export const dynamic = 'force-dynamic';

function validEmail(value: string): boolean {
  return value.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export async function POST(request: Request) {
  let createdUserId: string | undefined;
  try {
    const actor = await requireSuperAdmin();
    const body = (await request.json()) as { email?: string; displayName?: string; roles?: StaffRole[] };
    const email = String(body.email ?? '').trim().toLowerCase();
    const displayName = String(body.displayName ?? '').trim().slice(0, 120);
    const roles = Array.isArray(body.roles) ? body.roles.filter((role): role is StaffRole => role === 'data_entry' || role === 'super_admin') : [];
    if (!validEmail(email) || !displayName || !roles.length) {
      return NextResponse.json({ error: 'Email, display name, and at least one valid role are required.' }, { status: 400 });
    }

    const created = await admin.createUser({
      email,
      name: displayName,
      password: randomBytes(32).toString('base64url'),
      role: 'user',
    });
    if (created.error || !created.data?.user) throw new Error('Managed Neon Auth could not create the staff account.');
    createdUserId = created.data.user.id;

    if (roles.includes('super_admin')) {
      const managedRole = await admin.setRole({ userId: createdUserId, role: 'admin' });
      if (managedRole.error) throw new Error('Managed Neon Auth could not grant the required admin capability.');
    }

    const requestHeaders = await headers();
    const origin = process.env.APP_URL ?? `${requestHeaders.get('x-forwarded-proto') ?? 'http'}://${requestHeaders.get('host') ?? 'localhost:3000'}`;
    const reset = await auth.requestPasswordReset({ email, redirectTo: `${origin}/auth/reset-password` });
    if (reset.error) throw new Error('Staff account created, but the password-reset email could not be sent.');

    await withUserTransaction(actor.userId, async (client) => {
      await client.query(
        `select public.super_admin_upsert_staff($1, $2, $3::public.staff_role[])`,
        [createdUserId, displayName, roles],
      );
    });
    return NextResponse.json({ userId: createdUserId, passwordResetEmailSent: true }, { status: 201 });
  } catch (error) {
    if (createdUserId) await admin.removeUser({ userId: createdUserId }).catch(() => undefined);
    const status = error instanceof Error && error.message === 'SUPER_ADMIN_REQUIRED' ? 403 : 400;
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Could not add staff.' }, { status });
  }
}
