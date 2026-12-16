// BANCO DE DADOS SQLITE
import AsyncStorage from "@react-native-async-storage/async-storage";
import { File, Paths } from "expo-file-system";
import { deleteAsync, getInfoAsync, readDirectoryAsync } from "expo-file-system/legacy";
import type { SQLiteDatabase } from "expo-sqlite";
import { Platform } from "react-native";

import {
  parsearProgresso,
  type ProgressoAtividades,
} from "@/utils/progresso-regras";
import {
  gerarHashSenha,
  gerarTokenSessao,
  hashTokenSessao,
  verificarSenha,
} from "@/utils/senha";
import {
  apelidoValido,
  codigoRecuperacaoValido,
  emailValido,
  isNivelUsuario,
  normalizarApelido,
  normalizarCodigoRecuperacao,
  normalizarEmail,
  type NivelUsuario,
} from "@/utils/validacao";

let seletorSistemaAberto = false;

const SESSAO_STORAGE_KEY = "sessaoToken";
const DURACAO_SESSAO_MS = 30 * 24 * 60 * 60 * 1000;
const DURACAO_REDEFINICAO_MS = 10 * 60 * 1000;
const MAX_FOTO_DATA_URI_CHARS = 2 * 1024 * 1024;
const MAX_FOTO_BYTES = 5 * 1024 * 1024;
const PADRAO_ARQUIVO_FOTO = /^perfil-\d+-\d+\.(jpg|png|webp)$/;

let tokenSessaoEmCache: string | null | undefined;
let sessaoEmCache:
  | { token: string; usuarioId: number; expiraEm: number }
  | undefined;

function limparCacheSessao() {
  tokenSessaoEmCache = undefined;
  sessaoEmCache = undefined;
}

function prefixoDocumento(): string {
  return Paths.document.uri.endsWith("/")
    ? Paths.document.uri
    : `${Paths.document.uri}/`;
}

// cria as tabelas e aplica as migrações necessárias
export async function iniciarBanco(db: SQLiteDatabase) {
  await db.execAsync("PRAGMA foreign_keys = ON;");
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS usuarios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT,
      email TEXT UNIQUE NOT NULL,
      senha TEXT NOT NULL,
      apelido TEXT,
      nivel TEXT,
      progresso_atividades TEXT NOT NULL DEFAULT '{}',
      foto_perfil_uri TEXT,
      codigo_recuperacao TEXT
    );
  `);

  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS amizades (
      usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      amigo_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'aceito')),
      PRIMARY KEY (usuario_id, amigo_id),
      CHECK (usuario_id <> amigo_id)
    );
  `);

  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS sessoes (
      token_hash TEXT PRIMARY KEY,
      usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      expira_em INTEGER NOT NULL
    );
  `);

  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS redefinicoes_senha (
      token_hash TEXT PRIMARY KEY,
      usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      expira_em INTEGER NOT NULL
    );
  `);

  const colunasUsuarios = await db.getAllAsync<{ name: string }>(
    "PRAGMA table_info(usuarios)",
  );
  if (!colunasUsuarios.some((coluna) => coluna.name === "progresso_atividades")) {
    await db.execAsync(
      "ALTER TABLE usuarios ADD COLUMN progresso_atividades TEXT NOT NULL DEFAULT '{}';",
    );
  }
  if (!colunasUsuarios.some((coluna) => coluna.name === "foto_perfil_uri")) {
    await db.execAsync("ALTER TABLE usuarios ADD COLUMN foto_perfil_uri TEXT;");
  }
  if (!colunasUsuarios.some((coluna) => coluna.name === "codigo_recuperacao")) {
    await db.execAsync(
      "ALTER TABLE usuarios ADD COLUMN codigo_recuperacao TEXT;",
    );
  }
  const possuiNivel = colunasUsuarios.some((coluna) => coluna.name === "nivel");
  const possuiNivelAntigo = colunasUsuarios.some(
    (coluna) => coluna.name === "nível",
  );
  if (!possuiNivel) {
    await db.execAsync("ALTER TABLE usuarios ADD COLUMN nivel TEXT;");
    if (possuiNivelAntigo) {
      await db.execAsync(
        'UPDATE usuarios SET nivel = "nível" WHERE nivel IS NULL;',
      );
    }
  }

  const colunasAmizades = await db.getAllAsync<{ name: string }>(
    "PRAGMA table_info(amizades)",
  );
  if (!colunasAmizades.some((coluna) => coluna.name === "status")) {
    await db.execAsync(
      "ALTER TABLE amizades ADD COLUMN status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'aceito'));",
    );
    await db.execAsync("UPDATE amizades SET status = 'aceito';");
  }

  const agora = Date.now();
  await db.runAsync("DELETE FROM sessoes WHERE expira_em <= ?", [agora]);
  await db.runAsync("DELETE FROM redefinicoes_senha WHERE expira_em <= ?", [
    agora,
  ]);
}

export function definirSeletorSistemaAberto(aberto: boolean) {
  seletorSistemaAberto = aberto;
}

export function sistemaSeletorAberto() {
  return seletorSistemaAberto;
}

export async function limparDadosDeTeste(db: SQLiteDatabase) {
  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync("DELETE FROM redefinicoes_senha");
    await txn.runAsync("DELETE FROM sessoes");
    await txn.runAsync("DELETE FROM amizades");
    await txn.runAsync("DELETE FROM usuarios");
  });
  await AsyncStorage.multiRemove([
    SESSAO_STORAGE_KEY,
    "usuarioId",
    "apelido",
  ]);
  limparCacheSessao();

  if (Platform.OS !== "web") {
    const nomes = await readDirectoryAsync(Paths.document.uri);
    const fotos = nomes.filter((nome) => PADRAO_ARQUIVO_FOTO.test(nome));
    await Promise.all(
      fotos.map((nome) =>
        deleteAsync(new File(Paths.document, nome).uri, {
          idempotent: true,
        }),
      ),
    );
  }
}

async function lerTokenSessao(): Promise<string | null> {
  if (tokenSessaoEmCache !== undefined) return tokenSessaoEmCache;
  tokenSessaoEmCache = await AsyncStorage.getItem(SESSAO_STORAGE_KEY);
  return tokenSessaoEmCache;
}

// pega o id do usuário logado atualmente (ou null, se ninguém estiver logado)
export async function getUsuarioLogadoId(
  db: SQLiteDatabase,
): Promise<number | null> {
  const token = await lerTokenSessao();
  if (!token) return null;

  if (sessaoEmCache?.token === token) {
    if (sessaoEmCache.expiraEm > Date.now()) return sessaoEmCache.usuarioId;
    await AsyncStorage.removeItem(SESSAO_STORAGE_KEY);
    limparCacheSessao();
    tokenSessaoEmCache = null;
    return null;
  }

  const sessao = await db.getFirstAsync<{
    usuario_id: number;
    expira_em: number;
  }>(
    "SELECT usuario_id, expira_em FROM sessoes WHERE token_hash = ? AND expira_em > ?",
    [hashTokenSessao(token), Date.now()],
  );
  if (!sessao) {
    await AsyncStorage.removeItem(SESSAO_STORAGE_KEY);
    tokenSessaoEmCache = null;
    sessaoEmCache = undefined;
    return null;
  }

  sessaoEmCache = {
    token,
    usuarioId: sessao.usuario_id,
    expiraEm: sessao.expira_em,
  };
  return sessao.usuario_id;
}

async function criarSessao(db: SQLiteDatabase, usuarioId: number) {
  const { token, tokenHash } = await gerarTokenSessao();
  const expiraEm = Date.now() + DURACAO_SESSAO_MS;
  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync("DELETE FROM sessoes WHERE expira_em <= ?", [Date.now()]);
    await txn.runAsync("DELETE FROM sessoes WHERE usuario_id = ?", [usuarioId]);
    await txn.runAsync(
      "INSERT INTO sessoes (token_hash, usuario_id, expira_em) VALUES (?, ?, ?)",
      [tokenHash, usuarioId, expiraEm],
    );
  });
  await AsyncStorage.setItem(SESSAO_STORAGE_KEY, token);
  await AsyncStorage.multiRemove(["usuarioId", "apelido"]);
  tokenSessaoEmCache = token;
  sessaoEmCache = { token, usuarioId, expiraEm };
}

export async function criarUsuario(
  db: SQLiteDatabase,
  dados: {
    nome: string;
    email: string;
    senhaHash: string;
    codigoRecuperacaoHash: string;
  },
): Promise<number> {
  const nomeNormalizado = dados.nome.trim();
  if (!nomeNormalizado) {
    throw new Error("Informe seu nome.");
  }
  const emailNormalizado = normalizarEmail(dados.email);
  if (!emailValido(emailNormalizado)) {
    throw new Error("Use um email válido.");
  }

  const existente = await db.getFirstAsync<{ id: number }>(
    "SELECT id FROM usuarios WHERE email = ? COLLATE NOCASE",
    [emailNormalizado],
  );
  if (existente) {
    throw new Error("Esse email já está cadastrado. Tente entrar.");
  }

  try {
    const resultado = await db.runAsync(
      "INSERT INTO usuarios (nome, email, senha, codigo_recuperacao) VALUES (?, ?, ?, ?)",
      [
        nomeNormalizado,
        emailNormalizado,
        dados.senhaHash,
        dados.codigoRecuperacaoHash,
      ],
    );
    return resultado.lastInsertRowId;
  } catch (erro) {
    if (
      erro instanceof Error &&
      /UNIQUE constraint failed: usuarios\.email/i.test(erro.message)
    ) {
      throw new Error("Esse email já está cadastrado. Tente entrar.");
    }
    throw erro;
  }
}

export async function autenticarUsuario(
  db: SQLiteDatabase,
  emailInformado: string,
  senha: string,
): Promise<{ id: number; apelido: string | null } | null> {
  const emailNormalizado = normalizarEmail(emailInformado);
  if (!emailValido(emailNormalizado) || !senha) return null;

  const usuario = await db.getFirstAsync<{
    id: number;
    apelido: string | null;
    senha: string;
  }>(
    "SELECT id, apelido, senha FROM usuarios WHERE email = ? COLLATE NOCASE",
    [emailNormalizado],
  );
  if (!usuario) return null;

  const verificacao = await verificarSenha(senha, usuario.senha);
  if (!verificacao.valida) return null;

  if (verificacao.precisaAtualizar) {
    const novoHash = await gerarHashSenha(senha);
    await db.runAsync("UPDATE usuarios SET senha = ? WHERE id = ?", [
      novoHash,
      usuario.id,
    ]);
  }

  await criarSessao(db, usuario.id);
  return { id: usuario.id, apelido: usuario.apelido };
}

export async function iniciarRedefinicaoSenha(
  db: SQLiteDatabase,
  emailInformado: string,
  codigoInformado: string,
): Promise<string | null> {
  const emailNormalizado = normalizarEmail(emailInformado);
  const codigoNormalizado = normalizarCodigoRecuperacao(codigoInformado);
  if (
    !emailValido(emailNormalizado) ||
    !codigoRecuperacaoValido(codigoNormalizado)
  ) {
    return null;
  }

  const usuario = await db.getFirstAsync<{
    id: number;
    codigo_recuperacao: string | null;
  }>(
    "SELECT id, codigo_recuperacao FROM usuarios WHERE email = ? COLLATE NOCASE",
    [emailNormalizado],
  );
  if (!usuario?.codigo_recuperacao) return null;

  const verificacao = await verificarSenha(
    codigoNormalizado,
    usuario.codigo_recuperacao,
  );
  if (!verificacao.valida) return null;

  if (verificacao.precisaAtualizar) {
    const novoHash = await gerarHashSenha(codigoNormalizado);
    await db.runAsync(
      "UPDATE usuarios SET codigo_recuperacao = ? WHERE id = ?",
      [novoHash, usuario.id],
    );
  }

  const { token, tokenHash } = await gerarTokenSessao();
  const expiraEm = Date.now() + DURACAO_REDEFINICAO_MS;
  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync("DELETE FROM redefinicoes_senha WHERE expira_em <= ?", [
      Date.now(),
    ]);
    await txn.runAsync(
      "DELETE FROM redefinicoes_senha WHERE usuario_id = ?",
      [usuario.id],
    );
    await txn.runAsync(
      "INSERT INTO redefinicoes_senha (token_hash, usuario_id, expira_em) VALUES (?, ?, ?)",
      [tokenHash, usuario.id, expiraEm],
    );
  });
  return token;
}

export async function redefinirSenhaComToken(
  db: SQLiteDatabase,
  token: string,
  novaSenhaHash: string,
): Promise<boolean> {
  if (!token) return false;
  const tokenHash = hashTokenSessao(token);
  let sucesso = false;

  await db.withExclusiveTransactionAsync(async (txn) => {
    const registro = await txn.getFirstAsync<{ usuario_id: number }>(
      "SELECT usuario_id FROM redefinicoes_senha WHERE token_hash = ? AND expira_em > ?",
      [tokenHash, Date.now()],
    );
    if (!registro) return;

    const resultado = await txn.runAsync(
      "UPDATE usuarios SET senha = ? WHERE id = ?",
      [novaSenhaHash, registro.usuario_id],
    );
    if (resultado.changes === 0) throw new Error("Usuário não encontrado.");

    await txn.runAsync("DELETE FROM redefinicoes_senha WHERE usuario_id = ?", [
      registro.usuario_id,
    ]);
    await txn.runAsync("DELETE FROM sessoes WHERE usuario_id = ?", [
      registro.usuario_id,
    ]);
    sucesso = true;
  });

  if (sucesso) {
    await AsyncStorage.removeItem(SESSAO_STORAGE_KEY);
    limparCacheSessao();
  }
  return sucesso;
}

export type AmigoRanking = {
  id: number;
  apelido: string;
  atividadesConcluidas: number;
  usuarioAtual: boolean;
};

export type SolicitacaoAmizade = {
  id: number;
  apelido: string;
};

export async function enviarSolicitacaoAmizade(
  db: SQLiteDatabase,
  apelidoInformado: string,
) {
  const usuarioId = await getUsuarioLogadoId(db);
  if (!usuarioId) throw new Error("Entre na sua conta para adicionar amigos.");

  const apelido = normalizarApelido(apelidoInformado);
  if (!apelidoValido(apelido)) {
    throw new Error("Informe um apelido válido, com até 40 caracteres.");
  }

  await db.withExclusiveTransactionAsync(async (txn) => {
    const encontrados = await txn.getAllAsync<{ id: number }>(
      "SELECT id FROM usuarios WHERE apelido = ? COLLATE NOCASE LIMIT 2",
      [apelido],
    );
    if (encontrados.length === 0) throw new Error("Nenhum usuário encontrado.");
    if (encontrados.length > 1) {
      throw new Error(
        "Esse apelido não é único. Peça outro apelido à pessoa.",
      );
    }

    const amigoId = encontrados[0].id;
    if (amigoId === usuarioId) {
      throw new Error("Você não pode se adicionar.");
    }

    const existente = await txn.getFirstAsync<{ status: string }>(
      "SELECT status FROM amizades WHERE usuario_id = ? AND amigo_id = ?",
      [usuarioId, amigoId],
    );
    if (existente?.status === "aceito") {
      throw new Error("Essa pessoa já está na sua lista de amigos.");
    }
    if (existente?.status === "pendente") {
      throw new Error("Você já enviou uma solicitação para essa pessoa.");
    }

    const reciproca = await txn.getFirstAsync<{ status: string }>(
      "SELECT status FROM amizades WHERE usuario_id = ? AND amigo_id = ?",
      [amigoId, usuarioId],
    );
    if (reciproca?.status === "aceito") {
      throw new Error("Essa pessoa já está na sua lista de amigos.");
    }
    if (reciproca?.status === "pendente") {
      throw new Error(
        "Essa pessoa já enviou uma solicitação para você. Aceite-a nas solicitações recebidas.",
      );
    }

    await txn.runAsync(
      "INSERT INTO amizades (usuario_id, amigo_id, status) VALUES (?, ?, 'pendente')",
      [usuarioId, amigoId],
    );
  });
}

export async function listarSolicitacoesRecebidas(
  db: SQLiteDatabase,
): Promise<SolicitacaoAmizade[]> {
  const usuarioId = await getUsuarioLogadoId(db);
  if (!usuarioId) return [];

  const solicitacoes = await db.getAllAsync<{
    id: number;
    apelido: string | null;
  }>(
    `SELECT u.id, u.apelido
     FROM amizades a
     JOIN usuarios u ON u.id = a.usuario_id
     WHERE a.amigo_id = ? AND a.status = 'pendente'
     ORDER BY lower(coalesce(u.apelido, ''))`,
    [usuarioId],
  );
  return solicitacoes.map((solicitacao) => ({
    id: solicitacao.id,
    apelido: solicitacao.apelido?.trim() || "Sem apelido",
  }));
}

export async function aceitarSolicitacaoAmizade(
  db: SQLiteDatabase,
  solicitanteId: number,
) {
  const usuarioId = await getUsuarioLogadoId(db);
  if (!usuarioId) throw new Error("Entre na sua conta para aceitar amigos.");
  if (
    !Number.isSafeInteger(solicitanteId) ||
    solicitanteId <= 0 ||
    solicitanteId === usuarioId
  ) {
    throw new Error("Solicitação inválida.");
  }

  await db.withExclusiveTransactionAsync(async (txn) => {
    const solicitacao = await txn.getFirstAsync<{ usuario_id: number }>(
      "SELECT usuario_id FROM amizades WHERE usuario_id = ? AND amigo_id = ? AND status = 'pendente'",
      [solicitanteId, usuarioId],
    );
    if (!solicitacao) throw new Error("Solicitação não encontrada.");

    await txn.runAsync(
      "UPDATE amizades SET status = 'aceito' WHERE usuario_id = ? AND amigo_id = ?",
      [solicitanteId, usuarioId],
    );
    await txn.runAsync(
      "INSERT INTO amizades (usuario_id, amigo_id, status) VALUES (?, ?, 'aceito') ON CONFLICT(usuario_id, amigo_id) DO UPDATE SET status = 'aceito'",
      [usuarioId, solicitanteId],
    );
  });
}

export async function recusarSolicitacaoAmizade(
  db: SQLiteDatabase,
  solicitanteId: number,
) {
  const usuarioId = await getUsuarioLogadoId(db);
  if (!usuarioId) throw new Error("Entre na sua conta para recusar amigos.");
  if (
    !Number.isSafeInteger(solicitanteId) ||
    solicitanteId <= 0 ||
    solicitanteId === usuarioId
  ) {
    throw new Error("Solicitação inválida.");
  }

  const resultado = await db.runAsync(
    "DELETE FROM amizades WHERE usuario_id = ? AND amigo_id = ? AND status = 'pendente'",
    [solicitanteId, usuarioId],
  );
  if (resultado.changes === 0) throw new Error("Solicitação não encontrada.");
}

export async function carregarRankingSocial(
  db: SQLiteDatabase,
): Promise<AmigoRanking[]> {
  const usuarioId = await getUsuarioLogadoId(db);
  if (!usuarioId) return [];

  const usuarios = await db.getAllAsync<{
    id: number;
    apelido: string | null;
    progresso_atividades: string;
  }>(
    `SELECT id, apelido, progresso_atividades FROM usuarios
     WHERE id = ? OR id IN (
       SELECT amigo_id FROM amizades WHERE usuario_id = ? AND status = 'aceito'
     )`,
    [usuarioId, usuarioId],
  );

  return usuarios
    .map((usuario) => {
      const progresso = parsearProgresso(usuario.progresso_atividades);
      const atividadesConcluidas = Object.values(progresso).filter(
        (valor) => valor === 100,
      ).length;

      return {
        id: usuario.id,
        apelido: usuario.apelido?.trim().slice(0, 40) || "Sem apelido",
        atividadesConcluidas,
        usuarioAtual: usuario.id === usuarioId,
      };
    })
    .sort(
      (a, b) =>
        b.atividadesConcluidas - a.atividadesConcluidas ||
        Number(b.usuarioAtual) - Number(a.usuarioAtual),
    );
}

// salva o apelido do usuário no banco, ligado ao id dele
export async function salvarApelido(
  db: SQLiteDatabase,
  usuarioId: number,
  apelido: string,
): Promise<void> {
  const apelidoNormalizado = normalizarApelido(apelido);
  if (!apelidoValido(apelidoNormalizado)) {
    throw new Error("Informe um apelido válido, com até 40 caracteres.");
  }
  if (!Number.isSafeInteger(usuarioId) || usuarioId <= 0) {
    throw new Error("Usuário não encontrado.");
  }

  await db.withExclusiveTransactionAsync(async (txn) => {
    const duplicado = await txn.getFirstAsync<{ id: number }>(
      "SELECT id FROM usuarios WHERE apelido = ? COLLATE NOCASE AND id <> ?",
      [apelidoNormalizado, usuarioId],
    );
    if (duplicado) {
      throw new Error("Esse apelido já está em uso. Escolha outro.");
    }
    const resultado = await txn.runAsync(
      "UPDATE usuarios SET apelido = ? WHERE id = ?",
      [apelidoNormalizado, usuarioId],
    );
    if (resultado.changes === 0) throw new Error("Usuário não encontrado.");
  });
}

export type PerfilUsuario = {
  id: number;
  apelido: string | null;
  fotoPerfilUri: string | null;
  nivel: NivelUsuario | null;
  progressoAtividades: ProgressoAtividades;
};

export async function carregarPerfilUsuario(
  db: SQLiteDatabase,
): Promise<PerfilUsuario | null> {
  const usuarioId = await getUsuarioLogadoId(db);
  if (!usuarioId) return null;

  const usuario = await db.getFirstAsync<{
    id: number;
    apelido: string | null;
    foto_perfil_uri: string | null;
    nivel: string | null;
    progresso_atividades: string;
  }>(
    "SELECT id, apelido, foto_perfil_uri, nivel, progresso_atividades FROM usuarios WHERE id = ?",
    [usuarioId],
  );
  if (!usuario) return null;

  return {
    id: usuario.id,
    apelido: usuario.apelido,
    fotoPerfilUri: usuario.foto_perfil_uri,
    nivel: isNivelUsuario(usuario.nivel) ? usuario.nivel : null,
    progressoAtividades: parsearProgresso(usuario.progresso_atividades),
  };
}

export async function salvarFotoPerfil(db: SQLiteDatabase, uri: string) {
  const usuarioId = await getUsuarioLogadoId(db);
  if (!usuarioId) throw new Error("Entre na sua conta para salvar a foto.");

  let uriValida = false;
  if (Platform.OS === "web") {
    uriValida =
      /^data:image\/(jpeg|png|webp);base64,/.test(uri) &&
      uri.length <= MAX_FOTO_DATA_URI_CHARS;
  } else {
    const prefixo = prefixoDocumento();
    const nomeArquivo = uri.startsWith(prefixo)
      ? uri.slice(prefixo.length)
      : "";
    if (PADRAO_ARQUIVO_FOTO.test(nomeArquivo)) {
      const info = await getInfoAsync(uri);
      uriValida =
        info.exists &&
        !info.isDirectory &&
        info.size > 0 &&
        info.size <= MAX_FOTO_BYTES;
    }
  }

  if (!uriValida) {
    throw new Error(
      Platform.OS === "web"
        ? "Imagem inválida ou maior que o limite permitido."
        : "Arquivo de foto inválido.",
    );
  }

  const resultado = await db.runAsync(
    "UPDATE usuarios SET foto_perfil_uri = ? WHERE id = ?",
    [uri, usuarioId],
  );
  if (resultado.changes === 0) throw new Error("Usuário não encontrado.");
  return resultado;
}

// salva o nível do usuário no banco, ligado ao id dele
export async function salvarNivel(
  db: SQLiteDatabase,
  usuarioId: number,
  nivel: string,
) {
  if (!Number.isSafeInteger(usuarioId) || usuarioId <= 0) {
    throw new Error("Usuário não encontrado.");
  }
  if (!isNivelUsuario(nivel)) {
    throw new Error("Nível inválido.");
  }
  const resultado = await db.runAsync(
    "UPDATE usuarios SET nivel = ? WHERE id = ?",
    [nivel, usuarioId],
  );
  if (resultado.changes === 0) throw new Error("Usuário não encontrado.");
}

export async function carregarNivelUsuario(
  db: SQLiteDatabase,
): Promise<NivelUsuario | null> {
  const usuarioId = await getUsuarioLogadoId(db);
  if (!usuarioId) return null;

  const usuario = await db.getFirstAsync<{ nivel: string | null }>(
    "SELECT nivel FROM usuarios WHERE id = ?",
    [usuarioId],
  );
  return isNivelUsuario(usuario?.nivel) ? usuario.nivel : null;
}
