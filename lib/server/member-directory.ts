import type { PoolClient } from 'pg';
import type { MemberFilter, MemberRecord, MemberPageResult, AdminStats, TrashMemberRecord } from '@/lib/types';

const MEMBER_JSON = `
  select jsonb_build_object(
    'id', m.id::text,
    'version', m.version,
    'referenceCode', m.reference_code,
    'membershipType', coalesce(m.membership_type, ''),
    'status', m.status,
    'account', jsonb_build_object('name', m.first_name, 'fatherName', m.father_name, 'email', coalesce(m.email, ''), 'phone', m.phone_display),
    'personal', jsonb_build_object(
      'photo', (select jsonb_build_object('fileId', f.id::text, 'fileName', f.original_file_name, 'mimeType', f.detected_mime_type, 'sizeBytes', f.size_bytes, 'originalSizeBytes', f.original_size_bytes, 'width', f.width, 'height', f.height) from public.member_files f where f.member_id = m.id and f.file_kind = 'photo' and f.deleted_at is null order by f.created_at desc limit 1),
      'grandfatherName', m.grandfather_name, 'rank', m.rank, 'motherFullName', m.mother_full_name,
      'birthDate', jsonb_build_object('year', m.birth_ec_year, 'month', m.birth_ec_month, 'day', m.birth_ec_day),
      'baptismName', m.baptism_name, 'baptismChurch', m.baptism_church,
      'registrationDate', jsonb_build_object('year', m.registration_ec_year, 'month', m.registration_ec_month, 'day', m.registration_ec_day),
      'gender', m.gender, 'maritalStatus', m.marital_status, 'registrationType', m.registration_type,
      'formFile', (select jsonb_build_object('fileId', f.id::text, 'fileName', f.original_file_name, 'mimeType', f.detected_mime_type, 'sizeBytes', f.size_bytes) from public.member_files f where f.member_id = m.id and f.file_kind = 'form' and f.deleted_at is null order by f.created_at desc limit 1),
      'confessorName', coalesce((select c.name from public.contacts c where c.member_id = m.id and c.contact_type = 'confessor' order by c.sort_order limit 1), ''),
      'confessorPhone', coalesce((select c.phone_display from public.contacts c where c.member_id = m.id and c.contact_type = 'confessor' order by c.sort_order limit 1), ''),
      'emergencyName', coalesce((select c.name from public.contacts c where c.member_id = m.id and c.contact_type = 'emergency' order by c.sort_order limit 1), ''),
      'emergencyRelationship', coalesce((select c.relationship from public.contacts c where c.member_id = m.id and c.contact_type = 'emergency' order by c.sort_order limit 1), ''),
      'emergencyPhone', coalesce((select c.phone_display from public.contacts c where c.member_id = m.id and c.contact_type = 'emergency' order by c.sort_order limit 1), '')
    ),
    'address', jsonb_build_object('country', coalesce(a.country, ''), 'locationId', coalesce(a.location_id, ''), 'region', coalesce(a.region, ''), 'zone', coalesce(a.zone, ''), 'city', coalesce(a.city, ''), 'cityUnverified', coalesce(a.city_unverified, false), 'subCity', coalesce(a.sub_city, ''), 'subCityUnverified', coalesce(a.sub_city_unverified, false), 'woreda', coalesce(a.woreda, ''), 'sefer', coalesce(a.sefer, ''), 'houseNumber', coalesce(a.house_number, ''), 'secondaryPhone', coalesce(a.secondary_phone_display, '')),
    'education', coalesce((select jsonb_agg(jsonb_build_object('id', e.id::text, 'level', e.level, 'field', e.field, 'fieldUnverified', e.field_unverified, 'institution', e.institution, 'institutionUnverified', e.institution_unverified, 'startDate', case when e.start_ec_year is null then null else jsonb_build_object('year', e.start_ec_year, 'month', e.start_ec_month, 'day', e.start_ec_day) end, 'endDate', case when e.end_ec_year is null then null else jsonb_build_object('year', e.end_ec_year, 'month', e.end_ec_month, 'day', e.end_ec_day) end, 'tillPresent', e.till_present) order by e.sort_order) from public.education e where e.member_id = m.id), '[]'::jsonb),
    'spiritual', coalesce((select jsonb_agg(jsonb_build_object('id', s.id::text, 'spiritualEducation', s.spiritual_education, 'spiritualEducationUnverified', s.spiritual_education_unverified, 'place', s.place, 'placeUnverified', s.place_unverified, 'grantedBy', s.granted_by, 'grantedByUnverified', s.granted_by_unverified, 'startDate', case when s.start_ec_year is null then null else jsonb_build_object('year', s.start_ec_year, 'month', s.start_ec_month, 'day', s.start_ec_day) end, 'endDate', case when s.end_ec_year is null then null else jsonb_build_object('year', s.end_ec_year, 'month', s.end_ec_month, 'day', s.end_ec_day) end) order by s.sort_order) from public.spiritual_education s where s.member_id = m.id), '[]'::jsonb),
    'professional', coalesce((select jsonb_agg(jsonb_build_object('id', p.id::text, 'occupation', p.occupation, 'employer', p.employer, 'role', p.role, 'workLocation', p.work_location, 'startDate', case when p.start_ec_year is null then null else jsonb_build_object('year', p.start_ec_year, 'month', p.start_ec_month, 'day', p.start_ec_day) end, 'endDate', case when p.end_ec_year is null then null else jsonb_build_object('year', p.end_ec_year, 'month', p.end_ec_month, 'day', p.end_ec_day) end, 'currentlyWorking', p.currently_working) order by p.sort_order) from public.professional p where p.member_id = m.id), '[]'::jsonb),
    'gubae', jsonb_build_object('willAttend', coalesce((select g.will_attend::text from public.gubae_rsvp g where g.member_id = m.id), ''), 'familyMembersCount', coalesce((select g.family_members_count from public.gubae_rsvp g where g.member_id = m.id), 0), 'formerContacts', coalesce((select jsonb_agg(jsonb_build_object('id', c.id::text, 'name', c.name, 'phone', c.phone_display) order by c.sort_order) from public.contacts c where c.member_id = m.id and c.contact_type = 'gubae_former_member'), '[]'::jsonb)),
    'consentAcceptedAt', m.consent_accepted_at,
    'submittedAt', m.submitted_at,
    'updatedAt', m.updated_at,
    'customOptions', coalesce((select jsonb_agg(jsonb_build_object('id', o.id::text, 'memberId', o.member_id::text, 'field', o.field_key, 'rawValue', o.raw_value, 'normalizedValue', o.normalized_value, 'status', o.status::text, 'mergedInto', ro.label_en, 'reviewNote', o.review_note, 'createdAt', o.created_at, 'reviewedAt', o.reviewed_at) order by o.created_at) from public.custom_option_requests o left join public.reference_options ro on ro.id = o.merged_into_option_id where o.member_id = m.id), '[]'::jsonb)
  ) as member_json
  from public.members m
  left join public.addresses a on a.member_id = m.id
`;

export async function getMemberRecord(client: PoolClient, memberId: string): Promise<MemberRecord | null> {
  const result = await client.query<{ member_json: MemberRecord }>(`${MEMBER_JSON} where m.id = $1 and m.deleted_at is null`, [memberId]);
  return result.rows[0]?.member_json ?? null;
}

function filterSql(filter: MemberFilter | undefined, start: number): { clauses: string[]; values: unknown[] } {
  const clauses = ['m.deleted_at is null'];
  const values: unknown[] = [];
  const add = (sql: string, value: unknown) => {
    values.push(value);
    clauses.push(sql.replace('?', `$${start + values.length - 1}`));
  };
  const search = filter?.search?.trim().slice(0, 160);
  if (search) {
    values.push(`%${search}%`);
    const param = `$${start + values.length - 1}`;
    clauses.push(`(m.reference_code ilike ${param} or (m.first_name || ' ' || m.father_name || ' ' || m.grandfather_name) ilike ${param} or m.phone_display ilike ${param} or coalesce(m.email, '') ilike ${param})`);
  }
  if (filter?.status && filter.status !== 'All' && (filter.status === 'Active' || filter.status === 'Inactive')) add('m.status = ?', filter.status);
  if (filter?.membershipType) add('m.membership_type = ?', filter.membershipType.slice(0, 120));
  if (filter?.registrationType) add('m.registration_type = ?', filter.registrationType.slice(0, 120));
  if (typeof filter?.cohortYearEC === 'number' && Number.isInteger(filter.cohortYearEC)) add('m.registration_ec_year = ?', filter.cohortYearEC);
  if (filter?.gubaeAttendance && filter.gubaeAttendance !== 'All' && ['yes', 'no', 'not_sure'].includes(filter.gubaeAttendance)) add('exists (select 1 from public.gubae_rsvp g where g.member_id = m.id and g.will_attend::text = ?)', filter.gubaeAttendance);
  if (filter?.onlyWithUnverifiedOptions) clauses.push("exists (select 1 from public.custom_option_requests o where o.member_id = m.id and o.status = 'unverified')");
  return { clauses, values };
}

export async function listMemberRecords(client: PoolClient, filter?: MemberFilter, all = false): Promise<MemberPageResult> {
  const page = Math.max(1, Math.min(100_000, Math.trunc(filter?.page ?? 1)));
  const pageSize = all ? 10_000 : Math.max(1, Math.min(100, Math.trunc(filter?.pageSize ?? 20)));
  const { clauses, values } = filterSql(filter, 1);
  const where = clauses.join(' and ');
  const count = await client.query<{ total: string }>(`select count(*)::text as total from public.members m where ${where}`, values);
  const rows = await client.query<{ member_json: MemberRecord }>(
    `${MEMBER_JSON} where ${where} order by m.submitted_at desc, m.id desc limit $${values.length + 1} offset $${values.length + 2}`,
    [...values, pageSize, all ? 0 : (page - 1) * pageSize],
  );
  return { items: rows.rows.map((row) => row.member_json), total: Number(count.rows[0]?.total ?? 0), page, pageSize };
}

export async function listTrashMemberRecords(
  client: PoolClient,
  filter?: Pick<MemberFilter, 'search' | 'page' | 'pageSize'>,
): Promise<{ items: TrashMemberRecord[]; total: number; page: number; pageSize: number }> {
  const page = Math.max(1, Math.min(100_000, Math.trunc(filter?.page ?? 1)));
  const pageSize = Math.max(1, Math.min(100, Math.trunc(filter?.pageSize ?? 20)));
  const values: unknown[] = [];
  const clauses = ['m.deleted_at is not null'];
  const search = filter?.search?.trim().slice(0, 160);
  if (search) {
    values.push(`%${search}%`);
    const param = `$${values.length}`;
    clauses.push(`(m.reference_code ilike ${param} or (m.first_name || ' ' || m.father_name || ' ' || m.grandfather_name) ilike ${param} or m.phone_display ilike ${param} or coalesce(m.email, '') ilike ${param})`);
  }
  const where = clauses.join(' and ');
  const count = await client.query<{ total: string }>(`select count(*)::text as total from public.members m where ${where}`, values);
  const rows = await client.query<TrashMemberRecord>(
    `select m.id::text as id, m.reference_code as "referenceCode",
            concat_ws(' ', m.first_name, m.father_name, m.grandfather_name) as "fullName",
            m.phone_display as phone, m.status, coalesce(m.membership_type, '') as "membershipType",
            m.submitted_at as "submittedAt", m.deleted_at as "deletedAt",
            coalesce(m.deletion_reason, '') as "deletionReason"
       from public.members m where ${where}
      order by m.deleted_at desc, m.id desc
      limit $${values.length + 1} offset $${values.length + 2}`,
    [...values, pageSize, (page - 1) * pageSize],
  );
  return { items: rows.rows, total: Number(count.rows[0]?.total ?? 0), page, pageSize };
}

export async function getMemberStats(client: PoolClient): Promise<AdminStats> {
  const result = await client.query<{
    total: string; active: string; inactive: string; pending: string; gubae_yes: string; family_total: string; membership_distribution: Array<{ label: string; count: number }>;
  }>(`select count(*)::text as total,
             count(*) filter (where m.status = 'Active')::text as active,
             count(*) filter (where m.status = 'Inactive')::text as inactive,
             (select count(*)::text from public.custom_option_requests o join public.members x on x.id = o.member_id where x.deleted_at is null and o.status = 'unverified') as pending,
             count(*) filter (where g.will_attend = 'yes')::text as gubae_yes,
             coalesce(sum(g.family_members_count) filter (where g.will_attend = 'yes'), 0)::text as family_total,
             coalesce((select jsonb_agg(jsonb_build_object('label', distribution.label, 'count', distribution.member_count) order by distribution.member_count desc, distribution.label)
                         from (select coalesce(nullif(btrim(membership_type), ''), 'Unassigned') as label, count(*)::integer as member_count
                                 from public.members where deleted_at is null group by 1) distribution), '[]'::jsonb) as membership_distribution
        from public.members m left join public.gubae_rsvp g on g.member_id = m.id where m.deleted_at is null`);
  const row = result.rows[0];
  return {
    total: Number(row?.total ?? 0), active: Number(row?.active ?? 0), inactive: Number(row?.inactive ?? 0),
    pendingUnverifiedOptions: Number(row?.pending ?? 0), gubaeYes: Number(row?.gubae_yes ?? 0), gubaeFamilyTotal: Number(row?.family_total ?? 0),
    membershipTypeDistribution: (row?.membership_distribution ?? []).map((item) => ({ label: item.label, count: Number(item.count) })),
  };
}

export const memberSelectSql = MEMBER_JSON;
