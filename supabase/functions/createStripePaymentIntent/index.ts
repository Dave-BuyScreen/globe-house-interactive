import { resolveOffer } from '../_shared/offer.ts';
import { serviceClient } from '../_shared/viewer.ts';
import { createClientFromRequest, serve } from '../_shared/base44.ts';
import Stripe from 'npm:stripe@17.5.0';

// Checked per request (not at boot) so a missing key returns a readable JSON error with CORS
// headers instead of crashing the worker, which browsers report as a vague CORS failure.
const stripeKey = Deno.env.get('STRIPE_SECRET_KEY');
const stripe = stripeKey ? new Stripe(stripeKey, { apiVersion: '2024-12-18.acacia' }) : null;
const stripeMissing = () =>
  Response.json({ error: 'Payments are not configured yet (STRIPE_SECRET_KEY is not set)' }, { status: 503 });

serve(async (req) => {
  if (!stripe) return stripeMissing();
  try {
    const base44 = createClientFromRequest(req);

    // Public app — auth is optional; fall back to body-provided customer info
    let user = null;
    try { user = await base44.auth.me(); } catch (_) { /* not logged in */ }

    const input = await req.json();
    const { episode_id, customer_email, customer_name } = input;
    if (typeof episode_id !== 'string' || !episode_id) {
      return Response.json({ error: 'Episode required' }, { status: 400 });
    }
    const { data: episode, error } = await serviceClient().from('episode')
      .select('triggers').eq('id', episode_id).eq('status', 'published').maybeSingle();
    if (error) throw error;
    const offer = resolveOffer(episode?.triggers, input);
    if (!offer) return Response.json({ error: 'Offer unavailable or price changed. Refresh and try again.' }, { status: 409 });
    const { amountInCents, product_name, product_description, trigger_timestamp, merchant_id, creator_id, product_id } = offer;
    const transferGroup = `buyscreen_${Date.now()}_${product_name.slice(0, 20).replace(/\s+/g, '_')}`;

    // Create a payment intent with a transfer group so we can split the payment
    const paymentIntent = await stripe.paymentIntents.create({
      amount: amountInCents,
      currency: 'usd',
      description: `Purchase: ${product_name}`,
      transfer_group: transferGroup,
      metadata: {
        base44_app_id: Deno.env.get('BASE44_APP_ID') || '',
        product_name,
        product_description: product_description || '',
        user_email: customer_email || user?.email || '',
        user_name: customer_name || user?.full_name || '',
        episode_id: episode_id || '',
        trigger_timestamp: trigger_timestamp?.toString() || '',
        merchant_id: merchant_id || '',
        creator_id: creator_id || '',
        product_id: product_id || '',
        transfer_group: transferGroup,
      },
    });

    return Response.json({
      clientSecret: paymentIntent.client_secret,
      paymentIntentId: paymentIntent.id,
      transferGroup,
    });

  } catch (error) {
    console.error('Stripe payment intent error:');
    return Response.json({ error: 'Payment service unavailable. Please try again later.' }, { status: 500 });
  }
});