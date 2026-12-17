#!/usr/bin/env node
/**
 * audit-deps.mjs — Dependency security audit for CI and pre-deploy checks.
 *
 * Runs `npm audit --json` on both the root (frontend) and backend workspaces
 * and exits with code 1 if any HIGH or CRITICAL vulnerabilities are found
 * that are not covered by the documented allowlist below.
 *
 * Allowlist policy:
 *   Entries are SDK-level packages whose advisories have NO fixed release
 *   in our current SDK line (e.g. the fix would be a downgrade or a major
 *   SDK bump). Each entry carries a rationale and an expiry date; once the
 *   expiry passes, the entry stops being honored and CI fails until the
 *   SDK bump lands or the entry is refreshed after review.
 *
 * Usage:
 *   node scripts/audit-deps.mjs              # Fail on high/critical
 *   node scripts/audit-deps.mjs --strict     # Fail on moderate+
 */

import { spawnSync } from 'child_process';
import { existsSync } from 'fs';
import path from 'path';

const isStrict = process.argv.includes('--strict');
const auditLevel = isStrict ? 'moderate' : 'high';
const root = path.resolve(import.meta.dirname, '..');

const SEVERITY_RANK = { info: 0, low: 1, moderate: 2, high: 3, critical: 4 };
const minRank = SEVERITY_RANK[auditLevel];

/**
 * Documented exceptions. Package name → rationale + expiry (YYYY-MM-DD).
 * Remove an entry once the underlying SDK bump ships and `npm audit`
 * reports the package clean.
 */
const ALLOWED = {
  firebase: {
    reason:
      'Firebase JS SDK 12.x line: advisory ranges through 13.4.0; only fixed release is 13.5.1 (semver major). Resolves with the planned 12→13 migration.',
    expires: '2027-06-30',
  },
  '@firebase/firestore': {
    reason: 'Transitive of firebase 12.x — same 12→13 bump resolves it.',
    expires: '2027-06-30',
  },
  '@firebase/firestore-compat': {
    reason: 'Transitive of firebase 12.x — same 12→13 bump resolves it.',
    expires: '2027-06-30',
  },
  '@grpc/grpc-js': {
    reason:
      'Bundled transitively by firebase tooling / @react-native-firebase; <=1.13.5 flagged with no direct fix at our depth. Resolves with the SDK bumps above.',
    expires: '2027-06-30',
  },
  '@react-native-firebase/app': {
    reason:
      '>=20.2.0 flagged via its bundled grpc; npm audit suggests only a downgrade to 20.1.0. Resolves with the rnfirebase 22→23 bump when published.',
    expires: '2027-06-30',
  },
};

function isExpired(expires) {
  const expiry = new Date(`${expires}T00:00:00Z`);
  return expiry.getTime() < Date.now();
}

function runAudit(dir) {
  const result = spawnSync('npm', ['audit', '--json'], {
    cwd: dir,
    encoding: 'utf-8',
    shell: process.platform === 'win32',
  });
  const raw = result.stdout || (result.error ? '' : String(result.stdout));
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

let hasFailure = false;

function auditWorkspace(name, dir) {
  if (!existsSync(path.join(dir, 'package.json'))) {
    console.log(`⏭  Skipping ${name} — no package.json found`);
    return;
  }

  console.log(`── ${name} ──`);
  const audit = runAudit(dir);
  if (!audit || !audit.vulnerabilities) {
    console.error(`❌ ${name}: could not parse \`npm audit --json\` output`);
    hasFailure = true;
    return;
  }

  const totals = audit.metadata?.vulnerabilities ?? {};
  console.log(
    `   npm audit totals: ${totals.critical ?? 0} critical, ${totals.high ?? 0} high, ${totals.moderate ?? 0} moderate, ${totals.low ?? 0} low`,
  );

  const flagged = [];
  const allowed = [];
  for (const [pkgName, vuln] of Object.entries(audit.vulnerabilities)) {
    if ((SEVERITY_RANK[vuln.severity] ?? -1) < minRank) continue;
    const entry = ALLOWED[pkgName];
    if (entry) {
      if (isExpired(entry.expires)) {
        flagged.push(
          `${pkgName} (${vuln.severity}) — ⚠️ allowlist entry EXPIRED (${entry.expires})`,
        );
      } else {
        allowed.push(`${pkgName} (${vuln.severity})`);
      }
    } else {
      flagged.push(`${pkgName} (${vuln.severity})`);
    }
  }

  if (allowed.length > 0) {
    console.log(`   📋 Allowlisted ${auditLevel}+ (documented SDK-level exceptions):`);
    for (const line of allowed) console.log(`      • ${line}`);
  }

  if (flagged.length === 0) {
    console.log(`   ✅ ${name}: no un-allowlisted ${auditLevel}+ vulnerabilities\n`);
  } else {
    console.error(
      `   ❌ ${name}: ${flagged.length} un-allowlisted ${auditLevel}+ vulnerabilities:`,
    );
    for (const line of flagged) console.error(`      • ${line}`);
    hasFailure = true;
    console.log('');
  }
}

// Audit frontend (root)
auditWorkspace('Frontend (root)', root);

// Audit backend
auditWorkspace('Backend', path.join(root, 'backend'));

if (hasFailure) {
  console.error(
    '🚨 Dependency audit failed. Run `npm audit fix`, or for SDK-level items with no fixed release, document them in the ALLOWED map in this script.',
  );
  process.exit(1);
} else {
  console.log('✅ All workspaces passed dependency audit.');
}
