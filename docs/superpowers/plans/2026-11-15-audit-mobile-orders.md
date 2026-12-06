# Mobile inventory and order clarity implementation plan

Implement the next audit priorities using the existing components and theme.

**Goal:** Make mobile stock work practical and order progress meaningful without
changing permissions, stock calculations, financial totals, or API contracts.

**Architecture:** Keep inventory rows and filters in the current workbench.
Adapt the same table into mobile cards, with optional additional columns.
Use a separate line-completion model for order progress and CSV presentation.
Reuse `AccessibilityDialog` for order details and existing mutation handlers.

**Tech stack:** Next.js 16.4.3, React 19, CSS modules, Vitest, and Playwright.

## Tasks

The selected scope covers audit items 3, 13, 15, 22, and 23.

- [x] Add regressions for mixed-unit order progress, overdue dates, explicit
  order opening, reset controls, single-page pagination, and mobile navigation.
- [x] Add a mobile navigation disclosure while retaining desktop collapse,
  language controls, routes, permissions, and sign-out behavior.
- [x] Show inventory material, quantity/unit, location, and company status as
  mobile cards. Keep financial/category fields available in additional columns.
  Compact mobile KPIs/actions and add filter reset without changing data scope.
- [x] Present order progress as completed and partially received lines. Keep
  financial totals unchanged. Align sorting and CSV with the displayed meaning.
- [x] Open order details from an explicit number button, reuse accessible modal
  focus handling, expose the permitted next action, and mark overdue open orders.
- [x] Verify focused and full unit/API tests, typecheck, lint, production build,
  desktop/mobile EN/FR browser behavior, and disposable operational acceptance.
  Inspect screenshots and request independent review.

## Boundaries

No backend filtering, schema, billing, membership, or legal changes are needed.
Overdue labels describe visible Sent/Partial orders; no misleading filter over
only the current server page is introduced. Existing CSV fields remain available
except that the Progress column explicitly represents completed lines.

## Execution notes

The implementation retains the company/current-page scope of inventory metrics.
Alert KPI buttons clear the location filter but preserve the search and server
page. Only Reset filters resets the server page.

Independent review found invisible mobile header controls and modal feedback
outside the focus trap. Both are fixed and covered by regressions. Order details
retain a wide desktop card and an internally scrolling line table. Status errors
appear beside the action, including for long mobile orders. Receipt entry now
receives focus and returns it to its trigger when dismissed.

Disposable acceptance covers 47 distinct scenarios across batches. Initial runs
exposed stale test expectations for separate quantity/unit cells, mobile export
disclosure, and the safe HTTP 403 message; those expectations are corrected.
The final 17 scenarios pass, including both new desktop/mobile dialog recovery
tests. Temporary database containers are stopped.

## Final verification

The completed batch is local and has not been deployed.

- Unit/API: 125 files, 673 tests pass.
- Browser: all 34 scenarios pass on Windows and Linux, including EN/FR mobile
  navigation, sorting, reset, keyboard focus, order details, and long-order errors.
- Disposable acceptance: 47 distinct scenarios pass across the documented runs,
  with 231 SQL assertions and stopped temporary containers.
- Production build and typecheck pass. Lint reports no errors and three existing
  warnings outside the changed behavior.
- Desktop/mobile screenshots are inspected. Public/member visual baselines
  remain unchanged; no baseline updates are required.
- Independent review findings are fixed and verified.
