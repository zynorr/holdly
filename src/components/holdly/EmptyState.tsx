import type { ReactNode } from 'react';
import { FolderOpen } from 'lucide-react';
import { cn } from '../../lib/utils';
import { Card, CardContent } from '../ui/card';

interface EmptyStateProps {
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ title, description, action, className }: EmptyStateProps) {
  return (
    <Card className={cn('border-dashed border-[#CBC3B7] shadow-none', className)}>
      <CardContent className="py-12 px-6 text-center flex flex-col items-center">
        <div className="h-12 w-12 rounded-2xl bg-[#FFC83D] border-[1.5px] border-[#14100E] flex items-center justify-center text-[#14100E] mb-4">
          <FolderOpen className="h-5 w-5" aria-hidden="true" />
        </div>
        <h3 className="font-display text-lg font-bold text-[#14100E]">{title}</h3>
        <p className="text-sm text-[#574E47] mt-1.5 max-w-md leading-relaxed">{description}</p>
        {action ? <div className="mt-5">{action}</div> : null}
      </CardContent>
    </Card>
  );
}
