const express = require('express');
const path = require('path');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

const PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];
const STATUSES = ['pending', 'completed'];
const SORTS = {
  priority: "CASE priority WHEN 'Critical' THEN 4 WHEN 'High' THEN 3 WHEN 'Medium' THEN 2 WHEN 'Low' THEN 1 ELSE 0 END",
  due_date: 'due_date',
  created_at: 'created_at'
};

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

function todayStr() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function isValidDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !isNaN(d) && d.toISOString().slice(0, 10) === s;
}

// Returns an error message, or null if valid. due_date '' / null means "no date".
function validateDueDate(v) {
  if (v === undefined || v === null || v === '') return null;
  if (!isValidDate(v)) return 'Invalid due date format (expected YYYY-MM-DD)';
  if (v < todayStr()) return 'Due date cannot be in the past';
  return null;
}

// Build WHERE clause from search/status/priority (parameterized).
function buildFilters(q) {
  const where = [];
  const params = [];
  if (q.search && String(q.search).trim()) {
    const like = `%${String(q.search).trim().replace(/[\\%_]/g, '\\$&')}%`;
    where.push("(title LIKE ? ESCAPE '\\' OR description LIKE ? ESCAPE '\\')");
    params.push(like, like);
  }
  if (q.status) { where.push('status = ?'); params.push(q.status); }
  if (q.priority) { where.push('priority = ?'); params.push(q.priority); }
  return { where, params };
}

function validateFilters(q) {
  if (q.status && !STATUSES.includes(q.status)) return 'Invalid status value';
  if (q.priority && !PRIORITIES.includes(q.priority)) return 'Invalid priority value';
  return null;
}

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Get tasks (search / filter / sort)
app.get('/api/tasks', (req, res) => {
  const q = req.query;
  const bad = validateFilters(q);
  if (bad) return res.status(400).json({ error: bad });
  if (q.sort && !SORTS[q.sort]) return res.status(400).json({ error: 'Invalid sort value' });
  if (q.order && !['asc', 'desc'].includes(String(q.order).toLowerCase())) {
    return res.status(400).json({ error: 'Invalid order value' });
  }

  const { where, params } = buildFilters(q);
  const dir = String(q.order || 'desc').toUpperCase();
  const sortKey = q.sort || 'created_at';
  let orderBy = `${SORTS[sortKey]} ${dir}`;
  // Tasks without a due date always sort last.
  if (sortKey === 'due_date') orderBy = `due_date IS NULL, ${orderBy}`;
  orderBy += ', id DESC';

  const sql = `SELECT * FROM tasks ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY ${orderBy}`;
  db.all(sql, params, (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

function csvCell(v) {
  if (v === null || v === undefined) return '';
  let s = String(v);
  // Neutralize spreadsheet formula injection.
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// Export tasks as CSV or JSON (must be declared before any /api/tasks/:id GET)
app.get('/api/tasks/export', (req, res) => {
  const q = req.query;
  const format = String(q.format || 'csv').toLowerCase();
  if (!['csv', 'json'].includes(format)) return res.status(400).json({ error: 'Invalid format value' });
  const bad = validateFilters(q);
  if (bad) return res.status(400).json({ error: bad });

  const { where, params } = buildFilters(q);
  const sql = `SELECT * FROM tasks ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY created_at DESC, id DESC`;
  db.all(sql, params, (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    if (format === 'json') return res.json(rows);
    const cols = ['id', 'title', 'description', 'status', 'priority', 'due_date', 'created_at'];
    const lines = [cols.join(',')].concat(rows.map(r => cols.map(c => csvCell(r[c])).join(',')));
    res.set('Content-Type', 'text/csv; charset=utf-8');
    res.set('Content-Disposition', 'attachment; filename="tasks.csv"');
    res.send(lines.join('\r\n') + '\r\n');
  });
});

// Analytics summary
app.get('/api/tasks/stats', (req, res) => {
  const sql = `
    SELECT
      COUNT(*) AS total,
      COALESCE(SUM(status = 'completed'), 0) AS completed,
      COALESCE(SUM(status = 'pending'), 0) AS pending,
      COALESCE(SUM(status = 'pending' AND due_date IS NOT NULL AND due_date < DATE('now', 'localtime')), 0) AS overdue
    FROM tasks`;
  db.get(sql, [], (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    const completion_rate = row.total ? Math.round((row.completed / row.total) * 100) : 0;
    res.json({ ...row, completion_rate });
  });
});

// Create a new task
app.post('/api/tasks', (req, res) => {
  const { title, description, priority, due_date } = req.body || {};
  if (typeof title !== 'string' || !title.trim()) {
    return res.status(400).json({ error: 'Task title is required' });
  }
  if (priority !== undefined && priority !== null && priority !== '' && !PRIORITIES.includes(priority)) {
    return res.status(400).json({ error: 'Invalid priority value' });
  }
  const dateErr = validateDueDate(due_date);
  if (dateErr) return res.status(400).json({ error: dateErr });

  db.run(
    'INSERT INTO tasks (title, description, priority, due_date) VALUES (?, ?, ?, ?)',
    [title.trim(), description || '', priority || 'Medium', due_date || null],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      db.get('SELECT * FROM tasks WHERE id = ?', [this.lastID], (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        res.status(201).json(row);
      });
    }
  );
});

// Update status / priority / due_date
app.patch('/api/tasks/:id', (req, res) => {
  const body = req.body || {};
  const sets = [];
  const params = [];

  if (body.status !== undefined) {
    if (!STATUSES.includes(body.status)) return res.status(400).json({ error: 'Invalid status value' });
    sets.push('status = ?'); params.push(body.status);
  }
  if (body.priority !== undefined) {
    if (!PRIORITIES.includes(body.priority)) return res.status(400).json({ error: 'Invalid priority value' });
    sets.push('priority = ?'); params.push(body.priority);
  }
  if (body.due_date !== undefined) {
    const dateErr = validateDueDate(body.due_date);
    if (dateErr) return res.status(400).json({ error: dateErr });
    sets.push('due_date = ?'); params.push(body.due_date || null);
  }
  if (!sets.length) return res.status(400).json({ error: 'No valid fields to update' });

  params.push(req.params.id);
  db.run(`UPDATE tasks SET ${sets.join(', ')} WHERE id = ?`, params, function (err) {
    if (err) return res.status(500).json({ error: err.message });
    if (this.changes === 0) return res.status(404).json({ error: 'Task not found' });
    db.get('SELECT * FROM tasks WHERE id = ?', [req.params.id], (err, row) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(row);
    });
  });
});

// Delete a task
app.delete('/api/tasks/:id', (req, res) => {
  db.run('DELETE FROM tasks WHERE id = ?', [req.params.id], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    if (this.changes === 0) return res.status(404).json({ error: 'Task not found' });
    res.status(204).send();
  });
});

app.listen(PORT, () => {
  console.log(`Task Manager running at http://localhost:${PORT}`);
});
