import 'dotenv/config';
import { hashPassword } from '../src/server/auth/password';
import { prisma } from '../src/server/db/client';

async function main(): Promise<void> {
  const [email, password] = process.argv.slice(2);
  if (!email || !password) {
    throw new Error('Usage: npm run creator:password -- <email> <password>');
  }
  if (password.length < 8) {
    throw new Error('Password must be at least 8 characters.');
  }

  const user = await prisma.user.update({
    where: { email },
    data: { passwordHash: await hashPassword(password) },
    select: { id: true, email: true, role: true },
  });
  await prisma.session.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } });
  console.log(`Updated password for ${user.email} (${user.role}); existing sessions revoked.`);
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
