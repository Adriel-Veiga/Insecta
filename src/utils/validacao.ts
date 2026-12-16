export const NIVEIS_USUARIO = [
  "iniciante",
  "intermediario",
  "avancado",
] as const;

export type NivelUsuario = (typeof NIVEIS_USUARIO)[number];

export const EMAIL_MAX_LENGTH = 254;
export const APELIDO_MAX_LENGTH = 40;
export const CODIGO_RECUPERACAO_TAMANHO = 16;
export const CODIGO_RECUPERACAO_ALFABETO =
  "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function isNivelUsuario(value: unknown): value is NivelUsuario {
  return (
    typeof value === "string" &&
    (NIVEIS_USUARIO as readonly string[]).includes(value)
  );
}

export function normalizarEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function emailValido(email: string): boolean {
  const normalizado = normalizarEmail(email);
  return (
    normalizado.length > 0 &&
    normalizado.length <= EMAIL_MAX_LENGTH &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizado)
  );
}

export function normalizarApelido(apelido: string): string {
  return apelido.trim().normalize("NFKC");
}

export function apelidoValido(apelido: string): boolean {
  const normalizado = normalizarApelido(apelido);
  return (
    normalizado.length > 0 &&
    Array.from(normalizado).length <= APELIDO_MAX_LENGTH &&
    !/[\u0000-\u001f\u007f]/.test(normalizado)
  );
}

export function normalizarCodigoRecuperacao(codigo: string): string {
  return codigo.replace(/[\s-]/g, "").toUpperCase();
}

export function codigoRecuperacaoValido(codigo: string): boolean {
  const normalizado = normalizarCodigoRecuperacao(codigo);
  return (
    normalizado.length === CODIGO_RECUPERACAO_TAMANHO &&
    new RegExp(`^[${CODIGO_RECUPERACAO_ALFABETO}]+$`).test(normalizado)
  );
}

export function formatarCodigoRecuperacao(codigo: string): string {
  const normalizado = normalizarCodigoRecuperacao(codigo);
  return normalizado.match(/.{1,4}/g)?.join("-") ?? "";
}
