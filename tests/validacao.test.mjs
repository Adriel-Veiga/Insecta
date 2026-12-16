import test from "node:test";
import assert from "node:assert/strict";

import {
  apelidoValido,
  codigoRecuperacaoValido,
  emailValido,
  formatarCodigoRecuperacao,
  isNivelUsuario,
  normalizarApelido,
  normalizarCodigoRecuperacao,
  normalizarEmail,
} from "../src/utils/validacao";

test("normaliza e valida emails", () => {
  assert.equal(normalizarEmail("  Usuario@Exemplo.COM "), "usuario@exemplo.com");
  assert.equal(emailValido("usuario@exemplo.com"), true);
  assert.equal(emailValido("usuario@exemplo"), false);
  assert.equal(emailValido("usuario exemplo@exemplo.com"), false);
  assert.equal(emailValido(`${"a".repeat(245)}@exemplo.com`), false);
});

test("normaliza e valida apelidos com limite de caracteres", () => {
  assert.equal(normalizarApelido("  Ana  "), "Ana");
  assert.equal(apelidoValido("Ana"), true);
  assert.equal(apelidoValido(""), false);
  assert.equal(apelidoValido("   "), false);
  assert.equal(apelidoValido("a".repeat(40)), true);
  assert.equal(apelidoValido("a".repeat(41)), false);
  assert.equal(apelidoValido("Ana\u0007"), false);
});

test("normaliza, valida e formata código de recuperação", () => {
  const codigo = "abcd-efgh-jklm-npqr";
  assert.equal(normalizarCodigoRecuperacao(codigo), "ABCDEFGHJKLMNPQR");
  assert.equal(codigoRecuperacaoValido(codigo), true);
  assert.equal(codigoRecuperacaoValido("ABCD-EFGH-JKLM-NPQ"), false);
  assert.equal(codigoRecuperacaoValido("ABCD-EFGH-JKLM-NPQ1"), false);
  assert.equal(formatarCodigoRecuperacao("ABCDEFGHJKLMNPQR"), "ABCD-EFGH-JKLM-NPQR");
});

test("reconhece apenas os níveis válidos", () => {
  assert.equal(isNivelUsuario("iniciante"), true);
  assert.equal(isNivelUsuario("intermediario"), true);
  assert.equal(isNivelUsuario("avancado"), true);
  assert.equal(isNivelUsuario("mestre"), false);
  assert.equal(isNivelUsuario(null), false);
});
