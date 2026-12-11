# Travel Plan Detail — implementation record

## Scope and source

#36: read-only basic information. Accepted Reference package tree `3f677a39fa58cdbe2b58e7b30bc0b8fad47b4970` (22 original files) is retained unchanged. behavior.md is the product contract. Visit / Place, Budgeting, Edit / Update and Create success destination are excluded.

## Server Find

Existing public sample IDs were display-only strings. To make List → Detail usable under the canonical lowercase UUID v7 route boundary, assign five fixed synthetic v7 IDs and derive the existing summary from the same basic-information records. Preserve titles, dates, region names, ready and visitNames; no new Visit model. Optional description and highlights are absent / empty in these sample records, not invented from display-only UI fixtures. Created records use the same existing in-memory Store; Find prunes TTL and returns a defensive copy. No changes to capacity or Create behavior. GET /api/travel-plans/[id] validates ID/query, uses the existing independent Server Response Schema and no-store / trace, distinguishes 400 / 404 / 500. List test-only fixtures remain unchanged.

## Verification status

Implementation in progress. Runtime / Browser / independent review evidence is not yet established for this branch.
