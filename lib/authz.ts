import { createServerSupabaseClient, isSupabaseConfigured } from './supabase/server';

export type StaffRole = 'super_admin' | 'data_entry';

export interface StaffContext {
  userId: string;
  email: string | null;
  roles: StaffRole[];
  mfaVerified: boolean;
}

export function staffMeetsMfaPolicy(context: StaffContext): boolean {
  return !context.roles.includes('super_admin') || context.mfaVerified;
}

export async function getStaffContext(): Promise<StaffContext | null> {
  if (!isSupabaseConfigured()) return null;
  const supabase = await createServerSupabaseClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) return null;
  const { data: assuranceData } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

  const { data: profile, error: profileError } = await supabase
    .from('staff_profiles')
    .select('user_id, active')
    .eq('user_id', userData.user.id)
    .eq('active', true)
    .maybeSingle();
  if (profileError || !profile) return null;

  const { data: roleRows, error: rolesError } = await supabase
    .from('user_roles')
    .select('role')
    .eq('user_id', userData.user.id)
    .eq('active', true);
  if (rolesError || !roleRows?.length) return null;

  const roles = roleRows
    .map((row) => row.role)
    .filter((role): role is StaffRole => role === 'super_admin' || role === 'data_entry');
  if (!roles.length) return null;

  const context = {
    userId: userData.user.id,
    email: userData.user.email ?? null,
    roles,
    mfaVerified: assuranceData?.currentLevel === 'aal2',
  };
  return staffMeetsMfaPolicy(context) ? context : null;
}

export async function requireStaff(): Promise<StaffContext> {
  const context = await getStaffContext();
  if (!context) throw new Error('AUTH_REQUIRED');
  return context;
}

export async function requireSuperAdminMfa(): Promise<StaffContext> {
  const context = await requireStaff();
  if (!context.roles.includes('super_admin') || !context.mfaVerified) {
    throw new Error('MFA_SUPER_ADMIN_REQUIRED');
  }
  return context;
}

