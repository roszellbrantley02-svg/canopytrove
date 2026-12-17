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

test('parses JSON that follows a leaked think block', async () => {
  // Measured failure mode on qwen4-35b-a3b-uncensored via LM Studio: reasoning
  // leaks into content as literal ``...`` blocks (LM Studio never forwards
  // chat_template_kwargs, so the template kill switch is unreachable). The JSON
  // itself follows after the close marker and is structurally valid.
  const planJson = {
    headline: 'Answer reviews before adding reach',
    summary:
      'Two low ratings landed this week and no promotion is live. Reply first, then refresh the offer.',
    priorities: [
      {
        title: 'Reply to the 2-star reviews',
        body: 'Both mention slow service at the counter. A calm reply with a concrete fix wins back trust.',
        tone: 'warning',
      },
    ],
  };
  mockLmStudioResponse(
    `${'<|' + 'think|>'}${'The owner asked for an action plan. Reviews show two low ratings... let me check the promotion status.'.repeat(3)}${'<|' + '/think|>'}\n\n${JSON.stringify(planJson)}`,
  );

  const plan = await getOwnerAiActionPlan('owner-think-strip-test');

  assert.equal(plan.usedFallback, false);
  assert.equal(plan.headline, planJson.headline);
});

test('brace scan ignores braces inside a leaked think block', async () => {
  // The leak can contain JSON examples of its own; stripping the tagged block
  // must remove them entirely so the real payload is found. (Measured shape:
  // reasoning starts right after an open marker, close marker before JSON.)
  const planJson = {
    headline: 'Quiet week — hold course',
    summary: 'Stable reviews and a live offer mean this week is for polish, not spend.',
    priorities: [
      {
        title: 'Polish the profile tools',
        body: 'Card summary is missing. Fill it in so scanned shoppers land on a complete page.',
        tone: 'info',
      },
    ],
  };
  mockLmStudioResponse(
    `${'<|' + 'think|>'}Reasoning about the workspace.\n{"note": "an example object inside my reasoning"} and more thinking with {"nested": {"deep": true}} tail${'<|' + '/think|>'}\n${JSON.stringify(planJson)}`,
  );

  const plan = await getOwnerAiActionPlan('owner-think-brace-test');

  assert.equal(plan.usedFallback, false);
  assert.equal(plan.headline, 'Quiet week — hold course');
});

test('falls back when the response is only a think block', async () => {
  // Truncated mid-thought by max_tokens: open marker, no close marker, no JSON.
  mockLmStudioResponse(
    `${'<|' + 'think|>'}${'Analyzing the workspace and reviewing each metric carefully...'.repeat(6)}`,
  );

  const plan = await getOwnerAiActionPlan('owner-think-only-test');

  assert.equal(plan.usedFallback, true);
});

test('trims over-length reasoning at a mid-sentence clause comma', async () => {
  // Measured failure mode on qwen4-35b-a3b-uncensored: structurally perfect
  // payloads whose expository fields run ~2x the cap with no sentence end or
  // terminal punctuation inside the window. The trim now cuts at the last comma
  // past half the cap instead of rejecting the whole draft.
  const longSummary =
    'The storefront shows zero followers and no promotion is live, so the primary objective is discovery rather than retention, which means the offer should lead with a concrete reason to walk in this week and avoid loyalty framing that presumes an existing audience';

  mockLmStudioResponse(
    JSON.stringify({
      headline: 'Fix service speed',
      summary: longSummary,
      priorities: [{ title: 'Answer reviews', body: 'Reply and name a fix.', tone: 'warning' }],
    }),
  );

  const plan = await getOwnerAiActionPlan('owner-clause-trim-test');

  assert.equal(plan.usedFallback, false);
  assert.ok(plan.summary.length <= 260, `summary length ${plan.summary.length}`);
  // Clause cut ends at a comma (kept), never mid-word.
  assert.match(plan.summary.trimEnd(), /,$/);
});
