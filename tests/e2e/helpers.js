const { expect } = require('@playwright/test');

const BASE_URL = process.env.BASE_URL || `http://localhost:${process.env.E2E_PORT || '3100'}`;
const API_URL = `${BASE_URL}/api`;

// YYYY-MM-DD in the browser/server local timezone, offset by `days` from today.
function localDate(days = 0) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

// Delete every task so each test starts from an empty database.
async function clearAll(request) {
  const res = await request.get(`${API_URL}/tasks?limit=500`);
  expect(res.status()).toBe(200);
  for (const t of await res.json()) {
    const del = await request.delete(`${API_URL}/tasks/${t.id}`);
    expect(del.ok()).toBeTruthy();
  }
}

// POST /api/tasks ignores `status`, so apply it with a follow-up PATCH.
async function seedTask(request, { status, ...fields }) {
  const res = await request.post(`${API_URL}/tasks`, { data: { priority: 'medium', ...fields } });
  expect(res.status()).toBe(201);
  const task = await res.json();
  if (status && status !== task.status) {
    const patch = await request.patch(`${API_URL}/tasks/${task.id}`, { data: { status } });
    expect(patch.status()).toBe(200);
    task.status = status;
  }
  return task;
}

module.exports = { BASE_URL, API_URL, localDate, clearAll, seedTask };
