import { test, expect, type Page } from "@playwright/test";
// Estes testes simulavam o Supabase, substituído pela API própria (src/server).
// Reescrever contra /api/* — ver ROADMAP.md (P0).
test.skip(true, "Fluxo antigo do Supabase; aguardando reescrita para a API própria.");
const userId = "11111111-1111-4111-8111-111111111111",
  workspaceId = "22222222-2222-4222-8222-222222222222";
async function mockCloud(
  page: Page,
  options: {
    linked?: boolean;
    memberError?: boolean;
    createError?: boolean;
    role?: string;
  } = {},
) {
  let linked = Boolean(options.linked),
    creates = 0,
    writes = 0;
  let document = {
    data: {
      schemaVersion: 1,
      clients: [],
      entries: [],
      subscriptions: [],
      team: [],
      tasks: [],
    },
    version: 0,
  };
  const user = {
    id: userId,
    email: "gestao@example.test",
    aud: "authenticated",
    role: "authenticated",
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: {},
    identities: [],
    created_at: new Date().toISOString(),
  };
  const encoded = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const token =
    encoded({ alg: "HS256", typ: "JWT" }) +
    "." +
    encoded({
      sub: userId,
      aud: "authenticated",
      role: "authenticated",
      exp: Math.floor(Date.now() / 1000) + 3600,
    }) +
    ".test-signature";
  await page.route(
    "https://qtaxpdixdnodxvxyvddp.supabase.co/**",
    async (route) => {
      const request = route.request(),
        url = new URL(request.url()),
        path = url.pathname;
      const reply = (body: unknown, status = 200) =>
        route.fulfill({
          status,
          contentType: "application/json",
          body: JSON.stringify(body),
        });
      if (path === "/auth/v1/token")
        return reply({
          access_token: token,
          refresh_token: "mock-refresh-token",
          token_type: "bearer",
          expires_in: 3600,
          user,
        });
      if (path === "/auth/v1/user") return reply(user);
      if (path === "/auth/v1/logout") return route.fulfill({ status: 204 });
      if (path === "/rest/v1/agency_members") {
        if (url.searchParams.get("role") === "eq.employee") return reply([]);
        expect(url.searchParams.get("user_id")).toBe("eq." + userId);
        if (options.memberError)
          return reply({ message: "database unavailable", code: "XX000" }, 500);
        return reply(
          linked
            ? [{ workspace_id: workspaceId, role: options.role || "admin" }]
            : [],
        );
      }
      if (path === "/rest/v1/rpc/create_agency_workspace") {
        creates++;
        if (options.createError)
          return reply({ message: "permission denied", code: "42501" }, 403);
        linked = true;
        return reply(workspaceId);
      }
      if (path === "/rest/v1/agency_documents") {
        expect(url.searchParams.get("workspace_id")).toBe("eq." + workspaceId);
        if (request.method() === "PATCH") {
          writes++;
          const body = request.postDataJSON();
          document = { data: body.data, version: body.version };
          return reply([{ version: document.version }]);
        }
        return reply(document);
      }
      return reply({ error: "Unexpected mocked request" }, 400);
    },
  );
  return { creates: () => creates, writes: () => writes };
}
async function login(page: Page) {
  await page.goto("/configuracoes");
  await page
    .getByLabel("E-mail de acesso", { exact: true })
    .fill("gestao@example.test");
  await page.getByLabel("Senha", { exact: true }).fill("mock-password-only");
  await page
    .getByRole("button", { name: "Entrar na gestão", exact: true })
    .click();
}
test("primeiro login prepara acesso proprio e salva dados na nuvem sem outra etapa", async ({
  page,
}) => {
  const cloud = await mockCloud(page);
  await login(page);
  await expect(
    page.getByText("Acesso de edição:", { exact: false }),
  ).toBeVisible();
  expect(cloud.creates()).toBe(1);
  if (await page.getByRole("button", {name:"Abrir menu", exact:true}).isVisible()) { await page.getByRole("button", {name:"Abrir menu", exact:true}).click(); }
  await page.getByRole("link", { name: "Clientes", exact: true }).click();
  await page.getByRole("button", { name: "Adicionar cliente" }).first().click();
  await page.getByLabel("Nome do cliente").fill("Cliente na nuvem");
  await page.getByRole("button", { name: "Salvar cliente" }).click();
  await expect(
    page.getByRole("heading", { name: "Cliente na nuvem" }),
  ).toBeVisible();
  expect(cloud.writes()).toBe(1);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Cliente na nuvem" }),
  ).toBeVisible();
  expect(cloud.creates()).toBe(1);
});
test("erro de consulta nao cria outra agencia nem libera acesso indevido", async ({
  page,
}) => {
  const cloud = await mockCloud(page, { memberError: true });
  await login(page);
  await expect(page.getByRole("alert").first()).toContainText(
    "Não foi possível verificar seu acesso",
  );
  expect(cloud.creates()).toBe(0);
  await expect(
    page.getByRole("button", { name: "Preparar meu acesso", exact: true }),
  ).toBeVisible();
});
test("falha ao preparar acesso fica visivel e pode ser recuperada sem falso sucesso", async ({
  page,
}) => {
  const cloud = await mockCloud(page, { createError: true });
  await login(page);
  await expect(page.getByRole("alert").first()).toContainText(
    "Não foi possível preparar seu acesso",
  );
  expect(cloud.creates()).toBe(1);
  await page
    .getByRole("button", { name: "Sair da conta", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Entrar na gestão", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Adicionar", exact: true }),
  ).toBeEnabled();
});
test("conta existente de consulta nao e promovida automaticamente", async ({
  page,
}) => {
  const cloud = await mockCloud(page, { linked: true, role: "viewer" });
  await login(page);
  await expect(
    page.getByText("Acesso de consulta:", { exact: false }),
  ).toBeVisible();
  expect(cloud.creates()).toBe(0);
  if (await page.getByRole("button", {name:"Abrir menu", exact:true}).isVisible()) { await page.getByRole("button", {name:"Abrir menu", exact:true}).click(); }
  await page.getByRole("link", { name: "Clientes", exact: true }).click();
  await page.getByRole("button", { name: "Adicionar cliente" }).first().click();
  await page.getByLabel("Nome do cliente").fill("Sem permissao de escrita");
  await page.getByRole("button", { name: "Salvar cliente" }).click();
  await expect(
    page.getByText("Seu acesso é de consulta.", { exact: false }),
  ).toBeVisible();
  expect(cloud.writes()).toBe(0);
});
