# ============================================================================================
# Feature: Sort Tasks by Priority or Due Date
# Jira Story: KAN-76
# Epic: KAN-73 - Due Dates & Priority Management
# ============================================================================================

Feature: Sort Tasks by Priority or Due Date
  As a task owner
  I want to sort my task list by priority or due date
  So that I can quickly identify the most urgent tasks

  Background:
    Given the Task Manager application is running
    And I am on the Task Manager home page
    And the following tasks exist in the system:
      | title                     | priority | due_date   |
      | Critical security patch   | Critical | 3 days away |
      | High priority release     | High     | 5 days away |
      | Medium feature work       | Medium   | 10 days away |
      | Low priority cleanup      | Low      | 20 days away |

  # --------------------------------------------------------------------------
  # KAN-76: Sort by Priority
  # --------------------------------------------------------------------------

  @KAN-76 @sort @priority @smoke
  Scenario: Sort tasks by Priority descending (Critical to Low)
    When I select "Sort by: Priority" from the sort dropdown
    Then the first task in the list has priority "Critical"
    And the second task in the list has priority "High"
    And the third task in the list has priority "Medium"
    And the fourth task in the list has priority "Low"

  @KAN-76 @sort @due-date @smoke
  Scenario: Sort tasks by Due Date ascending (soonest first)
    When I select "Sort by: Due Date" from the sort dropdown
    Then the first task in the list is "Critical security patch"
    And the last task in the list is "Low priority cleanup"

  @KAN-76 @sort @ui
  Scenario: Sort dropdown is visible and contains expected options
    Then the sort dropdown is visible on the page
    And the sort dropdown contains option "Sort by: Priority"
    And the sort dropdown contains option "Sort by: Due Date"

  @KAN-76 @sort @defaults
  Scenario: Default sort order is by creation date (newest first)
    Then the task list is sorted by creation date by default
