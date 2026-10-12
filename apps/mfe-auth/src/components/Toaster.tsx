import { useToastStore } from "../lib/use-toast";
import {
  ToastProvider,
  ToastViewport,
  Toast,
  ToastTitle,
  ToastDescription,
  ToastClose,
} from "./ui/toast";

export function Toaster() {
  const { toasts, removeToast } = useToastStore();

  return (
    <ToastProvider duration={4000}>
      {toasts.map((t) => (
        <Toast
          key={t.id}
          variant={t.variant}
          duration={t.duration}
          onOpenChange={(open) => {
            if (!open) removeToast(t.id);
          }}
        >
          <div className="flex-1">
            <ToastTitle>{t.title}</ToastTitle>
            {t.description && <ToastDescription>{t.description}</ToastDescription>}
          </div>
          {t.action && (
            <button
              type="button"
              onClick={() => { t.action?.onClick(); removeToast(t.id); }}
              className="shrink-0 rounded-full border border-current/30 px-3.5 py-1.5 text-[13px] font-semibold hover:bg-black/5 dark:hover:bg-white/10"
            >
              {t.action.label}
            </button>
          )}
          <ToastClose />
        </Toast>
      ))}
      <ToastViewport />
    </ToastProvider>
  );
}
