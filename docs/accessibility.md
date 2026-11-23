# Accessibility

StrideCheck targets WCAG 2.1 AA (SPEC §7). This document records what was checked, what was found and what was fixed.

## Automated scan (S6.1)

`apps/web/e2e/accessibility.spec.ts` (SPEC §8 test 18) runs axe-core 4.14.0 through `@axe-core/playwright` on three pages with the WCAG 2.0 and 2.1 A and AA rules (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`). Any serious or critical violation fails the test; minor and moderate ones do not. Every run attaches the full axe results to the Playwright report. The scan runs in CI's e2e job, on pull requests to `main` and on `main`. That job runs the e2e files one at a time, in alphabetical order, so the scan sees SC-0001's check-in form before test 16 submits it.

First run, 2026-11-22, locally on seeded data five days old, so every patient on `/clinician` showed the "No check-in for N days" badge:

| Page | State scanned | Violations | Needs review |
|---|---|---|---|
| `/login` | signed out | none | none |
| `/patient` | SC-0001, today's check-in form | none | 23 colour-contrast items, all in the 14-day chart |
| `/clinician` | `dr.khan`, five patients | none | 5 colour-contrast items: the trend arrows |

**Fixes:** none needed. The first run found no violations.

**Needs review.** axe marks contrast it cannot decide as "incomplete". These items do not fail the test, so they were checked by hand against the colours in the code:

- `/patient`, the 14-day chart. axe cannot determine the background of SVG text. The legend labels are pain `#1d4ed8` (6.70:1), fatigue `#b45309` (5.02:1) and mobility `#047857` (5.48:1), and the axis labels are `#334155` (10.35:1), all on white. All of them meet AA (4.5:1). The chart is hidden from screen readers and has a text summary.
- `/clinician`, the trend arrows (↑ → ↓). axe does not judge symbols. The arrows take the page's text colour, `slate-900` (17.85:1 on white), and are hidden from screen readers. The word beside each one ("worsening", "no change", "improving") carries the meaning.

**The test is real.** Breaking the email field's label on `/login` (a mismatched `htmlFor`) made it fail with `critical label: Form elements must have labels (#email)`.

**Limits.** Automated rules catch only part of the possible WCAG failures. Keyboard use, focus order, heading order and what a screen reader reads out need the manual checks in S6.2. Not scanned: `/patient/history`, `/clinician/patients/[id]`, the check-in form's error state and the "checked in" view.

## Manual checks (S6.2)

Checked by hand on 2026-11-23, locally after `pnpm seed`, in Chrome 157 on macOS 15.7 with VoiceOver. Every check below behaved as expected; nothing needed fixing.

- **Keyboard only, both flows.**
  - Patient: sign in, then the check-in form (arrow keys within each scale, Space for the exercises). Submitting with a scale unanswered moved focus to the error summary, and its links reached each group. Then a complete check-in and the success message, the history page, and logging out.
  - Clinician: sign in, open a patient, acknowledge an alert, open "View as FHIR" (a new tab) and come back, then log out.
  - On every page, the first Tab reached the skip link, focus was always visible, the order followed the page, and nothing trapped focus.
- **Contrast,** with Chrome DevTools. Text, links, the red alert text, the "No check-in for N days" badge, the error messages, the focus ring and the icons all met WCAG 2.1 AA: 4.5:1 for normal text, 3:1 for large text and non-text elements. For example, the page headings are 17.84:1.
- **Heading order.** Each page has one `h1`, with `h2`s below it and no skipped levels.
- **Chart summaries,** with VoiceOver. The patient's 14-day chart and the three charts on a patient record each read out their text summary, and VoiceOver skipped the chart graphics.

**Findings and fixes:** none.
