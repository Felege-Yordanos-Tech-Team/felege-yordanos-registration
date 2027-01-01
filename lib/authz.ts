import { withUserTransaction } from './db/server';
import { createServerSupabaseClient, isSupabaseConfigured } from './supabase/server';

export type StaffRole = 'super_admin' | 'data_entry';

export interface StaffContext {
  userId: string;
  email: string | null;
  roles: StaffRole[];
}

export async function getStaffContext(): Promise<StaffContext | null> {
  if (!isSupabaseConfigured()) return null;
  const supabase = await createServerSupabaseClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) return null;
  let staff: StaffRole[] | null = null;
  try {
    staff = await withUserTransaction(userData.user.id, async (client) => {
      const profile = await client.query<{ user_id: string }>(
        `select user_id from public.staff_profiles where user_id = $1 and active`,
        [userData.user.id],
      );
      if (!profile.rowCount) return null;
      const roleRows = await client.query<{ role: StaffRole }>(
        `select role from public.user_roles where user_id = $1 and active`,
        [userData.user.id],
      );
      const roles = roleRows.rows.map((row) => row.role).filter((role) => role === 'super_admin' || role === 'data_entry');
      return roles.length ? roles : null;
    });
  } catch {
    return null;
  }
  if (!staff) return null;
  return { userId: userData.user.id, email: userData.user.email ?? null, roles: staff };
}

export async function requireStaff(): Promise<StaffContext> {
  const context = await getStaffContext();
  if (!context) throw new Error('AUTH_REQUIRED');
  return context;
}

export async function requireSuperAdmin(): Promise<StaffContext> {
  const context = await requireStaff();
  if (!context.roles.includes('super_admin')) {
    throw new Error('SUPER_ADMIN_REQUIRED');
  }
  return context;
}

