import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
  emptySettings,
  chooseRule,
  validateSettings,
  eventsFromWebhook,
  handoff,
  type Settings,
} from "../src/lib/instagram/rules";
import { validSignature, graph, authorize } from "../src/lib/instagram/server";
import { GET as status } from "../src/app/api/instagram/route";
import {
  GET as verify,
  POST as webhook,
} from "../src/app/api/instagram/webhook/route";
const settings: Settings = {
  enabled: false,
  rules: [
    {
      id: "one",
      name: "Orçamento",
      channel: "direct",
      keywords: "orçamento, preço",
      reply: "Vamos conversar.",
      enabled: true,
    },
    {
      id: "two",
      name: "Comentário",
      channel: "comment",
      keywords: "drone",
      reply: "Conheça nosso trabalho.",
      enabled: true,
    },
  ],
};
test("regra distingue canal, ignora acentos e exige palavra completa", () => {
  assert.equal(chooseRule(settings, "direct", "Qual o PREÇO?")?.id, "one");
  assert.equal(chooseRule(settings, "comment", "Qual o preço?"), undefined);
  assert.equal(chooseRule(settings, "comment", "drones"), undefined);
  assert.equal(
    chooseRule(
      {
        ...settings,
        rules: settings.rules.map((r) => ({ ...r, enabled: false })),
      },
      "direct",
      "preço",
    ),
    undefined,
  );
});
test("pedido humano interrompe automacao antes de qualquer regra", () => {
  assert.equal(handoff("Quero falar com uma pessoa"), true);
  assert.equal(
    chooseRule(settings, "direct", "atendente, orçamento"),
    undefined,
  );
  assert.equal(handoff("humanografia"), false);
});
test("configuracao invalida e IDs duplicados sao rejeitados", () => {
  assert.deepEqual(validateSettings(emptySettings), emptySettings);
  assert.throws(() =>
    validateSettings({
      ...settings,
      rules: [settings.rules[0], settings.rules[0]],
    }),
  );
  assert.throws(() =>
    validateSettings({
      ...settings,
      rules: [{ ...settings.rules[0], reply: "" }],
    }),
  );
});
test("webhook ignora contas externas, eco e respostas do proprio perfil", () => {
  const payload = {
    object: "instagram",
    entry: [
      {
        id: "123",
        time: 1700000000,
        messaging: [
          {
            sender: { id: "456" },
            recipient: { id: "123" },
            timestamp: 1700000000000,
            message: { mid: "m1", text: "preço" },
          },
          {
            sender: { id: "123" },
            recipient: { id: "456" },
            message: { mid: "echo", text: "preço", is_echo: true },
          },
        ],
        changes: [
          {
            field: "comments",
            value: { id: "c1", text: "drone", from: { id: "456" } },
          },
          {
            field: "comments",
            value: { id: "c2", text: "drone", from: { id: "123" } },
          },
          {
            field: "comments",
            value: {
              id: "c3",
              text: "drone",
              from: { id: "456" },
              parent_id: "c1",
            },
          },
        ],
      },
    ],
  };
  const events = eventsFromWebhook(payload, "123");
  assert.equal(events.length, 2);
  assert.equal(events[0].id, "direct:m1");
  assert.equal(events[1].timestamp, 1700000000000);
  assert.deepEqual(eventsFromWebhook(payload, "999"), []);
});
test("assinatura exige corpo original e secret correto", () => {
  const raw = '{"object":"instagram"}',
    secret = "test-secret",
    sig = "sha256=" + createHmac("sha256", secret).update(raw).digest("hex");
  assert.equal(validSignature(raw, sig, secret), true);
  assert.equal(validSignature(raw + " ", sig, secret), false);
  assert.equal(validSignature(raw, null, secret), false);
  assert.equal(validSignature(raw, sig, ""), false);
});
test("API nao configurada nao inventa conexao e acesso exige login", async () => {
  const previous = process.env.INSTAGRAM_ACCOUNT_ID;
  delete process.env.INSTAGRAM_ACCOUNT_ID;
  try {
    const response = await status(
      new Request("http://localhost/api/instagram"),
    );
    const body = await response.json();
    assert.equal(body.configured, false);
    assert.equal(body.settings.enabled, false);
    await assert.rejects(
      authorize(new Request("http://localhost")),
      /Entre na gestão/,
    );
    assert.equal(
      (
        await webhook(
          new Request("http://localhost", { method: "POST", body: "{}" }),
        )
      ).status,
      503,
    );
  } finally {
    if (previous !== undefined) process.env.INSTAGRAM_ACCOUNT_ID = previous;
  }
});
test("webhook verifica challenge e rejeita assinatura antes de processar", async () => {
  const keys = [
      "INSTAGRAM_ACCOUNT_ID",
      "INSTAGRAM_ACCESS_TOKEN",
      "META_GRAPH_VERSION",
      "INSTAGRAM_WORKSPACE_ID",
      "INSTAGRAM_APP_SECRET",
      "INSTAGRAM_WEBHOOK_VERIFY_TOKEN",
    ],
    old = keys.map((k) => process.env[k]);
  for (const [i, k] of keys.entries())
    process.env[k] = [
      "123",
      "fake-token",
      "v25.0",
      "fake-workspace",
      "test-secret",
      "verify-token",
    ][i];
  try {
    assert.equal(
      await (
        await verify(
          new Request(
            "http://localhost?hub.mode=subscribe&hub.verify_token=verify-token&hub.challenge=1234",
          ),
        )
      ).text(),
      "1234",
    );
    assert.equal(
      (
        await verify(
          new Request(
            "http://localhost?hub.mode=subscribe&hub.verify_token=wrong",
          ),
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await webhook(
          new Request("http://localhost", { method: "POST", body: "{}" }),
        )
      ).status,
      403,
    );
  } finally {
    keys.forEach((k, i) => {
      if (old[i] === undefined) delete process.env[k];
      else process.env[k] = old[i];
    });
  }
});
test("transporte usa host oficial e segredo no header, falha nao vira sucesso", async () => {
  const keys = [
      "INSTAGRAM_ACCOUNT_ID",
      "INSTAGRAM_ACCESS_TOKEN",
      "META_GRAPH_VERSION",
      "INSTAGRAM_WORKSPACE_ID",
    ],
    old = keys.map((k) => process.env[k]),
    original = globalThis.fetch;
  keys.forEach(
    (k, i) =>
      (process.env[k] = ["123", "fake-token", "v25.0", "fake-workspace"][i]),
  );
  try {
    globalThis.fetch = async (input, init) => {
      const url = new URL(String(input));
      assert.equal(url.hostname, "graph.instagram.com");
      assert.equal(url.searchParams.has("access_token"), false);
      assert.equal(
        (init?.headers as Record<string, string>).Authorization,
        "Bearer fake-token",
      );
      return Response.json(
        { error: { message: "private provider detail" } },
        { status: 400 },
      );
    };
    await assert.rejects(
      graph("123", { fields: "username" }),
      /A Meta recusou/,
    );
  } finally {
    globalThis.fetch = original;
    keys.forEach((k, i) => {
      if (old[i] === undefined) delete process.env[k];
      else process.env[k] = old[i];
    });
  }
});

test("bot nao duplica webhook, pausa humana prevalece e falha nao vira enviado", async () => {
  const { processEvent, serviceDb } =
    await import("../src/lib/instagram/server");
  const records = new Map<string, { status: string; sender_id: string }>(),
    pauses = new Map<string, { until_at: string }>();
  const active = { ...settings, enabled: true };
  const db = {
    from(table: string) {
      const filters: Record<string, string> = {};
      let patch: Record<string, unknown> = {};
      const chain = {
        select() {
          return chain;
        },
        eq(key: string, value: string) {
          filters[key] = value;
          return chain;
        },
        gte() {
          return chain;
        },
        async maybeSingle() {
          return {
            error: null,
            data:
              table === "agency_instagram_settings"
                ? { settings: active }
                : pauses.get(filters.sender_id) || null,
          };
        },
        async insert(row: {
          event_id: string;
          status: string;
          sender_id: string;
        }) {
          if (records.has(row.event_id)) return { error: { code: "23505" } };
          records.set(row.event_id, {
            status: row.status,
            sender_id: row.sender_id,
          });
          return { error: null };
        },
        async upsert(row: { sender_id: string; until_at: string }) {
          pauses.set(row.sender_id, { until_at: row.until_at });
          return { error: null };
        },
        update(value: Record<string, unknown>) {
          patch = value;
          return chain;
        },
        then(resolve: (value: unknown) => unknown) {
          if (patch.status && records.has(filters.event_id))
            records.get(filters.event_id)!.status = String(patch.status);
          return Promise.resolve({
            error: null,
            count: [...records.values()].filter(
              (r) => r.sender_id === filters.sender_id,
            ).length,
          }).then(resolve);
        },
      };
      return chain;
    },
  } as unknown as ReturnType<typeof serviceDb>;
  let sends = 0;
  const send = async () => {
    sends++;
    return { message_id: "mock-confirmed" };
  };
  const timestamp = Date.now(),
    event = {
      id: "direct:a",
      accountId: "123",
      senderId: "person-a",
      channel: "direct" as const,
      text: "preço",
      timestamp,
      targetId: "person-a",
    };
  assert.equal(await processEvent(event, { db, send, now: timestamp }), "sent");
  assert.equal(
    await processEvent(event, { db, send, now: timestamp }),
    "duplicate",
  );
  assert.equal(sends, 1);
  assert.equal(
    await processEvent(
      { ...event, id: "direct:b", text: "humano" },
      { db, send, now: timestamp },
    ),
    "handoff",
  );
  assert.equal(
    await processEvent(
      { ...event, id: "direct:c" },
      { db, send, now: timestamp },
    ),
    "handoff",
  );
  assert.equal(sends, 1);
  assert.equal(
    await processEvent(
      { ...event, id: "direct:old", timestamp: timestamp - 86400001 },
      { db, send, now: timestamp },
    ),
    "expired",
  );
  await assert.rejects(
    processEvent(
      { ...event, id: "direct:d", senderId: "person-b", targetId: "person-b" },
      {
        db,
        send: async () => {
          throw Error("timeout");
        },
        now: timestamp,
      },
    ),
    /timeout/,
  );
  assert.equal(records.get("direct:d")?.status, "failed");
  assert.equal(
    await processEvent(
      { ...event, id: "direct:d", senderId: "person-b", targetId: "person-b" },
      { db, send, now: timestamp },
    ),
    "duplicate",
  );
  assert.equal(sends, 1);
});
