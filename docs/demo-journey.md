# One complete user journey

A single deal, start to finish, on CKB **testnet**. Each step says what the person
does, what they see, what the system does, and whether Fiber is involved.

Deal used for the recorded run: `8CN8ZMFSHYXJ` (also referenced in the README's
evidence section).

| # | Who | What they do | What they see | What the system does | Fiber? |
|---|---|---|---|---|---|
| 1 | Creator | Signs up with email + password | Dashboard with an empty deal list | scrypt hash, session token stored hashed in PostgreSQL, httpOnly cookie | No |
| 2 | Creator | Fills the deal form: $1.00, 3-day deadline | Draft created, "link ready" panel | `Deal` row in `DRAFT`, 15% bond computed | No |
| 3 | Creator | Clicks **Prepare payment hold** | A 32-byte delivery key shown **once**, then a Fiber invoice with hash and expiry | Browser generates `K`, sends only `SHA-256(K)`; API calls `new_invoice` with the payment hash and no preimage | **Yes — invoice** |
| 4 | Creator | Clicks **Issue / rotate buyer link** | `https://…/d/<id>#k=<capability>` | Capability hash stored; previous link (if any) invalidated | No |
| 5 | Buyer | Opens the link | Amount, fee, invoice state `OPEN`, expiry, "Pay from shared testnet wallet" | Capability checked against the stored hash; vault projection served | No |
| 6 | Buyer | Clicks **Pay** | Button switches to paying, then invoice `RECEIVED` | API calls `send_payment` on the payer node; merchant node sees the TLC land | **Yes — payment** |
| 7 | — | nothing | Creator page updates to "Awaiting bond" | Reconcile worker reads invoice state, issues the second hold invoice at 15% | **Yes — bond invoice** |
| 8 | Creator | Clicks **Fund bond from shared testnet wallet** | Bond invoice `RECEIVED`, then deal `FUNDS_LOCKED` | Second `send_payment`; worker confirms both holds and locks | **Yes — bond payment** |
| 9 | Creator | Picks a file, pastes the delivery key, submits | Ciphertext and plaintext hashes shown; deal `DELIVERED` | Browser encrypts with AES-256-GCM; server stores ciphertext, manifest, hashes in object storage. The key stays client-side | No (Fiber holds the money) |
| 10 | Buyer | Opens the status page, clicks **Approve & release** | Deal `RELEASED`, bond returned, key now available | API calls `settle_invoice` with the decrypted preimage; bond invoice cancelled/returned | **Yes — settle** |
| 11 | Buyer | Clicks **Download decrypted file** | "Verified and downloaded" | Fetches ciphertext + released key, checks commitment, ciphertext hash, AES-GCM tag, plaintext hash, then saves the file | No |
| 12 | Both | Opens the receipt | Printable receipt built from the invoice rows | Reads `FiberInvoice` + `Deal` state | No |

## What the user can do as a result

- Prove the payment existed before the file did: `SHA-256(delivery key)` equals the
  invoice's payment hash, so the merchant could not settle early.
- Walk away with the file only after approving; the key is useless before release.
- Print a receipt that cites the invoice, not a screenshot.

## Where Fiber is actually load-bearing

Four moments, and only these:

1. **Invoice creation with a hash but no preimage** — escrow exists before delivery exists.
2. **Buyer payment** — value moves into a hold that neither side controls alone.
3. **Bond invoice** — the creator's 15% is committed on the same rail.
4. **Settlement on approval** — release is a Fiber settle, refusal is a cancel.

Everything else — the vault state machine, the bid/ask of UI states, encryption,
storage, receipts — is ordinary application code around those four calls.

## Assisted and mocked steps — stated plainly

| Item | Status |
|---|---|
| Buyer payment and bond payment | **Real testnet payments**, but sent from the operator's **shared demo wallet**. The reviewer is not asked to bring a wallet. This is the one assisted step in the video, and the checkout says so on screen |
| Card checkout, M-Pesa payout, KYC | **Not implemented**. Absent from the UI |
| `FIBER_MODE=simulated` | Exists for local runs with no node; `/api/health` reports it and the checkout button changes to "simulated settlement". **Not used in the recorded demo** |
| Dispute evidence | Reason plus free-text links; no file upload |
| 48-hour auto-release | Implemented and verified by backdating a delivered deal; not part of the three-minute video |
| Amounts | $1.00 deals on CKB testnet so the demo is repeatable. No mainnet, no real money |

## Reproduce it yourself

```bash
npm ci
cp .env.simulated.example .env     # 10-minute path, no node needed
npm run db:migrate && npm run dev:server
npm run dev
```

Or against the live deployment with a real Fiber node behind it:
[docs/run-locally.md](run-locally.md).
