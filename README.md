# Alta Captura · Gestão

Sistema independente de operação de agência. Não modifica Alta Base, GestiPix ou o site institucional. A primeira versão tem clientes, recebimentos, despesas, assinaturas, equipe, demandas, cards, gráficos e backup.

## Executar

Node.js 24 recomendado. PowerShell:

```powershell
cd alta-captura-gestao
npm.cmd ci
npm.cmd run dev
```

Abra http://127.0.0.1:3101. Produção local: npm.cmd run build e npm.cmd run start. Porta exclusiva 3101. Publicado em https://gestao.altatour.online (VPS Hostinger). Consulte HOSTING.md para publicação e CLAUDE.md/ROADMAP.md para o estado atual.

## Dados e modo local

Os dados reais começam vazios e são persistidos em IndexedDB, neste navegador. Recarregar mantém os registros. Limpar os dados do navegador, trocar de perfil ou trocar de dispositivo não os transfere. Use Configurações → Exportar backup. Importação valida a estrutura e pede confirmação antes de substituir os dados.

"Ver exemplo" usa dados fictícios explicitamente identificados e mantidos somente em memória. Alterações no exemplo não afetam dados reais. Um backup marcado como exemplo não pode ser importado como operação real.

Cadastros falhos não são anunciados como salvos. Escrita usa controle de versão para rejeitar alterações concorrentes de outras abas, evitando sobrescrita silenciosa. Recarregue antes de tentar novamente após um conflito.

## Regras financeiras

- Valores inteiros em centavos, apresentados em BRL.
- Vencimento e confirmação de pagamento são informações separadas.
- Caixa considera a data efetiva da confirmação, não o vencimento.
- Mensalidades, assinaturas e pagamentos da equipe geram previsões nos períodos configurados. A previsão é materializada quando confirmada ou editada.
- Vencimentos nos dias 29–31 são ajustados ao último dia do mês.
- Mensalidade e pagamento de equipe exigem valor e dia para gerar recorrência; ambos são opcionais nos cadastros.
- Assinaturas anuais entram no caixa previsto no mês da renovação. O custo mensal equivalente divide por 12.
- Pausar ou arquivar um cadastro interrompe novas previsões, preservando registros efetivamente lançados.
- O calendário/listagem apresenta o período selecionado. Use o seletor para consultar meses anteriores ou futuros.
- Arquivamento é reversível no filtro Arquivados; não há exclusão definitiva pela interface.
- Exportação CSV neutraliza fórmulas executáveis.
- Despesas em outra moeda devem ser registradas pelo valor em reais. Câmbio automático, conciliação bancária, tributos, folha de pagamento formal e emissão fiscal não fazem parte desta versão.

## Servidor próprio (produção)

Em produção (`NEXT_PUBLIC_SERVER_DATA=true`) os dados ficam no banco do próprio servidor (`src/server`, SQLite em `DATA_DIR`). Ver HOSTING.md. A seção abaixo descreve a integração antiga com Supabase, mantida só como histórico.

## Supabase (histórico)

A integração foi preparada com autenticação por e-mail/senha, banco com RLS e controle de versão. Sem configuração, não há tentativa de enviar os dados para a nuvem. O banco principal e as tabelas WhatsApp ja foram preparados no projeto exclusivo; nao reaplique scripts de criacao no banco existente. Consulte ROADMAP.md para as pendencias atuais.

1. Criar um projeto exclusivo para a gestão Alta Captura.
2. Revisar e aplicar supabase/migrations/001_workspace.sql no projeto exclusivo.
3. Criar as contas autorizadas em Supabase Auth.
4. Configurar NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY em .env.local ou no ambiente de execução. Não usar service_role no cliente.
5. Reiniciar o servidor. Em Configurações, entrar na conta e criar o workspace caso não exista.
6. Conceder acesso de outros gestores inserindo membership autorizado, pelo administrador do projeto Supabase.

Os papéis admin/editor podem alterar o documento; viewer só pode ler. Todos os membros autorizados leem o documento completo. Reservar o acesso a gestores e financeiro: o cadastro de uma pessoa na Equipe não cria uma conta nem concede acesso. Separação de dados sensíveis por departamento exige políticas adicionais antes de liberar o sistema à equipe inteira.

Os dados locais não são migrados automaticamente. Exporte um backup e importe explicitamente no workspace depois de conectado. A importação pede confirmação e substitui o documento.

A operação compartilhada real precisa ser validada com credenciais, políticas e usuários de teste. O documento JSON facilita este MVP; normalização por entidades e auditoria por usuário podem ser adicionadas sem transformar os cadastros em workflows obrigatórios.

Referências: https://supabase.com/docs/reference/javascript/initializing e https://supabase.com/docs/guides/database/postgres/row-level-security.

## Arquitetura

- src/lib/model.ts: tipos, dinheiro, datas, recorrências, validação e relatórios.
- src/lib/local.ts: persistência local transacional e proteção contra concorrência.
- src/lib/cloud.ts: conexão autenticada e atualização com comparação de versão.
- src/components/data-provider.tsx: contexto de dados, persistência e modo de exemplo.
- src/components/workspace.tsx: áreas, cadastros e gráficos interativos.
- src/app: rotas Next.js e layout. Dados internos não devem ser indexados.
- supabase/migrations: migração preparada, sem execução automática.
- tests: testes financeiros e de navegação/persistência.

## Testar

```powershell
npm.cmd test
npm.cmd run build
npm.cmd run test:e2e
```

Playwright requer Chromium previamente instalado (npx.cmd playwright install chromium). A suíte cobre cadastros, persistência, confirmação financeira, recorrências, equipe, demandas, isolamento do exemplo, responsividade e axe. Ver VALIDATION.md para os resultados desta entrega.

GitHub, Render e Supabase continuam dependendo da definição dos destinos e acessos. A autorização de criação deste sistema não foi usada para publicar ou alterar outros projetos.

## Instagram
Area /instagram: metricas oficiais, regras sem IA e simulador local. Consulte INSTAGRAM.md para configuracao, testes e limites. Credenciais Meta ainda nao fornecidas; envios reais desativados.

## Primeiro acesso simplificado
Login prepara automaticamente o espaco proprio quando a conta ainda nao tem vinculo. Nao precisa criar workspace manualmente. Em falha, Configuracoes > Preparar meu acesso tenta novamente. Usa a funcao create_agency_workspace instalada no SQL inicial; preserva vinculos e papeis existentes. Dados locais continuam no navegador e nao sao importados automaticamente.

## WhatsApp opcional
Area /whatsapp: regras sem IA, menus por numeros e simulador, independente do Instagram. Consulte WHATSAPP.md. Funciona sem conectar; numero real e bot ficam desligados ate configuracao e ativacao autorizadas.
