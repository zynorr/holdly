# Run Holdly locally (no Fiber required)

Three ways to run this project. Pick the one that matches how much you want to
set up.

| Mode | You need | You get | Time |
|---|---|---|---|
| **A. UI only** | Node | Landing page, demo gallery, every fixture state | 2 min |
| **B. Simulated settlement** | Node + a free Postgres | The **whole lifecycle**: sign-up, deals, payment, bond, encrypted delivery, approve, verified download, receipts | ~10 min |
| **C. Real CKB testnet** | Node + Postgres + two Fiber nodes + faucet | B plus real on-chain hold invoices | 45–90 min |

Mode **B** exists because running Fiber is the slow part: you need binaries, node
keys, faucet CKB, a channel, and a peer. In mode B the Fiber **gateway** is
swapped for an in-process one; the vault service, database, preimage encryption,
artifact storage, browser crypto, worker, and state machine are the real
implementations.

## A. UI only

```bash
npm ci
npm run dev
```

Open http://localhost:3000. Fixtures need no API. `?preview=` switches states on
the demo pages.

## B. Simulated settlement

### 1. Database

Any PostgreSQL works. The free Neon tier needs no card:
https://console.neon.tech → create a project → copy the **direct** connection string.

Or run one locally with Docker:

```bash
docker run --name holdly-db -e POSTGRES_PASSWORD=dev -e POSTGRES_DB=holdly -p 5432:5432 -d postgres:16
```

```dotenv
DATABASE_URL=postgresql://postgres:dev@localhost:5432/holdly?schema=public
```

### 2. Environment

```bash
cp .env.simulated.example .env
```

Generate the two required secrets:

```bash
node -e "console.log('PREIMAGE_ENCRYPTION_KEY=' + require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log('VAULT_OPERATOR_TOKEN=' + require('crypto').randomBytes(32).toString('hex'))"
```

### 3. Migrate and run

```bash
npm run db:migrate
npm run dev:server     # API on :3002
npm run dev            # UI on :3000 (second terminal)
```

Confirm the API reports simulated settlement:

```bash
curl -s http://localhost:3002/api/health
```

`fiberMode` must be `simulated` and `status` `ok`.

### 4. Walk the lifecycle

1. Sign up at http://localhost:3000/signup
2. Create a deal
3. On the deal page, **Prepare payment hold** — save the delivery key shown once
4. Copy the buyer link and open it in a second tab
5. **Pay from shared testnet wallet** — the invoice flips to `RECEIVED`
6. Back on the creator page, **Create bond hold**, then pay it the same way
7. Deal becomes **Funds locked**; upload a small file and paste the key
8. As the buyer, **Approve & release**, then **Download decrypted file**

Everything except the chain settlement is production code.

## C. Real CKB testnet

Follow [`testnet-runbook.md`](testnet-runbook.md) and
[`fiber.md`](fiber.md). Short version, works on macOS, Linux, and Windows:

```bash
npm run testnet:setup                    # downloads fnn + ckb-cli, writes configs and keys
npm run testnet:node -- merchant         # terminal 1
npm run testnet:node -- buyer            # terminal 2
npm run testnet:peers                    # reconnect the two nodes (safe to repeat)
```

`npm run testnet:peers` matters: a Fiber channel can report `ChannelReady` while the
peer link is gone, and then `send_payment` fails with `max outbound liquidity 0`.
The script reconnects both directions and exits `0` only when each side sees a peer.

`setup-nodes.mjs` pins Fiber **v0.10.1** and downloads the release binary for
your platform, edits the bundled testnet config, generates a key per node (in
`node-*/ckb/key`, never committed), and writes throwaway node passwords to
`scripts/fiber-spike/.env.local`. Addresses land in
`scripts/fiber-spike/addresses.json`.

Then fund both addresses from https://faucet.nervos.org/ and open a
buyer→merchant channel (`npm run testnet:public-node` can open one to a public
relay instead). Set `FIBER_MODE=fiber` (the default) and point `FIBER_RPC_URL` /
`FIBER_BUYER_RPC_URL` at the two nodes.

Windows keeps the original PowerShell helpers, which also run the nodes as
autostart background tasks (`npm run host:install`).

## What mode B deliberately does not do

- No value moves, on-chain or off. `sendPayment` marks the invoice `Received`.
- No channel, no funding, no faucet.
- Real Fiber behaviour it still enforces: the settle step rejects a preimage that
  does not hash to the invoice payment hash, so the commitment-first design is
  exercised rather than bypassed.

The UI and `/api/ready` report the mode, so a simulated run is never mistaken for
a live one.
