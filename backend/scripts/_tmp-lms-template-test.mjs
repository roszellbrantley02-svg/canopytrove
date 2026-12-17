// Test: does a chat_template_kwargs / reasoning-effort override in the request body
// reach the template? Compare raw output shapes across kwargs variants.
const BASE = 'http://localhost:1234/v1/chat/completions';

async function ask(label, extra) {
  const t0 = Date.now();
  const res = await fetch(BASE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'qwen4-35b-a3b-uncensored',
      temperature: 0.7,
      max_tokens: 120,
      ...extra,
      messages: [
        { role: 'system', content: 'You are terse. Answer in one line.' },
        { role: 'user', content: 'What is 17 + 25? Reply with just the number.' },
      ],
    }),
  });
  const j = await res.json();
  const ch = j.choices?.[0];
  const raw = String(ch?.message?.content ?? '');
  const reasoning = ch?.message?.reasoning ?? ch?.message?.thinking ?? null;
  console.log(`[${label}] ${Date.now() - t0}ms tok=${j.usage?.completion_tokens}`);
  console.log(`  content: ${JSON.stringify(raw.slice(0, 160))}`);
  if (reasoning) console.log(`  reasoning field: ${JSON.stringify(String(reasoning).slice(0, 80))}`);
}

await ask('baseline', {});
await ask('chat_template_kwargs.enable_thinking=false', { chat_template_kwargs: { enable_thinking: false } });
await ask('reasoning_effort=none', { reasoning_effort: 'none' });
await ask('reasoning.effort=none', { reasoning: { effort: 'none' } });