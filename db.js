const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.resolve(__dirname, 'tasks.db');
const db = new sqlite3.Database(dbPath);

db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT,
      status TEXT DEFAULT 'pending',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.get('SELECT COUNT(*) AS count FROM tasks', (err, row) => {
    if (!err && row.count === 0) {
      const stmt = db.prepare('INSERT INTO tasks (title, description, status) VALUES (?, ?, ?)');
      stmt.run('Set up project repository', 'Initialize baseline full-stack code in Git', 'completed');
      stmt.run('Review backlog items', 'Identify missing features for Sprint 1', 'pending');
      stmt.finalize();
    }
  });
});

module.exports = db;
