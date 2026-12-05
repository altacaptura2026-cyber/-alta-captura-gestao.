import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
  eventsFromWebhook,
  validateSettings,
  type Settings,
} from "../src/lib/whatsapp/rules";
import { graph, processEvent, serviceDb, verifyActivation } from "../src/lib/whatsapp/server";
import { GET as status } from "../src/app/api/whatsapp/route";
import {
  GET as verify,
  POST as webhook,
} from "../src/app/api/whatsapp/webhook/route";
const active: Settings = {
  enabled: true,
  rules: [
    {
      id: "budget",
      name: "Orçamento",
      channel: "direct",
      keywords: "orçamento, 1",
      reply: "Qual é sua empresa?",
      enabled: true,
    },
  ],
};
const phone = "123456789";
const payload = {
  object: "whatsapp_business_account",
  entry: [
    {
      id: "waba",
      changes: [
        {
          field: "messages",
          value: {
            metadata: { phone_number_id: phone },
            messages: [
              {
                id: "wamid.one",
                from: "5511999999999",
                timestamp: "1700000000",
                type: "text",
                text: { body: "Quero orçamento" },
              },
              {
                id: "audio",
                from: "5511999999999",
                timestamp: "1700000000",
                type: "audio",
                audio: { id: "file" },
              },
            ],
          },
        },
      ],
    },
  ],
};
test("webhook WhatsApp extrai apenas texto do numero autorizado", () => {
  const events = eventsFromWebhook(payload, phone);
  assert.equal(events.length, 1);
  assert.equal(events[0].channel, "direct");
  assert.equal(events[0].id, "whatsapp:wamid.one");
  assert.equal(events[0].timestamp, 1700000000000);
  assert.deepEqual(eventsFromWebhook(payload, "other"), []);
  assert.deepEqual(
    eventsFromWebhook({ object: "instagram", entry: payload.entry }, phone),
    [],
  );
  assert.deepEqual(
    eventsFromWebhook(
      {
        object: "whatsapp_business_account",
        entry: [
          {
            changes: [
              {
                field: "messages",
                value: {
                  metadata: { phone_number_id: phone },
                  statuses: [{ id: "sent" }],
                },
              },
            ],
          },
        ],
      },
      phone,
    ),
    [],
  );
});
test("WhatsApp rejeita regras de comentario e aceita menus numericos", () => {
  assert.throws(() =>
    validateSettings({
      ...active,
      rules: [{ ...active.rules[0], channel: "comment" }],
    }),
  );
  assert.equal(validateSettings(active).rules[0].keywords, "orçamento, 1");
});
test("modulo sem configuracao fica desligado e webhook nao e aceito", async () => {
  const old = process.env.WHATSAPP_PHONE_NUMBER_ID;
  delete process.env.WHATSAPP_PHONE_NUMBER_ID;
  try {
    const data = await (await status(new Request("http://localhost"))).json();
    assert.equal(data.configured, false);
    assert.equal(data.botReady, false);
    assert.equal(data.settings.enabled, false);
    assert.equal(
      (
        await webhook(
          new Request("http://localhost", { method: "POST", body: "{}" }),
        )
      ).status,
      503,
    );
  } finally {
    if (old !== undefined) process.env.WHATSAPP_PHONE_NUMBER_ID = old;
  }
});
test("challenge e assinatura do WhatsApp sao independentes do Instagram", async () => {
  const keys = [
      "WHATSAPP_PHONE_NUMBER_ID",
      "WHATSAPP_ACCESS_TOKEN",
      "WHATSAPP_GRAPH_VERSION",
      "WHATSAPP_WORKSPACE_ID",
      "WHATSAPP_APP_SECRET",
      "WHATSAPP_WEBHOOK_VERIFY_TOKEN",
    ],
    old = keys.map((k) => process.env[k]);
  keys.forEach(
    (k, i) =>
      (process.env[k] = [
        phone,
        "fake-wa-token",
        "v25.0",
        "fake-workspace",
        "wa-secret",
        "wa-verify",
      ][i]),
  );
  try {
    assert.equal(
      await (
        await verify(
          new Request(
            "http://localhost?hub.mode=subscribe&hub.verify_token=wa-verify&hub.challenge=ok",
          ),
        )
      ).text(),
      "ok",
    );
    assert.equal(
      (
        await verify(
          new Request(
            "http://localhost?hub.mode=subscribe&hub.verify_token=instagram-verify",
          ),
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await webhook(
          new Request("http://localhost", {
            method: "POST",
            body: "{}",
            headers: {
              "x-hub-signature-256":
                "sha256=" +
                createHmac("sha256", "wrong-secret").update("{}").digest("hex"),
            },
          }),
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
test("transporte WhatsApp usa host e token proprios e nao confirma falha", async () => {
  const keys = [
      "WHATSAPP_PHONE_NUMBER_ID",
      "WHATSAPP_ACCESS_TOKEN",
      "WHATSAPP_GRAPH_VERSION",
      "WHATSAPP_WORKSPACE_ID",
    ],
    old = keys.map((k) => process.env[k]),
    original = globalThis.fetch;
  keys.forEach(
    (k, i) =>
      (process.env[k] = [phone, "fake-wa-token", "v25.0", "fake-workspace"][i]),
  );
  try {
    globalThis.fetch = async (input, init) => {
      assert.equal(new URL(String(input)).hostname, "graph.facebook.com");
      assert.equal(
        (init?.headers as Record<string, string>).Authorization,
        "Bearer fake-wa-token",
      );
      return Response.json(
        { error: { message: "provider detail" } },
        { status: 403 },
      );
    };
    await assert.rejects(graph(phone + "/messages", {}, {}), /A Meta recusou/);
  } finally {
    globalThis.fetch = original;
    keys.forEach((k, i) => {
      if (old[i] === undefined) delete process.env[k];
      else process.env[k] = old[i];
    });
  }
});
test("mensagens repetidas nao duplicam envio e menu pode responder sequencialmente", async () => {
  const records = new Map<string, { status: string; sender_id: string }>(),
    pauses = new Map<string, { until_at: string }>();
  const db = {
    from(table: string) {
      assert.ok(table.startsWith("agency_whatsapp_"));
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
            data: table.endsWith("_settings")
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
        then(resolve: (v: unknown) => unknown) {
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
  const send = async (
    _path: string,
    _query?: Record<string, string>,
    body?: object,
  ) => {
    const message = body as {
      messaging_product: string;
      to: string;
      text: { body: string };
    };
    assert.equal(message.messaging_product, "whatsapp");
    assert.equal(message.to, "5511999999999");
    assert.equal(message.text.body, "Qual é sua empresa?");
    sends++;
    return { messages: [{ id: "mock-wamid" }] };
  };
  const now = Date.now(),
    event = { ...eventsFromWebhook(payload, phone)[0], timestamp: now };
  assert.equal(await processEvent(event, { db, send, now }), "sent");
  assert.equal(await processEvent(event, { db, send, now }), "duplicate");
  assert.equal(sends, 1);
  assert.equal(
    await processEvent(
      { ...event, id: "whatsapp:two", text: "1" },
      { db, send, now },
    ),
    "sent",
  );
  assert.equal(sends, 2);
  assert.equal(
    await processEvent(
      { ...event, id: "whatsapp:human", text: "humano" },
      { db, send, now },
    ),
    "handoff",
  );
  assert.equal(
    await processEvent({ ...event, id: "whatsapp:after" }, { db, send, now }),
    "handoff",
  );
  assert.equal(sends, 2);
  assert.equal(
    await processEvent(
      { ...event, timestamp: now - 86400001 },
      { db, send, now },
    ),
    "expired",
  );
  const uncertain = {
    ...event,
    id: "whatsapp:uncertain",
    senderId: "5511888888888",
    targetId: "5511888888888",
  };
  await assert.rejects(
    processEvent(uncertain, { db, send: async () => ({ messages: [] }), now }),
    /A Meta não confirmou/,
  );
  assert.equal(records.get(uncertain.id)?.status, "failed");
  assert.equal(await processEvent(uncertain, { db, send, now }), "duplicate");
  assert.equal(sends, 2);
});
test("assinatura compartilhada rejeita mudanca no corpo do webhook", async () => {
  const { validSignature } = await import("../src/lib/whatsapp/server");
  const raw = "{}",
    sig =
      "sha256=" + createHmac("sha256", "wa-secret").update(raw).digest("hex");
  assert.equal(validSignature(raw, sig, "wa-secret"), true);
  assert.equal(validSignature(raw + " ", sig, "wa-secret"), false);
});

test("ativacao verifica tabelas e numero e falha sem credenciais", async () => {
 const values: Record<string,string> = {WHATSAPP_PHONE_NUMBER_ID:phone,WHATSAPP_ACCESS_TOKEN:"fake",WHATSAPP_GRAPH_VERSION:"v25.0",WHATSAPP_WORKSPACE_ID:"fake",WHATSAPP_APP_SECRET:"fake",WHATSAPP_WEBHOOK_VERIFY_TOKEN:"fake",SUPABASE_SERVICE_ROLE_KEY:"fake"};
 const old = Object.fromEntries(Object.keys(values).map(k=>[k,process.env[k]]));
 Object.assign(process.env,values);
 let broken = "", calls=0;
 const tables:string[]=[];
 const db={from(table:string){tables.push(table); return {select(){return this},eq(){return this},async limit(){return {error:table===broken ? {message:"missing"}:null}}}}} as unknown as ReturnType<typeof serviceDb>;
 const account=async()=>{calls++;return {id:phone,display_phone_number:"+55 fake"}};
 try {
  await verifyActivation({db,readAccount:account});
  assert.equal(tables.length,3);assert.equal(calls,1);
  broken="agency_whatsapp_handoffs";
  await assert.rejects(verifyActivation({db,readAccount:account}),/Armazenamento/);
  assert.equal(calls,1);
  broken="";
  await assert.rejects(verifyActivation({db,readAccount:async()=>({id:"other",display_phone_number:"fake"})}),/não confirmou/);
  delete process.env.WHATSAPP_APP_SECRET;
  await assert.rejects(verifyActivation({db,readAccount:account}),/incompleta/);
 }finally{for(const k of Object.keys(values)){if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k]}}
});
