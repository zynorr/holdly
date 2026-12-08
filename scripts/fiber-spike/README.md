# Fiber spike

Throwaway scripts for the initial Fiber hold-invoice test. **Testnet only. No real funds.**

Goal: prove the exact Fiber lifecycle Holdly depends on:

1. Create a hold invoice with `payment_hash` only.
2. Buyer pays → invoice `Received`.
3. Merchant settles with the preimage → `Paid`.
4. Buyer pays a second invoice → merchant cancels → `Cancelled` and funds return.
5. Unpaid short-expiry invoice → `Expired`.
6. Paid hold can last 7 days (for a 5-day deadline + 48-hour review).

The CKB lifecycle passed; the RUSD leg is still open. Results are recorded in `docs/fiber.md`.

## Status (2026-12-03)

**CKB lifecycle: passed.** Fiber `v0.10.1` testnet, 500 CKB channel (400 CKB spendable), 1 CKB test payments:

- Hold invoice → `Received` → `settle_invoice` → `Paid`; buyer payment `Success`.
- Hold invoice → `Received` → `cancel_invoice` → `Cancelled`; buyer payment `Failed`; balances restored.
- Unpaid 10-second invoice → `Expired` after 12 seconds.
- 7-day `final_expiry_delta` → held TLC with ~172 hours remaining; cancel still refunded.

**Critical finding:** a **paid** hold invoice does **not** auto-expire at its invoice `expiry_time`. A 30-second invoice was still `Received` at 35 seconds and had to be cancelled manually. The app must call `cancel_invoice` at the hold deadline. See `docs/fiber.md` §5.

**RUSD leg: pending.** The buyer node has 0 RUSD. A 2026-11-05 faucet claim sent 20 RUSD to a browser-wallet lock, not the buyer node; later claims fail on the faucet's input (`-302`, `Inputs[0].Type`, error 26). See `docs/fiber.md` §6 for the verified transaction and workarounds. The buyer node still needs 20+ RUSD before the UDT lifecycle can be repeated.

## Pinned versions

- Fiber `v0.10.1`, Windows x86_64:
  `https://github.com/nervosnetwork/fiber/releases/download/v0.10.1/fnn_v0.10.1-x86_64-windows.tar.gz`
- ckb-cli `v1.12.0`, Windows x86_64:
  `https://github.com/nervosnetwork/ckb-cli/releases/download/v1.12.0/ckb-cli_v1.12.0_x86_64-pc-windows-msvc.zip`

Expected layout:

```
scripts/fiber-spike/
  dist/
    fnn-v0.10.1/
      fnn.exe
      fnn-cli.exe
      config/testnet/config.yml
    ckb-cli/
      ckb-cli_v1.12.0_x86_64-pc-windows-msvc/
        ckb-cli.exe
  setup-nodes.ps1
  start-node.ps1
  status.ps1
  check-rusd.ps1       # read-only RUSD balance check via the CKB indexer
  node-buyer/          # generated, gitignored
  node-merchant/       # generated, gitignored
  .env.local           # generated testnet passwords, gitignored
  addresses.json       # CKB addresses/pubkey; Fiber pubkey filled from node_info after start
```

## Setup

```powershell
.\setup-nodes.ps1
```

This creates both node directories, generates separate keys, applies local ports, and writes `addresses.json`. `CkbPubkey` is the on-chain secp256k1 key; `FiberPubkey` is the node's network identity from `node_info` and is different. Do not use the CKB pubkey for Fiber peer/channel operations.

Ports:

| Node | RPC | P2P |
|---|---:|---:|
| buyer | 8227 | 8228 |
| merchant | 8237 | 8238 |

## Fund the nodes (manual)

1. Fund **both** testnet addresses with CKB: <https://faucet.nervos.org>
   - At least 500 CKB each; 1,000 CKB each is safer for the 181 CKB V2 reserve and fees.
2. Claim testnet RUSD with a browser wallet: <https://testnet0815.stablepp.xyz/faucet>
   - Use a testnet wallet such as JoyID Testnet. The faucet pays the connected wallet, so transfer RUSD to the buyer node address afterward.
   - 20 RUSD is the minimum used by the public testnet nodes; claim a small buffer.
   - The node config already whitelists RUSD (`code_hash 0x1142755a…`, `hash_type type`, `args 0x878fcc6f…`; `auto_accept_amount 2000000000` = 20 RUSD).
3. Verify the transfer arrived:

```powershell
.\check-rusd.ps1
```

It is read-only and reports both node addresses; the buyer should show 20+ RUSD before the channel is opened.

## Run

Two terminals:

```powershell
.\start-node.ps1 -Node buyer
```

```powershell
.\start-node.ps1 -Node merchant
```

Wait for both nodes to report RPC readiness, then:

```powershell
.\status.ps1
```

## Next step

1. Get 20+ RUSD despite the faucet failures:
   - **Self-serve:** claim 0.1 tccBTC from the same faucet (that leg works), deposit it as collateral in Stable++, mint the 100 RUSD minimum, then send 20 RUSD to the buyer node address.
   - **Or** ask Stable++ maintainers to fix the faucet or send 20 RUSD to the buyer address.
   - **Or** retry the CKB/RUSD pool on UTXOSwap later; it was returning Cloudflare 526 on 2026-12-03.
2. Run `check-rusd.ps1` and confirm the buyer has 20+ RUSD.
3. Open a 20 RUSD channel from buyer → merchant.
4. Repeat the hold → `Received` → settle/cancel lifecycle with the RUSD `udt_type_script`; record the results in `docs/fiber.md`.
5. Do not describe RUSD settlement as working until this leg passes or the CKB-only scope is explicitly accepted.

## Safety

- `node-*/ckb/key`, `node-*/.env.local`, and the generated `.env.local` are **never** committed.
- Both keys are throwaway testnet keys.
- Do not reuse these keys or passwords on mainnet.
