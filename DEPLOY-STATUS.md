# Canopy Trove — Deploy Status (FINAL — all three surfaces live)

## 1. Backend — Cloud Run ✅

- Revision: canopytrove-api-00258-lzr (latestReady)
- Build 70b58d8a: SUCCESS (tsc clean, includes publicPageUrl changes)
- /health 200 · /readyz 200 · 645 storefronts serving
- Note: the WinError 32 "crash" during deploy happened AFTER submit — deploy succeeded.

## 2. Web app — app.canopytrove.com ✅

- Firebase hosting:webapp deployed
- "Your public page" card verified in deployed \_\_common chunk (publicPageUrl match)

## 3. iOS + Android — EAS Update (OTA) ✅

- Published to channel: production
- Branch: production
- Runtime version: 1.0.3
- Platforms: android, ios
- Update group ID: 858ffef4-e60c-4ddb-a6da-53b2d3d2ccd7
- iOS update ID: 01a285a2-5db4-7c1e-8513-5ebdf595be14
- Android update ID: 01a285a2-5db4-74fb-b5ce-43532d8a0a05
- Message: "Owner portal public page linkback card"
- Commit: dcd5e933d33c5f2b5e867849a83a6f6f95b3d3a2
- Dashboard: https://expo.dev/accounts/rezell/projects/canopytrove/updates/858ffef4-e60c-4ddb-a6da-53b2d3d2ccd7
- EAS account: rezell (logged in via device flow, match 41)

## What owners see

"Your public page" card at bottom of Owner Portal Home:

- Storefront name + canopytrove.com/storefronts/{id}/ URL in green
- "Open Public Page" button -> opens in browser via Linking

## Files changed (6)

1. backend/src/services/ownerPortalWorkspaceAssembly.ts
2. backend/src/services/ownerPortalWorkspaceService.ts
3. backend/src/services/ownerPortalWorkspaceService.test.ts
4. src/types/ownerPortal.ts
5. src/services/ownerPortalPreviewService.ts
6. src/screens/OwnerPortalHomeScreen.tsx

## Tests

- Backend: 4/4 pass
- Frontend: 2/2 pass
- TypeScript: 0 errors

## Deferred (SEO generator files 6-7)

- seo-shared.mjs + generate-storefront-pages.mjs — "Owner-Verified" badge
- Zero claimed storefronts exist today; do when first batch of claimed owners arrives.

## Future deploy note (this Windows machine)

- gcloud builds submit may print WinError 32 (Defender locking file.tgz) AFTER
  submitting. Check `gcloud builds list` — if a build is running/succeeded,
  the deploy went through despite the crash.
- Or use the zip route (deploy-source.sh) but add a root package.json stub
  if Cloud Run insists on Buildpacks instead of Dockerfile.
