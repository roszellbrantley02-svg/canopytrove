import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';

/**
 * Production E2E billing checkout test.
 *
 * The last leftover from the June 2026 Stripe pricing overhaul: proves
 * POST /owner-billing/checkout-session returns a real, correctly-priced
 * Checkout session for a verified owner — no password required. A
 * firebase-admin custom token is exchanged for an ID token via Identity
 * Toolkit (accounts:signInWithCustomToken), which stamps a fresh auth_time
 * and therefore satisfies recentAuthGuard.
 *
 * Runs against the live API (default https://api.canopytrove.com) and
 * temporarily flips the owner's subscriptions doc to 'inactive' (snapshot +
 * restore) so the duplicate-subscription guard does not 409. Created
 * checkout sessions are expired during cleanup.
 *
 * Skipped everywhere unless E2E_BILLING=1, so CI stays green without creds.
 *
 * Env:
 *   E2E_BILLING=1                    master switch (required to run)
 *   E2E_BILLING_OWNER_UID            owner uid (default: applereviewer demo account)
 *   E2E_BILLING_API_BASE             API base (default https://api.canopytrove.com)
 *   E2E_BILLING_SA_PATH              service-account JSON path (else GOOGLE_APPLICATION_CREDENTIALS/ADC)
 *   E2E_BILLING_FIREBASE_API_KEY     Identity Toolkit key (client-visible public key)
 *   E2E_BILLING_PRO_MONTHLY_CENTS    expected monthly total (default 49999)
 *   E2E_BILLING_PRO_ANNUAL_CENTS     expected annual total (default 499900)
 *   STRIPE_SECRET_KEY                optional; enables Stripe-side session verification
 *
 * Local run (Git Bash, from repo root):
 *   cd backend
 *   gcloud secrets versions access latest \
 *     --secret=canopytrove-firebase-service-account-json --project=canopy-trove \
 *     > scripts/e2e-fb-sa.json
 *   E2E_BILLING=1 E2E_BILLING_SA_PATH=scripts/e2e-fb-sa.json \
 *   STRIPE_SECRET_KEY="$(gcloud secrets versions access latest \
 *     --secret=STRIPE_SECRET_KEY --project=canopy-trove)" \
 *     npx tsx --test src/tests/e2e-billing.test.ts
 */

const SKIP =
  process.env.E2E_BILLING !== '1'
    ? 'set E2E_BILLING=1 to run the production E2E billing test'
    : false;

const OWNER_UID = process.env.E2E_BILLING_OWNER_UID ?? 'rXcZI5eEVKaOYwKM9AZnYMudGyO2';
const API_BASE = process.env.E2E_BILLING_API_BASE ?? 'https://api.canopytrove.com';
const SA_PATH = process.env.E2E_BILLING_SA_PATH;
const FIREBASE_API_KEY =
  process.env.E2E_BILLING_FIREBASE_API_KEY ?? 'AIzaSyDiKE_Xe7psosPZWrRwkZ8L4NeSG6kGJKY';
const MONTHLY_CENTS = Number(process.env.E2E_BILLING_PRO_MONTHLY_CENTS ?? '49999');
const ANNUAL_CENTS = Number(process.env.E2E_BILLING_PRO_ANNUAL_CENTS ?? '499900');
const STRIPE_KEY = process.env.STRIPE_SECRET_KEY;

type CreatedSession = { label: string; id: string };

const createdSessions: CreatedSession[] = [];
let idToken: string | null = null;
let subscriptionBackup: Record<string, unknown> | null | undefined;

before(async () => {
  if (SKIP) return;
  const { initializeApp, cert, getApps } = await import('firebase-admin/app');
  if (!getApps().length) {
    if (SA_PATH) {
      const serviceAccount = JSON.parse(readFileSync(SA_PATH, 'utf8'));
      initializeApp({ credential: cert(serviceAccount), projectId: 'canopy-trove' });
    } else {
      initializeApp({ projectId: 'canopy-trove' });
    }
  }

  const { getAuth } = await import('firebase-admin/auth');
  const customToken = await getAuth().createCustomToken(OWNER_UID, { e2eBilling: '1' });
  const exchange = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=${FIREBASE_API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: customToken, returnSecureToken: true }),
    },
  );
  const exchangeJson = (await exchange.json()) as { idToken?: string };
  assert.ok(
    exchangeJson.idToken,
    `signInWithCustomToken returned no idToken: ${JSON.stringify(exchangeJson).slice(0, 300)}`,
  );
  idToken = exchangeJson.idToken ?? null;

  const { getFirestore } = await import('firebase-admin/firestore');
  const db = getFirestore('canopytrove');
  const ref = db.collection('subscriptions').doc(OWNER_UID);
  const snapshot = await ref.get();
  subscriptionBackup = snapshot.exists ? (snapshot.data() as Record<string, unknown>) : null;
  await ref.set({ status: 'inactive' }, { merge: true });
});

after(async () => {
  if (SKIP) return;
  if (STRIPE_KEY) {
    for (const session of createdSessions) {
      try {
        await fetch(`https://api.stripe.com/v1/checkout/sessions/${session.id}/expire`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${STRIPE_KEY}` },
        });
      } catch {
        // best-effort cleanup; expired sessions are harmless
      }
    }
  }

  const { getFirestore } = await import('firebase-admin/firestore');
  const db = getFirestore('canopytrove');
  const ref = db.collection('subscriptions').doc(OWNER_UID);
  if (subscriptionBackup) {
    await ref.set(subscriptionBackup, { merge: false });
  } else {
    await ref.delete();
  }
  const restored = await ref.get();
  assert.ok(restored.exists === Boolean(subscriptionBackup), 'subscriptions doc restore failed');
  if (restored.exists && subscriptionBackup) {
    assert.equal(
      (restored.data() as Record<string, unknown>).status,
      subscriptionBackup.status,
      'subscriptions doc status not restored',
    );
  }
});

async function fetchStripeSession(sessionId: string): Promise<Record<string, unknown>> {
  const response = await fetch(`https://api.stripe.com/v1/checkout/sessions/${sessionId}`, {
    headers: { Authorization: `Bearer ${STRIPE_KEY}` },
  });
  assert.equal(response.status, 200, `Stripe session fetch failed for ${sessionId}`);
  return (await response.json()) as Record<string, unknown>;
}

async function createCheckoutSession(
  cycle: 'monthly' | 'annual',
  label: string,
): Promise<Record<string, unknown>> {
  assert.ok(idToken, 'no idToken — before hook failed?');
  const response = await fetch(`${API_BASE}/owner-billing/checkout-session`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ tier: 'pro', billingCycle: cycle }),
  });
  const json = (await response.json()) as Record<string, unknown>;
  assert.equal(
    response.status,
    200,
    `checkout-session ${label} failed: ${JSON.stringify(json).slice(0, 400)}`,
  );
  assert.ok(
    typeof json.url === 'string' && json.url.startsWith('https://checkout.stripe.com/'),
    `unexpected checkout url: ${String(json.url)}`,
  );
  assert.ok(
    typeof json.checkoutSessionId === 'string' &&
      /^(cs_live_|cs_test_)/.test(json.checkoutSessionId),
    `unexpected checkout session id: ${String(json.checkoutSessionId)}`,
  );
  createdSessions.push({ label, id: String(json.checkoutSessionId) });
  return json;
}

test(
  'e2e: monthly pro checkout session is created and correctly priced',
  { skip: SKIP },
  async () => {
    await createCheckoutSession('monthly', 'monthly');
    if (!STRIPE_KEY) return; // Stripe-side checks need the secret key
    const session = await fetchStripeSession(createdSessions.at(-1)!.id);
    const metadata = (session.metadata ?? {}) as Record<string, string>;
    assert.equal(session.amount_total, MONTHLY_CENTS, 'monthly amount_total mismatch');
    assert.equal(session.mode, 'subscription');
    assert.equal(session.allow_promotion_codes, true);
    assert.equal(session.client_reference_id, OWNER_UID);
    assert.equal(metadata.tier, 'pro');
  },
);

test(
  'e2e: annual pro checkout session is created and correctly priced',
  { skip: SKIP },
  async () => {
    await createCheckoutSession('annual', 'annual');
    if (!STRIPE_KEY) return;
    const session = await fetchStripeSession(createdSessions.at(-1)!.id);
    const metadata = (session.metadata ?? {}) as Record<string, string>;
    assert.equal(session.amount_total, ANNUAL_CENTS, 'annual amount_total mismatch');
    assert.equal(session.mode, 'subscription');
    assert.equal(session.allow_promotion_codes, true);
    assert.equal(session.client_reference_id, OWNER_UID);
    assert.equal(metadata.tier, 'pro');
    assert.ok(
      Math.abs(ANNUAL_CENTS / MONTHLY_CENTS - 10) < 0.01,
      `annual is expected to be ~10x monthly under current pricing (got ${(ANNUAL_CENTS / MONTHLY_CENTS).toFixed(4)})`,
    );
  },
);
