import type { Gym, GymFeatures, GymSettings, GymStatus, GymTier } from '@/domain/models/types';
import type { IPlatformRepository } from '../platformRepository';

const PLATFORM_STORAGE_KEY = 'gympro-platform-v1';

const DEFAULT_SETTINGS: GymSettings = {
  cancelHours: 2,
  expiringDays: 7,
  countryCode: '20',
  currency: 'ج.م',
  defaultMaxFreezeDays: 14,
};

const DAY_MS = 86_400_000;

function seedGyms(): Gym[] {
  const nowIso = new Date().toISOString();
  return [
    {
      id: 'demo-gym',
      name: 'جيم الأبطال',
      ownerUid: 'demo-owner',
      inviteCode: 'DEMO',
      settings: { ...DEFAULT_SETTINGS },
      createdAt: nowIso,
      status: 'active',
      tier: 'advanced',
      features: { coach: true, branches: true },
      trialEndsAt: null,
      subscriptionEndsAt: null,
    },
    {
      id: 'gym-nile',
      name: 'جيم النيل',
      ownerUid: 'demo-owner-nile',
      inviteCode: 'NILE2026',
      settings: { ...DEFAULT_SETTINGS },
      createdAt: nowIso,
      status: 'pending',
      tier: 'basic',
      features: { coach: false, branches: false },
      trialEndsAt: null,
      subscriptionEndsAt: null,
    },
    {
      id: 'gym-sahara',
      name: 'جيم الصحراء',
      ownerUid: 'demo-owner-sahara',
      inviteCode: 'SAHARA26',
      settings: { ...DEFAULT_SETTINGS },
      createdAt: nowIso,
      status: 'trial',
      tier: 'basic',
      features: { coach: false, branches: false },
      trialEndsAt: new Date(Date.now() + 5 * DAY_MS).toISOString(),
      subscriptionEndsAt: null,
    },
  ];
}

let cachedGyms: Gym[] | null = null;

function loadGyms(): Gym[] {
  if (cachedGyms) return cachedGyms;
  try {
    const raw = localStorage.getItem(PLATFORM_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Gym[];
      if (Array.isArray(parsed)) {
        cachedGyms = parsed;
        return cachedGyms;
      }
    }
  } catch {
    // Corrupted storage falls through to a fresh seed.
  }
  cachedGyms = seedGyms();
  saveGyms(cachedGyms);
  return cachedGyms;
}

function saveGyms(gyms: Gym[]): void {
  cachedGyms = gyms;
  try {
    localStorage.setItem(PLATFORM_STORAGE_KEY, JSON.stringify(gyms));
  } catch {
    // Storage unavailable (private mode/quota): the in-memory copy above
    // stays authoritative for the rest of this session.
  }
}

/** The platform-owned fields of a gym, as stored in the platform registry. */
export interface PlatformGymOverlay {
  status?: GymStatus;
  tier?: GymTier;
  features?: GymFeatures;
  trialEndsAt?: string | null;
  subscriptionEndsAt?: string | null;
}

/**
 * Reads the platform fields for one gym straight from the platform store.
 * LocalDemoRepository.getGym uses this so super-admin lifecycle actions on
 * the demo gym take effect inside the gym app after re-login/reload.
 * Returns null when the platform store has no entry for the gym.
 */
export function readPlatformGymOverlay(gymId: string): PlatformGymOverlay | null {
  try {
    const gym = loadGyms().find((g) => g.id === gymId);
    if (!gym) return null;
    return {
      status: gym.status,
      tier: gym.tier,
      features: gym.features,
      trialEndsAt: gym.trialEndsAt,
      subscriptionEndsAt: gym.subscriptionEndsAt,
    };
  } catch {
    return null;
  }
}

/**
 * Writes a gym's feature toggles back into the platform store. The
 * platform registry is the single source of truth for platform-owned
 * fields — readPlatformGymOverlay overlays them onto the demo store on
 * every getGym — so a toggle that only updated the demo store would be
 * silently reverted on the next read. No-op when the gym has no entry
 * in the platform registry.
 */
export function persistPlatformGymFeatures(gymId: string, features: GymFeatures): void {
  const gyms = loadGyms();
  if (!gyms.some((g) => g.id === gymId)) return;
  saveGyms(gyms.map((g) => (g.id === gymId ? { ...g, features } : g)));
}

export class LocalDemoPlatformRepository implements IPlatformRepository {
  private listeners = new Set<() => void>();

  subscribeGyms(onData: (gyms: Gym[]) => void): () => void {
    const emit = () => onData(loadGyms());
    this.listeners.add(emit);
    emit();
    return () => {
      this.listeners.delete(emit);
    };
  }

  private notify() {
    this.listeners.forEach((fn) => fn());
  }

  async updateGymPlatform(gymId: string, patch: Partial<Gym>): Promise<void> {
    const gyms = loadGyms().map((g) => (g.id === gymId ? { ...g, ...patch } : g));
    saveGyms(gyms);
    this.notify();
  }

  // The demo registry has no platformAdmins collection; the demo super
  // admin is created by the demo login, never through this check.
  async isPlatformAdmin(): Promise<boolean> {
    return false;
  }

  // The demo registry has no owner-profile store yet, so the owner name from
  // the registration form is accepted by the interface but not persisted.
  async registerDemoGym(gymName: string): Promise<Gym> {
    const gym: Gym = {
      id: `gym_${crypto.randomUUID().slice(0, 8)}`,
      name: gymName,
      ownerUid: `demo-owner-${crypto.randomUUID().slice(0, 6)}`,
      inviteCode: crypto.randomUUID().slice(0, 8).toUpperCase(),
      settings: { ...DEFAULT_SETTINGS },
      createdAt: new Date().toISOString(),
      status: 'pending',
      tier: 'advanced',
      features: { coach: true, branches: true },
      trialEndsAt: null,
      subscriptionEndsAt: null,
    };
    saveGyms([...loadGyms(), gym]);
    this.notify();
    return gym;
  }
}
