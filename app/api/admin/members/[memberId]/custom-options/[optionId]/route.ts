import { NextResponse } from 'next/server';
import { requireSuperAdmin } from '@/lib/authz';
import { isSameOriginRequest } from '@/lib/auth/server';
import { withUserTransaction } from '@/lib/db/server';
import { getMemberRecord } from '@/lib/server/member-directory';
import { REFERENCE_OPTIONS, normalizeOptionText, type CustomOptionFieldKey } from '@/lib/reference-data';
import type { ResolveCustomOptionInput } from '@/lib/types';
import { readJsonBody, RequestBodyTooLargeError } from '@/lib/server/request-json';

export const dynamic = 'force-dynamic';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const response = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store, private' } });

const referenceValues: Record<CustomOptionFieldKey, readonly string[]> = {
  educationField: REFERENCE_OPTIONS.educationField,
  educationInstitution: REFERENCE_OPTIONS.educationInstitution,
  spiritualEducation: REFERENCE_OPTIONS.spiritualEducation,
  spiritualPlace: REFERENCE_OPTIONS.spiritualPlace,
  spiritualTeacher: REFERENCE_OPTIONS.spiritualTeacher,
  city: REFERENCE_OPTIONS.city,
  subCity: REFERENCE_OPTIONS.subCity,
};

export async function PATCH(request: Request, { params }: { params: Promise<{ memberId: string; optionId: string }> }) {
  if (!isSameOriginRequest(request)) return response({ error: 'Invalid request origin.' }, 403);
  let actor;
  try { actor = await requireSuperAdmin(); }
  catch (error) {
    const denied = error instanceof Error && error.message === 'SUPER_ADMIN_REQUIRED';
    return response({ error: denied ? 'Super-admin access required.' : 'Authentication required.' }, denied ? 403 : 401);
  }
  const { memberId, optionId } = await params;
  if (!UUID.test(memberId) || !UUID.test(optionId)) return response({ error: 'Custom option not found.' }, 404);
  try {
    const body = await readJsonBody(request, 16_384) as Omit<ResolveCustomOptionInput, 'memberId' | 'optionId'>;
    if (!body || typeof body !== 'object' || !['approve', 'merge', 'reject'].includes(body.action) || typeof body.reviewNote !== 'undefined' && (typeof body.reviewNote !== 'string' || body.reviewNote.length > 200)) {
      return response({ error: 'Custom option action is invalid.' }, 400);
    }
    const member = await withUserTransaction(actor.userId, async (client) => {
      const option = await client.query<{ field_key: CustomOptionFieldKey; member_id: string; normalized_value: string }>(
        `select field_key, member_id::text, normalized_value from public.custom_option_requests where id = $1 and member_id = $2 and status = 'unverified'`, [optionId, memberId],
      );
      const row = option.rows[0];
      if (!row) throw new Error('OPTION_NOT_FOUND');
      let mergedInto: string | null = null;
      if (body.action === 'merge') {
        const candidate = normalizeOptionText(body.mergedInto ?? '');
        if (!candidate || candidate.length > 120 || candidate.toLowerCase() === row.normalized_value.toLowerCase()) throw new Error('MERGE_TARGET_INVALID');
        const categoryValues = referenceValues[row.field_key] ?? [];
        const approved = await client.query<{ label_en: string }>(
          `select label_en from public.reference_options where category = $1 and active and lower(label_en) = lower($2) limit 1`,
          [row.field_key === 'educationField' ? 'education_field' : row.field_key === 'educationInstitution' ? 'education_institution' : row.field_key === 'spiritualEducation' ? 'spiritual_education' : row.field_key === 'spiritualPlace' ? 'spiritual_place' : row.field_key === 'spiritualTeacher' ? 'spiritual_teacher' : row.field_key === 'subCity' ? 'sub_city' : 'city', candidate],
        );
        const canonical = categoryValues.find((value) => value.toLowerCase() === candidate.toLowerCase()) ?? approved.rows[0]?.label_en;
        if (!canonical) throw new Error('MERGE_TARGET_INVALID');
        mergedInto = canonical;
      }
      const dbAction = body.action === 'approve' ? 'approved' : body.action === 'merge' ? 'merged' : 'rejected';
      await client.query('select public.super_admin_resolve_custom_option($1::uuid, $2::public.custom_option_status, $3, $4)', [optionId, dbAction, mergedInto, body.reviewNote ?? null]);
      return getMemberRecord(client, memberId);
    });
    return member ? response({ member }) : response({ error: 'Member not found.' }, 404);
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError) return response({ error: 'Request is too large.' }, 413);
    if (error instanceof Error && error.message === 'MERGE_TARGET_INVALID') return response({ error: 'Select a valid existing option to merge into.' }, 400);
    if (error instanceof Error && error.message === 'OPTION_NOT_FOUND') return response({ error: 'Custom option not found or already reviewed.' }, 404);
    const code = (error as { code?: string })?.code;
    if (code === '42501') return response({ error: 'Super-admin access required.' }, 403);
    if (code === 'P0001') return response({ error: 'Custom option changed or was already reviewed.' }, 409);
    if (code?.startsWith('22') || code?.startsWith('23')) return response({ error: 'Custom option action is invalid.' }, 422);
    if (error instanceof SyntaxError || error instanceof TypeError) return response({ error: 'Custom option action is invalid.' }, 400);
    return response({ error: 'Could not resolve the custom option.' }, 500);
  }
}
