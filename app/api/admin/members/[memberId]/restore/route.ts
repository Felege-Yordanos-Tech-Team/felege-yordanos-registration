import { NextResponse } from 'next/server';
import { getStaffContext } from '@/lib/authz';
import { isSameOriginRequest } from '@/lib/auth/server';
import { withUserTransaction } from '@/lib/db/server';

export const dynamic = 'force-dynamic';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const response = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store, private' } });

export async function POST(request: Request, { params }: { params: Promise<{ memberId: string }> }) {
  if (!isSameOriginRequest(request)) return response({ error: 'Invalid request origin.' }, 403);
  const staff = await getStaffContext();
  if (!staff) return response({ error: 'Authentication required.' }, 401);
  if (!staff.roles.includes('super_admin')) return response({ error: 'Super-admin access required.' }, 403);
  const { memberId } = await params;
  if (!UUID.test(memberId)) return response({ error: 'Member not found in trash.' }, 404);
  try {
    await withUserTransaction(staff.userId, (client) => client.query(
      'select public.super_admin_restore_member($1::uuid)', [memberId],
    ));
    return response({ restored: true });
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (code === '42501') return response({ error: 'Super-admin access required.' }, 403);
    if (code === 'P0001' && error instanceof Error && error.message.includes('purge')) return response({ error: 'This member is being permanently deleted and cannot be restored.' }, 409);
    if (code === 'P0001' && error instanceof Error && error.message.includes('trash')) return response({ error: 'Member not found in trash.' }, 404);
    return response({ error: 'Could not restore the member record.' }, 500);
  }
}
