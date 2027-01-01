# VISTARA design system (source of truth)

Goal: on a phone, a first-time user goes from landing page to ticket quickly and without confusion.
Fixed by the owner: colours #0D2A20, #F5B93F, #7A1E3C, #EEF1EB and the fonts Archivo and Spline Sans. Nothing here overrides them.

## 1. Colour tokens

| Token | Value | Use |
|---|---|---|
| `--ink` | #0D2A20 | headings, body text on light, dark surfaces (header, footer, hero) |
| `--gold` | #F5B93F | the one primary button per screen, key highlights on dark |
| `--wine` | #7A1E3C | destructive actions (cancel event, refund, release seats), error text and borders |
| `--mist` | #EEF1EB | page background |
| `--white` | #FFFFFF | cards, inputs |
| `--ink-2` | #4B5B53 | secondary text on light (6.3:1 on mist) |
| `--line` | #D3DACF | borders and dividers on light |
| `--on-dark-2` | #B6C1B2 | secondary text on ink (8.2:1) |

Derived shades already used in the code (#06170F, #10211B) stay as darker ink surfaces.

Measured contrast (WCAG ratio):

| Pair | Ratio | Verdict |
|---|---|---|
| ink on gold | 8.7 | pass (button text) |
| gold on ink | 8.7 | pass |
| white on ink | 15.3 | pass |
| ink on mist | 13.5 | pass |
| wine on mist | 8.9 | pass |
| white on wine | 10.1 | pass |
| gold on wine | 5.7 | pass |
| ink-2 #4B5B53 on mist | 6.3 | pass |
| #7A897F on #06170F (footer) | 5.0 | pass; never use it on light backgrounds (3.2:1 on mist) |
| **#CFD6D1 on #5B6A62 (taken seats)** | **3.85** | **fail: taken-seat label colour must change** |
| **gold on mist** | **1.6** | **never use gold as text or icon on light backgrounds** |

Gold is a fill, never a text colour on light. Error and success are never shown by colour alone (always an icon or words as well).

## 2. Type
Headings Archivo (700), body and UI Spline Sans (400/500/600). Base 16px, line-height 1.5, headings 1.15.
Scale (rem): 0.875 small (never below 14px for information), 1 body, 1.125 lead, 1.5 h3, 2 h2, clamp(2rem, 6vw, 3.5rem) h1.
Numbers in prices and timers use tabular figures (`font-variant-numeric: tabular-nums`).

## 3. Space, shape, layout
- Space scale (px): 4, 8, 12, 16, 24, 32, 48, 64.
- Radius 8 (inputs, buttons), 12 (cards), 999 (chips).
- Container `.shell`: max 1200px, 16px side padding on phones, 24px from 768px.
- Mobile first. Breakpoints 640 and 1024. No fixed pixel widths. No sideways page scroll at 320px.
- Sticky bottom bars reserve space with `padding-bottom` and respect `env(safe-area-inset-bottom)`.

## 4. Components

**Button** (`.btn`): min height 44px, min width 44px, padding 12px 20px, radius 8, weight 600.
- `btn-gold` = primary. Exactly one per screen (per step). Ink text on gold.
- `btn-dark` = secondary, `btn-light` = outline on dark, `btn-ghost` = text link style.
- `btn-danger` = wine fill, white text, always followed by a confirm dialog.
- States: hover (darken 6%), active (translateY 1px), disabled (50% opacity, `aria-disabled`, says why nearby), busy (spinner plus label "Holding seats…", the button stays the same width).

**Focus**: every interactive element gets `:focus-visible { outline: 3px solid var(--gold); outline-offset: 2px; }` on dark surfaces and `outline: 3px solid var(--ink)` on light ones. Never `outline: none` without a replacement. (Today: zero focus styles.)

**Touch targets**: 44×44px minimum with 8px gaps. Small visual elements (seat dots) get an invisible hit area of 44px or a zoom-to-select pattern.

**Field**: visible label above (never placeholder-only), 44px input, helper text under it, inline error under it in wine with an icon and `role="alert"`, `aria-describedby`, `inputmode` and `autocomplete` set (email, tel, cc-number, cc-exp, cc-csc, given-name, family-name). Validate on blur, re-validate on change once an error has shown.

**Chip** (filters): 44px high, selected = ink fill and white text, `aria-pressed`.
**Card**: white, 1px `--line` border, radius 12, whole card is one link target when it goes to one place.
**Steps**: 4 steps. On phones it is a single line "Step 2 of 4: Pick your seats" with a thin progress bar. On desktop the four pills.
**Alert** (`.note`): success (ink border), error (wine border and icon), info. Always has text, never only colour.
**Empty state**: a sentence saying what is missing, why, and one action ("Clear filters").
**Loading state**: skeleton blocks the same size as the content (no layout jump), `aria-busy="true"`. Plain text "Loading…" is not used.
**Error state**: what happened in plain words, what the user can do, a Retry button.
**Confirm dialog**: `<dialog>`-style modal, focus moved in and restored, Esc cancels, the safe action is the default and the destructive one is named with its effect ("Release 2 seats").
**Sticky pay bar** (mobile and 3D view): bottom fixed bar with seat count, total and the one primary button. Lives inside full screen too.
**Toast**: bottom, `role="status"`, 4 seconds, never the only place an error appears.

## 5. Motion
150–250ms ease-out for state changes, transform and opacity only. `@media (prefers-reduced-motion: reduce)` turns all non-essential animation and smooth scrolling off.

## 6. Accessibility rules (every page)
Contrast 4.5:1 for text, 3:1 for large text and UI borders. Visible focus. Keyboard reachable in reading order. One `h1` per page. Landmarks (`header`, `nav`, `main`, `footer`) and a "Skip to content" link. Page `<title>` changes per route. Images have alt text or `alt=""`. Live regions for holds, timer warnings and errors.

## 7. Copy rules
Plain words, no jargon. Plurals handled ("1 seat", "2 seats"). Prices always with ₹ and thousands separators. Button labels say what happens ("Hold 2 seats and pay ₹38,500"). No fake ratings, urgency, countdown marketing, speakers or sponsors.

## 8. Every screen has these five states
Loading, empty, error, success, and the normal one. The checklist tracks them.

## 9. Out of scope (do not change)
API, database, seat data and 3D rendering logic. In `public/venues` only the surrounding controls (buttons, panels, overlays, load/failure states) may change.
