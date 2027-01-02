import { NextResponse } from 'next/server';
import { getStaffContext } from '@/lib/authz';
import { withUserTransaction } from '@/lib/db/server';
import { getMemberStats } from '@/lib/server/member-directory';

export const dynamic = 'force-dynamic';

export async function GET() {
  const staff = await getStaffContext();
  if (!staff) return NextResponse.json({ error: 'Authentication required.' }, { status: 401, headers: { 'Cache-Control': 'no-store, private' } });
  try {
    const stats = await withUserTransaction(staff.userId, getMemberStats);
    return NextResponse.json(stats, { headers: { 'Cache-Control': 'no-store, private' } });
  } catch {
    return NextResponse.json({ error: 'Could not load member statistics.' }, { status: 500, headers: { 'Cache-Control': 'no-store, private' } });
  }
}
