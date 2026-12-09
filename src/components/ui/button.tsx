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
    'group inline-flex items-center justify-center gap-2 font-semibold whitespace-nowrap shrink-0 rounded-full transition-[transform,background-color,border-color,color,box-shadow] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14100E]';

  const variants: Record<ButtonVariant, string> = {
    primary:
      'bg-[#FFC83D] text-[#14100E] border-2 border-[#14100E] shadow-[0_3px_0_#14100E] hover:bg-[#F2B718] hover:-translate-y-0.5 hover:shadow-[0_4px_0_#14100E] active:translate-y-[2px] active:shadow-[0_1px_0_#14100E]',
    dark:
      'bg-[#1C1714] text-white border-2 border-[#14100E] shadow-[0_3px_0_#0D0A08] hover:bg-[#2C241E] hover:-translate-y-0.5 hover:shadow-[0_4px_0_#0D0A08] active:translate-y-[2px] active:shadow-[0_1px_0_#0D0A08]',
    secondary:
      'bg-[#B33F16] text-white border-2 border-[#14100E] shadow-[0_3px_0_#14100E] hover:bg-[#923210] hover:-translate-y-0.5 hover:shadow-[0_4px_0_#14100E] active:translate-y-[2px] active:shadow-[0_1px_0_#14100E]',
    outline:
      'bg-white text-[#14100E] border-2 border-[#14100E]/25 hover:border-[#14100E] hover:bg-[#F8F7F4] active:translate-y-[1px]',
    ghost:
      'bg-transparent text-[#574E47] hover:bg-[#EFECE6] hover:text-[#14100E] border-2 border-transparent active:scale-[0.98]',
    danger:
      'bg-[#DC2626] text-white border-2 border-[#14100E] shadow-[0_3px_0_#14100E] hover:bg-[#B91C1C] hover:-translate-y-0.5 active:translate-y-[2px] active:shadow-[0_1px_0_#14100E]',
  };

  const sizes: Record<ButtonSize, string> = {
    sm: 'h-10 sm:h-9 px-4 text-[13px]',
    md: 'h-11 sm:h-10 px-5 text-sm',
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
