export type UserRole = 'owner' | 'receptionist' | 'coach' | 'member' | 'super_admin';

export type GymStatus = 'pending' | 'trial' | 'active' | 'suspended';

export type GymTier = 'basic' | 'advanced';

export interface GymFeatures {
  coach: boolean;
  branches: boolean;
}

export type PlanType = 'duration' | 'sessions';

export type PaymentMethod = 'cash' | 'vodafone_cash' | 'instapay' | 'card';

export type BookingStatus = 'booked' | 'waitlist' | 'attended' | 'noshow' | 'cancelled';

export interface GymSettings {
  cancelHours: number;
  expiringDays: number;
  countryCode: string; // e.g. '20' for Egypt
  currency: string; // e.g. 'ج.م'
  defaultMaxFreezeDays: number;
}

export interface Gym {
  id: string;
  name: string;
  ownerUid: string;
  inviteCode: string;
  settings: GymSettings;
  createdAt: string;
  // Platform (SaaS) lifecycle fields — optional so gym documents written
  // before the platform layer existed keep loading; see platformService
  // for the legacy defaults (status 'active', tier 'advanced').
  status?: GymStatus;
  tier?: GymTier;
  features?: GymFeatures;
  trialEndsAt?: string | null;
  subscriptionEndsAt?: string | null;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  gymId: string | null;
  role: UserRole | null;
  memberId?: string | null;
  createdAt: string;
}

export interface StaffMember {
  uid: string;
  email: string;
  name: string;
  role: Extract<UserRole, 'owner' | 'receptionist' | 'coach'>;
  active: boolean;
  createdAt: string;
}

export interface Plan {
  id: string;
  name: string;
  type: PlanType;
  days: number;
  sessionsCount: number; // Used when type === 'sessions'
  price: number;
  maxFreezeDays: number;
  archived: boolean;
  createdAt: string;
}

export interface Member {
  id: string;
  name: string;
  phone: string;
  planId: string;
  planName: string;
  planType: PlanType;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  remainingSessions: number | null;
  frozenAt: string | null; // YYYY-MM-DD
  frozenDaysUsed: number;
  debtAmount: number; // Remaining unpaid balance (الآجل)
  qrToken: string;
  archived: boolean;
  uid?: string | null; // Linked Firebase Auth UID if member registered
  createdAt: string;
}

export interface ClassSession {
  id: string;
  name: string;
  dayOfWeek: number; // 0 (Sunday) - 6 (Saturday)
  time: string; // HH:MM
  capacity: number;
  coachId?: string | null;
  coachName?: string | null;
  archived: boolean;
  createdAt: string;
}

export interface Booking {
  id: string;
  memberId: string;
  memberName: string;
  classId: string;
  className: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  status: BookingStatus;
  createdAt: string;
}

export interface AttendanceRecord {
  id: string;
  memberId: string;
  memberName: string;
  date: string; // YYYY-MM-DD
  timestamp: string; // ISO-8601
  method: 'qr' | 'manual';
  recordedByUid: string;
  // True only on the single daily record that consumed a session from a sessions plan.
  sessionDeducted: boolean;
}

export type PaymentKind = 'subscription' | 'debt_settlement' | 'reversal';

export interface Payment {
  id: string;
  memberId: string;
  memberName: string;
  planId: string;
  planName: string;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  method: PaymentMethod;
  date: string; // YYYY-MM-DD
  shiftId: string | null;
  recordedByUid: string;
  recordedByName: string;
  voided: boolean;
  voidReason?: string | null;
  kind: PaymentKind;
  // Set only when kind === 'reversal': id of the voided payment this entry cancels out.
  reversesPaymentId?: string | null;
  createdAt: string;
}

export type AuditAction = 'payment.void' | 'shift.close';

export interface AuditLogEntry {
  id: string;
  actorUid: string;
  actorName: string;
  action: AuditAction;
  entityId: string;
  details: string;
  createdAt: string;
}

export interface Expense {
  id: string;
  title: string;
  category: 'rent' | 'utilities' | 'salaries' | 'maintenance' | 'other';
  amount: number;
  date: string; // YYYY-MM-DD
  shiftId: string | null;
  recordedByUid: string;
  recordedByName: string;
  createdAt: string;
}

export interface Shift {
  id: string;
  openedByUid: string;
  openedByName: string;
  openedAt: string;
  openingCash: number;
  closedAt: string | null;
  closedByUid: string | null;
  expectedCash: number;
  actualCash: number | null;
  status: 'open' | 'closed';
  notes?: string;
}

export interface MonthlyStats {
  monthKey: string; // YYYY-MM
  totalRevenue: number;
  totalExpenses: number;
  paymentsCount: number;
  newMembersCount: number;
  attendanceCount: number;
}
