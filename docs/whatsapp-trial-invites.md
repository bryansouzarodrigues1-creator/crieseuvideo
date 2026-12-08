# Beta privada por código de WhatsApp — NÃO LIBERADA EM PRODUÇÃO

Número confirmado pelo proprietário em 07/12/2026: **+55 85 9 9809-5050**.
URL usada no convite: `https://wa.me/5585998095050`.

## Estado desta mudança
É uma implementação em branch de revisão. O workspace do Lovable estava sem créditos e
o Supabase do projeto (xaxsrbqadkbiekqnzedm) não estava disponível nas conexões do assistente.
**Nenhum código real foi emitido e nenhuma migração foi executada no banco publicado.**
Ativação depende de QA no deploy do projeto correto.

## Fluxo
1. Visitante abre `/estudio`, faz login Google e clica em "Pedir código pelo WhatsApp".
2. Operador autenticado (UUID em `STUDIO_LAB_USER_IDS`) abre `/admin/convites`,
   emite um código CSPRNG de 128 bits e envia manualmente à pessoa pelo WhatsApp.
   Código armazenado somente como hash SHA-256 e exibido uma vez.
3. Visitante cola o código na tela do estúdio. Um RPC server-only consome o convite
   de forma atômica, vincula ao user ID e impede reutilização, uma vez por conta.
4. O estúdio libera o modo Motion 2D rápido sem desativar o pagamento atual;
   o endpoint de direção reaproveita a beta com UMA direção aceita por conta
   e limite global de cinco tentativas/dia UTC. Até 60 palavras / 450 caracteres.
5. O usuário recebe uma prévia e exporta conforme as capacidades do navegador;
   nenhuma narração paga é ativada por esse convite. MP4 no navegador suportado,
   WebM nos demais. Não confundir prévia com garantia de vídeo comercial.

## Instruções do operador (depois de homologar)
- Conferir projeto oficial do Lovable, branch/main do GitHub e Supabase associado.
- Ler e aplicar **manualmente e uma única vez** `scripts/setup-whatsapp-trial-invites.sql`
  com credenciais administrativas no banco certo. Não executar em outro projeto.
- Verificar schema e grants: `csv_trial_invites` com RLS ativo e
  `csv_redeem_trial_invite` EXECUTE somente para service_role.
- Configurar **só no servidor** `STUDIO_LAB_USER_IDS=<UUID_da_sua_conta_Google>`
  e `ENABLE_STUDIO_INVITES=true`. O último deve ficar **false** até os testes.
  Manter `GEMINI_API_KEY` no servidor e não usar variáveis `VITE_*` para segredos.
- Fazer login como operador e emitir um código em `/admin/convites`.
  Mandar no WhatsApp. Código expira em 72 horas (se não usado).
- Realizar teste completo com conta diferente em Android físico:
  login, código, 2D rápido, geração com o Gemini autorizado pelo proprietário,
  narração local/importada, exportação e reprodução do arquivo final.
- Conferir travas: mesmo código em duas contas, códigos distintos na mesma conta,
  6ª tentativa inválida em uma hora, código expirado e 2 pedidos simultâneos;
  falha explícita de Gemini não pode consumir um vídeo válido; pedido duplo
  depois de direção aceita precisa bloquear antes da API.
- Conferir que Pix/Asaas e créditos pagos mantêm seu comportamento original.
- Só após confirmar tudo publicar e informar o convite aos interessados.

## Limites conhecidos
- Beta atual reserva **uma direção** no servidor, não uma garantia transacional
  de MP4 baixado. Se o navegador falhar após sucesso da direção, o operador
  pode ter que prestar suporte manual: não anunciar que uma renderização final
  está garantida sem validar o mecanismo de retomada.
- Autenticação Google e um código por conta reduzem abuso, mas não impedem
  criação de múltiplas contas nem replicação independente de vídeos em outras IAs.
- O cliente não recebe o código-fonte dos componentes do motor pelo convite;
  o MP4 é o produto. O atual editor tem código JavaScript executado no navegador,
  que não deve ser apresentado como segredo impossível de reproduzir.
- Testes simples de formato/link estão em `trialInvites.shared.test.ts`;
  **nenhum teste de banco, deploy ou Android real foi executado nesta branch**.
