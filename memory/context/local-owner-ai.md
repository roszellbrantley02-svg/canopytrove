# Local Owner-AI via LM Studio (Canopy Trove)

Owner-portal AI calls served from the local box: **Cloud Run → cloudflared tunnel → LM Studio** running `qwen4-35b-a3b-uncensored` (AtomicChat Q8_0, 60.9GB, ctx 154624). Verified end-to-end 2026-12-17: all four generators return real AI output through Cloud Run in 8–28s.

## Architecture

| Piece           | Detail                                                                                                                                                                                                                                                                                                                                                                               |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Routes          | `ownerPortalAiRoutes.ts` — action-plan (GET), promotion-draft, profile-suggestion, review reply-draft (POST) under `/owner-portal/ai/*`                                                                                                                                                                                                                                              |
| Service         | `ownerPortalAiService.ts` — prompt + strict json_schema + validator + template fallback per generator; `generateJsonWithFallback` is the shared core                                                                                                                                                                                                                                 |
| Endpoint detect | `isLocalOwnerAiEndpoint()` = `!serverConfig.ownerAiSupportsJsonResponseFormat`; local gets 45s fetch budget, min 800 max_tokens floor, and `reasoning_effort: 'none'`                                                                                                                                                                                                                |
| Env (Cloud Run) | `OWNER_AI_BASE_URL=https://ins-behind-schema-evaluations.trycloudflare.com`, `OPENAI_MODEL=qwen4-35b-a3b-uncensored`                                                                                                                                                                                                                                                                 |
| Tunnel          | cloudflared quick tunnel (PID rotates); URL changes on restart — update `OWNER_AI_BASE_URL` via Knative PUT (`_tmp-set-openai-model.mjs` pattern) when it does                                                                                                                                                                                                                       |
| Auth for e2e    | Firebase ID token, owner claim already set; mint headlessly with `_tmp-mint-password.mjs <email> <password>` (Identity Toolkit signInWithPassword + web API key from `publicClientConfig.ts`). 60-min validity. Owner account: rozellbrantley@icloud.com (uid PTGZVrZuTxZDjst0ihiM079DmQi1); allowlist gating is off (prelaunch=false) so any signed-in user with owner claim passes |
| Tier gate       | AI routes require `resolveOwnerTier === 'pro'`; subscription doc patched via Firestore REST (`_tmp-ensure-owner-pro.mjs`), named DB `canopytrove`                                                                                                                                                                                                                                    |

## LM Studio quirks (measured, don't rediscover)

1. **Thinking leak**: Qwen4 GGUF template emits literal `/` blocks inside `content` (no `reasoning` field). Template honors `enable_thinking`/`reasoning_effort`, but LM Studio builds `chat_template_kwargs` only from its own prediction config — request-body kwargs are ignored (all 5 shapes probed).
2. **The kill switch that works**: top-level **`reasoning_effort: 'none'`** in the OpenAI-compatible request body. Baseline: think block + 600–900 tok spiral, finish=length. With it: no think tokens, finish=stop, 144–605 tok, 7–26s. Service sends it for local endpoints only (`631ad51`).
3. `chat_template_kwargs`, `reasoning.effort` object — both ignored. Only the flat `reasoning_effort` string reaches the template.
4. Model TTL-unloads to IDLE when idle; first request after idle pays wake cost (~2–4s, not minutes for Q8 mmap).
5. ~21 tok/s generation → 45s service budget ≈ 945 tok ceiling. Route-level Express timeout had to be raised too: global middleware is 30s (`app.ts`), so `/owner-portal/ai/*` gets `disableRequestTimeout()` + `createRequestTimeoutMiddleware(60_000)` (`e7915e4`). Cloud Run `timeoutSeconds` was briefly lowered to 60 during debugging (was 300) — restore to 300 when convenient.
6. LM Studio REST surface is thin: `/api/v0/models`, `/v1/*`. No template/prediction-config endpoints; config lives in `~/.lmstudio/.internal/user-concrete-model-default-config/<pub>/<model-dir>/*.gguf.json` (prediction + load fields) and per-chat in conversation files (`llm.prediction.reasoning.enableThinking`).

## JSON parse + validation pipeline

- `parseOwnerAiJson`: clean parse → think-stripped parse → string-aware balanced `{...}` scan (stripped, then raw). Think-strip regex must use alternation `(?:think|thinking)` — Node v22.14.0 on this box silently fails optional-letter groups like `(?:thinking?)`.
- Strict `json_schema` + `additionalProperties:false` holds shape well; enums enforced. **Schema/validator drift is the silent killer**: profile-suggestion's schema described a storefront-edit shape while its validator expected cardSummary/reasoning — every response failed validation → guaranteed fallback (`ba6b4e5`). When adding/changing a generator, diff schema keys against validator keys.
- Models can't count characters: `reasoning` fields run 400–500ch vs 220 cap with no sentence end inside the window. Trim ladder in `trimToWordBoundary`: (1) sentence/clause end `. ! ? ,` + whitespace → cut; (2) comma past half the cap → clause cut (`1d7ed33`); (3) space + "…" via `allowMidWordEllipsis` — reasoning fields only; titles/headlines keep clean-boundary trim.
- Fallbacks are loud: `usedFallback:true` in response + `x-ownerai-daily-remaining` header decrements either way + runtime incident logged (`source:'owner-portal-ai'`).

## Test/verify scripts (backend/scripts/)

| Script                                                                                                           | Purpose                                                                                                                |
| ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `_tmp-e2e-uncensored.mjs [model] [maxTok]`                                                                       | 4-generator audit vs validator rules, direct LM Studio. `NO_THINK=none` env adds reasoning_effort                      |
| `_tmp-replay-ownerai.mjs`                                                                                        | Replays REAL Cloud Run workspace payloads against LM Studio with raw output dump — the tool that found both bugs above |
| `_tmp-e2e-ownerai-cloudrun.mjs [idToken]`                                                                        | Full path: Cloud Run → tunnel → model, all 4 endpoints + quota header                                                  |
| `_tmp-mint-password.mjs <email> <pw>`                                                                            | Firebase ID token via Identity Toolkit password grant                                                                  |
| `_tmp-deploy.mjs`                                                                                                | REST image deploy (Cloud Build from HEAD sha tag, Knative PUT)                                                         |
| `_tmp-set-openai-model.mjs`, `_tmp-dump-owner-env.mjs`, `_tmp-ensure-owner-pro.mjs`, `_tmp-check-owner-tier.mjs` | Env flips / Firestore tier patching via ADC refresh token                                                              |

PowerShell blocks `.ps1`: use `node C:\Users\eleve\nodejs\node_modules\npm\bin\npx-cli.js <cmd>` for tsc/tsx. Git push exit-1 is stderr noise. Backend tests: `tsx --test` (node:test), env set before dynamic import.

## Known remaining gaps

- Occasional 1-in-10 FALLBACK remains at temp 0.4 (promotion-draft hit it twice in a sweep before the comma-trim fix; post-fix sweeps run 3/3 AI). If it bites again, the knobs are: per-generator length hints in prompts, or lower temperature further.
- Cloud Run `timeoutSeconds` = 60 (debug leftover, was 300).
- Quick tunnel URL is ephemeral — named Cloudflare tunnel is the permanent fix.
- Machine sleep degrades owner AI to templates (`usedFallback:true`) — keep-alive or accept fallbacks overnight.
