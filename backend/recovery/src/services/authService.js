
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { AppError } from '../utils/AppError.js';
import { hashPassword, verifyPassword } from '../utils/password.js';

function parseDurationMs(durationStr) {
  if (typeof durationStr === 'number' && Number.isFinite(durationStr)) {
    return durationStr * 1000;
  }

  const match = String(durationStr || '7d').trim().match(/^(\d+)([smhd])$/i);
  if (!match) return 7 * 24 * 60 * 60 * 1000;

  const value = Number(match[1]);
  const unit = match[2].toLowerCase();

  const multipliers = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000
  };

  return value * multipliers[unit];
}

export function sanitizeUser(row) {
  return {
    id: Number(row.id),
    fullName: row.full_name,
    email: row.email,
    role: row.role,
    status: row.status,
    onboardingCompleted: Boolean(row.onboarding_completed),
    timezone: row.timezone ?? 'UTC',
    dateFormat: row.date_format ?? 'MMM D, YYYY'
  };
}

export function createAuthService({ db, config }) {
  let dummyHashPromise = null;

  function getDummyHash() {
    if (!dummyHashPromise) {
      dummyHashPromise = hashPassword(
        crypto.randomBytes(24).toString('hex'),
        config.auth.bcryptRounds
      );
    }

    return dummyHashPromise;
  }

  async function issueSessionForUser({
    user,
    userAgent,
    ipAddress,
    queryRunner = db
  }) {
    const jti = crypto.randomUUID();
    const maxAgeMs = parseDurationMs(config.auth.jwtExpiresIn);
    const expiresAt = new Date(Date.now() + maxAgeMs);

    await queryRunner.query(
      `INSERT INTO user_sessions
        (user_id, token_jti, user_agent, ip_address, expires_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        user.id,
        jti,
        userAgent ? String(userAgent).slice(0, 255) : null,
        ipAddress ? String(ipAddress).slice(0, 64) : null,
        expiresAt
      ]
    );

    const token = jwt.sign(
      { sub: String(user.id), jti, role: user.role },
      config.auth.jwtSecret,
      { expiresIn: config.auth.jwtExpiresIn }
    );

    return {
      token,
      maxAgeMs,
      user: sanitizeUser(user)
    };
  }

  async function register({
    fullName,
    email,
    password,
    userAgent,
    ipAddress
  }) {
    const trimmedName = fullName.trim();
    const normalizedEmail = email.trim().toLowerCase();
    const passwordHash = await hashPassword(password, config.auth.bcryptRounds);

    return db.withTransaction(async (tx) => {
      const existing = await tx.query(
        'SELECT id FROM users WHERE email = $1 LIMIT 1',
        [normalizedEmail]
      );

      if (existing.length > 0) {
        throw new AppError(
          409,
          'An account with this email address already exists.',
          'EMAIL_ALREADY_EXISTS',
          { email: 'An account with this email address already exists.' }
        );
      }

      let insertResult;

      try {
        insertResult = await tx.query(
          `INSERT INTO users
            (full_name, email, password_hash, role, status, onboarding_completed)
           VALUES ($1, $2, $3, 'USER', 'Active', FALSE)
           RETURNING id`,
          [trimmedName, normalizedEmail, passwordHash]
        );
      } catch (err) {
        if (err?.code === '23505') {
          throw new AppError(
            409,
            'An account with this email address already exists.',
            'EMAIL_ALREADY_EXISTS',
            { email: 'An account with this email address already exists.' }
          );
        }

        throw err;
      }

      const createdUser = {
        id: insertResult.insertId,
        full_name: trimmedName,
        email: normalizedEmail,
        role: 'USER',
        status: 'Active',
        onboarding_completed: false,
        timezone: 'UTC',
        date_format: 'MMM D, YYYY'
      };

      return issueSessionForUser({
        user: createdUser,
        userAgent,
        ipAddress,
        queryRunner: tx
      });
    });
  }

  async function login({ email, password, userAgent, ipAddress }) {
    const normalizedEmail = email.trim().toLowerCase();

    const rows = await db.query(
      `SELECT id, full_name, email, password_hash, role, status,
              onboarding_completed, timezone, date_format
       FROM users
       WHERE email = $1
       LIMIT 1`,
      [normalizedEmail]
    );

    const user = rows[0];

    if (!user || user.status === 'Deleted') {
      await verifyPassword(password, await getDummyHash());
      throw new AppError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
    }

    const passwordMatches = await verifyPassword(password, user.password_hash);

    if (!passwordMatches) {
      throw new AppError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
    }

    if (user.status === 'Suspended') {
      throw new AppError(
        403,
        'Your account has been suspended. Please contact support.',
        'ACCOUNT_SUSPENDED'
      );
    }

    return issueSessionForUser({
      user,
      userAgent,
      ipAddress
    });
  }

  async function getAuthenticatedUser({ userId, jti }) {
    const rows = await db.query(
      `SELECT u.id, u.full_name, u.email, u.role, u.status,
              u.onboarding_completed, u.timezone, u.date_format
       FROM user_sessions us
       INNER JOIN users u ON u.id = us.user_id
       WHERE us.token_jti = $1
         AND us.user_id = $2
         AND us.revoked_at IS NULL
         AND us.expires_at > CURRENT_TIMESTAMP
       LIMIT 1`,
      [jti, userId]
    );

    const user = rows[0];

    if (!user) {
      return null;
    }

    if (user.status !== 'Active') {
      return { blockedStatus: user.status };
    }

    return { user: sanitizeUser(user) };
  }

  async function logout({ jti }) {
    if (!jti) return;

    await db.query(
      `UPDATE user_sessions
       SET revoked_at = CURRENT_TIMESTAMP
       WHERE token_jti = $1 AND revoked_at IS NULL`,
      [jti]
    );
  }

  async function requestPasswordReset({ email }) {
    const normalizedEmail = email.trim().toLowerCase();

    const rows = await db.query(
      'SELECT id, status FROM users WHERE email = $1 LIMIT 1',
      [normalizedEmail]
    );

    const user = rows[0];

    if (user && user.status === 'Active') {
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

      await db.query(
        `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
         VALUES ($1, $2, $3)`,
        [user.id, tokenHash, expiresAt]
      );
    }

    return {
      message: `If an account exists for ${normalizedEmail}, a reset link has been sent.`
    };
  }

  return {
    register,
    login,
    getAuthenticatedUser,
    logout,
    requestPasswordReset
  };
}
