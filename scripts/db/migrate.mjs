import { readFile } from 'node:fs/promises';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const { Client } = pg;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const directory = path.join(root, 'db', 'migrations');
const connectionString = process.env.MIGRATION_DATABASE_URL;
if (!connectionString) throw new Error('MIGRATION_DATABASE_URL must be a direct owner/migration connection, never the app runtime role.');

const parsedConnection = new URL(connectionString);
const isNeon = parsedConnection.hostname.toLowerCase().endsWith('.neon.tech');
const connectionHost = parsedConnection.hostname.toLowerCase().replace(/^\[|\]$/g, '');
const isLocal = ['localhost', '127.0.0.1', '::1'].includes(connectionHost);
if (!isNeon && !isLocal) throw new Error('Migration connection must be local PostgreSQL or Neon with verified TLS.');
const sslModes = parsedConnection.searchParams.getAll('sslmode');
if (['host', 'hostaddr', 'ssl', 'sslrootcert', 'sslcert', 'sslkey'].some((key) => parsedConnection.searchParams.has(key))) {
  throw new Error('Migration connection cannot override its validated host or TLS settings.');
}
if (isNeon && (sslModes.length !== 1 || sslModes[0] !== 'verify-full')) {
  throw new Error('Neon migration connection must set sslmode=verify-full.');
}
const client = new Client({ connectionString });
await client.connect();
try {
  await client.query('create table if not exists public.schema_migrations (version text primary key, applied_at timestamptz not null default timezone(\'utc\', now()))');
  await client.query("select pg_advisory_lock(hashtext('gubae-neon-schema-migrations'))");
  const files = (await readdir(directory)).filter((file) => /^\d+_.+\.sql$/.test(file)).sort();
  for (const file of files) {
    const version = file.split('_', 1)[0];
    const applied = await client.query('select 1 from public.schema_migrations where version = $1', [version]);
    if (applied.rowCount) continue;
    const sql = await readFile(path.join(directory, file), 'utf8');
    await client.query('begin');
    try {
      await client.query(sql);
      await client.query('insert into public.schema_migrations (version) values ($1)', [version]);
      await client.query('commit');
      console.log(`Applied ${file}`);
    } catch (error) {
      await client.query('rollback');
      throw error;
    }
  }
} finally {
  await client.query("select pg_advisory_unlock(hashtext('gubae-neon-schema-migrations'))").catch(() => undefined);
  await client.end();
}
