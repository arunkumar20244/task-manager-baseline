# Feature: [KAN-75] Task Filtering, Search & Status-Based Views
# Jira: https://capstone2028.atlassian.net/browse/KAN-75
# Branch: feature/sdlc-enhancements

Feature: Task Filtering, Search and Status-Based Views
  As a task manager user
  I want to quickly find and filter tasks by keyword, status, or priority
  So that I can manage large task lists without scrolling through irrelevant items

  Background:
    Given the Task Manager application is open
    And at least one task exists in the system

  Success Scenario: Searching by keyword returns matching tasks
    Given a task with title "UniqueKeywordTask" exists
    When I type "UniqueKeyword" in the search bar
    Then only the task "UniqueKeywordTask" is displayed

  Negative Scenario: Searching with a non-existent keyword shows empty state
    When I type "zxqzxqzxqnomatch" in the search bar
    Then an empty state message is displayed containing "No tasks match"
    And a "Clear Search and Filters" button is visible

  Success Scenario: Filtering by Pending status shows only pending tasks
    Given a pending task and a completed task exist
    When I click the "Pending" status filter chip
    Then only tasks with status "pending" are visible
    And no completed tasks are visible

  Success Scenario: Filtering by Completed status shows only completed tasks
    Given a task has been marked as completed
    When I click the "Completed" status filter chip
    Then only tasks with status "completed" are visible
    And all visible tasks have strikethrough styling

  Success Scenario: Filtering by Critical priority shows only critical tasks
    Given a task with priority "critical" exists
    When I select "Critical" from the priority filter dropdown
    Then only tasks with priority "critical" are displayed
    And each visible task has a "critical" priority badge

  Success Scenario: Combined search and status filter refines results
    Given a pending task with title "CombinedFilterTask" exists
    When I type "CombinedFilter" in the search bar
    And I click the "Pending" status filter chip
    Then exactly 1 task is visible
    And the visible task is "CombinedFilterTask"

  Success Scenario: Clearing filters restores the full task list
    Given a search filter is active
    When I click the "Clear Filters" button
    Then the search input is cleared
    And all tasks are visible again

  Negative Scenario: GET/api/tasks with invalid status parameter returns 400
    When a GET request is sent to "/api/tasks?status=invalid"
    Then the API responds with status 400
    And the response body contains error message "Invalid status"
