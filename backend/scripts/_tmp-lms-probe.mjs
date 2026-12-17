// Probe LM Studio REST API surface for template/prediction config endpoints.
const BASE = 'http://localhost:1234';

async function probe(method, path, body) {
  try {
    const res = await fetch(`${BASE}${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    console.log(`${method} ${path} -> ${res.status}: ${text.slice(0, 250).replace(/\s+/g, ' ')}`);
  } catch (e) {
    console.log(`${method} ${path} -> ERR: ${e.message}`);
  }
}

// Full model object first — see what config fields it exposes.
const modelsRes = await fetch(`${BASE}/api/v0/models`);
const modelsJson = await modelsRes.json();
const m = modelsJson.data?.find((x) => x.id === 'qwen4-35b-a3b-uncensored');
console.log('MODEL OBJECT:', JSON.stringify(m, null, 1).slice(0, 2000));

console.log('\n---- endpoint probes ----');
for (const [method, path] of [
  ['GET', '/api/v0/models/qwen4-35b-a3b-uncensored'],
  ['POST', '/api/v0/models/load'],
  ['PUT', '/api/v0/models/qwen4-35b-a3b-uncensored'],
  ['DELETE', '/api/v0/models/qwen4-35b-a3b-uncensored'],
  ['GET', '/v1/models/qwen4-35b-a3b-uncensored'],
]) {
  await probe(method, path, method === 'POST' ? { model: 'qwen4-35b-a3b-uncensored' } : undefined);
}