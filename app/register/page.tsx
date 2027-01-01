import { RegistrationWizard } from '@/components/RegistrationWizard';
import { StaffAccessRequired } from '@/components/StaffAccessRequired';
import { getStaffContext } from '@/lib/authz';

export const dynamic = 'force-dynamic';

export default async function RegisterPage() {
  const staff = await getStaffContext();
  if (!staff) return <StaffAccessRequired />;
  return <RegistrationWizard />;
}
