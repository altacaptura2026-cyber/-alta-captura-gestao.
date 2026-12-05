# Canais por cliente

A aba Clientes abre Instagram e WhatsApp de cada empresa. Dados opcionais em Client.channels, incluídos no documento e nos backups existentes, sem migration nem credenciais adicionais. Documentos anteriores continuam válidos. A projeção do funcionário continua sem estes campos; viewer não grava.

Implementado: perfil, rascunhos/planejamento de imagem ou Reel, edição/cancelamento e horários de Brasília; preferências de WhatsApp desligado/fluxo/IA; regras por palavras-chave em ordem, prévia e passagem para humano; orientações e orçamento de referência de IA. Planejamento não é publicação automática. Escolha de IA não ativa provedor nem impõe limite de cobrança.

Pendente para operação externa: concluir app Meta, autorização por cliente, guardar tokens em armazenamento privado no servidor, renovar/revogar conexões, rotear webhooks por conta/número, fila persistente com execução e idempotência, confirmação da Meta e histórico por cliente. O conector legado da agência continua separado e não é reutilizado como conta dos clientes. Não há tarefas em timer de navegador nem envio/IA simulado como real.

Integração IA exige escolha e configuração de provedor, autorização dos dados e orçamento aplicado atomicamente no servidor antes de ativar. Nenhuma chave deve ser incluída no JSON dos clientes. Nenhuma automação real está ativada nesta entrega.

Validação: npm test; build Next via --webpack com NEXT_PUBLIC_REQUIRE_LOGIN=true; Playwright client-channels.spec.ts e employee-access.spec.ts (Auth/REST simulados, sem escrita real). Testes não substituem autorização Meta e publicação real homologada.
