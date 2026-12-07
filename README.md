# Crieseuvideo

Traga o projeto de animação do meu github

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://crieseuvideo.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/034192fc-45e8-4b90-b295-b1c7b97131e1).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Estúdio pago em 2D e 2.5D

O estúdio em `/estudio` abre após a confirmação de um Pix. Um crédito libera um vídeo, com geração e aprovação por cena. Uma falha antes da primeira cena válida devolve o crédito. Projetos em andamento continuam disponíveis quando o saldo chega a zero.

O checkout usa Asaas Pix Copia e Cola. Ele pode ser homologado com `ASAAS_ENV=sandbox` e `ASAAS_CHECKOUT_ENABLED=true`. O pedido de teste custa R$ 1 no Sandbox e libera três créditos de teste. O saldo de teste fica separado do saldo comercial.

Para cobrar, configure `ASAAS_ENV=production`, `ASAAS_API_KEY`, `ASAAS_WEBHOOK_TOKEN`, `CSV_EDITORIAL_PRICE_CENTS` e `CSV_EDITORIAL_PACKAGE_VIDEOS` no servidor. Use a integração Asaas para entregar `PAYMENT_RECEIVED` e `PAYMENT_REFUNDED` a `/api/webhooks/asaas`, com o mesmo token do servidor. Se houver várias chaves Pix ativas, indique a de recebimento em `ASAAS_PIX_ADDRESS_KEY`. Ative `ASAAS_CHECKOUT_ENABLED` depois da homologação.

A direção usa o Gemini configurado no servidor. A narração Gemini usa `LOVABLE_API_KEY` e aceita `LOVABLE_NARRATION_MODEL` caso o gateway exija outro modelo. Alex local e áudio importado seguem disponíveis para montar a faixa do vídeo. Operadores podem acessar os endpoints experimentais com seus IDs Supabase em `STUDIO_LAB_USER_IDS`, separados por vírgula.

O SQL fora do diretório de migrações em `scripts/setup-paid-editorial.sql` registra a estrutura já aplicada pelo Lovable. Ele serve de referência para um banco isolado de homologação.
