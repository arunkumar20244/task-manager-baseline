---
name: ba-requirements-skill
description: "Use this skill when analyzing an existing application codebase for functional gaps, identifying feature enhancements, or drafting structured Jira Epics, User Stories, Given/When/Then Acceptance Criteria, and technical sub-tasks."
version: 1.0.0
modes:
  - architect
  - code
compatibility:
  agents:
    - codemie-code
---
# Business Analyst & Gap Analysis Guidelines
1. Analyze the provided codebase and identify 2-3 high-value functional enhancements.
2. Structure every enhancement into:
   - **Epic**: Title, business objective, and scope.
   - **User Stories**: "As a [user], I want [action], so that [value]".
   - **Acceptance Criteria**: Given/When/Then format.
   - **Technical Tasks**: Sub-tasks for Backend, Frontend, DB, and QA.
3. Wait for human approval before calling Jira creation tools.
