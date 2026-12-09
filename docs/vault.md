# Holdly Vault design

> **Status:** implemented and unit-tested in the service layer, and **wired** to testnet API routes and a polling reconcile worker (`src/server/deals/vaultService.ts`, `vaultRouter.ts`, `reconcileWorker.ts`, `prismaVaultRepository.ts`). The UI still renders mock fixtures and never calls the API. No route or worker has been executed against a live PostgreSQL database or a live dual-hold; the service/worker tests use an in-memory repository and a fake Fiber gateway. Testnet only. No real money moves.

Holdly Vault is the product direction behind the demo: a **bonded, encrypted-delivery escrow** for small cross-border creative work. It is not a generic "hold an invoice" escrow. The buyer's payment is held, the creator posts a separate performance bond, and the deliverable remains encrypted until the payment settles.

**Positioning:** *Held until delivered. Bonded until it is. Encrypted until paid.*

---

## 1. Why a vault rather than plain escrow

A plain Fiber hold invoice solves one side of the trust gap: the buyer's money cannot disappear before delivery. It does not solve the other side. The creator can still miss the deadline with no cost, and the buyer cannot inspect a deliverable without receiving it for free.

The vault adds two mechanisms:

1. **A creator-funded delivery bond.** A second hold invoice puts the creator's own money at risk. A missed delivery deadline refunds the buyer and pays them the bond. The bond is a performance bond, not insurance.
2. **Commitment-first encrypted delivery.** The creator encrypts the deliverable with a key that is committed through the payment invoice. The buyer can verify the key before decrypting, and the platform cannot substitute a different file after settlement without breaking the commitments.

Fiber remains the settlement primitive. Holdly is still a **trusted escrow agent**: a hold invoice is not trustless escrow, because the payee/platform controls when to settle or cancel. The vault makes the agent's decisions conditional, observable, and auditable; it does not remove the agent.

---

## 2. Actors and trust model

| Actor | Role |
|---|---|
| Creator | Funds the bond, encrypts the deliverable, submits the key commitment. |
| Buyer | Pays the checkout hold, reviews the encrypted delivery, approves or disputes. |
| Holdly / operator | Runs the merchant Fiber node, creates both hold invoices, stores the encrypted preimage, and executes settle/cancel decisions. |
| Fiber | Transports and holds the TLCs; exposes invoice state through JSON-RPC. |
| CKB testnet | Settlement layer (`Fibt`). Testnet only. |

Trust assumptions that remain:

- The operator can settle or cancel the payment hold and the bond hold. The buyer relies on the operator to follow the rules.
- The operator sees the deliverable metadata and holds the encrypted key material until release.
- The bond seizure payout is two operations: settle the bond to the merchant node, then pay the buyer. It is **not atomic**.
- A dispute is resolved by an admin, not by an on-chain arbiter.

The vault improves the incentive structure and the evidence trail. It does not eliminate counterparty or operator risk.

---

## 3. Terms and money math

Bond presets are **10%**, **15%** (default), and **20%** of the gross deal; the hard maximum is **25%**. The bond is funded separately and is never added to the buyer's checkout total.

Worked example on a **$750.00** deal with a **15%** bond:

| Line | Amount |
|---|---:|
| Gross project amount | $750.00 |
| Buyer service fee (4.5%) | $33.75 |
| **Buyer checkout total** | **$783.75** |
| Creator escrow fee (3%) | $22.50 |
| Creator net after escrow | $727.50 |
| **Creator bond, held separately** | **$112.50** |
| Buyer refund if delivery deadline is missed | $783.75 |
| **Buyer refund + seized bond** | **$896.25** |

Implementation: `src/features/deals/bond.ts` (`BOND_BPS_PRESETS`, `DEFAULT_BOND_BPS`, `MAX_BOND_BPS`, `calculateBondAmountCents`, `calculateVaultTotals`). Tests: `src/features/deals/bond.test.ts`.

The bond is not a fee, a tip, or insurance. It is the creator's money, returned on a successful delivery and paid to the buyer on a missed delivery deadline.

---

## 4. Dual-hold lifecycle

```text
DRAFT
  │ creator publishes
  ▼
AWAITING_PAYMENT
  │ buyer pays → payment hold Received
  ▼
AWAITING_BOND
  │ creator funds bond → bond hold Received
  ▼
FUNDS_LOCKED
  │ creator delivers encrypted artifact
  ▼
DELIVERED
  ├── buyer approves → RELEASED  (payment settles, bond returns, key revealed)
  ├── buyer disputes  → DISPUTED  (admin resolves release/refund)
  └── hold deadline   → REFUNDED  (payment refunded, bond returns; delivered deal)
```

Additional paths:

- Bond never funded within the funding window → `REFUNDED`; payment hold cancelled; bond invoice cancelled.
- Delivery deadline missed with no delivery → `REFUNDED`; payment refunded and funded bond seized for the buyer.
- Payment invoice expires before payment → `EXPIRED`.
- Bond settles before the payment decision → `ADMIN_ALERT` (never guess).

### Bond funding window

`src/server/deals/bondPolicy.ts` sets:

```text
bondFundingDeadlineAt = min(paymentReceivedAt + 24h, holdDeadlineAt − 1h)
```

The 24-hour window gives the creator time to fund the bond. The cap guarantees the bond cannot outlive the deal's hold deadline, and the safety buffer leaves time to cancel/refund. If the payment hold itself is too short to fit the window, the policy throws and the correct action is to cancel the payment rather than request a bond.

### State machine

`src/server/deals/stateMachine.ts` encodes the transitions, including:

- `AWAITING_PAYMENT → AWAITING_BOND` when a bond is required;
- `AWAITING_PAYMENT → FUNDS_LOCKED` when no bond is required;
- `AWAITING_BOND → FUNDS_LOCKED` only when both invoices are `Received`;
- `AWAITING_BOND → REFUNDED` on funding timeout/cancellation;
- `FUNDS_LOCKED → REFUNDED` for a buyer claim after a missed delivery deadline with a funded bond.

### Reconcile decisions

`src/server/deals/reconcile.ts` maps observations to actions:

| Observation | Decision |
|---|---|
| Payment received, bond required | `AWAITING_BOND` / `REQUEST_FUNDING` |
| Payment and bond received | `FUNDS_LOCKED` |
| Bond funding deadline/cancel/expiry | `REFUNDED` / `RETURN` |
| Delivery deadline missed, bond funded | `REFUNDED` / `SEIZE` |
| Released after delivery | `RELEASED` / `RETURN` |
| Missing or expired required bond | `ADMIN_ALERT` / `ALERT` |
| Bond settled before payment decision | `ADMIN_ALERT` / `ALERT` |

The module is pure: it decides, but does not call Fiber or write to PostgreSQL. `src/server/deals/reconcileWorker.ts` executes the decisions through the vault service (`AWAITING_BOND` issues the bond invoice, `FUNDS_LOCKED` persists both holds, `RELEASED` settles, `REFUNDED` cancels or seizes, `ADMIN_ALERT` records an event). The executor and Prisma adapter exist but have only been exercised with in-memory fakes, not against a live database or node.

---

## 5. Commitment-first key flow

The encryption contract follows Fiber's official encrypted-data tutorial: the 32-byte invoice preimage is used directly as an AES-256-GCM key, and the invoice commits to `SHA-256(preimage)`.

### Setup

1. The creator generates a 32-byte key `K` with a CSPRNG.
2. The app computes `payment_hash = SHA-256(K)`.
3. The payment hold invoice is created with `hash_algorithm: "sha256"` and that payment hash.
4. The invoice commits to the key before any deliverable exists.

This ordering matters. If the invoice used the default `ckb_hash` algorithm, the same 32 bytes would not settle; the algorithm is part of the contract.

### Delivery

1. The creator encrypts the file with AES-256-GCM under `K` and a fresh 12-byte IV.
2. The ciphertext layout is `ciphertext || 16-byte GCM tag`, matching WebCrypto's AES-GCM output.
3. The manifest records:
   - `version`, `cipher` (`AES-256-GCM`), `iv`;
   - `ciphertextHash`, `plaintextHash`, `keyCommitment`;
   - `fileName`, `mimeType`, `sizeBytes`, `ciphertextBytes`;
   - optional `preview` URL/hash.
4. The app verifies `SHA-256(K) === payment_hash` before accepting the delivery.
5. The preimage is stored **encrypted at rest** (`v1:iv:tag:ciphertext`); the plaintext key is never logged or returned early.

Implementation: `src/server/delivery/encryptedDelivery.ts` and `src/server/fiber/preimage.ts`. Tests: `encryptedDelivery.test.ts` (12) and `preimage.test.ts` (10).

### Release

1. On approval, the payment hold settles with `K`.
2. `settle_invoice` is asynchronous: the app polls `get_invoice` until `Paid`. `SETTLEMENT_PENDING` is a real intermediate state.
3. The bond hold is cancelled/returned to the creator.
4. The buyer receives `K`, verifies `SHA-256(K)` against the invoice, decrypts the ciphertext, verifies the ciphertext hash, and finally verifies the plaintext hash and size.

   `GET /api/deals/:publicId/vault/delivery-key` returns `K` only when the deal is `RELEASED` and the payment is `PAID`. It is unauthenticated in this prototype, so the deal link is the capability; production needs buyer auth before exposing it.

### Rejection rules

The delivery is rejected if:

- the key is not 32 bytes;
- `SHA-256(K)` does not match the invoice payment hash;
- the manifest commits to a different payment hash;
- the ciphertext hash, plaintext hash, or size does not match;
- the file is empty or the IV is not 12 bytes;
- GCM authentication fails (tamper or wrong key);
- the manifest schema is malformed or has unknown fields.

These checks are unit-tested. They do not yet run inside a live upload/download route.

---

## 6. Settlement outcomes

| Scenario | Payment hold | Bond hold | Buyer | Creator |
|---|---|---|---|---|
| Delivered, approved | Settle (`Paid`) | Cancel / return | Gets key, decrypts | Paid net, bond back |
| Delivered, disputed → creator wins | Settle | Return | No refund | Paid net, bond back |
| Delivered, disputed → buyer wins | Cancel | Return | Refund | No payout, bond back |
| Delivered, hold deadline passes | Cancel | Return | Refund | No payout, bond back |
| No delivery, delivery deadline missed | Cancel | **Seize** | Refund + bond | Loses bond |
| Bond never funded | Cancel | Cancel | Refund | No payout |
| Bond paid prematurely | Alert | Alert | Manual review | Manual review |
| Bond TLC expired while payment held | Alert | Alert | Manual review | Manual review |

### Seizure is not atomic

`SEIZE` means:

1. settle the bond hold to the merchant node (the platform receives the creator's bond);
2. send a separate Fiber payment from the merchant node to the buyer for the bond amount.

If step 2 fails, the funds are at the merchant node and the deal is in an inconsistent state. The correct behavior is to persist both legs, retry the payout idempotently, and raise an operator alert. Do not mark the seizure complete until the buyer payment succeeds.

---

## 7. Invoice lifecycle facts used here

These come from Fiber `v0.10.1` and the manual spike; details and evidence are in [`docs/fiber.md`](fiber.md).

- A hold invoice is created with `payment_hash` and no preimage.
- Fiber accepts `hash_algorithm: "sha256"`; the vault uses it so the preimage can double as the AES key.
- `settle_invoice` is **asynchronous**. The app must poll `get_invoice` until `Paid`; a successful RPC response is not settlement.
- `cancel_invoice` is synchronous and refuses a `Paid` invoice.
- A paid hold does **not** auto-expire at the invoice `expiry_time`. The app owns the hold deadline and must call `cancel_invoice`.
- Fiber `v0.10.1` final-expiry bounds are **9,600,000–1,209,600,000 ms**. The RPC README's "16 hours" minimum is stale.
- Invoices use the `Fibt` currency on testnet. RUSD is a UDT selected by `udt_type_script`; it is never expressed as a currency code.
- The hold observed in the spike had roughly 172 hours remaining with a 7-day final-expiry delta.

---

## 8. Data model mapping

`prisma/schema.prisma`:

- `DealStatus` adds `AWAITING_BOND`.
- `Deal` stores `bondBps`, `bondAmountMinor`, `bondStatus`, `bondFundingDeadlineAt`, and `deliveryKeyStatus`.
- `FiberInvoice` has a `role` (`PAYMENT`/`BOND`), is unique per `(dealId, role)`, and stores `tlcExpiryAt`, `holdDeadlineAt`, and `finalExpiryDeltaMs`.
- `Preimage` is invoice-scoped, not deal-scoped, so each hold has its own encrypted secret.
- `Delivery` stores `encrypted`, `manifest`, `ciphertextHash`, and `plaintextHash`.
- `LedgerEntryType` adds `BOND_DEPOSIT`, `BOND_RETURN`, `BOND_SEIZURE`, and `BOND_PAYOUT`.

The initial migration is at `prisma/migrations/20261209000000_init/migration.sql`. It has been validated offline but not applied to a live database in this environment.

---

## 9. Failure modes and required alerts

| Failure | Required behavior |
|---|---|
| Bond funding deadline reached with no bond | Cancel payment hold; cancel bond invoice; `REFUNDED`; notify both parties. |
| Bond invoice cancelled/expired after payment received | Same as above; do not leave the buyer's hold live. |
| Bond `PAID` before the payment decision | `ADMIN_ALERT`; do not auto-refund or auto-release. |
| Required bond missing while funds are locked | `ADMIN_ALERT`; the delivery guarantee disappeared. |
| Bond TLC expired while payment is held | `ADMIN_ALERT`; the bond can no longer be enforced. |
| Payment TLC expired before the app cancelled it | `ADMIN_ALERT`; `cancel_invoice` can no longer release the payment. |
| Delivery deadline missed, no delivery, bond funded | Refund payment; seize bond; pay buyer separately; record both legs. |
| Delivered deal reaches hold deadline | Refund payment; return bond to creator; do not seize. |
| Seizure settles but buyer payout fails | Retry payout idempotently; alert; do not claim completion. |
| Key does not hash to the payment hash | Reject the delivery; keep funds and bond unchanged. |
| Ciphertext/plaintext mismatch | Reject the delivery; do not reveal the key. |

The pure decision layer covers these cases in `src/server/deals/reconcile.test.ts` (28 tests), and the executor is covered in `src/server/deals/vaultService.test.ts` (14) and `src/server/deals/reconcileWorker.test.ts` (7) with an in-memory repository and a fake Fiber gateway. Persistence is implemented in `prismaVaultRepository.ts` but has not been run against PostgreSQL. Alert *delivery* (email, pager, queue) is not built; `ADMIN_ALERT` only writes a `DealEvent`.

---

## 10. What is real, what is not

**Implemented and unit-tested**

- Bond presets and integer-cent vault math.
- Bond funding policy with a capped 24-hour window.
- State machine transitions for the dual-hold flow.
- Reconcile decisions for funding, release, return, seizure, refund, and alerts.
- AES-256-GCM delivery encryption, manifest schema, and commitment verification.
- Encrypted preimage storage helper and SHA-256 payment hash.
- Fiber hold-invoice service for create/settle/cancel/inspect.
- Prisma schema, initial migration, and a Prisma repository adapter.
- Vault API routes: commitment-first payment hold, bond hold, encrypted delivery, release/refund/seize/payout, read projection, and post-settlement delivery-key reveal.
- Polling reconcile worker with a two-leg seizure and `ADMIN_ALERT` events.
- UI surfaces: bond panel, encrypted delivery card, four-step custody story, `AWAITING_BOND` fixtures.

**Not proven or not built**

- A live dual-hold run on Fiber testnet.
- A live encrypted-delivery round trip tied to invoice settlement.
- Any route or worker run against a live PostgreSQL database.
- Alert delivery (email, pager, queue) and user auth on the buyer/creator routes.
- A live bond seizure payout to the buyer.
- RUSD funding and the RUSD UDT invoice lifecycle.
- Card, KYC, M-Pesa, disputes, auth, and file storage.
- CCH-based post-release payout. CCH remains a gated stretch: it requires LND infrastructure, and it is unverified whether CCH can pay a Fiber hold invoice on the outgoing leg or support the intended deadline plus review window. It is not part of the escrow core.

---

## 11. Open questions

1. Can the buyer's node pay a second hold invoice (the bond is paid by the creator, so this may need a creator node) in the same topology without new channel liquidity?
2. What is the exact Fiber behavior when two hold invoices with different payment hashes are live on the same channel and one is cancelled?
3. How should the app handle a bond hold whose TLC expiry is earlier than the payment TLC expiry? The current policy caps the funding window but does not prove the two TLC expiries align.
4. Does Fiber expose a reliable event stream for invoice state changes, or must the worker poll?
5. What evidence standard should an admin apply in a dispute, and how is it recorded?
6. Can CCH pay a Fiber hold invoice, and what are its time-lock bounds? Unverified; gated.

Until these are answered with live tests, Holdly Vault remains a testnet design with a working demo surface, not a production escrow service.
