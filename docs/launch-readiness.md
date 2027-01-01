# Launch readiness: what "real-world ready" still needs

Status key: **Done**, **Me** (I can build it now), **You** (needs your account, key or decision first).

| # | Area | Today | To be ready | Who |
|---|---|---|---|---|
| 1 | **Real payments** | Demo only, card 4242 always works | Razorpay: create the order on the server, verify the payment signature, handle the webhook, refund through Razorpay, keep the seat hold until paid. Test mode first. | Me, after **You** create a Razorpay account and send test keys |
| 2 | **Email** | Codes and receipts are printed in the server log | Resend: login codes, receipts with the ticket link, refund notices. Needs a sending domain. | **You** (Resend key + domain), then Me |
| 3 | **Rate limits and live seats on Vercel** | In memory, reset on every cold start | Store limits in Postgres; seat updates already poll every 8 s | Me |
| 4 | **Secrets and security** | Neon password was pasted into chat; no CSP | Rotate the Neon password, add a Content-Security-Policy, lock CORS, audit admin actions, cookie flags check, dependency audit | **You** (rotate), Me |
| 5 | **Fake data in production** | 7 seeded events and a believable share of seats marked sold | Production mode: no fake sold seats, events created by organisers, seed only venues and seat maps | Me |
| 6 | **Organiser tools** | Events come from a seed file | Create and edit events, prices, sales on/off and refunds in the admin page | Me |
| 7 | **Legal pages** | None | Terms, Privacy, Refunds and cancellations, Contact. Needs your company name, address, support email and refund rules | **You** decide, Me write |
| 8 | **Sharing and search** | No favicon (404 on every page), no meta description or share image | Favicon and app icons, page titles and descriptions, Open Graph image per sport, sitemap.xml, robots.txt, web manifest | Me |
| 9 | **Tickets** | QR on screen | Downloadable ticket, add to calendar, gate scanner page for organisers | Me (in the UX work) |
| 10 | **Performance** | 3D pages are heavy (30–70 MB of scene data in memory) | Lazy load, long cache headers on venue files and seat JSON, compress images and the GLB, a lighter mode on phones | Me |
| 11 | **Monitoring** | None | Error tracking (Sentry), uptime check on /api/health, structured logs | **You** (Sentry account), Me |
| 12 | **Database changes** | Schema runs at every start | Versioned migrations, backups (Neon branches), a staging branch | Me |
| 13 | **Tests and CI** | 11 API checks, a booking click-through (manual) | GitHub Actions: type check, API tests, build, the booking test on every push | Me |
| 14 | **Domain and HTTPS** | *.vercel.app | Custom domain on Vercel, then add it to Firebase's authorized domains | **You** |
| 15 | **Login** | Email code works; Google untested; SMS blocked; Apple needs a paid account | Enable India SMS in Firebase (and the Blaze plan for real SMS), test Google end to end | **You**, then Me |
| 16 | **Accessibility and UX** | Audit done, fixes in progress (`docs/ux-checklist.md`) | Finish all 12 rows, plus animation (added in `styles/motion.css`, off for reduced-motion users) | Me, running now |
| 17 | **Concerts, waiting list** | Not built | Fourth category and a waiting list for sold-out events | Me, later |
