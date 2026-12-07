/**
 * Normalizes Arabic text for forgiving search (ignores Hamza variations, Ta Marbuta, Alef Maksura).
 */
export function normalizeArabic(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[\u064B-\u065F]/g, ''); // strip tashkeel
}

export function matchesMemberSearch(
  member: { name: string; phone: string },
  query: string,
): boolean {
  const q = normalizeArabic(query);
  if (!q) return true;
  return normalizeArabic(member.name).includes(q) || member.phone.includes(q);
}

/**
 * Validates phone numbers: Egyptian 01x (11 digits) or international digits (8-15 digits).
 */
export function isValidPhone(phone: string, countryCode = '20'): boolean {
  const cleaned = phone.replace(/[\s\-()]/g, '');
  if (countryCode === '20') {
    return /^01[0125]\d{8}$/.test(cleaned);
  }
  return /^\+?\d{8,15}$/.test(cleaned);
}

/**
 * Safely builds a WhatsApp URL respecting country code without hardcoding Egypt-only prefixes blindly.
 */
export function buildWhatsAppUrl(phone: string, countryCode: string, message: string): string {
  let digits = phone.replace(/\D/g, '');
  const cleanCode = countryCode.replace(/\D/g, '') || '20';
  if (digits.startsWith('0')) {
    digits = cleanCode + digits.slice(1);
  } else if (!digits.startsWith(cleanCode) && digits.length <= 11) {
    digits = cleanCode + digits;
  }
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function validatePositiveNumber(value: number, max = 1_000_000): boolean {
  return Number.isFinite(value) && value > 0 && value <= max;
}

export function validateNonNegativeNumber(value: number, max = 1_000_000): boolean {
  return Number.isFinite(value) && value >= 0 && value <= max;
}
