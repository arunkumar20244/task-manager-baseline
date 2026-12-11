// ============================================================================================
// Playwright E2E Tests: Sort Tasks by Priority or Due Date
// Jira Story: KAN-76
// Epic: KAN-73 - Due Dates & Priority Management
// Run: npx playwright test tests/e2e/sort_tasks.spec.js
// ============================================================================================

const { test, expect } = require('@playwright/test');

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';

async function seedTaskViaAPI(request, title, options = {}) {
  const { priority = 'Medium', due_date = null } = options;
  const body = { title, priority };
  if (due_date) body.due_date = due_date;
  const resp = await request.post(BASE_URL + '/api/tasks', { data: body });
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

function getFutureDate(daysAhead) {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  return d.toISOString().split('T')[0];
}

test.describe('KAN-76 | Sort Tasks by Priority or Due Date', () => {

  test.beforeEach(async ({ request }) => {
    await deleteAllTasks(request);
    // Seed 4 tasks with different priorities and due dates
    await seedTaskViaAPI(request, 'Critical security patch', { priority: 'Critical', due_date: getFutureDate(3) });
    await seedTaskViaAPI(request, 'High priority release', { priority: 'High', due_date: getFutureDate(5) });
    await seedTaskViaAPI(request, 'Medium feature work', { priority: 'Medium', due_date: getFutureDate(10) });
    await seedTaskViaAPI(request, 'Low priority cleanup', { priority: 'Low', due_date: getFutureDate(20) });
  });

  test('@smoke @priority Sort by Priority shows Critical first and Low last', async ({ page }) => {
    await page.goto(BASE_URL);

    await page.locator('[data-testid="sort-select"], #sortBy, select[name="sort"]').selectOption({ label: 'Sort by: Priority' });
    await page.waitForTimeout(500);

    const taskItems = page.locator('[data-testid="task-item"], .task-item, li');
    const count = await taskItems.count();
    expect(count).toBe(4);

    const firstText = await taskItems.nth(0).textContent();
    const lastText = await taskItems.nth(3).textContent();

    expect(firstText).toContain('Critical');
    expect(lastText).toContain('Low');
  });

  test('@smoke @due-date Sort by Due Date shows soonest first', async ({ page }) => {
    await page.goto(BASE_URL);

    await page.locator('[data-testid="sort-select"], #sortBy, select[name="sort"]').selectOption({ label: 'Sort by: Due Date' });
    await page.waitForTimeout(500);

    const taskItems = page.locator('[data-testid="task-item"], .task-item, li');

    const firstText = await taskItems.nth(0).textContent();
    const lastText = await taskItems.last().textContent();

    expect(firstText).toContain('Critical security patch');
    expect(lastText).toContain('Low priority cleanup');
  });

  test('@ui Sort dropdown is visible and contains expected options', async ({ page }) => {
    await page.goto(BASE_URL);

    const sortSelect = page.locator('[data-testid="sort-select"], #sortBy, select[name="sort"]');
    await expect(sortSelect).toBeVisible();

    const optionTexts = await sortSelect.locator('option').allTextContents();
    expect(optionTexts.some(o => o.includes('Priority'))).toBeTruthy();
    expect(optionTexts.some(o => o.includes('Due Date'))).toBeTruthy();
  });

  test('@defaults Default sort order is by creation date newest first', async ({ page }) => {
    await page.goto(BASE_URL);

    const taskItems = page.locator('[data-testid="task-item"], .task-item, li');
    const count = await taskItems.count();
    expect(count).toBe(4);

    // Last seeded task (Low priority cleanup) should appear first by default (newest)
    const firstText = await taskItems.nth(0).textContent();
    expect(firstText).toContain('Low priority cleanup');
  });
});
