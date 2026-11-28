# TESTING TDD IMPLEMENTATION PLAN

This plan prioritizes testing the missing core components, including the pricing flow, specific integrations, and main orchestrator components (`Sidebar` and `NoteEditor`), using a strict Test-Driven Development (TDD) workflow and characterization testing.

## Prioritized Test Matrix

| Priority | Target | Test Type | Coverage & Expected Behavior | Status |
| :--- | :--- | :--- | :--- | :--- |
| **High** | `src/components/pricing/PricingCard.tsx` | Component Test | - Renders plan details, features, and correct CTA buttons.<br>- Triggers selection callback on click. | `[x] DONE` |
| **High** | `src/components/pricing/ComparisonTable.tsx` | Component Test | - Renders comparison matrix correctly.<br>- Checks/crosses render for respective plan tiers. | `[x] DONE` |
| **High** | `src/components/pricing/CompetitorComparison.tsx` | Component Test | - Renders competitor data accurately.<br>- Highlights Satset advantages. | `[x] DONE` |
| **High** | `src/components/integrations/ObsidianSyncCard.tsx` | Component Test | - Renders sync status (connected/disconnected).<br>- Displays setup instructions or action buttons. | `[x] DONE` |
| **Medium** | `src/components/NoteEditor.tsx` | Integration Test | - Orchestrates child toolbar and editor components.<br>- Handles generic save/edit prop callbacks. | `[x] DONE` |
| **Medium** | `src/components/Sidebar.tsx` | Integration Test | - Orchestrates SidebarHeader, Filters, and List.<br>- Responsive toggling behavior validation. | `[x] DONE` |

## Mocking & Integration Strategy

1. **Clipboard API**: Stub `navigator.clipboard` to track copy interactions.
2. **IntersectionObserver**: Global stub inside JSDOM to support scrolling sentinel triggering.
3. **useVirtualizer**: Stub TanStack virtualizer to return simple linear items arrays in test environments so DOM renders fully.
4. **Supabase Functions**: Standard mock triggers for Edge Functions invokes.
5. **Helmet Context**: Wrap SEO tests inside `<HelmetProvider>` wrapper.
