import { scryptAsync } from "@noble/hashes/scrypt.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, hexToBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import {
  CODIGO_RECUPERACAO_ALFABETO,
  CODIGO_RECUPERACAO_TAMANHO,
  formatarCodigoRecuperacao,
} from "./validacao";

const SCRYPT_PREFIX = "scrypt";
const SCRYPT_N = 2 ** 15;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_DK_LEN = 32;
const SCRYPT_MAX_N = 2 ** 18;
const LEGACY_SHA256_PATTERN = /^[0-9a-f]{64}$/i;
const HEX_PATTERN = /^[0-9a-f]+$/i;

export type ResultadoVerificacaoSenha = {
  valida: boolean;
  precisaAtualizar: boolean;
};

export function compararTextoConstante(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diferenca = 0;
  for (let indice = 0; indice < a.length; indice += 1) {
    diferenca |= a.charCodeAt(indice) ^ b.charCodeAt(indice);
  }
  return diferenca === 0;
}

export function hashTexto(texto: string): string {
  return bytesToHex(sha256(utf8ToBytes(texto)));
}

export async function gerarHashSenhaComSalt(
  senha: string,
  saltHex: string,
): Promise<string> {
  if (!HEX_PATTERN.test(saltHex) || saltHex.length % 2 !== 0) {
    throw new Error("Salt inválido.");
  }
  const hash = await scryptAsync(utf8ToBytes(senha), hexToBytes(saltHex), {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
    dkLen: SCRYPT_DK_LEN,
    asyncTick: 10,
  });
  return `${SCRYPT_PREFIX}$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${saltHex}$${bytesToHex(hash)}`;
}

export async function verificarSenhaArmazenada(
  senha: string,
  hashArmazenado: string,
): Promise<ResultadoVerificacaoSenha> {
  if (hashArmazenado.startsWith(`${SCRYPT_PREFIX}$`)) {
    const partes = hashArmazenado.split("$");
    if (partes.length !== 6) {
      return { valida: false, precisaAtualizar: false };
    }

    const [, nTexto, rTexto, pTexto, saltHex, hashEsperado] = partes;
    const n = Number(nTexto);
    const r = Number(rTexto);
    const p = Number(pTexto);
    if (
      !Number.isInteger(n) ||
      n < 2 ** 10 ||
      n > SCRYPT_MAX_N ||
      (n & (n - 1)) !== 0 ||
      !Number.isInteger(r) ||
      r < 1 ||
      r > 32 ||
      !Number.isInteger(p) ||
      p < 1 ||
      p > 16 ||
      !/^[0-9a-f]{32}$/i.test(saltHex) ||
      !/^[0-9a-f]{64}$/i.test(hashEsperado)
    ) {
      return { valida: false, precisaAtualizar: false };
    }

    try {
      const derivado = await scryptAsync(
        utf8ToBytes(senha),
        hexToBytes(saltHex),
        {
          N: n,
          r,
          p,
          dkLen: SCRYPT_DK_LEN,
          asyncTick: 10,
        },
      );
      return {
        valida: compararTextoConstante(
          bytesToHex(derivado),
          hashEsperado.toLowerCase(),
        ),
        precisaAtualizar: false,
      };
    } catch {
      return { valida: false, precisaAtualizar: false };
    }
  }

  if (LEGACY_SHA256_PATTERN.test(hashArmazenado)) {
    const valida = compararTextoConstante(
      hashTexto(senha),
      hashArmazenado.toLowerCase(),
    );
    return { valida, precisaAtualizar: valida };
  }

  return { valida: false, precisaAtualizar: false };
}

export function gerarCodigoRecuperacaoDosBytes(bytes: Uint8Array): string {
  if (bytes.length < CODIGO_RECUPERACAO_TAMANHO) {
    throw new Error("Bytes insuficientes para gerar o código de recuperação.");
  }
  let codigo = "";
  for (let indice = 0; indice < CODIGO_RECUPERACAO_TAMANHO; indice += 1) {
    codigo += CODIGO_RECUPERACAO_ALFABETO[bytes[indice] & 31];
  }
  return formatarCodigoRecuperacao(codigo);
}
