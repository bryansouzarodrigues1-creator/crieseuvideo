# Short 3D "Quanto espaço ocupa R$ 1 bilhão em notas de cem?"

Direção escrita à mão (`sceneProgram/demo/umBilhao.ts`), sem chamada a IA. 7 cenas, 28,6 s, 9:16.

Fatos: a nota de R$ 100 mede 70 x 156 mm (Banco Central, bcb.gov.br/novasnotas/nota-100-reais.html). 1.000.000.000 / 100 = 10 milhões de notas.
10.000.000 x 0,07 m x 0,156 m = 109.200 m², ou 15,3 campos de 105 x 68 m. Peso e espessura da nota não constam de fonte oficial e ficaram de fora.

Como refazer (Chromium + SwiftShader, sem rede de IA):
1. Voz Alex local, sem API: `pip install kokoro-onnx soundfile`; baixar `kokoro-v1.0.int8.onnx` e `voices-v1.0.bin` (release model-files-v1.0 do kokoro-onnx) para `$VIDEO_DIR/voice/` como `kokoro.onnx` e `voices.bin`; `cd $VIDEO_DIR/voice && python3 <repo>/scripts/video-1bilhao/voz.py` gera um WAV por cena e `lines.json` com as durações.
2. Quadros reais: `node scripts/video-1bilhao/run.mjs video $VIDEO_DIR/voice/lines.json $VIDEO_DIR/out/frames 24`
   (ou `stills <json> <dir> t1,t2,...` para conferir cenas).
3. Mixagem, legendas (ASS, Poppins) e MP4 1080x1920: `VIDEO_DIR=... python3 scripts/video-1bilhao/compor.py saida.mp4`.

Motor: nó escondido (escala 0,01) agora fica `visible = false`; antes o contorno de tinta, de espessura fixa na tela, desenhava um pontinho por objeto escondido.
