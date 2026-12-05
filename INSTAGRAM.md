
# Instagram - conector de uma conta, sem IA

Implementacao local: area /instagram, consultas oficiais no servidor, regras por palavra-chave, simulador sem envio e webhook assinado. Nenhuma credencial real Meta foi fornecida, nenhuma mensagem foi enviada e nenhum deploy ou SQL remoto foi executado.

## O que funciona agora
Area com indicadores indisponiveis ate conectar, editor e persistencia de rascunhos neste navegador, simulador e regras para Direct ou comentarios publicos. Rascunhos nao sao importados automaticamente no banco: revisar e salvar depois da configuracao.
Conector server-side consulta perfil e alcance, visualizacoes e interacoes de 7 ou 30 dias. Cada metrica pode ficar indisponivel conforme permissoes, disponibilidade e versao da Meta. Sem dados nao significa zero.
Bot responde por primeira regra compativel. Sem match, fica em silencio. Comentario -> resposta publica, nao Direct privado.

## Configurar quando houver acesso Meta
1. Conta profissional Empresa/Criador e aplicativo Meta com Instagram Login. Token com permissoes de perfil, insights, comentarios e mensagens. Confirmar escopos/versao no painel oficial; acesso de terceiros pode exigir App Review.
2. Executar supabase/setup-instagram.sql no banco exclusivo da gestao. Script aditivo em transacao; nao executado por esta entrega.
3. Definir no servidor:
INSTAGRAM_ACCOUNT_ID, INSTAGRAM_ACCESS_TOKEN, META_GRAPH_VERSION (versao suportada explicita, ex. v25.0 somente se habilitada),
INSTAGRAM_WORKSPACE_ID (UUID de agency_workspaces),
INSTAGRAM_APP_SECRET, INSTAGRAM_WEBHOOK_VERIFY_TOKEN,
SUPABASE_SERVICE_ROLE_KEY (somente servidor; nunca NEXT_PUBLIC).
Manter URL e publishable key Supabase existentes. Nunca enviar tokens/segredos no chat nem versionar.
4. Publicar somente depois de autorizacao. Configurar webhook HTTPS /api/instagram/webhook e assinar eventos comments e messages para a conta. Apenas configurar o callback nao assina automaticamente a conta: concluir as inscricoes no painel/API Meta.
5. Entrar na gestao com usuario pertencente ao workspace configurado. Consultar metricas, criar e salvar regras e ativar explicitamente. O bot comeca pausado.
6. Validar token/permissoes, metricas, webhook, resposta em comentario, Direct iniciado por usuario e pausa humana com a conta de desenvolvimento. Nao declarar integracao real validada antes desses testes.

## Protecoes e limites
APIs internas exigem JWT Supabase validado e membro do workspace; escrita restrita a admin/editor. Segredos somente no servidor. Webhook verifica HMAC SHA-256 antes de interpretar eventos, ignora eco, conta externa, respostas de comentario e eventos antigos. Janela de Direct limitada a 24 horas desde a mensagem recebida; nao usa tags para bot.
Pedidos de humano/atendente/pessoa/parar/cancelar pausam o Direct daquele remetente por 24 horas. Atendimento deve seguir pelo Instagram; nao ha inbox humana completa nesta versao. Pausa global disponivel no painel.
Registro duravel com chave unica por evento impede reenvio em webhooks duplicados. Limite conservador de uma resposta por remetente por minuto; eventos simultaneos podem ser ambos suprimidos para evitar excesso. Apenas metadados sao registrados, nao texto integral de mensagens. Nao ha fila duravel: chamadas a Meta sao processadas no webhook. Falhas/timeout ficam registradas; nao repetir envio incerto automaticamente. Meta aceita envio, isso nao comprova leitura pelo destinatario.
Historico exibido e carregado ao abrir a area, sem atualizacao em tempo real. Crescimento de seguidores e graficos historicos nao sao inventados; snapshots ainda nao implementados.
Esta instalacao atende uma conta Instagram por servidor. OAuth multi-conta, refresh automatico de tokens, inbox, respostas privadas originadas de comentario e regras por post ficam para evolucao. Regras e ativacao dependem de credenciais e SQL configurados.
O workflow de CI testa contratos locais e erros sem credenciais. Metricas/repostas reais precisam de teste integrado posteriormente.

## Fontes oficiais consultadas
https://www.postman.com/meta/instagram/folder/6raa77c/instagram-api-with-instagram-login
https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login
https://developers.facebook.com/docs/instagram-platform/api-reference/instagram-user/insights/
