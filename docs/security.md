# Security model

This document describes what the implementation actually does. It does **not** claim an audit, formal verification, or compliance certification. Holdly runs on CKB **testnet** only and must not be used for real money in its current form.

## Authentication

| Actor | Mechanism | Storage |
|---|---|---|
| Creator | Email + password; scrypt with a per-user random salt (N=16384, r=8, p=1) | `User.passwordHash` as `scrypt$<salt>$<hash>` |
| Creator session | 32-byte random token in an httpOnly, SameSite=Lax cookie; `Secure` in production | Only `SHA-256(token)` is stored in `Session`, with expiry and revocation |
| Buyer | 32-byte capability token in the URL fragment (`#k=…`), sent as `x-holdly-buyer-token` | Only `SHA-256(token)` is stored on the deal; 30-day expiry; creator can rotate |
| Operator | Shared `VAULT_OPERATOR_TOKEN` sent as `x-holdly-operator-token` | Environment only; never stored in the browser |

The buyer token lives in the URL **fragment**, which browsers do not send to the server. The SPA moves it into `sessionStorage` for that deal.

## Authorization boundaries

| Action | Who may perform it |
|---|---|
| List/create own deals, prepare payment hold, request bond hold, submit delivery | Owning creator only (session or server-side bearer fallback) |
| Read a deal or vault | Buyer capability for that deal, or owning creator |
| Pay the payment invoice | Buyer capability |
| Fund the bond | Owning creator |
| Approve or open a dispute | Buyer capability |
| Release, refund, seize bond, pay a seized bond, resolve a dispute | Operator token |
| Reconcile pass | In-process worker, or the token-protected HTTP trigger |

Authorization is enforced in the API. The client-side route guard is navigation UX, not a security boundary.

## Secrets and configuration

- Secrets live in environment variables. `.env*` is gitignored; `.env.example` documents names only.
- The preimage/delivery key is encrypted at rest with `PREIMAGE_ENCRYPTION_KEY` before it is stored.
- The delivery key is returned to the buyer only after `RELEASED` and key status `REVEALED`.
- Artifact storage is private. The API streams ciphertext only through authorized routes.
- `VITE_*` values are public by definition. No server secret is exposed with a `VITE_` prefix.
- Fiber RPC is never exposed publicly. The API runs beside the nodes; Tailscale Funnel exposes only the API.

**Operational note:** during this build, testnet credentials were pasted into a working chat. They are testnet-only and revocable and should be rotated before any wider use.

## Data handling

| Data | Where it lives | Notes |
|---|---|---|
| Plaintext deliverable | Never leaves the browser | Encrypted with AES-256-GCM before upload |
| Ciphertext, manifest, hashes | Private object storage + PostgreSQL | Used for verification and download |
| Delivery key | Encrypted at rest; revealed on release | Verified against `SHA-256(K)` before use |
| Passwords | Only scrypt hashes | Never logged |
| Session and buyer tokens | Only SHA-256 hashes | Raw values exist in the browser |
| Dispute evidence | PostgreSQL as plain text | Rendered as text; URLs are never fetched or previewed |
| Fiber preimages | Encrypted at rest | Settled only through the release path |

## External trust dependencies

- **Fiber nodes** — hold-invoice semantics, TLC expiry, and settlement are trusted as implemented by Fiber `v0.10.1`.
- **CKB testnet** — settlement is only as final as the testnet.
- **PostgreSQL** — the vault's durable record; availability and integrity matter.
- **Object storage** — ciphertext integrity is verified by hash on download.
- **Hosting** — Cloudflare Pages serves the UI; the API runs on an operator-controlled host.

## Known limitations

| Gap | Consequence |
|---|---|
| No rate limiting | Login, buyer reads, and artifact downloads can be abused |
| No CSRF middleware | Cookie mutations rely on `SameSite=Lax` and JSON bodies |
| ~~No audit-event writer~~ | Fixed: `src/server/audit.ts` writes `AuditEvent` rows for sign-in success/failure, release, refund, bond seizure, and dispute open/resolve. Writes are fire-and-forget and never fail the request |
| No CSRF token | Cookies are `SameSite=Lax` and mutations require JSON bodies; there is no token-based CSRF defence |
| Forwarded client IP | The API sets `trust proxy`, and the Pages function forwards `CF-Connecting-IP` as `X-Forwarded-For`, so rate limits and audit rows record the real client rather than the proxy |
| No log redaction | 5xx logs include error detail and stack traces |
| Operator token typed into `/admin` | Anyone with the tab can act until it is closed |
| No independent review | The vault, worker, and crypto code have not been externally audited |
| Testnet only | No mainnet deployment, no real-money handling |

## Reporting

This is a hackathon submission. If you find a security issue, open a private report through the repository owner rather than a public issue. Do not test against infrastructure you do not own.
