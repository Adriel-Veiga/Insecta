import test from "node:test";
import assert from "node:assert/strict";

import {
  autenticarUsuario,
  criarUsuario,
  iniciarBanco,
  limparDadosDeTeste,
  salvarNivel,
} from "../src/database/db";
import {
  carregarProgressoAtividades,
  carregarResumoProgresso,
  concluirAtividade,
  salvarProgressoAtividade,
} from "../src/database/progresso-atividades";
import { gerarHashSenha, hashTokenSessao } from "../src/utils/senha";
import { __resetAsyncStorage } from "./mocks/async-storage.mjs";
import { criarBancoEmMemoria } from "./support/sqlite-adapter.mjs";

let hashSenha;

test.before(async () => {
  hashSenha = await gerarHashSenha("Senha@123");
});

async function prepararCenario(nivel = "iniciante") {
  const db = criarBancoEmMemoria();
  await iniciarBanco(db);
  await limparDadosDeTeste(db);
  const usuarioId = await criarUsuario(db, {
    nome: "Ana",
    email: "ana@exemplo.com",
    senhaHash: hashSenha,
    codigoRecuperacaoHash: hashSenha,
  });
  if (nivel) await salvarNivel(db, usuarioId, nivel);

  const token = "a".repeat(64);
  await db.runAsync(
    "INSERT INTO sessoes (token_hash, usuario_id, expira_em) VALUES (?, ?, ?)",
    [hashTokenSessao(token), usuarioId, Date.now() + 60_000],
  );
  __resetAsyncStorage();
  await import("./mocks/async-storage.mjs").then((modulo) =>
    modulo.default.setItem("sessaoToken", token),
  );
  return { db, usuarioId };
}

async function concluirTodas(db, quantidade) {
  const resultados = [];
  for (let id = 1; id <= quantidade; id += 1) {
    resultados.push(await concluirAtividade(db, id));
  }
  return resultados;
}

test("retorna resumo vazio quando ninguém está conectado", async () => {
  const db = criarBancoEmMemoria();
  await iniciarBanco(db);
  await limparDadosDeTeste(db);
  assert.deepEqual(await carregarResumoProgresso(db), {
    progresso: {},
    nivel: null,
  });
  assert.deepEqual(await carregarProgressoAtividades(db), {});
  await limparDadosDeTeste(db);
});

test("salva progresso parcial validando bloqueio, limites e monotonicidade", async () => {
  const { db, usuarioId } = await prepararCenario("iniciante");

  await assert.rejects(salvarProgressoAtividade(db, 2, 50), /bloqueada/);
  assert.deepEqual(await carregarProgressoAtividades(db), {});

  assert.deepEqual(await salvarProgressoAtividade(db, 1, 50), { 1: 50 });
  assert.deepEqual(await salvarProgressoAtividade(db, 1, 20), { 1: 50 });
  assert.deepEqual(await salvarProgressoAtividade(db, 1, 150), { 1: 99 });
  assert.deepEqual(await salvarProgressoAtividade(db, 1, -10), { 1: 99 });

  await assert.rejects(salvarProgressoAtividade(db, 0, 50), /inválida/);
  await assert.rejects(salvarProgressoAtividade(db, 8, 50), /inválida/);
  await assert.rejects(salvarProgressoAtividade(db, 1, Number.NaN), /inválido/);

  const salvo = await db.getFirstAsync(
    "SELECT progresso_atividades FROM usuarios WHERE id = ?",
    [usuarioId],
  );
  assert.equal(salvo.progresso_atividades, JSON.stringify({ 1: 99 }));
  await limparDadosDeTeste(db);
});

test("serializa gravações concorrentes sem perder o maior progresso", async () => {
  const { db } = await prepararCenario("iniciante");

  const resultados = await Promise.all([
    salvarProgressoAtividade(db, 1, 30),
    salvarProgressoAtividade(db, 1, 80),
    salvarProgressoAtividade(db, 1, 50),
  ]);

  assert.deepEqual(resultados, [{ 1: 30 }, { 1: 80 }, { 1: 80 }]);
  assert.deepEqual(await carregarProgressoAtividades(db), { 1: 80 });
  await limparDadosDeTeste(db);
});

test("conclui atividades e promove de nível de forma atômica", async () => {
  const { db, usuarioId } = await prepararCenario("iniciante");

  await assert.rejects(concluirAtividade(db, 2), /bloqueada/);
  await assert.rejects(concluirAtividade(db, 8), /inválida/);
  assert.deepEqual(await carregarResumoProgresso(db), {
    progresso: {},
    nivel: "iniciante",
  });

  assert.equal(await concluirAtividade(db, 1), "incompleto");
  assert.deepEqual(await carregarResumoProgresso(db), {
    progresso: { 1: 100 },
    nivel: "iniciante",
  });

  const resultadosIniciais = [];
  for (let id = 2; id <= 6; id += 1) {
    resultadosIniciais.push(await concluirAtividade(db, id));
  }
  assert.deepEqual(resultadosIniciais, [
    "incompleto",
    "incompleto",
    "incompleto",
    "incompleto",
    "incompleto",
  ]);

  assert.equal(await concluirAtividade(db, 7), "intermediario");
  assert.deepEqual(await carregarResumoProgresso(db), {
    progresso: {},
    nivel: "intermediario",
  });
  const aposPrimeiraPromocao = await db.getFirstAsync(
    "SELECT nivel, progresso_atividades FROM usuarios WHERE id = ?",
    [usuarioId],
  );
  assert.deepEqual(aposPrimeiraPromocao, {
    nivel: "intermediario",
    progresso_atividades: "{}",
  });

  const intermediarios = await concluirTodas(db, 7);
  assert.deepEqual(intermediarios.slice(0, 6), [
    "incompleto",
    "incompleto",
    "incompleto",
    "incompleto",
    "incompleto",
    "incompleto",
  ]);
  assert.equal(intermediarios[6], "avancado");
  assert.deepEqual(await carregarResumoProgresso(db), {
    progresso: {},
    nivel: "avancado",
  });

  const avancados = await concluirTodas(db, 7);
  assert.equal(avancados[6], "nivel_maximo");
  const resumoFinal = await carregarResumoProgresso(db);
  assert.equal(resumoFinal.nivel, "avancado");
  assert.deepEqual(resumoFinal.progresso, {
    1: 100,
    2: 100,
    3: 100,
    4: 100,
    5: 100,
    6: 100,
    7: 100,
  });

  await limparDadosDeTeste(db);
});

test("exige usuário conectado nas operações de progresso", async () => {
  const db = criarBancoEmMemoria();
  await iniciarBanco(db);
  await limparDadosDeTeste(db);
  await assert.rejects(
    salvarProgressoAtividade(db, 1, 50),
    /Nenhum usuário está conectado/,
  );
  await assert.rejects(
    concluirAtividade(db, 1),
    /Nenhum usuário está conectado/,
  );
  await limparDadosDeTeste(db);
});

test("autenticação real alimenta o resumo de progresso", async () => {
  const db = criarBancoEmMemoria();
  await iniciarBanco(db);
  await limparDadosDeTeste(db);
  await criarUsuario(db, {
    nome: "Ana",
    email: "ana@exemplo.com",
    senhaHash: hashSenha,
    codigoRecuperacaoHash: hashSenha,
  });
  const usuario = await autenticarUsuario(db, "ana@exemplo.com", "Senha@123");
  assert.ok(usuario);
  await salvarNivel(db, usuario.id, "iniciante");
  await salvarProgressoAtividade(db, 1, 40);
  assert.deepEqual(await carregarResumoProgresso(db), {
    progresso: { 1: 40 },
    nivel: "iniciante",
  });
  await limparDadosDeTeste(db);
});
