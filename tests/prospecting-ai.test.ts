import { test } from "node:test";
import assert from "node:assert/strict";
import { aiCredentials, getDocument, getProspectingSettings, openDatabase, saveProspectingSettings, signUp, grantAccess, listRoles, StoreError } from "../src/server/store";
import { buildPrompt, parseSuggestion, suggestMessage, validateAiRequest } from "../src/server/ai";

const code = (fn: () => unknown) => {
  try { fn(); } catch (e) { return e instanceof StoreError ? e.status : -1; }
  return 0;
};
const FAKE_KEY = "sk-ant-" + "a".repeat(40) + "WXYZ";

test("mensagens padrão e chave da IA: só o dono; a chave nunca volta para a tela", () => {
  const db = openDatabase(":memory:");
  const owner = signUp(db, "dono@alta.com", "senha-forte-1");
  const ws = getDocument(db, owner).workspaceId;
  const first = getProspectingSettings(db, owner, ws);
  assert.match(first.about, /de dono para dono/); // tom inicial definido pelo dono, até ele salvar o dele
  assert.match(first.about, /nunca prometer resultado em dinheiro/);
  assert.deepEqual({ ...first, about: "" }, { templates: {}, openings: [], about: "", aiConfigured: false, aiKeyEnd: "", aiModel: "claude-haiku-5-5" });
  assert.equal(code(() => aiCredentials(db, owner, ws)), 409);
  assert.equal(code(() => saveProspectingSettings(db, owner, ws, { aiKey: "senha123" })), 400);
  assert.equal(code(() => saveProspectingSettings(db, owner, ws, { aiModel: "outro-modelo" })), 400);
  const saved = saveProspectingSettings(db, owner, ws, { templates: { abertura: "Oi, {negocio}!", lixo: "x", retorno1: "" }, about: " Social media e vídeo em Natal ", aiKey: FAKE_KEY, aiModel: "claude-sonnet-5-5" });
  assert.deepEqual(saved, { templates: { abertura: "Oi, {negocio}!" }, openings: [], about: "Social media e vídeo em Natal", aiConfigured: true, aiKeyEnd: "WXYZ", aiModel: "claude-sonnet-5-5" });
  assert.ok(!JSON.stringify(saved).includes(FAKE_KEY));
  assert.deepEqual(aiCredentials(db, owner, ws), { key: FAKE_KEY, model: "claude-sonnet-5-5", about: "Social media e vídeo em Natal", agency: "Alta Captura" });
  // biblioteca de aberturas: título e texto obrigatórios, sem id repetido
  assert.equal(code(() => saveProspectingSettings(db, owner, ws, { openings: [{ id: "a1", title: "", text: "Oi" }] })), 400);
  assert.equal(code(() => saveProspectingSettings(db, owner, ws, { openings: [{ id: "a1", title: "A", text: "Oi" }, { id: "a1", title: "B", text: "Oi" }] })), 400);
  assert.deepEqual(saveProspectingSettings(db, owner, ws, { openings: [{ id: "a1", title: " Direta ", text: "Oi, {nome}!", lixo: 1 }] }).openings, [{ id: "a1", title: "Direta", text: "Oi, {nome}!" }]);
  // gestor, mesmo com "Edição total", não lê nem altera
  const gestor = signUp(db, "gestor@alta.com", "senha-forte-2");
  grantAccess(db, owner, ws, { email: "gestor@alta.com", roleId: listRoles(db, owner, ws)[0].id });
  assert.equal(code(() => getProspectingSettings(db, gestor, ws)), 403);
  assert.equal(code(() => saveProspectingSettings(db, gestor, ws, { about: "x" })), 403);
  assert.equal(code(() => aiCredentials(db, gestor, ws)), 403);
  assert.equal(saveProspectingSettings(db, owner, ws, { aiKey: "" }).aiConfigured, false);
});

test("IA: pedido validado, prompt só com dados do lead, resposta em JSON ou texto, erros traduzidos", async () => {
  assert.equal(code(() => validateAiRequest({ kind: "x", lead: { company: "A" } })), 400);
  assert.equal(code(() => validateAiRequest({ kind: "abertura", lead: {} })), 400);
  const req = validateAiRequest({ kind: "resposta", lead: { company: "Studio Bela", niche: "Estética", observation: "último post há 3 semanas", phone: "84999990001" }, history: [{ who: "agencia", text: "Oi!" }, { who: "lead", text: "Quanto custa?" }, "lixo"], hint: "mais curto" });
  assert.equal(req.history.length, 2);
  const prompt = buildPrompt(req);
  assert.match(prompt, /Negócio: Studio Bela/);
  assert.match(prompt, /LEAD: Quanto custa\?/);
  assert.match(prompt, /Pedido do dono: mais curto/);
  assert.doesNotMatch(prompt, /84999990001/);
  assert.deepEqual(parseSuggestion('Claro!\n{"mensagem": "Oi, tudo bem?", "dica": "Confira o nome"}'), { text: "Oi, tudo bem?", options: ["Oi, tudo bem?"], tip: "Confira o nome" });
  assert.deepEqual(parseSuggestion('{"sugestoes":["A","B"," ","C","D"],"dica":"x"}').options, ["A", "B", "C"]);
  assert.deepEqual(parseSuggestion("Oi, tudo bem?"), { text: "Oi, tudo bem?", options: ["Oi, tudo bem?"], tip: "" });
  const creds = { key: FAKE_KEY, model: "claude-haiku-5-5", about: "", agency: "Alta Captura" };
  let sent: { url: string; headers: Record<string, string>; body: { model: string; system: string; messages: { content: string }[] } } | undefined;
  const ok = (async (url: string, init: { headers: Record<string, string>; body: string }) => {
    sent = { url, headers: init.headers, body: JSON.parse(init.body) };
    return new Response(JSON.stringify({ content: [{ type: "text", text: '{"mensagem":"Oi!","dica":"ok"}' }] }), { status: 200 });
  }) as unknown as typeof fetch;
  assert.deepEqual(await suggestMessage(creds, req, ok), { text: "Oi!", options: ["Oi!"], tip: "ok" });
  assert.equal(sent!.url, "https://api.anthropic.com/v1/messages");
  assert.equal(sent!.headers["x-api-key"], FAKE_KEY);
  assert.equal(sent!.headers["anthropic-version"], "2023-06-01");
  assert.equal(sent!.body.model, "claude-haiku-5-5");
  assert.match(sent!.body.system, /NUNCA invente/);
  const denied = (async () => new Response("{}", { status: 401 })) as unknown as typeof fetch;
  await assert.rejects(() => suggestMessage(creds, req, denied), /chave da IA foi recusada/);
  const down = (async () => { throw new Error("rede"); }) as unknown as typeof fetch;
  await assert.rejects(() => suggestMessage(creds, req, down), /Não consegui falar com a IA/);
});
