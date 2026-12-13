# Holdly — 3-minute demo video

Rendered at **2:51** (170.9s). 1920×1080, 30 fps. Live screen recording of the deployed app with a male voiceover. **No captions.** Each voiceover block is fitted to the scene it describes; the footage is not globally sped up.

**Published video:** https://www.loom.com/share/79f159139cc14c9c99e619ea990b384e

**Local build assets:** `narration.json` plus `scripts/demo-video/`. The MP4 is not committed (`demo/*.mp4` is gitignored).
Footage is captured from the deployed app at `https://holdly.pages.dev`; terminal shots show real command output.

| Time | Beat | On screen |
|---|---|---|
| 0:00–0:36 | The problem and the solution | Landing hero and `/demo` gallery, scrolling |
| 0:36–0:47 | Creator account | Typing sign-up, landing on the dashboard |
| 0:47–1:04 | Create a deal and prepare the hold | Deal form, delivery key shown once, Fiber invoice open |
| 1:04–1:15 | Buyer pays | Capability link, checkout, hosted testnet payment |
| 1:15–1:29 | Bond and delivery | Bond funded, encrypted file uploaded |
| 1:29–1:45 | Approval and download | Buyer approves, key revealed, file verified locally |
| 1:45–1:48 | Receipt | Live receipt |
| 1:48–2:25 | Technical implementation | Real terminal window: `npm test`, `/api/ready`, worker log |
| 2:25–2:56 | Differentiation and closing | End card with repository and demo links |

## Narration (final)

**[0:00–0:15 | The problem]**
Freelancers and clients across borders want the same thing: payment after delivery. But the client won't pay first, and the creator won't hand over the work first. Platform escrow takes custody and adds fees and delays. Contract escrow needs a wallet, gas, and a smart contract per deal.

**[0:15–0:35 | Introducing the solution]**
That's why we built Holdly. Holdly is escrow for freelance work on CKB Fiber. Two hold invoices — the buyer's payment and the creator's fifteen percent bond — plus a delivery key that stays sealed until release. No smart contract is deployed. Let me show you how it works.

**[0:35–1:40 | Product demonstration]**
Let's start as a creator. Sign-up creates a scrypt-hashed password and a session stored hashed in PostgreSQL; the workspace only shows that creator's deals.

Creating a deal sets the amount, the deadline, and a fifteen percent bond.

Preparing the payment hold happens in the browser: it generates a delivery key, commits its SHA-256 hash, and sends only the hash. The Fiber invoice opens with no preimage, so the merchant cannot settle it alone.

The buyer opens the capability link and pays the real testnet invoice. The shared demo wallet sends the payment; the merchant records receipt; the worker issues the bond.

The creator funds the bond. Now both sides are locked.

Delivery is encrypted with AES-256-GCM in the browser — only ciphertext and hashes reach the server.

The buyer approves. The payment settles, the bond returns, and the key is revealed. The buyer downloads the ciphertext, verifies the commitment, hashes and AES-GCM tag, and decrypts locally. The server never sees the file.

**[1:40–2:15 | Technical implementation]**
Behind the scenes: React and Vite on Cloudflare Pages, an Express API with a Prisma vault on PostgreSQL, and two Fiber v0.10.1 nodes — merchant and payer — connected over CKB testnet.

The most interesting part is the commitment-first flow: the payment hash is created before the deliverable exists, and a reconcile worker advances the deal from Fiber state — including a forty-eight-hour auto-release with a one-hour TLC buffer.

Here is the real evidence: two hundred eighty-seven passing tests, a readiness endpoint with database, Fiber, storage, keys and auth all green, and the worker running.

**[2:15–2:40 | Differentiation and impact]**
What makes Holdly different is that escrow is a payment, not a deployment. No contract to audit, no wallet to connect, and the buyer can prove the file matches what was committed. That makes per-deal escrow practical for small cross-border jobs, not just large contracts.

**[2:40–2:55 | Closing]**
We built Holdly so freelancers and clients can move first safely. This is Holdly — testnet ready. Repository and live demo are linked below.

## Production notes

- Male voice: Microsoft David Desktop (en-US), generated locally.
- No captions: the video is a direct screen recording, not a slideshow.
- Footage: the deployed app driven in a real headless Edge session — typing, scrolling, clicking, switching to the buyer tab — during a live testnet deal (`YE7TEUDTULDL`, which finished RELEASED with the bond returned), plus the real command output for `npm test`, `/api/ready` and the worker log.
- Voice matching: the narration is generated per scene and each clip is trimmed of idle waits, then fitted to its own audio block. No global speed-up.
- Regenerate: `node scripts/demo-video/capture-live.mjs`, `capture-intro.mjs`, `demo/record-terminal.ps1`, then `node scripts/demo-video/build-matched.mjs` (requires Edge and ffmpeg under `tools/ffmpeg`).
- All money shown is CKB testnet; no real funds.

## Payment confirmation on screen

The pay scene ends on the buyer's checkout showing `invoice RECEIVED` and "Payment received and held." It is held there for roughly ten seconds because the clip is padded to its narration, so it is readable rather than a blink.

## What is assisted in this video

- The buyer payment and the bond payment are sent from the operator's **shared demo wallet**, because a reviewer does not bring a Fiber wallet. The payments themselves are real CKB testnet payments; the checkout states this on screen.
- Nothing else is mocked: invoice creation, receipt, bond issuance, settlement, encryption, storage and the verified download all run against the live API and nodes.
- Card checkout, M-Pesa, KYC and mainnet do not exist in the product and are not shown.

## Encoding and pacing notes

- The scenes are joined with ffmpeg's concat **filter**, then encoded as one continuous 30 fps timeline. A stream-copy concat produced thousands of backwards presentation timestamps and froze players mid-file.
- No scene freezes the picture: where narration is longer than the footage the clip is slowed (max 1.3x); where footage is longer it is trimmed from the head so the payoff stays.
- The technical segment is a rendered still of the real command output captured from this machine, not a desktop recording. A window capture kept leaking the operator's desktop into frame.
