// Use the browser's quote only as a stale-price check. All fulfillment data comes from the episode.
export function resolveOffer(triggers: unknown, quote: Record<string, unknown>) {
  if (!Array.isArray(triggers) || quote.currency !== 'usd' ||
      typeof quote.amount !== 'number' || typeof quote.product_name !== 'string' ||
      typeof quote.trigger_timestamp !== 'number' || !Number.isFinite(quote.trigger_timestamp)) return null;
  const matches = triggers.filter(t => t?.product_name === quote.product_name &&
    t.timestamp === quote.trigger_timestamp);
  if (matches.length !== 1) return null;
  const t = matches[0];
  const price = String(t.product_price ?? '').trim();
  if (!/^\$?\s*(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(price)) return null;
  const dollars = Number(price.replace(/[$,\s]/g, ''));
  const amountInCents = Math.round(dollars * 100);
  if (quote.amount !== dollars || amountInCents < 50 || amountInCents > 99999999) return null;
  return {
    amountInCents, product_name: t.product_name, product_description: String(t.product_description || '').slice(0, 500),
    trigger_timestamp: t.timestamp, merchant_id: t.merchant_id, creator_id: t.creator_id, product_id: t.product_id,
  };
}
