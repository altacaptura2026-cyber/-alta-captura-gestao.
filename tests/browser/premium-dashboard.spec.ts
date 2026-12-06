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
    empty?: boolean;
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
        tasks: options.empty
          ? []
          : [
              { id: "one", title: "Entregue", status: "done" },
              { id: "two", title: "Em produção", status: "doing" },
              { id: "three", title: "Pendente", status: "todo" },
              { id: "old", title: "Arquivada", status: "done", archived: true },
            ],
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

async function enterOwner(page: Page, empty = false) {
  await mockCloud(page, { linked: true, empty });
  await page.goto("/entrar");
  await page.getByLabel("E-mail", { exact: true }).fill("gestao@example.test");
  await page.getByLabel("Senha", { exact: true }).fill("mock-password-only");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Sua agência, em dia." }),
  ).toBeVisible();
}
test("ritmo usa demandas reais e CTA abre cadastro", async ({ page }) => {
  await enterOwner(page);
  const progress = page.getByRole("progressbar", {
    name: "Demandas concluídas",
  });
  await expect(progress).toHaveAttribute("aria-valuenow", "33");
  await expect(progress).toHaveAttribute(
    "aria-valuetext",
    "1 de 3 demandas concluídas",
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
  await page.getByRole("button",{name:"Fechar aviso",exact:true}).click();
  await page.screenshot({
    path: "artifacts/premium-" + test.info().project.name + ".png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Nova demanda", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
});
test("painel vazio nao inventa progresso e respeita movimento reduzido", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await enterOwner(page, true);
  await expect(page.getByRole("progressbar")).toHaveAttribute(
    "aria-valuenow",
    "0",
  );
  await expect(
    page.getByRole("heading", { name: "Seu próximo movimento começa aqui." }),
  ).toBeVisible();
  expect(
    (await new AxeBuilder({ page }).include(".operation-rhythm").analyze())
      .violations,
  ).toEqual([]);
  await page.getByRole("button", { name: "Ver entregas", exact: true }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Demandas" }),
  ).toBeVisible();
});
