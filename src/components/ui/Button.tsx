import { Loader2 } from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  icon?: ReactNode;
  block?: boolean;
}

const variants: Record<Variant, string> = {
  primary: 'bg-gradient-to-r from-cyan to-electric text-bg font-bold shadow-glow hover:brightness-110',
  secondary: 'bg-card2 text-white border border-line hover:border-cyan/40',
  ghost: 'bg-transparent text-muted hover:text-white hover:bg-white/5',
  danger: 'bg-danger/10 text-danger border border-danger/30 hover:bg-danger/20',
  success: 'bg-profit/10 text-profit border border-profit/40 hover:bg-profit/15',
};

const sizes = {
  sm: 'h-9 px-3 text-sm rounded-xl gap-1.5',
  md: 'h-11 px-4 text-[15px] rounded-2xl gap-2',
  lg: 'h-[52px] px-5 text-base rounded-2xl gap-2',
};

export const Button = ({ variant = 'primary', size = 'md', loading, icon, block, className, children, disabled, ...rest }: Props) => (
  <button
    className={cn(
      'inline-flex select-none items-center justify-center font-semibold transition-all duration-200 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50',
      variants[variant],
      sizes[size],
      block && 'w-full',
      className,
    )}
    disabled={disabled || loading}
    {...rest}
  >
    {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : icon}
    {children}
  </button>
);
