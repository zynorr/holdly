import { hashPassword } from '../src/server/auth/password';
import { prisma } from '../src/server/db/client';

const DEMO_CREATOR_EMAIL = 'demo-creator@holdly.test';
// Testnet-only convenience credential. Set DEMO_CREATOR_PASSWORD to override it.
const DEMO_CREATOR_PASSWORD = process.env.DEMO_CREATOR_PASSWORD || 'holdly-demo-password';
const DEMO_DEAL_PUBLIC_ID = 'CKB1DOLLAR01';
const DEMO_AMOUNT_MINOR = 100n;
const DEMO_BOND_BPS = 1_500;
const DEMO_BOND_AMOUNT_MINOR = 15n;
const DEMO_DEADLINE_DAYS = 5;

function deadlineFromNow(): Date {
  return new Date(Date.now() + DEMO_DEADLINE_DAYS * 24 * 60 * 60 * 1_000);
}

async function main(): Promise<void> {
  const passwordHash = await hashPassword(DEMO_CREATOR_PASSWORD);
  const creator = await prisma.user.upsert({
    where: { email: DEMO_CREATOR_EMAIL },
    create: {
      email: DEMO_CREATOR_EMAIL,
      passwordHash,
      role: 'CREATOR',
      displayName: 'Holdly CKB Demo Creator',
    },
    update: {
      passwordHash,
      role: 'CREATOR',
      displayName: 'Holdly CKB Demo Creator',
    },
  });

  await prisma.creatorProfile.upsert({
    where: { userId: creator.id },
    create: {
      userId: creator.id,
      country: 'KE',
      bio: 'Holdly CKB testnet demonstration creator.',
      payoutMethod: 'M_PESA_MOCK',
    },
    update: {
      country: 'KE',
      bio: 'Holdly CKB testnet demonstration creator.',
      payoutMethod: 'M_PESA_MOCK',
    },
  });

  const deal = await prisma.deal.upsert({
    where: { publicId: DEMO_DEAL_PUBLIC_ID },
    create: {
      publicId: DEMO_DEAL_PUBLIC_ID,
      creatorId: creator.id,
      title: 'CKB testnet delivery demo',
      description:
        'A small CKB-only Fiber testnet deal used to validate the buyer payment hold, 15% creator bond, encrypted delivery, settlement, and bond return.',
      amountMinor: DEMO_AMOUNT_MINOR,
      // The persisted amount is expressed in USD cents for the existing domain
      // model; Fiber settlement for this demo is CKB (Fibt), not RUSD/UDT.
      currency: 'USD',
      settlementAsset: 'CKB',
      buyerEmail: 'demo-buyer@holdly.test',
      buyerName: 'Holdly CKB Demo Buyer',
      deadlineAt: deadlineFromNow(),
      reviewWindowHours: 48,
      status: 'AWAITING_PAYMENT',
      bondBps: DEMO_BOND_BPS,
      bondAmountMinor: DEMO_BOND_AMOUNT_MINOR,
      bondStatus: 'NONE',
      deliveryKeyStatus: 'PENDING',
      termsVersion: 'ckb-testnet-v1',
    },
    update: {
      creatorId: creator.id,
      title: 'CKB testnet delivery demo',
      description:
        'A small CKB-only Fiber testnet deal used to validate the buyer payment hold, 15% creator bond, encrypted delivery, settlement, and bond return.',
      amountMinor: DEMO_AMOUNT_MINOR,
      currency: 'USD',
      settlementAsset: 'CKB',
      buyerEmail: 'demo-buyer@holdly.test',
      buyerName: 'Holdly CKB Demo Buyer',
      deadlineAt: deadlineFromNow(),
      reviewWindowHours: 48,
      status: 'AWAITING_PAYMENT',
      bondBps: DEMO_BOND_BPS,
      bondAmountMinor: DEMO_BOND_AMOUNT_MINOR,
      bondStatus: 'NONE',
      bondFundingDeadlineAt: null,
      deliveryKeyStatus: 'PENDING',
      termsVersion: 'ckb-testnet-v1',
    },
  });

  await prisma.dealEvent.deleteMany({
    where: { dealId: deal.id, type: 'SEEDED_CKB_DEMO' },
  });
  await prisma.dealEvent.create({
    data: {
      dealId: deal.id,
      type: 'SEEDED_CKB_DEMO',
      actor: 'seed',
      data: {
        settlementAsset: 'CKB',
        fiberCurrency: 'Fibt',
        amountUsdCents: DEMO_AMOUNT_MINOR.toString(),
        bondBps: DEMO_BOND_BPS,
        bondAmountUsdCents: DEMO_BOND_AMOUNT_MINOR.toString(),
        note: 'No Fiber invoices are fabricated by the seed; live holds are created by the vault route.',
      },
    },
  });

  console.log(`Seeded creator ${creator.email}`);
  console.log(`Demo creator password: ${DEMO_CREATOR_PASSWORD}`);
  console.log(`Seeded CKB demo deal ${deal.publicId}`);
  console.log('Amount: $1.00 display value; settlement asset: CKB testnet (Fibt)');
  console.log('Bond: 15% ($0.15 display value), awaiting separate funding');
}

try {
  await main();
} finally {
  await prisma.$disconnect();
}