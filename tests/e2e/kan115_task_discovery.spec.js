// =============================================================
// Playwright E2E Tests: KAN -115 - Task Discovery
// Covers: KAN-120 (Sort), KAN-121 (Search), KAN-122 (Filter)
// Run: npx playwright test tests/e2e/kan115_task_discovery.spec.js
// =============================================================

const { test, expect, request } = require('@playwright/test');

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';
const API_URL  = `${BASE_URL}/api`;

async function seedTasks(ctx, tasks) {
  for (const t of tasks) {
    const res = await ctx.post(`${API_URL}/tasks`, { data: t });
    expect(res.status()).toBe(201);
  }
}

test.beforeEach(async () => {
  const ctx = await request.newContext();
  await seedTasks(ctx, [
    { title: 'Fix login bug',            status: 'pending',     priority: 'high',     due_date: '2025-07-01' },
    { title: 'Fix payment bug',          status: 'pending',     priority: 'critical', due_date: '2025-08-15' },
    { title: 'Write unit tests',         status: 'in-progress', priority: 'medium',   due_date: '2025-09-10' },
    { title: 'Update README',            status: 'completed',   priority: 'low' },
    { title: 'Review pull requests',     status: 'pending',     priority: 'high',     due_date: '2025-07-20' },
  ]);
  await ctx.dispose();
});

// ---------------------------------------------------------------------------
// KAN-121 - Search Tasks by Keyword
// ---------------------------------------------------------------------------
test.describe('KAN-121 - Search Tasks by Keyword', () => {

  test('SC1 - Real-time search filters matching tasks', async ({ page }) => {
    await page.goto(BASE_URL);
    await page.fill('#search-input', 'login');
    await page.waitForTimeout(400); // wait for 300ms debounce
    const visibleTasks = page.locator('.task-item:visible');
    await expect(visibleTasks).toHaveCount(1);
    await expect(visibleTasks.first()).toContainText('Fix login bug');
  });

  test('SC2 - Search is case-insensitive', async ({ page }) => {
    await page.goto(BASE_URL);
    await page.fill('#search-input', 'LOGIN');
    await page.waitForTimeout(400);
    const visibleTasks = page.locator('.task-item:visible');
    await expect(visibleTasks).toHaveCount(1);
    await expect(visibleTasks.first()).toContainText('Fix login bug');
  });

  test('SC3 - No-results state for unmatched search', async ({ page }) => {
    await page.goto(BASE_URL);
    await page.fill('#search-input', 'xyzzzzzzz');
    await page.waitForTimeout(400);
    const emptyMsg = page.locator('#empty-state, .no-results');
    await expect(emptyMsg).toBeVisible();
    await expect(emptyMsg).toContainText(/no tasks match/yi);
  });

  test('SC4 - Clearing search restores full task list', async ({ page }) => {
    await page.goto(BASE_URL);
    await page.fill('#search-input', 'login');
    await page.waitForTimeout(400);
    await page.fill('#search-input', '');
    await page.waitForTimeout(400);
    const visibleTasks = page.locator('.task-item:visible');
    await expect(visibleTasks).toHaveCount(5);
  });
});

// ---------------------------------------------------------------------------
// KAN -122 - Filter Tasks by Status and Priority
// ---------------------------------------------------------------------------
test.describe('KAN -122 - Filter Tasks by Status and Priority', () => {

  test('SC1 - Filter by Pending status only', async ({ page }) => {
    await page.goto(BASE_URL);
    await page.click('.filter-chip[data-status="pending"]');
    await page.waitForTimeout(200);
    const visibleTasks = page.locator('.task-item:visible');
    await expect(visibleTasks).toHaveCount(3);
    await expect(page.locator('.filter-chip[data-status="pending"]')).toHaveClass(/active/);
  });

  test('SC2 - Filter by Completed status only', async ({ page }) => {
    await page.goto(BASE_URL);
    await page.click('.filter-chip[data-status="completed"]');
    await page.waitForTimeout(200);
    const visibleTasks = page.locator('.task-item:visible');
    await expect(visibleTasks).toHaveCount(1);
    await expect(visibleTasks.first()).toContainText('Update README');
  });

  test('SC3 - Filter by High priority', async ({ page }) => {
    await page.goto(BASE_URL);
    await page.selectOption('#priority-filter', 'high');
    await page.waitForTimeout(200);
    const visibleTasks = page.locator('.task-item:visible');
    await expect(visibleTasks).toHaveCount(2);
  });

  test('SC4 - Combined filter Pending + High priority', async ({ page }) => {
    await page.goto(BASE_URL);
    await page.click('.filter-chip[data-status="pending"]');
    await page.selectOption('#priority-filter', 'high');
    await page.waitForTimeout(200);
    const visibleTasks = page.locator('.task-item:visible');
    await expect(visibleTasks).toHaveCount(2);
  });

  test('SC5 - Clearing filters restores full task list', async ({ page }) => {
    await page.goto(BASE_URL);
    await page.click('.filter-chip[data-status="completed"]');
    await page.waitForTimeout(200);
    await page.click('#clear-filters');
    await page.waitForTimeout(200);
    const visibleTasks = page.locator('.task-item:visible');
    await expect(visibleTasks).toHaveCount(5);
  });
});

// ---------------------------------------------------------------------------
// KAN -120 - Sort Tasks by Date or Priority
// ---------------------------------------------------------------------------
test.describe('KAN-120 - Sort Tasks', () => {

  test('SC1 - Sort by due date ascending', async ({ page }) => {
    await page.goto(BASE_URL);
    await page.selectOption('#sort-select', 'due_date|ASC');
    await page.waitForTimeout(300);
    const firstTask = page.locator('.task-item').first();
    await expect(firstTask).toContainText('Fix login bug');
  });

  test('SC2 - Sort by priority (Critical first)', async ({ page }) => {
    await page.goto(BASE_URL);
    await page.selectOption('#sort-select', 'priority|DESC');
    await page.waitForTimeout(300);
    const tasks = page.locator('.task-item');
    await expect(tasks.first()).toContainText('Fix payment bug');
    await expect(tasks.last()).toContainText('Update README');
  });

  test('SC3 - Default sort is newest first', async ({ page }) => {
    await page.goto(BASE_URL);
    const sortValue = await page.locator('#sort-select').inputValue();
    expect(sortValue).toContain('created_at');
  });
});