# Beta gratuito controlado (2.5D)

Decisão de lançamento: abrir como beta gratuito, sem cobrança. Pix/Asaas, créditos e reembolso ficam para depois.

## Cota diária durável
- Rota: `/api/ai/explainer-plan` (direção editorial 2D/2.5D). A revisão visual desativada não consome cota.
- Contador por usuário e por dia (fuso de Brasília) na tabela existente `studio_ai_state`, linha `quota:editorial:<userId>:<AAAA-MM-DD>`, valor em `status_code`. Sem migração nova e sem serviço pago; a tabela é só do service role.
- Incremento com compare-and-set: instâncias simultâneas não passam do limite.
- Geração que falha (timeout, 429 do Google, plano inválido) devolve o slot. Se o contador não puder ser lido, a rota fecha com 503, sem chamar o Gemini.
- `EDITORIAL_DAILY_LIMIT` (variável do servidor): padrão 10 chamadas por usuário/dia; `0` fecha o beta. Cada bloco de um roteiro longo conta como uma chamada.
- Continua valendo o intervalo de 60 s e o máximo de 3 direções simultâneas por instância (em memória, só proteção extra).
- Limite futuro: uma tabela própria de cotas é mais limpa; pedir ao Lovable só quando houver créditos para isso.

## Login no celular
O Google bloqueia OAuth em navegadores internos (Instagram, TikTok, Facebook). A tela `/estudio` detecta o app e oferece "Abrir no Chrome" (Android) e "Copiar link". Falta testar em aparelho real e confirmar `https://<domínio>/estudio` nas URLs autorizadas do Supabase e do Google.

## Voz Alex
O painel só oferece "Gerar Alex neste aparelho" se `/alex-local/manifest.json` existir no site. Hoje `public/alex-local/` é ignorado pelo Git (modelo de cerca de 295 MB). Para ativar: decidir a hospedagem dos pesos, confirmar a licença de distribuição e publicar o pacote com a CSP descrita em `labs/alex-browser/README.md`. Enquanto isso, o cliente importa o próprio áudio. O servidor Kokoro local ficou em "Avançado" para desenvolvedores.

## Ainda condicionado a
Geração real dirigida pelo Gemini High completa, teste da voz e da exportação num Android real, e confirmação das URLs de login.
