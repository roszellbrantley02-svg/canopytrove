import fs from 'node:fs/promises';
import path from 'node:path';
import {
  AppStoreServerAPIClient,
  Environment,
  SignedDataVerifier,
  type JWSTransactionDecodedPayload,
} from '@apple/app-store-server-library';
import { logger } from '../observability/logger';

/**
 * Server-side Apple transaction verification for the owner-billing sync path.
 *
 * The frontend posts StoreKit purchase fields (productId, purchaseState,
 * expirationDateMs...) to `syncOwnerAppleSubscription`, but every one of those
 * is client-asserted and trivially forgeable by an eligible owner - a fabricated
 * future-dated purchase would grant a paid tier. This module closes that hole:
 * it asks Apple (App Store Server API) for the *signed* transaction for a
 * transactionId, verifies Apple's JWS signature against Apple's root CAs, and
 * returns the authoritative payload. The caller derives tier / status / expiry
 * from THAT, never from the client body.
 *
 * Kept as its own module (not folded into appStoreNotificationService) to avoid
 * a circular import: appStoreNotificationService -> ownerBillingService, and
 * ownerBillingService -> (here) -> ownerBillingService's db helpers would cycle.
 * This module only reads env + the root CA dir + the Apple lib, and is imported
 * by ownerBillingService.
 *
 * Graceful degradation: when the App Store Server API env vars are not
 * configured, `fetchVerifiedAppleTransaction` returns
 * `{ status: 'not_configured' }` so the sync can fall back to the legacy
 * client-trust path (logged once) instead of hard-failing every owner before the
 * credentials are provisioned. The moment they're set, verification becomes
 * mandatory and a failed/unverifiable transaction is rejected.
 */

const APPLE_ROOT_CA_DIR = path.resolve(__dirname, '..', 'certs', 'apple-root-cas');
const APPLE_BUNDLE_ID = process.env.APPLE_OWNER_IAP_BUNDLE_ID?.trim() || 'com.rezell.canopytrove';
const APPLE_APP_APPLE_ID_RAW = process.env.APPLE_APP_APPLE_ID?.trim();
const APPLE_APP_APPLE_ID = APPLE_APP_APPLE_ID_RAW ? Number.parseInt(APPLE_APP_APPLE_ID_RAW, 10) : 0;

// App Store Connect API key (In-App Purchase / "Team Key" type). Key ID + Issuer
// ID are the public halves; the .p8 private key rides in APPLE_APPSTORE_PRIVATE_KEY
// as PEM (either the raw PEM body, a bare base64 body, or an absolute path).
const APPLE_KEY_ID = process.env.APPLE_APPSTORE_KEY_ID?.trim() || '';
const APPLE_ISSUER_ID = process.env.APPLE_APPSTORE_ISSUER_ID?.trim() || '';
const APPLE_PRIVATE_KEY_RAW = process.env.APPLE_APPSTORE_PRIVATE_KEY?.trim() || '';
const APPLE_PRIVATE_KEY_PATH = process.env.APPLE_APPSTORE_PRIVATE_KEY_PATH?.trim() || '';

export type AppleTransactionVerification =
  | { status: 'not_configured' }
  | { status: 'verified'; payload: JWSTransactionDecodedPayload; environment: Environment }
  | { status: 'failed'; reason: string };

let cachedRootCAs: Buffer[] | null = null;
let cachedVerifiers: { production: SignedDataVerifier; sandbox: SignedDataVerifier } | null = null;
let cachedApiClient: {
  production: AppStoreServerAPIClient;
  sandbox: AppStoreServerAPIClient;
} | null = null;
let notConfiguredLogged = false;

async function loadAppleRootCAs(): Promise<Buffer[]> {
  if (cachedRootCAs) {
    return cachedRootCAs;
  }
  let entries: string[];
  try {
    entries = await fs.readdir(APPLE_ROOT_CA_DIR);
  } catch {
    throw new Error(
      `Apple Root CA directory missing at ${APPLE_ROOT_CA_DIR}. ` +
        'Run `node backend/scripts/fetch-apple-root-cas.mjs` before deploying.',
    );
  }
  const certFiles = entries.filter((name) => name.toLowerCase().endsWith('.cer'));
  const certs = await Promise.all(
    certFiles.map((name) => fs.readFile(path.join(APPLE_ROOT_CA_DIR, name))),
  );
  if (!certs.length) {
    throw new Error(
      `No .cer files found in ${APPLE_ROOT_CA_DIR}. ` +
        'Run `node backend/scripts/fetch-apple-root-cas.mjs` before deploying.',
    );
  }
  cachedRootCAs = certs;
  return certs;
}

function readPrivateKeyFile(fileRef: string): string | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const nodeFs = require('node:fs') as typeof import('node:fs');
    return nodeFs.readFileSync(fileRef, 'utf8');
  } catch {
    return null;
  }
}

function normalizePrivateKey(): string | null {
  const raw = APPLE_PRIVATE_KEY_RAW || APPLE_PRIVATE_KEY_PATH;
  if (!raw) {
    return null;
  }

  // Path to a .p8 file on disk (no PEM markers, no embedded newlines).
  if (!raw.includes('BEGIN PRIVATE KEY') && !raw.includes('\n')) {
    const fromFile = readPrivateKeyFile(raw);
    return fromFile ?? (raw.length > 200 ? raw : null);
  }

  // Bare base64 body (App Store Connect sometimes hands you the key without the
  // PEM header/footer).
  if (!raw.includes('BEGIN') && raw.length > 200) {
    return `-----BEGIN PRIVATE KEY-----\n${raw}\n-----END PRIVATE KEY-----\n`;
  }

  return raw;
}

function isConfigured(): boolean {
  return Boolean(APPLE_KEY_ID && APPLE_ISSUER_ID && normalizePrivateKey());
}

function getVerifiers(rootCAs: Buffer[]): {
  production: SignedDataVerifier;
  sandbox: SignedDataVerifier;
} {
  if (cachedVerifiers) {
    return cachedVerifiers;
  }
  cachedVerifiers = {
    production: new SignedDataVerifier(
      rootCAs,
      true,
      Environment.PRODUCTION,
      APPLE_BUNDLE_ID,
      APPLE_APP_APPLE_ID,
    ),
    sandbox: new SignedDataVerifier(
      rootCAs,
      true,
      Environment.SANDBOX,
      APPLE_BUNDLE_ID,
      APPLE_APP_APPLE_ID,
    ),
  };
  return cachedVerifiers;
}

function getApiClient(signingKey: string): {
  production: AppStoreServerAPIClient;
  sandbox: AppStoreServerAPIClient;
} {
  if (cachedApiClient) {
    return cachedApiClient;
  }
  cachedApiClient = {
    production: new AppStoreServerAPIClient(
      signingKey,
      APPLE_KEY_ID,
      APPLE_ISSUER_ID,
      APPLE_BUNDLE_ID,
      Environment.PRODUCTION,
    ),
    sandbox: new AppStoreServerAPIClient(
      signingKey,
      APPLE_KEY_ID,
      APPLE_ISSUER_ID,
      APPLE_BUNDLE_ID,
      Environment.SANDBOX,
    ),
  };
  return cachedApiClient;
}

/**
 * Fetch the signed transaction for `transactionId` from Apple and verify its
 * signature. Tries production first (real purchases), then sandbox (test
 * purchases + TestFlight), mirroring the notification service's env-fallback.
 *
 * Returns 'not_configured' when the App Store Server API credentials are absent
 * (so callers can fall back during the pre-provision window); 'failed' when they
 * ARE configured but Apple didn't return a verifiable transaction (fabricated id,
 * unknown id, or signature mismatch) - treat that as authoritative rejection.
 */
export async function fetchVerifiedAppleTransaction(
  transactionId: string,
): Promise<AppleTransactionVerification> {
  if (!isConfigured()) {
    if (!notConfiguredLogged) {
      notConfiguredLogged = true;
      logger.warn(
        '[appStoreServerApi] App Store Server API not configured - falling back to ' +
          'client-trust Apple sync. Set APPLE_APPSTORE_KEY_ID, APPLE_APPSTORE_ISSUER_ID, ' +
          'APPLE_APPSTORE_PRIVATE_KEY to enforce.',
      );
    }
    return { status: 'not_configured' };
  }

  const signingKey = normalizePrivateKey();
  if (!signingKey) {
    return { status: 'failed', reason: 'APPLE_APPSTORE_PRIVATE_KEY could not be read' };
  }

  const rootCAs = await loadAppleRootCAs();
  const verifiers = getVerifiers(rootCAs);
  const clients = getApiClient(signingKey);

  const attempts: Array<{
    env: Environment;
    client: AppStoreServerAPIClient;
    verifier: SignedDataVerifier;
  }> = [
    { env: Environment.PRODUCTION, client: clients.production, verifier: verifiers.production },
    { env: Environment.SANDBOX, client: clients.sandbox, verifier: verifiers.sandbox },
  ];

  let lastReason = 'unknown error';
  for (const attempt of attempts) {
    try {
      const response = await attempt.client.getTransactionInfo(transactionId);
      const signedTransactionInfo = response.signedTransactionInfo;
      if (!signedTransactionInfo) {
        lastReason = 'Apple returned no signedTransactionInfo';
        continue;
      }
      const payload = await attempt.verifier.verifyAndDecodeTransaction(signedTransactionInfo);
      return { status: 'verified', payload, environment: attempt.env };
    } catch (error) {
      lastReason = error instanceof Error ? error.message : String(error);
      logger.warn('[appStoreServerApi] transaction verify failed on ' + `${attempt.env}`, {
        transactionId,
        reason: lastReason,
      });
    }
  }

  return { status: 'failed', reason: lastReason };
}

/** True when the three App Store Server API env vars are present. */
export function isAppStoreServerApiConfigured(): boolean {
  return isConfigured();
}
