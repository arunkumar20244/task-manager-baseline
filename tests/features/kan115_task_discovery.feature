# ==============================================================
# Feature File: KAN-115 - Task Discovery - Search, Filtering & Sorting
# Stories: KAN -120 (Sort), KAN-121 (Search), KAN-122 (Filter)
# Branch: feature/sdlc-enhancements
# ==============================================================

Feature: KAN-115 Task Discovery - Real-Time Search, Filtering and Sorting
  As a user managing many tasks
  I want to search, filter, and sort my task list
  So that I can surface the right tasks in seconds

  Background:
    Given the Task Manager application is running at "http://localhost:3000"
    And the database is cleaned before each scenario
    And the following tasks exist in the system:
      | title                      | status      | priority | due_date  |
      | Fix login bug              | pending     | high     | 2025-07-01 |
      | Fix payment bug            | pending     | critical | 2025-08-15 |
      | Write unit tests           | in-progress | medium   | 2025-09-10 |
      | Update README              | completed   | low      |            |
      | Review pull requests       | pending     | high     | 2025-07-20 |

  # KAN-121: Search Tasks by Keyword

  @KAN-121 @search @happy-path
  Scenario: KAN -121 - SC1 Real-time search filters matching tasks
    Given I am on the Task Manager home page
    When I type "login" in the search input field
    And I wait for the search debounce 300ms
    Then only "Fix login bug" is visible in the task list
    And the other 4 tasks are not visible
    And no page reload occurs

  @KAN-121 @search @case-insensitive
  Scenario: KAN -121 - SC2 Search is case-insensitive
    Given I am on the Task Manager home page
    When I type "LOGIN" in the search input field
    And I wait for the search debounce 300ms
    Then "Fix login bug" is still visible in the task list

  @KAN-121 @search @no-results
  Scenario: KAN -121 - SC3 No-results state for unmatched search
    Given I am on the Task Manager home page
    When I type "xyzzzzzzzzz" in the search input field
    And I wait for the search debounce 300ms
    Then the message "No tasks match your search" is displayed
    And the task list is empty

  @kAN-Stories: KAN-121 @search @clear-search
  Scenario: KAN-121 - SC4 Clearing search restores full task list
    Given I have typed "login" in the search bar and see 1 task
    When I clear the search input field
    And I wait for the search debounce 300ms
    Then all 5 tasks are displayed in the list

  # KAN-122: Filter Tasks by Status and Priority

  @KAN-122 @filter @status
  Scenario: KAN-122 - SC1 Filter by Pending status only
    Given I am on the Task Manager home page
    When I click the "Pending" filter chip
    Then only tasks with status "pending" are shown
    And the "Pending" chip is highlighted as active

  @KAN-122 @filter @status
  Scenario: KAN-122 - SC2 Filter by Completed status only
    Given I am on the Task Manager home page
    When I click the "Completed" filter chip
    Then only "Update README" is shown in the task list

  @kAN-Stories: KAN-122 @filter @priority
  Scenario: KAN -122 - SC3 Filter by High priority
    Given I am on the Task Manager home page
    When I select "High" in the priority filter dropdown
    Then only 2 tasks with priority "high" are shown

  @kAN-Stories: KAN-122 @filter @combined
  Scenario: KAN -122 - SC4 Combined filter Pending plus High priority
    Given I am on the Task Manager home page
    When I click the "Pending" filter chip
    And I select "High" in the priority filter dropdown
    Then only 2 tasks are shown

  @KAN-122 @filter @clear
  Scenario: KAN -122 - SC5 Clearing filters restores full task list
    Given the "Completed" filter is active showing 1 task
    When I click the "Clear Filters" button
    Then all 5 tasks are displayed
    And all filter chips return to their default state

  # KAN-120: Sort Tasks by Date or Priority

  @kAN-Stories: KAN-120 @sort @happy-path
  Scenario: KAN -120 - SC1 Sort by due date ascending
    Given I am on the Task Manager home page
    When I select "Due Date: Soonest" from the sort dropdown
    Then the first task in the list has due_date 2025-07-01
    And tasks are ordered by due_date ascending

  @kAN-Stories: kAN -120 @sort @priority
  Scenario: KAN-120 - SC2 Sort by priority descending
    Given I am on the Task Manager home page
    When I select "Priority: High to Low" from the sort dropdown
    Then "Fix payment bug" is the first task in the list
    And "Update README" is the last task in the list

  @kAN-Stories: KAN-120 @sort @default
  Scenario: KAN -120 - SC3 Default sort is newest first
    Given I have not changed any sort settings
    When I load the Task Manager page
    Then tasks are sorted by created_at descending
    And the most recently created task appears first