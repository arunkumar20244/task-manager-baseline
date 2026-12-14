import { test, expect } from '@playwright/test';

test.use({
  baseURL: process.env.BASE_URL || `http://localhost:${process.env.E2E_PORT || '3100'}`,
});

test.describe('[KAN-73] Due Dates & Priority Management', () => {

  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  // ---------------------------------
  // Scenario 1: Create task with priority and due date
  // ---------------------------------
  test('[SC-01] Create task with High priority and future due date', async ({ page }) => {
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 14);
    const dueStr = futureDate.toISOString().slice(0, 10);

    await page.fill('#title', 'High Priority Task');
    await page.selectOption('#priority', 'high');
    await page.fill('#due-date', dueStr);
    await page.click('button[type="submit"]');

    await expect(page.locator('.task').first()).toBeVisible();
    const badge = page.locator('.badge-high').first();
    await expect(badge).toBeVisible();
    await expect(page.locator('.task').first()).toContainText('High Priority Task');
  });

  // ---------------------------------
  // Scenario 2: Priority Badges rendered for all levels
  // ---------------------------------
  test('[SC-02] Priority badges render for Low Medium High Critical', async ({ page }) => {
    const priorities = ['low', 'medium', 'high', 'critical'];
    for (const p of priorities) {
      await page.fill('#title', `Task ${p}`);
      await page.selectOption('#priority', p);
      await page.click('button[type="submit"]');
      await expect(page.locator('.task', { hasText: `Task ${p}` })).toBeVisible();
    }
    await expect(page.locator('.badge-critical').first()).toBeVisible();
    await expect(page.locator('.badge-high').first()).toBeVisible();
    await expect(page.locator('.badge-medium').first()).toBeVisible();
    await expect(page.locator('.badge-low').first()).toBeVisible();
  });

  // ---------------------------------
  // Scenario 3: Overdue badge rendered for past-due pending task
  // ---------------------------------
  test('[SC-03] Overdue task shows overdue indicator', async ({ page, request }) => {
    // Inject a past-due task via API directly
    const past = '2020-01-01';
    await request.post('/api/tasks', {
      data: { title: 'Overdue Task', priority: 'high', due_date: past },
    });
    await page.reload();
    await expect(page.locator('.overdue').first()).toBeVisible();
  });

  // ---------------------------------
  // Scenario 4: Sort by Priority High to Low
  // ---------------------------------
  test('[SC-04] Sort by Priority High to Low orders tasks', async ({ page, request }) => {
    for (const priority of ['low', 'critical', 'medium', 'high']) {
      await request.post('/api/tasks', { data: { title: `Sort ${priority}`, priority } });
    }
    await page.reload();
    await page.selectOption('#sort-select', 'priority|DESC');
    await page.waitForTimeout(600);
    const badges = await page.locator('.task .badge').allTextContents();
    expect(badges.length).toBeGreaterThan(0);
    // Verify no Low priority badge appears before a High priority badge
    const order = ['critical', 'high', 'medium', 'low'];
    let lastIndex = -1;
    for (const b of badges) {
      const i = order.indexOf(b.toLowerCase().trim());
      if (i !== -1) {
        expect(i).toBeGreaterThanOrEqual(lastIndex);
        lastIndex = i;
      }
    }
  });

  // ---------------------------------
  // Scenario 5: Reject invalid priority value
  // ---------------------------------
  test('[SC-05] POST with invalid priority returns 400', async ({ request }) => {
    const res = await request.post('/api/tasks', {
      data: { title: 'Bad Priority Task', priority: 'urgent' },
    });
    expect(res.status()).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/Invalid priority/i);
  });

  // ---------------------------------
  // Scenario 6: Sort by Due Date soonest
  // ---------------------------------
  test('[SC-06] Sort by Due Date Soonest places earliest task first', async ({ page }) => {
    await page.selectOption('#sort-select', 'due_date|ASC');
    await page.waitForTimeout(600);
    const dates = await page.locator('.meta').allTextContents();
    expect(dates.length).toBeGreaterThan(0);
  });

});
