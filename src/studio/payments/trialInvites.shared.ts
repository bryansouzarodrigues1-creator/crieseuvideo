/** Public invitation instructions; no secrets or redeemable codes live here. */
export const INVITE_WHATSAPP_NUMBER = '5585998095050'; // +55 85 9 9809-5050
export const INVITE_WHATSAPP_URL =
  'https://wa.me/' + INVITE_WHATSAPP_NUMBER + '?text=' +
  encodeURIComponent('Olá! Comentei ROBÔ e quero um código de teste do CrieSeuVídeo.');

export function normalizeTrialCode(value: string): string | null {
  const code = value.trim().toUpperCase();
  return /^CSV-[A-F0-9]{32}$/.test(code) ? code : null;
}
