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
      className={cn('flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br font-bold text-bg shadow-[inset_0_1px_1px_rgba(255,255,255,0.5),inset_0_-3px_5px_rgba(0,20,60,0.28)]', palettes[hashString(name) % palettes.length], className)}
      style={{ width: size, height: size, fontSize: size * 0.38 }}
    >
      {initials || '?'}
    </div>
  );
};
