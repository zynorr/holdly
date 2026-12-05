import * as React from 'react';
import { cn } from '../../lib/utils';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => {
    return (
      <input
        ref={ref}
        className={cn(
          'w-full h-11 px-3.5 rounded-[2px] bg-white border border-[#DCDCD8] text-sm text-[#111111] placeholder:text-[#6E6E6A] transition-colors focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[#111111] focus-visible:border-[#111111] disabled:bg-[#EBEBE8] disabled:text-[#535353] disabled:cursor-not-allowed',
          className,
        )}
        {...props}
      />
    );
  },
);
Input.displayName = 'Input';

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => {
    return (
      <textarea
        ref={ref}
        className={cn(
          'w-full min-h-[96px] p-3.5 rounded-[2px] bg-white border border-[#DCDCD8] text-sm text-[#111111] placeholder:text-[#6E6E6A] transition-colors focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[#111111] focus-visible:border-[#111111] disabled:bg-[#EBEBE8] disabled:text-[#535353]',
          className,
        )}
        {...props}
      />
    );
  },
);
Textarea.displayName = 'Textarea';
