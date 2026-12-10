# Product overview

## The problem

Cross-border freelance work depends on a trust gap that neither side can close alone:

- A client will not send money before seeing the work.
- A creator will not hand over the work before being paid.
- Platform escrow closes the gap by taking custody, but adds fees, payout delays, account requirements, and its own counterparty risk.
- Smart-contract escrow closes it without custody, but requires a deployed contract, a funded wallet, gas, and bytecode review that most freelancers will never perform.

The people affected are independent designers, developers, writers, and small studios working with clients in another country, usually for amounts too small to justify a lawyer and too large to write off.

## Intended users

| User | Need |
|---|---|
| **Creator** (freelancer or small studio) | Certainty that the money exists before handing over the deliverable, and a fair process if the client disappears |
| **Buyer** (client or small business) | Certainty that the money is recoverable if the work never arrives, and a way to verify what was delivered |
| **Operator** | A small set of explicit tools for the rare cases that need a human decision |

Holdly does not require either party to understand Fiber. The creator sees a deal and a link; the buyer sees an invoice and a review screen. The protocol work happens behind the API.

## Product objectives

1. Make the escrow terms explicit **before** any money moves: amount, delivery deadline, 48-hour review window, 15% creator bond.
2. Hold the buyer's payment so that the merchant cannot settle it unilaterally.
3. Give the creator a reason to deliver: a bond that is lost when the deadline passes without a handoff.
4. Never expose the deliverable before release, and let the buyer verify it cryptographically.
5. Keep every terminal path reachable — release, refund, bond seizure, dispute — without inventing state.

## Solution overview

Holdly uses **two Fiber hold invoices** and a **committed delivery key**:

- The payment hold is created with a payment hash but no preimage. It can be settled only by the release path, or cancelled to refund.
- The bond hold is funded by the creator. On a missed delivery deadline it is seized; an operator then pays the seized bond to the buyer in a separate Fiber payment.
- The creator encrypts the deliverable in the browser with a random 32-byte key `K`, and commits `SHA-256(K)` when preparing the payment hold.
- On release, `K` is revealed. The buyer fetches the ciphertext, checks the commitment, decrypts locally with AES-256-GCM, and verifies the plaintext hash and size before saving.

No smart contract is deployed. The escrow rules live in the vault service and the state machine, which keeps the implemented surface small enough to review.

## Primary workflows

### Happy path

1. Creator signs up, creates a deal, and prepares the payment hold. The browser generates `K` and sends only `SHA-256(K)`.
2. Creator shares the buyer capability link.
3. Buyer pays the hold invoice (in the demo, with one click from the shared testnet payer).
4. Reconcile worker observes the payment and issues the bond invoice.
5. Creator funds the bond. Reconcile moves the deal to `FUNDS_LOCKED`.
6. Creator uploads the encrypted deliverable.
7. Buyer approves. Payment settles, bond returns, `K` is revealed.
8. Buyer downloads and verifies the plaintext locally.

### Non-happy paths

| Situation | Behaviour |
|---|---|
| Buyer does nothing after delivery | Worker releases after the 48h review window if at least 1h of TLC life remains; otherwise `ADMIN_ALERT` |
| Buyer disputes | Deal moves to `DISPUTED`; an operator resolves to release or refund |
| Creator never delivers | At the delivery deadline the payment is refunded and the bond is seized; an operator pays the seized bond to the buyer |
| Bond never funded | The buyer's hold is cancelled and the deal is refunded |
| Payment expires before it is paid | Deal `EXPIRED` |
| Settlement cannot complete in time | `ADMIN_ALERT`; no state is guessed |

## Core capabilities

- Creator accounts with scrypt passwords and revocable, hashed sessions.
- Capability-based buyer access with rotation and expiry.
- Deal drafts with a default 15% bond and a 48-hour review window.
- Commitment-first payment hold and separate bond hold.
- Hosted testnet payer for reviewers, capped and idempotent.
- Browser-side AES-256-GCM delivery with manifest and hash verification.
- Buyer approval, dispute, and verified download.
- Operator release, refund, seizure, bond payout, and dispute resolution.
- Printable creator receipts for API deals, built from real fees, bond, invoice states, and delivery hashes.
- Reconcile worker plus a token-protected HTTP trigger for cron hosting.
- Readiness contract, idempotency, and one-delivery-per-deal enforcement.
- Nine-state fixture gallery for UI review without a database.

## Current implementation scope

**Implemented and tested:** everything listed above, plus the API routes, database schema, and deployment configuration in this repository.

**Implemented but not yet observed live:** automatic release at the end of the 48-hour review window (unit and worker tested; needs a 48-hour wait).

**Deliberately absent:** dispute evidence upload, notifications, rate limiting, CSRF middleware, an audit-event writer, RUSD settlement, M-Pesa payout, card checkout, KYC, and mainnet.

See [`architecture.md`](architecture.md) for how the pieces fit and [`../README.md`](../README.md) for status and setup.
