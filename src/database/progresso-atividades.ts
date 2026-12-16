import { getUsuarioLogadoId } from "@/database/db";
import {
  aplicarProgressoAtividade,
  parsearProgresso,
  planejarConclusaoAtividade,
  type ProgressoAtividades,
  type ResultadoPromocaoNivel,
} from "@/utils/progresso-regras";
import { isNivelUsuario, type NivelUsuario } from "@/utils/validacao";
import type { SQLiteDatabase } from "expo-sqlite";

export {
  atividadeDesbloqueada,
  calcularProgressoGeral,
  TOTAL_ATIVIDADES,
  validarIdAtividade,
  type ProgressoAtividades,
  type ResultadoPromocaoNivel,
} from "@/utils/progresso-regras";

async function carregarResumoUsuario(
  db: SQLiteDatabase,
  usuarioId: number,
): Promise<{ progresso: ProgressoAtividades; nivel: NivelUsuario | null }> {
  const usuario = await db.getFirstAsync<{
    progresso_atividades: string;
    nivel: string | null;
  }>("SELECT progresso_atividades, nivel FROM usuarios WHERE id = ?", [
    usuarioId,
  ]);
  return {
    progresso: parsearProgresso(usuario?.progresso_atividades ?? null),
    nivel: isNivelUsuario(usuario?.nivel) ? usuario.nivel : null,
  };
}

export async function carregarResumoProgresso(db: SQLiteDatabase): Promise<{
  progresso: ProgressoAtividades;
  nivel: NivelUsuario | null;
}> {
  const usuarioId = await getUsuarioLogadoId(db);
  if (!usuarioId) return { progresso: {}, nivel: null };
  return carregarResumoUsuario(db, usuarioId);
}

export async function carregarProgressoAtividades(
  db: SQLiteDatabase,
): Promise<ProgressoAtividades> {
  const resumo = await carregarResumoProgresso(db);
  return resumo.progresso;
}

export async function salvarProgressoAtividade(
  db: SQLiteDatabase,
  id: number,
  progresso: number,
): Promise<ProgressoAtividades> {
  const usuarioId = await getUsuarioLogadoId(db);
  if (!usuarioId) throw new Error("Nenhum usuário está conectado.");

  let progressoAtualizado: ProgressoAtividades = {};
  await db.withExclusiveTransactionAsync(async (txn) => {
    const usuario = await txn.getFirstAsync<{ progresso_atividades: string }>(
      "SELECT progresso_atividades FROM usuarios WHERE id = ?",
      [usuarioId],
    );
    if (!usuario) throw new Error("Usuário não encontrado.");

    const atualizado = aplicarProgressoAtividade(
      parsearProgresso(usuario.progresso_atividades),
      id,
      progresso,
    );
    const resultado = await txn.runAsync(
      "UPDATE usuarios SET progresso_atividades = ? WHERE id = ?",
      [JSON.stringify(atualizado), usuarioId],
    );
    if (resultado.changes === 0) throw new Error("Usuário não encontrado.");
    progressoAtualizado = atualizado;
  });
  return progressoAtualizado;
}

export async function concluirAtividade(
  db: SQLiteDatabase,
  id: number,
): Promise<ResultadoPromocaoNivel> {
  const usuarioId = await getUsuarioLogadoId(db);
  if (!usuarioId) throw new Error("Nenhum usuário está conectado.");

  let resultadoPromocao: ResultadoPromocaoNivel = "incompleto";
  await db.withExclusiveTransactionAsync(async (txn) => {
    const usuario = await txn.getFirstAsync<{
      nivel: string | null;
      progresso_atividades: string;
    }>("SELECT nivel, progresso_atividades FROM usuarios WHERE id = ?", [
      usuarioId,
    ]);
    if (!usuario) throw new Error("Usuário não encontrado.");

    const plano = planejarConclusaoAtividade(
      parsearProgresso(usuario.progresso_atividades),
      id,
      usuario.nivel,
    );
    const progressoSalvo = plano.reiniciarProgresso
      ? {}
      : plano.progressoAtualizado;
    const nivelSalvo = plano.proximoNivel ?? usuario.nivel;
    const resultado = await txn.runAsync(
      "UPDATE usuarios SET nivel = ?, progresso_atividades = ? WHERE id = ?",
      [nivelSalvo, JSON.stringify(progressoSalvo), usuarioId],
    );
    if (resultado.changes === 0) throw new Error("Usuário não encontrado.");
    resultadoPromocao = plano.resultado;
  });
  return resultadoPromocao;
}
