import * as React from 'react';
import { cn } from '../../lib/utils';
import { Button, type ButtonProps } from '../ui/button';

interface DemoActionButtonProps extends ButtonProps {
  demoHint?: string;
  wrapperClassName?: string;
}

export function DemoActionButton({
  demoHint = 'Preview only — no backend call',
  wrapperClassName,
  className,
  children,
  ...props
}: DemoActionButtonProps) {
  return (
    <div className={cn('inline-flex flex-col items-start gap-1.5', wrapperClassName)}>
      <Button className={className} {...props}>
        {children}
      </Button>
      <span className="text-xs font-mono-tabular text-[#574E47] leading-normal">{demoHint}</span>
    </div>
  );
}
