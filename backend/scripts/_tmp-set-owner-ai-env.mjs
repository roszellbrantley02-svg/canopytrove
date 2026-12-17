// One-off (temporary): point the deployed owner-AI service at the local Qwen3-4B
// via cloudflared quick tunnel. Knative GET -> add/replace container env -> PUT.
const PROJECT = 'canopy-trove';
const REGION = 'us-east4';
const SERVICE = 'canopytrove-api';

const OWNER_AI_ENV = {
  OWNER_AI_BASE_URL: process.env.OWNER_AI_BASE_URL,
  OPENAI_MODEL: process.env.OPENAI_MODEL || 'qwen/qwen3-4b-2507',
};
if (!OWNER_AI_ENV.OWNER_AI_BASE_URL) throw new Error('set OWNER_AI_BASE_URL');

const token = process.env.GCLOUD_ACCESS_TOKEN || await (async () => {
  const { readFileSync } = await import('node:fs');
  const adc = JSON.parse(readFileSync(`${process.env.APPDATA}\\gcloud\\application_default_credentials.json`, 'utf8'));
  // Refresh the ADC access token via the OAuth endpoint.
  const resp = await fetch(`https://oauth2.googleapis.com/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: adc.client_id,
      client_secret: adc.client_secret,
      refresh_token: adc.refresh_token,
      grant_type: 'refresh_token',
    }),
  });
  const j = await resp.json();
  if (!j.access_token) throw new Error(`token refresh failed: ${JSON.stringify(j).slice(0, 200)}`);
  return j.access_token;
})();

async function jsonFetch(url, init) {
  const resp = await fetch(url, { ...init, headers: { Authorization: `Bearer ${token}`, ...(init?.headers || {}) } });
  if (!resp.ok) throw new Error(`${resp.status} on ${url}: ${(await resp.text()).slice(0, 400)}`);
  return resp.json();
}

const api = `https://${REGION}-run.googleapis.com/apis/serving.knative.dev/v1/namespaces/${PROJECT}/services/${SERVICE}`;
const svc = await jsonFetch(api);
const container = svc.spec.template.spec.containers[0];
container.env = (container.env || []).filter((e) => !(e.name in OWNER_AI_ENV));
for (const [name, value] of Object.entries(OWNER_AI_ENV)) {
  container.env.push({ name, value });
}

await jsonFetch(api, {
  method: 'PUT',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(svc),
});
console.log('env applied:', Object.keys(OWNER_AI_ENV).join(', '), `| model=${OWNER_AI_ENV.OPENAI_MODEL} | base=${OWNER_AI_ENV.OWNER_AI_BASE_URL}`);

for (let i = 0; i < 30; i++) {
  try {
    const resp = await fetch('https://api.canopytrove.com/readyz');
    if (resp.ok) { console.log(`service READY (${i * 3}s)`); break; }
  } catch {}
  process.stdout.write(`.`);
  await new Promise((r) => setTimeout(r, 3000));
}
console.log('\nDone.');