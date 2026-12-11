# Documentation

Start with the root [`README.md`](../README.md) — it is the short version. The product and run guides below are also short; the deep dives are references you can jump into when you need them.

## Learn the product

| # | Document | Why |
|---|---|---|
| 1 | [`../README.md`](../README.md) | Problem, solution, features, screenshots, architecture, setup, status |
| 2 | [`overview.md`](overview.md) | Deeper product context, users, objectives, workflows, scope |
| 3 | [`demo-guide.md`](demo-guide.md) | Five-minute walkthrough of the deployed app |
| 4 | [`reviewer-guide.md`](reviewer-guide.md) | Code tour and the questions a judge is likely to ask |

## Understand the system

| # | Document | Why |
|---|---|---|
| 5 | [`architecture.md`](architecture.md) | Components, data model, state machine, trust boundaries |
| 6 | [`vault.md`](vault.md) | Deep dive: dual holds, commitment-first key, failure modes |
| 7 | [`api.md`](api.md) | Every endpoint, auth model, idempotency, errors |
| 8 | [`security.md`](security.md) | Authentication, authorization, secrets, data handling, limitations |
| 9 | [`fiber.md`](fiber.md) | Fiber behaviour, public testnet nodes, release builds, RUSD blocker |

## Run and deploy

| # | Document | Why |
|---|---|---|
| 10 | [`development.md`](development.md) | Setup, services, scripts, troubleshooting |
| 11 | [`run-locally.md`](run-locally.md) | Three local modes, including the no-Fiber simulated run |
| 12 | [`getting-started.md`](getting-started.md) | Short quickstart for the three run modes |
| 13 | [`testnet-runbook.md`](testnet-runbook.md) | Live CKB walkthrough and recorded runs |
| 13 | [`deployment.md`](deployment.md) | Deployment shape, environment, security checklist |
| 14 | [`cloudflare-pages.md`](cloudflare-pages.md) | UI hosting with a same-origin API proxy |
| 15 | [`render.md`](render.md) | API hosting alternative and free reconcile cron |
| 16 | [`tailnet-hosting.md`](tailnet-hosting.md) | Run the API beside Fiber with Tailscale Funnel |
| 17 | [`digitalocean.md`](digitalocean.md) | Droplet deployment with the `deploy/` bundle |
| 18 | [`google-cloud.md`](google-cloud.md) | Always Free `e2-micro` deployment, including Fiber on the same VM |
| 19 | [`fiber-lsp-sdk.md`](fiber-lsp-sdk.md) | Evaluation of hosted-LSP wallet SDKs (not integrated) |

## Status vocabulary used in these docs

- **Working** — implemented and exercised in this repository (tests and/or a live run).
- **Implemented, tested** — code and tests exist, but the path has not been executed live.
- **Fixture** — local mock data only; no API or Fiber call.
- **Not implemented** — no code path exists.
- **Post-hackathon** — explicitly deferred and absent from the UI.

When a document disagrees with the code, the code and the tests win. Please open an issue with the file and the line.
