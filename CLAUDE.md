# CLAUDE.md — Alta Captura · Gestão

Sistema interno de gestão da **Alta Captura** (agência de presença digital, Natal/RN). Responda sempre em **português do Brasil**, direto: o dono trabalha pelo celular.

## O que é e onde está
- Código: repositório público `altacaptura2026-cyber/-alta-captura-gestao.` (casa oficial do sistema desde 05/12/2026; a pasta `alta-captura-gestao/` do `alta-captura-studio` ficou como cópia antiga). **Não** é o `ALTA-BASE` (esse é o Gestpix, produto separado com clientes pagantes — nunca misturar).
- Produção: https://gestao.altatour.online (VPS Hostinger). Publicação: `HOSTING.md`.
- Banco: **próprio, na VPS** — SQLite embutido no Node (`node:sqlite`, sem dependência), arquivo `/data/gestao.db`, backup diário. Backend em `src/server` (store.ts + http.ts) e rotas `/api/auth/*` e `/api/agency/*`. O Supabase antigo (`qtaxpdixdnodxvxyvddp`) foi pausado pelo plano grátis e não é mais usado.
- Stack: Next.js 16 (App Router), React 19, Tailwind 4. `@supabase/supabase-js` ainda é usado só pelos conectores Instagram/WhatsApp (desligados). Testes: `node --test` via tsx (`tests/*.test.ts`) e Playwright (`tests/browser`).
- O CRM de prospecção `altacaptura2026-cyber/crm-alta` (Neon, crm.altatour.online) é provavelmente do sócio; o dono não usa (06/12). Sem integração e sem mexer nele.

## Arquitetura atual (dez/2026)
- Dados em **tabelas por entidade** (`clients`, `tasks`, `entries`, `subscriptions`, `team_members`: `workspace_id`, `id`, `position`, `data` JSON). Versão da agência em `workspaces.version` (concorrência otimista). A tela ainda lê/envia o conjunto inteiro; o servidor compara e grava só o que mudou. O documento antigo (`documents`) fica preservado como cópia — nunca apagar. `src/lib/model.ts` tem tipos, dinheiro em centavos, recorrências, relatórios e `validateData` (usado também no servidor).
- Acesso em `members`: `admin` (dono, tudo), `member` (com `role_id` → `roles.permissions` por módulo: clientes/demandas/financeiro/equipe = none/view/edit) e `employee` (só as próprias demandas, `employeeProjection`; via `employeeUpdate` muda andamento, etapa do conteúdo e itens do checklist). Sem Financeiro, `monthlyFee/dueDay` do cliente e `amount/dueDay/type` da equipe somem da leitura e são preservados na gravação. Cargos, acessos e histórico (`entity_history`): só o dono. Tudo em `src/server/store.ts`, coberto por `tests/store.test.ts`.
- Conteúdo de cliente = `Task` com `kind: "content"`, `stage`, `format`, `postDate`, `checklist` (regras em `src/lib/content.ts`); `Client.monthlyDeliverables` = conteúdos combinados por mês. Aprovação do cliente: tabela `approval_links` (token, 30 dias, um ativo por conteúdo), rota pública `/aprovar/[token]` + `/api/public/approval/[token]` (`readApproval` só expõe título, formato, data, legenda e link do arquivo; `decideApproval` grava em `Task.approvals` e no histórico como "cliente pelo link").
- Prospecção: coleção `leads` (tabela `leads`, módulo de permissão `clientes`, invisível para funcionário); regras em `src/lib/prospecting.ts`. Backups/documentos antigos sem `leads` são aceitos (`validateData` completa com lista vazia).
- Sessão em cookie httpOnly; nenhum token no JavaScript da página. Primeira conta = dono (cria a agência).
- Cargos padrão "Edição total"/"Consulta" veem o financeiro; para a equipe, criar um cargo sem Financeiro ou usar `employee`.
- Modo local (IndexedDB) existe só para desenvolvimento; produção sempre com login obrigatório.

## Regras invioláveis
1. Nunca recriar do zero nem excluir funcionalidade existente; nunca apagar usuários ou dados.
2. Nunca alterar credenciais sem autorização; nunca expor chaves. **O repositório é público**: nada de `.env`, token, senha ou dado de cliente no git.
3. Nunca mudar o banco de produção de forma destrutiva. Migração = backup antes, script revisado, documento antigo preservado.
4. Permissão sempre validada no banco/servidor (RLS ou RPC com `auth.uid()`), nunca só escondendo na tela.
5. Dinheiro sempre em centavos inteiros; vencimento e pagamento são datas separadas; caixa pela data efetiva.
6. Usar dados reais do banco; nada ilustrativo fora do modo "Ver exemplo" (que nunca vira dado real).
7. Testes (`npm test` + build) antes de toda publicação; commits descritivos; documentar mudanças relevantes aqui ou no `ROADMAP.md`.
8. Identidade **Alta OS** — visual limpo (decisão do dono, 21/12): **branco em destaque, preto para o que importa, dourado `#C8A862` só como detalhe** (fio do item ativo do menu, barra de progresso, anel do cliente com pendência, "OS" da marca, foco). Sem serifa, sem caixa-alta, sem sombra, sem emoji, sem degradê. Uma fonte só (Geist, pacote `geist`, sem depender do Google). Tema claro é o padrão; escuro só pelo botão sol/lua (guardado no aparelho). Cartões brancos com fio de 1px, raio 12 (controles 8, selos 6); botão principal preto, os demais brancos com borda. Cores só por tokens (`--canvas`, `--surface`, `--ink-1/2/3`, `--sep`, `--fill`, `--btn`, `--gold`…) na camada "ALTA OS — visual limpo" no fim do `globals.css`; nada de hex avulso em regra nova. Marca: `src/components/brand.tsx`. Fundo `#FAFAFA` com cartões brancos e sombra mínima (`--shadow-card`); topo da Hoje = saudação + cartão do mês com o gráfico do caixa (`src/lib/cashflow.ts`, `src/components/cash-chart.tsx`; linha preta = saldo real, tracejada = previsão, ponto dourado = hoje); `<Money>` deixa os centavos discretos; botões secundários sem contorno (cinza suave).
9. Arquitetura pensando em futuro SaaS para outras agências (tudo por `workspace_id`), sem complexidade desnecessária agora.
