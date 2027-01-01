# UX checklist (step 1: audit only, nothing fixed yet)

How this was made: every route of `apps/web` was opened in headless Chrome at 375px and 1440px on a scratch database, with a real hold, order and (for Account and Admin) a signed-in organiser session. Screenshots are in `docs/ux/before/<page>-<375|1440>.png`. Code was read for the things a screenshot cannot show (keyboard, focus, validation).
Status values: Open, Fixed, Skipped (agreed). Severity: **C** critical (blocks or endangers the task), **H** high, **M** medium, **L** low.

## Measured across all pages

| Check | Result |
|---|---|
| Sideways page scroll at 375px | none on any route (good) |
| `:focus-visible` styles in the CSS | **0 matches in 10 files**, keyboard users cannot see where they are |
| `prefers-reduced-motion` | **0 matches** |
| Taken-seat text #CFD6D1 on #5B6A62 (app.css) | **3.85:1, fails 4.5:1** (correction: an earlier draft blamed #7A897F, which is only used on the dark footer at 5.0:1 and passes) |
| Touch targets | header buttons, Apply, Release seats, Cancel, links about 32–36px; seats 30×28px |
| Skip link, landmarks, per-route page titles | none |
| Loading states | plain text "Loading…" everywhere, no skeletons |

## Rows

| # | Page (route) | Problems by severity | Status |
|---|---|---|---|
| 1 | **Header, footer, navigation, city picker, search** (all routes) | **C** No visible keyboard focus anywhere. **C** Header is about 260px tall on a phone before any content: logo, city select, search, two buttons, then a nav that wraps ("Find my order" alone on a second row). **H** No menu pattern for phones; My bookings / Log in buttons under 44px. **M** City choice is a bare `<select>` that does not say it filters events and is not reflected anywhere else. **M** Search has no clear button and no label (placeholder only). **M** Footer has only three links, no help or contact line. **L** No skip link. | Fixed (see docs/ux/after) |
| 2 | **Home** `/` | **H** First screen has a headline but no button: the one call to action is missing. **H** No still 3D seat view to show what the product is. **H** No "how it works" (3 steps). **M** Category tiles read as dead text blocks; the greyed "Concerts coming soon" tile looks clickable. **M** "Coming up" shows one event card, and the whole list repeats a gold button per card. **L** Hero sub-line is small on phones. | Fixed (see docs/ux/after) |
| 3 | **Events** `/events` | **H** On phones the filter chips sit beside the "Events" heading and wrap into it. **H** No-results state is one line with no action ("Clear filters"). **M** No sort or date filter. **M** A gold "Book tickets" button on every card means many primary buttons per screen. **M** "from ₹6,200" is tiny. **M** Loading state is blank. | Fixed (see docs/ux/after) |
| 4 | **Event** `/events/:id` | **H** Stadium picker (SVG polygons) is mouse-only: no keyboard, no roles, no labels except a hover `<title>`. **H** No sort of blocks by price or best view. **M** The four step pills wrap to three lines each on phones. **M** All blocks in a stand show the same price so choosing has no basis. **M** Two ways in (3D button and picker) with equal weight. **L** No error state if the event is missing. | Fixed (see docs/ux/after) |
| 5 | **Seats** `/events/:id/seats/:code` | **C** Seat buttons are 30×28px with 11px text. **C** On phones the grid is clipped on the right (seat 9+ cut off); the user cannot reach every seat. **H** Row prices are only in a hover tooltip, which touch users never see; the hint even says "Point at a seat". **H** No seat key (free, taken, yours). **H** The "Your seats" panel is below a 22-row grid, so the Hold button is not visible on a phone. **M** "1 seats" grammar; the 10-seat limit is silent until it fails. **M** "Other blocks" drops the chosen seats without asking. | Fixed (see docs/ux/after) |
| 6 | **3D view** `/events/:id/3d` and `public/venues` controls | **C** No sticky pay bar: the seat summary and pay button sit under the window, and are not reachable in full screen. **H** On phones the window gets under 500px of height after the header, steps and title. **H** The Full screen button sits at the bottom of a window taller than the screen, so it starts off-screen. **H** No loading state and no failure state: a blank dark box while 30,000+ seats load, and a silent blank if it fails. **H** Inside the venue the "Your seat" panel covers the scene on phones. **M** Venue controls are under 44px. **M** No hint on how to zoom and rotate on touch. | Fixed (see docs/ux/after) |
| 7 | **Checkout** `/checkout/:holdId` | **C** The timer is a small line next to the title and collides with it on 375px. **H** 5 identity fields + 3 card fields + terms: more than needed (one name, email, mobile). **H** No inline validation: only the browser's popups after pressing Pay. **H** Card number is not auto-spaced; security code is type `password` and 3 digits only. **H** Order total sits below the form on phones, away from the Pay button. **M** "Release seats" has no confirm and is a small button. **M** Coupon field, Apply and two hints crowd the summary. **M** Terms checkbox is a tiny target. **M** Country menu lists four countries. | Fixed (see docs/ux/after) |
| 8 | **Order / tickets** `/order/:orderNo` | **H** A direct visit fails for anyone who is not the buyer and shows only "Use Find my order…" with no explanation. **H** No download and no add-to-calendar. **M** "Loading…" as plain text. **M** No summary of what happens next (gates, ID). **L** "Book another event" is the only button and competes with nothing, but the tickets themselves have no actions. | Fixed (see docs/ux/after) |
| 9 | **Find order, My bookings, password** `/find-order`, `/account`, `/account/password` | **H** Find order: wrong-details error is not specific and there is no loading state. **M** My bookings: "1 seats", two identical-looking cards, "Show tickets" is a small underlined link. **M** Log out is a small button next to the email. **M** Password page has no rules shown and no show/hide. **L** No empty state text check for a user with zero bookings. | Fixed (see docs/ux/after) |
| 10 | **Login and password reset** `/login`, `/reset` | **H** `/reset` without a valid link still shows the "Choose a new password" form, with no invalid-link state. **M** Google and Apple buttons are plain text without their marks; Apple is not switched on yet and gives no hint. **M** Code entry is a single text box with no per-digit hint or resend countdown. **M** "Use a password instead" is a small link. **L** No explanation of why a phone needs Firebase SMS. | Fixed (see docs/ux/after) |
| 11 | **Admin dashboard** `/admin` | **C** Cancel event has no confirmation (destructive, affects every buyer). **C** Refunds have no confirmation. **H** Tables wrap to 4–5 lines per event name on phones; the Cancel buttons crowd the right edge. **M** No success message after an action. **M** Check-in field gives no result styling (valid / already used). | Fixed (see docs/ux/after) |
| 12 | **Page not found** `*` | **M** A single heading with no way back and no search. **L** Page title does not change. | Fixed (see docs/ux/after) |

## Shared work that the rows above depend on
Tokens, focus ring, 44px targets, field, alert, skeleton, empty/error states, confirm dialog, sticky pay bar and steps: see `design-system/MASTER.md`. They are built once, in row 1, then reused.

## Notes
- Things I could not test headless: real touch, screen-reader output, sound in the venues, Google/Apple sign-in. I will say so again in the rows where it matters.
- Not changing: API, database, seat data, 3D rendering logic. In `public/venues` only the surrounding controls and the load/failure states.
- Work happens on branch `ux-overhaul`. Nothing is pushed.
