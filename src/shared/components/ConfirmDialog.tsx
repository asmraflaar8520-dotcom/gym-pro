import { AlertTriangle } from 'lucide-react';
import { ResponsiveModal } from './ResponsiveModal';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  danger?: boolean;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'تأكيد',
  onConfirm,
  onCancel,
  danger = true,
}: ConfirmDialogProps) {
  return (
    <ResponsiveModal open={open} onClose={onCancel} title={title}>
      <div className="flex items-start gap-3">
        <div
          className={`rounded-xl p-2.5 ${
            danger ? 'bg-rose-500/15 text-rose-400' : 'bg-amber-500/15 text-amber-400'
          }`}
        >
          <AlertTriangle className="h-5 w-5" />
        </div>
        <p className="text-sm leading-relaxed text-slate-300">{description}</p>
      </div>
      <div className="mt-6 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-xl border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-300 hover:bg-slate-800"
        >
          إلغاء
        </button>
        <button
          type="button"
          onClick={() => {
            onConfirm();
            onCancel();
          }}
          className={`rounded-xl px-4 py-2 text-sm font-bold ${
            danger
              ? 'bg-rose-600 text-white hover:bg-rose-500'
              : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
          }`}
        >
          {confirmLabel}
        </button>
      </div>
    </ResponsiveModal>
  );
}
