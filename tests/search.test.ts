import { test } from "node:test";
import assert from "node:assert/strict";
import { matchesSearch } from "../src/lib/search";
test("busca ignora acentos, caixa e espacos externos", () => {
  assert.equal(matchesSearch("Clínica São José", "  clinica SAO  "), true);
  assert.equal(matchesSearch("Clínica São José", "restaurante"), false);
  assert.equal(matchesSearch("Clínica São José", "  "), true);
});
test("busca encontra telefone com ou sem formatacao", () => {
  assert.equal(matchesSearch("Cliente (84) 99999-1234", "84999991234"), true);
  assert.equal(matchesSearch("Cliente (84) 99999-1234", "(84) 99999-1234"), true);
  assert.equal(matchesSearch("Cliente (84) 99999-1234", "84999990000"), false);
});
