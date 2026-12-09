# `@peersyst/fiber-lsp-sdk` evaluation

Source: <https://github.com/Peersyst/fiber-lsp-sdk> (npm package `0.1.0-alpha.1`)

## Two SDKs compared

| | `@peersyst/fiber-lsp-sdk` | `fiber-lsp-sdk` (joii2020) |
|---|---|---|
| Version | `0.1.0-alpha.1` | `0.1.0` |
| Runtime | Node ≥20.19, ESM + CJS | **Node ≥24**, ESM only |
| Fiber target | **v0.11.0-rc2** | **v0.11.0-rc1** |
| Maturity | ~101 commits, published alpha | 9 commits, 1 star, no GitHub releases |
| LSP server included | No | No |
| Signing | TypeScript musig2, signing policy, digest checks | Rust/WASM signer bridge |
| Storage | Injected storage; nonces not recoverable if lost | `BrowserStorage` (IndexedDB, encrypted) / `MemoryStorage`, backup export |
| **Hold invoices** | **Yes** — preimages, hold invoice lifecycle | **No hold-invoice API exposed**; create/pay normal invoices only |
| Watchtower | Signing/evidence flows | Not exposed at SDK level |
| Extras | Operator registration client, channel evidence | Local devnet + browser demo, WebSocket relay, recovery |

Source: <https://github.com/joii2020/fiber-lsp-sdk-ts>

### What joii2020’s repo is useful for

- Its **`examples/devnet`** boots a local LSP-enabled Fiber devnet with `offckb`, includes a browser demo with two users, tenant registration, channel open, invoice payment, and recovery. That is a useful reference for standing up an LSP testbed even if we do not adopt its SDK.
- Its browser storage / WASM signing model and same-origin WebSocket relay are worth reading for wallet UX.

### Why it does not fit Holdly’s escrow flow

Holdly depends on **commitment-first hold invoices**: the creator commits `SHA-256(K)`, the merchant creates an invoice with only `payment_hash`, the buyer pays, and the merchant settles with `K` or cancels to refund.

`fiber-lsp-sdk` exposes `createInvoice` / `payInvoice` / `keysend`; its types and integration guide show amount-based normal invoices, with no preimage, settle, or cancel surface. It therefore cannot replace the Peersyst SDK for a non-custodial Holdly preimage flow, and cannot by itself drive the payment/bond escrow lifecycle.

## What it is

A **client-side signer SDK** for Fiber hosted-LSP integrations. It does **not** run an LSP or a Fiber node. It makes the user's app (browser, mobile, Node) the key holder for channels hosted at an LSP:

- Derives channel secrets from a master seed.
- Produces musig2 (BIP-327) partial signatures on request.
- Enforces a signing policy so the client never blind-signs.
- Provides channel open/close, payments, hold invoices, payment history, events, and evidence reads.

The LSP operator runs the Fiber node and exposes tenant endpoints (`lsp_register_tenant`, `lsp_get_status`, `lsp_revoke_tenant_tokens`). The SDK includes `LspOperatorClient` for the backend side of registration.

## Compatibility and maturity

- Package is **alpha**: API, storage format, and supported Fiber version may change without migration. Pin the exact version.
- Upstream reference is **Fiber `v0.11.0-rc2`** — the first tag with hosted LSP merged.
- Node `>=20.19`; this repo is `>=22.12`, so no runtime issue.
- Runtime deps are small (`@noble/*`, `@scure/*`); ESM + CJS; works in browsers and React Native.
- No I/O of its own: the host injects storage, `fetch`, timers, randomness, and clock.
- Keys are recoverable from the mnemonic, but musig2 nonces live in storage; rebuilding a lost storage is not implemented.

## Where it could help Holdly

| Area | Fit | Notes |
|---|---|---|
| Tester wallets without self-hosting nodes | **High** | Buyers/creators get an LSP-hosted channel; the app holds keys. Removes `testnet:pay` and the shared demo wallet. |
| Non-custodial creator preimage | **Medium–high** | The SDK derives hold-invoice preimages on the device. A creator device could release the preimage after approval instead of the server holding it. Requires a lifecycle redesign. |
| Hosted pay action | **Medium** | The SDK is client-side, not a server payer. It does not replace the planned server-side demo-wallet route, but could make that route unnecessary for real testers. |
| Bond flow | **Low** | Bond policy, seizing, and payout remain Holdly logic; no direct support. |
| Encrypted delivery | **None** | Orthogonal; keep AES-GCM manifest flow as-is. |
| Public relay channels | **Alternative** | LSP hosting replaces manual channel opening to public nodes. |

## The most useful hybrid for this project

Keep Holdly as the **merchant/invoice issuer**, and give testers an **LSP-hosted Fiber wallet**:

```text
creator (Holdly web)        buyer (LSP wallet SDK)
      │                            │
      └── merchant node ◀── route ──┘
             (invoice issuer)
```

- Buyer pays the real hold invoice from an LSP-hosted wallet.
- Creator can use the same wallet approach to fund the bond invoice.
- No custodial shared demo wallet, no `testnet:pay`, no inbound P2P exposure.

This is the cleanest path to “any tester can pay” **if** an LSP sandbox/provider is available.

## Blockers

1. **No LSP server yet.** The SDK needs a hosted-LSP-enabled Fiber node and operator endpoints. We would need a provider or to run the LSP ourselves.
2. **Version jump.** Our live path is proven on `v0.10.1`; the SDK tracks `v0.11.0-rc2` with V2-only channels and hosted-LSP APIs. Upgrading requires re-running the full lifecycle.
3. **Wallet UX and key management.** Real testers would need seed creation, secure storage, recovery warnings, and signing-policy review — not a hackathon-sized addition.
4. **Alpha risk.** Storage/API breaks are explicitly unversioned.
5. **Merchant compatibility.** If the merchant stays on `v0.10.1`, confirm the LSP-hosted `v0.11` wallet can route to it; do not assume cross-version channel compatibility.

## Recommendation

**Do not integrate it before the hackathon demo ships.** Continue with the verified `v0.10.1` path and the guarded `testnet:pay` helper.

Revisit it post-hackathon as the preferred way to remove node operations from testers, in this order:

1. Stand up or contract an LSP sandbox on Fiber `v0.11.0-rc2`.
2. Spike the SDK in a separate branch: mnemonic → master seed → storage → tenant registration → channel open.
3. Test paying a Holdly merchant hold invoice from the LSP wallet.
4. Decide whether the creator preimage should move to the device (non-custodial) or stay server-side.
5. Re-run the full CKB lifecycle and security review before switching.
