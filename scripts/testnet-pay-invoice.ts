import 'dotenv/config';
import { prisma } from '../src/server/db/client';
import { prismaVaultRepository } from '../src/server/deals/prismaVaultRepository';
import { reconcileOnce } from '../src/server/deals/reconcileWorker';
import { createRuntimeVaultService } from '../src/server/deals/vaultRuntime';
import { defaultFiberGateway } from '../src/server/fiber/holdInvoice';
import { parseFiberScript } from '../src/server/fiber/client';

const BUYER_RPC_URL = (process.env.FIBER_BUYER_RPC_URL ?? 'http://127.0.0.1:8227').replace(/\/$/, '');
const MERCHANT_RPC_URL = (process.env.FIBER_RPC_URL ?? 'http://127.0.0.1:8237').replace(/\/$/, '');
const POLL_INTERVAL_MS = 2_000;
const POLL_ATTEMPTS = 45;

function usage(): never {
  console.error('Usage: npm run testnet:pay -- --deal <PUBLIC_ID> --role payment|bond');
  process.exit(1);
}

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

async function rpc<T>(url: string, label: string, method: string, params: readonly unknown[]): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  if (!response.ok) throw new Error(`${label} ${method} failed: HTTP ${response.status}`);
  const body = (await response.json()) as { result?: T; error?: { code: number; message: string } };
  if (body.error) throw new Error(`${label} ${method} failed: ${body.error.code} ${body.error.message}`);
  if (body.result === undefined) throw new Error(`${label} ${method} returned no result`);
  return body.result;
}

function buyerRpc<T>(method: string, params: readonly unknown[]): Promise<T> {
  return rpc<T>(BUYER_RPC_URL, 'buyer', method, params);
}

function merchantRpc<T>(method: string, params: readonly unknown[]): Promise<T> {
  return rpc<T>(MERCHANT_RPC_URL, 'merchant', method, params);
}

async function main(): Promise<void> {
  const publicId = arg('deal');
  const roleArg = (arg('role') ?? 'payment').toLowerCase();
  if (!publicId || (roleArg !== 'payment' && roleArg !== 'bond')) usage();
  const role = roleArg.toUpperCase() as 'PAYMENT' | 'BOND';

  const deal = await prisma.deal.findUnique({
    where: { publicId },
    include: { fiberInvoices: true },
  });
  if (!deal) throw new Error(`No deal found for ${publicId}`);

  const invoice = deal.fiberInvoices.find((candidate) => candidate.role === role);
  if (!invoice) {
    throw new Error(
      `${role} invoice is not issued yet. Payment requires the creator to prepare the hold; bond requires the payment to be reconciled first.`,
    );
  }
  if (!invoice.invoiceString) throw new Error(`${role} invoice has no invoice string`);
  if (invoice.state !== 'OPEN') {
    throw new Error(`${role} invoice is ${invoice.state}; only OPEN invoices can be paid`);
  }

  console.log(`Paying ${role} invoice for ${publicId} from ${BUYER_RPC_URL}…`);
  const current = await merchantRpc<{ status: string }>('get_invoice', [
    { payment_hash: invoice.paymentHash },
  ]);
  if (current.status !== 'Received' && current.status !== 'Paid') {
    const payment = await buyerRpc<{ status: string; payment_hash: string }>('send_payment', [
      { invoice: invoice.invoiceString },
    ]);
    console.log(`send_payment: ${payment.status} ${payment.payment_hash}`);
  } else {
    console.log(`Invoice already ${current.status}; skipping send_payment.`);
  }

  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
    const observed = await merchantRpc<{ status: string }>('get_invoice', [
      { payment_hash: invoice.paymentHash },
    ]);
    if (observed.status === 'Received' || observed.status === 'Paid') {
      console.log(`${role} invoice is ${observed.status}.`);
      break;
    }
    if (observed.status === 'Cancelled' || observed.status === 'Expired') {
      throw new Error(`${role} invoice became ${observed.status}`);
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }

  const rusdTypeScript = process.env.FIBER_RUSD_TYPE_SCRIPT
    ? parseFiberScript(JSON.parse(process.env.FIBER_RUSD_TYPE_SCRIPT))
    : undefined;
  const outcomes = await reconcileOnce({
    repo: prismaVaultRepository,
    service: createRuntimeVaultService(),
    fiberGateway: defaultFiberGateway,
    rusdTypeScript,
    limit: 50,
  });
  for (const outcome of outcomes.filter((candidate) => candidate.publicId === publicId)) {
    console.log(`reconcile: ${outcome.decision.action} executed=${outcome.executed}${outcome.note ? ` (${outcome.note})` : ''}`);
  }
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
