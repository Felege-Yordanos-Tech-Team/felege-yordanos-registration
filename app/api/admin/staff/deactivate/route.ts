import { NextResponse } from 'next/server';
import { admin } from '@/lib/auth/server';
import { requireSuperAdmin } from '@/lib/authz';
import { withUserTransaction } from '@/lib/db/server';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const actor = await requireSuperAdmin();
    const body = (await request.json()) as { userId?: string; reason?: string };
    const userId = String(body.userId ?? '').trim();
    if (!userId || userId === actor.userId) return NextResponse.json({ error: 'A super_admin cannot deactivate their own account.' }, { status: 400 });

    await withUserTransaction(actor.userId, async (client) => {
      await client.query(`select public.super_admin_deactivate_staff($1, $2)`, [userId, String(body.reason ?? '').slice(0, 200) || null]);
    });

    const revoked = await admin.revokeUserSessions({ userId });
    if (revoked.error) {
      return NextResponse.json({ error: 'Staff access is blocked, but Neon Auth session revocation failed. Retry revocation immediately.' }, { status: 502 });
    }
    return NextResponse.json({ deactivated: true, sessionsRevoked: true });
  } catch (error) {
    const status = error instanceof Error && error.message === 'SUPER_ADMIN_REQUIRED' ? 403 : 400;
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Could not deactivate staff.' }, { status });
  }
}
