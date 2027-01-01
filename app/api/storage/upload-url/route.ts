import { NextResponse } from 'next/server';
import { getStaffContext } from '@/lib/authz';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { validateUploadMetadata, type UploadKind } from '@/lib/server/file-validation';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const staff = await getStaffContext();
  if (!staff) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });

  try {
    const body = (await request.json()) as {
      kind?: UploadKind;
      fileName?: string;
      sizeBytes?: number;
    };
    if (body.kind !== 'photo' && body.kind !== 'form') throw new Error('Invalid upload kind.');
    const fileName = String(body.fileName ?? 'upload');
    const sizeBytes = Number(body.sizeBytes);
    validateUploadMetadata(body.kind, sizeBytes, fileName);

    const extension = fileName.split('.').pop()?.toLowerCase() ?? 'bin';
    const bucket = body.kind === 'photo' ? 'member-photos' : 'member-forms';
    const uploadId = crypto.randomUUID();
    const path = `staging/${staff.userId}/${uploadId}.${extension}`;
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.storage.from(bucket).createSignedUploadUrl(path);
    if (error || !data) return NextResponse.json({ error: 'Could not create upload URL.' }, { status: 502 });
    const { createServiceSupabaseClient } = await import('@/lib/supabase/server');
    await createServiceSupabaseClient().from('audit_logs').insert({
      actor_user_id: staff.userId,
      action: 'storage_upload_url_issued',
      target_table: 'storage.objects',
      changed_fields: { bucket, kind: body.kind, upload_id: uploadId },
    });
    return NextResponse.json({ bucket, path, uploadId, token: data.token, signedUrl: data.signedUrl, expiresInSeconds: 600 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Invalid upload request.' }, { status: 400 });
  }
}

