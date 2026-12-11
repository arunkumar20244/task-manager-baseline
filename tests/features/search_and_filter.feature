# ============================================================================================
# Feature: Task Search & Filtering
# Jira Stories: KAN-79 (Search by Keyword), KAN-83 (Filter by Status), KAN-84 (Filter by Priority)
# Epic: KAN-75 - Task Filtering, Search & Status-Based Views
# ============================================================================================

Feature: Task Search & Filtering
  As a task owner
  I want to search and filter my tasks by keyword, status, and priority
  So that I can quickly locate specific tasks without scrolling through the entire list

  Background:
    Given the Task Manager application is running
    And I am on the Task Manager home page
    And the following tasks exist in the system:
      | title                              | status    | priority |
      | Project kickoff planning           | pending   | High     |
      | Project requirements review        | pending   | High     |
      | Code review for feature branch     | pending   | Medium   |
      | Update release documentation       | completed | Low      |
      | Deploy to staging environment      | completed | Critical |

  # --------------------------------------------------------------------------
  # KAN-79: Search Tasks by Keyword
  # --------------------------------------------------------------------------

  @KAN-79 @search @smoke
  Scenario: Search by keyword shows only matching tasks
    When I type "project" into the search bar
    Then only 2 tasks are displayed in the list
    And all displayed tasks contain "project" in their title or description

  @KAN-79 @search @empty-state
  Scenario: Search with no matching results shows empty-state message
    When I type "xyznonexistent" into the search bar
    Then the message "No tasks match your search" is displayed
    And no task items are shown in the list

  @kAN-79 @search @clear
  Scenario: Clearing the search bar restores the full task list
    Given I have typed "project" into the search bar
    When I clear the search input
    Then all 5 tasks are displayed in the list

  # --------------------------------------------------------------------------
  # KAN-83: Filter Tasks by Status
  # --------------------------------------------------------------------------

  @KAN-83 @filter @status @smoke
  Scenario: Filter by Pending status shows only pending tasks
    When I select "Pending" from the Status filter
    Then only tasks with status "pending" are displayed
    And 3 tasks are shown in the list

  @KAN-83 @filter @status
  Scenario: Filter by Completed status shows only completed tasks
    When I select "Completed" from the Status filter
    Then only tasks with status "completed" are displayed
    And 2 tasks are shown in the list

  @KAN-83 @filter @status @reset
  Scenario: Selecting All filter restores all tasks
    Given I have selected "Pending" from the Status filter
    When I select "All" from the Status filter
    Then all 5 tasks are displayed in the list

  # --------------------------------------------------------------------------
  # KAN-84: Filter Tasks by Priority Level
  # --------------------------------------------------------------------------

  @KAN-84 @filter @priority @smoke
  Scenario: Filter by High priority shows only High priority tasks
    When I select "High" from the Priority filter dropdown
    Then only tasks with "High" priority are displayed
    And 2 tasks are shown in the list

  @KAN-84 @filter @priority @search @combined
  Scenario: Combined keyword search and priority filter works simultaneously
    When I type "review" into the search bar
    And I select "High" from the Priority filter dropdown
    Then only 1 task is displayed in the list
    And the task title contains "review"
    And the task priority is "High"
