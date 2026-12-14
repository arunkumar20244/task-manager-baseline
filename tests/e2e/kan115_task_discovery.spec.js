// =============================================================
// Playwright E2E Tests: KAN-115 - Task Discovery
// Covers: KAN-121 (Search), KAN-122 (Filter), KAN-120 (Sort)
// Run: npx playwright test tests/e2e/kan115_task_discovery.spec.js
// =============================================================

const { test, expect, request } = require('@playwright/test');
const { BASE_URL, clearAll, seedTask } = require('./helpers');

// Fixed dates are fine here: sorting does not depend on today's date.
const SEED = [
  { title: 'Fix login bug',        status: 'pending',     priority: 'high',     due_date: '2030-07-01' },
  { title: 'Fix payment bug',      status: 'pending',     priority: 'critical', due_date: '2030-08-15' },
  { title: 'Write unit tests',     status: 'in-progress', priority: 'medium',   due_date: '2030-09-10' },
  { title: 'Update README',        status: 'completed',   priority: 'low' },
  { title: 'Review pull requests', status: 'pending',     priority: 'high',     due_date: '2030-07-20' },
];

test.beforeEach(async () => {
  const ctx = await request.newContext();
  await clearAll(ctx);
  for (const t of SEED) await seedTask(ctx, t);
  await ctx.dispose();
});

const tasks = (page) => page.locator('.task');

// ---------------------------------------------------------------------------
// KAN-121 - Search Tasks by Keyword
// ---------------------------------------------------------------------------
test.describe('KAN-121 - Search Tasks by Keyword', () => {

  test('SC1 - Real-time search filters matching tasks', async ({ page }) => {
    await page.goto(BASE_URL);
    await page.fill('#search-input', 'login');
    await expect(tasks(page)).toHaveCount(1);
    await expect(tasks(page).first()).toContainText('Fix login bug');
  });

  test('SC2 - Search is case-insensitive', async ({ page }) => {
    await page.goto(BASE_URL);
    await page.fill('#search-input', 'LOGIN');
    await expect(tasks(page)).toHaveCount(1);
    await expect(tasks(page).first()).toContainText('Fix login bug');
  });

  test('SC3 - No-results state for unmatched search', async ({ page }) => {
    await page.goto(BASE_URL);
    await page.fill('#search-input', 'xyzzzzzzz');
    const emptyMsg = page.locator('.empty');
    await expect(emptyMsg).toBeVisible();
    await expect(emptyMsg).toContainText(/no tasks match/i);
  });

  test('SC4 - Clearing search restores full task list', async ({ page }) => {
    await page.goto(BASE_URL);
    await page.fill('#search-input', 'login');
    await expect(tasks(page)).toHaveCount(1);
    await page.fill('#search-input', '');
    await expect(tasks(page)).toHaveCount(5);
  });
});

// ---------------------------------------------------------------------------
// KAN-122 - Filter Tasks by Status and Priority
// ---------------------------------------------------------------------------
test.describe('KAN-122 - Filter Tasks by Status and Priority', () => {

  test('SC1 - Filter by Pending status only', async ({ page }) => {
    await page.goto(BASE_URL);
    await page.click('.filter-chip[data-status="pending"]');
    await expect(tasks(page)).toHaveCount(3);
    await expect(page.locator('.filter-chip[data-status="pending"]')).toHaveClass(/active/);
  });

  test('SC2 - Filter by Completed status only', async ({ page }) => {
    await page.goto(BASE_URL);
    await page.click('.filter-chip[data-status="completed"]');
    await expect(tasks(page)).toHaveCount(1);
    await expect(tasks(page).first()).toContainText('Update README');
  });

  test('SC3 - Filter by High priority', async ({ page }) => {
    await page.goto(BASE_URL);
    await page.selectOption('#priority-filter', 'high');
    await expect(tasks(page)).toHaveCount(2);
  });

  test('SC4 - Combined filter Pending + High priority', async ({ page }) => {
    await page.goto(BASE_URL);
    await page.click('.filter-chip[data-status="pending"]');
    await page.selectOption('#priority-filter', 'high');
    await expect(tasks(page)).toHaveCount(2);
  });

  test('SC5 - Clearing filters restores full task list', async ({ page }) => {
    await page.goto(BASE_URL);
    await page.click('.filter-chip[data-status="completed"]');
    await expect(tasks(page)).toHaveCount(1);
    await page.click('#clear-filters');
    await expect(tasks(page)).toHaveCount(5);
  });
});

// ---------------------------------------------------------------------------
// KAN-120 - Sort Tasks by Date or Priority
// ---------------------------------------------------------------------------
test.describe('KAN-120 - Sort Tasks', () => {

  test('SC1 - Sort by due date ascending (undated tasks last)', async ({ page }) => {
    await page.goto(BASE_URL);
    await page.selectOption('#sort-select', 'due_date|ASC');
    await expect(tasks(page).first()).toContainText('Fix login bug');
    await expect(tasks(page).last()).toContainText('Update README');
  });

  test('SC2 - Sort by priority (Critical first)', async ({ page }) => {
    await page.goto(BASE_URL);
    await page.selectOption('#sort-select', 'priority|DESC');
    await expect(tasks(page).first()).toContainText('Fix payment bug');
    await expect(tasks(page).last()).toContainText('Update README');
  });

  test('SC3 - Default sort is newest first', async ({ page }) => {
    await page.goto(BASE_URL);
    expect(await page.locator('#sort-select').inputValue()).toContain('created_at');
  });
});
