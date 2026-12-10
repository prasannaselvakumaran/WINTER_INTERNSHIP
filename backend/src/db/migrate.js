
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { loadDbConfig } from '../config/env.js';

const { Pool } = pg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const migrationsDir = path.join(__dirname, 'migrations');

export async function runMigrations(dbConfig = loadDbConfig()) {
  const pool = new Pool({
    connectionString: dbConfig.connectionString,
    max: 1,
    ssl: dbConfig.ssl
  });

  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version VARCHAR(255) PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);

    const appliedResult = await pool.query(
      'SELECT version FROM schema_migrations'
    );

    const applied = new Set(
      appliedResult.rows.map((row) => row.version)
    );

    const files = (await fs.readdir(migrationsDir))
      .filter((file) => file.endsWith('.sql'))
      .sort();

    for (const file of files) {
      if (applied.has(file)) {
        console.log(`Already applied: ${file}`);
        continue;
      }

      const sql = await fs.readFile(
        path.join(migrationsDir, file),
        'utf8'
      );

      const client = await pool.connect();

      try {
        await client.query('BEGIN');

        await client.query(sql);

        await client.query(
          'INSERT INTO schema_migrations (version) VALUES ($1)',
          [file]
        );

        await client.query('COMMIT');

        console.log(`Applied migration: ${file}`);
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    }
  } finally {
    await pool.end();
  }
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === __filename;

if (isDirectRun) {
  runMigrations()
    .then(() => {
      console.log('Migrations complete.');
      process.exit(0);
    })
    .catch((error) => {
      console.error('Migration failed:', error.message);
      process.exit(1);
    });
}
