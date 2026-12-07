import type { Gym, GymFeatures, GymStatus, GymTier } from '../models/types';

/**
 * SaaS platform lifecycle rules — pure functions over the Gym document.
 *
 * A gym moves: pending → trial (14 days) → active (paid, 30-day cycles).
 * After a trial or a paid period ends there are GRACE_DAYS of full access;
 * past the grace window the gym drops to read-only until it is renewed.
 * Gym documents written before the platform layer have no status/tier, and
 * are treated as active + advanced so existing gyms never lose access.
 */

export const TRIAL_DAYS = 14;
export const GRACE_DAYS = 7;
export const SUBSCRIPTION_CYCLE_DAYS = 30;

const MS_PER_DAY = 86_400_000;

export const TIER_FEATURES: Record<GymTier, GymFeatures> = {
  basic: { coach: false, branches: false },
  advanced: { coach: true, branches: true },
};

export type GymAccess = 'pending' | 'suspended' | 'readonly' | 'full';

export function gymTier(gym: Gym): GymTier {
  return gym.tier ?? 'advanced';
}

export function gymStatus(gym: Gym): GymStatus {
  return gym.status ?? 'active';
}

/**
 * The features a gym can actually use: the tier sets the ceiling, and the
 * owner's own toggles (gym.features) can only turn things off within it.
 */
export function effectiveFeatures(gym: Gym): GymFeatures {
  const ceiling = TIER_FEATURES[gymTier(gym)];
  return {
    coach: ceiling.coach && (gym.features?.coach ?? ceiling.coach),
    branches: ceiling.branches && (gym.features?.branches ?? ceiling.branches),
  };
}

/** Full access through the deadline plus the grace window, then read-only. */
function accessAfterDeadline(deadlineIso: string, now: Date): GymAccess {
  const deadline = new Date(deadlineIso).getTime();
  if (Number.isNaN(deadline)) return 'full';
  const graceEndsAt = deadline + GRACE_DAYS * MS_PER_DAY;
  return now.getTime() <= graceEndsAt ? 'full' : 'readonly';
}

export function gymAccess(gym: Gym, now: Date): GymAccess {
  const status = gymStatus(gym);
  if (status === 'pending') return 'pending';
  if (status === 'suspended') return 'suspended';
  if (status === 'trial') {
    return gym.trialEndsAt ? accessAfterDeadline(gym.trialEndsAt, now) : 'full';
  }
  // status === 'active'
  return gym.subscriptionEndsAt ? accessAfterDeadline(gym.subscriptionEndsAt, now) : 'full';
}

/** Patch applied by a platform admin when activating a pending gym. */
export function activationPatch(now: Date): Partial<Gym> {
  return {
    status: 'trial',
    trialEndsAt: new Date(now.getTime() + TRIAL_DAYS * MS_PER_DAY).toISOString(),
    subscriptionEndsAt: null,
  };
}

/**
 * Patch for a paid renewal: extends the subscription by one cycle from
 * whichever is later — now, or the current paid-up end — and clears any
 * leftover trial marker.
 */
export function subscriptionExtensionPatch(gym: Gym, now: Date): Partial<Gym> {
  const currentEnd = gym.subscriptionEndsAt ? new Date(gym.subscriptionEndsAt).getTime() : NaN;
  const base = Number.isNaN(currentEnd) ? now.getTime() : Math.max(now.getTime(), currentEnd);
  return {
    status: 'active',
    subscriptionEndsAt: new Date(base + SUBSCRIPTION_CYCLE_DAYS * MS_PER_DAY).toISOString(),
    trialEndsAt: null,
  };
}
