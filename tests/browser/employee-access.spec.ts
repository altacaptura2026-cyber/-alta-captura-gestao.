import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
// Estes testes simulavam o Supabase, substituído pela API própria (src/server).
// Reescrever contra /api/* — ver ROADMAP.md (P0).
test.skip(true, "Fluxo antigo do Supabase; aguardando reescrita para a API própria.");
async function employeeCloud(page: Page, linked = true, role = "employee") {
  const id = "11111111-1111-4111-8111-111111111111",
    workspace = "22222222-2222-4222-8222-222222222222";
  let status = "todo",
    revision = 0,
    fullReads = 0,
    creates = 0,
    granted = false;
  const user = {
    id,
    email: "employee@example.test",
    aud: "authenticated",
    role: "authenticated",
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: {},
    identities: [],
    created_at: new Date().toISOString(),
  };
  const encode = (o: object) =>
    Buffer.from(JSON.stringify(o)).toString("base64url");
  const token =
    encode({ alg: "HS256", typ: "JWT" }) +
    "." +
    encode({
      sub: id,
      role: "authenticated",
      aud: "authenticated",
      exp: Math.floor(Date.now() / 1000) + 3600,
    }) +
    ".test";
  await page.route(
    "https://qtaxpdixdnodxvxyvddp.supabase.co/**",
    async (route) => {
      const request = route.request(),
        url = new URL(request.url()),
        path = url.pathname;
      const reply = (data: unknown, code = 200) =>
        route.fulfill({
          status: code,
          contentType: "application/json",
          body: JSON.stringify(data),
        });
      if (path === "/auth/v1/token")
        return reply({
          access_token: token,
          refresh_token: "fake",
          token_type: "bearer",
          expires_in: 3600,
          user,
        });
      if (path === "/auth/v1/user") return reply(user);
      if (path === "/auth/v1/logout") return route.fulfill({ status: 204 });
      if (path === "/rest/v1/agency_members") {
        if (url.searchParams.get("role") === "eq.employee")
          return reply(
            granted
              ? [{ user_id: "employee", team_member_id: "person-a" }]
              : [],
          );
        return reply(linked ? [{ workspace_id: workspace, role }] : []);
      }
      if (path === "/rest/v1/rpc/create_agency_workspace") {
        creates++;
        return reply({ message: "blocked" }, 403);
      }
      if (path === "/rest/v1/agency_documents") {
        fullReads++;
        if (role === "admin")
          return reply({
            version: 0,
            data: {
              schemaVersion: 1,
              clients: [],
              entries: [],
              subscriptions: [],
              tasks: [],
              team: [{ id: "person-a", name: "Pessoa da equipe" }],
            },
          });
        return reply({ message: "forbidden" }, 403);
      }
      if (path === "/rest/v1/rpc/agency_grant_employee") {
        expect(request.postDataJSON()).toMatchObject({
          target: workspace,
          employee_email: "staff@example.test",
          team_id: "person-a",
        });
        granted = true;
        return reply(null);
      }
      if (path === "/rest/v1/rpc/agency_revoke_employee") {
        granted = false;
        return reply(null);
      }
      if (path === "/rest/v1/rpc/agency_employee_document")
        return reply({
          version: revision,
          data: {
            schemaVersion: 1,
            clients: [
              {
                id: "client-a",
                name: "Cliente associado",
                service: "Audiovisual",
              },
            ],
            entries: [],
            subscriptions: [],
            team: [],
            tasks: [
              {
                id: "task-a",
                title: "Editar vídeo",
                status,
                clientId: "client-a",
              },
            ],
          },
        });
      if (path === "/rest/v1/rpc/agency_employee_status") {
        expect(request.postDataJSON()).toMatchObject({
          target: workspace,
          task_id: "task-a",
          expected_version: revision,
        });
        status = request.postDataJSON().next_status;
        revision++;
        return reply(null);
      }
      return reply({ message: "Unexpected request" }, 400);
    },
  );
  return { fullReads: () => fullReads, creates: () => creates };
}
async function enter(page: Page) {
  await page.goto("/entrar");
  await page
    .getByRole("button", { name: "Sou funcionário", exact: true })
    .click();
  await page
    .getByLabel("E-mail", { exact: true })
    .fill("employee@example.test");
  await page.getByLabel("Senha", { exact: true }).fill("fake-password");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
}
test("funcionario ve apenas portal e atualiza propria demanda sem documento financeiro", async ({
  page,
}) => {
  const calls = await employeeCloud(page);
  await enter(page);
  await expect(
    page.getByRole("heading", { name: "Minhas demandas" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Clientes associados" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Cliente associado", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Recebimentos", exact: true }),
  ).toHaveCount(0);
  await page.getByLabel("Andamento de Editar vídeo").selectOption("done");
  await expect(page.getByLabel("Andamento de Editar vídeo")).toHaveValue(
    "done",
  );
  expect(calls.fullReads()).toBe(0);
  expect(calls.creates()).toBe(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
  ).toBe(false);
  await page.goto("/despesas");
  await expect(
    page.getByRole("heading", { name: "Minhas demandas" }),
  ).toBeVisible();
  expect(calls.fullReads()).toBe(0);
  await page.getByRole("button", { name: "Sair da conta" }).click();
  await page.goto("/entrar");
  await expect(
    page.getByRole("button", { name: "Entrar", exact: true }),
  ).toBeVisible();
});
test("funcionario sem liberacao nao cria agencia ao entrar ou recarregar", async ({
  page,
}) => {
  const calls = await employeeCloud(page, false);
  await enter(page);
  await expect(page.getByRole("alert").first()).toBeVisible();
  await page.reload();
  await expect(page.getByRole("alert").first()).toBeVisible();
  expect(calls.creates()).toBe(0);
  expect(calls.fullReads()).toBe(0);
});

test("escolher Sou dono nao eleva o papel de funcionario", async ({ page }) => {
  const calls = await employeeCloud(page);
  await page.goto("/entrar");
  await page
    .getByLabel("E-mail", { exact: true })
    .fill("employee@example.test");
  await page.getByLabel("Senha", { exact: true }).fill("fake-password");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Minhas demandas" }),
  ).toBeVisible();
  expect(calls.fullReads()).toBe(0);
});

test("dono libera e remove acesso de pessoa da equipe", async ({ page }) => {
  await employeeCloud(page, true, "admin");
  await page.goto("/entrar");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByLabel("E-mail", { exact: true }).fill("owner@example.test");
  await page.getByLabel("Senha", { exact: true }).fill("fake-password");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Sua agência, em dia." }),
  ).toBeVisible();
  await page.goto("/configuracoes");
  await expect(
    page.getByRole("heading", { name: "Acessos dos funcionários" }),
  ).toBeVisible();
  await page
    .getByLabel("E-mail do funcionário", { exact: true })
    .fill("staff@example.test");
  await page
    .getByLabel("Pessoa da equipe", { exact: true })
    .selectOption("person-a");
  await page
    .getByRole("button", { name: "Liberar acesso de funcionário" })
    .click();
  await expect(
    page.getByText(
      "Acesso liberado. O funcionário pode entrar com a própria senha.",
      { exact: true },
    ),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Remover acesso", exact: true })
    .click();
  await expect(
    page.getByText(
      "Acesso removido. Novas consultas e alterações serão negadas.",
      { exact: true },
    ),
  ).toBeVisible();
});

test("login obrigatorio protege entrada anonima quando habilitado", async ({
  page,
}) => {
  test.skip(
    process.env.NEXT_PUBLIC_REQUIRE_LOGIN !== "true",
    "Flag de producao desligada nesta rodada",
  );
  await page.goto("/despesas");
  await expect(
    page.getByRole("heading", { name: "Entre na sua operação." }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Despesas", exact: true }),
  ).toHaveCount(0);
});

 test("menu de cadastro acessivel fora do cabecalho e recuperacao local sem escrita na nuvem", async ({page}) => {
  await employeeCloud(page,true,"admin");
  let writes=0; page.on("request",r=>{if(r.method()==="PATCH" && r.url().includes("agency_documents"))writes++});
  await page.goto("/entrar"); await page.getByLabel("E-mail",{exact:true}).fill("owner@example.test"); await page.getByLabel("Senha",{exact:true}).fill("fake-password"); await page.getByRole("button",{name:"Entrar",exact:true}).click();
  await expect(page.getByRole("heading",{level:1,name:"Sua agência, em dia."})).toBeVisible();
  await page.getByRole("button",{name:"Adicionar",exact:true}).click();
  const add=page.getByRole("button",{name:"Adicionar cliente",exact:true}).first();
  await expect(add).toBeVisible();
  expect(await add.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})).toBe(true);
  await add.click(); await expect(page.getByLabel("Nome do cliente")).toBeVisible(); await page.keyboard.press("Escape");
  await page.evaluate(async()=>{await new Promise<void>((resolve,reject)=>{const r=indexedDB.open("alta-captura-gestao",1);r.onupgradeneeded=()=>r.result.createObjectStore("documents");r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result;const tx=db.transaction("documents","readwrite");tx.objectStore("documents").put({version:3,data:{schemaVersion:1,clients:[{id:"old-client",name:"Registro antigo"}],subscriptions:[{id:"old-sub",name:"Software antigo",amount:1000,frequency:"monthly",renewalDate:"2026-10-25"}],entries:[],team:[],tasks:[]}},"workspace");tx.oncomplete=()=>{db.close();resolve()}}})});
  await page.goto("/configuracoes"); await page.getByRole("button",{name:"Procurar registros neste navegador"}).click();
  await expect(page.getByRole("status").filter({hasText:"1 clientes, 1 assinaturas"})).toBeVisible();
  const download=page.waitForEvent("download");await page.getByRole("button",{name:"Exportar registros encontrados"}).click();const file=await download;const stream=await file.createReadStream();const parts=[];for await (const chunk of stream!)parts.push(chunk);const saved=JSON.parse(Buffer.concat(parts).toString());expect(saved.data.clients[0].name).toBe("Registro antigo");expect(saved.data.subscriptions).toHaveLength(1);expect(writes).toBe(0);
 });

test("dono compartilha cadastro pela Equipe sem liberar acesso automaticamente", async ({ page }) => {
  await employeeCloud(page, true, "admin");
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (value: string) => { (window as unknown as { copiedLink: string }).copiedLink = value; } } });
  });
  await page.goto("/entrar");
  await page.getByLabel("E-mail", { exact: true }).fill("owner@example.test");
  await page.getByLabel("Senha", { exact: true }).fill("fake-password");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Sua agência, em dia." })).toBeVisible();
  await page.goto("/equipe");
  await expect(page.getByRole("heading", { name: "Acessos dos funcionários" })).toBeVisible();
  await expect(page.getByLabel("Link de cadastro da equipe")).toHaveValue("http://127.0.0.1:3101/entrar?perfil=funcionario");
  await page.getByRole("button", { name: "Copiar link de cadastro" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Link copiado" })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { copiedLink: string }).copiedLink)).toBe("http://127.0.0.1:3101/entrar?perfil=funcionario");
  await expect(page.getByRole("button", { name: "Remover acesso", exact: true })).toHaveCount(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async () => { throw Error("denied"); } } }));
  await page.getByRole("button", { name: "Copiar link de cadastro" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Não foi possível copiar automaticamente" })).toBeVisible();
});

test("link compartilhado abre cadastro de funcionario sem criar agencia", async ({ page }) => {
  const calls = await employeeCloud(page, false);
  await page.goto("/entrar?perfil=funcionario");
  await expect(page.getByRole("button", { name: "Sou funcionário", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Criar minha conta de funcionário" })).toBeVisible();
  await page.getByLabel("E-mail", { exact: true }).fill("employee@example.test");
  await page.getByLabel("Senha", { exact: true }).fill("fake-password");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByRole("alert").first()).toBeVisible();
  expect(calls.creates()).toBe(0);
  expect(calls.fullReads()).toBe(0);
});
