import test from "node:test";
import assert from "node:assert/strict";

import { DatabaseSync } from "node:sqlite";
import {
  aceitarSolicitacaoAmizade,
  autenticarUsuario,
  carregarNivelUsuario,
  carregarPerfilUsuario,
  carregarRankingSocial,
  criarUsuario,
  enviarSolicitacaoAmizade,
  getUsuarioLogadoId,
  iniciarBanco,
  iniciarRedefinicaoSenha,
  limparDadosDeTeste,
  listarSolicitacoesRecebidas,
  recusarSolicitacaoAmizade,
  redefinirSenhaComToken,
  salvarApelido,
  salvarFotoPerfil,
  salvarNivel,
} from "../src/database/db";
import { hashTexto, verificarSenhaArmazenada } from "../src/utils/criptografia";
import {
  gerarCodigoRecuperacao,
  gerarHashSenha,
  hashTokenSessao,
} from "../src/utils/senha";
import { normalizarCodigoRecuperacao } from "../src/utils/validacao";
import AsyncStorage, {
  __getAsyncStorage,
  __resetAsyncStorage,
} from "./mocks/async-storage.mjs";
import { Platform } from "./mocks/react-native.mjs";
import {
  __definirArquivo,
  __limparArquivos,
  getInfoAsync,
} from "./mocks/expo-file-system-legacy.mjs";
import { criarBancoEmMemoria } from "./support/sqlite-adapter.mjs";

const SENHA = "Senha@123";
let hashSenha;
let codigoRecuperacao;
let hashCodigo;

test.before(async () => {
  hashSenha = await gerarHashSenha(SENHA);
  codigoRecuperacao = await gerarCodigoRecuperacao();
  hashCodigo = await gerarHashSenha(
    normalizarCodigoRecuperacao(codigoRecuperacao),
  );
});

async function prepararBanco() {
  const db = criarBancoEmMemoria();
  await iniciarBanco(db);
  await limparDadosDeTeste(db);
  return db;
}

async function criarConta(db, email, apelido = null) {
  const id = await criarUsuario(db, {
    nome: "Pessoa Teste",
    email,
    senhaHash: hashSenha,
    codigoRecuperacaoHash: hashCodigo,
  });
  if (apelido) await salvarApelido(db, id, apelido);
  return id;
}

async function entrarComo(db, email) {
  const usuario = await autenticarUsuario(db, email, SENHA);
  assert.ok(usuario);
  return usuario.id;
}

test.afterEach(async () => {
  Platform.OS = "web";
  __resetAsyncStorage();
  __limparArquivos();
});

test("inicia banco novo com as tabelas esperadas", async () => {
  const db = await prepararBanco();
  const tabelas = await db.getAllAsync(
    "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
  );
  assert.deepEqual(
    tabelas
      .map((tabela) => tabela.name)
      .filter((nome) => nome !== "sqlite_sequence"),
    ["amizades", "redefinicoes_senha", "sessoes", "usuarios"],
  );
  assert.equal(await getUsuarioLogadoId(db), null);
  await limparDadosDeTeste(db);
});

test("migra banco legado preservando nível e amizades existentes", async () => {
  const sqlite = new DatabaseSync(":memory:");
  const adapter = {
    execAsync: async (sql) => sqlite.exec(sql),
    runAsync: async (sql, parametros = []) => {
      const resultado = sqlite.prepare(sql).run(...parametros);
      return {
        changes: Number(resultado.changes),
        lastInsertRowId: Number(resultado.lastInsertRowid),
      };
    },
    getFirstAsync: async (sql, parametros = []) => {
      const linha = sqlite.prepare(sql).get(...parametros);
      return linha ? { ...linha } : null;
    },
    getAllAsync: async (sql, parametros = []) =>
      sqlite
        .prepare(sql)
        .all(...parametros)
        .map((linha) => ({ ...linha })),
    withExclusiveTransactionAsync: async (callback) => {
      sqlite.exec("BEGIN EXCLUSIVE");
      try {
        await callback(adapter);
        sqlite.exec("COMMIT");
      } catch (erro) {
        sqlite.exec("ROLLBACK");
        throw erro;
      }
    },
  };

  try {
    sqlite.exec(`
      CREATE TABLE usuarios (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nome TEXT,
        email TEXT UNIQUE NOT NULL,
        senha TEXT NOT NULL,
        apelido TEXT,
        "nível" TEXT,
        progresso_atividades TEXT NOT NULL DEFAULT '{}'
      );
      CREATE TABLE amizades (
        usuario_id INTEGER NOT NULL,
        amigo_id INTEGER NOT NULL,
        PRIMARY KEY (usuario_id, amigo_id)
      );
      INSERT INTO usuarios (id, nome, email, senha, apelido, "nível")
      VALUES (1, 'Ana', 'ana@exemplo.com', 'hash', 'Ana', 'intermediario');
      INSERT INTO usuarios (id, nome, email, senha, apelido, "nível")
      VALUES (2, 'Bia', 'bia@exemplo.com', 'hash', 'Bia', 'iniciante');
      INSERT INTO amizades (usuario_id, amigo_id) VALUES (1, 2), (2, 1);
    `);

    await iniciarBanco(adapter);
    assert.deepEqual(
      await adapter.getFirstAsync(
        "SELECT nivel, progresso_atividades, foto_perfil_uri, codigo_recuperacao FROM usuarios WHERE id = 1",
      ),
      {
        nivel: "intermediario",
        progresso_atividades: "{}",
        foto_perfil_uri: null,
        codigo_recuperacao: null,
      },
    );
    assert.deepEqual(
      await adapter.getAllAsync(
        "SELECT usuario_id, amigo_id, status FROM amizades ORDER BY usuario_id",
      ),
      [
        { usuario_id: 1, amigo_id: 2, status: "aceito" },
        { usuario_id: 2, amigo_id: 1, status: "aceito" },
      ],
    );
  } finally {
    sqlite.close();
  }
});

test("cria usuário com validação e impede email duplicado", async () => {
  const db = await prepararBanco();
  await assert.rejects(
    criarUsuario(db, {
      nome: "   ",
      email: "valido@exemplo.com",
      senhaHash: hashSenha,
      codigoRecuperacaoHash: hashCodigo,
    }),
    /Informe seu nome/,
  );
  await assert.rejects(
    criarUsuario(db, {
      nome: "Ana",
      email: "email-invalido",
      senhaHash: hashSenha,
      codigoRecuperacaoHash: hashCodigo,
    }),
    /Use um email válido/,
  );

  const id = await criarConta(db, "  Ana@Exemplo.COM ");
  assert.ok(Number.isInteger(id) && id > 0);
  await assert.rejects(criarConta(db, "ana@exemplo.com"), /já está cadastrado/);
  await limparDadosDeTeste(db);
});

test("autentica com scrypt, migra hash SHA-256 legado e gerencia sessão", async () => {
  const db = await prepararBanco();
  const id = await criarConta(db, "ana@exemplo.com", "Ana");

  assert.equal(
    await autenticarUsuario(db, "ana@exemplo.com", "Errada@123"),
    null,
  );
  assert.equal(await autenticarUsuario(db, "email-invalido", SENHA), null);
  assert.equal(await getUsuarioLogadoId(db), null);

  const usuario = await autenticarUsuario(db, " ANA@exemplo.com ", SENHA);
  assert.deepEqual(usuario, { id, apelido: "Ana" });
  assert.equal(await getUsuarioLogadoId(db), id);

  const token = __getAsyncStorage("sessaoToken");
  assert.match(token, /^[0-9a-f]{64}$/);
  const sessao = await db.getFirstAsync(
    "SELECT token_hash, usuario_id, expira_em FROM sessoes",
  );
  assert.equal(sessao.token_hash, hashTokenSessao(token));
  assert.notEqual(sessao.token_hash, token);
  assert.equal(sessao.usuario_id, id);
  assert.ok(sessao.expira_em > Date.now());

  const agora = Date.now;
  Date.now = () => agora + 31 * 24 * 60 * 60 * 1000;
  try {
    assert.equal(await getUsuarioLogadoId(db), null);
  } finally {
    Date.now = agora;
  }
  assert.equal(__getAsyncStorage("sessaoToken"), null);

  const legadoId = await criarUsuario(db, {
    nome: "Legado",
    email: "legado@exemplo.com",
    senhaHash: hashTexto("SenhaAntiga"),
    codigoRecuperacaoHash: hashCodigo,
  });
  const legado = await autenticarUsuario(
    db,
    "legado@exemplo.com",
    "SenhaAntiga",
  );
  assert.ok(legado);
  assert.equal(legado.id, legadoId);
  const senhaAtualizada = await db.getFirstAsync(
    "SELECT senha FROM usuarios WHERE id = ?",
    [legadoId],
  );
  assert.match(senhaAtualizada.senha, /^scrypt\$/);
  assert.equal(
    (await verificarSenhaArmazenada("SenhaAntiga", senhaAtualizada.senha))
      .valida,
    true,
  );

  await limparDadosDeTeste(db);
});

test("rejeita e limpa token desconhecido e mantém apenas uma sessão por usuário", async () => {
  const db = await prepararBanco();
  const id = await criarConta(db, "ana@exemplo.com");
  await entrarComo(db, "ana@exemplo.com");
  const primeiroToken = __getAsyncStorage("sessaoToken");
  await entrarComo(db, "ana@exemplo.com");
  const segundoToken = __getAsyncStorage("sessaoToken");

  assert.notEqual(primeiroToken, segundoToken);
  assert.deepEqual(await db.getAllAsync("SELECT usuario_id FROM sessoes"), [
    { usuario_id: id },
  ]);

  await limparDadosDeTeste(db);
  const novaId = await criarConta(db, "ana@exemplo.com");
  await db.runAsync(
    "INSERT INTO sessoes (token_hash, usuario_id, expira_em) VALUES (?, ?, ?)",
    [hashTokenSessao("outro-token"), novaId, Date.now() + 60000],
  );
  await AsyncStorage.setItem("sessaoToken", "token-desconhecido");
  assert.equal(await getUsuarioLogadoId(db), null);
  assert.equal(__getAsyncStorage("sessaoToken"), null);
  await limparDadosDeTeste(db);
});

test("recupera senha com email e código, token temporário e expiração", async () => {
  const db = await prepararBanco();
  const id = await criarConta(db, "ana@exemplo.com", "Ana");
  await entrarComo(db, "ana@exemplo.com");

  assert.equal(
    await iniciarRedefinicaoSenha(db, "ana@exemplo.com", "AAAA-AAAA-AAAA-AAAA"),
    null,
  );
  assert.equal(
    await iniciarRedefinicaoSenha(db, "ana@exemplo.com", "ABC"),
    null,
  );

  const token = await iniciarRedefinicaoSenha(
    db,
    "ANA@exemplo.com",
    `${codigoRecuperacao.slice(0, 4)} ${codigoRecuperacao.slice(5)}`,
  );
  assert.ok(token);
  assert.match(token, /^[0-9a-f]{64}$/);
  const registro = await db.getFirstAsync(
    "SELECT token_hash, usuario_id, expira_em FROM redefinicoes_senha",
  );
  assert.equal(registro.token_hash, hashTokenSessao(token));
  assert.notEqual(registro.token_hash, token);
  assert.equal(registro.usuario_id, id);
  assert.ok(registro.expira_em > Date.now());

  const novoHash = await gerarHashSenha("NovaSenha@456");
  assert.equal(
    await redefinirSenhaComToken(db, "token-invalido", novoHash),
    false,
  );
  assert.equal(await redefinirSenhaComToken(db, token, novoHash), true);
  assert.equal(await getUsuarioLogadoId(db), null);
  assert.deepEqual(await db.getAllAsync("SELECT * FROM sessoes"), []);
  assert.deepEqual(await db.getAllAsync("SELECT * FROM redefinicoes_senha"), []);
  assert.equal(await redefinirSenhaComToken(db, token, novoHash), false);

  assert.equal(await autenticarUsuario(db, "ana@exemplo.com", SENHA), null);
  const usuario = await autenticarUsuario(
    db,
    "ana@exemplo.com",
    "NovaSenha@456",
  );
  assert.equal(usuario?.id, id);

  const tokenExpirado = await iniciarRedefinicaoSenha(
    db,
    "ana@exemplo.com",
    codigoRecuperacao,
  );
  await db.runAsync("UPDATE redefinicoes_senha SET expira_em = ?", [
    Date.now() - 1,
  ]);
  assert.equal(
    await redefinirSenhaComToken(db, tokenExpirado, novoHash),
    false,
  );
  await limparDadosDeTeste(db);
});

test("valida apelido, nível e perfil do usuário logado", async () => {
  const db = await prepararBanco();
  const anaId = await criarConta(db, "ana@exemplo.com");
  await criarConta(db, "bia@exemplo.com", "Bia");
  await entrarComo(db, "ana@exemplo.com");

  await assert.rejects(salvarApelido(db, anaId, "   "), /apelido válido/);
  await assert.rejects(salvarApelido(db, anaId, "bia"), /já está em uso/);
  await assert.rejects(salvarApelido(db, 999, "Ana"), /não encontrado/);
  await salvarApelido(db, anaId, "  Ana  ");

  await assert.rejects(salvarNivel(db, anaId, "mestre"), /Nível inválido/);
  await assert.rejects(salvarNivel(db, 999, "iniciante"), /não encontrado/);
  await salvarNivel(db, anaId, "intermediario");
  assert.equal(await carregarNivelUsuario(db), "intermediario");

  await db.runAsync(
    "UPDATE usuarios SET progresso_atividades = ? WHERE id = ?",
    [JSON.stringify({ 1: 100, 2: 50, invalido: 100 }), anaId],
  );
  const perfil = await carregarPerfilUsuario(db);
  assert.deepEqual(perfil, {
    id: anaId,
    apelido: "Ana",
    fotoPerfilUri: null,
    nivel: "intermediario",
    progressoAtividades: { 1: 100, 2: 50 },
  });
  await limparDadosDeTeste(db);
});

test("valida foto de perfil no armazenamento web", async () => {
  const db = await prepararBanco();
  await criarConta(db, "ana@exemplo.com");
  await entrarComo(db, "ana@exemplo.com");

  await assert.rejects(
    salvarFotoPerfil(db, "http://site/foto.png"),
    /Imagem inválida/,
  );
  await assert.rejects(
    salvarFotoPerfil(
      db,
      `data:image/jpeg;base64,${"a".repeat(2 * 1024 * 1024)}`,
    ),
    /Imagem inválida/,
  );

  const uriValida = "data:image/png;base64,AAAA";
  await salvarFotoPerfil(db, uriValida);
  assert.equal((await carregarPerfilUsuario(db)).fotoPerfilUri, uriValida);
  await limparDadosDeTeste(db);
});

test("valida e remove foto de perfil no armazenamento nativo com I/O assíncrono", async () => {
  const db = await prepararBanco();
  await criarConta(db, "ana@exemplo.com");
  await entrarComo(db, "ana@exemplo.com");
  Platform.OS = "android";

  const base = "file:///documentos/";
  const uriValida = `${base}perfil-1-123.jpg`;
  __definirArquivo(uriValida, {
    exists: true,
    isDirectory: false,
    size: 1024,
  });

  await assert.rejects(
    salvarFotoPerfil(db, `${base}outro.jpg`),
    /Arquivo de foto inválido/,
  );
  await assert.rejects(
    salvarFotoPerfil(db, "file:///outro/perfil-1-123.jpg"),
    /Arquivo de foto inválido/,
  );
  await assert.rejects(
    salvarFotoPerfil(db, `${base}perfil-1-124.jpg`),
    /Arquivo de foto inválido/,
  );

  __definirArquivo(`${base}perfil-1-125.jpg`, {
    exists: true,
    isDirectory: false,
    size: 6 * 1024 * 1024,
  });
  await assert.rejects(
    salvarFotoPerfil(db, `${base}perfil-1-125.jpg`),
    /Arquivo de foto inválido/,
  );

  await salvarFotoPerfil(db, uriValida);
  assert.equal((await carregarPerfilUsuario(db)).fotoPerfilUri, uriValida);

  await limparDadosDeTeste(db);
  assert.equal((await getInfoAsync(uriValida)).exists, false);
  Platform.OS = "web";
});

test("fluxo de amizade exige aceite e alimenta o ranking após aceitar", async () => {
  const db = await prepararBanco();
  const anaId = await criarConta(db, "ana@exemplo.com", "Ana");
  const biaId = await criarConta(db, "bia@exemplo.com", "Bia");
  await criarConta(db, "caio@exemplo.com", "Caio");

  await entrarComo(db, "ana@exemplo.com");
  await assert.rejects(enviarSolicitacaoAmizade(db, "   "), /apelido válido/);
  await assert.rejects(
    enviarSolicitacaoAmizade(db, "Ninguem"),
    /Nenhum usuário/,
  );
  await assert.rejects(
    enviarSolicitacaoAmizade(db, "Ana"),
    /não pode se adicionar/,
  );

  await enviarSolicitacaoAmizade(db, "bia");
  await assert.rejects(
    enviarSolicitacaoAmizade(db, "Bia"),
    /já enviou uma solicitação/,
  );
  assert.deepEqual(await carregarRankingSocial(db), [
    { id: anaId, apelido: "Ana", atividadesConcluidas: 0, usuarioAtual: true },
  ]);

  await entrarComo(db, "bia@exemplo.com");
  assert.deepEqual(await listarSolicitacoesRecebidas(db), [
    { id: anaId, apelido: "Ana" },
  ]);
  await assert.rejects(
    enviarSolicitacaoAmizade(db, "Ana"),
    /já enviou uma solicitação para você/,
  );
  await assert.rejects(
    aceitarSolicitacaoAmizade(db, anaId + 999),
    /Solicitação não encontrada/,
  );
  assert.equal(
    (await carregarRankingSocial(db)).some((pessoa) => pessoa.id === anaId),
    false,
  );

  await aceitarSolicitacaoAmizade(db, anaId);
  const rankingBia = await carregarRankingSocial(db);
  assert.deepEqual(
    rankingBia.map((pessoa) => pessoa.id),
    [biaId, anaId],
  );
  assert.equal(
    rankingBia.find((pessoa) => pessoa.id === biaId).usuarioAtual,
    true,
  );

  await entrarComo(db, "ana@exemplo.com");
  await assert.rejects(
    enviarSolicitacaoAmizade(db, "Bia"),
    /já está na sua lista de amigos/,
  );
  await entrarComo(db, "bia@exemplo.com");
  await enviarSolicitacaoAmizade(db, "Caio");
  await entrarComo(db, "caio@exemplo.com");
  assert.deepEqual(await listarSolicitacoesRecebidas(db), [
    { id: biaId, apelido: "Bia" },
  ]);
  await assert.rejects(
    recusarSolicitacaoAmizade(db, anaId),
    /não encontrada/,
  );
  await recusarSolicitacaoAmizade(db, biaId);
  assert.deepEqual(await listarSolicitacoesRecebidas(db), []);
  await assert.rejects(recusarSolicitacaoAmizade(db, biaId), /não encontrada/);

  await limparDadosDeTeste(db);
});
