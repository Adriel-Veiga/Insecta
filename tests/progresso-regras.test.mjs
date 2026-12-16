import test from "node:test";
import assert from "node:assert/strict";

import {
  atividadeDesbloqueada,
  calcularProgressoGeral,
  aplicarProgressoAtividade,
  parsearProgresso,
  planejarConclusaoAtividade,
  validarIdAtividade,
} from "../src/utils/progresso-regras";

test("valida IDs de atividade aceitando número ou texto nativo", () => {
  assert.equal(validarIdAtividade(1), 1);
  assert.equal(validarIdAtividade("7"), 7);

  for (const invalido of [0, 8, 1.5, "0", "8", "abc", "", null, undefined]) {
    assert.throws(() => validarIdAtividade(invalido), /Atividade inválida/);
  }
});

test("interpreta progresso salvando e descartando entradas inválidas", () => {
  assert.deepEqual(parsearProgresso(null), {});
  assert.deepEqual(parsearProgresso("texto inválido"), {});
  assert.deepEqual(parsearProgresso("[]"), {});

  const progresso = parsearProgresso(
    JSON.stringify({
      1: 100,
      2: 50.5,
      3: 150,
      4: -1,
      8: 100,
      abc: 100,
      5: "20",
    }),
  );
  assert.deepEqual(progresso, { 1: 100, 2: 50.5 });
});

test("desbloqueia atividades sequencialmente", () => {
  assert.equal(atividadeDesbloqueada(1, {}), true);
  assert.equal(atividadeDesbloqueada(2, {}), false);
  assert.equal(atividadeDesbloqueada(2, { 1: 100 }), true);
  assert.equal(atividadeDesbloqueada(2, { 1: 99 }), false);
  assert.equal(atividadeDesbloqueada(8, { 7: 100 }), false);
  assert.equal(atividadeDesbloqueada(0, {}), false);
});

test("calcula progresso geral limitado entre 0 e 1", () => {
  assert.equal(calcularProgressoGeral({}), 0);
  assert.equal(calcularProgressoGeral({ 1: 100 }), 1 / 7);
  assert.equal(
    calcularProgressoGeral({ 1: 100, 2: 100, 3: 100, 4: 100, 5: 100, 6: 100, 7: 100 }),
    1,
  );
  assert.equal(calcularProgressoGeral({ 1: 999 }), 1);
});

test("aplica progresso com bloqueio, normalização e monotonicidade", () => {
  assert.deepEqual(aplicarProgressoAtividade({}, 1, 40), { 1: 40 });
  assert.deepEqual(aplicarProgressoAtividade({ 1: 40 }, 1, 20), { 1: 40 });
  assert.deepEqual(aplicarProgressoAtividade({ 1: 40 }, 1, 150), { 1: 99 });
  assert.deepEqual(aplicarProgressoAtividade({ 1: 100 }, 2, -10), {
    1: 100,
    2: 0,
  });
  assert.deepEqual(aplicarProgressoAtividade({ 1: 100 }, 2, 80), {
    1: 100,
    2: 80,
  });

  assert.throws(() => aplicarProgressoAtividade({}, 2, 100), /bloqueada/);
  assert.throws(() => aplicarProgressoAtividade({}, 8, 100), /inválida/);
  assert.throws(() => aplicarProgressoAtividade({}, 1, Number.NaN), /inválido/);
  assert.throws(() => aplicarProgressoAtividade({}, 1, Infinity), /inválido/);
  assert.throws(() => aplicarProgressoAtividade({}, 1, "50"), /inválido/);
});

test("planeja conclusão e promoção entre níveis", () => {
  assert.throws(() => planejarConclusaoAtividade({}, 2, "iniciante"), /bloqueada/);
  assert.throws(() => planejarConclusaoAtividade({}, 8, "iniciante"), /inválida/);

  const incompleto = planejarConclusaoAtividade({ 1: 100 }, 2, "iniciante");
  assert.equal(incompleto.resultado, "incompleto");
  assert.equal(incompleto.proximoNivel, null);
  assert.equal(incompleto.reiniciarProgresso, false);
  assert.equal(incompleto.progressoAtualizado[2], 100);

  const progressoBase = {
    1: 100,
    2: 100,
    3: 100,
    4: 100,
    5: 100,
    6: 100,
  };

  const promoverIntermediario = planejarConclusaoAtividade(
    progressoBase,
    7,
    "iniciante",
  );
  assert.equal(promoverIntermediario.resultado, "intermediario");
  assert.equal(promoverIntermediario.proximoNivel, "intermediario");
  assert.equal(promoverIntermediario.reiniciarProgresso, true);
  assert.equal(promoverIntermediario.progressoAtualizado[7], 100);

  const promoverAvancado = planejarConclusaoAtividade(
    progressoBase,
    7,
    "intermediario",
  );
  assert.equal(promoverAvancado.resultado, "avancado");
  assert.equal(promoverAvancado.proximoNivel, "avancado");
  assert.equal(promoverAvancado.reiniciarProgresso, true);

  const nivelMaximo = planejarConclusaoAtividade(progressoBase, 7, "avancado");
  assert.equal(nivelMaximo.resultado, "nivel_maximo");
  assert.equal(nivelMaximo.proximoNivel, "avancado");
  assert.equal(nivelMaximo.reiniciarProgresso, false);
  assert.equal(nivelMaximo.progressoAtualizado[7], 100);

  assert.throws(
    () => planejarConclusaoAtividade(progressoBase, 7, null),
    /nível atual/,
  );
});
