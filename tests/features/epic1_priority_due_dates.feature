# Feature: [KAN-73] Due Dates & Priority Management
# Jira: https://capstone2028.atlassian.net/browse/KAN-73
# Branch: feature/sdlc-enhancements

Feature: Due Dates and Priority Management
  As a task manager user
  I want to assign priority levels and due dates to my tasks
  So that I can focus on what matters most and never miss a deadline

  Background:
    Given the Task Manager application is open

  Success Scenario: Create a new task with High priority and a future due date
    When I enter the task title "Launch marketing campaign"
    And I select priority "high"
    And I set the due date to a date 14 days from today
    And I click "Add Task"
    Then the task "Launch marketing campaign" appears in the task list
    And the task displays a "high" priority badge
    And the task displays the due date

  Success Scenario Outline: Priority badges render for each priority level
    When I create a task with title "Task <priority>" and priority "<priority>"
    Then the task displays a "<priority>" priority badge

    Examples:
      | priority |
      | low      |
      | medium   |
      | high     |
      | critical |

  Success Scenario: Overdue task displays overdue indicator
    Given a task "Fix production bug" exists with due date "2020-01-01" and status "pending"
    When I view the task list
    Then the task "Fix production bug" displays an overdue indicator

  Success Scenario: Sort tasks by priority high to low
    Given multiple tasks with different priorities exist
    When I select sort option "Priority: High to Low"
    Then tasks are ordered from highest to lowest priority

  Negative Scenario: API rejects invalid priority value
    When a POST request is sent to "/api/tasks" with priority "urgent"
    Then the API responds with status 400
    And the response body contains error message "Invalid priority"

  Success Scenario: Sort tasks by due date soonest first
    Given multiple tasks with different due dates exist
    When I select sort option "Due Date: Soonest"
    Then tasks with an earlier due date appear before tasks with a later due date
