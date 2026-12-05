import {test,expect} from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test("resumo do cliente abre, fecha e preserva o cadastro",async({page})=>{
 await page.goto('/clientes');
 await page.getByRole('button',{name:'Adicionar cliente'}).first().click();
 await page.getByLabel('Nome do cliente').fill('Cliente resumo');
 await page.getByRole('button',{name:'Salvar cliente'}).click();
 const open=page.getByRole('button',{name:'Ver resumo de Cliente resumo',exact:true});
 await open.click();const dialog=page.getByRole('dialog',{name:'Cliente resumo',exact:true});
 await expect(dialog).toBeVisible();
 await expect(dialog).toContainText('Nenhuma cobrança neste mês.');
 await expect(dialog).toContainText('Nenhuma entrega pendente.');
 expect((await new AxeBuilder({page}).analyze()).violations).toEqual([]);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 await page.keyboard.press('Escape');await expect(dialog).not.toBeVisible();
 await open.click();await page.getByRole('button',{name:'Fechar resumo do cliente'}).click();await expect(dialog).not.toBeVisible();
 await page.reload();await expect(page.getByRole('heading',{name:'Cliente resumo',exact:true})).toBeVisible();
});
