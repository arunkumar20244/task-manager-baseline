const express = require('express');
const path = require('path');
const db = require('./db');
const { VALID_STATUSES, VALID_PRIORITIES, VALID_SORT_BY, VALID_SORT_ORDER } = require('./constants');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const isValidDate = (s) => {
  if (typeof s !== 'string' || !DATE_RE.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !isNaN(d) && d.toISOString().slice(0, 10) === s;
};

const PRIORITY_SQL =
  "CASE priority WHEN 'critical' THEN 4 WHEN 'high' THEN 3 WHEN 'medium' THEN 2 WHEN 'low' THEN 1 ELSE 0 END";

// Build WHERE / ORDER BY from query params. Returns { error } or { sql, params }.
function buildTaskQuery(query) {
  const { status, priority, search } = query;
  const sortBy = query.sortBy || 'created_at';
  const sortOrder = String(query.sortOrder || 'DESC').toUpperCase();

  if (!VALID_SORT_BY.includes(sortBy)) {
    return { error: `Invalid sortBy. Allowed: ${VALID_SORT_BY.join(', ')}` };
  }
  if (!VALID_SORT_ORDER.includes(sortOrder)) {
    return { error: `Invalid sortOrder. Allowed: ${VALID_SORT_ORDER.join(', ')}` };
  }
  if (status && !VALID_STATUSES.includes(status)) {
    return { error: `Invalid status. Allowed: ${VALID_STATUSES.join(', ')}` };
  }
  if (priority && !VALID_PRIORITIES.includes(priority)) {
    return { error: `Invalid priority. Allowed: ${VALID_PRIORITIES.join(', ')}` };
  }

  const conditions = [];
  const params = [];
  if (status) { conditions.push('status = ?'); params.push(status); }
  if (priority) { conditions.push('priority = ?'); params.push(priority); }
  if (search) {
    conditions.push('(title LIKE ? OR description LIKE ?)');
    params.push(`%${search}%`, `%${search}%`);
  }
  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';

  let orderExpr;
  if (sortBy === 'priority') orderExpr = `${PRIORITY_SQL} ${sortOrder}`;
  else if (sortBy === 'due_date') orderExpr = `(due_date IS NULL) ASC, due_date ${sortOrder}`;
  else orderExpr = `${sortBy} ${sortOrder}`;

  return { sql: `SELECT * FROM tasks ${where} ORDER BY ${orderExpr}, id DESC`, params };
}

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Stats (registered before any /:id routes)
app.get('/api/tasks/stats', (req, res) => {
  const sql = `SELECT COUNT(*) AS total,
    SUM(CASE WHEN status='completed'   THEN 1 ELSE 0 END) AS completed,
    SUM(CASE WHEN status='pending'     THEN 1 ELSE 0 END) AS pending,
    SUM(CASE WHEN status='in-progress' THEN 1 ELSE 0 END) AS inProgress,
    SUM(CASE WHEN due_date IS NOT NULL AND due_date < DATE('now', 'localtime')
             AND status != 'completed' THEN 1 ELSE 0 END) AS overdue,
    SUM(CASE WHEN priority='critical'  THEN 1 ELSE 0 END) AS p_critical,
    SUM(CASE WHEN priority='high'      THEN 1 ELSE 0 END) AS p_high,
    SUM(CASE WHEN priority='medium'    THEN 1 ELSE 0 END) AS p_medium,
    SUM(CASE WHEN priority='low'       THEN 1 ELSE 0 END) AS p_low
    FROM tasks`;
  db.get(sql, [], (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    const total = row.total || 0;
    const completed = row.completed || 0;
    res.json({
      total,
      completed,
      pending: row.pending || 0,
      inProgress: row.inProgress || 0,
      overdue: row.overdue || 0,
      completionRate: total > 0 ? Math.round((completed / total) * 100) : 0,
      byPriority: {
        critical: row.p_critical || 0,
        high: row.p_high || 0,
        medium: row.p_medium || 0,
        low: row.p_low || 0,
      },
    });
  });
});

// CSV export (RFC 4180), honours the same filters as GET /api/tasks
const escapeCSV = (val) => {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (/[",\r\n]/.test(str)) return '"' + str.replace(/"/g, '""') + '"';
  return str;
};

app.get('/api/tasks/export', (req, res) => {
  const q = buildTaskQuery(req.query);
  if (q.error) return res.status(400).json({ error: q.error });
  db.all(q.sql, q.params, (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    const header = ['ID', 'Title', 'Description', 'Status', 'Priority', 'Due Date', 'Created At', 'Updated At'];
    const lines = [header.join(',')];
    rows.forEach((r) => {
      lines.push(
        [r.id, r.title, r.description, r.status, r.priority, r.due_date, r.created_at, r.updated_at]
          .map(escapeCSV)
          .join(',')
      );
    });
    const date = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="tasks_export_${date}.csv"`);
    res.send(lines.join('\r\n') + '\r\n');
  });
});

// Get tasks (filter / search / sort)
app.get('/api/tasks', (req, res) => {
  const q = buildTaskQuery(req.query);
  if (q.error) return res.status(400).json({ error: q.error });
  db.all(q.sql, q.params, (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// Create a new task
app.post('/api/tasks', (req, res) => {
  const { title, description, priority, due_date } = req.body || {};
  if (typeof title !== 'string' || !title.trim()) {
    return res.status(400).json({ error: 'Task title is required' });
  }
  if (priority && !VALID_PRIORITIES.includes(priority)) {
    return res.status(400).json({ error: `Invalid priority. Allowed: ${VALID_PRIORITIES.join(', ')}` });
  }
  if (due_date && !isValidDate(due_date)) {
    return res.status(400).json({ error: 'Invalid due_date. Expected YYYY-MM-DD' });
  }
  db.run(
    'INSERT INTO tasks (title, description, priority, due_date) VALUES (?, ?, ?, ?)',
    [title.trim(), description || '', priority || 'medium', due_date || null],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      db.get('SELECT * FROM tasks WHERE id = ?', [this.lastID], (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        res.status(201).json(row);
      });
    }
  );
});

// Full update
app.put('/api/tasks/:id', (req, res) => {
  const { title, description, priority, due_date, status } = req.body || {};
  if (typeof title !== 'string' || !title.trim()) {
    return res.status(400).json({ error: 'Task title is required' });
  }
  if (priority && !VALID_PRIORITIES.includes(priority)) {
    return res.status(400).json({ error: `Invalid priority. Allowed: ${VALID_PRIORITIES.join(', ')}` });
  }
  if (status && !VALID_STATUSES.includes(status)) {
    return res.status(400).json({ error: `Invalid status. Allowed: ${VALID_STATUSES.join(', ')}` });
  }
  if (due_date && !isValidDate(due_date)) {
    return res.status(400).json({ error: 'Invalid due_date. Expected YYYY-MM-DD' });
  }
  const hasDue = Object.prototype.hasOwnProperty.call(req.body, 'due_date') ? 1 : 0;
  db.run(
    `UPDATE tasks SET title = ?, description = ?, priority = COALESCE(?, priority),
       due_date = CASE WHEN ? = 1 THEN ? ELSE due_date END,
       status = COALESCE(?, status), updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
    [title.trim(), description || '', priority || null, hasDue, due_date || null, status || null, req.params.id],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      if (this.changes === 0) return res.status(404).json({ error: 'Task not found' });
      db.get('SELECT * FROM tasks WHERE id = ?', [req.params.id], (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(row);
      });
    }
  );
});

// Update task status
app.patch('/api/tasks/:id', (req, res) => {
  const { status } = req.body || {};
  if (!VALID_STATUSES.includes(status)) {
    return res.status(400).json({ error: `Invalid status. Allowed: ${VALID_STATUSES.join(', ')}` });
  }
  db.run(
    'UPDATE tasks SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
    [status, req.params.id],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      if (this.changes === 0) return res.status(404).json({ error: 'Task not found' });
      res.json({ id: Number(req.params.id), status });
    }
  );
});

// Delete a task
app.delete('/api/tasks/:id', (req, res) => {
  db.run('DELETE FROM tasks WHERE id = ?', [req.params.id], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    if (this.changes === 0) return res.status(404).json({ error: 'Task not found' });
    res.status(204).send();
  });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Task Manager running at http://localhost:${PORT}`);
  });
}

module.exports = app;
