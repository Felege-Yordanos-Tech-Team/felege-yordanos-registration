import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import pg from 'pg';

const { Client } = pg;
const databaseUrl = process.env.DATABASE_URL;
const migrationDatabaseUrl = process.env.MIGRATION_DATABASE_URL;
const superAdminId = process.env.TEST_SUPER_ADMIN_ID ?? '00000000-0000-0000-0000-000000000001';
const dataEntryId = process.env.TEST_DATA_ENTRY_ID ?? '00000000-0000-0000-0000-000000000002';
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
    gender: 'other', marital_status: 'single', registration_type: 'new', country: 'Ethiopia', city: 'Addis Ababa', will_attend: 'yes',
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
      registration_date_gregorian: dates.rows[0].registration, gender: 'other', marital_status: 'single', registration_type: 'new',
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

test('malformed child data rolls back the whole registration', async (t) => {
  skipIfUnavailable(t);
  const submissionId = crypto.randomUUID();
  await assert.rejects(asUser(dataEntryId, async (client) => {
    const dates = await client.query(`select to_char(public.ethiopian_to_gregorian(2000, 1, 1), 'YYYY-MM-DD') as birth, to_char(public.ethiopian_to_gregorian(2019, 1, 1), 'YYYY-MM-DD') as registration`);
    const payload = { submission_id: submissionId, first_name: 'Rollback', father_name: 'Fake', grandfather_name: 'Test', mother_full_name: 'Fake Mother', phone: '+251911000002', birth_ec_year: 2000, birth_ec_month: 1, birth_ec_day: 1, birth_date_gregorian: dates.rows[0].birth, registration_ec_year: 2019, registration_ec_month: 1, registration_ec_day: 1, registration_date_gregorian: dates.rows[0].registration, gender: 'other', marital_status: 'single', registration_type: 'new', country: 'Ethiopia', city: 'Addis Ababa', will_attend: 'yes', contacts: [{ contact_type: 'emergency', phone: '1' }] };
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
    const payload = { submission_id: submissionId, first_name: 'Concurrent', father_name: 'Fake', grandfather_name: 'Test', mother_full_name: 'Fake Mother', phone: '+251911000003', birth_ec_year: 2000, birth_ec_month: 1, birth_ec_day: 1, birth_date_gregorian: dates.rows[0].birth, registration_ec_year: 2019, registration_ec_month: 1, registration_ec_day: 1, registration_date_gregorian: dates.rows[0].registration, gender: 'other', marital_status: 'single', registration_type: 'new', country: 'Ethiopia', city: 'Addis Ababa', will_attend: 'yes' };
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
      await client.query(`select * from public.super_admin_set_verification($1, $2, $3, $4, $5)`, [member, '', 'regular', status, expectedVersion]);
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

test('audit rows are append-only', async (t) => {
  skipIfUnavailable(t);
  const rows = await asUser(superAdminId, (client) => client.query(`select id from public.audit_logs limit 1`));
  if (!rows.rowCount) {
    t.skip('No audit row exists in the fake-data database.');
    return;
  }
  await assert.rejects(asUser(superAdminId, async (client) => {
    const row = rows;
    await client.query(`update public.audit_logs set action = 'tampered' where id = $1`, [row.rows[0].id]);
  }));
});
