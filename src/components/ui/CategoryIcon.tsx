import { Bike, Car, Dumbbell, GraduationCap, PartyPopper, Scissors, Sparkles, Tag } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { OfferCategory } from '@/types';

const map: Record<OfferCategory, { icon: typeof Bike; cls: string }> = {
  'Активный отдых': { icon: Bike, cls: 'from-[#00F0FF]/25 to-[#2B7FFF]/10 text-cyan' },
  Красота: { icon: Scissors, cls: 'from-[#FF5FA2]/25 to-[#FF5FA2]/5 text-[#FF7AB4]' },
  Авто: { icon: Car, cls: 'from-[#2B7FFF]/30 to-[#2B7FFF]/5 text-[#6BA6FF]' },
  Спорт: { icon: Dumbbell, cls: 'from-[#00E676]/25 to-[#00E676]/5 text-profit' },
  Здоровье: { icon: Sparkles, cls: 'from-[#B388FF]/25 to-[#B388FF]/5 text-[#C6A6FF]' },
  Образование: { icon: GraduationCap, cls: 'from-[#FFB020]/25 to-[#FFB020]/5 text-warn' },
  Мероприятия: { icon: PartyPopper, cls: 'from-[#FF7A45]/25 to-[#FF7A45]/5 text-[#FF9A6E]' },
  Другое: { icon: Tag, cls: 'from-white/15 to-white/5 text-white/80' },
};

export const CategoryIcon = ({ category, size = 'md' }: { category: OfferCategory; size?: 'sm' | 'md' | 'lg' }) => {
  const { icon: Icon, cls } = map[category] ?? map['Другое'];
  return (
    <div
      className={cn(
        'flex shrink-0 items-center justify-center rounded-2xl border border-white/5 bg-gradient-to-br',
        cls,
        size === 'sm' && 'h-9 w-9',
        size === 'md' && 'h-11 w-11',
        size === 'lg' && 'h-14 w-14',
      )}
    >
      <Icon className={size === 'lg' ? 'h-7 w-7' : size === 'sm' ? 'h-4 w-4' : 'h-5 w-5'} />
    </div>
  );
};
