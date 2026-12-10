# Documentation

Read in this order.

| # | Document | Why |
|---|---|---|
| 1 | [`../README.md`](../README.md) | What Holdly is, what works, verified live evidence, limitations |
| 2 | [`reviewer-guide.md`](reviewer-guide.md) | 5-minute demo and code tour for judges |
| 3 | [`architecture.md`](architecture.md) | Components, data model, state machine, trust boundaries |
| 4 | [`api.md`](api.md) | Every endpoint, auth model, idempotency, errors |
| 5 | [`testnet-runbook.md`](testnet-runbook.md) | Exact live CKB walkthrough and the verified run |
| 6 | [`fiber.md`](fiber.md) | Fiber behavior, public testnet nodes, release builds, RUSD blocker |
| 7 | [`vault.md`](vault.md) | Deep dive: dual holds, commitment-first key, failure modes |
| 8 | [`deployment.md`](deployment.md) | Environment variables, migrations, hosting shape, security checklist |
| 9 | [`getting-started.md`](getting-started.md) | Fixture UI, API, and testnet setup from zero |
| 10 | [`cloudflare-pages.md`](cloudflare-pages.md) | Deploy the UI on Cloudflare Pages with a same-origin API proxy |
| 11 | [`render.md`](render.md) | Deploy the API on Render, free reconcile trigger, Fiber caveats |
| 12 | [`tailnet-hosting.md`](tailnet-hosting.md) | Run the API beside Fiber and expose it with Tailscale Funnel |
| 13 | [`fiber-lsp-sdk.md`](fiber-lsp-sdk.md) | Evaluation of hosted-LSP wallet SDKs (not integrated) |

## Status vocabulary used in these docs

- **Working** — implemented and exercised in this repo (tests and/or live run).
- **Implemented, unit-tested** — code and tests exist, but the path was not executed live.
- **Fixture** — local mock data only; no API/Fiber call.
- **Not implemented** — no code path exists.
- **Post-hackathon** — explicitly deferred and absent from the UI.

When a document disagrees with the code, the code and the tests win. Please open an issue with the file and line.
