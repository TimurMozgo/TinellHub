import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { cn } from '@/lib/cn';
import { haptic } from '@/lib/telegram';
import { useAppStore } from '@/store/appStore';
import { useTourStore } from '@/store/tourStore';
import { TOUR_STEPS } from './steps';

/** Скорость печати и пауза перед автопереходом: чем длиннее текст, тем больше времени дочитать */
const TYPE_MS = 28;
const pauseFor = (text: string) => 4000 + text.length * 25;
const TICK = 100;
const GAP = 8;

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const find = (name: string) => document.querySelector<HTMLElement>(`[data-tour="${name}"]`);
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const same = (a: Box | null, b: Box | null) => a === b || (!!a && !!b && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h);

const boxOf = (el: HTMLElement, pad: number, bottomLimit = Infinity): Box | null => {
  const r = el.getBoundingClientRect();
  const y = Math.max(4, r.top - pad);
  const bottom = Math.min(r.bottom + pad, bottomLimit);
  if (bottom - y < 12) return null;
  return { x: Math.round(r.left - pad), y: Math.round(y), w: Math.round(r.width + pad * 2), h: Math.round(bottom - y) };
};

/** Обучение поверх приложения: затемняет экран, обводит раздел и печатает пояснение */
export const Tour = () => {
  const active = useTourStore((s) => s.active);
  return active ? createPortal(<TourView />, document.body) : null;
};

const TourView = () => {
  const { step, go, finish } = useTourStore();
  const hasSaved = useAppStore((s) => !!s.data?.savedOffers.length);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const panelRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const [target, setTarget] = useState<Box | null>(null);
  const [nav, setNav] = useState<Box | null>(null);
  const [typed, setTyped] = useState(0);
  const [waited, setWaited] = useState(0);
  const [asking, setAsking] = useState(false);

  const s = TOUR_STEPS[step];
  const text = (!hasSaved && s.textEmpty) || s.text;
  const last = step === TOUR_STEPS.length - 1;
  const done = typed >= text.length;
  const pause = pauseFor(text);

  const goTo = (i: number) => {
    setTyped(0);
    setWaited(0);
    go(i);
  };
  const next = () => {
    haptic('light');
    if (!last) return goTo(step + 1);
    finish();
    navigate('/offers', { replace: true });
  };

  useEffect(() => {
    if (pathname !== s.path) navigate(s.path, { replace: true });
  }, [pathname, s.path, navigate]);

  useEffect(() => nextRef.current?.focus({ preventScroll: true }), []);

  // Рамка следует за элементом: экран мог ещё загружаться, прокручиваться или менять размер
  useLayoutEffect(() => {
    let scrolled = false;
    const startedAt = Date.now();
    const track = () => {
      const limit = (panelRef.current?.getBoundingClientRect().top ?? window.innerHeight) - GAP * 2;
      const el = s.targets.map(find).find(Boolean) ?? null;
      const navEl = find(`nav:${s.nav}`);
      // ждём, пока новый экран встанет на место, и прокручиваем так, чтобы раздел был над текстом
      if (el && !scrolled && Date.now() - startedAt > 150) {
        scrolled = true;
        const r = el.getBoundingClientRect();
        const top = r.height + GAP * 4 > limit ? GAP * 2 : Math.max(GAP * 2, Math.min(r.top + window.scrollY, limit - r.height - GAP));
        window.scrollTo({ top: Math.max(0, r.top + window.scrollY - top), behavior: reducedMotion() ? 'auto' : 'smooth' });
      }
      const t = el && boxOf(el, GAP, limit);
      const m = navEl && boxOf(navEl, -3);
      setTarget((p) => (same(p, t) ? p : t));
      setNav((p) => (same(p, m) ? p : m));
    };
    track();
    const id = setInterval(track, 50);
    return () => clearInterval(id);
  }, [s]);

  // Печать текста
  useEffect(() => {
    if (asking || done) return;
    if (reducedMotion()) return setTyped(text.length);
    const id = setInterval(() => setTyped((t) => t + 1), TYPE_MS);
    return () => clearInterval(id);
  }, [asking, done, text]);

  // Автопереход, если ничего не нажимают. На вопросе о закрытии, в свёрнутом приложении и на последнем шаге время стоит
  useEffect(() => {
    if (asking || !done || last) return;
    const id = setInterval(() => !document.hidden && setWaited((w) => w + TICK), TICK);
    return () => clearInterval(id);
  }, [asking, done, last]);
  useEffect(() => {
    if (waited >= pause) goTo(step + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waited]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setAsking((a) => !a);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const button = 'flex h-12 items-center justify-center rounded-2xl px-1 whitespace-nowrap border-[1.5px] bg-transparent text-center text-[13px] font-bold transition-all active:scale-[0.97] disabled:opacity-35';
  const gold = 'border-[#F1CD77] text-[#F1CD77] shadow-[0_0_8px_rgba(241,205,119,0.5),inset_0_0_8px_rgba(241,205,119,0.18)] hover:bg-[#F1CD77]/10';
  const red = 'border-danger text-danger shadow-[0_0_8px_rgba(255,77,106,0.55),inset_0_0_8px_rgba(255,77,106,0.2)] hover:bg-danger/10';

  return (
    <div className="fixed inset-0 z-[95] touch-none" role="dialog" aria-modal="true" aria-label="Обучение">
      <svg className="absolute inset-0 h-full w-full" aria-hidden="true">
        <defs>
          <mask id="tour-holes">
            <rect width="100%" height="100%" fill="white" />
            {[target, nav].map((b, i) => b && <rect key={i} x={b.x} y={b.y} width={b.w} height={b.h} rx={i ? b.h / 2 : 26} fill="black" />)}
          </mask>
        </defs>
        <rect width="100%" height="100%" fill="rgba(4,6,11,0.82)" mask="url(#tour-holes)" />
        {[target, nav].map((b, i) => b && <rect key={i} x={b.x} y={b.y} width={b.w} height={b.h} rx={i ? b.h / 2 : 26} fill="none" stroke="#00F0FF" strokeWidth={i ? 1.5 : 2.5} />)}
      </svg>

      <div className="absolute inset-x-0 bottom-[calc(88px+env(safe-area-inset-bottom))] mx-auto max-w-[430px] px-3">
        <div ref={panelRef} className="overflow-hidden rounded-3xl border border-cyan/40 bg-card shadow-glow">
          {asking ? (
            <div className="p-4">
              <p className="text-base font-bold">Действительно ли вы хотите закончить обучение?</p>
              <p className="mt-1.5 text-[13px] text-muted">Посмотреть его заново можно в настройках личного кабинета.</p>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button className={cn(button, red)} onClick={finish}>
                  Закрыть
                </button>
                <button className={cn(button, gold)} onClick={() => setAsking(false)}>
                  Продолжить
                </button>
              </div>
            </div>
          ) : (
            <div className="p-4">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-base font-extrabold">{s.title}</h2>
                <span className="shrink-0 font-num text-xs font-bold text-muted">
                  {step + 1} из {TOUR_STEPS.length}
                </span>
              </div>
              {/* невидимая часть текста держит высоту, чтобы плашка не прыгала. Нажатие допечатывает сразу */}
              <p className="mt-2 text-[14px] leading-relaxed text-white/90" onClick={() => setTyped(text.length)}>
                <span className="sr-only" aria-live="polite">
                  {text}
                </span>
                <span aria-hidden="true">
                  {text.slice(0, typed)}
                  <span className="opacity-0">{text.slice(typed)}</span>
                </span>
              </p>
              <div className="mt-4 grid grid-cols-3 gap-2">
                <button className={cn(button, gold)} disabled={step === 0} onClick={() => goTo(step - 1)}>
                  Назад
                </button>
                <button className={cn(button, red)} onClick={() => setAsking(true)}>
                  Закрыть
                </button>
                <button ref={nextRef} className={cn(button, gold)} onClick={next}>
                  {last ? 'Начать' : 'Продолжить'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
