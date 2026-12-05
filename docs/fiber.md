# Fiber integration notes

> **Status:** CKB lifecycle **passed** on 2026-12-03. RUSD leg **pending** — the buyer node has no RUSD, and the public faucet's only RUSD input fails verification. The faucet also requires a connected browser wallet, so the claim cannot be completed headlessly.
>
> **Scope:** throwaway testnet spike. No app code, no real funds. The scripts live in `scripts/fiber-spike/`.

---

## 1. What was tested

The demo depends on a **hold invoice**: the merchant creates an invoice with only `payment_hash`; the buyer pays; the merchant holds the preimage; the merchant either settles with the preimage or cancels to refund.

The spike had to prove:

1. Hold invoice creation with `payment_hash` only.
2. Buyer payment → invoice `Received`.
3. Merchant `settle_invoice(preimage)` → `Paid`.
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

Secrets (node keys, RPC passwords, preimages) are **not** in this file. They live in the gitignored `scripts/fiber-spike/.env.local` and `node-*/ckb/key`.

---

## 3. RPC methods that actually exist in v0.10.1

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

Fiber's JSON-RPC server expects `params` to be an **array**. No-argument methods must send `params: []`, not `params: {}`. A typed method sends a single-element array: `params: [{ "payment_hash": "0x…" }]`.

`hash_algorithm` selects how `payment_hash` is derived from the preimage: `ckb_hash` (Fiber's default) or `sha256`. Holdly generates `payment_hash = sha256(preimage)`, so every hold invoice must set `"hash_algorithm": "sha256"` (CLI: `--hash-algorithm sha256`). Omitting it makes Fiber expect a `ckb_hash` preimage and settlement fails.

### Amounts

- CKB amounts are in **shannons**, encoded as hex quantity strings in RPC responses.
- `1 CKB = 100,000,000` shannons (`0x5f5e100`).
- Invoice `amount` in the spike was `0x5f5e100` (1 CKB).
- RUSD is a UDT; the invoice must carry the RUSD `udt_type_script`, and the amount uses the UDT's base units. This is the main unproven part.

---

## 4. Proven lifecycle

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

Note: the v0.10.1 RPC reference says only `Open` invoices can be cancelled, but this spike observed `cancel_invoice` succeeding after `Received` and refunding the buyer. The observed behavior is authoritative for this repository; re-test it on Fiber upgrades.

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
| Observed TLC remaining | **~172 hours** (7 days + ~4-hour channel delta) |
| After `cancel_invoice` | `Cancelled`, payment `Failed`, balances unchanged |

This proves the hold can cover a 5-day project deadline plus a 48-hour review window. The invoice encoded the requested 7-day minimum (`0x240c8400`); the actual pending TLC expiry in `list_channels` was ~172 hours out.

### 4.5 Hold-length experiments

| Invoice final delta | Buyer `tlc_expiry_limit` | Observed TLC remaining | Outcome |
|---|---:|---:|---|
| default (none) | 72h | ~64h | cancelled, refunded |
| 48h | 72h | ~64h | cancelled, refunded |
| 7 days | 8 days | ~172h | cancelled, refunded |

Lesson: the invoice's encoded `final_htlc_minimum_expiry_delta` is a **minimum**, not the actual hold. The actual held TLC is set by the payer's limit, the invoice final delta, and route deltas. The app must read `list_channels.pending_tlcs[].expiry` after `Received` and verify it, rather than assuming the invoice expiry or the encoded minimum is the hold.

The default hold (~64h) is enough for a 48-hour review window but not for a 5-day deadline plus 48-hour review. The demo must explicitly request 7 days and verify the TLC.

---

## 5. What the app must do

### 5.1 Invoice creation

- Generate 32 random bytes as the preimage; `payment_hash = sha256(preimage)`.
- Encrypt the preimage before publishing the invoice.
- Create the merchant invoice with `payment_hash` only and `hash_algorithm: "sha256"`.
- Set `expiry` = payment window (demo: 5 days, or the deal deadline, whichever is sooner).
- Set `final_expiry_delta` = **7 days** (`604800000` ms) for the demo. Fiber v0.10.1 source validates this between 9,600,000 ms (160 minutes) and 14 days; the CLI help text that says “16 hours” is stale.
- For RUSD, set the RUSD `udt_type_script` and exact base-unit amount.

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
- If settlement fails because the TLC expired, reconcile to `REFUNDED`; never fake `Paid`.

### 5.4 At the business deadline

- The worker calls `cancel_invoice(payment_hash)` at `hold_deadline_at` if the deal is still `FUNDS_LOCKED` or `DELIVERED`. A `DISPUTED` deal requires an admin resolution in the current state machine; the worker must not auto-cancel it.
- Confirm `Cancelled` and payment `Failed`; then set `REFUNDED`.
- **Do not wait for the invoice `expiry_time`.** It will not release a paid hold.
- If `cancel_invoice` is rejected (version behavior), do not fake a refund: wait for the TLC to expire, reconcile the channel/payment, and surface an admin warning.

### 5.5 Payment submission

- `send_payment` for a hold invoice remains `Inflight` until settlement/cancellation. Run it asynchronously (worker/queue); never block an HTTP request on it.
- `Inflight` is normal, not a failure. Do not retry a hold payment blindly; multiple in-flight attempts can lock extra liquidity.
- Store the buyer payment hash and poll `get_payment`.

### 5.6 Reconcile mapping

| Fiber observation | App state |
|---|---|
| `Open`, before payment | `AWAITING_PAYMENT` |
| `Open` → payment expiry | `EXPIRED` |
| `Received` | `FUNDS_LOCKED` |
| `Paid` | `RELEASED` (only after settle success) |
| `Cancelled` after receipt | `REFUNDED` |
| `Expired` after receipt | `NOOP` in the current reconcile logic; unresolved, see the open question below |
| TLC expired while invoice still `Received` | `ADMIN_ALERT` in the current reconcile logic; verify channel/payment evidence before a manual refund |

**Open question (not tested):** what `get_invoice` reports when the held TLC expires without an app call. A 64-hour wait was not practical. The app must detect this from `list_channels` + `get_payment` and must not assume the invoice state flips automatically. Verify this before production; for the demo, always cancel before the TLC deadline so the path is not exercised.

---

## 6. RUSD leg — pending funding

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

The repository has not independently read the decimals from an on-chain RUSD cell. The UI constants use the documented 8 decimals (`RUSD_DECIMALS = 8`, so 1 USD cent = 1,000,000 base units under the 1 RUSD = 1 USD demo conversion). Keep RUSD settlement marked pending until the UDT lifecycle passes.

### Current status

Blocked: the RUSD faucet's claim transaction fails verification on the faucet's own input (see below), so the buyer node still needs 20+ testnet RUSD. The workaround is a tccBTC-collateral mint on Stable++ or a direct transfer from the Stable++ maintainers.

As of 2026-12-03, `check-rusd.ps1` reports **0 RUSD** at both node addresses. Run it after the transfer:

```powershell
.\check-rusd.ps1
```

The script queries the CKB indexer with `get_cells(search_key, order, limit, after)` — `order`, `limit`, and `after` are top-level parameters, **not** a nested pagination object. Cell data is a 16-byte little-endian u128 amount.

### Faucet failure (2026-12-03)

The RUSD faucet claim fails with:

- `-302 TransactionFailedToVerify`
- `source: Inputs[0].Type`
- RUSD script `0x1142755a…`, error 26

This is **faucet-side, not the recipient wallet**. The faucet builds the claim transaction in the browser with its own hardcoded key/address; the recipient address only appears in the output. The faucet has exactly one RUSD UTXO:

| Field | Value |
|---|---|
| Outpoint | `0xdf9beee082aead59abca110fe91ac56a55a1ca10c57c5b14ddc316c380537ccf:0x1` |
| Capacity | 142 CKB |
| RUSD | 552,140 |
| Created | block 22,968,946 |

That input's RUSD type script fails verification. Retrying or changing wallets will not help; Stable++ must fix/migrate the reserve cell or send RUSD directly. Report the exact error and outpoint.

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

## 7. Reproduction

Setup and node scripts are in `scripts/fiber-spike/`:

```powershell
.\setup-nodes.ps1
.\start-node.ps1 -Node buyer      # terminal 1
.\start-node.ps1 -Node merchant   # terminal 2
.\status.ps1
```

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

## 8. Security notes from the spike

- The preimage is the settlement secret. It was generated outside the invoice and passed only to `settle_invoice`; never log it, never return it to the browser, and encrypt it at rest.
- Fiber RPC is unauthenticated on localhost in this spike. Production must bind it to a private interface and never expose it through Caddy.
- Testnet keys and RPC passwords are throwaway. Do not reuse them on mainnet.
- The channel is private; the app controls both nodes. Production separates escrow and creator wallets.
- Amounts are exact integer base units. Do not parse them through JS `number`.

---

## 9. Bottom line

- **CKB mechanics: pass.** Hold → `Received` → settle → `Paid`; cancel → `Cancelled` + refund; unpaid → `Expired`; 7-day hold works.
- **RUSD: not yet proven.** Needs 20+ testnet RUSD in the buyer node. This is the only open spike item.
- **Product rule:** never rely on invoice expiry after `Received`. Set a 7-day hold, read the actual TLC expiry, and call `cancel_invoice` at the business deadline.
