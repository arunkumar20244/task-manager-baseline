# ==============================================================
# Feature File: KAN -116 - Task Insights - Analytics and CSV Export
# Stories: KAN -123 (CSV Export), KAN-124 (Dashboard), KAN-125 (Stats API)
# Branch: feature/sdlc-enhancements
# ==============================================================

Feature: KAN-116 Task Insights - Analytics Summary and CSV Export
  As a manager or individual contributor
  I want to see a workload summary dashboard and export tasks to CSV
  So that I can quickly assess workload health and share data with stakeholders

  Background:
    Given the Task Manager application is running at "http://localhost:3000"
    And the database is cleaned before each scenario

  # KAN-125: View Analytics via Stats API

  @KAN-125 @stats-api @happy-path
  Scenario: KAN -125 - SC1 Stats endpoint returns correct JSON structure
    Given the following tasks exist in the system:
      | title   | status      | priority | due_date     |
      | Task A  | pending     | high     | yesterday    |
      | Task B  | completed   | medium   |              |
      | Task C  | in-progress | critical | tomorrow     |
      | Task D  | pending     | low      | yesterday    |
    When I send GET to /api/tasks/stats
    Then the response status is 200
    And the response body contains field total with value 4
    And the response body contains field completed with value 1
    And the response body contains field overdue with value 2
    And the response body contains field completionRate with value 25
    And the response body contains a byPriority object

  @KAN-125 @stats-api @edge-case
  Scenario: KAN-125 - SC2 Stats returns zeros when no tasks exist
    Given the tasks table is empty
    When I send GET to /api/tasks/stats
    Then the response status is 200
    And the response body contains field total with value 0
    And the response body contains field completionRate with value 0
    And the field completionRate is not NaN

  # KAN-124: View Workload Summary Dashboard

  @KAN-124 @dashboard @happy-path
  Scenario: KAN -124 - SC1 Summary panel displays correct counts
    Given the following tasks exist in the system:
      | title   | status    | priority | due_date  |
      | Task 1  | pending   | high     |           |
      | Task 2  | pending   | medium   | yesterday |
      | Task 3  | completed | low      |           |
      | Task 4  | completed | medium   |           |
    When I load the Task Manager home page
    Then the stats panel shows Total 4
    And the stats panel shows Pending 2
    And the stats panel shows Completed 2
    And the stats panel shows Overdue 1
    And the stats panel shows Completion Rate 50 percent

  @KAN-124 @dashboard @real-time
  Scenario: KAN-124 - SC2 Stats panel updates after task status change
    Given 3 pending tasks exist and the stats panel shows Pending 3
    When I mark one pending task as completed
    Then the stats panel updates to show Pending 2
    And the stats panel updates to show Completed 1
    And no page refresh is required

  @KAN-124 @dashboard @empty-state
  Scenario: KAN-124 - SC4 Empty state shows zeros and prompt
    Given no tasks exist in the system
    When I load the Task Manager page
    Then the stats panel shows all zeros
    And a Create your first task prompt is visible

  # KAN-123: Export Tasks to CSV

  @KAN-123 @csv-export @happy-path
  Scenario: KAN-123 - SC1 Export all tasks to CSV file
    Given 5 tasks exist in the system
    When I click the Export CSV button
    Then a CSV file download is triggered
    And the response header Content-Type contains text/csv
    And the response body starts with ID,Title,Description,Status,Priority
    And the response body contains 5 data rows

  @kAN-Stories: KAN-123 @csv-export @filter-aware
  Scenario: KAN-123 - SC2 CSV export respects active status filter
    Given 3 pending and 4 completed tasks exist
    When I send GET to /api/tasks/export?status=pending
    Then the response status is 200
    And the CSV file contains only 3 data rows

  @kAN-Stories: kAN -123 @csv-export @rfc-4180
  Scenario: KAN-123 - SC3 CSV is properly RFC-4180 formatted
    Given a task with title containing a comma exists
    When I send GET to /api/tasks/export
    Then the response status is 200
    And the title field in the CSV is double-quoted
    And the CSV parses correctly without broken columns

  @kAN-Stories: kAN -123 @csv-export @disabled
  Scenario: KAN-123 - SC4 Export button is disabled when no tasks
    Given no tasks exist in the system
    When I load the Task Manager page
    Then the Export CSV button is disabled
    And no download is triggered on click