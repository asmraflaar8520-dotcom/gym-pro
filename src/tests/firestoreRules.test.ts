import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Structural guards over firestore.rules (no emulator): these assert the
 * security invariants the strict ledger depends on stay present in the rules
 * text, so an accidental edit cannot silently reopen a hole.
 */
const rawRules = readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8');
const rules = rawRules.replace(/\s+/g, ' ');

/** Returns the rules text of one match block, from its marker to the next match. */
function section(marker: string): string {
  const start = rules.indexOf(marker);
  expect(start, `section ${marker} should exist`).toBeGreaterThanOrEqual(0);
  const rest = rules.slice(start + marker.length);
  const next = rest.indexOf('match /');
  return next === -1 ? rest : rest.slice(0, next);
}

describe('firestore.rules — strict ledger invariants', () => {
  it('never allows deleting a payment', () => {
    expect(section('match /payments/{paymentId}')).toContain('allow delete: if false');
  });

  it('keeps the audit log append-only: owner reads, nobody updates or deletes', () => {
    const audit = section('match /auditLog/{entryId}');
    expect(audit).toContain('allow read: if isGymOwner(gymId)');
    expect(audit).toContain('allow update, delete: if false');
    // Entries must be recorded under the acting staff member's own uid.
    expect(audit).toContain('request.resource.data.actorUid == request.auth.uid');
  });

  it('restricts member users to cancelling only their own bookings', () => {
    const bookings = section('match /bookings/{bookingId}');
    expect(bookings).toContain('resource.data.memberId == authMemberId()');
    expect(bookings).toContain("request.resource.data.status == 'cancelled'");
    // And members may only create bookings for themselves.
    expect(bookings).toContain('request.resource.data.memberId == authMemberId()');
  });

  it('keeps attendance creation staff-only', () => {
    const attendance = section('match /attendance/{attendanceId}');
    expect(attendance).toContain('allow create: if isGymStaff(gymId)');
    expect(attendance).not.toContain('isGymMemberUser(gymId) && isValidAttendance');
  });

  it('keeps the monthlyStats block owner-readable and staff-writable only', () => {
    const stats = section('match /monthlyStats/{monthKey}');
    expect(stats).toContain('allow read: if isGymOwner(gymId)');
    expect(stats).toContain('allow create, update: if isGymStaff(gymId)');
  });

  it('requires the payment kind field with the ledger enum', () => {
    expect(rules).toContain("data.kind in ['subscription', 'debt_settlement', 'reversal']");
  });

  it('requires sessionDeducted on attendance records', () => {
    expect(rules).toContain('data.sessionDeducted is bool');
  });
});

describe('firestore.rules — platform layer invariants (Phase 2A)', () => {
  it('keeps the platformAdmins registry write-locked', () => {
    const admins = section('match /platformAdmins/{uid}');
    expect(admins).toContain('allow get: if isOwner(uid)');
    expect(admins).toContain('allow list, write: if false');
  });

  it('defines the platform admin helper from the registry collection', () => {
    expect(rules).toContain('function isPlatformAdmin()');
    expect(rules).toContain('documents/platformAdmins/$(request.auth.uid)');
  });

  it('forces self-registered gyms to start pending', () => {
    const gyms = section('match /gyms/{gymId}');
    expect(gyms).toContain("request.resource.data.status == 'pending'");
  });

  it('lets platform admins read gyms and manage their lifecycle fields', () => {
    const gyms = section('match /gyms/{gymId}');
    expect(gyms).toContain('isPlatformAdmin()');
    expect(gyms).toContain('allow update: if isPlatformAdmin()');
  });

  it('restricts owner gym updates to profile fields (no lifecycle self-service)', () => {
    const gyms = section('match /gyms/{gymId}');
    expect(gyms).toContain("'status', 'tier', 'trialEndsAt', 'subscriptionEndsAt'");
  });
});

describe('firestore.rules — registration batch (gym + first staff doc in one commit)', () => {
  it('defines the post-commit ownership helper with getAfter on the gyms path', () => {
    expect(rules).toContain('function isGymOwnerAfter(gymId)');
    expect(rules).toContain(
      'getAfter(/databases/$(database)/documents/gyms/$(gymId)).data.ownerUid == request.auth.uid',
    );
  });

  it('lets staff creation use the post-commit owner check (registration batch)', () => {
    const staff = section('match /staff/{staffUid}');
    expect(staff).toContain('allow create: if (isGymOwner(gymId) || isGymOwnerAfter(gymId)) &&');
  });

  it('keeps staff updates on the pre-commit owner check only', () => {
    const staff = section('match /staff/{staffUid}');
    expect(staff).toContain('allow update: if isGymOwner(gymId) &&');
    const updateRule = staff.slice(staff.indexOf('allow update:'), staff.indexOf('allow delete:'));
    expect(updateRule).not.toContain('isGymOwnerAfter');
  });
});
