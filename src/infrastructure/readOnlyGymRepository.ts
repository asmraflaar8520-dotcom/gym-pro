import type { IGymRepository } from './gymRepository';

export const READ_ONLY_MESSAGE = 'وضع القراءة فقط — جدّد اشتراك الجيم للمتابعة';

async function rejectMutation(): Promise<never> {
  throw new Error(READ_ONLY_MESSAGE);
}

/**
 * Wraps a gym repository so every mutating method rejects with a clear
 * Arabic message while reads and subscriptions delegate untouched. Used
 * when a gym's subscription has lapsed into the read-only state: the UI
 * stays fully browsable, but nothing can be written until renewal.
 */
export function withReadOnlyGuard(repo: IGymRepository): IGymRepository {
  return {
    getGym: (gymId) => repo.getGym(gymId),
    updateGymSettings: rejectMutation,
    updateGymFeatures: rejectMutation,

    subscribeMembers: (gymId, onData) => repo.subscribeMembers(gymId, onData),
    createMemberWithPayment: rejectMutation,
    renewMemberWithPayment: rejectMutation,
    updateMember: rejectMutation,
    payMemberDebt: rejectMutation,

    subscribePlans: (gymId, onData) => repo.subscribePlans(gymId, onData),
    savePlan: rejectMutation,

    subscribeClasses: (gymId, onData) => repo.subscribeClasses(gymId, onData),
    saveClass: rejectMutation,

    subscribeBookings: (gymId, onData) => repo.subscribeBookings(gymId, onData),
    createBooking: rejectMutation,
    updateBookingStatus: rejectMutation,

    subscribeTodayAttendance: (gymId, date, onData) =>
      repo.subscribeTodayAttendance(gymId, date, onData),
    recordAttendance: rejectMutation,

    subscribePayments: (gymId, onData) => repo.subscribePayments(gymId, onData),
    voidPayment: rejectMutation,

    subscribeExpenses: (gymId, onData) => repo.subscribeExpenses(gymId, onData),
    addExpense: rejectMutation,

    subscribeShifts: (gymId, onData) => repo.subscribeShifts(gymId, onData),
    openShift: rejectMutation,
    closeShift: rejectMutation,

    subscribeMonthlyStats: (gymId, onData) => repo.subscribeMonthlyStats(gymId, onData),

    subscribeStaff: (gymId, onData) => repo.subscribeStaff(gymId, onData),
    upsertStaff: rejectMutation,
  };
}
