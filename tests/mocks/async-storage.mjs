const armazenamento = new Map();

const AsyncStorage = {
  async getItem(chave) {
    return armazenamento.has(chave) ? armazenamento.get(chave) : null;
  },
  async setItem(chave, valor) {
    armazenamento.set(chave, String(valor));
  },
  async removeItem(chave) {
    armazenamento.delete(chave);
  },
  async multiRemove(chaves) {
    for (const chave of chaves) armazenamento.delete(chave);
  },
  async clear() {
    armazenamento.clear();
  },
};

export function __resetAsyncStorage() {
  armazenamento.clear();
}

export function __getAsyncStorage(chave) {
  return armazenamento.has(chave) ? armazenamento.get(chave) : null;
}

export default AsyncStorage;
