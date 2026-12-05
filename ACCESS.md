# Dono e funcionario

Entrada /entrar, com Sou dono e Sou funcionario. Selecao e orientacao visual; o papel efetivo sempre vem de agency_members no banco. Admin existente representa o dono. Editor/viewer existentes continuam compativeis, mas nao podem conceder acesso.

Funcionario: cria conta com email e senha propria e confirma email. Dono entra em Configuracoes > Acessos dos funcionarios, seleciona pessoa da Equipe e email confirmado e libera. Nao existe envio de convite por email pelo dono nesta versao; o cadastro inicial e feito pelo proprio funcionario. Pessoa na Equipe nao e automaticamente conta. O dono pode revogar acesso sem excluir usuario ou historico.

No Supabase Auth > URL Configuration, conferir Site URL do dominio publicado e permitir redirect https://gestao.altatour.online/entrar . Revisar provedor SMTP, limites de envio e entrega da confirmacao antes do uso real. Nao enviar senhas pelo chat. Administrador tambem pode preparar conta autorizada pelo painel Auth conforme politica interna.

Aplicada migration agency_employee_access no projeto exclusivo qtaxpdixdnodxvxyvddp. Nao reaplicar setup-employee-access.sql. Funcoes privadas SECURITY DEFINER com auth.uid e membership real; wrappers publicos SECURITY INVOKER, sem execucao anonima. Nenhuma chave service_role necessaria no navegador/novas telas.

Funcionario nao le agency_documents. RPC devolve so demandas atribuidas a team_member_id nao arquivadas, e clientes associados com id/nome/servico. Sem emails/telefones, notas privadas de cliente, financeiro, custos, mensalidades e salarios. Observacoes das demandas SAO visiveis ao funcionario: dono deve escrever ali apenas informacoes de execucao.

Funcionario pode alterar somente status de sua demanda. Validacao de membership e versao a cada chamada; lock no documento impede sobrescrever mudancas concorrentes. Demanda de outra pessoa e status invalido negados. Login de funcionario sem membership nao cria agencia, inclusive apos reload. Owner bootstrap anterior continua para novos donos, em workspace proprio; nao promove funcionario de workspace existente.

Tela de login obrigatoria na raiz depende de NEXT_PUBLIC_REQUIRE_LOGIN=true no ambiente ANTES do build. Sem essa flag, modo local existente continua disponivel para navegacao anonima sem acesso aos dados remotos; entrada explicita em /entrar funciona. Este arquivo nao ativa a flag nem publica o codigo. Para a liberacao online configurar a flag no Render, validar cadastro/confirmacao real e publicar com autorizacao. Revogacao bloqueia novas consultas e escritas; nao apaga dados ja vistos na memoria do navegador.

Testes SQL com usuarios/workspace temporarios e ROLLBACK em supabase/test-employee-access.sql verificam leitura filtrada, proibicao de documento completo, escrita propria, bloqueio de outras demandas, conflito e revogacao. Nenhuma conta real de funcionario criada nesta etapa. Testes browser usam chamadas de Auth/Supabase simuladas; nao substituem validacao de entrega de email e duas sessoes reais.

Auditoria Supabase: acesso anonimo as funcoes legadas agency_has_role e create_agency_workspace removido via agency_auth_function_grants. Avisos de SECURITY DEFINER para autenticados nessas funcoes legadas continuam por compatibilidade; revisar futuramente. Protecao de senhas vazadas estava desativada (https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection). Nenhuma nova funcao privilegiada criada em schema exposto; wrappers publicos sao invoker.

## Equipe: link compartilhavel
A aba Equipe agora tambem mostra os controles de acesso do dono, preservados em Configuracoes. Copiar link de cadastro gera /entrar?perfil=funcionario na origem atual, sem email, token ou permissao embutida. O destinatario abre diretamente Sou funcionario. Copia indisponivel mostra alternativa manual. Continua sendo cadastro seguido de liberacao explicita pelo dono, nao convite automatico nem envio de email pelo sistema. Confirmacao de email real e allowlist do redirect no Supabase precisam ser homologadas antes do uso. Nenhuma policy, conta ou dado remoto foi alterado.
