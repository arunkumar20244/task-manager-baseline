# Task Manager -- SDLC Enhancements (KAN-114 / KAN-115 / KAN-116)

> A lightweight full-stack Task Manager built with **Node.js**, **Express**, **SQLite**, and **Vanilla HTML/JS**.

## Table of Contents

1. [Project Overview (Architecture)](#project-overview)
2. [Features](#features)
3. [Prerequisites](#prerequisites)
4. [Local Setup](#local-setup)
5. [Build and Run](#build-and-run)
6. [Test Execution](#test-execution)
7. [Local Deployment Verification](#local-deployment-verification)
8. [API Reference](#api-reference)
9. [Project Structure](#project-structure)
10. [Environment Variables](#environment-variables)

---

## Project Overview

```
[Browser Client]
    |
    | HTTP / REST API
    v
[Express Server - server.js]  :3000
    |
    |-- [Static Files - public/index.html]  (Single-File SPA)
    |-- [API Routes - /api/tasks]
         |
         |-- GET  /api/tasks          (search, filter, sort)
         |-- POST /api/tasks          (create with priority + due_date)
         |-- PUT  /api/tasks/:id      (full update)
         |-- PATCH /api/tasks/:id     (partial update / status toggle)
         |-- DELETE /api/tasks/:id
         |-- GET  /api/tasks/stats    (total, completed, overdue, completionRate, byPriority)
         |-- GET  /api/tasks/export   (RFC-4180 CSV download with filter support)
         |
         v
[SQLite Database - db.js]
         |
         -- tasks table
              | id | title | description | status | priority | due_date | created_at | updated_at |
```

**Key Design Decisions:**

- **Single-file SPA** -- `public/index.html` is the entire frontend (no bundler, no framework)
- **SQLite file DB** -- embedded, zero config, backed by `tasks.db` in project root
- **Parameterized SQL** throughout -- no string concatenation for user data
- **Runtime migration** -- `PRAGMA table_info` guard auto-adds columns on first boot

---

## Features

| Epic    | Story   | Feature                                                           |
|---------|---------|-------------------------------------------------------------------|
| KAN-114 | KAN-117 | Priority levels: critical / high / medium / low                   |
| KAN-114 | KAN-118 | Due dates with overdue (red) / due-today (orange) indicators      |
| KAN-114 | KAN-119 | Inline edit title and description                                 |
| KAN-115 | KAN-121 | Real-time debounced keyword search                                |
| KAN-115 | KAN-122 | Filter by status and priority                                     |
| KAN-115 | KAN-120 | Sort by due date, priority, or created_at                         |
| KAN-116 | KAN-125 | Stats API (total, completed, overdue, completionRate)             |
| KAN-116 | KAN-124 | Workload summary dashboard panel                                  |
| KAN-116 | KAN-123 | CSV export (with filter support + RFC 4180)                       |

---

## Prerequisites

| Tool             | Version  | Notes                                      |
|------------------|----------|--------------------------------------------|
| Node.js          | 18.x or+ | `node --version` to verify                 |
| npm              | 9.x or+  | Bundled with Node                          |
| Git              | any      | For cloning the repo                       |
| Playwright (E2E) | 1.40+    | Test execution only -- install separately  |

---

## Local Setup

```bash
# 1. Clone the repository
git clone https://github.com/arunkumar20244/task-manager-baseline.git
cd task-manager-baseline

# 2. Install dependencies
npm install

# 3. (Optional) Copy environment config
cp .env.example .env
```

---

## Build and Run

This is a zero-build-step project -- no transpilation or bundling required.

```bash
# Start the server (default port: 3000)
node server.js

# OR: use a custom port
PORT=8080 node server.js

# OR: use a custom database path (recommended for testing)
DB_PATH=./test.db node server.js
```

**Expected startup output:**

```
Server running on http://localhost:3000
```

The app will automatically create `tasks.db` and run runtime migrations on first boot.

---

## Test Execution

> **Prerequisite:** The app must be running at `http://localhost:3000` before running E2E tests.

```bash
# Install Playwright + browsers (once)
npm install --save-dev @playwright/test
npx playwright install chromium

# Run all E2E test suites
npx playwright test tests/e2e/ --reporter=html

# Run by epic
npx playwright test tests/e2e/kan114_task_enrichment.spec.js
npx playwright test tests/e2e/kan115_task_discovery.spec.js
npx playwright test tests/e2e/kan116_task_insights.spec.js

# Run a single tag (example: only search tests)
npx playwright test --grep @search

# View HTML report
npx playwright show-report
```

### Test Suite Summary

```
tests/
|-- e2e/
|   |-- kan114_task_enrichment.spec.js   # 12 tests -- Priority, Due Dates, Edit
|   |-- kan115_task_discovery.spec.js    # 12 tests -- Search, Filter, Sort
|   `-- kan116_task_insights.spec.js     #  8 tests -- Stats API, Dashboard, CSV Export
`-- features/
    |-- kan114_task_enrichment.feature   # 12 Gherkin scenarios
    |-- kan115_task_discovery.feature    # 12 Gherkin scenarios
    `-- kan116_task_insights.feature     #  5 Gherkin scenarios
```

Total: **29 E2E tests** | **29 Gherkin scenarios**

| Spec File                              | Epic    | Stories         | Tests  | Status |
|----------------------------------------|---------|-----------------|--------|--------|
| kan114_task_enrichment.spec.js         | KAN-114 | KAN-117/118/119 | 12     | Ready  |
| kan115_task_discovery.spec.js          | KAN-115 | KAN-120/121/122 | 12     | Ready  |
| kan116_task_insights.spec.js           | KAN-116 | KAN-123/124/125 | 8      | Ready  |
| **Total**                              |         | 9 stories       | **29** |        |

---

## Local Deployment Verification

After starting the server, verify all endpoints are reachable:

```bash
# Health check -- main UI
curl -I http://localhost:3000
# Expected: HTTP/1.1 200 OK

# Tasks API
curl http://localhost:3000/api/tasks
# Expected: [] (empty array on fresh install)

# Stats API
curl http://localhost:3000/api/tasks/stats
# Expected: {"total":0,"completed":0,"pending":0,"overdue":0,"completionRate":0}

# Create a sample task
curl -X POST http://localhost:3000/api/tasks \
  -H "Content-Type: application/json" \
  -d '{"title":"Verify deployment","priority":"high","due_date":"2025-08-01"}'
# Expected: 201 Created with task object

# CSV Export
curl -I http://localhost:3000/api/tasks/export
# Expected: Content-Type: text/csv
```

---

## API Reference

| Method | Endpoint              | Description                                                             |
|--------|-----------------------|-------------------------------------------------------------------------|
| GET    | /api/tasks            | List tasks (supports search, status, priority, sortBy, order)           |
| POST   | /api/tasks            | Create a new task                                                       |
| PUT    | /api/tasks/:id        | Full update of a task                                                   |
| PATCH  | /api/tasks/:id        | Partial update (e.g. toggle status)                                     |
| DELETE | /api/tasks/:id        | Delete a task                                                           |
| GET    | /api/tasks/stats      | Get task counts, overdue count, completionRate                          |
| GET    | /api/tasks/export     | Download tasks as RFC-4180 CSV                                          |

---

## Project Structure

```
task-manager-baseline/
|-- server.js          # Express API server (all REST routes)
|-- db.js              # SQLite init + runtime migration
|-- constants.js       # Valid priority and status values
|-- package.json
|-- public/
|   `-- index.html     # Single-file SPA (all UI + JS)
`-- tests/
    |-- e2e/           # Playwright spec files (3 files, 29 tests)
    `-- features/      # Gherkin .feature files (3 files, 29 scenarios)
```

---

## Environment Variables

| Variable | Default      | Description                                                     |
|----------|--------------|-----------------------------------------------------------------|
| PORT     | 3000         | HTTP listening port                                             |
| DB_PATH  | ./tasks.db   | Path to SQLite database file. Set to a temp path in tests       |

---

*Last updated: December 2026 | PR #2 (SDLC Enhancements - KAN-114/115/116)*
