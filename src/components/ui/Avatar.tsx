import { cn } from '@/lib/cn';
import { hashString } from '@/lib/random';

const palettes = ['from-cyan to-electric', 'from-profit to-cyan', 'from-electric to-[#B388FF]', 'from-warn to-[#FF7A45]', 'from-[#FF5FA2] to-electric'];

export const Avatar = ({ name, size = 40, className }: { name: string; size?: number; className?: string }) => {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');
  return (
    <div
      className={cn('flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br font-bold text-bg', palettes[hashString(name) % palettes.length], className)}
      style={{ width: size, height: size, fontSize: size * 0.38 }}
    >
      {initials || '?'}
    </div>
  );
};
