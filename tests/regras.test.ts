// Testes das regras de negócio. Rodar com: npm test
// Usa o executor de testes que já vem no Node (node:test), sem dependências extras.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  estaNaArea,
  materialAceito,
  validarSacos,
  podeAbrirSolicitacao,
  proximoDiaUtil,
  dataPreferidaValida,
  validarPesos,
  rejeitoValido,
  coletaRealizadaCompleta,
  somarAoLote,
} from "../src/lib/regras.ts";

const areas = [{ bairro: "Lagoa Nova", municipio: "Natal", uf: "RN", ativa: true }];

test("RN01: aceita endereço em Lagoa Nova, ignorando acentos e maiúsculas", () => {
  assert.equal(estaNaArea({ bairro: "lagoa nova", municipio: "NATAL", uf: "rn" }, areas), true);
});

test("RN01: recusa endereço fora da área ou em área inativa", () => {
  assert.equal(estaNaArea({ bairro: "Ponta Negra", municipio: "Natal", uf: "RN" }, areas), false);
  const inativa = [{ ...areas[0], ativa: false }];
  assert.equal(estaNaArea({ bairro: "Lagoa Nova", municipio: "Natal", uf: "RN" }, inativa), false);
});

test("RN02: só aceita os materiais cadastrados", () => {
  const aceitos = ["Papel/papelão", "Plástico", "Vidro", "Metal"];
  assert.equal(materialAceito("plastico", aceitos), true);
  assert.equal(materialAceito("Orgânico", aceitos), false);
});

test("RN03: exige pelo menos 1 saco por material e um material marcado", () => {
  assert.ok(validarSacos([]).erros.length > 0);
  assert.ok(validarSacos([0]).erros.length > 0);
  assert.ok(validarSacos([1.5]).erros.length > 0);
  assert.deepEqual(validarSacos([3, 2]).erros, []);
});

test("RN03: acima de 20 sacos marca grande volume sem bloquear", () => {
  assert.equal(validarSacos([20]).grandeVolume, false);
  const r = validarSacos([15, 6]);
  assert.equal(r.grandeVolume, true);
  assert.equal(r.total, 21);
  assert.deepEqual(r.erros, []);
});

test("RN04: no máximo 2 solicitações abertas", () => {
  assert.equal(podeAbrirSolicitacao(["Solicitada"]), true);
  assert.equal(podeAbrirSolicitacao(["Solicitada", "Agendada"]), false);
  assert.equal(podeAbrirSolicitacao(["Realizada", "Cancelada", "Solicitada"]), true);
});

test("UC01: data preferida a partir do próximo dia útil", () => {
  // 2026-12-04 é sexta: o próximo dia útil é segunda, 2026-12-07.
  assert.equal(proximoDiaUtil("2026-12-04"), "2026-12-07");
  assert.equal(dataPreferidaValida("2026-12-05", "2026-12-04"), false); // sábado
  assert.equal(dataPreferidaValida("2026-12-04", "2026-12-04"), false); // hoje
  assert.equal(dataPreferidaValida("2026-12-07", "2026-12-04"), true);
});

test("RN07: peso maior que 0 e confirmação acima de 500 kg", () => {
  assert.ok(validarPesos([{ material: "Vidro", pesoKg: 0 }]).erros.length > 0);
  assert.ok(validarPesos([]).erros.length > 0);
  const r = validarPesos([
    { material: "Vidro", pesoKg: 10 },
    { material: "Metal", pesoKg: 600 },
  ]);
  assert.deepEqual(r.erros, []);
  assert.deepEqual(r.precisaConfirmacao, ["Metal"]);
});

test("RN08: rejeito pode ser 0, mas não negativo", () => {
  assert.equal(rejeitoValido(0), true);
  assert.equal(rejeitoValido(3.2), true);
  assert.equal(rejeitoValido(-1), false);
});

test("RN06: coleta realizada tem gerador, agente, pesagem e data", () => {
  const completa = {
    geradorId: "g1",
    agenteId: "a1",
    dataHora: "2026-12-02T10:00:00Z",
    pesagens: [{ materialId: "m1", pesoKg: 5 }],
  };
  assert.equal(coletaRealizadaCompleta(completa), true);
  assert.equal(coletaRealizadaCompleta({ ...completa, agenteId: null }), false);
  assert.equal(coletaRealizadaCompleta({ ...completa, pesagens: [] }), false);
});

test("RN09: lote fica disponível a partir de 100 kg", () => {
  assert.deepEqual(somarAoLote(40, 30), { pesoTotalKg: 70, status: "aberto" });
  assert.deepEqual(somarAoLote(70, 30), { pesoTotalKg: 100, status: "disponivel" });
});
