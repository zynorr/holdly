import { CheckCircle2, Download, FileLock2, Loader2, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { buttonClasses } from '../ui/button';
import type { BrowserDeliveryManifest } from '../../lib/encryptedDelivery';
import { decryptFileForDelivery } from '../../lib/encryptedDelivery';
import { getDeliveryArtifact, getDeliveryKey } from '../../lib/api';

interface BuyerDeliveryCardProps {
  publicId: string;
  manifest: BrowserDeliveryManifest;
  paymentHash: string;
}

export function BuyerDeliveryCard({ publicId, manifest, paymentHash }: BuyerDeliveryCardProps) {
  const [status, setStatus] = useState<'idle' | 'working' | 'success' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);

  const download = async () => {
    setStatus('working');
    setError(null);
    try {
      const [ciphertext, deliveryKey] = await Promise.all([
        getDeliveryArtifact(publicId),
        getDeliveryKey(publicId),
      ]);
      const plaintext = await decryptFileForDelivery(ciphertext, deliveryKey, manifest, paymentHash);
      const url = URL.createObjectURL(new Blob([plaintext.bytes], { type: plaintext.mimeType }));
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = plaintext.fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
      setStatus('success');
    } catch (cause) {
      setStatus('error');
      setError(cause instanceof Error ? cause.message : 'The encrypted delivery could not be verified.');
    }
  };

  return (
    <div className="rounded-xl border border-[#146C43]/30 bg-[#F4FBF7] p-4 space-y-3">
      <div className="flex items-start gap-3">
        <FileLock2 className="h-5 w-5 text-[#146C43] mt-0.5 shrink-0" aria-hidden="true" />
        <div className="min-w-0">
          <p className="font-semibold text-[#14100E]">Encrypted delivery ready</p>
          <p className="text-xs text-[#574E47] mt-1 leading-relaxed">
            Holdly downloads the ciphertext, releases the key after settlement, and decrypts locally in
            your browser. The server never receives the plaintext.
          </p>
        </div>
      </div>
      <div className="flex items-start gap-2 rounded-lg border border-[#146C43]/20 bg-white px-3 py-2 text-xs text-[#146C43]">
        <ShieldCheck className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
        <span>SHA-256 commitment, ciphertext hash, AES-GCM authentication, plaintext hash, and size are verified before download.</span>
      </div>
      <button
        type="button"
        className={buttonClasses('primary', 'md')}
        onClick={download}
        disabled={status === 'working'}
      >
        {status === 'working' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Download className="h-4 w-4" aria-hidden="true" />}
        {status === 'working' ? 'Verifying & decrypting…' : 'Download decrypted file'}
      </button>
      {status === 'success' ? (
        <p className="flex items-center gap-1.5 text-xs text-[#146C43]" role="status">
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          Verified and downloaded locally.
        </p>
      ) : null}
      {error ? <p className="text-xs text-[#B42318]" role="alert">{error}</p> : null}
    </div>
  );
}