import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import initSqlJs from 'sql.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..');
export const DB_PATH = process.env.DB_PATH
  ? path.resolve(process.env.DB_PATH)
  : path.join(ROOT_DIR, 'database', 'sonora.db');
export const SCHEMA_PATH = path.join(ROOT_DIR, 'database', 'schema.sql');
export const SEED_PATH = path.join(ROOT_DIR, 'database', 'seed.sql');

let dbInstance = null;
let saveTimer = null;

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, key] = storedHash.split(':');
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function persistDbNow() {
  if (!dbInstance) return;
  const data = dbInstance.export();
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, Buffer.from(data));
  fs.renameSync(tmpPath, DB_PATH);
}

export function schedulePersist() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    persistDbNow();
  }, 150);
}

export function getDb() {
  if (!dbInstance) {
    throw new Error('Database belum diinisialisasi. Panggil initDatabase() terlebih dahulu.');
  }
  return dbInstance;
}

export function queryAll(sql, params = []) {
  const db = getDb();
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
}

export function queryOne(sql, params = []) {
  const rows = queryAll(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

export function runSql(sql, params = []) {
  const db = getDb();
  db.run(sql, params);
  const changes = db.getRowsModified();
  const idRow = queryOne('SELECT last_insert_rowid() AS id');
  schedulePersist();
  return { changes, lastInsertRowid: idRow ? Number(idRow.id) : 0 };
}

export async function initDatabase({ forceSeed = false } = {}) {
  const SQL = await initSqlJs();
  const exists = fs.existsSync(DB_PATH);

  if (exists && !forceSeed) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    dbInstance = new SQL.Database(fileBuffer);
  } else {
    dbInstance = new SQL.Database();
  }

  dbInstance.run('PRAGMA foreign_keys = ON;');

  const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf-8');
  dbInstance.exec(schemaSql);

  // Migrasi aman untuk database lama: tambah kolom uploaded_by_name di tabel tracks
  const trackCols = queryAll('PRAGMA table_info(tracks)').map((c) => c.name);
  if (trackCols.length > 0 && !trackCols.includes('uploaded_by_name')) {
    dbInstance.run('ALTER TABLE tracks ADD COLUMN uploaded_by_name TEXT;');
  }
  // Backfill uploaded_by_name dari tabel users jika uploaded_by sudah terisi
  dbInstance.run(`
    UPDATE tracks
    SET uploaded_by_name = (
      SELECT u.display_name FROM users u WHERE u.id = tracks.uploaded_by
    )
    WHERE uploaded_by IS NOT NULL
      AND (uploaded_by_name IS NULL OR uploaded_by_name = '');
  `);

  // Seed default demo user & catalog if empty
  const userCount = queryOne('SELECT COUNT(*) AS cnt FROM users');
  if (!userCount || Number(userCount.cnt) === 0 || forceSeed) {
    const demoPass = hashPassword('sonora123');
    dbInstance.run(
      `INSERT OR IGNORE INTO users (id, username, email, password_hash, display_name, avatar_url, role)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [1, 'demo', 'demo@sonora.app', demoPass, 'Pendengar Sonora', '/media/covers/artist-6.svg', 'admin']
    );
  }

  const artistCount = queryOne('SELECT COUNT(*) AS cnt FROM artists');
  if (!artistCount || Number(artistCount.cnt) === 0 || forceSeed) {
    const seedSql = fs.readFileSync(SEED_PATH, 'utf-8');
    dbInstance.exec(seedSql);
  }

  persistDbNow();
  return dbInstance;
}

export function getDemoUserId() {
  const row = queryOne("SELECT id FROM users WHERE email = 'demo@sonora.app' LIMIT 1");
  return row ? Number(row.id) : 1;
}

export function getPublicUser(user) {
  if (!user) return null;
  return {
    id: Number(user.id),
    username: user.username,
    email: user.email,
    display_name: user.display_name,
    avatar_url: user.avatar_url,
    role: user.role,
    created_at: user.created_at,
  };
}
