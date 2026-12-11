// ============================================================================================
// Playwright E2E Tests: Due Dates & Priority Management
// Jira Stories: KAN-77 (Assign Due Date), KAN-78 (Set Priority)
// Epic: KAN-73 - Due Dates & Priority Management for Task Manager
// Run: npx playwright test tests/e2e/due_dates_priority.spec.js
// ============================================================================================

const { test, expect } = require('@playwright/test');

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';

// --- Helpers -------------------------------------------------------------------

function getTomorrowDate() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().split('T')[0];
}

function getYesterdayDate() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toISOString().split('T')[0];
}

async function seedTaskViaAPI(request, title, options = {}) {
  const { status = 'pending', priority = 'Medium', due_date = null } = options;
  const body = { title, status, priority };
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

// --- KAN-77: Assign a Due Date to a Task ---------------------------------------

test.describe('KAN-77 | Assign a Due Date to a Task', () => {

  test.beforeEach(async ({ request }) => {
    await deleteAllTasks(request);
  });

  test('@smoke Create a task with a future due date shows formatted date', async ({ page }) => {
    const tomorrow = getTomorrowDate();
    await page.goto(BASE_URL);

    await page.locator('[data-testid="task-title-input"], #taskTitle, input[name="title"]').fill('Release planning meeting');
    await page.locator('[data-testid="due-date-input"], #dueDate, input[type="date"]').fill(tomorrow);
    await page.locator('[data-testid="add-task-btn"], #addTaskBtn, button[type="submit"]').click();

    await expect(page.locator('text=Release planning meeting')).toBeVisible({ timeout: 5000 });

    const dateFormatRegex = /[A-Z][a-z]{2} \d{1,2}, \d{4}/;
    const taskItem = page.locator('[data-testid="task-item"], .task-item, li').filter({ hasText: 'Release planning meeting' });
    const taskText = await taskItem.textContent();
    expect(taskText).toMatch(dateFormatRegex);
  });

  test('@overdue Overdue pending task is highlighted with Overdue badge', async ({ page, request }) => {
    const yesterday = getYesterdayDate();
    await seedTaskViaAPI(request, 'Overdue task', { status: 'pending', due_date: yesterday });

    await page.goto(BASE_URL);

    const taskItem = page.locator('[data-testid="task-item"], .task-item, li').filter({ hasText: 'Overdue task' });
    await expect(taskItem).toBeVisible();
    await expect(taskItem.locator('text=Overdue')).toBeVisible();

    const classList = await taskItem.getAttribute('class');
    const hasOverdueClass = classList && (classList.includes('overdue') || classList.includes('highlight') || classList.includes('danger'));
    expect(hasOverdueClass).toBeTruthy();
  });

  test('@overdue Completed task with past due date does NOT show Overdue badge', async ({ page, request }) => {
    const yesterday = getYesterdayDate();
    await seedTaskViaAPI(request, 'Completed old task', { status: 'completed', due_date: yesterday });

    await page.goto(BASE_URL);

    const taskItem = page.locator('[data-testid="task-item"], .task-item, li').filter({ hasText: 'Completed old task' });
    await expect(taskItem).toBeVisible();
    await expect(taskItem.locator('text=Overdue')).toHaveCount(0);
  });

  test('@validation Due date in the past is rejected on creation', async ({ page }) => {
    const yesterday = getYesterdayDate();
    await page.goto(BASE_URL);

    await page.locator('[data-testid="task-title-input"], #taskTitle, input[name="title"]').fill('Past date task');
    await page.locator('[data-testid="due-date-input"], #dueDate, input[type="date"]').fill(yesterday);
    await page.locator('[data-testid="add-task-btn"], #addTaskBtn, button[type="submit"]').click();

    await expect(page.locator('text=Due date cannot be in the past')).toBeVisible({ timeout: 3000 });
    await expect(page.locator('text=Past date task')).toHaveCount(0);
  });
});

// --- KAN-78: Set Priority on a Task --------------------------------------------

test.describe('KAN-78 | Set Priority on a Task', () => {

  test.beforeEach(async ({ request }) => {
    await deleteAllTasks(request);
  });

  test('@smoke Assign High priority when creating a task shows High badge', async ({ page }) => {
    await page.goto(BASE_URL);
    await page.locator('[data-testid="task-title-input"], #taskTitle, input[name="title"]').fill('Urgent deployment task');
    await page.locator('[data-testid="priority-select"], #priority, select[name="priority"]').selectOption('High');
    await page.locator('[data-testid="add-task-btn"], #addTaskBtn, button[type="submit"]').click();

    const taskItem = page.locator('[data-testid="task-item"], .task-item, li').filter({ hasText: 'Urgent deployment task' });
    await expect(taskItem).toBeVisible({ timeout: 5000 });
    await expect(taskItem.locator('text=High')).toBeVisible();
  });

  test('@defaults Task created without priority defaults to Medium', async ({ page }) => {
    await page.goto(BASE_URL);
    await page.locator('[data-testid="task-title-input"], #taskTitle, input[name="title"]').fill('Default priority task');
    await page.locator('[data-testid="add-task-btn"], #addTaskBtn, button[type="submit"]').click();

    const taskItem = page.locator('[data-testid="task-item"], .task-item, li').filter({ hasText: 'Default priority task' });
    await expect(taskItem).toBeVisible({ timeout: 5000 });
    await expect(taskItem.locator('text=Medium')).toBeVisible();
  });

  test('@validation @api Invalid priority value returns HTTP 400', async ({ request }) => {
    const resp = await request.post(BASE_URL + '/api/tasks', {
      data: { title: 'Test task', priority: 'URGENT' }
    });
    expect(resp.status()).toBe(400);
    const body = await resp.json();
    expect(body.error).toContain('Invalid priority value');
  });

  const priorityColours = [
    ['Critical', 'red'],
    ['High', 'orange'],
    ['Medium', 'yellow'],
    ['Low', 'green']
  ];

  for (const [priority, colour] of priorityColours) {
    test('@badges Priority badge for ' + priority + ' has colour class ' + colour, async ({ page, request }) => {
      await seedTaskViaAPI(request, priority + ' task', { priority });
      await page.goto(BASE_URL);
      const badge = page.locator('[data-testid="task-item"], .task-item, li')
        .filter({ hasText: priority + ' task' })
        .locator('[class*="' + colour + '"], [data-priority="' + priority + '"], .priority- ' + priority.toLowerCase());
      await expect(badge).toBeVisible();
    });
  }
});
