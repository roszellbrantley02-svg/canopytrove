// Probe which kwargs shape reaches the Qwen4 chat template via LM Studio.
const BASE = process.env.LMS_BASE || 'http://localhost:1234';
const MARKER = 'Reasoning effort is set to';

async function probe(name, body) {
  const t0 = Date.now();
  try {
    const res = await fetch(`${BASE}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const j = await res.json();
    if (!res.ok) {
      console.log(`[${name}] HTTP ${res.status}: ${JSON.stringify(j).slice(0, 200)}`);
      return;
    }
    const c = String(j.choices?.[0]?.message?.content ?? '');
    const leak = /<\|?think/.test(c.slice(0, Math.min(120, c.length)));
    console.log(`[${name}] ${Date.now() - t0}ms tok=${j.usage?.completion_tokens} finish=${j.choices[0].finish_reason} leak=${leak ? 'YES' : 'no'} head="${c.slice(0, 70).replace(/\n/g, '\\n')}"`);
  } catch (e) {
    console.log(`[${name}] ERROR ${e.message}`);
  }
}

// 1. Template echo: does the rendered system prompt include the effort line?
{
  const body = {
    model: 'qwen4-35b-a3b-uncensored',
    messages: [
      { role: 'system', content: `Echo test. Reply with exactly this JSON: {"rendered_system_prompt":"<the first sentence of your system prompt, verbatim>"}` },
    ],
    max_tokens: 200,
    temperature: 0,
    chat_template_kwargs: { enable_thinking: false },
  };
  const t0 = Date.now();
  const res = await fetch(`${BASE}/v1/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const j = await res.json();
  const c = String(j.choices?.[0]?.message?.content ?? '');
  console.log(`[echo] ${Date.now() - t0}ms tok=${j.usage?.completion_tokens}`);
  console.log('[echo content]', JSON.stringify(c.slice(0, 400)));
}

// 2. Kwargs shapes: which one kills the think leak?
const msgs = [
  { role: 'system', content: 'You are the Canopy Trove campaign assistant. Return valid JSON only.' },
  { role: 'user', content: JSON.stringify({ storefront: 'Green Leaf Dispensary, Albany NY', goal: 'Fill slow Tuesday mornings' }) + '\nReturn a promotion draft as JSON with keys title, description, cardTone.' },
];
const base = { model: 'qwen4-35b-a3b-uncensored', messages: msgs, max_tokens: 400, temperature: 0.7 };

await probe('ctk.enable_thinking=false', { ...base, chat_template_kwargs: { enable_thinking: false } });
await probe('top.reasoning_effort=off', { ...base, reasoning_effort: 'off' });
await probe('chat.completion_kwargs.ctk', { ...base, chat_completion_kwargs: { chat_template_kwargs: { enable_thinking: false } } });