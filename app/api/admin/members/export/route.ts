import { requireSuperAdmin } from '@/lib/authz';
import { withUserTransaction } from '@/lib/db/server';
import { listMemberRecords } from '@/lib/server/member-directory';
import { buildMembersCsv } from '@/lib/csv';
import type { MemberFilter } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  let staff;
  try { staff = await requireSuperAdmin(); }
  catch (error) {
    const denied = error instanceof Error && error.message === 'SUPER_ADMIN_REQUIRED';
    return Response.json({ error: denied ? 'Super-admin access required.' : 'Authentication required.' }, { status: denied ? 403 : 401, headers: { 'Cache-Control': 'no-store, private' } });
  }
  try {
    const url = new URL(request.url);
    const cohort = url.searchParams.get('cohortYearEC');
    const filter: MemberFilter = {
      search: url.searchParams.get('search')?.slice(0, 160) ?? '',
      status: ['Active', 'Inactive'].includes(url.searchParams.get('status') ?? '') ? (url.searchParams.get('status') as 'Active' | 'Inactive') : 'All',
      membershipType: url.searchParams.get('membershipType')?.slice(0, 120) ?? '',
      registrationType: url.searchParams.get('registrationType')?.slice(0, 120) ?? '',
      cohortYearEC: cohort && /^\d{4}$/.test(cohort) ? Number(cohort) : '',
      gubaeAttendance: ['yes', 'no', 'not_sure'].includes(url.searchParams.get('gubaeAttendance') ?? '') ? (url.searchParams.get('gubaeAttendance') as 'yes' | 'no' | 'not_sure') : 'All',
      onlyWithUnverifiedOptions: url.searchParams.get('onlyWithUnverifiedOptions') === 'true',
    };
    const result = await withUserTransaction(staff.userId, (client) => listMemberRecords(client, filter, true));
    if (result.total > result.items.length) {
      return Response.json(
        { error: 'Export is limited to 10,000 records. Narrow the filters and try again.' },
        { status: 413, headers: { 'Cache-Control': 'no-store, private' } },
      );
    }
    return new Response(buildMembersCsv(result.items), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="felege-yordanos-members.csv"',
        'Cache-Control': 'no-store, private',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return Response.json({ error: 'Could not export member records.' }, { status: 500, headers: { 'Cache-Control': 'no-store, private' } });
  }
}
