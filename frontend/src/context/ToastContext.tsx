import React, { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

interface ToastAction {
  label: string;
  onClick: () => void;
}

interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'info';
  text: string;
  action?: ToastAction;
}

interface ToastContextValue {
  showToast: (text: string, type?: 'success' | 'error' | 'info', action?: ToastAction) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (text: string, type: 'success' | 'error' | 'info' = 'success', action?: ToastAction) => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev.slice(-3), { id, type, text, action }]);
      setTimeout(() => dismiss(id), action ? 8000 : 4200);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="fixed bottom-20 right-4 z-50 flex max-w-sm flex-col gap-2 md:bottom-6">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm shadow-soft backdrop-blur-md ${
              t.type === 'error'
                ? 'border-blush-500/30 bg-blush-50/95 text-blush-600'
                : t.type === 'info'
                  ? 'border-moss-500/20 bg-white/95 text-ink'
                  : 'border-moss-700/20 bg-moss-800 text-white'
            }`}
          >
            {t.type === 'error' ? (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            ) : t.type === 'info' ? (
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-moss-700" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-chamomile-300" />
            )}
            <div className="flex-1">
              <p className="font-medium leading-snug">{t.text}</p>
              {t.action && (
                <button
                  type="button"
                  onClick={() => {
                    t.action?.onClick();
                    dismiss(t.id);
                  }}
                  className="mt-1.5 inline-flex rounded-full bg-white/15 px-3 py-1 text-xs font-semibold underline-offset-2 hover:bg-white/25"
                >
                  {t.action.label}
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              className="opacity-60 hover:opacity-100"
              aria-label="Закрыть уведомление"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
