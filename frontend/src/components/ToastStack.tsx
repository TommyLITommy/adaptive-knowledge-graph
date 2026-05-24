import { useEffect } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useKnowledgeStore } from '../store/knowledgeStore';
import type { ToastType } from '../types/knowledge';

const icons: Record<ToastType, typeof Info> = {
  info: Info,
  success: CheckCircle2,
  warning: AlertCircle,
  error: AlertCircle,
};

const styles: Record<ToastType, string> = {
  info: 'border-slate-200 bg-white text-slate-800',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  warning: 'border-amber-200 bg-amber-50 text-amber-900',
  error: 'border-rose-200 bg-rose-50 text-rose-900',
};

const iconStyles: Record<ToastType, string> = {
  info: 'text-blue-500',
  success: 'text-emerald-500',
  warning: 'text-amber-500',
  error: 'text-rose-500',
};

export function ToastStack() {
  const toasts = useKnowledgeStore(state => state.toasts);
  const dismissToast = useKnowledgeStore(state => state.dismissToast);

  return (
    <div className="pointer-events-none fixed right-4 top-[4.5rem] z-[60] flex w-full max-w-sm flex-col gap-2">
      {toasts.map(toast => (
        <ToastItem key={toast.id} toast={toast} onDismiss={() => dismissToast(toast.id)} />
      ))}
    </div>
  );
}

function ToastItem({
  toast,
  onDismiss,
}: {
  toast: { id: string; message: string; type: ToastType };
  onDismiss: () => void;
}) {
  const dismissToast = useKnowledgeStore(state => state.dismissToast);
  const Icon = icons[toast.type];

  useEffect(() => {
    const timer = setTimeout(() => dismissToast(toast.id), 5000);
    return () => clearTimeout(timer);
  }, [dismissToast, toast.id]);

  return (
    <div
      className={`pointer-events-auto flex items-start gap-2 rounded-lg border px-3 py-2.5 shadow-lg ${styles[toast.type]}`}
      role="status"
    >
      <Icon className={`mt-0.5 h-4 w-4 flex-shrink-0 ${iconStyles[toast.type]}`} />
      <p className="flex-1 text-sm leading-snug">{toast.message}</p>
      <button
        type="button"
        onClick={onDismiss}
        className="flex-shrink-0 rounded p-0.5 text-slate-400 hover:bg-black/5 hover:text-slate-600"
        aria-label="关闭"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
