import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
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
  let document: { data: import("../../src/lib/model").Data; version: number } =
    {
      data: {
        schemaVersion: 1,
        clients: [
          { id: "client-a", name: "Cliente Alfa" },
          { id: "client-b", name: "Cliente Beta" },
        ],
        entries: [],
        subscriptions: [],
        team: [],
        leads: [],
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

async function openClient(page: Page, name = "Cliente Alfa") {
  await page.goto("/clientes");
  await page
    .getByRole("button", {
      name: "Instagram e WhatsApp de " + name,
      exact: true,
    })
    .click();
  return page.getByRole("dialog");
}
async function owner(page: Page, role = "admin") {
  await mockCloud(page, { linked: true, role });
  await page.goto("/entrar");
  await page.getByLabel("E-mail", { exact: true }).fill("gestao@example.test");
  await page.getByLabel("Senha", { exact: true }).fill("mock-password-only");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Sua agência, em dia." }),
  ).toBeVisible();
}
test("perfil e planejamento persistem por cliente sem publicar", async ({
  page,
}) => {
  await owner(page);
  const modal = await openClient(page);
  await modal.getByLabel("Instagram do cliente").fill("@cliente.alfa");
  await modal
    .getByRole("button", { name: "Salvar perfil", exact: true })
    .click();
  await expect(modal.getByRole("status")).toContainText("Perfil salvo");
  await modal.getByLabel("Título da publicação").fill("Campanha Alfa");
  await modal.getByLabel("Legenda", { exact: true }).fill("Legenda do cliente");
  await modal.getByLabel("Salvar como").selectOption("planned");
  await modal.getByLabel("Data e horário de Brasília").fill("2035-10-26T12:30");
  await modal
    .getByRole("button", { name: "Salvar planejamento", exact: true })
    .click({ timeout: 4000 });
  await expect(modal.getByLabel("Publicações planejadas")).toContainText(
    "26/10/2035, 12:30",
  );
  await expect(modal.getByLabel("Publicações planejadas")).toContainText(
    "conexão pendente",
  );
  await page.reload();
  await page
    .getByRole("button", {
      name: "Instagram e WhatsApp de Cliente Alfa",
      exact: true,
    })
    .click();
  await expect(page.getByLabel("Instagram do cliente")).toHaveValue(
    "cliente.alfa",
  );
  await expect(page.getByLabel("Publicações planejadas")).toContainText(
    "Campanha Alfa",
  );
  await page
    .getByRole("button", { name: "Cancelar publicação Campanha Alfa" })
    .click();
  await expect(page.getByLabel("Publicações planejadas")).toContainText(
    "Cancelado",
  );
  await page.getByRole("button", { name: "Fechar canais do cliente" }).click();
  await page
    .getByRole("button", {
      name: "Instagram e WhatsApp de Cliente Beta",
      exact: true,
    })
    .click();
  await expect(page.getByLabel("Instagram do cliente")).toHaveValue("");
  await expect(page.getByLabel("Publicações planejadas")).not.toContainText(
    "Campanha Alfa",
  );
});
test("fluxo testa respostas e preferencia IA persiste sem chamadas externas", async ({
  page,
}) => {
  await owner(page);
  let external = 0;
  page.on("request", (r) => {
    if (/graph\.(facebook|instagram)\.com|api\.openai\.com/.test(r.url()))
      external++;
  });
  const modal = await openClient(page);
  await modal.getByRole("button", { name: "WhatsApp", exact: true }).click();
  await modal
    .getByLabel("Preferência de atendimento do cliente")
    .selectOption("flow");
  await modal
    .getByRole("button", { name: "Adicionar resposta", exact: true })
    .click();
  await modal.getByLabel("Palavras-chave da regra 1").fill("preço, 1");
  await modal
    .getByLabel("Resposta da regra 1")
    .fill("Vamos preparar seu orçamento.");
  await modal
    .getByRole("button", { name: "Salvar preferências do WhatsApp" })
    .click();
  await expect(modal.getByRole("status")).toContainText("ainda não ativada");
  await modal.getByLabel("Mensagem de teste").fill("qual o preço?");
  await modal
    .getByRole("button", { name: "Testar resposta", exact: true })
    .click();
  await expect(
    modal
      .getByRole("status")
      .filter({ hasText: "Vamos preparar seu orçamento." }),
  ).toBeVisible();
  await modal.getByLabel("Mensagem de teste").fill("atendente");
  await modal
    .getByRole("button", { name: "Testar resposta", exact: true })
    .click();
  await expect(
    modal.getByText(/Encaminhar para atendimento humano/),
  ).toBeVisible();
  await modal
    .getByLabel("Preferência de atendimento do cliente")
    .selectOption("ai");
  await modal
    .getByLabel("Informações e orientações do cliente")
    .fill("Atendimento em horário comercial.");
  await modal.getByLabel("Orçamento mensal de referência em reais").fill("50");
  await modal
    .getByRole("button", { name: "Salvar preferências do WhatsApp" })
    .click();
  await page.reload();
  await page
    .getByRole("button", {
      name: "Instagram e WhatsApp de Cliente Alfa",
      exact: true,
    })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "WhatsApp", exact: true })
    .click();
  await expect(
    page.getByLabel("Preferência de atendimento do cliente"),
  ).toHaveValue("ai");
  await expect(
    page.getByLabel("Orçamento mensal de referência em reais"),
  ).toHaveValue("50");
  expect(external).toBe(0);
});
test("consulta nao edita canais e modal respeita largura mobile", async ({
  page,
}) => {
  await owner(page, "viewer");
  const modal = await openClient(page);
  await expect(modal.getByLabel("Instagram do cliente")).toBeDisabled();
  await expect(
    modal.getByRole("button", { name: "Salvar planejamento", exact: true }),
  ).toBeDisabled();
  expect(await modal.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  expect(
    (await new AxeBuilder({ page }).include(".client-channel-dialog").analyze())
      .violations,
  ).toEqual([]);
});

test("falha de gravacao nao simula sucesso nem descarta o formulario", async ({
  page,
}) => {
  await owner(page);
  await page.route("**/rest/v1/agency_documents*", (route) =>
    route.request().method() === "PATCH"
      ? route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({ message: "offline" }),
        })
      : route.fallback(),
  );
  const modal = await openClient(page);
  await modal.getByLabel("Instagram do cliente").fill("cliente.pendente");
  await modal
    .getByRole("button", { name: "Salvar perfil", exact: true })
    .click();
  await expect(modal.getByRole("alert")).toContainText(
    "Não foi possível salvar",
  );
  await expect(modal.getByLabel("Instagram do cliente")).toHaveValue(
    "cliente.pendente",
  );
  await expect(modal.getByRole("status")).toHaveCount(0);
  page.once("dialog", (dialog) => dialog.dismiss());
  await modal.getByRole("button", { name: "Fechar canais do cliente" }).click();
  await expect(modal).toBeVisible();
});

test("entrega criada pelo resumo vem vinculada e andamento persiste sem etapas obrigatorias", async ({ page }) => {
  await owner(page);
  await page.goto("/clientes");
  const open = page.getByRole("button", { name: "Ver resumo de Cliente Alfa", exact: true });
  await open.click();
  await page.getByRole("button", { name: "Nova entrega para Cliente Alfa", exact: true }).click();
  await expect(page.getByLabel("Cliente (opcional)")).toHaveValue("client-a");
  await page.getByLabel("O que precisa ser feito?").fill("Editar campanha Alfa");
  await page.getByRole("button", { name: "Salvar demanda", exact: true }).click();
  await open.click();
  let dialog = page.getByRole("dialog", { name: "Cliente Alfa", exact: true });
  await expect(dialog).toContainText("Sem prazo · Sem responsável");
  await dialog.getByLabel("Andamento de Editar campanha Alfa").selectOption("doing");
  await expect(dialog.getByLabel("Andamento de Editar campanha Alfa")).toHaveValue("doing");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.keyboard.press("Escape");
  await page.reload();
  await open.click();
  dialog = page.getByRole("dialog", { name: "Cliente Alfa", exact: true });
  await expect(dialog.getByLabel("Andamento de Editar campanha Alfa")).toHaveValue("doing");
  await page.route("**/rest/v1/agency_documents*", async route => {
    if (route.request().method() === "PATCH") return route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ message: "unavailable" }) });
    await route.fallback();
  });
  await dialog.getByLabel("Andamento de Editar campanha Alfa").selectOption("done");
  await expect(dialog.getByRole("alert")).toContainText("Não foi possível salvar");
  await expect(dialog.getByLabel("Andamento de Editar campanha Alfa")).toHaveValue("doing");
  await page.unroute("**/rest/v1/agency_documents*");
  await dialog.getByLabel("Andamento de Editar campanha Alfa").selectOption("done");
  await expect(dialog).toContainText("1 entrega(s) concluída(s).");
  await expect(dialog).toContainText("Nenhuma entrega pendente.");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Ver resumo de Cliente Beta", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("0 entrega(s) concluída(s).");
});

test("consulta nao cria entrega pelo resumo do cliente", async ({ page }) => {
  await owner(page, "viewer");
  await page.goto("/clientes");
  await page.getByRole("button", { name: "Ver resumo de Cliente Alfa", exact: true }).click();
  await expect(page.getByRole("button", { name: "Nova entrega para Cliente Alfa", exact: true })).toBeDisabled();
});

test("demandas alternam quadro e lista com filtros e gravacao consistente", async ({ page }) => {
  await owner(page);
  await page.goto("/demandas");
  await expect(page.getByRole("button", { name: "Quadro", exact: true })).toHaveAttribute("aria-pressed", "true");
  for (const [title, client] of [["Roteiro Alfa", "client-a"], ["Campanha Beta", "client-b"]]) {
    await page.getByRole("button", { name: "Adicionar demanda", exact: true }).first().click();
    await page.getByLabel("O que precisa ser feito?").fill(title!);
    await page.getByRole("dialog").locator("summary").click();
    await page.getByLabel("Cliente (opcional)").selectOption(client!);
    await page.getByRole("button", { name: "Salvar demanda", exact: true }).click();
  }
  await page.getByRole("button", { name: "Lista", exact: true }).click();
  const list = page.getByRole("region", { name: "Lista de demandas" });
  await expect(list.getByRole("button", { name: "Roteiro Alfa", exact: true })).toBeVisible();
  await page.getByLabel("Filtrar por cliente").selectOption("client-a");
  await expect(list).not.toContainText("Campanha Beta");
  await page.getByLabel("Filtrar por responsável").selectOption("unassigned");
  await expect(list).toContainText("Roteiro Alfa");
  await list.getByLabel("Status de Roteiro Alfa").selectOption("doing");
  await expect(list.getByLabel("Status de Roteiro Alfa")).toHaveValue("doing");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("button", { name: "Quadro", exact: true }).click();
  await expect(page.locator(".task-column.doing")).toContainText("Roteiro Alfa");
  await expect(page.locator(".task-board")).not.toContainText("Campanha Beta");
  await page.getByRole("button", { name: "Limpar busca e filtros" }).click();
  await expect(page.locator(".task-board")).toContainText("Campanha Beta");
  await page.reload();
  await expect(page.locator(".task-column.doing")).toContainText("Roteiro Alfa");
  await page.getByRole("button", { name: "Lista", exact: true }).click();
  await page.route("**/rest/v1/agency_documents*", async route => route.request().method() === "PATCH" ? route.fulfill({ status: 500, contentType: "application/json", body: "{}" }) : route.fallback());
  await list.getByLabel("Status de Roteiro Alfa").selectOption("done");
  await expect(list.getByRole("alert")).toContainText("Não foi possível salvar");
  await expect(list.getByLabel("Status de Roteiro Alfa")).toHaveValue("doing");
  await page.unroute("**/rest/v1/agency_documents*");
  await page.getByLabel("Filtrar por cliente").selectOption("internal");
  await expect(list).toContainText("Nenhuma demanda nesta visualização");
});
