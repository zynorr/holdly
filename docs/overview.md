# Overview

A short product brief. For the pitch, see the [README](../README.md); for internals, see [architecture.md](architecture.md).

## Problem

Cross-border freelance work has a trust gap: clients will not pay before seeing the work, and creators will not hand it over before being paid.

- Platform escrow closes it by taking custody, but adds fees, payout delays and counterparty risk.
- Smart-contract escrow needs a wallet, gas and bytecode review that most freelancers will never do.

The users are independent designers, developers, writers and small studios working with clients abroad — amounts too small for a lawyer, too large to lose.

## Users

| User | Need |
|---|---|
| Creator | Proof the money exists before handing over the deliverable |
| Buyer | A recoverable payment if the work never arrives, and a way to verify what was delivered |
| Operator | A small set of explicit tools for the rare cases that need a human |

## Objectives

1. Make the terms explicit before money moves: amount, deadline, 48-hour review, 15% bond.
2. Hold the buyer's payment so the merchant cannot settle it unilaterally.
3. Give the creator a reason to deliver: a bond that is lost after a missed deadline.
4. Never expose the deliverable before release, and let the buyer verify it cryptographically.

## Solution

- **Payment hold** — a Fiber invoice created with a payment hash but no preimage. It can be settled only by the release path, or cancelled to refund.
- **Bond hold** — a second invoice funded by the creator; returned on release, seized after a missed deadline.
- **Delivery key** — the creator encrypts with a random `K` and commits `SHA-256(K)`. Release reveals `K`; the buyer checks it before decrypting.
- **No contract** — the rules live in the vault service and state machine, not in deployed bytecode.

## Flows

**Happy path:** create deal → prepare payment hold → share link → buyer pays → bond invoice issued → creator funds bond → encrypted delivery → buyer approves → payment settles, bond returns, `K` revealed → buyer decrypts and verifies.

| Situation | Behaviour |
|---|---|
| Buyer does nothing after delivery | Worker releases after 48h when at least 1h of TLC life remains; otherwise `ADMIN_ALERT` |
| Buyer disputes | `DISPUTED`; an operator resolves to release or refund |
| Creator never delivers | Payment refunded; bond seized (buyer payout is a separate operator step) |
| Bond never funded | Buyer's hold cancelled; deal refunded |

## Scope

- **Working:** accounts, capability links, drafts, dual holds, hosted payment and bond, encrypted delivery, approve/dispute with evidence references, verified download, creator and buyer receipts, operator tools and dispute queue, reconcile worker, 48h auto-release.
- **Verified live:** the full lifecycle on CKB testnet, including auto-release (a delivered deal was backdated past the window and the worker released it).
- **Not built:** evidence file uploads, notifications, CSRF, audit writer, general rate limiting (only the hosted payment route is limited), RUSD, M-Pesa, card, KYC, mainnet.
