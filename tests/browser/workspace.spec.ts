import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test("cadastro mínimo de cliente persiste e pode ser editado e arquivado", async ({
  page,
}) => {
  await page.goto("/clientes");
  await page.getByRole("button", { name: "Adicionar cliente" }).first().click();
  await page.getByLabel("Nome do cliente").fill("Cliente de teste");
  await page.getByRole("button", { name: "Salvar cliente" }).click();
  await expect(
    page.getByRole("heading", { name: "Cliente de teste" }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Cliente de teste" }),
  ).toBeVisible();
  await page.getByRole("button", { name: /Editar cliente/ }).click();
  await page.getByLabel("Nome do cliente").fill("Cliente atualizado");
  await page.getByRole("button", { name: "Salvar cliente" }).click();
  await expect(
    page.getByRole("heading", { name: "Cliente atualizado" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Arquivar Cliente atualizado" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Cliente atualizado" }),
  ).not.toBeVisible();
  await page.getByLabel("Arquivados").check();
  await page
    .getByRole("button", { name: "Restaurar Cliente atualizado" })
    .click();
  await page.getByLabel("Arquivados").uncheck();
  await expect(
    page.getByRole("heading", { name: "Cliente atualizado" }),
  ).toBeVisible();
});
test("recebimento só entra no caixa após confirmação e pode ser reaberto", async ({
  page,
}) => {
  await page.goto("/recebimentos");
  await page
    .getByRole("button", { name: "Adicionar recebimento" })
    .first()
    .click();
  await page.getByLabel("Descrição", { exact: true }).fill("Projeto teste");
  await page.getByLabel("Valor em reais").fill("1250,50");
  await page.getByRole("button", { name: "Salvar recebimento" }).click();
  await expect(page.getByText("Projeto teste", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Marcar recebido: Projeto teste" })
    .click();
  await expect(page.getByText("Confirmado", { exact: true })).toBeVisible();
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: /Entradas confirmadas/ }),
  ).toContainText("1.250,50");
  await page.goto("/recebimentos");
  await page.getByRole("button", { name: "Reabrir Projeto teste" }).click();
  await expect(page.getByText("Confirmado", { exact: true })).not.toBeVisible();
});
test("assinatura anual gera custo equivalente e previsão da renovação", async ({
  page,
}) => {
  await page.goto("/assinaturas");
  await page
    .getByRole("button", { name: "Adicionar assinatura" })
    .first()
    .click();
  await page.getByLabel("Nome da assinatura").fill("Software teste");
  await page.getByLabel("Valor da cobrança (BRL)").fill("1200");
  await page.getByLabel("Frequência").selectOption("yearly");
  await page.getByRole("button", { name: "Salvar assinatura" }).click();
  await expect(page.locator(".mini-metrics")).toContainText("100,00");
  await expect(page.locator(".mini-metrics")).toContainText("A pagar nos próximos 30 dias");
  await expect(page.locator(".mini-metrics")).toContainText("1.200,00");
  await expect(page.locator(".record-card")).toContainText("Próxima renovação prevista");
  await expect(page.locator(".record-card")).not.toContainText("Primeira renovação");
  await page.goto("/despesas");
  await expect(page.getByText("Software teste", { exact: true })).toBeVisible();
});
test("equipe e demanda não exigem workflow e status pode mudar diretamente", async ({
  page,
}) => {
  await page.goto("/equipe");
  await page.getByRole("button", { name: "Adicionar pessoa" }).first().click();
  await page.getByLabel("Nome da pessoa").fill("Pessoa teste");
  await page.getByRole("button", { name: "Salvar pessoa" }).click();
  await page.goto("/demandas");
  await page.getByRole("button", { name: "Adicionar demanda" }).first().click();
  await page.getByLabel("O que precisa ser feito?").fill("Captar campanha");
  await page.getByLabel("Status", { exact: true }).selectOption("done");
  await page.getByRole("button", { name: "Salvar demanda" }).click();
  await expect(page.locator(".task-column.done")).toContainText(
    "Captar campanha",
  );
  await page.getByLabel("Status de Captar campanha").selectOption("todo");
  await expect(page.locator(".task-column.todo")).toContainText(
    "Captar campanha",
  );
});
test("exemplo é identificado e não contamina dados reais", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Ver exemplo" }).click();
  await expect(
    page.getByText("Modo de exemplo.", { exact: true }),
  ).toBeVisible();
  await page.goto("/clientes");
  await expect(
    page.getByRole("heading", { name: /Cliente exemplo/ }).first(),
  ).not.toBeVisible();
  await page.goto("/");
  await page.getByRole("button", { name: "Ver exemplo" }).click();
  await page
    .getByRole("button", { name: "Sair do exemplo", exact: true })
    .first()
    .click();
  await expect(
    page.getByText("Modo de exemplo.", { exact: true }),
  ).not.toBeVisible();
  await expect(
    page.getByRole("button", { name: /Entradas confirmadas/ }),
  ).toContainText("0,00");
});
test("telas não têm overflow, erros de execução ou violações axe", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const path of [
    "/",
    "/clientes",
    "/recebimentos",
    "/despesas",
    "/assinaturas",
    "/equipe",
    "/demandas",
    "/configuracoes",
    "/instagram",
    "/whatsapp",
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(
      page.getByText("Abrindo os dados da agência…"),
    ).not.toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  }
  expect(errors).toEqual([]);
});

test("busca de cliente aceita acentos e pode ser limpa com um clique", async ({page}) => {
  await page.goto("/clientes");
  await page.getByRole("button", {name:"Adicionar cliente"}).first().click();
  await page.getByLabel("Nome do cliente").fill("Clínica São José");
  await page.getByRole("button", {name:"Salvar cliente"}).click();
  await page.getByRole("textbox", {name:"Buscar nesta área"}).fill("clinica sao");
  await expect(page.getByRole("heading", {name:"Clínica São José"})).toBeVisible();
  await page.getByRole("textbox", {name:"Buscar nesta área"}).fill("inexistente");
  await expect(page.getByRole("heading", {name:"Clínica São José"})).not.toBeVisible();
  await page.getByRole("button", {name:"Limpar busca e filtros"}).click();
  await expect(page.getByRole("textbox", {name:"Buscar nesta área"})).toHaveValue("");
  await expect(page.getByRole("heading", {name:"Clínica São José"})).toBeVisible();
});

test("financeiro filtra por resumo, mostra data confirmada e exporta a lista arquivada",async({page})=>{
 await page.goto("/recebimentos");
 await page.getByRole("button",{name:"Adicionar recebimento"}).first().click();
 await page.getByLabel("Descrição",{exact:true}).fill("Recebimento rápido");
 await page.getByLabel("Valor em reais").fill("350,00");
 await page.getByRole("button",{name:"Salvar recebimento"}).click();
 const summary=page.locator(".finance-summary");
 await expect(summary.getByRole("button",{name:/Em aberto/})).toContainText("350,00");
 await summary.getByRole("button",{name:/Em aberto/}).click();
 await page.getByRole("button",{name:"Marcar recebido: Recebimento rápido",exact:true}).click();
 await summary.getByRole("button",{name:/Confirmados/}).click();
 await expect(page.locator(".payment-confirmed-date")).toContainText("Recebido em");
 await expect(page.getByRole("button",{name:"Reabrir Recebimento rápido",exact:true})).toHaveText("Reabrir");
 await page.getByRole("button",{name:"Arquivar Recebimento rápido",exact:true}).click();
 await page.getByLabel("Arquivados",{exact:true}).check();
 await expect(page.getByRole("heading",{name:"Recebimentos arquivados",exact:true})).toBeVisible();
 await expect(page.locator(".total")).toContainText("350,00");
 const downloaded=page.waitForEvent("download");
 await page.getByRole("button",{name:"Exportar",exact:true}).click();
 const file=await downloaded;
 expect(file.suggestedFilename()).toContain("arquivados");
 const fs=await import("node:fs/promises");
 expect(await fs.readFile((await file.path())!,"utf8")).toContain("Recebimento rápido");
});

test("demanda nasce na coluna escolhida e pode concluir e reabrir com um clique",async({page})=>{
 await page.goto("/demandas");
 await page.locator(".task-column.doing").getByRole("button",{name:"Adicionar demanda",exact:true}).click();
 await expect(page.getByLabel("Status",{exact:true})).toHaveValue("doing");
 await page.getByLabel("O que precisa ser feito?",{exact:true}).fill("Editar campanha");
 await page.getByRole("button",{name:"Salvar demanda",exact:true}).click();
 await expect(page.locator(".task-column.doing")).toContainText("Editar campanha");
 await page.getByRole("button",{name:"Concluir demanda Editar campanha",exact:true}).click();
 await expect(page.locator(".task-column.done")).toContainText("Editar campanha");
 await page.reload();
 await expect(page.locator(".task-column.done")).toContainText("Editar campanha");
 await page.getByRole("button",{name:"Reabrir demanda Editar campanha",exact:true}).click();
 await expect(page.locator(".task-column.todo")).toContainText("Editar campanha");
});
test("filtros de prazo tiram concluidas da atencao e contagem acompanha a busca",async({page})=>{
 await page.goto("/demandas");
 const yesterday=new Date();yesterday.setDate(yesterday.getDate()-1);
 const date=[yesterday.getFullYear(),String(yesterday.getMonth()+1).padStart(2,"0"),String(yesterday.getDate()).padStart(2,"0")].join("-");
 await page.getByRole("button",{name:"Adicionar demanda"}).first().click();
 await page.getByLabel("O que precisa ser feito?",{exact:true}).fill("Captacao atrasada");
 await page.getByText("Mais detalhes",{exact:false}).click();
 await page.getByLabel("Prazo (opcional)",{exact:true}).fill(date);
 await page.getByRole("button",{name:"Salvar demanda",exact:true}).click();
 await page.getByRole("button",{name:"Adicionar demanda"}).first().click();
 await page.getByLabel("O que precisa ser feito?",{exact:true}).fill("Roteiro sem prazo");
 await page.getByRole("button",{name:"Salvar demanda",exact:true}).click();
 const filters=page.getByRole("group",{name:"Filtrar entregas"});
 await filters.getByRole("button",{name:/Atrasadas/}).click();
 await expect(page.locator(".task-board")).toContainText("Captacao atrasada");
 await expect(page.locator(".task-board")).not.toContainText("Roteiro sem prazo");
 await expect(page.locator(".task-column.todo .column-title>span")).toHaveText("1");
 await page.getByRole("button",{name:"Concluir demanda Captacao atrasada",exact:true}).click();
 await expect(page.locator(".task-board")).not.toContainText("Captacao atrasada");
 await filters.getByRole("button",{name:/Todas/}).click();
 await expect(page.locator(".task-column.done")).toContainText("Captacao atrasada");
 await expect(page.locator(".task-column.done .deadline-badge")).toHaveCount(0);
 await filters.getByRole("button",{name:/Sem prazo/}).click();
 await expect(page.locator(".task-board")).toContainText("Roteiro sem prazo");
 await expect(page.locator(".task-board")).not.toContainText("Captacao atrasada");
 await page.getByRole("textbox",{name:"Buscar nesta área",exact:true}).fill("inexistente");
 await expect(page.locator(".task-column.todo .column-title>span")).toHaveText("0");
 await expect(filters.getByRole("button",{name:/Sem prazo/})).toContainText("0");
 await page.getByRole("button",{name:"Limpar busca e filtros",exact:true}).click();
 await expect(filters.getByRole("button",{name:/Todas/})).toHaveAttribute("aria-pressed","true");
 await expect(page.locator(".task-board")).toContainText("Roteiro sem prazo");
});
