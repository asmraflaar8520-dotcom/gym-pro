import type {
  AttendanceRecord,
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

export interface CreateMemberPayload {
  name: string;
  phone: string;
  plan: Plan;
  paidAmount: number;
  method: PaymentMethod;
  shiftId: string | null;
  recordedByUid: string;
  recordedByName: string;
}

export interface RenewMemberPayload {
  member: Member;
  plan: Plan;
  paidAmount: number;
  method: PaymentMethod;
  shiftId: string | null;
  recordedByUid: string;
  recordedByName: string;
}

export interface IGymRepository {
  getGym(gymId: string): Promise<Gym | null>;
  updateGymSettings(gymId: string, settings: GymSettings): Promise<void>;
  updateGymFeatures(gymId: string, features: GymFeatures): Promise<void>;

  subscribeMembers(gymId: string, onData: (members: Member[]) => void): () => void;
  createMemberWithPayment(gymId: string, payload: CreateMemberPayload): Promise<Member>;
  renewMemberWithPayment(gymId: string, payload: RenewMemberPayload): Promise<void>;
  updateMember(gymId: string, memberId: string, patch: Partial<Member>): Promise<void>;
  payMemberDebt(
    gymId: string,
    member: Member,
    amount: number,
    method: PaymentMethod,
    shiftId: string | null,
    recordedByUid: string,
    recordedByName: string,
  ): Promise<void>;

  subscribePlans(gymId: string, onData: (plans: Plan[]) => void): () => void;
  savePlan(gymId: string, plan: Omit<Plan, 'id' | 'createdAt'>, existingId?: string): Promise<void>;

  subscribeClasses(gymId: string, onData: (classes: ClassSession[]) => void): () => void;
  saveClass(
    gymId: string,
    cls: Omit<ClassSession, 'id' | 'createdAt'>,
    existingId?: string,
  ): Promise<void>;

  subscribeBookings(gymId: string, onData: (bookings: Booking[]) => void): () => void;
  createBooking(gymId: string, booking: Omit<Booking, 'id' | 'createdAt'>): Promise<void>;
  updateBookingStatus(gymId: string, bookingId: string, status: Booking['status']): Promise<void>;

  subscribeTodayAttendance(
    gymId: string,
    date: string,
    onData: (records: AttendanceRecord[]) => void,
  ): () => void;
  recordAttendance(
    gymId: string,
    member: Member,
    method: 'qr' | 'manual',
    recordedByUid: string,
  ): Promise<void>;

  subscribePayments(gymId: string, onData: (payments: Payment[]) => void): () => void;
  voidPayment(
    gymId: string,
    paymentId: string,
    reason: string,
    recordedByUid: string,
    recordedByName: string,
  ): Promise<void>;

  subscribeExpenses(gymId: string, onData: (expenses: Expense[]) => void): () => void;
  addExpense(gymId: string, expense: Omit<Expense, 'id' | 'createdAt'>): Promise<void>;

  subscribeShifts(gymId: string, onData: (shifts: Shift[]) => void): () => void;
  openShift(gymId: string, uid: string, name: string, openingCash: number): Promise<Shift>;
  closeShift(
    gymId: string,
    shiftId: string,
    closedByUid: string,
    expectedCash: number,
    actualCash: number,
    notes?: string,
  ): Promise<void>;

  subscribeMonthlyStats(gymId: string, onData: (stats: MonthlyStats[]) => void): () => void;

  subscribeStaff(gymId: string, onData: (staff: StaffMember[]) => void): () => void;
  upsertStaff(gymId: string, staff: StaffMember): Promise<void>;
}
