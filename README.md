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
