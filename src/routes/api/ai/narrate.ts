import { createFileRoute } from "@tanstack/react-router";
import { NARRATION_VOICES } from "@/studio/explainer/voice";

const MODEL = "google/gemini-3.1-flash-tts-preview";

export const Route = createFileRoute("/api/ai/narrate")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { authenticatedUser, billingEnvironment, commercialScene, runPaidEditorialAttempt } =
          await import("@/studio/payments/billing.server");
        const user = await authenticatedUser(request);
        if (!user) return Response.json({ error: "Entre para gerar a narração." }, { status: 401 });

        const key = process.env.LOVABLE_API_KEY;
        if (!key)
          return Response.json(
            { error: "Narração Gemini indisponível. Use a voz local ou importe seu áudio." },
            { status: 503 },
          );
        const raw = await request.text();
        if (raw.length > 6000)
          return Response.json({ error: "Texto muito grande." }, { status: 413 });
        let body;
        try {
          body = JSON.parse(raw);
        } catch {
          return Response.json({ error: "Pedido inválido." }, { status: 400 });
        }
        const text = typeof body?.text === "string" ? body.text.trim() : "";
        const scene = commercialScene(body?.commercial, text);
        const voice = NARRATION_VOICES.find((item) => item.id === body?.voice);
        if (!scene || !voice)
          return Response.json({ error: "Cena ou voz inválida." }, { status: 400 });

        return runPaidEditorialAttempt(user.id, scene, "voice", async () => {
          const model = process.env.LOVABLE_NARRATION_MODEL || MODEL;
          const startedAt = Date.now();
          const record = (status: number, audioBytes?: number) =>
            console.info("editorial_usage", {
              kind: "voice",
              environment: billingEnvironment(),
              project: scene.projectId,
              scene: scene.scene,
              model,
              status,
              elapsedMs: Date.now() - startedAt,
              audioBytes,
            });
          const direction =
            "Narre em português do Brasil. Use ritmo natural, dicção clara e pausas curtas. Leia apenas o trecho a seguir, sem acrescentar palavras.";
          const upstream = await fetch("https://ai.gateway.lovable.dev/v1/audio/speech", {
            method: "POST",
            headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
            signal: AbortSignal.timeout(35_000),
            body: JSON.stringify({
              model,
              contents: [{ role: "user", parts: [{ text: direction + "\n\n" + text }] }],
              generationConfig: {
                responseModalities: ["AUDIO"],
                speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice.id } } },
              },
              stream_format: "audio",
            }),
          });
          const type = upstream.headers.get("Content-Type");
          if (!upstream.ok || !type?.toLowerCase().startsWith("audio/")) {
            record(upstream.status);
            return Response.json(
              {
                error:
                  "O Gemini não entregou áudio. Você pode tentar novamente ou importar a narração.",
              },
              { status: upstream.status === 429 ? 429 : 502 },
            );
          }
          const audio = await upstream.arrayBuffer();
          record(upstream.status, audio.byteLength);
          if (audio.byteLength < 44 || audio.byteLength > 5_000_000) {
            return Response.json(
              { error: "O Gemini devolveu um áudio inválido." },
              { status: 502 },
            );
          }
          return new Response(audio, {
            headers: { "Content-Type": type, "Cache-Control": "private, no-store" },
          });
        });
      },
    },
  },
});
