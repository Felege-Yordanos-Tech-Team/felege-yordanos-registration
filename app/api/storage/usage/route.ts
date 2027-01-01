import { NextResponse } from 'next/server';
import { requireSuperAdmin } from '@/lib/authz';
import { withUserTransaction } from '@/lib/db/server';

export const dynamic = 'force-dynamic';
const STORAGE_LIMIT_BYTES = 5_000_000_000;

export async function GET() {
  try {
    const staff = await requireSuperAdmin();
    const usedBytes = await withUserTransaction(staff.userId, async (client) => {
      const result = await client.query<{ used_bytes: string }>(
        `select coalesce(sum(size_bytes), 0)::text as used_bytes from public.member_files where deleted_at is null`,
      );
      return Number(result.rows[0]?.used_bytes ?? 0);
    });
    return NextResponse.json({
      usedBytes,
      limitBytes: STORAGE_LIMIT_BYTES,
      percentUsed: Number(((usedBytes / STORAGE_LIMIT_BYTES) * 100).toFixed(2)),
      warning: usedBytes >= STORAGE_LIMIT_BYTES * 0.8,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not read storage usage.';
    return NextResponse.json({ error: message }, { status: message === 'SUPER_ADMIN_REQUIRED' ? 403 : 401 });
  }
}
