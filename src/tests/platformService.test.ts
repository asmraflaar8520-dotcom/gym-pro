import { describe, expect, it } from 'vitest';
import type { Gym } from '@/domain/models/types';
import {
  activationPatch,
  effectiveFeatures,
  gymAccess,
  gymStatus,
  gymTier,
  subscriptionExtensionPatch,
} from '@/domain/services/platformService';

const NOW = new Date('2026-12-07T12:00:00.000Z');
const DAY = 86_400_000;
const iso = (offsetDays: number) => new Date(NOW.getTime() + offsetDays * DAY).toISOString();

function makeGym(overrides: Partial<Gym>): Gym {
  return {
    id: 'g1',
    name: 'جيم تجريبي',
    ownerUid: 'owner-1',
    inviteCode: 'TEST1234',
    settings: {
      cancelHours: 2,
      expiringDays: 7,
      countryCode: '20',
      currency: 'ج.م',
      defaultMaxFreezeDays: 14,
    },
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('legacy gym defaults', () => {
  it('treats a gym without platform fields as active + advanced with full access', () => {
    const gym = makeGym({});
    expect(gymTier(gym)).toBe('advanced');
    expect(gymStatus(gym)).toBe('active');
    expect(gymAccess(gym, NOW)).toBe('full');
    expect(effectiveFeatures(gym)).toEqual({ coach: true, branches: true });
  });
});

describe('gymAccess — status gates', () => {
  it('blocks pending gyms', () => {
    expect(gymAccess(makeGym({ status: 'pending' }), NOW)).toBe('pending');
  });

  it('blocks suspended gyms regardless of dates', () => {
    const gym = makeGym({ status: 'suspended', subscriptionEndsAt: iso(30) });
    expect(gymAccess(gym, NOW)).toBe('suspended');
  });
});

describe('gymAccess — trial lifecycle', () => {
  it('is full before the trial ends', () => {
    const gym = makeGym({ status: 'trial', trialEndsAt: iso(5) });
    expect(gymAccess(gym, NOW)).toBe('full');
  });

  it('stays full inside the 7-day grace window after the trial ends', () => {
    const gym = makeGym({ status: 'trial', trialEndsAt: iso(-3) });
    expect(gymAccess(gym, NOW)).toBe('full');
  });

  it('drops to readonly once the grace window passes', () => {
    const gym = makeGym({ status: 'trial', trialEndsAt: iso(-8) });
    expect(gymAccess(gym, NOW)).toBe('readonly');
  });

  it('is full when a trial gym has no trial end recorded', () => {
    const gym = makeGym({ status: 'trial', trialEndsAt: null });
    expect(gymAccess(gym, NOW)).toBe('full');
  });
});

describe('gymAccess — active subscriptions', () => {
  it('is full with no subscription end (legacy paid gyms)', () => {
    const gym = makeGym({ status: 'active', subscriptionEndsAt: null });
    expect(gymAccess(gym, NOW)).toBe('full');
  });

  it('is full while the subscription is still paid up', () => {
    const gym = makeGym({ status: 'active', subscriptionEndsAt: iso(12) });
    expect(gymAccess(gym, NOW)).toBe('full');
  });

  it('stays full inside the grace window after the subscription lapses', () => {
    const gym = makeGym({ status: 'active', subscriptionEndsAt: iso(-6) });
    expect(gymAccess(gym, NOW)).toBe('full');
  });

  it('drops to readonly after the grace window', () => {
    const gym = makeGym({ status: 'active', subscriptionEndsAt: iso(-20) });
    expect(gymAccess(gym, NOW)).toBe('readonly');
  });
});

describe('effectiveFeatures — tier ceiling AND owner toggles', () => {
  it('gives basic gyms no coach/branches even with no toggles stored', () => {
    expect(effectiveFeatures(makeGym({ tier: 'basic' }))).toEqual({
      coach: false,
      branches: false,
    });
  });

  it('keeps the ceiling: a basic gym cannot toggle coach on', () => {
    const gym = makeGym({ tier: 'basic', features: { coach: true, branches: true } });
    expect(effectiveFeatures(gym)).toEqual({ coach: false, branches: false });
  });

  it('lets an advanced owner toggle a feature off', () => {
    const gym = makeGym({ tier: 'advanced', features: { coach: false, branches: true } });
    expect(effectiveFeatures(gym)).toEqual({ coach: false, branches: true });
  });

  it('defaults advanced gyms to every feature on', () => {
    expect(effectiveFeatures(makeGym({ tier: 'advanced' }))).toEqual({
      coach: true,
      branches: true,
    });
  });
});

describe('activationPatch', () => {
  it('starts a 14-day trial and clears any subscription end', () => {
    const patch = activationPatch(NOW);
    expect(patch.status).toBe('trial');
    expect(patch.trialEndsAt).toBe(iso(14));
    expect(patch.subscriptionEndsAt).toBeNull();
  });
});

describe('subscriptionExtensionPatch', () => {
  it('extends 30 days from now when there is no current end', () => {
    const patch = subscriptionExtensionPatch(makeGym({ status: 'trial' }), NOW);
    expect(patch.status).toBe('active');
    expect(patch.subscriptionEndsAt).toBe(iso(30));
    expect(patch.trialEndsAt).toBeNull();
  });

  it('extends from the current end when it is still in the future', () => {
    const gym = makeGym({ status: 'active', subscriptionEndsAt: iso(10) });
    expect(subscriptionExtensionPatch(gym, NOW).subscriptionEndsAt).toBe(iso(40));
  });

  it('extends from now when the current end already passed', () => {
    const gym = makeGym({ status: 'active', subscriptionEndsAt: iso(-15) });
    expect(subscriptionExtensionPatch(gym, NOW).subscriptionEndsAt).toBe(iso(30));
  });
});
