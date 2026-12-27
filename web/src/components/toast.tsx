'use client';

import { X } from 'lucide-react';
import { createContext, use, useCallback, useRef, useState, type ReactNode } from 'react';
import { cx } from '@/lib/cx';

interface Toast {
  text: string;
  tone?: 'success' | 'error';
}

const ToastContext = createContext<(toast: Toast) => void>(() => {});
export const useToast = () => use(ToastContext);

const LIFETIME = { success: 4000, error: 10_000 };

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<(Toast & { id: number })[]>([]);
  const nextId = useRef(0);
  const close = useCallback((id: number) => setToasts((list) => list.filter((toast) => toast.id !== id)), []);
  const show = useCallback(
    (toast: Toast) => {
      const id = nextId.current++;
      setToasts((list) => [...list.slice(-2), { ...toast, id }]);
      setTimeout(() => close(id), LIFETIME[toast.tone ?? 'success']);
    },
    [close],
  );

  return (
    <ToastContext value={show}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-20 z-[60] flex flex-col items-end gap-2 lg:bottom-6 md:left-auto md:w-96">
        {toasts.map(({ id, text, tone = 'success' }) => (
          <div
            key={id}
            className={cx(
              'pointer-events-auto flex w-full items-start justify-between gap-2 rounded-slab py-2 pr-2 pl-4 text-on-stage shadow-float',
              tone === 'error' ? 'bg-danger' : 'bg-success',
            )}
          >
            <p className="py-1">{text}</p>
            <button type="button" aria-label="Dismiss" onClick={() => close(id)} className="flex size-8 shrink-0 items-center justify-center outline-on-stage">
              <X size={16} aria-hidden />
            </button>
          </div>
        ))}
      </div>
    </ToastContext>
  );
}
