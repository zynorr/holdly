import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PrismaClient } from '@prisma/client';
import { generatePublicId } from '../src/server/deals/dealsService';

const prisma = new PrismaClient();
const creatorEmail = 'demo-creator@holdly.test';

async function main(): Promise<void> {
  const creator = await prisma.user.findUnique({ where: { email: creatorEmail } });
  if (!creator) {
    throw new Error(`Missing seeded creator ${creatorEmail}; run npm run db:seed first`);
  }

  let publicId = '';
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate = `CKB${generatePublicId()}`.slice(0, 12);
    const existing = await prisma.deal.findUnique({ where: { publicId: candidate }, select: { id: true } });
    if (!existing) {
      publicId = candidate;
      break;
    }
  }
  if (!publicId) {
    throw new Error('Could not allocate a unique CKB demo public ID');
  }

  const deadlineAt = new Date(Date.now() + 5 * 24 * 60 * 60 * 1_000);
  const deal = await prisma.deal.create({
    data: {
      publicId,
      creatorId: creator.id,
      title: 'CKB testnet happy-path demo',
      description: 'Fresh CKB-only Fiber testnet deal for the encrypted delivery and release path.',
      amountMinor: 100n,
      currency: 'USD',
      settlementAsset: 'CKB',
      buyerEmail: `demo-buyer-${publicId.toLowerCase()}@holdly.test`,
      buyerName: 'Holdly CKB Happy Path Buyer',
      deadlineAt,
      reviewWindowHours: 48,
      status: 'AWAITING_PAYMENT',
      bondBps: 1_500,
      bondAmountMinor: 15n,
      bondStatus: 'NONE',
      deliveryKeyStatus: 'PENDING',
      termsVersion: 'ckb-testnet-live-v1',
    },
  });

  await prisma.dealEvent.create({
    data: {
      dealId: deal.id,
      type: 'SEEDED_CKB_HAPPY_PATH',
      actor: 'demo:prepare',
      data: {
        settlementAsset: 'CKB',
        note: 'Fresh live CKB happy-path test deal.',
      },
    },
  });

  const deliveryKeyHex = `0x${randomBytes(32).toString('hex')}`;
  const envPath = resolve('.holdly-live-demo.env');
  writeFileSync(
    envPath,
    `HOLDLY_DEMO_PUBLIC_ID=${publicId}\nHOLDLY_DELIVERY_KEY_HEX=${deliveryKeyHex}\n`,
    { encoding: 'utf8', mode: 0o600 },
  );

  console.log(publicId);
  console.log(`Saved live-demo credentials to ${envPath} (delivery key not printed).`);
}

try {
  await main();
} finally {
  await prisma.$disconnect();
}