# Payments and email

## Default: demo provider (ships as default)
`PAYMENT_PROVIDER=demo` (or unset). `POST /api/orders` takes card fields, **charges nothing**, stores only the last 4 digits, and replies with `notice: "Demo payment: nothing is charged."` (show it on checkout). Card `4000 0000 0000 0002` is declined; any other valid card is approved. Sending the same hold twice returns the same order (no second order, no second email).

## Optional: Razorpay (`PAYMENT_PROVIDER=razorpay`)
Env: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`. No SDK. If keys are missing the payment endpoints answer `503 payments_unavailable`. In this mode `POST /api/orders` is refused (`use_payment_window`).

### Frontend contract
1. `POST /api/payments/create` (JSON): `{ holdId, firstName, lastName, email, phone, country, acceptTerms: true, coupon? }`
   → `201 { keyId, razorpayOrderId, amount (paise), currency, holdExpiresAt }`
   ```
   curl -X POST $HOST/api/payments/create -H 'Content-Type: application/json' \
     -d '{"holdId":"...","firstName":"Asha","lastName":"Rao","email":"a@b.com","phone":"9876543210","country":"India","acceptTerms":true}'
   ```
2. Load `https://checkout.razorpay.com/v1/checkout.js`, then
   `new Razorpay({ key: keyId, order_id: razorpayOrderId, amount, currency, prefill: { name, email, contact }, handler: (r) => post verify }).open()`
3. Handler posts `r.razorpay_order_id`, `r.razorpay_payment_id`, `r.razorpay_signature`:
   ```
   curl -X POST $HOST/api/payments/verify -H 'Content-Type: application/json' \
     -d '{"razorpayOrderId":"order_..","razorpayPaymentId":"pay_..","razorpaySignature":".."}'
   ```
   → `201 { order }` (same JSON as `POST /orders`; `200` if already placed). If the tab closes, the webhook still creates the order: show "Find my order" as the fallback.
4. Hold expiry is extended only to at most 3 minutes from now while paying, and never beyond its original time if that was later. Max 3 payment attempts per hold.

### Webhook
`POST https://<domain>/api/payments/webhook`, signed with `X-Razorpay-Signature` over the **raw body**. Handles `payment.captured` (creates the order if the browser never came back), `payment.failed`, `refund.processed`; idempotent via `X-Razorpay-Event-Id`.
**Raw body:** `app.ts` parses JSON first, so add one option (route falls back to re-serialising JSON, which may fail the signature for some payloads):
```ts
api.use(express.json({ limit: "50kb", verify: (req: any, _res, buf) => { req.rawBody = buf; } }));
```

### Refunds
`refundOrder` (admin refund / event cancellation) calls `POST /payments/:id/refund` for Razorpay orders and stores the refund id in the `payments` table. A refund from the Razorpay dashboard is mirrored via `refund.processed`.

### Owner checklist
1. razorpay.com → Dashboard → Test mode → Account & Settings → API Keys → generate; set `RAZORPAY_KEY_ID`/`RAZORPAY_KEY_SECRET`.
2. Settings → Webhooks → add `https://<domain>/api/payments/webhook`, choose your own secret (`RAZORPAY_WEBHOOK_SECRET`), events: `payment.captured`, `payment.failed`, `refund.processed`.
3. Test cards: `4111 1111 1111 1111` (any future expiry, any CVV; OTP `1234` style per Razorpay test docs); UPI `success@razorpay` / `failure@razorpay`.
4. Set `PAYMENT_PROVIDER=razorpay`, redeploy, run a test booking, then switch to live keys.
Tables `payments` and `payment_webhook_events` are created automatically on first use. Not tested against the real Razorpay (only a fake).

## Email (Resend)
`RESEND_API_KEY`, `MAIL_FROM` (a verified sender domain), `APP_URL` for links. Login code, receipt and refund emails have branded HTML plus plain text. Sending retries up to 3 times on 429/5xx/timeout (8 s each), never blocks requests, and logs failures without the address or body. Without a key, emails print in the server log.
