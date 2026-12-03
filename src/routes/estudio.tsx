import { createFileRoute, ClientOnly } from '@tanstack/react-router';
import { lazy, Suspense, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { lovable } from '@/integrations/lovable';
import { Button } from '@/components/ui/button';
import { Clapperboard, ArrowLeft } from 'lucide-react';

const StudioApp = lazy(() => import('@/studio/App'));

export const Route = createFileRoute('/estudio')({
  ssr: false,
  head: () => ({
    meta: [
      { title: 'Estúdio CrieSeuVideo — Login e acesso' },
      { name: 'description', content: 'Entre com sua conta Google para acessar o estúdio CrieSeuVideo.' },
      { property: 'og:title', content: 'Estúdio CrieSeuVideo — Criação por cenas' },
      { property: 'og:description', content: 'Crie, revise e aprove suas cenas animadas no CrieSeuVideo.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary' },
      { name: 'robots', content: 'noindex, nofollow' },
    ],
  }),
  component: StudioAccess,
});

function StudioAccess() {
  const [status, setStatus] = useState<'loading'|'guest'|'authenticated'>('loading');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    supabase.auth.getUser().then(({ data, error: authError }) => {
      if (!mounted) return;
      if (authError && !data.user) setStatus('guest');
      else setStatus(data.user ? 'authenticated' : 'guest');
    }).catch(() => {
      if (mounted) setStatus('guest');
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (mounted) setStatus(session?.user ? 'authenticated' : 'guest');
    });
    return () => { mounted = false; listener.subscription.unsubscribe(); };
  }, []);

  const login = async () => {
    if (busy) return;
    setBusy(true); setError('');
    try {
      const { error: loginError } = await lovable.auth.signInWithOAuth('google', {
        redirect_uri: window.location.origin + '/estudio',
      });
      if (loginError) throw loginError;
    } catch {
      setError('Não foi possível abrir o Google. Tente entrar novamente em alguns instantes.');
    } finally { setBusy(false); }
  };

  if (status === 'authenticated') {
    return <ClientOnly fallback={<div className="studio-loading">Carregando…</div>}>
      <Suspense fallback={<div className="studio-loading">Abrindo estúdio…</div>}>
        <StudioApp />
      </Suspense>
    </ClientOnly>;
  }

  return <main className="min-h-dvh bg-background text-foreground grid place-items-center p-6">
    <section className="w-full max-w-md space-y-6">
      <a href="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground"><ArrowLeft size={16}/>Voltar</a>
      <div className="flex items-center gap-3 text-primary"><Clapperboard size={28}/><strong className="text-xl">CrieSeuVideo</strong></div>
      <h1 className="text-3xl font-bold">Entre no seu estúdio.</h1>
      <p className="text-muted-foreground">Sua conta, seus roteiros, suas próximas cenas.</p>
      {status==='loading'
       ? <p role="status">Verificando sua conta…</p>
       : <Button onClick={login} disabled={busy} type="button" className="w-full">{busy?'Abrindo Google…':'Entrar com Google'}</Button>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <p className="text-xs text-muted-foreground">O acesso não inclui créditos de geração. O estúdio permanece em validação.</p>
    </section>
  </main>;
}
