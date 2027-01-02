import { NextResponse } from 'next/server';
import { getStaffContext } from '@/lib/authz';
import { isSameOriginRequest } from '@/lib/auth/server';
import { withUserTransaction } from '@/lib/db/server';
import { getMemberRecord } from '@/lib/server/member-directory';
import { ethiopianToIsoGregorian } from '@/lib/ethiopian-calendar';
import { validateEditableMember } from '@/lib/validation';
import { normalizeMemberUpdateInput } from '@/lib/repository';
import { readJsonBody, RequestBodyTooLargeError } from '@/lib/server/request-json';
import type { UpdateMemberInput } from '@/lib/types';

export const dynamic = 'force-dynamic';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const response = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store, private' } });

export async function GET(_request: Request, { params }: { params: Promise<{ memberId: string }> }) {
  const staff = await getStaffContext();
  if (!staff) return response({ error: 'Authentication required.' }, 401);
  const { memberId } = await params;
  if (!UUID.test(memberId)) return response({ error: 'Member not found.' }, 404);
  try {
    const member = await withUserTransaction(staff.userId, (client) => getMemberRecord(client, memberId));
    return member ? response({ member }) : response({ error: 'Member not found.' }, 404);
  } catch {
    return response({ error: 'Could not load the member record.' }, 500);
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ memberId: string }> }) {
  if (!isSameOriginRequest(request)) return response({ error: 'Invalid request origin.' }, 403);
  const staff = await getStaffContext();
  if (!staff) return response({ error: 'Authentication required.' }, 401);
  const { memberId } = await params;
  if (!UUID.test(memberId)) return response({ error: 'Member not found.' }, 404);
  try {
    const body = await readJsonBody(request, 32_768) as UpdateMemberInput;
    if (!body || typeof body !== 'object' || body.id !== memberId || !Number.isInteger(body.expectedVersion)) {
      return response({ error: 'Member update is invalid.' }, 400);
    }
    const input = normalizeMemberUpdateInput(body);
    const errors = validateEditableMember(input);
    if (Object.keys(errors).length) return response({ error: 'Member data is invalid.', fieldErrors: errors }, 422);
    const payload = {
      account: input.account,
      personal: {
        ...input.personal,
        birthDateGregorian: ethiopianToIsoGregorian(input.personal.birthDate),
        registrationDateGregorian: ethiopianToIsoGregorian(input.personal.registrationDate),
      },
      address: input.address,
      gubae: input.gubae,
    };
    const member = await withUserTransaction(staff.userId, async (client) => {
      await client.query('select public.staff_update_member($1::uuid, $2::bigint, $3::jsonb)', [memberId, input.expectedVersion, JSON.stringify(payload)]);
      return getMemberRecord(client, memberId);
    });
    return member ? response({ member }) : response({ error: 'Member not found.' }, 404);
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError) return response({ error: 'Request is too large.' }, 413);
    const code = (error as { code?: string })?.code;
    if (code === '40001') return response({ error: 'Record was modified concurrently. Reload the latest member data and try again.' }, 409);
    if (code === '23505') return response({ error: 'A unique member value is already assigned.' }, 409);
    if (code === '42501') return response({ error: 'Active staff access required.' }, 403);
    if (error instanceof SyntaxError || error instanceof TypeError) return response({ error: 'Member update is invalid.' }, 400);
    if (code === 'P0001' || code?.startsWith('22') || code?.startsWith('23')) return response({ error: 'Member data is invalid.' }, 422);
    return response({ error: 'Could not update the member record.' }, 500);
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ memberId: string }> }) {
  if (!isSameOriginRequest(request)) return response({ error: 'Invalid request origin.' }, 403);
  const staff = await getStaffContext();
  if (!staff) return response({ error: 'Authentication required.' }, 401);
  if (!staff.roles.includes('super_admin')) return response({ error: 'Super-admin access required.' }, 403);
  const { memberId } = await params;
  if (!UUID.test(memberId)) return response({ error: 'Member not found.' }, 404);
  try {
    await withUserTransaction(staff.userId, async (client) => {
      await client.query('select public.super_admin_soft_delete_member($1::uuid, $2)', [memberId, 'Deleted through admin console']);
    });
    return response({ trashed: true });
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (code === '42501') return response({ error: 'Super-admin access required.' }, 403);
    if (code === 'P0001' && error instanceof Error && error.message.includes('Member not found')) {
      return response({ error: 'Member not found.' }, 404);
    }
    return response({ error: 'Could not move the member record to Trash.' }, 500);
  }
}
