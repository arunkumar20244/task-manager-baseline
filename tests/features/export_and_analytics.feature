# ============================================================================================
# Feature: Task Export & Productivity Analytics
# Jira Stories: KAN-80 (Analytics Summary), KAN-81 (Export CSY"’ BÀA-82 (Export JSON)
# Epic: KAN-74 - Task Export (CSV/JSON) & Productivity Analytics
# ============================================================================================

Feature: Task Export & Productivity Analytics
  As a task owner
  I want to view productivity statistics and export my tasks
  So that I can track progress, share reports, and analyse data externally

  Background:
    Given the Task Manager application is running
    And I am on the Task Manager home page
    And the following tasks exist in the system:
      | title                | status    | priority | due_date   |
      | Completed task 1     | completed | High     | 5 days ago |
      | Completed task 2     | completed | Medium   | 4 days ago |
      | Completed task 3     | completed | Low      | 3 days ago |
      | Completed task 4     | completed | Low      | 2 days ago |
      | Completed task 5     | completed | Medium   | 1 day ago  |
      | Completed task 6     | completed | High     | today      |
      | Pending task 1       | pending   | High     | tomorrow   |
      | Pending task 2       | pending   | Medium   | 3 days away |
      | Pending task 3       | pending   | Low      | 5 days away |
      | Overdue pending task | pending   | Critical | yesterday  |

  # --------------------------------------------------------------------------
  # KAN-80: View Productivity Analytics Summary
  # --------------------------------------------------------------------------

  @KAN-80 @analytics @smoke
  Scenario: Analytics summary panel displays correct totals
    Then the analytics panel shows Total count of 10
    And the analytics panel shows Completed count of 6
    And the analytics panel shows Pending count of 3
    And the analytics panel shows Overdue count of 1

  @KAN-80 @analytics @realtime
  Scenario: Analytics panel updates in real-time after marking a task completed
    Given the analytics panel shows Pending count of 3
    When I mark the task "Pending task 1" as "completed"
    Then the analytics panel shows Pending count of 2
    And the analytics panel shows Completed count of 7
    And the page did not reload

  @KAN-80 @alalytics @completion-rate
  Scenario: Completion rate percentage is correctly calculated
    Then the analytics panel shows a completion rate of "60% Complete"
    And a visual progress bar is displayed

  # --------------------------------------------------------------------------
  # KAN-81: Export Tasks to CSV
  # --------------------------------------------------------------------------

  @kAN-81 @export @csv @smoke
  Scenario: Export all tasks to CSV downloads a file with correct columns
    When I click the "Export CSV" button
    Then a CSV file is downloaded
    And the CSV file contains the header columns: "id, title, description, priority, status, due_date, created_at"
    And the CSV file contains 10 data rows

  @KAN-81 @export @csv @filtered
  Scenario: CSV export respects active status filter
    Given I have selected "Pending" from the Status filter
    When I click the "Export CSV" button
    Then the downloaded CSV file contains only tasks with status "pending"

  @kAN-81 @export @csv @empty
  Scenario: Export when no tasks exist produces header-only CSV with a toast message
    Given no tasks exist in the system
    When I click the "Export CSV" button
    Then a CSV file is downloaded containing only the header row
    And a toast message "No tasks to export" is displayed

  # --------------------------------------------------------------------------
  # KAN-82: Export Tasks as JSON
  # --------------------------------------------------------------------------

  @KAN-82 @export @json @api
  Scenario: GET /api/tasks/export?format=json returns JSON array
    When I call GET "/api/tasks/export?format=json"
    Then the response Content-Type is "application/json"
    And the response body is a JSON array of 10 task objects
    And each task object contains fields: "id, title, description, priority, status, due_date, created_at"

  @KAN-82 @export @csv @api
  Scenario: GET /api/tasks/export?format=csv sets correct response headers
    When I call GET "/api/tasks/export?format=csv"
    Then the response Content-Type is "text/csv"
    And the response header "Content-Disposition" is "attachment; filename=tasks.csv"
