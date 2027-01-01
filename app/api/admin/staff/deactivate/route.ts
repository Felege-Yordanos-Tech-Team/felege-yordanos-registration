import { NextResponse } from 'next/server';
import { isSameOriginRequest } from '@/lib/auth/server';
import { requireSuperAdmin } from '@/lib/authz';
import { withUserTransaction } from '@/lib/db/server';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: 'Cross-site request blocked.' }, { status: 403 });
  try {
    const actor = await requireSuperAdmin();
    const body = (await request.json()) as { userId?: string; reason?: string };
    const userId = String(body.userId ?? '').trim();
    if (!userId || userId === actor.userId) return NextResponse.json({ error: 'A super_admin cannot deactivate their own account.' }, { status: 400 });

    await withUserTransaction(actor.userId, async (client) => {
      await client.query(`select public.super_admin_deactivate_staff($1, $2)`, [userId, String(body.reason ?? '').slice(0, 200) || null]);
    });

    return NextResponse.json({ deactivated: true, sessionsRevoked: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    const status = message === 'AUTH_REQUIRED' ? 401 : message === 'SUPER_ADMIN_REQUIRED' ? 403 : 400;
    return NextResponse.json({ error: message || 'Could not deactivate staff.' }, { status });
  }
}
