const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = process.env.DB_PATH || path.resolve(__dirname, 'tasks.db');
const db = new sqlite3.Database(dbPath);

// Idempotent migration: add a column only if it is missing.
function addColumnIfMissing(column, ddl, cb) {
  db.all('PRAGMA table_info(tasks)', (err, cols) => {
    if (err) return cb(err);
    if (cols.some(c => c.name === column)) return cb();
    db.run(`ALTER TABLE tasks ADD COLUMN ${ddl}`, cb);
  });
}

function seedIfEmpty() {
  db.get('SELECT COUNT(*) AS count FROM tasks', (err, row) => {
    if (!err && row.count === 0) {
      const stmt = db.prepare(
        'INSERT INTO tasks (title, description, status, priority, due_date) VALUES (?, ?, ?, ?, ?)'
      );
      stmt.run('Set up project repository', 'Initialize baseline full-stack code in Git', 'completed', 'Medium', null);
      stmt.run('Review backlog items', 'Identify missing features for Sprint 1', 'pending', 'High', null);
      stmt.finalize();
    }
  });
}

db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT,
      status TEXT DEFAULT 'pending',
      priority TEXT DEFAULT 'Medium',
      due_date DATE,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  const fail = (err) => { if (err) console.error('Migration error:', err.message); };

  // Upgrade databases created by the baseline schema (SQLite cannot add CHECK via ALTER).
  // Steps are chained because PRAGMA/ALTER callbacks are async; indexes need the columns first.
  addColumnIfMissing('priority', "priority TEXT DEFAULT 'Medium'", (e1) => {
    fail(e1);
    addColumnIfMissing('due_date', 'due_date DATE', (e2) => {
      fail(e2);
      db.serialize(() => {
        db.run('CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status)', fail);
        db.run('CREATE INDEX IF NOT EXISTS idx_tasks_priority ON tasks(priority)', fail);
        db.run('CREATE INDEX IF NOT EXISTS idx_tasks_due_date ON tasks(due_date)', fail);
        seedIfEmpty();
      });
    });
  });
});

module.exports = db;
