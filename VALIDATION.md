# Validacao local - 2026-10-13

Projeto isolado: alta-captura-gestao. Nenhum deploy ou alteracao em outros projetos.

- Build Next.js de producao: aprovado, incluindo TypeScript.
- Testes unitarios: 8 aprovados (dinheiro, calendario, recorrencia, confirmacao, importacao e CSV).
- Playwright: 12 aprovados, desktop Chromium e viewport iPhone 13 em Chromium.
- Oito rotas verificadas sem overflow horizontal, erros de JavaScript ou violacoes detectadas pelo axe em estado inicial.
- Cadastros, edicao, arquivo, persistencia apos recarregar, pagamentos reversiveis, assinatura anual, equipe, demandas e isolamento de dados ficticios verificados.

Supabase: URL e chave publica configuradas em .env.local, ignorado pelo Git. GET /auth/v1/settings respondeu 200. As consultas de existencia das tabelas agency_workspaces e agency_documents responderam 404/PGRST205: migracao ainda precisa ser executada no projeto exclusivo. Nenhum dado remoto foi criado. Login, politicas RLS e gravacao compartilhada nao foram validados ponta a ponta; dependem da migracao e de uma conta real de teste.

Limites: testes mobile em emulacao Chromium, sem validacao em iPhone fisico/Safari. Auditoria axe automatizada nao substitui revisao humana. Nao foram medidas metas Lighthouse/Core Web Vitals. Dados locais pertencem ao navegador; usar backup antes de limpar ou trocar dispositivo.

Execucao: npm.cmd run dev; abrir http://127.0.0.1:3101. Consulte README.md para instalar dependencias, configurar Supabase e operar backups.

## Atualizacao: usabilidade

Build aprovado; 10 testes unitarios e 14 testes Playwright aprovados. Busca ignora acentos, normaliza telefones e procura clientes por nome, servico, e-mail e telefone. Limpeza de filtros em um clique; retorno ao mes atual; total de arquivados calculado com os registros exibidos.

Correcao do status anterior do Supabase: depois da execucao do SQL pelo usuario, as consultas de existencia de agency_workspaces e agency_documents responderam HTTP 200. O usuario informou ter criado sua conta. Login e gravacao autenticada reais ainda nao foram confirmados ponta a ponta nesta sessao.

## Instagram - implementacao local

Build de producao aprovado. 19 testes unitarios aprovados; 18 testes Playwright aprovados em desktop e viewport mobile Chromium. A auditoria inicial cobre nove rotas e o editor de regras preenchido passa no axe. Testes adicionais cobrem HMAC, autenticacao, regras por canal/palavra-chave, pausa humana, webhook duplicado, eventos externos/eco, falha de envio, transporte Graph API com fetch simulado, rascunho persistido e simulador sem envio.

Nenhuma credencial Meta foi fornecida. Nenhuma metrica real, mensagem ou comentario real foi consultado/enviado. supabase/setup-instagram.sql preparado mas nao executado. Conector requer token/permissoes, conta profissional, UUID de workspace, tabelas, segredos de webhook e publicacao HTTPS autorizada. OAuth automatico e multiplas contas nao foram implementados; esta versao configura uma conta no ambiente do servidor. Somente teste real posterior pode validar a integracao Meta e as politicas do banco.

## Correcao do primeiro acesso

Ao entrar ou restaurar uma sessao sem vinculo a agency_members, o app chama create_agency_workspace para criar o espaco proprio e carregar o documento. Uma conta com vinculo existente usa seu espaco e papel atuais; viewer nao e promovido automaticamente. Erros de autenticacao, consulta ou carregamento nao criam espacos por engano e sao exibidos. Preparar meu acesso permite recuperar falhas. Requisicoes concorrentes de preparacao sao agrupadas na mesma aba; a funcao SQL original nao e idempotente entre abas/dispositivos, portanto onboarding simultaneo em dispositivos diferentes ainda pode criar mais de um espaco. Nenhuma permissao de banco foi relaxada. Dados locais nao sao migrados automaticamente para a nuvem.

Build aprovado. 26 testes Playwright aprovados. Os oito novos cenarios desktop/mobile usam API Supabase interceptada e simulada, incluindo primeiro login, criacao, salvamento, recarga, falhas, saida e papel viewer. Ainda e necessario validar o usuario real entrando no preview: nenhuma senha foi solicitada e nenhuma sessao real do usuario foi acessada pelo agente. Nenhum SQL remoto executado nesta correcao.

## Financeiro agil

Build aprovado; 28 testes Playwright aprovados. Acoes Recebi/Paguei/Reabrir com data de confirmacao visivel. Resumos Confirmados/Em aberto/Vencidos filtram os vencimentos do mes selecionado (nao sao o saldo de caixa, que usa a data efetiva no painel). CSV de arquivados passa a exportar os registros arquivados exibidos, com nome e periodo explicitos. Novos testes desktop/mobile verificam filtro, confirmacao e conteudo do arquivo baixado. Nenhum dado remoto alterado pelo agente nesta etapa.

## Entregas sem etapas obrigatorias

Build aprovado, 23 testes unitarios e 32 testes Playwright aprovados. Cards podem concluir e reabrir; cadastro pela coluna preenche o status escolhido. Filtros Todas/Hoje/Atrasadas/Sem prazo consideram prazo e excluem concluidas das listas de atencao. Contadores acompanham a busca; limpar filtros restaura Todas. Cards e radar do painel ordenam os prazos mais proximos primeiro, deixando demandas sem data ao final. Testes verificam persistencia, prazo opcional, mudanca direta de status e filtros em desktop/mobile.

## WhatsApp opcional

Build aprovado; 30 testes unitarios e 36 testes Playwright aprovados, incluindo dez rotas e os editores de automacao preenchidos no axe. WhatsApp possui regras por palavras-chave/numeros, rascunho local independente do Instagram, simulador sem envio, pausa humana, limite de dez respostas por remetente por minuto, deduplicacao e webhook assinado. APIs internas exigem sessao e vinculo ao workspace; credenciais de cada canal sao separadas. Testes de transporte/webhook/envio usam provedores e DB simulados, sem numero real. supabase/setup-whatsapp.sql nao foi executado, credenciais Meta ausentes, nenhuma mensagem real enviada, nenhum deploy realizado. OAuth multiempresa, inbox, templates/campanhas e coleta conversacional multi-etapa nao implementados. Ver WHATSAPP.md para ativacao e limites.

## WhatsApp: modelo e prontidao

Modelo editavel com quatro respostas, preservando regras existentes; salvamento explicito e bot pausado. Checklist distingue configuracao, consulta do numero e teste real pendente. Atualizar conexao nao sobrescreve respostas em edicao. Armazenamento pendente bloqueia ativacao no painel; pausa continua disponivel se faltarem pre-requisitos de ativacao. Build Webpack aprovado (Turbopack falhou no subprocesso CSS neste ambiente); 30 testes unitarios e 6 testes WhatsApp desktop/mobile aprovados. Nenhuma configuracao Meta, migracao remota, publicacao ou mensagem real executada. Onboarding automatico de multiplas empresas ainda nao implementado.

## WhatsApp: armazenamento remoto preparado

Aplicadas no projeto qtaxpdixdnodxvxyvddp as migracoes agency_whatsapp_storage e agency_whatsapp_explicit_grants. Tres tabelas com RLS; anon sem acesso; autenticados so leem eventos e nao acessam handoffs. Teste transacional com rollback verificou leitura/escrita do gestor e invisibilidade/escrita bloqueada de usuario externo. Nenhuma regra persistida ou bot ativado. Ativacao agora verifica as tres tabelas via servidor e consulta o numero na Meta antes de gravar enabled=true; nao certifica entrega nem assinatura do webhook. Build Webpack, 31 testes unitarios e 6 testes browser aprovados. Credenciais Meta ausentes, usuario confirmou que ainda nao criou aplicativo. Sem publicacao nem mensagens reais.

Advisors: handoffs sem policy e intencional (somente service_role). Avisos preexistentes: funcoes SECURITY DEFINER expostas a anon/autenticados e protecao contra senhas vazadas desativada. Nao alteradas nesta etapa; revisar separadamente. Referencias: https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable e https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection .

## Assinaturas: proximas renovacoes

Cards exibem proxima renovacao prevista a partir de hoje, mantendo a data inicial no cadastro. Fontes pausadas/arquivadas ficam sem previsao ativa. Ordenacao por data e nome. Resumo global de assinaturas ativas soma cobrancas em aberto de hoje ate hoje+29 dias (30 dias inclusivos), excluindo atrasados, confirmados e registros arquivados; nao e saldo de caixa nem custo mensal equivalente. Reutiliza scheduled para respeitar substituicoes e evitar recriar cobrancas arquivadas. Testes cobrem fim do mes, bissextos, inicio futuro e janela janeiro-fevereiro-marco. Nenhum schema ou dado remoto alterado.

## 2026-10-23 — Resumo por cliente e dependencia

Resumo por cliente em dialog acessivel: cobrancas pelo mes de vencimento, confirmadas/em aberto/atrasadas; entregas pendentes de todos os prazos, responsavel e observacoes. Leitura somente, sem alterar schema ou dados. Fonte de calculo reutiliza scheduled; resumo nao e caixa efetivo. Teste de isolamento entre clientes e vencimento/paidDate; browser verifica modal, Escape, fechamento, persistencia e axe desktop/mobile. Next.js atualizado de 16.4.0 para 16.4.3 apos alerta critico confirmado por npm audit. Auditoria de producao apos atualizacao: zero vulnerabilidades. Nenhuma publicacao ou envio remoto nesta etapa.

## 2026-10-25 — Dono e funcionario

Supabase encontrado inativo; solicitado restore do mesmo projeto e confirmado ACTIVE_HEALTHY. Aplicadas migrations agency_employee_access e agency_auth_function_grants. RPCs privadas validam auth.uid e membership; wrapper publico invoker; anon sem EXECUTE. Funcionario recebe apenas tarefas atribuidas e clientes com id/nome/servico; documento financeiro permanece inacessivel por RLS. SQL com usuarios/workspace temporarios e rollback aprovou leitura filtrada, bloqueio de documento e outras tarefas, update proprio sem alterar financeiro, conflito de versao, concessao pelo dono e revogacao. Login por selecao visual nao modifica papel. Portal dedicado, gestao de acessos pelo admin, cadastro proprio com confirmacao de email. Site URL/redirect/SMTP precisam de validacao real. Criacao de agencia desativada no fluxo de funcionario, inclusive apos reload. Nenhuma conta real criada ou convite enviado; frontend ainda nao publicado. Consulte ACCESS.md para ativar login obrigatorio no build.

Validacao final desta etapa: build Webpack aprovado com NEXT_PUBLIC_REQUIRE_LOGIN=true; 10 testes especificos de acesso aprovados (dono concede/revoga; funcionario atualiza demanda; conta pendente; selecao Sou dono sem elevacao; entrada anonima protegida; desktop/mobile e axe). Rodada de regressao anterior: 36 unitarios e 44 browser aprovados, antes dos ajustes finais de contraste/rotulo/redirect. SQL transacional repetido com concessao pelo dono tambem aprovado. Nao foi feito teste de email real nem publicacao. Avisos preexistentes de senhas vazadas e funcoes legadas autenticadas constam em ACCESS.md; anon foi explicitamente revogado nas funcoes legadas.

## 2026-10-25 — menu mobile e recuperacao local
Corrigido clipping do menu Adicionar pelo overflow do cabecalho. Configuracoes de dono conectado agora permitem ler IndexedDB e exportar backup local sem gravar na nuvem; importacao continua explicita com confirmacao existente. Build webpack passou; 12 testes de acesso, menu clicavel e exportacao de cliente/assinatura em desktop/mobile passaram. Banco real consultado somente para contagens: workspace do dono estava na versao 0, sem registros. Recuperacao real depende do navegador/origem do usuario e nao foi declarada concluida.

## 2026-11-01 — canais individuais dos clientes
Perfil Instagram, planejamento de publicacoes (imagem/Reel), edicao/cancelamento e horarios UTC-3 persistidos no documento por cliente; WhatsApp com preferencias off/fluxo/IA, simulacao explicita de regras e orientacoes/orcamento de referencia. Automacoes reais permanecem indisponiveis ate onboarding Meta e backend por cliente; IA nao conectada nem cobrada. Backups antigos continuam validos; sem mudancas de schema ou dados em producao.
Validacao: 41 testes unitarios passaram; build Next webpack com login obrigatorio passou; 20 testes Playwright desktop/mobile Chromium passaram incluindo isolamento/persistencia, falha de gravacao, permissao viewer, acesso de funcionarios, recuperacao local, fluxo de atendimento humano e ausencia de chamadas externas no teste de IA. Axe no dialogo passou. Corrigido scroll da pagina atras do dialogo no mobile, com restauracao do overflow ao fechar. Nenhum teste usou conta real de cliente ou comprovou publicacao Meta. Esta etapa ainda nao publicada.

## 2026-11-01 — acabamento premium e ritmo da operacao
Atualizacao de tipografia, sidebar escura, dourado, cards, estados de interacao e avisos. Novo OperationRhythm mostra proporcao real de demandas concluidas entre todas as nao arquivadas, com estado vazio e atalhos funcionais. Sem numeros ficticios ou animacoes em loop; reduced-motion respeitado. Corrigido overflow horizontal da decoracao do cabecalho sem cortar o menu.
Build webpack com login obrigatorio passou. 24 testes desktop/mobile Chromium passaram, incluindo progresso 1/3, estado vazio 0, atalhos, acessibilidade Axe da secao, largura comparada ao clientWidth e regressao dos canais/login. Capturas premium-desktop.png e premium-mobile.png inspecionadas em artifacts/; dados simulados de teste. Esta atualizacao visual ainda nao foi publicada.

Publicacao desta etapa autorizada pelo usuario em 2026-11-01. Release com visual premium, ritmo e canais por cliente; envios reais e IA permanecem pendentes de configuracao.
