# Demo guide

**https://holdly.pages.dev** — testnet only. The API runs beside two Fiber nodes on the operator's machine; `/demo` and fixture pages work even when it is offline.

Prefer a video? [`demo/holdly-demo.mp4`](../demo/holdly-demo.mp4) is a 3-minute screen recording with voiceover.

## Two-minute look

- `/` — problem framing and the fee model (4.5% buyer + 3% creator; bond is separate).
- `/demo` — all nine deal states, each labelled as a fixture.
- Screenshots — linked from the [README](../README.md#screenshots).

## Full loop (about five minutes)

Use one account and one browser tab for the creator, plus a second tab for the buyer link.

1. **Sign up** at `/signup` with any email and an 8+ character password. You land on the dashboard.
   *Observe:* the header shows your name and the workspace says “CKB testnet”.
2. **Create a deal** with the default `$25` (the shared wallet holds ~399 CKB; keep it under `$300`).
   *Observe:* the success card shows the draft ID and a buyer link with `#k=…`, shown once.
3. **Prepare the payment hold** from **Open creator detail**.
   *Observe:* the browser generates a delivery key, shows it once, and sends only `SHA-256(K)`. The invoice is `OPEN`.
4. **Pay as the buyer**: open the link in the second tab → **Open testnet checkout** → **Pay from shared testnet wallet** once.
   *Observe:* after ~30 seconds the invoice is `RECEIVED` and the deal is **Awaiting bond**.
5. **Fund the bond** on the creator page.
   *Observe:* bond `RECEIVED`, deal **Funds locked** (the worker may need a refresh).
6. **Deliver**: choose a small file, paste the saved delivery key, submit once.
   *Observe:* the deal is **Delivered** with ciphertext and plaintext hashes shown.
7. **Approve and verify**: in the buyer tab, approve and download.
   *Observe:* **Released**, key revealed, and the page confirms commitment, hashes, AES-GCM, and size before saving. The file matches what you uploaded.
8. **Open the receipt** from the creator page, or from the buyer status page.
   *Observe:* a live receipt with modelled fees, bond status, real invoice states, and delivery hashes. Print to PDF via the browser.

## Limits

- The shared payer is a demo wallet; large deals fail by design.
- The 48h auto-release needs a real wait; it was verified by backdating a delivered deal.
- No notifications: refresh to see worker transitions.
- Live actions need the operator host awake; fixtures do not.

## Safety

Everything is CKB testnet. Never send mainnet assets to an address shown here, and do not reuse the demo password.
