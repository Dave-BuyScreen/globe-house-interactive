import { resolveOffer } from './offer.ts';
const item = { timestamp: 0, product_name: 'Ticket', product_price: '$1,200.25', merchant_id: 'owner' };
const quote = { trigger_timestamp: 0, product_name: 'Ticket', currency: 'usd', amount: 1200.25, merchant_id: 'other' };
Deno.test('payment uses the saved price and recipient', () => {
  const offer = resolveOffer([item], quote);
  if (offer?.amountInCents !== 120025 || offer.merchant_id !== 'owner') throw Error('incorrect offer');
});
Deno.test('reject changed or missing quote fields', () => {
  for (const change of [{ amount: 1 }, { currency: 'eur' }, { product_name: 'Other' }, { trigger_timestamp: undefined }]) {
    if (resolveOffer([item], { ...quote, ...change })) throw Error('accepted stale quote');
  }
});
Deno.test('reject missing, ambiguous and malformed offers', () => {
  for (const items of [null, [], [item, item], [{ ...item, product_price: '-1200.25' }]]) {
    if (resolveOffer(items, quote)) throw Error('accepted invalid offer');
  }
});

Deno.test('free products cannot initiate a card payment', () => {
  if (resolveOffer([{ ...item, product_price: 'Free' }], { ...quote, amount: 0 })) throw Error('charged free product');
});
