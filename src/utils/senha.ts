import { bytesToHex } from "@noble/hashes/utils.js";
import { getRandomBytesAsync } from "expo-crypto";
import {
  gerarCodigoRecuperacaoDosBytes,
  gerarHashSenhaComSalt,
  hashTexto,
  verificarSenhaArmazenada,
} from "@/utils/criptografia";

export function senhaValida(senha: string): boolean {
  return (
    senha.length >= 8 &&
    /[a-z]/.test(senha) &&
    /[A-Z]/.test(senha) &&
    /\d/.test(senha) &&
    /[^A-Za-z0-9]/.test(senha)
  );
}

export async function gerarHashSenha(senha: string): Promise<string> {
  const salt = await getRandomBytesAsync(16);
  return gerarHashSenhaComSalt(senha, bytesToHex(salt));
}

export async function verificarSenha(senha: string, hashArmazenado: string) {
  return verificarSenhaArmazenada(senha, hashArmazenado);
}

export async function gerarCodigoRecuperacao(): Promise<string> {
  const bytes = await getRandomBytesAsync(16);
  return gerarCodigoRecuperacaoDosBytes(bytes);
}

export async function gerarTokenSessao(): Promise<{
  token: string;
  tokenHash: string;
}> {
  const bytes = await getRandomBytesAsync(32);
  const token = bytesToHex(bytes);
  return { token, tokenHash: hashTexto(token) };
}

export function hashTokenSessao(token: string): string {
  return hashTexto(token);
}
