# VISTARA

Seat booking for football, cricket and F4 racing: walk the venue in 3D, see the view from a seat, then book it.

## Run it

Needs Node 22.18 or newer.

```bash
npm install
npm run dev
```

Website: http://localhost:5173 · API: http://localhost:3000/api

Single server (what you deploy): `npm run build && npm start`, then open http://localhost:3000

## Layout

| Folder | What is in it |
| --- | --- |
| `apps/web` | React + TypeScript website; 3D venues in `public/venues` |
| `apps/api` | Express + TypeScript server, SQLite or PostgreSQL |
| `apps/api/data/venues` | every block, row, seat and price, generated from the 3D venues |
| `packages/shared` | types and coupon rules used by both |
| `tools` | seat extraction and browser test |

## Features

- Events by sport and city, search, seat list and 3D seat picking
- 10-minute seat holds; a seat cannot be sold twice
- Live seat updates, coupons, QR tickets, find my order
- Login by 6-digit code (email or phone), Google, Apple, or password
- Organiser dashboard: takings, refunds, event cancellation, gate check-in

## Tests

```bash
npm test                                   # API on SQLite
DATABASE_URL=pglite://memory npm test      # API on PostgreSQL
npm run build && npm start                 # then, in another terminal:
node tools/e2e.mjs                         # books a seat of each sport in Chrome
```

After editing seats in a 3D venue, run `npm run seats` and delete the database so it is seeded again.

## Login

Email codes work out of the box; without `RESEND_API_KEY` the code is shown on screen, only to a browser on the same computer and never in production.

Google, Apple and real SMS use Firebase. Add the four `VITE_FIREBASE_*` values to `.env`, enable Google, Apple and Phone under Authentication > Sign-in method, then restart. Apple also needs a paid Apple Developer account.

## Organiser access

Set `ADMIN_EMAILS` in `.env`, register with that email, and open the verification link.

## Not done yet

- Payments are a demo; no money is taken. Razorpay needs API keys and a change in `apps/api/src/lib/payments.ts`.
- Concerts and a waiting list are not built.
- Live updates and rate limits are kept in memory, so run a single server instance. Serverless hosting such as Vercel does not suit this.
- Teams, leagues and prices are sample data.

## Deploy on Vercel

The whole site deploys from the repo root (`vercel.json`): the React app is static and the API runs as one function (`api/index.js`).

1. Create a free PostgreSQL database (Neon, Supabase or Vercel Postgres) and copy its connection string.
2. In Vercel: Project Settings > Environment Variables, add
   - `DATABASE_URL` the connection string
   - `NODE_ENV` = `production`
   - `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`
   - optional: `RESEND_API_KEY` (email codes), `ADMIN_EMAILS`
3. Framework preset "Other", root directory = repo root, then redeploy. Tables and sample events are created on the first request.
4. In Firebase > Authentication > Settings > Authorized domains, add your `*.vercel.app` domain.

On Vercel, seat availability refreshes by polling every 8 seconds (no live push) and rate limits are per function instance.

### Security headers, caching and CSP

`vercel.json` also sets security headers, cache rules and a report-only Content-Security-Policy. The reasons for each CSP source, and what to edit once you have a domain (canonical URL, sitemap), are in `docs/seo.md`. Build sizes and speed-up ideas are in `docs/performance.md`.

After the first deploy run `node tools/make-sitemap.mjs https://YOUR-DOMAIN apps/web/public/sitemap.xml`, commit it and uncomment the `Sitemap:` line in `apps/web/public/robots.txt`.

## Continuous integration

`.github/workflows/ci.yml` runs on every push and pull request to `main`:

1. **verify**: `npm ci`, `npm run typecheck`, API tests on in-memory PostgreSQL (`DATABASE_URL=pglite://memory npm test`), `npm run build:vercel` (the command Vercel runs) and a `vercel.json` JSON check.
2. **e2e** (best effort, `continue-on-error`): builds the app, serves it on a temporary SQLite file, and runs `tools/e2e.mjs` in the runner's Chrome. The 3D pages need WebGL, so this job can fail on a runner without a GPU without blocking merges; screenshots are uploaded as an artifact.

Dependabot (`.github/dependabot.yml`) opens weekly npm and GitHub Actions update pull requests. No secrets are used in CI.

