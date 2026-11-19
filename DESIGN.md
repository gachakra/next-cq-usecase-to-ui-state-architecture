# Michi — Reference UI and UX Parity

The visual reference is the existing Nuxt-based Michi travel-planning application. The Next.js product must reproduce the reference's **actual visual appearance, layouts, responsive behavior, interactions, messaging, accessibility and artwork**, rather than inventing an alternative design language.

Use reference screenshots, product specification, design tokens, CSS, SVG and user-flow captures supplied for each feature. The Nuxt repository's DESIGN.md may be consulted for design-system facts, but its Vue implementation details are not architectural requirements.

Do not guess at missing reference states; identify what is unavailable. Where React/Next's rendering and lifecycle necessitate different implementation, preserve observable behavior and flag trade-offs for review.

Designer is permitted to work in React TSX markup and styles; application meaning, validation and server/client contract changes require Developer coordination. Assess real browser parity (desktop/mobile, focus, keyboard, errors, loading, empty/recovery) when the tools and runtime permit it.
