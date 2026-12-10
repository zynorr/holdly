# Demo guide

A concise path for a reviewer who wants to see the product working, not read the code first.

## Where to go

**https://holdly.pages.dev**

The UI is a static build on Cloudflare Pages. `/api/*` is proxied to the API, which runs on the operator's machine next to two Fiber testnet nodes. If the host is offline, the UI still loads and the fixture gallery still works, but live actions fail.

> Testnet only. No card, no real money, no mainnet. The shared wallet holds testnet CKB.

## What you can explore without an account

| Page | What to look at |
|---|---|
| `/` | Problem framing, 4.5% buyer fee + 3% creator fee (7.5% all-in), bond explained separately from the buyer total |
| `/demo` | All nine deal states side by side, each labelled as a fixture |
| `/d/tok-fjord-await` | Buyer view: fees, bond terms, delivery key commitment |
| `/admin` | Operator console; live actions need the operator token, the fixture table does not |

The fixture pages make no API or Fiber calls.

## Full loop (about five minutes)

You need one account and one browser. Open the buyer link in a second tab.

### 1. Create an account

1. Open `/signup`.
2. Use any email and a password of at least 8 characters.
3. You are signed in automatically and land on the dashboard.

**Observe:** the header shows your display name and a sign-out control. The workspace says “Creator workspace · CKB testnet”.

### 2. Create a deal

1. Click **Create deal**.
2. Keep the default `$25` amount, or enter any small value. The shared payer node holds about 399 CKB, so keep test deals well under `$300`.
3. Submit.

**Observe:** the success card shows the API draft ID and a buyer link with `#k=…`. The capability is shown once.

### 3. Prepare the payment hold

1. Click **Open creator detail**.
2. Click **Prepare payment hold (testnet)**.

**Observe:** the browser generates a 32-byte delivery key, shows it once, and sends only `SHA-256(K)`. The invoice appears with an `OPEN` state. Save the key if you plan to submit a delivery.

### 4. Pay as the buyer

1. Open the buyer link in a new tab.
2. Click **Open testnet checkout**.
3. Click **Pay from shared testnet wallet** once.

**Observe:** within about 30 seconds the invoice becomes `RECEIVED` and the deal badge changes to **Awaiting bond**. The shared payer node sends the payment; the merchant node records receipt.

### 5. Fund the bond

1. Return to the creator tab and refresh if needed.
2. On the delivery bond card, click **Fund bond from shared testnet wallet** once.

**Observe:** the bond invoice becomes `RECEIVED`, bond state `FUNDED`, and the deal reaches **Funds locked**. The worker does this transition; a manual refresh may be needed.

### 6. Deliver

1. On the creator page, choose a small file.
2. Paste the delivery key you saved in step 3.
3. Submit once.

**Observe:** the deal becomes **Delivered**, and the page shows the ciphertext hash, plaintext hash, and key commitment.

### 7. Approve and verify

1. In the buyer tab, open the live status page.
2. Click **Approve & release** and accept the confirmation.
3. Click **Download decrypted file**.

**Observe:** the deal becomes **Released**, the key is revealed, and the page reports that the commitment, ciphertext hash, AES-GCM authentication, plaintext hash, and size were verified before the file was saved. The downloaded file should match what you uploaded.

### 8. Open the receipt

1. Return to the creator tab and click **View receipt**.
2. Optionally use **Print receipt** to save a PDF from the browser.

**Observe:** the receipt is built from the live vault — modelled fees, bond status, the real payment and bond invoice states in base units, and the delivery hashes. This is the live receipt, not the fixture preview.

## What to look at if you only have two minutes

1. `/demo` — nine states, all labelled.
2. Screenshots in the README — landing, checkout open/paid, bond funded, delivered, released, verified download.
3. `docs/api.md` and `src/server/deals/vaultService.ts` — the API contract and the money lifecycle.

## Limits of the demo

- The shared payer is a demo wallet. Large deals fail with an insufficient-liquidity error by design.
- The buyer link is a capability; treat it like a password while it is valid.
- The 48-hour auto-release is implemented and tested but cannot be observed in a five-minute demo.
- The API host must stay awake for live actions. Fixtures always work.
- No notifications: refresh the page to see worker transitions.

## Safety

Everything is CKB testnet. Do not send mainnet assets to any address shown in this demo, and do not reuse the demo password anywhere else.
