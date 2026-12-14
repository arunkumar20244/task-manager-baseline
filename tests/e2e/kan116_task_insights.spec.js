// =============================================================
// Playwright E2E Tests: KAN-116 - Task Insights
// Covers: KAN-125 (Stats API), KAN-124 (Dashboard), KAN-123 (CSV Export)
// Run: npx playwright test tests/e2e/kan116_task_insights.spec.js
// =============================================================

const { test, expect, request } = require('@playwright/test');
const { BASE_URL, API_URL, localDate, clearAll, seedTask } = require('./helpers');

test.beforeEach(async () => {
  const ctx = await request.newContext();
  await clearAll(ctx);
  await ctx.dispose();
});

async function getStats(api) {
  const res = await api.get(`${API_URL}/tasks/stats`);
  expect(res.status()).toBe(200);
  return res.json();
}

// ---------------------------------------------------------------------------
// KAN-125 - Stats API Endpoint
// ---------------------------------------------------------------------------
test.describe('KAN-125 - Stats API Endpoint', () => {

  test('SC1 - Stats endpoint returns correct JSON structure', async ({ request: api }) => {
    await seedTask(api, { title: 'Task A', status: 'pending',     priority: 'high',     due_date: localDate(-1) });
    await seedTask(api, { title: 'Task B', status: 'completed',   priority: 'medium' });
    await seedTask(api, { title: 'Task C', status: 'in-progress', priority: 'critical', due_date: localDate(1) });
    await seedTask(api, { title: 'Task D', status: 'pending',     priority: 'low',      due_date: localDate(-1) });
    const stats = await getStats(api);
    expect(stats.total).toBe(4);
    expect(stats.completed).toBe(1);
    expect(stats.pending).toBe(2);
    expect(stats.overdue).toBe(2);
    expect(stats.completionRate).toBe(25);
    expect(stats.byPriority).toEqual({ critical: 1, high: 1, medium: 1, low: 1 });
  });

  test('SC2 - Stats returns zeros with no tasks - completionRate is not NaN', async ({ request: api }) => {
    const stats = await getStats(api);
    expect(stats.total).toBe(0);
    expect(stats.completionRate).toBe(0);
    expect(Number.isNaN(stats.completionRate)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// KAN-124 - Workload Summary Dashboard
// ---------------------------------------------------------------------------
test.describe('KAN-124 - Workload Summary Dashboard', () => {

  test('SC1 - Summary panel displays correct counts', async ({ page, request: api }) => {
    await seedTask(api, { title: 'Dash Task 1', status: 'pending' });
    await seedTask(api, { title: 'Dash Task 2', status: 'completed' });
    await page.goto(BASE_URL);
    await expect(page.locator('#stat-total .stat-value')).toHaveText('2');
    await expect(page.locator('#stat-pending .stat-value')).toHaveText('1');
    await expect(page.locator('#stat-completed .stat-value')).toHaveText('1');
    await expect(page.locator('#stat-rate .stat-value')).toHaveText('50%');
  });

  test('SC2 - Stats panel updates after completing a task', async ({ page, request: api }) => {
    await seedTask(api, { title: 'Realtime update test', status: 'pending' });
    await page.goto(BASE_URL);
    await expect(page.locator('#stat-pending .stat-value')).toHaveText('1');
    await page.locator('.task', { hasText: 'Realtime update test' }).getByRole('button', { name: 'Done' }).click();
    await expect(page.locator('#stat-pending .stat-value')).toHaveText('0');
    await expect(page.locator('#stat-completed .stat-value')).toHaveText('1');
  });

  test('SC3 - Export CSV button is enabled when tasks exist', async ({ page, request: api }) => {
    await seedTask(api, { title: 'Exportable task' });
    await page.goto(BASE_URL);
    await expect(page.locator('#export-btn')).toBeEnabled();
  });
});

// ---------------------------------------------------------------------------
// KAN-123 - Export Tasks to CSV
// ---------------------------------------------------------------------------
test.describe('KAN-123 - Export Tasks to CSV', () => {

  test('SC1 - GET /api/tasks/export returns CSV with correct headers', async ({ request: api }) => {
    await seedTask(api, { title: 'CSV Test Task 1', status: 'pending' });
    const res = await api.get(`${API_URL}/tasks/export`);
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toContain('text/csv');
    const body = await res.text();
    for (const col of ['ID', 'Title', 'Status', 'Priority']) expect(body).toContain(col);
    expect(body).toContain('CSV Test Task 1');
  });

  test('SC2 - Export respects status filter query param', async ({ request: api }) => {
    await seedTask(api, { title: 'Pending Export Task 1', status: 'pending' });
    await seedTask(api, { title: 'Completed Export Task 1', status: 'completed' });
    const res = await api.get(`${API_URL}/tasks/export?status=pending`);
    expect(res.status()).toBe(200);
    const body = await res.text();
    expect(body).toContain('Pending Export Task 1');
    expect(body).not.toContain('Completed Export Task 1');
  });

  test('SC3 - CSV is RFC-4180 formatted for titles with commas', async ({ request: api }) => {
    await seedTask(api, { title: 'Fix login, signup page' });
    const res = await api.get(`${API_URL}/tasks/export`);
    expect(res.status()).toBe(200);
    expect(await res.text()).toMatch(/"Fix login, signup page"/);
  });

  test('SC4 - Export button is disabled when no tasks exist', async ({ page }) => {
    // beforeEach leaves the database empty; the button reflects the overall task total.
    await page.goto(BASE_URL);
    await expect(page.locator('#export-btn')).toBeDisabled();
  });
});
