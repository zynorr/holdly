import process from 'node:process';
import { createCipheriv, createHash, randomBytes } from 'node:crypto';
import { config as loadEnv } from 'dotenv';

loadEnv({ path: '.holdly-live-demo.env' });
loadEnv();

const API_URL = (process.env.HOLDLY_API_URL ?? 'http://127.0.0.1:3002').replace(/\/$/, '');
const BUYER_RPC_URL = process.env.FIBER_BUYER_RPC_URL ?? 'http://127.0.0.1:8227';
const PUBLIC_ID = process.env.HOLDLY_DEMO_PUBLIC_ID ?? '';
const POLL_INTERVAL_MS = Number(process.env.HOLDLY_DEMO_POLL_MS ?? 2_000);
const POLL_TIMEOUT_MS = Number(process.env.HOLDLY_DEMO_TIMEOUT_MS ?? 120_000);
const DELIVERY_KEY_HEX = process.env.HOLDLY_DELIVERY_KEY_HEX ?? '';
const OPERATOR_TOKEN = process.env.VAULT_OPERATOR_TOKEN ?? '';
const CREATOR_API_TOKEN = process.env.CREATOR_API_TOKEN ?? '';
const DELIVERY_TEXT = process.env.HOLDLY_DEMO_DELIVERY_TEXT ?? 'Holdly live encrypted delivery test artifact';
const EXPECTED_CKB_PAYMENT_SHANNONS = '105000000';
const EXPECTED_CKB_BOND_SHANNONS = '15000000';
const dryRun = process.argv.includes('--dry-run');

function fail(message) {
  throw new Error(message);
}

function assertConfig() {
  if (!Number.isSafeInteger(POLL_INTERVAL_MS) || POLL_INTERVAL_MS < 250) {
    fail('HOLDLY_DEMO_POLL_MS must be an integer >= 250');
  }
  if (!Number.isSafeInteger(POLL_TIMEOUT_MS) || POLL_TIMEOUT_MS < POLL_INTERVAL_MS) {
    fail('HOLDLY_DEMO_TIMEOUT_MS must be an integer >= HOLDLY_DEMO_POLL_MS');
  }
  if (!dryRun && !/^0x[0-9a-fA-F]{64}$/.test(DELIVERY_KEY_HEX)) {
    fail(
      'HOLDLY_DELIVERY_KEY_HEX is required for a live run and must be a 32-byte 0x-prefixed hex value',
    );
  }
  if (!dryRun && OPERATOR_TOKEN.trim().length === 0) {
    fail('VAULT_OPERATOR_TOKEN is required for the live release step');
  }
  if (!dryRun && CREATOR_API_TOKEN.trim().length === 0) {
    fail('CREATOR_API_TOKEN is required for the encrypted delivery step');
  }
  if (!dryRun && !process.env.HOLDLY_DEMO_PUBLIC_ID) {
    fail('HOLDLY_DEMO_PUBLIC_ID is required for a live run; choose a fresh CKB deal explicitly');
  }
}

async function rpc(url, method, params) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), method, params }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) fail(`${url} ${method}: HTTP ${response.status}`);
  const body = await response.json();
  if (body.error) fail(`${url} ${method}: ${body.error.code}: ${body.error.message}`);
  return body.result;
}

async function api(path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: { 'content-type': 'application/json', ...(options.headers ?? {}) },
    signal: AbortSignal.timeout(10_000),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = body?.error?.message ?? `HTTP ${response.status}`;
    fail(`${options.method ?? 'GET'} ${path}: ${detail}`);
  }
  return body;
}

function sha256Hex(hexKey) {
  return `0x${createHash('sha256').update(Buffer.from(hexKey.slice(2), 'hex')).digest('hex')}`;
}

function hashBytes(value) {
  return `0x${createHash('sha256').update(value).digest('hex')}`;
}

function createDeliveryManifest(paymentHash) {
  const key = Buffer.from(DELIVERY_KEY_HEX.slice(2), 'hex');
  const plaintext = Buffer.from(DELIVERY_TEXT, 'utf8');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final(), cipher.getAuthTag()]);
  return {
    version: 1,
    cipher: 'AES-256-GCM',
    iv: `0x${iv.toString('hex')}`,
    ciphertextHash: hashBytes(ciphertext),
    plaintextHash: hashBytes(plaintext),
    keyCommitment: paymentHash,
    fileName: 'holdly-live-test.txt',
    mimeType: 'text/plain',
    sizeBytes: plaintext.length,
    ciphertextBytes: ciphertext.length,
  };
}

async function waitForVault(predicate, label) {
  const started = Date.now();
  while (Date.now() - started <= POLL_TIMEOUT_MS) {
    const body = await api(`/api/deals/${encodeURIComponent(PUBLIC_ID)}/vault`);
    const vault = body.vault;
    console.log(`${label}: ${vault.status}; payment=${vault.paymentInvoice?.state ?? 'none'}; bond=${vault.bondInvoice?.state ?? 'none'}`);
    if (predicate(vault)) return vault;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
  fail(`${label} timed out after ${POLL_TIMEOUT_MS} ms; inspect the API and reconcile worker logs`);
}

async function checkNodes() {
  const [buyer, merchant] = await Promise.all([
    rpc(BUYER_RPC_URL, 'node_info', []),
    rpc(process.env.FIBER_RPC_URL ?? 'http://127.0.0.1:8237', 'node_info', []),
  ]);
  console.log(`buyer Fiber ${buyer.version} ${buyer.pubkey}`);
  console.log(`merchant Fiber ${merchant.version} ${merchant.pubkey}`);
}

async function main() {
  assertConfig();
  await checkNodes();

  if (dryRun) {
    console.log('Dry run complete: both Fiber RPC endpoints are reachable.');
    console.log(`Live deal: ${PUBLIC_ID}; API: ${API_URL}; buyer RPC: ${BUYER_RPC_URL}`);
    return;
  }

  console.log(`Starting CKB testnet demo for ${PUBLIC_ID}`);
  console.log('Prerequisite: run the API and reconcile worker with the same database.');

  const commitment = sha256Hex(DELIVERY_KEY_HEX);
  const existing = (await api(`/api/deals/${encodeURIComponent(PUBLIC_ID)}/vault`)).vault;
  if (existing.paymentInvoice && existing.paymentInvoice.paymentHash.toLowerCase() !== commitment.toLowerCase()) {
    fail('the seeded deal already has a different payment commitment; use its original delivery key or reset the demo deal');
  }
  if (['REFUNDED', 'EXPIRED'].includes(existing.status)) {
    fail(`deal ${PUBLIC_ID} is terminal (${existing.status}); choose a fresh seeded deal`);
  }
  if (existing.status === 'RELEASED') {
    console.log('Deal is already RELEASED; no duplicate payment or release will be attempted.');
    return;
  }

  if (existing.status === 'DELIVERED') {
    const released = await api(`/api/deals/${PUBLIC_ID}/vault/release`, {
      method: 'POST',
      headers: { 'x-holdly-operator-token': OPERATOR_TOKEN },
      body: JSON.stringify({}),
    });
    if (released.vault.status !== 'RELEASED') fail('delivered deal could not be released');
    const revealed = await api(`/api/deals/${PUBLIC_ID}/vault/delivery-key`);
    if (sha256Hex(revealed.deliveryKey) !== commitment) {
      fail('revealed delivery key does not match the original payment commitment');
    }
    console.log('Resumed delivered deal: RELEASED; delivery key verified.');
    return;
  }

  const paymentVault = existing.paymentInvoice
    ? { vault: existing }
    : await api(`/api/deals/${encodeURIComponent(PUBLIC_ID)}/vault/payment-hold`, {
        method: 'POST',
        body: JSON.stringify({ deliveryKeyCommitment: commitment }),
      });
  const issuedPayment = paymentVault.vault.paymentInvoice;
  if (issuedPayment?.settlementAsset !== 'CKB' || issuedPayment.amountBaseUnits !== EXPECTED_CKB_PAYMENT_SHANNONS) {
    fail(
      `expected CKB payment hold of ${EXPECTED_CKB_PAYMENT_SHANNONS} shannons, got ${issuedPayment?.settlementAsset ?? 'none'} ${issuedPayment?.amountBaseUnits ?? 'none'}`,
    );
  }
  const paymentInvoice = issuedPayment?.invoiceString;
  if (!paymentInvoice) fail('payment hold response did not include an invoice');
  if (issuedPayment.state === 'OPEN') {
    console.log('Payment hold is open; sending payment from the buyer node.');
    const payment = await rpc(BUYER_RPC_URL, 'send_payment', [{ invoice: paymentInvoice }]);
    console.log(`Buyer payment ${payment.payment_hash} is ${payment.status}`);
  } else {
    console.log(`Payment hold already ${issuedPayment.state}; no duplicate payment sent.`);
  }

  await waitForVault((vault) => vault.status === 'AWAITING_BOND' || vault.status === 'FUNDS_LOCKED', 'payment reconciliation');
  const afterPayment = (await api(`/api/deals/${encodeURIComponent(PUBLIC_ID)}/vault`)).vault;
  if (afterPayment.bondInvoice && (afterPayment.bondInvoice.settlementAsset !== 'CKB' || afterPayment.bondInvoice.amountBaseUnits !== EXPECTED_CKB_BOND_SHANNONS)) {
    fail(
      `expected CKB bond hold of ${EXPECTED_CKB_BOND_SHANNONS} shannons, got ${afterPayment.bondInvoice.settlementAsset} ${afterPayment.bondInvoice.amountBaseUnits}`,
    );
  }
  const bondInvoice = afterPayment.bondInvoice?.invoiceString;
  if (!bondInvoice) fail('bond invoice was not issued; verify the reconcile worker has Fiber refresh enabled');

  if (afterPayment.bondInvoice.state === 'OPEN') {
    console.log('Bond hold is open; sending the bond payment from the buyer node as a testnet convenience harness.');
    const bondPayment = await rpc(BUYER_RPC_URL, 'send_payment', [{ invoice: bondInvoice }]);
    console.log(`Bond payment ${bondPayment.payment_hash} is ${bondPayment.status}`);
  } else {
    console.log(`Bond hold already ${afterPayment.bondInvoice.state}; no duplicate payment sent.`);
  }
  const locked = await waitForVault((vault) => vault.status === 'FUNDS_LOCKED', 'bond reconciliation');

  console.log('Both holds are locked; submitting encrypted delivery.');
  const delivered = await api(`/api/deals/${PUBLIC_ID}/vault/delivery`, {
    method: 'POST',
    headers: { authorization: `Bearer ${CREATOR_API_TOKEN}` },
    body: JSON.stringify({
      deliveryKey: DELIVERY_KEY_HEX,
      manifest: createDeliveryManifest(locked.paymentInvoice.paymentHash),
      note: 'Live CKB encrypted delivery verification',
    }),
  });
  console.log(`Delivery submission moved the deal to ${delivered.vault.status}.`);

  const released = await api(`/api/deals/${PUBLIC_ID}/vault/release`, {
    method: 'POST',
    headers: { 'x-holdly-operator-token': OPERATOR_TOKEN },
    body: JSON.stringify({}),
  });
  if (
    released.vault.status !== 'RELEASED' ||
    released.vault.paymentInvoice?.state !== 'PAID' ||
    released.vault.bondInvoice?.state !== 'CANCELLED'
  ) {
    fail('release response did not reach RELEASED with a Paid payment and Cancelled bond');
  }
  const revealed = await api(`/api/deals/${PUBLIC_ID}/vault/delivery-key`);
  if (sha256Hex(revealed.deliveryKey) !== commitment) {
    fail('revealed delivery key does not match the original payment commitment');
  }
  console.log('Live CKB happy path complete: RELEASED; payment=PAID; bond=CANCELLED; delivery key verified.');
}

main().catch((error) => {
  console.error(`Live demo failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});