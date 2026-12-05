import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test("Instagram mostra estado real e regras podem ser salvas e simuladas sem envio", async ({
  page,
}) => {
  await page.goto("/instagram");
  await expect(
    page.getByRole("heading", { level: 1, name: "Instagram" }),
  ).toBeVisible();
  await expect(
    page.getByRole("main").getByText("Aguardando conexão", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Atualizar métricas" }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Respostas automáticas", exact: true })
    .click();
  await page.getByRole("button", { name: "Criar primeira regra" }).click();
  await page.getByLabel("Nome da regra", { exact: true }).fill("Diagnóstico");
  await page
    .getByLabel("Palavras-chave", { exact: false })
    .fill("orçamento, preço");
  await page
    .getByLabel("Resposta", { exact: true })
    .fill("Qual é o nome da sua empresa?");
  await page
    .getByRole("button", { name: "Salvar rascunho", exact: true })
    .click();
  await expect(
    page.getByText("Rascunho salvo neste navegador.", { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Ativar bot", exact: true }),
  ).toBeDisabled();
  await page
    .getByLabel("Mensagem para testar", { exact: true })
    .fill("Quero um ORCAMENTO");
  await page
    .getByRole("button", { name: "Testar resposta", exact: true })
    .click();
  await expect(page.locator(".ig-preview")).toContainText(
    "Qual é o nome da sua empresa?",
  );
  await page
    .getByLabel("Mensagem para testar", { exact: true })
    .fill("falar com humano");
  await page
    .getByRole("button", { name: "Testar resposta", exact: true })
    .click();
  await expect(page.locator(".ig-preview")).toContainText("Atendimento humano");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.reload();
  await page
    .getByRole("button", { name: "Respostas automáticas", exact: true })
    .click();
  await expect(page.getByLabel("Nome da regra", { exact: true })).toHaveValue(
    "Diagnóstico",
  );
  await page
    .getByRole("button", { name: "Excluir regra 1", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Sua primeira resposta automática" }),
  ).toBeVisible();
});
test("API Instagram protege rotas sem credenciais", async ({ request }) => {
  const status = await request.get("/api/instagram");
  expect((await status.json()).configured).toBe(false);
  expect((await request.get("/api/instagram/insights")).status()).toBe(401);
  expect(
    (
      await request.put("/api/instagram", {
        data: { settings: { enabled: true, rules: [] }, version: 0 },
      })
    ).status(),
  ).toBe(401);
  expect(
    (
      await request.get(
        "/api/instagram/webhook?hub.mode=subscribe&hub.verify_token=invalid&hub.challenge=123",
      )
    ).status(),
  ).toBe(403);
});
