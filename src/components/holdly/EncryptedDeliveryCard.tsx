import { CheckCircle2, FileLock2, KeyRound, Lock } from 'lucide-react';
import type { DealDelivery, DeliveryKeyState } from '../../features/deals/types';
import { cn } from '../../lib/utils';

interface EncryptedDeliveryCardProps {
  delivery: DealDelivery;
  deliveryKeyCommitment: string | null;
  deliveryKeyState: DeliveryKeyState;
  className?: string;
}

function formatBytes(bytes: number): string {
  if (bytes >= 1_000_000_000) return `${(bytes / 1_000_000_000).toFixed(2)} GB`;
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  if (bytes >= 1_000) return `${(bytes / 1_000).toFixed(1)} kB`;
  return `${bytes} B`;
}

function shortHash(hash: string): string {
  return `${hash.slice(0, 14)}…${hash.slice(-10)}`;
}

export function EncryptedDeliveryCard({
  delivery,
  deliveryKeyCommitment,
  deliveryKeyState,
  className,
}: EncryptedDeliveryCardProps) {
  const revealed = deliveryKeyState === 'REVEALED';

  return (
    <div
      className={cn(
        'rounded-[2px] border border-[#DCDCD8] bg-[#F5F5F5] p-4 space-y-3',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <FileLock2 className="h-4 w-4 text-[#6D28D9] mt-0.5 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#111111] truncate">{delivery.fileName}</p>
            <p className="text-xs text-[#535353]">
              {delivery.mimeType} · {formatBytes(delivery.sizeBytes)} · AES-256-GCM
            </p>
          </div>
        </div>
        <span className="text-xs font-mono-tabular text-[#535353] shrink-0">ENCRYPTED</span>
      </div>

      <dl className="grid grid-cols-1 gap-1.5 text-xs font-mono-tabular">
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-[#737373] shrink-0">ciphertext</dt>
          <dd className="text-[#535353] truncate" title={delivery.ciphertextHash}>
            {shortHash(delivery.ciphertextHash)}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-[#737373] shrink-0">plaintext</dt>
          <dd className="text-[#535353] truncate" title={delivery.plaintextHash}>
            {shortHash(delivery.plaintextHash)}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-[#737373] shrink-0">key commitment</dt>
          <dd className="text-[#535353] truncate" title={deliveryKeyCommitment ?? undefined}>
            {deliveryKeyCommitment ? shortHash(deliveryKeyCommitment) : 'not set'}
          </dd>
        </div>
      </dl>

      <p className="text-xs text-[#535353] leading-relaxed">{delivery.note}</p>

      {revealed ? (
        <div className="space-y-3">
          <div className="rounded-[2px] border border-[#059669]/35 bg-[#ECFDF5] px-3 py-2 text-xs text-[#047857] flex items-start gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              The delivery key has been released. It hashes to{' '}
              <span className="font-mono-tabular">SHA-256(K) = payment_hash</span>, so the client
              can decrypt and verify the plaintext hash.
            </span>
          </div>
          <div className="rounded-[2px] border border-[#DCDCD8] bg-white px-3 py-2 text-xs text-[#535353] flex items-start gap-2">
            <KeyRound className="h-4 w-4 shrink-0 mt-0.5 text-[#047857]" aria-hidden="true" />
            <span>
              The delivery key is released and verified against the commitment. The buyer page
              downloads the ciphertext, verifies its hash, and decrypts it locally with WebCrypto.
            </span>
          </div>
        </div>
      ) : (
        <div className="rounded-[2px] border border-[#DCDCD8] bg-white px-3 py-2 text-xs text-[#535353] flex items-start gap-2">
          <Lock className="h-4 w-4 shrink-0 mt-0.5 text-[#92400E]" aria-hidden="true" />
          <span>
            The decryption key is withheld until the payment settles. The creator has committed to
            it through the invoice, so the client can check it before decrypting.
          </span>
        </div>
      )}
    </div>
  );
}
