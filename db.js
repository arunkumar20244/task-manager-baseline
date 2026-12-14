const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = process.env.DB_PATH || path.resolve(__dirname, 'tasks.db');
const db = new sqlite3.Database(dbPath);

// SQLite rejects ADD COLUMN with a non-constant default (e.g. CURRENT_TIMESTAMP),
// so updated_at is added without a default and backfilled from created_at.
const NEW_COLUMNS = [
  { name: 'priority', ddl: "ALTER TABLE tasks ADD COLUMN priority TEXT DEFAULT 'medium'" },
  { name: 'due_date', ddl: 'ALTER TABLE tasks ADD COLUMN due_date DATE DEFAULT NULL' },
  { name: 'updated_at', ddl: 'ALTER TABLE tasks ADD COLUMN updated_at DATETIME' },
];

function seed() {
  db.get('SELECT COUNT(*) AS count FROM tasks', (err, row) => {
    if (err || row.count !== 0) return;
    const stmt = db.prepare(
      'INSERT INTO tasks (title, description, status, priority, updated_at) VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)'
    );
    stmt.run('Set up project repository', 'Initialize baseline full-stack code in Git', 'completed', 'medium');
    stmt.run('Review backlog items', 'Identify missing features for Sprint 1', 'pending', 'medium');
    stmt.finalize();
  });
}

db.serialize(() => {
  // NOTE: updated_at DEFAULT CURRENT_TIMESTAMP applies only to fresh databases.
  // For v1 migrations the column is added without a DEFAULT (SQLite rejects non-constant
  // defaults in ALTER TABLE) and backfilled via UPDATE ... SET updated_at = created_at.
  // server.js therefore sets updated_at explicitly on every INSERT and UPDATE.
  db.run(`
    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT,
      status TEXT DEFAULT 'pending',
      priority TEXT DEFAULT 'medium',
      due_date DATE DEFAULT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Migration for databases created with the v1 (5-column) schema.
  db.all('PRAGMA table_info(tasks)', [], (err, cols) => {
    if (err) return console.error('Migration check failed:', err.message);
    const existing = cols.map((c) => c.name);
    db.serialize(() => {
      NEW_COLUMNS.forEach(({ name, ddl }) => {
        if (!existing.includes(name)) {
          db.run(ddl, (e) => e && console.error(`Migration failed for ${name}:`, e.message));
        }
      });
      db.run('UPDATE tasks SET updated_at = created_at WHERE updated_at IS NULL');
      // seed() runs from the last backfill's callback so it only starts after all backfills finish.
      db.run("UPDATE tasks SET priority = 'medium' WHERE priority IS NULL", (e) => {
        if (e) console.error('Backfill failed:', e.message);
        seed();
      });
    });
  });
});

module.exports = db;
