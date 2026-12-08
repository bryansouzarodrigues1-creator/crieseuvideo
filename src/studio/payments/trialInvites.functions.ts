import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

const enabled = () => process.env.ENABLE_STUDIO_INVITES === 'true';
export const INVITE_WHATSAPP_NUMBER = '5585998095050';
export const INVITE_WHATSAPP_URL =
  'https://wa.me/5585998095050?text=' +
  encodeURIComponent('Olá! Comentei ROBÔ e quero um código de teste do CrieSeuVídeo.');

export function normalizeTrialCode(value: string) {
  const code = value.trim().toUpperCase();
  return /^CSV-[A-F0-9]{32}$/.test(code) ? code : null;
}
export async function digestTrialCode(code: string) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code));
  return Array.from(new Uint8Array(hash), (v) => v.toString(16).padStart(2, '0')).join('');
}
export function makeTrialCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return 'CSV-' + Array.from(bytes, (v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
}

export async function readTrialStatus(userId: string) {
  if (!enabled()) return { hasTrial: false, trialUsed: false, invitationsActive: false };
  const { billingDb } = await import('./billing.server');
  const [trial, use] = await Promise.all([
    billingDb.from('csv_trial_invites').select('code_hash').eq('redeemed_user_id', userId).maybeSingle(),
    billingDb.from('studio_ai_state').select('kind').eq('id', 'editorial-beta:user:' + userId).maybeSingle(),
  ]);
  // The preview must fail closed if the migration has not been installed.
  if (trial.error || use.error) return { hasTrial: false, trialUsed: false, invitationsActive: false };
  return { hasTrial: !!trial.data, trialUsed: !!use.data, invitationsActive: true };
}

export const issueStudioTrialCode = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((value) => z.object({ requestId: z.string().uuid() }).parse(value))
  .handler(async ({ context }) => {
    const { billingDb, isStudioOperator } = await import('./billing.server');
    if (!enabled() || !isStudioOperator(context.userId))
      return { error: 'A emissão de convites está desativada ou você não é administrador.' };
    const code = makeTrialCode();
    const codeHash = await digestTrialCode(code);
    const { error } = await billingDb.from('csv_trial_invites').insert({
      code_hash: codeHash,
      created_by: context.userId,
      expires_at: new Date(Date.now() + 72 * 3600 * 1000).toISOString(),
    });
    if (error) return { error: 'Não foi possível registrar o convite no banco oficial.' };
    return { code, expiresInHours: 72 };
  });

export const redeemStudioTrialCode = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((value) => z.object({ code: z.string().min(1).max(128) }).parse(value))
  .handler(async ({ context, data }) => {
    if (!enabled()) return { error: 'Convites ainda não disponíveis.' };
    const { billingDb } = await import('./billing.server');
    const code = normalizeTrialCode(data.code);
    if (!code) return { error: 'Formato do código inválido.' };
    const hash = await digestTrialCode(code);
    const { data: status, error } = await billingDb.rpc('csv_redeem_trial_invite', {
      p_user: context.userId, p_hash: hash,
    });
    if (error) return { error: 'Não foi possível validar o código no banco oficial.' };
    if (status === 'accepted') return { accepted: true };
    const messages: Record<string,string> = {
      already_account: 'Esta conta já resgatou um convite.',
      rate_limited: 'Muitas tentativas. Tente novamente mais tarde.',
      unauthorized: 'Entre com uma conta Google válida.',
    };
    return { error: messages[String(status)] ?? 'Código inválido, expirado ou já utilizado.' };
  });
