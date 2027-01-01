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
    const contentLength = Number(request.headers.get('content-length') ?? 0);
    if (contentLength > 16_384) return NextResponse.json({ error: 'Request is too large.' }, { status: 413 });
    let body: { email?: unknown; displayName?: unknown; password?: unknown; roles?: unknown };
    try {
      body = (await request.json()) as { email?: unknown; displayName?: unknown; password?: unknown; roles?: unknown };
    } catch {
      return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
    }
    const email = normalizeEmail(String(body.email ?? ''));
    const displayName = String(body.displayName ?? '').trim().slice(0, 120);
    const password = String(body.password ?? '');
    const rawRoles = Array.isArray(body.roles) ? body.roles : [];
    const roles = [...new Set(rawRoles.filter((role): role is StaffRole => role === 'data_entry' || role === 'super_admin'))];
    if (rawRoles.length !== roles.length || !isValidEmail(email) || !displayName || !isValidPassword(password) || !roles.length) {
      return NextResponse.json({ error: 'Email, display name, password (12+ characters), and at least one valid role are required.' }, { status: 400 });
    }
    const passwordHash = hashPassword(password);

    await withUserTransaction(actor.userId, async (client) => {
      await client.query(
        `select public.super_admin_create_staff($1, $2, $3, $4, $5::public.staff_role[])`,
        [randomUUID(), email, displayName, passwordHash, roles],
      );
    });
    return NextResponse.json({ created: true }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (message === 'AUTH_REQUIRED') return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    if (message === 'SUPER_ADMIN_REQUIRED') return NextResponse.json({ error: 'Super-admin access required.' }, { status: 403 });
    if (message.includes('already exists')) return NextResponse.json({ error: 'An account with that email already exists.' }, { status: 409 });
    console.error('Staff account creation failed:', error);
    return NextResponse.json({ error: 'Could not create the staff account.' }, { status: 500 });
  }
}
