import json, sys, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
k = Kokoro("kokoro.onnx", "voices.bin")
print("pm_alex" in k.get_voices(), len(k.get_voices()))
lines = [
 ("s1", "Você conseguiria carregar um bilhão de reais?"),
 ("s2", "No extrato, é só um número: um, e nove zeros."),
 ("s3", "Mas e se fosse tudo em dinheiro vivo, em notas de cem?"),
 ("s4", "Seriam dez milhões de notas."),
 ("s5", "Cada uma mede sete por quinze vírgula seis centímetros."),
 ("s6", "Deitadas lado a lado, elas cobririam mais de quinze campos de futebol."),
 ("s7", "Por isso, bilhão de verdade quase nunca é dinheiro vivo. É só um número num extrato."),
]
out = []
for sid, text in lines:
    samples, sr = k.create(text, voice="pm_alex", speed=1.0, lang="pt-br")
    sf.write(f"{sid}.wav", samples, sr)
    out.append({"sourceId": sid, "text": text, "seconds": round(len(samples)/sr, 3), "sr": sr})
    print(sid, round(len(samples)/sr, 2), text)
json.dump(out, open("lines.json", "w"), ensure_ascii=False, indent=1)
