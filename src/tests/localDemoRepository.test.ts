import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { IGymRepository } from '@/infrastructure/gymRepository';

/** Minimal in-memory stand-in for the Web Storage API the demo repos use. */
class MemoryStorage {
  private data = new Map<string, string>();

  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }

  removeItem(key: string): void {
    this.data.delete(key);
  }

  clear(): void {
    this.data.clear();
  }
}

// The demo repositories run against localStorage, which the node test
// environment does not provide. Each test gets a fresh storage AND fresh
// module instances (the platform registry caches gyms at module level),
// so a "fresh repository" below behaves like a real page reload.
beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('localStorage', new MemoryStorage());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function loadDemoRepo(): Promise<IGymRepository> {
  const { LocalDemoRepository } = await import('@/infrastructure/local/localDemoRepository');
  return new LocalDemoRepository();
}

describe('LocalDemoRepository feature toggles (platform overlay)', () => {
  it('persists an owner feature toggle so a fresh read through the overlay sees it', async () => {
    const repo = await loadDemoRepo();
    await repo.updateGymFeatures('demo-gym', { coach: false, branches: true });

    const fresh = await loadDemoRepo();
    const gym = await fresh.getGym('demo-gym');

    expect(gym?.features).toEqual({ coach: false, branches: true });
  });

  it('reflects the latest toggle when features are changed twice', async () => {
    const repo = await loadDemoRepo();
    await repo.updateGymFeatures('demo-gym', { coach: false, branches: true });
    await repo.updateGymFeatures('demo-gym', { coach: true, branches: false });

    const fresh = await loadDemoRepo();
    const gym = await fresh.getGym('demo-gym');

    expect(gym?.features).toEqual({ coach: true, branches: false });
  });
});
