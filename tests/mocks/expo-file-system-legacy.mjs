const arquivos = new Map();

export function __definirArquivo(uri, info) {
  arquivos.set(uri, info);
}

export function __limparArquivos() {
  arquivos.clear();
}

export async function getInfoAsync(uri) {
  if (!arquivos.has(uri)) {
    return { exists: false, isDirectory: false, uri };
  }
  return { exists: true, ...arquivos.get(uri), uri };
}

export async function deleteAsync(uri) {
  arquivos.delete(uri);
}

export async function readDirectoryAsync(uri) {
  const prefixo = uri.endsWith("/") ? uri : `${uri}/`;
  return [...arquivos.keys()]
    .filter((caminho) => caminho.startsWith(prefixo))
    .map((caminho) => caminho.slice(prefixo.length));
}
