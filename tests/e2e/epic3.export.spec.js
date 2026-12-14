import { test, expect } from '@playwright/test';

test.use({
  baseURL: process.env.BASE_URL || `http://localhost:${process.env.E2E_PORT || '3100'}`,
});

test.describe('[KAN-74] Task Export (CSV) & Productivity Analytics', () => {

  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  // SC-13: Analytics panel visibility
  test('[SC-13] Analytics panel displays all required stat cards', async ({ page }) => {
    await expect(page.locator('#stat-total')).toBeVisible();
    await expect(page.locator('#stat-pending')).toBeVisible();
    await expect(page.locator('#stat-completed')).toBeVisible();
    await expect(page.locator('#stat-overdue')).toBeVisible();
    await expect(page.locator('#stat-rate')).toBeVisible();
  });

  // SC-14: Stats update after adding a task
  test('[SC-14] Stats update after new task is added', async ({ page }) => {
    const beforeTotal = parseInt(await page.locator('#stat-total .stat-value').textContent());
    await page.fill('#title', 'Stats Update Test Task');
    await page.click('button[type="submit"]');
    await page.waitForTimeout(600);
    const afterTotal = parseInt(await page.locator('#stat-total .stat-value').textContent());
    expect(afterTotal).toBe(beforeTotal + 1);
  });

  // SC-15: Completion rate updates
  test('[SC-15] Completion rate updates after completing a task', async ({ page, request }) => {
    await request.post('/api/tasks', { data: { title: 'Rate Test Task' } });
    await page.reload();
    const beforeRate = await page.locator('#stat-rate .stat-value').textContent();
    await page.locator('.task').first().locator('button', { hasText: 'Done' }).click();
    await page.waitForTimeout(600);
    const afterRate = await page.locator('#stat-rate .stat-value').textContent();
    expect(afterRate).not.toEqual(beforeRate);
  });

  // SC-16: /api/tasks/stats API contract
  test('[SC-16] GET /api/tasks/stats returns required fields', async ({ request }) => {
    const res = await request.get('/api/tasks/stats');
    expect(res.status()).toBe(200);
    const json = await res.json();
    expect(json).toHaveProperty('total');
    expect(json).toHaveProperty('completed');
    expect(json).toHaveProperty('pending');
    expect(json).toHaveProperty('overdue');
    expect(json).toHaveProperty('completionRate');
    expect(json.completionRate).toBeGreaterThanOrEqual(0);
    expect(json.completionRate).toBeLessThanOrEqual(100);
  });

  // SC-17: CSV export headers
  test('[SC-17] GET /api/tasks/export returns text/csv with correct headers', async ({ request }) => {
    const res = await request.get('/api/tasks/export');
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toMatch(/text\/csv/i);
    expect(res.headers()['content-disposition']).toMatch(/attachment/i);
    expect(res.headers()['content-disposition']).toMatch(/\.csv/i);
    const text = await res.text();
    expect(text).toContain('ID');
    expect(text).toContain('Title');
    expect(text).toContain('Status');
    expect(text).toContain('Priority');
  });

  // SC-18: Export respects status filter
  test('[SC-18] Export respects status filter via API', async ({ request }) => {
    const res = await request.get('/api/tasks/export?status=pending');
    expect(res.status()).toBe(200);
    const rows = (await res.text()).split('\r\n').filter(r => r && !r.startsWith('ID'));
    rows.forEach(row => expect(row.toLowerCase()).toContain('pending'));
  });

  // SC-19b: Export button disabled when no tasks
  test('[SC-19b] Export CSV button is disabled when there are no tasks', async ({ page, request }) => {
    const all = await (await request.get('/api/tasks?limit=500')).json();
    for (const t of all) await request.delete(`/api/tasks/${t.id}`);
    await page.reload();
    await expect(page.locator('#export-btn')).toBeDisabled();
  });

  // SC-20: JSON export via GET /api/tasks
  test('[SC-20] /api/tasks serves JSON format for export', async ({ request }) => {
    const res = await request.get('/api/tasks');
    expect(res.status()).toBe(200);
    const data = await res.json();
    expect(Array.isArray(data)).toBe(true);
  });

});
