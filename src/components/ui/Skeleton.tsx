import { cn } from '@/lib/cn';

export const Skeleton = ({ className }: { className?: string }) => (
  <div
    className={cn(
      "relative overflow-hidden rounded-xl bg-[#161c2a] after:absolute after:inset-0 after:animate-shimmer after:bg-[linear-gradient(90deg,transparent,#222b3e,transparent)] after:content-['']",
      className,
    )}
  />
);

export const CardSkeleton = ({ lines = 3 }: { lines?: number }) => (
  <div className="surface rounded-3xl p-4">
    <div className="flex items-center gap-3">
      <Skeleton className="h-11 w-11 rounded-2xl" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-3 w-1/3" />
      </div>
      <Skeleton className="h-8 w-14 rounded-full" />
    </div>
    <div className="mt-4 space-y-2">
      {Array.from({ length: lines - 1 }).map((_, i) => (
        <Skeleton key={i} className={cn('h-3', i % 2 ? 'w-2/3' : 'w-full')} />
      ))}
    </div>
  </div>
);
