import { loadConfig } from './config/env.js';
import { createDb } from './config/db.js';
import { createApp } from './app.js';

const config = loadConfig();
const db = createDb(config.db);
const app = createApp({ db, config });

async function start() {
  try {
    await db.healthCheck();
    console.log(`Connected to MySQL database "${config.db.database}" at ${config.db.host}:${config.db.port}`);
  } catch (err) {
    console.warn(`Warning: MySQL health check failed on startup: ${err.message}`);
  }

  const server = app.listen(config.port, () => {
    console.log(`GoalSync API server listening on http://localhost:${config.port}`);
  });

  async function shutdown(signal) {
    console.log(`Received ${signal}, shutting down gracefully...`);
    server.close(async () => {
      await db.close();
      process.exit(0);
    });
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start();
