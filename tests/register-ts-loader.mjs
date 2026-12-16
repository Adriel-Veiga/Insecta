import { existsSync, statSync } from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const raizProjeto = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const raizSrc = path.join(raizProjeto, "src");
const modulosSimulados = {
  "react-native": path.join(raizProjeto, "tests/mocks/react-native.mjs"),
  "@react-native-async-storage/async-storage": path.join(
    raizProjeto,
    "tests/mocks/async-storage.mjs",
  ),
  "expo-crypto": path.join(raizProjeto, "tests/mocks/expo-crypto.mjs"),
  "expo-file-system": path.join(
    raizProjeto,
    "tests/mocks/expo-file-system.mjs",
  ),
  "expo-file-system/legacy": path.join(
    raizProjeto,
    "tests/mocks/expo-file-system-legacy.mjs",
  ),
};

function resolverArquivoTs(caminhoBase) {
  const candidatos = [
    caminhoBase,
    `${caminhoBase}.ts`,
    path.join(caminhoBase, "index.ts"),
  ];
  for (const candidato of candidatos) {
    if (existsSync(candidato) && statSync(candidato).isFile()) {
      return candidato;
    }
  }
  return null;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (Object.hasOwn(modulosSimulados, specifier)) {
      return {
        url: pathToFileURL(modulosSimulados[specifier]).href,
        shortCircuit: true,
      };
    }

    if (specifier.startsWith("@/")) {
      const caminho = resolverArquivoTs(
        path.join(raizSrc, specifier.slice(2)),
      );
      if (caminho) {
        return { url: pathToFileURL(caminho).href, shortCircuit: true };
      }
    }

    if (
      (specifier.startsWith("./") || specifier.startsWith("../")) &&
      context.parentURL?.startsWith("file:")
    ) {
      const diretorioPai = path.dirname(fileURLToPath(context.parentURL));
      const caminho = resolverArquivoTs(
        path.resolve(diretorioPai, specifier),
      );
      if (caminho) {
        return { url: pathToFileURL(caminho).href, shortCircuit: true };
      }
    }

    return nextResolve(specifier, context);
  },
});
