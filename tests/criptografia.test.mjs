import test from "node:test";
import assert from "node:assert/strict";

import {
  compararTextoConstante,
  gerarCodigoRecuperacaoDosBytes,
  gerarHashSenhaComSalt,
  hashTexto,
  verificarSenhaArmazenada,
} from "../src/utils/criptografia";

const SALT = "00".repeat(16);

test("compara textos em tempo constante sem aceitar tamanhos diferentes", () => {
  assert.equal(compararTextoConstante("segredo", "segredo"), true);
  assert.equal(compararTextoConstante("segredo", "segred0"), false);
  assert.equal(compararTextoConstante("segredo", "segred"), false);
});

test("hash SHA-256 e compatível com a migração legada", async () => {
  assert.equal(
    hashTexto("abc"),
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
  );

  const legado = hashTexto("SenhaAntiga");
  assert.deepEqual(await verificarSenhaArmazenada("SenhaAntiga", legado), {
    valida: true,
    precisaAtualizar: true,
  });
  assert.deepEqual(
    await verificarSenhaArmazenada("SenhaAntiga", legado.toUpperCase()),
    { valida: true, precisaAtualizar: true },
  );
  assert.deepEqual(await verificarSenhaArmazenada("senhaantiga", legado), {
    valida: false,
    precisaAtualizar: false,
  });
});

test("gera hash scrypt com salt e verifica senha correta e incorreta", async () => {
  const hash = await gerarHashSenhaComSalt("Senha@123", SALT);
  assert.match(hash, /^scrypt\$32768\$8\$1\$0{32}\$[0-9a-f]{64}$/);

  assert.deepEqual(await verificarSenhaArmazenada("Senha@123", hash), {
    valida: true,
    precisaAtualizar: false,
  });
  assert.deepEqual(await verificarSenhaArmazenada("Outra@123", hash), {
    valida: false,
    precisaAtualizar: false,
  });
});

test("rejeita hashes malformados ou parâmetros inseguros", async () => {
  const invalidos = [
    "",
    "hash-qualquer",
    "scrypt$32768$8$1$00",
    "scrypt$32768$8$1$00".concat("00".repeat(12)),
    `scrypt$1$8$1$${"00".repeat(16)}$${"00".repeat(32)}`,
    `scrypt$32768$8$1$${"00".repeat(15)}$${"00".repeat(32)}`,
    `scrypt$32768$0$1$${"00".repeat(16)}$${"00".repeat(32)}`,
  ];

  for (const hash of invalidos) {
    assert.deepEqual(await verificarSenhaArmazenada("Senha@123", hash), {
      valida: false,
      precisaAtualizar: false,
    });
  }
});

test("gera código de recuperação a partir de bytes aleatórios", () => {
  const bytes = new Uint8Array(16);
  for (let indice = 0; indice < bytes.length; indice += 1) {
    bytes[indice] = indice;
  }
  assert.equal(
    gerarCodigoRecuperacaoDosBytes(bytes),
    "ABCD-EFGH-JKLM-NPQR",
  );

  assert.throws(
    () => gerarCodigoRecuperacaoDosBytes(new Uint8Array(15)),
    /Bytes insuficientes/,
  );
});
