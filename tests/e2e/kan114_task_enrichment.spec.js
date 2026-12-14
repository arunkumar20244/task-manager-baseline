// =============================================================
// Playwright E2E Tests: KAN -114 - Task Enrichment
// Covers: KAN-117 (Priority), KAN-118 (Due Dates), KAN-119 (Edit Task)
// Run: npx playwright test tests/e2e/kan114_task_enrichment.spec.js
// =============================================================

const { test, expect, request } = require('@playwright/test');

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';
const API_URL  = `${BASE_URL}/api`;

// ---------------------------------------------------------------------------
// Helper: seed a task via API and return its id
// ---------------------------------------------------------------------------
async function createTaskViaAPI(apiContext, fields = {}) {
  const res = await apiContext.post(`${API_URL}/tasks`, {
    data: { title: 'Test Task', priority: 'medium', ...fields },
  });
  expect(res.status()).toBe(201);
  return (await res.json()).id;
}

// ---------------------------------------------------------------------------
// KAN-117 - Set Priority on a Task
// ---------------------------------------------------------------------------
test.describe('KAN -117 - Set Priority on a Task', () => {

  test('SC1 - Create task with High priority shows HIGH badge', async ({ page }) => {
    await page.goto(BASE_URL);
    await page.fill('#task-title', 'Fix login bug');
    await page.selectOption('#task-priority', 'high');
    await page.click('button[type="submit"]');
    const taskItem = page.locator('.task-item', { hasText: 'Fix login bug' }).first();
    await expect(taskItem).toBeVisible();
    await expect(taskItem.locator('.priority-badge')).toContainText(/HIGH/i);
  });

  test('SC2 - Task defaults to Medium priority when none selected', async ({ page }) => {
    await page.goto(BASE_URL);
    await page.fill('#task-title', 'Update documentation');
    await page.click('button[type="submit"]');
    const taskItem = page.locator('.task-item', { hasText: 'Update documentation' }).first();
    await expect(taskItem.locator('.priority-badge')).toContainText(/MEDIUM/i);
  });

  test('SC3 - Edit task priority from Low to Critical', async ({ page }) => {
    const ctx = await request.newContext();
    await createTaskViaAPI(ctx, { title: 'Draft sprint retro', priority: 'low' });
    await ctx.dispose();
    await page.goto(BASE_URL);
    const taskItem = page.locator('.task-item', { hasText: 'Draft sprint retro' }).first();
    await taskItem.locator('button.edit-btn').click();
    await taskItem.locator('select.edit-priority').selectOption('critical');
    await taskItem.locator('button.save-btn').click();
    await expect(taskItem.locator('.priority-badge')).toContainText(/CRITICAL/i);
  });

  test('SC4 - API rejects invalid priority value with 400', async () => {
    const ctx = await request.newContext();
    const id = await createTaskViaAPI(ctx, { title: 'Valid Task' });
    const res = await ctx.put(`${API_URL}/tasks/${id}`, {
      data: { title: 'Valid Task', priority: 'urgent' },
    });
    expect(res.status()).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/invalid priority/i);
    await ctx.dispose();
  });
});

// ---------------------------------------------------------------------------
// KAN -118 - Assign and Track Due Dates
// ---------------------------------------------------------------------------
test.describe('KAN -118 - Assign and Track Due Dates', () => {

  test('SC1 - Set a future due date on task creation', async ({ page }) => {
    await page.goto(BASE_URL);
    await page.fill('#task-title', 'Submit quarterly report');
    await page.fill('#task-due-date', '2025-08-15');
    await page.click('button[type="submit"]');
    const taskItem = page.locator('.task-item', { hasText: 'Submit quarterly report' }).first();
    await expect(taskItem).toBeVisible();
    await expect(taskItem.locator('.due-date')).toBeVisible();
  });

  test('SC2 - Overdue task shows red warning indicator', async ({ page }) => {
    const ctx = await request.newContext();
    const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
    await createTaskViaAPI(ctx, { title: 'Overdue task test', due_date: yesterday, priority: 'high' });
    await ctx.dispose();
    await page.goto(BASE_URL);
    const taskItem = page.locator('.task-item', { hasText: 'Overdue task test' }).first();
    await expect(taskItem.locator('.due-date')).toContainText(/overdue/i);
  });

  test('SC3 - Due-today task shows orange indicator', async ({ page }) => {
    const ctx = await request.newContext();
    const today = new Date().toISOString().split('T')[0];
    await createTaskViaAPI(ctx, { title: 'Due today task test', due_date: today, priority: 'medium' });
    await ctx.dispose();
    await page.goto(BASE_URL);
    const taskItem = page.locator('.task-item', { hasText: 'Due today task test' }).first();
    await expect(taskItem.locator('.due-date')).toContainText(/due today/i);
  });

  test('SC4 - Task without due date shows no due date section', async ({ page }) => {
    await page.goto(BASE_URL);
    await page.fill('#task-title', 'No deadline task');
    await page.click('button[type="submit"]');
    const taskItem = page.locator('.task-item', { hasText: 'No deadline task' }).first();
    await expect(taskItem).toBeVisible();
    await expect(taskItem.locator('.due-date')).toHaveCount(0);
  });
});

// ---------------------------------------------------------------------------
// KAN-119 - Edit Task Title and Description
// ---------------------------------------------------------------------------
test.describe('KAN-119 - Edit Task Title and Description', () => {

  test('SC1 - Successfully edit task title', async ({ page }) => {
    const ctx = await request.newContext();
    await createTaskViaAPI(ctx, { title: 'Fix bug', description: 'Minor UI issue' });
    await ctx.dispose();
    await page.goto(BASE_URL);
    const taskItem = page.locator('.task-item', { hasText: 'Fix bug' }).first();
    await taskItem.locator('button.edit-btn').click();
    await taskItem.locator('input.edit-title').fill('Fix critical login bug');
    await taskItem.locator('button.save-btn').click();
    await expect(taskItem).toContainText('Fix critical login bug');
  });

  test('SC2 - Saving with empty title is blocked', async ({ page }) => {
    const ctx = await request.newContext();
    await createTaskViaAPI(ctx, { title: 'Task to edit empty' });
    await ctx.dispose();
    await page.goto(BASE_URL);
    const taskItem = page.locator('.task-item', { hasText: 'Task to edit empty' }).first();
    await taskItem.locator('button.edit-btn').click();
    await taskItem.locator('input.edit-title').fill('');
    await taskItem.locator('button.save-btn').click();
    await expect(taskItem.locator('.validation-error')).toBeVisible();
  });

  test('SC3 - Cancelling edit discards all changes', async ({ page }) => {
    const ctx = await request.newContext();
    await createTaskViaAPI(ctx, { title: 'Original Title Task' });
    await ctx.dispose();
    await page.goto(BASE_URL);
    const taskItem = page.locator('.task-item', { hasText: 'Original Title Task' }).first();
    await taskItem.locator('button.edit-btn').click();
    await taskItem.locator('input.edit-title').fill('Modified Title');
    await taskItem.locator('button.cancel-btn').click();
    await expect(taskItem).toContainText('Original Title Task');
  });

  test('SC4 - API returns 404 for non-existent task', async () => {
    const ctx = await request.newContext();
    const res = await ctx.put(`${API_URL}/tasks/999999`, {
      data: { title: 'Ghost Task' },
    });
    expect(res.status()).toBe(404);
    const body = await res.json();
    expect(body.error).toMatch(/task not found/i);
    await ctx.dispose();
  });
});