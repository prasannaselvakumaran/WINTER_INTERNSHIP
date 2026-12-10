import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';

function createInMemoryDb(seedUsers = []) {
  const users = seedUsers.map((u) => ({ ...u }));
  const sessions = [];
  const resetTokens = [];
  let failNextQuery = false;

  const dbApi = {
    users,
    sessions,
    resetTokens,
    setFailNextQuery(val) {
      failNextQuery = val;
    },
    async healthCheck() {
      if (failNextQuery) throw new Error('ECONNREFUSED');
    },
    async withTransaction(fn) {
      return fn({ query: dbApi.query });
    },
    async query(sql, params = []) {
      if (failNextQuery) {
        failNextQuery = false;
        throw new Error('Database connection lost');
      }

      const normalized = sql.replace(/\s+/g, ' ').trim();

      if (normalized.startsWith('SELECT id FROM users WHERE email = $1')) {
        const [email] = params;
        return users
          .filter((u) => u.email === email)
          .map((u) => ({ id: u.id }))
          .slice(0, 1);
      }

      if (normalized.startsWith('INSERT INTO users')) {
        const [fullName, email, passwordHash] = params;
        if (users.some((u) => u.email === email)) {
          const err = new Error('Duplicate entry');
          err.code = '23505';
          err.errno = 1062;
          throw err;
        }
        const id = users.length > 0 ? Math.max(...users.map((u) => u.id)) + 1 : 1;
        users.push({
          id,
          full_name: fullName,
          email,
          password_hash: passwordHash,
          role: 'USER',
          status: 'Active',
          onboarding_completed: 0,
          timezone: 'UTC',
          date_format: 'MMM D, YYYY'
        });
        return { insertId: id };
      }

      if (normalized.startsWith('SELECT id, full_name, email, password_hash')) {
        const [email] = params;
        return users.filter((u) => u.email === email).slice(0, 1);
      }

      if (normalized.startsWith('INSERT INTO user_sessions')) {
        const [userId, tokenJti, userAgent, ipAddress, expiresAt] = params;
        sessions.push({
          id: sessions.length + 1,
          user_id: userId,
          token_jti: tokenJti,
          user_agent: userAgent,
          ip_address: ipAddress,
          revoked_at: null,
          expires_at: expiresAt
        });
        return { insertId: sessions.length };
      }

      if (normalized.startsWith('SELECT u.id, u.full_name, u.email, u.role')) {
        const [jti, userId] = params;
        const session = sessions.find(
          (s) => s.token_jti === jti && s.user_id === userId && s.revoked_at === null
        );
        if (!session) return [];
        const user = users.find((u) => u.id === session.user_id);
        return user ? [user] : [];
      }

      if (normalized.startsWith('UPDATE user_sessions SET revoked_at')) {
        const [jti] = params;
        const session = sessions.find((s) => s.token_jti === jti && s.revoked_at === null);
        if (session) session.revoked_at = new Date().toISOString();
        return { affectedRows: session ? 1 : 0 };
      }

      if (normalized.startsWith('SELECT id, status FROM users WHERE email = $1')) {
        const [email] = params;
        return users
          .filter((u) => u.email === email)
          .map((u) => ({ id: u.id, status: u.status }))
          .slice(0, 1);
      }

      if (normalized.startsWith('INSERT INTO password_reset_tokens')) {
        const [userId, tokenHash, expiresAt] = params;
        resetTokens.push({ user_id: userId, token_hash: tokenHash, expires_at: expiresAt });
        return { insertId: resetTokens.length };
      }

      throw new Error(`Unhandled query in test mock: ${normalized}`);
    }
  };
  return dbApi;
}

describe('GoalSync Auth API', () => {
  const testConfig = loadConfig({
    NODE_ENV: 'test',
    JWT_SECRET: 'test-only-secret-key-at-least-32-characters-long',
    BCRYPT_ROUNDS: '4'
  });

  let db;
  let app;

  beforeEach(async () => {
    const activeHash = await bcrypt.hash('ValidPass123!', 4);
    const adminHash = await bcrypt.hash('AdminPass123!', 4);
    const suspendedHash = await bcrypt.hash('SuspendedPass123!', 4);

    db = createInMemoryDb([
      {
        id: 1,
        full_name: 'Alex Rivera',
        email: 'alex@example.com',
        password_hash: activeHash,
        role: 'USER',
        status: 'Active',
        onboarding_completed: 1,
        timezone: 'UTC',
        date_format: 'MMM D, YYYY'
      },
      {
        id: 2,
        full_name: 'Jordan Mercer',
        email: 'jordan@example.com',
        password_hash: adminHash,
        role: 'SUPER_ADMIN',
        status: 'Active',
        onboarding_completed: 1,
        timezone: 'UTC',
        date_format: 'MMM D, YYYY'
      },
      {
        id: 3,
        full_name: 'Tyler Vance',
        email: 'tyler@example.com',
        password_hash: suspendedHash,
        role: 'USER',
        status: 'Suspended',
        onboarding_completed: 1,
        timezone: 'UTC',
        date_format: 'MMM D, YYYY'
      }
    ]);

    app = createApp({ db, config: testConfig });
  });

  it('logs in with valid credentials, sets httpOnly cookie, and does not leak password hash', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'Alex@example.com ', password: 'ValidPass123!' });

    assert.equal(res.status, 200);
    assert.equal(res.body.user.email, 'alex@example.com');
    assert.equal(res.body.user.role, 'USER');
    assert.equal(res.body.user.onboardingCompleted, true);
    assert.equal('password_hash' in res.body.user, false);

    const cookies = res.headers['set-cookie'];
    assert.ok(Array.isArray(cookies) && cookies.length > 0);
    assert.match(cookies[0], /goalsync_session=/);
    assert.match(cookies[0], /HttpOnly/);
    assert.equal(db.sessions.length, 1);
  });

  it('rejects empty fields and invalid email with 400 validation errors', async () => {
    const emptyRes = await request(app).post('/api/auth/login').send({ email: '', password: '' });
    assert.equal(emptyRes.status, 400);
    assert.equal(emptyRes.body.error.code, 'VALIDATION_ERROR');
    assert.ok(emptyRes.body.error.fields.email);
    assert.ok(emptyRes.body.error.fields.password);

    const badEmailRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'not-an-email', password: 'Password123' });
    assert.equal(badEmailRes.status, 400);
    assert.ok(badEmailRes.body.error.fields.email);
  });

  it('rejects invalid credentials (wrong password or unknown email) with 401', async () => {
    const wrongPass = await request(app)
      .post('/api/auth/login')
      .send({ email: 'alex@example.com', password: 'WrongPassword!' });
    assert.equal(wrongPass.status, 401);
    assert.equal(wrongPass.body.error.code, 'INVALID_CREDENTIALS');

    const unknownEmail = await request(app)
      .post('/api/auth/login')
      .send({ email: 'missing@example.com', password: 'ValidPass123!' });
    assert.equal(unknownEmail.status, 401);
    assert.equal(unknownEmail.body.error.code, 'INVALID_CREDENTIALS');
  });

  it('blocks suspended accounts with 403', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'tyler@example.com', password: 'SuspendedPass123!' });
    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, 'ACCOUNT_SUSPENDED');
  });

  it('protects authenticated routes and enforces server-side RBAC', async () => {
    const unauthMe = await request(app).get('/api/auth/me');
    assert.equal(unauthMe.status, 401);

    const unauthWorkspace = await request(app).get('/api/workspace/context');
    assert.equal(unauthWorkspace.status, 401);

    const userLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'alex@example.com', password: 'ValidPass123!' });
    const userCookie = userLogin.headers['set-cookie'];

    const meRes = await request(app).get('/api/auth/me').set('Cookie', userCookie);
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.user.email, 'alex@example.com');

    const adminDenied = await request(app).get('/api/admin/access-check').set('Cookie', userCookie);
    assert.equal(adminDenied.status, 403);
    assert.equal(adminDenied.body.error.code, 'FORBIDDEN');

    const adminLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'jordan@example.com', password: 'AdminPass123!' });
    const adminCookie = adminLogin.headers['set-cookie'];

    const adminAllowed = await request(app)
      .get('/api/admin/access-check')
      .set('Cookie', adminCookie);
    assert.equal(adminAllowed.status, 200);
    assert.equal(adminAllowed.body.role, 'SUPER_ADMIN');
  });

  it('revokes session on logout and rejects subsequent requests with that cookie', async () => {
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'alex@example.com', password: 'ValidPass123!' });
    const cookie = loginRes.headers['set-cookie'];

    const logoutRes = await request(app).post('/api/auth/logout').set('Cookie', cookie);
    assert.equal(logoutRes.status, 200);
    assert.ok(db.sessions[0].revoked_at !== null);

    const afterLogout = await request(app).get('/api/auth/me').set('Cookie', cookie);
    assert.equal(afterLogout.status, 401);
    assert.equal(afterLogout.body.error.code, 'SESSION_REVOKED');
  });

  it('handles forgot password requests securely and stores hashed reset token', async () => {
    const res = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'alex@example.com' });
    assert.equal(res.status, 200);
    assert.match(res.body.message, /alex@example\.com/);
    assert.equal(db.resetTokens.length, 1);
    assert.equal(db.resetTokens[0].token_hash.length, 64);

    const unknownRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'nobody@example.com' });
    assert.equal(unknownRes.status, 200);
    assert.equal(db.resetTokens.length, 1);
  });

  it('returns 500 without leaking internals on database failure', async () => {
    db.setFailNextQuery(true);
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'alex@example.com', password: 'ValidPass123!' });
    assert.equal(res.status, 500);
    assert.equal(res.body.error.code, 'INTERNAL_ERROR');
    assert.doesNotMatch(res.body.error.message, /Database connection lost/i);
  });

  it('registers a new user, hashes password, sets session cookie, and allows protected access', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Samira Patel',
      email: 'Samira@Example.com ',
      password: 'Password123',
      confirmPassword: 'Password123',
      role: 'SUPER_ADMIN'
    });

    assert.equal(res.status, 201);
    assert.equal(res.body.user.fullName, 'Samira Patel');
    assert.equal(res.body.user.email, 'samira@example.com');
    assert.equal(res.body.user.role, 'USER');
    assert.equal(res.body.user.onboardingCompleted, false);
    assert.equal('password_hash' in res.body.user, false);

    const createdRecord = db.users.find((u) => u.email === 'samira@example.com');
    assert.ok(createdRecord);
    assert.notEqual(createdRecord.password_hash, 'Password123');
    assert.match(createdRecord.password_hash, /^\$2[aby]\$/);

    const cookies = res.headers['set-cookie'];
    assert.ok(Array.isArray(cookies) && cookies.length > 0);
    assert.match(cookies[0], /goalsync_session=/);
    assert.match(cookies[0], /HttpOnly/);

    const meRes = await request(app).get('/api/auth/me').set('Cookie', cookies);
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.user.email, 'samira@example.com');
  });

  it('rejects duplicate email registration with 409 safely', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Duplicate Alex',
      email: 'ALEX@example.com',
      password: 'Password123',
      confirmPassword: 'Password123'
    });

    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, 'EMAIL_ALREADY_EXISTS');
    assert.equal(
      res.body.error.fields.email,
      'An account with this email address already exists.'
    );
  });

  it('validates registration fields server-side (empty, invalid email, weak password, mismatch)', async () => {
    const emptyRes = await request(app).post('/api/auth/register').send({
      fullName: '',
      email: '',
      password: '',
      confirmPassword: ''
    });
    assert.equal(emptyRes.status, 400);
    assert.ok(emptyRes.body.error.fields.fullName);
    assert.ok(emptyRes.body.error.fields.email);
    assert.ok(emptyRes.body.error.fields.password);
    assert.ok(emptyRes.body.error.fields.confirmPassword);

    const badInputRes = await request(app).post('/api/auth/register').send({
      fullName: 'Jane Doe',
      email: 'bad-email',
      password: 'onlyletters',
      confirmPassword: 'differentpassword1'
    });
    assert.equal(badInputRes.status, 400);
    assert.ok(badInputRes.body.error.fields.email);
    assert.ok(badInputRes.body.error.fields.password);
    assert.ok(badInputRes.body.error.fields.confirmPassword);
  });

  it('returns 500 without leaking internals if registration DB query fails', async () => {
    db.setFailNextQuery(true);
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'New User',
      email: 'newuser@example.com',
      password: 'Password123',
      confirmPassword: 'Password123'
    });

    assert.equal(res.status, 500);
    assert.equal(res.body.error.code, 'INTERNAL_ERROR');
    assert.doesNotMatch(res.body.error.message, /Database connection lost/i);
  });
});
