/**
 * One-off REST deploy of canopytrove-api to Cloud Run (us-east4).
 * Mirrors the historical `gcloud builds submit` pattern:
 *   tgz source -> gs://canopy-trove_cloudbuild/source/ -> docker build step
 *   -> AR tag <short-sha> -> swap service image.
 */
import { readFileSync, writeFileSync, statSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';

const PROJECT = 'canopy-trove';
const REGION = 'us-east4';
const SERVICE = 'canopytrove-api';
const BUCKET = 'canopy-trove_cloudbuild';
const AR_IMAGE_BASE = `us-east4-docker.pkg.dev/${PROJECT}/canopytrove-api/canopytrove-api`;

// ── 1. Source archive: tracked files minus .gcloudignore patterns ──────────
const shaFull = execSync('git rev-parse HEAD', { cwd: 'E:/canopytrove' }).toString().trim();
const shortSha = shaFull.slice(0, 7);
console.log(`HEAD: ${shortSha}`);

function gcloudIgnored(rel) {
  const parts = rel.split('/');
  const base = parts[parts.length - 1];
  if (base.endsWith('.log')) return true;
  if (/^\.env(\.|$)/.test(base)) return true; // .env, .env.local, .env.*
  const prefixExcluded = [
    '.git/', '.expo/', '.firebase/', '.netlify', 'android/', 'ios/',
    'node_modules/', 'backend/node_modules/', 'backend/dist/',
    '_design_extract/', '_design_extract_2/', 'build-artifacts/',
    'artifact-dumps/', 'artifact-extract/', 'recovery-artifacts/',
    'assets/', 'public-release-pages/',
  ];
  return prefixExcluded.some((p) => rel.startsWith(p));
}

const allFiles = execSync('git ls-files', { cwd: 'E:/canopytrove' })
  .toString()
  .split('\n')
  .map((s) => s.trim())
  .filter(Boolean);
const kept = allFiles.filter((f) => !gcloudIgnored(f));
writeFileSync(`${process.env.TEMP}\\ct-deploy-files.txt`, kept.join('\n'), { encoding: 'utf8' });
console.log(`Tracked files: ${allFiles.length}, after .gcloudignore filter: ${kept.length}`);

execSync(
  // Windows bsdtar explicitly: when node is launched from Git Bash, PATH
  // resolves GNU tar first and it treats the "C:" drive colon as a remote
  // host ("Cannot connect to C: resolve failed").
  `C:\\Windows\\System32\\tar.exe -czf "%TEMP%\\ct-deploy-source.tgz" --files-from="%TEMP%\\ct-deploy-files.txt"`,
  { cwd: 'E:/canopytrove', shell: 'cmd.exe' },
);
const tgzPath = `${process.env.TEMP}\\ct-deploy-source.tgz`;
console.log(`Source archive: ${(statSync(tgzPath).size / 1024 / 1024).toFixed(1)} MB`);

// ── 2. OAuth token from ADC refresh token ───────────────────────────────────
// APPDATA can be redirected to the cwd under the Unsloth Studio shell —
// fall back to the real profile only when the ADC file isn't there.
const { existsSync } = await import('node:fs');
const appdataCand = `${process.env.APPDATA || ''}\\gcloud\\application_default_credentials.json`;
const adcPath = existsSync(appdataCand)
  ? appdataCand
  : 'C:\\Users\\eleve\\AppData\\Roaming\\gcloud\\application_default_credentials.json';
const adc = JSON.parse(readFileSync(adcPath, 'utf8'));
async function getToken() {
  const resp = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: adc.client_id,
      client_secret: adc.client_secret,
      refresh_token: adc.refresh_token,
      grant_type: 'refresh_token',
    }),
  });
  if (!resp.ok) throw new Error(`token refresh failed: ${resp.status} ${await resp.text()}`);
  return (await resp.json()).access_token;
}
const token = await getToken();

// ── 3. Upload source to Cloud Build bucket ──────────────────────────────────
const objectName = `source/${Date.now()}.${randomUUID()}.tgz`;
console.log(`Uploading gs://${BUCKET}/${objectName} ...`);
{
  const bytes = readFileSync(tgzPath);
  // Single-part media upload: no multipart metadata to trip over.
  const resp = await fetch(
    `https://storage.googleapis.com/upload/storage/v1/b/${BUCKET}/o?uploadType=media&name=${encodeURIComponent(objectName)}`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/gzip',
      },
      body: bytes,
    },
  );
  if (!resp.ok) throw new Error(`upload failed: ${resp.status} ${(await resp.text()).slice(0, 400)}`);
  console.log('Upload OK');
}

// ── 4. Submit Cloud Build (same shape as historical builds) ────────────────
const image = `${AR_IMAGE_BASE}:${shortSha}`;
console.log(`Submitting build for ${image} ...`);
let buildId;
{
  const resp = await fetch(
    `https://cloudbuild.googleapis.com/v1/projects/${PROJECT}/builds`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source: {
          storageSource: { bucket: BUCKET, object: objectName },
        },
        steps: [
          {
            name: 'gcr.io/cloud-builders/docker',
            args: ['build', '--network', 'cloudbuild', '-t', image, '.'],
          },
        ],
        images: [image],
      }),
    },
  );
  const json = await resp.json();
  if (!resp.ok) throw new Error(`build create failed: ${resp.status} ${JSON.stringify(json).slice(0, 500)}`);
  buildId = json.metadata?.build?.id ?? json.id;
  console.log(`Build started: ${buildId}`);
}

// ── 5. Poll until terminal status ───────────────────────────────────────────
const deadline = Date.now() + 25 * 60_000;
let buildStatus = 'WORKING';
while (Date.now() < deadline) {
  await new Promise((r) => setTimeout(r, 15_000));
  const resp = await fetch(
    `https://cloudbuild.googleapis.com/v1/projects/${PROJECT}/builds/${buildId}`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  const json = await resp.json();
  buildStatus = json.status;
  if (buildStatus !== 'WORKING') break;
  process.stdout.write('.');
}
console.log(`\nBuild status: ${buildStatus}`);
if (buildStatus !== 'SUCCESS') {
  const full = await (await fetch(
    `https://cloudbuild.googleapis.com/v1/projects/${PROJECT}/builds/${buildId}`,
    { headers: { Authorization: `Bearer ${token}` } },
  )).json();
  console.log(JSON.stringify(full, null, 2)?.slice(-3000));
  process.exit(1);
}

// ── 6. Swap the Cloud Run service image (Knative v1 endpoint) ──────────────
const svcUrl = `https://${REGION}-run.googleapis.com/apis/serving.knative.dev/v1/namespaces/${PROJECT}/services/${SERVICE}`;
{
  const resp = await fetch(svcUrl, { headers: { Authorization: `Bearer ${token}` } });
  if (!resp.ok) throw new Error(`service get failed: ${resp.status} ${(await resp.text()).slice(0, 300)}`);
  const svc = await resp.json();
  console.log(`Current image: ${svc.spec.template.spec.containers[0].image}`);
  svc.spec.template.spec.containers[0].image = image;
  const putResp = await fetch(svcUrl, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(svc),
  });
  if (!putResp.ok) throw new Error(`service update failed: ${putResp.status} ${(await putResp.text()).slice(0, 500)}`);
  const updated = await putResp.json();
  console.log(`New image: ${updated.spec.template.spec.containers[0].image}`);
}

// ── 7. Verify latest revision is serving ────────────────────────────────────
{
  const resp = await fetch(
    `https://${REGION}-run.googleapis.com/apis/serving.knative.dev/v1/namespaces/${PROJECT}/services/${SERVICE}`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  const svc = await resp.json();
  console.log('Latest ready revision:', svc.status?.latestReadyRevisionName ?? '(pending)');
  console.log('Image now:', svc.spec.template.spec.containers[0].image);
}
console.log(`\nDeploy complete: ${image}`);