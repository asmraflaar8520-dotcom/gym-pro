import type { Gym } from '@/domain/models/types';

/**
 * Registry of every gym on the platform. Used by the super-admin console
 * (list + lifecycle actions) and by the demo-mode registration form.
 * Firebase gyms register through AppContext.registerOwnerFirebase instead,
 * so registerDemoGym is only implemented by the local demo repository.
 */
export interface IPlatformRepository {
  subscribeGyms(onData: (gyms: Gym[]) => void): () => void;
  updateGymPlatform(gymId: string, patch: Partial<Gym>): Promise<void>;
  registerDemoGym(gymName: string, ownerName: string): Promise<Gym>;
}
