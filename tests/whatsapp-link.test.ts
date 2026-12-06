import test from "node:test";
import assert from "node:assert/strict";
import { chargeMessage, monthReportMessage, phoneForWhatsapp, whatsappUrl } from "../src/lib/whatsapp-link";
import { emptyData } from "../src/lib/model";

test("telefone vira número de WhatsApp com 55, usando o primeiro quando há vários", () => {
  assert.equal(phoneForWhatsapp("(84) 98806-5275"), "5584988065275");
  assert.equal(phoneForWhatsapp("+55 84 98806-5275"), "5584988065275");
  assert.equal(phoneForWhatsapp("+55 84 99990-0108 Thuan // +55 84 98122-9523 Alyne"), "5584999900108");
  assert.equal(phoneForWhatsapp("123"), "");
  assert.ok(whatsappUrl("84988065275", "oi tudo").endsWith("?text=oi%20tudo"));
});

test("cobrança mostra o que falta e o vencimento; resumo do mês não mostra valores", () => {
  const client = { id: "c", name: "Didi Moedas - Wanderley", monthlyFee: 115000, monthlyDeliverables: 4 };
  const msg = chargeMessage({ id: "e", title: "Mensalidade · Didi", type: "income", amount: 115000, dueDate: "2026-11-05", payments: [{ id: "p", date: "2026-11-06", amount: 15000 }] }, client, "2026-12-06");
  assert.match(msg, /Didi Moedas/);
  assert.match(msg, /R\$\s?1\.000,00/);
  assert.match(msg, /venceu/);
  const data = { ...emptyData(), clients: [client], tasks: [
    { id: "t1", title: "Reels loja", status: "done" as const, kind: "content" as const, stage: "postado" as const, format: "Reels", postDate: "2026-12-02", clientId: "c" },
    { id: "t2", title: "Carrossel", status: "doing" as const, kind: "content" as const, stage: "edicao" as const, postDate: "2026-12-10", clientId: "c" },
  ] };
  const report = monthReportMessage(data, client, "2026-12");
  assert.match(report, /Publicados: 1 de 4 combinados/);
  assert.match(report, /Edição/);
  assert.equal(/R\$/.test(report), false);
});
