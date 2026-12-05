# Roadmap — Alta Captura · Gestão

Status: ✅ feito · 🔨 em andamento · ⏳ próximo · 🔒 depende de acesso/decisão do dono

## Diagnóstico (auditoria de 05/12/2026)
| Módulo | Status |
|---|---|
| Dashboard executivo | Parcial — entradas, a receber, a pagar, saldo. Falta lucro, produtividade, metas |
| Clientes | Parcial — cadastro, mensalidade, canais, entregas. Falta contratos, arquivos, histórico |
| Tarefas (Demandas) | Parcial — quadro/lista, responsável, prazo, 3 status. Falta prioridade, checklist, comentários, anexos, aprovação, histórico |
| Produção de conteúdo | Quase nada — só planejamento de canais por cliente |
| CRM | Não implementado aqui (existe o `crm-alta` à parte) |
| Financeiro | Parcial — recebimentos, despesas, assinaturas, pagamento da equipe. Falta comissões, adiantamentos, rentabilidade por cliente |
| Equipe | Parcial — cadastro e acesso de funcionário. Falta cargos/permissões configuráveis, metas |
| Central de conhecimento | Não implementado |
| Login dono/funcionário | Funcional, precisa correção (editor/viewer veem tudo) |
| Instagram / WhatsApp | Parcial — desligados, sem credenciais Meta |

## P0 — Base e segurança
- ✅ CI movido para a raiz (`.github/workflows/gestao-quality.yml`); antes ficava na subpasta e nunca rodava.
- ✅ Docs corrigidas (referências a arquivos inexistentes, domínio novo).
- 🔨 **Tudo na VPS (05/12):** backend próprio (`src/server`, SQLite embutido, sessões em cookie, permissões no servidor, auditoria, backup diário) no lugar do Supabase; DNS e projeto Docker criados. Código no repositório público `-alta-captura-gestao.` (sem token na VPS). Falta: reiniciar o projeto `proxy`. Depois: criar a conta do dono, importar os dados antigos e suspender o Render.
- ⏳ Reescrever os 4 testes de navegador que simulavam o Supabase (`cloud-access`, `employee-access`, `premium-dashboard`, `client-channels`) para a API própria — hoje estão marcados como pulados.
- ⏳ Conectores Instagram/WhatsApp: mover o armazenamento (ainda Supabase) para o banco próprio quando houver credenciais da Meta.
- 🔒 Dados antigos: o Supabase `qtaxpdixdnodxvxyvddp` foi pausado pelo plano grátis (05/12). Baixar o backup no painel (Database → Backups) e importar o documento da agência no banco novo.

## P1 — Estrutura (próximo passo)
- ⏳ Trocar o documento JSON único por tabelas por entidade (clientes, lançamentos, assinaturas, equipe, tarefas…), todas com `workspace_id`, e papéis/permissões configuráveis validados em `src/server`. Migração com backup, sem apagar o documento antigo.

## P2 — Operação
- ⏳ Tarefas completas: prioridade, subtarefas/checklist, comentários, anexos (Storage), histórico, aprovação.
- ⏳ Produção de conteúdo: calendário editorial, captações, roteiros, edição, aprovação interna e do cliente, publicações, metas por cliente.

## P3 — Comercial e gestão
- ⏳ CRM dentro do sistema (decidir: trazer o `crm-alta` ou integrar).
- ⏳ Financeiro: comissões, adiantamentos, rentabilidade por cliente, relatórios.
- ⏳ Dashboard executivo com lucro líquido, produtividade e metas.

## P4
- ⏳ Central de conhecimento (processos, treinamentos, briefings, metodologia).
- 🔒 Instagram/WhatsApp com credenciais Meta.
- ⏳ Refino visual premium e quebra do `workspace.tsx` (2.354 linhas) em componentes.
