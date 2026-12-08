import { createFileRoute } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { issueStudioTrialCode } from '@/studio/payments/trialInvites.functions';
import { INVITE_WHATSAPP_URL } from '@/studio/payments/trialInvites.shared';

export const Route = createFileRoute('/admin/convites')({
  ssr: false,
  component: InviteAdmin,
  head: () => ({ meta: [
    { title: 'Convites de teste | CrieSeuVídeo' },
    { name: 'robots', content: 'noindex, nofollow' },
  ] }),
});
function InviteAdmin() {
  const issue = useServerFn(issueStudioTrialCode);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const create = async () => {
    if (busy) return;
    setBusy(true); setCode(''); setError('');
    try {
      const result = await issue({ data: { requestId: crypto.randomUUID() } });
      if (!result.code) throw new Error(result.error || 'Não autorizado.');
      setCode(result.code);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível emitir código.');
    } finally { setBusy(false); }
  };
  return <main className="min-h-dvh bg-background text-foreground p-6">
    <section className="max-w-md mx-auto space-y-5">
      <a className="text-sm underline" href="/estudio">Voltar ao estúdio / entrar com Google</a>
      <h1 className="text-2xl font-bold">Convites privados — CrieSeuVídeo</h1>
      <p className="text-sm text-muted-foreground">Somente operadores configurados no servidor podem emitir códigos. Cada código vence em 72 horas, só pode ser resgatado uma vez e libera uma direção 2D rápida por conta.</p>
      <Button onClick={() => void create()} disabled={busy}>{busy ? 'Emitindo…' : 'Criar um código de teste'}</Button>
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {code && <div className="border rounded-lg p-4 space-y-3">
        <p className="font-semibold">Código criado. Copie agora; não será mostrado novamente.</p>
        <code className="block break-all" aria-label="Código de convite">{code}</code>
        <Button variant="outline" type="button" onClick={() => navigator.clipboard.writeText(code)}>Copiar código</Button>
        <p className="text-xs">Envie manualmente pelo WhatsApp para a pessoa que pediu ROBÔ.</p>
        <a className="underline text-sm" target="_blank" rel="noopener noreferrer" href={INVITE_WHATSAPP_URL}>Abrir WhatsApp de atendimento</a>
      </div>}
    </section>
  </main>;
}
