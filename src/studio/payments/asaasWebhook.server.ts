import { lookupAsaasPayment, paymentIdPattern, settleAsaasPayment } from "./asaas.server";

const encoder = new TextEncoder();

async function digest(value: string) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
}

export async function handleAsaasWebhook(request: Request) {
  const expected = process.env.ASAAS_WEBHOOK_TOKEN;
  const sent = request.headers.get("asaas-access-token");
  if (!expected || !sent || sent.length > 255) return new Response(null, { status: 401 });
  const [a, b] = await Promise.all([digest(expected), digest(sent)]);
  if (a.reduce((difference, value, index) => difference | (value ^ b[index]), 0)) {
    return new Response(null, { status: 401 });
  }

  const text = await request.text();
  if (text.length > 70_000) return new Response(null, { status: 413 });
  let event;
  try {
    event = JSON.parse(text);
  } catch {
    return new Response(null, { status: 400 });
  }
  if (!["PAYMENT_RECEIVED", "PAYMENT_REFUNDED"].includes(event?.event)) {
    return new Response(null, { status: 204 });
  }
  if (
    typeof event.id !== "string" ||
    !event.id.startsWith("evt_") ||
    event.id.length > 200 ||
    typeof event.payment?.id !== "string" ||
    !paymentIdPattern.test(event.payment.id)
  ) {
    return new Response(null, { status: 400 });
  }
  try {
    const payment = await lookupAsaasPayment(event.payment.id);
    const hash = Array.from(await digest(event.id), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
    await settleAsaasPayment(payment, "evt_" + hash);
    return new Response(null, { status: 204 });
  } catch {
    return new Response(null, { status: 503 });
  }
}
