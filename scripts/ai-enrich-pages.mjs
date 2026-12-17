#!/usr/bin/env node
/**
 * ai-enrich-pages.mjs — Per-storefront AI copy for the SEO storefront pages.
 *
 * Generates a unique meta description + hero paragraph for every OCM-verified
 * storefront via the Anthropic Messages API, using the same data the page
 * generator uses (seed records + live enrichment from the API). Results are
 * cached per storefront and keyed by a hash of the exact prompt + model, so
 * re-running is idempotent and prompt changes only regenerate what changed.
 *
 * Output: scripts/.ai-enrich/storefront-copy.json
 *   consumed by generate-storefront-pages.mjs (falls back to template copy
 *   for any storefront without an entry).
 *
 * Usage:
 *   node scripts/ai-enrich-pages.mjs --dry-run --limit=3   # preview prompts + cost estimate (no key needed)
 *   node scripts/ai-enrich-pages.mjs --limit=10            # test batch (needs ANTHROPIC_API_KEY)
 *   node scripts/ai-enrich-pages.mjs                       # full run over all uncached storefronts
 *
 * Options:
 *   --model=<id>         Default claude-sonnet-5-5
 *   --max-cost=<usd>     Lifetime spend ceiling, aborts further calls (default 2.50)
 *   --concurrency=<n>    Parallel in-flight requests (default 4)
 *   --limit=<n>          Process at most n uncached storefronts
 *   --force              Ignore cache and regenerate everything
 *   --dry-run            Build prompts + estimate cost, make zero API calls
 *
 * Cost guard: every response's usage is added to a lifetime ledger
 * (scripts/.ai-enrich/ledger.json); once ledger + current run crosses
 * --max-cost the script stops submitting new requests. Pair it with a
 * per-key spend cap in the Anthropic console for belt-and-suspenders.
 */

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { enrichRecords, fetchEnrichmentMap, loadSeedRecords } from './seo-shared.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const storefrontDataPath = path.join(
  repoRoot,
  'src',
  'data',
  'ocmVerifiedStorefrontRecords.generated.ts',
);

const enrichDir = path.join(__dirname, '.ai-enrich');
const cacheDir = path.join(enrichDir, 'cache');
const ledgerPath = path.join(enrichDir, 'ledger.json');
const outputPath = path.join(enrichDir, 'storefront-copy.json');

const API_URL = 'https://api.anthropic.com/v1/messages';
const API_VERSION = '2023-06-01';
const DEFAULT_MODEL = 'claude-sonnet-5-5';

// USD per million tokens. Unknown models fall back to the safest (dearest)
// known rate so the cost guard never under-counts.
const PRICING = {
  'claude-sonnet-5-5': { input: 2, output: 10 },
  'claude-haiku-5-5': { input: 0.1, output: 0.5 },
  'claude-opus-5-5': { input: 4, output: 20 },
};
const FALLBACK_PRICING = { input: 8, output: 40 };

function pricingFor(model) {
  return PRICING[model] ?? FALLBACK_PRICING;
}

// ---------------------------------------------------------------------------
// Args
// ---------------------------------------------------------------------------

function readArg(name, fallback) {
  const prefix = `--${name}=`;
  const eqArg = process.argv.find((a) => a.startsWith(prefix));
  if (eqArg) return eqArg.slice(prefix.length);
  const spaceIdx = process.argv.indexOf(`--${name}`);
  if (
    spaceIdx !== -1 &&
    process.argv[spaceIdx + 1] &&
    !process.argv[spaceIdx + 1].startsWith('--')
  ) {
    return process.argv[spaceIdx + 1];
  }
  return fallback;
}

const model = readArg('model', DEFAULT_MODEL);
const maxCost = Number.parseFloat(readArg('max-cost', '2.5'));
const concurrency = Math.max(1, Number.parseInt(readArg('concurrency', '4'), 10) || 4);
const limitArg = readArg('limit', null);
const limit = limitArg ? Number.parseInt(limitArg, 10) : null;
const force = process.argv.includes('--force');
const dryRun = process.argv.includes('--dry-run');

// ---------------------------------------------------------------------------
// Prompt building
// ---------------------------------------------------------------------------

const SYSTEM_PROMPT = [
  'You write short, specific copy for Canopy Trove — an app that helps New York',
  'cannabis consumers find licensed dispensaries. Each page describes one',
  'OCM-verified storefront.',
  '',
  'Rules:',
  '- Use ONLY the facts provided. Never invent products, prices, awards, menus,',
  '  or reviews. No stacked hype adjectives ("premium, curated, cutting-edge").',
  '- If the facts are thin, write fewer and shorter sentences. Thin facts beat',
  '  wrong facts every time.',
  '- metaDescription: at most 155 characters. Name, city, and the single most',
  '  specific differentiator. No keyword stuffing, no "Canopy Trove" pitch in it.',
  '- body: 2–3 sentences, ~35–60 words, for the paragraph under the page H1.',
  '  Do not open with the shop name (the H1 already says it). Warm, plain,',
  '  factual. Mention licensing, location context, or what the owner/share says',
  '  when it is actually in the facts.',
  '- Respond with JSON only, no markdown fences:',
  '  {"metaDescription": "...", "body": "..."}',
].join('\n');

function realHours(hours) {
  if (!Array.isArray(hours)) return [];
  return hours.filter(
    (line) => typeof line === 'string' && line.trim() && line !== 'Hours not published yet',
  );
}

function paymentLabel(method) {
  if (typeof method === 'string') return method;
  if (method && typeof method === 'object')
    return method.name ?? method.label ?? method.type ?? null;
  return null;
}

function buildUserPrompt(record) {
  const facts = [];
  facts.push(`Storefront: ${record.displayName}`);
  if (record.legalName && record.legalName !== record.displayName) {
    facts.push(`Legal name: ${record.legalName}`);
  }
  facts.push(`Location: ${record.city}, ${record.state} ${record.zip ?? ''}`.trim());
  if (record.addressLine1) facts.push(`Address: ${record.addressLine1}`);
  facts.push(
    `Licensing: verified on the New York OCM public dispensary registry (license ${record.licenseId}).`,
  );
  if (record.website) facts.push(`Website: ${record.website}`);
  if (record.phone) facts.push(`Phone: ${record.phone}`);

  const ownerSummary =
    record.editorialSource === 'owner' && record.editorialSummary ? record.editorialSummary : null;
  if (ownerSummary) facts.push(`Owner-written summary: "${ownerSummary}"`);

  if (Array.isArray(record.amenities) && record.amenities.length) {
    facts.push(`Amenities: ${record.amenities.join(', ')}`);
  }
  if (Array.isArray(record.paymentMethods) && record.paymentMethods.length) {
    const labels = record.paymentMethods.map(paymentLabel).filter(Boolean);
    if (labels.length) facts.push(`Payment methods: ${labels.join(', ')}`);
  }
  if (typeof record.rating === 'number' && record.rating > 0) {
    facts.push(`App rating: ${record.rating.toFixed(1)} (${record.reviewCount ?? 0} reviews)`);
  }
  const hours = realHours(record.hours);
  if (hours.length) facts.push(`Published hours: ${hours.slice(0, 4).join(' | ')}`);

  return `Write the copy for this storefront.\n\n${facts.join('\n')}`;
}

function promptHash(system, user, modelName) {
  return createHash('sha256').update(`${modelName}\n${system}\n${user}`).digest('hex').slice(0, 32);
}

function estimateInputTokens(system, user) {
  // ~4 chars per token heuristic — good enough for a cost preview.
  return Math.ceil((system.length + user.length) / 4);
}

// ---------------------------------------------------------------------------
// Cache + ledger
// ---------------------------------------------------------------------------

function loadJson(file, fallback) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function cachePath(id) {
  return path.join(cacheDir, `${id}.json`);
}

function readCache(id, expectedHash) {
  if (force) return null;
  const entry = loadJson(cachePath(id), null);
  if (!entry || entry.hash !== expectedHash) return null;
  return entry;
}

function writeCache(id, entry) {
  writeFileSync(cachePath(id), JSON.stringify(entry, null, 2), 'utf8');
}

function writeOutput(entries, modelName) {
  const payload = {
    generatedAt: new Date().toISOString(),
    model: modelName,
    count: Object.keys(entries).length,
    entries,
  };
  writeFileSync(outputPath, JSON.stringify(payload, null, 2), 'utf8');
}

// ---------------------------------------------------------------------------
// Anthropic API
// ---------------------------------------------------------------------------

async function callAnthropic({ apiKey, system, user }) {
  const body = JSON.stringify({
    model,
    max_tokens: 2048,
    system,
    messages: [{ role: 'user', content: user }],
  });

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': API_VERSION,
        'content-type': 'application/json',
      },
      body,
    });

    if (response.ok) {
      return await response.json();
    }

    if (response.status === 429 || response.status >= 500) {
      const retryAfter = Number.parseFloat(response.headers.get('retry-after') ?? '');
      const waitMs =
        Number.isFinite(retryAfter) && retryAfter > 0
          ? retryAfter * 1000
          : 2000 * 2 ** attempt + Math.random() * 500;
      await new Promise((resolve) => setTimeout(resolve, waitMs));
      continue;
    }

    const text = await response.text();
    throw new Error(`Anthropic HTTP ${response.status}: ${text.slice(0, 300)}`);
  }
  throw new Error('Anthropic request failed after 3 attempts (429/5xx)');
}

function parseCopyText(text) {
  // Tolerate markdown fences or stray prose around the JSON object.
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) throw new Error('no JSON object in response');
  const parsed = JSON.parse(text.slice(start, end + 1));
  const metaDescription =
    typeof parsed.metaDescription === 'string' ? parsed.metaDescription.trim() : '';
  const body = typeof parsed.body === 'string' ? parsed.body.trim() : '';
  if (!metaDescription || !body) throw new Error('metaDescription/body missing or empty');
  return { metaDescription, body };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  mkdirSync(cacheDir, { recursive: true });

  const seedRecords = loadSeedRecords(storefrontDataPath).filter(
    (record) => record && record.isVerified === true && record.routeMode === 'verified',
  );
  console.log(`[ai-enrich] ${seedRecords.length} verified storefront records loaded.`);

  const { map } = await fetchEnrichmentMap();
  const storefronts = enrichRecords(seedRecords, map);

  // Build work list: prompt + hash, split cached vs uncached.
  const work = storefronts.map((record) => {
    const user = buildUserPrompt(record);
    const hash = promptHash(SYSTEM_PROMPT, user, model);
    return { record, user, hash };
  });

  const uncached = work.filter(({ record, hash }) => !readCache(record.id, hash));
  const target = limit ? uncached.slice(0, limit) : uncached;

  const estInput = target.reduce(
    (sum, { user }) => sum + estimateInputTokens(SYSTEM_PROMPT, user),
    0,
  );
  const estOutput = target.length * 140;
  const pricing = pricingFor(model);
  const estCost = (estInput * pricing.input + estOutput * pricing.output) / 1e6;

  const ledger = loadJson(ledgerPath, { inputTokens: 0, outputTokens: 0, spendUsd: 0 });
  console.log(
    `[ai-enrich] model=${model} | cached=${work.length - uncached.length} | uncached=${uncached.length}` +
      (limit ? ` | --limit=${limit}` : ''),
  );
  console.log(
    `[ai-enrich] this run: ~${estInput.toLocaleString()} in + ~${estOutput.toLocaleString()} out tokens ≈ $${estCost.toFixed(4)}` +
      ` | ledger spend so far: $${ledger.spendUsd.toFixed(4)} | cap: $${maxCost.toFixed(2)}`,
  );

  if (dryRun) {
    console.log('\n--- DRY RUN: sample prompt (first target) ---\n');
    if (target[0]) {
      console.log(`SYSTEM:\n${SYSTEM_PROMPT}\n`);
      console.log(`USER:\n${target[0].user}\n`);
    } else {
      console.log('(nothing to do — every storefront is cached)');
    }
    console.log('\nDry run only — no API calls made.');
    return;
  }

  const keyFilePath = readArg('key-file', null);
  const apiKey = process.env.ANTHROPIC_API_KEY ?? (keyFilePath ? readFileSync(keyFilePath, 'utf8').trim() : null);
  if (!apiKey) {
    console.error('[ai-enrich] No API key. Set ANTHROPIC_API_KEY or pass --key-file=<path>.');
    process.exit(1);
  }

  // Run pool with lifetime spend guard.
  let runSpend = 0;
  let runInput = 0;
  let runOutput = 0;
  let done = 0;
  let failed = 0;
  let stopped = false;
  const results = {};
  const failureReasons = new Map();

  // Seed results from existing cache so the output file always stays complete.
  for (const { record, hash } of work) {
    const cached = loadJson(cachePath(record.id), null);
    if (cached && cached.hash === hash) {
      results[record.id] = { metaDescription: cached.metaDescription, body: cached.body };
    }
  }

  let index = 0;
  async function worker() {
    while (index < target.length) {
      if (ledger.spendUsd + runSpend >= maxCost) {
        stopped = true;
        return;
      }
      const current = target[index];
      index += 1;
      if (!current) return;
      const { record, user, hash } = current;
      try {
        const response = await callAnthropic({ apiKey, system: SYSTEM_PROMPT, user });
        // Concatenate every text block — thinking models emit [thinking, text].
        const responseText = (response.content ?? [])
          .filter((block) => block.type === 'text' || typeof block.text === 'string')
          .map((block) => block.text ?? '')
          .join('\n');
        const copy = parseCopyText(responseText);
        const usage = response.usage ?? {};
        const inTok = usage.input_tokens ?? 0;
        const outTok = usage.output_tokens ?? 0;
        const cost = (inTok * pricing.input + outTok * pricing.output) / 1e6;
        runSpend += cost;
        runInput += inTok;
        runOutput += outTok;
        writeCache(record.id, {
          id: record.id,
          hash,
          model,
          metaDescription: copy.metaDescription,
          body: copy.body,
          usage: { inputTokens: inTok, outputTokens: outTok },
          cachedAt: new Date().toISOString(),
        });
        results[record.id] = copy;
        done += 1;
        if (done % 25 === 0) {
          console.log(`  ${done}/${target.length} done · run spend $${runSpend.toFixed(4)}`);
        }
      } catch (error) {
        failed += 1;
        const reason = String(error.message ?? error).slice(0, 120);
        failureReasons.set(reason, (failureReasons.get(reason) ?? 0) + 1);
        console.error(`  ✗ ${record.id}: ${reason}`);
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, worker));

  // Persist ledger + merged output.
  const nextLedger = {
    inputTokens: ledger.inputTokens + runInput,
    outputTokens: ledger.outputTokens + runOutput,
    spendUsd: ledger.spendUsd + runSpend,
    updatedAt: new Date().toISOString(),
  };
  writeFileSync(ledgerPath, JSON.stringify(nextLedger, null, 2), 'utf8');
  writeOutput(results, model);

  console.log(
    `\n[ai-enrich] done: ${done} generated, ${failed} failed, ${Object.keys(results).length} total in output.`,
  );
  console.log(
    `[ai-enrich] run spend: $${runSpend.toFixed(4)} (ledger total: $${nextLedger.spendUsd.toFixed(4)})`,
  );
  if (failureReasons.size > 0) {
    console.log('[ai-enrich] failure breakdown:');
    for (const [reason, count] of [...failureReasons.entries()].sort((a, b) => b[1] - a[1])) {
      console.log(`  ${count}× ${reason}`);
    }
  }
  if (stopped)
    console.log(`[ai-enrich] ⚠ stopped early — spend cap $${maxCost.toFixed(2)} reached.`);
  console.log(`[ai-enrich] output: ${path.relative(repoRoot, outputPath)}`);
  console.log('Re-run generate-storefront-pages.mjs to bake the copy into the pages.');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
