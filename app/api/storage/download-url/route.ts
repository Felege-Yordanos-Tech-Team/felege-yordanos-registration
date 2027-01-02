import { NextResponse } from 'next/server';
import { getStaffContext } from '@/lib/authz';
import { isSameOriginRequest } from '@/lib/auth/server';
import { withUserTransaction } from '@/lib/db/server';
import { createDownloadUrl } from '@/lib/storage/server';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  }
  const staff = await getStaffContext();
  if (!staff) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  try {
    const body = (await request.json()) as { fileId?: string };
    if (!body.fileId) throw new Error('fileId is required.');
    const file = await withUserTransaction(staff.userId, async (client) => {
      const result = await client.query<{ bucket_name: string; storage_path: string }>(
        `select mf.bucket_name, mf.storage_path from public.member_files mf
         join public.members m on m.id = mf.member_id
         where mf.id = $1 and mf.deleted_at is null and m.deleted_at is null`,
        [body.fileId],
      );
      return result.rows[0] ?? null;
    });
    if (!file) return NextResponse.json({ error: 'File not found.' }, { status: 404 });
    const url = await createDownloadUrl(file.bucket_name, file.storage_path);
    return NextResponse.json(
      { url, expiresInSeconds: 300 },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Could not create download URL.' }, { status: 400 });
  }
}
