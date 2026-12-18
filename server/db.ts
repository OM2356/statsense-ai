import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { SYNTHETIC_DATASETS } from '../src/data/sampleDatasets';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'statsense.db');
export const db = new DatabaseSync(dbPath);

// Initialize SQLite schema (portable to PostgreSQL — see python_backend/database.py)
db.exec(`
  CREATE TABLE IF NOT EXISTS datasets (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    is_synthetic INTEGER NOT NULL DEFAULT 0,
    columns_json TEXT NOT NULL,
    rows_json TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS analysis_history (
    id TEXT PRIMARY KEY,
    module TEXT NOT NULL,
    title TEXT NOT NULL,
    dataset_name TEXT NOT NULL,
    summary TEXT NOT NULL,
    result_json TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS ai_consent_records (
    session_id TEXT PRIMARY KEY,
    consent_given INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
  );
`);

// Seed synthetic datasets if not present
const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM datasets WHERE is_synthetic = 1').get() as
  | { cnt: number }
  | undefined;

if (!countRow || Number(countRow.cnt) < SYNTHETIC_DATASETS.length) {
  const insertStmt = db.prepare(
    `INSERT OR IGNORE INTO datasets (id, name, description, is_synthetic, columns_json, rows_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  for (const ds of SYNTHETIC_DATASETS) {
    insertStmt.run(
      ds.id,
      ds.name,
      ds.description,
      1,
      JSON.stringify(ds.columns),
      JSON.stringify(ds.rows),
      ds.uploadedAt
    );
  }
}

export function getAllDatasets() {
  const rows = db
    .prepare(
      'SELECT id, name, description, is_synthetic, columns_json, rows_json, created_at FROM datasets ORDER BY is_synthetic ASC, created_at DESC'
    )
    .all() as {
    id: string;
    name: string;
    description: string;
    is_synthetic: number;
    columns_json: string;
    rows_json: string;
    created_at: string;
  }[];

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description,
    isSynthetic: Boolean(r.is_synthetic),
    columns: JSON.parse(r.columns_json) as string[],
    rows: JSON.parse(r.rows_json) as Record<string, string | number | boolean | null>[],
    uploadedAt: r.created_at,
  }));
}

export function saveDataset(ds: {
  id: string;
  name: string;
  description: string;
  isSynthetic: boolean;
  columns: string[];
  rows: Record<string, unknown>[];
  uploadedAt: string;
}) {
  db.prepare(
    `INSERT OR REPLACE INTO datasets (id, name, description, is_synthetic, columns_json, rows_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    ds.id,
    ds.name,
    ds.description,
    ds.isSynthetic ? 1 : 0,
    JSON.stringify(ds.columns),
    JSON.stringify(ds.rows),
    ds.uploadedAt
  );
}

export function deleteUserDataset(id: string): boolean {
  const info = db
    .prepare('DELETE FROM datasets WHERE id = ? AND is_synthetic = 0')
    .run(id);
  return info.changes > 0;
}

export function deleteAllUserDatasets(): number {
  const info = db.prepare('DELETE FROM datasets WHERE is_synthetic = 0').run();
  return info.changes;
}

export function getHistory(limit = 50) {
  const rows = db
    .prepare(
      'SELECT id, module, title, dataset_name, summary, result_json, created_at FROM analysis_history ORDER BY created_at DESC LIMIT ?'
    )
    .all(limit) as {
    id: string;
    module: string;
    title: string;
    dataset_name: string;
    summary: string;
    result_json: string | null;
    created_at: string;
  }[];

  return rows.map((r) => ({
    id: r.id,
    module: r.module,
    title: r.title,
    datasetName: r.dataset_name,
    summary: r.summary,
    result: r.result_json ? JSON.parse(r.result_json) : null,
    createdAt: r.created_at,
  }));
}

export function addHistory(entry: {
  id: string;
  module: string;
  title: string;
  datasetName: string;
  summary: string;
  result?: unknown;
  createdAt: string;
}) {
  db.prepare(
    `INSERT INTO analysis_history (id, module, title, dataset_name, summary, result_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    entry.id,
    entry.module,
    entry.title,
    entry.datasetName,
    entry.summary,
    entry.result ? JSON.stringify(entry.result) : null,
    entry.createdAt
  );
}

export function clearHistory() {
  db.prepare('DELETE FROM analysis_history').run();
}

export function getSessionConsent(sessionId: string): {
  exists: boolean;
  consentGiven: boolean;
  updatedAt: string | null;
} {
  const row = db
    .prepare('SELECT consent_given, updated_at FROM ai_consent_records WHERE session_id = ?')
    .get(sessionId) as { consent_given: number; updated_at: string } | undefined;

  if (!row) {
    return { exists: false, consentGiven: false, updatedAt: null };
  }
  return {
    exists: true,
    consentGiven: Number(row.consent_given) === 1,
    updatedAt: row.updated_at,
  };
}

export function setSessionConsent(
  sessionId: string,
  consentGiven: boolean
): { consentGiven: boolean; updatedAt: string } {
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO ai_consent_records (session_id, consent_given, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(session_id) DO UPDATE SET
       consent_given = excluded.consent_given,
       updated_at = excluded.updated_at`
  ).run(sessionId, consentGiven ? 1 : 0, now);

  return { consentGiven: Boolean(consentGiven), updatedAt: now };
}

export function withdrawSessionConsent(sessionId: string): {
  consentGiven: boolean;
  updatedAt: string;
} {
  return setSessionConsent(sessionId, false);
}

