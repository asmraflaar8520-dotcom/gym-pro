import type { GymSettings, Member, Plan } from '../models/types';
import { addDaysIso, diffDays, todayIso } from './dateUtils';

export type MemberStatusKey = 'active' | 'soon' | 'expired' | 'frozen' | 'depleted';

export interface MemberStatusInfo {
  key: MemberStatusKey;
  label: string;
  tone: 'ok' | 'warn' | 'bad';
  daysLeft: number;
}

export function getMemberStatus(
  member: Member,
  settings: Pick<GymSettings, 'expiringDays'>,
  referenceDate: string = todayIso(),
): MemberStatusInfo {
  if (member.frozenAt) {
    const daysLeft = diffDays(member.endDate, member.frozenAt);
    return {
      key: 'frozen',
      label: 'مجمّد',
      tone: 'warn',
      daysLeft,
    };
  }

  const daysLeft = diffDays(member.endDate, referenceDate);

  if (daysLeft < 0) {
    return {
      key: 'expired',
      label: 'منتهي',
      tone: 'bad',
      daysLeft,
    };
  }

  if (member.planType === 'sessions' && (member.remainingSessions ?? 0) <= 0) {
    return {
      key: 'depleted',
      label: 'نفدت الحصص',
      tone: 'bad',
      daysLeft,
    };
  }

  if (daysLeft <= settings.expiringDays) {
    return {
      key: 'soon',
      label: 'قرب يخلص',
      tone: 'warn',
      daysLeft,
    };
  }

  return {
    key: 'active',
    label: 'نشط',
    tone: 'ok',
    daysLeft,
  };
}

export function canMemberAccessGym(
  member: Member,
  settings: Pick<GymSettings, 'expiringDays'>,
  referenceDate: string = todayIso(),
): boolean {
  const st = getMemberStatus(member, settings, referenceDate);
  return st.key === 'active' || st.key === 'soon';
}

/**
 * Calculates updated subscription fields on renewal.
 * Fixes the prototype bug where renewing a frozen member wiped out their remaining days
 * and left `frozenAt` active.
 */
export function calculateRenewal(
  member: Member,
  plan: Plan,
  referenceDate: string = todayIso(),
): Pick<
  Member,
  'planId' | 'planName' | 'planType' | 'startDate' | 'endDate' | 'frozenAt' | 'remainingSessions'
> {
  let effectiveRemainingDays: number;

  if (member.frozenAt) {
    effectiveRemainingDays = Math.max(0, diffDays(member.endDate, member.frozenAt));
  } else {
    effectiveRemainingDays = Math.max(0, diffDays(member.endDate, referenceDate));
  }

  const baseDate =
    effectiveRemainingDays > 0 ? addDaysIso(referenceDate, effectiveRemainingDays) : referenceDate;
  const newEndDate = addDaysIso(baseDate, plan.days);

  const remainingSessions =
    plan.type === 'sessions'
      ? Math.max(0, member.remainingSessions ?? 0) + plan.sessionsCount
      : null;

  return {
    planId: plan.id,
    planName: plan.name,
    planType: plan.type,
    startDate: effectiveRemainingDays > 0 ? member.startDate : referenceDate,
    endDate: newEndDate,
    frozenAt: null, // Always unfreeze cleanly upon renewal
    remainingSessions,
  };
}

export interface FreezeResult {
  ok: boolean;
  error?: string;
  frozenAt: string | null;
  endDate: string;
  frozenDaysUsed: number;
}

/**
 * Toggles freeze state while enforcing max freeze days per plan/gym policy.
 */
export function calculateFreezeToggle(
  member: Member,
  maxFreezeDays: number,
  referenceDate: string = todayIso(),
): FreezeResult {
  if (member.frozenAt) {
    const daysFrozenNow = Math.max(0, diffDays(referenceDate, member.frozenAt));
    const newEndDate = addDaysIso(member.endDate, daysFrozenNow);
    return {
      ok: true,
      frozenAt: null,
      endDate: newEndDate,
      frozenDaysUsed: member.frozenDaysUsed + daysFrozenNow,
    };
  }

  const daysLeft = diffDays(member.endDate, referenceDate);
  if (daysLeft <= 0) {
    return {
      ok: false,
      error: 'لا يمكن تجميد اشتراك منتهي',
      frozenAt: null,
      endDate: member.endDate,
      frozenDaysUsed: member.frozenDaysUsed,
    };
  }

  if (maxFreezeDays > 0 && member.frozenDaysUsed >= maxFreezeDays) {
    return {
      ok: false,
      error: `تم استهلاك الحد الأقصى للتجميد (${maxFreezeDays} يوم)`,
      frozenAt: null,
      endDate: member.endDate,
      frozenDaysUsed: member.frozenDaysUsed,
    };
  }

  return {
    ok: true,
    frozenAt: referenceDate,
    endDate: member.endDate,
    frozenDaysUsed: member.frozenDaysUsed,
  };
}
