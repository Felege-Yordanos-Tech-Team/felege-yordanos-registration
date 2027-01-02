import { NextResponse } from 'next/server';
import { getStaffContext } from '@/lib/authz';
import { withUserTransaction } from '@/lib/db/server';
import type { CustomOptionFieldKey } from '@/lib/reference-data';

export const dynamic = 'force-dynamic';
const categories: Record<CustomOptionFieldKey, string> = {
  educationField: 'education_field', educationInstitution: 'education_institution', spiritualEducation: 'spiritual_education',
  spiritualPlace: 'spiritual_place', spiritualTeacher: 'spiritual_teacher', city: 'city', subCity: 'sub_city',
};

export async function GET(request: Request) {
  const staff = await getStaffContext();
  if (!staff) return NextResponse.json({ error: 'Authentication required.' }, { status: 401, headers: { 'Cache-Control': 'no-store, private' } });
  const field = new URL(request.url).searchParams.get('field') as CustomOptionFieldKey | null;
  if (!field || !(field in categories)) return NextResponse.json({ error: 'Invalid reference field.' }, { status: 400 });
  try {
    const options = await withUserTransaction(staff.userId, async (client) => {
      const rows = await client.query<{ label_en: string }>(
        `select label_en from public.reference_options where category = $1 and active order by sort_order, label_en`, [categories[field]],
      );
      return rows.rows.map((row) => row.label_en);
    });
    return NextResponse.json({ options }, { headers: { 'Cache-Control': 'no-store, private' } });
  } catch {
    return NextResponse.json({ error: 'Could not load reference options.' }, { status: 500, headers: { 'Cache-Control': 'no-store, private' } });
  }
}
