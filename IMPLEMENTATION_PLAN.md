# Task Manager SDLC Enhancements - Implementation Plan

Branch: feature/sdlc-enhancements
Jira Epics: KAN-114, KAN-115, KAN-116
Stack: Node.js 18, Express 4, SQLite3 5, Vanilla HTML/JS

## Table of Contents

1. Executive Summary
2. Baseline Audit
3. Architecture Overview
4. Database Schema Changes
5. API Contract - Full Specification
6. Files to Add or Modify
7. Epic 1 - Task Enrichment (KAN-114)
8. Epic 2 - Search Filtering and Sorting (KAN-115)
9. Epic 3 - Analytics and CSV Export (KAN-116)
10. UI Wireframes
11. Implementation Sequence and Sprint Plan
12. Testing Strategy
13. Risk Register

---

## 1. Executive Summary

The task-manager-baseline application currently supports 4 API endpoints and a minimal
HTML/JS frontend. This plan details the full technical implementation for 3 functional
enhancements approved in Jira project KAN.

| Epic       | Jira Key | Description                              | Stories | Sub-tasks |
|------------|----------|------------------------------------------|---------|-----------|
| Task Enrichment | KAN-114 | Priority, Due Dates and Full Edit   | 3       | 8         |
| Task Discovery  | KAN-115 | Real-Time Search, Filtering, Sorting| 3       | 8         |
| Task Insights   | KAN-116 | Analytics Dashboard and CSV Export  | 3       | 8         |
| Total      |          |                                          | 9       | 24        |

Zero breaking changes to existing endpoints. All additions are strictly additive.

---

## 2. Baseline Audit

### Current File Inventory

    task-manager-baseline/
    +-- db.js              SQLite init - 5-column schema, 2 seed rows
    +-- server.js          Express app - 4 route handlers + health check
    +-- public/
    |   +-- index.html     Vanilla HTML/JS - form + task list rendering
    +-- package.json       express@4.19.2, sqlite3@5.1.7
    +-- README.md

### Current DB Schema

    CREATE TABLE IF NOT EXISTS tasks (
      id          INTEGER  PRIMARY KEY AUTOINCREMENT,
      title       TEXT     NOT NULL,
      description TEXT,
      status      TEXT     DEFAULT 'pending',
      created_at  DATETIME DEFAULT CURRENT_TIMESTAMP
    );

### Current API Surface

| Method | Path              | Description                          |
|--------|-------------------|--------------------------------------|
| GET    | /api/health       | Health check                         |
| GET    | /api/tasks        | List all tasks (no filters)          |
| POST   | /api/tasks        | Create task (title, description only)|
| PATCH  | /api/tasks/:id    | Toggle status only                   |
| DELETE | /api/tasks/:id    | Hard delete                          |

### Gap Analysis

| Gap                                 | Impact                              | Epic    |
|-------------------------------------|-------------------------------------|---------|
| No priority or due_date fields      | Cannot manage urgency/deadlines     | KAN-114 |
| No PUT /api/tasks/:id for full edit | Tasks immutable after creation      | KAN-114 |
| No query params on GET /api/tasks   | No server-side filtering/sorting    | KAN-115 |
| No search endpoint                  | Full list must be scanned           | KAN-115 |
| No analytics endpoint               | No workload visibility              | KAN-116 |
| No CSV export                       | No data portability                 | KAN-116 |
| updated_at column missing           | Cannot track modification time      | KAN-114 |
| Status validation missing           | Invalid values can be persisted     | KAN-114 |

---

## 3. Architecture Overview

    +--------------------------------------------------+
    |               BROWSER (Client)                   |
    |  +--------------------------------------------+  |
    |  |          public/index.html                 |  |
    |  |  +----------+ +-----------+ +-----------+  |  |
    |  |  |Stats Panel| |Filter Bar | | Task List |  |  |
    |  |  | (Epic 3)  | | (Epic 2)  | | (Epic 1)  |  |  |
    |  |  +-----+-----+ +-----+-----+ +-----+-----+  |  |
    |  |        +---------------+-------------+       |  |
    |  |                   Fetch API                  |  |
    |  +----------------------+------------------------+  |
    |                         | HTTP/REST JSON           |
    +-------------------------+--------------------------+
                              |
    +-------------------------v--------------------------+
    |             server.js  (Express 4)                 |
    |                                                    |
    |  GET  /api/health                                  |
    |  GET  /api/tasks   ?status ?priority ?search ?sort |
    |  POST /api/tasks                                   |
    |  PUT  /api/tasks/:id    <- NEW (Epic 1)            |
    |  PATCH /api/tasks/:id   (status toggle)            |
    |  DELETE /api/tasks/:id                             |
    |  GET  /api/tasks/stats  <- NEW (Epic 3)            |
    |  GET  /api/tasks/export <- NEW (Epic 3)            |
    +-------------------------+--------------------------+
                              | sqlite3 callbacks
    +-------------------------v--------------------------+
    |                db.js  (SQLite3)                    |
    |  tasks table v2 - migration-guarded ALTER TABLE    |
    |  + priority TEXT DEFAULT 'medium'                  |
    |  + due_date DATE                                   |
    |  + updated_at DATETIME                             |
    +----------------------------------------------------+

### Key Design Decisions

- No new npm dependencies: use built-in Node.js/Express/SQLite3 only
- Migration-guard: ALTER TABLE wrapped in PRAGMA table_info check
- Route ordering: /stats and /export registered BEFORE /:id
- Parameterized SQL: prevents SQL injection on all dynamic queries
- RFC 4180 CSV: manual escaping, no external library needed

---

## 4. Database Schema Changes

### 4.1 Target Schema v2

    CREATE TABLE IF NOT EXISTS tasks (
      id          INTEGER  PRIMARY KEY AUTOINCREMENT,
      title       TEXT     NOT NULL,
      description TEXT,
      status      TEXT     DEFAULT 'pending',   -- existing
      priority    TEXT     DEFAULT 'medium',    -- NEW: low|medium|high|critical
      due_date    DATE     DEFAULT NULL,        -- NEW: ISO 8601 YYYY-MM-DD
      created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,  -- existing
      updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP   -- NEW
    );

### 4.2 Migration Strategy (db.js)

SQLite does not support ADD COLUMN IF NOT EXISTS natively.
Use PRAGMA table_info(tasks) to inspect columns before ALTER.

Migration code to append in db.js after CREATE TABLE block:

    const NEW_COLUMNS = [
      { name: 'priority',   ddl: "ALTER TABLE tasks ADD COLUMN priority TEXT DEFAULT 'medium'" },
      { name: 'due_date',   ddl: 'ALTER TABLE tasks ADD COLUMN due_date DATE DEFAULT NULL' },
      { name: 'updated_at', ddl: "ALTER TABLE tasks ADD COLUMN updated_at DATETIME DEFAULT CURRENT_TIMESTAMP" },
    ];
    db.all('PRAGMA table_info(tasks)', [], (err, cols) => {
      if (err) return;
      const existing = cols.map(c => c.name);
      NEW_COLUMNS.forEach(({ name, ddl }) => {
        if (!existing.includes(name)) db.run(ddl);
      });
    });

### 4.3 New File: constants.js

    'use strict';
    const VALID_STATUSES   = ['pending', 'in-progress', 'completed'];
    const VALID_PRIORITIES = ['low', 'medium', 'high', 'critical'];
    const VALID_SORT_BY    = ['created_at', 'due_date', 'priority', 'updated_at'];
    const VALID_SORT_ORDER = ['ASC', 'DESC'];
    const PRIORITY_ORDER   = { critical: 4, high: 3, medium: 2, low: 1 };
    module.exports = { VALID_STATUSES, VALID_PRIORITIES, VALID_SORT_BY, VALID_SORT_ORDER, PRIORITY_ORDER };

---

## 5. API Contract - Full Specification

### 5.1 GET /api/tasks  (MODIFIED)

Query Parameters:

| Param     | Allowed Values                                 | Default    |
|-----------|------------------------------------------------|------------|
| status    | pending, in-progress, completed                | (all)      |
| priority  | low, medium, high, critical                    | (all)      |
| search    | any string (LIKE on title + description)       | (none)     |
| sortBy    | created_at, due_date, priority, updated_at     | created_at |
| sortOrder | ASC, DESC                                      | DESC       |

Success 200 Response Example:

    [
      {
        "id": 1,
        "title": "Fix login bug",
        "description": "Users cannot login with SSO",
        "status": "in-progress",
        "priority": "high",
        "due_date": "2025-08-01",
        "created_at": "2025-07-10T09:00:00.000Z",
        "updated_at": "2025-07-14T11:30:00.000Z"
      }
    ]

Error 400 Example:

    { "error": "Invalid sortBy. Allowed: created_at, due_date, priority, updated_at" }

### 5.2 POST /api/tasks  (MODIFIED)

Request Body:

    {
      "title": "Fix login bug",
      "description": "Users cannot login with SSO",
      "priority": "high",
      "due_date": "2025-08-01"
    }

Field Validation:
- title: REQUIRED, non-empty string
- description: optional string, default empty
- priority: optional enum low/medium/high/critical, default medium
- due_date: optional ISO 8601 YYYY-MM-DD or null

Success 201 Response:

    {
      "id": 7,
      "title": "Fix login bug",
      "status": "pending",
      "priority": "high",
      "due_date": "2025-08-01",
      "created_at": "2025-07-15T10:00:00.000Z",
      "updated_at": "2025-07-15T10:00:00.000Z"
    }

### 5.3 PUT /api/tasks/:id  (NEW - Epic 1 / KAN-130)

Request Body:

    {
      "title": "Fix critical login bug",
      "description": "Affects SSO and password reset",
      "priority": "critical",
      "due_date": "2025-07-20",
      "status": "in-progress"
    }

Field Validation:
- title: REQUIRED, non-empty string
- description: optional string
- priority: optional enum low/medium/high/critical
- due_date: optional ISO 8601 or null
- status: optional enum pending/in-progress/completed

Success 200 Response: full updated task object
Error 400: { "error": "Task title is required" }
Error 400: { "error": "Invalid priority. Allowed: low, medium, high, critical" }
Error 404: { "error": "Task not found" }

### 5.4 PATCH /api/tasks/:id  (MODIFIED - adds status validation)

Request Body unchanged: { "status": "completed" }
New validation: status must be one of pending, in-progress, completed
Error 400: { "error": "Invalid status. Allowed: pending, in-progress, completed" }

### 5.5 GET /api/tasks/stats  (NEW - Epic 3 / KAN-144)

IMPORTANT: Register BEFORE GET /api/tasks/:id in server.js to avoid route collision.

Success 200 Response:

    {
      "total": 10,
      "completed": 4,
      "pending": 5,
      "inProgress": 1,
      "overdue": 2,
      "completionRate": 40,
      "byPriority": { "critical": 1, "high": 3, "medium": 4, "low": 2 }
    }

SQL Query:

    SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN status = 'completed'   THEN 1 ELSE 0 END) AS completed,
      SUM(CASE WHEN status = 'pending'     THEN 1 ELSE 0 END) AS pending,
      SUM(CASE WHEN status = 'in-progress' THEN 1 ELSE 0 END) AS inProgress,
      SUM(CASE WHEN due_date IS NOT NULL AND due_date < DATE('now')
               AND status != 'completed' THEN 1 ELSE 0 END) AS overdue,
      SUM(CASE WHEN priority = 'critical' THEN 1 ELSE 0 END) AS p_critical,
      SUM(CASE WHEN priority = 'high'     THEN 1 ELSE 0 END) AS p_high,
      SUM(CASE WHEN priority = 'medium'   THEN 1 ELSE 0 END) AS p_medium,
      SUM(CASE WHEN priority = 'low'      THEN 1 ELSE 0 END) AS p_low
    FROM tasks;

### 5.6 GET /api/tasks/export  (NEW - Epic 3 / KAN-146)

IMPORTANT: Register BEFORE GET /api/tasks/:id in server.js.
Query Parameters: same as GET /api/tasks

Response Headers:

    Content-Type: text/csv; charset=utf-8
    Content-Disposition: attachment; filename="tasks_export_YYYY-MM-DD.csv"

CSV Output RFC 4180:

    ID,Title,Description,Status,Priority,Due Date,Created At,Updated At
    1,"Fix login bug","SSO issue",in-progress,high,2025-08-01,2025-07-10,2025-07-14

RFC 4180 escapeCSV function:

    const escapeCSV = (val) => {
      if (val === null || val === undefined) return '';
      const str = String(val);
      if (str.includes(',') || str.includes('"') || str.includes('\n'))
        return '"' + str.replace(/"/g, '""') + '"';
      return str;
    };

---

## 6. Files to Add or Modify

### 6.1 Summary Table

| File                  | Action | Epic(s)         | Description                           |
|-----------------------|--------|-----------------|---------------------------------------|
| db.js                 | MODIFY | KAN-114         | Add migration guard for 3 new columns |
| server.js             | MODIFY | KAN-114/115/116 | Add PUT, stats, export; update others |
| constants.js          | ADD    | KAN-114/115/116 | Shared validation constants           |
| public/index.html     | MODIFY | KAN-114/115/116 | Full UI overhaul                      |
| IMPLEMENTATION_PLAN.md| ADD    | All             | This document                         |

### 6.2 server.js Change Inventory

| Change | Type   | Description                                         |
|--------|--------|-----------------------------------------------------|
| S-01   | ADD    | Import constants.js at top                          |
| S-02   | MODIFY | GET /api/tasks: dynamic WHERE + ORDER BY builder    |
| S-03   | MODIFY | POST /api/tasks: accept priority, due_date          |
| S-04   | ADD    | GET /api/tasks/stats (before /:id)                  |
| S-05   | ADD    | GET /api/tasks/export (before /:id)                 |
| S-06   | ADD    | PUT /api/tasks/:id full-update endpoint             |
| S-07   | MODIFY | PATCH /api/tasks/:id: add status enum validation    |

### 6.3 Dynamic Query Builder Pattern (S-02)

    app.get('/api/tasks', (req, res) => {
      const { status, priority, search,
              sortBy = 'created_at', sortOrder = 'DESC' } = req.query;
      if (sortBy && !VALID_SORT_BY.includes(sortBy))
        return res.status(400).json({ error: 'Invalid sortBy' });
      const conditions = [], params = [];
      if (status)   { conditions.push('status = ?');   params.push(status); }
      if (priority) { conditions.push('priority = ?'); params.push(priority); }
      if (search)   {
        conditions.push('(title LIKE ? OR description LIKE ?)');
        params.push('%'+search+'%', '%'+search+'%');
      }
      const where = conditions.length ? 'WHERE '+conditions.join(' AND ') : '';
      const sql = 'SELECT * FROM tasks '+where+' ORDER BY '+sortBy+' '+sortOrder.toUpperCase();
      db.all(sql, params, (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
      });
    });

### 6.4 PUT /api/tasks/:id Implementation (S-06)

    app.put('/api/tasks/:id', (req, res) => {
      const { title, description, priority, due_date, status } = req.body;
      if (!title || !title.trim())
        return res.status(400).json({ error: 'Task title is required' });
      if (priority && !VALID_PRIORITIES.includes(priority))
        return res.status(400).json({ error: 'Invalid priority' });
      if (status && !VALID_STATUSES.includes(status))
        return res.status(400).json({ error: 'Invalid status' });
      const sql = 'UPDATE tasks SET title=?, description=?, priority=?, due_date=?, '
                + 'status=COALESCE(?,status), updated_at=CURRENT_TIMESTAMP WHERE id=?';
      const params = [title.trim(), description||'', priority||'medium',
                      due_date||null, status||null, req.params.id];
      db.run(sql, params, function(err) {
        if (err) return res.status(500).json({ error: err.message });
        if (this.changes === 0) return res.status(404).json({ error: 'Task not found' });
        db.get('SELECT * FROM tasks WHERE id=?', [req.params.id], (err, row) => {
          if (err) return res.status(500).json({ error: err.message });
          res.json(row);
        });
      });
    });

---

## 7. Epic 1 - Task Enrichment (KAN-114)

Stories: KAN-117 Priority, KAN-118 Due Dates, KAN-119 Edit Task

### Sub-task Checklist

| Sub-task                | Jira    | File         | Notes                                   |
|-------------------------|---------|--------------|-----------------------------------------|
| T1.1 DB migration       | KAN-126 | db.js        | PRAGMA migration guard (see section 4.2)|
| T1.2 PUT endpoint       | KAN-130 | server.js    | PUT /api/tasks/:id (see section 6.4)    |
| T1.3 Validation consts  | KAN-128 | constants.js | VALID_PRIORITIES (see section 4.3)      |
| T1.4 GET update cols    | KAN-127 | server.js    | SELECT returns all 8 columns            |
| T1.5 Priority + date UI | KAN-129 | index.html   | Select + date input in Add Task form    |
| T1.6 Inline edit mode   | KAN-132 | index.html   | Edit/Save/Cancel per task row           |
| T1.7 Due date color     | KAN-133 | index.html   | Red=overdue, orange=today, grey=future  |
| T1.8 Integration tests  | KAN-131 | tests/       | PUT tests: happy path + validation      |

### Frontend - Add Task Form HTML

    <form id="task-form">
      <input type="text" id="task-title" placeholder="Task title (required)" required />
      <textarea id="task-description" placeholder="Description (optional)"></textarea>
      <select id="task-priority">
        <option value="low">Low</option>
        <option value="medium" selected>Medium</option>
        <option value="high">High</option>
        <option value="critical">Critical</option>
      </select>
      <input type="date" id="task-due-date" />
      <button type="submit">Add Task</button>
    </form>

### Frontend - Due Date Color Coding JS

    function formatDueDate(due_date) {
      if (!due_date) return '';
      const today = new Date().toISOString().split('T')[0];
      if (due_date < today)   return '<span style="color:red">Overdue: '+due_date+'</span>';
      if (due_date === today) return '<span style="color:orange">Due Today</span>';
      return '<span style="color:grey">Due: '+due_date+'</span>';
    }

---

## 8. Epic 2 - Search Filtering and Sorting (KAN-115)

Stories: KAN-121 Search, KAN-122 Filters, KAN-120 Sort

### Sub-task Checklist

| Sub-task                | Jira    | File       | Notes                                   |
|-------------------------|---------|------------|-----------------------------------------|
| T2.1 API query params   | KAN-135 | server.js  | GET /api/tasks query params (sec 5.1)   |
| T2.2 SQL builder        | KAN-137 | server.js  | Parameterized dynamic SQL (sec 6.3)     |
| T2.3 Search input       | KAN-134 | index.html | Debounced 300ms search input            |
| T2.4 Filter chips       | KAN-136 | index.html | Status chips + priority dropdown        |
| T2.5 Sort dropdown      | KAN-138 | index.html | Sort by date/priority/updated           |
| T2.6 Empty state UI     | KAN-139 | index.html | No results message + clear button       |
| T2.7 localStorage       | KAN-141 | index.html | Persist filters across page refreshes   |
| T2.8 QA tests           | KAN-140 | tests/     | API filter/sort tests + E2E search test |

### Frontend - Controls Bar HTML

    <div id="controls-bar">
      <input type="text" id="search-input" placeholder="Search tasks..." />
      <div id="status-filters">
        <button class="filter-chip active" data-status="">All</button>
        <button class="filter-chip" data-status="pending">Pending</button>
        <button class="filter-chip" data-status="in-progress">In Progress</button>
        <button class="filter-chip" data-status="completed">Completed</button>
      </div>
      <select id="priority-filter">
        <option value="">All Priorities</option>
        <option value="critical">Critical</option>
        <option value="high">High</option>
        <option value="medium">Medium</option>
        <option value="low">Low</option>
      </select>
      <select id="sort-select">
        <option value="created_at|DESC">Newest First</option>
        <option value="created_at|ASC">Oldest First</option>
        <option value="priority|DESC">Priority: High to Low</option>
        <option value="due_date|ASC">Due Date: Soonest</option>
        <option value="updated_at|DESC">Recently Updated</option>
      </select>
      <button id="clear-filters">Clear Filters</button>
    </div>

### Frontend - Debounced Fetch + State + localStorage JS

    let debounce;
    const state = { search:'', status:'', priority:'', sortBy:'created_at', sortOrder:'DESC' };

    document.getElementById('search-input').addEventListener('input', (e) => {
      clearTimeout(debounce);
      debounce = setTimeout(() => {
        state.search = e.target.value.trim();
        localStorage.setItem('tm_filters', JSON.stringify(state));
        fetchTasks();
      }, 300);
    });

    function buildQueryString() {
      const p = new URLSearchParams();
      if (state.search)   p.set('search',    state.search);
      if (state.status)   p.set('status',    state.status);
      if (state.priority) p.set('priority',  state.priority);
      p.set('sortBy', state.sortBy);
      p.set('sortOrder', state.sortOrder);
      return p.toString();
    }

    async function fetchTasks() {
      const res = await fetch('/api/tasks?' + buildQueryString());
      const tasks = await res.json();
      renderTasks(tasks);
      fetchStats();
    }

---

## 9. Epic 3 - Analytics and CSV Export (KAN-116)

Stories: KAN-124 Dashboard, KAN-123 CSV Export, KAN-125 Stats API

### Sub-task Checklist

| Sub-task                | Jira    | File       | Notes                                      |
|-------------------------|---------|------------|--------------------------------------------|
| T3.1 Stats endpoint     | KAN-144 | server.js  | GET /api/tasks/stats (see section 5.5)     |
| T3.2 Export endpoint    | KAN-146 | server.js  | GET /api/tasks/export (see section 5.6)    |
| T3.3 Export filters     | KAN-145 | server.js  | Reuse filter builder on export endpoint    |
| T3.4 Stats panel UI     | KAN-143 | index.html | 5 stat cards above task list               |
| T3.5 Auto-refresh stats | KAN-142 | index.html | Call fetchStats after every CUD operation  |
| T3.6 Export button      | KAN-147 | index.html | Button wired to /api/tasks/export          |
| T3.7 Disable export     | KAN-148 | index.html | Disabled when total tasks count = 0        |
| T3.8 QA tests           | KAN-149 | tests/     | CSV RFC 4180 + stats edge cases            |

### Backend - Stats Endpoint (register BEFORE /:id)

    app.get('/api/tasks/stats', (req, res) => {
      const sql = `SELECT COUNT(*) AS total,
        SUM(CASE WHEN status='completed'   THEN 1 ELSE 0 END) AS completed,
        SUM(CASE WHEN status='pending'     THEN 1 ELSE 0 END) AS pending,
        SUM(CASE WHEN status='in-progress' THEN 1 ELSE 0 END) AS inProgress,
        SUM(CASE WHEN due_date IS NOT NULL AND due_date < DATE('now')
                 AND status != 'completed' THEN 1 ELSE 0 END) AS overdue,
        SUM(CASE WHEN priority='critical'  THEN 1 ELSE 0 END) AS p_critical,
        SUM(CASE WHEN priority='high'      THEN 1 ELSE 0 END) AS p_high,
        SUM(CASE WHEN priority='medium'    THEN 1 ELSE 0 END) AS p_medium,
        SUM(CASE WHEN priority='low'       THEN 1 ELSE 0 END) AS p_low
        FROM tasks`;
      db.get(sql, [], (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        const total = row.total || 0;
        res.json({
          total,
          completed:  row.completed  || 0,
          pending:    row.pending    || 0,
          inProgress: row.inProgress || 0,
          overdue:    row.overdue    || 0,
          completionRate: total > 0 ? Math.round((row.completed/total)*100) : 0,
          byPriority: {
            critical: row.p_critical || 0,
            high: row.p_high || 0,
            medium: row.p_medium || 0,
            low: row.p_low || 0
          }
        });
      });
    });

### Frontend - Stats Panel HTML

    <div id="stats-panel">
      <div class="stat-card" id="stat-total">
        <span class="stat-value">0</span><span class="stat-label">Total</span>
      </div>
      <div class="stat-card" id="stat-pending">
        <span class="stat-value">0</span><span class="stat-label">Pending</span>
      </div>
      <div class="stat-card" id="stat-completed">
        <span class="stat-value">0</span><span class="stat-label">Completed</span>
      </div>
      <div class="stat-card stat-danger" id="stat-overdue">
        <span class="stat-value">0</span><span class="stat-label">Overdue</span>
      </div>
      <div class="stat-card stat-success" id="stat-rate">
        <span class="stat-value">0%</span><span class="stat-label">Completion Rate</span>
      </div>
      <button id="export-btn" onclick="exportCSV()" disabled>Export CSV</button>
    </div>

---

## 10. UI Wireframes

### 10.1 Full Page Layout Post-Enhancement

    +============================================================+
    |              TASK MANAGER  v2.0                            |
    +============================================================+
    | [Total:10] [Pending:6] [Completed:4] [Overdue:2] [Rate:40%]|
    |                                        [Export CSV]        |
    +============================================================+
    | [Search tasks...                      ]                    |
    | [All][Pending][In Progress][Completed] [Priority] [Sort]   |
    +============================================================+
    | +-- Add Task ----------------------------------------+    |
    | |  Title *: [__________________________________]      |    |
    | |  Desc:    [__________________________________]      |    |
    | |  Priority:[Medium]  Due Date:[__________]           |    |
    | |                            [+ Add Task]             |    |
    | +-----------------------------------------------------+    |
    +============================================================+
    | +-- Task List ---------------------------------------+     |
    | | [CRITICAL] Fix login bug        Due: Jul 20 (red)  |     |
    | | Overdue - In Progress  [Edit][Done][Delete]        |     |
    | |--------------------------------------------------- |     |
    | | [HIGH]  Write unit tests        Due: Aug 1 (orange)|     |
    | | Due Today - Pending    [Edit][Done][Delete]        |     |
    | |--------------------------------------------------- |     |
    | | [MEDIUM] Update README          No due date        |     |
    | | Completed              [Edit][Undo][Delete]        |     |
    | +-----------------------------------------------------+    |
    +============================================================+

### 10.2 Inline Edit Mode

    +-- Editing Task #3 -----------------------------------------+
    | Title:    [Fix critical login bug_______________________]  |
    | Desc:     [Affects SSO and password reset_______________]  |
    | Priority: [Critical]       Due: [2025-07-20____________]  |
    | Status:   [In Progress]                                    |
    |                            [Save Changes]  [Cancel]        |
    +------------------------------------------------------------+

### 10.3 Empty Search State

    +------------------------------------------------------------+
    |                                                            |
    |            No tasks match your search query.               |
    |                                                            |
    |                 [ Clear Search and Filters ]               |
    |                                                            |
    +------------------------------------------------------------+

---

## 11. Implementation Sequence and Sprint Plan

### Recommended Execution Order

    Phase 1 - Foundation (Sprint 1 Week 1)
      1. Create constants.js                    [KAN-128]
      2. Apply db.js migration guard            [KAN-126]
      3. Update GET /api/tasks new cols         [KAN-127]
      4. Update POST /api/tasks new fields      [KAN-129 partial]
      5. Add PUT /api/tasks/:id                 [KAN-130]

    Phase 2 - Discovery (Sprint 1 Week 2)
      6. Add query params to GET /api/tasks     [KAN-135]
      7. Add dynamic SQL builder                [KAN-137]
      8. Add status validation to PATCH         [KAN-128 partial]

    Phase 3 - Analytics (Sprint 2 Week 1)
      9.  Add GET /api/tasks/stats              [KAN-144]
      10. Add GET /api/tasks/export             [KAN-146 + KAN-145]

    Phase 4 - Frontend (Sprint 2 Week 2)
      11. Stats panel UI                        [KAN-143 + KAN-142]
      12. Search + Filter + Sort controls       [KAN-134, KAN-136, KAN-138, KAN-139, KAN-141]
      13. Priority + due date in forms          [KAN-129]
      14. Inline edit mode                      [KAN-132]
      15. Due date color-coding                 [KAN-133]
      16. Export CSV button                     [KAN-147 + KAN-148]

    Phase 5 - QA (Continuous)
      17. Integration tests: PUT endpoint       [KAN-131]
      18. API filter/sort tests                 [KAN-140]
      19. CSV RFC 4180 compliance tests         [KAN-149]

### Effort Estimate

| Phase               | Story Points | Calendar Days |
|---------------------|--------------|---------------|
| Phase 1 Foundation  | 8 pts        | 3 days        |
| Phase 2 Discovery   | 8 pts        | 3 days        |
| Phase 3 Analytics   | 5 pts        | 2 days        |
| Phase 4 Frontend    | 10 pts       | 4 days        |
| Phase 5 QA          | 5 pts        | 2 days        |
| Total               | 36 pts       | ~14 days      |

---

## 12. Testing Strategy

### 12.1 Integration Test Files

| Test File                | Tests Covered                                            | Jira    |
|--------------------------|----------------------------------------------------------|---------|
| tests/api.tasks.test.js  | POST with priority+due_date, PUT happy path, PUT 404,    | KAN-131 |
|                          | PUT invalid priority, PATCH invalid status               |         |
| tests/api.filter.test.js | GET status filter, GET priority filter, GET search,      | KAN-140 |
|                          | GET combined filters, GET invalid sortBy                 |         |
| tests/api.stats.test.js  | Stats with no tasks, mixed tasks, completionRate calc    | KAN-149 |
| tests/api.export.test.js | CSV header, row count, comma escaping, empty export      | KAN-149 |

### 12.2 Manual QA Checklist

- [ ] Add task with Critical priority: badge renders in dark red
- [ ] Add task with due date yesterday: Overdue label shows in red
- [ ] Add task with due date today: Due Today label shows in orange
- [ ] Edit task title: updated_at changes, created_at unchanged
- [ ] Search "login": only matching tasks shown, case-insensitive
- [ ] Filter Pending + High: only matching tasks visible
- [ ] Sort by Due Date ASC: earliest date appears first
- [ ] Stats panel increments on task add, decrements on delete
- [ ] Export CSV: file downloads and opens correctly in Excel
- [ ] Export with filter: only filtered rows in CSV
- [ ] Refresh page: filters restored from localStorage
- [ ] Export button disabled when no tasks exist

---

## 13. Risk Register

| ID | Risk                                                    | Likelihood | Impact   | Mitigation                                                 |
|----|---------------------------------------------------------|------------|----------|------------------------------------------------------------|  
| R1 | SQLite ALTER TABLE on existing DB fails silently        | Low        | High     | PRAGMA table_info guard prevents double-ALTER              |
| R2 | Route collision: /stats matched by /:id                 | Medium     | High     | Register /stats and /export routes BEFORE /:id             |
| R3 | SQL injection via search/sortBy params                  | Low        | Critical | All user values parameterized; sortBy whitelist validated   |
| R4 | CSV with embedded newlines breaks row parsing           | Low        | Medium   | RFC 4180 escapeCSV wraps newline values in double-quotes   |
| R5 | localStorage filter state stale after schema change     | Low        | Low      | Version-key localStorage; clear on version mismatch        |
| R6 | completionRate = NaN when total = 0                     | Low        | Medium   | Guard: total > 0 ? Math.round(...) : 0 in stats endpoint   |

---

## Appendix - Jira Story to File Mapping

| Jira Story           | Files Changed                                           |
|----------------------|---------------------------------------------------------|
| KAN-117 Priority     | db.js, constants.js, server.js POST+PUT, index.html     |
| KAN-118 Due Dates    | db.js, server.js POST+PUT, index.html                   |
| KAN-119 Edit Task    | server.js PUT /api/tasks/:id, index.html                |
| KAN-121 Search       | server.js GET /api/tasks, index.html                    |
| KAN-122 Filters      | server.js GET /api/tasks, index.html                    |
| KAN-120 Sort         | server.js GET /api/tasks, index.html                    |
| KAN-124 Dashboard    | server.js GET /api/tasks/stats, index.html              |
| KAN-123 CSV Export   | server.js GET /api/tasks/export, index.html             |
| KAN-125 Stats API    | server.js GET /api/tasks/stats                          |

---

Document generated by Lead Solution Architect - Task Manager SDLC Enhancement Programme.
Review this plan before merging. See PR description for review checklist.
