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
- ✅ **Tudo na VPS (05/12):** backend próprio (`src/server`, SQLite embutido, sessões em cookie, permissões no servidor, auditoria, backup diário) no lugar do Supabase. No ar em https://gestao.altatour.online (HTTPS ok, 48/48 testes na publicação). Falta: dono criar a conta, importar os dados antigos e suspender o Render.
- ⏳ Reescrever os 4 testes de navegador que simulavam o Supabase (`cloud-access`, `employee-access`, `premium-dashboard`, `client-channels`) para a API própria — hoje estão marcados como pulados.
- ⏳ Conectores Instagram/WhatsApp: mover o armazenamento (ainda Supabase) para o banco próprio quando houver credenciais da Meta.
- ✅ Dados antigos importados (05/12): backup do Supabase pausado (26/11, documento versão 27 de 19/11) → conta nova. 3 clientes, 6 lançamentos, 4 assinaturas, 3 pessoas, 2 demandas. O Supabase segue pausado, sem nada apagado.

## P1 — Estrutura
- ✅ **Tabelas por entidade (05/12):** `clients`, `tasks`, `entries`, `subscriptions`, `team_members` (uma linha por registro, com `workspace_id`). Migração automática na abertura do banco; o documento antigo fica guardado em `documents` (nunca apagado).
- ✅ **Cargos com permissões por módulo:** Clientes / Demandas / Financeiro / Equipe = sem acesso, ver ou editar. Cargos padrão "Edição total" e "Consulta" (os antigos editor/viewer viraram esses cargos). Sem Financeiro, a pessoa não vê mensalidades nem salários e não consegue alterá-los. Tudo validado no servidor.
- ✅ **Histórico:** cada criação/alteração/exclusão grava quem, quando, antes e depois (`entity_history`); o dono vê em Configurações.
- ⏳ Próximo: salvar por registro (hoje a tela ainda envia a lista toda e o servidor compara), histórico dentro de cada cliente/demanda.

## Organização visual (05/12)
- ✅ Status com cor própria (ativo verde, pausado âmbar, atrasado vermelho, a vencer dourado, em andamento azul, arquivado cinza).
- ✅ Assinaturas, clientes e equipe: pausados/inativos ficam num bloco separado no fim, com cartão apagado e aviso de que não entram nos custos/previsões. Botão Pausar/Reativar direto no cartão.
- ✅ Visão geral: bloco "Atenção agora" com os atrasados reais (mês atual + 2 anteriores, a receber e a pagar) e botão de confirmar; números do mês renomeados (Entrou, Falta receber, Falta pagar, Resultado do mês) e previsão de fechamento do mês.
- ✅ Simplificação etapa 1: menu agrupado (Hoje · Dinheiro · Trabalho · Canais), barra fixa embaixo no celular (Hoje, Dinheiro, Tarefas, Clientes, Mais), abas A receber / A pagar / Assinaturas, tela Hoje com "Próximos 7 dias" (tarefas + contas) e relatório do mês recolhido. Cabeçalho compacto no celular.
- ✅ Simplificação etapa 2: calendário de conteúdo em Tarefas (visão Calendário, padrão): Ideia → Roteiro → Gravação → Edição → Aprovação → Agendado → Postado, formato, data de postagem, checklist e botão "Avançar". Conteúdos combinados por mês no cliente (X de Y postados).
- ✅ Colaborador: tela "Meu dia" — para hoje, próximos dias, briefing, checklist marcável e botão "Terminei · ir para próxima etapa" (servidor só deixa mexer na própria demanda).
- ✅ Link de aprovação do cliente (sem login, 30 dias, um por conteúdo): cliente vê arquivo + legenda e aprova (→ Agendado) ou pede ajuste com comentário (→ Edição). Botão Enviar no WhatsApp. Comentário aparece no calendário e no Meu dia do colaborador. Briefing interno e valores nunca aparecem no link.
- ✅ Hoje mostra "Retorno dos clientes" (ajustes em aberto primeiro, aprovações dos últimos 7 dias). Checklist padrão por formato com um toque no cadastro do conteúdo.
- ✅ Pagamento parcial em recebimentos e despesas ("Paguei parte"/"Recebi parte"): cada parte com valor e data, barra de progresso, restante continua em aberto; caixa pela data de cada parte; remover uma parte reabre.

## Modo ação (06/12)
- ✅ Tela inicial abre em **Missões do dia** (`src/lib/missions.ts`): cobrar atrasados, ajustes pedidos pelo cliente, postar hoje, atrasados, pagar, mandar para aprovação, tarefas de hoje, recebimentos do dia, clientes com menos conteúdo planejado que o combinado, conteúdo da semana sem responsável. Cada missão com o botão que resolve; "Pular hoje" fica só neste aparelho.
- ✅ Cobrar no WhatsApp (mensagem pronta com o valor que falta) nas missões, em A receber e na ficha do cliente (`src/lib/whatsapp-link.ts`).
- ✅ Ficha do cliente: contrato, atrasados de meses anteriores, conteúdos do mês (postados x combinados), último retorno, financeiro do mês, tarefas, observações e "Enviar resumo do mês" (texto sem valores).

## Prospecção (06/12)
- ✅ Área **Prospecção** (`src/lib/prospecting.ts`, `src/components/prospecting.tsx`, tabela `leads` com permissão de Clientes): ideia do CRM antigo trazida para dentro da gestão e genérica para qualquer nicho. Sequência de 4 toques (hoje, +2, +5, +9 dias) com mensagem pronta usando os "2 pontos de melhoria"; botões Abrir WhatsApp/Instagram (copia a mensagem), Enviei, Respondeu; funil Novo → Abordado → Respondeu → Qualificado → Reunião → Proposta → Fechado/Perdido; qualificação em 4 perguntas; metas da semana (100 abordadas, 15 respostas, 5 reuniões); "Fechou! Virar cliente" cria o cliente. Missões do dia mostram a reunião de hoje e a fila de abordagens agrupada.
- ⏳ Depois: editar mensagens e metas pela tela.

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


## 15/12/2026 — Rebrand Alta OS
- Nome do sistema: **Alta OS** (marca: mira da câmera + A + ponto de gravação).
- Temas claro (creme) e escuro (preto), seguindo o celular, com botão para trocar.
- Hoje reorganizada: o pulso do mês (quanto o mês fecha, barra do recebido, Entrou/Falta receber/Falta pagar/Resultado) abre a tela, emoldurado pela mira; missões logo abaixo.
- Login e página de aprovação do cliente com a nova marca. Dourado oficial #C8A862.
- A fazer: revisar telas menos usadas (Canais, Configurações) no tema escuro conforme aparecerem.

## 15/12/2026 (tarde) — Alta OS no estilo Instagram
- Clientes como stories na Hoje (`src/lib/stories.ts`): anel dourado = pagamento atrasado, conteúdo atrasado, post hoje ou ajuste pedido. Toque abre o perfil.
- Perfil do cliente como perfil do Instagram: @ do Instagram, números (posts do mês/combinado, mensalidade, em atraso), WhatsApp/E-mail/Resumo e a grade do mês (cor por etapa, borda vermelha se atrasado, "+ Planejar" para o que falta do combinado; toque abre o conteúdo). Financeiro, cobranças, entregas e observações continuam abaixo.
- Barra de baixo: Hoje, Agenda, + (folha Criar: conteúdo, tarefa, cliente, lead, recebimento, despesa — conforme permissão), Dinheiro, Clientes. Menu completo no botão do topo.
- Tema: botão sol/lua (claro/escuro), começa como o celular.


## 21/12/2026 — Visual limpo
- Branco, preto e dourado só como detalhe; fonte única Geist; tema claro como padrão (escuro pelo botão).
- Saíram: serifa itálica, caixa-alta, sombras, blocos pretos, emojis das missões (viraram ícones), mira decorativa.
- Hoje: título + data, clientes, resumo do mês em cartão branco, missões. Resumo de A receber/A pagar em lista no celular.
- Pendente: Next.js 16.4.3 tem avisos de segurança moderados (corrigidos na 16.5.x) — atualizar com teste.


## 21/12/2026 (2ª passada) — Acabamento premium
- Hoje abre com saudação e o cartão do mês com gráfico do caixa dia a dia (real + previsão), centavos discretos.
- Textos miúdos (8–11px) do CSS antigo subiram para 12px; fim da caixa-alta herdada; botões secundários sem contorno; sombra mínima nos cartões.
- Next.js 16.5.3.


## 21/12/2026 — Equipe e convites
- Funcionário não precisa mais criar conta e esperar liberação: o dono toca em Convidar no cartão da pessoa, envia o link (WhatsApp ou copiar) e ela cria a senha e já entra no Meu dia.
- Tela Equipe: acesso de cada pessoa dentro do próprio cartão (sem acesso / convite enviado / com acesso, definir senha, remover); gestores com cargo em um painel só; formulário antigo por e-mail recolhido.
- Configurações aponta para Equipe (os acessos saíram de lá para não ficar em dois lugares).
- Convite aberto: "Convidar funcionário" gera um link sem precisar cadastrar a pessoa antes; ela informa nome, e-mail e senha e entra na equipe sozinha.

## 21/12/2026 — Prospecção nova, com IA
- Aba Prospecção refeita e **só do dono**: fila "Para hoje" (retornos vencidos + até 15 novos por dia, um botão por linha, "Fila do dia concluída"), tabela de leads com busca e filtros, ficha do lead, importação por CSV (com prévia e WhatsApp duplicado recusado) e os quatro números (abordados na semana, taxa de resposta, reuniões, fechados) com quebra por nicho.
- Sequência: abertura → Retorno 1 (dia 3) → Retorno 2 (dia 7) → "Sem interesse" 3 dias depois, sem resposta. Portfólio, reunião e proposta com texto editável. Tudo abre o `wa.me` com um clique; nada é enviado sozinho.
- IA dentro do sistema (Anthropic, chave do dono guardada no servidor): escreve a abertura e sugere a continuação quando o dono cola a resposta do lead.
- Saíram as metas semanais (100/15/5) e as 4 perguntas de qualificação; leads antigos foram convertidos sem perda.
- Falta: o dono colar a chave em Prospecção → Mensagens e IA. Segunda fase (só se o volume justificar): WhatsApp oficial.

## 22/12/2026 — Prospecção: lista de contatos em destaque
- A lista de contatos virou a tela principal: adicionar na primeira linha, editar na própria linha, trocar status no seletor e botão WhatsApp por contato. Números ao lado (abordados na semana, responderam, aberturas que mais respondem).
- Biblioteca de aberturas com título e {nome}; o contato guarda qual abertura foi usada.
- IA: até três sugestões de resposta, cada uma com o seu botão "Enviar no WhatsApp".
- Nada foi removido: fila "Para hoje", retornos, portfólio, reunião, proposta e números por nicho continuam, em espaços menores.
