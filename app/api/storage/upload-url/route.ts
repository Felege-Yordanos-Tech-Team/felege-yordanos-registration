import { NextResponse } from 'next/server';
import { getStaffContext } from '@/lib/authz';
import { isSameOriginRequest } from '@/lib/auth/server';
import { withUserTransaction } from '@/lib/db/server';
import { validateUploadMetadata, type UploadKind } from '@/lib/server/file-validation';
import { createUploadUrl, STORAGE_BUCKETS } from '@/lib/storage/server';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  }
  const staff = await getStaffContext();
  if (!staff) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });

  try {
    const body = (await request.json()) as {
      kind?: UploadKind;
      memberId?: string;
      fileName?: string;
      sizeBytes?: number;
    };
    if (body.kind !== 'photo' && body.kind !== 'form') throw new Error('Invalid upload kind.');
    if (!body.memberId || !/^[0-9a-f-]{36}$/i.test(body.memberId)) throw new Error('Invalid member id.');
    const fileName = String(body.fileName ?? 'upload');
    const sizeBytes = Number(body.sizeBytes);
    validateUploadMetadata(body.kind, sizeBytes, fileName);

    const member = await withUserTransaction(staff.userId, async (client) =>
      client.query(`select id from public.members where id = $1 and deleted_at is null`, [body.memberId])
    );
    if (!member.rowCount) throw new Error('Member not found.');

    const extension = fileName.split('.').pop()?.toLowerCase() ?? 'bin';
    const bucket = STORAGE_BUCKETS[body.kind];
    const uploadId = crypto.randomUUID();
    const path = `staging/${staff.userId}/${body.memberId}/${uploadId}.${extension}`;
    const contentType = body.kind === 'photo'
      ? fileName.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg'
      : fileName.toLowerCase().endsWith('.pdf') ? 'application/pdf' : fileName.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';
    const signedUrl = await createUploadUrl(bucket, path, contentType, sizeBytes);
    await withUserTransaction(staff.userId, async (client) => {
      await client.query(
        `insert into public.audit_logs (actor_user_id, action, target_table, changed_fields)
         values ($1, 'storage_upload_url_issued', 'object_storage', $2::jsonb)`,
        [staff.userId, JSON.stringify({ bucket, kind: body.kind, upload_id: uploadId })],
      );
    });
    return NextResponse.json({ bucket, path, uploadId, signedUrl, expiresInSeconds: 600, contentType });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Invalid upload request.' }, { status: 400 });
  }
}

