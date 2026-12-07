import { describe, expect, it } from 'vitest';
import type { GymSettings, Member, Plan } from '@/domain/models/types';
import {
  calculateFreezeToggle,
  calculateRenewal,
  canMemberAccessGym,
  getMemberStatus,
} from '@/domain/services/subscriptionService';

const settings: GymSettings = {
  cancelHours: 2,
  expiringDays: 7,
  countryCode: '20',
  currency: 'ج.م',
  defaultMaxFreezeDays: 14,
};

const baseMember: Member = {
  id: 'm1',
  name: 'أحمد سامي',
  phone: '01012345678',
  planId: 'p1',
  planName: 'شهري',
  planType: 'duration',
  startDate: '2026-11-01',
  endDate: '2026-12-01',
  remainingSessions: null,
  frozenAt: null,
  frozenDaysUsed: 0,
  debtAmount: 0,
  qrToken: 'tok-1',
  archived: false,
  createdAt: '2026-11-01T10:00:00Z',
};

const monthlyPlan: Plan = {
  id: 'p1',
  name: 'شهري',
  type: 'duration',
  days: 30,
  sessionsCount: 0,
  price: 400,
  maxFreezeDays: 7,
  archived: false,
  createdAt: '2026-11-01T00:00:00Z',
};

describe('subscriptionService', () => {
  it('classifies active, soon, expired, and frozen statuses accurately', () => {
    expect(getMemberStatus(baseMember, settings, '2026-11-10').key).toBe('active');
    expect(getMemberStatus(baseMember, settings, '2026-11-26').key).toBe('soon');
    expect(getMemberStatus(baseMember, settings, '2026-12-05').key).toBe('expired');

    const frozenMember: Member = { ...baseMember, frozenAt: '2026-11-15' };
    const frozenStatus = getMemberStatus(frozenMember, settings, '2026-11-28');
    expect(frozenStatus.key).toBe('frozen');
    expect(frozenStatus.daysLeft).toBe(16);
    expect(canMemberAccessGym(frozenMember, settings, '2026-11-28')).toBe(false);
  });

  it('preserves remaining days and clears frozenAt when renewing a frozen member', () => {
    // Frozen on Nov 21 with endDate Dec 1 -> 10 days remaining
    const frozenMember: Member = { ...baseMember, frozenAt: '2026-11-21' };
    const renewed = calculateRenewal(frozenMember, monthlyPlan, '2026-11-29');

    expect(renewed.frozenAt).toBeNull();
    // 10 remaining + 30 new = 40 days from Nov 29 -> 2027-01-08
    expect(renewed.endDate).toBe('2027-01-08');
  });

  it('adds sessions on session-based plan renewal and detects depletion', () => {
    const ptPlan: Plan = {
      id: 'pt1',
      name: '12 حصة PT',
      type: 'sessions',
      days: 60,
      sessionsCount: 12,
      price: 1500,
      maxFreezeDays: 14,
      archived: false,
      createdAt: '2026-11-01T00:00:00Z',
    };
    const renewed = calculateRenewal(
      { ...baseMember, endDate: '2026-11-20', remainingSessions: 2 },
      ptPlan,
      '2026-11-29',
    );
    expect(renewed.remainingSessions).toBe(14);
    expect(renewed.planType).toBe('sessions');

    const depletedMember: Member = {
      ...baseMember,
      planType: 'sessions',
      remainingSessions: 0,
    };
    expect(getMemberStatus(depletedMember, settings, '2026-11-10').key).toBe('depleted');
  });

  it('enforces max freeze days and shifts endDate properly upon unfreeze', () => {
    const freezeStart = calculateFreezeToggle(baseMember, 14, '2026-11-15');
    expect(freezeStart.ok).toBe(true);
    expect(freezeStart.frozenAt).toBe('2026-11-15');

    const unfreeze = calculateFreezeToggle(
      { ...baseMember, frozenAt: '2026-11-15' },
      14,
      '2026-11-20',
    );
    expect(unfreeze.ok).toBe(true);
    expect(unfreeze.frozenAt).toBeNull();
    expect(unfreeze.endDate).toBe('2026-12-06');
    expect(unfreeze.frozenDaysUsed).toBe(5);

    const exceeded = calculateFreezeToggle({ ...baseMember, frozenDaysUsed: 14 }, 14, '2026-11-21');
    expect(exceeded.ok).toBe(false);
  });
});
