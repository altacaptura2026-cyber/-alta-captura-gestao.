import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyData, validateData } from "../src/lib/model";
import {
  emptyChannels,
  validateChannels,
  instagramHandle,
  planPost,
  plannedDate,
  previewFlow,
  type PlannedPost,
} from "../src/lib/client-channels";
const post = (): PlannedPost => ({
  id: "post-a",
  title: "Campanha",
  caption: "Legenda",
  format: "image",
  mediaUrl: "https://example.test/image.jpg",
  plannedAt: "2035-10-26T15:30:00.000Z",
  status: "planned",
});
test("backups antigos continuam validos e canais permanecem separados", () => {
  const d = emptyData();
  d.clients.push(
    { id: "a", name: "A" },
    {
      id: "b",
      name: "B",
      channels: {
        ...emptyChannels(),
        posts: [post()],
        instagramHandle: "cliente.b",
      },
    },
  );
  assert.deepEqual(validateData(JSON.parse(JSON.stringify(d))), d);
  assert.equal(d.clients[0].channels, undefined);
});
test("horario de Brasilia e datas impossiveis", () => {
  assert.equal(plannedDate("2035-10-26T12:30"), "2035-10-26T15:30:00.000Z");
  assert.throws(() => plannedDate("2035-02-30T12:30"));
  assert.throws(() => plannedDate("invalid"));
  assert.throws(() =>
    planPost({ ...post(), plannedAt: "2035-02-30T12:30:00.000Z" }, 0),
  );
});
test("planejamento futuro e leitura de historico", () => {
  assert.throws(() => planPost(post(), Date.parse("2036-01-01")));
  assert.doesNotThrow(() =>
    validateChannels({ ...emptyChannels(), posts: [post()] }),
  );
  assert.doesNotThrow(() =>
    planPost({ ...post(), status: "draft", plannedAt: "" }),
  );
  assert.throws(() => planPost({ ...post(), plannedAt: "" }));
});
test("links inseguros, configuracoes invalidas e ids duplicados sao rejeitados", () => {
  assert.equal(instagramHandle(" @cliente.a "), "cliente.a");
  assert.throws(() => instagramHandle("https://instagram.com/x"));
  assert.throws(() =>
    validateChannels({
      ...emptyChannels(),
      posts: [{ ...post(), mediaUrl: "javascript:alert(1)" }],
    }),
  );
  assert.throws(() =>
    validateChannels({
      ...emptyChannels(),
      posts: [{ ...post(), mediaUrl: "https://user:password@example.test/a" }],
    }),
  );
  assert.throws(() =>
    validateChannels({ ...emptyChannels(), posts: [post(), post()] }),
  );
  assert.throws(() =>
    validateChannels({ ...emptyChannels(), whatsappMode: "unknown" }),
  );
  assert.throws(() =>
    validateChannels({ ...emptyChannels(), aiBudgetCents: -1 }),
  );
});
test("fluxo respeita prioridade e atendimento humano", () => {
  const rules = [
    {
      id: "a",
      name: "Orçamento",
      channel: "direct" as const,
      keywords: "preço, 1",
      reply: "Resposta A",
      enabled: true,
    },
    {
      id: "b",
      name: "Segundo",
      channel: "direct" as const,
      keywords: "preço",
      reply: "Resposta B",
      enabled: true,
    },
  ];
  assert.equal(previewFlow(rules, "Qual o preço?"), "Resposta A");
  assert.match(previewFlow(rules, "quero atendente"), /humano/);
  assert.match(previewFlow([], "preço"), /Nenhuma regra/);
  assert.match(
    previewFlow([{ ...rules[0], enabled: false }], "1"),
    /Nenhuma regra/,
  );
});
