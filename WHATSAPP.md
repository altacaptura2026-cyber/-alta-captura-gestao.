
# WhatsApp opcional - sem IA
Area /whatsapp independente do Instagram. Funciona como editor/simulador de respostas sem credenciais. Sem numero conectado, nenhum envio real. Esta implementacao nao altera ou migra numeros pessoais.

## Implementado
Regras de palavras-chave e menus numericos simples (oi -> menu; 1 -> resposta), simulador sem envio, rascunho neste navegador, persistencia de regras no Supabase apos configuracao, bot global pausavel, webhook HMAC, deduplicacao por mensagem e limite de dez respostas por remetente por minuto.
Fluxo baseado em regras independentes, sem coleta de campos em conversacao multi-etapa ou IA. Nao ha inbox humana, campanhas, templates, anexos, audio ou WhatsApp Flows nativo nesta etapa.
O bot responde apenas a texto recebido dentro de 24 horas, conforme timestamp do evento. Nenhuma regra compativel -> silencio. Pedido de humano/pessoa/atendente/parar/cancelar -> pausa daquele remetente por 24 horas. Sem claim de entrega/leitura: status sent significa que a API aceitou o envio.
Bots e credenciais de Instagram e WhatsApp sao independentes. Rascunhos nao sao migrados automaticamente para o banco.

## Ativacao posterior
1. Empresa escolhe um numero habilitado na Plataforma WhatsApp Business e configura aplicativo Meta/permissoes. O app Business sozinho nao habilita a Cloud API. A possibilidade de reutilizar numeros depende do onboarding Meta/provedor; nao e prometida coexistencia com numero pessoal.
2. Executar supabase/setup-whatsapp.sql no projeto exclusivo da gestao. Aplicado pelo agente no projeto qtaxpdixdnodxvxyvddp, com permissoes explicitas e RLS verificados. Nao reaplicar o script nesse projeto.
3. Configurar somente no servidor: WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_ACCESS_TOKEN, WHATSAPP_APP_SECRET, WHATSAPP_WEBHOOK_VERIFY_TOKEN, WHATSAPP_WORKSPACE_ID e WHATSAPP_GRAPH_VERSION (versao oficialmente habilitada). O conector aceita META_GRAPH_VERSION como alternativa compartilhada.
4. SUPABASE_SERVICE_ROLE_KEY permanece exclusivamente no servidor. Nunca NEXT_PUBLIC nem chat. JWT do usuario deve pertencer ao workspace configurado; escrita exige admin/editor.
5. Apos publicacao explicitamente autorizada, configurar HTTPS /api/whatsapp/webhook, verify token e assinatura do campo messages da WABA correspondente. Verificar numero com GET protegido /api/whatsapp/account. Configuracao de callback nao substitui assinatura da conta.
6. Testar com numero de desenvolvimento, salvar regras e ativar explicitamente. Custos Meta/provedor/hospedagem precisam ser conferidos na ativacao; ausencia de IA nao implica gratuidade.
7. Validar resposta real, pausa, deduplicacao, autorizacao e RLS antes de considerar a integracao concluida.

## Limites
Um numero e workspace por instalacao, configurados no ambiente do servidor. Nao ha onboarding OAuth de multiplas empresas nesta versao.
Webhook processa sequencialmente, sem fila duravel. Falhas/timeout sao registrados e nao repetidos automaticamente para evitar reenvios incertos. Picos simultaneos podem suprimir respostas ao atingir o limite conservador. Historico mostra ultimos 15 eventos carregados ao abrir a area; apenas metadados, sem texto integral.
Sessoes privadas/regras isoladas por RLS e tabelas proprias agency_whatsapp_*. Conteudos nao suportados e eventos de outro numero sao ignorados. Nenhum token/credencial real foi recebido e nenhuma mensagem enviada nesta entrega. Metricas de recebimento/entrega/leitura e faturamento nao foram inventadas.

## Referencias primarias
https://www.postman.com/meta/whatsapp-business-platform/documentation/wlk6lh4/whatsapp-cloud-api
https://whatsapp.github.io/WhatsApp-Nodejs-SDK/api-reference/webhooks/start/
A referencia SDK e arquivada; este projeto usa HTTPS direto na Graph API, nao instala o SDK antigo.

## Preparacao simplificada
Na aba Respostas automaticas, Usar modelo de atendimento cria quatro regras apenas quando a lista esta vazia. Revise, simule e salve explicitamente. Nao coleta respostas em etapas e nao ativa o bot. Na aba Conexao, o checklist e Atualizar conexao ajudam a identificar pendencias sem substituir configuracao Meta ou teste real.

## Bloqueio de ativacao
Antes de ativar, o servidor consulta as tres tabelas com sua credencial privada e valida que a Meta retorna o numero configurado. Falhas impedem ativacao. Essa consulta nao envia mensagem e nao comprova permissao de envio ou recebimento pelo webhook. Ainda e obrigatorio testar o circuito real.
