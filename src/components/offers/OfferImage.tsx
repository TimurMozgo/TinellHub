import { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';

/** Картинка оффера. Если ссылка не открылась, просто ничего не показываем: остаётся значок категории */
export const OfferImage = ({ src, alt, className, onBroken }: { src?: string; alt: string; className?: string; onBroken?: () => void }) => {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [src]);
  if (!src || broken) return null;
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => {
        setBroken(true);
        onBroken?.();
      }}
      className={cn('w-full bg-bg object-cover', className)}
    />
  );
};
