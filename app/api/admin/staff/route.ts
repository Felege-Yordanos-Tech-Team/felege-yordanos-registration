import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { hashPassword, isValidEmail, isValidPassword, normalizeEmail } from '@/lib/auth/server';
import { requireSuperAdmin, type StaffRole } from '@/lib/authz';
import { withUserTransaction } from '@/lib/db/server';
import { isSameOriginRequest } from '@/lib/auth/server';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: 'Cross-site request blocked.' }, { status: 403 });
  try {
    const actor = await requireSuperAdmin();
    const body = (await request.json()) as { email?: string; displayName?: string; password?: string; roles?: StaffRole[] };
    const email = normalizeEmail(String(body.email ?? ''));
    const displayName = String(body.displayName ?? '').trim().slice(0, 120);
    const password = String(body.password ?? '');
    const roles = Array.isArray(body.roles) ? [...new Set(body.roles.filter((role): role is StaffRole => role === 'data_entry' || role === 'super_admin'))] : [];
    if (!isValidEmail(email) || !displayName || !isValidPassword(password) || !roles.length) {
      return NextResponse.json({ error: 'Email, display name, password (12+ characters), and at least one valid role are required.' }, { status: 400 });
    }

    await withUserTransaction(actor.userId, async (client) => {
      await client.query(
        `select public.super_admin_create_staff($1, $2, $3, $4, $5::public.staff_role[])`,
        [randomUUID(), email, displayName, hashPassword(password), roles],
      );
    });
    return NextResponse.json({ created: true }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    const status = message === 'AUTH_REQUIRED' ? 401 : message === 'SUPER_ADMIN_REQUIRED' ? 403 : 400;
    return NextResponse.json({ error: message || 'Could not add staff.' }, { status });
  }
}
