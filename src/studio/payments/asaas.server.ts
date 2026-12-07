import { billingDb, billingEnvironment } from "./billing.server";
import { matchesReceivedStaticPix, type VerifiedAsaasPayment } from "./asaasVerification";

const baseUrls = {
  sandbox: "https://api-sandbox.asaas.com/v3",
  production: "https://api.asaas.com/v3",
};

export const PIX_EXPIRES_SECONDS = 900;
export const paymentIdPattern = /^pay_[A-Za-z0-9_-]{4,100}$/;
const qrIdPattern = /^[A-Za-z0-9_-]{4,150}$/;

async function asaasRequest(path: string, init?: RequestInit) {
  const environment = process.env.ASAAS_ENV;
  const apiKey = process.env.ASAAS_API_KEY;
  if (!apiKey || (environment !== "sandbox" && environment !== "production")) {
    throw new Error("Asaas indisponível.");
  }
  const response = await fetch(baseUrls[environment] + path, {
    ...init,
    redirect: "error",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      access_token: apiKey,
      "User-Agent": "CrieSeuVideo/1.0",
    },
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error("Asaas respondeu HTTP " + response.status);
  return response.json();
}

export async function createStaticPix(orderId: string, amountCents: number) {
  let addressKey = process.env.ASAAS_PIX_ADDRESS_KEY;
  if (!addressKey) {
    const keys = await asaasRequest("/pix/addressKeys?status=ACTIVE&limit=2");
    if (
      keys?.hasMore ||
      !Array.isArray(keys?.data) ||
      keys.data.length !== 1 ||
      keys.data[0]?.status !== "ACTIVE" ||
      typeof keys.data[0]?.key !== "string"
    ) {
      throw new Error("Chave Pix de recebimento indisponível.");
    }
    addressKey = keys.data[0].key;
  }
  const pix = await asaasRequest("/pix/qrCodes/static", {
    method: "POST",
    body: JSON.stringify({
      addressKey,
      value: amountCents / 100,
      description: "CrieSeuVideo",
      format: "PAYLOAD",
      allowsMultiplePayments: false,
      externalReference: orderId,
      expirationSeconds: PIX_EXPIRES_SECONDS,
    }),
  });
  if (
    typeof pix?.id !== "string" ||
    !qrIdPattern.test(pix.id) ||
    typeof pix.payload !== "string" ||
    pix.payload.length < 10 ||
    pix.payload.length > 2000
  ) {
    throw new Error("Resposta Pix inválida.");
  }
  return { id: pix.id as string, payload: pix.payload as string };
}

export async function lookupAsaasPayment(id: string): Promise<VerifiedAsaasPayment> {
  if (!paymentIdPattern.test(id)) throw new Error("ID Asaas inválido.");
  const data = await asaasRequest("/payments/" + encodeURIComponent(id));
  if (
    data?.id !== id ||
    typeof data.value !== "number" ||
    typeof data.billingType !== "string" ||
    typeof data.status !== "string"
  ) {
    throw new Error("Resposta de conciliação inválida.");
  }
  return data;
}

export async function settleAsaasPayment(
  payment: VerifiedAsaasPayment,
  eventId: string,
  scope: { orderId?: string; userId?: string } = {},
) {
  if (typeof payment.pixQrCodeId !== "string" || !qrIdPattern.test(payment.pixQrCodeId)) return;
  let query = billingDb
    .from("csv_payment_orders")
    .select("id, provider_qr_id, provider_payment_id, amount_cents, state")
    .eq("environment", billingEnvironment())
    .eq("provider_qr_id", payment.pixQrCodeId);
  if (scope.orderId && scope.userId)
    query = query.eq("id", scope.orderId).eq("user_id", scope.userId);
  const { data: order, error } = await query.maybeSingle();
  if (error) throw error;
  if (!order || payment.billingType !== "PIX") return;
  if (
    order.state === "paid" &&
    order.provider_payment_id === payment.id &&
    payment.status === "REFUNDED"
  ) {
    const { error: revokeError } = await billingDb.rpc("csv_revoke_payment", {
      p_order: order.id,
      p_payment: payment.id,
      p_state: "refunded",
    });
    if (revokeError) throw revokeError;
  } else if (matchesReceivedStaticPix(payment, order)) {
    const { error: creditError } = await billingDb.rpc("csv_apply_verified_payment", {
      p_order_id: order.id,
      p_provider_payment_id: payment.id,
      p_event_id: eventId,
    });
    if (creditError) throw creditError;
  }
}

export async function reconcileStaticPix(orderId: string, userId: string, qrId: string) {
  if (!qrIdPattern.test(qrId)) return;
  const response = await asaasRequest(
    "/payments?pixQrCodeId=" + encodeURIComponent(qrId) + "&limit=3",
  );
  if (!Array.isArray(response?.data) || response.hasMore)
    throw new Error("Conciliação incompleta.");
  for (const row of response.data) {
    if (typeof row?.id !== "string" || !paymentIdPattern.test(row.id)) continue;
    const payment = await lookupAsaasPayment(row.id);
    await settleAsaasPayment(payment, "poll_" + payment.id, { orderId, userId });
  }
}
