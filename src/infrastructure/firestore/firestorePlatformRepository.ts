import {
  collection,
  doc,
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

  async registerDemoGym(): Promise<Gym> {
    // Firebase gyms self-register through AppContext.registerOwnerFirebase,
    // which creates the gym document (status 'pending') in the same batch.
    throw new Error('تسجيل الجيمات التجريبي متاح في وضع العرض المحلي فقط');
  }
}
