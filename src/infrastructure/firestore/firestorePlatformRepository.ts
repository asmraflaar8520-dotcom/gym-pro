import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
  type Firestore,
} from 'firebase/firestore';
import type { Gym } from '@/domain/models/types';
import type { IPlatformRepository } from '../platformRepository';

export class FirestorePlatformRepository implements IPlatformRepository {
  constructor(private readonly db: Firestore) {}

  subscribeGyms(onData: (gyms: Gym[]) => void): () => void {
    const q = query(collection(this.db, 'gyms'), orderBy('createdAt', 'desc'), limit(200));
    return onSnapshot(q, (snap) => onData(snap.docs.map((d) => d.data() as Gym)));
  }

  async updateGymPlatform(gymId: string, patch: Partial<Gym>): Promise<void> {
    await updateDoc(doc(this.db, 'gyms', gymId), { ...patch });
  }

  async isPlatformAdmin(uid: string): Promise<boolean> {
    // Platform operators are registered out-of-band: the mere existence of
    // a platformAdmins/{uid} document marks the user as a super admin.
    // The security rules let a signed-in user read only their own entry.
    const snap = await getDoc(doc(this.db, 'platformAdmins', uid));
    return snap.exists();
  }

  async registerDemoGym(): Promise<Gym> {
    // Firebase gyms self-register through AppContext.registerOwnerFirebase,
    // which creates the gym document (status 'pending') in the same batch.
    throw new Error('تسجيل الجيمات التجريبي متاح في وضع العرض المحلي فقط');
  }
}
