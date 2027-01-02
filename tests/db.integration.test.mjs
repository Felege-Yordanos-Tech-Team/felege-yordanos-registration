import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import pg from 'pg';

const { Client } = pg;
const databaseUrl = process.env.DATABASE_URL;
const migrationDatabaseUrl = process.env.MIGRATION_DATABASE_URL;
const superAdminId = process.env.TEST_SUPER_ADMIN_ID ?? '00000000-0000-0000-0000-000000000001';
const dataEntryId = process.env.TEST_DATA_ENTRY_ID ?? '00000000-0000-0000-0000-000000000002';
const memberDirectorySource = await readFile(new URL('../lib/server/member-directory.ts', import.meta.url), 'utf8');
const memberDirectoryQuery = memberDirectorySource.match(/const MEMBER_JSON = `([\s\S]*?)`;/)?.[1];
if (!memberDirectoryQuery) throw new Error('Member directory SQL query was not found.');
let available = false;
let probe;

async function asUser(userId, callback) {
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query('begin');
    await client.query(`select set_config('app.user_id', $1, true)`, [userId]);
    const result = await callback(client);
    await client.query('commit');
    return result;
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    throw error;
  } finally {
    await client.end();
  }
}

function skipIfUnavailable(t) {
  if (!available) t.skip('DATABASE_URL is not configured or the database is unavailable.');
}

before(async () => {
  if (!databaseUrl) return;
  try {
    probe = new Client({ connectionString: databaseUrl });
    await probe.connect();
    await probe.query('select 1');
    available = true;
  } catch {
    await probe?.end().catch(() => undefined);
  }
});

after(async () => probe?.end().catch(() => undefined));

beforeEach((t) => skipIfUnavailable(t));

test('data_entry can read but cannot directly change privileged member fields', async (t) => {
  skipIfUnavailable(t);
  await assert.rejects(
    asUser(dataEntryId, (client) => client.query(`update public.members set status = 'Active' where false`)),
  );
});

test('runtime login cannot directly mutate member records', async (t) => {
  skipIfUnavailable(t);
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const result = await client.query(`select
      has_table_privilege(current_user, 'public.members', 'UPDATE') as can_update,
      has_table_privilege(current_user, 'public.members', 'DELETE') as can_delete`);
    assert.equal(result.rows[0].can_update, false);
    assert.equal(result.rows[0].can_delete, false);
  } finally {
    await client.end();
  }
});

test('member directory projection query parses against PostgreSQL', async (t) => {
  skipIfUnavailable(t);
  await asUser(superAdminId, (client) => client.query(`${memberDirectoryQuery} where m.deleted_at is null limit 1`));
});

test('unauthenticated and data_entry callers cannot execute privileged operations', async (t) => {
  skipIfUnavailable(t);
  const anonymous = new Client({ connectionString: databaseUrl });
  await anonymous.connect();
  try {
    await anonymous.query('begin');
    const result = await anonymous.query(`select count(*) from public.members`);
    assert.equal(result.rows[0].count, '0');
    await anonymous.query('rollback');
  } finally {
    await anonymous.end();
  }
  await assert.rejects(asUser(dataEntryId, (client) => client.query(
    `select * from public.super_admin_soft_delete_member($1, $2)`,
    [crypto.randomUUID(), 'permission test'],
  )));
});

test('deactivated staff loses database access immediately', async (t) => {
  skipIfUnavailable(t);
  await asUser(superAdminId, (client) => client.query(
    `select public.super_admin_deactivate_staff($1, $2)`,
    [dataEntryId, 'deactivation test'],
  ));
  try {
    const result = await asUser(dataEntryId, (client) => client.query(`select count(*) from public.members`));
    assert.equal(result.rows[0].count, '0');
  } finally {
    await asUser(superAdminId, (client) => client.query(
      `select public.super_admin_upsert_staff($1, $2, $3::public.staff_role[])`,
      [dataEntryId, 'Fake Data Entry', ['data_entry']],
    ));
  }
});

test('deactivation revokes active local-auth sessions', async (t) => {
  skipIfUnavailable(t);
  if (!migrationDatabaseUrl) {
    t.skip('MIGRATION_DATABASE_URL is required to create and clean up an auth fixture.');
    return;
  }
  const userId = randomUUID();
  const tokenHash = createHash('sha256').update(randomUUID()).digest('hex');
  const owner = new Client({ connectionString: migrationDatabaseUrl });
  await owner.connect();
  try {
    await owner.query('begin');
    await owner.query(
      `insert into public.staff_profiles (user_id, display_name, active) values ($1, 'Session Fixture', true)`,
      [userId],
    );
    await owner.query(
      `insert into public.auth_credentials (user_id, email, password_hash) values ($1, $2, $3)`,
      [userId, `${userId}@example.test`, `scrypt$32768$8$1$${'a'.repeat(22)}$${'b'.repeat(86)}`],
    );
    await owner.query(
      `insert into public.user_roles (user_id, role, active) values ($1, 'data_entry', true)`,
      [userId],
    );
    await owner.query('commit');

    await asUser(userId, (client) => client.query(
      `select public.local_auth_create_session($1, $2, $3::timestamptz)`,
      [userId, tokenHash, new Date(Date.now() + 60 * 60 * 1000).toISOString()],
    ));
    const active = await asUser(superAdminId, (client) => client.query(
      `select * from public.local_auth_get_session($1)`, [tokenHash],
    ));
    assert.equal(active.rowCount, 1);

    await asUser(superAdminId, (client) => client.query(
      `select public.super_admin_deactivate_staff($1, $2)`, [userId, 'session revocation test'],
    ));
    const revoked = await asUser(superAdminId, (client) => client.query(
      `select * from public.local_auth_get_session($1)`, [tokenHash],
    ));
    assert.equal(revoked.rowCount, 0);
  } finally {
    await owner.query('delete from public.auth_sessions where user_id = $1', [userId]).catch(() => undefined);
    await owner.query('delete from public.auth_credentials where user_id = $1', [userId]).catch(() => undefined);
    await owner.query('delete from public.user_roles where user_id = $1', [userId]).catch(() => undefined);
    await owner.query('delete from public.staff_profiles where user_id = $1', [userId]).catch(() => undefined);
    await owner.end();
  }
});

test('duplicate phone numbers produce warnings without blocking registration', async (t) => {
  skipIfUnavailable(t);
  const dates = await asUser(dataEntryId, (client) => client.query(`select to_char(public.ethiopian_to_gregorian(2000, 1, 1), 'YYYY-MM-DD') as birth, to_char(public.ethiopian_to_gregorian(2019, 1, 1), 'YYYY-MM-DD') as registration`));
  const makePayload = (submissionId, firstName) => ({
    submission_id: submissionId, first_name: firstName, father_name: 'Duplicate', grandfather_name: 'Test', mother_full_name: 'Fake Mother',
    phone: '+251911000004', birth_ec_year: 2000, birth_ec_month: 1, birth_ec_day: 1, birth_date_gregorian: dates.rows[0].birth,
    registration_ec_year: 2019, registration_ec_month: 1, registration_ec_day: 1, registration_date_gregorian: dates.rows[0].registration,
    gender: 'other', marital_status: 'single', registration_type: 'new', membership_type: 'Regular', country: 'Ethiopia', city: 'Addis Ababa', will_attend: 'yes',
  });
  const result = await asUser(dataEntryId, async (client) => {
    const first = await client.query(`select * from public.register_staff_member($1::jsonb)`, [JSON.stringify(makePayload(crypto.randomUUID(), 'First'))]);
    const second = await client.query(`select * from public.register_staff_member($1::jsonb)`, [JSON.stringify(makePayload(crypto.randomUUID(), 'Second'))]);
    return { first: first.rows[0], second: second.rows[0] };
  });
  assert.notEqual(result.first.member_id, result.second.member_id);
  assert.ok(result.second.duplicate_warnings.phone.length >= 1);
});

test('registration is idempotent and enforces Gubae family count', async (t) => {
  skipIfUnavailable(t);
  const submissionId = crypto.randomUUID();
  const result = await asUser(dataEntryId, async (client) => {
    const dates = await client.query(`select to_char(public.ethiopian_to_gregorian(2000, 1, 1), 'YYYY-MM-DD') as birth, to_char(public.ethiopian_to_gregorian(2019, 1, 1), 'YYYY-MM-DD') as registration`);
    const payload = {
      submission_id: submissionId, first_name: 'Fake', father_name: 'Member', grandfather_name: 'Test', mother_full_name: 'Fake Mother',
      phone: '+251911000001', email: 'fake@example.test', birth_ec_year: 2000, birth_ec_month: 1, birth_ec_day: 1,
      birth_date_gregorian: dates.rows[0].birth, registration_ec_year: 2019, registration_ec_month: 1, registration_ec_day: 1,
      registration_date_gregorian: dates.rows[0].registration, gender: 'other', marital_status: 'single', registration_type: 'new', membership_type: 'Regular',
      country: 'Ethiopia', city: 'Addis Ababa', will_attend: 'no', family_members_count: 8, consent_version: 'test',
    };
    const first = await client.query(`select * from public.register_staff_member($1::jsonb)`, [JSON.stringify(payload)]);
    const second = await client.query(`select * from public.register_staff_member($1::jsonb)`, [JSON.stringify(payload)]);
    const gubae = await client.query(`select family_members_count from public.gubae_rsvp where member_id = $1`, [first.rows[0].member_id]);
    return { first: first.rows[0], second: second.rows[0], familyCount: gubae.rows[0].family_members_count };
  });
  assert.equal(result.first.member_id, result.second.member_id);
  assert.equal(result.second.duplicate_warnings.idempotent_retry, true);
  assert.equal(result.familyCount, 0);
});

test('rejecting custom options preserves the submitted member values', async (t) => {
  skipIfUnavailable(t);
  const memberId = await asUser(dataEntryId, async (client) => {
    const dates = await client.query(`select to_char(public.ethiopian_to_gregorian(2000, 1, 1), 'YYYY-MM-DD') as birth, to_char(public.ethiopian_to_gregorian(2019, 1, 1), 'YYYY-MM-DD') as registration`);
    const values = {
      city: 'Test Custom City', subCity: 'Test Custom Sub City', educationField: 'Test Custom Field',
      educationInstitution: 'Test Custom Institution', spiritualEducation: 'Test Custom Spiritual Education',
      spiritualPlace: 'Test Custom Place', spiritualTeacher: 'Test Custom Teacher',
    };
    const payload = {
      submission_id: randomUUID(), first_name: 'Custom', father_name: 'Option', grandfather_name: 'Reject',
      mother_full_name: 'Test Mother', phone: '+251911000006', birth_ec_year: 2000, birth_ec_month: 1,
      birth_ec_day: 1, birth_date_gregorian: dates.rows[0].birth, registration_ec_year: 2019,
      registration_ec_month: 1, registration_ec_day: 1, registration_date_gregorian: dates.rows[0].registration,
      gender: 'other', marital_status: 'single', registration_type: 'new', membership_type: 'Regular', country: 'Ethiopia',
      city: values.city, city_unverified: true, sub_city: values.subCity, sub_city_unverified: true,
      will_attend: 'no',
      education: [{ level: 'other', field: values.educationField, field_unverified: true, institution: values.educationInstitution, institution_unverified: true }],
      spiritual_education: [{ spiritual_education: values.spiritualEducation, spiritual_education_unverified: true, place: values.spiritualPlace, place_unverified: true, granted_by: values.spiritualTeacher, granted_by_unverified: true }],
      custom_options: Object.entries(values).map(([field, raw_value]) => ({ field, raw_value })),
    };
    const created = await client.query(`select member_id from public.register_staff_member($1::jsonb)`, [JSON.stringify(payload)]);
    return created.rows[0].member_id;
  });

  await asUser(superAdminId, async (client) => {
    const options = await client.query(`select id from public.custom_option_requests where member_id = $1 and status = 'unverified'`, [memberId]);
    assert.equal(options.rowCount, 7);
    for (const option of options.rows) {
      await client.query(`select public.super_admin_resolve_custom_option($1, 'rejected', null, null)`, [option.id]);
    }
    const result = await client.query(`select a.city, a.sub_city, e.field, e.institution, s.spiritual_education, s.place, s.granted_by,
        (select count(*) from public.custom_option_requests o where o.member_id = m.id and o.status = 'rejected') as rejected_count
      from public.members m join public.addresses a on a.member_id = m.id
      join public.education e on e.member_id = m.id join public.spiritual_education s on s.member_id = m.id
      where m.id = $1`, [memberId]);
    assert.deepEqual(result.rows[0], {
      city: 'Test Custom City', sub_city: 'Test Custom Sub City', field: 'Test Custom Field',
      institution: 'Test Custom Institution', spiritual_education: 'Test Custom Spiritual Education',
      place: 'Test Custom Place', granted_by: 'Test Custom Teacher', rejected_count: '7',
    });
  });
});

test('malformed child data rolls back the whole registration', async (t) => {
  skipIfUnavailable(t);
  const submissionId = crypto.randomUUID();
  await assert.rejects(asUser(dataEntryId, async (client) => {
    const dates = await client.query(`select to_char(public.ethiopian_to_gregorian(2000, 1, 1), 'YYYY-MM-DD') as birth, to_char(public.ethiopian_to_gregorian(2019, 1, 1), 'YYYY-MM-DD') as registration`);
    const payload = { submission_id: submissionId, first_name: 'Rollback', father_name: 'Fake', grandfather_name: 'Test', mother_full_name: 'Fake Mother', phone: '+251911000002', birth_ec_year: 2000, birth_ec_month: 1, birth_ec_day: 1, birth_date_gregorian: dates.rows[0].birth, registration_ec_year: 2019, registration_ec_month: 1, registration_ec_day: 1, registration_date_gregorian: dates.rows[0].registration, gender: 'other', marital_status: 'single', registration_type: 'new', membership_type: 'Regular', country: 'Ethiopia', city: 'Addis Ababa', will_attend: 'yes', contacts: [{ contact_type: 'emergency', phone: '1' }] };
    await client.query(`select * from public.register_staff_member($1::jsonb)`, [JSON.stringify(payload)]);
  }));
  const rows = await asUser(dataEntryId, (client) => client.query(`select id from public.members where submission_id = $1`, [submissionId]));
  assert.equal(rows.rows.length, 0);
});

test('concurrent super_admin edits produce one optimistic-lock conflict', async (t) => {
  skipIfUnavailable(t);
  const submissionId = crypto.randomUUID();
  const member = await asUser(dataEntryId, async (client) => {
    const dates = await client.query(`select to_char(public.ethiopian_to_gregorian(2000, 1, 1), 'YYYY-MM-DD') as birth, to_char(public.ethiopian_to_gregorian(2019, 1, 1), 'YYYY-MM-DD') as registration`);
    const payload = { submission_id: submissionId, first_name: 'Concurrent', father_name: 'Fake', grandfather_name: 'Test', mother_full_name: 'Fake Mother', phone: '+251911000003', birth_ec_year: 2000, birth_ec_month: 1, birth_ec_day: 1, birth_date_gregorian: dates.rows[0].birth, registration_ec_year: 2019, registration_ec_month: 1, registration_ec_day: 1, registration_date_gregorian: dates.rows[0].registration, gender: 'other', marital_status: 'single', registration_type: 'new', membership_type: 'Regular', country: 'Ethiopia', city: 'Addis Ababa', will_attend: 'yes' };
    const created = await client.query(`select * from public.register_staff_member($1::jsonb)`, [JSON.stringify(payload)]);
    return created.rows[0].member_id;
  });
  const current = await asUser(superAdminId, (client) => client.query(`select version from public.members where id = $1`, [member]));
  const expectedVersion = current.rows[0].version;
  const attempt = async (status) => {
    const client = new Client({ connectionString: databaseUrl });
    await client.connect();
    try {
      await client.query('begin');
      await client.query(`select set_config('app.user_id', $1, true)`, [superAdminId]);
      await client.query(`select * from public.super_admin_set_status($1, $2, $3)`, [member, status, expectedVersion]);
      await client.query('commit');
      return 'success';
    } catch (error) {
      await client.query('rollback').catch(() => undefined);
      return error.code;
    } finally {
      await client.end();
    }
  };
  const results = await Promise.all([attempt('Active'), attempt('Inactive')]);
  assert.equal(results.filter((result) => result === 'success').length, 1);
  assert.equal(results.filter((result) => result === '40001').length, 1);
});

test('super admin member lifecycle moves records through trash safely', async (t) => {
  skipIfUnavailable(t);
  const submissionId = randomUUID();
  const member = await asUser(dataEntryId, async (client) => {
    const dates = await client.query(`select to_char(public.ethiopian_to_gregorian(2000, 1, 1), 'YYYY-MM-DD') as birth, to_char(public.ethiopian_to_gregorian(2019, 1, 1), 'YYYY-MM-DD') as registration`);
    const payload = { submission_id: submissionId, first_name: 'Trash', father_name: 'Lifecycle', grandfather_name: 'Test', mother_full_name: 'Test Mother', phone: '+251911000004', birth_ec_year: 2000, birth_ec_month: 1, birth_ec_day: 1, birth_date_gregorian: dates.rows[0].birth, registration_ec_year: 2019, registration_ec_month: 1, registration_ec_day: 1, registration_date_gregorian: dates.rows[0].registration, gender: 'other', marital_status: 'single', registration_type: 'new', membership_type: 'Regular', country: 'Ethiopia', city: 'Addis Ababa', will_attend: 'yes' };
    const created = await client.query(`select * from public.register_staff_member($1::jsonb)`, [JSON.stringify(payload)]);
    return created.rows[0].member_id;
  });

  await asUser(superAdminId, (client) => client.query(
    `select public.super_admin_soft_delete_member($1, $2)`, [member, 'lifecycle test'],
  ));
  const trash = await asUser(superAdminId, (client) => client.query(
    `select id, deleted_at from public.members where id = $1 and deleted_at is not null`, [member],
  ));
  assert.equal(trash.rowCount, 1);
  await assert.rejects(asUser(dataEntryId, (client) => client.query(
    `select public.super_admin_restore_member($1)`, [member],
  )));

  await asUser(superAdminId, (client) => client.query(
    `select public.super_admin_restore_member($1)`, [member],
  ));
  const restored = await asUser(dataEntryId, (client) => client.query(
    `select count(*)::text as count from public.members where id = $1 and deleted_at is null`, [member],
  ));
  assert.equal(restored.rows[0].count, '1');

  await asUser(superAdminId, (client) => client.query(
    `select public.super_admin_soft_delete_member($1, $2)`, [member, 'permanent lifecycle test'],
  ));
  const purge = await asUser(superAdminId, (client) => client.query(
    `select public.super_admin_begin_member_purge($1) as purge`, [member],
  ));
  await asUser(superAdminId, (client) => client.query(
    `select public.super_admin_permanently_delete_member($1, $2)`, [member, purge.rows[0].purge.request_id],
  ));
  const removed = await asUser(superAdminId, (client) => client.query(
    `select count(*)::text as count from public.members where id = $1`, [member],
  ));
  assert.equal(removed.rows[0].count, '0');
  const audit = await asUser(superAdminId, (client) => client.query(
    `select count(*)::text as count from public.audit_logs where target_id = $1 and action = 'member_permanently_deleted'`, [member],
  ));
  assert.equal(audit.rows[0].count, '1');
});

test('audit rows are append-only', async (t) => {
  skipIfUnavailable(t);
  const rows = await asUser(superAdminId, (client) => client.query(`select id from public.audit_logs limit 1`));
  if (!rows.rowCount) {
    t.skip('No audit row exists in this test database.');
    return;
  }
  await assert.rejects(asUser(superAdminId, async (client) => {
    const row = rows;
    await client.query(`update public.audit_logs set action = 'tampered' where id = $1`, [row.rows[0].id]);
  }));
});
