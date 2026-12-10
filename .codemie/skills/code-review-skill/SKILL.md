---
name: code-review-skill
description: "Use this skill when reviewing Git Pull Request diffs to detect security vulnerabilities, bugs, database or API contract mismatches, and code quality issues, and when posting actionable inline or summary review comments on Git."
version: 1.0.0
modes:
  - code
compatibility:
  agents:
    - codemie-code
---
# Code Review Checklist
Evaluate every changed file in the Pull Request against:
1. **Security**: SQL injection, XSS, hardcoded secrets, missing input validation.
2. **Code Quality**: Clean separation of concerns, error handling, and DRY principles.
3. **Database & API**: Proper transaction handling, status codes, and schema alignment with LLD.
Provide line-by-line actionable feedback and an overall approval status (`approved` or `changes_requested`).
