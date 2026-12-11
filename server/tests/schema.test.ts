import { Pool } from 'pg';
import { runMigrations, dropAllTables } from '../src/db/migrate';

const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });

beforeAll(async () => {
  await dropAllTables(pool);
  await runMigrations(pool);
});

afterAll(async () => {
  await pool.end();
});

async function tableExists(pool: Pool, table: string) {
  const { rows } = await pool.query(
    `SELECT to_regclass($1) AS regclass`,
    [table]
  );
  return rows[0].regclass !== null;
}

async function columnExists(pool: Pool, table: string, column: string) {
  const { rows } = await pool.query(
    `SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = $1 AND column_name = $2`,
    [table, column]
  );
  return rows.length > 0;
}

async function constraintExists(pool: Pool, table: string, name: string) {
  const { rows } = await pool.query(
    `SELECT 1 FROM information_schema.table_constraints
     WHERE table_schema = 'public' AND table_name = $1 AND constraint_name = $2`,
    [table, name]
  );
  return rows.length > 0;
}

describe('database schema', () => {
  describe('users table', () => {
    it('exists', async () => {
      expect(await tableExists(pool, 'users')).toBe(true);
    });

    it.each(['id', 'email', 'password_hash', 'role', 'created_at'])(
      'has column %s',
      async (column) => {
        expect(await columnExists(pool, 'users', column)).toBe(true);
      }
    );

    it('has a primary key on id', async () => {
      expect(await constraintExists(pool, 'users', 'users_pkey')).toBe(true);
    });

    it('has a unique constraint on email', async () => {
      expect(await constraintExists(pool, 'users', 'users_email_key')).toBe(true);
    });

    it('rejects duplicate emails', async () => {
      await pool.query(
        "INSERT INTO users (email, password_hash) VALUES ($1, $2)",
        ['alice@example.com', 'hash1']
      );
      await expect(
        pool.query("INSERT INTO users (email, password_hash) VALUES ($1, $2)", [
          'alice@example.com',
          'hash2',
        ])
      ).rejects.toThrow();
    });

    it('restricts role to customer or admin', async () => {
      await expect(
        pool.query(
          "INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3)",
          ['bob@example.com', 'hash1', 'superuser']
        )
      ).rejects.toThrow();
    });
  });

  describe('events table', () => {
    it('exists', async () => {
      expect(await tableExists(pool, 'events')).toBe(true);
    });

    it.each([
      'id',
      'name',
      'code',
      'venue',
      'category',
      'description',
      'event_date',
      'total_seats',
      'available_seats',
      'price',
      'created_at',
    ])('has column %s', async (column) => {
      expect(await columnExists(pool, 'events', column)).toBe(true);
    });

    it('has a primary key on id', async () => {
      expect(await constraintExists(pool, 'events', 'events_pkey')).toBe(true);
    });

    it('has a unique constraint on code', async () => {
      expect(await constraintExists(pool, 'events', 'events_code_key')).toBe(true);
    });

    it('rejects duplicate event codes', async () => {
      await pool.query(
        `INSERT INTO events (name, code, venue, event_date, total_seats, available_seats, price)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        ['Concert', 'EVT-001', 'Hall A', '2027-01-10 20:00:00', 100, 100, 50.0]
      );
      await expect(
        pool.query(
          `INSERT INTO events (name, code, venue, event_date, total_seats, available_seats, price)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          ['Other', 'EVT-001', 'Hall B', '2027-01-11 20:00:00', 50, 50, 30.0]
        )
      ).rejects.toThrow();
    });

    it('requires total_seats >= 1', async () => {
      await expect(
        pool.query(
          `INSERT INTO events (name, code, venue, event_date, total_seats, available_seats, price)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          ['Bad', 'EVT-BAD', 'Venue', '2027-01-10 20:00:00', 0, 0, 10.0]
        )
      ).rejects.toThrow();
    });

    it('requires available_seats >= 0', async () => {
      await expect(
        pool.query(
          `INSERT INTO events (name, code, venue, event_date, total_seats, available_seats, price)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          ['Bad', 'EVT-BAD2', 'Venue', '2027-01-10 20:00:00', 10, -1, 10.0]
        )
      ).rejects.toThrow();
    });
  });

  describe('bookings table', () => {
    it('exists', async () => {
      expect(await tableExists(pool, 'bookings')).toBe(true);
    });

    it.each([
      'id',
      'user_id',
      'event_id',
      'ticket_count',
      'total_price',
      'status',
      'booked_at',
    ])('has column %s', async (column) => {
      expect(await columnExists(pool, 'bookings', column)).toBe(true);
    });

    it('has a primary key on id', async () => {
      expect(await constraintExists(pool, 'bookings', 'bookings_pkey')).toBe(true);
    });

    it('has foreign keys to users and events', async () => {
      expect(await constraintExists(pool, 'bookings', 'bookings_user_id_fkey')).toBe(true);
      expect(await constraintExists(pool, 'bookings', 'bookings_event_id_fkey')).toBe(true);
    });

    it('requires ticket_count >= 1', async () => {
      await expect(
        pool.query(
          `INSERT INTO bookings (user_id, event_id, ticket_count, total_price)
           VALUES ($1, $2, $3, $4)`,
          [1, 1, 0, 100.0]
        )
      ).rejects.toThrow();
    });

    it('cascades deletes when a user is deleted', async () => {
      await pool.query(
        "INSERT INTO users (email, password_hash) VALUES ($1, $2)",
        ['cascade@example.com', 'hash1']
      );
      const { rows } = await pool.query(
        "INSERT INTO bookings (user_id, event_id, ticket_count, total_price) VALUES ($1, $2, $3, $4) RETURNING id",
        [1, 1, 1, 100.0]
      );
      await pool.query('DELETE FROM users WHERE id = $1', [1]);
      const { rows: remaining } = await pool.query(
        'SELECT 1 FROM bookings WHERE id = $1',
        [rows[0].id]
      );
      expect(remaining).toHaveLength(0);
    });
  });
});
