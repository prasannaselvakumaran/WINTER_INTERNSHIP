
import pg from 'pg';

const { Pool } = pg;

function normalizeSql(sql) {
  let index = 0;
  let result = '';
  let inSingleQuote = false;
  let inDoubleQuote = false;

  for (let i = 0; i < sql.length; i += 1) {
    const char = sql[i];

    if (char === "'" && !inDoubleQuote && sql[i - 1] !== '\\') {
      inSingleQuote = !inSingleQuote;
    } else if (char === '"' && !inSingleQuote) {
      inDoubleQuote = !inDoubleQuote;
    }

    if (char === '?' && !inSingleQuote && !inDoubleQuote) {
      result += `$${++index}`;
    } else {
      result += char;
    }
  }

  return result;
}

function normalizeResult(result) {
  if (result.command === 'SELECT') {
    return result.rows;
  }

  return {
    ...result,
    insertId: result.rows?.[0]?.id,
    affectedRows: result.rowCount
  };
}

export function createDb(dbConfig) {
  const pool = new Pool({
    connectionString: dbConfig.connectionString,
    max: dbConfig.max,
    ssl: dbConfig.ssl
  });

  async function execute(client, sql, params = []) {
    const result = await client.query(normalizeSql(sql), params);
    return normalizeResult(result);
  }

  return {
    pool,

    async query(sql, params = []) {
      return execute(pool, sql, params);
    },

    async withTransaction(fn) {
      const client = await pool.connect();

      try {
        await client.query('BEGIN');

        const tx = {
          async query(sql, params = []) {
            return execute(client, sql, params);
          }
        };

        const result = await fn(tx);
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },

    async healthCheck() {
      await pool.query('SELECT 1 AS ok');
    },

    async close() {
      await pool.end();
    }
  };
}
