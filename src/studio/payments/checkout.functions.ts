import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type PixOrder = { id: string; state: string; pix: string | null; expiresAt: string | null };
export type StudioAccess = {
  balance: number;
  hasPaid: boolean;
  hasTrial: boolean;
  trialUsed: boolean;
  invitationsActive: boolean;
  sandbox: boolean;
  offer: { amountCents: number; credits: number } | null;
  order: PixOrder | null;
};

export const getStudioAccess = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<StudioAccess> => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { billingDb, billingEnvironment, checkoutOffer } = await import("./billing.server");
    const { readTrialStatus } = await import('./trialInvites.functions');
    const environment = billingEnvironment();
    const [{ data: access, error }, { data: order, error: orderError }] = await Promise.all([
      billingDb.rpc("csv_editorial_access", { p_user: context.userId, p_environment: environment }),
      billingDb
        .from("csv_payment_orders")
        .select("id, state, qr_payload, expires_at")
        .eq("user_id", context.userId)
        .eq("environment", environment)
        .eq("state", "pending")
        .gt("expires_at", new Date().toISOString())
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
    if (error || orderError) throw new Error("Não foi possível consultar os créditos.");
    const trial = await readTrialStatus(context.userId);
    return {
      balance: Number(access?.balance ?? 0),
      hasPaid: access?.hasPaid === true,
      ...trial,
      sandbox: environment === "sandbox",
      offer: checkoutOffer(),
      order: order
        ? { id: order.id, state: order.state, pix: order.qr_payload, expiresAt: order.expires_at }
        : null,
    };
  });

export const startStudioPix = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ requestId: z.string().uuid() }).parse(input))
  .handler(async ({ context, data }): Promise<{ order?: PixOrder; error?: string }> => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { billingDb, billingEnvironment, checkoutOffer } = await import("./billing.server");
    const { createStaticPix, PIX_EXPIRES_SECONDS } = await import("./asaas.server");
    const offer = checkoutOffer();
    if (!offer) return { error: "O Pix está indisponível no momento." };

    const environment = billingEnvironment();
    const userId = context.userId;
    const now = new Date();
    const { data: order, error } = await billingDb.rpc("csv_open_pix_order", {
      p_user: userId,
      p_environment: environment,
      p_request: data.requestId,
      p_sku: offer.sku,
      p_amount: offer.amountCents,
      p_count: offer.credits,
    });
    if (error || !order)
      return {
        error: "Já existe um pedido em processamento ou o Pix está indisponível. Tente novamente.",
      };
    if (order.state === "pending") return { order };

    try {
      const pix = await createStaticPix(order.id, offer.amountCents);
      const expiresAt = new Date(now.getTime() + PIX_EXPIRES_SECONDS * 1000).toISOString();
      const { data: saved, error: saveError } = await billingDb
        .from("csv_payment_orders")
        .update({
          state: "pending",
          qr_payload: pix.payload,
          provider_qr_id: pix.id,
          expires_at: expiresAt,
        })
        .eq("id", order.id)
        .eq("state", "creating")
        .select("id")
        .single();
      if (saveError || !saved) throw new Error("Não foi possível salvar o Pix.");
      return { order: { id: order.id, state: "pending", pix: pix.payload, expiresAt } };
    } catch {
      await billingDb
        .from("csv_payment_orders")
        .update({ state: "failed" })
        .eq("id", order.id)
        .eq("state", "creating");
      return { error: "O Pix ficou indisponível. Nenhum código foi liberado para pagamento." };
    }
  });

export const confirmStudioPix = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ orderId: z.string().uuid() }).parse(input))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { billingDb, billingEnvironment } = await import("./billing.server");
    const { reconcileStaticPix } = await import("./asaas.server");
    const findOrder = () =>
      billingDb
        .from("csv_payment_orders")
        .select("state, provider_qr_id")
        .eq("id", data.orderId)
        .eq("user_id", context.userId)
        .eq("environment", billingEnvironment())
        .maybeSingle();

    const { data: order, error } = await findOrder();
    if (error || !order) throw new Error("Pedido indisponível.");
    if (order.state !== "pending" || !order.provider_qr_id) return order.state as string;

    const { data: claimed, error: claimError } = await billingDb.rpc("csv_claim_pix_recheck", {
      p_order: data.orderId,
    });
    if (claimError) throw new Error("Não foi possível consultar o Asaas.");
    if (!claimed) return "pending";
    await reconcileStaticPix(data.orderId, context.userId, order.provider_qr_id);
    const { data: current, error: stateError } = await findOrder();
    if (stateError || !current) throw new Error("Não foi possível consultar o pagamento.");
    return current.state as string;
  });
