import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createPool, PostgresAdapter } from './db.js';
import { Student, normalizeStudentId, ValidationError } from './models.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function timingSafePasswordMatch(input, expected) {
  const a = Buffer.from(String(input || ''));
  const b = Buffer.from(String(expected || ''));
  if (a.length !== b.length || b.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
}

export function createApp(dbAdapter, adminPassword = process.env.ADMIN_PASSWORD) {
  const app = express();
  app.use(express.json({ limit: '1mb' }));
  app.use(express.static(__dirname));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'CampusDesk API' });
  });

  app.post('/api/auth/login', async (req, res, next) => {
    try {
      if (!adminPassword) {
        return res.status(500).json({ error: 'Server ADMIN_PASSWORD is not configured.' });
      }
      const clientKey = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown').split(',')[0].trim();
      if (await dbAdapter.checkLoginRateLimit(clientKey)) {
        return res.status(429).json({ error: 'Too many failed sign-in attempts. Wait 15 minutes.' });
      }
      const { password } = req.body || {};
      if (!timingSafePasswordMatch(password, adminPassword)) {
        await dbAdapter.recordFailedLogin(clientKey);
        return res.status(401).json({ error: 'Invalid administrator password.' });
      }
      await dbAdapter.clearLoginAttempts(clientKey);
      const token = crypto.randomBytes(32).toString('hex');
      await dbAdapter.createSession(hashToken(token));
      return res.json({ token });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/logout', async (req, res, next) => {
    try {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
      if (token) await dbAdapter.revokeSession(hashToken(token));
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  async function requireSession(req, res, next) {
    try {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
      if (!token || !(await dbAdapter.verifySession(hashToken(token)))) {
        return res.status(401).json({ error: 'Authentication required.' });
      }
      next();
    } catch (err) {
      next(err);
    }
  }

  app.get('/api/students', requireSession, async (_req, res, next) => {
    try {
      res.json({ students: await dbAdapter.listStudents() });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/students', requireSession, async (req, res, next) => {
    try {
      const student = new Student(req.body);
      const created = await dbAdapter.createStudent(student);
      res.status(201).json({ student: created });
    } catch (err) {
      next(err);
    }
  });

  app.put('/api/students/:idKey', requireSession, async (req, res, next) => {
    try {
      const idKey = normalizeStudentId(req.params.idKey);
      const student = new Student({ ...req.body, studentId: req.body?.studentId || idKey });
      if (student.idKey !== idKey) throw new ValidationError('Student ID cannot be altered.');
      const updated = await dbAdapter.updateStudent(idKey, student, req.body?.revision);
      res.json({ student: updated });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/students/:idKey', requireSession, async (req, res, next) => {
    try {
      const idKey = normalizeStudentId(req.params.idKey);
      await dbAdapter.deleteStudent(idKey, req.body?.revision);
      res.json({ deleted: true });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/students/import', requireSession, async (req, res, next) => {
    try {
      const records = req.body?.records;
      if (!Array.isArray(records) || records.length === 0) {
        throw new ValidationError('Backup file must contain a non-empty array of student records.');
      }
      const seenIds = new Set();
      const validated = records.map((raw, index) => {
        try {
          const student = new Student(raw);
          if (seenIds.has(student.idKey)) {
            throw new ValidationError(`Duplicate Student ID "${student.studentId}" in backup.`);
          }
          seenIds.add(student.idKey);
          return student;
        } catch (err) {
          throw new ValidationError(`Record #${index + 1}: ${err.message}`);
        }
      });
      const mergedCount = await dbAdapter.mergeBackup(validated);
      res.json({ mergedCount });
    } catch (err) {
      next(err);
    }
  });

  app.use((err, _req, res, _next) => {
    res.status(err.statusCode || 500).json({ error: err.message || 'Internal server error' });
  });

  return app;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.env.PORT || 4000);
  const adapter = new PostgresAdapter(createPool());
  adapter.initSchema()
    .then(() => {
      createApp(adapter).listen(port, () => console.log(`CampusDesk running on http://localhost:${port}`));
    })
    .catch((err) => {
      console.error('Failed to initialize PostgreSQL:', err);
      process.exit(1);
    });
}
