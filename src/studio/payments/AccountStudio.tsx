import { useServerFn } from "@tanstack/react-start";
import { type ComponentType, useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  confirmStudioPix,
  getStudioAccess,
  startStudioPix,
  type StudioAccess,
} from "./checkout.functions";
import { redeemStudioTrialCode } from './trialInvites.functions';
import { INVITE_WHATSAPP_URL } from './trialInvites.shared';

export function AccountStudio({
  StudioApp,
}: {
  StudioApp: ComponentType<{ commercial: boolean; onCreditSpent: () => void }>;
}) {
  const getAccess = useServerFn(getStudioAccess);
  const startPix = useServerFn(startStudioPix);
  const confirmPix = useServerFn(confirmStudioPix);
  const redeemTrial = useServerFn(redeemStudioTrialCode);
  const [trialCode, setTrialCode] = useState('');
  const [access, setAccess] = useState<StudioAccess | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    try {
      setAccess(await getAccess());
      setError("");
    } catch {
      setError("Não foi possível consultar seus créditos. Tente novamente.");
    }
  }, [getAccess]);

  useEffect(() => {
    void refresh();
  }, [refresh]);
  const watchingPayment = Boolean(access?.order && (!access.hasPaid || open));
  useEffect(() => {
    if (!watchingPayment) return;
    const timer = window.setInterval(() => void refresh(), 8000);
    return () => window.clearInterval(timer);
  }, [watchingPayment, refresh]);

  if (!access) {
    return (
      <main className="min-h-dvh grid place-items-center p-6">
        {error ? (
          <div className="space-y-3">
            <p role="alert">{error}</p>
            <Button onClick={() => void refresh()}>Tentar novamente</Button>
          </div>
        ) : (
          <p role="status">Consultando créditos…</p>
        )}
      </main>
    );
  }

  const act = async (action: "start" | "confirm") => {
    if (busy) return;
    setBusy(true);
    setNotice("");
    setError("");
    try {
      if (action === "start") {
        const result = await startPix({ data: { requestId: crypto.randomUUID() } });
        if (!result.order) throw new Error(result.error || "Não foi possível gerar o Pix.");
        const order = result.order;
        setAccess((current) => (current ? { ...current, order } : current));
      } else if (access.order) {
        const state = await confirmPix({ data: { orderId: access.order.id } });
        if (state === "paid") {
          setNotice("Pix confirmado. Seus créditos foram liberados.");
          await refresh();
        } else {
          setNotice(
            state === "pending"
              ? "O Asaas ainda está aguardando o Pix."
              : "Este pedido já foi encerrado.",
          );
        }
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "O Pix está indisponível no momento.");
    } finally {
      setBusy(false);
    }
  };

  const { balance, order, offer, sandbox } = access;

  const redeem = async () => {
    if (busy) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await redeemTrial({ data: { code: trialCode } });
      if (!result.accepted) throw new Error(result.error || 'Código inválido.');
      setTrialCode('');
      setNotice('Convite validado. Seu teste foi liberado.');
      await refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível resgatar o convite.');
    } finally { setBusy(false); }
  };
  const pix = order?.pix;
  const creditLabel = balance === 1 ? "1 vídeo disponível" : `${balance} vídeos disponíveis`;
  const checkout = (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{creditLabel}</p>
      {sandbox && (
        <p className="text-sm font-medium">Asaas Sandbox. Simule o Pix com uma conta de teste.</p>
      )}
      {pix && order ? (
        <>
          <label className="grid gap-2 text-sm">
            Pix Copia e Cola
            <textarea
              className="rounded-md border bg-background p-3 break-all"
              readOnly
              rows={3}
              value={pix}
              onFocus={(event) => event.currentTarget.select()}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(pix);
                  setNotice("Código copiado.");
                } catch {
                  setNotice("Selecione o código e copie pelo menu do aparelho.");
                }
              }}
            >
              Copiar Pix
            </Button>
            <Button type="button" disabled={busy} onClick={() => void act("confirm")}>
              Já paguei
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">Aguardando confirmação do Asaas.</p>
        </>
      ) : offer ? (
        <>
          <p>
            {new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
              offer.amountCents / 100,
            )}{" "}
            por {offer.credits} {offer.credits === 1 ? "vídeo" : "vídeos"}
          </p>
          <Button type="button" disabled={busy} onClick={() => void act("start")}>
            {busy ? "Gerando Pix…" : "Gerar código Pix"}
          </Button>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          A compra de créditos está indisponível no momento.
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );

  if (!access.hasPaid && !access.hasTrial) {
    return (
      <main className="min-h-dvh grid place-items-center p-6">
        <section className="w-full max-w-md space-y-5">
          <a href="/" className="text-sm text-muted-foreground">
            Voltar
          </a>
          <h1 className="text-3xl font-bold">Ative a criação de vídeos</h1>
          <p className="text-muted-foreground">
            Peça gratuitamente pelo WhatsApp um código exclusivo para testar um vídeo 2D curto.
          </p>
          <a className="inline-flex items-center justify-center rounded-md border px-4 py-3 w-full font-medium" href={INVITE_WHATSAPP_URL}
            target="_blank" rel="noopener noreferrer">
            Pedir código pelo WhatsApp (+55 85 9 9809-5050)
          </a>
          <label className="block text-sm font-medium" htmlFor="trial-code">Recebeu seu código?</label>
          <input id="trial-code" className="w-full border rounded-md p-3 bg-background" value={trialCode}
            onChange={event => setTrialCode(event.target.value)} maxLength={128}
            autoComplete="off" placeholder="CSV-..." />
          <Button type="button" disabled={busy || !trialCode.trim()} onClick={() => void redeem()}>
            {busy ? 'Validando…' : 'Ativar meu único vídeo de teste'}
          </Button>
          {notice && <p role="status">{notice}</p>}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <p className="text-xs text-muted-foreground">Beta: até 60 palavras ou 450 caracteres, um vídeo Motion 2D. MP4 quando suportado; outros navegadores podem exportar WebM. O código não gera o vídeo sozinho.</p>
          <hr className="border-border"/>
          <p className="text-sm font-medium">Já quer contratar créditos?</p>
          {checkout}
        </section>
      </main>
    );
  }

  return (
    <>
      <div className="flex items-center justify-end gap-3 border-b px-4 py-1 text-sm">
        <span>
          {access.hasPaid ? creditLabel : (access.trialUsed ? 'Teste utilizado' : '1 vídeo de teste disponível')}
          {access.hasPaid && sandbox ? " de teste" : ""}
        </span>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setOpen(true);
            void refresh();
          }}
        >
          Créditos
        </Button>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Créditos de vídeo</DialogTitle>
            <DialogDescription>Cada novo vídeo usa um crédito.</DialogDescription>
          </DialogHeader>
          {checkout}
        </DialogContent>
      </Dialog>
      <StudioApp commercial={access.hasPaid} onCreditSpent={() => void refresh()} />
    </>
  );
}
