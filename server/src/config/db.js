import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

// Use local SQLite automatically unless DB_CLIENT=mysql is explicitly configured with Hostinger credentials
export const DB_CLIENT =
  process.env.DB_CLIENT === 'mysql' || (process.env.DB_HOST && process.env.DB_HOST !== 'local' && process.env.DB_PASSWORD)
    ? 'mysql'
    : 'local';

let mysqlPool = null;
let sqliteDb = null;

async function getSqliteDb() {
  if (!sqliteDb) {
    const { DatabaseSync } = await import('node:sqlite');
    const storageDir = path.resolve(__dirname, '../../storage');
    fs.mkdirSync(storageDir, { recursive: true });
    const dbPath = path.join(storageDir, 'nise_local.db');
    sqliteDb = new DatabaseSync(dbPath);
    sqliteDb.exec('PRAGMA foreign_keys = ON;');
  }
  return sqliteDb;
}

if (DB_CLIENT === 'mysql') {
  mysqlPool = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'nise_platform',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    multipleStatements: true,
    ...(process.env.DB_SSL === 'true' ? { ssl: { rejectUnauthorized: false } } : {})
  });
}

/**
 * Converts common MySQL syntax used in routes into SQLite-compatible SQL when running locally.
 */
function adaptSqlForSqlite(sql) {
  let s = sql.trim();

  // Handle MySQL INSERT ... ON DUPLICATE KEY UPDATE by converting to SQLite ON CONFLICT DO UPDATE
  const onDupMatch = s.match(/ON\s+DUPLICATE\s+KEY\s+UPDATE\s+([\s\S]+)$/i);
  if (onDupMatch) {
    const baseInsert = s.slice(0, onDupMatch.index).trim();
    const updateClause = onDupMatch[1]
      .replace(/VALUES\(([^)]+)\)/gi, 'excluded.$1');

    let conflictCols = '';
    if (/INTO\s+users\b/i.test(baseInsert)) conflictCols = '(email)';
    else if (/INTO\s+categories\b/i.test(baseInsert)) conflictCols = '(slug)';
    else if (/INTO\s+materials\b/i.test(baseInsert)) conflictCols = '(slug)';
    else if (/INTO\s+mock_tests\b/i.test(baseInsert)) conflictCols = '(slug)';
    else if (/INTO\s+user_licenses\b/i.test(baseInsert)) conflictCols = '(user_id, material_id)';
    else if (/INTO\s+exam_answers\b/i.test(baseInsert)) conflictCols = '(attempt_id, question_id)';

    s = `${baseInsert} ON CONFLICT${conflictCols} DO UPDATE SET ${updateClause}`;
  }

  s = s.replace(/INSERT\s+IGNORE\s+INTO/gi, 'INSERT OR IGNORE INTO');
  s = s.replace(/DATE_ADD\(\s*GREATEST\(\s*([^,]+?)\s*,\s*NOW\(\)\s*\)\s*,\s*INTERVAL\s+\?\s+DAY\s*\)/gi, "datetime(max($1, datetime('now')), '+' || ? || ' days')");
  s = s.replace(/DATE_ADD\(\s*NOW\(\)\s*,\s*INTERVAL\s+\?\s+DAY\s*\)/gi, "datetime('now', '+' || ? || ' days')");
  s = s.replace(/DATEDIFF\(\s*([^,]+?)\s*,\s*NOW\(\)\s*\)/gi, "CAST((julianday($1) - julianday('now')) AS INTEGER)");
  s = s.replace(/\bNOW\(\)/gi, "datetime('now')");

  // Normalize double-quoted string literals inside MySQL queries -> single quotes
  s = s.replace(/"([^"]*)"/g, "'$1'");

  return s;
}

function normalizeParams(params = []) {
  return params.map((p) => {
    if (p === undefined) return null;
    if (typeof p === 'boolean') return p ? 1 : 0;
    if (p instanceof Date) return p.toISOString();
    return p;
  });
}

async function runSqlite(sql, params = []) {
  const dbInst = await getSqliteDb();
  const adapted = adaptSqlForSqlite(sql);
  const cleanParams = normalizeParams(params);
  const stmt = dbInst.prepare(adapted);
  const isSelect = /^\s*(SELECT|PRAGMA|WITH)\b/i.test(adapted);
  if (isSelect) {
    return stmt.all(...cleanParams);
  }
  const info = stmt.run(...cleanParams);
  return {
    insertId: Number(info.lastInsertRowid || 0),
    affectedRows: Number(info.changes || 0)
  };
}

export async function query(sql, params = []) {
  if (DB_CLIENT === 'mysql') {
    const [rows] = await mysqlPool.execute(sql, params);
    return rows;
  }
  return runSqlite(sql, params);
}

export async function execBatch(sql) {
  if (DB_CLIENT === 'mysql') {
    await mysqlPool.query(sql);
  } else {
    const dbInst = await getSqliteDb();
    dbInst.exec(sql);
  }
}

export async function getConnection() {
  if (DB_CLIENT === 'mysql') {
    return mysqlPool.getConnection();
  }
  const dbInst = await getSqliteDb();
  // Lightweight SQLite transaction-compatible connection wrapper
  return {
    async beginTransaction() {
      dbInst.exec('BEGIN IMMEDIATE');
    },
    async execute(sql, params = []) {
      const res = await runSqlite(sql, params);
      return [res];
    },
    async commit() {
      dbInst.exec('COMMIT');
    },
    async rollback() {
      try {
        dbInst.exec('ROLLBACK');
      } catch {
        // ignore if no active transaction
      }
    },
    release() {}
  };
}

export default {
  DB_CLIENT,
  query,
  execBatch,
  getConnection,
  async end() {
    if (mysqlPool) await mysqlPool.end();
    if (sqliteDb) sqliteDb.close();
  }
};
