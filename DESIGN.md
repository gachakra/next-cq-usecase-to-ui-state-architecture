# Michi — Product UI and UX Guidelines

## Purpose and source of truth

The supplied product specifications, UI reference packages and user decisions establish the product's visual identity, content, navigation and observable behavior. Use the supplied screenshots, design tokens, static HTML/CSS, SVG artwork, fixtures and behavior specifications as evidence. A static reference is **not** a working application or a prescribed React component tree.

Preserve the established visual foundation. Any proposed design change should identify the concrete user need or inconsistency, its impact, and what remains unverified. Do not invent a new design language or silently alter established product behavior.

## Interaction and navigation

- Make primary, secondary and destructive actions understandable through labels, placement and feedback, not color alone.
- Distinguish links for navigation from buttons that perform actions. Keep meaning and keyboard behavior correct.
- Keep user flows understandable across list, detail, create and edit screens. Verify actual routes and transitions; do not invent unavailable pages.
- Treat loading, empty, error, refresh and recovery as distinct user-visible states. Check what stays interactive and what must be blocked.
- Assess repeated UI patterns for consistency, but introduce shared components, variants and tokens only when their use and meaning are supported by real screens.

## Visual consistency and accessibility

- Reproduce the reference's typography, spacing, colors, artwork, layout, responsive behavior and interaction feedback where specified.
- Check desktop and narrow viewports, text wrapping, overflow and meaningful focus visibility. Verify keyboard operation and semantic HTML.
- Preserve accessible names, status announcements and action target sizes. Design should remain usable when content is long, data is missing or an operation fails.
- Browser observations, screenshots and automated tests are distinct evidence. Do not claim actual interaction or visual validation from static markup alone.
- Identify missing reference states rather than assuming their appearance.

## Role and responsibility

The Designer can work on React TSX markup, semantic HTML, CSS and presentational layout within the approved scope. Coordinate overlapping TSX edits with the Developer. Changes to application meaning, authorization, validation, data contracts and server/client behavior need Developer coordination.

The Designer should evaluate interaction and visual design independently, document reasons and trade-offs, and report what has and has not been verified in a real browser. This document does not override repository security, publication or role-specific rules in `AGENTS.md` and `docs/agent/codex-orchestration.md`.
