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

- `/patient`, the 14-day chart. axe cannot determine the background of SVG text. The legend labels are pain `#1d4ed8` (6.70:1), fatigue `#b45309` (5.02:1) and mobility `#047857` (5.48:1), and the axis labels are `#334155` (10.35:1), all on white. All of them meet AA (4.5:1). The chart is hidden from screen readers and has a text summary. (From U3.1 the patient's chart is three charts with no legend; see "Patient charts (U3.1)" below.)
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

## Colour tokens (U1.1)

From U1.1 the web app's colours come from named tokens in `apps/web/src/app/globals.css` (Tailwind 4 `@theme`), and its buttons from three shared styles: `button-primary`, `button-secondary` and `button-secondary-sm`. The tokens hold Tailwind 4 palette values in `oklch`; the build writes an sRGB fallback beside each one, and the ratios below were computed from those sRGB values with the WCAG 2.1 formula. As a check on the method, ink on white comes out at 17.83:1, against the 17.84:1 measured for the page headings in DevTools in S6.2.

| Pair | Ratio | Needs |
|---|---|---|
| Body text: `ink` (#0f172b) on white | 17.83:1 | 4.5:1 |
| Hints and secondary text: `muted` (#314158) on white | 10.36:1 | 4.5:1 |
| Primary button text: white on `primary` (#193cb8) | 8.82:1 | 4.5:1 |
| Primary button on hover: white on `primary-hover` (#1c398e) | 10.37:1 | 4.5:1 |
| Links: `primary` on white | 8.82:1 | 4.5:1 |
| Secondary button on hover: `ink` on `secondary-hover` (#f1f5f9) | 16.28:1 | 4.5:1 |
| Selected score tile: white on `ink` | 17.83:1 | 4.5:1 |
| Errors and alert text: `danger` (#9f0712) on white | 8.36:1 | 4.5:1 |
| "No check-in" badge text: `warning` (#7b3306) on `warning-surface` (#fffbeb) | 8.73:1 | 4.5:1 |
| Emergency banner text: `ink` on `warning-surface` | 17.19:1 | 4.5:1 |
| Input and button outline: `border` (#62748e) on white | 4.76:1 | 3:1 (non-text) |
| Alert and error outline: `danger` on white | 8.36:1 | 3:1 (non-text) |
| Banner and badge outline: `warning-border` (#b75000) on `warning-surface` | 4.87:1 | 3:1 (non-text) |
| Banner outline against the page: `warning-border` on white | 5.05:1 | 3:1 (non-text) |
| Focus ring: `focus` (#1d4ed8) on white | 6.70:1 | 3:1 (non-text) |
| Table rules and box outlines: `line` (#cad5e2) on white | 1.49:1 | none (decorative) |

Disabled buttons (60% opacity, only while a request is in flight) are exempt from the contrast requirement. The chart colours did not change; they now come from one module, `apps/web/src/lib/chart-colors.ts`, and their ratios are in the S6.1 section above.

**Findings and fixes:** none. Every pair with a requirement passes.

## Page background and cards (U1.2)

From U1.2 the page behind the content is `page` (slate-50, #f8fafc) and each section sits on a white card (`surface`), so every pair in the U1.1 table still applies inside cards and the header. These pairs are the ones drawn directly on the page background, computed the same way:

| Pair | Ratio | Needs |
|---|---|---|
| Headings and text on the page: `ink` on `page` | 17.04:1 | 4.5:1 |
| Login description: `muted` on `page` | 9.90:1 | 4.5:1 |
| Links on the page ("See all your check-ins", "Back to your patients"): `primary` on `page` | 8.43:1 | 4.5:1 |
| "Try again" outline on the page: `border` on `page` | 4.55:1 | 3:1 (non-text) |
| Emergency banner outline on the page: `warning-border` on `page` | 4.82:1 | 3:1 (non-text) |
| Focus ring on the page: `focus` on `page` | 6.41:1 | 3:1 (non-text) |
| Card outline on the page: `line` on `page` | 1.42:1 | none (decorative: each card's heading says what it is) |

**Findings and fixes:** none. Every pair with a requirement passes. At 390 px no page scrolls sideways (`/login`, `/patient`, `/patient/history`, `/clinician`, a patient record), and wide tables still scroll inside their own container, now inside a card.

## Loading placeholders, banner icon and login spacing (U1.4)

- **Loading placeholders.** The "Loading…" lines became grey outlines (`line` at 60% opacity). The outlines are hidden from screen readers (`aria-hidden`), so they carry no contrast requirement; each one sits in a `role="status"` region whose visually hidden text is the old loading message, so screen readers hear the same words as before. The pulse is `motion-safe` only: with reduced motion requested the outlines stay still.
- **Emergency banner icon.** A warning triangle in `warning` on `warning-surface` (8.73:1, the badge text pair above). It is decorative (`aria-hidden`, no `<title>`): the banner's words are unchanged and carry the message, and the icon adds no text to the page, which test 16 checks on `/patient`.
- **Login error line.** The `alert` region stays in the page at all times, so errors are still announced. While it is empty it is visually hidden with `sr-only`, which keeps it in the accessibility tree but out of the layout, so the gap above Sign in is the form's usual 16 px instead of 56 px.
- **Tab titles.** A patient record's tab title starts with its `patientRef` ("SC-0003 · Patient record · StrideCheck"), so screen reader users and anyone with several records open can tell the tabs apart. It never includes the patient's name.
- **Not-found page.** Its own `main` (for the skip link), an `h1` "Page not found" and a link to the home page.

**Findings and fixes:** none. Test 18 (axe on `/login`, `/patient` and `/clinician`) is green.

## Score tiles (U2.1)

Each score from 0 to 10 is a tile that is the radio's label. The radio is still the real input: transparent, covering the whole tile, so the arrow keys, the radio's name ("0" to "10") and clicks and taps all work as before, and Playwright's `check()` in test 16 lands on it. Every pair below is already in the U1.1 table:

| Pair | Ratio | Needs |
|---|---|---|
| Score number on an unselected tile: `ink` on white | 17.83:1 | 4.5:1 |
| Tile outline: `border` on white | 4.76:1 | 3:1 (non-text) |
| Selected tile, number and tick: white on `primary` | 8.82:1 | 4.5:1 |
| Selected tile on hover: white on `primary-hover` | 10.37:1 | 4.5:1 |
| Selected tile against the card: `primary` on white | 8.82:1 | 3:1 (non-text) |
| Focus ring round a tile (2 px outside it, on the card): `focus` on white | 6.70:1 | 3:1 (non-text) |
| End labels ("none", "worst imaginable"): `muted` on white | 10.36:1 | 4.5:1 |

- **Selected is not colour alone:** the selected tile is filled and shows a tick. The tick is hidden from screen readers, which announce the radio as checked.
- **Keyboard focus** shows as the 3 px focus ring round the tile when its radio has keyboard focus (`:focus-visible`); a mouse click selects without a ring. Checked with Playwright: Tab reaches each group, the arrow keys move and select within it, Tab goes on to the next group.
- **End labels** show under 0 and 10, outside the radio labels, and are hidden from screen readers. The sentence "0 means none, 10 means worst imaginable." is still the group's description (`aria-describedby`), now visually hidden, so screen readers hear the end labels once and sighted users see them once.
- **Size:** tiles are 44 px tall at every width. Measured widths: 57 px at 1280 px, 45 px at 640 px (11 in a row), 49 px at 390 px (two rows, 0 to 5 and 6 to 10; 46 px with the error border), 44 px at 360 px. No page scrolls sideways at 360 or 390 px.

**Findings and fixes:** none. Test 18 (axe on `/patient` with the form showing) is green.

## Patient charts (U3.1)

From U3.1 the patient's 14-day chart on `/patient` is three small charts, one per scale, in the order Pain, Fatigue, Mobility: the same component and colours as the three 30-day charts on a patient record, set to 14 days.

- **No legend.** Each chart draws one scale and its `h3` heading names it, so the legend (which Recharts 3 sorted alphabetically: Fatigue, Mobility, Pain) and the dash patterns that told the lines apart are gone. Lines no longer cross or hide one another.
- **Text summaries.** Each chart has its own summary under it, in the same words as before ("Latest check-in Monday, 23 November 2026. Pain: 4, up from 3 last week."), in the same order as the charts. The graphics stay hidden from screen readers. Heading order: `h1` "Today's check-in", `h2` "Your scores over the last 14 days", an `h3` per chart, then `h2` "Your exercise plan".
- **Contrast.** The lines are the scale colours, pain `#1d4ed8` (6.70:1), fatigue `#b45309` (5.02:1) and mobility `#047857` (5.48:1) on white, and the axis labels `#334155` (10.35:1), all as recorded in S6.1. axe on `/patient` (2026-11-24, after `pnpm seed`): no violations; 57 colour-contrast items to review, all the axis labels of the three charts, which axe cannot judge on SVG (23 before, for the one chart and its legend).

**Findings and fixes:** none. Test 18 is green. The patient page is longer: the charts' card is about 930 px tall at 1280 px and 990 px at 390 px.

## Record charts and alert markers (U3.2)

On a patient record the three 30-day charts sit in one row from 1024 px (about 300 px each) and stack below that; at 390 px nothing scrolls sideways.

- **Alert markers.** A day with an open alert gets a diamond instead of the round dot, on all three charts: larger (12 px corner to corner, against a 6 px dot) and a different shape, so colour is not the only signal. It is `danger` red (`#9f0712`) with a white edge, 8.36:1 on white (3:1 needed for a graphic). When the alert is acknowledged the diamond goes at once. Patients' charts never show it: patients see no alerts (SPEC §7).
- **Key.** When at least one day is marked, a line under the charts' heading says "A diamond marks a day with an open alert; the alerts are listed under Open alerts.", in `muted` text (10.36:1), with a diamond icon hidden from screen readers. The charts stay hidden from screen readers; the alerts panel lists the same alerts in text.
- **No severe-threshold line.** Dropped at `/next-task`: the threshold lives in the `AlertRule` row, which no API route returns, so a line at 8 would have been hard-coded and could go wrong unnoticed.

**Findings and fixes:** none. Tests 13 to 18 are green; test 18 does not scan the record page (S6.1 "Limits").

## Patient list on phones and alert rows (U4.1)

On `/clinician` the columns are Patient, Open alerts, Name, Pathway, Last check-in, Latest total, Trend: Open alerts moved from last to second, matching the sort order (open alerts first). At 390 px the Patient and Open alerts columns end at 231 px, inside the 357 px the table's scrolling area shows, so both are visible without scrolling; the rest of the table scrolls inside its own container and the page does not scroll sideways. Each row header is still the `patientRef` alone.

- **Table name.** The line "Patients by concern: open alerts first, then the longest since a check-in" was a `<caption>`, which is as wide as the table, so on phones it ran off the right edge with the table. It is now a paragraph above the scrolling area, inside the same card, and wraps to the screen; it names both the scrolling region and the table through `aria-labelledby`, so screen readers announce the same name as before.
- **Alert rows.** A row with an open alert has a light red background, the new `danger-surface` token (red-50, `#fef2f2`), and a 4 px `danger` bar on its left edge, as well as the icon and "Alert (n)". The bar is an inset shadow, so it takes no width and the columns stay in line. "Alert (n)" no longer breaks across two lines on phones.

| Pair | Ratio | Needs |
|---|---|---|
| Alert text: `danger` on `danger-surface` | 7.64:1 | 4.5:1 |
| Links: `primary` on `danger-surface` | 8.07:1 | 4.5:1 |
| Body text: `ink` on `danger-surface` | 16.30:1 | 4.5:1 |
| Left bar: `danger` on `danger-surface` | 7.64:1 | 3:1 (non-text) |
| Row background: `danger-surface` on white | 1.09:1 | none (the icon, the text and the bar carry the signal) |

The "No check-in" badge keeps its own `warning-surface` background, so its ratio is unchanged. axe on `/clinician` (2026-11-25) at 390 px and 1280 px: no violations; 5 colour-contrast items to review, all the `aria-hidden` trend arrows, which axe cannot judge because they hold no letters.

**Findings and fixes:** none.

## Check-in tables: dates, totals and alert rows (U4.2)

The check-in table on `/patient/history` and on a patient record shows the shorter date, "Wed, 25 Nov 2026", in its row headers; the "View as FHIR" link's name keeps the long date ("View as FHIR, check-in of Wednesday, 25 November 2026, opens in a new tab"). The total columns say what the total is out of: "Total (out of 30)" in both tables and "Latest total (out of 30)" on `/clinician`. The table's rows now align to the top, as the patient list's do.

- **Alert rows, record only.** A check-in that raised an open alert shows the warning icon and the word "Alert" under its date, in `danger` red on white (8.36:1). The mark is inside the row header, so the row's name is "Wed, 25 Nov 2026 Alert" and screen readers hear it with each cell of the row; the icon is decorative, so nothing says "Warning Alert". When the alert is acknowledged the mark goes at once.
- **Patients see no alerts.** The patient's history never marks a check-in (SPEC §7); signed in as SC-0001, whose latest check-in raised an alert, the history page has no "Alert" text.

axe (2026-11-25): SC-0001's record at 1280 px and the history page at 390 px, no violations; neither page scrolls sideways at 390 px. Test 18 does not scan these pages (S6.1 "Limits").

**Findings and fixes:** none.

## Alert detail (U5.2)

On a patient record each open alert now shows the three scores of the check-in that raised it, as a line of plain text between the rule ("Severe score") and the check-in line: "Pain 8, fatigue 2, mobility 2", in `ink` on white (17.83:1). The scores come from the check-ins the record has already loaded; until they arrive the line is left out. No score is highlighted, so nothing relies on colour, and the page does not need the severe threshold (8). The Acknowledge buttons' names are unchanged ("Acknowledge severe score alert from Wednesday, 25 November 2026").

axe (2026-11-25) on SC-0001's record (a severe-score alert) and SC-0005's (a worsening alert) at 1280 px: no violations; neither scrolls sideways at 390 px.

**Findings and fixes:** none.

## Record summary (U5.3)

Under a patient record's heading, a short description list (`<dl>`) replaces the pathway line: "Pathway", "Started" and "Exercise plan", each a term with its value beside it, in `ink` on the page background. The start date is the London date of the patient's start, in the long form ("Sunday, 25 October 2026"); the plan is a list, one exercise per item with its daily target ("Pendulum swings: 3 times a day"), as on `/patient`. Screen readers announce the list and its terms; no card is added, so the heading order is unchanged (`h1`, then `h2` "Open alerts").

With the summary above it, the Open alerts heading starts 398 px from the top at 1280 px and 462 px at 390 px, still in the first screen. axe (2026-11-25) on SC-0003's record at 1280 px and 390 px: no violations; no sideways scroll at 390 px.

**Findings and fixes:** none.

## Patient list summary line (U5.4)

Under "Your patients", above the table's card, a summary counts the rows already loaded: "2 with open alerts", "0 with no check-in for 3 days or more" (the rows that show a badge, including "No check-ins yet") and "5 patients". It is a list, so screen readers announce three items and read each count on its own. From 640 px the counts sit on one line with small dots between them, drawn in CSS with no text, so screen readers say nothing for them; below 640 px the counts stack, one per line, without dots, so no line starts with what looks like a bullet. The text is `ink` on the page background, with no colour or icon; zero counts are shown. The counts follow the list, so after an alert is acknowledged and the list refreshes, the open-alerts count drops.

axe (2026-11-25) on `/clinician` at 1280 px and 390 px: no violations; no sideways scroll at 390 px.

**Findings and fixes:** at 390 px the line first wrapped with a dot at the start of the second and third lines, which read as bullets on two items of three; the counts now stack without dots below 640 px.

## "Show all" on long check-in tables (U5.5)

The check-in table on `/patient/history` and on a patient record shows the newest 14 check-ins, with a secondary button under it, "Show all 31 check-ins". The table's name is unchanged ("Your check-ins, newest first"). After the button, every check-in shows, the button goes, and keyboard focus moves to the date of the first row that was hidden (row 15), so a keyboard or screen reader user carries on reading where the new rows start. That cell takes focus from the script only (`tabIndex={-1}`), so it adds no tab stop: on the record the next Tab goes to that row's "View as FHIR" link. Each visit starts with 14 rows again.

- **Focus ring on the cell.** Drawn outside the cell, as elsewhere, the ring was clipped on the left by the table's scroll container and ran into the next cell's number. A focused `th` now draws its ring 3 px inside itself (`th:focus-visible` in `globals.css`), and the Date column has 8 px of left padding so the ring clears the date.

axe (2026-11-25), before and after "Show all", on SC-0003's record at 1280 px and 390 px and on SC-0001's history at 390 px: no violations; no sideways scroll at 390 px. Checked by keyboard: Tab to the button, Enter, and focus is on the 15th date with the ring visible.

**Findings and fixes:** the clipped focus ring above, fixed before the change was finished.
