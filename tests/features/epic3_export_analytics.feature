# Feature: [KAN-74] Task Export (CSV/JSON) & Productivity Analytics
# Jira: https://capstone2028.atlassian.net/browse/KAN-74
# Branch: feature/sdlc-enhancements

Feature: Task Export (CSV) and Productivity Analytics Dashboard
  As a task manager user
  I want to see my productivity stats and export my tasks
  So that I can track my progress and share data for external reporting

  Background:
    Given the Task Manager application is open
    And at least one task exists in the system

  Success Scenario: Analytics panel displays all required stat cards
    When I view the Task Manager dashboard
    Then the statistics panel shows a "Total" card
    And the statistics panel shows a "Pending" card
    And the statistics panel shows a "Completed" card
    And the statistics panel shows an "Overdue" card
    And the statistics panel shows a "Completion Rate" card

  Success Scenario: Stats panel updates total after a new task is added
    Given the current total task count is noted
    When I add a new task "Stats Update Text"
    Then the Total count increases by 1

  Success Scenario: Completion rate updates after marking a task as done
    Given the current completion rate is noted
    When I mark a pending task as "Done"
    Then the completion rate percentage increases

  Success Scenario: GET api/tasks/stats response has required fields
    When a GET request is sent to "/api/tasks/stats"
    Then the API responds with status 200
    And the response body contains field "total"
    And the response body contains field "completed"
    And the response body contains field "pending"
    And the response body contains field "overdue"
    And the response body contains field "completionRate"
    And the "completionRate" value is between 0 and 100

  Success Scenario: GET api/tasks/export returns text/csv with all columns
    When a GET request is sent to "/api/tasks/export"
    Then the API responds with status 200
    And the response Content-Type is "text/csv"
    And the response Content-Disposition includes "attachment"
    And the CSV header row contains "ID", "Title", "Status", "Priority"

  Success Scenario: Export respects status filter parameter
    When a GET request is sent to "/api/tasks/export?status=pending"
    Then the API responds with status 200
    And every data row in the CSV contains "pending"

  Negative Scenario: Export CSV button is disabled when no tasks match a search
    When I type "xxxxxnomatchxxxxx" in the search bar
    Then the "Export CSV" button is disabled

  Success Scenario: GET api/tasks serves JSON format for export
    When a GET request is sent to "/api/tasks"
    Then the API responds with status 200
    And the response body is a valid JSON array
