import { cn } from '@/lib/cn';

/**
 * Временный логотип. Чтобы заменить его во всём приложении, достаточно поменять этот файл
 * и public/icon.svg (иконка вкладки и приложения).
 */
export const BRAND = 'TinellHub';

/** Знак: слитные T и H, вырезанные из золотого квадрата */
export const LogoMark = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 48 48" className={cn('shrink-0', className)} aria-hidden="true">
    <rect width="48" height="48" rx="13" fill="#C9A24B" />
    <path d="M10 12H38M19 12V37M31 12V37M19 25H31" stroke="#0A0D14" strokeWidth="3.6" fill="none" />
  </svg>
);

/** Знак и название для шапки */
export const Logo = ({ className }: { className?: string }) => (
  <div className={cn('flex items-center gap-2.5', className)} role="img" aria-label={BRAND}>
    <LogoMark className="h-8 w-8" />
    <span className="text-[17px] font-semibold leading-none tracking-[0.16em]">{BRAND}</span>
  </div>
);
