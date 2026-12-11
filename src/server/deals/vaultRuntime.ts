import { defaultFiberGateway, preimageEncryptionConfigFromEnv } from '../fiber/holdInvoice';
import { createSimulatedFiberGateway } from '../fiber/simulatedGateway';
import { parseFiberScript } from '../fiber/client';
import { env } from '../env';
import { prismaVaultRepository } from './prismaVaultRepository';
import { createVaultService, type VaultService } from './vaultService';
import { createFileDeliveryArtifactStore, createS3DeliveryArtifactStore } from '../delivery/artifactStore';

/**
 * Builds the production-shaped vault service. The preimage key is read lazily
 * here so tests and read-only routes can import the modules without a key.
 *
 * `FIBER_MODE=simulated` swaps only the Fiber gateway. Everything else — the
 * database, preimage encryption, artifact storage, and the state machine — is
 * the production implementation.
 */
export function createRuntimeVaultService(): VaultService {
  const rusdTypeScript = env.FIBER_RUSD_TYPE_SCRIPT
    ? parseFiberScript(JSON.parse(env.FIBER_RUSD_TYPE_SCRIPT))
    : undefined;

  const gateway = env.FIBER_MODE === 'simulated' ? createSimulatedFiberGateway() : defaultFiberGateway;

  const artifactStore = env.DELIVERY_STORAGE_DRIVER === 's3'
    ? createS3DeliveryArtifactStore({
        endpoint: requiredStorageValue(env.DELIVERY_S3_ENDPOINT, 'DELIVERY_S3_ENDPOINT'),
        region: env.DELIVERY_S3_REGION,
        bucket: requiredStorageValue(env.DELIVERY_S3_BUCKET, 'DELIVERY_S3_BUCKET'),
        accessKeyId: requiredStorageValue(env.DELIVERY_S3_ACCESS_KEY_ID, 'DELIVERY_S3_ACCESS_KEY_ID'),
        secretAccessKey: requiredStorageValue(env.DELIVERY_S3_SECRET_ACCESS_KEY, 'DELIVERY_S3_SECRET_ACCESS_KEY'),
        forcePathStyle: env.DELIVERY_S3_FORCE_PATH_STYLE,
      })
    : createFileDeliveryArtifactStore(env.DELIVERY_STORAGE_DIR);

  return createVaultService({
    repo: prismaVaultRepository,
    gateway,
    // Read lazily: only the encrypt/settle paths need the key.
    get encryption() {
      return preimageEncryptionConfigFromEnv();
    },
    artifactStore,
    config: { udtTypeScript: rusdTypeScript },
  });
}

function requiredStorageValue(value: string | undefined, name: string): string {
  if (!value) throw new Error(`${name} is required when DELIVERY_STORAGE_DRIVER=s3`);
  return value;
}
