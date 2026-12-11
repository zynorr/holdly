# Reviewer guide

A 5-minute path through the project, plus where to verify each claim.

## 1. Run the fixture UI (no setup)

```bash
npm ci
npm run dev -- --port 3003
```

Open:

| Route | What to notice |
|---|---|
| `/` | Product story, 7.5% fee model, bond explained separately from buyer total |
| `/demo` | All nine deal states side by side, each labeled as a fixture |
| `/d/tok-fjord-await` | Buyer scope, fee breakdown, bond terms, key commitment |
| `/d/tok-fjord-await/pay` | Fixture checkout; explicitly no card/Fiber call |
| `/d/tok-greenline-refunded/status?preview=REFUNDED` | Refund + seized-bond state |
| `/admin` | Operator console (needs a token for live actions) + fixture table |
| `/login`, `/signup` | Real creator session form and account creation |

Fixture pages are intentionally labeled. Live data appears only for API deals.

## 2. See the live code path

| Claim | File |
|---|---|
| Session login, scrypt, hashed sessions | `src/server/auth/` |
| Buyer capability link, hashing, rotation | `src/server/deals/buyerToken.ts`, `dealAccess.ts` |
| Commitment-first payment hold | `src/server/deals/vaultService.ts` (`issuePaymentHold`) |
| Bond hold and dual-hold transition | `vaultService.ts`, `reconcileWorker.ts` |
| Dual holds → `FUNDS_LOCKED` | `reconcile.ts`, `reconcileWorker.ts` |
| Encrypted delivery + one-delivery rule | `vaultService.ts` (`submitDelivery`), `src/server/delivery/` |
| Buyer approve/release/key reveal | `vaultService.ts` (`release`, `revealDeliveryKey`) |
| Buyer dispute + operator resolution | `vaultService.ts` (`openDispute`, `resolveDispute`) |
| Refund/seizure/payout | `vaultService.ts`, `vaultRouter.ts` |
| Idempotency | `src/server/idempotency.ts` |
| Browser decrypt/verify | `src/lib/encryptedDelivery.ts`, `BuyerDeliveryCard.tsx` |

## 3. Run the tests

```bash
npm run lint
npm test
npm run build
```

Expected: **274 tests across 34 files**, clean type check, successful production build.

Tests cover:

- Fiber wire parsing, hold-invoice lifecycle, settlement polling, 7-day TLC
- Vault payment/bond holds, release/refund, seizure/payout, disputes
- Buyer capability authorization and creator ownership
- Encrypted delivery manifest, hash, size, tamper, duplicate delivery
- Idempotency replay/conflict, readiness contract, artifact stores
- Fee/bond math and fixture consistency

## 4. Verify the live claim

Read [`testnet-runbook.md`](testnet-runbook.md). The verified run on deal `19BCJTBJV7ZS`:

```
DRAFT → AWAITING_PAYMENT → AWAITING_BOND → FUNDS_LOCKED
→ DELIVERED → RELEASED → key REVEALED → buyer decrypts, plaintext hash matches
```

This used a real CKB testnet channel, Neon PostgreSQL, the merchant node, and the `testnet:pay` helper.

## 5. Questions a judge should ask — and where the answer is

| Question | Answer |
|---|---|
| Can a guessed public ID read the deal? | No. Buyer capability or owning creator required. |
| Can the buyer decrypt before release? | No. Key is returned only after `RELEASED`. |
| Can the creator see buyer funds? | The merchant node settles on approval; payout is a separate ledger/Fiber action. |
| Is this mainnet? | No. CKB testnet only. |
| Is RUSD proven? | No. CKB is the proven settlement rail. |
| Does the 48h window auto-release? | Yes — the reconcile worker releases when the window ends and a 1h TLC settle buffer remains. Observed live by backdating a delivered deal past the window. |
| Is M-Pesa implemented? | No. Removed from the UI and marked post-hackathon. |
| Can two deliveries exist? | No. Unique DB index + service guard. |
| What prevents double-spend on retry? | Fiber is idempotent for settle/cancel; `Idempotency-Key` covers HTTP retries. |

## 6. What is deliberately unfinished

Public deployment, rate limiting, CSRF middleware, audit-event writer, email notifications, card checkout, M-Pesa sandbox, KYC, RUSD, and hosted-LSP wallets. See the README limitations table.
