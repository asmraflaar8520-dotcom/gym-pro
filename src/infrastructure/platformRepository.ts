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
  /**
   * True when a platformAdmins/{uid} entry exists for this user. Only the
   * Firestore implementation can answer this — the demo registry keeps no
   * admin registry, since its super admin comes from the demo login.
   */
  isPlatformAdmin(uid: string): Promise<boolean>;
}
