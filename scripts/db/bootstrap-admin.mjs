import { randomBytes, randomUUID, scryptSync } from 'node:crypto';
import pg from 'pg';
import { loadLocalEnv } from './load-env.mjs';

const { Client } = pg;
loadLocalEnv();
const email = String(process.env.ADMIN_EMAIL ?? '').trim().toLowerCase();
const password = String(process.env.ADMIN_INITIAL_PASSWORD ?? '');
const displayName = String(process.env.ADMIN_DISPLAY_NAME ?? 'Super Administrator').trim().slice(0, 120);
const connectionString = process.env.MIGRATION_DATABASE_URL;
if (!connectionString) throw new Error('MIGRATION_DATABASE_URL must be a direct owner/migration connection.');
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || Buffer.byteLength(email, 'utf8') > 160) throw new Error('A valid email is required.');
if (password.length < 12 || Buffer.byteLength(password, 'utf8') > 1024) throw new Error('Password must be 12-1024 UTF-8 bytes.');
if (!displayName) throw new Error('Display name is required.');

const salt = randomBytes(16);
const derived = scryptSync(password, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
const passwordHash = `scrypt$32768$8$1$${salt.toString('base64url')}$${derived.toString('base64url')}`;
const parsedConnection = new URL(connectionString);
const isNeon = parsedConnection.hostname.toLowerCase().endsWith('.neon.tech');
const connectionHost = parsedConnection.hostname.toLowerCase().replace(/^\[|\]$/g, '');
const isLocal = ['localhost', '127.0.0.1', '::1'].includes(connectionHost);
if (!isNeon && !isLocal) throw new Error('Bootstrap connection must be local PostgreSQL or Neon with verified TLS.');
const sslModes = parsedConnection.searchParams.getAll('sslmode');
if (['host', 'hostaddr', 'ssl', 'sslrootcert', 'sslcert', 'sslkey'].some((key) => parsedConnection.searchParams.has(key))) {
  throw new Error('Bootstrap connection cannot override its validated host or TLS settings.');
}
if (isNeon && (sslModes.length !== 1 || sslModes[0] !== 'verify-full')) {
  throw new Error('Neon bootstrap connection must set sslmode=verify-full.');
}
const client = new Client({ connectionString });
await client.connect();
try {
  await client.query('begin');
  await client.query(`select pg_advisory_xact_lock(hashtext('gubaei.local-auth.bootstrap'))`);
  const credentialedSuperAdmin = await client.query(
    `select 1
       from public.user_roles ur
       join public.auth_credentials c on c.user_id = ur.user_id
      where ur.role = 'super_admin' and ur.active
      limit 1`,
  );
  if (credentialedSuperAdmin.rowCount) throw new Error('A credentialed super_admin already exists; refusing to overwrite it.');
  const seededSuperAdmin = await client.query(
    `select ur.user_id
       from public.user_roles ur
       left join public.auth_credentials c on c.user_id = ur.user_id
      where ur.role = 'super_admin' and ur.active and c.user_id is null
      order by ur.user_id
      limit 1`,
  );
  const existing = await client.query('select user_id from public.auth_credentials where email = $1 for update', [email]);
  if (existing.rowCount) throw new Error('An account with that email already exists; refusing to overwrite it.');
  const userId = seededSuperAdmin.rows[0]?.user_id ?? randomUUID();
  await client.query(
    `insert into public.staff_profiles (user_id, display_name, active) values ($1, $2, true)
     on conflict (user_id) do update set display_name = excluded.display_name, active = true`,
    [userId, displayName],
  );
  await client.query('insert into public.auth_credentials (user_id, email, password_hash) values ($1, $2, $3)', [userId, email, passwordHash]);
  await client.query(`insert into public.user_roles (user_id, role, active, granted_by)
    values ($1, 'super_admin', true, $1)
    on conflict (user_id, role) do update set active = true, granted_by = excluded.granted_by, granted_at = timezone('utc', now())`, [userId]);
  await client.query('commit');
  console.log(`Local super-admin ready: ${email} (${userId})`);
} catch (error) {
  await client.query('rollback').catch(() => undefined);
  throw error;
} finally {
  await client.end();
}
