# Testnet runbook — live CKB walkthrough

This walks a real CKB testnet deal through payment, bond funding, encrypted delivery, approval, and buyer download. No mainnet or real money is involved.

## Prerequisites

1. Merchant and buyer Fiber nodes running the **release build** (not a debug build) with a funded channel. See [`fiber.md`](fiber.md) §2 for the proven private channel and §3 for public testnet nodes, channel reserves, and the version caveat (`v0.10.1` is proven; `v0.11.0-rc2` is V2-only and breaking).
2. `.env` configured: `DATABASE_URL`, `FIBER_RPC_URL`, `FIBER_BUYER_RPC_URL`, `PREIMAGE_ENCRYPTION_KEY`, `VAULT_OPERATOR_TOKEN`, `CREATOR_API_TOKEN`, `CREATOR_API_USER_ID`.
3. Readiness is green:

```bash
npm run check:testnet
```

4. Start the API and worker:

```bash
npm run start:server
npm run worker:reconcile
```

5. Open the UI at `http://localhost:3003` and create an account at `/signup` (or sign in at
   `/login`). The seeded `demo-creator@holdly.test` has only a placeholder hash; give it a
   password with `npm run creator:password -- <email> <password>` if you want that account.

## 1. Create and fund the deal

1. `/deals/new` → **Create API draft**. The dashboard now lists all live API deals.
2. Open the deal, click **Prepare payment hold (testnet)**.
   - The delivery key is generated in the browser and shown **once**. Save it; you need it to encrypt the deliverable.
   - Copy the buyer link (capability token after `#`).
3. Pay the buyer invoice from the local buyer node (testnet helper):

The buyer can pay directly from the checkout page with **Pay from shared testnet wallet**, and the creator can fund the bond from the deal page with **Fund bond from shared testnet wallet**. Both call `POST /vault/pay` on the demo payer node.

CLI fallback when `HOSTED_PAY_ENABLED=false`:

```bash
npm run testnet:pay -- --deal <PUBLIC_ID> --role payment
```

This calls `send_payment` on `FIBER_BUYER_RPC_URL`, waits for `Received`, then runs one reconcile pass.
The deal moves to `AWAITING_BOND` and a bond invoice is issued automatically.

## 2. Fund the bond

The creator page polls the vault and shows the bond invoice once the payment is received.

The creator page's **Fund bond from shared testnet wallet** button covers this step. CLI fallback:

```bash
npm run testnet:pay -- --deal <PUBLIC_ID> --role bond
```

Reconciliation then moves the deal to `FUNDS_LOCKED`. Delivery is refused before this point.

## 3. Deliver and approve

1. Creator page → choose the file, enter the saved delivery key, submit.
   The file is AES-256-GCM encrypted in the browser; only ciphertext and the manifest are uploaded.
2. Open the buyer link (it carries the capability), review the manifest, and click **Approve & release**.
3. The buyer page then shows **Download decrypted file**. The key commitment, ciphertext hash, and plaintext hash are verified before the download starts.

## 4. Refund / dispute / operator paths

- Buyer can open a dispute instead of approving; funds stay locked.
- `/admin` accepts `VAULT_OPERATOR_TOKEN` and a public ID to release, refund, seize a bond, pay a seized bond, or resolve a dispute.

## Optional: public relay instead of a private channel

The proven path is the private buyer → merchant channel. To avoid exposing P2P addresses, both nodes can instead open channels to a Fiber testnet public node:

```bash
npm run testnet:public-node -- --node merchant --public bottle --status
npm run testnet:public-node -- --node merchant --public bottle --connect
npm run testnet:public-node -- --node merchant --public bottle --open-channel --funding-ckb 499 --yes

npm run testnet:public-node -- --node buyer --public bracer --status
npm run testnet:public-node -- --node buyer --public bracer --connect
npm run testnet:public-node -- --node buyer --public bracer --open-channel --funding-ckb 499 --yes
```

Each side funds at least 499 CKB; 99 CKB is reserved, so expect ~400 CKB spendable and ~151 CKB inbound from the public node. See [`fiber.md`](fiber.md) §3 for node pubkeys, release-build guidance, and the v0.10.1/v0.11 compatibility caveat.

## Verified live run

The full path was executed against CKB testnet on 2026-12-09 with deal `19BCJTBJV7ZS`:

| Step | Observed |
|---|---|
| API draft (15% bond default) | `DRAFT`, bond `1500 bps` / 15 cents |
| Payment hold prepared in the creator UI | `AWAITING_PAYMENT`, invoice `OPEN` |
| `npm run testnet:pay --role payment` | invoice `Received` |
| Reconcile | `AWAITING_BOND`, bond invoice issued |
| `npm run testnet:pay --role bond` | bond invoice `Received` |
| Reconcile | `FUNDS_LOCKED` |
| Encrypted delivery | `DELIVERED`, ciphertext stored |
| Buyer approval | `RELEASED`, delivery key `REVEALED` |
| Buyer key + artifact fetch | key commitment verified, plaintext hash and bytes matched |

## Limits for testers

- Payment and bond funding require Fiber testnet wallets/nodes. There is no hosted wallet, card checkout, or fiat on-ramp.
- The helper pays both invoices from the configured buyer node so a single tester can complete the flow.
- M-Pesa sandbox payout, card checkout, KYC, and mainnet settlement are post-hackathon and absent from the UI.

## Hosted payer verification (live)

Deal `EFY5EACHUWRP` was funded without the CLI: `POST /vault/pay` (buyer capability) -> payment `RECEIVED` -> reconcile `AWAITING_BOND` -> `POST /vault/pay` (creator session, role BOND) -> bond `RECEIVED` -> `FUNDS_LOCKED`.

