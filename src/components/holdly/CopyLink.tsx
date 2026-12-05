import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { cn } from '../../lib/utils';
import { Button } from '../ui/button';

interface CopyLinkProps {
  url: string;
  label?: string;
  hint?: string;
  className?: string;
}

export function CopyLink({ url, label = 'Shareable client deal link', hint, className }: CopyLinkProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className={cn('space-y-2', className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#535353]">{label}</span>
        {hint ? <span className="text-xs text-[#737373]">{hint}</span> : null}
      </div>
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-2 rounded-[2px] bg-[#F5F5F5] border border-[#DCDCD8]">
        <code className="flex-1 px-2 py-1 text-xs font-mono-tabular text-[#111111] truncate select-all">
          {url}
        </code>
        <Button type="button" variant="outline" size="sm" onClick={handleCopy}>
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Copy link</span>
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
