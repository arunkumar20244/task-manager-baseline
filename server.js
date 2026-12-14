const express = require('express');
const path = require('path');
const db = require('./db');
const { VALID_STATUSES, VALID_PRIORITIES, VALID_SORT_BY, VALID_SORT_ORDER, PRIORITY_ORDER } = require('./constants');

const app = express();
const PORT = process.env.PORT || 3000;

// Basic security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  next();
});

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const isValidDate = (s) => {
  if (typeof s !== 'string' || !DATE_RE.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !isNaN(d) && d.toISOString().slice(0, 10) === s;
};

// Single source of truth: generated from PRIORITY_ORDER (constants.js)
const PRIORITY_SQL =
  'CASE priority ' +
  Object.entries(PRIORITY_ORDER).map(([k, v]) => `WHEN '${k}' THEN ${v}`).join(' ') +
  ' ELSE 0 END';

// Only these hardcoded expressions can ever reach the ORDER BY clause.
const ORDER_EXPR_MAP = {
  created_at: (ord) => `created_at ${ord}`,
  updated_at: (ord) => `updated_at ${ord}`,
  due_date: (ord) => `(due_date IS NULL) ASC, due_date ${ord}`,
  priority: (ord) => `${PRIORITY_SQL} ${ord}`,
};

const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 500;
const MAX_EXPORT_ROWS = 10000;

// Log the real DB error server-side; never leak schema details to clients.
function dbError(res, ctx, err) {
  console.error(`[DB Error] ${ctx}:`, err.message);
  return res.status(500).json({ error: 'Internal server error' });
}

// Parse and validate :id. Returns an integer, or null after sending a 400.
function parseId(req, res) {
  const raw = req.params.id;
  const id = /^\d+$/.test(raw) ? Number(raw) : NaN;
  if (!Number.isSafeInteger(id) || id < 1) {
    res.status(400).json({ error: 'Invalid task ID' });
    return null;
  }
  return id;
}

// Build WHERE / ORDER BY from query params. Returns { error } or { sql, params }.
function buildTaskQuery(query, { paginate = true, maxRows = null } = {}) {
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

  const orderExpr = ORDER_EXPR_MAP[sortBy] && ORDER_EXPR_MAP[sortBy](sortOrder);
  if (!orderExpr) return { error: `Invalid sortBy. Allowed: ${VALID_SORT_BY.join(', ')}` };

  let sql = `SELECT * FROM tasks ${where} ORDER BY ${orderExpr}, id DESC`;
  const allParams = params.slice();
  if (paginate) {
    const limit = Math.min(Math.max(parseInt(query.limit, 10) || DEFAULT_LIMIT, 1), MAX_LIMIT);
    const offset = Math.max(parseInt(query.offset, 10) || 0, 0);
    sql += ' LIMIT ? OFFSET ?';
    allParams.push(limit, offset);
  } else if (maxRows) {
    sql += ' LIMIT ?';
    allParams.push(maxRows);
  }
  return { sql, params: allParams };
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
    if (err) return dbError(res, 'GET /api/tasks/stats', err);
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
  const q = buildTaskQuery(req.query, { paginate: false, maxRows: MAX_EXPORT_ROWS });
  if (q.error) return res.status(400).json({ error: q.error });
  db.all(q.sql, q.params, (err, rows) => {
    if (err) return dbError(res, 'GET /api/tasks/export', err);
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
    if (rows.length === MAX_EXPORT_ROWS) res.setHeader('X-Export-Truncated', 'true');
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
    if (err) return dbError(res, 'GET /api/tasks', err);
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
    'INSERT INTO tasks (title, description, priority, due_date, updated_at) VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)',
    [title.trim(), description || '', priority || 'medium', due_date || null],
    function (err) {
      if (err) return dbError(res, 'POST /api/tasks', err);
      db.get('SELECT * FROM tasks WHERE id = ?', [this.lastID], (err, row) => {
        if (err) return dbError(res, 'POST /api/tasks', err);
        res.status(201).json(row);
      });
    }
  );
});

// Full update
app.put('/api/tasks/:id', (req, res) => {
  const id = parseId(req, res);
  if (id === null) return;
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
    [title.trim(), description || '', priority || null, hasDue, due_date || null, status || null, id],
    function (err) {
      if (err) return dbError(res, 'PUT /api/tasks/:id', err);
      if (this.changes === 0) return res.status(404).json({ error: 'Task not found' });
      db.get('SELECT * FROM tasks WHERE id = ?', [id], (err, row) => {
        if (err) return dbError(res, 'PUT /api/tasks/:id', err);
        res.json(row);
      });
    }
  );
});

// Update task status
app.patch('/api/tasks/:id', (req, res) => {
  const id = parseId(req, res);
  if (id === null) return;
  const { status } = req.body || {};
  if (!VALID_STATUSES.includes(status)) {
    return res.status(400).json({ error: `Invalid status. Allowed: ${VALID_STATUSES.join(', ')}` });
  }
  db.run(
    'UPDATE tasks SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
    [status, id],
    function (err) {
      if (err) return dbError(res, 'PATCH /api/tasks/:id', err);
      if (this.changes === 0) return res.status(404).json({ error: 'Task not found' });
      res.json({ id: id, status });
    }
  );
});

// Delete a task
app.delete('/api/tasks/:id', (req, res) => {
  const id = parseId(req, res);
  if (id === null) return;
  db.run('DELETE FROM tasks WHERE id = ?', [id], function (err) {
    if (err) return dbError(res, 'DELETE /api/tasks/:id', err);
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
