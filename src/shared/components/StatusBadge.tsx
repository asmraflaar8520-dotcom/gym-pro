import type { MemberStatusInfo } from '@/domain/services/subscriptionService';

export function StatusBadge({ status }: { status: MemberStatusInfo }) {
  const styles =
    status.tone === 'ok'
      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
      : status.tone === 'warn'
        ? 'border-amber-500/40 bg-amber-500/10 text-amber-400'
        : 'border-rose-500/40 bg-rose-500/10 text-rose-400';

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${styles}`}
    >
      {status.label}
    </span>
  );
}
