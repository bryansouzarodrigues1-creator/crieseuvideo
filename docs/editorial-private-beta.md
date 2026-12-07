# Homologação privada Motion 2D

A homologação privada mantém o modo Motion 2D rápido com uma chamada ao Gemini. A criação paga por cenas no estúdio usa o fluxo comercial descrito no README.

## Configuração exclusivamente no servidor
- `ENABLE_EDITORIAL_BETA=true` e `EDITORIAL_BETA_USER_IDS` com UUIDs exatos das contas convidadas, separados por vírgula. Os dois valores habilitam apenas a homologação privada.
- `GEMINI_API_KEY` no servidor; sem rotação para burlar quotas. Verificar plano e consentimento antes de enviar roteiros reais.
- Limite conservador: cinco tentativas de direção por dia UTC para toda a beta, uma direção bem-sucedida por conta. Não é o limite oficial do Gemini; ajustar apenas com medição. Falhas explícitas liberam a reserva do usuário, mas não devolvem a tentativa global. Falhas incertas mantêm a reserva bloqueada para análise administrativa.
- Usa a chave primária da tabela existente `studio_ai_state`, que precisa estar acessível exclusivamente ao service_role. Não usa metadados editáveis do usuário nem segredos no frontend. Se a tabela estiver indisponível, não chama a IA.
- Não há débito de Pix, pagamentos, créditos comerciais, controle por dispositivo/IP ou recuperação automática de trabalhos. A reserva é de **direção** concluída, não comprovação de renderização final.
- A homologação privada aceita apenas 2D rápido criativo. O acesso comercial verifica o crédito por projeto. Os endpoints experimentais ficam restritos aos operadores.
- Confirmar permissões reais e concorrência no banco de homologação antes de habilitar. Não editar registros de usuários reais durante QA.

## Voz
O pacote Alex precisa ser preparado pelo procedimento de `labs/alex-browser/README.md`, publicado com manifesto, worker e pesos verificados, e testado em Android físico. Os assets gerados não estão no Git. Validar licenças, CSP, tamanho e cache na hospedagem.

## Aceitação
Login Google real, uma geração no deploy com Gemini High, voz Alex no aparelho, download e reprodução do vídeo, segundo pedido bloqueado antes da IA, e falha explícita sem perda da tentativa gratuita da conta. Confira o fluxo de homologação antes de convidar novos usuários.
