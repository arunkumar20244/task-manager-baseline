# Task Manager - SDLC Enhancement Implementation Plan

> **Branch:** `feature/sdlc-enhancements`
> **Jira Epics:** KAN-73 / KAN-74 / KAN-75
> **Status:** Draft - Awaiting Human Review
> **Last Updated:** 2026-12-11

---

## Table of Contents

1. Executive Summary
2. Current State Baseline
3. Architecture Overview
4. Database Schema Changes
5. API Contract Changes
6. Files to Add / Modify
7. Epic 1 - Due Dates & Priority (KAN-73)
8. Epic 2 - Filtering & Search (KAN-75)
9. Epic 3 - Export & Analytics (KAN-74)
10. Sprint Delivery Plan
11. Testing Strategy
12. Definition of Done

---

## 1. Executive Summary

This implementation plan describes all file-level changes, DB schema migrations, and REST API contracts required to deliver three functional enhancements to the task-manager-baseline application.

| Epic | Jira Key | Summary | Sprint |
|------|----------|--------|--------|
| Due Dates & Priority Management | KAN-73 | Add priority + due_date fields; sort, overdue badge | Sprint 1 |
| Task Filtering & Search | KAN-75 | Keyword search, status/priority filters, count summary | Sprint 2 |
| Export & Analytics Dashboard | KAN-74 | CSV/JSON export endpoint, /api/tasks/stats widget | Sprint 3 |

Tech Stack (unchanged): Node.js / Express 4.x / SQLite3 / Vanilla HTML/CSS/JS
New dependencies: None required (CSV serialization done natively)

---

## 2. Current State Baseline

### Existing File Inventory

```
task-manager-baseline/
... db.js                # SQLite init + seed data
... server.js           # Express app + 4 API {routes
... public/
... index.html          # Single-page UI (vanilla JS)
... package.json        # express ^4.19.2, sqlite3 ^5.1.7
```

### Existing Database Schema

```sql
CREATE TABLE IF NOT EXISTS tasks (
  id          INTEGER  PRIMARY KEY AUTOINCREMENT,
  title       TEXT     NOT NULL,
  description TEXT,
  status      TEXT     DEFAULT 'pending',
  created_at  DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

### Existing API Surface

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/health | Health check |
| GET | /api/tasks | Fetch all tasks (no filters) |
| POST | /api/tasks | Create task (title, description only) |
| PATCH  | /api/tasks/:id | Update status only |
| DELETE | /api/tasks/:id | Delete task |

---

## 3. Architecture Overview

```
Browser (Vanilla JS): Task Form + Priority | Filter/Search Bar | Analytics Widget
                                | fetch()
Express.js (server.js): POST/GET/PATCH /api/tasks | GET /api/tasks/export | GET /api/tasks/stats
                                | sqlite3
SQLite (tasks.db): id, title, description, status, priority, due_date, created_at
```

---

## 4. Database Schema Changes

### 4.1 Target Schema (Post-Migration)

```sql
CREATE TABLE IF NOT EXISTS tasks (
  id          INTEGER  PRIMARY KEY AUTOINCREMENT,
  title       TEXT     NOT NULL,
  description TEXT,
  status      TEXT     DEFAULT 'pending' CHECK(status IN ('pending','completed')),
  priority    TEXT     DEFAULT 'Medium' CHECK(priority IN ('Low','Medium','High','Critical')),
  due_date    DATE     NULL,
  created_at  DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

### 4.2 Migration Strategy

Migrations MUST be idempotent (restarts must not crash). SQLite has no
`ADD COLUMN IF NOT EXISTS`, so check `PRAGMA table_info(tasks)` first and only
`ALTER TABLE` when the column is absent. Because these callbacks are async,
the steps are chained: columns first, then indexes. Errors are logged, not thrown.
Note: SQLite cannot add a CHECK constraint via ALTER, so on upgraded databases
priority/status validation is enforced in the API layer.

```js
function addColumnIfMissing(column, ddl, cb) {
  db.all('PRAGMA table_info(tasks)', (err, cols) => {
    if (err) return cb(err);
    if (cols.some(c => c.name === column)) return cb();
    db.run(`ALTER TABLE tasks ADD COLUMN ${ddl}`, cb);
  });
}
addColumnIfMissing('priority', "priority TEXT DEFAULT 'Medium'", () =>
  addColumnIfMissing('due_date', 'due_date DATE', () => {
    db.run('CREATE INDEX IF NOT EXISTS idx_tasks_status   ON tasks(status)');
    db.run('CREATE INDEX IF NOT EXISTS idx_tasks_priority ON tasks(priority)');
    db.run('CREATE INDEX IF NOT EXISTS idx_tasks_due_date ON tasks(due_date)');
  }));
```

---

## 5. API Contract Changes

### 5.1 GET /api/tasks - Enhanced

New query parameters:

- search: string - Case-insensitive LIKE on title OR description
- status: string - pending or completed
- priority: string - Low, Medium, High, Critical
- sort: string - priority, due_date, created_at
- order: string - asc or desc (default: desc)

Security: `sort` and `order` are interpolated into ORDER BY and cannot be bound
as parameters, so they MUST be checked against a fixed allowlist (map each
allowed `sort` key to a hard-coded SQL expression; `order` is asc|desc only).
Anything else returns 400 - never concatenate raw query values. `search`,
`status` and `priority` use bound parameters; LIKE wildcards (% _ \) in search
are escaped. Invalid status/priority filter values return 400.

Example: GET /api/tasks?search=project&status=pending&sort=due_date&order=asc

Response 200:
[{"id":1,"title":"Task Name","status":"pending","priority":"High","due_date":"2026-12-20","created_at":"2026-12-11T10:00:00.000Z"}]

### 5.2 POST /api/tasks - Enhanced

Request Body:
{"title":"Task","description":"Desc","priority":"High","due_date":"2026-12-25"}

Validations:
- title: required, non-empty string
- priority: optional; Low | Medium | High | Critical; defaults to Medium
- due_date: optional; YYYY-MM-DD format and a real calendar date; must NOT be in the past (compared to the server's local date). null/empty = no due date

Error 400: {"error": "Invalid priority value"}
Error 400: {"error": "Due date cannot be in the past"}
Error 400: {"error": "Invalid due date format (expected YYYY-MM-DD)"}
Success: 201 with the created task row.

### 5.3 PATCH /api/tasks/:id - Enhanced

Request Body: {"status":"completed","priority":"Critical","due_date":"2026-12-30"}

Semantics (partial update, KAN-88):
- Patchable fields: status (pending|completed), priority (Low|Medium|High|Critical), due_date (YYYY-MM-DD, not in the past, or null to clear). Only the fields present are updated.
- 200: the full updated task row.
- 400: invalid status / priority / due_date (same messages as POST), or a body with no patchable fields ({"error": "No valid fields to update"}).
- 404: {"error": "Task not found"}

### 5.3a DELETE /api/tasks/:id - Existing (documented)

- 204 No Content on success; 404 {"error": "Task not found"} if the id does not exist.
- Authentication/authorization: the application has no auth layer and is a single-user app; this is an explicit out-of-scope item. Do not expose the service publicly without adding one.

### 5.4 GET /api/tasks/export - NEW

Query Params: format (csv|json), status, search
CSV response: Content-Type: text/csv, Content-Disposition: attachment; filename="tasks.csv"
JSON response: array of all task objects

Route ordering: `/api/tasks/export` and `/api/tasks/stats` MUST be registered
before any `/api/tasks/:id` route, otherwise Express treats "export"/"stats" as
an id (KAN-102, KAN-108). Invalid `format`, `status` or `priority` returns 400.

CSV escaping (KAN-105): columns are id,title,description,status,priority,due_date,created_at.
Cells containing a comma, double quote or newline are wrapped in double quotes
with embedded quotes doubled. To prevent spreadsheet formula injection, any cell
starting with `=`, `+`, `-`, `@`, tab or CR is prefixed with a single quote.
JSON export is served as application/json (not HTML), so no escaping is needed
server-side; the UI must always render values with escapeHtml / textContent.

### 5.5 GET /api/tasks/stats - NEW

Response: {"total":10,"completed":6,"pending":3,"overdue":1,"completion_rate":60}

Overdue definition: status = 'pending' AND due_date IS NOT NULL AND due_date < DATE('now')

---

## 6. Files to Add / Modify

| File | Action | Epic(s) | Changes |
|------|--------|---------|--------|
| db.js | MODIFY | KAN-73 | Add priority + due_date columns via ALTER TABLE; add 3 performance indexes |
| server.js | MODIFY | KAN-73, KAN-74, KAN-75 | Update 3 existing routes + add 2 new routes (/export, /stats) |
| public/index.html | MODIFY | KAN-73, KAN-74, KAN-75 | Add form fields, filter controls, analytics widget |
| public/styles.css | ADD | All | Priority badge, overdue, analytics CSS |
| public/app.js | ADD | All | Filter state mgmt, debounce, overdue detection |
| README.md | MODIFY | All | Update feature list, API docs |
| IMPLEMENTATION_PLAN.md | ADD | All | This document |

---

## 7. Epic 1 - Due Dates & Priority (KAN-73)

### Jira Story -> File Mapping

| Story | Key | Files | Description |
|-------|-----|-------|-------------|
| Set Priority on a Task | KAN-76 | db.js, server.js, index.html, app.js, styles.css | Priority field end-to-end |
| Assign a Due Date | KAN-77 | db.js, server.js, index.html, app.js, styles.css | Due date field + overdue logic |
| Sort by Priority/Due Date | KAN-78 | server.js, index.html, app.js | Sort query param + UI dropdown |

### Implementation Order (Sprint 1)

1. KAN-85 - db.js: Add priority column + migration
2. KAN-89 - db.js: Add due_date column + migration + indexes
3. KAN-86 - server.js: Update POST validation for priority/due_date
4. KAN-88 - server.js: Update PATCH for priority/due_date
5. KAN-87 - server.js: Add sort query params to GET
6. KAN-91 - index.html: Add priority dropdown + due_date input
7. KAN-92 - app.js + styles.css: Priority badge rendering
8. KAN-94 - app.js + styles.css: Overdue detection + highlight
9. KAN-93 - index.html + app.js: Sort By dropdown
10. KAN-90 - tests/: Unit + E2E tests

---

## 8. Epic 2 - Filtering & Search (KAN-75)

### Jira Story -> File Mapping

| Story | Key | Files | Description |
|-------|-----|-------|-------------|
| Search by Keyword | KAN-79 | server.js, index.html, app.js | LIKE search + debounced input |
| Filter by Status | KAN-83 | server.js, index.html, app.js | Status tab-bar filter |
| Filter by Priority | KAN-84 | server.js, index.html, app.js | Priority dropdown filter |

### Implementation Order (Sprint 2)

1. KAN-95 - server.js: Add search, status, priority query params
2. KAN-96 - server.js: Parameterized queries (SQL injection prevention)
3. KAN-97 - index.html + app.js: Search bar with 300ms debounce
4. KAN-98 - index.html + app.js: Status tab-bar
5. KAN-100 - index.html + app.js: Priority filter dropdown
6. KAN-99 - app.js: Combined filter state manager
7. KAN-104 - app.js: Task count summary
8. KAN-103 - app.js: Empty-state message + clear-filters button
9. KAN-101 - tests/: E2E filter tests

---

## 9. Epic 3 - Export & Analytics (KAN-74)

### Jira Story -> File Mapping

| Story | Key | Files | Description |
|-------|-----|-------|-------------|
| Export to CSV | KAN-81 | server.js, index.html, app.js | Native CSV serialization |
| Analytics Summary | KAN-80 | server.js, index.html, app.js, styles.css | Stats endpoint + widget |
| Export to JSON | KAN-82 | server.js | JSON format branch of export endpoint |

### Implementation Order (Sprint 3)

1. KAN-108 - server.js: GET /api/tasks/stats endpoint
2. KAN-106 - server.js: Overdue SQL aggregation query
3. KAN-102 - server.js: GET /api/tasks/export endpoint skeleton
4. KAN-105 - server.js: CSV serialization with header escaping
5. KAN-107 - index.html + app.js + styles.css: Analytics widget (4 stat cards)
6. KAN-111 - styles.css + index.html: Progress bar component
7. KAN-110 - app.js: Auto-refresh stats after every CRUD
8. KAN-112 - index.html + app.js: Export CSV/JSON buttons
9. KAN-109 - app.js: Filter-aware export
10. KAN-113 - tests/: API + E2E tests

---

## 10. Sprint Delivery Plan

Sprint 1 (Week 1-2): Epic 1 - Due Dates & Priority
  Focus: DB migration, backend validation, frontend form + badges
  Exit Criteria: All KAN-85 to KAN-94 sub-tasks Done; overdue badge visible

Sprint 2 (Week 3-4): Epic 2 - Filtering & Search
  Depends on: Sprint 1 (priority column must exist for filter)
  Focus: search/filter query params, UI controls, combined state
  Exit Criteria: All KAN-95 to KAN-104 sub-tasks Done; combined filter works

Sprint 3 (Week 5-6): Epic 3 - Export & Analytics
  Depends on: Sprint 1 (due_date needed for overdue stats)
  Focus: /stats endpoint, /export endpoint, analytics widget
  Exit Criteria: All KAN-102 to KAN-113 sub-tasks Done; CSV downloads correctly

---

## 11. Testing Strategy

Unit Tests (tests/unit/):

- priority.validation.test.js - Valid/invalid priority values, default fallback
- due_date.validation.test.js - Past date rejection, format validation
- csv.serialization.test.js - Comma escaping, quote handling, empty data
- stats.query.test.js - Overdue count SQL accuracy

E2E Tests (tests/e2e/) - Playwright:

- epic1.priority.spec.js - Add task with priority, overdue badge, sort
- epic2.search.spec.js - Keyword search, status filter, combined filter, empty state
- epic3.export.spec.js - CSV download, JSON response structure, analytics widget update

API Contract Tests (tests/api/):

- tasks.api.test.js - POST with new fields, GET with query params
- export.api.test.js - /export CSV headers, /export JSON body
- stats.api.test.js - /stats totals accuracy after CRUD operations

---

## 12. Definition of Done

A story is Done when ALL of the following are true:

- [ ] Code changes committed to feature/sdlc-enhancements branch
- [ ] DB migration runs idempotently (no crash on restart)
- [ ] All unit tests pass
- [ ] All E2E tests pass
- [ ] No new ESLint errors
- [ ] API responses match the contracts defined in Section 5
- [ ] sort/order validated against an allowlist; all other inputs use bound parameters
- [ ] CSV export escapes quotes/commas/newlines and neutralizes formula-injection prefixes
- [ ] PR reviewed and approved by at least 1 team member
- [ ] Jira sub-task moved to Done
- [ ] Confluence implementation plan updated if scope changes

---

*Generated by CodeMie Lead Solution Architect Agent*
Repository: arunkumar20244/task-manager-baseline
Jira Project: KAN | Confluence Space: MFS
