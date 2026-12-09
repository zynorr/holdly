import 'dotenv/config';
import { collectReadiness, type ReadinessCheck } from '../src/server/readiness';

function print(check: ReadinessCheck): void {
  const marker = check.status === 'pass' ? 'PASS' : check.status === 'warn' ? 'WARN' : 'FAIL';
  console.log(`${marker.padEnd(4)} ${check.id.padEnd(18)} ${check.detail}`);
}

async function main(): Promise<void> {
  const report = await collectReadiness();
  console.log(`Holdly testnet readiness (${report.environment})`);
  for (const check of report.checks) print(check);
  console.log(`\n${report.status.toUpperCase()}`);
  process.exitCode = report.status === 'ready' ? 0 : 1;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
