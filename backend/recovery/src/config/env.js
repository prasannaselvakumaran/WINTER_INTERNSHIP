
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendRoot = path.resolve(__dirname, '..', '..');

dotenv.config({ path: path.join(backendRoot, '.env') });

export function loadDbConfig(overrides = {}) {
  const connectionString =
    overrides.DATABASE_URL ?? process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error(
      'DATABASE_URL environment variable must be configured in backend/.env.'
    );
  }

  return {
    connectionString,
    max: Number(overrides.DB_CONNECTION_LIMIT ?? process.env.DB_CONNECTION_LIMIT ?? 10),
    ssl: { rejectUnauthorized: false }
  };
}

export function loadConfig(overrides = {}) {
  const nodeEnv = overrides.NODE_ENV ?? process.env.NODE_ENV ?? 'development';
  const jwtSecret = overrides.JWT_SECRET ?? process.env.JWT_SECRET;

  if (!jwtSecret || jwtSecret.length < 32 || jwtSecret.startsWith('replace-with-')) {
    if (nodeEnv !== 'test') {
      throw new Error(
        'JWT_SECRET environment variable must be set to a strong secret (at least 32 characters). Configure backend/.env from backend/.env.example.'
      );
    }
  }

  return {
    nodeEnv,
    isProduction: nodeEnv === 'production',
    port: Number(overrides.PORT ?? process.env.PORT ?? 5000),
    corsOrigin: overrides.CORS_ORIGIN ?? process.env.CORS_ORIGIN ?? 'http://localhost:5173',
    db: loadDbConfig(overrides),
    auth: {
      jwtSecret: jwtSecret || '',
      jwtExpiresIn: overrides.JWT_EXPIRES_IN ?? process.env.JWT_EXPIRES_IN ?? '7d',
      cookieName: overrides.SESSION_COOKIE_NAME ?? process.env.SESSION_COOKIE_NAME ?? 'goalsync_session',
      bcryptRounds: Number(overrides.BCRYPT_ROUNDS ?? process.env.BCRYPT_ROUNDS ?? 12)
    }
  };
}
