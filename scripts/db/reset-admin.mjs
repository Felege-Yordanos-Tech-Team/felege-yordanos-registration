import { randomBytes, scryptSync } from 'node:crypto';
import pg from 'pg';
import { loadLocalEnv } from './load-env.mjs';

const { Client } = pg;
loadLocalEnv();
const email = String(process.env.ADMIN_EMAIL ?? '').trim().toLowerCase();
const password = String(process.env.ADMIN_INITIAL_PASSWORD ?? '');
const connectionString = process.env.MIGRATION_DATABASE_URL;

if (!connectionString) throw new Error('MIGRATION_DATABASE_URL must be a direct owner/migration connection.');
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || Buffer.byteLength(email, 'utf8') > 160) throw new Error('A valid ADMIN_EMAIL is required.');
if (password.length < 12 || Buffer.byteLength(password, 'utf8') > 1024) throw new Error('ADMIN_INITIAL_PASSWORD must be 12-1024 UTF-8 bytes.');

const salt = randomBytes(16);
const derived = scryptSync(password, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
const passwordHash = `scrypt$32768$8$1$${salt.toString('base64url')}$${derived.toString('base64url')}`;
const parsedConnection = new URL(connectionString);
const isNeon = parsedConnection.hostname.toLowerCase().endsWith('.neon.tech');
const connectionHost = parsedConnection.hostname.toLowerCase().replace(/^\[|\]$/g, '');
const isLocal = ['localhost', '127.0.0.1', '::1'].includes(connectionHost);
if (!isNeon && !isLocal) throw new Error('Password reset connection must be local PostgreSQL or Neon with verified TLS.');
const sslModes = parsedConnection.searchParams.getAll('sslmode');
if (['host', 'hostaddr', 'ssl', 'sslrootcert', 'sslcert', 'sslkey'].some((key) => parsedConnection.searchParams.has(key))) {
  throw new Error('Password reset connection cannot override its validated host or TLS settings.');
}
if (isNeon && (sslModes.length !== 1 || sslModes[0] !== 'verify-full')) {
  throw new Error('Neon password reset connection must set sslmode=verify-full.');
}
const client = new Client({ connectionString });
await client.connect();
try {
  await client.query('begin');
  await client.query(`select pg_advisory_xact_lock(hashtext('gubaei.local-auth.password-reset'))`);
  const account = await client.query(
    `select c.user_id
       from public.auth_credentials c
       join public.staff_profiles sp on sp.user_id = c.user_id
       join public.user_roles ur on ur.user_id = c.user_id
      where c.email = $1 and ur.role = 'super_admin' and ur.active
      for update`,
    [email],
  );
  if (!account.rowCount) throw new Error('No active super_admin account exists for ADMIN_EMAIL.');
  const userId = account.rows[0].user_id;
  await client.query(
    `update public.auth_credentials
        set password_hash = $2, updated_at = timezone('utc', now())
      where user_id = $1`,
    [userId, passwordHash],
  );
  await client.query(
    `update public.auth_sessions
        set revoked_at = coalesce(revoked_at, timezone('utc', now()))
      where user_id = $1 and revoked_at is null`,
    [userId],
  );
  await client.query('commit');
  console.log(`Local super-admin password reset: ${email}`);
} catch (error) {
  await client.query('rollback').catch(() => undefined);
  throw error;
} finally {
  await client.end();
}
