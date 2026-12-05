import * as React from 'react';
import { cn } from '../../lib/utils';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function buttonClasses(variant: ButtonVariant = 'primary', size: ButtonSize = 'md', className?: string): string {
  const base =
    'inline-flex items-center justify-center gap-2 font-semibold whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6D28D9]';

  const variants: Record<ButtonVariant, string> = {
    primary: 'bg-[#111111] text-[#F5F5F5] hover:bg-[#262626] border border-[#111111]',
    secondary: 'bg-[#6D28D9] text-white hover:bg-[#5B21B6] border border-[#6D28D9]',
    outline: 'bg-white text-[#111111] border border-[#111111]/25 hover:border-[#111111] hover:bg-[#EBEBE8]/60',
    ghost: 'bg-transparent text-[#535353] hover:bg-[#EBEBE8] hover:text-[#111111] border border-transparent',
    danger: 'bg-[#DC2626] text-white hover:bg-[#B91C1C] border border-[#DC2626]',
  };

  const sizes: Record<ButtonSize, string> = {
    sm: 'h-10 sm:h-9 px-3.5 text-[13px] rounded-[2px]',
    md: 'h-11 sm:h-10 px-4.5 text-sm rounded-[2px]',
    lg: 'h-12 sm:h-11 px-5.5 text-[15px] rounded-[2px]',
  };

  return cn(base, variants[variant], sizes[size], className);
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', type = 'button', ...props }, ref) => {
    return <button ref={ref} type={type} className={buttonClasses(variant, size, className)} {...props} />;
  },
);
Button.displayName = 'Button';
