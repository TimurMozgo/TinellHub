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
      <div className="absolute -inset-8 rounded-full bg-[radial-gradient(circle,rgba(0,240,255,0.18),transparent_70%)]" />
      <div className="relative flex h-20 w-20 items-center justify-center surface rounded-3xl text-cyan">{icon}</div>
    </div>
    <h3 className="text-lg font-bold">{title}</h3>
    <p className="mt-2 max-w-[280px] text-sm leading-relaxed text-muted">{text}</p>
    {action && <div className="mt-6">{action}</div>}
  </div>
);
