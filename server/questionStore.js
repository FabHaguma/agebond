// SQLite store for English questions that ended in "Let's clarify".
// Repeats of a question share one row, so the counts show what to fix first.
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

export const DB_PATH = process.env.QUESTIONS_DB
  || fileURLToPath(new URL('./data/questions.db', import.meta.url));

export const STATUSES = ['open', 'solved', 'ignored'];
const MAX_ROWS = 20000;

// Applied in order and tracked by PRAGMA user_version. Append new ones; never edit old ones.
const MIGRATIONS = [
  `CREATE TABLE tricky_questions (
    id INTEGER PRIMARY KEY,
    question TEXT NOT NULL,
    question_key TEXT NOT NULL UNIQUE,
    reason TEXT NOT NULL,
    skeleton TEXT NOT NULL,
    times_asked INTEGER NOT NULL DEFAULT 1,
    times_tried_guided INTEGER NOT NULL DEFAULT 0,
    first_asked_at TEXT NOT NULL,
    last_asked_at TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'solved', 'ignored')),
    note TEXT NOT NULL DEFAULT ''
  );
  CREATE INDEX tricky_questions_status ON tricky_questions (status, times_asked DESC);`,
];

function migrate(db) {
  // The lock stops the server and the command line from both migrating a new file.
  db.exec('BEGIN IMMEDIATE');
  try {
    const { user_version: version } = db.prepare('PRAGMA user_version').get();
    MIGRATIONS.slice(version).forEach((sql) => db.exec(sql));
    db.exec(`PRAGMA user_version = ${Math.max(version, MIGRATIONS.length)}`);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

const keyOf = (question) => question.toLowerCase().replace(/[’‘]/g, "'").replace(/[?!.\s]+$/, '').replace(/\s+/g, ' ');

/** Returns a clean report, or null when the request body is not a valid one. */
export function parseReport(body) {
  const { question, reason, skeleton = '', triedGuided = false } = body ?? {};
  if (typeof question !== 'string' || typeof skeleton !== 'string' || typeof triedGuided !== 'boolean') return null;
  const text = question.trim();
  if (!keyOf(text) || text.length > 350 || skeleton.length > 1000) return null;
  if (typeof reason !== 'string' || !/^[a-z-]{1,40}$/.test(reason)) return null;
  return { question: text, reason, skeleton, triedGuided };
}

export function openQuestionStore(path = DB_PATH) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA busy_timeout = 5000');
  db.exec('PRAGMA journal_mode = WAL');
  migrate(db);

  const tried = db.prepare('UPDATE tricky_questions SET times_tried_guided = times_tried_guided + 1 WHERE question_key = ?');
  // Asked again after being solved means it still confuses the app, so it reopens. Ignored stays ignored.
  const repeat = db.prepare(`UPDATE tricky_questions
    SET times_asked = times_asked + 1, last_asked_at = ?, reason = ?, skeleton = ?,
      status = CASE status WHEN 'solved' THEN 'open' ELSE status END
    WHERE question_key = ?`);
  const insert = db.prepare(`INSERT INTO tricky_questions
    (question, question_key, reason, skeleton, first_asked_at, last_asked_at)
    SELECT ?, ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM tricky_questions) < ${MAX_ROWS}`);

  return {
    /** Counts one "Let's clarify", or one click on "Try Guided" for a question already saved. */
    record({ question, reason, skeleton, triedGuided }, now = new Date().toISOString()) {
      const key = keyOf(question);
      if (triedGuided) tried.run(key);
      else if (!repeat.run(now, reason, skeleton, key).changes) insert.run(question, key, reason, skeleton, now, now);
    },
    list(status = 'open') {
      return db.prepare(`SELECT id, question, reason, skeleton, times_asked, times_tried_guided,
          first_asked_at, last_asked_at, status, note
        FROM tricky_questions WHERE ? IN ('all', status)
        ORDER BY times_asked + times_tried_guided DESC, last_asked_at DESC`).all(status);
    },
    /** Returns false when there is no question with that id. */
    setStatus(id, status, note = '') {
      return db.prepare('UPDATE tricky_questions SET status = ?, note = ? WHERE id = ?').run(status, note, id).changes > 0;
    },
    close: () => db.close(),
  };
}
