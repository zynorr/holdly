# Fiber integration notes

> **Status:** CKB lifecycle **passed** on 2026-12-03, and the app's full dual-hold + encrypted-delivery + release + buyer-decrypt path has since been verified live on deal `19BCJTBJV7ZS`. RUSD remains **pending** — the buyer node has 0 RUSD. A 2026-11-05 faucet claim succeeded, but its 20 RUSD output is locked to a browser-wallet script, not the buyer node; later claims fail on the faucet's input. The faucet requires a connected browser wallet, so a headless claim to the node is not possible.
>
> **Scope:** testnet only. The spike scripts live in `scripts/fiber-spike/`; the application lifecycle is in `src/server/`.
>
> **Vault note:** the app now runs the full dual-hold bond flow and encrypted delivery on live Fiber nodes. Refund is verified live; bond seizure/payout and RUSD remain unproven. See [`vault.md`](vault.md).

---

## 1. What was tested

The demo depends on a **hold invoice**: the merchant creates an invoice with only `payment_hash`; the buyer pays; the merchant holds the preimage; the merchant either settles with the preimage or cancels to refund.

The spike had to prove:

1. Hold invoice creation with `payment_hash` only.
2. Buyer payment → invoice `Received`.
3. Merchant `settle_invoice(preimage)`, then polls `get_invoice` until `Paid`.
4. Buyer payment → merchant `cancel_invoice` → `Cancelled`, funds returned.
5. An unpaid invoice expires → `Expired`.
6. The hold can last long enough for the planned 5-day deadline + 48-hour review window.

All six are now proven on CKB testnet. RUSD is the remaining asset-specific check.

---

## 2. Versions, topology, and addresses

| Item | Value |
|---|---|
| Fiber | `v0.10.1` (Windows x86_64) |
| ckb-cli | `v1.12.0` (Windows x86_64) |
| Network | CKB testnet (`Fibt`) |
| Buyer RPC / P2P | `http://127.0.0.1:8227` / `8228` |
| Merchant RPC / P2P | `http://127.0.0.1:8237` / `8238` |
| Buyer Fiber pubkey | `031bdf94b40fe125b96827ddb3711e2fa4b7e8de9399849bcc345676d1bd1df45e` |
| Merchant Fiber pubkey | `03289a288d44dbc3dc3606a84b70ea1fedf5ae5331134e34d94b23d5083531ca69` |
| Buyer testnet address | `ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsqg60gnk7llyc00x72qa034zp8gsd3pumtcnf8w4m` |
| Merchant testnet address | `ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsqdq780nwqtps6zv3czvcyg9ljmya9yvemqwhyy76` |
| Channel ID | `0x46ebe88dc6bd2387246c1b8c69853fa0d1ff771e5acd8f47bfc3c2141770a0eb` |
| Channel outpoint | `0x9558944128331e6fc141aba8c4994dab48043374aaa58bad3d32fe0c887a603700000000` |

The Fiber pubkeys above are the nodes' network identities from `node_info`. They are **not** the CKB secp256k1 pubkeys in `addresses.json`; use `CkbPubkey` for on-chain addresses and `FiberPubkey` for Fiber peer/channel operations.

Both CKB addresses were funded with 10,000 testnet CKB from the Nervos faucet. A **500 CKB** buyer → merchant channel was opened:

- Buyer spendable: **400 CKB**
- Merchant-side reserve: **100 CKB** (V2 reserve; not spendable)
- State: `ChannelReady`
- Channel is private (`is_public: false`) between the two local nodes.

After the 1 CKB settled test, `list_channels` reports:

| Node | Local | Remote | Meaning |
|---|---:|---:|---|
| buyer | 399 CKB | 1 CKB | 1 CKB paid to merchant |
| merchant | 1 CKB | 399 CKB | 1 CKB received |

The 7-day cancel test left a `RemoveAckConfirmed` pending TLC for `0xf4c608…` on both sides. It is a cleanup record, not locked balance; local/remote balances are already back to 399/1. Do not treat a pending removal as a new payment.

**After restarting the nodes, reconnect them before paying.** `list_channels` can show `ChannelReady` while `list_peers` no longer contains the counterparty; in that state `send_payment` fails with `Insufficient balance: max outbound liquidity 0`. Connect with an explicit address:

```json
{"jsonrpc":"2.0","id":1,"method":"connect_peer","params":[{"address":"/ip4/127.0.0.1/tcp/8238"}]}
```

Run that on the buyer (target = merchant P2P `8238`) and the mirror on the merchant (target `8228`). `connect_peer` by pubkey only works when the address is already known, which a fresh restart does not guarantee.

`npm run testnet:peers` does exactly this for both directions, is idempotent, and exits non-zero when a peer is still missing. The Windows host launchers call it at logon and every two minutes, because this failure mode otherwise looks like a working node.

Secrets (node keys, RPC passwords, preimages) are **not** in this file. They live in the gitignored `scripts/fiber-spike/.env.local` and `node-*/ckb/key`.

---

## 3. Public testnet nodes and release builds

Sources (checked 2026-12-09):

- Network nodes: <https://github.com/nervosnetwork/fiber/blob/develop/docs/network-nodes.md>
- Public nodes walkthrough: <https://github.com/nervosnetwork/fiber/blob/develop/docs/public-nodes.md>
- Live node dashboard: <https://dashboard.fiber.channel/nodes>

**Bootnodes are discovery-only.** They cannot open channels. To create a channel without exposing your own P2P address, connect to a **public node**.

### Testnet public nodes

| Name | Pubkey | CKB address |
|---|---|---|
| `fiber-testnet-public-bottle` | `02b6d4e3ab86a2ca2fad6fae0ecb2e1e559e0b911939872a90abdda6d20302be71` | `ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsqfy4w0gqjsm0ulnq0l4ft6hu6spztrj72sjtcnx4` |
| `fiber-testnet-public-bracer` | `0291a6576bd5a94bd74b27080a48340875338fff9f6d6361fe6b8db8d0d1912fcc` | `ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsqwgkulmcyxtv2vgcmgatupg2r02k8n4mjcmm9f5m` |

Both advertise:

- `open_channel_auto_accept_min_ckb_funding_amount`: **499 CKB** (99 CKB is reserved as collateral).
- `auto_accept_channel_ckb_funding_amount`: **250 CKB** inbound liquidity.
- RUSD UDT script: `code_hash 0x1142755a044bf2ee358cba9f2da187ce928c91cd4dc8692ded0337efa677d21a`, `hash_type type`, `args 0x878fcc6f1f08d48e87bb1c3b3d5083f23f8a39c5d5c764f253b55b998526439b`.
- RUSD auto-accept: **20 RUSD**.

Channel capacity: every side reserves **99 CKB** (98 CKB commitment lock + 1 CKB shutdown fee). A 499 CKB local funding gives **400 CKB** spendable; the public node's 250 CKB gives **151 CKB** inbound liquidity.

### Public relay topology (not yet verified by this repo)

```text
buyer  ──channel──▶  public node 1  ──route──▶  public node 2  ◀──channel──  merchant
```

- Merchant and buyer each open a channel to a public node instead of exposing P2P directly.
- Our merchant node must still be the **invoice issuer**; public nodes relay payments, they do not issue our invoices.
- The repo's proven path is the **private buyer → merchant channel** in §2. Treat public-relay routing as untested here and verify it before using it for the demo.

### Connect and open a channel (testnet)

The helper is **dry-run by default** and refuses to open a second channel to the same public node.

```bash
# inspect the local node and any existing channel
npm run testnet:public-node -- --node merchant --public bottle --status

# connect by pubkey (address resolution comes from gossip)
npm run testnet:public-node -- --node merchant --public bottle --connect

# preview the funding split — no transaction yet
npm run testnet:public-node -- --node merchant --public bottle --open-channel --funding-ckb 499

# actually open it (spends testnet CKB)
npm run testnet:public-node -- --node merchant --public bottle --open-channel --funding-ckb 499 --yes
```

Repeat for the buyer with `--node buyer --public bracer` (or the same public node).

Raw JSON-RPC equivalents:

```json
{"jsonrpc":"2.0","id":1,"method":"connect_peer","params":[{"pubkey":"<public-pubkey>"}]}
```

```json
{"jsonrpc":"2.0","id":2,"method":"open_channel","params":[{"pubkey":"<public-pubkey>","funding_amount":"0xb9e459300","public":true}]}
```

```json
{"jsonrpc":"2.0","id":3,"method":"list_channels","params":[{"pubkey":"<public-pubkey>"}]}
```

`0xb9e459300` is 499 CKB in shannons. Expect `ChannelReady`, **400 CKB** local/spendable, and roughly **151 CKB** inbound from the public node. Fiber warns that `send_payment` immediately after `ChannelReady` may fail to build a route; wait briefly and retry.
### Hosted-LSP wallet option (post-hackathon)

[`@peersyst/fiber-lsp-sdk`](https://github.com/Peersyst/fiber-lsp-sdk) is a client-side signer for LSP-hosted Fiber channels. It could replace tester-run nodes and the shared demo wallet, but it is alpha, tracks Fiber `v0.11.0-rc2`, and requires an LSP operator. [`fiber-lsp-sdk`](https://github.com/joii2020/fiber-lsp-sdk-ts) is an alternative browser SDK with a local LSP devnet, but it does **not** expose hold invoices, so it cannot drive Holdly's escrow flow. Neither is integrated; the project stays on the proven `v0.10.1` path.

### Version compatibility

Public nodes follow the current Fiber release line. As of 2026-12-09:

- Latest is `v0.11.0-rc2`, a pre-release with **V2-only channels**; V1 channels and V1 P2P are removed.
- This repository is proven on **`v0.10.1`**.
- Do not silently upgrade or mix versions. Confirm channel compatibility and rerun the full lifecycle before switching the demo.

### Use release builds, not debug

The Fiber release tarball is dramatically lighter and faster than a debug build.

- Download the Linux/Windows asset from <https://github.com/nervosnetwork/fiber/releases>.
- If building from source, use `cargo build --release`; never run a debug binary for the demo.
- Keep `RUST_LOG=info` for normal runs; `debug`/`trace` adds heavy logging overhead.


## 4. RPC methods that actually exist in v0.10.1

`fnn-cli invoice --help` exposes:

```
new_invoice, parse_invoice, get_invoice, cancel_invoice, settle_invoice
```

There is **no `list_invoices` RPC** in `v0.10.1`; calling it returns `-32601 Method not found`. The app must store every `payment_hash` in Postgres and query invoices one at a time with `get_invoice`.

Useful methods:

| Method | Key params | Notes |
|---|---|---|
| `node_info` | none | pubkey, version |
| `list_channels` | none | channel state, balances, `pending_tlcs[]` |
| `new_invoice` | `amount`, `currency`, `description`, `payment_hash`, `hash_algorithm`, `expiry`, `final_expiry_delta`, `udt_type_script` | Hold invoice if `payment_hash` is set and `payment_preimage` is absent |
| `get_invoice` | `payment_hash` | Returns `status` and the encoded invoice |
| `send_payment` | `invoice` or `target_pubkey` + `payment_hash` + `amount`, `tlc_expiry_limit` | Hold payment stays `Inflight` until settled/cancelled |
| `get_payment` | `payment_hash` | `Inflight`, `Success`, `Failed` |
| `settle_invoice` | `payment_hash`, `payment_preimage` | Requires the preimage |
| `cancel_invoice` | `payment_hash` | Releases a held TLC |

Fiber's JSON-RPC server expects `params` to be an **array**. `node_info` sends `params: []`, while Fiber v0.10.1's `list_channels` requires an empty parameter object as `params: [{}]`. Typed methods send a single-element array, for example `params: [{ "payment_hash": "0x…" }]`.

`hash_algorithm` selects how `payment_hash` is derived from the preimage: `ckb_hash` (Fiber's default) or `sha256`. Holdly generates `payment_hash = sha256(preimage)`, so every hold invoice must set `"hash_algorithm": "sha256"` (CLI: `--hash-algorithm sha256`). Omitting it makes Fiber expect a `ckb_hash` preimage and settlement fails.

### Amounts

- CKB amounts are in **shannons**, encoded as hex quantity strings in RPC responses.
- `1 CKB = 100,000,000` shannons (`0x5f5e100`).
- Invoice `amount` in the spike was `0x5f5e100` (1 CKB).
- RUSD is a UDT; the invoice must carry the RUSD `udt_type_script`, and the amount uses the UDT's base units. This is the main unproven part.

---

## 5. Proven lifecycle

### 4.1 Happy path — hold → settle → `Paid`

| Field | Value |
|---|---|
| Description | `Holdly spike hold invoice` |
| Payment hash | `0x2d738ac16e74bf7ae4e0e8d47abb19aa9477a0804ae9a1d94f640b027e193554` |
| Invoice amount | 1 CKB (`0x5f5e100`) |
| Invoice payment expiry | 600 seconds (`0x258`) |
| Encoded minimum final delta | 160 minutes (`0x927c00`) |
| Invoice status | **`Paid`** |
| Buyer payment status | **`Success`** |
| Buyer payment fee | `0x0` |

Flow:

1. Merchant created the invoice with `payment_hash` only. The preimage was generated by the buyer-side test harness and never placed in the invoice.
2. Buyer called `send_payment` with the encoded invoice. The payment became `Inflight`.
3. Merchant polled `get_invoice`; the invoice became `Received`.
4. Merchant called `settle_invoice` with the preimage; the invoice became `Paid`; the buyer payment became `Success`.
5. Channel balances moved by 1 CKB: buyer 400 → 399, merchant 0 → 1.

This is the settlement flow the app is intended to perform. The current UI only simulates it. The preimage is the only secret that can settle; it must be encrypted at rest and never returned to the browser.

### 4.2 Cancel after receipt — `Cancelled` and refund

| Field | Value |
|---|---|
| Description | `Holdly spike paid-hold expiry test` |
| Payment hash | `0x9b1e602ddcb79d50dd63d26787b7228aa66fd8fa2337add911e168d2ba82e604` |
| Invoice payment expiry | 30 seconds |
| Time to `Received` | ~2 seconds |
| Status at 35 seconds | **still `Received`** |
| Buyer payment at 35 seconds | **`Inflight`** |
| After `cancel_invoice` | invoice **`Cancelled`**, payment **`Failed`** |
| Balances | buyer 399 → 399, merchant 1 → 1 |

This is the critical finding: **the invoice's `expiry_time` did not release the paid hold.** At 35 seconds, five seconds after the 30-second invoice expiry, the invoice was still `Received` and the buyer's payment was still `Inflight`. Only `cancel_invoice` released it.

Note: the v0.10.1 source comment says only `Open` invoices can be cancelled, while the official Invoice RPC page lists unpaid `Open`, `Received`, or `Expired`; this spike observed `cancel_invoice` succeeding after `Received` and refunding the buyer. The observed behavior is authoritative for this repository; re-test it on Fiber upgrades.

The app must therefore treat `expiry_time` as the **payment window**, not the hold deadline. After `Received`, the app owns the refund deadline.

### 4.3 Unpaid expiry — `Expired`

| Field | Value |
|---|---|
| Description | `Holdly spike unpaid expiry test` |
| Payment hash | `0x0ad9718ee72db449bed570217e446666dc28a2896db0c48c50e0b77a6cb4447c` |
| Invoice payment expiry | 10 seconds |
| Status after 12 seconds | **`Expired`** |
| Payment | none |

An invoice that is never paid does auto-expire at `expiry_time`. This is the only case where automatic expiry was observed. Reconcile maps it to app state `EXPIRED`.

### 4.4 Long hold — 7 days

| Field | Value |
|---|---|
| Description | `Holdly spike 7d hold test` |
| Payment hash | `0xf4c60883acafb261b64768e82b0d13c9f2bafe7bdd3052e575771cc6502a8f83` |
| Merchant `final_expiry_delta` | 7 days = `604800000` ms (`0x240c8400`) |
| Buyer `tlc_expiry_limit` | 8 days = `691200000` ms |
| Invoice status after payment | `Received` |
| Observed TLC remaining | **~172 hours** (7 days + the minimum 4-hour random privacy delta) |
| After `cancel_invoice` | `Cancelled`, payment `Failed`, balances unchanged |

This proves the hold can cover a 5-day project deadline plus a 48-hour review window. The invoice encoded the requested 7-day minimum (`0x240c8400`); the actual pending TLC expiry in `list_channels` was ~172 hours out.

### 4.5 Hold-length experiments

| Invoice final delta | Buyer `tlc_expiry_limit` | Observed TLC remaining | Outcome |
|---|---:|---:|---|
| omitted (RPC default: 160 min) | 72h | ~64h | cancelled, refunded |
| 48h | 72h | ~64h | cancelled, refunded |
| 7 days | 8 days | ~172h | cancelled, refunded |

Lesson: the invoice's encoded `final_htlc_minimum_expiry_delta` is a **minimum**, not the actual hold. The actual held TLC is set by the payer's limit, the invoice final delta, and Fiber's random privacy delta. The app must read `list_channels.pending_tlcs[].expiry` after `Received` and verify it, rather than assuming the invoice expiry or the encoded minimum is the hold.

`new_invoice` does **not** default to a 64-hour hold. In v0.10.1 the RPC default is 160 minutes (`9,600,000` ms); `fiber-types` uses a 24-hour fallback only when the invoice omits the final-expiry attribute entirely. The ~64-hour TLC observed here is consistent with the buyer's 72-hour `tlc_expiry_limit` and Fiber's random privacy delta (a multiple of 4 hours, capped by that limit); it is not a 64-hour Fiber default. `DEFAULT_TLC_EXPIRY_DELTA` is 4 hours in `fiber-lib/src/fiber/config.rs`, and `build_router_from_path` adds a random multiple of it to every hop while enforcing `tlc_expiry_limit` as a hard cap. That is enough for a 48-hour review window but not for a 5-day deadline plus 48-hour review. The demo must explicitly request 7 days and verify the actual TLC.

---

## 6. What the app must do

### 5.1 Invoice creation

- Generate 32 random bytes as the preimage; `payment_hash = sha256(preimage)`.
- Encrypt the preimage before publishing the invoice.
- Create the merchant invoice with `payment_hash` only and `hash_algorithm: "sha256"`.
- Set `expiry` = payment window (demo: 5 days, or the deal deadline, whichever is sooner).
- Set `final_expiry_delta` = **7 days** (`604800000` ms) for the demo. Fiber v0.10.1 source validates this between 9,600,000 ms (160 minutes) and 14 days; the v0.10.1 RPC README text that says “16 hours” is stale.
- For RUSD, set the RUSD `udt_type_script` and exact base-unit amount.

`src/server/fiber/holdInvoice.ts` implements this in `createHoldInvoice()`: it generates the 32-byte preimage, computes the SHA-256 commitment, encrypts the preimage with AES-256-GCM, and calls `new_invoice` with `Fibt`, `hash_algorithm: "sha256"`, the optional RUSD script, and a final delta checked against the 9,600,000–1,209,600,000 ms bounds. It returns only the ciphertext (`v1:iv:tag:ciphertext`) and key version for storage; the raw preimage never leaves the function.

Configuration comes from `PREIMAGE_ENCRYPTION_KEY` (32 bytes as hex or base64) and `PREIMAGE_KEY_VERSION` (default `v1`). `preimageEncryptionConfigFromEnv()` loads them for the vault service and reconcile worker. Generate a key with:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 5.2 On `Received`

0. Reject payment after `deadline_at`; if an external payer pays anyway, cancel and refund.
1. Read the invoice with `get_invoice(payment_hash)`.
2. Read the channel's pending TLC with `list_channels`; find the TLC whose `payment_hash` matches.
3. Parse `pending_tlcs[].expiry` as a Unix-millisecond timestamp.
4. Compute:

```
required_hold_at = max(
  now + 1 hour,
  deal.deadline_at + review_window + 1 hour buffer
)
if tlc_expiry_at < required_hold_at:
  cancel_invoice immediately
  mark deal REFUNDED / "hold too short"
  do not show "Payment secured"
```

5. Set `hold_deadline_at = min(deal.deadline_at + review_window, tlc_expiry_at - 1 hour)`.
6. Move the deal to `FUNDS_LOCKED`; store `tlc_expiry_at` and `hold_deadline_at`.

`holdPolicy.ts` implements `requiredHoldAt`/`canAcceptHold`, and `reconcile.ts` enforces the guard: a missing or already-expired TLC produces `ADMIN_ALERT`; a short hold cancels and moves `AWAITING_PAYMENT → REFUNDED`; an expired TLC takes precedence over a refund decision.

### 5.3 On approval

- Only settle if `now + settle buffer < tlc_expiry_at`.
- Call `settle_invoice(payment_hash, preimage)`.
- Confirm `Paid` before setting `RELEASED` or crediting the ledger.
- If settlement fails because the TLC expired, never fake `Paid`. An expired TLC is not proof of an app refund; surface `ADMIN_ALERT` and reconcile the channel/payment evidence before changing the deal state.

`settle_invoice` returns after storing the preimage and queuing `SettleReceivedHoldTlcSet`; the channel actor marks the invoice `Paid` later when it processes the TLC removal (`channel.rs`). An immediate `get_invoice` can therefore still read `Received`. `settleHoldInvoice()` verifies that the decrypted preimage hashes to the stored `payment_hash`, then polls `get_invoice` (20 attempts, 250 ms apart by default). It treats an already-`Paid` invoice as an idempotent success and returns `SETTLEMENT_PENDING` if `Paid` is not observed within the window; the caller must not record the release as confirmed in that case.

### 5.4 At the hold deadline

- The worker calls `cancel_invoice(payment_hash)` at `hold_deadline_at` if the deal is still `FUNDS_LOCKED` or `DELIVERED`. A `DISPUTED` deal requires an admin resolution in the current state machine; the worker must not auto-cancel it.
- Confirm `Cancelled` and payment `Failed`; then set `REFUNDED`.
- **Do not wait for the invoice `expiry_time`.** It will not release a paid hold.
- If `cancel_invoice` is rejected (version behavior), do not fake a refund: wait for the TLC to expire, reconcile the channel/payment, and surface an admin warning.

`cancel_invoice` updates the invoice status to `Cancelled` synchronously in `network.rs`, then queues the held-TLC release. `cancelHoldInvoice()` treats an already-`Cancelled` invoice as an idempotent success and refuses to cancel a `Paid` invoice. A `Received` invoice with a stored preimage is also rejected by Fiber (`PaymentPreimageAlreadyExists`); that means settlement is already in progress, not that a refund succeeded.

### 5.5 Payment submission

- `send_payment` for a hold invoice remains `Inflight` until settlement/cancellation. Run it asynchronously (worker/queue); never block an HTTP request on it.
- `Inflight` is normal, not a failure. Do not retry a hold payment blindly; multiple in-flight attempts can lock extra liquidity.
- Store the buyer payment hash and poll `get_payment`.

### 5.6 Reconcile mapping

| Fiber observation | App state |
|---|---|
| `Open`, before payment | `AWAITING_PAYMENT` |
| `Open` → payment expiry | `EXPIRED` |
| `Received`, bond required | `AWAITING_BOND` (payment held, bond not funded) |
| `Received`, bond also `Received` | `FUNDS_LOCKED` |
| `Paid` | `RELEASED` (only after settle success) |
| `Cancelled` after receipt | `REFUNDED` |
| `Expired` after receipt | `NOOP` in the current reconcile logic; unresolved, see the open question below |
| TLC expired while invoice still `Received` | `ADMIN_ALERT` in the current reconcile logic; verify channel/payment evidence before a manual refund |
| Bond `PAID` before the payment decision | `ADMIN_ALERT`; do not guess |
| Required bond missing/expired while payment held | `ADMIN_ALERT` |
| Delivery deadline missed, bond funded | `REFUNDED` + `SEIZE` (bond settles to merchant, then a separate payout to the buyer) |

**Open question (not tested):** what `get_invoice` reports when a held TLC expires without an app call. The v0.10.1 source maps an expired `Open` invoice to `Expired`, but it does not apply that mapping to `Received`; the spike only waited for an unpaid invoice to expire. A multi-day wait for a held TLC to expire was not practical. The app must detect this from `list_channels` + `get_payment` and must not assume the invoice state flips automatically. Verify this before production; for the demo, always cancel before the TLC deadline so the path is not exercised.

### 5.7 Implemented service module

`src/server/fiber/holdInvoice.ts` implements the lifecycle behind an injectable `FiberGateway`:

| Function | Behavior |
|---|---|
| `createHoldInvoice` | Generates the SHA-256 preimage, encrypts it, and creates a `Fibt` hold invoice with the RUSD script when supplied. |
| `settleHoldInvoice` | Settles only `Received` (or idempotent `Paid`), verifies the preimage commitment, and polls for `Paid`. |
| `cancelHoldInvoice` | Cancels non-`Paid` invoices, treats `Cancelled` as idempotent, and confirms the returned `Cancelled` status. |
| `inspectHoldInvoice` | Reads `get_invoice` plus `list_channels` and returns the matching pending TLC expiry. |

`src/server/fiber/client.ts` exposes the typed RPC methods (`new_invoice`, `send_payment`, `get_payment`, `get_invoice`, `settle_invoice`, `cancel_invoice`, `list_channels`). `src/server/fiber/constants.ts` pins the final-delta bounds and `Fibt`. The vault service and reconcile worker call these modules; the spike scripts use `fnn-cli` directly.

### 5.8 Vault extension (verified live)

- A bonded deal uses **two** hold invoices with distinct payment hashes: the buyer's payment (`FiberInvoiceRole.PAYMENT`) and the creator's bond (`FiberInvoiceRole.BOND`).
- The payment invoice's preimage is the delivery key `K`; `payment_hash = SHA256(K)` with `hash_algorithm: "sha256"`. The bond invoice is a separate ordinary hold whose preimage is not used for delivery encryption.
- `src/server/deals/bondPolicy.ts` sets a 24-hour funding window, capped at `holdDeadlineAt − 1h`. `src/server/deals/stateMachine.ts` and `reconcile.ts` encode the dual-hold transitions and actions.
- `src/server/delivery/encryptedDelivery.ts` implements AES-256-GCM with `ciphertext || tag`, a strict manifest, and key/ciphertext/plaintext commitment checks.
- The bond seizure payout is **not atomic**: settle the bond to the merchant node, then send a separate Fiber payment to the buyer. Persist both legs and alert on partial failure.
- A live run needs a payer in addition to the merchant node. The verified run used the local buyer node to pay both the payment and bond invoices; a real creator would fund the bond from their own wallet.

The canonical design and failure-mode table are in [`docs/vault.md`](vault.md).

---

## 7. RUSD leg — pending funding

The demo asset is RUSD (a testnet UDT), not CKB. The CKB spike proves the hold-invoice mechanics, but it does **not** yet prove:

- RUSD channel funding and the public-node minimum channel size.
- UDT invoice creation/parsing and `send_payment` with `udt_type_script`.
- UDT channel balances and fees.

### RUSD parameters (pinned testnet config + official docs)

The node config already whitelists RUSD, and the official Fiber v0.10.1 stablecoin guide confirms the same values:

| Field | Value |
|---|---|
| Name | `RUSD` |
| `code_hash` | `0x1142755a044bf2ee358cba9f2da187ce928c91cd4dc8692ded0337efa677d21a` |
| `hash_type` | `type` |
| `args` | `0x878fcc6f1f08d48e87bb1c3b3d5083f23f8a39c5d5c764f253b55b998526439b` |
| Decimals | 8 |
| 20 RUSD | `2000000000` base units = `0x77359400` |
| Invoice currency | `Fibt` (not `RUSD`) |
| `auto_accept_amount` | `2000000000` = 20 RUSD |
| UDT V2 CKB reserve | 181 CKB per side (separate from the RUSD amount) |

The official guide also confirms that Fiber passes UDT amounts through as raw integers and does **not** apply display decimals. `--funding-amount 20` would fund 20 base units, not 20 RUSD.

### Multi-asset integration rules from the official Fiber docs

- The invoice currency remains `Fibt` on testnet for both native CKB and UDT
  invoices. The asset distinction is the presence of the invoice's `udt_script`
  attribute; absence means native CKB. The invoice amount is always an integer
  base-unit quantity: shannons for CKB, the UDT quantity for the configured
  script.
- A channel carries its asset in `funding_udt_type_script`. A payment path must
  have channels for the same asset; `ChannelReady` alone does not prove usable
  directional liquidity. Applications must also inspect `enabled`, channel
  state, `is_one_way`/`is_acceptor`, balances, and pending TLC limits.
- MPP is opt-in with `allow_mpp`; Fiber adds a payment secret and feature
  attributes to the invoice. Holdly leaves MPP disabled until invoice parsing,
  payment-secret persistence, and a live split-payment test are implemented.
- Fiber's `send_payment` supports explicit UDT identity, timeout, fee caps, and
  `max_parts`; Holdly now exposes these fields in the RPC client, but the vault
  path still pays an encoded invoice and lets Fiber derive its amount.
- Payment `fee` is a separate Fiber routing result. It must not be silently
  added to the invoice's settlement amount or treated as USD without an
  accounting policy.

The live RUSD hold lifecycle remains unproven. The repository now fails closed
when an RUSD deal has no configured `FIBER_RUSD_TYPE_SCRIPT`, and reconciliation
rejects a documented remote invoice asset mismatch instead of silently treating
it as CKB.

The 2026-11-05 faucet output encodes 20 RUSD as `2,000,000,000` base units in its cell data, independently confirming the documented 8 decimals on-chain. The UI constants use the same scale (`RUSD_DECIMALS = 8`, so 1 USD cent = 1,000,000 base units under the 1 RUSD = 1 USD demo conversion). Keep RUSD settlement marked pending until the UDT lifecycle passes.

### Current status

Blocked: the buyer node still has **0 RUSD**. The 2026-11-05 faucet claim succeeded, but it did not fund the buyer node:

- The claim transaction paid **20 RUSD** to a browser-wallet lock, not the buyer node's secp256k1 address.
- Its **552,140 RUSD** change output was later spent.
- Later faucet attempts fail verification on the faucet's input (below).

The workaround is a tccBTC-collateral mint on Stable++ or a direct transfer from the Stable++ maintainers.

As of 2026-12-03 the buyer node held **0 RUSD**, so the RUSD path was never exercised. That script (`check-rusd.ps1`) was removed in the cleanup; the CKB indexer call it made is recorded below.

The script queries the CKB indexer with `get_cells(search_key, order, limit, after)` — `order`, `limit`, and `after` are top-level parameters, **not** a nested pagination object. Cell data is a 16-byte little-endian u128 amount.

### Verified faucet claim transaction (2026-11-05)

The faucet did produce a committed claim transaction:

| Field | Value |
|---|---|
| Transaction | `0xdf9beee082aead59abca110fe91ac56a55a1ca10c57c5b14ddc316c380537ccf` |
| Block | `0x4833f73168cb3111a78cea63bb4242b959498785c67540041b705fc0841cbabf` |
| Timestamp | `2026-11-05T01:55:20.102Z` |
| Input | `0x03cf8b859df4ba4a1e6e713b433f94ce718240d3b0e324873ca791f4c15671cd:1` — 142 CKB, 552,160 RUSD |
| Output `:0` (live) | 144 CKB, **20 RUSD**, lock `0xd23761b364210735c19c60561d213fb3beae2fd6172743719eff6920e020baac`, args `0x0001460e07ac656ac9230a2560a1e7a6decb7f3c04eb` |
| Output `:1` (spent) | 142 CKB, 552,140 RUSD, secp256k1 lock `0x9bd7e06f3ecf4be0f2fcd2188b23f1b9fcc88e5d4b65a8637b17723bbda3cce8`, args `0x97042a6c46ea582457526ee1fcee98f91be9b44d` |

Output `:0` is live, but its lock is a browser-wallet script, not the buyer node's lock. The 20 RUSD is therefore not spendable by the buyer Fiber node. The change output `:1` is no longer live.

### Faucet failure (2026-12-03)

Later RUSD faucet claims fail with:

- `-302 TransactionFailedToVerify`
- `source: Inputs[0].Type`
- RUSD script `0x1142755a…`, error 26

The failure is on the faucet's input, not the recipient output. The faucet builds the claim transaction in the browser with its own hardcoded key/address; the recipient address only appears in the output. Do not infer the faucet's current reserve cell from the spent change output above; re-query it before retrying. Retrying or changing wallets will not help; Stable++ must fix/migrate the reserve cell or send RUSD directly. Report the exact error and outpoint.

### Workarounds

1. **Mint RUSD on Stable++ (self-serve).** The tccBTC leg of the same faucet appears to work: two reserve cells (7,548 and 557 tccBTC) and recent successful 0.1 claims. Claim 0.1 tccBTC, connect a CKB wallet (JoyID/MetaMask/UniSat/OKX/OneKey), deposit it as BTC collateral, and mint the **minimum 100 RUSD**. Debt is ~111 RUSD (1% borrow fee + 10 RUSD liquidation reserve); aggregator fee ~650 CKB. Then send 20 RUSD to the buyer address. This creates a testnet vault; no real funds. This path has not been executed by this repository.
2. **Swap CKB → RUSD on UTXOSwap.** Stable++ links to `https://testnet.utxoswap.xyz/swap/CKB/0x45b32a2bc4285d0a09678eb11960ddc8707bc2779887a09d482e9bfe9a2cdf52`, but on 2026-12-03 the testnet site returned Cloudflare 526 (invalid origin SSL). Retry later; not reliable for the initial spike.
3. **Ask Stable++ maintainers** to fix the faucet or send 20 RUSD to the buyer address.

Do not substitute a self-issued UDT for RUSD without an explicit decision; it would not prove the RUSD path.

### Transfer target

```
ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsqg60gnk7llyc00x72qa034zp8gsd3pumtcnf8w4m
```

After the transfer, the buyer node has 9,500 CKB and the merchant has 10,000 CKB; the 181 CKB UDT reserve is covered on both sides.

### Commands ready for the RUSD leg

Open a 20 RUSD buyer → merchant channel (buyer RPC):

```powershell
fnn-cli --url http://127.0.0.1:8227 channel open_channel `
  --pubkey 03289a288d44dbc3dc3606a84b70ea1fedf5ae5331134e34d94b23d5083531ca69 `
  --funding-amount 2000000000 --public true `
  --funding-udt-type-script '{"code_hash":"0x1142755a044bf2ee358cba9f2da187ce928c91cd4dc8692ded0337efa677d21a","hash_type":"type","args":"0x878fcc6f1f08d48e87bb1c3b3d5083f23f8a39c5d5c764f253b55b998526439b"}'
```

Create a 1 RUSD hold invoice (merchant RPC):

```powershell
fnn-cli --url http://127.0.0.1:8237 invoice new_invoice `
  --amount 100000000 --currency Fibt `
  --description "Holdly RUSD spike" `
  --payment-hash 0x<sha256> --hash-algorithm sha256 --expiry 600 --final-expiry-delta 604800000 `
  --udt-type-script '{"code_hash":"0x1142755a044bf2ee358cba9f2da187ce928c91cd4dc8692ded0337efa677d21a","hash_type":"type","args":"0x878fcc6f1f08d48e87bb1c3b3d5083f23f8a39c5d5c764f253b55b998526439b"}'
```

Then repeat the same `send_payment` → `Received` → `settle_invoice` / `cancel_invoice` flow. `list_channels` will report `funding_udt_type_script` and base-unit balances.

**Fallback:** if the faucet cannot be completed, the team must explicitly accept a CKB-only spike and defer RUSD to app integration. This is not recommended: UDT-specific failures would surface during integration instead of the spike, and the demo is priced in USD/RUSD.

---

## 8. Reproduction

Setup and node scripts are in `scripts/fiber-spike/`.

**Cross-platform (macOS, Linux, Windows):**

```bash
npm run testnet:setup                 # downloads fnn v0.10.1 + ckb-cli, writes configs and keys
npm run testnet:node -- buyer         # terminal 1
npm run testnet:node -- merchant      # terminal 2
```

**Windows autostart variant (background, survives reboots):**

```powershell
.\setup-nodes.ps1
.\start-node.ps1 -Node buyer      # terminal 1
.\start-node.ps1 -Node merchant   # terminal 2
.\status.ps1
```

The Node setup pins the same Fiber release and applies the same config edits, so
both paths produce equivalent nodes. `addresses.json` records the testnet
address per node on a fresh setup; an existing key written by `fnn` is in its own
binary keystore, so the script prints the `ckb-cli key-info` command instead of
guessing.

Funding:

- CKB faucet: <https://faucet.nervos.org>
- RUSD faucet: <https://testnet0815.stablepp.xyz/faucet> (browser wallet required)

The spike used direct JSON-RPC and `fnn-cli`. Key commands:

```powershell
# Create a 1 CKB hold invoice (merchant)
fnn-cli --url http://127.0.0.1:8237 invoice new_invoice `
  --amount 100000000 --currency Fibt `
  --description "Holdly spike hold invoice" `
  --payment-hash 0x<sha256> --hash-algorithm sha256 --expiry 600

# Pay it (buyer)
fnn-cli --url http://127.0.0.1:8227 payment send_payment `
  --invoice <encoded-invoice> --tlc-expiry-limit 259200000

# Check state
fnn-cli --url http://127.0.0.1:8237 invoice get_invoice --payment-hash 0x<hash>
fnn-cli --url http://127.0.0.1:8227 payment get_payment --payment-hash 0x<hash>
fnn-cli --url http://127.0.0.1:8237 list_channels

# Settle (merchant, with the preimage)
fnn-cli --url http://127.0.0.1:8237 invoice settle_invoice `
  --payment-hash 0x<hash> --payment-preimage 0x<preimage>

# Or refund (merchant)
fnn-cli --url http://127.0.0.1:8237 invoice cancel_invoice --payment-hash 0x<hash>
```

For a 7-day hold, add `--final-expiry-delta 604800000` to `new_invoice` and use `--tlc-expiry-limit 691200000` on `send_payment`. Fiber v0.10.1 accepts final deltas from 9,600,000 ms (160 minutes) through 14 days. Then read the actual TLC expiry from `list_channels`.

---

## 9. Security notes from the spike

- The preimage is the settlement secret. It was generated outside the invoice and passed only to `settle_invoice`; never log it, never return it to the browser, and encrypt it at rest.
- Fiber RPC is unauthenticated on localhost in this spike. Production must bind it to a private interface and never expose it through Caddy.
- Testnet keys and RPC passwords are throwaway. Do not reuse them on mainnet.
- The channel is private; the app controls both nodes. Production separates escrow and creator wallets.
- Amounts are exact integer base units. Do not parse them through JS `number`.

---

## 10. Bottom line

- **CKB mechanics: pass.** Hold → `Received` → settle → `Paid`; cancel → `Cancelled` + refund; unpaid → `Expired`; 7-day hold works.
- **RUSD: not yet proven.** Needs 20+ testnet RUSD in the buyer node. This is the only open spike item.
- **Vault: proven live.** The dual-hold bond flow, encrypted delivery, release, key reveal, and buyer decrypt were exercised end to end on CKB testnet (deal `19BCJTBJV7ZS`). Automatic review-window release is implemented and covered by decision/worker tests but has not been observed live. Bond seizure payout remains a separate, non-atomic Fiber payment.
- **Product rule:** never rely on invoice expiry after `Received`. Set a 7-day hold, read the actual TLC expiry, and call `cancel_invoice` at the hold deadline.
