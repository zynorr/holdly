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
    <Card className={cn('border-dashed', className)}>
      <CardContent className="py-12 px-6 text-center flex flex-col items-center">
        <div className="h-11 w-11 rounded-[2px] bg-[#EBEBE8] border border-[#DCDCD8] flex items-center justify-center text-[#111111] mb-4">
          <FolderOpen className="h-5 w-5" aria-hidden="true" />
        </div>
        <h3 className="text-base font-semibold text-[#111111]">{title}</h3>
        <p className="text-sm text-[#535353] mt-1.5 max-w-md leading-relaxed">{description}</p>
        {action ? <div className="mt-5">{action}</div> : null}
      </CardContent>
    </Card>
  );
}
