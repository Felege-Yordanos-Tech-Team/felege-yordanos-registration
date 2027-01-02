import { NextResponse } from 'next/server';
import { getStaffContext } from '@/lib/authz';
import { withUserTransaction } from '@/lib/db/server';
import { isSameOriginRequest } from '@/lib/auth/server';
import { toRegistrationPayload } from '@/lib/server/registration-payload';
import type { RegistrationDraft } from '@/lib/types';
import { validateAllForSubmit } from '@/lib/validation';
import { readJsonBody, RequestBodyTooLargeError } from '@/lib/server/request-json';

export const dynamic = 'force-dynamic';

const MAX_REQUEST_BYTES = 512 * 1024;

function isRegistrationDraft(value: unknown): value is RegistrationDraft {
  if (!value || typeof value !== 'object') return false;
  const draft = value as Partial<RegistrationDraft>;
  return (
    typeof draft.id === 'string' &&
    /^[0-9a-f-]{36}$/i.test(draft.id) &&
    typeof draft.account === 'object' &&
    typeof draft.personal === 'object' &&
    typeof draft.address === 'object' &&
    typeof draft.gubae === 'object' &&
    Array.isArray(draft.education) &&
    Array.isArray(draft.spiritual) &&
    Array.isArray(draft.professional) &&
    draft.consentAccepted === true
  );
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  }
  const staff = await getStaffContext();
  if (!staff) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });

  try {
    const body = await readJsonBody(request, MAX_REQUEST_BYTES) as { draft?: unknown };
    if (!isRegistrationDraft(body.draft)) {
      return NextResponse.json({ error: 'Registration data is invalid.' }, { status: 400 });
    }
    const draft = body.draft;

    const validation = validateAllForSubmit(draft);
    if (!validation.isValid) {
      return NextResponse.json(
        { error: 'Please correct the highlighted registration fields.', stepErrors: validation.stepErrors },
        { status: 422 },
      );
    }

    const consentAcceptedAt = new Date().toISOString();
    const payload = toRegistrationPayload(draft, consentAcceptedAt);
    const result = await withUserTransaction(staff.userId, async (client) => {
      const created = await client.query<{ member_id: string; reference_code: string; duplicate_warnings: unknown }>(
        `select * from public.register_staff_member($1::jsonb)`,
        [JSON.stringify(payload)],
      );
      const row = created.rows[0];
      if (!row) throw new Error('Registration could not be created.');
      const duplicateWarnings = row.duplicate_warnings;
      const isIdempotentRetry =
        typeof duplicateWarnings === 'object' &&
        duplicateWarnings !== null &&
        'idempotent_retry' in duplicateWarnings &&
        duplicateWarnings.idempotent_retry === true;
      if (!isIdempotentRetry) {
        await client.query(
          `select public.set_registration_address_hierarchy($1::uuid, $2::text, $3::text, $4::text)`,
          [row.member_id, draft.address.region ?? '', draft.address.zone ?? '', draft.address.locationId ?? ''],
        );
      }
      return row;
    });

    return NextResponse.json({
      memberId: result.member_id,
      referenceCode: result.reference_code,
      duplicateWarnings: result.duplicate_warnings,
    });
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError) return NextResponse.json({ error: 'Registration payload is too large.' }, { status: 413 });
    const code = (error as { code?: string })?.code;
    if (error instanceof SyntaxError || error instanceof TypeError) return NextResponse.json({ error: 'Registration data is invalid.' }, { status: 400 });
    if (code === '23505') return NextResponse.json({ error: 'A unique member value is already assigned.' }, { status: 409 });
    if (code === 'P0001' || code?.startsWith('22') || code?.startsWith('23')) return NextResponse.json({ error: 'Registration data is invalid.' }, { status: 422 });
    return NextResponse.json({ error: 'Registration could not be created.' }, { status: 500 });
  }
}
