import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { doc, getDoc, writeBatch } from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from '@/config/firebase';
import type {
  AttendanceRecord,
  Booking,
  ClassSession,
  Expense,
  Gym,
  Member,
  MonthlyStats,
  Payment,
  Plan,
  Shift,
  StaffMember,
  UserProfile,
  UserRole,
} from '@/domain/models/types';
import { todayIso } from '@/domain/services/dateUtils';
import { FirestoreGymRepository } from '@/infrastructure/firestore/firestoreGymRepository';
import type { IGymRepository } from '@/infrastructure/gymRepository';
import { LocalDemoRepository } from '@/infrastructure/local/localDemoRepository';

interface AppContextValue {
  isDemoMode: boolean;
  loadingAuth: boolean;
  user: UserProfile | null;
  gym: Gym | null;
  repo: IGymRepository;
  members: Member[];
  plans: Plan[];
  classes: ClassSession[];
  bookings: Booking[];
  todayAttendance: AttendanceRecord[];
  payments: Payment[];
  expenses: Expense[];
  shifts: Shift[];
  monthlyStats: MonthlyStats[];
  staff: StaffMember[];
  activeShift: Shift | null;
  currentMember: Member | null;
  loginFirebase: (email: string, pass: string) => Promise<void>;
  registerOwnerFirebase: (
    email: string,
    pass: string,
    name: string,
    gymName: string,
  ) => Promise<void>;
  loginDemoAs: (role: UserRole, memberId?: string) => void;
  logout: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const isDemoMode = !isFirebaseConfigured;
  const repo = useMemo<IGymRepository>(
    () => (db ? new FirestoreGymRepository(db) : new LocalDemoRepository()),
    [],
  );

  const [loadingAuth, setLoadingAuth] = useState(!isDemoMode);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [gym, setGym] = useState<Gym | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [classes, setClasses] = useState<ClassSession[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [todayAttendance, setTodayAttendance] = useState<AttendanceRecord[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [monthlyStats, setMonthlyStats] = useState<MonthlyStats[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);

  useEffect(() => {
    if (isDemoMode || !auth || !db) return;
    return onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setUser(null);
        setGym(null);
        setLoadingAuth(false);
        return;
      }
      const snap = await getDoc(doc(db!, 'users', fbUser.uid));
      if (snap.exists()) {
        setUser(snap.data() as UserProfile);
      } else {
        setUser({
          uid: fbUser.uid,
          email: fbUser.email ?? '',
          displayName: fbUser.displayName ?? 'مستخدم',
          gymId: null,
          role: null,
          createdAt: new Date().toISOString(),
        });
      }
      setLoadingAuth(false);
    });
  }, [isDemoMode]);

  useEffect(() => {
    if (!user?.gymId || !user.role) {
      return;
    }
    const gymId = user.gymId;
    let cancelled = false;
    repo.getGym(gymId).then((g) => {
      if (!cancelled) setGym(g);
    });

    const unsubs: Array<() => void> = [
      repo.subscribePlans(gymId, setPlans),
      repo.subscribeClasses(gymId, setClasses),
      repo.subscribeBookings(gymId, setBookings),
      repo.subscribeMembers(gymId, setMembers),
    ];

    if (user.role === 'owner' || user.role === 'receptionist') {
      unsubs.push(
        repo.subscribeTodayAttendance(gymId, todayIso(), setTodayAttendance),
        repo.subscribePayments(gymId, setPayments),
        repo.subscribeExpenses(gymId, setExpenses),
        repo.subscribeShifts(gymId, setShifts),
      );
    }

    if (user.role === 'owner') {
      unsubs.push(
        repo.subscribeMonthlyStats(gymId, setMonthlyStats),
        repo.subscribeStaff(gymId, setStaff),
      );
    }

    return () => {
      cancelled = true;
      unsubs.forEach((u) => u());
    };
  }, [user?.gymId, user?.role, repo]);

  const loginFirebase = async (email: string, pass: string) => {
    if (!auth) throw new Error('Firebase غير مفعل');
    await signInWithEmailAndPassword(auth, email, pass);
  };

  const registerOwnerFirebase = async (
    email: string,
    pass: string,
    name: string,
    gymName: string,
  ) => {
    if (!auth || !db) throw new Error('Firebase غير مفعل');
    const cred = await createUserWithEmailAndPassword(auth, email, pass);
    await updateProfile(cred.user, { displayName: name });

    const gymRef = doc(db, 'gyms', `gym_${cred.user.uid.slice(0, 8)}`);
    const nowIso = new Date().toISOString();
    const newGym: Gym = {
      id: gymRef.id,
      name: gymName,
      ownerUid: cred.user.uid,
      inviteCode: crypto.randomUUID().slice(0, 8).toUpperCase(),
      settings: {
        cancelHours: 2,
        expiringDays: 7,
        countryCode: '20',
        currency: 'ج.م',
        defaultMaxFreezeDays: 14,
      },
      createdAt: nowIso,
    };

    const profile: UserProfile = {
      uid: cred.user.uid,
      email,
      displayName: name,
      gymId: gymRef.id,
      role: 'owner',
      createdAt: nowIso,
    };

    const staffDoc: StaffMember = {
      uid: cred.user.uid,
      email,
      name,
      role: 'owner',
      active: true,
      createdAt: nowIso,
    };

    const batch = writeBatch(db);
    batch.set(gymRef, newGym);
    batch.set(doc(db, 'gyms', gymRef.id, 'staff', cred.user.uid), staffDoc);
    batch.set(doc(db, 'users', cred.user.uid), profile);
    await batch.commit();
    setUser(profile);
  };

  const loginDemoAs = (role: UserRole, memberId?: string) => {
    setUser({
      uid: role === 'member' ? `demo-m-${memberId}` : `demo-${role}`,
      email: `${role}@gympro.local`,
      displayName:
        role === 'owner' ? 'صاحب الجيم' : role === 'receptionist' ? 'موظف الاستقبال' : 'متدرب',
      gymId: 'demo-gym',
      role,
      memberId: memberId ?? null,
      createdAt: new Date().toISOString(),
    });
  };

  const logout = async () => {
    if (auth && !isDemoMode) {
      await signOut(auth);
    }
    setUser(null);
    setGym(null);
  };

  const activeShift = useMemo(() => shifts.find((s) => s.status === 'open') ?? null, [shifts]);

  const currentMember = useMemo(
    () => (user?.memberId ? (members.find((m) => m.id === user.memberId) ?? null) : null),
    [members, user],
  );

  return (
    <AppContext.Provider
      value={{
        isDemoMode,
        loadingAuth,
        user,
        gym,
        repo,
        members,
        plans,
        classes,
        bookings,
        todayAttendance,
        payments,
        expenses,
        shifts,
        monthlyStats,
        staff,
        activeShift,
        currentMember,
        loginFirebase,
        registerOwnerFirebase,
        loginDemoAs,
        logout,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
