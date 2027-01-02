import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getStaffContext } from '@/lib/authz';
import { isSameOriginRequest } from '@/lib/auth/server';
import { withUserTransaction } from '@/lib/db/server';
import { processUpload, type UploadKind } from '@/lib/server/file-validation';
import { createMemberUploadNames } from '@/lib/server/member-file-name';
import { deleteObject, downloadObject, STORAGE_BUCKETS, uploadObject } from '@/lib/storage/server';

export const dynamic = 'force-dynamic';

const STORAGE_LIMIT_BYTES = 5_000_000_000;

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  }
  const staff = await getStaffContext();
  if (!staff) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });

  let bucket: string | undefined;
  let stagingPath: string | undefined;
  let finalPath: string | undefined;
  let finalObjectCommitted = false;
  try {
    const body = (await request.json()) as {
      bucket?: string; stagingPath?: string; kind?: UploadKind; memberId?: string; originalFileName?: string; uploadId?: string;
    };
    if (body.kind !== 'photo' && body.kind !== 'form') throw new Error('Invalid upload kind.');
    bucket = STORAGE_BUCKETS[body.kind];
    stagingPath = body.stagingPath;
    const pathMatch = stagingPath?.match(
      new RegExp(`^staging/${staff.userId}/${body.memberId}/([0-9a-f-]{36})\\.(?:jpg|jpeg|png|pdf)$`, 'i'),
    );
    if (
      !body.memberId ||
      !/^[0-9a-f-]{36}$/i.test(body.memberId) ||
      !body.uploadId ||
      !/^[0-9a-f-]{36}$/i.test(body.uploadId) ||
      !pathMatch ||
      pathMatch[1].toLowerCase() !== body.uploadId.toLowerCase() ||
      body.bucket !== bucket
    ) {
      throw new Error('Upload path, bucket, or member is invalid.');
    }
    if (!stagingPath) throw new Error('Upload path is required.');
    const validatedStagingPath = stagingPath;

    const result = await withUserTransaction(staff.userId, async (client) => {
      const existing = await client.query<{
        id: string; member_id: string; file_kind: UploadKind; bucket_name: string; storage_path: string; size_bytes: number; detected_mime_type: string;
      }>(
        `select id, member_id, file_kind, bucket_name, storage_path, size_bytes, detected_mime_type
           from public.member_files where upload_id = $1`,
        [body.uploadId],
      );
      if (existing.rowCount) {
        const row = existing.rows[0];
        if (row.member_id !== body.memberId || row.file_kind !== body.kind || row.bucket_name !== bucket) {
          throw new Error('Upload id is already bound to a different member or file kind.');
        }
        return { file: row, idempotent: true, usedBytes: 0 };
      }
      const member = await client.query<{ first_name: string; father_name: string; grandfather_name: string }>(
        `select first_name, father_name, grandfather_name from public.members where id = $1 and deleted_at is null`,
        [body.memberId],
      );
      if (!member.rowCount) throw new Error('Member not found.');
      const memberName = `${member.rows[0].first_name} ${member.rows[0].father_name} ${member.rows[0].grandfather_name}`;
      const current = await client.query<{
        id: string; member_id: string; file_kind: UploadKind; bucket_name: string; storage_path: string; size_bytes: number; detected_mime_type: string;
      }>(
        `select id, member_id, file_kind, bucket_name, storage_path, size_bytes, detected_mime_type
           from public.member_files
          where member_id = $1 and file_kind = $2 and deleted_at is null`,
        [body.memberId, body.kind],
      );
      if (current.rowCount) {
        return { file: current.rows[0], idempotent: true, usedBytes: 0, memberName };
      }
      return { file: null, idempotent: false, usedBytes: 0, memberName };
    });

    if (result.idempotent) {
      await deleteObject(bucket, validatedStagingPath).catch(() => undefined);
      return NextResponse.json({ file: result.file, idempotent: true });
    }

    const input = await downloadObject(bucket, validatedStagingPath);
    const processed = await processUpload(body.kind, input);
    if (!result.memberName) throw new Error('Member name could not be loaded.');
    const names = createMemberUploadNames(result.memberName, body.kind, processed.extension, crypto.randomUUID());
    finalPath = `members/${body.memberId}/${names.storageFileName}`;
    await uploadObject(bucket, finalPath, processed.buffer, processed.mimeType);
    const sha256 = createHash('sha256').update(processed.buffer).digest('hex');

    const file = await withUserTransaction(staff.userId, async (client) => {
      const currentMember = await client.query<{
        first_name: string;
        father_name: string;
        grandfather_name: string;
      }>(
        `select first_name, father_name, grandfather_name
           from public.members
          where id = $1 and deleted_at is null`,
        [body.memberId],
      );
      if (!currentMember.rowCount) throw new Error('Member not found.');
      const currentMemberName = `${currentMember.rows[0].first_name} ${currentMember.rows[0].father_name} ${currentMember.rows[0].grandfather_name}`;
      if (currentMemberName !== result.memberName) {
        throw new Error('The member name changed during upload. Please retry the upload.');
      }
      const inserted = await client.query<{
        id: string; storage_path: string; size_bytes: number; detected_mime_type: string;
      }>(
        `insert into public.member_files (
           member_id, upload_id, file_kind, bucket_name, storage_path, original_file_name,
           detected_mime_type, size_bytes, original_size_bytes, width, height, sha256, validated_at, created_by_user_id
         ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, timezone('utc', now()), $13)
         on conflict do nothing
         returning id, storage_path, size_bytes, detected_mime_type`,
        [body.memberId, body.uploadId, body.kind, bucket, finalPath, names.displayFileName, processed.mimeType, processed.buffer.byteLength, processed.originalSizeBytes, processed.width, processed.height, sha256, staff.userId],
      );
      if (!inserted.rowCount) {
        const concurrent = await client.query<{
          id: string;
          member_id: string;
          file_kind: UploadKind;
          bucket_name: string;
          storage_path: string;
          size_bytes: number;
          detected_mime_type: string;
        }>(
          `select id, member_id, file_kind, bucket_name, storage_path, size_bytes, detected_mime_type
             from public.member_files
            where upload_id = $1 or (member_id = $2 and file_kind = $3 and deleted_at is null)
            order by (upload_id = $1) desc
            limit 1`,
          [body.uploadId, body.memberId, body.kind],
        );
        const row = concurrent.rows[0];
        if (row && row.member_id === body.memberId && row.file_kind === body.kind && row.bucket_name === bucket) {
          return { file: row, usedBytes: 0, idempotent: true };
        }
        throw new Error('The file upload could not be finalized because a conflicting upload exists.');
      }
      await client.query(
        `insert into public.audit_logs (actor_user_id, action, target_table, target_id, changed_fields)
         values ($1, 'storage_upload_finalized', 'member_files', $2, $3::jsonb)`,
        [staff.userId, inserted.rows[0].id, JSON.stringify({ member_id: body.memberId, file_kind: body.kind, size_bytes: processed.buffer.byteLength })],
      );
      const usage = await client.query<{ used_bytes: string }>(
        `select coalesce(sum(size_bytes), 0)::text as used_bytes from public.member_files where deleted_at is null`,
      );
      return { file: inserted.rows[0], usedBytes: Number(usage.rows[0]?.used_bytes ?? 0), idempotent: false };
    });

    if (!file.idempotent) finalObjectCommitted = true;
    await deleteObject(bucket, validatedStagingPath).catch(() => undefined);
    if (file.idempotent) {
      if (finalPath) await deleteObject(bucket, finalPath).catch(() => undefined);
      return NextResponse.json({ file: file.file, idempotent: true });
    }
    return NextResponse.json({
      file: file.file,
      storageWarning: file.usedBytes >= STORAGE_LIMIT_BYTES * 0.8,
      usedBytes: file.usedBytes,
      storageLimitBytes: STORAGE_LIMIT_BYTES,
    });
  } catch (error) {
    if (bucket && finalPath && !finalObjectCommitted) await deleteObject(bucket, finalPath).catch(() => undefined);
    if (bucket && stagingPath) await deleteObject(bucket, stagingPath).catch(() => undefined);
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Upload finalization failed.' }, { status: 400 });
  }
}
