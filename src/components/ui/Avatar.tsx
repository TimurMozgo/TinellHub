import { useState } from 'react';
import { cn } from '@/lib/cn';
import { hashString } from '@/lib/random';

const palettes = ['from-cyan to-electric', 'from-profit to-cyan', 'from-electric to-[#B388FF]', 'from-warn to-[#FF7A45]', 'from-[#FF5FA2] to-electric'];

interface Props {
  name: string;
  /** Фото из Telegram. Нет или не открылось — показываем инициалы */
  photo?: string;
  size?: number;
  className?: string;
}

export const Avatar = ({ name, photo, size = 40, className }: Props) => {
  const [broken, setBroken] = useState<string>();
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');
  if (photo && photo !== broken) {
    return <img src={photo} alt="" referrerPolicy="no-referrer" onError={() => setBroken(photo)} className={cn('shrink-0 rounded-full object-cover', className)} style={{ width: size, height: size }} />;
  }
  return (
    <div
      className={cn('flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br font-bold text-bg shadow-[inset_0_1px_1px_rgba(255,255,255,0.5),inset_0_-3px_5px_rgba(0,20,60,0.28)]', palettes[hashString(name) % palettes.length], className)}
      style={{ width: size, height: size, fontSize: size * 0.38 }}
    >
      {initials || '?'}
    </div>
  );
};
