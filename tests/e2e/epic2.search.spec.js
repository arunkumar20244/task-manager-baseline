import { test, expect } from '@playwright/test';

test.use({
  baseURL: process.env.BASE_URL || `http://localhost:${process.env.E2E_PORT || '3100'}`,
});

test.describe('[KAN-75] Task Filtering, Search & Status Views', () => {

  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  // ---------------------------------
  // SC-07: Keyword search
  // ---------------------------------
  test('[SC-07] Keyword search returns matching tasks', async ({ page, request }) => {
    await request.post('/api/tasks', { data: { title: 'UniqueKeywordTask' } });
    await page.reload();
    await page.fill('#search-input', 'UniqueKeyword');
    await page.waitForTimeout(400);
    await expect(page.locator('.task')).toHaveCount(1);
    await expect(page.locator('.task').first()).toContainText('UniqueKeywordTask');
  });

  // ---------------------------------
  // SC-08: No results empty state
  // ---------------------------------
  test('[SC-08] No search results shows empty state message', async ({ page }) => {
    await page.fill('#search-input', 'zxqzxqzxqnomatch');
    await page.waitForTimeout(400);
    await expect(page.locator('.empty')).toBeVisible();
    await expect(page.locator('.empty')).toContainText('No tasks match');
  });

  // ---------------------------------
  // SC-09: Pending status filter
  // ---------------------------------
  test('[SC-09] Pending filter shows only pending tasks', async ({ page, request }) => {
    await request.post('/api/tasks', { data: { title: 'Pending Task A', priority: 'medium' } });
    await page.reload();
    await page.locator('.filter-chip[data-status="pending"]').click();
    await page.waitForTimeout(400);
    const tasks = page.locator('.task');
    const count = await tasks.count();
    for (let i = 0; i < count; i++) {
      await expect(tasks.nth(i)).not.toHaveClass(/completed/);
    }
  });

  // ---------------------------------
  // SC-10: Completed status filter
  // ---------------------------------
  test('[SC-10] Completed filter shows only completed tasks', async ({ page, request }) => {
    const res = await request.post('/api/tasks', { data: { title: 'Completed Task A' } });
    const json = await res.json();
    await request.patch(`/api/tasks/${json.id}`, { data: { status: 'completed' } });
    await page.reload();
    await page.locator('.filter-chip[data-status="completed"]').click();
    await page.waitForTimeout(400);
    const tasks = page.locator('.task');
    const count = await tasks.count();
    expect(count).toBeGreaterThan(0);
    for (let i = 0; i < count; i++) {
      await expect(tasks.nth(i)).toHaveClass(/completed/);
    }
  });

  // ---------------------------------
  // SC-11: Priority filter
  // ---------------------------------
  test('[SC-11] Priority filter shows only matching priority tasks', async ({ page, request }) => {
    await request.post('/api/tasks', { data: { title: 'Critical Task', priority: 'critical' } });
    await page.reload();
    await page.selectOption('#priority-filter', 'critical');
    await page.waitForTimeout(400);
    const tasks = page.locator('.task');
    const count = await tasks.count();
    expect(count).toBeGreaterThan(0);
    for (let i = 0; i < count; i++) {
      await expect(tasks.nth(i).locator('.badge-critical')).toBeVisible();
    }
  });

  // ---------------------------------
  // SC-12: Combined search + status
  // ---------------------------------
  test('[SC-12] Combined search and status filter refines results', async ({ page, request }) => {
    await request.post('/api/tasks', { data: { title: 'CombinedFilterTask' } });
    await page.reload();
    await page.fill('#search-input', 'CombinedFilter');
    await page.locator('.filter-chip[data-status="pending"]').click();
    await page.waitForTimeout(400);
    await expect(page.locator('.task')).toHaveCount(1);
    await expect(page.locator('.task').first()).toContainText('CombinedFilterTask');
  });

  // ---------------------------------
  // SC-13: Clear Filters
  // ---------------------------------
  test('[SC-13a] Clear Filters restores full task list', async ({ page }) => {
    await page.fill('#search-input', 'abc');
    await page.waitForTimeout(400);
    const filteredCount = await page.locator('.task').count();
    await page.click('#clear-filters');
    await page.waitForTimeout(400);
    const allCount = await page.locator('.task').count();
    expect(allCount).toBeGreaterThanOrEqual(filteredCount);
  });

  // ---------------------------------
  // SC-13b: Invalid status param
  // ---------------------------------
  test('[SC-13b] GET with invalid status param returns 400', async ({ request }) => {
    const res = await request.get('/api/tasks?status=invalid');
    expect(res.status()).toBe(400);
    const json = await res.json();
    expect(json.error).toMatch(/Invalid status/i);
  });

});
