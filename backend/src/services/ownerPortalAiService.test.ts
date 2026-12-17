import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';

let getOwnerAiActionPlan: typeof import('./ownerPortalAiService').getOwnerAiActionPlan;

const originalFetch = globalThis.fetch;

function mockLmStudioResponse(content: string) {
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ choices: [{ message: { content }, finish_reason: 'stop' }] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })) as typeof fetch;
}

// The service resolves OWNER_AI_BASE_URL at import time, so the env must be set
// before the dynamic import. With an unknown owner uid and mock backend source
// the workspace falls back to buildEmptyOwnerPortalWorkspace — no Firestore or
// network needed — which is enough for the action-plan generator.
beforeEach(async () => {
  process.env.NODE_ENV = 'test';
  process.env.STOREFRONT_BACKEND_SOURCE = 'mock';
  // Non-default base URL → local-endpoint path (json_schema, no API key needed).
  process.env.OWNER_AI_BASE_URL = 'http://localhost:1234';
  ({ getOwnerAiActionPlan } = await import('./ownerPortalAiService'));
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  delete process.env.OWNER_AI_BASE_URL;
});

test('trims over-length action plan strings at word boundaries instead of falling back', async () => {
  // Measured failure mode: Qwen3-4B returned priority bodies ~250 chars vs the
  // 180 limit and summary up to 430 vs 260 — structurally perfect, just chatty.
  // The trim keeps sentence/clause-ending cuts so an otherwise-perfect draft
  // survives instead of dropping to the template fallback.
  const bodySentence = 'Reply within the hour and name a concrete fix so trust recovers fast.';
  mockLmStudioResponse(
    JSON.stringify({
      headline: 'Fix service speed before spending on reach',
      summary: `${'Speed complaints cluster around counter wait times during evening rushes. '.repeat(4)}${bodySentence}`,
      priorities: [
        {
          title: 'Answer the 2-star reviews',
          body: `${bodySentence} ${bodySentence} ${bodySentence} ${bodySentence} Extra padding words to push past one hundred eighty characters overall.`,
          tone: 'warning',
        },
      ],
    }),
  );

  const plan = await getOwnerAiActionPlan('owner-trim-test');

  assert.equal(plan.usedFallback, false);
  assert.ok(plan.summary.length <= 260, `summary length ${plan.summary.length}`);
  assert.match(plan.summary.trimEnd(), /[.!?]$/);
  assert.ok(
    plan.priorities[0].body.length <= 180,
    `priority body length ${plan.priorities[0].body.length}`,
  );
});

test('keeps strings that fit untouched (no trim when under the limit)', async () => {
  mockLmStudioResponse(
    JSON.stringify({
      headline: 'Keep response discipline through a quiet week',
      summary:
        'Reviews are stable and one offer is live. The best move this week is a small refresh.',
      priorities: [
        {
          title: 'Refresh the live offer',
          body: 'Swap in a new badge line and re-time the promotion window for Friday evening traffic.',
          tone: 'info',
        },
      ],
    }),
  );

  const plan = await getOwnerAiActionPlan('owner-trim-test');

  assert.equal(plan.usedFallback, false);
  assert.equal(
    plan.summary,
    'Reviews are stable and one offer is live. The best move this week is a small refresh.',
  );
});

test('falls back when the overshoot has no sentence or word boundary to cut at', async () => {
  // A single unbroken run longer than the limit (plus punctuation-free filler)
  // leaves trimToWordBoundary nothing valid to cut → still rejected → fallback.
  const unbroken = `${'x'.repeat(150)} ${'y'.repeat(160)}`;
  mockLmStudioResponse(
    JSON.stringify({
      headline: 'Fix service speed',
      summary: unbroken,
      priorities: [
        {
          title: 'Answer reviews',
          body: 'Reply to the low ratings and describe the fix.',
          tone: 'warning',
        },
      ],
    }),
  );

  const plan = await getOwnerAiActionPlan('owner-trim-test');

  // The two long runs contain spaces but no terminal punctuation — however a
  // space boundary alone is not enough (only cuts after . ! ? ,). With no
  // qualifying boundary the summary fails and we fall back.
  assert.equal(plan.usedFallback, true);
});
