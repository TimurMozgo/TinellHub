import { Lock, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { CopyField } from '@/components/ui/CopyField';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { CAREER_RULES } from '@/data/config';
import { allOffers } from '@/data/offers';
import { shareLink } from '@/lib/telegram';
import { inviteLinkFor, sellerRange } from '@/services/calc';
import { toast } from '@/store/toastStore';
import type { CareerStatus, User } from '@/types';

/** Ссылка-приглашение. До Консультанта закрыта: показываем, сколько продаж осталось */
export const InviteBlock = ({ user, career }: { user: User; career: CareerStatus }) => {
  if (!career.canInvite) {
    const need = CAREER_RULES.salesPerMonth;
    return (
      <div>
        <p className="flex items-center gap-2 text-sm font-bold">
          <Lock className="h-4 w-4 text-muted" /> Приглашать можно с ранга Консультант
        </p>
        <p className="mb-2 mt-1 text-xs text-muted">
          {career.monthSales} из {need} продаж в этом месяце. После этого здесь появится ваша ссылка.
        </p>
        <ProgressBar value={(career.monthSales / need) * 100} />
      </div>
    );
  }
  const invite = inviteLinkFor(user.referralCode);
  const onInvite = async () => {
    const ok = await shareLink(invite, `Присоединяйся к TinellHub: ${sellerRange(allOffers())} с каждой продажи по своей ссылке. Вход через Telegram за пару секунд`);
    if (!ok) toast.info('Скопируйте ссылку', 'Поделиться напрямую не получилось');
  };
  return (
    <div className="space-y-3">
      <CopyField label="Ссылка-приглашение в команду" value={invite} />
      <p className="text-[11px] leading-snug text-muted">Кто войдёт в TinellHub по этой ссылке, закрепится за вами навсегда.</p>
      <Button block onClick={onInvite} icon={<Share2 className="h-4 w-4" />}>
        Пригласить в команду
      </Button>
    </div>
  );
};
