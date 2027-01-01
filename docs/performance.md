# Performance notes

Measured on 2027-01-01 after `npm run build` (`apps/web/dist`, 16 MB on disk before the image pass).

## Sizes (bytes, gzip where stated)
| Asset | Size |
|---|---|
| Main JS `index-*.js` | 360,798 (117 KB gzip) |
| Firebase auth chunks (already dynamic `import()`) | 207,623 + 50,548 + 1,377 (lazy, good) |
| CSS (one file, all pages) | 29,439 (7 KB gzip) |
| `index.html` | 2.7 KB |
| `venues/football.html` / `cricket.html` / `racing.html` | 168,126 / 299,240 / 640,002 (57 KB / 102 KB / 330 KB gzip) |
| `venues/assets/people/player.glb` | 706,096 |
| `public/images` before my pass | 19.19 MB (JPEG 15.36 MB, PNG 3.83 MB) |
| `public/images` after | 12.20 MB (-36%): JPEGs re-encoded at q80, progressive, optimized, metadata stripped (about 45% smaller each; none was wider than 1344 px, so no resize); PNGs losslessly optimized (`stadium-bg.png` 1.33 MB to 1.15 MB). Names and formats unchanged. |

## Top three findings
1. **38 of the 40 files in `public/images` are never referenced** (about 10.5 MB of the 12.2 MB): `block-*.jpg`, `seat-*-*.jpg`, `card-*.png`, `stadium-plan.jpg`. Only `overview.jpg` (StadiumPicker) and `stadium-bg.png` (`styles/index.css`, a 1.15 MB page background) are used. They cost no user bandwidth but bloat every deploy and the repo. Delete them or wire them in on purpose. If the seat photos are meant for the seat list, add them with `loading="lazy" decoding="async"` and explicit `width`/`height`.
2. **3D venue pages are big and block on the network.** `racing.html` is 640 KB (330 KB gzip) of inline script, and every page pulls `three@0.169` from jsDelivr, jspdf/qrcode from cdnjs, and a 706 KB GLB. Quick wins: (a) self-host three under `/venues/assets` with a long cache, which removes a third-party dependency and lets the CSP drop jsDelivr; (b) load jspdf/qrcode only when the user taps "download ticket" (football already does it on demand, check the other two); (c) `preload` the GLB; (d) keep the `<iframe>` `loading="lazy"` or only mount it after the user opens the 3D view.
3. **Fonts via CSS `@import`** (`src/styles/common.css` line 10) are discovered only after the CSS downloads, so text paints late. Replace it with the `<link rel="stylesheet">` in `index.html` (preconnect is already added there) or self-host the WOFF2 files (Archivo 600/700/800, Spline Sans 400/500/600) with `font-display: swap` and `<link rel="preload" as="font" crossorigin>`.

## Code splitting / lazy loading (for whoever owns `src`)
- `main.tsx` imports every page statically, so the 117 KB gzip bundle contains Admin, Checkout, Account and Venue3D for a first-time visitor on Home. Use `React.lazy` + `<Suspense fallback>` for: `Admin` (largest win, rarely used), `Venue3D`, `Checkout`, `OrderPage`, `Account`, `Login`, `Reset`, `FindOrder`, `Seats`. Keep `Home`, `Events`, `Event`, `NotFound` eager. Prefetch `Checkout` chunk when seats are added to the basket.
- Razorpay `checkout.js` should be injected only on the checkout page.
- Images in event cards/lists: `loading="lazy"`, `decoding="async"`, width/height attributes to avoid layout shift; the first hero image should be `fetchpriority="high"` instead.
- The big `stadium-bg.png` background: convert to a 1600 px JPEG/WebP (about 150 KB) or use `image-set()`.
- Venue iframe: add `loading="lazy"` when it is below the fold; show a poster until `load`.

## Caching
`vercel.json` gives `/assets/*` one-year immutable caching (content-hashed by Vite), images and `/venues/assets` 1 day + SWR, venue HTML/`bridge.js` 1 hour. Because images and venue assets are not content-hashed, rename a file when you change it if you need users to see it before the day is up.
