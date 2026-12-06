import test from "node:test";
import assert from "node:assert/strict";
import { leadToClient, markReplied, nextTouch, recordTouch, touchMessage, touchQueue, weekStats, instagramUrl } from "../src/lib/prospecting";
import { emptyData, validateData, type Lead } from "../src/lib/model";

const lead = (over: Partial<Lead> = {}): Lead => ({ id: "l1", company: "Clínica Vet Bicho", channel: "instagram", stage: "novo", createdAt: "2026-12-07", ...over });

test("sequência de 4 toques: hoje, +2, +5, +9; para quando responde", () => {
  let l = lead();
  assert.deepEqual(nextTouch(l, "2026-12-07"), { n: 1, date: "2026-12-07" });
  l = recordTouch(l, "2026-12-07");
  assert.equal(l.stage, "abordado");
  assert.deepEqual(nextTouch(l, "2026-12-07"), { n: 2, date: "2026-12-09" });
  l = recordTouch(recordTouch(l, "2026-12-09"), "2026-12-12");
  assert.deepEqual(nextTouch(l, "2026-12-12"), { n: 4, date: "2026-12-16" });
  assert.equal(nextTouch(markReplied(l, "2026-12-13"), "2026-12-16"), null);
  l = recordTouch(l, "2026-12-16");
  assert.equal(nextTouch(l, "2026-12-20"), null);
});

test("fila do dia, metas da semana, mensagem e conversão em cliente", () => {
  const data = { ...emptyData(), leads: [
    lead({ id: "a" }),
    lead({ id: "b", touches: ["2026-12-01"], stage: "abordado" }),
    lead({ id: "c", touches: ["2026-12-07"], stage: "abordado" }),
    lead({ id: "d", stage: "respondeu", repliedAt: "2026-12-08", touches: ["2026-12-07"] }),
  ] };
  assert.deepEqual(touchQueue(data, "2026-12-08").map((x) => x.lead.id), ["b", "a"]);
  const w = weekStats(data, "2026-12-08");
  assert.equal(w.start, "2026-12-07");
  assert.equal(w.firstTouches, 2);
  assert.equal(w.replies, 1);
  assert.match(touchMessage(2, lead({ contact: "Ana Souza", audit: "bio sem link e stories parados" })), /Ana, separei 2 pontos.*bio sem link/);
  const { client, lead: closed } = leadToClient(lead({ phone: "84999990000", niche: "veterinária" }), "2026-12-10", "c9");
  assert.equal(client.name, "Clínica Vet Bicho");
  assert.equal(closed.stage, "fechado");
  assert.equal(closed.clientId, "c9");
  assert.equal(instagramUrl("@vetbicho"), "https://instagram.com/vetbicho");
  assert.equal(validateData({ ...data, leads: [...data.leads, closed] }).leads.length, 5);
  assert.throws(() => validateData({ ...data, leads: [lead({ stage: "x" as never })] }), /Etapa do lead/);
  const old = { schemaVersion: 1, clients: [], entries: [], subscriptions: [], team: [], tasks: [] };
  assert.deepEqual(validateData(old).leads, []);
});
