import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { MAX_SCRIPT_CHARS, splitEditorialScript } from "../explainer/editorialBatch";

export const billingDb = supabaseAdmin as unknown as SupabaseClient;
export const billingEnvironment = () =>
  process.env.ASAAS_ENV === "sandbox" ? "sandbox" : "production";

export function checkoutOffer() {
  if (process.env.ASAAS_CHECKOUT_ENABLED !== "true" || !process.env.ASAAS_API_KEY) return null;
  if (process.env.ASAAS_ENV === "sandbox") {
    return { sku: "intro-2d", amountCents: 100, credits: 3 };
  }
  const amountCents = Number(process.env.CSV_EDITORIAL_PRICE_CENTS);
  const credits = Number(process.env.CSV_EDITORIAL_PACKAGE_VIDEOS);
  if (
    process.env.ASAAS_ENV !== "production" ||
    !process.env.ASAAS_WEBHOOK_TOKEN ||
    !Number.isSafeInteger(amountCents) ||
    amountCents < 100 ||
    amountCents > 1_000_000 ||
    !Number.isSafeInteger(credits) ||
    credits < 1 ||
    credits > 100
  )
    return null;
  return { sku: "editorial", amountCents, credits };
}

export async function authenticatedUser(request: Request) {
  const token = request.headers.get("Authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return null;
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  return error ? null : data.user;
}

export const commercialSceneSchema = z.object({
  projectId: z.string().uuid(),
  fullScript: z.string().min(4).max(MAX_SCRIPT_CHARS),
  scene: z.number().int().min(1).max(40),
  engine: z.enum(["2d", "2.5d"]),
  aspect: z.enum(["9:16", "16:9"]),
});

export type CommercialScene = z.infer<typeof commercialSceneSchema>;

export function commercialScene(value: unknown, spokenText: string) {
  const parsed = commercialSceneSchema.safeParse(value);
  if (!parsed.success) return null;
  const { data } = parsed;
  try {
    const scenes = splitEditorialScript(data.fullScript, true);
    if (scenes[data.scene - 1] !== spokenText.trim()) return null;
    return { ...data, scenes };
  } catch {
    return null;
  }
}

const attemptErrors: Record<string, [number, string]> = {
  no_credit: [402, "Seu saldo de vídeos acabou. Abra Créditos no estúdio para recarregar."],
  invalid: [400, "A cena não corresponde ao roteiro deste projeto."],
  busy: [429, "Já há uma solicitação em andamento neste projeto."],
  limit: [
    429,
    "O limite de solicitações foi atingido. Revise as cenas prontas ou tente mais tarde.",
  ],
};

export async function runPaidEditorialAttempt(
  userId: string,
  scene: NonNullable<ReturnType<typeof commercialScene>>,
  kind: "direction" | "voice",
  generate: () => Promise<Response>,
  {preview = false}: {preview?: boolean} = {},
) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify([scene.engine, scene.aspect, scene.scenes])),
  );
  const hash = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  const { data: reservation, error } = await billingDb.rpc("csv_begin_editorial_attempt", {
    p_user: userId,
    p_environment: billingEnvironment(),
    p_project: scene.projectId,
    p_hash: hash,
    p_scene: scene.scene,
    p_scenes: scene.scenes.length,
    p_kind: kind,
  });
  if (error) return unavailable();
  if (reservation?.status !== "ready" || typeof reservation.attemptId !== "string") {
    const [status, message] = attemptErrors[reservation?.status] ?? [
      503,
      "Estúdio indisponível. Tente novamente.",
    ];
    return Response.json({ error: message }, { status });
  }

  let response: Response;
  try {
    response = await generate();
  } catch {
    response = Response.json({ error: "A geração falhou. Tente novamente." }, { status: 502 });
  }

  const { data: completed, error: finishError } = await billingDb.rpc(
    "csv_finish_editorial_attempt",
    {
      p_user: userId,
      p_project: scene.projectId,
      p_attempt: reservation.attemptId,
      p_scene: scene.scene,
      p_kind: kind,
      // A static draft releases the reservation before the animation request.
      p_success: response.ok && !preview,
    },
  );
  if (finishError || (response.ok && !preview && !completed)) return unavailable();
  return response;
}

function unavailable() {
  return Response.json(
    { error: "Não foi possível confirmar o uso dos créditos. Tente novamente." },
    { status: 503 },
  );
}

/** Experimental engines and provider diagnostics remain available to project operators. */
export function isStudioOperator(userId: string) {
  return process.env.STUDIO_LAB_USER_IDS?.split(",").some((id) => id.trim() === userId) === true;
}

export async function checkLabAccess(request: Request) {
  const user = await authenticatedUser(request);
  return user && isStudioOperator(user.id)
    ? null
    : Response.json(
        { error: "Recurso experimental disponível para operadores do estúdio." },
        { status: user ? 403 : 401 },
      );
}
