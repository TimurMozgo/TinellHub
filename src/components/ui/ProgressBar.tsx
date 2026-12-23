import { cn } from '@/lib/cn';

export const ProgressBar = ({ value, className, color = 'cyan' }: { value: number; className?: string; color?: 'cyan' | 'profit' }) => (
  <div className={cn('h-2.5 w-full overflow-hidden rounded-full bg-white/5', className)}>
    <div
      className={cn(
        'h-full w-full rounded-full transition-transform duration-700 ease-out',
        color === 'cyan' ? 'bg-gradient-to-r from-electric to-cyan' : 'bg-profit',
      )}
      style={{ transform: `translateX(${Math.max(0, Math.min(100, value)) - 100}%)` }}
    />
  </div>
);
