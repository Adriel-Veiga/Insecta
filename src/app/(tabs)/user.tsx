import { CabecalhoProgresso } from "@/components/cabecalho-progresso";
import { useTema } from "@/contexts/tema";
import {
  carregarPerfilUsuario,
  definirSeletorSistemaAberto,
  salvarFotoPerfil,
  type PerfilUsuario,
} from "@/database/db";
import { calcularProgressoGeral } from "@/database/progresso-atividades";
import { aviso } from "@/utils/aviso";
import { File, Paths } from "expo-file-system";
import { deleteAsync, getInfoAsync } from "expo-file-system/legacy";
import * as ImagePicker from "expo-image-picker";
import { useFocusEffect } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useState } from "react";
import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const FOTO_PADRAO = require("../../assets/Icons/user.png");
const TAMANHO_MAXIMO_FOTO = 5 * 1024 * 1024;
const PADRAO_ARQUIVO_FOTO = /perfil-\d+-\d+\.(jpg|png|webp)$/;
const EXTENSOES_POR_TIPO: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function inferirTipoImagem(nomeArquivo: string): string {
  const nome = nomeArquivo.toLowerCase();
  if (nome.endsWith(".png")) return "image/png";
  if (nome.endsWith(".webp")) return "image/webp";
  if (nome.endsWith(".jpg") || nome.endsWith(".jpeg")) return "image/jpeg";
  return "";
}

export default function Perfil() {
  const db = useSQLiteContext();
  const { cores } = useTema();
  const [perfil, setPerfil] = useState<PerfilUsuario | null>(null);
  const [salvandoFoto, setSalvandoFoto] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let ativo = true;
      carregarPerfilUsuario(db)
        .then((dados) => {
          if (ativo) setPerfil(dados);
        })
        .catch(() => {
          if (ativo) aviso("Erro", "Não foi possível carregar o perfil.");
        });
      return () => {
        ativo = false;
      };
    }, [db]),
  );

  const apelido = perfil?.apelido?.trim() || "Usuário";
  const fotoPerfilUri = perfil?.fotoPerfilUri ?? null;
  const fotoUri =
    fotoPerfilUri &&
    !(Platform.OS === "web" && fotoPerfilUri.startsWith("file://"))
      ? fotoPerfilUri
      : null;
  const concluiuPrimeiraAtividade =
    perfil?.progressoAtividades[1] === 100;

  async function escolherFoto() {
    if (salvandoFoto || !perfil) return;
    setSalvandoFoto(true);
    definirSeletorSistemaAberto(true);
    let arquivoDestino: File | null = null;
    let fotoAnteriorParaLimpar: string | null = null;

    try {
      if (Platform.OS !== "web") {
        const permissao =
          await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permissao.granted) {
          aviso(
            "Permissão necessária",
            "Autorize o acesso às fotos para escolher uma imagem de perfil.",
          );
          return;
        }
      }

      const resultado = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
        exif: false,
        base64: Platform.OS === "web",
        allowsMultipleSelection: false,
      });
      if (resultado.canceled) return;

      const imagem = resultado.assets[0];
      if (!imagem || (imagem.type && imagem.type !== "image")) {
        aviso("Imagem inválida", "Escolha um arquivo de imagem.");
        return;
      }

      let tamanho = imagem.fileSize ?? 0;
      let tipo = imagem.mimeType ?? "";

      if (Platform.OS === "web") {
        if (!tamanho && imagem.base64) {
          tamanho = Math.ceil((imagem.base64.length * 3) / 4);
        }
      } else {
        const info = await getInfoAsync(imagem.uri);
        if (!info.exists || info.isDirectory) {
          throw new Error("Arquivo de imagem inválido.");
        }
        tamanho = info.size;
      }

      if (!tipo) {
        tipo = inferirTipoImagem(imagem.fileName ?? imagem.uri);
      }

      if (
        tamanho <= 0 ||
        tamanho > TAMANHO_MAXIMO_FOTO ||
        !EXTENSOES_POR_TIPO[tipo]
      ) {
        aviso(
          "Imagem não aceita",
          "Use uma foto JPG, PNG ou WebP de até 5 MB.",
        );
        return;
      }

      if (Platform.OS === "web") {
        if (!imagem.base64) throw new Error("Não foi possível ler a imagem.");
        const uri = `data:${tipo};base64,${imagem.base64}`;
        await salvarFotoPerfil(db, uri);
        setPerfil((atual) =>
          atual ? { ...atual, fotoPerfilUri: uri } : atual,
        );
      } else {
        const extensao = EXTENSOES_POR_TIPO[tipo];
        arquivoDestino = new File(
          Paths.document,
          `perfil-${perfil.id}-${Date.now()}.${extensao}`,
        );
        await new File(imagem.uri).copy(arquivoDestino);
        await salvarFotoPerfil(db, arquivoDestino.uri);
        const uriNova = arquivoDestino.uri;
        const fotoAnterior = perfil.fotoPerfilUri;
        if (
          fotoAnterior &&
          fotoAnterior.startsWith(Paths.document.uri) &&
          PADRAO_ARQUIVO_FOTO.test(fotoAnterior)
        ) {
          fotoAnteriorParaLimpar = fotoAnterior;
        }
        setPerfil((atual) =>
          atual ? { ...atual, fotoPerfilUri: uriNova } : atual,
        );
      }
    } catch (erro) {
      let mensagem =
        erro instanceof Error
          ? erro.message
          : "Não foi possível salvar a foto de perfil.";
      if (arquivoDestino) {
        try {
          await deleteAsync(arquivoDestino.uri, { idempotent: true });
        } catch (erroLimpeza) {
          mensagem += ` Não foi possível remover o arquivo temporário: ${
            erroLimpeza instanceof Error
              ? erroLimpeza.message
              : "erro desconhecido."
          }`;
        }
      }
      aviso("Erro", mensagem);
      return;
    } finally {
      definirSeletorSistemaAberto(false);
      setSalvandoFoto(false);
    }

    if (fotoAnteriorParaLimpar) {
      try {
        await deleteAsync(fotoAnteriorParaLimpar, { idempotent: true });
      } catch {
        aviso(
          "Aviso",
          "A foto foi atualizada, mas não foi possível remover a imagem anterior.",
        );
      }
    }
  }

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: cores.fundo }]}
      edges={["top"]}
    >
      <CabecalhoProgresso
        progresso={calcularProgressoGeral(perfil?.progressoAtividades ?? {})}
        nivel={perfil?.nivel ?? null}
      />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.conteudo}>
          <Text style={[styles.saudacao, { color: cores.destaque }]}>
            Olá, {apelido}
          </Text>
          <Pressable
            onPress={escolherFoto}
            disabled={salvandoFoto || !perfil}
            accessibilityRole="button"
            accessibilityLabel="Alterar foto de perfil"
            accessibilityHint="Abre a galeria para escolher uma nova foto"
            style={styles.controleFoto}
          >
            <Image
              source={fotoUri ? { uri: fotoUri } : FOTO_PADRAO}
              style={styles.foto}
            />
            <Text style={[styles.ajudaFoto, { color: cores.textoSecundario }]}>
              {salvandoFoto ? "Salvando foto..." : "Toque na foto para alterar"}
            </Text>
          </Pressable>

          <View
            style={[
              styles.cardConquistas,
              { backgroundColor: cores.superficieSuave },
            ]}
          >
            <Text style={[styles.cardTitulo, { color: cores.texto }]}>
              Conquistas
            </Text>
            {concluiuPrimeiraAtividade ? (
              <View style={styles.conquista}>
                <Image
                  source={require("../../assets/Trofeu.png")}
                  style={styles.trofeu}
                />
                <View style={styles.textoConquista}>
                  <Text
                    style={[styles.conquistaTitulo, { color: cores.texto }]}
                  >
                    Primeira atividade concluída
                  </Text>
                  <Text style={{ color: cores.textoSecundario }}>
                    Você concluiu sua primeira atividade.
                  </Text>
                </View>
              </View>
            ) : (
              <Text style={[styles.vazio, { color: cores.textoSecundario }]}>
                Conclua sua primeira atividade para ganhar o troféu.
              </Text>
            )}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { flexGrow: 1, paddingBottom: 100 },
  conteudo: {
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop: 24,
    gap: 18,
  },
  saudacao: {
    fontSize: 24,
    fontFamily: "Baloo2_700Bold",
  },
  foto: {
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: "#E6E6E8",
  },
  controleFoto: { alignItems: "center", gap: 6 },
  ajudaFoto: { fontSize: 13 },
  cardConquistas: {
    width: "100%",
    minHeight: 150,
    borderRadius: 12,
    padding: 16,
    gap: 14,
  },
  cardTitulo: {
    fontSize: 20,
    fontFamily: "Baloo2_700Bold",
  },
  vazio: {
    fontSize: 16,
    textAlign: "center",
    marginTop: 8,
  },
  conquista: { flexDirection: "row", alignItems: "center", gap: 14 },
  trofeu: { width: 64, height: 64, resizeMode: "contain" },
  textoConquista: { flex: 1, gap: 4 },
  conquistaTitulo: { fontSize: 16, fontWeight: "700" },
});
