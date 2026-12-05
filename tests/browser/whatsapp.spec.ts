import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test("WhatsApp opcional permite preparar e simular sem conectar ou enviar", async ({
  page,
}) => {
  await page.goto("/whatsapp");
  await expect(
    page.getByRole("heading", { level: 1, name: "WhatsApp" }),
  ).toBeVisible();
  await expect(
    page.getByRole("main").getByText("Não configurado", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Verificar número", exact: true }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Preparar respostas", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Criar primeira regra", exact: true })
    .click();
  await page
    .getByLabel("Nome da regra", { exact: true })
    .fill("Menu comercial");
  await page
    .getByLabel("Palavras-chave", { exact: false })
    .fill("orçamento, 1");
  await page
    .getByLabel("Resposta", { exact: true })
    .fill("Qual serviço você procura?");
  await page
    .getByRole("button", { name: "Salvar rascunho", exact: true })
    .click();
  await expect(
    page.getByText("Rascunho salvo neste navegador.", { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Ativar bot", exact: true }),
  ).toBeDisabled();
  await page.getByLabel("Mensagem para testar", { exact: true }).fill("1");
  await page
    .getByRole("button", { name: "Testar resposta", exact: true })
    .click();
  await expect(page.locator(".ig-preview")).toContainText(
    "Qual serviço você procura?",
  );
  await page.getByLabel("Mensagem para testar", { exact: true }).fill("humano");
  await page
    .getByRole("button", { name: "Testar resposta", exact: true })
    .click();
  await expect(page.locator(".ig-preview")).toContainText(
    "Atendimento humano solicitado",
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.reload();
  await page
    .getByRole("button", { name: "Respostas automáticas", exact: true })
    .click();
  await expect(page.getByLabel("Nome da regra", { exact: true })).toHaveValue(
    "Menu comercial",
  );
  await page.goto("/instagram");
  await page
    .getByRole("button", { name: "Respostas automáticas", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "Sua primeira resposta automática",
      exact: true,
    }),
  ).toBeVisible();
});
test("APIs WhatsApp exigem sessao e nao ativam integracao sem credenciais", async ({
  request,
}) => {
  expect((await (await request.get("/api/whatsapp")).json()).configured).toBe(
    false,
  );
  expect((await request.get("/api/whatsapp/account")).status()).toBe(401);
  expect(
    (
      await request.put("/api/whatsapp", {
        data: { settings: { enabled: true, rules: [] }, version: 0 },
      })
    ).status(),
  ).toBe(401);
  expect(
    (
      await request.get(
        "/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=wrong",
      )
    ).status(),
  ).toBe(403);
});

 test("modelo pronto permite revisar, simular e manter bot pausado", async ({page}) => {
  await page.goto('/whatsapp');
  await page.getByRole('button', {name:'Preparar respostas', exact:true}).click();
  await page.getByRole('button', {name:'Usar modelo de atendimento', exact:true}).click();
  await expect(page.getByLabel('Nome da regra', {exact:true})).toHaveCount(4);
  await page.getByRole('button', {name:'Salvar rascunho', exact:true}).click();
  await page.getByLabel('Mensagem para testar', {exact:true}).fill('oi');
  await page.getByRole('button', {name:'Testar resposta', exact:true}).click();
  await expect(page.locator('.ig-preview')).toContainText('Solicitar orçamento');
  await page.getByLabel('Mensagem para testar', {exact:true}).fill('2');
  await page.getByRole('button', {name:'Testar resposta', exact:true}).click();
  await expect(page.locator('.ig-preview')).toContainText('nome da sua empresa');
  await expect(page.getByRole('button', {name:'Ativar bot', exact:true})).toBeDisabled();
  await page.reload();
  await page.getByRole('button', {name:'Respostas automáticas', exact:true}).click();
  await expect(page.getByLabel('Nome da regra', {exact:true})).toHaveCount(4);
  await page.getByRole('button', {name:'Conexão', exact:true}).click();
  await page.getByRole('button', {name:'Atualizar conexão', exact:true}).click();
  await expect(page.getByRole('status')).toContainText('Estado da conexão atualizado');
  await expect(page.getByRole('list', {name:'Verificações da conexão'})).toContainText('pendentes');
 });
