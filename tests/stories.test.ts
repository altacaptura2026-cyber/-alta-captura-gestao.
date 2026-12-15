import test from "node:test";
import assert from "node:assert/strict";
import { clientStories, storyInitials, storyLabel } from "../src/lib/stories";
import { emptyData, type Data } from "../src/lib/model";

test("stories: anel aceso para atraso, post hoje e ajuste; pausado some; pendentes primeiro", () => {
  const data: Data = {
    ...emptyData(),
    clients: [
      { id: "a", name: "Val Costa" },
      { id: "b", name: "Pet Company" },
      { id: "c", name: "Didi Moedas" },
      { id: "d", name: "Pausado", active: false },
    ],
    entries: [{ id: "r", title: "Mensalidade", type: "income", amount: 1000, dueDate: "2026-11-25", clientId: "b" }],
    tasks: [
      { id: "t1", title: "Reels", status: "doing", kind: "content", stage: "agendado", postDate: "2026-12-15", clientId: "c" },
      { id: "t2", title: "Post", status: "doing", kind: "content", stage: "edicao", postDate: "2026-12-20", clientId: "c", approvals: [{ id: "x", at: "2026-12-14T10:00:00Z", decision: "changes", name: "Didi" }] },
      { id: "t3", title: "Antigo", status: "done", kind: "content", stage: "postado", postDate: "2026-12-01", clientId: "a" },
    ],
  };
  const s = clientStories(data, "2026-12-15");
  assert.deepEqual(s.map((x) => x.client.id), ["c", "b", "a"]);
  assert.deepEqual(s[0].reasons, ["Post hoje", "Pediu ajuste"]);
  assert.deepEqual(s[1].reasons, ["Pagamento atrasado"]);
  assert.deepEqual(s[2].reasons, []);
  // pagou: o anel apaga
  data.entries[0] = { ...data.entries[0], paidDate: "2026-12-15" };
  assert.deepEqual(clientStories(data, "2026-12-15").find((x) => x.client.id === "b")!.reasons, []);
});

test("stories: iniciais e nome curto", () => {
  assert.equal(storyInitials("Pet Company - Thuan e Alyne"), "PC");
  assert.equal(storyInitials("Didi"), "DI");
  assert.equal(storyLabel("Didi Moedas - Wanderley"), "Didi");
});
