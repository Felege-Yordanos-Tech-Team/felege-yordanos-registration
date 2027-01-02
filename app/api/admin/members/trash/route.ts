import { NextResponse } from 'next/server';
import { getStaffContext } from '@/lib/authz';
import { withUserTransaction } from '@/lib/db/server';
import { listTrashMemberRecords } from '@/lib/server/member-directory';

export const dynamic = 'force-dynamic';

function response(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store, private' } });
}

export async function GET(request: Request) {
  const staff = await getStaffContext();
  if (!staff) return response({ error: 'Authentication required.' }, 401);
  if (!staff.roles.includes('super_admin')) return response({ error: 'Super-admin access required.' }, 403);
  try {
    const url = new URL(request.url);
    const page = Number(url.searchParams.get('page') ?? 1);
    const pageSize = Number(url.searchParams.get('pageSize') ?? 20);
    const result = await withUserTransaction(staff.userId, (client) => listTrashMemberRecords(client, {
      search: url.searchParams.get('search')?.slice(0, 160) ?? '',
      page: Number.isFinite(page) ? page : 1,
      pageSize: Number.isFinite(pageSize) ? pageSize : 20,
    }));
    return response(result);
  } catch {
    return response({ error: 'Could not load trashed member records.' }, 500);
  }
}
