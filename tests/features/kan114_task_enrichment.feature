# ==============================================================
# Feature File: KAN-114 — Task Enrichment — Priority, Due Dates & Full Edit
# Stories: KAN-Stories: KAN-117 (Priority), KAN-148 (Due Dates), KAN -119 (Edit)
# Branch: feature/sdlc-enhancements
# ==============================================================

Feature: KAN-114 Task Enrichment - Priority, Due Dates & Full Edit
  As a project team member
  I want to enrich tasks with priority levels, due dates, and full edit capability
  So that I can manage urgency, deadlines, and keep task details accurate

  Background:
    Given the Task Manager application is running at "http://localhost:3000"
    And the database is cleaned before each scenario

  # =============================================
  # KAN-117: Set Priority on a Task
  # =============================================

  @KAN-117 @priority @happy-path
  Scenario: KAN-117 - SC1 Create task with explicit High priority
    Given I am on the Task Manager home page
    When I fill in the task title "Fix login bug"
    And I select "High" in the priority dropdown
    And I click the "Add Task" button
    Then the task "Fix login bug" appears in the task list
    And the task displays a "HIGH" priority badge
    And the API response contains priority "high"

  @KAN-117 @priority @defaults
  Scenario: KAN-117 - SC2 Task defaults to Medium priority when none selected
    Given I am on the Task Manager home page
    When I fill in the task title "Update documentation"
    And I do not change the priority selector
    And I click the "Add Task" button
    Then the task "Update documentation" is saved with priority "medium"
    And the task displays a "MEDIUM" priority badge

  @KAN-117 @priority @edit
  Scenario: KAN-117 - SC3 Edit existing task priority from Low to Critical
    Given a task "Draft sprint retro" with priority "low" exists in the list
    When I click the "Edit" button on that task
    And I change the priority to "Critical"
    And I click "Save Changes"
    Then the task list updates to show a "CRITICAL" priority badge
    And the API response contains priority "critical"

  @kAN-Stories: KAN-117 @priority @negative @api
  Scenario: KAN-117 - SC4 API rejects invalid priority value
    Given a task with id "1" exists in the system
    When I send a PUT request to "/api/tasks/1" with body "{ title: 'Task', priority: 'urgent' }"
    Then the response status is 400
    And the response body contains "Invalid priority"

  # =============================================
  # KAN-118: Assign and Track Due Dates
  # =============================================

  @KAN-118 @due-date @happy-path
  Scenario: KAN-118 - SC1 Set a future due date on task creation
    Given I am on the Task Manager home page
    When I fill in the task title "Submit quarterly report"
    And I set the due date to "2025-08-15"
    And I click the "Add Task" button
    Then the task appears in the list with a due date indicator
    And the due date is displayed in grey text (future)
    And the API response contains due_date "2025-08-15"

  @kAN-Stories: KAN-118 @due-date @overdue
  Scenario: KAN-118 - SC2 Overdue task shows red warning indicator
    Given a pending task exists with due_date set to yesterday's date
    When I load the Task Manager page
    Then that task's due date is displayed in red text
    And the task shows an "Overdue" label

  @KAN-118 @due-date @due-today
  Scenario: KAN-148 - SC3 Due-today task shows orange indicator
    Given a pending task exists with due_date set to today's date
    When I load the Task Manager page
    Then that task's due date is displayed in orange text
    And the task shows a "Due Today" label

  @kAN-Stories: KAN-118 @due-date @optional
  Scenario: KAN-118 - SC4 Task without due date shows no indicator
    Given I am on the Task Manager home page
    When I create a task with title "Untitled task" and no due date
    Then the task appears in the list without any due date section
    And the API response contains due_date null

  # =============================================
  # KAN-119: Edit Task Title and Description
  # =============================================

  @kAN-Stories: KAN-119 @edit @happy-path
  Scenario: KAN -119 - SC1 Successfully edit task title and description
    Given a task "Fix bug" with description "Minor UI issue" exists
    When I click the "Edit" button on that task
    And I clear the title and type "Fix critical login bug"
    And I click "Save Changes"
    Then the task list shows the updated title "Fix critical login bug"
    And the server responds with HTTP 200
    And the response contains the full updated task object

  @kAN-Stories: KAN-119 @edit @negative @validation
  Scenario: KAN-119 - SC2 Saving with empty title is blocked
    Given I am in inline edit mode for an existing task
    When I clear the title field
    And I click "Save Changes"
    Then an inline validation error "Title cannot be empty" is shown
    And no API call is made to the server

  @kAN-Stories: KAN-119 @edit @cancel
  Scenario: KAN-119 - SC3 Cancelling edit discards all changes
    Given a task "Original Title" exists in the list
    When I click "Edit" on that task
    And I change the title to "Modified Title"
    And I click "Cancel"
    Then the task still shows the original title "Original Title"
    And no API call is made to the server

  @kAN-Stories: KAN-119 @edit @negative @api
  Scenario: KAN -119 - SC4 API returns 404 for non-existent task
    Given no task with id "999999" exists
    When I send a PUT request to "/api/tasks/999999" with title "Ghost Task"
    Then the response status is 404
    And the response body contains "Task not found"
