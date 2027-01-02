import { Pool, type PoolClient, type QueryResultRow } from 'pg';

const globalForDb = globalThis as unknown as { neonPool?: Pool };

function requireDatabaseUrl(): string {
  const value = process.env.DATABASE_URL;
  if (!value) throw new Error('DATABASE_URL is required for Neon Postgres.');
  return value;
}

function getPool(): Pool {
  if (!globalForDb.neonPool) {
    globalForDb.neonPool = new Pool({
      connectionString: requireDatabaseUrl(),
      max: Number(process.env.DB_POOL_MAX ?? 20),
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      ssl: process.env.NODE_ENV === 'production' || process.env.DATABASE_URL?.includes('neon.tech')
        ? { rejectUnauthorized: true }
        : undefined,
    });
  }
  return globalForDb.neonPool;
}

async function assertRestrictedRuntimeRole(client: PoolClient): Promise<void> {
  const result = await client.query<{ rolname: string; rolsuper: boolean; rolbypassrls: boolean; is_database_owner: boolean; owns_public_table: boolean }>(
    `select current_user as rolname, r.rolsuper, r.rolbypassrls,
            current_user = pg_get_userbyid(d.datdba) as is_database_owner,
            exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
                    where n.nspname = 'public' and c.relkind in ('r', 'p') and c.relowner = r.oid) as owns_public_table
       from pg_roles r cross join pg_database d
      where r.rolname = current_user and d.datname = current_database()`,
  );
  const role = result.rows[0];
  if (!role || role.rolsuper || role.rolbypassrls || role.is_database_owner || role.owns_public_table) {
    throw new Error('DATABASE_URL must use a restricted non-owner role without BYPASSRLS.');
  }
}

export async function withUserTransaction<T>(
  userId: string,
  callback: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('begin');
    await assertRestrictedRuntimeRole(client);
    await client.query(`select set_config('app.user_id', $1, true)`, [userId]);
    const result = await callback(client);
    await client.query('commit');
    return result;
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export async function queryAsUser<T extends QueryResultRow>(
  userId: string,
  text: string,
  values: unknown[] = [],
): Promise<T[]> {
  return withUserTransaction(userId, async (client) => {
    const result = await client.query<T>(text, values);
    return result.rows;
  });
}

export async function consumeLoginRateLimit(keyHash: string): Promise<boolean> {
  const client = await getPool().connect();
  try {
    await assertRestrictedRuntimeRole(client);
    const result = await client.query<{ allowed: boolean }>(
      `select public.consume_login_rate_limit($1) as allowed`,
      [keyHash],
    );
    return result.rows[0]?.allowed === true;
  } finally {
    client.release();
  }
}

export async function queryAuth<T extends QueryResultRow>(
  text: string,
  values: unknown[] = [],
): Promise<T[]> {
  const client = await getPool().connect();
  try {
    await assertRestrictedRuntimeRole(client);
    const result = await client.query<T>(text, values);
    return result.rows;
  } finally {
    client.release();
  }
}
