import * as React from 'react';
import { cn } from '../../lib/utils';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => {
    return (
      <input
        ref={ref}
        className={cn(
          'w-full h-11 px-4 rounded-xl bg-white border border-[#D8D2C8] text-sm text-[#14100E] placeholder:text-[#8A7F76] transition-[border-color,box-shadow,background-color] duration-200 hover:border-[#B9B0A3] focus-visible:outline-none focus-visible:border-[#B33F16] focus-visible:ring-4 focus-visible:ring-[#B33F16]/10 disabled:bg-[#F1EEE8] disabled:text-[#574E47] disabled:cursor-not-allowed',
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
        'w-full min-h-[96px] p-4 rounded-xl bg-white border border-[#D8D2C8] text-sm text-[#14100E] placeholder:text-[#8A7F76] transition-[border-color,box-shadow,background-color] duration-200 hover:border-[#B9B0A3] focus-visible:outline-none focus-visible:border-[#B33F16] focus-visible:ring-4 focus-visible:ring-[#B33F16]/10 disabled:bg-[#F1EEE8] disabled:text-[#574E47]',
        className,
      )}
      {...props}
    />
  );
});
Textarea.displayName = 'Textarea';
