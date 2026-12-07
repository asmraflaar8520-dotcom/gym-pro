import { describe, expect, it } from 'vitest';
import {
  buildWhatsAppUrl,
  isValidPhone,
  matchesMemberSearch,
  normalizeArabic,
} from '@/domain/validators/inputValidators';

describe('inputValidators', () => {
  it('normalizes Arabic hamza and ta marbuta for search', () => {
    expect(normalizeArabic('أحمد')).toBe('احمد');
    expect(normalizeArabic('سارة')).toBe('ساره');
    expect(matchesMemberSearch({ name: 'إبراهيم عادل', phone: '01012345678' }, 'ابراهيم')).toBe(
      true,
    );
    expect(matchesMemberSearch({ name: 'سارة علي', phone: '01098765432' }, '010987')).toBe(true);
  });

  it('validates Egyptian and international phone numbers', () => {
    expect(isValidPhone('01012345678', '20')).toBe(true);
    expect(isValidPhone('01912345678', '20')).toBe(false);
    expect(isValidPhone('+966501234567', '966')).toBe(true);
  });

  it('builds valid WhatsApp URLs with dynamic country codes', () => {
    const url = buildWhatsAppUrl('01012345678', '20', 'مرحباً');
    expect(url).toContain('https://wa.me/201012345678?text=');
  });
});
