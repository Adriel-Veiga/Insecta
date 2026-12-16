export class File {
  constructor(base, nome) {
    if (nome === undefined) {
      this.uri = typeof base === "string" ? base : base.uri;
    } else {
      const prefixo = base.uri.endsWith("/") ? base.uri : `${base.uri}/`;
      this.uri = `${prefixo}${nome}`;
    }
  }
}

export const Paths = {
  document: { uri: "file:///documentos/" },
};
