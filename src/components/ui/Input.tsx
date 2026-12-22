import { Eye, EyeOff } from 'lucide-react';
import { forwardRef, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface Props extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string | null;
  icon?: ReactNode;
  hint?: string;
}

export const Input = forwardRef<HTMLInputElement, Props>(({ label, error, icon, hint, type, className, id, ...rest }, ref) => {
  const [show, setShow] = useState(false);
  const isPassword = type === 'password';
  const inputId = id ?? rest.name;
  return (
    <label htmlFor={inputId} className="block">
      {label && <span className="mb-1.5 block text-[13px] font-semibold text-muted">{label}</span>}
      <div
        className={cn(
          'flex h-[52px] items-center gap-3 rounded-2xl border bg-card px-4 transition-colors focus-within:border-cyan/60 focus-within:shadow-glow',
          error ? 'border-danger/60' : 'border-line',
        )}
      >
        {icon && <span className="text-muted">{icon}</span>}
        <input
          ref={ref}
          id={inputId}
          type={isPassword && show ? 'text' : type}
          className={cn('h-full w-full bg-transparent text-[15px] text-white outline-none placeholder:text-muted/60', className)}
          aria-invalid={!!error}
          {...rest}
        />
        {isPassword && (
          <button type="button" onClick={() => setShow((s) => !s)} className="text-muted hover:text-white" aria-label="Показать пароль">
            {show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
          </button>
        )}
      </div>
      {error ? (
        <span className="mt-1.5 block text-xs font-medium text-danger">{error}</span>
      ) : (
        hint && <span className="mt-1.5 block text-xs text-muted">{hint}</span>
      )}
    </label>
  );
});
Input.displayName = 'Input';
