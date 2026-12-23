import { Ban } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { LINK_RULES } from '@/data/config';

/** Запрет спама и штрафы по шагам. Тексты лежат в data.js, поле linkRules */
export const LinkRules = () => (
  <Card className="space-y-4">
    <ul className="space-y-2.5">
      {LINK_RULES.ban.map((t) => (
        <li key={t} className="flex gap-3 text-[13px] leading-snug text-white/85">
          <Ban className="mt-0.5 h-4 w-4 shrink-0 text-danger" /> {t}
        </li>
      ))}
    </ul>
    {LINK_RULES.steps.length > 0 && (
      <div className="border-t border-white/5 pt-4">
        <p className="mb-2.5 text-sm font-bold">Что будет за нарушение</p>
        <ol className="space-y-2.5">
          {LINK_RULES.steps.map((s, i) => (
            <li key={s.title} className="flex gap-3 text-[13px] leading-snug">
              <span className="font-num font-extrabold text-warn">{i + 1}</span>
              <span>
                <span className="font-bold">{s.title}.</span> <span className="text-white/75">{s.text}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
    )}
  </Card>
);
