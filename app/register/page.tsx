import { RegistrationWizard } from '@/components/RegistrationWizard';
import { StaffAccessRequired } from '@/components/StaffAccessRequired';
import { getStaffContext } from '@/lib/authz';
import { isSupabaseConfigured } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function RegisterPage() {
  const configured = isSupabaseConfigured();
  const staff = configured ? await getStaffContext() : null;
  if (!staff) return <StaffAccessRequired configured={configured} />;
  return <RegistrationWizard />;
}
