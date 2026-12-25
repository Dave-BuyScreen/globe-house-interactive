#!/usr/bin/env bash
# Pushes keys from .env.secrets to Supabase Edge Function secrets and Vercel.
# Usage: ./scripts/set-secrets.sh [path/to/.env.secrets]
# Needs: Supabase role Owner/Administrator on the project; `vercel login` on the GlobeHouse team.
set -euo pipefail
cd "$(dirname "$0")/.."

FILE="${1:-.env.secrets}"
REF=ohfjvvllqlkbxduslypl
[ -f "$FILE" ] || { echo "Missing $FILE (copy .env.secrets.example)"; exit 1; }

SERVER_KEYS="STRIPE_SECRET_KEY STRIPE_WEBHOOK_SECRET STRIPE_PORTAL_CONFIGURATION ANTHROPIC_API_KEY CLOUDINARY_CLOUD_NAME CLOUDINARY_API_KEY CLOUDINARY_API_SECRET"
TMP=$(mktemp); trap 'rm -f "$TMP"' EXIT; chmod 600 "$TMP"

val() { grep -E "^$1=" "$FILE" | tail -1 | cut -d= -f2- | sed -E 's/^["'\'']|["'\'']$//g'; }

for k in $SERVER_KEYS; do
  v=$(val "$k" || true)
  [ -n "$v" ] && printf '%s=%s\n' "$k" "$v" >> "$TMP"
done

# Safety: secret and publishable key must be the same Stripe account and mode.
sk=$(val STRIPE_SECRET_KEY || true); pk=$(val VITE_STRIPE_PUBLISHABLE_KEY || true)
# This script targets the live GHITV project. Local sandbox files must stay local.
if [[ -n "$sk" || -n "$pk" ]] || grep -q '^STRIPE_' "$TMP"; then
  if [[ "$sk" != sk_live_* || "$pk" != pk_live_* || "${sk:8:16}" != "${pk:8:16}" ]] ||
     ! grep -q '^STRIPE_WEBHOOK_SECRET=whsec_' "$TMP" ||
     ! grep -q '^STRIPE_PORTAL_CONFIGURATION=bpc_' "$TMP"; then
    echo "Production requires matching live keys, webhook secret and portal configuration."
    exit 1
  fi
fi

if [ -s "$TMP" ]; then
  echo "Supabase secrets: $(cut -d= -f1 "$TMP" | tr '\n' ' ')"
  supabase secrets set --project-ref "$REF" --env-file "$TMP"
  # Functions read secrets at boot; redeploy the ones that cache them.
  for f in createCheckoutSession createBillingPortalSession createStripePaymentIntent distributeTransactionFees; do
    supabase functions deploy "$f" --project-ref "$REF" --use-api
  done
  supabase functions deploy stripeWebhook --project-ref "$REF" --use-api --no-verify-jwt
fi

if [ -n "$pk" ]; then
  echo "Vercel: VITE_STRIPE_PUBLISHABLE_KEY (production)"
  printf '%s' "$pk" | vercel env add VITE_STRIPE_PUBLISHABLE_KEY production --force --yes --scope globe-house
  echo "Redeploy Vercel so the new key is built in."
fi
echo "Done."
