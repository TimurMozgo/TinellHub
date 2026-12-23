import { X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/cn';

interface Props {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
}

/** Открытые плашки, верхняя последняя */
const stack: object[] = [];

export const BottomSheet = ({ open, onClose, title, children }: Props) => {
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (open) {
      setMounted(true);
      const id = requestAnimationFrame(() => requestAnimationFrame(() => setVisible(true)));
      return () => cancelAnimationFrame(id);
    }
    setVisible(false);
    const t = setTimeout(() => setMounted(false), 300);
    return () => clearTimeout(t);
  }, [open]);

  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  // плашка может открыться поверх другой: Escape закрывает верхнюю, прокрутка страницы возвращается после последней
  useEffect(() => {
    if (!open) return;
    const me = {};
    stack.push(me);
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && stack[stack.length - 1] === me && closeRef.current();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      stack.splice(stack.indexOf(me), 1);
      if (!stack.length) document.body.style.overflow = '';
    };
  }, [open]);

  if (!mounted) return null;
  return createPortal(
    <div className="fixed inset-0 z-[90]">
      <div
        className={cn('absolute inset-0 bg-black/70 transition-opacity duration-250', visible ? 'opacity-100' : 'opacity-0')}
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        className={cn(
          'absolute inset-x-0 bottom-0 mx-auto max-h-[88vh] max-w-[430px] overflow-y-auto overscroll-contain rounded-t-[28px] border-t border-white/10 bg-card will-change-transform pb-[max(20px,env(safe-area-inset-bottom))] transition-transform duration-300 ease-[cubic-bezier(.2,.8,.3,1)]',
          visible ? 'translate-y-0' : 'translate-y-full',
        )}
      >
        <div className="sticky top-0 z-10 bg-card px-5 pb-3 pt-3">
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/15" />
          <div className="flex items-center justify-between gap-3">
            <div className="text-lg font-bold">{title}</div>
            <button onClick={onClose} className="rounded-full bg-white/5 p-2 text-muted hover:text-white" aria-label="Закрыть">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="px-5">{children}</div>
      </div>
    </div>,
    document.body,
  );
};
