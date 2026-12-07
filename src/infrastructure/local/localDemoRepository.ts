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
import { decideSessionDeduction } from '@/domain/services/checkinService';
import { addDaysIso, currentMonthKey, todayIso } from '@/domain/services/dateUtils';
import { computeMemberDebt } from '@/domain/services/ledgerService';
import { calculateRenewal } from '@/domain/services/subscriptionService';
import type { CreateMemberPayload, IGymRepository, RenewMemberPayload } from '../gymRepository';
import { persistPlatformGymFeatures, readPlatformGymOverlay } from './localDemoPlatformRepository';

const STORAGE_KEY = 'gympro.v2.demo';

interface DemoStore {
  gym: Gym;
  plans: Plan[];
  members: Member[];
  classes: ClassSession[];
  bookings: Booking[];
  attendance: AttendanceRecord[];
  payments: Payment[];
  expenses: Expense[];
  shifts: Shift[];
  monthlyStats: MonthlyStats[];
  staff: StaffMember[];
  auditLog: AuditLogEntry[];
}

const newId = (prefix: string) => `${prefix}_${crypto.randomUUID().slice(0, 8)}`;

function createSeedStore(): DemoStore {
  const today = todayIso();
  const nowIso = new Date().toISOString();
  const plans: Plan[] = [
    {
      id: 'p1',
      name: 'شهري',
      type: 'duration',
      days: 30,
      sessionsCount: 0,
      price: 450,
      maxFreezeDays: 5,
      archived: false,
      createdAt: nowIso,
    },
    {
      id: 'p2',
      name: '3 شهور',
      type: 'duration',
      days: 90,
      sessionsCount: 0,
      price: 1150,
      maxFreezeDays: 14,
      archived: false,
      createdAt: nowIso,
    },
    {
      id: 'p3',
      name: 'سنوي VIP',
      type: 'duration',
      days: 365,
      sessionsCount: 0,
      price: 3600,
      maxFreezeDays: 30,
      archived: false,
      createdAt: nowIso,
    },
    {
      id: 'p4',
      name: '12 حصة PT',
      type: 'sessions',
      days: 60,
      sessionsCount: 12,
      price: 1800,
      maxFreezeDays: 10,
      archived: false,
      createdAt: nowIso,
    },
  ];

  const seedMembers: Array<[string, string, string, number, number]> = [
    ['أحمد سامي', '01012345678', 'p1', -25, 0],
    ['منى عادل', '01123456789', 'p2', -60, 0],
    ['كريم حسن', '01234567890', 'p1', -32, 150],
    ['سارة علي', '01098765432', 'p3', -100, 0],
    ['يوسف محمود', '01155556666', 'p1', -27, 0],
    ['عمر خالد', '01011112222', 'p4', -5, 0],
  ];

  const members: Member[] = [];
  const payments: Payment[] = [];

  seedMembers.forEach(([name, phone, planId, offset, debt], idx) => {
    const plan = plans.find((p) => p.id === planId)!;
    const startDate = addDaysIso(today, offset);
    const id = `m_${idx + 1}`;
    members.push({
      id,
      name,
      phone,
      planId: plan.id,
      planName: plan.name,
      planType: plan.type,
      startDate,
      endDate: addDaysIso(startDate, plan.days),
      remainingSessions: plan.type === 'sessions' ? plan.sessionsCount : null,
      frozenAt: null,
      frozenDaysUsed: 0,
      debtAmount: debt,
      qrToken: `GYMPRO-${id}-${crypto.randomUUID().slice(0, 6)}`,
      archived: false,
      createdAt: nowIso,
    });
    payments.push({
      id: newId('pay'),
      memberId: id,
      memberName: name,
      planId: plan.id,
      planName: plan.name,
      totalAmount: plan.price,
      paidAmount: plan.price - debt,
      remainingAmount: debt,
      method: 'cash',
      date: startDate,
      shiftId: 'shift_1',
      recordedByUid: 'demo-owner',
      recordedByName: 'إدارة الجيم',
      voided: false,
      kind: 'subscription',
      reversesPaymentId: null,
      createdAt: nowIso,
    });
  });

  const wd = new Date().getDay();
  const classes: ClassSession[] = [
    {
      id: 'c1',
      name: 'كارديو وحرق دهون',
      dayOfWeek: wd,
      time: '18:00',
      capacity: 12,
      archived: false,
      createdAt: nowIso,
    },
    {
      id: 'c2',
      name: 'رفع أثقال متقدم',
      dayOfWeek: (wd + 1) % 7,
      time: '19:00',
      capacity: 10,
      archived: false,
      createdAt: nowIso,
    },
    {
      id: 'c3',
      name: 'يوغا وإطالات',
      dayOfWeek: (wd + 2) % 7,
      time: '17:00',
      capacity: 8,
      archived: false,
      createdAt: nowIso,
    },
    {
      id: 'c4',
      name: 'كروس فيت',
      dayOfWeek: (wd + 3) % 7,
      time: '20:00',
      capacity: 10,
      archived: false,
      createdAt: nowIso,
    },
  ];

  const monthKey = currentMonthKey();
  const totalRevenue = payments.reduce((s, p) => s + p.paidAmount, 0);

  return {
    gym: {
      id: 'demo-gym',
      name: 'جيم الأبطال (نسخة العرض)',
      ownerUid: 'demo-owner',
      inviteCode: 'HERO2026',
      settings: {
        cancelHours: 2,
        expiringDays: 7,
        countryCode: '20',
        currency: 'ج.م',
        defaultMaxFreezeDays: 14,
      },
      createdAt: nowIso,
    },
    plans,
    members,
    classes,
    bookings: [],
    attendance: [],
    payments,
    expenses: [],
    shifts: [
      {
        id: 'shift_1',
        openedByUid: 'demo-owner',
        openedByName: 'إدارة الجيم',
        openedAt: nowIso,
        openingCash: 500,
        closedAt: null,
        closedByUid: null,
        expectedCash: 500 + totalRevenue,
        actualCash: null,
        status: 'open',
      },
    ],
    monthlyStats: [
      {
        monthKey,
        totalRevenue,
        totalExpenses: 0,
        paymentsCount: payments.length,
        newMembersCount: members.length,
        attendanceCount: 0,
      },
    ],
    staff: [
      {
        uid: 'demo-owner',
        email: 'owner@gympro.local',
        name: 'صاحب الجيم (تجريبي)',
        role: 'owner',
        active: true,
        createdAt: nowIso,
      },
    ],
    auditLog: [],
  };
}

export class LocalDemoRepository implements IGymRepository {
  private store: DemoStore;
  private listeners = new Set<() => void>();

  constructor() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      this.store = raw ? (JSON.parse(raw) as DemoStore) : createSeedStore();
    } catch {
      this.store = createSeedStore();
    }
    // Stores persisted by older versions predate the audit log.
    if (!Array.isArray(this.store.auditLog)) {
      this.store.auditLog = [];
    }
    this.persist();
  }

  private persist() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(this.store));
    this.listeners.forEach((fn) => fn());
  }

  private subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    fn();
    return () => this.listeners.delete(fn);
  }

  private bumpMonthlyStat(patch: Partial<MonthlyStats>) {
    this.bumpMonthlyStatFor(currentMonthKey(), patch);
  }

  private bumpMonthlyStatFor(monthKey: string, patch: Partial<MonthlyStats>) {
    let row = this.store.monthlyStats.find((s) => s.monthKey === monthKey);
    if (!row) {
      row = {
        monthKey,
        totalRevenue: 0,
        totalExpenses: 0,
        paymentsCount: 0,
        newMembersCount: 0,
        attendanceCount: 0,
      };
      this.store.monthlyStats.push(row);
    }
    row.totalRevenue += patch.totalRevenue ?? 0;
    row.totalExpenses += patch.totalExpenses ?? 0;
    row.paymentsCount += patch.paymentsCount ?? 0;
    row.newMembersCount += patch.newMembersCount ?? 0;
    row.attendanceCount += patch.attendanceCount ?? 0;
  }

  async getGym(): Promise<Gym | null> {
    // Platform lifecycle fields live in the platform registry, not in the
    // demo store: overlay them so super-admin actions (activate, suspend,
    // tier changes) take effect here after re-login/reload.
    const overlay = readPlatformGymOverlay(this.store.gym.id);
    if (!overlay) return this.store.gym;
    const gym: Gym = { ...this.store.gym };
    if (overlay.status !== undefined) gym.status = overlay.status;
    if (overlay.tier !== undefined) gym.tier = overlay.tier;
    if (overlay.features !== undefined) gym.features = overlay.features;
    if (overlay.trialEndsAt !== undefined) gym.trialEndsAt = overlay.trialEndsAt;
    if (overlay.subscriptionEndsAt !== undefined) {
      gym.subscriptionEndsAt = overlay.subscriptionEndsAt;
    }
    return gym;
  }

  async updateGymSettings(_gymId: string, settings: GymSettings): Promise<void> {
    this.store.gym.settings = settings;
    this.persist();
  }

  async updateGymFeatures(gymId: string, features: GymFeatures): Promise<void> {
    this.store.gym.features = features;
    this.persist();
    // The platform registry owns the platform fields in demo mode and
    // getGym overlays them onto this store, so the toggle must be written
    // there too — otherwise the next read restores the old values.
    persistPlatformGymFeatures(gymId, features);
  }

  subscribeMembers(_gymId: string, onData: (members: Member[]) => void): () => void {
    return this.subscribe(() => onData([...this.store.members]));
  }

  async createMemberWithPayment(_gymId: string, payload: CreateMemberPayload): Promise<Member> {
    const today = todayIso();
    const nowIso = new Date().toISOString();
    const id = newId('m');
    const remaining = Math.max(0, payload.plan.price - payload.paidAmount);
    const member: Member = {
      id,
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
      qrToken: `GYMPRO-${id}-${crypto.randomUUID().slice(0, 6)}`,
      archived: false,
      createdAt: nowIso,
    };
    this.store.members.unshift(member);
    this.store.payments.unshift({
      id: newId('pay'),
      memberId: id,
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
    });
    this.bumpMonthlyStat({
      totalRevenue: payload.paidAmount,
      paymentsCount: 1,
      newMembersCount: 1,
    });
    this.persist();
    return member;
  }

  async renewMemberWithPayment(_gymId: string, payload: RenewMemberPayload): Promise<void> {
    const today = todayIso();
    const nowIso = new Date().toISOString();
    const updated = calculateRenewal(payload.member, payload.plan, today);
    const remaining = Math.max(0, payload.plan.price - payload.paidAmount);

    this.store.members = this.store.members.map((m) =>
      m.id === payload.member.id ? { ...m, ...updated, debtAmount: m.debtAmount + remaining } : m,
    );
    this.store.payments.unshift({
      id: newId('pay'),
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
    });
    this.bumpMonthlyStat({ totalRevenue: payload.paidAmount, paymentsCount: 1 });
    this.persist();
  }

  async updateMember(_gymId: string, memberId: string, patch: Partial<Member>): Promise<void> {
    this.store.members = this.store.members.map((m) =>
      m.id === memberId ? { ...m, ...patch } : m,
    );
    this.persist();
  }

  async payMemberDebt(
    _gymId: string,
    member: Member,
    amount: number,
    method: PaymentMethod,
    shiftId: string | null,
    recordedByUid: string,
    recordedByName: string,
  ): Promise<void> {
    const nowIso = new Date().toISOString();
    const newDebt = Math.max(0, member.debtAmount - amount);
    this.store.members = this.store.members.map((m) =>
      m.id === member.id ? { ...m, debtAmount: newDebt } : m,
    );
    this.store.payments.unshift({
      id: newId('pay'),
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
    });
    this.bumpMonthlyStat({ totalRevenue: amount, paymentsCount: 1 });
    this.persist();
  }

  subscribePlans(_gymId: string, onData: (plans: Plan[]) => void): () => void {
    return this.subscribe(() => onData([...this.store.plans]));
  }

  async savePlan(
    _gymId: string,
    plan: Omit<Plan, 'id' | 'createdAt'>,
    existingId?: string,
  ): Promise<void> {
    if (existingId) {
      this.store.plans = this.store.plans.map((p) => (p.id === existingId ? { ...p, ...plan } : p));
    } else {
      this.store.plans.push({ ...plan, id: newId('p'), createdAt: new Date().toISOString() });
    }
    this.persist();
  }

  subscribeClasses(_gymId: string, onData: (classes: ClassSession[]) => void): () => void {
    return this.subscribe(() => onData([...this.store.classes]));
  }

  async saveClass(
    _gymId: string,
    cls: Omit<ClassSession, 'id' | 'createdAt'>,
    existingId?: string,
  ): Promise<void> {
    if (existingId) {
      this.store.classes = this.store.classes.map((c) =>
        c.id === existingId ? { ...c, ...cls } : c,
      );
    } else {
      this.store.classes.push({ ...cls, id: newId('c'), createdAt: new Date().toISOString() });
    }
    this.persist();
  }

  subscribeBookings(_gymId: string, onData: (bookings: Booking[]) => void): () => void {
    return this.subscribe(() => onData([...this.store.bookings]));
  }

  async createBooking(_gymId: string, booking: Omit<Booking, 'id' | 'createdAt'>): Promise<void> {
    // Same capacity backstop as the Firestore transaction: a 'booked' request
    // that arrives after the class filled up is written as 'waitlist'.
    let status = booking.status;
    if (status === 'booked') {
      const cls = this.store.classes.find((c) => c.id === booking.classId);
      if (cls) {
        const bookedCount = this.store.bookings.filter(
          (b) => b.classId === booking.classId && b.date === booking.date && b.status === 'booked',
        ).length;
        if (bookedCount >= cls.capacity) {
          status = 'waitlist';
        }
      }
    }
    this.store.bookings.unshift({
      ...booking,
      status,
      id: newId('b'),
      createdAt: new Date().toISOString(),
    });
    this.persist();
  }

  async updateBookingStatus(
    _gymId: string,
    bookingId: string,
    status: Booking['status'],
  ): Promise<void> {
    this.store.bookings = this.store.bookings.map((b) =>
      b.id === bookingId ? { ...b, status } : b,
    );
    this.persist();
  }

  subscribeTodayAttendance(
    _gymId: string,
    date: string,
    onData: (records: AttendanceRecord[]) => void,
  ): () => void {
    return this.subscribe(() => onData(this.store.attendance.filter((a) => a.date === date)));
  }

  async recordAttendance(
    _gymId: string,
    member: Member,
    method: 'qr' | 'manual',
    recordedByUid: string,
  ): Promise<void> {
    const date = todayIso();
    const todayRecords = this.store.attendance.filter((a) => a.date === date);
    const sessionDeducted = decideSessionDeduction(todayRecords, member);
    this.store.attendance.unshift({
      id: newId('att'),
      memberId: member.id,
      memberName: member.name,
      date,
      timestamp: new Date().toISOString(),
      method,
      recordedByUid,
      sessionDeducted,
    });
    if (sessionDeducted) {
      this.store.members = this.store.members.map((m) =>
        m.id === member.id ? { ...m, remainingSessions: (m.remainingSessions ?? 1) - 1 } : m,
      );
    }
    this.bumpMonthlyStat({ attendanceCount: 1 });
    this.persist();
  }

  subscribePayments(_gymId: string, onData: (payments: Payment[]) => void): () => void {
    return this.subscribe(() => onData([...this.store.payments]));
  }

  /**
   * Same contract as the Firestore transaction, applied as one in-memory
   * mutation: flag the original voided, append a reversal entry, recompute
   * the member's debt from the ledger, back the original month's stats out,
   * and record an audit entry — then persist once.
   */
  async voidPayment(
    _gymId: string,
    paymentId: string,
    reason: string,
    recordedByUid: string,
    recordedByName: string,
  ): Promise<void> {
    const original = this.store.payments.find((p) => p.id === paymentId);
    if (!original) {
      throw new Error('الدفعة المطلوب إلغاؤها غير موجودة');
    }
    if (original.voided) {
      throw new Error('هذه الدفعة ملغاة بالفعل ولا يمكن إلغاؤها مرة أخرى');
    }
    if (original.kind === 'reversal') {
      throw new Error('لا يمكن إلغاء قيد عكسي؛ فهو نفسه قيد تصحيحي');
    }

    const nowIso = new Date().toISOString();
    this.store.payments = this.store.payments.map((p) =>
      p.id === paymentId ? { ...p, voided: true, voidReason: reason } : p,
    );
    this.store.payments.unshift({
      id: newId('pay'),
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
    });

    const newDebt = computeMemberDebt(this.store.payments, original.memberId);
    this.store.members = this.store.members.map((m) =>
      m.id === original.memberId ? { ...m, debtAmount: newDebt } : m,
    );

    this.bumpMonthlyStatFor(original.date.slice(0, 7), {
      totalRevenue: -original.paidAmount,
      paymentsCount: -1,
    });

    this.store.auditLog.unshift({
      id: newId('audit'),
      actorUid: recordedByUid,
      actorName: recordedByName,
      action: 'payment.void',
      entityId: original.id,
      details: `إلغاء دفعة بمبلغ ${original.paidAmount} للعضو ${original.memberName}. السبب: ${reason}`,
      createdAt: nowIso,
    });

    this.persist();
  }

  subscribeExpenses(_gymId: string, onData: (expenses: Expense[]) => void): () => void {
    return this.subscribe(() => onData([...this.store.expenses]));
  }

  async addExpense(_gymId: string, expense: Omit<Expense, 'id' | 'createdAt'>): Promise<void> {
    this.store.expenses.unshift({
      ...expense,
      id: newId('exp'),
      createdAt: new Date().toISOString(),
    });
    this.bumpMonthlyStat({ totalExpenses: expense.amount });
    this.persist();
  }

  subscribeShifts(_gymId: string, onData: (shifts: Shift[]) => void): () => void {
    return this.subscribe(() => onData([...this.store.shifts]));
  }

  async openShift(_gymId: string, uid: string, name: string, openingCash: number): Promise<Shift> {
    const shift: Shift = {
      id: newId('shift'),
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
    this.store.shifts.unshift(shift);
    this.persist();
    return shift;
  }

  async closeShift(
    _gymId: string,
    shiftId: string,
    closedByUid: string,
    expectedCash: number,
    actualCash: number,
    notes?: string,
  ): Promise<void> {
    this.store.shifts = this.store.shifts.map((s) =>
      s.id === shiftId
        ? {
            ...s,
            status: 'closed',
            closedAt: new Date().toISOString(),
            closedByUid,
            expectedCash,
            actualCash,
            notes,
          }
        : s,
    );
    const actorName = this.store.staff.find((s) => s.uid === closedByUid)?.name ?? closedByUid;
    this.store.auditLog.unshift({
      id: newId('audit'),
      actorUid: closedByUid,
      actorName,
      action: 'shift.close',
      entityId: shiftId,
      details: `تقفيل وردية: المتوقع في الدرج ${expectedCash} والفعلي ${actualCash}`,
      createdAt: new Date().toISOString(),
    });
    this.persist();
  }

  subscribeMonthlyStats(_gymId: string, onData: (stats: MonthlyStats[]) => void): () => void {
    return this.subscribe(() => onData([...this.store.monthlyStats]));
  }

  subscribeStaff(_gymId: string, onData: (staff: StaffMember[]) => void): () => void {
    return this.subscribe(() => onData([...this.store.staff]));
  }

  async upsertStaff(_gymId: string, staff: StaffMember): Promise<void> {
    const exists = this.store.staff.some((s) => s.uid === staff.uid);
    if (exists) {
      this.store.staff = this.store.staff.map((s) => (s.uid === staff.uid ? staff : s));
    } else {
      this.store.staff.push(staff);
    }
    this.persist();
  }
}
