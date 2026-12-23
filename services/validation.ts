/**
 * Shared validation helpers for Customer Auth, Admin Driver provisioning,
 * and Indian Commercial Driving License (MoRTH/Parivahan format) checks.
 */

const INDIAN_STATE_RTO_CODES = new Set([
  'AN', 'AP', 'AR', 'AS', 'BR', 'CG', 'CH', 'DD', 'DL', 'DN',
  'GA', 'GJ', 'HP', 'HR', 'JH', 'JK', 'KA', 'KL', 'LA', 'LD',
  'MH', 'ML', 'MN', 'MP', 'MZ', 'NL', 'OD', 'OR', 'PB', 'PY',
  'RJ', 'SK', 'TN', 'TR', 'TS', 'UK', 'UP', 'WB',
]);

export function isValidEmail(email: string): boolean {
  const trimmed = (email || '').trim();
  return /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/.test(trimmed);
}

export function validateUsername(username: string): { ok: boolean; normalized: string; error?: string } {
  const clean = (username || '').trim();
  if (clean.length < 3 || clean.length > 30) {
    return { ok: false, normalized: clean, error: 'Username must be between 3 and 30 characters.' };
  }
  if (!/^[a-zA-Z0-9._-]+$/.test(clean)) {
    return { ok: false, normalized: clean, error: 'Username may only contain letters, numbers, dots, underscores, or hyphens.' };
  }
  return { ok: true, normalized: clean };
}

export function validateIndianPhone(phone: string): { ok: boolean; normalized: string; error?: string } {
  const digits = (phone || '').replace(/[\s()-]/g, '').replace(/^\+?91/, '').replace(/^0/, '');
  if (!/^[6-9][0-9]{9}$/.test(digits)) {
    return {
      ok: false,
      normalized: phone.trim(),
      error: 'Enter a valid 10-digit Indian mobile number (e.g. +91 98765 43210).',
    };
  }
  return { ok: true, normalized: `+91 ${digits.slice(0, 5)} ${digits.slice(5)}` };
}

/**
 * Level 1 Official Indian Driving License validation (Parivahan / MoRTH standard):
 * Format: SSRRYYYYNNNNNNN (15 chars alphanumeric without spaces/hyphens)
 *   - SS: Valid Indian State / UT code (e.g., MH, DL, KA, TN)
 *   - RR: 2-digit RTO code (01-99)
 *   - YYYY: 4-digit issue year (1960 - current year)
 *   - NNNNNNN: 7-digit license serial number
 */
export function validateIndianDrivingLicense(dl: string): { ok: boolean; normalized: string; error?: string } {
  const compact = (dl || '').toUpperCase().replace(/[\s-]/g, '');
  if (!/^[A-Z]{2}[0-9]{13}$/.test(compact)) {
    return {
      ok: false,
      normalized: compact,
      error: 'Enter a valid 15-character Indian Driving License (e.g. MH1220200012345 or DL-0420180012345).',
    };
  }

  const stateCode = compact.slice(0, 2);
  if (!INDIAN_STATE_RTO_CODES.has(stateCode)) {
    return {
      ok: false,
      normalized: compact,
      error: `Invalid Indian RTO state prefix "${stateCode}". Example valid prefix: MH, DL, KA, TN.`,
    };
  }

  const rtoDigits = Number(compact.slice(2, 4));
  if (rtoDigits < 1) {
    return {
      ok: false,
      normalized: compact,
      error: 'Invalid RTO district code (must be 01–99).',
    };
  }

  const year = Number(compact.slice(4, 8));
  const currentYear = new Date().getFullYear();
  if (year < 1960 || year > currentYear) {
    return {
      ok: false,
      normalized: compact,
      error: `Invalid Driving License issue year "${year}" (expected 1960–${currentYear}).`,
    };
  }

  return { ok: true, normalized: compact };
}
