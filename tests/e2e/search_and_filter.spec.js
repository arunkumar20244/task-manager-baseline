// ============================================================================================
// Playwright E2E Tests: Task Search & Filtering
// Jira Stories: KAN-79 (Search by Keyword), KAN-83 (Filter by Status), KAN-84 (Filter by Priority)
// Epic: KAN-75 - Task Filtering, Search & Status-Based Views
// Run: npx playwright test tests/e2e/search_and_filter.spec.js
// ============================================================================================

const { test, expect } = require('@playwright/test');

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';

async function seedTaskViaAPI(request, title, options = {}) {
  const { status = 'pending', priority = 'Medium' } = options;
  const resp = await request.post(BASE_URL + '/api/tasks', { data: { title, status, priority } });
  expect(resp.status()).toBe(201);
  return resp.json();
}

async function deleteAllTasks(request) {
  const resp = await request.get(BASE_URL + '/api/tasks');
  const tasks = await resp.json();
  for (const t of tasks) {
    await request.delete(BASE_URL + '/api/tasks/' + t.id);
  }
}

test.describe('Task Search & Filtering', () => {

  test.beforeEach(async ({ request }) => {
    await deleteAllTasks(request);
    await seedTaskViaAPI(request, 'Project kickoff planning', { status: 'pending', priority: 'High' });
    await seedTaskViaAPI(request, 'Project requirements review', { status: 'pending', priority: 'High' });
    await seedTaskViaAPI(request, 'Code review for feature branch', { status: 'pending', priority: 'Medium' });
    await seedTaskViaAPI(request, 'Update release documentation', { status: 'completed', priority: 'Low' });
    await seedTaskViaAPI(request, 'Deploy to staging environment', { status: 'completed', priority: 'Critical' });
  });

  // --- KAN-79: Search by Keyword ---

  test('@KAN-79 @smoke @search Search by keyword shows only matching tasks', async ({ page }) => {
    await page.goto(BASE_URL);

    await page.locator('[data-testid="search-input"], #searchInput, input[type="search"]').fill('project');
    await page.waitForTimeout(400); // debounce

    const taskItems = page.locator('[data-testid="task-item"], .task-item, li');
    await expect(taskItems).toHaveCount(2);
    await expect(taskItems.nth(0)).toContainText('project', { ignoreCase: true });
  });

  test('@KAN-79 @empty-state @search No results message when search matches nothing', async ({ page }) => {
    await page.goto(BASE_URL);

    await page.locator('[data-testid="search-input"], #searchInput, input[type="search"]').fill('xyznonexistent');
    await page.waitForTimeout(400);

    await expect(page.locator('text=No tasks match your search')).toBeVisible();
    await expect(page.locator('[data-testid="task-item"], .task-item, li')).toHaveCount(0);
  });

  test('@KAN-79 @clear Clearing search restores full list', async ({ page }) => {
    await page.goto(BASE_URL);

    const searchInput = page.locator('[data-testid="search-input"], #searchInput, input[type="search"]');
    await searchInput.fill('project');
    await page.waitForTimeout(400);
    await searchInput.fill('');
    await page.waitForTimeout(400);

    await expect(page.locator('[data-testid="task-item"], .task-item, li')).toHaveCount(5);
  });

  // --- KAN-83: Filter by Status ---

  test('@KAN-83 @smoke @filter Filter by Pending shows only pending tasks', async ({ page }) => {
    await page.goto(BASE_URL);

    await page.locator('[data-testid="status-filter"], #statusFilter, select[name="status"]').selectOption('pending');
    await page.waitForTimeout(300);

    const tasks = page.locator('[data-testid="task-item"], .task-item, li');
    await expect(tasks).toHaveCount(3);
  });

  test('@KAN-83 @filter Filter by Completed shows only completed tasks', async ({ page }) => {
    await page.goto(BASE_URL);

    await page.locator('[data-testid="status-filter"], #statusFilter, select[name="status"]').selectOption('completed');
    await page.waitForTimeout(300);

    await expect(page.locator('[data-testid="task-item"], .task-item, li')).toHaveCount(2);
  });

  test('@KAN-83 @filter @reset Selecting All restores all tasks', async ({ page }) => {
    await page.goto(BASE_URL);

    const statusFilter = page.locator('[data-testid="status-filter"], #statusFilter, select[name="status"]');
    await statusFilter.selectOption('pending');
    await page.waitForTimeout(300);
    await statusFilter.selectOption('all');
    await page.waitForTimeout(300);

    await expect(page.locator('[data-testid="task-item"], .task-item, li')).toHaveCount(5);
  });

  // --- KAN-84: Filter by Priority ---

  test('@KAN-84 @smoke @filter Filter by High priority shows only High tasks', async ({ page }) => {
    await page.goto(BASE_URL);

    await page.locator('[data-testid="priority-filter"], #priorityFilter, select[name="priorityFilter"]').selectOption('High');
    await page.waitForTimeout(300);

    const tasks = page.locator('[data-testid="task-item"], .task-item, li');
    await expect(tasks).toHaveCount(2);
  });

  test('@KAN-84 @combined Combined search and priority filter', async ({ page }) => {
    await page.goto(BASE_URL);

    await page.locator('[data-testid="search-input"], #searchInput, input[type="search"]').fill('review');
    await page.waitForTimeout(400);
    await page.locator('[data-testid="priority-filter"], #priorityFilter, select[name="priorityFilter"]').selectOption('High');
    await page.waitForTimeout(300);

    const tasks = page.locator('[data-testid="task-item"], .task-item, li');
    await expect(tasks).toHaveCount(1);

    const text = await tasks.nth(0).textContent();
    expect(text.toLowerCase()).toContain('review');
    expect(text).toContain('High');
  });
});
