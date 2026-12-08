import { describe, expect, it } from 'vitest';
import { INVITE_WHATSAPP_NUMBER, INVITE_WHATSAPP_URL, normalizeTrialCode } from './trialInvites.shared';

describe('WhatsApp beta invitations', () => {
  it('uses the confirmed mobile WhatsApp number', () => {
    expect(INVITE_WHATSAPP_NUMBER).toBe('5585998095050');
    expect(INVITE_WHATSAPP_URL).toContain('https://wa.me/5585998095050');
    expect(decodeURIComponent(INVITE_WHATSAPP_URL)).toContain('ROBÔ');
  });
  it('accepts a 128-bit opaque code only', () => {
    const code = 'CSV-' + 'ab'.repeat(16);
    expect(normalizeTrialCode('  ' + code + '  ')).toBe('CSV-' + 'AB'.repeat(16));
    expect(normalizeTrialCode('CSV-1234')).toBeNull();
    expect(normalizeTrialCode('CSV-' + 'FF'.repeat(17))).toBeNull();
    expect(normalizeTrialCode('CSV-' + 'ZZ'.repeat(16))).toBeNull();
    expect(normalizeTrialCode('')).toBeNull();
  });
});
