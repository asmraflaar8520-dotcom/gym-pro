import {
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import type {
  AttendanceRecord,
  AuditLogEntry,
  Booking,
  ClassSession,
  Expense,
  Gym,
  GymFeatures,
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
import { computeMemberDebt } from '@/domain/services/ledgerService';
import { calculateRenewal } from '@/domain/services/subscriptionService';
import type { CreateMemberPayload, IGymRepository, RenewMemberPayload } from '../gymRepository';

/** gyms/{gymId}/sessionCounters/{classId}_{date} — transactional seat counter. */
interface SessionCounter {
  classId: string;
  date: string;
  bookedCount: number;
}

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

  async updateGymFeatures(gymId: string, features: GymFeatures): Promise<void> {
    await updateDoc(doc(this.db, 'gyms', gymId), { features });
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
      kind: 'subscription',
      reversesPaymentId: null,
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
      kind: 'subscription',
      reversesPaymentId: null,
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
      kind: 'debt_settlement',
      reversesPaymentId: null,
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
    const classRef = this.gymDoc(gymId, 'classes', booking.classId);
    const counterRef = this.gymDoc(gymId, 'sessionCounters', `${booking.classId}_${booking.date}`);
    const createdAt = new Date().toISOString();

    // Race-proof backstop: the web SDK's transactions can only read single
    // documents, so capacity is enforced through a per-session counter doc
    // that is read and incremented inside the same transaction. Two
    // simultaneous bookings for the last seat cannot both land as 'booked':
    // the loser is written as 'waitlist' instead.
    await runTransaction(this.db, async (tx) => {
      let status = booking.status;
      if (status === 'booked') {
        const classSnap = await tx.get(classRef);
        const counterSnap = await tx.get(counterRef);
        const bookedCount = counterSnap.exists()
          ? (counterSnap.data() as SessionCounter).bookedCount
          : 0;
        if (classSnap.exists() && bookedCount >= (classSnap.data() as ClassSession).capacity) {
          status = 'waitlist';
        }
        if (status === 'booked') {
          tx.set(
            counterRef,
            {
              classId: booking.classId,
              date: booking.date,
              bookedCount: bookedCount + 1,
            } satisfies SessionCounter,
            { merge: true },
          );
        }
      }
      tx.set(ref, { ...booking, status, id: ref.id, createdAt } satisfies Booking);
    });
  }

  async updateBookingStatus(
    gymId: string,
    bookingId: string,
    status: Booking['status'],
  ): Promise<void> {
    const bookingRef = this.gymDoc(gymId, 'bookings', bookingId);

    // Keeps the session counter in step with the booking's status: entering
    // 'booked' takes a seat, leaving it frees one.
    await runTransaction(this.db, async (tx) => {
      const bookingSnap = await tx.get(bookingRef);
      if (!bookingSnap.exists()) return;
      const booking = bookingSnap.data() as Booking;
      if (booking.status === status) return;

      const affectsCounter = booking.status === 'booked' || status === 'booked';
      let counterRef: ReturnType<typeof this.gymDoc> | null = null;
      let bookedCount = 0;
      if (affectsCounter) {
        counterRef = this.gymDoc(gymId, 'sessionCounters', `${booking.classId}_${booking.date}`);
        const counterSnap = await tx.get(counterRef);
        bookedCount = counterSnap.exists() ? (counterSnap.data() as SessionCounter).bookedCount : 0;
      }

      tx.update(bookingRef, { status });
      if (counterRef) {
        tx.set(
          counterRef,
          {
            classId: booking.classId,
            date: booking.date,
            bookedCount: status === 'booked' ? bookedCount + 1 : Math.max(0, bookedCount - 1),
          } satisfies SessionCounter,
          { merge: true },
        );
      }
    });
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
    const today = todayIso();
    const monthKey = currentMonthKey();
    const attendanceRef = doc(this.gymCol(gymId, 'attendance'));
    // Deterministic daily marker: its existence inside the transaction proves
    // the member's first entry of the day was already processed, so a sessions
    // pack can never be charged twice in one day — even from two devices.
    const markerRef = this.gymDoc(gymId, 'attendanceDaily', `${member.id}_${today}`);
    const memberRef = this.gymDoc(gymId, 'members', member.id);
    const statsRef = this.gymDoc(gymId, 'monthlyStats', monthKey);

    await runTransaction(this.db, async (tx) => {
      const markerSnap = await tx.get(markerRef);
      const firstEntryOfDay = !markerSnap.exists();
      const sessionDeducted =
        firstEntryOfDay && member.planType === 'sessions' && (member.remainingSessions ?? 0) > 0;

      if (firstEntryOfDay) {
        tx.set(markerRef, {
          memberId: member.id,
          date: today,
          sessionDeducted,
          createdAt: new Date().toISOString(),
        });
      }

      tx.set(attendanceRef, {
        id: attendanceRef.id,
        memberId: member.id,
        memberName: member.name,
        date: today,
        timestamp: new Date().toISOString(),
        method,
        recordedByUid,
        sessionDeducted,
      } satisfies AttendanceRecord);

      if (sessionDeducted) {
        tx.update(memberRef, { remainingSessions: increment(-1) });
      }

      tx.set(
        statsRef,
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
    });
  }

  subscribePayments(gymId: string, onData: (payments: Payment[]) => void): () => void {
    const q = query(this.gymCol(gymId, 'payments'), orderBy('createdAt', 'desc'), limit(200));
    return onSnapshot(q, (snap) => onData(snap.docs.map((d) => d.data() as Payment)));
  }

  /**
   * Voiding never edits history: in one transaction the original payment is
   * flagged voided, an append-only reversal entry cancels it out in the
   * ledger, the member's debt is recomputed from the ledger, the original
   * month's stats are backed out, and an audit entry records who did it.
   */
  async voidPayment(
    gymId: string,
    paymentId: string,
    reason: string,
    recordedByUid: string,
    recordedByName: string,
  ): Promise<void> {
    const paymentRef = this.gymDoc(gymId, 'payments', paymentId);
    const reversalRef = doc(this.gymCol(gymId, 'payments'));
    const auditRef = doc(this.gymCol(gymId, 'auditLog'));

    await runTransaction(this.db, async (tx) => {
      const paymentSnap = await tx.get(paymentRef);
      if (!paymentSnap.exists()) {
        throw new Error('الدفعة المطلوب إلغاؤها غير موجودة');
      }
      const original = paymentSnap.data() as Payment;
      if (original.voided) {
        throw new Error('هذه الدفعة ملغاة بالفعل ولا يمكن إلغاؤها مرة أخرى');
      }
      if (original.kind === 'reversal') {
        throw new Error('لا يمكن إلغاء قيد عكسي؛ فهو نفسه قيد تصحيحي');
      }

      const memberRef = this.gymDoc(gymId, 'members', original.memberId);
      // The web SDK cannot run queries inside a transaction, so the member's
      // payments are read with a plain query here (re-executed on every
      // transaction retry) while the payment doc itself is read — and the
      // double-void guard enforced — transactionally above.
      const memberPaymentsQuery = query(
        this.gymCol(gymId, 'payments'),
        where('memberId', '==', original.memberId),
      );
      const memberPaymentsSnap = await getDocs(memberPaymentsQuery);
      const memberPayments = memberPaymentsSnap.docs.map((d) => d.data() as Payment);
      const newDebt = computeMemberDebt(
        memberPayments.map((p) => (p.id === paymentId ? { ...p, voided: true } : p)),
        original.memberId,
      );

      const nowIso = new Date().toISOString();
      const reversal: Payment = {
        id: reversalRef.id,
        memberId: original.memberId,
        memberName: original.memberName,
        planId: original.planId,
        planName: original.planName,
        totalAmount: -original.totalAmount,
        paidAmount: -original.paidAmount,
        remainingAmount: -original.remainingAmount,
        method: original.method,
        date: original.date,
        shiftId: original.shiftId,
        recordedByUid,
        recordedByName,
        voided: false,
        voidReason: null,
        kind: 'reversal',
        reversesPaymentId: original.id,
        createdAt: nowIso,
      };

      const monthKey = original.date.slice(0, 7);
      const auditEntry: AuditLogEntry = {
        id: auditRef.id,
        actorUid: recordedByUid,
        actorName: recordedByName,
        action: 'payment.void',
        entityId: original.id,
        details: `إلغاء دفعة بمبلغ ${original.paidAmount} للعضو ${original.memberName}. السبب: ${reason}`,
        createdAt: nowIso,
      };

      tx.update(paymentRef, { voided: true, voidReason: reason });
      tx.set(reversalRef, reversal);
      tx.update(memberRef, { debtAmount: newDebt });
      tx.set(
        this.gymDoc(gymId, 'monthlyStats', monthKey),
        {
          monthKey,
          totalRevenue: increment(-original.paidAmount),
          totalExpenses: increment(0),
          paymentsCount: increment(-1),
          newMembersCount: increment(0),
          attendanceCount: increment(0),
        },
        { merge: true },
      );
      tx.set(auditRef, auditEntry);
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
    const auditRef = doc(this.gymCol(gymId, 'auditLog'));
    const staffSnap = await getDoc(this.gymDoc(gymId, 'staff', closedByUid));
    const actorName = staffSnap.exists() ? (staffSnap.data() as StaffMember).name : closedByUid;

    const auditEntry: AuditLogEntry = {
      id: auditRef.id,
      actorUid: closedByUid,
      actorName,
      action: 'shift.close',
      entityId: shiftId,
      details: `تقفيل وردية: المتوقع في الدرج ${expectedCash} والفعلي ${actualCash}`,
      createdAt: new Date().toISOString(),
    };

    const batch = writeBatch(this.db);
    batch.update(this.gymDoc(gymId, 'shifts', shiftId), {
      status: 'closed',
      closedAt: new Date().toISOString(),
      closedByUid,
      expectedCash,
      actualCash,
      notes: notes ?? '',
    });
    batch.set(auditRef, auditEntry);
    await batch.commit();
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
