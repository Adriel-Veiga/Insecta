import type { NivelUsuario } from "./validacao";

export const TOTAL_ATIVIDADES = 7;

export type ProgressoAtividades = Record<number, number>;

export type ResultadoPromocaoNivel =
  | "incompleto"
  | "intermediario"
  | "avancado"
  | "nivel_maximo";

export type PlanoConclusaoAtividade = {
  progressoAtualizado: ProgressoAtividades;
  resultado: ResultadoPromocaoNivel;
  proximoNivel: NivelUsuario | null;
  reiniciarProgresso: boolean;
};

export function validarIdAtividade(valor: unknown): number {
  const id =
    typeof valor === "number"
      ? valor
      : typeof valor === "string" && valor.trim() !== ""
        ? Number(valor)
        : NaN;
  if (!Number.isInteger(id) || id < 1 || id > TOTAL_ATIVIDADES) {
    throw new Error("Atividade inválida.");
  }
  return id;
}

export function parsearProgresso(valor: string | null): ProgressoAtividades {
  if (!valor) return {};

  try {
    const dados: unknown = JSON.parse(valor);
    if (!dados || typeof dados !== "object" || Array.isArray(dados)) return {};

    return Object.fromEntries(
      Object.entries(dados).flatMap(([id, progresso]) => {
        if (!/^[1-7]$/.test(id)) return [];
        if (
          typeof progresso !== "number" ||
          !Number.isFinite(progresso) ||
          progresso < 0 ||
          progresso > 100
        ) {
          return [];
        }
        return [[Number(id), progresso]];
      }),
    );
  } catch {
    return {};
  }
}

export function atividadeDesbloqueada(
  id: number,
  progresso: ProgressoAtividades,
): boolean {
  if (!Number.isInteger(id) || id < 1 || id > TOTAL_ATIVIDADES) return false;
  return id === 1 || progresso[id - 1] === 100;
}

export function calcularProgressoGeral(progresso: ProgressoAtividades): number {
  const soma = Object.values(progresso).reduce(
    (total, valor) => total + valor,
    0,
  );
  const percentual = soma / (TOTAL_ATIVIDADES * 100);
  return Math.max(0, Math.min(1, percentual));
}

export function aplicarProgressoAtividade(
  atual: ProgressoAtividades,
  id: unknown,
  progresso: unknown,
): ProgressoAtividades {
  const atividadeId = validarIdAtividade(id);
  if (
    typeof progresso !== "number" ||
    !Number.isFinite(progresso)
  ) {
    throw new Error("Progresso inválido.");
  }
  if (!atividadeDesbloqueada(atividadeId, atual)) {
    throw new Error("Atividade bloqueada.");
  }
  // Progresso parcial nunca conclui a atividade: 100 só é atribuído por concluirAtividade.
  const progressoParcial = Math.max(0, Math.min(99, progresso));
  return {
    ...atual,
    [atividadeId]: Math.max(atual[atividadeId] ?? 0, progressoParcial),
  };
}

export function planejarConclusaoAtividade(
  progresso: ProgressoAtividades,
  id: unknown,
  nivelAtual: string | null,
): PlanoConclusaoAtividade {
  const atividadeId = validarIdAtividade(id);
  if (!atividadeDesbloqueada(atividadeId, progresso)) {
    throw new Error("Atividade bloqueada.");
  }

  const progressoAtualizado = { ...progresso, [atividadeId]: 100 };
  const concluiuTodas = Array.from(
    { length: TOTAL_ATIVIDADES },
    (_, indice) => indice + 1,
  ).every((atividade) => progressoAtualizado[atividade] === 100);

  if (!concluiuTodas) {
    return {
      progressoAtualizado,
      resultado: "incompleto",
      proximoNivel: null,
      reiniciarProgresso: false,
    };
  }

  if (nivelAtual === "iniciante") {
    return {
      progressoAtualizado,
      resultado: "intermediario",
      proximoNivel: "intermediario",
      reiniciarProgresso: true,
    };
  }

  if (nivelAtual === "intermediario") {
    return {
      progressoAtualizado,
      resultado: "avancado",
      proximoNivel: "avancado",
      reiniciarProgresso: true,
    };
  }

  if (nivelAtual === "avancado") {
    return {
      progressoAtualizado,
      resultado: "nivel_maximo",
      proximoNivel: "avancado",
      reiniciarProgresso: false,
    };
  }

  throw new Error("Não foi possível identificar o nível atual.");
}
