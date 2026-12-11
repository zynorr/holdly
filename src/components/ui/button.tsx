import * as React from 'react';
import { cn } from '../../lib/utils';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'dark';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function buttonClasses(
  variant: ButtonVariant = 'primary',
  size: ButtonSize = 'md',
  className?: string,
): string {
  const base =
    'group inline-flex items-center justify-center gap-2 font-medium whitespace-nowrap shrink-0 rounded-xl transition-[transform,background-color,border-color,color,box-shadow] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B33F16]';

  const variants: Record<ButtonVariant, string> = {
    primary:
      'bg-[#FFC83D] text-[#14100E] shadow-[0_1px_2px_rgba(20,16,14,0.12)] hover:bg-[#F2B718] hover:-translate-y-px hover:shadow-[0_8px_18px_-8px_rgba(20,16,14,0.4)] active:translate-y-0 active:shadow-[0_1px_2px_rgba(20,16,14,0.12)]',
    dark:
      'bg-[#14100E] text-white shadow-[0_1px_2px_rgba(20,16,14,0.18)] hover:bg-[#241D19] hover:-translate-y-px hover:shadow-[0_10px_22px_-10px_rgba(20,16,14,0.5)] active:translate-y-0',
    secondary:
      'bg-[#B33F16] text-white shadow-[0_1px_2px_rgba(20,16,14,0.16)] hover:bg-[#9A3513] hover:-translate-y-px hover:shadow-[0_8px_18px_-8px_rgba(90,29,8,0.5)] active:translate-y-0',
    outline:
      'bg-white text-[#14100E] border border-[#D8D2C8] hover:border-[#B9B0A3] hover:bg-[#FBF9F5] active:translate-y-px',
    ghost:
      'bg-transparent text-[#574E47] hover:bg-[#14100E]/5 hover:text-[#14100E] border border-transparent active:scale-[0.99]',
    danger:
      'bg-[#DC2626] text-white shadow-[0_1px_2px_rgba(20,16,14,0.16)] hover:bg-[#B91C1C] hover:-translate-y-px active:translate-y-0',
  };

  const sizes: Record<ButtonSize, string> = {
    sm: 'h-9 px-3.5 text-[13px]',
    md: 'h-10 px-4 text-sm',
    lg: 'h-12 px-6 text-[15px]',
  };

  return cn(base, variants[variant], sizes[size], className);
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', type = 'button', ...props }, ref) => {
    return (
      <button ref={ref} type={type} className={buttonClasses(variant, size, className)} {...props} />
    );
  },
);
Button.displayName = 'Button';
