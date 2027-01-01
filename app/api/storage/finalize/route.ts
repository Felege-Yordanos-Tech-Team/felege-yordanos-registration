import { NextResponse } from 'next/server';
import { getStaffContext } from '@/lib/authz';
import { createServiceSupabaseClient } from '@/lib/supabase/server';
import { processUpload, type UploadKind } from '@/lib/server/file-validation';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const staff = await getStaffContext();
  if (!staff) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });

  let admin: ReturnType<typeof createServiceSupabaseClient> | undefined;
  let cleanupBucket: string | undefined;
  let finalPath: string | undefined;
  let stagingPath: string | undefined;
  try {
    const body = (await request.json()) as {
      bucket?: string;
      stagingPath?: string;
      kind?: UploadKind;
      memberId?: string;
      originalFileName?: string;
      uploadId?: string;
    };
    if (body.kind !== 'photo' && body.kind !== 'form') throw new Error('Invalid upload kind.');
    if (!body.memberId || !body.uploadId || !body.stagingPath?.startsWith(`staging/${staff.userId}/`)) {
      throw new Error('Upload path or member is invalid.');
    }
    stagingPath = body.stagingPath;
    const bucket = body.kind === 'photo' ? 'member-photos' : 'member-forms';
    cleanupBucket = bucket;
    if (body.bucket !== bucket) throw new Error('Bucket does not match upload kind.');

    admin = createServiceSupabaseClient();
    const { data: existingFile } = await admin
      .from('member_files')
      .select('id, member_id, file_kind, bucket_name, storage_path, size_bytes, detected_mime_type')
      .eq('upload_id', body.uploadId)
      .maybeSingle();
    if (existingFile) {
      if (
        existingFile.member_id !== body.memberId ||
        existingFile.file_kind !== body.kind ||
        existingFile.bucket_name !== bucket
      ) {
        throw new Error('Upload id is already bound to a different member or file kind.');
      }
      await admin.storage.from(bucket).remove([stagingPath]);
      return NextResponse.json({ file: existingFile, idempotent: true });
    }
    const { data: member, error: memberError } = await admin
      .from('members')
      .select('id')
      .eq('id', body.memberId)
      .is('deleted_at', null)
      .maybeSingle();
    if (memberError || !member) throw new Error('Member not found.');

    const { data: downloaded, error: downloadError } = await admin.storage.from(bucket).download(body.stagingPath);
    if (downloadError || !downloaded) throw new Error('Could not read staged upload.');
    const processed = await processUpload(body.kind, Buffer.from(await downloaded.arrayBuffer()));
    finalPath = `members/${body.memberId}/${crypto.randomUUID()}.${processed.extension}`;
    const { error: uploadError } = await admin.storage.from(bucket).upload(finalPath, processed.buffer, {
      contentType: processed.mimeType,
      cacheControl: '3600',
      upsert: false,
    });
    if (uploadError) throw new Error('Could not store processed upload.');

    const { data: fileRow, error: rowError } = await admin.from('member_files').insert({
      member_id: body.memberId,
      upload_id: body.uploadId,
      file_kind: body.kind,
      bucket_name: bucket,
      storage_path: finalPath,
      original_file_name: String(body.originalFileName ?? 'upload').slice(0, 120),
      detected_mime_type: processed.mimeType,
      size_bytes: processed.buffer.byteLength,
      original_size_bytes: processed.originalSizeBytes,
      width: processed.width,
      height: processed.height,
      created_by_user_id: staff.userId,
      validated_at: new Date().toISOString(),
    }).select('id, storage_path, size_bytes, detected_mime_type').single();
    if (rowError || !fileRow) {
      const { data: concurrentFile } = await admin
        .from('member_files')
        .select('id, member_id, file_kind, bucket_name, storage_path, size_bytes, detected_mime_type')
        .eq('upload_id', body.uploadId)
        .maybeSingle();
      if (concurrentFile) {
        await admin.storage.from(bucket).remove([finalPath]);
        await admin.storage.from(bucket).remove([stagingPath]);
        return NextResponse.json({ file: concurrentFile, idempotent: true });
      }
      throw new Error('Could not save upload metadata.');
    }

    await admin.from('audit_logs').insert({
      actor_user_id: staff.userId,
      action: 'storage_upload_finalized',
      target_table: 'member_files',
      target_id: fileRow.id,
      changed_fields: { member_id: body.memberId, file_kind: body.kind, size_bytes: processed.buffer.byteLength },
    });

    await admin.storage.from(bucket).remove([body.stagingPath]);
    return NextResponse.json({ file: fileRow });
  } catch (error) {
    if (admin && cleanupBucket && finalPath) {
      await admin.storage.from(cleanupBucket).remove([finalPath]);
    }
    if (admin && cleanupBucket && stagingPath) {
      await admin.storage.from(cleanupBucket).remove([stagingPath]);
    }
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Upload finalization failed.' }, { status: 400 });
  }
}

