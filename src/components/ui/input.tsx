import * as React from 'react';
import { cn } from '../../lib/utils';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => {
    return (
      <input
        ref={ref}
        className={cn(
          'w-full h-11 px-4 rounded-xl bg-white border-[1.5px] border-[#CBC3B7] text-sm text-[#14100E] placeholder:text-[#6E645C] transition-colors focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[#14100E] focus-visible:border-[#14100E] disabled:bg-[#EFECE6] disabled:text-[#574E47] disabled:cursor-not-allowed',
          className,
        )}
        {...props}
      />
    );
  },
);
Input.displayName = 'Input';

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => {
  return (
    <textarea
      ref={ref}
      className={cn(
        'w-full min-h-[96px] p-4 rounded-xl bg-white border-[1.5px] border-[#CBC3B7] text-sm text-[#14100E] placeholder:text-[#6E645C] transition-colors focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[#14100E] focus-visible:border-[#14100E] disabled:bg-[#EFECE6] disabled:text-[#574E47]',
        className,
      )}
      {...props}
    />
  );
});
Textarea.displayName = 'Textarea';
