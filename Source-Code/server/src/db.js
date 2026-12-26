import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from './config.js';
import { hashPassword } from './auth.js';

let dbInstance = null;

export function getDb() {
  if (dbInstance) return dbInstance;

  const dbDir = path.dirname(config.databasePath);
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }

  const db = new DatabaseSync(config.databasePath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  // Initial schema verification table
  db.exec(`
    CREATE TABLE IF NOT EXISTS items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      phone TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      neighbourhood TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('parent', 'caregiver', 'admin')),
      photo_data TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      remember INTEGER NOT NULL DEFAULT 0,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at INTEGER NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS care_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      parent_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      child_age TEXT NOT NULL,
      date_time TEXT NOT NULL,
      duration_hours REAL NOT NULL DEFAULT 2,
      neighbourhood TEXT NOT NULL,
      notes TEXT,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'active', 'completed')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS care_offers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_id INTEGER NOT NULL REFERENCES care_requests(id) ON DELETE CASCADE,
      caregiver_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      caregiver_name TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS activity_updates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      summary TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS caregiver_availability (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      caregiver_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      day_date TEXT NOT NULL,
      time_slot TEXT NOT NULL,
      neighbourhood TEXT NOT NULL,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS connections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      requester_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      recipient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      CHECK (requester_id != recipient_id)
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_connections_unique_pair
      ON connections (
        CASE WHEN requester_id < recipient_id THEN requester_id ELSE recipient_id END,
        CASE WHEN requester_id < recipient_id THEN recipient_id ELSE requester_id END
      );

    CREATE TABLE IF NOT EXISTS caregiver_help_offers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      caregiver_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      offer_date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      neighbourhood TEXT NOT NULL,
      experience TEXT NOT NULL DEFAULT '',
      skills TEXT NOT NULL DEFAULT '',
      preferred_ages TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      recipient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_id INTEGER NOT NULL REFERENCES care_requests(id) ON DELETE CASCADE,
      reviewer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reviewee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
      comment TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (request_id, reviewer_id)
    );

    CREATE TABLE IF NOT EXISTS reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reporter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      target_type TEXT NOT NULL CHECK (target_type IN ('user', 'request', 'offer')),
      target_id INTEGER NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'dismissed')),
      resolution_note TEXT NOT NULL DEFAULT '',
      resolved_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      resolved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS blocks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      blocker_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      blocked_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      CHECK (blocker_id != blocked_id),
      UNIQUE (blocker_id, blocked_id)
    );

    CREATE TABLE IF NOT EXISTS admin_audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admin_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      admin_name TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id INTEGER,
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Migrate legacy users table CHECK constraint if it only allowed parent/caregiver
  const tableDef = db
    .prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='users'")
    .get();
  if (tableDef?.sql && !tableDef.sql.includes("'admin'")) {
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec(`
      CREATE TABLE users_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        full_name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE COLLATE NOCASE,
        phone TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        neighbourhood TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('parent', 'caregiver', 'admin')),
        photo_data TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO users_new (id, full_name, email, phone, password_hash, neighbourhood, role, photo_data, created_at)
      SELECT id, full_name, email, phone, password_hash, neighbourhood, role, photo_data, created_at FROM users;
      DROP TABLE users;
      ALTER TABLE users_new RENAME TO users;
    `);
    db.exec('PRAGMA foreign_keys = ON;');
  }

  // Ensure profile fields exist on existing users table
  const userCols = new Set(
    db
      .prepare('PRAGMA table_info(users)')
      .all()
      .map((col) => col.name)
  );
  const profileCols = [
    ['bio', "TEXT NOT NULL DEFAULT ''"],
    ['experience', "TEXT NOT NULL DEFAULT ''"],
    ['skills', "TEXT NOT NULL DEFAULT ''"],
    ['availability_text', "TEXT NOT NULL DEFAULT ''"],
    ['verified', 'INTEGER NOT NULL DEFAULT 0'],
    ['suspended', 'INTEGER NOT NULL DEFAULT 0'],
    ['privacy_share_contact', 'INTEGER NOT NULL DEFAULT 0'],
    ['consent_contact_at', 'TEXT'],
  ];
  for (const [colName, colDef] of profileCols) {
    if (!userCols.has(colName)) {
      db.exec(`ALTER TABLE users ADD COLUMN ${colName} ${colDef};`);
    }
  }

  // Ensure extended childcare request fields & lifecycle timestamps exist
  const reqCols = new Set(
    db
      .prepare('PRAGMA table_info(care_requests)')
      .all()
      .map((col) => col.name)
  );
  const extraReqCols = [
    ['description', "TEXT NOT NULL DEFAULT ''"],
    ['request_date', "TEXT NOT NULL DEFAULT ''"],
    ['start_time', "TEXT NOT NULL DEFAULT ''"],
    ['end_time', "TEXT NOT NULL DEFAULT ''"],
    ['num_children', 'INTEGER NOT NULL DEFAULT 1'],
    ['help_type', "TEXT NOT NULL DEFAULT 'Babysitting'"],
    ['accepted_at', 'TEXT'],
    ['rejected_at', 'TEXT'],
    ['started_at', 'TEXT'],
    ['completed_at', 'TEXT'],
    ['cancelled_at', 'TEXT'],
  ];
  for (const [colName, colDef] of extraReqCols) {
    if (!reqCols.has(colName)) {
      db.exec(`ALTER TABLE care_requests ADD COLUMN ${colName} ${colDef};`);
    }
  }

  // Migrate care_requests status CHECK constraint to support full 6-stage lifecycle
  const reqTableDef = db
    .prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='care_requests'")
    .get();
  if (reqTableDef?.sql && !reqTableDef.sql.includes("'cancelled'")) {
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec(`
      CREATE TABLE care_requests_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        parent_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        request_date TEXT NOT NULL DEFAULT '',
        start_time TEXT NOT NULL DEFAULT '',
        end_time TEXT NOT NULL DEFAULT '',
        num_children INTEGER NOT NULL DEFAULT 1,
        child_age TEXT NOT NULL,
        date_time TEXT NOT NULL,
        duration_hours REAL NOT NULL DEFAULT 2,
        neighbourhood TEXT NOT NULL,
        help_type TEXT NOT NULL DEFAULT 'Babysitting',
        notes TEXT,
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'in_progress', 'active', 'completed', 'cancelled')),
        accepted_at TEXT,
        rejected_at TEXT,
        started_at TEXT,
        completed_at TEXT,
        cancelled_at TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO care_requests_new (
        id, parent_id, title, description, request_date, start_time, end_time,
        num_children, child_age, date_time, duration_hours, neighbourhood, help_type, notes, status,
        accepted_at, rejected_at, started_at, completed_at, cancelled_at, created_at, updated_at
      )
      SELECT
        id, parent_id, title, description, request_date, start_time, end_time,
        num_children, child_age, date_time, duration_hours, neighbourhood, help_type, notes, status,
        accepted_at, rejected_at, started_at, completed_at, cancelled_at, created_at, updated_at
      FROM care_requests;
      DROP TABLE care_requests;
      ALTER TABLE care_requests_new RENAME TO care_requests;
    `);
    db.exec('PRAGMA foreign_keys = ON;');
  }

  // Ensure structured start/end times exist on caregiver_availability for overlap checking
  const availCols = new Set(
    db
      .prepare('PRAGMA table_info(caregiver_availability)')
      .all()
      .map((col) => col.name)
  );
  const extraAvailCols = [
    ['start_time', "TEXT NOT NULL DEFAULT ''"],
    ['end_time', "TEXT NOT NULL DEFAULT ''"],
  ];
  for (const [colName, colDef] of extraAvailCols) {
    if (!availCols.has(colName)) {
      db.exec(`ALTER TABLE caregiver_availability ADD COLUMN ${colName} ${colDef};`);
    }
  }

  // Ensure a default administrator account exists for the protected admin dashboard
  const existingAdmin = db
    .prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1")
    .get();
  if (!existingAdmin) {
    db.prepare(
      `INSERT OR IGNORE INTO users (full_name, email, phone, password_hash, neighbourhood, role)
       VALUES (?, ?, ?, ?, ?, 'admin')`
    ).run(
      'CareConnect Admin',
      config.adminEmail,
      '+91 98765 00000',
      hashPassword(config.adminPassword),
      'Civic Center'
    );
  }

  dbInstance = db;
  return dbInstance;
}

export function checkDbHealth() {
  const db = getDb();
  const row = db.prepare('SELECT 1 AS ok').get();
  const countRow = db.prepare('SELECT COUNT(*) AS count FROM items').get();
  return {
    connected: row?.ok === 1,
    engine: 'sqlite (node:sqlite)',
    file: path.basename(config.databasePath),
    itemCount: countRow?.count ?? 0,
  };
}

export function closeDb() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}
