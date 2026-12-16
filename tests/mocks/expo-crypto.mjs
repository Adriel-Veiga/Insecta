import { randomBytes } from "node:crypto";

export async function getRandomBytesAsync(quantidade) {
  if (!Number.isInteger(quantidade) || quantidade < 0 || quantidade > 1024) {
    throw new Error("Quantidade de bytes inválida.");
  }
  return new Uint8Array(randomBytes(quantidade));
}
