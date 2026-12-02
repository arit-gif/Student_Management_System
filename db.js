import crypto from 'node:crypto';
import pg from 'pg';

const { Pool } = pg;

export function createPool(connectionString = process.env.DATABASE_URL) {
  const isLocal = !connectionString || connectionString.includes('localhost') || connectionString.includes('127.0.0.1');
  return new Pool({
    connectionString,
    ssl: isLocal ? false : { rejectUnauthorized: false }
  });
}

export class PostgresAdapter {
  constructor(pool) {
    this.pool = pool;
  }

  async initSchema() {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS students (
        id_key TEXT PRIMARY KEY,
        data JSONB NOT NULL,
        revision UUID NOT NULL,
        created_order BIGSERIAL
      );
      CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        expires_at TIMESTAMPTZ NOT NULL
      );
      CREATE TABLE IF NOT EXISTS login_attempts (
        client_key TEXT PRIMARY KEY,
        attempts INTEGER NOT NULL,
        expires_at TIMESTAMPTZ NOT NULL
      );
    `);
  }

  async checkLoginRateLimit(clientKey, maxAttempts = 5) {
    await this.pool.query('DELETE FROM login_attempts WHERE expires_at <= NOW()');
    const { rows } = await this.pool.query(
      'SELECT attempts FROM login_attempts WHERE client_key = $1 AND expires_at > NOW()',
      [clientKey]
    );
    return rows.length > 0 && rows[0].attempts >= maxAttempts;
  }

  async recordFailedLogin(clientKey, windowMinutes = 15) {
    await this.pool.query(
      `INSERT INTO login_attempts (client_key, attempts, expires_at)
       VALUES ($1, 1, NOW() + ($2 || ' minutes')::INTERVAL)
       ON CONFLICT (client_key)
       DO UPDATE SET attempts = login_attempts.attempts + 1,
                     expires_at = NOW() + ($2 || ' minutes')::INTERVAL`,
      [clientKey, String(windowMinutes)]
    );
  }

  async clearLoginAttempts(clientKey) {
    await this.pool.query('DELETE FROM login_attempts WHERE client_key = $1', [clientKey]);
  }

  async createSession(tokenHash, ttlHours = 12) {
    await this.pool.query('DELETE FROM sessions WHERE expires_at <= NOW()');
    await this.pool.query(
      `INSERT INTO sessions (token_hash, expires_at) VALUES ($1, NOW() + ($2 || ' hours')::INTERVAL)`,
      [tokenHash, String(ttlHours)]
    );
  }

  async verifySession(tokenHash) {
    const { rows } = await this.pool.query(
      'SELECT token_hash FROM sessions WHERE token_hash = $1 AND expires_at > NOW()',
      [tokenHash]
    );
    return rows.length > 0;
  }

  async revokeSession(tokenHash) {
    await this.pool.query('DELETE FROM sessions WHERE token_hash = $1', [tokenHash]);
  }

  async listStudents() {
    const { rows } = await this.pool.query(
      'SELECT id_key, data, revision FROM students ORDER BY created_order ASC'
    );
    return rows.map((row) => ({ idKey: row.id_key, ...row.data, revision: row.revision }));
  }

  async createStudent(student) {
    const revision = crypto.randomUUID();
    const payload = student.toJSON();
    try {
      await this.pool.query(
        'INSERT INTO students (id_key, data, revision) VALUES ($1, $2::jsonb, $3)',
        [student.idKey, JSON.stringify(payload), revision]
      );
      return { idKey: student.idKey, ...payload, revision };
    } catch (err) {
      if (err.code === '23505') {
        const conflict = new Error(`Student ID "${student.studentId}" already exists.`);
        conflict.statusCode = 409;
        throw conflict;
      }
      throw err;
    }
  }

  async updateStudent(idKey, student, expectedRevision) {
    if (!expectedRevision) {
      const err = new Error('Current record revision is required for updates.');
      err.statusCode = 409;
      throw err;
    }
    const nextRevision = crypto.randomUUID();
    const payload = student.toJSON();
    const result = await this.pool.query(
      `UPDATE students SET data = $1::jsonb, revision = $2
       WHERE id_key = $3 AND revision = $4
       RETURNING id_key, data, revision`,
      [JSON.stringify(payload), nextRevision, idKey, expectedRevision]
    );
    if (result.rowCount === 0) {
      const exists = await this.pool.query('SELECT 1 FROM students WHERE id_key = $1', [idKey]);
      if (exists.rowCount === 0) {
        const notFound = new Error('Student record not found.');
        notFound.statusCode = 404;
        throw notFound;
      }
      const conflict = new Error('Stale revision: this record was modified in another session.');
      conflict.statusCode = 409;
      throw conflict;
    }
    const row = result.rows[0];
    return { idKey: row.id_key, ...row.data, revision: row.revision };
  }

  async deleteStudent(idKey, expectedRevision) {
    if (!expectedRevision) {
      const err = new Error('Current record revision is required for deletion.');
      err.statusCode = 409;
      throw err;
    }
    const result = await this.pool.query(
      'DELETE FROM students WHERE id_key = $1 AND revision = $2',
      [idKey, expectedRevision]
    );
    if (result.rowCount === 0) {
      const exists = await this.pool.query('SELECT 1 FROM students WHERE id_key = $1', [idKey]);
      if (exists.rowCount === 0) {
        const notFound = new Error('Student record not found.');
        notFound.statusCode = 404;
        throw notFound;
      }
      const conflict = new Error('Stale revision: record changed before deletion.');
      conflict.statusCode = 409;
      throw conflict;
    }
  }

  async mergeBackup(validatedStudents) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      for (const student of validatedStudents) {
        const revision = crypto.randomUUID();
        const payload = student.toJSON();
        await client.query(
          `INSERT INTO students (id_key, data, revision)
           VALUES ($1, $2::jsonb, $3)
           ON CONFLICT (id_key)
           DO UPDATE SET data = EXCLUDED.data, revision = EXCLUDED.revision`,
          [student.idKey, JSON.stringify(payload), revision]
        );
      }
      await client.query('COMMIT');
      return validatedStudents.length;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
}
