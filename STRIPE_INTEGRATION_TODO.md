# GHITV Stripe deployment

Production uses live Stripe credentials in Supabase and the matching publishable key in Vercel. Local development files contain sandbox credentials. Keep them out of production.

## Verification

Monthly and annual checkout returned the expected live prices and redirects. Both QA sessions expired unpaid. A temporary QA account opened a billing portal session. The signed webhook probe succeeded and unsigned requests were rejected. BuyScreen created a live payment intent at the stored price and rejected an altered price. The QA intent was canceled without payment.

No real card was charged. Stripe sandbox payments succeeded for BuyScreen, title purchase, 48-hour rental and monthly membership. Replaying each event twice through the same functions against an isolated database produced one order, a 9-cent fee on $2.99 and one grant per paid video tier. Cancellation removed membership access. Simulated rental expiry left only the purchase unlocked. Stripe Connect sandbox verification confirmed a single $2.90 merchant transfer after duplicate delivery for each $2.99 test payment. Stripe reported the simulated $2.90 bank payout as paid. No live transfer or bank payout was attempted. The production merchant still needs a connected account and product assignment. No paid video titles were published at verification time. Assign a merchant to offers intended for connected-account payouts.

## Deployment

Use the viewer tiers, platform fee and live customer migrations. Live customer IDs use stripe_customer_live. The sandbox uses stripe_customer. Use distinct projects for future sandbox testing to keep viewer permissions isolated.

Supabase secrets are STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET and STRIPE_PORTAL_CONFIGURATION. Set only VITE_STRIPE_PUBLISHABLE_KEY in the Vercel production frontend. Live returns use SITE_URL or https://www.ghitv.com.

Deploy createCheckoutSession, createBillingPortalSession, createStripePaymentIntent and distributeTransactionFees with JWT authentication. Deploy stripeWebhook with --no-verify-jwt so Stripe signature verification can run without Supabase login.

### Stripe webhook
Endpoint: `https://ohfjvvllqlkbxduslypl.supabase.co/functions/v1/stripeWebhook`
Events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `payment_intent.succeeded`, `payment_intent.payment_failed`.

### How it works
1. The viewer clicks Join, Buy or Rent. The frontend calls `createCheckoutSession`, which returns the Stripe URL, and the browser redirects to it.
2. The viewer pays on Stripe's page and returns to `success_url`.
3. Stripe calls `stripeWebhook`, which writes an `entitlement` row. The page polls for that row and unlocks the content.
