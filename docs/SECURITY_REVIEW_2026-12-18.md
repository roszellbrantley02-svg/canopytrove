# Security Review — 2026-12-18

Full-repo review of Canopy Trove (backend, frontend, Firestore rules, Storage rules,
CI). Six findings tracked here. **1–3 are committed; 4–6 are specced and ready to
apply** — everything ships together in one push when 4–6 land.

| #   | Sev      | Finding                                                                                      | Status                  |
| --- | -------- | -------------------------------------------------------------------------------------------- | ----------------------- |
| 1   | Critical | Manual deploy workflow runs injected shell commands                                          | ✅ Committed `9c182114` |
| 2   | Critical | Apple subscription sync trusts client purchase details                                       | ✅ Committed `9c182114` |
| 3   | High     | Product scanner API calls omit App Check tokens                                              | ✅ Committed `9c182114` |
| 4   | High     | Firestore review rules expose private fields + allow forged review data                      | 🟡 Ready to apply       |
| 5   | High     | Account deletion can succeed while remote data remains                                       | 🟡 Ready to apply       |
| 6   | High     | Firebase rules target `(default)`; app uses named `canopytrove` DB (+ Storage named-DB read) | 🟡 Ready to apply       |

---

## 1. CRITICAL — Manual deploy workflow can run injected shell commands

**Where:** `.github/workflows/deploy-backend.yml:167`

The free-text `reason` `workflow_dispatch` input was interpolated straight into the
Summary step's shell script. A crafted input could execute arbitrary commands on a
runner holding deploy permissions.

**Fix:** Pass `reason` (and the other summary values) through the `DEPLOY_REASON` env
var, quoted at expansion. GitHub no longer pastes input into the shell body.

**Committed:** `9c182114` — `deploy-backend.yml`.

---

## 2. CRITICAL — Apple subscription sync trusts purchase details from the client

**Where:** `backend/src/services/ownerBillingService.ts:1241`

`syncOwnerAppleSubscription` took `productId` / `purchaseState` / `expirationDateMs`
from the client and wrote tier + status to Firestore. An eligible owner could submit a
fabricated future-dated purchase for a paid tier.

**Fix:** New `backend/src/services/appStoreServerApi.ts` fetches the **signed**
transaction from the App Store Server API and verifies Apple's JWS against Apple root
CAs. Sync now derives tier / expiry / planId from Apple's payload. Rejects
unverifiable transactions (400), non-auto-renewable types (400), and cross-user
`appAccountToken` replay (403). Degrades to client-trust (logged once) while the three
App Store Server API env vars aren't provisioned (`APPLE_APPSTORE_KEY_ID`,
`APPLE_APPSTORE_ISSUER_ID`, `APPSTORE_PRIVATE_KEY` .p8).

**Committed:** `9c182114` — `appStoreServerApi.ts` (+246), `ownerBillingService.ts`,
`ownerBillingService.test.ts` (3 new cases), `backend/.env.example`.

---

## 3. HIGH — Product scanner's API calls omit required App Check tokens

**Where:** `src/services/scanResolutionService.ts:164` (call sites); routes gate at
`scanIngestRoutes.ts:117` and `productResolveRoutes.ts:176`

All four fetch sites (ingest / coa-opened / contribute / resolve) sent no
`X-Firebase-AppCheck` header while the routes require one — scan resolution failed and
COA-open reporting + product contributions were dropped.

**Fix:** Added `buildScanRequestHeaders()` and wired all four call sites.

**Committed:** `9c182114` — `scanResolutionService.ts`.

---

## 4. HIGH — Firestore review rules expose private fields + allow forged review data

**Where:** `firebase/firestore.rules:293-334` (`storefront_app_reviews`); backend
filters at `storefrontCommunityService.ts:614`

`allow read: if isSignedIn()` let **any signed-in user read every review**, including
the raw `profileId` and `authorAccountId` — bypassing the pseudonymous
`authorProfileId` (SHA256 `author_<24hex>`) the backend returns. The author-update rule
didn't lock the key set, so an author could forge `ownerReply`, `helpfulCount`,
`helpfulVoterIds`, etc.

**Root cause:** the backend (Admin SDK, bypasses rules) is the only intended interface.
Production `EXPO_PUBLIC_STOREFRONT_SOURCE=api`; the client reads reviews embedded in the
backend detail payload and writes reports via `POST /storefront-details/:id/reports`.
There is **zero** direct client access to either collection.

**Fix:** Collapse both blocks to admin-only (fold in `storefront_reports` too —
same shape, also backend-managed):

```
match /storefront_app_reviews/{reviewId} {
  allow read, write: if isAdmin();
}

match /storefront_reports/{reportId} {
  allow read, write: if isAdmin();
}
```

**Files:** `firebase/firestore.rules`.

---

## 5. HIGH — Account deletion can succeed while remote data remains

**Where:** `src/services/accountDeletionService.ts:93`; summary keyed on login at
`accountDeletionSummary.ts:16`

`deleteOwnerPortalAccountData` swallowed every `.catch(() => undefined)`; the backend
profile delete was wrapped in a swallowing try/catch; then the Firebase login was
deleted. The success summary keyed **solely** on `authDeletionResult.ok` (login
deletion). Login gone + remote cleanup silently failed → reported full success with
orphaned Firestore/backend data, and the uid was gone so there was no way to retry.

**Fix:**

1. `deleteOwnerPortalAccountData` + backend delete return structured results instead of
   swallowing (`Promise.allSettled`, collect failed collection names).
2. **Reorder**: remote cleanup runs FIRST; only delete the login once remote is
   confirmed gone. A failed cleanup leaves the account reachable for a retry
   (resumable — uid survives).
3. Thread `remoteCleanup` into `buildCanopyTroveAccountDeletionSummary`; add a
   **`remote-cleanup`** reason. Report `ok:false` / `partial:true` when remote deletion
   isn't confirmed.
4. `remoteCleanup` param is optional → existing 4 tests pass unchanged. Add 2 cases
   (owner-doc delete rejects → `remote-cleanup` + login not deleted).

**Files:** `src/services/accountDeletionService.ts`, `accountDeletionSummary.ts`,
`+ tests`.

---

## 6. HIGH — Firebase rules target `(default)`; app uses named `canopytrove` DB

### 6a — Firestore rules deploy targeting

**Where:** `firebase.json:3` (single `firestore` config); production sets
`FIREBASE_DATABASE_ID=canopytrove` (`scripts/deploy-production.ps1:131`).

Firebase CLI pushes a single-config `firestore` block to `(default)` only. The rules
file already uses the `{database}` wildcard — the only gap is deploy targeting.

**Fix:** Make `firestore` a JSON array, one entry per database:

```json
"firestore": [
  { "database": "(default)",   "rules": "firebase/firestore.rules", "indexes": "firestore.indexes.json" },
  { "database": "canopytrove", "rules": "firebase/firestore.rules", "indexes": "firestore.indexes.json" }
]
```

Deploy: `firebase deploy --only firestore:canopytrove` (+ `firestore:(default)`).
Scripts only push `hosting` today — rules/indexes are a separate command.

### 6b — Storage rules read `/databases/canopytrove` (only default DB reachable)

**Where:** `firebase/storage.rules:25-56`; owner media upload at
`ownerPortalStorageService.ts:89`

`storefrontDoc` / `businessVerificationDoc` / `identityVerificationDoc` /
`subscriptionDoc` all call `firestore.get(/databases/canopytrove/...)`. **Storage rules
can only read the _default_ Firestore DB**, so those lookups fail against the named DB.
They feed only `canWriteOwnerStorefrontMedia`, gating owner storefront-media writes —
so owner uploads could be denied.

**Fix (signed URL):** Backend mints a short-lived **v4 signed upload URL** (Admin SDK,
same pattern as review photos), authorizing against the existing
`getOwnerAuthorizationState` (owner claim + verified business/identity + active
subscription + storefront match). A signed-URL write is authenticated by the URL
signature, so **rules aren't evaluated** for it — the named-DB helpers become dead and
get deleted; `dispensary-media` owner paths go admin-only at the rules layer.

Backend:

- **New** `backend/src/services/ownerPortalMediaUploadService.ts` —
  `createOwnerStorefrontMediaUploadSession()` (+test).
- Route `POST /owner-portal/storefront-media/upload-session` in
  `ownerPortalWorkspaceRoutes.ts` (uses `createOwnerPortalJsonRoute`).
- `parseOwnerStorefrontMediaUploadSessionBody` in `validationOwnerPortalWorkspace.ts`
  (+ re-export in `validation.ts`).

Client:

- `ownerPortalWorkspaceService.ts` — `createOwnerStorefrontMediaUploadSession()`.
- `ownerPortalStorageService.ts` — rewrite `uploadOwnerApprovedStorefrontMediaFile` to
  mint the session then `PUT` the blob to the signed URL (owner-private upload
  unchanged — no named-DB rule).
- `firebase/storage.rules` — drop the 4 named-DB helpers +
  `canWriteOwnerStorefrontMedia` / `validOwnerImageUpload`; make the two
  `dispensary-media/.../owner/...` matches admin-only.

SA needs `iam.serviceAccounts.signBlob` — **already required** by review photos.

**Files:** `firebase.json`, `firebase/storage.rules`, backend service (+test),
`ownerPortalWorkspaceRoutes.ts`, `validationOwnerPortalWorkspace.ts`, `validation.ts`,
`src/services/ownerPortalWorkspaceService.ts`, `src/services/ownerPortalStorageService.ts`.

---

## Ship plan

- **1–3:** committed in `9c182114`.
- **4–6:** apply per the specs above, then run:
  - `npx vitest run src/services/accountDeletion*.test.ts`
  - `cd backend && npm test` (tsx `--test`)
  - frontend + backend `tsc`
- **Deploy (rules):** `firebase deploy --only firestore:canopytrove`,
  `--only firestore:(default)`, and `--only storage`.
- **Push together** in one commit/PR once 4–6 are green.

---

# Round 2 — Findings 8–11 (Medium)

> Added 2026-12-18. These are the "next three → nine total" batch. Status column
> reflects what's applied in the working tree as of this writeup.

| #   | Sev    | Finding                                             | Status                           |
| --- | ------ | --------------------------------------------------- | -------------------------------- |
| 8   | Medium | Product-scan URL fetching — DNS-rebinding SSRF gap  | ✅ Applied                       |
| 9   | Medium | Generic URLs labeled as verified COAs               | ✅ Applied                       |
| 10  | Medium | Per-user rate limits run before user authentication | ✅ Applied                       |
| 11  | Medium | Scan-data handling doesn't match the privacy claims | 🟡 Scoped (toggle on, hold ship) |

---

## 8 — DNS-rebinding SSRF gap in brand-page resolution

**Where:** `backend/src/services/brandPageResolverService.ts` — `parseSafeUrl()`
resolved + validated DNS, returned only the `URL`, then `fetchHtml()` called
`fetch(url)` which re-resolved the hostname independently. TOCTOU: attacker DNS
answers the validator with a public IP and the connect with `127.0.0.1`.

**Fix:** `parseSafeUrl` now returns `{ url, pinnedIp }` (first validated non-blocked
address). `fetchHtml` builds a per-hop undici `Agent` whose `connect.lookup` ignores
the hostname and always returns the validated IP (array form — undici invokes lookup
with `{ all: true }`). Redirect hops re-validate via `parseSafeUrl` and re-pin. Each
hop's dispatcher is closed in a `finally` so the socket pool doesn't leak. undici 6.x
is already resolvable (Node 22 global fetch is undici) — no new dependency.

**Verified:** live pin proof — a hostname that won't resolve was forced onto
`127.0.0.1` and returned `200`; `makePinnedDispatcher` exported for tests; the 13
existing `isBlockedIp` tests stay green.

**Files:** `backend/src/services/brandPageResolverService.ts`.

---

## 9 — Generic URLs labeled as verified COAs

**Where:** `isCoa()` (in `productCatalogService.ts`) matches broad patterns
(`/report`, `?id=`, `?coa=`); `parseCoa()` → `detectLab()` returns `null` →
`parseGenericCoa()` **always** returns a truthy `{ labName: 'generic' }` COA.
`scanIngestionService.resolveCode` (and the mirrored `productResolveRoutes.resolveCode`)
saw a truthy COA and set `catalogState: 'verified'`.

**Fix:** `verified` only when `detectLab(url)` returns a real lab **and** parsing
succeeds; otherwise `catalogState: 'generic'` (unconfirmed). Added `'generic'` to the
`ProductCatalogState` union in both `backend/src/types.ts` and
`src/services/scanResolutionService.ts`, and widened the `ContributePrompt` prop in
`ScanResultScreen.tsx`. The `chained_to_known_lab` branch stays `verified` (it _is_
a known lab). Products don't render a verified badge, so a generic match now correctly
shows the contribute prompt instead of masquerading as a lab COA. The `isCoa()` unit
tests are unaffected (they test `isCoa`, not the `catalogState` assignment).

**Applied in both mirror files:** `scanIngestionService.ts` **and** `productResolveRoutes.ts`.

**Files:** `backend/src/types.ts`, `src/services/scanResolutionService.ts`,
`backend/src/services/scanIngestionService.ts`, `backend/src/routes/productResolveRoutes.ts`,
`src/screens/ScanResultScreen.tsx`.

---

## 10 — Per-user rate limit ran before authentication

**Where:** `userRateLimit.extractUid()` reads `request.verifiedUid`, which is only
attached by auth middleware. But the phone routes resolve the uid _inside_ the handler
(`resolveVerifiedRequestAccountId`) and the tax route attaches it _inside_
`createOwnerPortalJsonRoute` → `resolveOwnerPortalRequestAccess` — all **after** the
`userLimit`/`sendUserRateLimiter` middleware ran. So on both routes the user limiter
saw no uid and silently fell through to IP-only. SMS-pumping protection was dead.

**Fix:** new `createRequireVerifiedUidMiddleware()` in `userRateLimit.ts` — verifies the
Firebase ID token (`checkRevoked=true`, no recency window) and attaches `verifiedUid`
to the request. Inserted **before** the per-user limiter on all three routes
(phone send, phone confirm, tax-ID verify). The handlers still re-verify for their own
business logic — fine, `verifyIdToken` is cheap. Net effect: unauthenticated requests
401 before the limiter (they already 401'd in the handler), and authenticated owners now
actually hit the per-user cap.

**Files:** `backend/src/http/userRateLimit.ts`,
`backend/src/routes/phoneVerificationRoutes.ts`,
`backend/src/routes/ownerPortalTaxVerificationRoutes.ts`.

---

## 11 — Scan privacy vs. claims (scoped, hold ship)

**Where:** backend persists `installId`, `rawCode`, and exact `geoHint.lat/lng`
(`scanIngestionService.persistScan`). The privacy label says location is never persisted
with scan records. The client currently sends `location: undefined`
(`ScanResultScreen.tsx`), so no coords reach the backend today — the label is
_accidentally_ true. Real gaps: no opt-out check before `ingestScan`, and `rawCode`
stored raw.

**Plan (two halves):**

1. **Backend hardening (small):** round `geoHint` to ~2 decimals before writing;
   sanitize/cap `rawCode`. `buildScanRecordId` hashes via `normalizeScanFingerprint`,
   so sanitizing won't disturb dedupe.
2. **Opt-out toggle (net-new):** `SCAN_PRIVACY_KEY` in `analyticsConfig.ts` (mirror
   `INSTALL_ID_KEY`), a `SettingsRow` with `value={boolean}` + `onToggle` in the
   Safety & Privacy section (PremiumSwitch already renders it), and a read in
   `ScanResultScreen`'s ingest effect to gate the `ingestScan` call.

**Files (when built):** `backend/src/services/scanIngestionService.ts`,
`src/services/analyticsConfig.ts`, `src/screens/SettingsScreen.tsx`,
`src/screens/ScanResultScreen.tsx`, `docs/APP_STORE_PRIVACY_LABEL.md`.

---

## Round 2 ship plan

- **8, 9, 10:** applied in the working tree. Typecheck green (backend + frontend),
  existing tests green.
- **11:** toggle is on but the whole batch **holds the ship** until everything is done.
- **Push together** in one commit/PR once 11 lands and the full batch is green.

---

# Round 3 — Findings 12–15 (Apple IAP, release gate, tax ownership, runbook)

> Added 2026-12-18. Final batch before the push.

| #   | Sev         | Finding                                                              | Status     |
| --- | ----------- | -------------------------------------------------------------------- | ---------- |
| 12  | Medium      | Apple subscription notifications need config + App Check exemption   | ✅ Applied |
| 13  | Medium      | Stripe release check can approve a test key                          | ✅ Applied |
| 14  | Conditional | Tax verification needs owner-to-storefront check before enabling     | ✅ Applied |
| 15  | Low         | Security runbook has incorrect rotation commands + wrong health path | ✅ Applied |

---

## 12 — Apple notification config + App Check exemption

**Where:** `appStoreNotificationService.ts:54` throws if `APPLE_APP_APPLE_ID` is
unset; the global `appCheckGuard.ts` didn't exempt the Apple server-to-server
notification route. Two gaps:

1. **Config gap** — neither `deploy-production.sh` nor `.ps1` set ANY `APPLE_*`
   var. The numeric app ID is required by `SignedDataVerifier`; without it every
   App Store Server Notification V2 throws before signature verification.
2. **App Check gap** — the route (`POST /apple-notifications/v2`) is mounted after
   `createAppCheckGuardMiddleware()`, and Apple's edge sends no App Check token,
   so `APP_CHECK_ENFORCEMENT=enforce` would 401 it before the JWT is verified.

**Fix:**

- `appCheckGuard.ts` — added `/apple-notifications/v2` to `EXEMPT_PATH_PREFIXES`
  (Apple-signed JWT is stronger than client attestation).
- `config.ts` — added `appleAppAppleId` + `appleOwnerIapBundleId` to `serverConfig`.
- `deploy-production.{sh,ps1}` — added `APPLE_OWNER_IAP_BUNDLE_ID` +
  `APPLE_APP_APPLE_ID=6762499234` to the env block, and the three IAP signing
  secrets (`APPLE_APPSTORE_KEY_ID`, `APPLE_APPSTORE_ISSUER_ID`,
  `APPLE_APPSTORE_PRIVATE_KEY`) to the `--set-secrets` list (already in Secret
  Manager per Rozell).
- `check-release-readiness.ts` — added a recommended `Apple IAP app ID` check.

**Files:** `backend/src/http/appCheckGuard.ts`, `backend/src/config.ts`,
`scripts/deploy-production.sh`, `scripts/deploy-production.ps1`,
`backend/scripts/check-release-readiness.ts`.

---

## 13 — Stripe release check can approve a test key

**Where:** `createHostedEnvPlaceholder('STRIPE_SECRET_KEY')` returned the literal
`'sk_live_placeholder'` whenever Cloud Run mounted the secret via `valueFrom`.
That passed the `startsWith('sk_live_')` gate → false green, even though the check
never saw the real key (a mounted `sk_test_` would pass too).

**Fix:** placeholder now returns `'__SECRET_MOUNTED__'`. The check splits three
ways: verified `sk_live_` (PASS, recommended), mounted-from-secret (PASS with an
explicit "confirm the version offline" note), or literal `sk_test_`/unset (the
real catches). Distinguishes "secret configured" from "live key verified."

> Note: TS 5.9.3 chokes on adjacent-string-literal concatenation inside a nested
> ternary arm (parses as `:` expected). Explicit `+` operators added.

**Files:** `backend/scripts/check-release-readiness.ts`.

---

## 14 — Tax verification owner-to-storefront check

**Where:** `verifyOwnerTaxId` took `primaryDispensaryId` straight from the request
body and matched it to OCM/tax records — never confirming the caller _owns_ that
storefront before tagging `ownerProfiles` with `taxVerifiedAt`. Anyone knowing a
victim's TPID + any storefront ID could poison the claim-auto-approval chain.

**Fix:** added a **Step 0** gate reusing `hasShopOwnershipVerification(ownerUid,
dispensaryId)` (fail-closed, no circular import). Runs as Step 0a/0b:

- **0a** DB-reachable check FIRST — the gate reads Firestore and is fail-closed,
  so a DB outage would otherwise masquerade as `storefront_not_owned` instead of
  the accurate `db_unavailable`.
- **0b** ownership gate → returns new `storefront_not_owned` reason.

Client: added `storefront_not_owned` to the reason union + a friendly message in
`OwnerPortalTaxVerificationScreen.reasonToFriendly`. Flag defaults off — fix
lands before the feature is enabled.

**Files:** `backend/src/services/taxIdVerificationService.ts`,
`src/services/ownerPortalTaxVerificationService.ts`,
`src/screens/OwnerPortalTaxVerificationScreen.tsx`.

---

## 15 — Runbook rotation commands + health endpoint

**Where:** `SECURITY.md` (×2 — normal + emergency rotation) used
`--update-env-vars ADMIN_API_KEY=projects/.../versions/latest`, which stores the
resource PATH as a literal env value instead of mounting the secret. It also
health-checked `/healthz`, which doesn't exist — the backend exposes
`/health`, `/livez`, `/readyz`.

**Fix:** both blocks now use `--set-secrets ADMIN_API_KEY=ADMIN_API_KEY:latest`
(matching the real deploy script) with a note that a lone `--set-secrets` replaces
the container secret set on some gcloud versions (deploy script is the safe path).
Health check → `/readyz` + `/health`, with a note that there's no `/healthz`.

**Files:** `SECURITY.md`.

---

## Verification (Round 3)

- Backend `tsc --noEmit`: **0**. Frontend `tsc --noEmit`: **0**.
- Backend tests: **421 total, 419 pass, 2 skipped, 0 fail**.
- Frontend tests: **367 pass, 0 fail** (fixed a pre-existing expo-image-manipulator
  resolver failure in `useStorefrontProfileModel.test.tsx` by stubbing the avatar
  service — unrelated to 12–15, surfaced by the avatar commit).
- `taxIdVerificationService`: **10/10** (after the 0a/0b reorder).
- `scanIngestionService`: **5/5** (per-case `expectedState`; the generic COA case
  now asserts `generic`, the five known-lab cases assert `verified`).

---

## Ship plan (everything)

**Committed but unpushed (2):**

- `f1aa4f8d` — avatar→Storage + server-side; backend-filter delivery/hot-deals.
- `9c182114` — server-side Apple txn verification + App Check on scan calls.

**Already on origin:** SDK 58 upgrade (`16b97cb5`, app.json → 1.0.5), delivery tap,
SEO, etc.

**Working tree (fixes 8–15 + test/doc fixes):** commit as one batch, push, then
deploy backend + Firebase rules/storage + EAS.

- **Deploy order:** backend Cloud Run → `firebase deploy --only firestore:canopytrove,
(default), storage` → `eas submit` (1.0.5) once the batch is green.
