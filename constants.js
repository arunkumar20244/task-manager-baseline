'use strict';

const VALID_STATUSES = ['pending', 'in-progress', 'completed'];
const VALID_PRIORITIES = ['low', 'medium', 'high', 'critical'];
const VALID_SORT_BY = ['created_at', 'due_date', 'priority', 'updated_at'];
const VALID_SORT_ORDER = ['ASC', 'DESC'];
// PRIORITY_ORDER is the single source of truth; server.js generates its ORDER BY CASE from it.
const PRIORITY_ORDER = { critical: 4, high: 3, medium: 2, low: 1 };

module.exports = { VALID_STATUSES, VALID_PRIORITIES, VALID_SORT_BY, VALID_SORT_ORDER, PRIORITY_ORDER };
