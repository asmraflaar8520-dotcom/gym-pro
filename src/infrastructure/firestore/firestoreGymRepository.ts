import {
  collection,
  doc,
  getDoc,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import type {
  AttendanceRecord,
  Booking,
  ClassSession,
  Expense,
  Gym,
  GymSettings,
  Member,
  MonthlyStats,
  Payment,
  PaymentMethod,
  Plan,
  Shift,
  StaffMember,
} from '@/domain/models/types';
import { addDaysIso, currentMonthKey, todayIso } from '@/domain/services/dateUtils';
import { calculateRenewal } from '@/domain/services/subscriptionService';
import type { CreateMemberPayload, IGymRepository, RenewMemberPayload } from '../gymRepository';

export class FirestoreGymRepository implements IGymRepository {
  constructor(private readonly db: Firestore) {}

  private gymCol(gymId: string, sub: string) {
    return collection(this.db, 'gyms', gymId, sub);
  }

  private gymDoc(gymId: string, sub: string, id: string) {
    return doc(this.db, 'gyms', gymId, sub, id);
  }

  async getGym(gymId: string): Promise<Gym | null> {
    const snap = await getDoc(doc(this.db, 'gyms', gymId));
    return snap.exists() ? (snap.data() as Gym) : null;
  }

  async updateGymSettings(gymId: string, settings: GymSettings): Promise<void> {
    await updateDoc(doc(this.db, 'gyms', gymId), { settings });
  }

  subscribeMembers(gymId: string, onData: (members: Member[]) => void): () => void {
    const q = query(this.gymCol(gymId, 'members'), orderBy('createdAt', 'desc'), limit(500));
    return onSnapshot(q, (snap) => onData(snap.docs.map((d) => d.data() as Member)));
  }

  async createMemberWithPayment(gymId: string, payload: CreateMemberPayload): Promise<Member> {
    const today = todayIso();
    const nowIso = new Date().toISOString();
    const memberRef = doc(this.gymCol(gymId, 'members'));
    const paymentRef = doc(this.gymCol(gymId, 'payments'));
    const monthKey = currentMonthKey();
    const statsRef = this.gymDoc(gymId, 'monthlyStats', monthKey);

    const remaining = Math.max(0, payload.plan.price - payload.paidAmount);
    const member: Member = {
      id: memberRef.id,
      name: payload.name,
      phone: payload.phone,
      planId: payload.plan.id,
      planName: payload.plan.name,
      planType: payload.plan.type,
      startDate: today,
      endDate: addDaysIso(today, payload.plan.days),
      remainingSessions: payload.plan.type === 'sessions' ? payload.plan.sessionsCount : null,
      frozenAt: null,
      frozenDaysUsed: 0,
      debtAmount: remaining,
      qrToken: `GYMPRO-${memberRef.id}-${crypto.randomUUID().slice(0, 6)}`,
      archived: false,
      createdAt: nowIso,
    };

    const payment: Payment = {
      id: paymentRef.id,
      memberId: member.id,
      memberName: member.name,
      planId: payload.plan.id,
      planName: payload.plan.name,
      totalAmount: payload.plan.price,
      paidAmount: payload.paidAmount,
      remainingAmount: remaining,
      method: payload.method,
      date: today,
      shiftId: payload.shiftId,
      recordedByUid: payload.recordedByUid,
      recordedByName: payload.recordedByName,
      voided: false,
      createdAt: nowIso,
    };

    const batch = writeBatch(this.db);
    batch.set(memberRef, member);
    batch.set(paymentRef, payment);
    batch.set(
      statsRef,
      {
        monthKey,
        totalRevenue: increment(payload.paidAmount),
        totalExpenses: increment(0),
        paymentsCount: increment(1),
        newMembersCount: increment(1),
        attendanceCount: increment(0),
      },
      { merge: true },
    );
    await batch.commit();
    return member;
  }

  async renewMemberWithPayment(gymId: string, payload: RenewMemberPayload): Promise<void> {
    const today = todayIso();
    const nowIso = new Date().toISOString();
    const updated = calculateRenewal(payload.member, payload.plan, today);
    const remaining = Math.max(0, payload.plan.price - payload.paidAmount);
    const paymentRef = doc(this.gymCol(gymId, 'payments'));
    const monthKey = currentMonthKey();
    const statsRef = this.gymDoc(gymId, 'monthlyStats', monthKey);

    const payment: Payment = {
      id: paymentRef.id,
      memberId: payload.member.id,
      memberName: payload.member.name,
      planId: payload.plan.id,
      planName: payload.plan.name,
      totalAmount: payload.plan.price,
      paidAmount: payload.paidAmount,
      remainingAmount: remaining,
      method: payload.method,
      date: today,
      shiftId: payload.shiftId,
      recordedByUid: payload.recordedByUid,
      recordedByName: payload.recordedByName,
      voided: false,
      createdAt: nowIso,
    };

    const batch = writeBatch(this.db);
    batch.update(this.gymDoc(gymId, 'members', payload.member.id), {
      ...updated,
      debtAmount: increment(remaining),
    });
    batch.set(paymentRef, payment);
    batch.set(
      statsRef,
      {
        monthKey,
        totalRevenue: increment(payload.paidAmount),
        totalExpenses: increment(0),
        paymentsCount: increment(1),
        newMembersCount: increment(0),
        attendanceCount: increment(0),
      },
      { merge: true },
    );
    await batch.commit();
  }

  async updateMember(gymId: string, memberId: string, patch: Partial<Member>): Promise<void> {
    await updateDoc(this.gymDoc(gymId, 'members', memberId), patch);
  }

  async payMemberDebt(
    gymId: string,
    member: Member,
    amount: number,
    method: PaymentMethod,
    shiftId: string | null,
    recordedByUid: string,
    recordedByName: string,
  ): Promise<void> {
    const nowIso = new Date().toISOString();
    const newDebt = Math.max(0, member.debtAmount - amount);
    const paymentRef = doc(this.gymCol(gymId, 'payments'));
    const monthKey = currentMonthKey();

    const batch = writeBatch(this.db);
    batch.update(this.gymDoc(gymId, 'members', member.id), { debtAmount: newDebt });
    batch.set(paymentRef, {
      id: paymentRef.id,
      memberId: member.id,
      memberName: member.name,
      planId: member.planId,
      planName: `سداد متبقي (${member.planName})`,
      totalAmount: amount,
      paidAmount: amount,
      remainingAmount: 0,
      method,
      date: todayIso(),
      shiftId,
      recordedByUid,
      recordedByName,
      voided: false,
      createdAt: nowIso,
    } satisfies Payment);
    batch.set(
      this.gymDoc(gymId, 'monthlyStats', monthKey),
      {
        monthKey,
        totalRevenue: increment(amount),
        totalExpenses: increment(0),
        paymentsCount: increment(1),
        newMembersCount: increment(0),
        attendanceCount: increment(0),
      },
      { merge: true },
    );
    await batch.commit();
  }

  subscribePlans(gymId: string, onData: (plans: Plan[]) => void): () => void {
    const q = query(this.gymCol(gymId, 'plans'), limit(100));
    return onSnapshot(q, (snap) => onData(snap.docs.map((d) => d.data() as Plan)));
  }

  async savePlan(
    gymId: string,
    plan: Omit<Plan, 'id' | 'createdAt'>,
    existingId?: string,
  ): Promise<void> {
    if (existingId) {
      await updateDoc(this.gymDoc(gymId, 'plans', existingId), plan);
    } else {
      const ref = doc(this.gymCol(gymId, 'plans'));
      await setDoc(ref, {
        ...plan,
        id: ref.id,
        createdAt: new Date().toISOString(),
      } satisfies Plan);
    }
  }

  subscribeClasses(gymId: string, onData: (classes: ClassSession[]) => void): () => void {
    const q = query(this.gymCol(gymId, 'classes'), limit(100));
    return onSnapshot(q, (snap) => onData(snap.docs.map((d) => d.data() as ClassSession)));
  }

  async saveClass(
    gymId: string,
    cls: Omit<ClassSession, 'id' | 'createdAt'>,
    existingId?: string,
  ): Promise<void> {
    if (existingId) {
      await updateDoc(this.gymDoc(gymId, 'classes', existingId), cls);
    } else {
      const ref = doc(this.gymCol(gymId, 'classes'));
      await setDoc(ref, {
        ...cls,
        id: ref.id,
        createdAt: new Date().toISOString(),
      } satisfies ClassSession);
    }
  }

  subscribeBookings(gymId: string, onData: (bookings: Booking[]) => void): () => void {
    const q = query(
      this.gymCol(gymId, 'bookings'),
      where('date', '>=', todayIso()),
      orderBy('date', 'asc'),
      limit(300),
    );
    return onSnapshot(q, (snap) => onData(snap.docs.map((d) => d.data() as Booking)));
  }

  async createBooking(gymId: string, booking: Omit<Booking, 'id' | 'createdAt'>): Promise<void> {
    const ref = doc(this.gymCol(gymId, 'bookings'));
    await setDoc(ref, {
      ...booking,
      id: ref.id,
      createdAt: new Date().toISOString(),
    } satisfies Booking);
  }

  async updateBookingStatus(
    gymId: string,
    bookingId: string,
    status: Booking['status'],
  ): Promise<void> {
    await updateDoc(this.gymDoc(gymId, 'bookings', bookingId), { status });
  }

  subscribeTodayAttendance(
    gymId: string,
    date: string,
    onData: (records: AttendanceRecord[]) => void,
  ): () => void {
    const q = query(
      this.gymCol(gymId, 'attendance'),
      where('date', '==', date),
      orderBy('timestamp', 'desc'),
      limit(300),
    );
    return onSnapshot(q, (snap) => onData(snap.docs.map((d) => d.data() as AttendanceRecord)));
  }

  async recordAttendance(
    gymId: string,
    member: Member,
    method: 'qr' | 'manual',
    recordedByUid: string,
  ): Promise<void> {
    const ref = doc(this.gymCol(gymId, 'attendance'));
    const monthKey = currentMonthKey();
    const batch = writeBatch(this.db);
    batch.set(ref, {
      id: ref.id,
      memberId: member.id,
      memberName: member.name,
      date: todayIso(),
      timestamp: new Date().toISOString(),
      method,
      recordedByUid,
    } satisfies AttendanceRecord);

    if (member.planType === 'sessions' && (member.remainingSessions ?? 0) > 0) {
      batch.update(this.gymDoc(gymId, 'members', member.id), {
        remainingSessions: increment(-1),
      });
    }

    batch.set(
      this.gymDoc(gymId, 'monthlyStats', monthKey),
      {
        monthKey,
        totalRevenue: increment(0),
        totalExpenses: increment(0),
        paymentsCount: increment(0),
        newMembersCount: increment(0),
        attendanceCount: increment(1),
      },
      { merge: true },
    );
    await batch.commit();
  }

  subscribePayments(gymId: string, onData: (payments: Payment[]) => void): () => void {
    const q = query(this.gymCol(gymId, 'payments'), orderBy('createdAt', 'desc'), limit(200));
    return onSnapshot(q, (snap) => onData(snap.docs.map((d) => d.data() as Payment)));
  }

  async voidPayment(gymId: string, paymentId: string, reason: string): Promise<void> {
    await updateDoc(this.gymDoc(gymId, 'payments', paymentId), {
      voided: true,
      voidReason: reason,
    });
  }

  subscribeExpenses(gymId: string, onData: (expenses: Expense[]) => void): () => void {
    const q = query(this.gymCol(gymId, 'expenses'), orderBy('createdAt', 'desc'), limit(200));
    return onSnapshot(q, (snap) => onData(snap.docs.map((d) => d.data() as Expense)));
  }

  async addExpense(gymId: string, expense: Omit<Expense, 'id' | 'createdAt'>): Promise<void> {
    const ref = doc(this.gymCol(gymId, 'expenses'));
    const monthKey = currentMonthKey();
    const batch = writeBatch(this.db);
    batch.set(ref, {
      ...expense,
      id: ref.id,
      createdAt: new Date().toISOString(),
    } satisfies Expense);
    batch.set(
      this.gymDoc(gymId, 'monthlyStats', monthKey),
      {
        monthKey,
        totalRevenue: increment(0),
        totalExpenses: increment(expense.amount),
        paymentsCount: increment(0),
        newMembersCount: increment(0),
        attendanceCount: increment(0),
      },
      { merge: true },
    );
    await batch.commit();
  }

  subscribeShifts(gymId: string, onData: (shifts: Shift[]) => void): () => void {
    const q = query(this.gymCol(gymId, 'shifts'), orderBy('openedAt', 'desc'), limit(50));
    return onSnapshot(q, (snap) => onData(snap.docs.map((d) => d.data() as Shift)));
  }

  async openShift(gymId: string, uid: string, name: string, openingCash: number): Promise<Shift> {
    const ref = doc(this.gymCol(gymId, 'shifts'));
    const shift: Shift = {
      id: ref.id,
      openedByUid: uid,
      openedByName: name,
      openedAt: new Date().toISOString(),
      openingCash,
      closedAt: null,
      closedByUid: null,
      expectedCash: openingCash,
      actualCash: null,
      status: 'open',
    };
    await setDoc(ref, shift);
    return shift;
  }

  async closeShift(
    gymId: string,
    shiftId: string,
    closedByUid: string,
    expectedCash: number,
    actualCash: number,
    notes?: string,
  ): Promise<void> {
    await updateDoc(this.gymDoc(gymId, 'shifts', shiftId), {
      status: 'closed',
      closedAt: new Date().toISOString(),
      closedByUid,
      expectedCash,
      actualCash,
      notes: notes ?? '',
    });
  }

  subscribeMonthlyStats(gymId: string, onData: (stats: MonthlyStats[]) => void): () => void {
    const q = query(this.gymCol(gymId, 'monthlyStats'), orderBy('monthKey', 'desc'), limit(12));
    return onSnapshot(q, (snap) => onData(snap.docs.map((d) => d.data() as MonthlyStats)));
  }

  subscribeStaff(gymId: string, onData: (staff: StaffMember[]) => void): () => void {
    const q = query(this.gymCol(gymId, 'staff'), limit(50));
    return onSnapshot(q, (snap) => onData(snap.docs.map((d) => d.data() as StaffMember)));
  }

  async upsertStaff(gymId: string, staff: StaffMember): Promise<void> {
    await setDoc(this.gymDoc(gymId, 'staff', staff.uid), staff, { merge: true });
  }
}
