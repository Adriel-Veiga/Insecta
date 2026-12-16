import test from "node:test";
import assert from "node:assert/strict";

import { bytesToHex } from "@noble/hashes/utils.js";
import {
  gerarCodigoRecuperacao,
  gerarHashSenha,
  gerarTokenSessao,
  hashTokenSessao,
  senhaValida,
  verificarSenha,
} from "../src/utils/senha";
import { codigoRecuperacaoValido } from "../src/utils/validacao";

test("valida política de senha forte", () => {
  assert.equal(senhaValida("Senha@123"), true);
  assert.equal(senhaValida("Senha123"), false);
  assert.equal(senhaValida("senha@123"), false);
  assert.equal(senhaValida("SENHA@123"), false);
  assert.equal(senhaValida("Senha@abc"), false);
  assert.equal(senhaValida("Ab@1234"), false);
});

test("gera tokens de sessão com hash correspondente", async () => {
  const { token, tokenHash } = await gerarTokenSessao();
  assert.match(token, /^[0-9a-f]{64}$/);
  assert.equal(tokenHash, hashTokenSessao(token));
  assert.match(tokenHash, /^[0-9a-f]{64}$/);
  assert.notEqual(tokenHash, token);
});

test("gera código de recuperação formatado e válido", async () => {
  const codigo = await gerarCodigoRecuperacao();
  assert.match(codigo, /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  assert.equal(codigoRecuperacaoValido(codigo), true);
});

test("gera hash com salt aleatório e verifica a senha", async () => {
  const hash = await gerarHashSenha("Senha@123");
  const outroHash = await gerarHashSenha("Senha@123");
  assert.notEqual(hash, outroHash);
  assert.equal((await verificarSenha("Senha@123", hash)).valida, true);
  assert.equal((await verificarSenha("Senha@123", outroHash)).valida, true);
  assert.equal((await verificarSenha("Errada@123", hash)).valida, false);
});

test("bytes aleatórios do token têm a quantidade esperada", async () => {
  const { token } = await gerarTokenSessao();
  assert.equal(token.length / 2, 32);
  assert.equal(bytesToHex(new Uint8Array(0)), "");
});
