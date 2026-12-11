import { Pool, type PoolClient } from 'pg';

export function createPool(connectionString: string) {
  return new Pool({ connectionString });
}

export async function query(pool: Pool, text: string, params?: unknown[]) {
  return pool.query(text, params);
}

export async function transaction<T>(pool: Pool, work: (client: PoolClient) => Promise<T>) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {
      /* ignore rollback failures */
    });
    throw error;
  } finally {
    client.release();
  }
}
