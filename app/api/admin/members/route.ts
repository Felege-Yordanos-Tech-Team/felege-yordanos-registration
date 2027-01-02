import { NextResponse } from 'next/server';
import { getStaffContext } from '@/lib/authz';
import { withUserTransaction } from '@/lib/db/server';
import { getMemberStats, listMemberRecords } from '@/lib/server/member-directory';
import type { MemberFilter } from '@/lib/types';

export const dynamic = 'force-dynamic';

function response(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store, private' } });
}

export async function GET(request: Request) {
  const staff = await getStaffContext();
  if (!staff) return response({ error: 'Authentication required.' }, 401);
  try {
    const url = new URL(request.url);
    const page = Number(url.searchParams.get('page') ?? 1);
    const pageSize = Number(url.searchParams.get('pageSize') ?? 20);
    const cohort = url.searchParams.get('cohortYearEC');
    const filter: MemberFilter = {
      page: Number.isFinite(page) ? page : 1,
      pageSize: Number.isFinite(pageSize) ? pageSize : 20,
      search: url.searchParams.get('search')?.slice(0, 160) ?? '',
      status: ['All', 'Active', 'Inactive'].includes(url.searchParams.get('status') ?? '')
        ? (url.searchParams.get('status') as MemberFilter['status']) : 'All',
      membershipType: url.searchParams.get('membershipType')?.slice(0, 120) ?? '',
      registrationType: url.searchParams.get('registrationType')?.slice(0, 120) ?? '',
      cohortYearEC: cohort && /^\d{4}$/.test(cohort) ? Number(cohort) : '',
      gubaeAttendance: ['All', 'yes', 'no', 'not_sure'].includes(url.searchParams.get('gubaeAttendance') ?? '')
        ? (url.searchParams.get('gubaeAttendance') as MemberFilter['gubaeAttendance']) : 'All',
      onlyWithUnverifiedOptions: url.searchParams.get('onlyWithUnverifiedOptions') === 'true',
    };
    const result = await withUserTransaction(staff.userId, async (client) => {
      const [members, stats] = await Promise.all([
        listMemberRecords(client, filter),
        url.searchParams.get('includeStats') === 'true' ? getMemberStats(client) : Promise.resolve(undefined),
      ]);
      return { ...members, stats };
    });
    return response(result);
  } catch {
    return response({ error: 'Could not load member records.' }, 500);
  }
}
