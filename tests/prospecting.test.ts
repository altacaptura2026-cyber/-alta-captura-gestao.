import test from "node:test";
import assert from "node:assert/strict";
import {
  openingsOrDefault, recordMessage,
  dayQueue, defaultTemplates, duplicatePhone, expiredLeads, fillTemplate, hasPlaceholder, instagramUrl, leadToClient, messageFor,
  nextAction, parseLeadsCsv, phoneKey, prospectStats, recordReply, recordStep, setStage,
} from "../src/lib/prospecting";
import { emptyData, migrateLead, validateData, type Lead } from "../src/lib/model";

const lead = (over: Partial<Lead> = {}): Lead => ({ id: "l1", company: "Studio Bela", channel: "whatsapp", stage: "novo", createdAt: "2026-12-07", phone: "(84) 99999-0001", ...over });

test("sequência: abertura hoje, retorno 1 em 3 dias, retorno 2 em 7; depois vira Sem interesse e sai da fila", () => {
  let l = lead();
  assert.deepEqual(nextAction(l, "2026-12-07"), { step: "abertura", date: "2026-12-07" });
  l = recordStep(l, "abertura", "2026-12-07T10:30:00.000Z", "Oi!");
  assert.equal(l.stage, "abordado");
  assert.equal(l.approachedAt, "2026-12-07T10:30:00.000Z");
  assert.deepEqual(l.log, [{ at: "2026-12-07T10:30:00.000Z", step: "abertura", text: "Oi!" }]);
  assert.deepEqual(nextAction(l, "2026-12-08"), { step: "retorno1", date: "2026-12-10" });
  l = recordStep(l, "retorno1", "2026-12-10T09:00:00.000Z");
  assert.deepEqual(nextAction(l, "2026-12-10"), { step: "retorno2", date: "2026-12-14" });
  l = recordStep(l, "retorno2", "2026-12-14T09:00:00.000Z");
  assert.equal(nextAction(l, "2026-12-15"), null);
  assert.equal(expiredLeads({ ...emptyData(), leads: [l] }, "2026-12-16").length, 0);
  const gone = expiredLeads({ ...emptyData(), leads: [l] }, "2026-12-17");
  assert.equal(gone[0].stage, "sem_interesse");
  // respondeu: sai da sequência; contato marcado à mão volta para a fila no dia
  const r = recordReply(recordStep(lead(), "abertura", "2026-12-07T10:00:00Z"), "Quanto custa?", "2026-12-08T11:00:00Z");
  assert.equal(r.stage, "respondeu");
  assert.equal(nextAction(r, "2026-12-20"), null);
  assert.deepEqual(nextAction({ ...r, nextContact: "2026-12-12" }, "2026-12-12"), { step: "contato", date: "2026-12-12" });
  assert.equal(recordStep(r, "proposta", "2026-12-09T10:00:00Z").stage, "proposta");
  assert.equal(setStage(r, "fechado", "2026-12-10T10:00:00Z").closedAt, "2026-12-10");
});

test("fila do dia: retornos vencidos primeiro, novos até 15 por dia, e fila concluída", () => {
  const fresh = Array.from({ length: 20 }, (_, i) => lead({ id: "n" + i, company: "Novo " + i, phone: "8498888" + String(1000 + i), createdAt: "2026-12-0" + (1 + (i % 5)) }));
  const data = { ...emptyData(), leads: [
    ...fresh,
    lead({ id: "r1", company: "Zeta", stage: "abordado", approachedAt: "2026-12-04T10:00:00Z", phone: "84977770001" }),
    lead({ id: "r2", company: "Alfa", stage: "abordado", approachedAt: "2026-12-01T10:00:00Z", r1At: "2026-12-04T10:00:00Z", phone: "84977770002" }),
    lead({ id: "ok", company: "Em dia", stage: "abordado", approachedAt: "2026-12-07T10:00:00Z", phone: "84977770003" }),
    lead({ id: "arq", archived: true, phone: "84977770004" }),
  ] };
  const q = dayQueue(data, "2026-12-08");
  assert.deepEqual(q.returns.map((x) => [x.lead.id, x.action.step]), [["r1", "retorno1"], ["r2", "retorno2"]]);
  assert.equal(q.fresh.length, 15);
  assert.equal(q.held, 5);
  assert.equal(q.done, false);
  // já abordou 15 hoje: nenhum novo a mais; sem retornos = fila concluída
  const after = { ...emptyData(), leads: fresh.map((l, i) => (i < 15 ? recordStep(l, "abertura", "2026-12-08T10:00:00Z") : l)) };
  const q2 = dayQueue(after, "2026-12-08");
  assert.equal(q2.fresh.length, 0);
  assert.equal(q2.held, 5);
  assert.equal(q2.done, true);
  assert.equal(dayQueue(emptyData(), "2026-12-08").done, false);
});

test("mensagens: variáveis do lead, abertura própria, colchetes pendentes e WhatsApp duplicado", () => {
  const t = defaultTemplates("Alta Captura");
  const l = lead({ observation: "o último post foi há 3 semanas.", niche: "Estética", district: "Lagoa Nova" });
  const opening = messageFor("abertura", l, t);
  assert.match(opening, /Studio Bela/);
  assert.match(opening, /reparei em uma coisa: o último post foi há 3 semanas\. Posso/);
  assert.doesNotMatch(messageFor("abertura", lead(), t), /reparei|\{/);
  assert.equal(messageFor("abertura", { ...l, opening: " Texto meu " }, t), "Texto meu");
  assert.equal(messageFor("retorno1", { ...l, messages: { retorno1: "Do meu jeito" } }, t), "Do meu jeito");
  assert.equal(fillTemplate("{negocio} · {nicho} · {bairro}", l), "Studio Bela · Estética · Lagoa Nova");
  assert.equal(hasPlaceholder(messageFor("reuniao", l, t)), true);
  assert.equal(hasPlaceholder(opening), false);
  assert.equal(phoneKey("+55 (84) 99999-0001"), phoneKey("84999990001"));
  assert.equal(phoneKey("123"), "");
  assert.equal(duplicatePhone([l], "5584999990001")?.id, "l1");
  assert.equal(duplicatePhone([l], "84999990001", "l1"), undefined);
  assert.equal(instagramUrl("@studiobela"), "https://instagram.com/studiobela");
});

test("números: abordados na semana, taxa de resposta, reuniões, fechados e quebra por nicho", () => {
  const data = { ...emptyData(), leads: [
    lead({ id: "a", niche: "Estética", stage: "abordado", approachedAt: "2026-12-08T10:00:00Z" }),
    lead({ id: "b", niche: "estética", stage: "respondeu", approachedAt: "2026-12-01T10:00:00Z", repliedAt: "2026-12-02T10:00:00Z" }),
    lead({ id: "c", niche: "Pet shop", stage: "reuniao", approachedAt: "2026-12-07T10:00:00Z", repliedAt: "2026-12-07T12:00:00Z" }),
    lead({ id: "d", niche: "Pet shop", stage: "fechado", approachedAt: "2026-11-20T10:00:00Z" }),
    lead({ id: "e", niche: "Pet shop", stage: "novo" }),
    lead({ id: "f", stage: "sem_interesse", approachedAt: "2026-12-07T10:00:00Z" }),
  ] };
  const s = prospectStats(data, "2026-12-09");
  assert.equal(s.start, "2026-12-07");
  assert.equal(s.approachedWeek, 3);
  assert.equal(s.approached, 5);
  assert.equal(s.replyRate, 60);
  assert.equal(s.meetings, 2);
  assert.equal(s.closed, 1);
  assert.deepEqual(s.byNiche.map((n) => [n.niche, n.approached, n.replyRate]), [["Pet shop", 2, 100], ["Estética", 2, 50], ["Sem nicho", 1, 0]]);
});

test("CSV: colunas flexíveis, ponto e vírgula, aspas, e recusa de inválidos e repetidos", () => {
  const csv = '\uFEFFNome;Nicho;Bairro;WhatsApp;Instagram;Observação\n"Pizzaria do Zé; a original";Pizzaria;Ponta Negra;(84) 98888-1111;@pizzadoze;"Cardápio sem foto"\nSem número;Bar;Centro;;;\nRepetido;Bar;Centro;84 98888-1111;;\nJá existe;Bar;Centro;84999990001;;\n;Bar;Centro;84977771111;;\nCurto;Bar;Centro;9999;;\n';
  const { rows, missingColumns } = parseLeadsCsv(csv, [lead()]);
  assert.deepEqual(missingColumns, []);
  assert.deepEqual(rows.map((r) => r.problem || "ok"), ["ok", "Sem WhatsApp", "WhatsApp já cadastrado", "WhatsApp já cadastrado", "Sem nome", "WhatsApp inválido (use DDD + número)"]);
  assert.deepEqual(rows[0].lead, { company: "Pizzaria do Zé; a original", niche: "Pizzaria", district: "Ponta Negra", phone: "(84) 98888-1111", instagram: "@pizzadoze", observation: "Cardápio sem foto" });
  assert.equal(rows[0].line, 2);
  assert.deepEqual(parseLeadsCsv("empresa,telefone\nA,84988882222", []).rows[0].lead, { company: "A", phone: "84988882222" });
  assert.deepEqual(parseLeadsCsv("bairro,nicho\nx,y", []).missingColumns, ["nome", "whatsapp"]);
});

test("leads antigos (4 toques, qualificado, perdido) são convertidos sem perder dados; fechado vira cliente", () => {
  const old = { id: "o", company: "Antigo", channel: "instagram", stage: "qualificado", audit: "bio sem link", touches: ["2026-12-01", "2026-12-03", "2026-12-06", "2026-12-10"], pain: true } as unknown as Lead;
  const m = migrateLead(old);
  assert.equal(m.stage, "respondeu");
  assert.equal(m.observation, "bio sem link");
  assert.deepEqual([m.approachedAt, m.r1At, m.r2At, m.touches], ["2026-12-01", "2026-12-03", "2026-12-10", undefined]);
  assert.equal(migrateLead({ ...old, stage: "perdido" } as unknown as Lead).stage, "sem_interesse");
  const data = validateData({ ...emptyData(), leads: [old] });
  assert.equal(data.leads[0].stage, "respondeu");
  assert.throws(() => validateData({ ...emptyData(), leads: [{ ...lead(), stage: "inventado" }] }));
  const { client, lead: closed } = leadToClient(lead({ niche: "Estética", district: "Lagoa Nova" }), "2026-12-10", "c1");
  assert.equal(client.name, "Studio Bela");
  assert.match(client.notes || "", /Bairro: Lagoa Nova/);
  assert.equal(closed.stage, "fechado");
  assert.equal(closed.clientId, "c1");
});

test("aberturas: {nome} vira o nome do contato, a abertura usada fica no contato e o ranking mostra qual responde mais", () => {
  const mk = (id: string): Lead => ({ id, company: "Ana " + id, channel: "whatsapp", stage: "novo", createdAt: "2026-12-07" });
  assert.equal(fillTemplate("Oi, {nome}! Tudo bem, {Nome}?", mk("1")), "Oi, Ana 1! Tudo bem, Ana 1?");
  const initial = openingsOrDefault([]);
  assert.deepEqual(initial.map((o) => o.title), ["De dono para dono (principal)", "O concorrente", "O tempo", "O espaço"]);
  assert.ok(initial.every((o) => o.text.startsWith("Oi, {nome}, tudo bem?") && o.text.endsWith("Fica melhor pela manhã ou à tarde?") && o.text.length <= 2000));
  assert.match(fillTemplate(initial[0].text, mk("1")), /^Oi, Ana 1, tudo bem\? Petherson, sócio da Alta Captura\./);
  assert.deepEqual(openingsOrDefault([{ id: "x", title: "Minha", text: "Oi" }]).map((o) => o.id), ["x"]);
  const A = { id: "a", title: "Direta" }, B = { id: "b", title: "Elogio" };
  let l1 = recordStep(mk("1"), "abertura", "2026-12-07T10:00:00Z", "Oi", A);
  assert.equal(l1.stage, "abordado");
  assert.equal(l1.openingTitle, "Direta");
  l1 = recordStep(l1, "abertura", "2026-12-08T10:00:00Z", "Oi de novo", B);
  assert.equal(l1.openingId, "a"); // a primeira é a que conta
  l1 = recordReply(l1, "Opa", "2026-12-08T12:00:00Z");
  const l2 = recordStep(mk("2"), "abertura", "2026-12-08T10:00:00Z", "Oi", A);
  const l3 = recordReply(recordStep(mk("3"), "abertura", "2026-12-01T10:00:00Z", "Oi", B), "Oi!", "2026-12-02T09:00:00Z");
  const s = prospectStats({ leads: [l1, l2, l3, mk("4")] } as never, "2026-12-09");
  assert.equal(s.approachedWeek, 2);
  assert.equal(s.repliedWeek, 1);
  assert.deepEqual(s.byOpening.map((o) => [o.title, o.sent, o.replied, o.replyRate]), [["Elogio", 1, 1, 100], ["Direta", 2, 1, 50]]);
  assert.equal(recordMessage(l2, "Segue", "2026-12-09T10:00:00Z").log!.at(-1)!.step, "mensagem");
});
