import { AdminConsole } from '@/components/AdminConsole';
import { StaffAccessRequired } from '@/components/StaffAccessRequired';
import { getStaffContext } from '@/lib/authz';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const staff = await getStaffContext();
  if (!staff) return <StaffAccessRequired />;
  return <AdminConsole isSuperAdmin={staff.roles.includes('super_admin')} />;
}
