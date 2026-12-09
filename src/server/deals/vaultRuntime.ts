import { defaultFiberGateway, preimageEncryptionConfigFromEnv } from '../fiber/holdInvoice';
import { prismaVaultRepository } from './prismaVaultRepository';
import { createVaultService, type VaultService } from './vaultService';

/**
 * Builds the production-shaped vault service. The preimage key is read lazily
 * here so tests and read-only routes can import the modules without a key.
 */
export function createRuntimeVaultService(): VaultService {
  return createVaultService({
    repo: prismaVaultRepository,
    gateway: defaultFiberGateway,
    // Read lazily: only the encrypt/settle paths need the key.
    get encryption() {
      return preimageEncryptionConfigFromEnv();
    },
  });
}
