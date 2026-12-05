# Publicação — Alta Captura Gestão

**Produção:** https://gestao.altatour.online — VPS Hostinger KVM 2 (`srv2171651`, 187.53.122.91), projeto Docker `alta-captura-gestao`.
**Tudo na VPS desde 05/12/2026:** app Next.js + banco próprio (SQLite embutido no Node, arquivo `/data/gestao.db` no volume `gestao_data`) + backup diário. Sem Supabase e sem Render (o Render free hibernava e o Supabase free pausou o projeto).

## Como funciona
- Proxy compartilhado da VPS: projeto `proxy` (Caddy em `/opt/proxy`, portas 80/443, HTTPS automático). Cada sistema entra na rede `proxy` e ganha um arquivo em `/opt/proxy/sites/`.
- DNS: `A gestao → 187.53.122.91` na zona `altatour.online` (Hostinger).
- Compose: `deploy/hostinger/docker-compose.yml`.
  - `init` (imagem `node:24`, tem git) clona este repositório público (sem token) na branch `GIT_REF`, roda `npm ci`, `npm test` e `npm run build -- --webpack`. Teste quebrado = não publica.
  - `web` só sobe se o `init` passar. `DATA_DIR=/data`.
  - `backup` faz `VACUUM INTO /data/backups/gestao-AAAA-MM-DD.db` todo dia e guarda 14 dias (`scripts/backup-loop.mjs`).
- Build fixa `NEXT_PUBLIC_SERVER_DATA=true` (dados no servidor) e `NEXT_PUBLIC_REQUIRE_LOGIN=true` (login obrigatório).

## Backend próprio (`src/server`)
- `store.ts`: contas (senha com scrypt), sessões (cookie httpOnly, 30 dias, só o hash no banco), papéis (`admin` dono, `editor`, `viewer`, `employee`), documento da agência com versão, projeção do funcionário e auditoria (`audit`).
- `http.ts`: banco único por processo, conferência de origem nas escritas, limite de tentativas de login.
- Rotas: `/api/auth/{session,login,signup,logout,password}` e `/api/agency/{document,task-status,members}`.
- Primeira conta criada vira o dono e cria a agência. As demais só entram depois que o dono vincula o e-mail a uma pessoa da Equipe. Não há e-mail automático: o dono redefine a senha de funcionário em Configurações → Acessos, e cada um troca a própria senha em Configurações.

## Publicar uma versão nova
1. Commit na `main` deste repositório (o CI `.github/workflows/gestao-quality.yml` roda testes e build).
2. hPanel → VPS → Docker Manager → `alta-captura-gestao` → **Implantar/Redeploy** (ou API `vps_docker_create` com o mesmo compose, **mantendo as variáveis**).
3. Conferir os logs (`BUILD_OK <branch>`) e abrir o site. O proxy só precisa ser reiniciado na primeira publicação ou se o domínio mudar.

## Variáveis (Docker Manager → alta-captura-gestao → Environment)
| Variável | Valor |
|---|---|
| `GIT_REF` | branch publicada (padrão `main`). Nenhuma variável secreta. |

## Backup e restauração
- Cópias em `/data/backups` (volume `alta-captura-gestao_gestao_data`), mais o backup semanal da VPS na Hostinger.
- Restaurar: parar o projeto, substituir `/data/gestao.db` pela cópia desejada, iniciar. Além disso, Configurações → Exportar backup gera um JSON dos dados da agência.

## Validação após publicar
HTTPS, páginas no computador e no celular, criar a conta do dono, login de funcionário, salvar e recarregar um registro, sair, e conferir que sem login nenhum dado aparece.

## Atenção ao publicar uma versão nova
- Use **recriar o projeto** (Docker Manager → Deploy / API `vps_docker_create` com o mesmo compose). Assim o `web` só sobe depois do `init` terminar o build.
- **Não** use "Reiniciar" para publicar: ele sobe o `web` ao mesmo tempo que o `init` apaga e recompila `/app`, e o site fica na versão antiga ou quebrado até um novo deploy (aconteceu em 05/12).
- Atualizações do banco (tabelas novas, cargos) rodam sozinhas quando o servidor abre o arquivo; o documento antigo nunca é apagado e o backup diário fica em `/data/backups`.

- Desde 05/12 o `init` compila numa pasta temporária e só troca `/app` se testes e build passarem. Build com erro mantém a versão anterior no ar (procure `BUILD_FAILED_KEPT_PREVIOUS` nos logs).
