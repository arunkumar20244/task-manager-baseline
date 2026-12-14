'use strict';
// API integration tests (node:test, no extra dependencies).
const test = require('node:test');
const assert = require('node:assert');
const os = require('os');
const path = require('path');

process.env.DB_PATH = path.join(os.tmpdir(), `task-manager-api-${Date.now()}.db`);
const app = require('../../server');

let server;
let base;
const call = async (method, url, body) => {
  const res = await fetch(base + url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (e) { /* csv / empty */ }
  return { status: res.status, json, text, headers: res.headers };
};

test.before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
  await new Promise((r) => setTimeout(r, 300)); // let db.js migration + seed finish
});
test.after(() => server.close());

test('POST creates task with priority and due_date', async () => {
  const r = await call('POST', '/api/tasks', { title: 'T1', priority: 'high', due_date: '2030-01-01' });
  assert.strictEqual(r.status, 201);
  assert.strictEqual(r.json.priority, 'high');
  assert.ok(r.json.updated_at);
});

test('POST rejects missing title and invalid priority/date', async () => {
  assert.strictEqual((await call('POST', '/api/tasks', {})).status, 400);
  assert.strictEqual((await call('POST', '/api/tasks', { title: 'x', priority: 'urgent' })).status, 400);
  assert.strictEqual((await call('POST', '/api/tasks', { title: 'x', due_date: '2030-02-31' })).status, 400);
});

test('PUT updates, 404s on missing, validates priority', async () => {
  const c = await call('POST', '/api/tasks', { title: 'Edit me' });
  const ok = await call('PUT', `/api/tasks/${c.json.id}`, { title: 'Edited', priority: 'critical', status: 'in-progress' });
  assert.strictEqual(ok.status, 200);
  assert.strictEqual(ok.json.title, 'Edited');
  assert.strictEqual(ok.json.status, 'in-progress');
  assert.strictEqual((await call('PUT', '/api/tasks/999999', { title: 'x' })).status, 404);
  assert.strictEqual((await call('PUT', `/api/tasks/${c.json.id}`, { title: 'x', priority: 'bad' })).status, 400);
});

test('PATCH validates status; ids are validated on PUT/PATCH/DELETE (SEC-02)', async () => {
  const c = await call('POST', '/api/tasks', { title: 'Patch me' });
  assert.strictEqual((await call('PATCH', `/api/tasks/${c.json.id}`, { status: 'nope' })).status, 400);
  assert.strictEqual((await call('PATCH', `/api/tasks/${c.json.id}`, { status: 'completed' })).status, 200);
  for (const bad of ['abc', '0', '-1', '99999999999999999999', '1;']) {
    for (const m of ['PUT', 'PATCH', 'DELETE']) {
      const r = await call(m, `/api/tasks/${encodeURIComponent(bad)}`, { title: 'x', status: 'pending' });
      assert.strictEqual(r.status, 400, `${m} ${bad}`);
    }
  }
});

test('GET filters, search, sort and rejects invalid params', async () => {
  await call('POST', '/api/tasks', { title: 'Findable zebra', priority: 'low' });
  const s = await call('GET', '/api/tasks?search=zebra');
  assert.strictEqual(s.json.length, 1);
  const p = await call('GET', '/api/tasks?priority=low&status=pending');
  assert.ok(p.json.every((t) => t.priority === 'low' && t.status === 'pending'));
  assert.strictEqual((await call('GET', '/api/tasks?sortBy=id;DROP')).status, 400);
  assert.strictEqual((await call('GET', '/api/tasks?sortBy=constructor')).status, 400);
  assert.strictEqual((await call('GET', '/api/tasks?sortOrder=SIDEWAYS')).status, 400);
  const sorted = await call('GET', '/api/tasks?sortBy=priority&sortOrder=DESC');
  const rank = { critical: 4, high: 3, medium: 2, low: 1 };
  const ranks = sorted.json.map((t) => rank[t.priority]);
  assert.deepStrictEqual(ranks, [...ranks].sort((a, b) => b - a));
});

test('GET /api/tasks paginates with limit/offset', async () => {
  const all = await call('GET', '/api/tasks');
  const one = await call('GET', '/api/tasks?limit=1&offset=1');
  assert.strictEqual(one.json.length, 1);
  assert.strictEqual(one.json[0].id, all.json[1].id);
});

test('GET /api/tasks/stats returns consistent counts', async () => {
  const r = await call('GET', '/api/tasks/stats');
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.json.total, r.json.completed + r.json.pending + r.json.inProgress);
  assert.ok(r.json.completionRate >= 0 && r.json.completionRate <= 100);
});

test('GET /api/tasks/export is RFC 4180 CSV and honours filters', async () => {
  await call('POST', '/api/tasks', { title: 'Comma, "quote"\nnewline', priority: 'critical' });
  const r = await call('GET', '/api/tasks/export?priority=critical');
  assert.strictEqual(r.status, 200);
  assert.match(r.headers.get('content-type'), /text\/csv/);
  assert.match(r.headers.get('content-disposition'), /attachment; filename="tasks_export_\d{4}-\d{2}-\d{2}\.csv"/);
  assert.ok(r.text.startsWith('ID,Title,Description,Status,Priority,Due Date,Created At,Updated At\r\n'));
  assert.ok(r.text.includes('"Comma, ""quote""\nnewline"'));
});

test('responses carry security headers', async () => {
  const r = await call('GET', '/api/health');
  assert.strictEqual(r.headers.get('x-content-type-options'), 'nosniff');
  assert.strictEqual(r.headers.get('x-frame-options'), 'DENY');
});

test('DELETE removes task, then 404s', async () => {
  const c = await call('POST', '/api/tasks', { title: 'Delete me' });
  assert.strictEqual((await call('DELETE', `/api/tasks/${c.json.id}`)).status, 204);
  assert.strictEqual((await call('DELETE', `/api/tasks/${c.json.id}`)).status, 404);
});
