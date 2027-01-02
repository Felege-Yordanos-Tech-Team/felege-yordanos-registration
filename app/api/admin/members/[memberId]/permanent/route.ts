import { NextResponse } from 'next/server';
import { getStaffContext } from '@/lib/authz';
import { isSameOriginRequest } from '@/lib/auth/server';
import { withUserTransaction } from '@/lib/db/server';
import { deleteObject } from '@/lib/storage/server';

export const dynamic = 'force-dynamic';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const response = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store, private' } });

type StorageObject = { bucket: string; path: string };

export async function DELETE(request: Request, { params }: { params: Promise<{ memberId: string }> }) {
  if (!isSameOriginRequest(request)) return response({ error: 'Invalid request origin.' }, 403);
  const staff = await getStaffContext();
  if (!staff) return response({ error: 'Authentication required.' }, 401);
  if (!staff.roles.includes('super_admin')) return response({ error: 'Super-admin access required.' }, 403);
  const { memberId } = await params;
  if (!UUID.test(memberId)) return response({ error: 'Member not found in trash.' }, 404);
  try {
    const purge = await withUserTransaction(staff.userId, async (client) => {
      const result = await client.query<{ super_admin_begin_member_purge: { request_id: string; objects: StorageObject[] } }>(
        'select public.super_admin_begin_member_purge($1::uuid) as super_admin_begin_member_purge',
        [memberId],
      );
      return result.rows[0]?.super_admin_begin_member_purge;
    });
    if (!purge?.request_id || !Array.isArray(purge.objects)) {
      return response({ error: 'Could not start the permanent deletion.' }, 500);
    }
    const remaining: StorageObject[] = [];
    for (const object of purge.objects) {
      try {
        await deleteObject(object.bucket, object.path);
      } catch {
        remaining.push(object);
      }
    }
    if (remaining.length > 0) {
      await withUserTransaction(staff.userId, (client) => client.query(
        'select public.super_admin_record_purge_failure($1::uuid, $2::uuid, $3::jsonb)',
        [memberId, purge.request_id, JSON.stringify(remaining)],
      ));
      return response({ error: 'Some private files could not be removed. The member remains in Trash and can be retried.' }, 503);
    }
    await withUserTransaction(staff.userId, (client) => client.query(
      'select public.super_admin_permanently_delete_member($1::uuid, $2::uuid)',
      [memberId, purge.request_id],
    ));
    return response({ deleted: true });
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (code === '42501') return response({ error: 'Super-admin access required.' }, 403);
    if (code === 'P0001' && error instanceof Error && error.message.includes('trash')) return response({ error: 'Member not found in trash.' }, 404);
    if (code === 'P0001' && error instanceof Error && error.message.includes('purge')) return response({ error: 'The member is already being permanently deleted. Retry the action.' }, 409);
    return response({ error: 'Could not permanently delete the member record.' }, 500);
  }
}
