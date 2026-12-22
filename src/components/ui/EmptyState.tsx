import type { ReactNode } from 'react';

interface Props {
  icon: ReactNode;
  title: string;
  text: string;
  action?: ReactNode;
}

export const EmptyState = ({ icon, title, text, action }: Props) => (
  <div className="flex animate-fadeUp flex-col items-center px-6 py-12 text-center">
    <div className="relative mb-5">
      <div className="absolute inset-0 rounded-full bg-cyan/20 blur-2xl" />
      <div className="relative flex h-20 w-20 items-center justify-center rounded-3xl border border-line bg-card text-cyan">{icon}</div>
    </div>
    <h3 className="text-lg font-bold">{title}</h3>
    <p className="mt-2 max-w-[280px] text-sm leading-relaxed text-muted">{text}</p>
    {action && <div className="mt-6">{action}</div>}
  </div>
);
