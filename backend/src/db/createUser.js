import { loadConfig } from '../config/env.js';
import { createDb } from '../config/db.js';
import { hashPassword } from '../utils/password.js';

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        args[key] = 'true';
      } else {
        args[key] = next;
        i += 1;
      }
    }
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const fullName = (args.name || process.env.USER_FULL_NAME || '').trim();
  const email = (args.email || process.env.USER_EMAIL || '').trim().toLowerCase();
  const password = args.password || process.env.USER_PASSWORD || '';
  const role = (args.role || 'USER').toUpperCase();
  const onboardingCompleted = args.onboarded === 'true';

  if (!fullName || !email || !password) {
    console.error(
      'Usage: node src/db/createUser.js --name "Full Name" --email "user@example.com" --password "<secret>" [--role USER] [--onboarded true]'
    );
    process.exit(1);
  }

  const allowedRoles = new Set(['USER', 'SUPPORT', 'MODERATOR', 'SUPER_ADMIN']);
  if (!allowedRoles.has(role)) {
    console.error(`Invalid role "${role}". Allowed: USER, SUPPORT, MODERATOR, SUPER_ADMIN`);
    process.exit(1);
  }

  const config = loadConfig();
  const db = createDb(config.db);
  try {
    const passwordHash = await hashPassword(password, config.auth.bcryptRounds);
    const existing = await db.query('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
    if (existing.length > 0) {
      await db.query(
        'UPDATE users SET full_name = ?, password_hash = ?, role = ?, status = ?, onboarding_completed = ? WHERE id = ?',
        [fullName, passwordHash, role, 'Active', onboardingCompleted ? 1 : 0, existing[0].id]
      );
      console.log(`Updated user ${email} (id=${existing[0].id}, role=${role})`);
    } else {
      const result = await db.query(
        'INSERT INTO users (full_name, email, password_hash, role, status, onboarding_completed) VALUES (?, ?, ?, ?, ?, ?) RETURNING id',
        [fullName, email, passwordHash, role, 'Active', onboardingCompleted ? 1 : 0]
      );
      console.log(`Created user ${email} (id=${result.insertId}, role=${role})`);
    }
  } finally {
    await db.close();
  }
}

main().catch((err) => {
  console.error('Failed to create user:', err.message);
  process.exit(1);
});
