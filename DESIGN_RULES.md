# Design rules — unslopping the Road Ready UI

Source: @gkurttech, "How to unslop your UI, part 1 — 10 things that make an interface look AI-generated, and how to fix each one" (https://x.com/gkurttech/status/2136014514784989589). Henry's directive, 24 Dec 2026: every interface we build or improve follows these ten rules.

## The ten rules

1. **No colored left borders.** No accent bar on the left of a card, row, callout or alert. Use spacing, weight, a neutral border or a plain background instead.
2. **Delete extra text.** Cut every word that does not help the learner act or understand: helper sentences that repeat the label, eyebrows, subtitles under headings, "please note", filler.
3. **Never nest modals.** One layer only: inline expansion, a popover, a separate view or a sheet — never a dialog opened from inside a dialog.
4. **Write plain copy.** Short, concrete, human words. No jargon, no marketing voice, no "seamlessly", "effortlessly", "unlock", "supercharge", no exclamation marks. Say what the thing does and what happens next.
5. **Critique it, then delete more.** After the first pass, review the screen like a picky designer: name what is unnecessary and remove it. Repeat until nothing is left that does not earn its place.
6. **Badges are for exceptions.** Status pills, chips and badges only for the unusual state (e.g. "Offline", "Reference basis"), not for every row. Normal states are plain text; a badge on everything means nothing.
7. **No layout shift.** Reserve space for images, fonts, async data and banners so nothing jumps when content loads or state changes.
8. **Make the full row clickable.** A list row is one target — the whole row is the link or button (with hover/focus state), not a small "View" button repeated on the right.
9. **Study real apps.** Copy the patterns of real, well-made products in the niche (Linear, Stripe, Notion, Vercel, Apple) — spacing, type scale, table density, empty states — instead of inventing a look.
10. **Use one skeleton.** One loading skeleton style across the app (same shape language, same shimmer or none, same radius), matching the real content's layout — not a different placeholder per screen.

## How Road Ready applies them

- **Neutral borders only.** Cards, callouts and notes use a full 1px neutral border (`--line` / `--line-strong`) or spacing and weight. No `border-left` accent bars anywhere in `css/`.
- **Plain text for normal states.** Counts (weak spots, weakness groups, reported issues) are plain muted text (`.weak-count`, `.rg-count`). Pills are reserved for exceptions: `#netPill` "Offline", `.source-badge.is-basis` "Reference basis", and the quiz control pills (`#qCounter`, `#qTimer`, `#btnTTS`, `#btnFlag`, `#btnReport` — controls, not status badges). Section notes (`not a pass prediction`, `calibration`, `internal`, `research`) are plain muted text (`.heading-note`); the flashcard stage (`#fcStage`) and the photo label are plain text too.
- **Full-row targets.** Weak-spot rows (`#weakList .weak-row`) and reported-issue rows (`#reportedIssues .rg-report-main`) are buttons that fill the row; the only separate action is "Withdraw" on a report. Topic cards, mastery rows, commute items and setup rows are already full-row buttons.
- **No layout shift.** `#netPill` overlays the topbar instead of resizing the brand. Fonts are system fonts (no `@font-face`), icons are inline SVG, and every view renders synchronously from local state, so there is no async content to reserve space for. Two accepted exceptions, both rare state changes rather than load-time shifts: the cross-tab warning `#tabStaleBanner` stays in normal flow because a fixed overlay covers the quiz Next button and the bottom nav (`e2e/cross-tab-guard.spec.js` caught it), and the install row in Settings appears only when the browser offers installation.
- **One skeleton: none.** Road Ready has no loading skeletons because no view waits on the network — practice, exams, flashcards, review and progress all render synchronously from `localStorage`. The only async content is the one-time Great Britain bank download, which shows a plain text status line. If a future view ever needs a placeholder, it uses one skeleton style matching the final layout, documented here.
- **No nested modals.** `#onboarding` is the only modal (`role="dialog" aria-modal="true"`). The report-a-problem pane is inline inside the quiz card; hazard intro, verdict and results are in-view overlays; settings is a view, not a dialog.
- **Plain copy.** No "unlock", no exclamation marks, no jargon. Setup says "Pick a topic, or start a mixed set."; the study survey says "Rate all N topics to start the baseline exam".

## Audit (24 Dec 2026)

| # | Rule | Before | After |
|---|---|---|---|
| 1 | No colored left borders | `css/styles.css` `.case-card` `border-left-width: 4px`, `.today-plan .plan-noticed` `border-left: 3px`, `.cm-learn` `border-left: 2px`, `.rg-rule-note` `border-left: 2px` | Left bars removed; callouts use a full neutral border or plain spacing |
| 2 | Delete extra text | `index.html` `#setupSub` default, Drive Log subtitle, guide subtitle, finder hint, sources-entry paragraph, sources view-sub, settings-launch note, settings view-sub, report-pane helper, evidence note; `js/review-ui.js` reported-issues why | Defaults removed or trimmed to one fact; reported-issues why deleted; weakness-group one-liners kept (they explain the category) |
| 3 | Never nest modals | Compliant | Unchanged |
| 4 | Write plain copy | `js/study-ui.js` "unlock the baseline exam"; `js/app.js` "drill smart with adaptive mix"; `index.html` default "You passed!" | "start the baseline exam"; "Pick a topic, or start a mixed set."; "Results" |
| 5 | Critique it, then delete more | — | Second pass: removed unused `.badge` CSS, the redundant reported-issues why and the repeated "Practice this question" button (the row is the target) |
| 6 | Badges only for exceptions | `badge warn` counts in `js/review-ui.js` and `#weakBadge`; `beta-pill` headings; `#fcStage` stage pill; `photo-badge`; `source-badge` on every source | Plain text counts, `.heading-note`, `.stage-label`, `.photo-label`, plain `.source-badge`; only `.is-basis` keeps a pill |
| 7 | No layout shift | `#tabStaleBanner` in normal flow; `#netPill` in the topbar flex row | `#netPill` is an absolute overlay in the topbar; the `#tabStaleBanner` overlay was tried and reverted because it covered the quiz Next button and the bottom nav (`e2e/cross-tab-guard.spec.js`), documented as an accepted exception |
| 8 | Make the full row clickable | `#weakList` static rows; `#reportedIssues` small "Practice this question" button | Weak rows are buttons that start that topic's practice; report rows are buttons that open the question (Withdraw stays a button) |
| 9 | Study real apps | — | This file; patterns follow Linear/Stripe/Notion conventions: neutral borders, plain-text counts, full-row targets, overlay banners |
| 10 | Use one skeleton | Compliant by absence | Documented above: no skeletons, synchronous render; one style if ever needed |


## Design pass (29 Dec 2026) — the design bar and unslop part 5

Sources: Henry, 29 Dec 2026 — "Build beautiful UI like this in all apps" (reference pack: docs/ui-references.md on the Captain's drive) and @gkurttech's "unslop your UI, part 5" (https://x.com/gkurttech/status/2137800281685471526).

| Bar / rule | Before | After |
|---|---|---|
| One accent colour per screen | monochrome: primary CTA and goal bar were white text tokens | `--brand: #f0b429` (hazard-lamp amber) + `--brand-ink: #17130a`; applied to `.btn.primary` and `.dg-bar-fill` only |
| Big numerals | stat numerals 20px, hazard verdict 34px | 28px / 44px, weight 800, tabular numerals |
| Real materials, soft shadows | cards had only a 1px inset top edge | `--shadow-card` — two-layer soft shadow per theme (dark `0 1px 2px / 0 10px 24px`, light softer) on `.card` |
| One strong visual anchor | Today's plan, study progress, hazard, goal and topics all weigh the same | amber primary CTA and 28px stat numerals now carry the eye; the home screen still holds five cards (follow-up round) |
| One idea per screen | home carries plan + study progress + goal + topics | follow-up: the study-progress panel only renders when calibrated |
| No separator characters (part 5.4) | `Level 5 · 820 XP`, `Study progress · band` and other `·` separators | pending — copy is pinned by unit tests, follow-up |
| Change the default font (part 5.9) | system font stack | pending: self-hosted face would break the offline-first, zero-network budget; the numeral and spacing work carries the type |

## Dark-mode rules — 9 ways to make dark mode look less generic

Source: Luckforest (@the_luckforest), 28 Dec 2026 — https://x.com/the_luckforest/status/2137458402729009357. Henry: "Follow this" (28 Dec 2026). Road Ready ships a dark default and a light theme; the dark tokens in `css/styles.css` follow these nine rules.

| # | Rule | Before (dark theme) | After |
|---|---|---|---|
| 1 | Give your black a tint | `--bg: #0b0b0d` (near-neutral), card `#131318` | blue-tinted slate: `--bg: #0a0d12`, `--bg2: #0e1218`, `--card: #12171f`, `--card2: #171d27`, lines `#222a35` / `#3a4452` |
| 2 | Make closer things lighter | onboarding dialog and toasts used `--card` (same as page cards) | dialog and toasts use `--card2` (one step lighter) |
| 3 | Dim the sidebar | no sidebar in Road Ready | bottom nav already sits on `--bg` (darker than `--card` content) — compliant |
| 4 | Soften your colours | `--ok: #2ea043`, `--bad: #f87171`, `--warn: #fbbf24` | `--ok: #3fa55a`, `--bad: #e58585`, `--warn: #e2b955` (softer, still AA on dark cards) |
| 5 | Turn down the white | `--text: #f4f4f5` (~96% white) | `--text: #e6e7ea` (~90% white); `--accent` follows the same token |
| 6 | Use thinner text | headings 700–800 | dark theme drops the heaviest headings (`.view-title`, `.brand-name b`, `.section-title`, `.rg-title`, `.source-card-title`) one weight step to 600 |
| 7 | Dim bright images | sign art rendered at full brightness | `--img-dim: brightness(0.94)` applied to `.sign-frame svg` in the dark theme (light theme `brightness(1)`) |
| 8 | Add a thin light edge | flat cards | `--edge: rgba(255,255,255,0.06)` inset top line on `.card`, the onboarding dialog and toasts |
| 9 | Let the content add colour | monochrome app, no photos | not applicable |

Contrast after the change is checked by `e2e/axe.spec.js` in both themes (the dark tokens keep the documented AA ratios; softer status colours are lighter, so they gain headroom).
