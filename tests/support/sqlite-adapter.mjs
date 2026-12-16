import { DatabaseSync } from "node:sqlite";

function criarAdapter(sqlite) {
  let filaTransacao = Promise.resolve();
  const banco = {
    async execAsync(sql) {
      sqlite.exec(sql);
    },
    async runAsync(sql, parametros = []) {
      const resultado = sqlite.prepare(sql).run(...parametros);
      return {
        changes: Number(resultado.changes),
        lastInsertRowId: Number(resultado.lastInsertRowid),
      };
    },
    async getFirstAsync(sql, parametros = []) {
      const linha = sqlite.prepare(sql).get(...parametros);
      return linha ? { ...linha } : null;
    },
    async getAllAsync(sql, parametros = []) {
      return sqlite.prepare(sql).all(...parametros).map((linha) => ({ ...linha }));
    },
    withExclusiveTransactionAsync(callback) {
      const execucao = filaTransacao.then(async () => {
        sqlite.exec("BEGIN EXCLUSIVE");
        try {
          await callback(banco);
          sqlite.exec("COMMIT");
        } catch (erro) {
          sqlite.exec("ROLLBACK");
          throw erro;
        }
      });
      filaTransacao = execucao.catch(() => {});
      return execucao;
    },
    fechar() {
      sqlite.close();
    },
  };
  return banco;
}

export function criarBancoEmMemoria() {
  return criarAdapter(new DatabaseSync(":memory:"));
}

export function criarAdapterSqlite(sqlite) {
  return criarAdapter(sqlite);
}
