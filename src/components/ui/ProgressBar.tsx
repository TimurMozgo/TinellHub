import { cn } from '@/lib/cn';

export const ProgressBar = ({ value, className, color = 'cyan' }: { value: number; className?: string; color?: 'cyan' | 'profit' }) => (
  <div className={cn('h-2.5 w-full overflow-hidden rounded-full bg-white/5', className)}>
    <div
      className={cn(
        'h-full rounded-full transition-[width] duration-700 ease-out',
        color === 'cyan' ? 'bg-gradient-to-r from-electric to-cyan shadow-glow' : 'bg-profit shadow-glowGreen',
      )}
      style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
    />
  </div>
);
