import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { createSimulatedFiberGateway } from './simulatedGateway';
import { sha256PaymentHash } from './preimage';

const preimage = Buffer.from('ab'.repeat(32), 'hex');
const paymentHash = sha256PaymentHash(preimage);

async function openInvoice(gateway: ReturnType<typeof createSimulatedFiberGateway>) {
  await gateway.newInvoice({
    amount: 1_000n,
    currency: 'Fibt',
    paymentHash,
    hashAlgorithm: 'sha256',
    expirySeconds: 600,
    finalExpiryDeltaMs: 3_600_000n,
  });
}

describe('simulated Fiber gateway', () => {
  it('opens an invoice and reports it as Open', async () => {
    const gateway = createSimulatedFiberGateway();
    await openInvoice(gateway);

    const invoice = await gateway.getInvoice(paymentHash);
    expect(invoice.status).toBe('Open');
    expect(invoice.invoice_address).toBe(`sim:${paymentHash.toLowerCase()}`);
  });

  it('marks an invoice Received when a payer sends the payment', async () => {
    const gateway = createSimulatedFiberGateway();
    await openInvoice(gateway);

    const payment = await gateway.sendPayment!({ invoice: `sim:${paymentHash}` });
    expect(payment.status).toBe('Success');

    const invoice = await gateway.getInvoice(paymentHash);
    expect(invoice.status).toBe('Received');
  });

  it('settles with the matching preimage and rejects a wrong one', async () => {
    const gateway = createSimulatedFiberGateway();
    await openInvoice(gateway);

    await expect(
      gateway.settleInvoice(paymentHash, `0x${'cd'.repeat(32)}`),
    ).rejects.toThrow(/preimage does not match/i);

    await gateway.settleInvoice(paymentHash, `0x${preimage.toString('hex')}`);
    const invoice = await gateway.getInvoice(paymentHash);
    expect(invoice.status).toBe('Paid');
  });

  it('cancels an unpaid invoice and refuses to cancel a paid one', async () => {
    const gateway = createSimulatedFiberGateway();
    await openInvoice(gateway);

    const cancelled = await gateway.cancelInvoice(paymentHash);
    expect(cancelled.status).toBe('Cancelled');

    const paid = createSimulatedFiberGateway();
    await openInvoice(paid);
    await paid.settleInvoice(paymentHash, `0x${preimage.toString('hex')}`);
    await expect(paid.cancelInvoice(paymentHash)).rejects.toThrow(/cannot cancel a paid invoice/i);
  });

  it('expires an open invoice once its window elapses', async () => {
    let current = new Date('2026-01-01T00:00:00.000Z');
    const gateway = createSimulatedFiberGateway({ now: () => current });
    await openInvoice(gateway);

    current = new Date('2026-01-01T00:20:00.000Z');
    const invoice = await gateway.getInvoice(paymentHash);
    expect(invoice.status).toBe('Expired');
  });

  it('fails a payment for an unknown invoice instead of pretending it worked', async () => {
    const gateway = createSimulatedFiberGateway();
    const payment = await gateway.sendPayment!({ invoice: 'sim:0xdeadbeef' });
    expect(payment.status).toBe('Failed');
    expect(payment.failed_error).toMatch(/no simulated invoice/i);
  });

  it('reports a ready CKB channel so the worker sees liquidity', async () => {
    const gateway = createSimulatedFiberGateway();
    const channels = await gateway.listChannels();
    expect(channels).toHaveLength(1);
    expect(channels[0]?.funding_udt_type_script ?? null).toBeNull();
  });

  it('keeps the payment hash stable for a known preimage', () => {
    const digest = createHash('sha256').update(preimage).digest('hex');
    expect(`0x${digest}`).toBe(paymentHash);
  });
});
