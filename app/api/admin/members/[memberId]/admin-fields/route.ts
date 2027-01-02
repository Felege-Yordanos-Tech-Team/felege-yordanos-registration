import { NextResponse } from 'next/server';
import { requireSuperAdmin } from '@/lib/authz';
import { isSameOriginRequest } from '@/lib/auth/server';
import { withUserTransaction } from '@/lib/db/server';
import { getMemberRecord } from '@/lib/server/member-directory';
import type { UpdateAdminFieldsInput } from '@/lib/types';
import { readJsonBody, RequestBodyTooLargeError } from '@/lib/server/request-json';

export const dynamic = 'force-dynamic';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const response = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store, private' } });

export async function PATCH(request: Request, { params }: { params: Promise<{ memberId: string }> }) {
  if (!isSameOriginRequest(request)) return response({ error: 'Invalid request origin.' }, 403);
  let actor;
  try { actor = await requireSuperAdmin(); }
  catch (error) {
    return response({ error: error instanceof Error && error.message === 'SUPER_ADMIN_REQUIRED' ? 'Super-admin access required.' : 'Authentication required.' }, error instanceof Error && error.message === 'SUPER_ADMIN_REQUIRED' ? 403 : 401);
  }
  const { memberId } = await params;
  if (!UUID.test(memberId)) return response({ error: 'Member not found.' }, 404);
  try {
    const body = await readJsonBody(request, 16_384) as UpdateAdminFieldsInput;
    if (!body || typeof body !== 'object' || body.id !== memberId || !Number.isInteger(body.expectedVersion) || !['Active', 'Inactive'].includes(body.status) || typeof body.documentNumber !== 'string' || body.documentNumber.length > 40) {
      return response({ error: 'Verification values are invalid.' }, 400);
    }
    const member = await withUserTransaction(actor.userId, async (client) => {
      const current = await client.query<{ membership_type: string | null }>(
        'select membership_type from public.members where id = $1 and deleted_at is null',
        [memberId],
      );
      if (!current.rowCount) return null;
      await client.query('select public.super_admin_set_verification($1::uuid, $2, $3, $4, $5::bigint)', [memberId, body.documentNumber, current.rows[0].membership_type ?? '', body.status, body.expectedVersion]);
      return getMemberRecord(client, memberId);
    });
    return member ? response({ member }) : response({ error: 'Member not found.' }, 404);
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError) return response({ error: 'Request is too large.' }, 413);
    const code = (error as { code?: string })?.code;
    if (code === '40001') return response({ error: 'Record was modified concurrently. Reload and try again.' }, 409);
    if (code === '23505') return response({ error: 'That document number is already assigned to another member.' }, 409);
    if (code === '42501') return response({ error: 'Super-admin access required.' }, 403);
    if (error instanceof SyntaxError || error instanceof TypeError) return response({ error: 'Verification values are invalid.' }, 400);
    if (code === 'P0001' || code?.startsWith('22') || code?.startsWith('23')) return response({ error: 'Verification values are invalid.' }, 422);
    return response({ error: 'Could not update verification fields.' }, 500);
  }
}
