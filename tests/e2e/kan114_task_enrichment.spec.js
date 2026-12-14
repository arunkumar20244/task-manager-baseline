// =============================================================
// Playwright E2E Tests: KAN-114 - Task Enrichment
// Covers: KAN-117 (Priority), KAN-118 (Due Dates), KAN-119 (Edit Task)
// Run: npx playwright test tests/e2e/kan114_task_enrichment.spec.js
// =============================================================

const { test, expect, request } = require('@playwright/test');
const { BASE_URL, API_URL, localDate, clearAll, seedTask } = require('./helpers');

const taskByTitle = (page, title) => page.locator('.task', { hasText: title }).first();

test.beforeEach(async () => {
  const ctx = await request.newContext();
  await clearAll(ctx);
  await ctx.dispose();
});

// ---------------------------------------------------------------------------
// KAN-117 - Set Priority on a Task
// ---------------------------------------------------------------------------
test.describe('KAN-117 - Set Priority on a Task', () => {

  test('SC1 - Create task with High priority shows HIGH badge', async ({ page }) => {
    await page.goto(BASE_URL);
    await page.fill('#title', 'Fix login bug');
    await page.selectOption('#priority', 'high');
    await page.click('button[type="submit"]');
    const taskItem = taskByTitle(page, 'Fix login bug');
    await expect(taskItem).toBeVisible();
    await expect(taskItem.locator('.badge')).toContainText(/HIGH/i);
  });

  test('SC2 - Task defaults to Medium priority when none selected', async ({ page }) => {
    await page.goto(BASE_URL);
    await page.fill('#title', 'Update documentation');
    await page.click('button[type="submit"]');
    await expect(taskByTitle(page, 'Update documentation').locator('.badge')).toContainText(/MEDIUM/i);
  });

  test('SC3 - Edit task priority from Low to Critical', async ({ page, request: api }) => {
    await seedTask(api, { title: 'Draft sprint retro', priority: 'low' });
    await page.goto(BASE_URL);
    await taskByTitle(page, 'Draft sprint retro').getByRole('button', { name: 'Edit' }).click();
    // While editing, the task renders inputs instead of text, so address the edit form directly.
    const editing = page.locator('.task.editing');
    await editing.locator('#edit-priority').selectOption('critical');
    await editing.getByRole('button', { name: 'Save Changes' }).click();
    await expect(taskByTitle(page, 'Draft sprint retro').locator('.badge')).toContainText(/CRITICAL/i);
  });

  test('SC4 - API rejects invalid priority value with 400', async ({ request: api }) => {
    const task = await seedTask(api, { title: 'Valid Task' });
    const res = await api.put(`${API_URL}/tasks/${task.id}`, {
      data: { title: 'Valid Task', priority: 'urgent' },
    });
    expect(res.status()).toBe(400);
    expect((await res.json()).error).toMatch(/invalid priority/i);
  });
});

// ---------------------------------------------------------------------------
// KAN-118 - Assign and Track Due Dates
// ---------------------------------------------------------------------------
test.describe('KAN-118 - Assign and Track Due Dates', () => {

  test('SC1 - Set a future due date on task creation', async ({ page }) => {
    const due = localDate(30);
    await page.goto(BASE_URL);
    await page.fill('#title', 'Submit quarterly report');
    await page.fill('#due-date', due);
    await page.click('button[type="submit"]');
    const taskItem = taskByTitle(page, 'Submit quarterly report');
    await expect(taskItem).toBeVisible();
    await expect(taskItem.locator('.meta .future')).toContainText(due);
  });

  test('SC2 - Overdue task shows red warning indicator', async ({ page, request: api }) => {
    await seedTask(api, { title: 'Overdue task test', due_date: localDate(-1), priority: 'high' });
    await page.goto(BASE_URL);
    await expect(taskByTitle(page, 'Overdue task test').locator('.meta .overdue')).toContainText(/overdue/i);
  });

  test('SC3 - Due-today task shows orange indicator', async ({ page, request: api }) => {
    await seedTask(api, { title: 'Due today task test', due_date: localDate(0) });
    await page.goto(BASE_URL);
    await expect(taskByTitle(page, 'Due today task test').locator('.meta .today')).toContainText(/due today/i);
  });

  test('SC4 - Task without due date shows no due date', async ({ page }) => {
    await page.goto(BASE_URL);
    await page.fill('#title', 'No deadline task');
    await page.click('button[type="submit"]');
    const taskItem = taskByTitle(page, 'No deadline task');
    await expect(taskItem).toBeVisible();
    await expect(taskItem.locator('.meta')).toContainText('No due date');
    await expect(taskItem.locator('.meta .overdue, .meta .today')).toHaveCount(0);
  });
});

// ---------------------------------------------------------------------------
// KAN-119 - Edit Task Title and Description
// ---------------------------------------------------------------------------
test.describe('KAN-119 - Edit Task Title and Description', () => {

  test('SC1 - Successfully edit task title', async ({ page, request: api }) => {
    await seedTask(api, { title: 'Fix bug', description: 'Minor UI issue' });
    await page.goto(BASE_URL);
    await taskByTitle(page, 'Fix bug').getByRole('button', { name: 'Edit' }).click();
    const editing = page.locator('.task.editing');
    await editing.locator('#edit-title').fill('Fix critical login bug');
    await editing.getByRole('button', { name: 'Save Changes' }).click();
    await expect(taskByTitle(page, 'Fix critical login bug')).toBeVisible();
  });

  test('SC2 - Saving with empty title is blocked', async ({ page, request: api }) => {
    await seedTask(api, { title: 'Task to edit empty' });
    await page.goto(BASE_URL);
    await taskByTitle(page, 'Task to edit empty').getByRole('button', { name: 'Edit' }).click();
    const editing = page.locator('.task.editing');
    await editing.locator('#edit-title').fill('');
    await editing.getByRole('button', { name: 'Save Changes' }).click();
    // The server rejects the save; the app shows an error banner and stays in edit mode.
    await expect(page.locator('.error-banner')).toContainText(/title is required/i);
    await expect(page.locator('.task.editing')).toBeVisible();
  });

  test('SC3 - Cancelling edit discards all changes', async ({ page, request: api }) => {
    await seedTask(api, { title: 'Original Title Task' });
    await page.goto(BASE_URL);
    await taskByTitle(page, 'Original Title Task').getByRole('button', { name: 'Edit' }).click();
    const editing = page.locator('.task.editing');
    await editing.locator('#edit-title').fill('Modified Title');
    await editing.getByRole('button', { name: 'Cancel' }).click();
    await expect(taskByTitle(page, 'Original Title Task')).toBeVisible();
    await expect(page.locator('.task', { hasText: 'Modified Title' })).toHaveCount(0);
  });

  test('SC4 - API returns 404 for non-existent task', async ({ request: api }) => {
    const res = await api.put(`${API_URL}/tasks/999999`, { data: { title: 'Ghost Task' } });
    expect(res.status()).toBe(404);
    expect((await res.json()).error).toMatch(/task not found/i);
  });
});
